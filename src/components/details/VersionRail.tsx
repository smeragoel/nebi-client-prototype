import { Check, ChevronsLeft, ChevronsRight, PackageCheck, Search, TriangleAlert } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { PersonAvatar } from '@/components/avatar'
import { Alert, AlertAction, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { ME, type Project, shortWhen, type Version, versionName } from '@/data/sample'
import { cn } from '@/lib/utils'
import { useStore } from '@/state/store'
import { VersionTitle } from './VersionRef'
import { TagBadge } from './TagBadge'
import { type Gutter, gutters, type RailVersion, railVersions, showTagsBanner } from './sync'

/**
 * Left rail of project details, in chain order, newest first (nebi#731). Rows follow `Version timeline / Row`
 * (Figma 3368:20461): description first with one tag and Installed on the same line; author, time and a marker
 * ("Not pushed" / "Not downloaded") below, with Published and the 7-character ID on the right. A line hangs in the
 * gutter to the left of the cards (Smera, 2026-12-13): hollow dots and a dashed line for versions only on this
 * machine, filled dots and a solid line for the server's. No time groups (2026-12-14) and no state headers.
 *
 * While split (Figma 2A 3369:20717) a banner sits above the search, and the server's new versions run on a second
 * line that meets this machine's at the version both start from.
 */
export function VersionRail({
  project,
  selected,
  onSelect,
  onResolve,
  onResolveTags,
}: {
  project: Project
  selected: number
  onSelect: (n: number) => void
  /** Opens the decision dialog from the out-of-sync banner. */
  onResolve: () => void
  /** Opens the tags dialog from the "Tags differ" banner (Tag 3 3486:29981). */
  onResolveTags: () => void
}) {
  const [query, setQuery] = useState('')
  const [collapsed, setCollapsed] = useState(false)
  const listRef = useRef<HTMLElement>(null)
  const toggleRef = useRef<HTMLButtonElement>(null)

  const all = useMemo(() => railVersions(project), [project])
  const lines = useMemo(() => gutters(project, all), [project, all])
  const q = query.trim().toLowerCase()
  const matches = (v: Version) =>
    !q ||
    v.id.startsWith(q) ||
    v.description.toLowerCase().includes(q) ||
    v.author.name.toLowerCase().includes(q) ||
    v.tags.some((t) => t.toLowerCase().includes(q))
  // A search shows matching rows without the line: it would connect versions that aren't next to each other.
  const rows = all.map((v, i) => ({ v, g: q ? null : lines[i] })).filter((r) => matches(r.v))

  useEffect(() => {
    listRef.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [collapsed])

  const toggled = useRef(false)
  useEffect(() => {
    if (toggled.current) toggleRef.current?.focus()
  }, [collapsed])
  const toggle = (next: boolean) => {
    toggled.current = true
    setCollapsed(next)
  }

  const toggleLabel = collapsed ? 'Show versions' : 'Hide versions'
  const toggleButton = (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            ref={toggleRef}
            variant="outline"
            size="icon-sm"
            aria-label={toggleLabel}
            aria-expanded={!collapsed}
            onClick={() => toggle(!collapsed)}
          />
        }
      >
        {collapsed ? <ChevronsRight /> : <ChevronsLeft />}
      </TooltipTrigger>
      <TooltipContent side={collapsed ? 'right' : 'top'}>{toggleLabel}</TooltipContent>
    </Tooltip>
  )

  if (collapsed) {
    return (
      <aside className={cn(RAIL, 'w-8')} aria-label="Versions" data-tour="rail">
        <div className="flex min-h-0 w-8 flex-1 flex-col items-center gap-3">
          {toggleButton}
          {/* 3172:13490: the dot line on its own, the selected dot on a muted tile. */}
          <nav ref={listRef} aria-label="Version history" className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-9">
            {all.map((v, i) => (
              <Tooltip key={v.number}>
                <TooltipTrigger
                  render={
                    <button
                      type="button"
                      aria-label={versionName(v)}
                      aria-current={v.number === selected ? 'true' : undefined}
                      onClick={() => onSelect(v.number)}
                      className={cn(
                        'relative flex h-9 w-8 justify-center rounded-md outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring',
                        v.number === selected && 'bg-muted',
                      )}
                    />
                  }
                >
                  <RailLine gutter={lines[i]} className="relative" />
                </TooltipTrigger>
                <TooltipContent side="right">{versionName(v)}</TooltipContent>
              </Tooltip>
            ))}
          </nav>
        </div>
      </aside>
    )
  }

  return (
    // Starts at the window edge (-ml-9) with the page padding inside it, so the line in the gutter isn't clipped.
    <aside className={cn(RAIL, '-ml-9 w-[410px] pl-9')} aria-label="Versions" data-tour="rail">
      <div className="flex w-[374px] flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-base text-foreground leading-5">Versions</h2>
          {toggleButton}
        </div>

        {project.split && (
          <Alert variant="warning">
            <TriangleAlert aria-hidden />
            <AlertTitle>New versions on the server</AlertTitle>
            <AlertDescription>Choose what to do with your unpushed versions before pushing them.</AlertDescription>
            <AlertAction>
              <Button variant="outline" size="xs" onClick={onResolve}>
                Choose
              </Button>
            </AlertAction>
          </Alert>
        )}

        {showTagsBanner(project) && (
          <Alert variant="warning">
            <TriangleAlert aria-hidden />
            <AlertTitle>Tags differ from the server</AlertTitle>
            <AlertDescription>Choose which tags to keep.</AlertDescription>
            <AlertAction>
              <Button variant="outline" size="xs" onClick={onResolveTags}>
                Choose
              </Button>
            </AlertAction>
          </Alert>
        )}

        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 z-10 size-[18px] -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search versions"
              aria-label="Search versions"
              className="pl-9"
            />
          </div>
          {/* No Filters button: not in Figma and not designed yet (design QA X6, Smera 15 Dec). */}
        </div>
      </div>

      {/* The list scrolls on its own. It starts 36px further left (the page padding) so the line in the gutter isn't clipped. */}
      <nav ref={listRef} aria-label="Version history" className="-ml-9 flex min-h-0 w-[410px] flex-1 flex-col overflow-y-auto pt-1 pb-9 pl-9">
        <ul className="flex flex-col">
          {rows.map(({ v, g }) => (
            <li key={v.number} className="relative pb-1">
              {g && <RailLine gutter={g} className={cn('absolute top-0 bottom-0', g.lanes === 2 ? '-left-9' : '-left-6')} />}
              <VersionRow project={project} version={v} selected={v.number === selected} onSelect={() => onSelect(v.number)} />
            </li>
          ))}
        </ul>
        {rows.length === 0 && <p className="px-3 py-6 text-muted-foreground text-sm">No versions match “{query}”.</p>}
      </nav>
    </aside>
  )
}

/** Both widths animate over 200ms ease-out; instant with reduced motion. */
const RAIL = cn(
  'flex min-h-0 shrink-0 flex-col gap-3 overflow-hidden',
  'motion-safe:transition-[width] motion-safe:duration-200 motion-safe:ease-out',
)

/** Dot centre: 18px from the row's top, level with the first line of text. */
const DOT_Y = 18
const LANE_X = [8, 24] as const

/** The line and dot beside one row (Figma `Version timeline / Rail` 3368:20402). Decorative: the row's text carries the state. */
function RailLine({ gutter: g, className }: { gutter: Gutter; className?: string }) {
  const x = LANE_X[g.dotLane]
  const seg = (stroke: Gutter['above'], lane: number, from: number | 'top', to: number | 'bottom') =>
    stroke && (
      <span
        className={cn('absolute w-0 border-l-[1.5px]', stroke === 'dashed' ? 'border-primary border-dashed' : 'border-muted-foreground')}
        style={{ left: LANE_X[lane] - 0.75, top: from === 'top' ? 0 : from, bottom: to === 'bottom' ? 0 : undefined, height: to === 'bottom' ? undefined : (to as number) - (from === 'top' ? 0 : (from as number)) }}
      />
    )
  return (
    <span aria-hidden className={cn('pointer-events-none block', g.lanes === 2 ? 'w-9' : 'w-5', className)}>
      {seg(g.above, g.dotLane, 'top', DOT_Y - 5)}
      {seg(g.below, g.dotLane, DOT_Y + 5, 'bottom')}
      {g.pass && seg(g.pass, 1, 'top', 'bottom')}
      {g.join && (
        <svg className="absolute top-0 overflow-visible" style={{ left: LANE_X[0] + 5 }} width="12" height={DOT_Y} aria-hidden>
          <path d={`M 11 0 C 11 12 8 ${DOT_Y} 0 ${DOT_Y}`} fill="none" className="stroke-primary" strokeWidth="1.5" strokeDasharray="3 4" />
        </svg>
      )}
      <span
        className={cn(
          'absolute size-2.5 rounded-full',
          g.hollow ? 'border-2 border-primary bg-background' : 'bg-muted-foreground-strong',
        )}
        style={{ left: x - 5, top: DOT_Y - 5 }}
      />
    </span>
  )
}

/** How long the "just created" wash holds before it fades (delight 2925:11253). */
const FRESH_HOLD_MS = 600
const FRESH_FADE_MS = 1200

const MARKER = { 'not-pushed': 'Not pushed', 'server-only': 'Not downloaded', 'on-server': null } as const

function VersionRow({
  project,
  version: v,
  selected,
  onSelect,
}: {
  project: Project
  version: RailVersion
  selected: boolean
  onSelect: () => void
}) {
  const { installing, justCreated } = useStore()
  const isInstalling = installing?.projectId === project.id && installing.version === v.number
  const installed = project.installedVersion === v.number
  const published = v.publications.length > 0
  const marker = project.serverVersion == null ? null : MARKER[v.state]

  const [fresh, setFresh] = useState<'lit' | 'fading' | null>(() =>
    justCreated?.projectId === project.id && justCreated.version === v.number && Date.now() - justCreated.at < 2000
      ? 'lit'
      : null,
  )
  useEffect(() => {
    if (!fresh) return
    const t = window.setTimeout(() => setFresh(fresh === 'lit' ? 'fading' : null), fresh === 'lit' ? FRESH_HOLD_MS : FRESH_FADE_MS)
    return () => window.clearTimeout(t)
  }, [fresh])

  // Two badges at most after the description, so it keeps room (design QA P2, Smera 15 Dec): with Installed showing,
  // one tag and "+N"; otherwise two tags and "+N". Every tag shows in the version header.
  const room = installed || isInstalling ? 1 : 2
  const shown = v.tags.length <= room ? v.tags : v.tags.slice(0, Math.max(1, room - 1))
  const moreTags = v.tags.slice(shown.length)

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={selected ? 'true' : undefined}
      className={cn(
        'flex w-full flex-col gap-1 rounded-md border border-transparent bg-background px-3 py-2 text-left outline-none',
        'hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring',
        'motion-safe:transition-[background-color,border-color] motion-safe:duration-(--duration-fast) motion-safe:ease-(--ease-standard)',
        selected && 'border-border-strong bg-muted',
        fresh === 'lit' && 'border-primary/40 bg-primary/10 hover:bg-primary/10',
        fresh === 'fading' && 'motion-safe:duration-[1200ms] motion-safe:ease-out',
      )}
    >
      <span className="flex min-h-5 w-full items-center gap-1.5">
        <VersionTitle version={v} className="min-w-0 flex-1 truncate font-medium text-foreground text-sm leading-5" />
        {shown.map((tag) => (
          <TagBadge
            key={tag}
            project={project}
            version={v}
            tag={tag}
            serverOnly={v.serverOnly}
            plainTip={v.tags.length > 1 ? `Tags: ${v.tags.join(', ')}` : `Tag: ${tag}`}
            className="max-w-24 shrink-0"
          />
        ))}
        {moreTags.length > 0 && (
          <Tooltip>
            <TooltipTrigger render={<span className="shrink-0" />}>
              <Badge variant="outline" aria-label={`${moreTags.length} more tags: ${moreTags.join(', ')}`}>
                +{moreTags.length}
              </Badge>
            </TooltipTrigger>
            <TooltipContent className="max-w-80">Tags: {v.tags.join(', ')}</TooltipContent>
          </Tooltip>
        )}
        {isInstalling ? (
          <Badge className="border-transparent bg-info px-1.5 text-info-foreground">
            <Spinner size="xs" className="size-3" />
            Installing
          </Badge>
        ) : (
          installed && (
            <Badge className="border-transparent bg-success text-success-foreground">
              <Check />
              Installed
            </Badge>
          )
        )}
      </span>
      <span className="flex min-w-0 items-center gap-1.5">
        <PersonAvatar person={v.author} focusable={false} />
        <span className="min-w-0 flex-1 truncate text-muted-foreground text-xs leading-4">
          {v.author.name === ME.name ? 'You' : v.author.name} · {shortWhen(v)}
          {marker && ` · ${marker}`}
        </span>
        {published && (
          <Badge variant="secondary">
            <PackageCheck />
            Published
          </Badge>
        )}
        <code className="font-mono text-muted-foreground text-xs">{v.id}</code>
      </span>
    </button>
  )
}

