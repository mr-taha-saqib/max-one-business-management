# Backups

Nothing is backed up automatically until you set it up. Demo mode keeps its data in one browser and has no automatic backup at all; use **Settings > Backup** there.

## What each option covers

| | Records | Sign-in accounts | Uploaded files |
|---|---|---|---|
| Supabase daily backups (paid plans) | yes | yes | no |
| Nightly GitHub workflow or `scripts/backup.sh` | yes | no | no |
| Settings > Backup in the app (admin) | yes, as JSON | no | no |

Uploaded files need their own copy. Supabase Storage has an S3-compatible endpoint (Project Settings > Storage), so a tool such as `rclone sync` can copy the `documents` bucket to another provider on a schedule.

## Nightly encrypted backup with GitHub Actions

The workflow `.github/workflows/backup.yml` runs every night at 02:17 UTC. It skips itself until these repository secrets exist (Settings > Secrets and variables > Actions):

- `SUPABASE_DB_URL`: the **Session pooler** connection string from Supabase > Connect, including the database password.
- `BACKUP_PASSPHRASE`: a long random passphrase. Store it outside GitHub too. Without it the backup cannot be opened.

Then run it once by hand (Actions > Database backup > Run workflow) and check that an artifact appears. Artifacts are kept for 30 days.

Artifacts of a public repository can be downloaded by any GitHub user. The dump is encrypted with AES-256, but a private repository is the safer home for backups.

GitHub pauses scheduled workflows in public repositories after 60 days without activity.

## Backup by hand

Needs `pg_dump` (the same major version as the database, or newer) and `gpg`.

```bash
SUPABASE_DB_URL='postgresql://...' BACKUP_PASSPHRASE='...' bash scripts/backup.sh
```

## Restore

The target database must have the migrations applied (`supabase db push`). All its records are replaced.

```bash
SUPABASE_DB_URL='postgresql://...' BACKUP_PASSPHRASE='...' bash scripts/restore.sh backups/holdwise-<time>.dump.gpg
```

For a different Supabase project, add `NEW_PROJECT=1`. People then sign up again with the same email address and get their old access back.

Try a restore into an empty project before you rely on any of this, and repeat it a few times a year.
