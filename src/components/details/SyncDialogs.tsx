import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { type Project, shortWhen, type Version } from '@/data/sample'
import { cn } from '@/lib/utils'
import { useStore } from '@/state/store'
import { VersionTitle } from './VersionRef'
import { unpushed } from './sync'

/**
 * Decision dialogs from the version-conflict section (Figma 3368:20343), built on one pattern (Smera, 2026-12-13):
 * the title states a fact, one line says what to do, the affected versions are a capped list, each choice says what
 * happens in one line, and the main button names the outcome.
 */

/** Versions listed before "+ N more". */
const LIST_CAP = 3

function who(v: Version) {
  return v.author.name === 'Sam Garcia' ? 'You' : v.author.name
}

function VersionList({ heading, link, rows }: { heading?: string; link?: React.ReactNode; rows: { label?: string; version: Version }[] }) {
  const shown = rows.slice(0, LIST_CAP)
  const more = rows.length - shown.length
  return (
    <div className="flex min-w-0 flex-col gap-2">
      {heading && (
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-muted-foreground">{heading}</span>
          {link}
        </div>
      )}
      <ul className="divide-y divide-border rounded-md border border-border">
        {shown.map(({ label, version: v }) => (
          <li key={`${label}-${v.number}`} className="flex items-center gap-3 px-3 py-2.5">
            {label && <span className="w-16 shrink-0 text-muted-foreground text-xs">{label}</span>}
            <VersionTitle version={v} className="min-w-0 flex-1 truncate font-medium text-foreground text-sm" />
            <span className="shrink-0 text-muted-foreground text-xs">
              {who(v)} · {shortWhen(v)}
            </span>
            <code className="shrink-0 font-mono text-muted-foreground text-xs">{v.id}</code>
          </li>
        ))}
        {more > 0 && <li className="px-3 py-2.5 text-muted-foreground text-sm">+ {more} more</li>}
      </ul>
    </div>
  )
}

/** A dialog names the version it acts on as a row, not inside its sentence (Smera, 2026-12-14; Vercel's rollback). */
export function VersionBox({ version }: { version: Version }) {
  return <VersionList rows={[{ version }]} />
}

/** Opened from a refused push or from the out-of-sync banner's Choose (screen 3 3372:21947, Dialog variants 3373:22853). */
export function ConflictDialog({
  project,
  open,
  onOpenChange,
  push,
}: {
  project: Project
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Set when a push was refused: the version that was being pushed. Unset when opened from the banner. */
  push?: { upTo: number } | null
}) {
  const { resolveSplit } = useStore()
  const navigate = useNavigate()
  const [choice, setChoice] = useState<'keep' | 'server'>('keep')
  const mine = unpushed(project)
  const n = mine.length
  const server = [...project.serverOnly].sort((a, b) => b.number - a.number)
  // Compare only the two newest: the server's on the left, mine on the right (Philip, Tyler, 2026-12-14). That diff is
  // what the choice changes: Use the server's loses the + rows, Keep mine leaves out the − rows.
  const compareNewest = () => {
    const theirs = server[0]
    const ours = mine.at(-1)
    if (!theirs || !ours) return
    onOpenChange(false)
    navigate(`/projects/${project.id}/compare?from=${ours.number}&base=${theirs.number}&to=${ours.number}`)
  }
  const installedIsMine = mine.some((v) => v.number === project.installedVersion)
  const newestMine = mine.at(-1)
  const pushingOne = push != null && newestMine != null && push.upTo !== newestMine.number
  const target = push ? mine.find((v) => v.number === push.upTo) : undefined
  const rest = mine.filter((v) => v.number > (push?.upTo ?? Infinity)).length

  const keepText = !push ? (
    'Your versions become the latest. The server’s versions stay, but their changes aren’t in yours. Nothing is pushed yet.'
  ) : pushingOne && target ? (
    <>
      Only the version you selected is pushed; your other {rest === 1 ? 'version stays' : `${rest} versions stay`} on this machine. The
      server’s versions stay, but their changes aren’t in yours.
    </>
  ) : (
    'Your versions are pushed and become the latest. The server’s versions stay, but their changes aren’t in yours.'
  )
  const serverText = `Your ${n === 1 ? 'version is' : `${n} versions are`} deleted from this machine${installedIsMine ? ', including the installed one. Nothing is installed afterwards.' : '.'}`

  const confirm = () => {
    resolveSplit(project.id, choice, { push: choice === 'keep' && push != null, upTo: push?.upTo })
    onOpenChange(false)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (o) setChoice('keep')
        onOpenChange(o)
      }}
    >
      <DialogContent className="max-w-[560px]">
        <DialogHeader>
          <DialogTitle>New versions on the server</DialogTitle>
          <DialogDescription>Choose what to do with your unpushed versions.</DialogDescription>
        </DialogHeader>

        <VersionList
          heading={server.length === 1 ? '1 version' : `${server.length} versions`}
          link={
            <Button variant="link" size="xs" className="h-auto p-0" onClick={compareNewest}>
              Compare newest versions
            </Button>
          }
          rows={server.map((version) => ({ version }))}
        />

        <RadioGroup value={choice} onValueChange={(v) => setChoice(v as typeof choice)} aria-label="What to do with your unpushed versions">
          <RadioGroupItem value="keep" variant="box" description={keepText} className={cn('w-full', choice === 'keep' && 'border-primary')}>
            Keep mine
          </RadioGroupItem>
          <RadioGroupItem value="server" variant="box" description={serverText} className={cn('w-full', choice === 'server' && 'border-primary')}>
            Use the server’s
          </RadioGroupItem>
        </RadioGroup>

        <DialogFooter>
          <DialogClose render={<Button variant="secondary" />}>Cancel</DialogClose>
          {choice === 'keep' ? (
            <Button onClick={confirm}>{push ? 'Keep mine and push' : 'Keep mine'}</Button>
          ) : (
            <Button variant="destructive" onClick={confirm}>
              Delete mine and use the server’s
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Before a push, when a tag also moved on the server since this machine last synced (Tag 1 3375:23796). */
export function TagMoveDialog({
  project,
  version,
  open,
  onOpenChange,
  onConfirm,
}: {
  project: Project
  version: Version
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
}) {
  const move = project.serverTagMove
  if (!move) return null
  const now = { ...version, description: move.on, author: move.by, justNow: false, hoursAgo: 1, ageDays: 0 }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[520px]">
        <DialogHeader>
          <DialogTitle>Tag “{move.tag}” is on another version on the server</DialogTitle>
          <DialogDescription>
            Pushing moves it to your version. Anyone who installs “{move.tag}” gets your version.
          </DialogDescription>
        </DialogHeader>
        <VersionList
          heading={`Tag “${move.tag}”`}
          rows={[
            { label: 'Now on', version: now },
            { label: 'After push', version },
          ]}
        />
        <DialogFooter>
          <DialogClose render={<Button variant="secondary" />}>Cancel</DialogClose>
          <Button
            onClick={() => {
              onOpenChange(false)
              onConfirm()
            }}
          >
            Push and move tag
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Delete 4 (3420:27047) and Delete 7 (3424:29147): an installed version is uninstalled first (nebi#731 Delete). */
export function DeleteVersionDialog({
  project,
  version,
  open,
  onOpenChange,
}: {
  project: Project
  version: Version
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { deleteVersion } = useStore()
  const installed = project.installedVersion === version.number
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[520px]">
        <DialogHeader>
          <DialogTitle>
            {installed ? 'Uninstall and delete this version?' : 'Delete this version?'}
          </DialogTitle>
          <DialogDescription>
            {installed && 'It’s uninstalled first, then deleted. '}It’s only on this machine and can’t be recovered.
          </DialogDescription>
        </DialogHeader>
        <VersionBox version={version} />
        <DialogFooter>
          <DialogClose render={<Button variant="secondary" />}>Cancel</DialogClose>
          <Button
            variant="destructive"
            onClick={() => {
              onOpenChange(false)
              deleteVersion(project.id, version.number)
            }}
          >
            {installed ? 'Uninstall and delete' : 'Delete version'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
