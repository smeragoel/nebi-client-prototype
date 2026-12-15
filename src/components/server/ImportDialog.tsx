import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FormField } from '@/components/form/fields'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import type { ServerProject } from '@/data/server'
import { useStore } from '@/state/store'

export type ImportKind = 'import' | 'import-install' | 'copy'

/**
 * Figma `04 Import / Install Flows` 2371:28894: 04a Import and install 2371:28829, 04b name taken
 * 2371:29100, 04d Import 3401:27475 and 04e Import another copy 3401:27541. An import always makes a
 * new local project, so the same server project can be imported again under another name (nebi#739
 * change 7). The only check is that the name is free on this machine, ignoring case (nebi#734 40).
 */
export function ImportDialog({
  project,
  kind,
  open,
  onOpenChange,
}: {
  project: ServerProject
  kind: ImportKind
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { projects, importFromServer } = useStore()
  const navigate = useNavigate()
  const taken = (n: string) => projects.some((p) => p.name.toLowerCase() === n.trim().toLowerCase())
  const firstFree = () => {
    if (kind !== 'copy' && !taken(project.name)) return project.name
    for (let n = 2; ; n++) if (!taken(`${project.name}-${n}`)) return `${project.name}-${n}`
  }
  const [name, setName] = useState(firstFree)
  const [touched, setTouched] = useState(false)
  const clean = name.trim()
  const error = !clean ? (touched ? 'Enter a name.' : null) : taken(clean) ? 'A project with this name already exists.' : null
  const andInstall = kind === 'import-install'

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setTouched(true)
    if (!clean || taken(clean)) return
    importFromServer(project.id, clean, andInstall, (id) => navigate(`/projects/${id}`))
    onOpenChange(false)
  }

  // Factual titles with no names (dialog rule; design QA I6): the name is in the field below.
  const title = kind === 'copy' ? 'Import another copy of this project?' : andInstall ? 'Import and install this project?' : 'Import this project?'

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[520px]">
        <form onSubmit={submit} className="grid gap-4" noValidate>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>
              {kind === 'copy'
                ? `${project.name} is already on this machine. Enter a name for the new copy. Both copies stay linked to the same project on the server.`
                : 'Enter a name for the project on this machine.'}
            </DialogDescription>
          </DialogHeader>
          <FormField label="Project name" error={error}>
            <Input
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                setTouched(true)
              }}
              onFocus={(e) => e.currentTarget.select()}
              autoFocus
              spellCheck={false}
            />
          </FormField>
          <DialogFooter>
            <DialogClose render={<Button variant="secondary" />}>Cancel</DialogClose>
            <Button render={<button type="submit" />} disabled={!clean || taken(clean)}>
              {andInstall ? 'Import and install' : 'Import'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
