import { Badge } from '@/components/ui/badge'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { Project, Version } from '@/data/sample'
import { cn } from '@/lib/utils'
import { serverTagOn, tagDiffers } from './sync'
import { VersionRef } from './VersionRef'

/**
 * A version's tag. On a version that's on the server, a tag that isn't where the server has it is dashed, the same
 * language as the dashed line of unpushed versions (Tag 2 3485:64313). Its tooltip says where the server has it, so
 * nobody has to remember (Smera's concern in the 14 Dec review). Otherwise the tooltip is `plainTip`, when given.
 */
export function TagBadge({
  project,
  version,
  tag,
  serverOnly,
  plainTip,
  className,
}: {
  project: Project
  version: Version
  tag: string
  serverOnly?: boolean
  plainTip?: string
  className?: string
}) {
  const differs = tagDiffers(project, version, tag, serverOnly)
  const on = differs ? serverTagOn(project, tag) : null
  const tip = differs ? (
    <>
      {project.tagsDiffer ? 'Tags differ' : 'Not pushed'}.{' '}
      {on ? (
        <>
          On the server, {tag} is on <VersionRef version={on} />.
        </>
      ) : (
        `The server doesn’t have ${tag}.`
      )}
    </>
  ) : (
    plainTip
  )
  const badge = (
    <Badge variant="outline" className={cn(differs && 'border-dashed border-muted-foreground', className)} />
  )
  if (!tip) {
    return (
      <Badge variant="outline" className={cn(differs && 'border-dashed', className)}>
        <span className="truncate">{tag}</span>
      </Badge>
    )
  }
  return (
    <Tooltip>
      <TooltipTrigger render={badge}>
        <span className="truncate">{tag}</span>
        {differs && <span className="sr-only"> (differs from the server)</span>}
      </TooltipTrigger>
      <TooltipContent className="max-w-80">{tip}</TooltipContent>
    </Tooltip>
  )
}
