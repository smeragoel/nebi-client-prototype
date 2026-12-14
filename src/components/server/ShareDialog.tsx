import { Menu } from '@base-ui/react/menu'
import { ChevronDown } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Avatar, AvatarFallback } from '@/components/avatar'
import { Button } from '@/components/ui/button'
import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList } from '@/components/ui/combobox'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu'
import { toast } from '@/components/ui/toast'
import { DIRECTORY, type Principal, principalDetail, ROLE_DETAIL, ROLE_LABEL, type Role, SAM, type ServerProject } from '@/data/server'
import { useStore } from '@/state/store'

const ROLES: Role[] = ['owner', 'edit', 'view']

/** The toast's sentence for a role someone was just given. */
const NOW_CAN: Record<Role, string> = { owner: 'is now an owner of', edit: 'can now edit', view: 'can now view' }

/**
 * Figma `02c - Share` 2512:16436 and `02c - Share roles` 3397:26503: add a person or group with a role, change or
 * remove access per row, every change confirmed by an undoable toast (2510:21938). Owner goes to people only; groups
 * get Can edit or Can view (nebi#739 change 13). Each role says what it allows (change 14). People show by username,
 * since the server knows no email or display name (nebi#742). The list keeps the order access was given and scrolls
 * inside the dialog, so the add row and Done stay in view. No Copy link: there are no share links (nebi#742).
 */
export function ShareDialog({
  project,
  open,
  onOpenChange,
}: {
  project: ServerProject
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { serverProjects, setAccess } = useStore()
  const access = serverProjects.find((p) => p.id === project.id)?.access ?? project.access
  const [picked, setPicked] = useState<Principal | null>(null)
  const [query, setQuery] = useState('')
  const [role, setRole] = useState<Role>('view')

  const candidates = useMemo(() => {
    const q = query.trim().toLowerCase()
    const has = new Set(access.map((g) => g.principal.id))
    if (!q) return []
    return DIRECTORY.filter((p) => !has.has(p.id) && p.name.toLowerCase().includes(q))
  }, [access, query])

  const change = (principal: Principal, next: Role | null, was: Role | null) => {
    const at = access.findIndex((g) => g.principal.id === principal.id)
    setAccess(project.id, principal, next)
    const undo = { children: 'Undo', onClick: () => setAccess(project.id, principal, was, at < 0 ? undefined : at) }
    if (was == null && next) {
      toast.add({ title: `Shared ${project.name}`, description: `${principal.name} ${NOW_CAN[next]} this project.`, type: 'success', actionProps: undo })
    } else if (next) {
      toast.add({ title: 'Access updated', description: `${principal.name} ${NOW_CAN[next]} ${project.name}.`, type: 'success', actionProps: undo })
    } else {
      toast.add({ title: 'Access removed', description: `${principal.name} can no longer open ${project.name}.`, type: 'success', actionProps: undo })
    }
  }

  const pick = (p: Principal | null) => {
    setPicked(p)
    // A group can't be an owner (Figma 3397:26715), so Owner falls back to Can view.
    if (p?.kind === 'group' && role === 'owner') setRole('view')
  }

  const share = () => {
    if (!picked) return
    change(picked, role, null)
    setPicked(null)
    setQuery('')
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setPicked(null)
          setQuery('')
          setRole('view')
        }
        onOpenChange(next)
      }}
    >
      <DialogContent className="max-w-[520px]">
        <DialogHeader>
          <DialogTitle>Share {project.name}</DialogTitle>
          <DialogDescription>People and groups you add can open this project on the server.</DialogDescription>
        </DialogHeader>

        <div className="grid gap-1.5">
          <label htmlFor="share-with" className="font-medium text-foreground text-sm">
            Add people or groups
          </label>
          <div className="flex gap-2">
            <Combobox
              items={candidates}
              filter={null}
              autoHighlight
              value={picked}
              onValueChange={(p: Principal | null) => pick(p)}
              inputValue={query}
              onInputValueChange={(q) => {
                setQuery(q)
                if (picked && q !== picked.name) setPicked(null)
              }}
              itemToStringLabel={(p: Principal) => p.name}
              isItemEqualToValue={(a: Principal, b: Principal) => a.id === b.id}
            >
              <ComboboxInput
                id="share-with"
                placeholder="Search people or groups"
                fieldClassName="flex-1 [&_[data-slot=combobox-trigger]]:hidden"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && picked) share()
                }}
              />
              <ComboboxContent>
                <ComboboxEmpty>{query.trim() ? 'No one by that name has signed in to this server.' : null}</ComboboxEmpty>
                <ComboboxList>
                  {(p: Principal) => (
                    <ComboboxItem key={p.id} value={p}>
                      <PrincipalAvatar principal={p} className="size-5 text-[10px]" />
                      <span className="font-medium text-foreground">{p.name}</span>
                      <span className="truncate text-muted-foreground">{principalDetail(p)}</span>
                    </ComboboxItem>
                  )}
                </ComboboxList>
              </ComboboxContent>
            </Combobox>
            <RoleMenu
              value={role}
              onChange={setRole}
              groupPicked={picked?.kind === 'group'}
              variant="outline"
              label="Role for who you add"
            />
            <Button onClick={share} disabled={!picked}>
              Share
            </Button>
          </div>
        </div>

        <section className="grid gap-2" aria-labelledby="who-has-access">
          <h3 id="who-has-access" className="font-medium text-foreground text-sm">
            Who has access
          </h3>
          <ul className="grid max-h-[280px] gap-3 overflow-y-auto pr-2">
            {access.map((g) => (
              <li key={g.principal.id} className="flex min-h-10 items-center gap-3">
                <PrincipalAvatar principal={g.principal} className="size-8 text-xs" />
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-foreground text-sm">
                    {g.principal.name}
                    {g.principal.id === SAM.id && ' (you)'}
                  </span>
                  {principalDetail(g.principal) && (
                    <span className="truncate text-muted-foreground text-sm">{principalDetail(g.principal)}</span>
                  )}
                </div>
                {g.role === 'owner' ? (
                  <span className="text-muted-foreground text-sm">Owner</span>
                ) : (
                  <RoleMenu
                    value={g.role}
                    onChange={(next) => next !== g.role && change(g.principal, next, g.role)}
                    onRemove={() => change(g.principal, null, g.role)}
                    groupPicked={g.principal.kind === 'group'}
                    variant="ghost"
                    label={`Access for ${g.principal.name}`}
                  />
                )}
              </li>
            ))}
          </ul>
        </section>

        <DialogFooter>
          <DialogClose render={<Button />}>Done</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/**
 * Owner / Can edit / Can view, each with what it allows, plus Remove access on an existing row (2510:21697).
 * For a group, Owner stays in the list, disabled, with the reason (3397:26507).
 */
function RoleMenu({
  value,
  onChange,
  onRemove,
  groupPicked,
  variant,
  label,
}: {
  value: Role
  onChange: (role: Role) => void
  onRemove?: () => void
  groupPicked: boolean
  variant: 'outline' | 'ghost'
  label: string
}) {
  return (
    <Menu.Root>
      <Menu.Trigger
        render={<Button variant={variant} size={variant === 'ghost' ? 'sm' : 'default'} className="shrink-0 justify-between gap-2" />}
        aria-label={`${label}: ${ROLE_LABEL[value]}`}
      >
        {ROLE_LABEL[value]}
        <ChevronDown />
      </Menu.Trigger>
      <DropdownMenuPortal>
        <DropdownMenuContent align="end" className="w-[280px]">
          {ROLES.map((r) => {
            const blocked = r === 'owner' && groupPicked
            return (
              <DropdownMenuCheckboxItem key={r} checked={value === r} disabled={blocked} onCheckedChange={() => onChange(r)} className="items-start">
                <span className="flex flex-col gap-0.5">
                  <span>{ROLE_LABEL[r]}</span>
                  <span className="text-muted-foreground text-xs">{blocked ? 'Not available for groups' : ROLE_DETAIL[r]}</span>
                </span>
              </DropdownMenuCheckboxItem>
            )
          })}
          {onRemove && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onClick={onRemove}>
                Remove access
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenuPortal>
    </Menu.Root>
  )
}

function PrincipalAvatar({ principal, className }: { principal: Principal; className?: string }) {
  return (
    <Avatar className={className} aria-hidden>
      <AvatarFallback className="text-[inherit]">{principal.initials}</AvatarFallback>
    </Avatar>
  )
}
