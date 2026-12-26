# Lifeline

A private digital archive of a whole life: memories, photographs and notes on one timeline.

_Every moment matters. Preserve your life, one memory at a time._

**Status:** Phase 4 of 7. The web app has the horizontal timeline editor, a vertical timeline for phones, and memories with photographs, videos, collections and tags. Offline use, the desktop app and the Android app are still to come. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the design and phases.

## Run it locally

You need Node 22+, pnpm 10 and Docker. The Supabase images take about 5 GB of disk space.

```sh
pnpm install
pnpm db:start
```

Copy `apps/web/.env.example` to `apps/web/.env.local`. Fill in the publishable key shown by `pnpm exec supabase status`, then:

```sh
pnpm dev
```

Open http://localhost:3000 and create an account, or use the demo account: `demo@lifeline.test` / `lifeline-demo`. Emails sent locally appear at http://localhost:54324.

## Commands

| Command                            | What it does                                                  |
| ---------------------------------- | ------------------------------------------------------------- |
| `pnpm lint`, `pnpm format`         | Check or fix code style                                       |
| `pnpm typecheck`                   | Type-check every package                                      |
| `pnpm test`                        | Unit tests                                                    |
| `pnpm test:integration`            | Database, security and Storage tests against local Supabase   |
| `pnpm build`, then `pnpm test:e2e` | Browser tests, using Microsoft Edge                           |
| `pnpm db:reset`                    | Recreate the **local** database from migrations and seed data |
| `pnpm exec supabase migration up`  | Apply new migrations and keep the local data                  |
| `pnpm db:types`                    | Regenerate `database.types.ts` after changing the schema      |
| `pnpm db:stop`                     | Stop local Supabase                                           |

## Layout

```
apps/web            Next.js web app
packages/shared     Models, validation and date logic
packages/database   Typed Supabase access and database tests
packages/features   Screens and forms shared by the web and desktop apps
packages/ui         Design tokens, Figma icons and React components
supabase            Migrations, seed data, email templates, local settings
docs                Architecture
```

## Connect a hosted Supabase project

1. Create a project at [supabase.com](https://supabase.com).
2. Link it and apply the migrations. Seed data stays local.

   ```sh
   pnpm exec supabase login
   pnpm exec supabase link --project-ref YOUR_PROJECT_REF
   pnpm exec supabase db push
   ```

3. In the dashboard, under **Authentication**:
   - Set the site URL to your web address.
   - Set the minimum password length to 10.
   - Paste `supabase/templates/confirmation.html` and `recovery.html` into the "Confirm signup" and "Reset password" templates. The default templates do not work with this app's `/auth/confirm` route.
   - Add an SMTP provider before relying on email. The built-in sender is heavily limited.
4. Set the two variables from `.env.example` wherever the web app is hosted.

Never put the secret or `service_role` key in an app. Nothing here needs it except the local tests, which read it from the local stack.
