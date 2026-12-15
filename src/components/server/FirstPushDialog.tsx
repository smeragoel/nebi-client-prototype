import { useState } from 'react'
import { FormField } from '@/components/form/fields'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import type { Project } from '@/data/sample'
import { TAKEN_ON_SERVER } from '@/data/server'
import { useStore } from '@/state/store'

/**
 * Figma `04f - First push: name pre-filled` 3401:27608, `04h - name changed` 3493:70277,
 * `04g - name taken on the server` 3401:27678 and `04i - no name` 3493:70311.
 * The first push of a project with no server link always asks for its name on the server
 * (nebi#739 Q6, option B, agreed 2026-12-14), pre-filled with the local name, and makes the pusher
 * its owner. A name the server refuses (`server_name_taken`, nebi#733) turns the field red in place.
 * Names are unique on the whole server, including projects this account can't see, so the error
 * doesn't say whose it is. The name on this machine never changes.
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
  const { serverProjects, firstPush } = useStore()
  const [taken, setTaken] = useState<string[]>([])
  const [name, setName] = useState(project.name)
  const count = project.versions.filter((v) => v.number <= upTo).length
  const clean = name.trim()
  const key = clean.toLowerCase()
  const isTaken = (n: string) =>
    [...TAKEN_ON_SERVER, ...serverProjects.map((p) => p.name)].some((t) => t.toLowerCase() === n)
  const refused = taken.includes(key)
  const error = !clean ? 'Enter a name.' : refused ? 'This name is already taken on the server.' : null

  const push = () => {
    if (!clean || refused) return
    // The server answers after the request, so a taken name only shows once Create and push is clicked.
    if (isTaken(key)) return setTaken((t) => [...t, key])
    firstPush(project.id, upTo, clean)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[520px]">
        <form
          className="grid gap-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            push()
          }}
        >
          <DialogHeader>
            <DialogTitle>Create this project on the server?</DialogTitle>
          </DialogHeader>
          <FormField label="Name on the server" description="The name on this machine doesn’t change." error={error}>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              onFocus={(e) => e.currentTarget.select()}
              aria-invalid={error ? true : undefined}
              autoFocus
              spellCheck={false}
            />
          </FormField>
          <div className="grid gap-2 text-foreground text-sm">
            <p>This creates the project on the server with {count === 1 ? '1 version' : `its ${count} versions`}.</p>
            <p>You’ll be the owner. Only you and server admins can see it until you share it.</p>
          </div>
          <DialogFooter>
            <DialogClose render={<Button variant="secondary" />}>Cancel</DialogClose>
            <Button render={<button type="submit" />} disabled={!!error}>
              Create and push
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
