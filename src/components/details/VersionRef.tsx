import type { Version } from '@/data/sample'
import { cn } from '@/lib/utils'

/**
 * How one-line text (toasts, tooltips, alerts, subtitles) names a version (Smera, 2026-12-14): the description in
 * semibold, then the 7-character ID in code font. Dialogs don't name a version in the sentence; they show it as a row
 * (VersionBox in SyncDialogs). A version without a description reads "version <id>".
 */
export function VersionRef({ version: v, lead = false, className }: { version: Pick<Version, 'description' | 'id'>; lead?: boolean; className?: string }) {
  const d = v.description.trim()
  return (
    <span className={className}>
      {d ? <span className="font-semibold">{d}</span> : lead ? 'Version' : 'version'}{' '}
      <code className={cn('font-mono text-[0.92em]')}>{v.id}</code>
    </span>
  )
}

/** Title text for a version: its description, or "No description" (muted where it's shown). */
export function VersionTitle({ version: v, className }: { version: Pick<Version, 'description'>; className?: string }) {
  const d = v.description.trim()
  return <span className={cn(className, !d && 'font-normal text-muted-foreground')}>{d || 'No description'}</span>
}
