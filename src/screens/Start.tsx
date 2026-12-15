import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import figmaMap from '@/figma-map.json'

const FIGMA_FILE = `https://www.figma.com/design/${figmaMap.fileKey}/Nebi-UI`

// Index of screens this prototype will cover. Add a `path` once a screen is built.
const screens: { name: keyof typeof figmaMap.screens; label: string; path?: string }[] = [
  { name: 'ProjectsList', label: 'Projects list', path: '/?scenario=default' },
  { name: 'NeedsAttention', label: 'Projects list: Project_1 needs attention (out of sync)', path: '/?scenario=conflict' },
  { name: 'OlderInstalledOnPurpose', label: 'Projects list: an older version installed on purpose, no Install latest (oci_registry)', path: '/?scenario=older-installed' },
  { name: 'NewerAfterOlderInstalled', label: 'Projects list: a newer version arrived after that, Install latest is back (oci_registry)', path: '/?scenario=newer-after-older' },
  { name: 'EmptyNotConnected', label: 'Projects list: empty, not connected to a server', path: '/?scenario=empty-not-connected' },
  { name: 'EmptyConnected', label: 'Projects list: empty, connected to a server', path: '/?scenario=empty-connected' },
  { name: 'NewProjectMenu', label: 'New project split button', path: '/' },
  { name: 'CreateProject', label: 'Create project: form', path: '/projects/new' },
  { name: 'CreateProjectToml', label: 'Create project: pixi.toml editor', path: '/projects/new?mode=toml' },
  { name: 'DiscardNewProject', label: 'Discard new project (Cancel with entries)', path: '/projects/new' },
  { name: 'ProjectDetailsInstalled', label: 'Project details: installed version selected', path: '/projects/project-1?v=7' },
  { name: 'ProjectDetailsOtherVersion', label: 'Project details: other version selected', path: '/projects/project-1?v=5' },
  { name: 'VersionRow', label: 'Version row (live component, used in the rail)', path: '/projects/project-1' },
  { name: 'Installing', label: 'Installing (Install on version 5)', path: '/projects/project-1?v=5' },
  { name: 'InSync', label: 'In sync (Push)', path: '/projects/project-1' },
  { name: 'CreateNewVersion', label: 'Create new version (from version 7)', path: '/projects/project-1/new-version?from=7' },
  { name: 'OlderBaseConfirm', label: 'Older-base confirmation (Create new version on v5)', path: '/projects/project-1?v=5' },
  { name: 'JustCreated', label: 'Version just created (save the Create new version page)', path: '/projects/project-1/new-version?from=5' },
  { name: 'CompareVersions', label: 'Compare versions (installed against the server’s latest)', path: '/projects/project-1/compare' },
  { name: 'PublishModal', label: 'Publish (simplified, 2026-09-28)', path: '/projects/project-1?v=5' },
  { name: 'ServerAhead', label: 'Server ahead', path: '/projects/project-pulled-from-server' },
  { name: 'UninstallConfirm', label: 'Uninstall confirmation', path: '/projects/project-1?v=7' },
  { name: 'VersionRowRedesign', label: 'Version row layout pass (2026-09-25 proposal, not used)' },
  { name: 'PublishAfterSave', label: 'Publish: after save, per-registry results' },
  { name: 'ServerConnected', label: 'Server (connected): Open project, Import and install, row menu', path: '/server?state=connected' },
  { name: 'OpenProjectCopies', label: 'Open project with two copies (import another copy of Project_1 first)', path: '/server?dialog=copy&project=project-1' },
  { name: 'ImportAndInstall', label: 'Import and install: project name', path: '/server?dialog=import-install&project=ml-baseline' },
  { name: 'ImportNameTaken', label: 'Import: name taken (type “sandbox”)', path: '/server?dialog=import-install&project=ml-baseline' },
  { name: 'ImportOnly', label: 'Import (without installing)', path: '/server?dialog=import&project=ml-baseline' },
  { name: 'ImportAnotherCopy', label: 'Import another copy', path: '/server?dialog=copy&project=project-1' },
  { name: 'ImportToasts', label: 'Import toasts (import ml-baseline to see them run)', path: '/server' },
  { name: 'DisconnectConfirm', label: 'Disconnect confirmation', path: '/server?dialog=disconnect' },
  { name: 'ServerDisconnected', label: 'Server (disconnected)', path: '/server?state=disconnected' },
  { name: 'ConnectServer', label: 'Connect server (try nebi.down.example, notnebi.example)', path: '/server?state=disconnected&dialog=connect' },
  { name: 'SignInWaiting', label: 'Sign in: waiting for the browser (Open sign-in page confirms)', path: '/server?state=disconnected&dialog=signin' },
  { name: 'SignedIn', label: 'Signed in (connected)', path: '/server?state=connected' },
  { name: 'SignInRefused', label: 'Sign-in refused', path: '/server?state=disconnected&dialog=signin-refused' },
  { name: 'SignInCodeExpired', label: 'Sign-in code expired', path: '/server?state=disconnected&dialog=signin-expired' },
  { name: 'SignInToken', label: 'Sign in with an API token (a token with “bad” in it is refused)', path: '/server?state=disconnected&dialog=signin-token' },
  { name: 'SignInTokenRefused', label: 'Sign in with an API token: not accepted', path: '/server?state=disconnected&dialog=signin-token-refused' },
  { name: 'ConnectUnreachable', label: 'Connect: server can’t be reached (type nebi.down.example)', path: '/server?state=disconnected&dialog=connect' },
  { name: 'SignInExpired', label: 'Server: sign-in expired', path: '/server?state=expired' },
  { name: 'UnlinkFromServer', label: 'Project page: Unlink from server', path: '/projects/project-1' },
  { name: 'UnlinkConfirm', label: 'Unlink from server: confirm (Unlink from server on Project_1)', path: '/projects/project-1' },
  { name: 'FirstPush', label: 'First push: name pre-filled (Push to server on sandbox)', path: '/projects/sandbox' },
  { name: 'FirstPushNameChanged', label: 'First push: name changed (type another name, e.g. sandbox-2, then Create and push)', path: '/projects/sandbox' },
  { name: 'FirstPushNameTaken', label: 'First push: name taken (Create and push with sandbox, which is taken on the server)', path: '/projects/sandbox' },
  { name: 'FirstPushNoName', label: 'First push: no name (clear the field)', path: '/projects/sandbox' },
  { name: 'ShareDialog', label: 'Share (client: Manage access)', path: '/server?dialog=share&project=ml-baseline' },
  { name: 'ShareRoleMenu', label: 'Share: role menu', path: '/server?dialog=share&project=ml-baseline' },
  { name: 'ShareAdding', label: 'Share: adding people (type “jo”)', path: '/server?dialog=share&project=ml-baseline' },
  { name: 'ShareToasts', label: 'Share toasts with Undo', path: '/server?dialog=share&project=ml-baseline' },
  { name: 'ServerUi', label: 'Server UI (administrative, share only)', path: '/server-ui' },
  { name: 'SyncDiverged', label: 'Sync example: versions split, 2 on the server and 2 of yours (churn_model)', path: '/projects/churn-model' },
  { name: 'SyncDivergedMany', label: 'Sync example: versions split, 5 on the server (“+ 2 more” in the dialog) (pricing_model)', path: '/projects/pricing-model' },
  { name: 'SyncTagMoved', label: 'Sync example: tag “prod” also moved on the server (forecasting, Push to server)', path: '/projects/forecasting' },
  { name: 'SyncNewOnServer', label: 'Sync example: a new version on the server, pulled when you open it (Project_1_copy)', path: '/projects/project-pulled-from-server' },
  { name: 'ConflictSplit', label: 'Versions split: banner, second line, Choose (version conflicts, 2A)', path: '/projects/project-1?scenario=conflict' },
  { name: 'ConflictDialog', label: 'Push stopped: Keep mine / Use the server’s (Push to server on the selected version)', path: '/projects/project-1?scenario=conflict' },
  { name: 'TagEdit', label: 'Edit tags on this machine (Edit tags next to the version’s tags)', path: '/projects/project-1?v=5' },
  { name: 'TagNotPushed', label: 'A tag change not pushed yet: dashed tag, Push to server', path: '/projects/project-1?scenario=tags-not-pushed' },
  { name: 'TagsDiffer', label: 'Tags differ from the server: banner, Choose (Use the server’s selected)', path: '/projects/project-1?scenario=tags-differ' },
  { name: 'TagsDifferMany', label: 'Tags differ: four tags, the dialog’s list scrolls', path: '/projects/project-1?scenario=tags-differ-many' },
  { name: 'TagConflict', label: 'Push refused: a tag on your unpushed version also moved on the server (Push to server)', path: '/projects/project-1?scenario=tag-conflict' },
  { name: 'DeleteVersion', label: 'Delete, or Uninstall and delete (⋯ on the newest version)', path: '/projects/project-1' },
  { name: 'Jobs', label: 'Jobs list', path: '/jobs' },
  { name: 'JobsProjectFilter', label: 'Jobs: Project filter with search', path: '/jobs' },
  { name: 'JobsRowMenu', label: 'Jobs: row menu (View project, Cancel job on a running job)', path: '/jobs' },
  { name: 'JobFailed', label: 'Job details: failed', path: '/jobs/9a7d4e2c-1f36-4b88-a0c5-e62b9f0d8471' },
  { name: 'JobRunning', label: 'Job details: running (log streams, Cancel job)', path: '/jobs/b3e21d07-6c4f-4a9b-8f12-7d95e0c43a68' },
]

export default function Start() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-12">
      <h1 className="text-3xl font-semibold text-foreground">Nebi client prototype</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Every screen in scope, what's built, and its Figma frame. Reloading a page resets the sample data.
      </p>
      <ul className="mt-8 divide-y divide-border rounded-md border border-border">
        {screens.map((s) => (
          <li key={s.name} className="flex items-center justify-between gap-4 px-4 py-3">
            {s.path ? (
              <Link to={s.path} className="text-sm font-medium text-foreground underline-offset-4 hover:underline">
                {s.label}
              </Link>
            ) : (
              <span className="text-sm font-medium text-muted-foreground">{s.label}</span>
            )}
            <span className="flex items-center gap-3">
              {s.path ? <Badge>Built</Badge> : <Badge variant="outline">Not built</Badge>}
              <a
                className="text-sm text-primary underline-offset-4 hover:underline"
                href={`${FIGMA_FILE}?node-id=${figmaMap.screens[s.name].replace(':', '-')}`}
                target="_blank"
                rel="noreferrer"
              >
                Figma
              </a>
            </span>
          </li>
        ))}
      </ul>
    </main>
  )
}
