/**
 * Test double for a Supabase project: the real migrations on a real Postgres, behind the few
 * Auth, REST and Storage endpoints the app calls. Row Level Security runs exactly as in production,
 * because every request switches to the "authenticated" role with the caller's id.
 * For tests only: it accepts any password of the seeded users and must never face a network.
 */
import { createServer } from 'node:http';
import pg from 'pg';

const pool = new pg.Pool({ host: process.env.PGHOST, user: 'postgres', database: 'postgres', max: 8 });
// Numbers and dates leave PostgREST as JSON numbers and plain strings.
pg.types.setTypeParser(1700, Number);
pg.types.setTypeParser(20, Number);
for (const oid of [1082, 1184]) pg.types.setTypeParser(oid, (v) => (oid === 1184 ? new Date(v).toISOString() : v));
const files = new Map();
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const token = (sub) => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })}.test`;
const session = (u) => ({ access_token: token(u.id), refresh_token: u.id, token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: u.id, email: u.email, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() } });
const id = (s) => `"${s.replace(/"/g, '')}"`;

async function as(sub, work) {
  const c = await pool.connect();
  try {
    await c.query('begin');
    await c.query("select set_config('request.jwt.claim.sub', $1, true)", [sub]);
    await c.query('set local role authenticated');
    const result = await work(c);
    await c.query('commit');
    return result;
  } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); }
}

createServer(async (req, res) => {
  const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization, apikey, content-type, prefer, x-client-info, x-supabase-api-version, x-upsert, accept-profile, content-profile, range, cache-control', 'access-control-allow-methods': '*, GET, POST, PATCH, DELETE, PUT, HEAD, OPTIONS', 'access-control-expose-headers': '*, content-range' };
  const send = (status, body, extra = {}) => { res.writeHead(status, { ...headers, 'content-type': 'application/json', ...extra }); res.end(body === undefined ? undefined : Buffer.isBuffer(body) ? body : JSON.stringify(body)); };
  if (req.method === 'OPTIONS') return send(204);
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks);
  const url = new URL(req.url, 'http://x');
  const jwt = (req.headers.authorization ?? '').split('.')[1];
  const sub = jwt ? JSON.parse(Buffer.from(jwt, 'base64url')).sub : null;
  try {
    if (url.pathname === '/auth/v1/token') {
      const body = JSON.parse(raw);
      const { rows } = await pool.query('select id, email from auth.users where lower(email) = lower($1) or id::text = $2', [body.email ?? '', body.refresh_token ?? '']);
      if (!rows[0] || body.password === 'wrong') return send(400, { code: 'invalid_credentials', error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
      return send(200, session(rows[0]));
    }
    if (url.pathname.startsWith('/auth/v1/logout')) return send(204);
    if (url.pathname.startsWith('/storage/v1/object')) {
      const path = decodeURIComponent(url.pathname.replace(/^\/storage\/v1\/object\/(authenticated\/)?documents\/?/, ''));
      if (req.method === 'POST' || req.method === 'PUT') {
        await as(sub, (c) => c.query("insert into storage.objects (bucket_id, name) values ('documents', $1)", [path]));
        const type = req.headers['content-type'] ?? '';
        const boundary = /boundary=(.*)$/.exec(type)?.[1];
        let body = raw;
        if (boundary) {
          const text = raw.toString('latin1');
          const part = text.split(`--${boundary}`).find((p) => p.includes('filename='));
          body = Buffer.from(part.slice(part.indexOf('\r\n\r\n') + 4, -2), 'latin1');
        }
        files.set(path, body);
        return send(200, { Key: path });
      }
      if (req.method === 'DELETE') {
        const { prefixes } = JSON.parse(raw);
        await as(sub, (c) => c.query('delete from storage.objects where name = any($1)', [prefixes]));
        prefixes.forEach((p) => files.delete(p));
        return send(200, []);
      }
      const { rows } = await as(sub, (c) => c.query('select 1 from storage.objects where name = $1', [path]));
      return rows[0] ? send(200, files.get(path), { 'content-type': 'application/octet-stream' }) : send(400, { statusCode: '404', error: 'not_found', message: 'Object not found' });
    }
    if (url.pathname.startsWith('/rest/v1/')) {
      const table = id(url.pathname.slice(9));
      const eq = url.searchParams.get('id')?.replace(/^eq\./, '');
      const body = raw.length ? JSON.parse(raw) : null;
      if (req.method === 'POST') {
        const keys = Object.keys(body);
        await as(sub, (c) => c.query(`insert into public.${table} (${keys.map(id)}) values (${keys.map((_, i) => `$${i + 1}`)})`, Object.values(body)));
        return send(201);
      }
      if (req.method === 'PATCH') {
        const keys = Object.keys(body);
        const { rows } = await as(sub, (c) => c.query(`update public.${table} set ${keys.map((k, i) => `${id(k)} = $${i + 2}`)} where id = $1 returning id`, [eq, ...Object.values(body)]));
        return send(200, rows);
      }
      if (req.method === 'DELETE') return send(200, (await as(sub, (c) => c.query(`delete from public.${table} where id = $1 returning id`, [eq]))).rows);
      if (req.method === 'HEAD') {
        const { rows } = await as(sub, (c) => c.query(`select count(*) n from public.${table} where id = $1`, [eq]));
        return send(200, undefined, { 'content-range': `*/${rows[0].n}` });
      }
      const order = (url.searchParams.get('order') ?? 'id.asc').split(',').map((o) => { const [k, d] = o.split('.'); return `${id(k)} ${d === 'desc' ? 'desc' : 'asc'}`; });
      const { rows } = await as(sub, (c) => c.query(`select * from public.${table} order by ${order} limit $1 offset $2`, [url.searchParams.get('limit') ?? 1000, url.searchParams.get('offset') ?? 0]));
      return send(200, rows);
    }
    return send(404, { message: `Not part of the test server: ${req.method} ${url.pathname}` });
  } catch (e) {
    const status = e.code === '42501' ? 403 : e.code === '23505' || e.code === '23503' ? 409 : 400;
    return send(status, { code: e.code, message: e.message, details: null, hint: null, statusCode: String(status) });
  }
}).listen(54999, '127.0.0.1', () => console.log('test server ready'));
