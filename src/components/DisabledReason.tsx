import type { ReactNode } from 'react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

/**
 * Shows why a control is disabled. A disabled button gets no pointer events, so the tooltip hangs on a focusable
 * wrapper. With no `reason`, the child renders as it is.
 */
export function DisabledReason({ reason, children }: { reason: string | null | undefined; children: ReactNode }) {
  if (!reason) return <>{children}</>
  return (
    <Tooltip>
      <TooltipTrigger render={<span tabIndex={0} className="inline-flex rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring" />}>
        {children}
      </TooltipTrigger>
      <TooltipContent className="max-w-80">{reason}</TooltipContent>
    </Tooltip>
  )
}
