// AYWA 30-lesson course: overview (/course) and the 9-screen lesson player (/course/<n>).
// Screens follow the owner's spec: 1 intro · 2 teach · 3 listen · 4 quiz · 5 write · 6 speak ·
// 7 advanced · 8 today's practice · 9 achievement. The lesson text comes from the server.

const $ = id => document.getElementById(id)
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const tz = new Date().getTimezoneOffset()
const H = { 'x-requested-with': 'fetch' }

async function api(path, body, raw) {
  const url = `/api/course${path}${path.includes('?') ? '&' : '?'}tz=${tz}`
  const opt = body === undefined ? { headers: H } : raw
    ? { method: 'POST', headers: { ...H, 'content-type': raw }, body }
    : { method: 'POST', headers: { ...H, 'content-type': 'application/json' }, body: JSON.stringify(body) }
  const res = await fetch(url, opt)
  if (res.status === 401) { location.href = '/login'; throw new Error('Please log in again.') }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw Object.assign(new Error(data.error || 'Something went wrong. Please try again.'), { status: res.status, data })
  return data
}

function show(id) { for (const s of ['loading', 'msg', 'home', 'player']) $(s).hidden = s !== id }
function message(title, text, btn = 'See all lessons', href = '/course') {
  $('msgTitle').textContent = title; $('msgText').textContent = text
  $('msgBtn').textContent = btn; $('msgBtn').href = href
  show('msg')
}

// ───────────── overview ─────────────

async function home() {
  let o
  try { o = await api('') } catch (e) { return message('Course', e.message, 'Back to chat', '/app') }
  $('hDone').textContent = o.doneCount
  $('hStreak').textContent = o.streak
  const n = o.next
  $('hNext').innerHTML = !n
    ? `<h2>You finished all 30 lessons 🎉</h2><p class="sub">Your coach keeps going from here. Re-open any lesson below, or <a href="/course/30#certificate">see your certificate</a>.</p>`
    : n.status === 'tomorrow'
      ? `<h2>Today’s lesson is done ✓</h2><p class="sub">Lesson ${n.n}, “${esc(n.title)}”, opens tomorrow. One a day is the point: it gives each habit a day to land.</p><a class="btn btn-ghost" href="/app">Back to your coach</a>`
      : `<p class="qz-eyebrow">${o.doneCount ? 'Today’s lesson' : 'Start here'}</p><h2>Lesson ${n.n}: ${esc(n.title)}</h2><p class="sub">About 6 minutes · 9 short screens</p><a class="btn" href="/course/${n.n}">${o.doneCount ? 'Start today’s lesson' : 'Start Lesson 1'}</a>`
  let html = '', block = 0
  for (const l of o.lessons) {
    if (l.block !== block) { if (block) html += '</ol></div>'; block = l.block; html += `<div class="panel2"><h2>Block ${l.block} · ${esc(l.blockTitle)}</h2><ol class="crs-list">` }
    const open = l.status === 'done' || l.status === 'open'
    const tag = l.status === 'done' ? `<span class="pill">✓ ${esc(l.badge)}</span>` : l.status === 'tomorrow' ? '<span class="crs-lock">Tomorrow</span>' : l.status === 'locked' ? '<span class="crs-lock" aria-label="Locked">🔒</span>' : '<span class="pill">Open</span>'
    html += `<li class="${l.status}">${open ? `<a href="/course/${l.n}">` : '<span>'}<b>${l.n}</b><span class="crs-t">${esc(l.title)}</span>${tag}${open ? '</a>' : '</span>'}</li>`
  }
  $('hList').innerHTML = html + '</ol></div>'
  show('home')
}

// ───────────── lesson player ─────────────

let L, saved, lesson1, doneBefore = 0, step = 0, quizPick = [], practiceSaved = false, spoken = 0, result = null
const SCREENS = ['intro', 'teach', 'listen', 'quiz', 'write', 'speak', 'advanced', 'today', 'achievement']

function speech(text, btn) {
  if (!('speechSynthesis' in window)) { btn.hidden = true; return }
  const synth = window.speechSynthesis
  btn.onclick = () => {
    if (synth.speaking) { synth.cancel(); btn.textContent = '▶ Listen'; return }
    const u = new SpeechSynthesisUtterance(text)
    u.lang = 'en-GB'; u.rate = 0.97
    const v = synth.getVoices().find(v => /^en[-_]GB/i.test(v.lang) && /natural|female|serena|kate|google/i.test(v.name)) || synth.getVoices().find(v => /^en/i.test(v.lang))
    if (v) u.voice = v
    u.onend = u.onerror = () => { btn.textContent = '▶ Listen again' }
    synth.speak(u)
    btn.textContent = '■ Stop'
  }
}
const stopSpeech = () => { try { window.speechSynthesis?.cancel() } catch {} }

function err(text) { $('pErr').hidden = !text; $('pErr').textContent = text || '' }
function next(label = 'Continue', enabled = true) { $('pNext').textContent = label; $('pNext').disabled = !enabled }

const safeguard = () => L.safeguard ? `<p class="crs-safe" role="note"><b>Not medical advice.</b> ${esc(L.safeguard.replace(/^Not medical advice\.\s*/i, ''))}</p>` : ''

function render() {
  stopSpeech(); err('')
  const s = SCREENS[step]
  $('pBar').style.width = `${((step + 1) / SCREENS.length) * 100}%`
  $('pCount').textContent = `${step + 1}/${SCREENS.length}`
  $('pBack').hidden = step === 0 || s === 'achievement'
  const b = $('pBody')
  b.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''
  $('pMain').scrollTop = 0
  next()

  if (s === 'intro') {
    b.innerHTML = `<p class="qz-eyebrow">Lesson ${L.number} of 30 · Block ${L.block}</p><h2 class="qz-big">${esc(L.title)}</h2>
      <p class="qz-lead">${esc(L.introduction)}</p>${safeguard()}
      <div class="qz-meta"><span>About 6 minutes</span><span>Saves to your coach</span></div>`
    next(saved.done ? 'Go through it again' : 'Start')
  } else if (s === 'teach') {
    b.innerHTML = `<p class="qz-eyebrow">The idea</p><p class="crs-text">${esc(L.teaching)}</p>`
  } else if (s === 'listen') {
    const loop = L.number === 30 && lesson1
    b.innerHTML = `<p class="qz-eyebrow">Listen</p>
      ${loop ? `<div class="panel2 crs-loop"><h2>You, on day one</h2>
        ${lesson1.recorded ? '<audio controls preload="none" src="/api/course/recording/1"></audio>' : '<p class="sub">You didn’t record a voice note in Lesson 1 — here’s what you wrote.</p>'}
        ${lesson1.practice ? `<blockquote>${esc(lesson1.practice)}</blockquote>` : ''}</div>` : ''}
      <button type="button" class="btn crs-play" id="play">▶ Listen</button>
      <details class="crs-script"${('speechSynthesis' in window) ? '' : ' open'}><summary>Read the transcript</summary><p>${esc(L.listen.script)}</p></details>
      <div class="crs-check"><p><b>Quick check:</b> ${esc(L.listen.checkQuestion.question)}</p>
        <button type="button" class="btn btn-ghost btn-small" id="reveal">Show the answer</button><p class="crs-ans" id="ans" hidden>${esc(L.listen.checkQuestion.answer)}</p></div>`
    speech(L.listen.script, $('play'))
    $('reveal').onclick = () => { $('ans').hidden = false; $('reveal').hidden = true }
  } else if (s === 'quiz') {
    b.innerHTML = `<p class="qz-eyebrow">Quick quiz</p>` + L.quiz.map((q, qi) => `
      <div class="crs-q"><h2>${esc(q.question)}</h2><div class="qz-opts" role="group">
        ${q.options.map((o, oi) => `<button type="button" class="qz-opt" data-q="${qi}" data-o="${oi}"><span class="qz-tick" aria-hidden="true"></span>${esc(o)}</button>`).join('')}
      </div><p class="crs-fb" id="fb${qi}" aria-live="polite" hidden></p></div>`).join('')
    const done = () => next('Continue', quizPick.filter(x => x != null).length === L.quiz.length)
    const pick = (qi, oi) => {
      quizPick[qi] = oi
      const q = L.quiz[qi], ok = oi === q.correctIndex
      b.querySelectorAll(`[data-q="${qi}"]`).forEach(x => {
        const i = Number(x.dataset.o)
        x.disabled = true
        x.classList.toggle('ok', i === q.correctIndex)
        x.classList.toggle('no', i === oi && !ok)
        x.querySelector('.qz-tick').textContent = i === q.correctIndex ? '✓' : i === oi ? '✕' : ''
      })
      const fb = $('fb' + qi); fb.hidden = false; fb.className = 'crs-fb ' + (ok ? 'ok' : 'no'); fb.textContent = ok ? q.feedbackCorrect : q.feedbackIncorrect
      done()
    }
    b.querySelectorAll('.qz-opt').forEach(x => { x.onclick = () => pick(Number(x.dataset.q), Number(x.dataset.o)) })
    quizPick.forEach((oi, qi) => oi != null && pick(qi, oi))
    done()
  } else if (s === 'write') {
    const p = L.practice
    b.innerHTML = `<p class="qz-eyebrow">Your turn · saved to your coach</p><h2>${esc(p.prompt)}</h2>
      <div class="crs-ex"><p class="crs-weak"><b>Weak:</b> “${esc(p.weakExample)}” <span>${esc(p.weakWhy || '')}</span></p>
      <p class="crs-strong"><b>Strong:</b> “${esc(p.strongExample)}”</p></div>
      <label class="sr-only" for="ans">Your answer</label>
      <textarea id="ansText" rows="5" maxlength="3000" placeholder="Write it in your own words…">${esc(saved.practice)}</textarea>
      <div id="model" hidden><div class="panel2"><p class="qz-eyebrow">One way to write it</p><p>“${esc(p.modelAnswer)}”</p><p class="sub">${esc(p.feedback)}</p></div></div>`
    const t = $('ansText')
    const sync = () => {
      const changed = t.value.trim() !== saved.practice.trim()
      practiceSaved = saved.practice && !changed
      next(practiceSaved ? 'Continue' : 'Save my answer', t.value.trim().length >= 3)
    }
    t.oninput = sync
    if (saved.practice) $('model').hidden = false
    sync()
  } else if (s === 'speak') {
    const sp = L.speak
    b.innerHTML = `<p class="qz-eyebrow">Say it out loud</p><h2 class="crs-say">${esc(sp.script)}</h2>
      <p class="sub">Out loud, not in your head — saying it is what makes it stick.</p>
      <button type="button" class="btn btn-ghost crs-said" id="said"></button>
      ${sp.recordOptional ? `<div class="panel2 crs-rec"><h2>Record it (optional)</h2>
        <p class="sub">${esc(sp.recordNote ? sp.recordNote[0].toUpperCase() + sp.recordNote.slice(1) + '.' : '')} Your recording stays private in your account, only you can play it, and it’s deleted if you delete your account.</p>
        <div class="crs-recrow"><button type="button" class="btn btn-small" id="rec">● Record</button><span id="recState" class="sub"></span></div>
        <audio id="recPlay" controls preload="none" hidden></audio>
        <button type="button" class="btn btn-ghost btn-small" id="recDel" hidden>Delete recording</button></div>` : ''}`
    const said = () => { $('said').textContent = spoken >= sp.repeatCount ? `✓ Said it${sp.repeatCount > 1 ? ` ${sp.repeatCount}×` : ''}` : sp.repeatCount > 1 ? `I said it (${spoken}/${sp.repeatCount})` : 'I said it' ; $('said').classList.toggle('sel', spoken >= sp.repeatCount) }
    $('said').onclick = () => { spoken = Math.min(sp.repeatCount, spoken + 1); said() }
    said()
    if (sp.recordOptional) recorder()
  } else if (s === 'advanced') {
    b.innerHTML = `<p class="qz-eyebrow">Going deeper</p><p class="crs-text">${esc(L.advancedConcept)}</p>`
  } else if (s === 'today') {
    const w = L.lessonWrapUp
    b.innerHTML = `<p class="qz-eyebrow">Today’s practice</p><h2>${esc(w.action24h)}</h2>
      ${L.capability ? `<div class="panel2 crs-cap"><h2>Show your coach</h2><p class="sub">Send your coach a photo or screenshot of your ${esc(L.capability)} in the chat — it’ll read it and fit it into your plan.</p></div>` : ''}
      <h3 class="crs-h3">Three things to keep</h3><ul class="crs-keep">${w.takeaways.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
      ${w.note ? `<p class="sub">${esc(w.note)}</p>` : ''}${safeguard()}`
    next(saved.done ? 'Continue' : 'Finish the lesson')
  } else if (s === 'achievement') {
    const a = L.achievement, r = result || {}
    const final = a.certificateOnFinal && (r.doneCount ?? doneBefore) === 30
    b.innerHTML = `<div class="crs-badge"><div class="crs-medal" aria-hidden="true">${L.number}</div>
      <p class="qz-eyebrow">Badge earned</p><h2 class="qz-big">${esc(a.badgeName)}</h2>
      <p class="qz-lead">Lesson ${a.lessonNumber} of ${a.totalLessons} complete${r.streak ? ` · ${r.streak}-day streak` : ''}.</p>
      ${a.milestone ? `<p class="pill crs-mile">${esc(a.milestone)}</p>` : ''}</div>
      ${final ? `<div class="crs-cert" id="cert"><p class="qz-eyebrow">Certificate of completion</p><h2>${esc(window.__name || '')}</h2>
        <p>completed all 30 lessons of the AYWA programme</p><p class="sub">${new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}</p>
        <button type="button" class="btn btn-ghost btn-small" id="print">Print or save as PDF</button></div>` : ''}
      ${r.first && L.number < 30 ? '<p class="sub crs-tmr">Your next lesson opens tomorrow.</p>' : ''}`
    if (final) $('print').onclick = () => window.print()
    next('Back to your coach')
  }
}

function recorder() {
  const recBtn = $('rec'), state = $('recState'), play = $('recPlay'), del = $('recDel')
  const showSaved = () => { play.hidden = false; play.src = `/api/course/recording/${L.number}?t=${Date.now()}`; del.hidden = false; state.textContent = 'Saved.' }
  if (saved.recorded) showSaved()
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { recBtn.hidden = true; state.textContent = 'Recording isn’t supported in this browser.'; return }
  let mr = null, timer = null
  const types = ['audio/webm', 'audio/mp4', 'audio/ogg']
  recBtn.onclick = async () => {
    if (mr && mr.state === 'recording') return mr.stop()
    let stream
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }) } catch { state.textContent = 'Microphone access was blocked.'; return }
    const type = types.find(t => MediaRecorder.isTypeSupported(t)) || ''
    mr = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 48000 } : undefined)
    const chunks = []
    mr.ondataavailable = e => e.data.size && chunks.push(e.data)
    mr.onstop = async () => {
      clearTimeout(timer); stream.getTracks().forEach(t => t.stop())
      recBtn.textContent = '● Record again'
      const blob = new Blob(chunks, { type: (mr.mimeType || type || 'audio/webm').split(';')[0] })
      state.textContent = 'Saving…'
      try { await api(`/recording/${L.number}`, blob, blob.type); saved.recorded = true; showSaved() } catch (e) { state.textContent = e.message }
    }
    mr.start()
    recBtn.textContent = '■ Stop'
    state.textContent = 'Recording… (up to 60 seconds)'
    timer = setTimeout(() => mr.state === 'recording' && mr.stop(), 60000)
  }
  del.onclick = async () => {
    try { await api('/recording/delete', { n: L.number }); saved.recorded = false; play.hidden = true; play.removeAttribute('src'); del.hidden = true; state.textContent = 'Deleted.' } catch (e) { state.textContent = e.message }
  }
}

async function onNext() {
  const s = SCREENS[step]
  const btn = $('pNext')
  if (s === 'write' && !practiceSaved) {
    btn.disabled = true
    try {
      const text = $('ansText').value.trim()
      await api('/practice', { n: L.number, text })
      saved.practice = text; practiceSaved = true
      $('model').hidden = false
      $('model').scrollIntoView({ behavior: 'smooth', block: 'nearest' })
      next('Continue')
    } catch (e) { err(e.message); btn.disabled = false }
    return
  }
  if (s === 'today') {
    btn.disabled = true
    try { result = await api('/complete', { n: L.number, quiz: quizPick }); saved.done = true } catch (e) { err(e.message); btn.disabled = false; return }
  }
  if (s === 'achievement') { location.href = '/app'; return }
  step++
  render()
}

async function player(n) {
  let d
  try { d = await api(`/lesson/${n}`) } catch (e) {
    return e.data?.tomorrow ? message('One lesson a day', e.message) : message('Course', e.message)
  }
  L = d.lesson; lesson1 = d.lesson1; window.__name = d.name; doneBefore = d.overview.doneCount
  saved = { ...d.saved, done: d.status === 'done' }
  quizPick = Array.isArray(d.saved.quiz) ? d.saved.quiz.slice() : []
  if (!saved.done) quizPick = []
  spoken = 0
  $('sub').textContent = `Lesson ${L.number} · ${L.title}`
  document.title = `Lesson ${L.number}: ${L.title} · Health Coach`
  $('pNext').onclick = onNext
  $('pBack').onclick = () => { if (step > 0) { step--; render() } }
  if (saved.done && location.hash === '#certificate') step = SCREENS.length - 1
  show('player')
  render()
}

const m = location.pathname.match(/^\/course\/(\d{1,2})$/)
if (m) player(Number(m[1])); else home()
