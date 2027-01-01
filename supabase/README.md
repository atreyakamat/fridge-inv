# LabVault on Supabase

The web app and the Android app talk to Supabase directly. There is no server to run.

| Part | Where |
|---|---|
| Tables (private `lv` schema, no direct access) | `migrations/0001_labvault.sql` |
| Rules and permissions, behind `public.lv_api` | `migrations/0002` to `0004` |
| Creating, editing and deleting sign-ins | `functions/lab-users` |
| Tests for plain PostgreSQL | `tests/` |

## New project

1. Apply the migrations in order (`supabase db push`, or paste each into the SQL editor).
2. Deploy the function: `supabase functions deploy lab-users --no-verify-jwt` (it checks the caller itself).
3. Put the project URL and publishable key in `frontend/src/config.ts`.
4. In the dashboard, turn off **Authentication > Sign In / Providers > Allow new users to sign up**.
5. Open the app and create the first administrator straight away: until one exists, whoever opens the app can.

People sign in with a username. Supabase Auth stores it as `<username>@users.labvault.invalid`, so it cannot send
password-reset emails; an administrator sets a new password from **Users**.

The `backend/` folder and Docker files are the previous self-hosted version. They are no longer used by the app.
