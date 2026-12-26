# Lifeline architecture

> Every moment matters. Preserve your life, one memory at a time.

Status: all seven phases are built. What still needs a person, such as a hosted Supabase project, is listed in the README.

## 1. Overview

```
 apps/web (Next.js)     apps/desktop (Tauri + Vite)     apps/mobile (Expo) + Android widget
        \                  /            |                     |
         packages/features + packages/ui |                     |   own native components
                  (React DOM)            |                     |
        |                                +--- packages/sync-engine ---+
        |                                         |
        |                           SQLite and files on the device
        |                                         |  background sync
        +---- packages/database (Supabase, backup) +
              packages/shared (types, Zod, dates)
                              |
                 Supabase: Auth, Postgres + RLS, Storage
```

Principles:

- **In the apps, the local database is what the screen shows.** The Windows and Android apps read and write locally, also without an account. Supabase catches up in the background. The website works directly with Supabase and needs a connection.
- **Business logic lives in packages**, with no React and no platform imports. Apps contain screens and platform adapters.
- **No services of our own.** Clients talk directly to Supabase, and Row Level Security is the authorization layer.

### Key decisions

| Decision                                                                             | Why                                                                                                                                    |
| ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| Desktop is Vite + Tauri, sharing `packages/ui`, rather than wrapping the Next.js app | Tauri needs static files. The web app relies on server features (cookie sessions, server actions) that a static export cannot provide. |
| Figma "Paper & ink" palette, not the green and beige in the brief                    | The Figma file is the more specific source. Colours are tokens in `packages/ui/src/tokens.css`.                                        |
| Night colours are ours; the theme is kept in a cookie                                | Figma has no dark design. With a cookie, the first HTML already has the right colours, so there is no flash.                           |
| Client-generated UUIDs                                                               | A memory has its final identity offline, so retries cannot create duplicates.                                                          |
| Soft deletes (`deleted_at`)                                                          | Other devices must learn about a deletion. Clients have no `DELETE` privilege.                                                         |
| `date` columns and `YYYY-MM-DD` strings, never `Date` objects                        | Avoids a birthday moving by a day across timezones.                                                                                    |
| `date_precision` (`day`, `month`, `year`), added to the brief's schema               | "2010–2016: Primary education" has no exact days, and early memories rarely do.                                                        |
| The website stays online-only                                                        | It is the way in from any computer, often a shared one, where a full copy of a private archive should not stay behind.                 |
| The apps can be used without an account                                              | An archive should not depend on a server. Signing in later sends everything that was written before.                                   |
| SQLite and files are reached through small Rust commands, not Tauri plugins          | The window can only do what the app needs. The plugins cannot run several statements in one transaction.                               |
| Biome instead of ESLint + Prettier                                                   | One fast tool and one config.                                                                                                          |

## 2. Libraries

| Area            | Choice                                                                                                                  |
| --------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Monorepo        | pnpm workspaces, Turborepo, TypeScript, Biome, Vitest                                                                   |
| Web             | Next.js App Router, React, Tailwind CSS 4, `@supabase/ssr`                                                              |
| Validation      | Zod                                                                                                                     |
| State           | TanStack Query (async reads), Zustand (zoom, selection, filters)                                                        |
| Timeline editor | DOM cards with a custom date scale; pointer events for moving and resizing, HTML drag and drop for new things and files |
| Desktop         | Tauri 2, `rusqlite` with SQLite built in                                                                                |
| Mobile          | Expo, Expo Router, `expo-sqlite`, `expo-file-system`, `expo-image-picker`, `expo-background-task`                       |
| Widget          | `react-native-android-widget`                                                                                           |

No drag-and-drop library is used either. Dragging here means turning pixels into dates while the board scrolls under the pointer, which the available libraries do not do for us.

The timeline uses DOM elements, not a canvas library. Cards contain text, images and form controls that need to be selectable and accessible, and only the visible date window is mounted, so the element count stays small.

## 3. Database

```
auth.users 1─1 profiles
auth.users 1─* memories  *─1 categories
                memories 1─* attachments ── file in Storage
                memories *─* tags   (through memory_tags)
auth.users 1─* sync_metadata   (one row per device)
```

| Table                 | Notes                                                                                                                                           |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `profiles`            | Created by a trigger on sign-up. `birthday` anchors the start of the timeline.                                                                  |
| `memories`            | `memory_type` enum, `start_date`, optional `end_date`, `date_precision`, `metadata` JSONB for layout. A `period` with no `end_date` is ongoing. |
| `categories`          | Shown as "Collections" in the interface.                                                                                                        |
| `tags`, `memory_tags` | Many-to-many. Links are tombstoned like everything else.                                                                                        |
| `attachments`         | `uploaded_at` is null until the file itself has reached Storage.                                                                                |
| `sync_metadata`       | Per-device sync cursor and status.                                                                                                              |

Every synced table also has `edited_at` (client clock, when the person made the edit), `updated_at` (server clock), `deleted_at` and `revision`.

**Same-owner integrity.** Child tables use composite foreign keys such as `(memory_id, user_id) → memories (id, user_id)`. A row cannot reference another user's memory even if a policy were wrong.

**Security.** RLS is enabled on every table with `auth.uid() = user_id` policies for `authenticated`; `anon` has no table privileges. Files are in a private bucket under `{user_id}/{memory_id}/{attachment_id}.{ext}`, and Storage policies compare the first folder with `auth.uid()`. Frontends only use the publishable key.

### Saving memories

- Every read and write goes through `MemoryRepository` in `packages/database`. Pages read with it on the server. Changes are made in the browser and go straight to Supabase, so a 50 MB video does not pass through the web server.
- A new memory keeps one id for as long as the form is open, so pressing Save again after a lost connection finishes the same memory.
- An edit is saved only if the memory is still at the `revision` that was opened. Otherwise the person is told, and nothing is overwritten.
- A file is uploaded before its row is written. An interrupted upload leaves no memory pointing at a missing photograph.
- The browser makes a small preview (`preview_path`, at most 900 px) of each photo, or of the first frame of a video. Cards show previews and the memory page links to the original.
- `/media/{path}` checks the session and redirects to a signed link that lasts one hour.
- Deleting a memory hides it and keeps its files, so it can be undone. Removing one photograph from a memory deletes the file for good.
- HEIC photos are refused on the web, because browsers cannot show them.

## 4. Offline synchronization

`packages/sync-engine` is used by the Windows and Android apps.

### Writing

1. In one SQLite transaction, the change is applied to the local row, which is marked as waiting. The row is its own queue entry, so ten edits are sent once.
2. The screen reads the local rows again and shows the change. Nothing waits for the network.
3. The engine sends what is waiting at once when there is a connection, when the connection returns, when the app starts and now and then while it is open. Android also starts it in the background when the app is closed.

Files are stored in the app's private folder under `{memory}/{attachment}.{ext}`. A file is written next to its place first and then moved, so a crash cannot leave half a photograph.

### Pushing

- Words go first, then files, up to four at a time.
- New rows keep the id they got on the device, so repeating an interrupted push cannot make copies.
- An update only succeeds if the row on the server is still at the `revision` last seen here. Otherwise another device was first, and the two versions are merged.
- Failures are retried with growing pauses. Something the server refuses for good is put aside and shown, and does not hold up the rest.

### Pulling

Each device stores the highest `revision` it has seen and asks for what came after it. `revision` comes from a **counter row per person**, not from a sequence. With a sequence, transaction A takes 5, B takes 6 and commits first, a device reads up to 6, then A commits and 5 is never seen. Updating the counter row locks it until commit, so revisions become visible in order.

The phone keeps previews of everything and fetches an original when it is opened. The computer keeps the originals too.

### Conflicts

The engine keeps the last synced copy of each row and merges three ways:

1. Fields changed on only one side are combined.
2. If both sides changed the same field, the later edit wins. The other text is kept in the local `history` table.
3. If one side deleted and the other edited, the edit wins and the memory comes back.
4. Two devices that make the same tag offline end up with one tag.

### Accounts

- The archive on a device belongs to the first account that synced it. After signing in to another account nothing is synced until the person chooses, so two archives never mix.
- Signing out keeps the archive on the device.
- The server's address must be `https`, or `http` on the person's own network. A `secret` or `service_role` key is refused.

### What each platform provides

| Interface      | Windows                           | Android                        |
| -------------- | --------------------------------- | ------------------------------ |
| `SqlDatabase`  | `rusqlite`, through Rust commands | `expo-sqlite`                  |
| `FileStore`    | app data folder, through Rust     | `expo-file-system`             |
| `Connectivity` | the window's online events        | `expo-network`, and app return |

The same tests run the engine against a fake server, where the connection breaks at every request and three devices edit at random, and against a real local Supabase.

### Backup

`packages/database/src/backup.ts` writes one ZIP file with `archive.json` and every original. All three apps can save and restore it. Restoring makes new memories and skips those that are already there, so it can also move an archive to another account. The file is not encrypted.

## 5. Applications

**Web** — `apps/web`: public auth routes; authenticated routes for timeline, calendar, memories, photo archive, collections and settings.

**Desktop** — `apps/desktop`: the same screens as the website, from `packages/features`, in a Tauri window. Files come from the file dialog or from Explorer. The archive is in `%APPDATA%`, next to its files.

**Mobile** — `apps/mobile`: designed separately, with native components (Figma frames 04–06): vertical timeline with newest first, one form to add a memory, calendar, gallery, search and settings. The bottom bar is from the brief, in the style of Figma. Colours come from the same palette, and icons are generated from the same Figma files with `scripts/marks.mjs`. An optional reminder in the evening is made on the phone itself.

### Timeline rendering

- One pure function pair, `dateToX` and `xToDate`, defines the scale in pixels per day. Zoom only changes that number and keeps the date under the cursor fixed.
- Tick density (years, months, days) follows pixels per day.
- Every card gets a row once per zoom level. Only cards near the viewport are mounted, so 5,000 memories scroll smoothly. Where all rows are full, cards share a counted stack, which opens as a list.
- Intervals are packed into lanes by a greedy algorithm so bars never overlap. A period without an end reaches today.
- Approximate dates move and resize by whole months or years.
- A change is shown at once and saved behind. If saving fails, the memory goes back and the person is told.
- Phones render a different component, `VerticalTimeline`, which adds memories as you scroll.

The free-form "workspace" board in the Figma file is not in the brief and has not been built.

## 6. Android widget

A real home-screen widget, registered in the manifest as an `AppWidgetProvider` and drawn by the launcher. `react-native-android-widget` provides the native part. The layout is in `apps/mobile/src/widget.tsx`.

- **Content:** a greeting, the date and an "Add memory" button, in light and dark. Android refreshes it every half hour, and so does opening the app.
- **Tap:** opens `lifeline://quick-add?source=widget`, a screen with the date (today), description, optional photographs and Save.
- **Save:** writes to SQLite and goes back to the home screen. It works offline.
- **Limits:** widgets cannot contain text fields, which is why capture opens a screen. Expo Go cannot show widgets, so it needs a real build.

## 7. UI component hierarchy

```
packages/features            React, no Next.js. Used by web and desktop.
├─ PlatformProvider          what differs per app: repository, file addresses, links, navigation
├─ AppShell                  IndexNav and TimelineIndex (years, collections, tags), BottomNav
├─ Page                      header, board and footer
├─ TimelineScreen
│  ├─ TimelineBoard          axis, period bars, cards, floating tools
│  ├─ Inspector              details, form, or a pile of memories to choose from
│  └─ VerticalTimeline       phones
├─ MemoryForm                FileField, TagField, sticker picker
├─ MemoryDetails, MemoryActions
└─ MemoryGrid, CollectionManager

packages/ui                  Button, fields, Icon, Sticker, Wordmark, TapedPhoto, PaperNote, MemoryCard
```

## 8. Builds and tests

| What                 | Where                                                                                                                                 |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Windows installer    | `.github/workflows/desktop.yml` builds it and runs the Rust tests                                                                     |
| Android APK          | `.github/workflows/android.yml` builds it, installs it in an emulator next to a local Supabase, and uses the app and the widget there |
| Website              | Playwright on the production build, including axe for WCAG 2.2 AA in light and dark, and an archive of 5,000 memories                 |
| Windows app's window | Playwright, with a stand-in for the Rust commands that uses SQLite in Node                                                            |
| Database             | Integration tests of every policy, trigger and Storage rule                                                                           |

The two apps are built for `main`, for tags such as `v1.0.0` (GitHub ignores the path filters for tags) and by hand. Lint, type checks and unit tests run on every push. An Android build takes about half an hour. `apps/mobile/e2e/repack.sh` puts changed TypeScript into a finished APK in a minute, for trying something in the emulator. It signs with a throwaway key, so don't install the result on your phone.

The tabs of the Android app are a `Slot` with our own bar. The `Tabs` component of Expo Router 58 drew nothing in the release build.
