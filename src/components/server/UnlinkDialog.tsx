import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { Project } from '@/data/sample'
import { useStore } from '@/state/store'

/**
 * Figma `02f - Unlink from server: confirm` 3453:27656, from Unlink from server beside Share on the
 * project page. Removes only the link and this machine's copy of the server's line (nebi#734 51):
 * no version, tag or file changes here or on the server. It replaces the old Remote details stub.
 */
export function UnlinkDialog({ project, open, onOpenChange }: { project: Project; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { connection, unlink } = useStore()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[520px]">
        <DialogHeader>
          <DialogTitle>Unlink {project.name} from the server?</DialogTitle>
        </DialogHeader>
        <div className="grid gap-2 text-foreground text-sm">
          <p>Versions and files on this machine are kept.</p>
          <p>
            The project stops syncing with {connection?.url ?? 'the server'}, and its next push creates a new project on the server.
          </p>
        </div>
        <DialogFooter>
          <DialogClose render={<Button variant="secondary" />}>Cancel</DialogClose>
          <Button
            variant="destructive"
            onClick={() => {
              unlink(project.id)
              onOpenChange(false)
            }}
          >
            Unlink
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
