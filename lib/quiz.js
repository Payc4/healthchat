// Onboarding quiz, taken through the invite link after the age gate and before the account form.
// Wording is the owner's AYWA onboarding quiz (claude.ai artifact, 2026-12-11), used verbatim.
// Answers stay in the browser until the account is created; then they go into the profile so
// the coach starts from them (and skips the onboarding questions they already answer).

export const QUIZ = [
  { type: 'cover', title: "Let's build your plan", body: 'A few quick questions so your coach can tailor everything to you and your goal.', meta: ['16 questions', 'About 2 minutes'] },
  { type: 'q', id: 'goal', kind: 'single', title: 'What do you most want to improve right now?', options: ['More energy', 'Better sleep', 'Weight & body composition', 'Less stress', 'Longevity & healthy aging', 'Strength & fitness'] },
  { type: 'q', id: 'since', kind: 'single', title: 'How long has this been on your mind?', options: ['Just recently', 'A few months', 'Over a year', 'As long as I can remember'] },
  { type: 'q', id: 'tried', kind: 'single', title: 'Have you tried to improve it before?', options: ['Many times', 'Once or twice', 'Not yet'] },
  { type: 'q', id: 'whathappened', kind: 'single', title: "When you've tried before, what usually happened?", options: ['I started strong, then drifted', 'I lost track of what to do', 'Life got busy and it slipped', 'Results felt slow, so I stopped', 'I actually stuck with it'] },
  { type: 'info', title: "It's not you.", body: 'Most people start strong and drift before the habit has time to form. That gap is exactly what your coach is built to close.' },
  { type: 'q', id: 'energy', kind: 'single', title: 'How are your energy levels most days?', options: ['Steady and good', 'Fine until an afternoon dip', 'Up and down', 'Running on empty'] },
  { type: 'q', id: 'sleep', kind: 'single', title: 'And your sleep, honestly?', options: ['Great', 'Okay, could be better', 'Poor most nights', 'All over the place'] },
  { type: 'q', id: 'movement', kind: 'single', title: 'How often do you move your body?', options: ['Most days', 'A few times a week', 'Rarely', 'Almost never'] },
  { type: 'q', id: 'stress', kind: 'single', title: 'How does stress feel lately?', options: ['Calm, mostly', 'Manageable', 'Often stretched', 'Constantly wired'] },
  { type: 'q', id: 'using', kind: 'multi', title: 'Are you using anything to support your health right now?', sub: 'Select all that apply.', none: 'Nothing yet', options: ['Supplements', 'A wellness device (red light, sauna, PEMF…)', 'A wearable or tracker', 'A specific programme or protocol', 'Nothing yet'] },
  { type: 'q', id: 'tracking', kind: 'single', title: 'Do you track any of your health data?', options: ['Yes, I check it often', 'I have a device but rarely look', "No, but I'd like to", "No, and I'd rather not"] },
  { type: 'q', id: 'time', kind: 'single', title: 'How much time could you give this each day?', options: ['Under 5 minutes', '5–10 minutes', '10–20 minutes', 'Whatever it takes'] },
  { type: 'info', title: 'Small, and daily, wins.', body: "Your coach checks in each day, adapts to how you're doing, and shows your progress adding up — so this time it holds." },
  { type: 'q', id: 'helps', kind: 'single', title: 'What helps you most when building a habit?', options: ['A daily nudge', 'Seeing my progress', 'Understanding the why', 'Being held accountable'] },
  { type: 'q', id: 'aiopen', kind: 'single', title: 'How do you feel about an AI coach guiding you day to day?', options: ['Excited to try it', "Curious, if it's genuinely helpful", 'A little unsure', "I'd prefer a human"] },
  { type: 'q', id: 'meaning', kind: 'single', title: 'What would getting this handled really give you?', options: ['More energy for the people I love', 'Confidence in my body', 'Peace of mind about my health', 'Feeling like myself again'] },
  { type: 'q', id: 'mirror', kind: 'single', title: 'Which sounds more like you?', options: ["I don't need more information — I need to follow through", 'I still need to figure out what to do'] },
  { type: 'q', id: 'ready', kind: 'single', title: 'How ready are you to start?', options: ["I'm ready now", 'Ready, I just need a nudge', 'Interested, still deciding'] },
]

const QUESTIONS = QUIZ.filter(s => s.type === 'q')

/** Short word for the goal, used in "a plan focused on …" and the coach's first message. */
export const GOAL_WORD = {
  'More energy': 'energy',
  'Better sleep': 'sleep',
  'Weight & body composition': 'body composition',
  'Less stress': 'stress',
  'Longevity & healthy aging': 'longevity',
  'Strength & fitness': 'fitness',
}
const GOAL_CATEGORY = {
  'More energy': 'general_wellness',
  'Better sleep': 'general_wellness',
  'Weight & body composition': 'weight_loss',
  'Less stress': 'general_wellness',
  'Longevity & healthy aging': 'longevity_mobility',
  'Strength & fitness': 'performance',
}
const ACTIVITY = { 'Most days': 'moderate', 'A few times a week': 'light', Rarely: 'sedentary', 'Almost never': 'sedentary' }

/**
 * Keeps only real answers to real questions (anything else from the browser is dropped).
 * Returns null unless every question was answered.
 */
export function cleanAnswers(raw) {
  if (!raw || typeof raw !== 'object') return null
  const out = {}
  for (const q of QUESTIONS) {
    const v = raw[q.id]
    if (q.kind === 'multi') {
      if (!Array.isArray(v)) return null
      let picked = q.options.filter(o => v.includes(o))
      if (picked.includes(q.none) && picked.length > 1) picked = picked.filter(o => o !== q.none)
      if (!picked.length) return null
      out[q.id] = picked
    } else {
      if (!q.options.includes(v)) return null
      out[q.id] = v
    }
  }
  return out
}

/** Writes the answers into a new profile: the quiz itself, plus the onboarding fields it already answers. */
export function applyQuiz(p, answers, now) {
  p.onboarding_quiz = {
    completed_at: now,
    answers: QUESTIONS.map(q => ({ q: q.title, a: Array.isArray(answers[q.id]) ? answers[q.id].join(', ') : answers[q.id] })),
  }
  // Q1 goal
  p.goals.primary = answers.goal
  p.goals.category = GOAL_CATEGORY[answers.goal]
  // Q3 activity (the training/sport part is still asked in chat)
  p.activity.baseline = ACTIVITY[answers.movement]
  // Q4 sleep
  p.sleep.pattern = answers.sleep
  // Q6 supplements: only "Nothing yet" answers it; if they take some, the coach still asks which
  if (answers.using.includes('Nothing yet')) p.meta.supplements_asked = true
  // Q7 tracking
  p.meta.tracking_asked = true
  if (answers.using.includes('A wearable or tracker')) p.wearable.device = 'wearable or tracker (type not given yet)'
  return p
}

/** The coach's first message after the quiz: thanks, then the required health question (onboarding Q2). */
export function firstMessage(name, answers) {
  const goal = GOAL_WORD[answers.goal] || 'your health'
  return `Thanks, ${name}! I've read your answers, so we'll start with **${goal}**. Before I suggest anything: is there anything I should know about your health — any conditions, medications, injuries or allergies? "None" is a fine answer too.`
}
