# Lifeline

A private digital archive of a whole life: memories, photographs and notes on one timeline.

_Every moment matters. Preserve your life, one memory at a time._

It runs as a website, a Windows app and an Android app with a home-screen widget. The two apps work without a connection and without an account, and sync when you sign in. [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) explains the design.

## Run the website locally

You need Node 22+ and pnpm 10. Copy `apps/web/.env.example` to `apps/web/.env.local`, then:

```sh
pnpm install
pnpm dev
```

Open http://localhost:3000. It uses the online Supabase project, so you see the same memories as on the live website, and **changes made here are real**.

## Windows app

The installer is made on GitHub: open **Actions → Windows app**, choose the latest run and download `lifeline-windows`. It isn't signed, so Windows shows a warning the first time. Choose "More info", then "Run anyway".

To build it yourself, install [Rust and the Visual Studio build tools](https://tauri.app/start/prerequisites/), then:

```sh
pnpm --filter @lifeline/desktop dev:desktop     # development
pnpm --filter @lifeline/desktop build:desktop   # installer
```

Your archive is in `%APPDATA%\app.lifeline.desktop`.

`pnpm --filter @lifeline/desktop test:app path/to/lifeline.exe` drives a built app next to the local Supabase, with a temporary archive.

## Android app

Open **Actions → Android app**, choose the latest run and download `lifeline-android`. Copy `lifeline.apk` to the phone, open it and allow the installation. Then go to **Settings → Put the widget on my home screen**.

To build it yourself, install Android Studio, connect a phone with USB debugging, then:

```sh
pnpm --filter @lifeline/mobile android
```

Expo Go does not work, because it has no widgets.

The APK is signed with the public debug key from the Expo template. That is fine for your own phone. Make [your own key](https://reactnative.dev/docs/signed-apk-android) before you give the app to others.

## Use the apps with your account

Create the account on the website. The apps only sign in. The server is built in, and nobody who uses the app sees it. Its address and publishable key come from:

- on GitHub, with the repository variables `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`
- locally, with the `.env.local` file of each app, copied from its `.env.example`

An app built without them asks for a server on the sign-in form. The app tests need such a build. For Android, `apps/mobile/e2e/repack.sh lifeline.apk lifeline-test.apk` makes one from a finished APK, if `apps/mobile/.env.local` is not there.

A phone reaches a Supabase on your computer at `http://` and the computer's address on your network, such as `http://192.168.1.20:54321`.

## Commands

The tests create and delete accounts, so they use a separate Supabase on your computer and refuse any other. It needs Docker, about 5 GB of disk space, and `pnpm db:start`. The apps do not use it.

| Command                                    | What it does                                                                      |
| ------------------------------------------ | --------------------------------------------------------------------------------- |
| `pnpm lint`, `pnpm format`                 | Check or fix code style                                                           |
| `pnpm typecheck`                           | Type-check every package                                                          |
| `pnpm test`                                | Unit tests                                                                        |
| `pnpm test:integration`                    | Database, security and Storage tests against local Supabase                       |
| `pnpm test:e2e`                            | Builds the website for local Supabase and tests it in Microsoft Edge              |
| `pnpm --filter @lifeline/desktop test:e2e` | The Windows app's screens, in Edge                                                |
| `apps/mobile/e2e/run.sh lifeline-test.apk` | Uses the Android app in a running emulator, next to local Supabase. Needs Maestro |
| `pnpm db:reset`                            | Recreate the **local** database from migrations and seed data                     |
| `pnpm exec supabase migration up`          | Apply new migrations and keep the local data                                      |
| `pnpm db:types`                            | Regenerate `database.types.ts` after changing the schema                          |
| `pnpm db:stop`                             | Stop local Supabase                                                               |

## Layout

```
apps/web              Website, Next.js
apps/desktop          Windows app, Tauri
apps/mobile           Android app and widget, Expo
packages/shared       Models, validation and date logic
packages/database     Typed Supabase access and database tests
packages/sync-engine  Local database, sync, conflicts
packages/features     Screens and forms shared by the web and desktop apps
packages/ui           Design tokens, Figma icons and React components
supabase              Migrations, seed data, email templates, local settings
docs                  Architecture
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
   - Set the site URL to your web address, and add that address followed by `/**` to the redirect URLs.
   - Set the minimum password length to 10.
   - Add an SMTP provider before other people sign up. Supabase's built-in sender only writes to members of your Supabase team, and only a few times an hour.
   - Optional, and only with your own SMTP provider or a paid plan: paste `supabase/templates/confirmation.html` and `recovery.html` into the "Confirm signup" and "Reset password" templates. The standard emails work too, but their links only sign you in when opened in the browser that asked for them.
4. Set the two variables from `apps/web/.env.example` wherever the website is hosted.

Never put the secret or `service_role` key in an app. Nothing here needs it except the local tests, which read it from the local stack.

## Put the website online

Any host for Next.js works. With [Vercel](https://vercel.com):

1. Import this repository and choose `apps/web` as the root directory.
2. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
3. Deploy, then set the site URL in Supabase to the new address.
4. Choose the function region closest to the database.

The website is at <https://lifeline-three-beta.vercel.app>. Pushing does not update it. To publish what is in this folder:

```sh
npx vercel deploy --prod
```

## Keep your memories safe

**Settings → Backup** saves everything in one ZIP file, in all three apps. It isn't encrypted. Keep one outside your computer.
