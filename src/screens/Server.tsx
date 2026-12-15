import { Menu } from '@base-ui/react/menu'
import { ChevronDown, RefreshCw, TriangleAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { DisabledReason } from '@/components/DisabledReason'
import { ConnectDialog, type ConnectStep, DisconnectDialog } from '@/components/server/ConnectionDialog'
import { ImportDialog, type ImportKind } from '@/components/server/ImportDialog'
import { ServerProjectsTable } from '@/components/server/ServerProjectsTable'
import { ShareDialog } from '@/components/server/ShareDialog'
import { Alert, AlertAction, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { ButtonGroup, ButtonGroupSeparator } from '@/components/ui/button-group'
import { DropdownMenuContent, DropdownMenuItem, DropdownMenuPortal } from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { Project } from '@/data/sample'
import { DEFAULT_CONNECTION, NO_SIGN_IN_CONNECTION, type ServerProject } from '@/data/server'
import { useStore } from '@/state/store'

type Open =
  | { kind: 'connect'; step?: ConnectStep; reconnect?: boolean }
  | { kind: 'disconnect' }
  | { kind: 'import'; project: ServerProject; how: ImportKind }
  | { kind: 'share'; project: ServerProject }

/**
 * Figma `02a - Server (connected)` 2512:15552, `02b - Server (disconnected)` 2043:28463, and the
 * 02f states: sign-in expired 3401:26625 and a server with no sign-in 3401:26915.
 */
export default function Server() {
  const { connection, serverProjects, connect, disconnect, loadScenario } = useStore()
  const [params, setParams] = useSearchParams()
  const [open, setOpen] = useState<Open | null>(null)
  const close = (next: boolean) => !next && setOpen(null)

  // Deep links from /screens: `?state=…`, `?dialog=…&project=…`.
  useEffect(() => {
    const state = params.get('state')
    const dialog = params.get('dialog')
    if (!state && !dialog) return
    if (state === 'disconnected') disconnect({ silent: true })
    if (state === 'connected') loadScenario('default')
    if (state === 'expired') connect({ ...DEFAULT_CONNECTION, expired: true })
    if (state === 'no-sign-in') connect(NO_SIGN_IN_CONNECTION)
    const project = serverProjects.find((p) => p.id === (params.get('project') ?? 'ml-baseline'))
    if (dialog === 'connect') setOpen({ kind: 'connect' })
    const steps: Record<string, ConnectStep> = {
      signin: 'signin',
      'signin-refused': 'refused',
      'signin-expired': 'expired',
      'signin-token': 'token',
      'signin-token-refused': 'token-refused',
    }
    if (dialog && steps[dialog]) setOpen({ kind: 'connect', step: steps[dialog] })
    if (dialog === 'disconnect') setOpen({ kind: 'disconnect' })
    if (project && (dialog === 'import' || dialog === 'import-install' || dialog === 'copy')) setOpen({ kind: 'import', project, how: dialog })
    if (project && dialog === 'share') setOpen({ kind: 'share', project })
    setParams({}, { replace: true })
  }, [params, setParams, connect, disconnect, loadScenario, serverProjects])

  return (
    <main className="flex flex-col gap-5 px-12 py-12">
      {connection ? (
        <Connected onOpen={setOpen} />
      ) : (
        <>
          <div className="flex flex-col gap-2">
            <h1 className="font-bold text-3xl text-foreground">Server</h1>
            <p className="text-base text-muted-foreground">Not connected</p>
          </div>
          <section className="mt-20 flex flex-col items-center gap-3 text-center" aria-labelledby="empty-title">
            <h2 id="empty-title" className="font-semibold text-foreground text-xl leading-7">
              No server connected
            </h2>
            <p className="max-w-xl text-muted-foreground-strong text-sm">Connect your team’s Nebi server to browse and import shared projects.</p>
            <Button className="mt-2" onClick={() => setOpen({ kind: 'connect' })}>
              Connect server
            </Button>
          </section>
        </>
      )}

      {open?.kind === 'connect' && (
        <ConnectDialog open onOpenChange={close} initialStep={open.step} reconnect={open.reconnect} />
      )}
      {open?.kind === 'disconnect' && <DisconnectDialog open onOpenChange={close} />}
      {open?.kind === 'import' && <ImportDialog project={open.project} kind={open.how} open onOpenChange={close} />}
      {open?.kind === 'share' && <ShareDialog project={open.project} open onOpenChange={close} />}
    </main>
  )
}

function Connected({ onOpen }: { onOpen: (open: Open) => void }) {
  const { connection, serverProjects, projects, syncedAt, syncing, refreshServer } = useStore()
  const now = useNow()
  if (!connection) return null
  const signIn = connection.auth !== 'none'
  const expired = !!connection.expired

  return (
    <>
      <h1 className="font-bold text-3xl text-foreground">Server</h1>

      {/* Smera's row (3451:67497, formatted in 2512:15552): three facts, then Disconnect. */}
      <div className="flex items-center justify-between gap-4">
        <dl className="flex gap-12">
          <Fact label="Connected to">{connection.url}</Fact>
          {signIn ? <Fact label="Signed in as">{connection.signedInAs}</Fact> : <Fact label="Sign-in">This server has no sign-in</Fact>}
          <Fact label="Last synced">
            <span aria-live="polite">{syncing ? 'Syncing…' : ago(now - syncedAt)}</span>
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    variant="secondary"
                    size="icon-xs"
                    onClick={refreshServer}
                    disabled={syncing || expired}
                    aria-label="Refresh the server’s project list"
                  />
                }
              >
                <RefreshCw className={syncing ? 'motion-safe:animate-spin' : undefined} />
              </TooltipTrigger>
              <TooltipContent>Refresh</TooltipContent>
            </Tooltip>
          </Fact>
        </dl>
        <Button variant="destructive" onClick={() => onOpen({ kind: 'disconnect' })}>
          Disconnect
        </Button>
      </div>

      {expired && (
        <Alert variant="warning">
          <TriangleAlert />
          <AlertTitle>Sign-in expired</AlertTitle>
          <AlertDescription>
            Nothing syncs with {connection.url} until you sign in again. Projects on this machine keep working.
          </AlertDescription>
          <AlertAction>
            <Button size="sm" onClick={() => onOpen({ kind: 'connect', step: 'signin', reconnect: true })}>
              Sign in again
            </Button>
          </AlertAction>
        </Alert>
      )}

      <ServerProjectsTable
        projects={serverProjects}
        signIn={signIn}
        actionsWidth="w-[224px]"
        copiesHere={(p) => copiesOf(projects, p).length}
        actions={(p) => <RowActions project={p} onOpen={onOpen} />}
      />
    </>
  )
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="flex h-6 items-center gap-1 text-foreground text-sm">{children}</dd>
    </div>
  )
}

/** Local projects linked to this server project (found through the link, nebi#734 change 5). */
const copiesOf = (projects: Project[], sp: ServerProject) =>
  projects.filter((x) => x.serverVersion != null && (x.serverName ?? x.name) === sp.name)

/**
 * Not on this machine: Import and install, with Import in the menu. Already here: Open project (a menu
 * of the copies when there are two or more, 3458:26898), and Import another copy in the menu (nebi#739
 * change 7). Manage access is for Owner and Can edit only, and not on a server with no sign-in.
 * While the sign-in has expired, everything that needs the server is disabled; Open project still works.
 */
function RowActions({ project: p, onOpen }: { project: ServerProject; onOpen: (open: Open) => void }) {
  const { connection, projects, importing, installing } = useStore()
  const navigate = useNavigate()
  const copies = copiesOf(projects, p)
  const busy = importing?.serverId === p.id
  const installingIt = busy && installing?.projectId === importing?.localId
  const expired = !!connection?.expired
  const canShare = connection?.auth !== 'none' && p.role !== 'view'
  const blocked = expired || importing != null

  return (
    <ButtonGroup aria-label={`Actions for ${p.name}`}>
      {busy ? (
        <Button variant="outline" loading loadingText={installingIt ? 'Installing…' : 'Importing…'} className="min-w-[117px]" />
      ) : copies.length === 1 ? (
        <Button variant="outline" className="min-w-[117px]" onClick={() => navigate(`/projects/${copies[0].id}`)}>
          Open project
        </Button>
      ) : copies.length > 1 ? (
        <Menu.Root>
          <Menu.Trigger render={<Button variant="outline" className="min-w-[117px]" />}>Open project</Menu.Trigger>
          <DropdownMenuPortal>
            <DropdownMenuContent align="start">
              {copies.map((c) => (
                <DropdownMenuItem key={c.id} onClick={() => navigate(`/projects/${c.id}`)}>
                  {c.name}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenuPortal>
        </Menu.Root>
      ) : (
        // Design QA B2: while the sign-in has expired, say why Import and install is off.
        <DisabledReason reason={expired ? 'Sign in again to import projects.' : null}>
          <Button variant="outline" onClick={() => onOpen({ kind: 'import', project: p, how: 'import-install' })} disabled={blocked}>
            Import and install
          </Button>
        </DisabledReason>
      )}
      <ButtonGroupSeparator />
      <Menu.Root>
        <Menu.Trigger render={<Button variant="outline" size="icon" aria-label={`More actions for ${p.name}`} disabled={expired || busy} />}>
          <ChevronDown />
        </Menu.Trigger>
        <DropdownMenuPortal>
          <DropdownMenuContent align="end">
            {copies.length > 0 ? (
              <DropdownMenuItem disabled={importing != null} onClick={() => onOpen({ kind: 'import', project: p, how: 'copy' })}>
                Import another copy
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem disabled={importing != null} onClick={() => onOpen({ kind: 'import', project: p, how: 'import' })}>
                Import
              </DropdownMenuItem>
            )}
            {canShare && <DropdownMenuItem onClick={() => onOpen({ kind: 'share', project: p })}>Manage access</DropdownMenuItem>}
          </DropdownMenuContent>
        </DropdownMenuPortal>
      </Menu.Root>
    </ButtonGroup>
  )
}

/** Re-renders every 30 seconds so "Last synced" keeps counting. */
function useNow() {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(t)
  }, [])
  return now
}

function ago(ms: number) {
  const minutes = Math.floor(ms / 60_000)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'} ago`
  const hours = Math.floor(minutes / 60)
  return `${hours} hour${hours === 1 ? '' : 's'} ago`
}
