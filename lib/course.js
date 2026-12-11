// AYWA 30-lesson course (owner's spec + full copy, MK, 2026-12-11).
//
// The lesson text is the owner's paid content, so it is NOT in this public repo: it lives on the
// data volume (DATA_DIR/course/course.en.json) and is uploaded on /admin. This module validates
// and serves it, keeps each user's progress in user.course, and builds the block the coach reads.
//
// user.course = {
//   lessons: { "<n>": { title, core, practice, practice_at, quiz: [i, i], done_at, day, recorded } },
//   days: ["2026-12-11", ...]   // local calendar days on which a lesson was finished (streak)
// }

import { mkdir, readFile, writeFile, rename, rm, stat } from 'node:fs/promises'
import { join } from 'node:path'

const ROOT = process.env.DATA_DIR || new URL('../data/', import.meta.url).pathname
const DIR = join(ROOT, 'course')
const FILE = join(DIR, 'course.en.json')
const REC = join(ROOT, 'recordings')
export const TOTAL = 30
export const MAX_PRACTICE = 3000
export const MAX_RECORDING = 2 * 1024 * 1024 // ~30 s of compressed audio is far less
export const AUDIO_TYPES = { 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/mpeg': 'mp3' }

// ───────────── content ─────────────

const str = v => typeof v === 'string' && v.trim().length > 0
/** Returns a list of problems; empty means the file can be used. */
export function validate(c) {
  const bad = []
  if (!c || !Array.isArray(c.lessons)) return ['No "lessons" list in the file.']
  if (c.lessons.length !== TOTAL) bad.push(`Expected ${TOTAL} lessons, found ${c.lessons.length}.`)
  c.lessons.forEach((l, i) => {
    const n = i + 1, at = `Lesson ${n}`
    if (l?.number !== n) bad.push(`${at}: number should be ${n}.`)
    for (const k of ['title', 'introduction', 'teaching', 'advancedConcept']) if (!str(l?.[k])) bad.push(`${at}: missing ${k}.`)
    if (!str(l?.listen?.script) || !str(l?.listen?.checkQuestion?.question) || !str(l?.listen?.checkQuestion?.answer)) bad.push(`${at}: listen needs script + check question + answer.`)
    if (!Array.isArray(l?.quiz) || l.quiz.length < 1) bad.push(`${at}: quiz is empty.`)
    for (const q of l?.quiz || []) if (!str(q.question) || !Array.isArray(q.options) || q.options.length < 2 || !(q.correctIndex >= 0 && q.correctIndex < q.options.length)) bad.push(`${at}: a quiz question is incomplete.`)
    for (const k of ['prompt', 'weakExample', 'strongExample', 'modelAnswer', 'feedback']) if (!str(l?.practice?.[k])) bad.push(`${at}: practice needs ${k}.`)
    if (!str(l?.speak?.script) || !(l?.speak?.repeatCount >= 1)) bad.push(`${at}: speak needs a script and repeatCount.`)
    if (!str(l?.lessonWrapUp?.action24h) || !Array.isArray(l?.lessonWrapUp?.takeaways)) bad.push(`${at}: wrap-up needs a 24-hour action and takeaways.`)
    if (!str(l?.achievement?.badgeName)) bad.push(`${at}: achievement needs a badge name.`)
  })
  return bad.slice(0, 20)
}

let cache = { mtime: 0, data: null }
/** The uploaded course, or null if none yet. Re-read when the file changes. */
export async function content() {
  try {
    const s = await stat(FILE)
    if (s.mtimeMs !== cache.mtime) cache = { mtime: s.mtimeMs, data: JSON.parse(await readFile(FILE, 'utf8')) }
    return cache.data
  } catch { return null }
}

export async function saveContent(c) {
  await mkdir(DIR, { recursive: true })
  const tmp = `${FILE}.${process.pid}.${Date.now()}.tmp`
  await writeFile(tmp, JSON.stringify(c))
  await rename(tmp, FILE)
  cache = { mtime: 0, data: null }
}

// ───────────── days, unlocking, streak ─────────────

/** The user's local calendar day, from the browser's getTimezoneOffset() (minutes, clamped). */
export function localDay(now = new Date(), tzOffset = 0) {
  const off = Math.max(-840, Math.min(720, Math.round(Number(tzOffset) || 0)))
  return new Date(now.getTime() - off * 60000).toISOString().slice(0, 10)
}
const prevDay = d => new Date(Date.parse(d + 'T12:00:00Z') - 86400000).toISOString().slice(0, 10)

/** Consecutive days with a finished lesson, ending today (or yesterday, if today isn't done yet). */
export function streak(days = [], today) {
  const set = new Set(days)
  let d = set.has(today) ? today : prevDay(today)
  let n = 0
  while (set.has(d)) { n++; d = prevDay(d) }
  return n
}

/**
 * One new lesson a day: lesson n opens once n-1 is finished on an earlier day.
 * Finished lessons stay open to re-read. With unlockAll (review mode) everything is open.
 */
export function status(course, n, today, unlockAll = false) {
  const done = course?.lessons?.[n]?.done_at
  if (done) return 'done'
  if (unlockAll || n === 1) return 'open'
  const prev = course?.lessons?.[n - 1]
  if (!prev?.done_at) return 'locked'
  return prev.day && prev.day >= today ? 'tomorrow' : 'open'
}

export function overview(c, course, today, unlockAll = false) {
  const lessons = c.lessons.map(l => ({ n: l.number, title: l.title, block: l.block, blockTitle: l.blockTitle, badge: l.achievement.badgeName, status: status(course, l.number, today, unlockAll) }))
  const doneCount = lessons.filter(l => l.status === 'done').length
  const next = lessons.find(l => l.status !== 'done') || null
  return { lessons, doneCount, total: TOTAL, streak: streak(course?.days, today), next: next && { n: next.n, title: next.title, status: next.status } }
}

// ───────────── recordings (optional voice notes on Screen 6) ─────────────

const recDir = id => join(REC, id)
export const recordingFile = (id, n, ext) => join(recDir(id), `${n}.${ext}`)
export async function deleteRecordings(id) { if (/^[A-Za-z0-9_-]{8,64}$/.test(id)) await rm(recDir(id), { recursive: true, force: true }) }
export async function saveRecording(id, n, ext, buf) {
  await mkdir(recDir(id), { recursive: true })
  for (const e of Object.values(AUDIO_TYPES)) await rm(recordingFile(id, n, e), { force: true })
  await writeFile(recordingFile(id, n, ext), buf)
}

// ───────────── what the coach reads ─────────────

const clip = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s)
/** Plain-text block for the coach's context: progress + the user's saved Write answers. */
export function coachBlock(course, today) {
  const entries = Object.entries(course?.lessons || {}).filter(([, v]) => v.practice).sort((a, b) => a[0] - b[0])
  const done = Object.values(course?.lessons || {}).filter(v => v.done_at).length
  if (!entries.length && !done) return ''
  const lines = entries.map(([n, v]) => `- Lesson ${n} "${v.title}" (${v.core}): "${clip(v.practice, n === '1' || n === '30' ? 800 : 400)}"`)
  return [
    `The user is doing the AYWA 30-lesson course: ${done} of ${TOTAL} lessons finished, current streak ${streak(course?.days, today)} day(s). ` +
    'Below are the answers they wrote in the lessons (their own words). Refer back to them naturally when it helps ("In Lesson 1 you set your goal…"), hold them to the plans they made, and never quote them back word for word at length.',
    ...lines,
  ].join('\n')
}
