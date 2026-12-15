# Nebi client prototype — Projects

Clickable prototype of the reworked Nebi **client** UI (post 2026-09-04 architecture pivot): Projects list, Create project, and the tab-less project details screen with the version rail, Create new version and Publish. Started 2026-09-25 from the Figma frames listed in `src/figma-map.json`.

Earlier prototypes (pre-pivot) are in `../_archive/`. Don't build on them.

## Run

```sh
npm install
npm run dev
```

Opens on http://localhost:5173 at the Projects list. `/screens` lists every screen in scope, whether it's built, and a link to its Figma frame.

Built so far (every frame in Figma section `01 Projects` `1811:17438`, as of 2026-09-28):
- **Projects list** (`1774:2940`); clicking anywhere on a row opens the project. With the New project split button (`2310:19662`) and both **empty states**: not connected (`1774:15524`) and connected (`2314:9604`). Open them with `/?scenario=empty-not-connected` or `/?scenario=empty-connected`; `/?scenario=default` restores the sample data.
- **Create project** (`1811:19075`): the form (`2309:16943`) and the pixi.toml editor (`2675:8526`) on one page at `/projects/new` (`?mode=toml`), entries carried across when switching, a discard dialog on Cancel (`2671:8341`), and Create / Create and install landing on the new project (the form is replaced in history).
- **Project details** (`2898:9525`, `2903:8908`) after the 2026-09-28 consistency pass: 36px page padding, title + meta → description → status card, and rail rows that follow the live `Version row` component (`2931:11315`). The version list and the version details scroll separately; the rail's heading, notices and search stay put. Includes install (`2925:10612`), uninstall (`2923:24190`), push and in sync (`2925:25499`: "Pushing…", then the server marker slides into the laptop's row, the pair turns green, and the notice collapses), pull when the server is ahead (`2917:24512`) and the pixi.toml viewer.
- Both create pages keep the Cancel / Create bar stuck to the bottom of the window.
- **Create new version** (`2914:9164`) at `/projects/:id/new-version?from=N`, with the older-version confirmation (`2916:9418`). Tags move off older versions, invalid tags show the "must start with a letter" error, and "Suggested from your changes" fills the description from the package diff. Saving lands on the new version with the fading highlight and the "Version N created" toast with Push to server (`2925:11253`).
- **Tags on this machine** (Figma `05 Tags` in the conflict section, 2026-12-15): an Outline xs **Edit tags** button right after a version's tags opens a menu (NDS Input, a check per tag, "Add tag …") that adds, moves or removes tags as you click, without making a version (`3493:69634`, `3493:69742`, `3493:69825`); a changed tag on a version that's on the server is dashed with a tooltip saying where the server has it, and Push to server pushes tags alone (`3485:64313`); **Tags differ from the server** banner and dialog with Keep mine / Use the server's, from the banner (`3486:29981`, `3488:28752`) or a refused push (`3488:30024`); a long tag list scrolls (`3488:31261`). Scenarios on `/screens`: `tags-not-pushed`, `tags-differ`, `tags-differ-many`, `tag-conflict`.
- **Publish** (`2969:13055`, the simplified copy): one switch per registry, Edit for repository:tag before the first publish, and a warning only on a published row being switched off.
- **Jobs** (section `05 Jobs` `2399:6910`, 2026-09-29): the list at `/jobs` (`2399:7084`) with search, Status / Job type / Project filters (the Project menu has its own search, `2764:13743`), Started sorting and the row menu (`2429:7793`); and one job at `/jobs/:id`, failed (`2431:7330`) or running (`2435:7405`: the log streams in, the duration ticks, Cancel job). Log search highlights matches; Copy and Download work. Job types, statuses and Nebi's own log lines come from `internal/models/job.go`, `internal/executor/local.go` and `internal/worker/worker.go` in nebari-dev/nebi. Installing, uninstalling, creating a project and creating a version add live jobs; the install strip's View log and the pull toast's View in Jobs open them.
- **Server** (section `02 Server` `1811:17495` and `04 Import / Install Flows` `2371:28894`, nebi#739 chunks 4 and 7, 2026-12-14) at `/server`: one row of Connected to / Signed in as / Last synced with a red Disconnect (`2512:15552`); the project list with Owners (two names, then "+N" with a tooltip), Your role and the latest version's description, who pushed it and when; "On this machine (N)" with Open project (a menu of the copies when there are two, `3458:26898`) and Import another copy. Connect has no auth toggle: every host opens the browser sign-in with a code and a countdown (Open sign-in page stands in for confirming it), `…down…` can't be reached, `notnebi…` isn't a Nebi server (`3399:26572`). State: sign-in expired (`3401:26625`, import and Manage access disabled). The no-sign-in state (`3401:26915`) was parked on 2026-12-14 (a server always has sign-in); it's off `/screens` and out of Connect. Import, Import and install and Import another copy dialogs with their toasts (`2371:28829`, `3401:27541`, `2371:29195`). On a project page: Unlink from server left of Share (`3453:27235`), and the first push of an unlinked project, which always asks for the name on the server, pre-filled with the local name (#739 Q6 B: `3401:27608`, changed `3493:70277`, no name `3493:70311`; `sandbox` is taken on the server, so the field turns red in place, `3401:27678`).

Not built: the Publish after-save results state (`2922:10106`, still on the old copy), and anything not designed yet (Filters, Delete project). Those buttons show an "isn't in the prototype yet" toast. State is in memory, so a reload resets the sample data (`src/data/sample.ts`).

Deployed on Vercel from the `main` branch of `smeragoel/nebi-client-prototype`; every push redeploys.

## Stack

- React 19 + Vite + TypeScript, React Router for screen-to-screen links.
- **Nebari Design System (NDS)** components from the `@nebari` shadcn registry (`components.json`). They live in `src/components/ui/` and the theme tokens in `src/index.css`. Storybook: https://nebari-dev.github.io/nebari-design/
- Tailwind v4, using NDS token classes (`text-foreground`, `bg-muted`, `border-border` …). **No raw hex values or Tailwind palette colours** — if a token is missing, raise it on nebari-design rather than hard-coding.
- Fonts: Geist (sans) and IBM Plex Mono (code), per NDS.

`@base-ui/react` is pinned to **1.6.0** to match nebari-design's lockfile; 1.8.0 breaks the toast types. Bump it only when nebari-design does.

## Updating NDS components

```sh
npx shadcn@latest add @nebari/<name> --overwrite
```

This overwrites local edits to that component. Keep prototype-specific changes in `src/components/` (outside `ui/`), not in the NDS files.

## Layout

```
src/
  components/ui/   NDS components (registry-managed)
  components/      prototype-specific pieces
  screens/         one file per screen; add a route in App.tsx and a `path` in screens/Start.tsx
  components/details/  rail, panel and Publish dialog for project details
  components/form/     fields shared by Create project and Create new version
  state/store.tsx  shared in-memory state (install, uninstall, push, pull)
  data/sample.ts   sample projects, versions and packages
  figma-map.json   screen → Figma node IDs (file Wu8VTFA5IO5BjbvifZJMyZ)
```
