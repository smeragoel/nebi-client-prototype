import { type ResolvedPackage, resolve, type Version } from '@/data/sample'

/* ------------------------------------------------------------------ */
/* Jobs (nebari-dev/nebi internal/models/job.go)                       */
/* ------------------------------------------------------------------ */

/**
 * The client's job types (nebari-dev/nebi `internal/client/jobs/jobs.go` on `ux-rework-dev`, nebi#739 change 10).
 * Every type can be cancelled except delete_files.
 */
export type JobType =
  | 'create'
  | 'create_version'
  | 'install'
  | 'uninstall'
  | 'delete_files'
  | 'publish'
  | 'unpublish'
  | 'registry_import'
  | 'server_import'
  | 'push'
  | 'pull'
  | 'rebase'
  | 'reset_to_server'

/** The real JobStatus enum, under the names the Figma badges use (pending = Queued, completed = Succeeded). */
export type JobStatus = 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled'

export type Job = {
  /** UUID, as in the model. The detail page is the only place it shows. */
  id: string
  type: JobType
  projectId: string
  status: JobStatus
  createdAt: number
  startedAt: number | null
  endedAt: number | null
  /** Logs are one untimestamped, unlevelled text blob in the model; kept here as lines. */
  log: string[]
  /** Lines still to stream in while the job runs. */
  pending: string[]
  /** `Job.Error`. For a failed install it's only the exit status; the cause is in the log. */
  error?: string
  /**
   * The version the job acts on (internal number). The job name shows it as description + ID (decisions 2026-12-14).
   * Jobs that act on several versions (push, pull, rebase, take the server's versions, import) have none.
   */
  version?: number
  /**
   * That version's 7-character ID. Numbers change when versions move on top of the server's (Keep mine), so the name
   * is looked up by ID (design QA B4).
   */
  versionId?: string
  /** A seeded running job that finishes once its last line streams in, then starts the queued job behind it. */
  autoFinish?: boolean
}

/** Job names (Figma 05a 2399:7084, 05d 3395:25311). */
export const JOB_TYPE_LABEL: Record<JobType, string> = {
  create: 'Create project',
  create_version: 'Create version',
  install: 'Install',
  uninstall: 'Uninstall',
  delete_files: 'Delete files',
  publish: 'Publish',
  unpublish: 'Unpublish',
  registry_import: 'Import from registry',
  server_import: 'Import from server',
  push: 'Push',
  pull: 'Pull',
  // No "rebase" in UI words (Philip, 2026-12-14); named after the choice in the conflict dialog (Smera, 2026-12-15, 05d).
  rebase: 'Keep my versions',
  reset_to_server: 'Use the server’s versions',
}

/** A delete_files job can't be cancelled: stopping it part way would leave a half-removed folder. */
export const isCancellable = (j: Job) => j.type !== 'delete_files'

export const JOB_STATUS_LABEL: Record<JobStatus, string> = {
  queued: 'Queued',
  running: 'Running',
  succeeded: 'Succeeded',
  failed: 'Failed',
  cancelled: 'Cancelled',
}

export const isActive = (j: Job) => j.status === 'queued' || j.status === 'running'

/* ------------------------------------------------------------------ */
/* Log lines. Nebi's own lines are verbatim from                        */
/* internal/executor/local.go; the pixi output between them is          */
/* illustrative.                                                        */
/* ------------------------------------------------------------------ */

const BUILDS = ['py312h5f1b2c_0', 'py312hf9745cd_1', 'pyhd8ed1ab_0', 'h4bc722e_1', 'py312h7900ff3_1']
const condaFile = (p: ResolvedPackage, i: number) => `${p.name}-${p.version}-${BUILDS[i % BUILDS.length]}.conda`

/** `pixi install -v` output for a version: one download line per conda package. */
export function installLines(v: Version) {
  const conda = resolve(v.requested).filter((p) => p.channel !== 'pypi')
  return [
    ' INFO pixi_core::lock_file::update: updating lock-file',
    " INFO pixi_core::install: installing environment 'default' for linux-64",
    ...conda.map((p, i) => ` INFO rattler::install: downloading ${condaFile(p, i)}`),
    ` INFO rattler::install: linking ${conda.length} packages into .pixi/envs/default`,
  ]
}

export const lockLines = [
  'Running: pixi lock',
  ' INFO pixi_core::lock_file::update: solving environment default for linux-64',
  ' INFO pixi_core::lock_file::update: solving environment default for osx-arm64',
  'Lockfile resolved successfully',
]

/** What the worker writes when a job that edits pixi.toml is cancelled or fails (worker.go). */
export const restoreLines = ['Restoring pixi.toml...', 'Restoring pixi.lock...', 'Workspace restored successfully']

/**
 * sandbox's install always fails (Figma UX review `02 Install failed` 3184:13506): jupyterlab's download drops. The
 * packages match sandbox's only version (python 3.11, numpy, jupyterlab, ipykernel; design QA I9).
 * The seeded failed job and every new install of sandbox write these lines after `Running: pixi install -v`.
 */
export const sandboxDownloadLines = [
  ' INFO pixi_core::lock_file::update: updating lock-file',
  " INFO pixi_core::install: installing environment 'default' for linux-64",
  ' INFO rattler::install: downloading python-3.11.10-hc5c86c4_3_cpython.conda',
  ' INFO rattler::install: downloading numpy-2.1.3-py311h71ddf71_0.conda',
  ' INFO rattler::install: downloading ipykernel-6.29.5-pyh3099207_0.conda',
  ' INFO rattler::install: downloading jupyterlab-4.2.5-pyhd8ed1ab_0.conda',
]

export const sandboxErrorLines = [
  'Error:   × failed to fetch jupyterlab-4.2.5-pyhd8ed1ab_0.conda',
  '  ├─> error sending request for url (https://conda.anaconda.org/conda-forge/noarch/jupyterlab-4.2.5-pyhd8ed1ab_0.conda)',
  '  ╰─> connection closed before message completed',
  'Cleaning up job artifact: /home/user/sandbox/.pixi/envs',
]

export const SANDBOX_INSTALL_ERROR = 'pixi install failed: exit status 1'

/** The project's latest env_install job, when it failed. It stays failed until the next install starts. */
export function failedInstall(jobs: Job[], projectId: string) {
  const latest = jobs
    .filter((j) => j.projectId === projectId && j.type === 'install')
    .reduce<Job | null>((a, j) => (a == null || j.createdAt > a.createdAt ? j : a), null)
  return latest?.status === 'failed' ? latest : null
}

/* ------------------------------------------------------------------ */
/* Sample jobs (Figma 05a 2399:7084, 05b 2431:7330, 05c 2435:7405)      */
/* ------------------------------------------------------------------ */

const MIN = 60_000
const HOUR = 60 * MIN

/** Sample rows from 05a, timed relative to page load. Row 2 is 05c (running Push) and row 3 is 05b (failed Install). */
export function sampleJobs(now = Date.now()): Job[] {
  const done = (id: string, type: JobType, projectId: string, status: JobStatus, ago: number, seconds: number, log: string[], extra: Partial<Job> = {}): Job => ({
    id,
    type,
    projectId,
    status,
    createdAt: now - ago - 2000,
    startedAt: now - ago,
    endedAt: now - ago + seconds * 1000,
    log,
    pending: [],
    ...extra,
  })

  return [
    {
      // Waits for the running Push on the same project: one job per project runs at a time.
      id: '4f0c9a61-2b7e-4d3a-9e55-0b8d1c7a2f13',
      type: 'pull',
      projectId: 'project-1',
      status: 'queued',
      createdAt: now - 10_000,
      startedAt: null,
      endedAt: null,
      log: [],
      pending: [],
    },
    {
      // 05c: Running. The last lines stream in while the page is open, then it finishes and the queued Pull runs (design QA F9).
      id: 'b3e21d07-6c4f-4a9b-8f12-7d95e0c43a68',
      type: 'push',
      projectId: 'project-1',
      status: 'running',
      createdAt: now - 48_000 - 1500,
      startedAt: now - 48_000,
      endedAt: null,
      log: [
        'Pushing Project_1 to https://nebi.openteams.ai',
        ' Server’s latest version: “Bumped Python to 3.12” (e1b2049)',
        ' Pushing 1 version',
        ' Sending “Added scipy for the new solver” (7f3d2b1)',
      ],
      pending: ['   uploading pixi.toml (1.2 KB)', '   uploading pixi.lock (184 KB)', 'Push finished'],
      autoFinish: true,
      version: 7,
      versionId: '7f3d2b1',
    },
    done('9a7d4e2c-1f36-4b88-a0c5-e62b9f0d8471', 'install', 'sandbox', 'failed', 30 * MIN, 42, [
      'Running: pixi install -v',
      ...sandboxDownloadLines,
      ...sandboxErrorLines,
    ], { error: SANDBOX_INSTALL_ERROR, version: 1, versionId: 'c73e19a' }),
    done('2c58f1b9-8e04-47d1-b6a3-5f19c7e20d94', 'create_version', 'project-1', 'succeeded', 35 * MIN, 72, [
      'Writing custom pixi.toml content',
      ...lockLines,
    ], { version: 7, versionId: '7f3d2b1' }),
    done('71e6b0d3-4a92-4c5f-9d18-c3a07e5f6b21', 'reset_to_server', 'oci-registry', 'cancelled', 5 * HOUR, 3, [
      'Deleting 1 unpushed version',
      'Cancelled before the server’s versions were pulled',
    ]),
    done('d9f3a8c1-5b27-4e60-8a4d-1e6c2b9f7035', 'rebase', 'project-1', 'succeeded', 26 * HOUR, 6, [
      'Pulling the server’s versions',
      'Moving 1 version onto the server’s latest',
      'Done',
    ]),
    done('5e8b2f47-0c1a-4d93-b7e6-8f3d5a1c9e02', 'server_import', 'project-pulled-from-server', 'succeeded', 29 * HOUR, 90, [
      'Importing Project_1 from https://nebi.openteams.ai as Project_1_copy',
      'Recording 5 versions',
      'Writing pixi.toml and pixi.lock to /home/user/Project_1_copy',
      'Import finished',
    ]),
  ]
}

/* ------------------------------------------------------------------ */
/* Formatting                                                          */
/* ------------------------------------------------------------------ */

/** "2m 04s", "42s", "1h 03m", as in 05a. */
export function formatDuration(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ${String(s % 60).padStart(2, '0')}s`
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`
}

export function jobDuration(j: Job, now: number) {
  if (j.startedAt == null) return null
  return formatDuration((j.endedAt ?? now) - j.startedAt)
}

/** "Just now", "2 min ago", "3 hours ago", "Yesterday", as in 05a. Older jobs get a date. */
export function relativeTime(at: number, now: number) {
  const s = (now - at) / 1000
  if (s < 60) return 'Just now'
  const m = Math.floor(s / 60)
  if (m < 60) return `${m} min ago`
  const h = Math.floor(m / 60)
  const today = new Date(now)
  today.setHours(0, 0, 0, 0)
  if (at >= today.getTime()) return h === 1 ? '1 hour ago' : `${h} hours ago`
  if (at >= today.getTime() - 24 * HOUR) return 'Yesterday'
  return `${new Date(at).getDate()} ${MONTHS[new Date(at).getMonth()]}`
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "15 Sep, 09:12", as in the 05b/05c fact row. */
export function absoluteTime(at: number) {
  const d = new Date(at)
  return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
