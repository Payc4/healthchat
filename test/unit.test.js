import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as coach from '../lib/coach.js'

const now = '2026-10-30T10:00:00.000Z'
const user = (turns = []) => ({ profile: coach.newProfile(null, now), turns, summary: '' })

test('system prompt is the owner text, verbatim, after the --- line', () => {
  assert.ok(coach.STATIC_PROMPT.length > 2000)
  assert.ok(!coach.STATIC_PROMPT.startsWith('---'))
})

test('no tool call → nothing applied; a real update marks the profile as caught up', () => {
  const p = coach.newProfile(null, now)
  assert.equal(coach.applyUpdate(p, null, now), 'ok')
  assert.equal(p.meta.extracted_at, undefined)
  coach.applyUpdate(p, { supplements_add: [{ name: 'Magnesium', dose: '300 mg' }] }, now)
  assert.equal(p.meta.extracted_at, now)
  assert.equal(p.supplements[0].name, 'Magnesium')
})

test('under 18 → delete, nothing applied', () => {
  const p = coach.newProfile(null, now)
  assert.equal(coach.applyUpdate(p, { under_18: true, display_name: 'Kid' }, now), 'delete')
  assert.equal(p.profile.display_name, null)
})

test('ED flag is set-only and wipes numeric targets and food logs', () => {
  const p = coach.newProfile(null, now)
  coach.applyUpdate(p, { target_calories: 1800, target_protein_g: 120, food_log_entry: { summary: 'x' } }, now)
  assert.equal(p.nutrition.targets.calories, 1800)
  coach.applyUpdate(p, { eating_disorder_signs: true }, now)
  assert.equal(p.constraints.eating_disorder_flag, true)
  assert.equal(p.nutrition.targets.calories, null)
  assert.deepEqual(p.food_log_summaries, [])
  coach.applyUpdate(p, { eating_disorder_signs: false, target_calories: 1500 }, now)
  assert.equal(p.constraints.eating_disorder_flag, true)
  assert.equal(p.nutrition.targets.calories, null)
  assert.deepEqual(coach.selectModes(p, []), ['ED_SAFE'])
})

test('modes: weight loss + condition, returning after a gap, high frequency', () => {
  const p = coach.newProfile(null, now)
  coach.applyUpdate(p, { goal_primary: 'lose 5 kg', medications_add: ['metformin'] }, now)
  const old = [{ role: 'user', content: 'hi', ts: '2026-10-20T10:00:00Z' }, { role: 'assistant', content: 'hey', ts: '2026-10-20T10:00:05Z' }]
  assert.deepEqual(coach.selectModes(p, old, Date.parse(now)), ['WEIGHT_LOSS', 'CONDITION', 'RETURNING'])
  const many = Array.from({ length: 8 }, (_, i) => ({ role: 'user', content: 'x', ts: `2026-10-30T0${i}:00:00Z` }))
  assert.ok(coach.selectModes(p, many, Date.parse(now)).includes('HIGH_FREQUENCY'))
})

test('request: cached static prompt, onboarding list, history starts with user, image block', () => {
  const u = user([{ role: 'assistant', content: coach.FIRST_QUESTION, ts: now }])
  const { body } = coach.buildRequest(u, { text: 'lunch', image: { media_type: 'image/jpeg', data: 'AAAA' } }, new Date(now))
  assert.equal(body.system[0].cache_control.type, 'ephemeral')
  assert.match(body.system[1].text, /Q2 health constraints/)
  assert.equal(body.messages[0].role, 'user')
  assert.equal(body.messages.at(-1).content[0].type, 'image')
  for (let i = 1; i < body.messages.length; i++) assert.notEqual(body.messages[i].role, body.messages[i - 1].role)
})

test('dangling user turn is merged, roles still alternate', () => {
  const u = user([{ role: 'assistant', content: 'q', ts: now }, { role: 'user', content: 'first try', ts: now }])
  const { body } = coach.buildRequest(u, { text: 'second' }, new Date(now))
  assert.match(body.messages.at(-1).content.at(-1).text, /first try[\s\S]*second/)
  for (let i = 1; i < body.messages.length; i++) assert.notEqual(body.messages[i].role, body.messages[i - 1].role)
})

// ── onboarding quiz (lib/quiz.js) ──
import * as quiz from '../lib/quiz.js'
const allFirst = () => Object.fromEntries(quiz.QUIZ.filter(s => s.type === 'q').map(q => [q.id, q.kind === 'multi' ? [q.options[0]] : q.options[0]]))

test('quiz: 16 questions; only real answers to every question are accepted', () => {
  assert.equal(quiz.QUIZ.filter(s => s.type === 'q').length, 16)
  assert.ok(quiz.cleanAnswers(allFirst()))
  assert.equal(quiz.cleanAnswers({ ...allFirst(), goal: 'Become a wizard' }), null, 'unknown option')
  const missing = allFirst(); delete missing.ready
  assert.equal(quiz.cleanAnswers(missing), null, 'unanswered question')
  assert.equal(quiz.cleanAnswers(null), null)
  const extra = quiz.cleanAnswers({ ...allFirst(), using: ['Supplements', 'Nothing yet', '<script>'], injected: 'x' })
  assert.deepEqual(extra.using, ['Supplements'], '"Nothing yet" dropped when something else is picked; junk dropped')
  assert.equal(extra.injected, undefined)
})

test('quiz: answers fill the onboarding fields they cover, not the health question', () => {
  const a = quiz.cleanAnswers({ ...allFirst(), goal: 'Weight & body composition', movement: 'Rarely', sleep: 'Poor most nights', using: ['Nothing yet'] })
  const p = quiz.applyQuiz(coach.newProfile('Rūta', now), a, now)
  assert.equal(p.goals.primary, 'Weight & body composition'); assert.equal(p.goals.category, 'weight_loss')
  assert.equal(p.activity.baseline, 'sedentary'); assert.equal(p.sleep.pattern, 'Poor most nights')
  assert.equal(p.meta.supplements_asked, true); assert.equal(p.meta.tracking_asked, true)
  assert.equal(p.meta.constraints_asked, false)
  assert.equal(p.onboarding_quiz.answers.length, 16)
  assert.match(quiz.firstMessage('Rūta', a), /^Thanks, Rūta! .*body composition.*conditions, medications, injuries or allergies/)
  // the coach sees the answers and is told not to ask them again; Q1 goal is no longer open
  const { body } = coach.buildRequest({ profile: p, turns: [{ role: 'assistant', content: 'hi', ts: now }], summary: '' }, { text: 'none' }, new Date(now))
  const ctx = body.system[1].text
  assert.match(ctx, /answered the onboarding quiz/)
  assert.match(ctx, /onboarding_quiz/)
  assert.doesNotMatch(ctx, /Q1 goal/)
  assert.match(ctx, /Q2 health constraints/)
})

// ── 30-lesson course (lib/course.js) ──
import * as course from '../lib/course.js'
const fakeLesson = n => ({
  number: n, block: Math.ceil(n / 5), blockTitle: 'B', title: `Fake ${n}`, corePractice: 'x', introduction: 'i', teaching: 't', advancedConcept: 'a',
  listen: { script: 's', checkQuestion: { question: 'q', answer: 'a' } },
  quiz: [{ question: 'q', options: ['a', 'b'], correctIndex: 1, feedbackCorrect: 'y', feedbackIncorrect: 'n' }],
  practice: { prompt: 'p', weakExample: 'w', strongExample: 's', modelAnswer: 'm', feedback: 'f' },
  speak: { script: 's', repeatCount: 1, recordOptional: n === 1 }, lessonWrapUp: { action24h: 'do', takeaways: ['a', 'b', 'c'] },
  achievement: { badgeName: 'B' + n },
})

test('course: validate accepts 30 complete lessons and names what is missing', () => {
  const c = { lessons: Array.from({ length: 30 }, (_, i) => fakeLesson(i + 1)) }
  assert.deepEqual(course.validate(c), [])
  delete c.lessons[4].practice.modelAnswer
  c.lessons[9].quiz[0].correctIndex = 5
  const bad = course.validate(c)
  assert.ok(bad.some(b => b.includes('Lesson 5') && b.includes('modelAnswer')))
  assert.ok(bad.some(b => b.includes('Lesson 10')))
  assert.ok(course.validate({ lessons: [] }).length > 0)
  assert.ok(course.validate(null).length > 0)
})

test('course: one new lesson per calendar day, streak counts consecutive days', () => {
  const c = { lessons: { 1: { done_at: 'x', day: '2026-12-10' } }, days: ['2026-12-10'] }
  assert.equal(course.status(c, 1, '2026-12-10'), 'done')
  assert.equal(course.status(c, 2, '2026-12-10'), 'tomorrow')
  assert.equal(course.status(c, 2, '2026-12-11'), 'open')
  assert.equal(course.status(c, 3, '2026-12-11'), 'locked')
  assert.equal(course.status(c, 3, '2026-12-11', true), 'open')
  assert.equal(course.status(undefined, 1, '2026-12-11'), 'open')
  assert.equal(course.streak(['2026-12-09', '2026-12-10'], '2026-12-11'), 2) // today not done yet
  assert.equal(course.streak(['2026-12-09', '2026-12-10', '2026-12-11'], '2026-12-11'), 3)
  assert.equal(course.streak(['2026-12-08', '2026-12-10'], '2026-12-12'), 0)
  assert.equal(course.localDay(new Date('2026-12-11T23:30:00Z'), -120), '2026-12-12') // UTC+2 browser
  assert.equal(course.localDay(new Date('2026-12-11T01:00:00Z'), 300), '2026-12-10') // UTC-5 browser
})

test('course: the coach sees saved Write answers and progress', () => {
  assert.equal(course.coachBlock(undefined, '2026-12-11'), '')
  const c = { lessons: { 1: { title: 'You Already Started', core: 'goal', practice: 'Energy for my kids. Baseline: crash at 4pm.', done_at: 'x', day: '2026-12-11' } }, days: ['2026-12-11'] }
  const b = course.coachBlock(c, '2026-12-11')
  assert.match(b, /1 of 30 lessons finished/)
  assert.match(b, /Lesson 1 "You Already Started"/)
  assert.match(b, /crash at 4pm/)
  const u = { profile: coach.newProfile(null, now), turns: [], summary: '', course: c }
  const { body } = coach.buildRequest(u, { text: 'hi' }, new Date(now))
  assert.match(JSON.stringify(body.system), /# COURSE/)
})
