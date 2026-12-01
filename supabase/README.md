# Supabase configuration

Supabase provides the database and authentication for Chooselife. Run the commands in this guide from the repository root.

## Local database and declarative schemas

Use Node 24.18.0, pnpm 11.10.0, and Docker (Docker Desktop, OrbStack, or
Colima). Run `pnpm install --frozen-lockfile`; the repository pins Supabase CLI
2.121.0. Use `pnpm exec supabase`, since a globally installed CLI may use a
different engine or targeting convention.

The complete desired **application schema** lives in `supabase/schemas/`,
organized by schema and object. The export includes `public` and `private`
functions, tables, enum types, constraints, indexes, policies, grants, default
privileges, the signup trigger on `auth.users`, Realtime publication membership,
and named cron jobs. Supabase maintains its own platform tables. Keep the
export metadata and default-privilege overlays alongside the SQL files.

For a schema change:

1. Edit the current object definition under `supabase/schemas/`.
2. Run `pnpm db:schema:diff <descriptive_name>` to generate a migration without
   applying it. The wrapper rejects extra flags and enables strict coverage.
3. Review the generated SQL. Pay particular attention to DROP/TRUNCATE,
   drop-and-add column renames, narrowing types, table recreation, grants,
   security-definer functions, and changed cron jobs. A successful diff does
   not prove a data conversion is safe; write an explicit forward data migration
   when needed.
4. Run `pnpm db:schema:check`. It fresh-replays all migrations and seeds, verifies
   exact migration history, checks no-op sync, hashes application/auth/storage
   rows and sequence state around that no-op, lints SQL, runs every pgTAP file,
   and independently reconstructs the declarations on a fresh platform.
   The hashes confirm that verification itself leaves those rows unchanged;
   they do not test data preservation across future migrations, which are
   replayed before the first hash is taken. Test each data conversion against
   representative existing data separately before release.
   Catalogs (including direct/effective/default permissions, RLS, managed-schema
   customizations, functions, triggers, Realtime, and cron) must match. Role
   attributes/memberships and parameter ACLs are compared separately.
   Reconstruction executes the declared SQL directly in an owned empty database,
   deferring constraints to resolve dependencies. This deliberately uses a
   different path from the diff engine: its full-baseline emitter moves enum
   columns and normalizes CHECK expressions, and omits some platform extension
   grants. Raw declarations must preserve column order and exact permissions;
   differences are not ignored to accommodate the emitter.
   If generated SQL changes column order or CHECK expression structure, adjust
   the new incremental migration to preserve the intended definitions and rerun
   these checks. Keep applied historical migrations unchanged.
   Finally it drops a policy, grants anon EXECUTE on an RPC, edits a function
   body and inserts an enum label in the reconstructed database, and fails
   unless the catalog capture reports each change, so parity cannot pass
   because the capture went blind.
5. Commit both the desired SQL and the reviewed incremental migration.

`pnpm db:verify` runs just the isolated historical replay, catalog capture, lint,
and SQL tests. `--keep` retains that disposable project and prints its cleanup
command. `pnpm db:schema:check --keep` retains failure artifacts only. Neither
checker accepts a hosted target or resets the normal developer stack. CI runs
these checks without cloud credentials and performs no deployment. On pull
requests, CI also fails if any migration file that exists on the base branch is
modified, deleted or renamed.

`packages/database/database-generated.types.ts` is generated from a clean
replay. To regenerate it, run `pnpm db:verify --keep`, then
`bash supabase-gen-types.sh --workdir <path printed by --keep>`, then run the
printed cleanup command. `pnpm db:verify --check-types` fails when the artifact
differs. CI does not run that check yet: the artifact predates several tables and
functions and the pinned CLI's newer output shape, so regenerate it in a
separate change that also typechecks the apps, then add `--check-types` to CI.

To use the schema in your normal local app, run `pnpm exec supabase start`,
then `pnpm exec supabase migration up --local`. A local `db reset --local`
erases local rows; use the isolated checker for verification.

Keep every historical migration immutable. The initial adoption adds no
migration: it must be a no-op against the existing 47-file history. Ordinary
DML, historical backfills, bucket rows, festival configuration rows, and local
personas remain in migrations/seeds. The independent schema comparison omits
only `storage.buckets` row data; Storage policies and permissions remain checked.
R2 is the current application media backend.

Do not use `db diff` for declarative authoring on this engine: it reads the live
database rather than the desired files. Direct Studio/SQL-editor changes do not
update declarations. To refresh the tree deliberately, export from a verified
clean replay with `db schema declarative generate --local --strict-coverage`;
never overwrite desired files from an arbitrary developer database.

[Supabase declarative schema guide](https://supabase.com/docs/guides/local-development/declarative-database-schemas)

## Release and backup gate

Before merging this adoption PR, create a fresh production database backup and
verify a restore locally, recording the project reference, UTC time, checksums,
and verification result privately. See [the backup runbook](BACKUP.md). The
local drill verifies data, not ownership, grants or Vault decryption; the
runbook lists what it does not prove.
Production had no physical backups or PITR at the start of this work. A local
seed database is not a production backup.

This PR does not deploy SQL, repair hosted migration history, or change hosted
configuration. The declarative export represents clean migration replay; hosted
platform versions and privileges can differ. Never apply a full generated
baseline or local platform privilege changes to an existing hosted database.
For future releases, confirm target migration history, inspect the exact pending
migration list and SQL, take and verify the backup, then use the established
release process to deploy reviewed forward migrations only.

`[experimental.webhooks]` supports replay of historical pg_net calls in the
shadow database. Do not run `supabase config push` with this local config: it
can also change hosted webhook and Auth settings.

## Deploying Edge Functions

Use the provided deployment script instead of running `supabase functions deploy` manually. There are two deployable functions, `push-notification` and `user-self-deletion`. There is no payment gateway: association contributions are manual PIX obligations that an association admin verifies by hand, so no Edge Function is involved in taking a payment.

- **Deploy all functions:**
  ```bash
  npm run deploy:functions
  ```

## Manual PIX Configuration

Configure the fixed PIX details on the association record in the database,
alongside the plan prices:

```sql
update public.organizations
set
  monthly_price_amount = 3500,
  monthly_pix_copy_paste = '<monthly-fixed-pix-copy-and-paste-code>',
  annual_price_amount = 36000,
  annual_pix_copy_paste = '<annual-fixed-pix-copy-and-paste-code>'
where slug = 'slac';
```

The payload is fixed per plan and is not generated per payment request.

## The Obligation and Claim Flow

Association billing has one model. Every amount a person owes is a **payment
obligation**; the app never invents a payment, it opens the obligation the
database already created.

1.  Submitting an association application through
    `submit_association_application(...)` writes one immutable revision and
    opens the `initial_admission` obligation for the first contribution.
2.  The app shows that obligation's fixed PIX QR code, read with
    `get_payment_obligation_instructions(obligation_id)` by the signed-in owner.
3.  After paying, the person files a **claim** — `claim_initial_payment(...)` for
    admission, `claim_recurring_payment(...)` for a later contribution — stating
    who made the transfer. The obligation moves to `under_review`.
4.  An association admin verifies the PIX by hand in the admin billing
    workspace. There are exactly two decisions, and both are atomic:
    - `approve_initial_claim(claim_id)` settles the obligation, admits the
      applicant, and opens the contribution schedule with its plan snapshot.
    - `reject_initial_claim(claim_id, reason)` is the single refusal command. It
      refuses the application, rejects the claim, voids the obligation and
      stores one required user-visible reason. Nothing is deleted: a correction
      is a brand new application, revision and obligation.

Recurring contributions use the matching
`approve_recurring_payment_claim` / `reject_recurring_payment_claim` pair.
Nonpayment never ends or suspends a membership — each missed contribution stays
a distinct owed obligation until an admin settles or voids it.

There is no automatic settlement and no provider webhook. Recurring
obligations are materialized by the `membership-billing-generate-obligations`
pg_cron job, which calls `generate_membership_billing_obligations()` hourly. It
creates every period whose availability date has arrived since admission, once,
and sends no notification. To inspect a run, query `cron.job_run_details`; to
see per-schedule failures, call `generate_membership_billing_obligations()` as
the database owner and read the rows whose `result` is `failed`. Calling it by
hand is safe: it only creates periods that are missing.

Association admins can send one person a push reminder about an open payment
from the admin billing workspace. `send_membership_payment_reminder(...)`
inserts a targeted row into `notifications`, and the existing database webhook
delivers it through the `push-notification` Edge Function. It refuses
broadcasts, people with nothing due or no registered device, and a repeat
within 20 hours.

The private push dispatcher reads `project_url` and
`notifications_webhook_key` from Supabase Vault and sends the webhook key in
the `apikey` header. The Vault entry must contain the Supabase secret API key
named `notifications_webhook` for the same project. Local databases without
those entries skip external delivery.

Admins can waive selected overdue recurring contributions of one person with
`waive_recurring_contributions(organization_id, user_id, obligation_ids, reason)`.
The command accepts up to 60 distinct contributions and a reason of 1 to 500
characters. It rejects settled charges, admission payments, charges not yet
overdue, and payments under review. A batch succeeds in full or changes nothing.
Admins may waive their own arrears; the audit records the acting admin.

A waived contribution becomes `void`, retains its original amount, and has an
immutable record in `payment_obligation_waivers`. It is no longer payable and
never counts as paid. Its schedule-period row stays in place so generation
cannot recreate the debt. Future contributions continue normally. There is no
undo command. The admin workspace reads the audit through
`get_billing_workspace_waivers(organization_id)`; clients cannot access the audit
table directly. These authenticated RPCs use `SECURITY DEFINER` intentionally
and check association-admin permissions before returning data or making changes.

## Anchor Reference Photos

Listed riggers of a rigged or unrigged event can attach one photo per anchor
(A and B) from the app. They are historical references, never proof that an
anchor is safe today. Planned events take no photos.

- `public.rig_setup_anchor_photo` holds one slot per event and anchor. A slot
  with no `object_id` means the riggers removed the photo from that event, so
  it no longer falls back to an older one there; other events keep theirs.
- `private.anchor_photo_objects` is the ledger of every uploaded R2 object
  pair. Its rows are never deleted, and cascades from deleted events or
  highlines only mark them `garbage`, so nothing is orphaned silently.
- Objects live under `anchor-photos/` in the shared R2 bucket: a full image
  (2048 px long edge, at most 500 KB) and a preview (512 px, at most 50 KB),
  both made on the phone. The generic `/api/storage` routes cannot touch that
  prefix.
- The web server publishes and removes photos (`/api/anchor-photos/*`). It
  signs each upload for its exact size and type, checks the stored objects
  are JPEGs within the limits, and only then calls the service-role
  functions, which check that the caller is a listed rigger. Clients can only
  read the metadata, and can no longer change an event's `riggers` or
  `highline_id`; dates and rig status stay editable by anyone signed in.

### Enabling uploads

Uploads stay paused until an operator sets a storage cap from a fresh
measurement of the whole Cloudflare account's R2 storage (every bucket,
including staging), taken from the R2 overview in the Cloudflare dashboard.
In the SQL editor, as `postgres`:

```sql
-- measured account-wide R2 storage in bytes; 20 uploads per account per day
select public.configure_anchor_photo_capacity(3200000000, 20);
```

The cap is `min(2 GB, 10 GB free allowance - 2 GB reserve - measured usage)`
plus what the feature already stores, in decimal bytes. A result of 0 keeps
uploads paused. Reservations count against the cap until they are committed
or swept. Re-measure monthly, and before raising anything. Viewing never
depends on the cap.

To pause uploads at any time:

```sql
update public.app_config
set value = jsonb_set(value, '{capacity_bytes}', '0')
where key = 'anchor_photos';
```

Cloudflare spending controls do not cover R2, and alerts do not stop usage,
so the cap only bounds what this feature stores; public reads are not capped.

### Cleanup

Replaced, removed, abandoned and cascaded objects are deleted right after a
replacement or removal, and by a daily sweep (`next/vercel.json` calls
`/api/anchor-photos/cleanup`). Set `CRON_SECRET` in the web app's environment;
without it the sweep stays off. To run it by hand:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" https://chooselife.club/api/anchor-photos/cleanup
```

### Taking a photo down

There is no report queue or moderator role. To take a photo down, find it
and empty its slot as `postgres`; the sweep then deletes its objects:

```sql
select p.id, p.setup_id, p.anchor, p.object_id, p.note, h.slug
from public.rig_setup_anchor_photo p
join public.highline h on h.id = p.highline_id
where h.slug = '<highline-slug>' and p.object_id is not null;

update public.rig_setup_anchor_photo
set object_id = null, note = null, updated_at = now()
where id = <slot id>;
```

Run the sweep by hand for an urgent takedown, then purge
`https://cdn.chooselife.club/anchor-photos/<object_id>.jpg` and
`.preview.jpg` from the Cloudflare cache.

### Monitoring

```sql
select state, count(*), sum(full_bytes + preview_bytes) as bytes
from private.anchor_photo_objects
group by state;
```

Rows that stay `garbage` with a growing `cleanup_attempts` mean R2 deletions
are failing.

## Cron Jobs

The old `daily-renewal-check` job is removed by the retained billing
reconciliation migration. The current declared jobs are the three festival jobs
and `membership-billing-generate-obligations`; preserve their definitions when
reviewing generated migrations.

## OAuth Configuration

1.  **Configure URL Redirects:**
    - In the Supabase dashboard (Auth > URL Configuration), add every app scheme from `expo/app.config.ts` to **Redirect URLs** (not the Site URL). Each app variant has its own scheme:
      - `com.bodok.chooselife://**` (production)
      - `com.bodok.chooselife.dev://**` (development builds)
      - `com.bodok.chooselife.preview://**` (preview builds)
    - Use `**`; a single `*` does not match `.` or `/`. A redirect URL that is not listed falls back to the Site URL, so the OAuth sheet opens the website instead of returning to the app.
    - This is a dashboard setting for the production and stage projects. `supabase/config.toml` only configures the local stack; do not `supabase config push` it to a remote project.
2.  **Enable Social Auth:**
    - Enable Google and Apple social login in the Supabase dashboard.
    - Apple's **Client IDs** must list every bundle ID that signs in natively: `com.bodok.chooselife`, `com.bodok.chooselife.dev`, and `com.bodok.chooselife.preview`.
    - Follow these guides:
      - [Setup Apple oAuth on EXPO](https://supabase.com/docs/guides/auth/social-login/auth-apple?queryGroups=platform&platform=react-native)
      - [Setup Google oAuth on EXPO](https://supabase.com/docs/guides/auth/social-login/auth-google?queryGroups=platform&platform=react-native)
    - [Use Auth locally](https://supabase.com/docs/guides/local-development/overview#use-auth-locally)
