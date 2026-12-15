/**
 * Sample data for the prototype. Shapes follow nebari-dev/nebi `internal/models`
 * (Workspace, WorkspaceVersion, WorkspaceTag, Publication) as checked on 2026-09-24,
 * plus the client-only fields the 2026-09-24 sync asked for (installed version,
 * last installed version, server position). Values come from the Figma frames
 * 1774:2940, 2898:9525 and 2903:8908, with gaps filled so every state is clickable.
 */

/** `name` is the username, first.last, shown everywhere a person appears (design QA I5, Smera 15 Dec). */
export type Person = { name: string; initials: string }

export const ME: Person = { name: 'sam.garcia', initials: 'SG' }
export const ALEX: Person = { name: 'alex.kim', initials: 'AK' }
export const PRIYA: Person = { name: 'priya.shah', initials: 'PS' }

export type RequestedPackage = { name: string; constraint: string }

export type ResolvedPackage = {
  name: string
  version: string
  channel: string
  /** Download size from pixi.lock. PyPI entries have none. */
  size: string | null
}

export type Publication = { registry: string; repository: string; tag: string }

export type Version = {
  /**
   * Internal position in the project's chain, used only to order and key versions. Never shown: versions have no
   * numbers since nebi#702 (2026-11-30). People see the description, the tags and the 7-character ID.
   */
  number: number
  /** First 7 characters of the version hash (nebi#702). */
  id: string
  description: string
  author: Person
  /** Days before today. Drives the rail's relative-time groups and the full date. */
  ageDays: number
  tags: string[]
  channels: string[]
  platforms: string[]
  requested: RequestedPackage[]
  publications: Publication[]
  /** Made in this session: the meta line says "just now" instead of a date. */
  justNow?: boolean
  /** Made today: the row says "2 h ago" instead of a date. */
  hoursAgo?: number
}

export type Project = {
  id: string
  name: string
  path: string
  /** Versions on this machine, oldest first. */
  versions: Version[]
  /** Versions only on the server, not downloaded yet. Newer server versions are pulled automatically (nebi#739). */
  serverOnly: Version[]
  /**
   * True when this machine's unpushed versions aren't based on the server's latest (nebi#731). Nothing is pulled
   * then: `serverOnly` is listed on a second line in the rail until the person chooses Keep mine or Use the server's.
   */
  split?: boolean
  /**
   * Tags that aren't where the server has them, each with the server's version (`number`) or null when the server has
   * no such tag. Set by editing tags on this machine (Tag 1 3486:31123) or by auto-pull finding a tag the server moved.
   * A changed tag on a version that's on the server shows dashed until it's pushed (Tag 2 3485:64313).
   */
  serverTags?: Record<string, number | null>
  /**
   * The server also changed those tags since this machine last synced (14 Dec review): a push is refused and asks
   * (Tag 5 3488:30024), and the rail shows "Tags differ from the server" (Tag 3 3486:29981).
   */
  tagsDiffer?: boolean
  /** "Keep mine" was chosen from the banner: the banner goes until the next push, which asks again (Philip, 14 Dec). */
  tagsKept?: boolean
  /** Position of the server's latest version in `versions` (the base of any unpushed versions). */
  serverVersion: number | null
  installedVersion: number | null
  /** Shown muted with a history icon when nothing is installed. */
  lastInstalledVersion: number | null
  /**
   * The newest version at the moment an older one was installed on purpose (nebi#739 Q4, 15 Dec). The Projects list
   * hides Install latest until a version newer than this one exists. Installing the newest clears it.
   */
  newestWhenOlderInstalled?: number | null
  /** Size on disk. Stored per project, not per version. */
  size: string | null
  remotes: string[]
  /** Name on the server, when it was imported under a different local name. */
  serverName?: string
  /** What the last refresh found for the link (nebi#739 Q7): the server project was deleted, or it's no longer shared. */
  serverLink?: 'gone' | 'denied'
}

const PLATFORMS = ['linux-64', 'linux-aarch64']

const pkg = (name: string, constraint: string): RequestedPackage => ({ name, constraint })

const base = [pkg('python', '3.11.*'), pkg('numpy', '>=2.0'), pkg('jupyterlab', '>=4.2'), pkg('ipykernel', '*')]
const reporting = [pkg('pandas', '>=2.2'), pkg('rich', '>=13.9')]
const withPython312 = (list: RequestedPackage[]) =>
  list.map((p) => (p.name === 'python' ? pkg('python', '3.12.*') : p))

/** Project_1's history, used as-is for Project_1 and trimmed for the others. */
export function project1History(): Version[] {
  const v1 = [...base]
  const v2 = [...v1, ...reporting]
  // "…pinned numpy below 2.1": the pin is in the packages too (design QA I9).
  const v3 = [...v2.map((p) => (p.name === 'numpy' ? pkg('numpy', '>=2.0,<2.1') : p)), pkg('scikit-learn', '>=1.5')]
  const v4 = [...v2, pkg('tensorflow', '>=2.16'), pkg('matplotlib', '>=3.9')]
  const v5 = [...v2, pkg('matplotlib', '>=3.9'), pkg('scikit-learn', '>=1.5')]
  const v6 = withPython312([...v5, pkg('requests', '>=2.32')])
  const v7 = [...v6, pkg('scipy', '>=1.11')]

  const common = { platforms: PLATFORMS, author: ME }
  return [
    { ...common, number: 1, id: 'c73e19a', description: 'Initial project creation', ageDays: 136, tags: [], channels: ['conda-forge'], requested: v1, publications: [] },
    { ...common, number: 2, id: '5b0c6ef', description: 'Manual snapshot', ageDays: 128, tags: [], channels: ['conda-forge'], requested: v2, publications: [] },
    {
      ...common, number: 3, id: '91d4a2c', description: 'Added scikit-learn and pinned numpy below 2.1 for the baseline model', ageDays: 104, tags: ['prod', 'gpu'], channels: ['conda-forge'], requested: v3,
      publications: [{ registry: 'ghcr.io', repository: 'example-org/project_1', tag: 'baseline' }],
    },
    { ...common, author: ALEX, number: 4, id: '3e7f0c8', description: 'Added the pytorch channel', ageDays: 23, tags: [], channels: ['conda-forge', 'pytorch'], requested: v4, publications: [] },
    {
      ...common, number: 5, id: 'b6a9d13', description: 'Swapped tensorflow for scikit-learn', ageDays: 13, tags: ['stable'], channels: ['conda-forge', 'defaults'], requested: v5,
      publications: [{ registry: 'ghcr.io', repository: 'example-org/project_1', tag: 'stable' }],
    },
    { ...common, author: ALEX, number: 6, id: 'e1b2049', description: 'Bumped Python to 3.12', ageDays: 3, tags: [], channels: ['conda-forge', 'defaults'], requested: v6, publications: [] },
    { ...common, number: 7, id: '7f3d2b1', description: 'Added scipy for the new solver', ageDays: 0, tags: ['latest'], channels: ['conda-forge', 'defaults'], requested: v7, publications: [] },
  ]
}

export const INITIAL_PROJECTS: Project[] = [
  {
    id: 'project-1',
    name: 'Project_1',
    path: '/home/user/Project_1',
    versions: project1History(),
    serverOnly: [],
    serverVersion: 6,
    installedVersion: 7,
    lastInstalledVersion: 7,
    size: '1.2 GB',
    remotes: ['team-nebi', 'ghcr.io/example-org'],
  },
  // Sync-state examples, each opened from the Projects list (Smera, 2026-12-14). Built below the list.
  ...syncExamples(),
  {
    id: 'project-pulled-from-server',
    // A second import of the server's Project_1 under another local name (nebi#739 change 7). Figma 01a 1774:2940.
    name: 'Project_1_copy',
    serverName: 'Project_1',
    path: '/home/user/Project_1_copy',
    // The same server project as Project_1, so the same versions, IDs, authors, dates and tags (design QA B5): 1–5 here,
    // "Bumped Python to 3.12" waiting on the server and pulled when the project opens.
    versions: project1History()
      .slice(0, 5)
      .map((v) => ({ ...v, tags: v.number === 5 ? ['stable', 'latest'] : v.tags })),
    serverOnly: [{ ...project1History()[5], tags: ['latest'] }],
    serverVersion: 6,
    installedVersion: null,
    lastInstalledVersion: 5,
    size: null,
    remotes: ['ghcr.io/nebari-dev'],
  },
  {
    id: 'oci-registry',
    name: 'oci_registry',
    path: '/home/user/oci_registry',
    // Pushed 5 days ago, as the Server page says (design QA I9).
    versions: project1History().map((v) => ({ ...v, publications: [], ...(v.number === 7 ? { ageDays: 5 } : {}) })),
    serverOnly: [],
    serverVersion: 7,
    // An older version is installed, so the list offers Install latest (nebi#739 Q4, option B).
    installedVersion: 6,
    lastInstalledVersion: 6,
    size: '890 MB',
    remotes: ['team-nebi'],
  },
  {
    id: 'sandbox',
    name: 'sandbox',
    path: '/home/user/sandbox',
    versions: [{ ...project1History()[0], ageDays: 9, tags: ['latest'] }],
    serverOnly: [],
    serverVersion: null,
    // Not installed: its latest install failed (the seeded env_install job in jobs.ts).
    installedVersion: null,
    lastInstalledVersion: 1,
    size: null,
    remotes: ['quay.io/reiemp'],
  },
]

/* ------------------------------------------------------------------ */
/* Scenarios for the version-conflict flow (Figma section 3368:20343)   */
/* ------------------------------------------------------------------ */

/**
 * Project_1 after a teammate pushed while this machine had unpushed versions (Figma 2A 3369:20717): versions 1–6
 * are on the server; "Added scipy for the new solver" (installed) and "Bumped pandas to 2.2" are only here, based on
 * "Bumped Python to 3.12"; Priya and Alex pushed two versions on top of that base.
 */
export function conflictProject1(p: Project): Project {
  const history = project1History().slice(0, 6)
  const v6 = history[5].requested
  const scipy = { ...project1History()[6], tags: [], ageDays: 0, hoursAgo: 5 }
  const pandas: Version = {
    ...scipy, number: 8, id: 'a91c04e', description: 'Bumped pandas to 2.2', hoursAgo: 2, tags: ['latest'],
    requested: scipy.requested.map((x) => (x.name === 'pandas' ? pkg('pandas', '>=2.2.3') : x)),
  }
  const numpy: Version = {
    ...history[5], number: 9, id: '8d1f3a0', author: PRIYA, description: 'Bumped numpy to 2.1', ageDays: 0, hoursAgo: 1, tags: [],
    requested: v6.map((x) => (x.name === 'numpy' ? pkg('numpy', '>=2.1') : x)),
  }
  const polars: Version = {
    ...numpy, number: 10, id: 'f02e77a', author: ALEX, description: 'Added polars', hoursAgo: 0.33,
    requested: [...numpy.requested, pkg('polars', '>=1.9')],
  }
  return {
    ...p, versions: [...history.map((v) => ({ ...v, tags: v.tags.filter((t) => t !== 'latest') })), scipy, pandas],
    serverOnly: [numpy, polars], split: true, serverVersion: 6, installedVersion: 7, lastInstalledVersion: 7,
  }
}

/** Many server versions after the split, so the decision dialog's list scrolls. */
export function farDivergedProject(p: Project): Project {
  const c = conflictProject1(p)
  const last = c.serverOnly[c.serverOnly.length - 1]
  // Each one changes what its description says, so Compare shows it (design QA I9).
  const extra: [string, string, Person, (v: Version) => Partial<Version>][] = [
    ['Added statsmodels', 'b81e3c2', PRIYA, (v) => ({ requested: [...v.requested, pkg('statsmodels', '>=0.14')] })],
    ['Pinned Python to 3.12.7', '4f0a9d7', ALEX, (v) => ({ requested: v.requested.map((x) => (x.name === 'python' ? pkg('python', '3.12.7') : x)) })],
    ['Added the bioconda channel', 'e6c215b', ALEX, (v) => ({ channels: [...v.channels, 'bioconda'] })],
  ]
  return {
    ...c,
    serverOnly: [
      ...c.serverOnly,
      ...extra.reduce<Version[]>((acc, [description, id, author, change], i) => {
        const prev = acc.at(-1) ?? last
        return [...acc, { ...prev, ...change(prev), number: last.number + 1 + i, id, description, author, hoursAgo: 0.25 - i * 0.08 }]
      }, []),
    ],
  }
}

/** The same history under another project, for the sync-state examples. */
function exampleProject(id: string, name: string, size: string): Project {
  return {
    id, name, path: `/home/user/${name}`, versions: project1History(), serverOnly: [], serverVersion: 6,
    installedVersion: 7, lastInstalledVersion: 7, size, remotes: ['team-nebi'],
  }
}

/**
 * Projects in each sync state, alongside Project_1 (one version not pushed), Project_1_copy (a new server version,
 * pulled when opened), oci_registry (in sync) and sandbox (never pushed):
 * churn_model: split, 2 server versions and 2 of yours. pricing_model: split, 5 server versions.
 * forecasting: a tag you set was also moved on the server.
 */
function syncExamples(): Project[] {
  // Each row installs a different version, so the Projects list rows are easy to tell apart (design QA I9).
  return [
    { ...conflictProject1(exampleProject('churn-model', 'churn_model', '1.4 GB')), installedVersion: 5, lastInstalledVersion: 5 },
    { ...farDivergedProject(exampleProject('pricing-model', 'pricing_model', '2.1 GB')), installedVersion: 4, lastInstalledVersion: 4 },
    tagConflictProject1(exampleProject('forecasting', 'forecasting', '980 MB')),
  ]
}

/** Sets each version's tags from `byVersion` (version number → tags); versions not listed keep theirs. */
function retag(p: Project, byVersion: Record<number, string[]>): Version[] {
  return p.versions.map((v) => (v.number in byVersion ? { ...v, tags: byVersion[v.number] } : v))
}

/**
 * Project_1 where this machine tagged its unpushed version `prod` and someone moved `prod` to "Added the pytorch
 * channel" on the server. The tag is on a version that isn't pushed, so nothing shows until the push (#739 Q3), which
 * is refused and asks (Tag 5 3488:30024).
 */
export function tagConflictProject1(p: Project): Project {
  return { ...p, versions: retag(p, { 3: ['gpu'], 7: ['latest', 'prod'] }), serverTags: { prod: 4 }, tagsDiffer: true }
}

/** Project_1 after moving `prod` to "Swapped tensorflow for scikit-learn" on this machine, not pushed yet (Tag 2 3485:64313). */
export function tagsNotPushedProject1(p: Project): Project {
  return { ...p, versions: retag(p, { 3: ['gpu'], 5: ['stable', 'prod'] }), serverTags: { prod: 3 } }
}

/** The same move, but auto-pull found that `prod` also moved on the server, to "Added the pytorch channel" (Tag 3 3486:29981). */
export function tagsDifferProject1(p: Project): Project {
  return { ...tagsNotPushedProject1(p), serverTags: { prod: 4 }, tagsDiffer: true }
}

/**
 * Four tags differ (Tag 6 3488:31261): `prod` moved on both sides, `stable` removed here, `gpu` moved here while the
 * server moved it too, and `beta` on an unpushed version while the server has it on "Manual snapshot".
 */
export function tagsDifferManyProject1(p: Project): Project {
  return {
    ...p,
    versions: retag(p, { 3: [], 5: ['prod'], 6: ['gpu'], 7: ['latest', 'beta'] }),
    serverTags: { prod: 4, stable: 5, gpu: 1, beta: 2 },
    tagsDiffer: true,
  }
}

/* ------------------------------------------------------------------ */
/* Registries (client-side OCI registries, 2026-09-15: off the server)  */
/* ------------------------------------------------------------------ */

export type Registry = { name: string; url: string; namespace: string }

/** Registries this machine can publish to. Values from the Publish modal 2969:13055. */
export const REGISTRIES: Registry[] = [
  { name: 'GitHub Container Registry', url: 'ghcr.io', namespace: 'example-org' },
  { name: 'Quay', url: 'quay.io', namespace: 'nebari' },
  { name: 'Internal Harbor', url: 'harbor.example.com', namespace: 'ml' },
]

/** Default publication for a version: repository = project name, tag = the version's short ID (GET /publish-defaults). */
export function defaultPublication(r: Registry, project: Project, v: Version): Publication {
  return { registry: r.url, repository: `${r.namespace}/${project.name.toLowerCase()}`, tag: v.id }
}

export const publicationRef = (p: Publication) => `${p.registry}/${p.repository}:${p.tag}`

/* ------------------------------------------------------------------ */
/* Change summary (computed from the manifest diff, ◐ in ux.md)         */
/* ------------------------------------------------------------------ */

/** ["added seaborn", "removed requests", "changed numpy"]: what differs between two package lists. */
export function changeSummary(before: RequestedPackage[], after: RequestedPackage[]) {
  const was = new Map(before.map((p) => [p.name, p.constraint]))
  const now = new Map(after.map((p) => [p.name, p.constraint]))
  const added = after.filter((p) => !was.has(p.name)).map((p) => p.name)
  const removed = before.filter((p) => !now.has(p.name)).map((p) => p.name)
  const changed = after.filter((p) => was.has(p.name) && was.get(p.name) !== p.constraint).map((p) => p.name)
  const list = (xs: string[]) => (xs.length <= 2 ? xs.join(' and ') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`)
  return [
    added.length ? `added ${list(added)}` : null,
    removed.length ? `removed ${list(removed)}` : null,
    changed.length ? `changed ${list(changed)}` : null,
  ].filter((x): x is string => x != null)
}

/* ------------------------------------------------------------------ */
/* Resolved packages (pixi.lock). Computed from the requested list.    */
/* ------------------------------------------------------------------ */

type LockEntry = Omit<ResolvedPackage, 'name'> & { deps?: string[] }

const LOCK: Record<string, LockEntry> = {
  'python@3.11': { version: '3.11.10', channel: 'conda-forge', size: '30.5 MB', deps: ['openssl', 'libzlib', 'tzdata', 'pip', 'ca-certificates'] },
  'python@3.12': { version: '3.12.7', channel: 'conda-forge', size: '31.2 MB', deps: ['openssl', 'libzlib', 'tzdata', 'pip', 'ca-certificates'] },
  numpy: { version: '2.1.3', channel: 'conda-forge', size: '7.9 MB', deps: ['libopenblas'] },
  'numpy@2.0': { version: '2.0.2', channel: 'conda-forge', size: '7.8 MB', deps: ['libopenblas'] },
  pandas: { version: '2.2.3', channel: 'conda-forge', size: '14.6 MB', deps: ['python-dateutil', 'pytz'] },
  rich: { version: '13.9.4', channel: 'conda-forge', size: '185 KB', deps: ['markdown-it-py', 'pygments'] },
  polars: { version: '1.9.0', channel: 'conda-forge', size: '28.4 MB' },
  statsmodels: { version: '0.14.4', channel: 'conda-forge', size: '11.8 MB' },
  seaborn: { version: '0.13.2', channel: 'conda-forge', size: '234 KB', deps: ['matplotlib', 'pandas'] },
  scipy: { version: '1.14.1', channel: 'conda-forge', size: '17.2 MB' },
  matplotlib: { version: '3.9.2', channel: 'conda-forge', size: '7.6 MB', deps: ['pillow', 'fonttools'] },
  'scikit-learn': { version: '1.5.2', channel: 'conda-forge', size: '9.4 MB', deps: ['joblib', 'threadpoolctl'] },
  jupyterlab: { version: '4.2.5', channel: 'conda-forge', size: '7.4 MB', deps: ['tornado', 'jinja2'] },
  ipykernel: { version: '6.29.5', channel: 'conda-forge', size: '118 KB', deps: ['tornado'] },
  requests: { version: '2.32.3', channel: 'pypi', size: null },
  tensorflow: { version: '2.16.2', channel: 'conda-forge', size: '312.8 MB' },
  openssl: { version: '3.3.2', channel: 'conda-forge', size: '2.8 MB' },
  libzlib: { version: '1.3.1', channel: 'conda-forge', size: '60 KB' },
  tzdata: { version: '2024b', channel: 'conda-forge', size: '122 KB' },
  pip: { version: '24.2', channel: 'conda-forge', size: '1.2 MB' },
  'ca-certificates': { version: '2024.8.30', channel: 'conda-forge', size: '155 KB' },
  libopenblas: { version: '0.3.28', channel: 'conda-forge', size: '5.4 MB' },
  'python-dateutil': { version: '2.9.0', channel: 'conda-forge', size: '218 KB' },
  pytz: { version: '2024.2', channel: 'conda-forge', size: '186 KB' },
  'markdown-it-py': { version: '3.0.0', channel: 'conda-forge', size: '64 KB' },
  pygments: { version: '2.18.0', channel: 'conda-forge', size: '859 KB' },
  pillow: { version: '11.0.0', channel: 'conda-forge', size: '41.2 MB' },
  fonttools: { version: '4.54.1', channel: 'conda-forge', size: '2.3 MB' },
  joblib: { version: '1.4.2', channel: 'conda-forge', size: '215 KB' },
  threadpoolctl: { version: '3.5.0', channel: 'conda-forge', size: '23 KB' },
  tornado: { version: '6.4.1', channel: 'conda-forge', size: '643 KB' },
  jinja2: { version: '3.1.4', channel: 'conda-forge', size: '109 KB' },
}

function lockKey(p: RequestedPackage) {
  if (p.name === 'python') return /3\.1[2-9]/.test(p.constraint) ? 'python@3.12' : 'python@3.11'
  if (p.name === 'numpy' && p.constraint.includes('<2.1')) return 'numpy@2.0'
  return p.name
}

/** Stand-in lock entry for packages typed into Create project that the sample lock doesn't know. */
function unknownEntry(p: RequestedPackage): LockEntry {
  const pinned = p.constraint.match(/\d+(\.\d+)*/)?.[0]
  return { version: pinned ?? '1.0.0', channel: 'conda-forge', size: '2.1 MB' }
}

/** Requested packages first (in manifest order), then their dependencies A–Z. */
export function resolve(requested: RequestedPackage[]): ResolvedPackage[] {
  const direct = requested.map((p) => ({ name: p.name, ...(LOCK[lockKey(p)] ?? unknownEntry(p)) }))
  const depNames = new Set<string>()
  for (const p of requested) for (const d of LOCK[lockKey(p)]?.deps ?? []) depNames.add(d)
  for (const p of requested) depNames.delete(p.name)
  const deps = [...depNames].sort().map((name) => ({ name, ...LOCK[name] }))
  return [...direct, ...deps].map(({ name, version, channel, size }) => ({ name, version, channel, size }))
}

/* ------------------------------------------------------------------ */
/* Dates                                                               */
/* ------------------------------------------------------------------ */

export function dateFor(ageDays: number) {
  const d = new Date()
  d.setDate(d.getDate() - ageDays)
  return d
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "21 May 2026", as in the Figma meta line. */
export function fullDate(ageDays: number) {
  const d = dateFor(ageDays)
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`
}

/** "2 h ago", "just now" or "19 May": the short date on a version row. Time groups were removed on 2026-12-14. */
export function shortWhen(v: Pick<Version, 'ageDays' | 'justNow' | 'hoursAgo'>) {
  if (v.justNow) return 'just now'
  if (v.hoursAgo != null) return v.hoursAgo < 1 ? `${Math.max(1, Math.round(v.hoursAgo * 60))} min ago` : `${Math.round(v.hoursAgo)} h ago`
  const d = dateFor(v.ageDays)
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`
}

/** Plain-text name, for labels that can't hold markup (aria, select options). Same characters as <VersionRef>. */
export function versionName(v: Pick<Version, 'description' | 'id'>) {
  return `“${v.description.trim()}” (${v.id})`
}

/** A fresh 7-character ID for a version made in this session. */
export function newVersionId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => b.toString(16).padStart(2, '0')).join('').slice(0, 7)
}

export function pixiToml(project: Project, v: Version) {
  const isPypi = (p: RequestedPackage) => LOCK[lockKey(p)]?.channel === 'pypi'
  const line = (p: RequestedPackage) => `${p.name} = "${p.constraint}"`
  const conda = v.requested.filter((p) => !isPypi(p)).map(line).join('\n')
  const pypi = v.requested.filter(isPypi).map(line).join('\n')
  return `[workspace]
name = "${project.name}"
channels = [${v.channels.map((c) => `"${c}"`).join(', ')}]
platforms = [${v.platforms.map((p) => `"${p}"`).join(', ')}]

[dependencies]
${conda}
${pypi ? `\n[pypi-dependencies]\n${pypi}\n` : ''}`
}

/**
 * oci_registry after its person installed version 5 on purpose while 6 was the newest (nebi#739 Q4, Figma IL3
 * 3519:76242): the Projects list shows Uninstall, not Install latest. Version 7 isn't here yet, so 6 is the newest.
 */
export function olderInstalledOciRegistry(p: Project): Project {
  return { ...p, versions: p.versions.filter((v) => v.number <= 6).map((v) => (v.number === 6 ? { ...v, tags: ['latest'] } : v)), serverVersion: 6, installedVersion: 5, lastInstalledVersion: 5, newestWhenOlderInstalled: 6 }
}

/**
 * Then version 7 arrives, newer than the 6 that was the newest at that moment (Figma IL4 3519:76552): Install latest
 * comes back.
 */
export function newerAfterOlderOciRegistry(p: Project): Project {
  return { ...p, installedVersion: 5, lastInstalledVersion: 5, newestWhenOlderInstalled: 6 }
}
