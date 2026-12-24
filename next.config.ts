import type { NextConfig } from 'next';

function supabaseOrigins(): string {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) return '';
  const { origin, host, protocol } = new URL(url);
  return ` ${origin} ${protocol === 'https:' ? 'wss' : 'ws'}://${host}`;
}

/**
 * GitHub Pages and other plain file hosts: STATIC_EXPORT=1 writes the finished site to out/.
 * BASE_PATH is the folder it is served from, for example /my-repository.
 */
const isExport = process.env.STATIC_EXPORT === '1';
const basePath = process.env.BASE_PATH ?? '';

const isDev = process.env.NODE_ENV === 'development';

const csp = [
  "default-src 'self'",
  // Next.js streams inline bootstrap scripts into static pages, so inline scripts have to be allowed.
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `connect-src 'self'${supabaseOrigins()}${isDev ? ' ws:' : ''}`,
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

async function headers() {
  return [
    {
      source: '/(.*)',
      headers: [
        { key: 'Content-Security-Policy', value: `${csp}; frame-ancestors 'none'` },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
      ],
    },
    {
      source: '/sw.js',
      headers: [{ key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' }],
    },
  ];
}

const nextConfig: NextConfig = {
  basePath,
  env: {
    NEXT_PUBLIC_BASE_PATH: basePath,
    // A file host cannot send headers, so the policy goes into the page itself.
    NEXT_PUBLIC_CSP_META: isExport ? csp : '',
  },
  ...(isExport ? { output: 'export' as const, trailingSlash: true } : { headers }),
  distDir: process.env.NEXT_DIST_DIR || '.next',
  poweredByHeader: false,
};

export default nextConfig;
