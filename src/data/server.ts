/**
 * Sample data for the Server screens (Figma `02 Server` 1811:17495), shaped like the server
 * project list in nebi#734: owners, the signed-in user's role (Owner, Can edit, Can view) and the
 * latest version. No namespace. Sharing is with people or groups only, no links (nebi#742).
 */

/**
 * Someone a project can be shared with (nebi#742). A person is known by username only: the server's user reference
 * has no email or display name. A group comes from the identity provider; its members aren't listed.
 */
export type Principal =
  | { kind: 'user'; id: string; name: string; initials: string }
  | { kind: 'group'; id: string; name: string; initials: string }

export type Role = 'owner' | 'edit' | 'view'

export type Grant = { principal: Principal; role: Role }

/** The latest version of a server project, as the list carries it (nebi#734): ID, description, who pushed it and when. */
export type LatestVersion = { id: string; description: string; pushedBy: string; pushedAgo: string }

export type ServerProject = {
  id: string
  name: string
  /** Usernames of the owners. On a server with sign-in off it's only the built-in user `anonymous`. */
  owners: string[]
  /** The signed-in user's role on this project (nebi#739 change 3). */
  role: Role
  latest: LatestVersion
  /** How many versions the server's line holds; an import brings all of them. */
  versionCount: number
  /** Who it's shared with, for the share dialog. */
  access: Grant[]
}

/**
 * The one server this machine is connected to (nebi#734). The server says whether it needs a sign-in:
 * `oidc` signs in through the browser, `none` runs everything as the built-in user `anonymous`.
 * A token connection exists only in the CLI (nebi#739 Q5, option A).
 */
export type Connection = {
  url: string
  auth: 'none' | 'oidc'
  /** The email (or username) of the signed-in user. Empty when `auth` is `none`. */
  signedInAs: string
  /** The stored sign-in was refused and couldn't be renewed (`auth_expired`). */
  expired?: boolean
}

export const DEFAULT_CONNECTION: Connection = { url: 'nebi.openteams.ai', auth: 'oidc', signedInAs: 'sam@openteams.ai' }
/**
 * A server with sign-in turned off (Figma 3401:26915). **Parked 2026-12-14:** a server always has sign-in; testing
 * uses a dev-mode sign-in instead. Only `/server?state=no-sign-in` still reaches it; it's off `/screens` and out of Connect.
 */
export const NO_SIGN_IN_CONNECTION: Connection = { url: 'localhost:8460', auth: 'none', signedInAs: '' }

/** Server names that are taken by projects this account can't see, so a first push with that name is refused. */
export const TAKEN_ON_SERVER = ['sandbox']

const user = (username: string, initials: string): Principal => ({ kind: 'user', id: username, name: username, initials })
const group = (name: string, initials: string): Principal => ({ kind: 'group', id: name, name, initials })

export const SAM = user('sam', 'SA')

/** Everyone who has signed in to the server, so can be shared with. Values from 2510:21781. */
export const DIRECTORY: Principal[] = [
  SAM,
  user('alex', 'AL'),
  user('jordan', 'JO'),
  user('joaquin', 'JQ'),
  user('priya', 'PR'),
  group('team-jatic', 'TJ'),
  group('team-jobs', 'TJ'),
  group('team-nebi', 'TN'),
  group('ml-platform', 'MP'),
  group('data-science', 'DS'),
]

const who = (id: string) => DIRECTORY.find((p) => p.id === id)!
const owner: Grant = { principal: SAM, role: 'owner' }

/**
 * The first four rows are the Figma list (2512:15552). The last three are the local sample
 * projects that already have a server copy, so the two lists agree.
 */
export const INITIAL_SERVER_PROJECTS: ServerProject[] = [
  {
    id: 'ml-baseline', name: 'ml-baseline', owners: ['alex'], role: 'edit', versionCount: 4,
    latest: { id: 'a41c9e2', description: 'Pin numpy below 2.1', pushedBy: 'alex', pushedAgo: '2 hours ago' },
    access: [{ principal: who('alex'), role: 'owner' }, { principal: SAM, role: 'edit' }, { principal: who('team-jatic'), role: 'view' }],
  },
  {
    id: 'jatic-cosmos', name: 'jatic-cosmos', owners: ['priya', 'jordan', 'alex', 'morgan'], role: 'view', versionCount: 2,
    latest: { id: '0c7d5b1', description: 'Add torchvision 0.20', pushedBy: 'priya', pushedAgo: 'yesterday' },
    access: [{ principal: who('priya'), role: 'owner' }, { principal: who('jordan'), role: 'owner' }, { principal: SAM, role: 'view' }],
  },
  {
    id: 'nebi-chat', name: 'nebi-chat', owners: ['sam'], role: 'owner', versionCount: 7,
    latest: { id: '5e2b8f0', description: 'Bump Python to 3.12', pushedBy: 'sam', pushedAgo: '3 days ago' },
    access: [owner],
  },
  {
    id: 'oci-test', name: 'oci-test', owners: ['jordan'], role: 'edit', versionCount: 1,
    latest: { id: '3638037', description: 'Initial project creation', pushedBy: 'jordan', pushedAgo: '12 Nov' },
    access: [{ principal: who('jordan'), role: 'owner' }, { principal: who('team-nebi'), role: 'edit' }],
  },
  {
    id: 'project-1', name: 'Project_1', owners: ['sam'], role: 'owner', versionCount: 6,
    latest: { id: 'e1b2049', description: 'Bumped Python to 3.12', pushedBy: 'alex', pushedAgo: '3 days ago' },
    // Eight shares, in the order they were given, so the share dialog's list scrolls (Figma 2510:20936).
    access: [
      owner,
      { principal: who('team-jatic'), role: 'edit' },
      { principal: who('alex'), role: 'view' },
      { principal: who('priya'), role: 'edit' },
      { principal: who('ml-platform'), role: 'view' },
      { principal: who('jordan'), role: 'view' },
      { principal: who('data-science'), role: 'edit' },
      { principal: who('joaquin'), role: 'view' },
    ],
  },
  {
    id: 'project-pulled-from-server', name: 'Project_pulled_from_server', owners: ['alex'], role: 'edit', versionCount: 3,
    latest: { id: '91d4a2c', description: 'Added scikit-learn and pinned numpy below 2.1 for the baseline model', pushedBy: 'alex', pushedAgo: 'yesterday' },
    access: [{ principal: who('alex'), role: 'owner' }, { principal: SAM, role: 'edit' }, { principal: who('team-nebi'), role: 'view' }],
  },
  {
    id: 'oci-registry', name: 'oci_registry', owners: ['sam'], role: 'owner', versionCount: 7,
    latest: { id: '7f3d2b1', description: 'Added scipy for the new solver', pushedBy: 'sam', pushedAgo: '5 days ago' },
    access: [owner, { principal: who('team-nebi'), role: 'edit' }],
  },
]

/** The signed-in user's username, used to show "you" in Owners and "pushed by". */
export const ME_USERNAME = 'sam'

/** "you" for the signed-in user, the username otherwise. */
export const userLabel = (username: string) => (username === ME_USERNAME ? 'you' : username)

/** How a latest version is named in the list: its description, which is never empty (Philip, 2026-12-14). */
export const latestName = (v: LatestVersion) => v.description.trim()

export const ROLE_LABEL: Record<Role, string> = { owner: 'Owner', edit: 'Can edit', view: 'Can view' }

/** What each role allows (nebi#739 change 14, Figma 2510:21697). */
export const ROLE_DETAIL: Record<Role, string> = {
  owner: 'Push, manage access, delete the project',
  edit: 'Push. Can’t delete the project',
  view: 'Import and install. Can’t push',
}

/** Second line under a name: "Group" for a group, nothing for a person. */
export const principalDetail = (p: Principal) => (p.kind === 'group' ? 'Group' : '')
