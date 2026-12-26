# Lifeline architecture

> Every moment matters. Preserve your life, one memory at a time.

Status: Phase 1 (foundation), the web part of Phase 2 (UI foundation), Phase 3 (memories) and Phase 4 (timeline) are implemented. The Expo and Tauri skeletons of Phase 2 are not. Sections marked _planned_ describe agreed design, not existing code.

## 1. Overview

```
 apps/web (Next.js)   apps/desktop (Tauri + Vite)*   apps/mobile (Expo)*  +  Android widget*
        \                     |                            /
         \            packages/ui (React DOM)             /      packages/ui is not used by mobile,
          \                   |                          /       which has its own native components
           +---- packages/shared (types, Zod, dates) ---+
           +---- packages/database (typed Supabase) ----+
           +---- packages/sync-engine * ----------------+
                              |
                 local store (SQLite / IndexedDB)*
                              |  background sync
                 Supabase: Auth, Postgres + RLS, Storage
                                                            * planned
```

Principles:

- **The local database is the source of truth for the screen.** From Phase 5, screens read and write locally; Supabase is a replica that catches up in the background.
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
| Biome instead of ESLint + Prettier                                                   | One fast tool and one config.                                                                                                          |

## 2. Libraries

| Area            | Choice                                                                                                                  |
| --------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Monorepo        | pnpm workspaces, Turborepo, TypeScript, Biome, Vitest                                                                   |
| Web             | Next.js App Router, React, Tailwind CSS 4, `@supabase/ssr`                                                              |
| Validation      | Zod                                                                                                                     |
| State           | TanStack Query (async reads), Zustand (zoom, selection, filters) — _Phase 2–4_                                          |
| Timeline editor | DOM cards with a custom date scale; pointer events for moving and resizing, HTML drag and drop for new things and files |
| Desktop         | Tauri 2, `tauri-plugin-sql` (SQLite), `tauri-plugin-fs`, `tauri-plugin-dialog` — _Phase 4–5_                            |
| Mobile          | Expo, Expo Router, `expo-sqlite`, `expo-image-picker`, `expo-secure-store`, FlashList — _Phase 2–5_                     |
| Widget          | `react-native-android-widget` — _Phase 6_                                                                               |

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

## 4. Offline synchronization (_Phase 5; the schema already supports it_)

### Writing

1. In one local transaction: apply the change to the local table and append an entry to the `outbox` table.
2. The screen updates from the local table immediately. Nothing waits for the network.
3. The sync engine drains the outbox when connectivity returns, on app start, and periodically while online.

### Pushing

- New rows are inserted with `on conflict (id) do nothing`, so repeating an interrupted push is harmless.
- Updates are conditional on the version last seen: `update … where id = :id and revision = :base_revision`. Zero rows updated means another device got there first, which is a conflict.
- Several edits to one row collapse into one outbox entry.
- Files upload separately from rows. The row syncs first, then the file, then `uploaded_at` is set.
- Failures retry with exponential backoff and jitter. Permanent errors (validation, permission) are parked and shown to the user, not retried forever.

### Pulling

Each device stores the highest `revision` it has seen and asks for `revision > cursor`.

`revision` comes from a **per-user counter row**, not a sequence. A plain sequence has a gap problem: transaction A takes 5, B takes 6 and commits first, a device pulls up to 6, then A commits and 5 is never seen. Updating the counter row locks it until commit, so one user's revisions become visible in order.

### Conflicts

The engine keeps the last synced copy of each row and performs a three-way merge:

1. Fields changed on only one side are merged automatically.
2. If both sides changed the same field, the later `edited_at` wins, and the losing text is kept in a local history so it can be restored. Personal writing is never silently discarded.
3. If one side deleted and the other edited, the edit wins and the memory is restored.
4. Two devices creating the same tag name offline are merged into the existing tag.

### Platform adapters

`packages/sync-engine` depends on small interfaces (`LocalStore`, `RemoteStore`, `FileStore`, `Connectivity`), so the logic is tested without a device.

| Platform | LocalStore                        | Files                   |
| -------- | --------------------------------- | ----------------------- |
| Android  | `expo-sqlite`                     | app documents directory |
| Windows  | SQLite through `tauri-plugin-sql` | app data directory      |
| Web      | IndexedDB                         | IndexedDB blobs         |

## 5. Applications

**Web** — `apps/web`: public auth routes; authenticated routes for timeline, calendar, memories, photo archive, collections and settings.

**Desktop** — sidebar ("the index"), horizontal timeline board, slide-over memory detail and floating tool bar, as in Figma frames 01–03. Shares feature components with web and adds native file dialogs, drag-in from Explorer and SQLite.

**Mobile** — designed separately (Figma frames 04–06): vertical timeline with newest first, quick add as a single form, and calendar. The Figma frames have no bottom navigation, while the brief asks for one; Phase 2 adds it in the same visual style.

### Timeline rendering

- One pure function pair, `dateToX` and `xToDate`, defines the scale in pixels per day. Zoom only changes that number and keeps the date under the cursor fixed.
- Tick density (years, months, days) follows pixels per day.
- Every card gets a row once per zoom level. Only cards near the viewport are mounted, so 5,000 memories scroll smoothly. Where all rows are full, cards share a counted stack, which opens as a list.
- Intervals are packed into lanes by a greedy algorithm so bars never overlap. A period without an end reaches today.
- Approximate dates move and resize by whole months or years.
- A change is shown at once and saved behind. If saving fails, the memory goes back and the person is told.
- Phones render a different component, `VerticalTimeline`, which adds memories as you scroll.

The free-form "workspace" board in the Figma file is not in the brief and has not been built.

## 6. Android widget (_Phase 6_)

A real home-screen widget, registered in the manifest as an `AppWidgetProvider` and drawn by the launcher from `RemoteViews`. `react-native-android-widget` provides the native provider and an Expo config plugin, with the layout written in TypeScript.

- **Content:** date, short greeting, prominent "Add memory" button. It refreshes daily.
- **Tap:** opens `lifeline://quick-add?source=widget`, a standalone screen with date (today), description, optional photo and Save.
- **Save:** writes to SQLite and the outbox, then closes. It works offline.
- **Constraint:** widgets cannot contain text fields, which is why capture opens a screen. The app needs a development build, because Expo Go cannot host widgets.
- **Fallback:** if the library limits us, replace the provider with a Kotlin Glance widget in a local Expo module. The deep link and capture screen stay the same.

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

## 8. Phases

| Phase            | Outcome                                                               |
| ---------------- | --------------------------------------------------------------------- |
| **1 Foundation** | Monorepo, schema, RLS, shared models, web authentication              |
| 2 UI foundation  | Design system, shell, dark mode, Expo and Tauri app skeletons         |
| 3 Memories       | CRUD, photo upload, collections, tags, search                         |
| 4 Timeline       | Horizontal editor, mobile vertical timeline, zoom, drag, resize       |
| 5 Offline        | Local databases, outbox, sync, conflict handling                      |
| 6 Widget         | Android home-screen widget and quick capture                          |
| 7 Production     | Performance, accessibility, backup and export, installers, deployment |

To keep Phase 5 from becoming a rewrite, Phase 3 already routes every read and write through a `MemoryRepository` interface. Phase 5 replaces its implementation, not its callers.
