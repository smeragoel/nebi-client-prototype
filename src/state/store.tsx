import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AUTO_TAG, newestLocal, unpushed } from '@/components/details/sync'
import { toast } from '@/components/ui/toast'
import { installLines, isActive, type Job, JOB_TYPE_LABEL, type JobType, lockLines, restoreLines, sampleJobs, SANDBOX_INSTALL_ERROR, sandboxDownloadLines, sandboxErrorLines } from '@/data/jobs'
import { VersionRef } from '@/components/details/VersionRef'
import { conflictProject1, INITIAL_PROJECTS, ME, newerAfterOlderOciRegistry, newVersionId, olderInstalledOciRegistry, type Project, project1History, type Publication, publicationRef, resolve, tagConflictProject1, tagsDifferManyProject1, tagsDifferProject1, tagsNotPushedProject1, type Version } from '@/data/sample'
import { type Connection, DEFAULT_CONNECTION, INITIAL_SERVER_PROJECTS, ME_USERNAME, type Principal, type Role, SAM, type ServerProject } from '@/data/server'
import type { ProjectDraft } from '@/lib/toml'

/** Install runs as two steps in the real env_install job: download, then link. */

/** “1 version”, “2 versions”. */
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

export type Installing = { projectId: string; version: number; step: 1 | 2; jobId: string }

export type Pushing = { projectId: string; upTo: number | null }

/** What the Create project page hands over: the environment plus version 1's path, tags and description. */
export type NewProjectDraft = ProjectDraft & Pick<Version, 'tags' | 'description'> & { path: string }

/** What the Create new version page hands over. */
export type VersionDraft = Pick<Version, 'channels' | 'platforms' | 'requested' | 'tags' | 'description'> & { base: number }

/** Sample-data setups reachable from /screens, for states the default data can't show. */
export type Scenario = 'default' | 'empty-not-connected' | 'empty-connected' | 'conflict' | 'tag-conflict' | 'tags-not-pushed' | 'tags-differ' | 'tags-differ-many' | 'older-installed' | 'newer-after-older'

type Store = {
  projects: Project[]
  installing: Installing | null
  /** The install that just finished. Project details keeps its alert up for a few seconds, then drops it (2026-09-28 sync). */
  installDone: { projectId: string; version: number; jobId: string } | null
  dismissInstallDone: () => void
  /** The push that's running. `upTo` is null for a push of everything (the rail's Push). */
  pushing: Pushing | null
  /** `toast: false` when the caller shows progress itself (project details has its own install alert). Returns the job id. */
  install: (projectId: string, version: number, opts?: { toast?: boolean }) => string
  uninstall: (projectId: string) => void
  /** Pushes every unpushed version, or only those up to `upTo` (a version's own Push to server). */
  push: (projectId: string, upTo?: number, created?: string) => void
  pull: (projectId: string) => void
  /** Saves version 1 of a new project and returns its id. `andInstall` starts the install job right away. */
  create: (draft: NewProjectDraft, andInstall: boolean) => string
  /** Saves a new version and returns its number. Tags it takes move off older versions. */
  createVersion: (projectId: string, draft: VersionDraft, andInstall: boolean) => number
  /** Replaces where one version is published. */
  publish: (projectId: string, version: number, next: Publication[]) => void
  /** Set by createVersion so the rail can play the landing highlight once (delight 2925:11253). */
  justCreated: { projectId: string; version: number; at: number } | null
  /** False when this client has no Nebi server set up (empty state 1774:15524). */
  serverConnected: boolean
  loadScenario: (scenario: Scenario) => void

  /** The one Nebi server this client talks to, or null (02b). */
  connection: Connection | null
  /** Stores the connection once the server accepted it (after the browser sign-in, or at once with no sign-in). */
  connect: (connection: Connection) => void
  /** Imported projects stay on this machine and keep working; they just stop syncing. */
  disconnect: (opts?: { silent?: boolean }) => void
  /** Projects on the server this account can open (02a). */
  serverProjects: ServerProject[]
  syncedAt: number
  syncing: boolean
  refreshServer: () => void
  /** The import that's running. `localId` is set once the import lands and the install starts. */
  importing: { serverId: string; localId: string | null } | null
  /** Imports a server project as a new local project named `localName`, then installs it when `andInstall`. */
  importFromServer: (serverId: string, localName: string, andInstall: boolean, onOpen: (localId: string) => void) => void
  /** First push of a project with no server link: creates the server project as `serverName`, with this user as owner. */
  firstPush: (projectId: string, upTo: number, serverName: string) => void
  /** Removes a project's server link and its copy of the server's line. Nothing changes on the server (nebi#734 51). */
  unlink: (projectId: string) => void
  /** Gives, changes or (role null) removes someone's access to a server project. `at` puts a new row back where it was (Undo). */
  setAccess: (serverId: string, principal: Principal, role: Role | null, at?: number) => void

  /**
   * Settles a split project (nebi#731 "A refused push"). `keep`: this machine's unpushed versions are rebased onto the
   * server's line (files unchanged, new IDs) and, with `push`, pushed. `server`: they're deleted (the installed one is
   * uninstalled first) and the server's line is pulled; nothing is installed afterwards (Smera, 2026-12-13).
   */
  resolveSplit: (projectId: string, choice: 'keep' | 'server', opts: { push: boolean; upTo?: number }) => void
  /** Deletes an unpushed head version; an installed one is uninstalled first (nebi#731 Delete). */
  deleteVersion: (projectId: string, version: number) => void
  /**
   * Replaces one version's tags on this machine (Tag 1 3486:31123). A tag taken from another version moves here. No new
   * version is made; the server only changes on the next push.
   */
  setTags: (projectId: string, version: number, tags: string[]) => void
  /**
   * Settles tags that differ from the server (Tag 4–6). `keep` with `push`: this machine's tags replace the server's
   * (force push). `keep` without: they stay here and the next push asks again. `server`: the server's tags replace
   * this machine's changes (the manual pull).
   */
  resolveTags: (projectId: string, choice: 'keep' | 'server', opts: { push: boolean; upTo?: number }) => void

  /** Background jobs on this machine, newest first (05 Jobs). */
  jobs: Job[]
  /** Cancels a queued or running job. A running install stops and cleans up its partial environment. */
  cancelJob: (jobId: string) => void
}

const StoreContext = createContext<Store | null>(null)

const STEP_MS = 1800
const PUSH_MS = 1200
const PULL_MS = 1600
const SYNC_MS = 900
/** How often a running job's next log line streams in. */
const LOG_LINE_MS = 900
/** How long the finished install alert stays before it dismisses itself. Was 5s (2026-09-28); testers found that too fast. */
const INSTALL_DONE_MS = 10_000
/** Where Nebi puts a project when Path is left blank (GetWorkspacePath: app data + name). */
const DEFAULT_PROJECTS_DIR = '/home/user/.local/share/nebi/projects'
/** The project whose install always fails (Figma UX review `02 Install failed` 3184:13506, Option B). */
const FAILING_INSTALL = 'sandbox'
// Size is per project in the data model; these stand in for a fresh install.
const SIZE_AFTER_INSTALL: Record<string, string> = {
  'project-1': '1.2 GB',
  'project-pulled-from-server': '960 MB',
  'oci-registry': '890 MB',
  sandbox: '233.4 MB',
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [projects, setProjects] = useState(INITIAL_PROJECTS)
  const [installing, setInstalling] = useState<Installing | null>(null)
  const [installDone, setInstallDone] = useState<Store['installDone']>(null)
  const [pushing, setPushing] = useState<Pushing | null>(null)
  const pushingRef = useRef<Pushing | null>(null)
  const [justCreated, setJustCreated] = useState<Store['justCreated']>(null)
  const [connection, setConnection] = useState<Connection | null>(DEFAULT_CONNECTION)
  const serverConnected = connection != null
  const [serverProjects, setServerProjects] = useState(INITIAL_SERVER_PROJECTS)
  const [syncedAt, setSyncedAt] = useState(() => Date.now() - 2 * 60_000)
  const [syncing, setSyncing] = useState(false)
  const [importing, setImporting] = useState<Store['importing']>(null)
  const [jobs, setJobs] = useState(() => sampleJobs())
  const jobsRef = useRef(jobs)
  const navigate = useNavigate()
  const timers = useRef<number[]>([])
  // Latest projects for event handlers (toasts need values before the state update lands).
  const current = useRef(projects)
  useEffect(() => {
    current.current = projects
  }, [projects])
  const find = (projectId: string) => current.current.find((p) => p.id === projectId)

  const update = useCallback((projectId: string, change: (p: Project) => Partial<Project>) => {
    setProjects((all) => all.map((p) => (p.id === projectId ? { ...p, ...change(p) } : p)))
  }, [])

  // Jobs change from timers and toasts, so the ref is the source of truth and state follows it.
  const updateJob = useCallback((jobId: string, change: (j: Job) => Partial<Job>) => {
    jobsRef.current = jobsRef.current.map((j) => (j.id === jobId ? { ...j, ...change(j) } : j))
    setJobs(jobsRef.current)
  }, [])

  /** Adds a job to the top of the list. Jobs that finish at once (create, update, uninstall) pass `seconds`. */
  const addJob = useCallback(
    (type: JobType, projectId: string, log: string[], opts: { seconds?: number; pending?: string[]; version?: number } = {}) => {
      const now = Date.now()
      const job: Job = {
        id: crypto.randomUUID(),
        type,
        projectId,
        status: opts.seconds != null ? 'succeeded' : 'running',
        createdAt: now,
        startedAt: now,
        endedAt: opts.seconds != null ? now + opts.seconds * 1000 : null,
        log,
        pending: opts.pending ?? [],
        version: opts.version,
        versionId: opts.version == null ? undefined : current.current.find((p) => p.id === projectId)?.versions.find((v) => v.number === opts.version)?.id,
      }
      jobsRef.current = [job, ...jobsRef.current]
      setJobs(jobsRef.current)
      return job.id
    },
    [],
  )

  // Running jobs stream their log a line at a time.
  useEffect(() => {
    const t = window.setInterval(() => {
      if (!jobsRef.current.some((j) => j.status === 'running' && j.pending.length)) return
      jobsRef.current = jobsRef.current.map((j) =>
        j.status === 'running' && j.pending.length ? { ...j, log: [...j.log, j.pending[0]], pending: j.pending.slice(1) } : j,
      )
      // A seeded job that's done streaming finishes, and the queued job on the same project runs and finishes (design QA F9).
      const finished = jobsRef.current.filter((j) => j.status === 'running' && j.autoFinish && j.pending.length === 0)
      if (finished.length) {
        const t = Date.now()
        const projectIds = new Set(finished.map((j) => j.projectId))
        jobsRef.current = jobsRef.current.map((j) =>
          finished.includes(j)
            ? { ...j, status: 'succeeded', endedAt: t }
            : j.status === 'queued' && projectIds.has(j.projectId)
              ? { ...j, status: 'succeeded', startedAt: t, endedAt: t + 1000, log: ['Pulling new versions from the server', 'Nothing new on the server', 'Pull finished'] }
              : j,
        )
      }
      setJobs(jobsRef.current)
    }, LOG_LINE_MS)
    return () => window.clearInterval(t)
  }, [])

  const installingRef = useRef<Installing | null>(null)
  useEffect(() => {
    installingRef.current = installing
  }, [installing])

  const install = useCallback(
    (projectId: string, version: number, opts?: { toast?: boolean }) => {
      for (const t of timers.current) window.clearTimeout(t)
      setInstallDone(null)
      const v = find(projectId)?.versions.find((x) => x.number === version)
      const fails = projectId === FAILING_INSTALL
      const pending = fails ? sandboxDownloadLines : v ? installLines(v) : []
      const jobId = addJob('install', projectId, ['Running: pixi install -v'], { pending, version })
      setInstalling({ projectId, version, step: 1, jobId })
      // sandbox's download always drops: the job fails in step 1 and nothing is installed. Project details
      // and the Projects list show the failure until the next install starts (Option B).
      if (fails) {
        timers.current = [
          window.setTimeout(() => {
            setInstalling(null)
            updateJob(jobId, (j) => ({
              status: 'failed',
              endedAt: Date.now(),
              log: [...j.log, ...j.pending, ...sandboxErrorLines],
              pending: [],
              error: SANDBOX_INSTALL_ERROR,
            }))
            toast.add({
              title: 'Version couldn’t install',
              description: v ? <><VersionRef version={v} lead />. A package download failed while installing.</> : 'A package download failed while installing.',
              type: 'error',
              actionProps: { children: 'View job', onClick: () => navigate(`/jobs/${jobId}`) },
            })
          }, STEP_MS * 2),
        ]
        return jobId
      }
      timers.current = [
        window.setTimeout(() => setInstalling({ projectId, version, step: 2, jobId }), STEP_MS),
        window.setTimeout(() => {
          setInstalling(null)
          updateJob(jobId, (j) => ({
            status: 'succeeded',
            endedAt: Date.now(),
            log: [...j.log, ...j.pending, 'Environment installed successfully'],
            pending: [],
          }))
          update(projectId, (x) => {
            // nebi#739 Q4 (15 Dec): installing a version that isn't the newest is on purpose, so remember the newest;
            // the Projects list hides Install latest until something newer than that arrives.
            const newest = newestLocal(x)
            return {
              installedVersion: version,
              lastInstalledVersion: version,
              newestWhenOlderInstalled: version < newest ? newest : null,
              size: SIZE_AFTER_INSTALL[projectId] ?? estimateSize(find(projectId), version),
            }
          })
          if (opts?.toast === false) {
            setInstallDone({ projectId, version, jobId })
            timers.current.push(window.setTimeout(() => setInstallDone(null), INSTALL_DONE_MS))
          } else {
            toast.add({ title: 'Version installed', description: v ? <><VersionRef version={v} lead />. Ready to use on this machine.</> : 'Ready to use on this machine.', type: 'success' })
          }
        }, STEP_MS * 2),
      ]
      return jobId
    },
    [update, addJob, updateJob, navigate],
  )

  const cancelJob = useCallback(
    (jobId: string) => {
      const job = jobsRef.current.find((j) => j.id === jobId)
      if (!job || !isActive(job)) return
      const p = find(job.projectId)
      if (installingRef.current?.jobId === jobId) {
        for (const t of timers.current) window.clearTimeout(t)
        setInstalling(null)
      }
      // What the worker writes on the way out (worker.go). A queued job never started, so there's nothing to undo.
      const cleanup =
        job.status === 'queued'
          ? []
          : job.type === 'install'
            ? [`Cleaning up job artifact: ${p?.path ?? '/home/user/project'}/.pixi/envs`]
            : restoreLines
      updateJob(jobId, (j) => ({ status: 'cancelled', endedAt: j.startedAt ? Date.now() : null, log: [...j.log, ...cleanup], pending: [] }))
      toast.add({ title: 'Job cancelled', description: p ? `${JOB_TYPE_LABEL[job.type]} on ${p.name}. Nothing changed.` : JOB_TYPE_LABEL[job.type] })
    },
    [updateJob],
  )

  const uninstall = useCallback(
    (projectId: string) => {
      const p = find(projectId)
      update(projectId, () => ({ installedVersion: null, size: null }))
      addJob('uninstall', projectId, [`Removing installed environment at: ${p?.path}/.pixi/envs`, 'Environment uninstalled successfully'], {
        seconds: 1,
        version: p?.installedVersion ?? undefined,
      })
      const was = p?.versions.find((x) => x.number === p.installedVersion)
      toast.add({
        title: 'Version uninstalled',
        description: was ? <><VersionRef version={was} lead />{p?.size ? `. Freed ${p.size} on this machine.` : '.'}</> : p?.size ? `Freed ${p.size} on this machine.` : undefined,
      })
    },
    [update, addJob],
  )

  /** Pushes take a moment, so the in-sync delight plays when the push finishes, not on click. */
  const push = useCallback(
    (projectId: string, upTo?: number, created?: string) => {
      if (pushingRef.current) return
      const job = { projectId, upTo: upTo ?? null }
      pushingRef.current = job
      setPushing(job)
      window.setTimeout(() => {
        const p = find(projectId)
        const local = p?.versions.map((v) => v.number).sort((a, b) => a - b) ?? []
        const newest = local.at(-1) ?? 0
        const target = Math.min(upTo ?? newest, newest)
        const sent = local.filter((n) => n > (p?.serverVersion ?? 0) && n <= target)
        const left = local.filter((n) => n > Math.max(target, p?.serverVersion ?? 0))
        const one = sent.length === 1 ? p?.versions.find((x) => x.number === sent[0]) : undefined
        pushingRef.current = null
        setPushing(null)
        // A push carries this machine's tags, so they're where the server has them now (nebi#731 Tags).
        update(projectId, () => ({ serverVersion: Math.max(target, p?.serverVersion ?? target), serverTags: undefined, tagsDiffer: false, tagsKept: false }))
        // A push of one version names it (design QA I3); several are named by the job type only.
        addJob('push', projectId, ['Pushing versions to the server', 'Push finished'], { seconds: 1, version: sent.length === 1 ? sent[0] : undefined })
        if (sent.length === 0) {
          // Only tags changed (Tag 2): the push carries them and no version.
          // Design QA B3: only say "in sync" when no version is left to push.
          toast.add({
            title: 'Tags pushed',
            description: left.length ? `${left.length === 1 ? '1 version is' : `${left.length} versions are`} still only on this machine.` : 'This machine and the server are in sync.',
            type: 'success',
          })
          return
        }
        if (created) {
          // Design QA F4: the first push creates the project on the server; say so, with its name there.
          toast.add({ title: 'Project created on the server', description: `${created} · ${sent.length === 1 ? '1 version' : `${sent.length} versions`}`, type: 'success' })
          return
        }
        toast.add({
          title: one ? 'Version pushed' : `${sent.length} versions pushed`,
          description: (
            <>
              {one && <><VersionRef version={one} lead />. </>}
              {left.length
                ? `${left.length === 1 ? '1 version is' : `${left.length} versions are`} still only on this machine.`
                : 'This machine and the server are in sync.'}
            </>
          ),
          type: 'success',
        })
      }, PUSH_MS)
    },
    [update, addJob],
  )

  const pull = useCallback(
    (projectId: string) => {
      const pulled = find(projectId)?.serverOnly.map((v) => v.number) ?? []
      const one = pulled.length === 1 ? find(projectId)?.serverOnly[0] : undefined
      update(projectId, (p) => {
        // A pulled version takes over tags like `latest` from older local versions.
        const movedTags = new Set(p.serverOnly.flatMap((v) => v.tags))
        const local = p.versions.map((v) => ({ ...v, tags: v.tags.filter((t) => !movedTags.has(t)) }))
        return { versions: [...local, ...p.serverOnly], serverOnly: [] }
      })
      addJob('pull', projectId, ['Pulling new versions from the server', 'Pull finished'], { seconds: 1 })
      // The header's Pull can run when nothing is waiting (Smera, 2026-12-15).
      toast.add(
        pulled.length === 0
          ? { title: 'No new versions on the server', description: 'This project already has every version.' }
          : {
              title: pulled.length === 1 ? 'New version pulled' : `${pulled.length} new versions pulled`,
              description:
                pulled.length === 1 && one ? <><VersionRef version={one} lead />. Nothing was installed.</> : 'They’re in the version list. Nothing was installed.',
              type: 'success',
            },
      )
    },
    [update, addJob],
  )

  const create = useCallback(
    (draft: NewProjectDraft, andInstall: boolean) => {
      const taken = new Set(current.current.map((p) => p.id))
      const slug = draft.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'project'
      let id = slug
      for (let n = 2; taken.has(id); n++) id = `${slug}-${n}`

      const project: Project = {
        id,
        name: draft.name,
        path: draft.path || `${DEFAULT_PROJECTS_DIR}/${draft.name}`,
        versions: [
          {
            number: 1,
            id: newVersionId(),
            description: draft.description,
            author: ME,
            ageDays: 0,
            tags: draft.tags,
            channels: draft.channels,
            platforms: draft.platforms,
            requested: draft.requested,
            publications: [],
          },
        ],
        serverOnly: [],
        serverVersion: null,
        installedVersion: null,
        lastInstalledVersion: null,
        size: null,
        remotes: [],
      }
      current.current = [...current.current, project]
      setProjects((all) => [...all, project])
      addJob('create', id, [`Creating environment at: ${project.path}`, 'Writing custom pixi.toml content', ...lockLines, 'Environment created successfully'], {
        seconds: 4,
      })
      toast.add({
        title: `${draft.name} created`,
        description: andInstall ? 'Its first version is saved. Installing it now.' : 'Its first version is saved on this machine. Install it when you need it.',
        type: 'success',
      })
      if (andInstall) install(id, 1, { toast: false })
      return id
    },
    [install, addJob],
  )

  const createVersion = useCallback(
    (projectId: string, draft: VersionDraft, andInstall: boolean) => {
      const p = find(projectId)
      if (!p) return 0
      const n = Math.max(...[...p.versions, ...p.serverOnly].map((v) => v.number), p.serverVersion ?? 0) + 1
      const base = p.versions.find((v) => v.number === draft.base)
      const version: Version = {
        number: n,
        id: newVersionId(),
        description: draft.description,
        author: ME,
        ageDays: 0,
        justNow: true,
        tags: draft.tags,
        channels: draft.channels,
        platforms: draft.platforms,
        requested: draft.requested,
        publications: [],
      }
      const taken = new Set(draft.tags)
      const next = {
        ...p,
        versions: [...p.versions.map((v) => ({ ...v, tags: v.tags.filter((t) => !taken.has(t)) })), version],
      }
      current.current = current.current.map((x) => (x.id === projectId ? next : x))
      setProjects(current.current)
      setJustCreated({ projectId, version: n, at: Date.now() })
      addJob('create_version', projectId, ['Writing custom pixi.toml content', ...lockLines], { seconds: 3, version: n })

      toast.add({
        title: 'Version created',
        description: (
          <>
            <VersionRef version={version} lead />
            {base && <>, from <VersionRef version={base} /></>}
          </>
        ),
        type: 'success',
        // Delight 2925:11253: the toast offers the next step when there's a server to push to.
        ...(p.serverVersion != null && !andInstall
          ? { actionProps: { children: 'Push to server', onClick: () => push(projectId) } }
          : {}),
      })
      if (andInstall) install(projectId, n, { toast: false })
      return n
    },
    [install, push, addJob],
  )

  const publish = useCallback(
    (projectId: string, version: number, next: Publication[]) => {
      const pv = find(projectId)?.versions.find((v) => v.number === version)
      const before = pv?.publications ?? []
      const refs = new Set(next.map(publicationRef))
      const was = new Set(before.map(publicationRef))
      const added = next.filter((x) => !was.has(publicationRef(x)))
      const removed = before.filter((x) => !refs.has(publicationRef(x)))
      if (!added.length && !removed.length) return
      update(projectId, (p) => ({
        versions: p.versions.map((v) => (v.number === version ? { ...v, publications: next } : v)),
      }))
      const names = (xs: Publication[]) => xs.map((x) => x.registry).join(', ')
      toast.add({
        title: added.length
          ? `Published to ${names(added)}`
          : `Unpublished from ${names(removed)}`,
        description: (
          <>
            {pv && <VersionRef version={pv} lead />}
            {added.length > 0 && removed.length > 0 && `${pv ? '. ' : ''}Unpublished from ${names(removed)}.`}
          </>
        ),
        type: 'success',
      })
    },
    [update],
  )

  const loadScenario = useCallback((scenario: Scenario) => {
    for (const t of timers.current) window.clearTimeout(t)
    setInstalling(null)
    setInstallDone(null)
    setJustCreated(null)
    const withP1 = (f: (p: Project) => Project) => INITIAL_PROJECTS.map((p) => (p.id === 'project-1' ? f(p) : p))
    const withOci = (f: (p: Project) => Project) => INITIAL_PROJECTS.map((p) => (p.id === 'oci-registry' ? f(p) : p))
    const next =
      scenario === 'older-installed'
        ? withOci(olderInstalledOciRegistry)
        : scenario === 'newer-after-older'
          ? withOci(newerAfterOlderOciRegistry)
          : scenario === 'conflict'
        ? withP1(conflictProject1)
        : scenario === 'tag-conflict'
          ? withP1(tagConflictProject1)
          : scenario === 'tags-not-pushed'
            ? withP1(tagsNotPushedProject1)
            : scenario === 'tags-differ'
              ? withP1(tagsDifferProject1)
              : scenario === 'tags-differ-many'
                ? withP1(tagsDifferManyProject1)
          : scenario === 'default'
            ? INITIAL_PROJECTS
            : []
    current.current = next
    setProjects(next)
    setConnection(scenario === 'empty-not-connected' ? null : DEFAULT_CONNECTION)
    setServerProjects(INITIAL_SERVER_PROJECTS)
  }, [])

  // No toast: the Server page itself shows the new connection (02e - Signed in, 3399:27135).
  const connect = useCallback((next: Connection) => {
    setConnection(next)
    // An expired sign-in keeps the list from the last refresh (02f, 3401:26625).
    setSyncedAt(next.expired ? Date.now() - 3 * 60 * 60_000 : Date.now())
  }, [])

  const disconnect = useCallback((opts?: { silent?: boolean }) => {
    const was = connectionRef.current
    setConnection(null)
    if (was && !opts?.silent) {
      toast.add({ title: `Disconnected from ${was.url}`, description: 'Imported projects stay on this machine and keep working.' })
    }
  }, [])

  const refreshServer = useCallback(() => {
    setSyncing(true)
    window.setTimeout(() => {
      setSyncing(false)
      setSyncedAt(Date.now())
    }, SYNC_MS)
  }, [])

  const serverCurrent = useRef(serverProjects)
  useEffect(() => {
    serverCurrent.current = serverProjects
  }, [serverProjects])
  const connectionRef = useRef(connection)
  useEffect(() => {
    connectionRef.current = connection
  }, [connection])

  const importFromServer = useCallback(
    (serverId: string, localName: string, andInstall: boolean, onOpen: (localId: string) => void) => {
      const sp = serverCurrent.current.find((x) => x.id === serverId)
      if (!sp) return
      const taken = new Set(current.current.map((p) => p.id))
      const slug = localName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'project'
      let id = slug
      for (let n = 2; taken.has(id); n++) id = `${slug}-${n}`
      const n = Math.min(sp.versionCount, project1History().length)
      const open = { children: 'Open project', onClick: () => onOpen(id) }

      setImporting({ serverId, localId: null })
      // Figma `04c - Import toasts` 2371:29195: one toast follows the import from start to finish.
      const toastId = toast.add({ type: 'loading', title: `Importing ${localName}…`, timeout: 0 })

      window.setTimeout(() => {
        const history = project1History().slice(0, n)
        const project: Project = {
          id,
          name: localName,
          path: `/home/user/${localName}`,
          versions: history.map((v, i) => ({ ...v, publications: [], tags: i === n - 1 ? ['latest'] : [] })),
          serverOnly: [],
          serverVersion: n,
          installedVersion: null,
          lastInstalledVersion: null,
          size: null,
          remotes: ['team-nebi'],
          ...(localName !== sp.name ? { serverName: sp.name } : {}),
        }
        current.current = [...current.current, project]
        setProjects(current.current)

        if (!andInstall) {
          setImporting(null)
          toast.update(toastId, { type: 'success', title: `${localName} imported`, description: undefined, actionProps: open })
          return
        }
        setImporting({ serverId, localId: id })
        const jobId = install(id, n, { toast: false })
        toast.update(toastId, {
          title: `Installing ${localName}…`,
          actionProps: { children: 'View job', onClick: () => navigate(`/jobs/${jobId}`) },
        })
        window.setTimeout(() => {
          setImporting(null)
          if (jobsRef.current.find((j) => j.id === jobId)?.status === 'cancelled') {
            toast.update(toastId, {
              type: 'info',
              title: 'Installation cancelled',
              description: `${localName} was imported, but its environment wasn’t installed.`,
              actionProps: open,
            })
            return
          }
          toast.update(toastId, { type: 'success', title: `${localName} imported and installed`, actionProps: open })
        }, STEP_MS * 2 + 50)
      }, PULL_MS)
    },
    [install, navigate],
  )

  const firstPush = useCallback(
    (projectId: string, upTo: number, serverName: string) => {
      const p = find(projectId)
      if (!p) return
      const v = p.versions.find((x) => x.number === upTo)
      if (serverName !== p.name) update(projectId, () => ({ serverName }))
      push(projectId, upTo, serverName)
      setServerProjects((all) => [
        ...all,
        {
          id: `server-${projectId}`,
          name: serverName,
          owners: [ME_USERNAME],
          role: 'owner',
          versionCount: p.versions.filter((x) => x.number <= upTo).length,
          latest: { id: v?.id ?? '', description: v?.description ?? '', pushedBy: ME_USERNAME, pushedAgo: 'just now' },
          access: [{ principal: SAM, role: 'owner' }],
        },
      ])
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [push, update],
  )

  const unlink = useCallback(
    (projectId: string) => {
      update(projectId, () => ({
        serverVersion: null,
        serverName: undefined,
        serverOnly: [],
        split: false,
        serverLink: undefined,
        serverTags: undefined,
        tagsDiffer: false,
        tagsKept: false,
        remotes: [],
      }))
    },
    [update],
  )

  const setAccess = useCallback((serverId: string, principal: Principal, role: Role | null, at?: number) => {
    setServerProjects((all) =>
      all.map((sp) => {
        if (sp.id !== serverId) return sp
        const has = sp.access.some((g) => g.principal.id === principal.id)
        const access =
          role == null
            ? sp.access.filter((g) => g.principal.id !== principal.id)
            : has
              ? sp.access.map((g) => (g.principal.id === principal.id ? { ...g, role } : g))
              : sp.access.toSpliced(at ?? sp.access.length, 0, { principal, role })
        return { ...sp, access }
      }),
    )
  }, [])

  const resolveSplit = useCallback(
    (projectId: string, choice: 'keep' | 'server', opts: { push: boolean; upTo?: number }) => {
      const p = find(projectId)
      if (!p?.split || p.serverVersion == null) return
      const base = p.serverVersion
      const mine = unpushed(p)
      const shared = p.versions.filter((v) => v.number <= base)
      const server = [...p.serverOnly].sort((a, b) => a.number - b.number).map((v, i) => ({ ...v, number: base + 1 + i }))
      const lastServer = base + server.length
      const n = mine.length
      const withLatest = (list: Version[]) =>
        list.map((v, i) => ({ ...v, tags: [...v.tags.filter((t) => t !== 'latest'), ...(i === list.length - 1 ? ['latest'] : [])] }))

      if (choice === 'keep') {
        // Files stay the same; each version gets a new ID and the time of the move (nebi#731 Rebase).
        const moved = mine.map((v, i) => ({ ...v, number: lastServer + 1 + i, id: newVersionId(), justNow: true, hoursAgo: undefined, ageDays: 0 }))
        const renumber = new Map(mine.map((v, i) => [v.number, moved[i].number]))
        const keepNewest = moved.at(-1)?.number ?? lastServer
        const pushTo = opts.push ? (opts.upTo != null ? renumber.get(opts.upTo) ?? keepNewest : keepNewest) : lastServer
        // Design QA F5: the job starts with the toast, so the running toast can link to it.
        const rebaseJob = addJob('rebase', projectId, ['Pulling the server’s versions', `Moving ${plural(n, 'version')} onto the server’s latest`])
        const id = toast.add({
          type: 'loading',
          title: opts.push ? `Preparing ${plural(n, 'version')} to push…` : `Updating your ${n === 1 ? 'version' : `${n} versions`}…`,
          description: opts.push ? 'Then they’re pushed.' : undefined,
          timeout: 0,
          actionProps: { children: 'View job', onClick: () => navigate(`/jobs/${rebaseJob}`) },
        })
        window.setTimeout(() => {
          updateJob(rebaseJob, (j) => ({ status: 'succeeded', endedAt: Date.now(), log: [...j.log, 'Done'] }))
          update(projectId, (x) => ({
            versions: withLatest([...shared, ...server, ...moved]),
            serverOnly: [],
            split: false,
            serverVersion: lastServer,
            installedVersion: x.installedVersion != null ? renumber.get(x.installedVersion) ?? x.installedVersion : null,
            lastInstalledVersion: x.lastInstalledVersion != null ? renumber.get(x.lastInstalledVersion) ?? x.lastInstalledVersion : null,
            newestWhenOlderInstalled: x.newestWhenOlderInstalled != null ? renumber.get(x.newestWhenOlderInstalled) ?? x.newestWhenOlderInstalled : null,
          }))
          navigate(`/projects/${projectId}?v=${keepNewest}`, { replace: true })
          if (!opts.push) {
            toast.update(id, { type: 'success', title: `${n === 1 ? 'Your version is' : `Your ${n} versions are`} the latest`, description: 'Push when you’re ready.', timeout: 6000, actionProps: undefined })
            return
          }
          toast.update(id, { title: `Pushing ${plural(pushTo - lastServer, 'version')}…`, description: 'Your versions are now the latest.' })
          window.setTimeout(() => {
            addJob('push', projectId, ['Pushing versions to the server', 'Push finished'], { seconds: 1 })
            update(projectId, () => ({ serverVersion: pushTo }))
            const count = pushTo - lastServer
            const left = keepNewest - pushTo
            toast.update(id, {
              type: 'success',
              title: count === 1 ? 'Version pushed' : `${count} versions pushed`,
              description:
                left === 0
                  ? count === 1 ? 'It’s now the latest on the server.' : 'They’re now the latest on the server.'
                  : `Your other ${left === 1 ? 'version is' : `${left} versions are`} still only on this machine.`,
              timeout: 6000,
              actionProps: undefined,
            })
          }, PUSH_MS)
        }, PUSH_MS)
        return
      }

      const wasInstalled = p.installedVersion != null && p.installedVersion > base
      const resetJob = addJob('reset_to_server', projectId, [...(wasInstalled ? ['Uninstalling the installed version'] : []), `Deleting ${plural(n, 'unpushed version')}`, 'Pulling the server’s versions'])
      const id = toast.add({
        type: 'loading',
        title: `Deleting your ${n === 1 ? 'version' : `${n} versions`}…`,
        description: wasInstalled ? 'The installed version is uninstalled first.' : undefined,
        timeout: 0,
        actionProps: { children: 'View job', onClick: () => navigate(`/jobs/${resetJob}`) },
      })
      window.setTimeout(() => {
        updateJob(resetJob, (j) => ({ status: 'succeeded', endedAt: Date.now(), log: [...j.log, 'Done'] }))
        update(projectId, (x) => ({
          versions: withLatest([...shared, ...server]),
          serverOnly: [],
          split: false,
          serverVersion: lastServer,
          installedVersion: wasInstalled ? null : x.installedVersion,
          size: wasInstalled ? null : x.size,
        }))
        navigate(`/projects/${projectId}?v=${lastServer}`, { replace: true })
        toast.update(id, {
          type: 'success',
          title: n === 1 ? 'Version deleted' : `${n} versions deleted`,
          description: wasInstalled ? 'Nothing is installed for this project.' : 'Your list matches the server.',
          timeout: 6000,
          actionProps: undefined,
        })
      }, PUSH_MS)
    },
    [update, addJob, updateJob, navigate],
  )

  const deleteVersion = useCallback(
    (projectId: string, version: number) => {
      const p = find(projectId)
      const v = p?.versions.find((x) => x.number === version)
      if (!p || !v) return
      const wasInstalled = p.installedVersion === version
      // Logged before the version goes, so the job can name it. Deleting a version isn't a job (nebi#739 change 10); only the uninstall before it is.
      if (wasInstalled) addJob('uninstall', projectId, [`Removing installed environment at: ${p.path}/.pixi/envs`, 'Environment uninstalled successfully'], { seconds: 1, version })
      const rest = p.versions.filter((x) => x.number !== version)
      const newest = Math.max(...rest.map((x) => x.number))
      update(projectId, () => ({
        versions: rest.map((x) => ({ ...x, tags: [...x.tags.filter((t) => t !== 'latest'), ...(x.number === newest ? ['latest'] : [])] })),
        installedVersion: wasInstalled ? null : p.installedVersion,
        size: wasInstalled ? null : p.size,
      }))
      navigate(`/projects/${projectId}?v=${newest}`, { replace: true })
      toast.add({ title: 'Version deleted', type: 'success', description: <><VersionRef version={v} lead />{wasInstalled ? '. It was uninstalled first. Nothing is installed for this project.' : '.'}</> })
    },
    [update, addJob, navigate],
  )

  const dismissInstallDone = useCallback(() => setInstallDone(null), [])

  const setTags = useCallback(
    (projectId: string, version: number, tags: string[]) => {
      const p = find(projectId)
      const v = p?.versions.find((x) => x.number === version)
      if (!p || !v) return
      const keepAuto = v.tags.includes(AUTO_TAG) ? [AUTO_TAG] : []
      const next = [...keepAuto, ...tags.filter((t) => t !== AUTO_TAG)]
      const touched = new Set([...v.tags, ...next].filter((t) => t !== AUTO_TAG && v.tags.includes(t) !== next.includes(t)))
      if (touched.size === 0) return
      const versions = p.versions.map((x) =>
        x.number === version ? { ...x, tags: next } : { ...x, tags: x.tags.filter((t) => !next.includes(t) || t === AUTO_TAG) },
      )
      // Remember where the server has each changed tag; a tag that's back where the server has it is in sync again.
      const serverTags = { ...(p.serverTags ?? {}) }
      if (p.serverVersion != null) {
        for (const t of touched) {
          if (!(t in serverTags)) {
            const before = p.versions.find((x) => x.tags.includes(t))
            serverTags[t] = before && before.number <= p.serverVersion ? before.number : null
          }
          const now = versions.find((x) => x.tags.includes(t))?.number ?? null
          if (serverTags[t] === now) delete serverTags[t]
        }
      }
      const changed = Object.keys(serverTags).length > 0
      // No toast: the Edit tags menu applies each click and the header's tags change in place (Tag 1c).
      update(projectId, () => ({ versions, serverTags: changed ? serverTags : undefined, tagsDiffer: changed && p.tagsDiffer }))
    },
    [update],
  )

  const resolveTags = useCallback(
    (projectId: string, choice: 'keep' | 'server', opts: { push: boolean; upTo?: number }) => {
      const p = find(projectId)
      if (!p?.serverTags) return
      if (choice === 'keep') {
        if (opts.push) {
          update(projectId, () => ({ tagsDiffer: false, tagsKept: false }))
          push(projectId, opts.upTo)
        } else {
          update(projectId, () => ({ tagsKept: true }))
          toast.add({ title: 'Your tags stay on this machine', description: 'Your next push asks again.' })
        }
        return
      }
      const server = p.serverTags
      const versions = p.versions.map((v) => ({
        ...v,
        tags: [...v.tags.filter((t) => !(t in server)), ...Object.keys(server).filter((t) => server[t] === v.number)],
      }))
      const n = Object.keys(server).length
      update(projectId, () => ({ versions, serverTags: undefined, tagsDiffer: false, tagsKept: false }))
      addJob('pull', projectId, ['Pulling tags from the server', 'Pull finished'], { seconds: 1 })
      toast.add({ title: n === 1 ? 'Tag updated from the server' : `${n} tags updated from the server`, description: 'Versions didn’t change.', type: 'success' })
    },
    [update, push, addJob],
  )

  const value = useMemo(
    () => ({
      projects, installing, installDone, dismissInstallDone, pushing, install, uninstall, push, pull, create, createVersion, publish, justCreated, serverConnected, loadScenario,
      connection, connect, disconnect, serverProjects, syncedAt, syncing, refreshServer, importing, importFromServer, firstPush, unlink, setAccess,
      jobs, cancelJob, resolveSplit, deleteVersion, setTags, resolveTags,
    }),
    [projects, installing, installDone, dismissInstallDone, pushing, install, uninstall, push, pull, create, createVersion, publish, justCreated, serverConnected, loadScenario,
      connection, connect, disconnect, serverProjects, syncedAt, syncing, refreshServer, importing, importFromServer, firstPush, unlink, setAccess,
      jobs, cancelJob, resolveSplit, deleteVersion, setTags, resolveTags],
  )
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

/** Sum of the lockfile download sizes, standing in for size on disk after an install. */
function estimateSize(p: Project | undefined, version: number) {
  const v = p?.versions.find((x) => x.number === version)
  if (!v) return '1 GB'
  const mb = resolve(v.requested).reduce((sum, r) => {
    const [n, unit] = (r.size ?? '0 MB').split(' ')
    return sum + Number(n) * (unit === 'KB' ? 0.001 : unit === 'GB' ? 1000 : 1)
  }, 0)
  // Unpacked environments run about 3x the download.
  const disk = mb * 3
  return disk >= 1000 ? `${(disk / 1000).toFixed(1)} GB` : `${Math.round(disk)} MB`
}

export function useStore() {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('useStore must be used within <StoreProvider>')
  return ctx
}

/** For buttons whose screens are designed in Figma but not built here yet. */
export function notBuilt(feature: string) {
  toast.add({
    title: `${feature} isn’t in the prototype yet`,
    description: 'It is designed in Figma but not built here.',
    type: 'info',
  })
}

