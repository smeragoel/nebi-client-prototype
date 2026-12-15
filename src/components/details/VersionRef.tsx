import type { Version } from '@/data/sample'
import { cn } from '@/lib/utils'

/**
 * How text names a version, everywhere it mentions one (Smera, 2026-12-15, #739 Q8 B): the description in quotes, then
 * the 7-character ID in brackets, the whole name in semibold, e.g. **“Added seaborn” (4a2e9f1)**. The same characters
 * work where there's no formatting (versionName in sample.ts, aria labels). A verb goes before the name, never after.
 * Not for a version's own row or header, where the description and the ID in code font stay separate parts.
 *
 * - `plain`: no semibold, for muted secondary text such as the Edit tags menu's "on …" hint.
 * - `truncate`: in a single line, shorten the description (the ellipsis sits inside the quotes) and always keep the ID.
 * - Every version has a description (Philip, 2026-12-14: descriptions are required), so there's no fallback.
 */
export function VersionRef({
  version: v,
  plain = false,
  truncate = false,
  className,
}: {
  version: Pick<Version, 'description' | 'id'>
  /** No longer changes anything (it capitalised the old "version (id)" fallback); kept so callers don't break. */
  lead?: boolean
  plain?: boolean
  truncate?: boolean
  className?: string
}) {
  const d = v.description.trim()
  const weight = !plain && 'font-semibold'
  if (truncate) {
    return (
      <span className={cn('inline-flex min-w-0 max-w-full items-baseline', weight, className)}>
        <span className="truncate">{`“${d}`}</span>
        <span className="shrink-0 whitespace-nowrap">{`” (${v.id})`}</span>
      </span>
    )
  }
  return <span className={cn(weight, className)}>{`“${d}” (${v.id})`}</span>
}

/** Title text for a version: its description. Descriptions are required (Philip, 2026-12-14), so it's never empty. */
export function VersionTitle({ version: v, className }: { version: Pick<Version, 'description'>; className?: string }) {
  return <span className={className}>{v.description.trim()}</span>
}
