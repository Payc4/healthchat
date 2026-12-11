// Onboarding quiz screen (invite flow: age gate → quiz → account form).
// The questions come from the server (lib/quiz.js). Answers stay in this browser tab
// (sessionStorage, so a reload keeps them) until the account form sends them.

const KEY = 'hc_quiz'
let steps = [], goalWord = {}, i = 0, answers = {}, done = () => {}, moving = false

const $ = id => document.getElementById(id)
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const questions = () => steps.filter(s => s.type === 'q')
const numberAt = k => steps.slice(0, k + 1).filter(s => s.type === 'q').length

function save() { try { sessionStorage.setItem(KEY, JSON.stringify({ i, answers })) } catch {} }
function restore() {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) || 'null')
    if (v && typeof v.i === 'number') { i = Math.min(v.i, steps.length - 1); answers = v.answers || {} }
  } catch {}
}

export const quizAnswers = () => answers
export const quizGoal = () => goalWord[answers.goal] || 'your health'
export function clearQuiz() { try { sessionStorage.removeItem(KEY) } catch {} }

/** Shows the quiz; calls onDone() after the last question. */
export function startQuiz(quiz, words, onDone, { toEnd = false } = {}) {
  steps = quiz; goalWord = words || {}; done = onDone
  i = 0; answers = {}
  restore()
  if (toEnd) i = steps.length - 1
  render()
}

function go(step) {
  if (i + step >= steps.length) { save(); return done() }
  i = Math.max(0, i + step)
  save()
  render()
}

function render() {
  const s = steps[i]
  const total = questions().length
  const n = numberAt(i)
  $('qzBack').hidden = i === 0
  $('qzBar').parentElement.style.visibility = s.type === 'cover' ? 'hidden' : 'visible'
  $('qzBar').style.width = (s.type === 'cover' ? 0 : n / total * 100) + '%'
  $('qzCount').textContent = s.type === 'q' ? `${n} / ${total}` : ''
  const body = $('qzBody'), cta = $('qzNext')
  cta.hidden = false; cta.disabled = false
  cta.textContent = 'Continue'

  if (s.type === 'cover') {
    body.innerHTML = `<p class="qz-eyebrow">AYWA</p><h2 class="qz-big">${esc(s.title)}</h2><p class="qz-lead">${esc(s.body)}</p>
      <div class="qz-meta">${s.meta.map(m => `<span>${esc(m)}</span>`).join('')}</div>`
    cta.textContent = 'Start'
  } else if (s.type === 'info') {
    body.innerHTML = `<p class="qz-mark">—</p><h2 class="qz-big">${esc(s.title)}</h2><p class="qz-lead">${esc(s.body)}</p>`
  } else {
    const picked = answers[s.id] ?? (s.kind === 'multi' ? [] : null)
    body.innerHTML = `<p class="qz-eyebrow">Question ${n}</p><h2>${esc(s.title)}</h2>${s.sub ? `<p class="qz-sub">${esc(s.sub)}</p>` : ''}
      <div class="qz-opts ${s.kind}" role="${s.kind === 'multi' ? 'group' : 'radiogroup'}" aria-label="${esc(s.title)}"></div>`
    const box = body.querySelector('.qz-opts')
    for (const opt of s.options) {
      const b = document.createElement('button')
      b.type = 'button'
      b.className = 'qz-opt'
      const on = s.kind === 'multi' ? picked.includes(opt) : picked === opt
      b.classList.toggle('sel', on)
      b.setAttribute('aria-pressed', on)
      b.innerHTML = `<span class="qz-tick" aria-hidden="true">✓</span><span>${esc(opt)}</span>`
      b.onclick = () => choose(s, opt)
      box.append(b)
    }
    if (s.kind === 'single') cta.hidden = true // a tap moves on
    else cta.disabled = !picked.length
  }
  $('qzMain').scrollTop = 0
}

function choose(s, opt) {
  if (s.kind === 'multi') {
    let arr = (answers[s.id] || []).slice()
    if (arr.includes(opt)) arr = arr.filter(o => o !== opt)
    else arr = opt === s.none ? [opt] : [...arr.filter(o => o !== s.none), opt] // "Nothing yet" stands alone
    answers[s.id] = arr
    save()
    render()
  } else {
    if (moving) return // a quick second tap must not skip the next question
    moving = true
    answers[s.id] = opt
    save()
    render()
    setTimeout(() => { moving = false; go(1) }, 240)
  }
}

$('qzNext').addEventListener('click', () => go(1))
$('qzBack').addEventListener('click', () => go(-1))
