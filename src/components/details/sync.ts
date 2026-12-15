import type { Project, Version } from '@/data/sample'

/** Where a version lives (nebi#731 "What the version list shows"). */
export type VersionState = 'not-pushed' | 'server-only' | 'on-server'

export type RailVersion = Version & { serverOnly: boolean; state: VersionState }

/** True when this machine has a version the server doesn't. */
export function isUnpushed(p: Project, v: Version) {
  return p.serverVersion != null && v.number > p.serverVersion
}

export function versionState(p: Project, v: Version, serverOnly: boolean): VersionState {
  if (serverOnly) return 'server-only'
  if (p.serverVersion == null || isUnpushed(p, v)) return 'not-pushed'
  return 'on-server'
}

/**
 * Every version the rail shows, in chain order, newest first (nebi#731: ordered by base, not by time).
 * While split, this machine's unpushed versions come first, then the server's new ones, then the shared history.
 */
export function railVersions(p: Project): RailVersion[] {
  const tag = (v: Version, serverOnly: boolean): RailVersion => ({ ...v, serverOnly, state: versionState(p, v, serverOnly) })
  const local = [...p.versions].sort((a, b) => b.number - a.number)
  const server = [...p.serverOnly].sort((a, b) => b.number - a.number).map((v) => tag(v, true))
  if (p.split) {
    const mine = local.filter((v) => isUnpushed(p, v)).map((v) => tag(v, false))
    const shared = local.filter((v) => !isUnpushed(p, v)).map((v) => tag(v, false))
    return [...mine, ...server, ...shared]
  }
  // Not split: server-only versions are newer than everything here and are about to be pulled.
  return [...server, ...local.map((v) => tag(v, false))]
}

/** This machine's unpushed versions, oldest first. */
export function unpushed(p: Project) {
  return p.versions.filter((v) => isUnpushed(p, v)).sort((a, b) => a.number - b.number)
}

export function newestLocal(p: Project) {
  return Math.max(...p.versions.map((v) => v.number))
}

/* ------------------------------------------------------------------ */
/* The line beside each row (Figma `Version timeline / Rail` 3368:20402) */
/* ------------------------------------------------------------------ */

/** Solid = on the server, dashed = only on this machine, none = no line. */
export type Stroke = 'solid' | 'dashed' | null

export type Gutter = {
  /** Two lines while split: the left one is the server's, the right one this machine's. */
  lanes: 1 | 2
  /** Which line the dot sits on. */
  dotLane: 0 | 1
  hollow: boolean
  /** Line segments above and below the dot, on the dot's line. */
  above: Stroke
  below: Stroke
  /** A line running past this row on the other lane (the right one while split). */
  pass: Stroke
  /** The right line curves into this row's dot: the version both lines start from. */
  join: boolean
}

export function gutters(p: Project, rows: RailVersion[]): Gutter[] {
  const lanes = p.split ? 2 : 1
  const mineCount = rows.filter((r) => r.state === 'not-pushed').length
  const serverCount = rows.filter((r) => r.serverOnly).length
  return rows.map((r, i) => {
    const prev = rows[i - 1]
    const next = rows[i + 1]
    if (!p.split) {
      return {
        lanes: 1, dotLane: 0, hollow: r.state === 'not-pushed', join: false, pass: null,
        above: prev ? (prev.state === 'not-pushed' ? 'dashed' : 'solid') : null,
        below: next ? (r.state === 'not-pushed' ? 'dashed' : 'solid') : null,
      }
    }
    if (r.state === 'not-pushed') {
      return { lanes, dotLane: 1, hollow: true, join: false, pass: null, above: i > 0 ? 'dashed' : null, below: 'dashed' }
    }
    if (r.serverOnly) {
      return { lanes, dotLane: 0, hollow: false, join: false, pass: mineCount ? 'dashed' : null, above: i > mineCount ? 'solid' : null, below: 'solid' }
    }
    const isBase = i === mineCount + serverCount
    return {
      lanes, dotLane: 0, hollow: false, join: isBase && mineCount > 0, pass: null,
      above: isBase && serverCount === 0 ? null : 'solid',
      below: next ? 'solid' : null,
    }
  })
}

/* ------------------------------------------------------------------ */
/* Tags on this machine vs the server (14 Dec review, Figma 05 Tags)    */
/* ------------------------------------------------------------------ */

/** `latest` always marks the newest version, so it's never edited by hand or compared. */
export const AUTO_TAG = 'latest'

/** The version on this machine that has `tag`, or null. */
export function localTagOn(p: Project, tag: string): Version | null {
  return p.versions.find((v) => v.tags.includes(tag)) ?? null
}

/** The server's version for a tag that differs, or null when the server has no such tag. */
export function serverTagOn(p: Project, tag: string): Version | null {
  const n = p.serverTags?.[tag]
  if (n == null) return null
  return p.versions.find((v) => v.number === n) ?? p.serverOnly.find((v) => v.number === n) ?? null
}

/** Tags that aren't where the server has them. */
export function changedTags(p: Project): string[] {
  return Object.keys(p.serverTags ?? {})
}

/**
 * A tag shows dashed on a version that's on the server when the server has it somewhere else (Tag 2 3485:64313). On a
 * version that isn't pushed, the tag stays plain: the whole version is waiting to be pushed (#739 Q3).
 */
export function tagDiffers(p: Project, v: Version, tag: string, serverOnly = false): boolean {
  if (serverOnly || p.serverVersion == null || isUnpushed(p, v)) return false
  return p.serverTags != null && tag in p.serverTags && p.serverTags[tag] !== v.number
}

/** The banner shows when the server also moved a tag that's on a version the server has, or that was removed here. */
export function showTagsBanner(p: Project): boolean {
  if (!p.tagsDiffer || p.tagsKept) return false
  return changedTags(p).some((t) => {
    const on = localTagOn(p, t)
    return on == null || !isUnpushed(p, on)
  })
}
