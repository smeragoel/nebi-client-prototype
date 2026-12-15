import { Menu } from '@base-ui/react/menu'
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, CodeXml, LayoutTemplate, Plus, Search, TriangleAlert } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { UninstallDialog } from '@/components/UninstallDialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ButtonGroup, ButtonGroupSeparator } from '@/components/ui/button-group'
import { DropdownMenuContent, DropdownMenuItem, DropdownMenuPortal } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { failedInstall } from '@/data/jobs'
import type { Project, Version } from '@/data/sample'
import { newestLocal, showTagsBanner } from '@/components/details/sync'
import { VersionRef } from '@/components/details/VersionRef'
import { notBuilt, type Scenario, useStore } from '@/state/store'

type SortKey = 'name' | 'version' | 'environment' | 'size' | 'serverProject' | 'status'
type Sort = { key: SortKey; dir: 'asc' | 'desc' }

const SIZE_UNITS: Record<string, number> = { KB: 1e3, MB: 1e6, GB: 1e9 }
const bytes = (size: string | null) => {
  if (!size) return -1
  const [n, unit] = size.split(' ')
  return Number(n) * (SIZE_UNITS[unit] ?? 1)
}

const versionOf = (p: Project, n: number | null) => (n == null ? undefined : p.versions.find((v) => v.number === n))
const installedOf = (p: Project) => versionOf(p, p.installedVersion)
/** `latest`: the newest version on this machine. While split (out of sync) that's this machine's own newest. */
const latestOf = (p: Project) => versionOf(p, newestLocal(p)) as Version
/** The linked server project, by its name on the server: a linked project has a server line, or versions waiting on the server. */
const serverProjectOf = (p: Project) => (p.serverVersion != null || p.serverOnly.length > 0 ? (p.serverName ?? p.name) : null)

/**
 * The one server status the list shows (Figma 3397:28512): only when the project is stuck until the person acts.
 * Returns the tooltip, which names the case; null when there's nothing to show.
 */
function needsAttention(p: Project): string | null {
  const name = serverProjectOf(p)
  if (!name) return null
  if (p.serverLink === 'gone') return `${name} was deleted on the server. Versions on this machine are kept.`
  if (p.serverLink === 'denied') return `You no longer have access to ${name} on the server. Versions on this machine are kept.`
  if (p.split) return `Out of sync with ${name} on the server. Nothing is pulled until your versions move on top of the server’s.`
  if (showTagsBanner(p)) return `Tags differ from ${name} on the server. Open the project to choose which to keep.`
  return null
}

const sortValue: Record<SortKey, (p: Project) => string | number> = {
  name: (p) => p.name.toLowerCase(),
  version: (p) => installedOf(p)?.description.toLowerCase() ?? '~',
  environment: (p) => (p.installedVersion ? 0 : 1),
  size: (p) => bytes(p.size),
  serverProject: (p) => serverProjectOf(p)?.toLowerCase() ?? '~',
  status: (p) => (needsAttention(p) ? 0 : 1),
}

/** Figma `01a - Main Projects` 1774:2940. */
export default function ProjectsList() {
  const { projects, loadScenario } = useStore()
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<Sort>({ key: 'name', dir: 'asc' })
  const [uninstalling, setUninstalling] = useState<Project | null>(null)

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    const filtered = projects.filter((p) => p.name.toLowerCase().includes(q))
    const get = sortValue[sort.key]
    return [...filtered].sort((a, b) => {
      const [x, y] = [get(a), get(b)]
      const cmp = x < y ? -1 : x > y ? 1 : 0
      return sort.dir === 'asc' ? cmp : -cmp
    })
  }, [projects, query, sort])

  // `/?scenario=empty-connected` etc. load a sample-data setup (linked from /screens).
  const scenario = params.get('scenario') as Scenario | null
  useEffect(() => {
    if (!scenario) return
    loadScenario(scenario)
    setParams({}, { replace: true })
  }, [scenario, loadScenario, setParams])

  const toggleSort = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' }))

  const head = (key: SortKey, label: string, className?: string) => {
    const active = sort.key === key
    const Icon = !active ? ArrowUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown
    return (
      <TableHead
        className={className}
        onClick={() => toggleSort(key)}
        aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
      >
        <span className="flex-1">{label}</span>
        <Icon className={active ? 'size-3.5 text-foreground' : 'size-3.5 text-muted-foreground'} aria-hidden />
      </TableHead>
    )
  }

  const title = (
    <div className="flex flex-col gap-2">
      <h1 className="font-bold text-3xl text-foreground">Projects</h1>
      <p className="text-base text-muted-foreground">Projects you’ve created or imported onto this machine</p>
    </div>
  )

  if (projects.length === 0) {
    return (
      <main className="flex flex-col gap-5 px-12 py-12">
        {title}
        <EmptyState />
      </main>
    )
  }

  return (
    <main className="flex flex-col gap-5 px-12 py-12">
      <div className="flex items-center justify-between gap-4">
        {title}
        <NewProjectButton />
      </div>

      <div className="relative w-80">
        <Search className="pointer-events-none absolute top-1/2 left-3 z-10 size-[18px] -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search projects"
          aria-label="Search projects"
          className="pl-9"
        />
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            {head('name', 'Project name', 'w-[220px]')}
            {head('version', 'Installed version')}
            {head('environment', 'Environment', 'w-[180px]')}
            {head('size', 'Installed size', 'w-[130px]')}
            {head('serverProject', 'Server project', 'w-[240px]')}
            {head('status', 'Server status', 'w-[204px]')}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((p) => (
            <ProjectRow key={p.id} project={p} onUninstall={() => setUninstalling(p)} />
          ))}
          {rows.length === 0 && (
            <TableRow>
              <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                No projects match “{query}”.
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>

      {uninstalling && (
        <UninstallDialog
          project={projects.find((p) => p.id === uninstalling.id) ?? uninstalling}
          open
          onOpenChange={(open) => !open && setUninstalling(null)}
        />
      )}
    </main>
  )
}

/**
 * Figma `01b Main Projects empty` 2043:27084: not connected to a server (1774:15524) offers
 * Connect to server; connected (2314:9604) offers importing instead.
 */
function EmptyState() {
  const { serverConnected } = useStore()
  const navigate = useNavigate()
  return (
    <section className="mt-20 flex flex-col items-center gap-3 text-center" aria-labelledby="empty-title">
      <h2 id="empty-title" className="font-semibold text-foreground text-xl leading-7">
        No projects yet
      </h2>
      <p className="max-w-xl text-muted-foreground-strong text-sm">
        {serverConnected
          ? 'Create one locally, or import one from your server or a registry.'
          : 'Create a project locally, or bring one in from your team’s server or a registry.'}
      </p>
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        <Button onClick={() => navigate('/projects/new')}>
          <Plus />
          New project
        </Button>
        {serverConnected ? (
          <>
            <Button variant="secondary" onClick={() => navigate('/server')}>
              Import from server
            </Button>
            <Button variant="secondary" onClick={() => notBuilt('Import from registry')}>
              Import from registry
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={() => navigate('/server?dialog=connect')}>
              Connect to server
            </Button>
            <Button variant="secondary" onClick={() => notBuilt('Add a registry')}>
              Add a registry
            </Button>
          </>
        )}
      </div>
    </section>
  )
}

/** Figma `01c - new Project dropdown` 2310:19662: split button, the main half opens the form. */
function NewProjectButton() {
  const navigate = useNavigate()
  return (
    <ButtonGroup aria-label="New project">
      <Button onClick={() => navigate('/projects/new')}>
        <Plus />
        New project
      </Button>
      <ButtonGroupSeparator className="bg-primary-foreground/40" />
      <Menu.Root>
        <Menu.Trigger render={<Button size="icon" aria-label="More ways to create a project" />}>
          <ChevronDown />
        </Menu.Trigger>
        <DropdownMenuPortal>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => navigate('/projects/new?mode=toml')}>
              <CodeXml />
              Create from pixi.toml
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => navigate('/projects/new')}>
              <LayoutTemplate />
              Create from GUI
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenuPortal>
      </Menu.Root>
    </ButtonGroup>
  )
}

function ProjectRow({ project: p, onUninstall }: { project: Project; onUninstall: () => void }) {
  const { installing, install, jobs } = useStore()
  const navigate = useNavigate()
  const failed = failedInstall(jobs, p.id)
  const isInstalling = installing?.projectId === p.id
  const installed = installedOf(p)
  const latest = latestOf(p)
  const serverProject = serverProjectOf(p)
  const attention = needsAttention(p)

  // The whole row opens the project. Controls inside it keep their own action; the name link stays the
  // keyboard path, so the row itself isn't a tab stop.
  const openRow = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement
    if (target.closest('a, button, [role="menuitem"], [role="menu"], [data-slot="badge"]')) return
    if (!e.currentTarget.contains(target)) return // clicks inside portalled menus/dialogs
    if (window.getSelection()?.toString()) return // let people copy text from a row
    navigate(`/projects/${p.id}`)
  }

  const installButton = (label: string) => (
    <Button
      size="xs"
      loading={isInstalling}
      loadingText="Installing…"
      disabled={installing != null && !isInstalling}
      onClick={() => install(p.id, latest.number)}
    >
      {label}
    </Button>
  )

  return (
    <TableRow className="cursor-pointer" onClick={openRow}>
      <TableCell className="h-10 py-2">
        <Link to={`/projects/${p.id}`} className="underline-offset-4 hover:underline focus-visible:underline">
          {p.name}
        </Link>
      </TableCell>

      {/* Installed version: its description and first tag (nebi#739 changes 4–5), or — when nothing is installed. */}
      <TableCell className="h-10 max-w-0 py-2">
        {installed ? (
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate" title={installed.description}>{installed.description}</span>
            {installed.tags[0] && <Badge variant="secondary" className="shrink-0">{installed.tags[0]}</Badge>}
          </span>
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </TableCell>

      {/* nebi#739 Q4, option B: a newer version than the installed one makes the action Install latest. After an older
          version was installed on purpose, it waits for a version newer than the newest at that moment (15 Dec). */}
      <TableCell className="h-10 py-2">
        {installed && installed.number < latest.number && latest.number > (p.newestWhenOlderInstalled ?? 0) ? (
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  size="xs"
                  loading={isInstalling}
                  loadingText="Installing…"
                  disabled={installing != null && !isInstalling}
                  onClick={() => install(p.id, latest.number)}
                />
              }
            >
              Install latest
            </TooltipTrigger>
            <TooltipContent side="bottom">
              Installs <VersionRef version={latest} />. Replaces <VersionRef version={installed} /> on disk.
            </TooltipContent>
          </Tooltip>
        ) : installed ? (
          <Button variant="secondary" size="xs" onClick={onUninstall}>
            Uninstall
          </Button>
        ) : (
          <span className="flex items-center gap-1.5">
            {/* Option B (3187:15154): the failure badge comes first and opens the job; Install after it retries. */}
            {failed && (
              <Badge variant="destructive" render={<Link to={`/jobs/${failed.id}`} />}>
                <TriangleAlert />
                Install failed
              </Badge>
            )}
            {installButton('Install')}
          </span>
        )}
      </TableCell>

      <TableCell className="h-10 py-2">{p.size ?? <span className="text-muted-foreground">—</span>}</TableCell>

      {/* nebi#739 change 2 + Q2: Server project column: the linked server project, by its name on the server, even when it matches the local name. */}
      <TableCell className="h-10 py-2">{serverProject ?? <span className="text-muted-foreground">—</span>}</TableCell>

      <TableCell className="h-10 py-2">
        {attention && (
          <Tooltip>
            <TooltipTrigger
              render={<span tabIndex={0} className="inline-flex items-center gap-2 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />}
            >
              <span className="size-2 shrink-0 rounded-full border border-warning-foreground bg-warning" aria-hidden />
              Needs attention
            </TooltipTrigger>
            <TooltipContent side="bottom">{attention}</TooltipContent>
          </Tooltip>
        )}
      </TableCell>
    </TableRow>
  )
}
