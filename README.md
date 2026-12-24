# Holdwise

Business management for a group of companies: projects, money, people, reports and documents in one place. In English and Polish, on desktop, tablet and phone, with or without internet.

**[Open the live demo](https://mr-taha-saqib.github.io/holdwise-business-management/)** (fictional data, kept in your browser)

![Dashboard](docs/screenshots/dashboard.png)

| Project in the dark theme | Finance | Phone |
|---|---|---|
| ![Project](docs/screenshots/project-dark.png) | ![Finance](docs/screenshots/finance.png) | ![Phone](docs/screenshots/phone.png) |

## Try it

```bash
npm install
npm run dev
```

Open http://localhost:3000 and pick a role. Without Supabase settings the app runs in **demo mode**: fictional data, stored only in your browser. It has no real accounts, no shared data and no synchronisation, and the app says so.

## Features

- **Dashboard:** net result with its monthly history, eight independent project sections, and a "Needs your attention" row that links to the approvals, tasks, documents and reports behind each number.
- **Projects:** list and drag-and-drop board, team, priorities, deadlines, tasks, automatic or manual progress, notes, decisions and approvals.
- **Companies:** separate details, people, documents and accounts for each one.
- **Finance:** income and expenses with filters, categories, charts and result by company.
- **Reports:** daily and weekly, from draft to submitted to reviewed, with figures filled in from the records.
- **Documents:** upload and download up to 10 MB, expiry warnings.
- **Roles:** Admin / President, Manager and Employee, enforced in the database.
- **Everywhere:** create records from any page, undo, Excel and CSV export, search (Ctrl+K), filters, sorting, notifications, light and dark theme.
- **Offline:** installable app; pages open and changes are kept without internet. In live mode they are sent when the connection returns.

## Connect Supabase

1. Create a project at [supabase.com](https://supabase.com).
2. Apply the database migrations with the [Supabase CLI](https://supabase.com/docs/guides/cli):
   ```bash
   npx supabase login
   npx supabase link --project-ref YOUR_PROJECT_REF
   npx supabase db push
   ```
   You can instead run the three files in `supabase/migrations` in the SQL editor, in order.
3. In **Authentication**, keep **Confirm email** on and set the minimum password length to 10. Under **URL Configuration**, set the site URL to your address and add it as a redirect URL.
4. Copy `.env.example` to `.env.local` and fill in the project URL and the **publishable (anon) key**. Never use the service-role key; the app does not need it.
5. Restart the app and **create your account straight away. The first confirmed account becomes the admin.**
6. Add your companies, then add people under **Team**. Each person signs up with the email address you entered.

Supabase's built-in email service only sends a few messages per hour. Connect your own SMTP provider before inviting a team.

`supabase/seed.sql` holds the demo data if you want it in a test database. Never load it next to real records.

## Publish on GitHub Pages (free)

Every push to `main` builds the site as plain files and puts them on the `gh-pages` branch (`.github/workflows/pages.yml`). Switch it on once under **Settings > Pages**: choose **Deploy from a branch**, then `gh-pages` and `/ (root)`. The address is `https://<user>.github.io/<repository>/`.

GitHub does not allow Pages for running a commercial online service, so use it for the demo and a regular host for the real thing.

The same files work on any static host: `STATIC_EXPORT=1 npm run build` writes them to `out/`. Set `BASE_PATH=/folder` if the site does not sit at the root of its domain.

## Deploy to Vercel

1. On [vercel.com/new](https://vercel.com/new), import this repository. Vercel detects Next.js; no settings need changing.
2. For live mode, add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` under Environment Variables. Leave them out to publish the demo.
3. Deploy. With Supabase, also add the new address as in step 3 above.

These variables are built into the app, so redeploy after changing them.

From the command line: `npx vercel login`, then `npx vercel --prod`.

## Tests

| Command | What it checks |
|---|---|
| `npm run check` | lint, types, unit tests, production build |
| `npm run test:e2e` | main workflows, offline use and phone layout in demo mode (build first) |
| `npm run test:db` | accounts, Row Level Security and triggers on a temporary Postgres |
| `npm run test:live` | sign-in, sync, offline queue and refused changes, with the real database rules behind a small stand-in for the Supabase API |

Browser tests need `npx playwright install chromium` once. The last two need Postgres installed locally.

## More

- [Architecture, permissions and sync rules](docs/ARCHITECTURE.md)
- [Backups and restore](docs/BACKUPS.md)

## Known limits

- The whole workspace is loaded onto the device. That is comfortable for thousands of records, not for hundreds of thousands.
- Notifications appear inside the app only; there is no email or push.
- Changes by other people arrive within about a minute, not instantly.
- One currency for all companies.
- Uploaded files that you have not downloaded need a connection to open.

Built with Next.js, React, TypeScript, Tailwind CSS, Supabase, Recharts and Lucide.
