import { ArrowDownToLine, Copy, Share2, Trash2, TriangleAlert, Unlink } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { DisabledReason } from '@/components/DisabledReason'
import { ConflictDialog, TagsDifferDialog } from '@/components/details/SyncDialogs'
import { VersionPanel } from '@/components/details/VersionPanel'
import { VersionRail } from '@/components/details/VersionRail'
import { railVersions } from '@/components/details/sync'
import { ShareDialog } from '@/components/server/ShareDialog'
import { UnlinkDialog } from '@/components/server/UnlinkDialog'
import { ProjectTour } from '@/components/tour/ProjectTour'
import { Badge } from '@/components/ui/badge'
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb'
import { Button } from '@/components/ui/button'
import { toast } from '@/components/ui/toast'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { failedInstall } from '@/data/jobs'
import { notBuilt, type Scenario, useStore } from '@/state/store'

/**
 * Project details: one screen, no tabs (2026-09-22). Rail on the left picks a version,
 * the panel on the right shows it. The selected version lives in `?v=` so links can point at one.
 */
export default function ProjectDetails() {
  const { id } = useParams()
  const { projects, jobs, serverProjects, pull, loadScenario } = useStore()
  const [params, setParams] = useSearchParams()
  const [sharing, setSharing] = useState(false)
  const [unlinking, setUnlinking] = useState(false)
  /** The decision dialog: `push` is set when a push was refused, null when opened from the banner. */
  const [conflict, setConflict] = useState<{ push: { upTo: number } | null } | null>(null)
  const [tagsDiffer, setTagsDiffer] = useState<{ push: { upTo: number } | null } | null>(null)
  const project = projects.find((p) => p.id === id)

  // `?scenario=conflict` etc. load a sample-data setup (linked from /screens), then drop the param.
  const scenario = params.get('scenario') as Scenario | null
  useEffect(() => {
    if (!scenario) return
    loadScenario(scenario)
    setParams({}, { replace: true })
  }, [scenario, loadScenario, setParams])

  // Back from Compare (design QA F1): reopen the decision dialog it was opened from.
  const choose = params.get('choose')
  const choosePush = params.get('push')
  useEffect(() => {
    if (!choose) return
    setConflict({ push: choosePush ? { upTo: Number(choosePush) } : null })
    setParams({}, { replace: true })
  }, [choose, choosePush, setParams])

  // New server versions are pulled automatically while the app runs (nebi#739 change 9), never while split (nebi#731).
  const waiting = project != null && project.serverOnly.length > 0 && !project.split
  useEffect(() => {
    if (!waiting || !project) return
    const t = window.setTimeout(() => pull(project.id), 2500)
    return () => window.clearTimeout(t)
  }, [waiting, project, pull])

  if (!project) {
    return (
      <main className="flex flex-col gap-3 p-9">
        <h1 className="font-bold text-3xl text-foreground">Project not found</h1>
        <Link to="/" className="text-sm underline underline-offset-4">
          Back to projects
        </Link>
      </main>
    )
  }

  // Access lives on the server copy, matched by name as on the Server screen.
  const serverProject = serverProjects.find((sp) => sp.name === (project.serverName ?? project.name))

  const all = railVersions(project)
  // Default: the installed version, else the newest one on this machine.
  const fallback = project.installedVersion ?? all.find((v) => !v.serverOnly)?.number ?? all[0].number
  const requested = Number(params.get('v'))
  const selected = all.find((v) => v.number === requested) ?? all.find((v) => v.number === fallback) ?? all[0]

  const copyPath = async () => {
    try {
      await navigator.clipboard.writeText(project.path)
      toast.add({ title: 'Path copied', description: project.path, type: 'success' })
    } catch {
      toast.add({ title: 'Couldn’t copy the path', description: 'Your browser blocked clipboard access.', type: 'error' })
    }
  }

  return (
    // Fills the window under the 56px app header (h-14) so the rail and the panel scroll separately.
    <main className="flex h-[calc(100dvh-3.5rem)] min-h-[560px] flex-col gap-6 px-9 pt-9">
      <header className="flex flex-col gap-1.5">
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink render={<Link to="/" />}>Projects</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>{project.name}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <h1 className="font-bold text-3xl text-foreground">{project.name}</h1>
            {/* Option B (3187:15205): the same status badge as the Projects list, until the next install starts. */}
            {failedInstall(jobs, project.id) && (
              <Badge variant="destructive">
                <TriangleAlert />
                Install failed
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-2">
          {/* Pull is a project action, first in the header (nebi#739 Q10 A; Smera, 2026-12-15, Figma 3506:29690): only on a
              linked project. While split nothing is pulled (nebi#731), so it stays in place, disabled, with the reason. */}
          {project.serverVersion != null &&
            (project.split ? (
              <Tooltip>
                <TooltipTrigger render={<span tabIndex={0} className="inline-flex rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring" />}>
                  <Button variant="secondary" size="sm" disabled>
                    <ArrowDownToLine />
                    Pull
                  </Button>
                </TooltipTrigger>
                <TooltipContent className="max-w-80">Nothing is pulled while your versions differ from the server. Choose what to do with them first.</TooltipContent>
              </Tooltip>
            ) : (
              // Pull settles tags that differ (14 Dec review): it opens the Tags differ dialog with Use the server's chosen.
              <Button variant="secondary" size="sm" onClick={() => (project.tagsDiffer ? setTagsDiffer({ push: null }) : pull(project.id))}>
                <ArrowDownToLine />
                Pull
              </Button>
            ))}
          {/* Project-level, left of Share (Smera, 2026-12-14): only on a project linked to a server project. */}
          {project.serverVersion != null && (
            <Button variant="secondary" size="sm" onClick={() => setUnlinking(true)}>
              <Unlink />
              Unlink from server
            </Button>
          )}
          {/* The tour's Share step only runs when there's a server copy to share. */}
          {/* A project that isn't on the server has nothing to share yet (design QA F6). */}
          <DisabledReason reason={serverProject ? null : 'Push this project to the server to share it.'}>
            <Button variant="secondary" size="sm" data-tour={serverProject ? 'share' : undefined} disabled={!serverProject} onClick={() => setSharing(true)}>
              <Share2 />
              Share
            </Button>
          </DisabledReason>
          {/* "Delete project", not "Delete", so it can't be mistaken for Delete version below (Smera, 2026-12-15).
              The delete flow itself isn't designed yet. */}
          <Button variant="destructive" size="sm" onClick={() => notBuilt('Delete project')}>
            <Trash2 />
            Delete project
          </Button>
          </div>
        </div>
        <div className="flex items-center gap-1.5 text-muted-foreground text-sm">
          {/* "Path" label as in Figma 01d (design QA X5). */}
          <span>Path</span>
          <span className="text-foreground">{project.path}</span>
          <Tooltip>
            <TooltipTrigger render={<Button variant="ghost" size="icon-xs" onClick={copyPath} aria-label="Copy path" />}>
              <Copy />
            </TooltipTrigger>
            <TooltipContent>Copy path</TooltipContent>
          </Tooltip>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 items-stretch gap-4">
        <VersionRail
          project={project}
          selected={selected.number}
          onSelect={(n) => setParams({ v: String(n) }, { replace: true })}
          onResolve={() => setConflict({ push: null })}
          onResolveTags={() => setTagsDiffer({ push: null })}
        />
        <div className="w-px shrink-0 bg-border" aria-hidden />
        {/* Keyed so picking another version starts its details at the top. */}
        <div key={selected.number} className="-mr-9 -ml-1 flex min-w-0 flex-1 overflow-y-auto pr-9 pb-9 pl-1">
          <VersionPanel
            project={project}
            version={selected}
            serverOnly={selected.serverOnly}
            onConflict={(upTo) => setConflict({ push: { upTo } })}
            onTagsDiffer={(upTo) => setTagsDiffer({ push: { upTo } })}
          />
        </div>
      </div>

      <ConflictDialog project={project} open={conflict != null} onOpenChange={(o) => !o && setConflict(null)} push={conflict?.push} />
      <TagsDifferDialog
        project={project}
        open={tagsDiffer != null}
        onOpenChange={(o) => !o && setTagsDiffer(null)}
        push={tagsDiffer?.push}
      />
      {serverProject && <ShareDialog project={serverProject} open={sharing} onOpenChange={setSharing} />}
      <UnlinkDialog project={project} open={unlinking} onOpenChange={setUnlinking} />
      <ProjectTour />
    </main>
  )
}
