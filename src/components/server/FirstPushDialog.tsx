import { useState } from 'react'
import { FormField } from '@/components/form/fields'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import type { Project } from '@/data/sample'
import { TAKEN_ON_SERVER } from '@/data/server'
import { useStore } from '@/state/store'

/**
 * Figma `04f - First push: confirm` 3401:27608 and `04g - First push: name taken on the server`
 * 3401:27678. The first push of a project with no server link creates the server project under the
 * local name (nebi#739 Q6, option A) and makes the pusher its owner. It asks for another name only
 * when the server refuses that one (`server_name_taken`, nebi#733). Names are unique on the whole
 * server, including projects this account can't see.
 */
export function FirstPushDialog({
  project,
  upTo,
  open,
  onOpenChange,
}: {
  project: Project
  upTo: number
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { connection, serverProjects, firstPush } = useStore()
  const [taken, setTaken] = useState<string[]>([])
  const [name, setName] = useState(project.name)
  const count = project.versions.filter((v) => v.number <= upTo).length
  const host = connection?.url ?? 'the server'
  const isTaken = (n: string) => {
    const x = n.trim().toLowerCase()
    return [...TAKEN_ON_SERVER, ...serverProjects.map((p) => p.name)].some((t) => t.toLowerCase() === x)
  }
  const clean = name.trim()
  const asking = taken.length > 0

  const push = () => {
    if (isTaken(clean)) return setTaken((t) => [...t, clean])
    firstPush(project.id, upTo, clean)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[520px]">
        {!asking ? (
          <div className="grid gap-4">
            <DialogHeader>
              <DialogTitle>
                Push {project.name} to {host}?
              </DialogTitle>
            </DialogHeader>
            <div className="grid gap-2 text-foreground text-sm">
              <p>This creates the project on the server with {count === 1 ? '1 version' : `its ${count} versions`}.</p>
              <p>You’ll be the owner. Only you and server admins can see it until you share it.</p>
            </div>
            <DialogFooter>
              <DialogClose render={<Button variant="secondary" />}>Cancel</DialogClose>
              <Button onClick={push}>Push</Button>
            </DialogFooter>
          </div>
        ) : (
          <form
            className="grid gap-4"
            noValidate
            onSubmit={(e) => {
              e.preventDefault()
              if (clean && !taken.includes(clean)) push()
            }}
          >
            <DialogHeader>
              <DialogTitle>Name already in use</DialogTitle>
              <DialogDescription>
                A project named {taken.at(-1)} already exists on {host}. Enter a different name to use on the server. The name on this
                machine won’t change.
              </DialogDescription>
            </DialogHeader>
            <FormField label="Name on the server" error={taken.includes(clean) ? 'This name is already in use.' : !clean ? 'Enter a name.' : null}>
              <Input value={name} onChange={(e) => setName(e.target.value)} onFocus={(e) => e.currentTarget.select()} autoFocus spellCheck={false} />
            </FormField>
            <DialogFooter>
              <DialogClose render={<Button variant="secondary" />}>Cancel</DialogClose>
              <Button render={<button type="submit" />} disabled={!clean || taken.includes(clean)}>
                Push
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
