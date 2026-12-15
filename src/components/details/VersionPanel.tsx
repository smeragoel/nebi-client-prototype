import { Check, ChevronDown, CircleCheck, CodeXml, Copy, Download, GitCompare, Import, Laptop, PackageCheck, PackageX, Plus, RotateCw, Search, Server, SquareArrowUp, Trash2, TriangleAlert, Upload, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { PersonAvatar } from '@/components/avatar'
import { UninstallDialog } from '@/components/UninstallDialog'
import { Alert, AlertAction, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { CodeBlock, CodeBlockBody } from '@/components/ui/code-block'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuPortal, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Spinner } from '@/components/ui/spinner'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsIndicator, TabsList, TabsPanel, TabsTab } from '@/components/ui/tabs'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { failedInstall } from '@/data/jobs'
import { fullDate, ME, type Project, pixiToml, resolve, type Version, versionName } from '@/data/sample'
import { toast } from '@/components/ui/toast'
import { notBuilt, useStore } from '@/state/store'
import { FirstPushDialog } from '@/components/server/FirstPushDialog'
import { PublishDialog } from './PublishDialog'
import { EditTags } from './EditTags'
import { DeleteVersionDialog } from './SyncDialogs'
import { TagBadge } from './TagBadge'
import { VersionRef, VersionTitle } from './VersionRef'
import { changedTags, isUnpushed, railVersions, unpushed, versionState } from './sync'
import { DisabledReason } from '@/components/DisabledReason'

/**
 * Right panel of project details. Header (chunk 2, Figma 2898:9525): the description is the title, with the tags,
 * Published and Installed beside it; the meta line has the author, date, the 7-character ID with copy, and where the
 * version lives. Toolbar (Smera, 2026-12-15, no ⋯ menu): Install or "Uninstall · size" first, then Create new version,
 * Push to server (only on a version that isn't pushed), Compare, Publish, and a red Delete version last.
 */
export function VersionPanel({
  project,
  version: v,
  serverOnly,
  onConflict,
  onTagsDiffer,
}: {
  project: Project
  version: Version
  serverOnly: boolean
  /** A push this machine can't make yet: opens the decision dialog for that version. */
  onConflict: (upTo: number) => void
  /** A push refused because tags also changed on the server: opens the tags dialog (Tag 5 3488:30024). */
  onTagsDiffer: (upTo: number) => void
}) {
  const navigate = useNavigate()
  const [publishOpen, setPublishOpen] = useState(false)
  const installed = project.installedVersion === v.number

  return (
    <section className="flex min-w-0 flex-1 flex-col gap-4" aria-label={versionName(v)}>
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-2">
          <div className="flex min-h-7 flex-wrap items-center gap-2">
            <h2 className="font-semibold text-foreground text-xl leading-7">
              <VersionTitle version={v} />
            </h2>
            {v.tags.map((t) => (
              <TagBadge key={t} project={project} version={v} tag={t} serverOnly={serverOnly} />
            ))}
            {/* Right after the tags it edits; Published and Installed follow (Smera, 2026-12-15). */}
            {!serverOnly && <EditTags project={project} version={v} />}
            {v.publications.length > 0 && (
              <Badge variant="secondary">
                <PackageCheck />
                Published
              </Badge>
            )}
            {installed && (
              <Badge className="border-transparent bg-success text-success-foreground" data-tour="installed">
                <Check />
                Installed
              </Badge>
            )}
          </div>
          <VersionMeta project={project} version={v} serverOnly={serverOnly} />
        </div>

        {/* No ⋯ menu (Smera, 2026-12-15, Figma 3506:29690): the install action first, as the primary one, then by how
            often each is used, with Delete version (red) at the far end. Every button hugs its label. */}
        <div className="flex flex-wrap items-center gap-2" role="toolbar" aria-label="Version actions">
          <InstallAction project={project} version={v} serverOnly={serverOnly} />
          {!serverOnly && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => navigate(`/projects/${project.id}/new-version?from=${v.number}`)}
              data-tour="create-version"
            >
              <Plus />
              Create new version
            </Button>
          )}
          <PushAction project={project} version={v} serverOnly={serverOnly} onConflict={onConflict} onTagsDiffer={onTagsDiffer} />
          {/* One version has nothing to compare with (design QA F3). */}
          <DisabledReason reason={railVersions(project).length < 2 ? 'There’s only one version.' : null}>
            <Button
              variant="secondary"
              size="sm"
              disabled={railVersions(project).length < 2}
              onClick={() => (serverOnly ? notBuilt('Compare with a version that isn’t downloaded') : navigate(`/projects/${project.id}/compare?from=${v.number}`))}
              data-tour="compare"
            >
              <GitCompare />
              Compare
            </Button>
          </DisabledReason>
          {!serverOnly && (
            <Button variant="secondary" size="sm" onClick={() => setPublishOpen(true)} data-tour="publish">
              <Upload />
              Publish
            </Button>
          )}
          <DeleteAction project={project} version={v} serverOnly={serverOnly} />
        </div>

        <InstallAlert project={project} version={v} />
        <InstallFailedAlert project={project} version={v} />
      </div>

      <hr className="border-border" />

      <EnvironmentSpec project={project} version={v} />

      <PublishDialog project={project} version={v} open={publishOpen} onOpenChange={setPublishOpen} />
    </section>
  )
}

function Dot() {
  return (
    <span className="text-muted-foreground" aria-hidden>
      ·
    </span>
  )
}

/** Author, date, the short ID (copyable), then where the version lives and where it's published. */
function VersionMeta({ project, version: v, serverOnly }: { project: Project; version: Version; serverOnly: boolean }) {
  const state = versionState(project, v, serverOnly)
  const refs = v.publications.map((p) => `${p.registry}/${p.repository}:${p.tag}`)
  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(v.id)
      toast.add({ title: 'ID copied', description: v.id, type: 'success' })
    } catch {
      toast.add({ title: 'Couldn’t copy the ID', description: 'Your browser blocked clipboard access.', type: 'error' })
    }
  }
  const where =
    project.serverVersion == null
      ? null
      : state === 'server-only'
        ? { icon: Server, text: 'Not downloaded' }
        : state === 'not-pushed'
          ? { icon: Laptop, text: project.split ? 'Can’t push yet' : 'Not pushed' }
          : { icon: Server, text: 'On the server' }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground-strong text-sm">
      <span className="flex items-center gap-1.5">
        <PersonAvatar person={v.author} />
        {v.author.name}
        {v.author === ME && ' (you)'} · {v.justNow ? 'just now' : fullDate(v.ageDays)}
      </span>
      <Dot />
      <span className="flex items-center gap-1">
        <code className="font-mono text-xs">{v.id}</code>
        <Tooltip>
          <TooltipTrigger render={<Button variant="ghost" size="icon-xs" onClick={copyId} aria-label="Copy ID" />}>
            <Copy />
          </TooltipTrigger>
          <TooltipContent>Copy ID</TooltipContent>
        </Tooltip>
      </span>
      {where && (
        <>
          <Dot />
          <span className="flex items-center gap-1.5">
            <where.icon className="size-3.5" aria-hidden />
            {where.text}
          </span>
        </>
      )}
      {refs.length > 0 && (
        <>
          <Dot />
          {refs.length === 1 ? (
            <span className="flex items-center gap-1.5">
              <PackageCheck className="size-3.5" aria-hidden />
              Published to {refs[0]}
            </span>
          ) : (
            <Tooltip>
              <TooltipTrigger render={<span className="flex items-center gap-1.5 underline decoration-dotted underline-offset-4" tabIndex={0} />}>
                <PackageCheck className="size-3.5" aria-hidden />
                Published to {refs.length} registries
              </TooltipTrigger>
              <TooltipContent>{refs.join(', ')}</TooltipContent>
            </Tooltip>
          )}
        </>
      )}
    </div>
  )
}

/**
 * Only on a version this machine has that the server doesn't. It pushes up to this version. While split, the push
 * would be refused, so it opens the decision dialog instead; a tag that also moved on the server asks first.
 */
function PushAction({
  project,
  version: v,
  serverOnly,
  onConflict,
  onTagsDiffer,
}: {
  project: Project
  version: Version
  serverOnly: boolean
  onConflict: (upTo: number) => void
  onTagsDiffer: (upTo: number) => void
}) {
  const { push, pushing, connection } = useStore()
  const [firstOpen, setFirstOpen] = useState(false)
  // A project with no server link: its first push creates the server project (04f 3401:27608).
  if (!serverOnly && project.serverVersion == null && connection && !connection.expired) {
    return (
      <>
        <Button variant="secondary" size="sm" disabled={pushing != null} onClick={() => setFirstOpen(true)} data-tour="push">
          <SquareArrowUp />
          Push to server
        </Button>
        {firstOpen && <FirstPushDialog project={project} upTo={v.number} open onOpenChange={setFirstOpen} />}
      </>
    )
  }
  if (serverOnly || project.serverVersion == null) return null
  // A version that's on the server shows Push to server only while tags changed here wait to be pushed (Tag 2).
  // Assumption to confirm with Tyler: nebi#739 has no push for tags alone yet.
  const tagsOnly = !isUnpushed(project, v)
  if (tagsOnly && changedTags(project).length === 0) return null
  const upTo = tagsOnly ? project.serverVersion : v.number
  const sends = unpushed(project).filter((x) => x.number <= v.number)
  const go = () => (project.split ? onConflict(upTo) : project.tagsDiffer ? onTagsDiffer(upTo) : push(project.id, upTo))
  const props = {
    variant: 'secondary',
    size: 'sm',
    loading: pushing?.projectId === project.id && pushing.upTo === upTo,
    loadingText: 'Pushing…',
    disabled: pushing != null && pushing.upTo !== upTo,
    onClick: go,
    'data-tour': 'push',
  } as const
  const label = (
    <>
      <SquareArrowUp />
      Push to server
    </>
  )
  return (
    <>
      {sends.length === 1 ? (
        <Button {...props}>{label}</Button>
      ) : (
        <Tooltip>
          <TooltipTrigger render={<Button {...props} />}>{label}</TooltipTrigger>
          <TooltipContent className="max-w-80">
            {tagsOnly ? 'Pushes your tag changes' : `Pushes this version and the ${sends.length - 1 === 1 ? 'one' : sends.length - 1} before it`}
          </TooltipContent>
        </Tooltip>
      )}
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Install / Uninstall                                                 */
/* ------------------------------------------------------------------ */

function InstallAction({ project, version: v, serverOnly }: { project: Project; version: Version; serverOnly: boolean }) {
  const { installing, install, jobs } = useStore()
  const [uninstallOpen, setUninstallOpen] = useState(false)
  const isInstalling = installing?.projectId === project.id && installing.version === v.number
  const other = project.versions.find((x) => x.number === project.installedVersion)

  // Not downloaded yet: listed from the server, nothing to install (nebi#739 Q10).
  if (serverOnly) return null
  // Its install failed: the alert's Try again is the one install action (design QA P3, Smera 15 Dec).
  if (!isInstalling && failedInstall(jobs, project.id)?.version === v.number && other?.number !== v.number) return null

  if (other?.number === v.number) {
    return (
      <>
        <Button variant="secondary" size="sm" onClick={() => setUninstallOpen(true)}>
          <PackageX />
          {project.size ? `Uninstall · ${project.size}` : 'Uninstall'}
        </Button>
        <UninstallDialog project={project} open={uninstallOpen} onOpenChange={setUninstallOpen} />
      </>
    )
  }

  const button = (
    <Button
      size="sm"
      loading={isInstalling}
      loadingText="Installing…"
      disabled={installing != null && !isInstalling}
      onClick={() => install(project.id, v.number, { toast: false })}
      data-tour="install"
    />
  )
  const content = (
    <>
      <Import />
      Install
    </>
  )
  if (!other) return <Button {...button.props}>{content}</Button>
  // "Replaces … on disk" moved into the tooltip (Smera, 2026-12-13). Tooltips wrap at 320px.
  return (
    <Tooltip>
      <TooltipTrigger render={button}>{content}</TooltipTrigger>
      <TooltipContent className="max-w-80">
        Installing this version replaces <VersionRef version={other} />. Only one version is installed at a time.
      </TooltipContent>
    </Tooltip>
  )
}

/**
 * Delete version (Figma 04 Delete 3374:24464; Smera 2026-12-15): a red button at the end of the toolbar. Only the
 * newest version that isn't pushed can be deleted (nebi#731); otherwise it's disabled with the reason in a tooltip.
 * An installed one reads "Uninstall and delete version" and is uninstalled first.
 */
function DeleteAction({ project, version: v, serverOnly }: { project: Project; version: Version; serverOnly: boolean }) {
  const [deleteOpen, setDeleteOpen] = useState(false)
  const installed = project.installedVersion === v.number
  const local = project.versions
  const isHead = !serverOnly && v.number === Math.max(...local.map((x) => x.number))
  const onServer = serverOnly || (!isUnpushed(project, v) && project.serverVersion != null)
  const reason = onServer
    ? 'Versions on the server can’t be deleted.'
    : local.length === 1
      ? 'A project needs at least one version.'
      : !isHead
        ? 'Delete the newer versions first.'
        : null
  const label = (
    <>
      <Trash2 />
      {installed && !reason ? 'Uninstall and delete version' : 'Delete version'}
    </>
  )

  if (reason) {
    // A disabled button gets no pointer events, so the tooltip hangs on a focusable wrapper.
    return (
      <Tooltip>
        <TooltipTrigger render={<span tabIndex={0} className="inline-flex rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring" />}>
          <Button variant="destructive" size="sm" disabled data-tour="delete-version">
            {label}
          </Button>
        </TooltipTrigger>
        <TooltipContent className="max-w-80">{reason}</TooltipContent>
      </Tooltip>
    )
  }
  return (
    <>
      <Button variant="destructive" size="sm" onClick={() => setDeleteOpen(true)} data-tour="delete-version">
        {label}
      </Button>
      <DeleteVersionDialog project={project} version={v} open={deleteOpen} onOpenChange={setDeleteOpen} />
    </>
  )
}

/**
 * Option B (Figma 3187:15205): under the description, above the spec, while this version's latest install
 * is the one that failed. Starting another install clears it. The code Alert has the destructive variant
 * that the NDS Figma Alert lacks, so this uses it instead of the tinted info copy.
 */
function InstallFailedAlert({ project, version: v }: { project: Project; version: Version }) {
  const { jobs, install, installing } = useStore()
  const failed = failedInstall(jobs, project.id)
  if (!failed || failed.version !== v.number) return null
  return (
    <Alert variant="destructive">
      <TriangleAlert aria-hidden />
      <AlertTitle>This version couldn’t install</AlertTitle>
      <AlertDescription>A package download failed while installing.</AlertDescription>
      <AlertAction className="flex items-center gap-2">
        <Button variant="outline" size="xs" render={<Link to={`/jobs/${failed.id}`} />}>
          View job
        </Button>
        <Button variant="secondary" size="xs" disabled={installing != null} onClick={() => install(project.id, v.number)}>
          <RotateCw />
          Try again
        </Button>
      </AlertAction>
    </Alert>
  )
}

/** Shows while this version installs, then stays ~10s once it's done and dismisses itself. */
function InstallAlert({ project, version: v }: { project: Project; version: Version }) {
  const { installing, installDone, dismissInstallDone } = useStore()
  const navigate = useNavigate()
  if (installing?.projectId === project.id && installing.version === v.number) {
    return <InstallingStrip version={v} step={installing.step} jobId={installing.jobId} />
  }
  if (installDone?.projectId !== project.id || installDone.version !== v.number) return null
  return (
    <div className="flex min-h-12 items-center justify-between gap-3 rounded-md bg-success py-2 pr-2 pl-4 text-success-foreground" role="status">
      <span className="flex items-center gap-2 font-medium text-sm">
        <CircleCheck className="size-4" aria-hidden />
        Installed · ready to use on this machine
      </span>
      {/* User test 7 Oct: View log went away the moment the install finished. */}
      <span className="flex items-center gap-2">
        <Button variant="link" size="xs" className="text-success-foreground" onClick={() => navigate(`/jobs/${installDone.jobId}`)}>
          View log
        </Button>
        <Button variant="ghost" size="icon-sm" className="text-success-foreground" onClick={dismissInstallDone} aria-label="Dismiss">
          <X />
        </Button>
      </span>
    </div>
  )
}

/**
 * Delight frame 2925:10612: stage from the env_install job, plus the latest pixi log line in mono.
 * The log line cycles through this version's resolved packages to stand in for the real job log.
 */
function InstallingStrip({ version: v, step, jobId }: { version: Version; step: 1 | 2; jobId: string }) {
  const navigate = useNavigate()
  const packages = useMemo(() => resolve(v.requested).filter((p) => p.size), [v])
  const [i, setI] = useState(0)
  useEffect(() => {
    const t = window.setInterval(() => setI((n) => (n + 1) % packages.length), 280)
    return () => window.clearInterval(t)
  }, [packages.length])
  const line = packages[i]

  return (
    <div className="flex min-h-12 items-center justify-between gap-3 rounded-md bg-info py-2 pr-4 pl-4 text-info-foreground" role="status">
      <span className="flex items-center gap-2 font-medium text-sm">
        <Spinner size="sm" />
        Installing · {step === 1 ? 'downloading packages (step 1 of 2)' : 'linking packages (step 2 of 2)'}
      </span>
      <span className="flex items-center gap-4">
        {line && (
          <code className="font-mono text-muted-foreground-strong text-xs" aria-hidden>
            {line.name} {line.version} · {line.channel} · {line.size}
          </code>
        )}
        <Button variant="link" size="xs" className="text-info-foreground" onClick={() => navigate(`/jobs/${jobId}`)}>
          View log
        </Button>
      </span>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Environment specification                                           */
/* ------------------------------------------------------------------ */

function EnvironmentSpec({ project, version: v }: { project: Project; version: Version }) {
  const platformOption = (p: string) => (p === v.platforms[0] ? `${p} · this machine` : p)
  const [tab, setTab] = useState<'requested' | 'resolved'>('requested')
  const [query, setQuery] = useState('')
  const [platform, setPlatform] = useState(v.platforms[0])
  const [tomlOpen, setTomlOpen] = useState(false)
  const resolved = useMemo(() => resolve(v.requested), [v])
  const resolvedVersion = useMemo(() => new Map(resolved.map((p) => [p.name, p.version])), [resolved])
  const q = query.trim().toLowerCase()
  const requestedRows = v.requested.filter((p) => p.name.includes(q))
  const resolvedRows = resolved.filter((p) => p.name.includes(q))

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-base text-foreground leading-5">Environment specification</h3>
        <DropdownMenu>
          <DropdownMenuTrigger variant="outline" className="h-6 gap-1 px-2 text-xs [&_svg]:size-3">
            Files
            <ChevronDown className="size-3" />
          </DropdownMenuTrigger>
          <DropdownMenuPortal>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => setTomlOpen(true)}>
                <CodeXml />
                View pixi.toml
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => notBuilt('View pixi.lock')}>
                <CodeXml />
                View pixi.lock
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => notBuilt('Download pixi.toml and pixi.lock')}>
                <Download />
                Download pixi.toml and pixi.lock (.zip)
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenuPortal>
        </DropdownMenu>
      </div>

      <dl className="grid grid-cols-[88px_1fr] gap-x-1.5 gap-y-2 text-sm">
        <dt className="text-muted-foreground">Channels</dt>
        <dd className="text-foreground">{v.channels.join(', ')}</dd>
        <dt className="text-muted-foreground">Platforms</dt>
        <dd className="text-foreground">{v.platforms.join(', ')}</dd>
      </dl>

      <div className="flex flex-col gap-2">
        <h4 className="font-semibold text-base text-foreground leading-5">Packages</h4>
        <Tabs value={tab} onValueChange={(t) => setTab(t as typeof tab)}>
          <div className="flex items-end justify-between gap-2 border-border border-b pb-1.5">
            <TabsList variant="underline" className="border-0">
              <TabsTab value="requested">Specified ({v.requested.length})</TabsTab>
              <TabsTab value="resolved">All Resolved ({resolved.length})</TabsTab>
              <TabsIndicator />
            </TabsList>
            <div className="flex items-center gap-2">
              <div className="relative w-60">
                <Search className="pointer-events-none absolute top-1/2 left-3 z-10 size-[18px] -translate-y-1/2 text-muted-foreground" aria-hidden />
                <Input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search packages"
                  aria-label="Search packages"
                  className="pl-9"
                />
              </div>
              {tab === 'resolved' && (
                <Select value={platform} onValueChange={(p) => p && setPlatform(p)}>
                  <SelectTrigger className="w-auto" aria-label="Platform">
                    {/* Every label sits in one grid cell, so the trigger is as wide as the longest one. */}
                    <span className="grid text-left">
                      {v.platforms.map((p) => (
                        <span key={p} className="invisible col-start-1 row-start-1 whitespace-nowrap" aria-hidden>
                          {platformOption(p)}
                        </span>
                      ))}
                      <SelectValue className="col-start-1 row-start-1 whitespace-nowrap">
                        {(p: string) => platformOption(p)}
                      </SelectValue>
                    </span>
                  </SelectTrigger>
                  <SelectContent className="w-auto min-w-(--anchor-width)">
                    {v.platforms.map((p) => (
                      <SelectItem key={p} value={p}>
                        {platformOption(p)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
          </div>

          <TabsPanel value="requested" className="pt-1.5">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Version constraint</TableHead>
                  {/* Figma 2898:9796: what each constraint resolved to on this machine's platform. */}
                  <TableHead>Resolved version</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {requestedRows.map((p) => (
                  <TableRow key={p.name}>
                    <TableCell className="h-10 py-2">{p.name}</TableCell>
                    <TableCell className="h-10 py-2">{p.constraint}</TableCell>
                    <TableCell className="h-10 py-2">{resolvedVersion.get(p.name) ?? '—'}</TableCell>
                  </TableRow>
                ))}
                {requestedRows.length === 0 && <EmptyRow cols={3} query={query} />}
              </TableBody>
            </Table>
          </TabsPanel>
          <TabsPanel value="resolved" className="pt-1.5">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Version</TableHead>
                  <TableHead>Channel</TableHead>
                  <TableHead>Download size</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {resolvedRows.map((p) => (
                  <TableRow key={p.name}>
                    <TableCell className="h-10 py-2">{p.name}</TableCell>
                    <TableCell className="h-10 py-2">{p.version}</TableCell>
                    <TableCell className="h-10 py-2">{p.channel}</TableCell>
                    <TableCell className="h-10 py-2">{p.size ?? 'Unknown'}</TableCell>
                  </TableRow>
                ))}
                {resolvedRows.length === 0 && <EmptyRow cols={4} query={query} />}
              </TableBody>
            </Table>
          </TabsPanel>
        </Tabs>
      </div>

      <Dialog open={tomlOpen} onOpenChange={setTomlOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>pixi.toml</DialogTitle>
            <DialogDescription>
              <VersionRef version={v} lead />
            </DialogDescription>
            <DialogDescription>{project.path}/pixi.toml</DialogDescription>
          </DialogHeader>
          <CodeBlock code={pixiToml(project, v)} className="w-full">
            <CodeBlockBody />
          </CodeBlock>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function EmptyRow({ cols, query }: { cols: number; query: string }) {
  return (
    <TableRow>
      <TableCell colSpan={cols} className="h-20 text-center text-muted-foreground">
        No packages match “{query}”.
      </TableCell>
    </TableRow>
  )
}
