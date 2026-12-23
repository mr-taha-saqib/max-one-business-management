# Architecture

## Data flow

```
 screens and forms  ->  store.ts  ->  memory + IndexedDB        (always, first)
                           |
                           +->  outbox  ->  Supabase            (live mode, when online)
                                              |
                       pull  <----------------+  Row Level Security filters every row
```

The interface only reads from memory, so it behaves the same online and offline. `lib/db/sync.ts` sends queued changes in order, reads the server state, and puts changes that are still waiting back on top.

- **Lost connection:** the change stays in the outbox and is sent later, also after a restart.
- **Refused change** (no rights, broken rule): it is set aside, shown under Settings with the reason, and never retried without the person asking.
- **Conflicts:** only changed fields are sent, so edits to different fields of one record both survive. For the same field, the change that arrives last wins. There is no merge screen.
- **When it syncs:** after each change, on reconnect, when the tab becomes visible, and every minute while visible.

## Security

The browser talks to Supabase directly with the publishable key. All rules live in the database (`supabase/migrations`), so they hold whatever a client sends. The app needs no service-role key and has no server code that could leak one.

| | Admin / President | Manager | Employee |
|---|---|---|---|
| Companies | all, edit | own, read | own, read |
| Projects and tasks | all | all in own companies | projects they belong to; status of own tasks |
| Notes / approval requests | all | own companies | own projects |
| Decide on approvals | yes | own companies, not their own requests | no |
| Finance | all | own companies | none |
| Documents | all | own companies | files of own projects, no contracts |
| Reports | all submitted, own drafts | submitted in own companies | own |
| People and roles | yes | read | read; edit own name and phone |

Project budgets are visible to everyone on the project.

`lib/permissions.ts` repeats these rules to hide what a person cannot do, and to enforce them in demo mode. In demo mode they are a demonstration, not protection: whoever controls the browser controls its data.

**Accounts.** An admin adds a person by email. The account and the profile are linked when that address is confirmed, whichever comes first. The first confirmed account becomes the admin; nobody else gets in without a profile. Keep email confirmation switched on in Supabase.

## Decisions worth knowing

- **Query addresses such as `/project?id=…`** let every page be prerendered and cached by the service worker, which is what makes offline reloads work.
- **Team members and company access are `uuid[]` columns.** One record is one change, so it can be queued offline as a unit.
- **Activity and notifications are written by database triggers** in live mode and by `lib/effects.ts` in demo mode.
- **The Excel writer is about 60 lines** (`lib/export.ts`) instead of a large dependency.
- **One currency** for the whole group, set by `NEXT_PUBLIC_CURRENCY`.

## Layout

```
src/app            routes, manifest
src/components     shell, sign-in, forms, tables, charts; ui/ holds the basic parts
src/lib            types, store, permissions, metrics, export, translations
src/lib/db         IndexedDB, Supabase access, synchronisation
public/sw.js       service worker
supabase           migrations, demo seed, database tests
tests              unit and end-to-end tests
scripts            test runners, backup, restore
```
