import { Plus, Trash2 } from 'lucide-react'
import { type ReactNode, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxValue,
} from '@/components/ui/combobox'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { toast } from '@/components/ui/toast'
import type { RequestedPackage } from '@/data/sample'
import { isPlatformName, KNOWN_PLATFORMS, platformLabel } from '@/lib/platforms'
import { cn } from '@/lib/utils'

/**
 * Form pieces shared by Create project (3006:11876, pixi.toml 3011:11906) and
 * Create new version (3006:11933, pixi.toml 3011:11986). Fields fill their section's column.
 */

export const NAME_PATTERN = /^[A-Za-z0-9_.-]+$/

const TAG_PATTERN = /^[A-Za-z][A-Za-z0-9._-]*$/

export function tagError(tag: string) {
  if (TAG_PATTERN.test(tag)) return null
  if (!/^[A-Za-z]/.test(tag)) return `“${tag}” can’t be used: tags must start with a letter.`
  return `“${tag}” can’t be used: tags use letters, numbers, dots, hyphens and underscores.`
}

/** The column every create page sits in: header, section rows and footer share it. */
export const PAGE_COLUMN = 'mx-auto w-full max-w-[1080px]'

/**
 * One section row (2026-09-28 layout pass): a 280px intro with the section title and one line of
 * context, then the fields. Rows are divided by a rule; below 900px the intro stacks above its fields.
 */
export function FormSection({
  id,
  title,
  intro,
  children,
}: {
  id: string
  title: string
  intro: ReactNode
  children: ReactNode
}) {
  return (
    <section
      aria-labelledby={`${id}-heading`}
      className="grid grid-cols-[280px_minmax(0,1fr)] gap-12 border-border border-t py-6 first:border-t-0 max-[900px]:grid-cols-1 max-[900px]:gap-4"
    >
      <div className="flex flex-col gap-1">
        <h2 id={`${id}-heading`} className="font-semibold text-base text-foreground">
          {title}
        </h2>
        <p className="text-muted-foreground text-sm">{intro}</p>
      </div>
      <div className="flex min-w-0 flex-col gap-6">{children}</div>
    </section>
  )
}

export function FormField({
  label,
  description,
  error,
  children,
}: {
  label: string
  description?: string
  error?: string | null
  children: ReactNode
}) {
  return (
    <Field invalid={!!error} className="w-full min-w-0 gap-1">
      <FieldLabel className="text-foreground">{label}</FieldLabel>
      {children}
      {error ? (
        <FieldError match className="text-xs">
          {error}
        </FieldError>
      ) : (
        description && <FieldDescription>{description}</FieldDescription>
      )}
    </Field>
  )
}

/** Figma `Platforms field` 2917:25100: multi-select chips, this machine first, any pixi name can be typed in. */
export function PlatformsField({
  machine,
  value,
  onChange,
  error,
  description = 'Your machine’s platform is added. For uncommon platforms, type pixi’s name (e.g. linux-ppc64le).',
}: {
  machine: string
  value: string[]
  onChange: (value: string[]) => void
  error: string | null
  description?: string
}) {
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()
  const known = [machine, ...Object.keys(KNOWN_PLATFORMS).filter((p) => p !== machine)]
  const custom = value.filter((p) => !known.includes(p))
  const typed = q && isPlatformName(q) && !known.includes(q) && !custom.includes(q) ? [q] : []
  // Filtered here rather than by Base UI so the "Add …" row and the matches always agree.
  const items = [
    ...[...known, ...custom].filter((id) => !q || platformLabel(id, machine).toLowerCase().includes(q)),
    ...typed,
  ]

  return (
    <Field invalid={!!error} className="w-full min-w-0 gap-1">
      <FieldLabel className="text-foreground">Platforms</FieldLabel>
      <Combobox
        multiple
        items={items}
        filter={null}
        autoHighlight
        value={value}
        onValueChange={(next) => {
          onChange(next)
          setQuery('')
        }}
        inputValue={query}
        onInputValueChange={setQuery}
        itemToStringLabel={(id: string) => platformLabel(id, machine)}
      >
        <ComboboxChips>
          <ComboboxValue>
            {(selected: string[]) =>
              selected.map((id) => <ComboboxChip key={id}>{platformLabel(id, machine)}</ComboboxChip>)
            }
          </ComboboxValue>
          <ComboboxInput placeholder={value.length ? '' : 'Add a platform'} />
        </ComboboxChips>
        <ComboboxContent>
          <ComboboxEmpty>No match. Type pixi’s name for it, e.g. linux-ppc64le.</ComboboxEmpty>
          <ComboboxList>
            {(id: string) => (
              <ComboboxItem key={id} value={id}>
                {typed.includes(id) ? `Add “${id}”` : platformLabel(id, machine)}
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
      {error ? (
        <FieldError match className="text-xs">
          {error}
        </FieldError>
      ) : (
        <FieldDescription>{description}</FieldDescription>
      )}
    </Field>
  )
}

/**
 * Match-spec operators for the add row and package rows (Figma 3298:20315). "None" adds no operator, so the
 * version is used as written ("3.11.*"); a blank version allows any version.
 */
const VERSION_OPERATORS = [
  ['none', 'the version as written'],
  ['>=', 'at least'],
  ['==', 'exactly'],
  ['<=', 'at most'],
  ['>', 'newer than'],
  ['<', 'older than'],
  ['!=', 'anything but'],
  ['~=', 'compatible with'],
] as const
type VersionOperator = (typeof VERSION_OPERATORS)[number][0]

const operatorLabel = (op: VersionOperator) => (op === 'none' ? 'None' : op)

/** Builds the stored match spec. An operator typed into the version (e.g. "<2") wins over the select. */
function buildConstraint(op: VersionOperator, version: string) {
  const t = version.trim()
  if (!t) return '*'
  if (/^[<>=!~]/.test(t) || op === 'none') return t
  return `${op}${t}`
}

function OperatorOptions() {
  return VERSION_OPERATORS.map(([op, meaning]) => (
    <SelectItem key={op} value={op}>
      <span className={op === 'none' ? 'shrink-0' : 'w-6 shrink-0 font-mono'}>{operatorLabel(op)}</span>
      <span className="text-muted-foreground">{meaning}</span>
    </SelectItem>
  ))
}

/* Shared column grid (Figma 01f): Package name = Name column, operator + version = Version constraint
   column, Add package = actions column. */
const NAME_COL = 'w-[200px]'
const ACTIONS_COL = 'w-[138px]'

/**
 * The add row + packages table that fill the Packages section. The section's intro carries the
 * helper text and its heading labels the table, so neither repeats here.
 */
export function PackagesEditor({
  requested,
  onChange,
  labelledBy,
  emptyText = 'No packages yet. You can still create an empty project.',
}: {
  requested: RequestedPackage[]
  onChange: (next: RequestedPackage[]) => void
  labelledBy: string
  emptyText?: string
}) {
  const [pkg, setPkg] = useState('')
  const [operator, setOperator] = useState<VersionOperator>('>=')
  const [constraint, setConstraint] = useState('')
  const [error, setError] = useState<string | null>(null)
  const pkgRef = useRef<HTMLInputElement>(null)

  const add = () => {
    const n = pkg.trim().toLowerCase()
    if (!n) {
      setError('Enter a package name.')
      pkgRef.current?.focus()
      return
    }
    if (!NAME_PATTERN.test(n)) {
      setError('Package names use letters, numbers, hyphens, underscores or dots.')
      pkgRef.current?.focus()
      return
    }
    const c = buildConstraint(operator, constraint)
    const exists = requested.some((p) => p.name === n)
    onChange(exists ? requested.map((p) => (p.name === n ? { name: n, constraint: c } : p)) : [...requested, { name: n, constraint: c }])
    if (exists) toast.add({ title: `Updated ${n}`, description: `Version constraint is now ${c}.` })
    setPkg('')
    setConstraint('')
    setError(null)
    pkgRef.current?.focus()
  }

  const onEnter = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      add()
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        {/* Figma 3287:18720: Package name · Version (the label covers operator + number) · Add package. */}
        <div className="flex items-end gap-2">
          <Field invalid={!!error} className={`${NAME_COL} shrink-0 gap-1`}>
            <FieldLabel className="text-foreground">Package name</FieldLabel>
            <Input
              ref={pkgRef}
              value={pkg}
              onChange={(e) => {
                setPkg(e.target.value)
                setError(null)
              }}
              onKeyDown={onEnter}
              placeholder="Package name"
              autoComplete="off"
              spellCheck={false}
            />
          </Field>
          <Field className="min-w-0 flex-1 gap-1">
            <FieldLabel id={`${labelledBy}-version`} className="text-foreground">
              Version
            </FieldLabel>
            <div className="flex gap-2">
              <Select value={operator} onValueChange={(v) => v && setOperator(v as VersionOperator)}>
                <SelectTrigger className="w-20 shrink-0" aria-label="Version operator">
                  <SelectValue>{(v: VersionOperator) => operatorLabel(v)}</SelectValue>
                </SelectTrigger>
                <SelectContent align="start" className="min-w-56">
                  <OperatorOptions />
                </SelectContent>
              </Select>
              <Input
                value={constraint}
                onChange={(e) => setConstraint(e.target.value)}
                onKeyDown={onEnter}
                placeholder="e.g. 1.0"
                aria-labelledby={`${labelledBy}-version`}
                autoComplete="off"
                spellCheck={false}
                className="min-w-0 flex-1"
              />
            </div>
          </Field>
          <Button type="button" variant="secondary" size="lg" className="h-8 w-[130px] shrink-0" onClick={add}>
            <Plus />
            Add package
          </Button>
        </div>
        {error && (
          <p className="text-destructive-foreground text-xs" role="alert">
            {error}
          </p>
        )}
      </div>

      <Table aria-labelledby={labelledBy}>
        <TableHeader>
          <TableRow>
            <TableHead className={NAME_COL}>Name</TableHead>
            <TableHead>Version constraint</TableHead>
            <TableHead className={ACTIONS_COL}>
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {requested.map((p) => (
            <PackageRow
              key={p.name}
              pkg={p}
              onChange={(constraint) => onChange(requested.map((r) => (r.name === p.name ? { ...r, constraint } : r)))}
              onRemove={() => onChange(requested.filter((r) => r.name !== p.name))}
            />
          ))}
          {requested.length === 0 && (
            <TableRow>
              <TableCell colSpan={3} className="h-16 text-center text-muted-foreground">
                {emptyText}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  )
}

/** Splits a stored match spec into the row's operator and version. No operator ("3.11.*", "*") reads as None. */
function splitConstraint(constraint: string): [VersionOperator, string] {
  if (constraint === '*' || !constraint) return ['none', '']
  const op = VERSION_OPERATORS.find(([o]) => o !== 'none' && constraint.startsWith(o))?.[0]
  return op ? [op, constraint.slice(op.length)] : ['none', constraint]
}

/**
 * UX review `05` option A (3236:15319, chosen by Smera 2026-10-26): every row's constraint is editable in place,
 * an operator select and a version input, so changing a version no longer means delete and re-add (Johnny, testing).
 * The name stays text. The version saves on blur or Enter; blank means any version.
 */
function PackageRow({
  pkg,
  onChange,
  onRemove,
}: {
  pkg: RequestedPackage
  onChange: (constraint: string) => void
  onRemove: () => void
}) {
  const [operator, version] = splitConstraint(pkg.constraint)
  const [draft, setDraft] = useState(version)
  const commit = () => {
    const next = buildConstraint(operator, draft)
    if (next !== pkg.constraint) onChange(next)
    setDraft(splitConstraint(next)[1])
  }

  return (
    <TableRow>
      <TableCell className="h-10 py-2">{pkg.name}</TableCell>
      <TableCell className="h-10 py-1 pr-0 pl-2">
        <div className="flex items-center gap-2">
          <Select value={operator} onValueChange={(v) => v && onChange(buildConstraint(v as VersionOperator, draft))}>
            <SelectTrigger className="w-20 shrink-0" aria-label={`Version operator for ${pkg.name}`}>
              <SelectValue>{(v: VersionOperator) => operatorLabel(v)}</SelectValue>
            </SelectTrigger>
            <SelectContent align="start" className="min-w-56">
              <OperatorOptions />
            </SelectContent>
          </Select>
          <Input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                commit()
              }
            }}
            placeholder="any"
            aria-label={`Version for ${pkg.name}`}
            autoComplete="off"
            spellCheck={false}
            className="min-w-0 flex-1"
          />
        </div>
      </TableCell>
      <TableCell className="h-10 py-1 text-center">
        <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove ${pkg.name}`} onClick={onRemove}>
          <Trash2 />
        </Button>
      </TableCell>
    </TableRow>
  )
}

/**
 * Free-text chips with optional suggestions (Channels and Tags on Create new version, 2914:9164).
 * Enter or Tab adds what's typed. `invalid` returns an error for a chip, which then shows in red with
 * the error under the field (the "2025-q3" state).
 */
export function ChipsField({
  label,
  value,
  onChange,
  suggestions = [],
  placeholder,
  description,
  invalid,
  normalize = (s) => s.trim(),
}: {
  label: string
  value: string[]
  onChange: (value: string[]) => void
  suggestions?: string[]
  placeholder: string
  description: string
  invalid?: (chip: string) => string | null
  normalize?: (s: string) => string
}) {
  const [query, setQuery] = useState('')
  const typed = normalize(query)
  const q = typed.toLowerCase()
  const known = [...new Set([...suggestions, ...value])]
  const extra = typed && !known.includes(typed) ? [typed] : []
  const items = [...known.filter((s) => !q || s.toLowerCase().includes(q)), ...extra]
  const errors = value.map((v) => invalid?.(v)).filter((e): e is string => !!e)

  return (
    <Field invalid={errors.length > 0} className="w-full min-w-0 gap-1">
      <FieldLabel className="text-foreground">{label}</FieldLabel>
      <Combobox
        multiple
        items={items}
        filter={null}
        autoHighlight
        value={value}
        onValueChange={(next) => {
          onChange(next)
          setQuery('')
        }}
        inputValue={query}
        onInputValueChange={setQuery}
      >
        <ComboboxChips>
          <ComboboxValue>
            {(selected: string[]) =>
              selected.map((chip) => (
                <ComboboxChip
                  key={chip}
                  className={cn(invalid?.(chip) && 'border-destructive-foreground text-destructive-foreground')}
                >
                  {chip}
                </ComboboxChip>
              ))
            }
          </ComboboxValue>
          <ComboboxInput
            placeholder={placeholder}
            onKeyDown={(e) => {
              // Dharhas, 14 Oct testing: Tab should save a tag, not only Enter. With nothing typed, Tab moves on.
              if (e.key !== 'Tab' || e.shiftKey || !typed) return
              e.preventDefault()
              if (!value.includes(typed)) onChange([...value, typed])
              setQuery('')
            }}
          />
        </ComboboxChips>
        {items.length > 0 && (
          <ComboboxContent>
            <ComboboxEmpty>Type a name and press Enter.</ComboboxEmpty>
            <ComboboxList>
              {(item: string) => (
                <ComboboxItem key={item} value={item}>
                  {extra.includes(item) ? `Add “${item}”` : item}
                </ComboboxItem>
              )}
            </ComboboxList>
          </ComboboxContent>
        )}
      </Combobox>
      {errors.map((e) => (
        <FieldError key={e} match className="text-xs">
          {e}
        </FieldError>
      ))}
      <FieldDescription>{description}</FieldDescription>
    </Field>
  )
}
