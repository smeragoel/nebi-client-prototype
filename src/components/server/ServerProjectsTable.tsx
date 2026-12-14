import { ArrowDown, ArrowUp, ArrowUpDown, Search } from 'lucide-react'
import { type ReactNode, useMemo, useState } from 'react'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { latestName, ME_USERNAME, ROLE_LABEL, type ServerProject, userLabel } from '@/data/server'

type SortKey = 'name' | 'latest'
type Sort = { key: SortKey; dir: 'asc' | 'desc' }

/** Minutes since the sample's relative push times, so Latest version sorts newest first. */
const AGO_MINUTES: Record<string, number> = {
  'just now': 0, '2 hours ago': 120, yesterday: 1440, '3 days ago': 4320, '5 days ago': 7200, '12 Nov': 44640,
}

const sortValue: Record<SortKey, (p: ServerProject) => string | number> = {
  name: (p) => p.name.toLowerCase(),
  latest: (p) => AGO_MINUTES[p.latest.pushedAgo] ?? 0,
}

/**
 * The server's project list, shared by the client Server page (02a 2512:15552) and the server
 * UI (02d 2392:6914). Columns follow nebi#739 changes 3 and 5: Owners and Your role replace
 * Namespace, and Latest version shows the description, who pushed it and when. On a server with
 * sign-in off, owners and "pushed by" would only ever say `anonymous`, so they're left out (Q1, B).
 */
export function ServerProjectsTable({
  projects,
  actions,
  actionsWidth,
  signIn = true,
  showRole = true,
  copiesHere,
}: {
  projects: ServerProject[]
  actions: (p: ServerProject) => ReactNode
  actionsWidth: string
  /** False on a server with sign-in turned off. */
  signIn?: boolean
  showRole?: boolean
  /** How many local projects are linked to this server project. */
  copiesHere?: (p: ServerProject) => number
}) {
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<Sort>({ key: 'name', dir: 'asc' })

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    const get = sortValue[sort.key]
    return projects
      .filter((p) => p.name.toLowerCase().includes(q))
      .sort((a, b) => {
        const [x, y] = [get(a), get(b)]
        const cmp = x < y ? -1 : x > y ? 1 : 0
        return sort.dir === 'asc' ? cmp : -cmp
      })
  }, [projects, query, sort])

  const head = (key: SortKey, label: string, className?: string) => {
    const active = sort.key === key
    const Icon = !active ? ArrowUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown
    return (
      <TableHead
        className={className}
        onClick={() => setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' }))}
        aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
      >
        <span className="flex-1">{label}</span>
        <Icon className={active ? 'size-3.5 text-foreground' : 'size-3.5 text-muted-foreground'} aria-hidden />
      </TableHead>
    )
  }

  const columns = 3 + (signIn ? 1 : 0) + (signIn && showRole ? 1 : 0)

  return (
    <>
      <div className="relative w-80">
        <Search className="pointer-events-none absolute top-1/2 left-3 z-10 size-[18px] -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search server projects"
          aria-label="Search server projects"
          className="pl-9"
        />
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            {head('name', 'Project', 'w-[330px]')}
            {head('latest', 'Latest version')}
            {signIn && <TableHead className="w-[200px]">Owners</TableHead>}
            {signIn && showRole && <TableHead className="w-[130px]">Your role</TableHead>}
            <TableHead className={actionsWidth}>Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((p) => {
            const copies = copiesHere?.(p) ?? 0
            return (
              <TableRow key={p.id}>
                <TableCell className="h-14 py-2">
                  <TwoLines first={p.name} second={copies > 0 ? `On this machine (${copies})` : undefined} />
                </TableCell>
                <TableCell className="h-14 py-2">
                  <TwoLines
                    first={latestName(p.latest)}
                    second={signIn ? `${userLabel(p.latest.pushedBy)} · ${p.latest.pushedAgo}` : p.latest.pushedAgo}
                  />
                </TableCell>
                {signIn && (
                  <TableCell className="h-14 py-2">
                    <Owners owners={p.owners} />
                  </TableCell>
                )}
                {signIn && showRole && <TableCell className="h-14 py-2">{ROLE_LABEL[p.role]}</TableCell>}
                <TableCell className="h-14 py-1">{actions(p)}</TableCell>
              </TableRow>
            )
          })}
          {rows.length === 0 && (
            <TableRow>
              <TableCell colSpan={columns} className="h-24 text-center text-muted-foreground">
                {query ? `No server projects match “${query}”.` : 'Nothing is shared with you on this server yet.'}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </>
  )
}

function TwoLines({ first, second }: { first: string; second?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="truncate text-foreground text-sm">{first}</span>
      {second && <span className="truncate text-muted-foreground text-xs">{second}</span>}
    </div>
  )
}

/** Two names, then an underlined "+N" whose tooltip lists the rest (Smera, 2026-12-14: no "more"). */
function Owners({ owners }: { owners: string[] }) {
  const label = (u: string) => (u === ME_USERNAME ? `${u} (you)` : u)
  const shown = owners.slice(0, 2)
  const rest = owners.slice(2)
  return (
    <span className="text-foreground text-sm">
      {shown.map(label).join(', ')}
      {rest.length > 0 && (
        <>
          {' '}
          <Tooltip>
            <TooltipTrigger render={<span tabIndex={0} className="cursor-default underline underline-offset-2" />}>
              +{rest.length}
            </TooltipTrigger>
            <TooltipContent className="max-w-80">{rest.map(label).join(', ')}</TooltipContent>
          </Tooltip>
        </>
      )}
    </span>
  )
}
