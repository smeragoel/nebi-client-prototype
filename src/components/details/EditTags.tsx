import { Popover } from '@base-ui/react/popover'
import { Check, Pencil } from 'lucide-react'
import { useState } from 'react'
import { tagError } from '@/components/form/fields'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { Project, Version } from '@/data/sample'
import { cn } from '@/lib/utils'
import { useStore } from '@/state/store'
import { AUTO_TAG } from './sync'
import { VersionRef } from './VersionRef'

type Option = { kind: 'tag'; tag: string; checked: boolean; on: Version | null } | { kind: 'add'; tag: string }

const ROW =
  'flex w-full cursor-default items-center gap-2 rounded-md px-1.5 py-1 text-left text-sm outline-hidden select-none hover:bg-muted data-[active]:bg-muted'

/**
 * Tag 1a–1c (3493:69634, 3493:69742, 3493:69825): an Outline xs "Edit tags" button right after the version's tags opens
 * a menu, not a form (after Mobbin: Linear, Trello, Juicebox, Dovetail; Smera, 2026-12-15). An NDS Input finds or adds a
 * tag. Every tag in the project is a row with a check when it's on this version; a tag on another version says where,
 * and picking it moves it here. Typing a new name offers "Add tag …". Changes apply as you click: no Save, and no new
 * version. `latest` isn't listed: it always marks the newest version.
 */
export function EditTags({ project, version: v }: { project: Project; version: Version }) {
  const { setTags } = useStore()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)

  const typed = query.trim()
  const q = typed.toLowerCase()
  const mine = v.tags.filter((t) => t !== AUTO_TAG)
  const all = new Map<string, Version | null>()
  for (const t of mine) all.set(t, null)
  for (const x of project.versions) for (const t of x.tags) if (t !== AUTO_TAG && !all.has(t)) all.set(t, x)
  const tagRows: Option[] = [...all.entries()]
    .map(([tag, on]) => ({ kind: 'tag' as const, tag, checked: mine.includes(tag), on }))
    .filter((o) => !q || o.tag.toLowerCase().includes(q))
    .sort((a, b) => Number(b.checked) - Number(a.checked) || a.tag.localeCompare(b.tag))
  const isNew = typed !== '' && typed !== AUTO_TAG && !all.has(typed)
  const error = isNew ? tagError(typed) : typed === AUTO_TAG ? `${AUTO_TAG} always marks the newest version.` : null
  const options: Option[] = [...tagRows, ...(isNew && !error ? [{ kind: 'add' as const, tag: typed }] : [])]
  const current = Math.min(active, options.length - 1)

  const pick = (o: Option) => {
    if (o.kind === 'add') setTags(project.id, v.number, [...mine, o.tag])
    else setTags(project.id, v.number, o.checked ? mine.filter((t) => t !== o.tag) : [...mine, o.tag])
    setQuery('')
    setActive(0)
  }

  return (
    <Popover.Root
      open={open}
      onOpenChange={(o) => {
        if (o) {
          setQuery('')
          setActive(0)
        }
        setOpen(o)
      }}
    >
      <Popover.Trigger render={<Button variant="outline" size="xs" />}>
        <Pencil />
        Edit tags
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="start" sideOffset={6} className="isolate z-50">
          <Popover.Popup
            aria-label="Edit tags"
            initialFocus={() => document.getElementById(`edit-tags-${v.number}`)}
            className={cn(
              'flex w-80 origin-(--transform-origin) flex-col gap-1 rounded-lg bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10 outline-none',
              'data-[starting-style]:translate-y-1 data-[starting-style]:opacity-0 data-[ending-style]:translate-y-1 data-[ending-style]:opacity-0',
              'motion-safe:transition-[opacity,transform] motion-safe:duration-(--duration-base) motion-safe:ease-(--ease-emphasized)',
            )}
          >
            <Input
              id={`edit-tags-${v.number}`}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setActive(0)
              }}
              placeholder="Find or add a tag…"
              aria-label="Find or add a tag"
              aria-invalid={error ? true : undefined}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                  e.preventDefault()
                  if (options.length) setActive((current + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length)
                } else if (e.key === 'Enter') {
                  e.preventDefault()
                  if (options[current]) pick(options[current])
                }
              }}
            />

            {options.length > 0 && (
              <div role="group" aria-label="Tags" className="flex max-h-60 flex-col overflow-y-auto">
                {options.map((o, i) =>
                  o.kind === 'tag' ? (
                    <button
                      key={o.tag}
                      type="button"
                      aria-pressed={o.checked}
                      data-active={typed && i === current ? '' : undefined}
                      onClick={() => pick(o)}
                      onMouseEnter={() => setActive(i)}
                      className={ROW}
                    >
                      <span className="flex min-w-0 flex-1 items-baseline gap-2">
                        <span className="shrink-0 font-medium text-foreground">{o.tag}</span>
                        {!o.checked && o.on && (
                          <span className="flex min-w-0 items-baseline gap-1 text-muted-foreground">
                            <span className="shrink-0">on</span>
                            <VersionRef version={o.on} plain truncate />
                          </span>
                        )}
                      </span>
                      <span className="flex size-4 shrink-0 items-center justify-center">{o.checked && <Check className="size-4" aria-hidden />}</span>
                    </button>
                  ) : (
                    <button
                      key="add"
                      type="button"
                      data-active={i === current ? '' : undefined}
                      onClick={() => pick(o)}
                      onMouseEnter={() => setActive(i)}
                      className={ROW}
                    >
                      <span className="min-w-0 truncate">
                        Add tag “<span className="font-mono">{o.tag}</span>”
                      </span>
                    </button>
                  ),
                )}
              </div>
            )}
            {error && <p className="px-1.5 py-1 text-destructive-foreground text-xs">{error}</p>}
            {options.length === 0 && !error && <p className="px-1.5 py-1 text-muted-foreground text-sm">No tags yet. Type a name to add one.</p>}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}
