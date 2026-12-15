import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { ME, type Project, shortWhen, type Version } from '@/data/sample'
import { cn } from '@/lib/utils'
import { useStore } from '@/state/store'
import { VersionTitle } from './VersionRef'
import { changedTags, isUnpushed, localTagOn, serverTagOn, unpushed } from './sync'

/**
 * Decision dialogs from the version-conflict section (Figma 3368:20343), built on one pattern (Smera, 2026-12-13):
 * the title states a fact, one line says what to do, the affected versions are listed, each choice says what
 * happens in one line, and the main button names the outcome.
 */

function who(v: Version) {
  return v.author.name === ME.name ? 'You' : v.author.name
}

/**
 * Every version is listed. Past about three and a half rows the list scrolls inside the dialog, so the choices and
 * buttons stay in view; nothing hides behind "+ N more" (Smera, 2026-12-15; same as the Share dialog's access list).
 */
function VersionList({ heading, link, rows }: { heading?: string; link?: React.ReactNode; rows: { label?: string; version: Version }[] }) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      {heading && (
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-muted-foreground">{heading}</span>
          {link}
        </div>
      )}
      <ul className="max-h-[146px] divide-y divide-border overflow-y-auto rounded-md border border-border">
        {rows.map(({ label, version: v }) => (
          <li key={`${label}-${v.number}`} className="flex items-center gap-3 px-3 py-2.5">
            {label && <span className="w-16 shrink-0 text-muted-foreground text-xs">{label}</span>}
            <VersionTitle version={v} className="min-w-0 flex-1 truncate font-medium text-foreground text-sm" />
            <span className="shrink-0 text-muted-foreground text-xs">
              {who(v)} · {shortWhen(v)}
            </span>
            <code className="shrink-0 font-mono text-muted-foreground text-xs">{v.id}</code>
          </li>
        ))}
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
  project: liveProject,
  open,
  onOpenChange,
  push: livePush,
}: {
  project: Project
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Set when a push was refused: the version that was being pushed. Unset when opened from the banner. */
  push?: { upTo: number } | null
}) {
  // While it fades out, keep showing what was chosen from (design QA P1): the project changes underneath.
  const project = useFrozenWhileClosed(open, liveProject)
  const push = useFrozenWhileClosed(open, livePush)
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
    // Design QA F1: `back=choose` brings Exit Compare back to this dialog.
    navigate(`/projects/${project.id}/compare?from=${ours.number}&base=${theirs.number}&to=${ours.number}&back=choose${push ? `&push=${push.upTo}` : ''}`)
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

/** One side of a tag row: the version that has the tag, or what's there instead. */
function TagSide({ label, version, note }: { label: string; version: Version | null; note?: string }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <span className="w-11 shrink-0 text-muted-foreground text-xs">{label}</span>
      {version ? (
        <>
          <VersionTitle version={version} className="min-w-0 truncate font-medium text-foreground text-sm" />
          <code className="shrink-0 font-mono text-muted-foreground text-xs">{version.id}</code>
          {note && <span className="shrink-0 text-muted-foreground text-xs">· {note}</span>}
        </>
      ) : (
        <span className="text-muted-foreground text-sm">{note}</span>
      )}
    </div>
  )
}

/**
 * Tag 4 (3488:28752), Tag 5 (3488:30024), Tag 6 (3488:31261): tags this machine changed that the server also changed.
 * Opened from a refused push (Keep mine selected: the person was pushing) or from the rail's "Tags differ" banner
 * (Use the server's selected: the person is receiving). Keep mine from a push is the force push; from the banner it
 * keeps the tags here and the next push asks again. Use the server's is the manual pull (14 Dec review).
 */
export function TagsDifferDialog({
  project: liveProject,
  open,
  onOpenChange,
  push: livePush,
}: {
  project: Project
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Set when a push was refused: the version that was being pushed. Unset when opened from the banner. */
  push?: { upTo: number } | null
}) {
  const project = useFrozenWhileClosed(open, liveProject)
  const push = useFrozenWhileClosed(open, livePush)
  const { resolveTags } = useStore()
  const [choice, setChoice] = useState<'keep' | 'server'>(push ? 'keep' : 'server')
  // Each opening starts on the choice that fits where it came from.
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setChoice(push ? 'keep' : 'server')
  }
  const tags = changedTags(project)
  const one = tags.length === 1 ? tags[0] : null
  const keepText = push
    ? `Your tags replace the server’s. Anyone who installs ${one ?? 'these tags'} gets your ${one ? 'version' : 'versions'}.`
    : 'Your tags stay on this machine. Your next push replaces the server’s.'

  const confirm = () => {
    resolveTags(project.id, choice, { push: choice === 'keep' && push != null, upTo: push?.upTo })
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[560px]">
        <DialogHeader>
          <DialogTitle>Tags differ from the server</DialogTitle>
          <DialogDescription>These tags changed on the server since your last sync.</DialogDescription>
        </DialogHeader>

        <div className="flex min-w-0 flex-col gap-2">
          <span className="font-medium text-muted-foreground text-xs">{tags.length === 1 ? '1 tag' : `${tags.length} tags`}</span>
          {/* Every tag is listed; a long list scrolls so the choices stay in view (Smera, 2026-12-15). */}
          <ul className="max-h-[200px] divide-y divide-border overflow-y-auto rounded-md border border-border">
            {tags.map((t) => {
              const mine = localTagOn(project, t)
              return (
                <li key={t} className="flex items-start gap-3 px-3 py-2.5">
                  <span className="w-[72px] shrink-0 pt-0.5">
                    <Badge variant="outline" className="max-w-full">
                      <span className="truncate">{t}</span>
                    </Badge>
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <TagSide label="Server" version={serverTagOn(project, t)} note={serverTagOn(project, t) ? undefined : 'Not on the server'} />
                    <TagSide label="Yours" version={mine} note={mine ? (isUnpushed(project, mine) ? 'Not pushed' : undefined) : 'Removed'} />
                  </div>
                </li>
              )
            })}
          </ul>
        </div>

        <div className="flex flex-col gap-2">
          <RadioGroup value={choice} onValueChange={(v) => setChoice(v as typeof choice)} aria-label="Which tags to keep">
            <RadioGroupItem value="keep" variant="box" description={keepText} className={cn('w-full', choice === 'keep' && 'border-primary')}>
              Keep mine
            </RadioGroupItem>
            <RadioGroupItem
              value="server"
              variant="box"
              description="Your tag changes on this machine are undone. Versions don’t change."
              className={cn('w-full', choice === 'server' && 'border-primary')}
            >
              Use the server’s
            </RadioGroupItem>
          </RadioGroup>
          <p className="text-muted-foreground text-xs">To keep some of each, cancel and edit the tags on this machine.</p>
        </div>

        <DialogFooter>
          <DialogClose render={<Button variant="secondary" />}>Cancel</DialogClose>
          <Button onClick={confirm}>{choice === 'server' ? 'Use the server’s tags' : push ? 'Push my tags' : 'Keep mine'}</Button>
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

/** The last value seen while `open`, so a closing dialog doesn't re-render with changed data during its exit animation. */
function useFrozenWhileClosed<T>(open: boolean, value: T): T {
  const [last, setLast] = useState(value)
  if (open && last !== value) setLast(value)
  return open ? value : last
}
