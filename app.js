'use strict';
/* =========================================================
   汉语之路 · HSK 4 — application d'entraînement autonome
   ========================================================= */
const D = window.HSK;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rnd = n => Math.floor(Math.random() * n);
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = a => a[rnd(a.length)];
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/* ---------- dates (jours locaux) ---------- */
const dayNum = (d = new Date()) => Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000);
const dayToDate = n => { const d = new Date(n * 86400000); return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); };
const fmtDay = n => dayToDate(n).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const isoDay = n => { const d = dayToDate(n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const parseIso = s => { const [y, m, d] = s.split('-').map(Number); return dayNum(new Date(y, m - 1, d, 12)); };
const TODAY = () => dayNum();

/* ---------- index des contenus ---------- */
const ITEMS = new Map();
D.V4.forEach(v => ITEMS.set('w' + v[0], { t: 'w', no: v[0], w: v[1], p: v[2], pos: v[3], fr: v[4], ez: v[5], ep: v[6], ef: v[7], lv: v[8] }));
D.V13.forEach(v => ITEMS.set('b' + v[0], { t: 'b', no: v[0], w: v[1], p: v[2], pos: v[3], fr: v[4], lvl: v[5] }));
D.G.forEach(g => ITEMS.set('g' + g.n, Object.assign({}, g, { t: 'g', ti: g.t, c: g.c.replace(/^[^：]*：/, '').replace(/[0-9]/g, '') })));
D.C4.forEach(c => ITEMS.set('c' + c[0], { t: 'c', ch: c[0], p: c[1], words: c[2], alts: c[3] || [] }));
D.H.forEach(c => ITEMS.set('h' + c[0], { t: 'h', ch: c[0], p: c[1], words: c[2], alts: c[3] || [], lvl: c[4] }));
const W4 = D.V4.map(v => ITEMS.get('w' + v[0]));
const W13 = D.V13.map(v => ITEMS.get('b' + v[0]));
const GR = D.G.map(g => ITEMS.get('g' + g.n));
const CH = D.C4.map(c => ITEMS.get('c' + c[0]));
const HW = D.H.map(c => ITEMS.get('h' + c[0]));
const ALLW = W4.concat(W13);
const isW = it => !!it && (it.t === 'w' || it.t === 'b' || it.t === 'x');
const XW = (D.BONUS || []).map((b, i) => { const it = { t: 'x', no: i, w: b.w, p: b.p, pos: 'bonus', fr: b.f, ez: b.z, ep: b.zp, ef: b.zf, lv: '' }; ITEMS.set('x' + i, it); return it; });

/* ---------- état persistant ---------- */
const KEY = 'hsk4_hanyu_zhilu_v1';
const DEFAULT = () => ({
  v: 1, created: TODAY(),
  set: { exam: isoDay(TODAY() + 152), newPerDay: 0, paper: true, sound: true, tts: true, rate: 0.9, voice: '', goal: 300, catchup: true, maxRev: 200 },
  xp: 0, gems: 0, streak: 0, best: 0, lastDay: null, freeze: 1,
  days: {}, cards: {}, known13: {}, badges: {}, records: {}, exams: {}, lastGrammarDay: null, totalCorrect: 0, totalAns: 0, sessions: 0,
});
let S;
function load() {
  try { S = Object.assign(DEFAULT(), JSON.parse(localStorage.getItem(KEY) || 'null') || {}); S.set = Object.assign(DEFAULT().set, S.set || {}); }
  catch (e) { S = DEFAULT(); }
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('⚠️ Sauvegarde impossible (stockage du navigateur indisponible). Exportez votre progression.'); } }
load();

/* ---------- SRS (type SM-2 simplifié) ---------- */
const card = id => S.cards[id];
function grade(id, q) { // q: 0 raté, 1 difficile, 2 bien, 3 facile
  const t = TODAY();
  let c = S.cards[id];
  if (!c) c = S.cards[id] = { ivl: 0, ease: 2.5, n: 0, l: 0, due: t, first: t };
  c.last = t;
  if (q === 0) { c.l++; c.ease = Math.max(1.3, c.ease - 0.2); c.ivl = 0; c.due = t; c.n = 0; }
  else {
    if (c.ivl === 0) c.ivl = q === 3 ? 3 : 1;
    else if (c.ivl < 3) c.ivl = q === 1 ? 2 : q === 3 ? 6 : 3;
    else c.ivl = Math.round(c.ivl * (q === 1 ? 1.2 : q === 3 ? c.ease * 1.3 : c.ease));
    c.ivl = Math.min(c.ivl, 180);
    if (q === 1) c.ease = Math.max(1.3, c.ease - 0.15);
    if (q === 3) c.ease = Math.min(3.2, c.ease + 0.1);
    c.n++; c.due = t + c.ivl;
  }
}
// erreur en mode entraînement sur un élément déjà appris : il revient plus tôt
function softMiss(id) { const c = S.cards[id]; if (!c) return; c.l++; c.ivl = Math.max(1, Math.round(c.ivl / 2)); c.due = Math.min(c.due, TODAY() + 1); }
function stage(id) { const c = S.cards[id]; if (!c) return 0; if (c.ivl >= 21) return 3; if (c.ivl >= 4) return 2; return 1; }
const STAGE_NAME = ['Nouveau', 'En cours', 'Solide', 'Maîtrisé'];
const isSeen = id => !!S.cards[id];
const dueList = () => { const t = TODAY(); return Object.keys(S.cards).filter(id => S.cards[id].due <= t && ITEMS.has(id)).sort((a, b) => S.cards[a].due - S.cards[b].due); };

/* ---------- plan ---------- */
function plan() {
  const t = TODAY(), exam = parseIso(S.set.exam);
  const target = exam - 28;           // tout le programme vu 4 semaines avant l'examen
  const daysLeft = Math.max(1, target - t);
  const unseenW = W4.filter(w => !isSeen('w' + w.no)).length;
  const unseenG = GR.filter(g => !isSeen('g' + g.n)).length;
  const unseenC = CH.filter(c => !isSeen('c' + c.ch)).length;
  const unseenH = S.set.paper ? HW.filter(c => !isSeen('h' + c.ch)).length : 0;
  const catch13 = S.set.catchup ? W13.filter(w => S.known13[w.no] === false && !isSeen('b' + w.no)).length : 0;
  const rate = n => n ? Math.max(1, Math.ceil(n / daysLeft)) : 0;
  const newW = S.set.newPerDay > 0 ? S.set.newPerDay : clamp(rate(unseenW), unseenW ? 8 : 0, 40);
  return { t, exam, target, daysLeft, examLeft: exam - t, unseenW, unseenG, unseenC, unseenH, catch13,
    newW: Math.min(newW, unseenW), newG: Math.min(unseenG, Math.max(1, Math.ceil(unseenG / Math.max(1, daysLeft) * 1.15))) * (unseenG ? 1 : 0),
    newC: Math.min(unseenC, rate(unseenC) + (unseenC ? 1 : 0)), newH: Math.min(unseenH, rate(unseenH)), new13: Math.min(catch13, 20) };
}

/* ---------- XP, séries, niveaux, badges ---------- */
const LEVELS = ['新手 Débutant', '学生 Élève', '学徒 Apprenti', '能手 Habile', '好手 Doué', '高手 Expert', '学者 Lettré', '专家 Spécialiste', '大师 Maître', '宗师 Grand maître', '汉语之星 Étoile du chinois'];
const levelOf = xp => { let l = 0; while (xp >= 250 * (l + 1) * (l + 2) / 2 * 2) l++; return l; };
const levelFloor = l => l === 0 ? 0 : 250 * l * (l + 1);
function dayRec() { const k = TODAY(); return S.days[k] || (S.days[k] = { xp: 0, ans: 0, ok: 0, nw: 0, ms: 0 }); }
function addXP(n) {
  const before = levelOf(S.xp);
  S.xp += n; dayRec().xp += n;
  touchStreak();
  const after = levelOf(S.xp);
  if (after > before) setTimeout(() => levelUp(after), 400);
}
function touchStreak() {
  const t = TODAY();
  if (S.lastDay === t) return;
  if (S.lastDay === t - 1) S.streak++;
  else if (S.lastDay !== null && S.lastDay < t - 1) {
    const gap = t - S.lastDay - 1;
    if (gap <= S.freeze) { S.freeze -= gap; S.streak++; toast(`🧊 ${gap} gel(s) de série utilisé(s) : votre série est sauvée !`); }
    else S.streak = 1;
  } else S.streak = 1;
  S.lastDay = t; S.best = Math.max(S.best, S.streak);
  if (S.streak > 0 && S.streak % 7 === 0) { S.freeze = Math.min(3, S.freeze + 1); S.gems += 20; }
}
function streakAlive() { return S.lastDay !== null && S.lastDay >= TODAY() - 1 - S.freeze; }
const countStage = (arr, pre, key, st) => arr.filter(x => stage(pre + x[key]) >= st).length;
const BADGES = [
  ['first', '🎯', 'Premier pas', () => S.sessions >= 1],
  ['w100', '🌱', '100 mots N4 vus', () => W4.filter(w => isSeen('w' + w.no)).length >= 100],
  ['w250', '🎋', '250 mots N4', () => W4.filter(w => isSeen('w' + w.no)).length >= 250],
  ['w500', '🏮', '500 mots N4', () => W4.filter(w => isSeen('w' + w.no)).length >= 500],
  ['w1019', '🐉', 'Tout le vocabulaire N4', () => W4.every(w => isSeen('w' + w.no))],
  ['m300', '💎', '300 mots maîtrisés', () => countStage(W4, 'w', 'no', 3) >= 300],
  ['g30', '📜', '30 points de grammaire', () => GR.filter(g => isSeen('g' + g.n)).length >= 30],
  ['g95', '🏯', 'Toute la grammaire N4', () => GR.every(g => isSeen('g' + g.n))],
  ['c441', '🖌️', '441 caractères N4', () => CH.every(c => isSeen('c' + c.ch))],
  ['s7', '🔥', 'Série de 7 jours', () => S.best >= 7],
  ['s30', '☄️', 'Série de 30 jours', () => S.best >= 30],
  ['s100', '🌋', 'Série de 100 jours', () => S.best >= 100],
  ['perfect', '✨', 'Séance parfaite', () => S.records.perfect >= 1],
  ['combo20', '⚡', 'Combo ×20', () => (S.records.combo || 0) >= 20],
  ['blitz25', '⏱️', 'Éclair : 25 bonnes réponses', () => (S.records.blitz || 0) >= 25],
  ['exam70', '🎓', 'Examen blanc ≥ 70 %', () => Object.values(S.exams).some(e => e.pct >= 70)],
  ['exam2', '🏆', 'Les 2 examens blancs', () => S.exams[1] && S.exams[2]],
  ['xp10k', '👑', '10 000 XP', () => S.xp >= 10000],
];
function checkBadges() {
  const got = [];
  BADGES.forEach(([id, ic, name, f]) => { if (!S.badges[id]) { try { if (f()) { S.badges[id] = TODAY(); got.push(ic + ' ' + name); S.gems += 10; } } catch (e) {} } });
  if (got.length) { save(); setTimeout(() => { toast('Nouveau badge : ' + got.join(' · ')); sfx('level'); confetti(); }, 700); }
}

/* ---------- son, vibrations, voix ---------- */
let AC;
function sfx(kind) {
  if (!S.set.sound) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    const notes = { ok: [[660, 0, .09], [990, .08, .14]], ko: [[220, 0, .18], [180, .12, .2]], combo: [[660, 0, .07], [880, .06, .07], [1175, .12, .12]],
      level: [[523, 0, .12], [659, .1, .12], [784, .2, .12], [1046, .3, .3]], tap: [[880, 0, .03]], done: [[784, 0, .1], [988, .1, .1], [1318, .2, .35]] }[kind] || [];
    const t0 = AC.currentTime;
    notes.forEach(([f, d, len]) => {
      const o = AC.createOscillator(), g = AC.createGain();
      o.type = kind === 'ko' ? 'sawtooth' : 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0 + d); g.gain.exponentialRampToValueAtTime(kind === 'ko' ? 0.06 : 0.18, t0 + d + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + len);
      o.connect(g).connect(AC.destination); o.start(t0 + d); o.stop(t0 + d + len + 0.02);
    });
  } catch (e) {}
  if (navigator.vibrate) { if (kind === 'ko') navigator.vibrate([30, 40, 30]); else if (kind === 'ok') navigator.vibrate(12); }
}
let VOICES = [];
function loadVoices() { if (!('speechSynthesis' in window)) return; VOICES = speechSynthesis.getVoices().filter(v => /^zh|cmn/i.test(v.lang)); }
if ('speechSynthesis' in window) { loadVoices(); speechSynthesis.onvoiceschanged = () => { const had = VOICES.length; loadVoices(); if (!had && VOICES.length && !$('#sess') && typeof render === 'function') render(); }; }
const ttsOK = () => S.set.tts && 'speechSynthesis' in window && VOICES.length > 0;
function chooseVoice(alt) {
  const pref = VOICES.filter(v => /CN|Hans|cmn/i.test(v.lang + v.name));
  const pool = pref.length ? pref : VOICES;
  let v = pool.find(v => v.name === S.set.voice) || pool[0];
  if (alt && pool.length > 1) v = pool.find(x => x !== v) || v;
  return v;
}
function speak(text, opts = {}) {
  return new Promise(res => {
    if (!('speechSynthesis' in window) || !S.set.tts) return res();
    try {
      if (!opts.queue) speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      const v = chooseVoice(opts.alt); if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'zh-CN';
      u.rate = (opts.rate || S.set.rate); u.pitch = opts.pitch || 1;
      u.onend = u.onerror = () => res();
      speechSynthesis.speak(u);
      setTimeout(res, 2000 + text.length * 450);
    } catch (e) { res(); }
  });
}
async function speakDialogue(text, then) {
  // découpe « 男：… 女：… 问：… » et alterne les voix
  speechSynthesis && speechSynthesis.cancel();
  const segs = text.split(/(?=男：|女：|问：)/).map(s => s.trim()).filter(Boolean);
  for (const s of segs) {
    const who = s.slice(0, 2), body = s.replace(/^(男|女|问)：/, '');
    const pitch = who === '男：' ? 0.75 : who === '女：' ? 1.25 : 1;
    await speak(body, { queue: true, pitch, alt: who === '男：' });
    await new Promise(r => setTimeout(r, 350));
  }
  then && then();
}
const sayBtn = (text, cls = '') => `<button class="say ${cls}" data-say="${esc(text)}" aria-label="Écouter">🔊</button>`;
document.addEventListener('click', e => { const b = e.target.closest('[data-say]'); if (b) { e.stopPropagation(); speak(b.dataset.say); } });

/* ---------- UI utilitaires ---------- */
function toast(msg, ms = 2600) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), ms); }
function modal(html, onclose) {
  const m = document.createElement('div'); m.className = 'modal'; m.innerHTML = `<div>${html}<button class="btn ghost full" style="margin-top:14px" data-close>Fermer</button></div>`;
  m.addEventListener('click', e => { if (e.target === m || e.target.closest('[data-close]')) { m.remove(); onclose && onclose(); } });
  document.body.appendChild(m); return m;
}
function confetti(n = 120) {
  const c = $('#fx'), x = c.getContext('2d'); c.width = innerWidth; c.height = innerHeight;
  const cols = ['#c8102e', '#f2b53a', '#16a085', '#2b8cc4', '#ffd77a', '#e23b4e'];
  const P = Array.from({ length: n }, () => ({ x: innerWidth / 2 + (Math.random() - .5) * 120, y: innerHeight * .35, vx: (Math.random() - .5) * 13, vy: -Math.random() * 14 - 4, r: Math.random() * 6 + 3, c: pick(cols), a: Math.random() * 6, va: (Math.random() - .5) * .3 }));
  let f = 0;
  (function loop() {
    x.clearRect(0, 0, c.width, c.height);
    P.forEach(p => { p.vy += .45; p.x += p.vx; p.y += p.vy; p.a += p.va; x.save(); x.translate(p.x, p.y); x.rotate(p.a); x.fillStyle = p.c; x.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); x.restore(); });
    if (f++ < 110) requestAnimationFrame(loop); else x.clearRect(0, 0, c.width, c.height);
  })();
}
function levelUp(l) {
  sfx('level'); confetti(180);
  const d = document.createElement('div'); d.className = 'levelup';
  d.innerHTML = `<div><div style="font-size:70px">🏮</div><h2 style="margin:6px 0">Niveau ${l + 1} !</h2><div class="zh" style="font-size:26px;font-weight:800;color:var(--red)">${LEVELS[Math.min(l, LEVELS.length - 1)]}</div><p class="muted">+25 💎 de récompense</p><button class="btn full">Continuer</button></div>`;
  S.gems += 25; save();
  d.onclick = () => d.remove(); document.body.appendChild(d);
}

/* ---------- générateurs d'exercices ---------- */
const TONES = { a: 'āáǎà', e: 'ēéěè', i: 'īíǐì', o: 'ōóǒò', u: 'ūúǔù', ü: 'ǖǘǚǜ' };
const TONE_OF = {}; Object.entries(TONES).forEach(([b, s]) => [...s].forEach((ch, i) => TONE_OF[ch] = [b, i]));
function toneVariants(p, k = 3) {
  const idx = [...p].map((ch, i) => TONE_OF[ch] ? i : -1).filter(i => i >= 0);
  const out = new Set(); let guard = 0;
  while (out.size < k && guard++ < 80 && idx.length) {
    const arr = [...p];
    const n = 1 + rnd(Math.min(2, idx.length));
    shuffle(idx).slice(0, n).forEach(i => { const [b, t] = TONE_OF[arr[i]]; let nt; do { nt = rnd(4); } while (nt === t); arr[i] = TONES[b][nt]; });
    const v = arr.join(''); if (v !== p) out.add(v);
  }
  return [...out];
}
const normPy = s => String(s || '').normalize('NFC').replace(/[üǖǘǚǜÜ]|u:|U:/g, 'v').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]/gi, '').toLowerCase();
const posKey = p => (p || '').replace(/[()]/g, '').split(/[,/ ]/)[0];
function distract(item, pool, n, keyf, extraFilter) {
  const k = keyf(item); const same = pool.filter(x => x !== item && keyf(x) !== k && (!extraFilter || extraFilter(x)));
  const pp = posKey(item.pos);
  const pri = shuffle(same.filter(x => posKey(x.pos) === pp));
  const rest = shuffle(same);
  const out = []; const seen = new Set([k]);
  for (const x of pri.concat(rest)) { const kk = keyf(x); if (!seen.has(kk)) { seen.add(kk); out.push(x); } if (out.length >= n) break; }
  return out;
}
function poolFor(item) { return item.t === 'b' ? W13 : item.t === 'x' ? XW : W4; }
const gloss1 = x => (x.fr || '').replace(/^\([^)]*\)\s*/, '').split(/[;,(]/)[0].trim().toLowerCase();
const safeFor = item => x => ![...x.w].some(ch => item.w.includes(ch)) && gloss1(x) !== gloss1(item);
// Renvoie un objet exercice {type, html, options[], answer, after}
function makeVocabQuiz(item, forced) {
  const st = isSeen(item.t + item.no) ? stage(item.t + item.no) : 0;
  const hasCloze = item.ez && item.ez.includes(item.w);
  let types = st <= 1 ? ['mean', 'mean', 'rev'] : st === 2 ? ['rev', 'tone', 'cloze', 'mean', 'listen'] : ['cloze', 'cloze', 'type', 'listen', 'tone', 'rev'];
  if (!hasCloze) types = types.filter(t => t !== 'cloze');
  if (!ttsOK()) types = types.filter(t => t !== 'listen');
  if (item.t === 'b') types = types.filter(t => t !== 'cloze');
  if (!toneVariants(item.p, 3).length) types = types.filter(t => t !== 'tone');
  const type = forced || pick(types.length ? types : ['mean']);
  const pool = poolFor(item);
  if (type === 'mean') {
    const ds = distract(item, pool, 3, x => x.fr, safeFor(item));
    return { type, label: 'Que signifie ce mot ?', prompt: `<div class="big zh">${esc(item.w)}</div>${sayBtn(item.w)}<div class="py">${S._showPy === false ? '' : esc(item.p)}</div>`,
      opts: shuffle([item, ...ds]).map(x => ({ html: esc(x.fr.replace(/^\([^)]*nouveaux? sens\)\s*/, '')), ok: x === item })), auto: item.w };
  }
  if (type === 'rev') {
    const ok3 = safeFor(item); const ds = distract(item, pool, 3, x => x.w, x => ok3(x) && (x.w.length === item.w.length || Math.random() < .3));
    return { type, label: 'Quel mot correspond ?', prompt: `<div class="fr">${esc(item.fr)}</div><div class="muted">${esc(item.pos)}</div>`,
      opts: shuffle([item, ...ds]).map(x => ({ html: esc(x.w), zh: true, ok: x === item, say: x.w })) };
  }
  if (type === 'tone') {
    const vs = toneVariants(item.p, 3);
    return { type, label: 'Choisissez le bon pinyin (tons !)', prompt: `<div class="big zh">${esc(item.w)}</div><div class="muted">${esc(item.fr)}</div>`,
      opts: shuffle([item.p, ...vs]).map(x => ({ html: `<span style="font-size:22px">${esc(x)}</span>`, ok: x === item.p })), center: true };
  }
  if (type === 'listen') {
    const ds = distract(item, pool, 3, x => x.w, safeFor(item));
    return { type, label: 'Écoutez et choisissez', prompt: `${sayBtn(item.w, 'lg')}<div class="muted" style="margin-top:8px">Touchez pour réécouter</div>`,
      opts: shuffle([item, ...ds]).map(x => ({ html: esc(x.w), zh: true, ok: x === item })), auto: item.w };
  }
  if (type === 'cloze') {
    const ok4 = safeFor(item); const ds = distract(item, W4, 3, x => x.w, x => ok4(x) && !item.ez.includes(x.w) && Math.abs(x.w.length - item.w.length) <= 1);
    const sent = esc(item.ez).replace(esc(item.w), '<span class="blank">？</span>');
    return { type, label: 'Complétez la phrase', prompt: `<div class="sent zh">${sent}</div><div class="muted" style="margin-top:6px">${esc(item.ef)}</div>`,
      opts: shuffle([item, ...ds]).map(x => ({ html: esc(x.w), zh: true, ok: x === item })), two: true, after: item.ez };
  }
  if (type === 'type') {
    return { type, label: 'Écrivez le pinyin (tons facultatifs)', prompt: `<div class="big zh">${esc(item.w)}</div><div class="muted">${esc(item.fr)}</div>`, input: true,
      check: v => normPy(v) === normPy(item.p) };
  }
}
// grammaire
const GKW = new Map();
GR.forEach(g => {
  const toks = g.c.replace(/[A-ZＸＡＢ]/g, '|').split(/[、，,；;／/|（）()……\s+]+|……|…/).map(s => s.replace(/[^\u4e00-\u9fff]/g, '')).filter(s => s.length >= 1 && s.length <= 4);
  GKW.set(g.n, [...new Set(toks)].sort((a, b) => b.length - a.length));
});
const GENERIC = new Set('一是的了也都不有没你我他说来去个吧呢吗着得在和要会能'.split(''));
GKW.forEach((v, k) => GKW.set(k, v.filter(t => !GENERIC.has(t))));
const ALLKW = [...new Set([].concat(...[...GKW.values()]))].filter(k => k.length <= 3);
function makeGrammarQuiz(g) {
  const kinds = [];
  const exs = g.x.map((x, i) => ({ x, i }));
  const withKw = exs.map(e => ({ ...e, kw: (GKW.get(g.n) || []).find(k => e.x.includes(k)) })).filter(e => e.kw);
  if (withKw.length) kinds.push('cloze', 'cloze');
  kinds.push('trans', 'which');
  const kind = pick(kinds);
  if (kind === 'cloze') {
    const e = pick(withKw);
    const own = new Set(GKW.get(g.n) || []);
    const near = new Set([].concat(...GR.filter(o => (GKW.get(o.n) || []).includes(e.kw)).map(o => GKW.get(o.n) || [])));
    const ds = shuffle(ALLKW.filter(k => k !== e.kw && !own.has(k) && !near.has(k) && !e.x.includes(k) && !k.includes(e.kw) && !e.kw.includes(k) && Math.abs(k.length - e.kw.length) <= 1)).slice(0, 3);
    const sent = esc(e.x).replace(esc(e.kw), '<span class="blank">？</span>');
    return { type: 'gcloze', label: `Grammaire · ${esc(g.ti)}`, prompt: `<div class="sent zh">${sent}</div>`, opts: shuffle([e.kw, ...ds]).map(k => ({ html: esc(k), zh: true, ok: k === e.kw })), two: true, after: e.x };
  }
  if (kind === 'trans') {
    const ds = shuffle(GR.filter(o => o !== g)).slice(0, 3);
    return { type: 'gtrans', label: 'Que veut dire cette phrase ?', prompt: `<div class="sent zh">${esc(g.x[0])}</div>${sayBtn(g.x[0])}`, opts: shuffle([g, ...ds]).map(o => ({ html: esc(o.tr), ok: o === g })), after: g.x[0] };
  }
  const e = pick(exs);
  const mine = GKW.get(g.n) || [];
  const distinct = o => o !== g && !(GKW.get(o.n) || []).some(k => mine.includes(k) || e.x.includes(k));
  const same = GR.filter(o => distinct(o) && o.cat === g.cat); const ds = shuffle(same.length >= 3 ? same : GR.filter(distinct)).slice(0, 3);
  return { type: 'gwhich', label: 'Quelle structure est utilisée ?', prompt: `<div class="sent zh">${esc(e.x)}</div>${sayBtn(e.x)}`, opts: shuffle([g, ...ds]).map(o => ({ html: `<span class="zh">${esc(o.c)}</span><br><span class="muted">${esc(o.ti)}</span>`, ok: o === g })), after: e.x };
}
// caractères
function charHint(it) {
  const w = it.words.find(x => x[0].length > 1) || it.words[0];
  return w ? { w: w[0], masked: w[0].replace(it.ch, '□'), p: w[1], fr: w[2] } : null;
}
function makeCharQuiz(it) {
  const h = charHint(it);
  const pool = it.t === 'c' ? CH : HW;
  if (Math.random() < .5 || !h) {
    const bad = new Set([it.p, ...(it.alts || [])]);
    const cand = [...toneVariants(it.p, 2).filter(v => !bad.has(v)).slice(0, 1), ...shuffle(pool.map(o => o.p))];
    const opts0 = [it.p]; for (const p of cand) { if (opts0.length >= 4) break; if (!bad.has(p) && !opts0.includes(p)) opts0.push(p); }
    const opts = shuffle(opts0);
    return { type: 'cpy', label: 'Comment se lit ce caractère ?', prompt: `<div class="big zh" style="font-size:96px">${esc(it.ch)}</div>`, opts: opts.map(p => ({ html: `<span style="font-size:22px">${esc(p)}</span>`, ok: p === it.p })), center: true, two: true, after: it.ch };
  }
  const ds = shuffle(pool.filter(o => o.ch !== it.ch && !h.w.includes(o.ch) && !ALLW.some(x => x.w === h.w.replace(it.ch, o.ch)))).slice(0, 3);
  return { type: 'cword', label: 'Quel caractère manque ?', prompt: `<div class="mid zh">${esc(h.masked)}</div><div class="py">${esc(h.p)}</div><div class="muted">${esc(h.fr)}</div>`, opts: shuffle([it, ...ds]).map(o => ({ html: esc(o.ch), zh: true, ok: o === it })), two: true, after: h.w };
}

/* ---------- fiches de leçon (introduction des nouveautés) ---------- */
function lessonHTML_v1(it) {
  if (isW(it)) {
    return `<div class="lesson"><div class="qlabel">Nouveau mot ${it.t === 'w' ? '· HSK 4 n° ' + it.no : it.t === 'x' ? '· bonus perso (hors programme)' : '· niveau ' + it.lvl}</div>
      <div class="word zh">${esc(it.w)}</div><div style="text-align:center">${sayBtn(it.w)}<span class="py">${esc(it.p)}</span></div>
      <div style="text-align:center;margin:8px 0"><span class="tag">${esc(it.pos)}</span>${it.lv ? `<span class="tag g">${esc(it.lv)}</span>` : ''}</div>
      <div class="fr" style="text-align:center">${esc(it.fr)}</div>
      ${it.ez ? `<div class="ex"><div class="zh">${esc(it.ez)} ${sayBtn(it.ez)}</div><div class="p">${esc(it.ep)}</div><div class="t">${esc(it.ef)}</div></div>` : ''}
      ${charsOf(it.w)}</div>`;
  }
  if (it.t === 'g') {
    return `<div class="lesson"><div class="qlabel">Grammaire · point ${it.n} · ${esc(it.cat)}</div>
      <h2 style="margin:4px 0">${esc(it.ti)}</h2><div class="mid zh" style="color:var(--red);font-size:26px">${esc(it.c)}</div>
      <p>${esc(it.e)}</p>
      ${it.x.map((x, i) => `<div class="ex"><div class="zh">${esc(x)} ${sayBtn(x)}</div><div class="p">${esc(it.xp[i])}</div>${i === 0 ? `<div class="t">${esc(it.tr)}</div>` : ''}</div>`).join('')}
      <p class="muted">💡 Inventez une phrase sur votre propre vie avec cette structure, à voix haute.</p></div>`;
  }
  const h = it.words;
  return `<div class="lesson"><div class="qlabel">${it.t === 'h' ? 'Caractère à savoir écrire' : 'Caractère à reconnaître'}</div>
    <div class="word zh" style="font-size:110px">${esc(it.ch)}</div><div style="text-align:center">${sayBtn(it.ch)}<span class="py">${esc(it.p)}</span></div>
    ${h.map(w => `<div class="ex"><span class="zh" style="font-size:22px">${esc(w[0])}</span> <span class="p">${esc(w[1])}</span> ${sayBtn(w[0])}<div class="t">${esc(w[2])}</div></div>`).join('')}
    ${it.t === 'h' ? '<p class="muted">✍️ Tracez-le 3 fois avec le doigt dans le cadre ci-dessous, en disant le pinyin. Vérifiez l\'ordre des traits dans Pleco si besoin.</p>' + padHTML(true, it.ch) : ''}</div>`;
}
function charsOf(w) {
  const cs = [...new Set([...w])].map(c => ITEMS.get('c' + c) || ITEMS.get('h' + c)).filter(Boolean);
  if (!cs.length || w.length < 2) return '';
  return `<div class="muted small" style="margin-top:6px">Caractères : ${cs.map(c => `<b class="zh">${esc(c.ch)}</b> ${esc(c.p)}`).join(' · ')}</div>`;
}
function padHTML(ghost, ch) { return `<div class="pad">${ghost ? `<div class="ghost zh">${esc(ch)}</div>` : ''}<canvas></canvas></div><div style="text-align:center"><button class="btn ghost" data-clear>Effacer</button></div>`; }
function bindPad(root) {
  const cv = $('.pad canvas', root); if (!cv) return;
  const r = cv.getBoundingClientRect(); const dpr = devicePixelRatio || 1; cv.width = r.width * dpr; cv.height = r.height * dpr;
  const x = cv.getContext('2d'); x.scale(dpr, dpr); x.lineWidth = Math.max(6, r.width / 32); x.lineCap = x.lineJoin = 'round';
  x.strokeStyle = getComputedStyle(document.body).color;
  let down = false;
  const pt = e => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  cv.onpointerdown = e => { down = true; cv.setPointerCapture(e.pointerId); x.beginPath(); x.moveTo(...pt(e)); };
  cv.onpointermove = e => { if (!down) return; x.lineTo(...pt(e)); x.stroke(); };
  cv.onpointerup = cv.onpointercancel = () => down = false;
  const cl = $('[data-clear]', root); if (cl) cl.onclick = () => x.clearRect(0, 0, cv.width, cv.height);
}

/* =========================================================
   MOTEUR DE SÉANCE
   ========================================================= */
let SESSION = null;
function startSession(kind, opts = {}) {
  const q = [];
  const P = plan();
  if (kind === 'daily') {
    const due = dueList().slice(0, S.set.maxRev);
    const newW = W4.filter(w => !isSeen('w' + w.no)).slice(0, P.newW);
    const new13 = S.set.catchup ? W13.filter(w => S.known13[w.no] === false && !isSeen('b' + w.no)).slice(0, P.new13) : [];
    const newG = S.lastGrammarDay === TODAY() ? [] : GR.filter(g => !isSeen('g' + g.n)).slice(0, P.newG);
    const newC = CH.filter(c => !isSeen('c' + c.ch)).slice(0, P.newC);
    const newH = S.set.paper ? HW.filter(c => !isSeen('h' + c.ch)).slice(0, P.newH) : [];
    const news = [...new13, ...newW, ...newG, ...newC, ...newH].map(it => idOf(it));
    // révisions en premier (mélangées par lots), puis nouveautés intercalées
    const rev = shuffle(due).map(id => ({ id, k: 'quiz' }));
    news.forEach(id => { q.push({ id, k: 'intro' }); });
    // intercaler : 1 nouveauté puis 3 révisions
    const out = []; let ri = 0;
    q.forEach(n => { for (let j = 0; j < 3 && ri < rev.length; j++) out.push(rev[ri++]); out.push(n); });
    while (ri < rev.length) out.push(rev[ri++]);
    SESSION = newSession('Séance du jour', out, { daily: true, newG: newG.length });
  } else if (kind === 'custom') {
    SESSION = newSession(opts.title, opts.queue, opts);
  }
  if (!SESSION.queue.length) { toast('🎉 Rien à réviser pour le moment : tout est à jour !'); SESSION = null; return; }
  renderSession();
}
function idOf(it) { return isW(it) ? it.t + it.no : it.t === 'g' ? 'g' + it.n : it.t + it.ch; }
function newSession(title, queue, opts) {
  return { title, queue, i: 0, total: queue.length, ok: 0, ko: 0, combo: 0, maxCombo: 0, xp: 0, t0: Date.now(), introduced: 0, opts, pending: new Map(), mistakes: [] };
}
function itemQuiz(it) {
  if (isW(it)) return makeVocabQuiz(it);
  if (it.t === 'g') return makeGrammarQuiz(it);
  if (it.t === 'h' && Math.random() < .65) return { type: 'write', label: 'Écrivez le caractère', it };
  return makeCharQuiz(it);
}
function renderSession() {
  const s = SESSION; if (!s) return;
  let el = $('#sess');
  if (!el) { el = document.createElement('div'); el.id = 'sess'; el.className = 'sess'; document.body.appendChild(el); }
  if (s.i >= s.queue.length) return finishSession();
  const step = s.queue[s.i]; const it = ITEMS.get(step.id);
  const pct = Math.round(100 * s.i / s.queue.length);
  el.innerHTML = `<div class="sesstop"><button class="x" data-quit>✕</button><div class="bar gold"><i style="width:${pct}%"></i></div><div class="combo">${s.combo >= 3 ? '🔥×' + s.combo : ''}</div></div>
    <div class="stage" id="stage"></div><div class="feedback" id="fb"></div>`;
  $('[data-quit]', el).onclick = () => { if (confirm('Quitter la séance ? Les réponses déjà données sont enregistrées.')) { speechSynthesis && speechSynthesis.cancel(); el.remove(); SESSION = null; save(); render(); } };
  const st = $('#stage', el);
  if (step.k === 'intro') {
    st.innerHTML = lessonHTML(it) + `<div class="continue"><button class="btn full jade" id="cont">J'ai compris → je m'entraîne</button></div>`;
    bindPad(st);
    if (isW(it)) setTimeout(() => speak(it.w), 250);
    $('#cont').onclick = () => {
      sfx('tap'); s.introduced++; if (it.t === 'w') dayRec().nw++;
      // planifier le quiz de la nouveauté plus loin dans la séance
      const at = Math.min(s.queue.length, s.i + 3 + rnd(3));
      s.queue.splice(at, 0, { id: step.id, k: 'quiz', fresh: true });
      if (it.t === 'g') S.lastGrammarDay = TODAY();
      s.i++; renderSession();
    };
    return;
  }
  const ex = itemQuiz(it);
  if (ex.type === 'write') return renderWrite(st, it, step);
  renderQuiz(st, ex, (ok, q) => answer(step, it, ok, q, ex));
}
function renderQuiz(st, ex, done) {
  st.innerHTML = `<div class="qlabel">${ex.label}</div><div class="prompt">${ex.prompt}</div>` +
    (ex.input ? `<input type="text" id="tin" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="ex. anzhao ou ànzhào"><div class="continue"><button class="btn full" id="tok">Vérifier</button></div>`
      : `<div class="opts ${ex.two ? 'two' : ''}">${ex.opts.map((o, i) => `<button class="opt ${o.zh ? 'zh' : ''}" data-i="${i}" ${ex.center ? 'style="text-align:center"' : ''}>${o.zh ? '' : `<span class="k">${i + 1}</span>`}${o.html}</button>`).join('')}</div>`);
  if (ex.auto) setTimeout(() => speak(ex.auto), 200);
  if (ex.input) {
    const inp = $('#tin'); setTimeout(() => inp.focus(), 50);
    const go = () => { const ok = ex.check(inp.value); inp.disabled = true; done(ok, ok ? 2 : 0); };
    $('#tok').onclick = go; inp.onkeydown = e => { if (e.key === 'Enter') go(); };
    return;
  }
  let answered = false;
  $$('.opt', st).forEach(b => b.onclick = () => {
    if (answered) return; answered = true;
    const o = ex.opts[+b.dataset.i];
    $$('.opt', st).forEach((bb, j) => { if (ex.opts[j].ok) bb.classList.add('ok'); });
    if (!o.ok) { b.classList.add('ko'); b.classList.add('shake'); }
    done(o.ok, o.ok ? 2 : 0);
  });
  st._keys = e => { const n = +e.key; if (n >= 1 && n <= ex.opts.length) { const b = $$('.opt', st)[n - 1]; b && b.click(); } };
}
document.addEventListener('keydown', e => { const st = $('#stage'); if (st && st._keys && !$('.feedback.show')) st._keys(e); else if (e.key === 'Enter') { const b = $('.feedback.show .btn'); if (b) b.click(); } });
function renderWrite(st, it, step) {
  const h = charHint(it);
  st.innerHTML = `<div class="qlabel">Écrivez le caractère de mémoire</div><div class="prompt">${h ? `<div class="mid zh">${esc(h.masked)}</div><div class="py">${esc(h.p)}</div><div class="muted">${esc(h.fr)}</div>` : ''}<div class="muted">Caractère : <b>${esc(it.p)}</b></div></div>${padHTML(false)}
    <div class="continue"><button class="btn full" id="reveal">Comparer avec le modèle</button></div>`;
  bindPad(st);
  $('#reveal').onclick = () => {
    const pad = $('.pad', st); const g = document.createElement('div'); g.className = 'ghost zh'; g.textContent = it.ch; pad.prepend(g);
    $('.continue', st).innerHTML = `<div class="row"><button class="btn ghost grow" id="wko">✗ Raté</button><button class="btn jade grow" id="wok">✓ Correct</button></div>`;
    $('#wko').onclick = () => answer(step, it, false, 0, { after: it.ch });
    $('#wok').onclick = () => answer(step, it, true, 2, { after: it.ch });
  };
}
function answer(step, it, ok, q, ex) {
  const s = SESSION; const id = step.id; const dr = dayRec();
  dr.ans++; S.totalAns++;
  const cc = S.cards[id];
  const counts = !!(step.fresh || s.opts.daily || (cc && cc.due <= TODAY()));   // entraînement libre : pas de création de carte
  if (ok) {
    s.ok++; s.combo++; dr.ok++; S.totalCorrect++;
    s.maxCombo = Math.max(s.maxCombo, s.combo); S.records.combo = Math.max(S.records.combo || 0, s.combo);
    const mult = s.combo >= 10 ? 2 : s.combo >= 5 ? 1.5 : 1;
    const gain = Math.round((step.fresh ? 12 : 10) * mult); s.xp += gain; addXP(gain);
    sfx(s.combo === 5 || s.combo === 10 || s.combo === 20 ? 'combo' : 'ok');
    // une nouveauté ratée une fois ne passe pas directement en « facile »
    const wasMissed = s.pending.get(id);
    if (counts) {
      if (step.fresh && !wasMissed) grade(id, 2);
      else if (wasMissed) grade(id, 1);
      else grade(id, q);
    }
    s.pending.delete(id);
  } else {
    s.ko++; s.combo = 0; sfx('ko');
    if (!s.pending.get(id)) {
      s.mistakes.push(id);
      if (counts) grade(id, 0); else softMiss(id);
    }
    s.pending.set(id, true);
    // re-présenter plus tard dans la séance
    s.queue.splice(Math.min(s.queue.length, s.i + 4 + rnd(4)), 0, { id, k: 'quiz', fresh: step.fresh });
  }
  save();
  const fb = $('#fb');
  const det = detailOf(it, ex);
  fb.className = 'feedback ' + (ok ? 'good' : 'bad');
  fb.innerHTML = `<h3>${ok ? pick(['Excellent !', 'Bravo !', '太好了！', 'Parfait !', '对了！', 'Très bien !']) + (s.combo >= 5 ? ` · combo ×${s.combo}` : '') : pick(['Pas tout à fait…', 'Presque !', 'On le revoit bientôt'])}</h3><div class="det">${det}</div><button class="btn">Continuer</button>`;
  requestAnimationFrame(() => fb.classList.add('show'));
  if (ex && ex.after) speak(ex.after);
  $('.btn', fb).onclick = () => { s.i++; renderSession(); };
}
function detailOf(it, ex) {
  if (isW(it)) return `<span class="zh" style="font-size:22px;font-weight:700">${esc(it.w)}</span> <b>${esc(it.p)}</b> — ${esc(it.fr)}${ex && ex.type === 'cloze' ? `<div class="small">${esc(it.ez)}</div>` : ''}`;
  if (it.t === 'g') return `<b class="zh">${esc(it.c)}</b> — ${esc(it.ti)}${ex && ex.after ? `<div class="zh small">${esc(ex.after)}</div>` : ''}`;
  return `<span class="zh" style="font-size:26px;font-weight:700">${esc(it.ch)}</span> <b>${esc(it.p)}</b> ${it.words[0] ? '· ' + esc(it.words[0][0]) + ' ' + esc(it.words[0][2]) : ''}`;
}
function finishSession() {
  const s = SESSION; SESSION = null;
  const el = $('#sess'); const mins = Math.max(1, Math.round((Date.now() - s.t0) / 60000));
  dayRec().ms += mins;
  const acc = s.ok + s.ko ? Math.round(100 * s.ok / (s.ok + s.ko)) : 100;
  let bonus = 0;
  if (s.opts.daily) { bonus += 30; S.sessions++; }
  if (s.ko === 0 && s.ok >= 10) { bonus += 50; S.records.perfect = (S.records.perfect || 0) + 1; }
  if (s.opts.onFinish) s.opts.onFinish(s);
  if (bonus) addXP(bonus);
  const gems = Math.floor(s.xp / 100) + (s.ko === 0 && s.ok >= 10 ? 5 : 0); S.gems += gems;
  save(); checkBadges();
  sfx('done'); confetti();
  const medal = acc >= 95 ? '🏆' : acc >= 80 ? '🥇' : acc >= 60 ? '🥈' : '🥉';
  el.innerHTML = `<div class="stage summary"><div class="medal">${medal}</div><h2>${esc(s.title)} terminée !</h2>
    <p class="muted">${s.ko === 0 && s.ok >= 10 ? '✨ Séance parfaite : +50 XP bonus !' : pick(['Chaque séance vous rapproche du HSK 4.', '加油！Continuez demain pour garder votre série.', 'Votre cerveau consolide pendant la nuit : revenez demain !'])}</p>
    <div class="kpis"><div><b>+${s.xp + bonus}</b>XP</div><div><b>${acc}%</b>précision</div><div><b>🔥${S.streak}</b>série</div><div><b>${s.introduced}</b>nouveautés</div><div><b>×${s.maxCombo}</b>meilleur combo</div><div><b>+${gems}</b>💎</div></div>
    ${s.mistakes.length ? `<div class="card" style="text-align:left"><b>À retenir (erreurs du jour)</b>${s.mistakes.slice(0, 12).map(id => { const it = ITEMS.get(id); return `<div class="li">${it.w ? `<span class="w zh">${esc(it.w)}</span><div class="m"><div><b>${esc(it.p)}</b></div><div class="muted">${esc(it.fr)}</div></div>${sayBtn(it.w)}` : it.ch ? `<span class="w zh">${esc(it.ch)}</span><div class="m">${esc(it.p)}</div>` : `<div class="m"><b class="zh">${esc(it.c)}</b><div class="muted">${esc(it.ti)}</div></div>`}</div>`; }).join('')}</div>` : ''}
    <button class="bigbtn" id="fin">Continuer</button></div>`;
  $('#fin').onclick = () => { el.remove(); render(); };
}

/* =========================================================
   MODES ARCADE
   ========================================================= */
const seenWords = () => W4.filter(w => isSeen('w' + w.no)).concat(W13.filter(w => isSeen('b' + w.no) || S.known13[w.no] === true));
function arcade(kind) {
  const sw = seenWords();
  const base = sw.length >= 20 ? sw : W4.slice(0, Math.max(40, sw.length)).concat(W13.slice(0, 300));
  if (kind === 'blitz') return blitz(base);
  if (kind === 'weak') {
    const ids = Object.keys(S.cards).filter(id => ITEMS.has(id)).sort((a, b) => (S.cards[b].l - S.cards[a].l) || (S.cards[a].ease - S.cards[b].ease)).slice(0, 20);
    if (!ids.length) return toast('Pas encore de points faibles : faites d\'abord une séance du jour.');
    return startSession('custom', { title: 'Points faibles', queue: shuffle(ids).map(id => ({ id, k: 'quiz' })) });
  }
  if (kind === 'tones') {
    const items = shuffle(base.filter(w => toneVariants(w.p, 3).length)).slice(0, 15);
    return customForced('Maître des tons', items, 'tone');
  }
  if (kind === 'listen') {
    if (!ttsOK()) return toast('🔇 Aucune voix chinoise détectée sur cet appareil (voir Profil > Voix).');
    return customForced('Oreille d\'or', shuffle(base).slice(0, 15), 'listen');
  }
  if (kind === 'cloze') return customForced('Phrases à trous', shuffle(base.filter(w => w.ez && w.ez.includes(w.w))).slice(0, 15), 'cloze');
  if (kind === 'read1') return read1Drill(base);
  if (kind === 'grammar') {
    const gs = GR.filter(g => isSeen('g' + g.n)); const pool = gs.length >= 4 ? gs : GR.slice(0, 8);
    return startSession('custom', { title: 'Défi grammaire', queue: shuffle(pool).slice(0, 12).map(g => ({ id: 'g' + g.n, k: 'quiz' })) });
  }
  if (kind === 'write') {
    if (!S.set.paper) toast('Astuce : l\'écriture n\'est indispensable que pour l\'examen papier.');
    const hs = HW.filter(h => isSeen('h' + h.ch)); const pool = hs.length >= 5 ? hs : HW.slice(0, 20);
    return startSession('custom', { title: 'Pinceau', queue: shuffle(pool).slice(0, 10).map(h => ({ id: 'h' + h.ch, k: 'quiz', forceWrite: true })) });
  }
  if (kind === 'triage') return triage13();
}
function customForced(title, items, type) {
  if (!items.length) return toast('Pas assez de mots vus pour ce mode.');
  const q = items.map(it => ({ id: idOf(it), k: 'quiz', force: type }));
  SESSION = newSession(title, q, {}); SESSION.force = type; renderSession();
}
const _iq = itemQuiz;
itemQuiz = function (it) { // eslint-disable-line no-func-assign
  const s = SESSION; const step = s && s.queue[s.i];
  if (step && step.force && isW(it)) return makeVocabQuiz(it, step.force) || _iq(it);
  if (step && step.forceWrite) return { type: 'write', label: 'Écrivez le caractère', it };
  return _iq(it);
};
function blitz(base) {
  const el = document.createElement('div'); el.className = 'sess'; el.id = 'sess'; document.body.appendChild(el);
  let score = 0, left = 60, combo = 0, alive = true;
  const end = () => {
    alive = false; clearInterval(tm);
    const rec = S.records.blitz || 0; const nr = score > rec; if (nr) S.records.blitz = score;
    addXP(score * 3); save(); checkBadges(); sfx('done'); if (nr) confetti();
    el.innerHTML = `<div class="stage summary"><div class="medal">⏱️</div><h2>${score} bonnes réponses</h2><p class="muted">${nr ? '🎉 Nouveau record !' : 'Record : ' + rec}</p><p>+${score * 3} XP</p><button class="bigbtn" id="fin">Terminer</button><button class="btn ghost full" style="margin-top:10px" id="again">Rejouer</button></div>`;
    $('#fin').onclick = () => { el.remove(); render(); }; $('#again').onclick = () => { el.remove(); blitz(base); };
  };
  const next = () => {
    if (!alive) return;
    const it = pick(base); const ex = makeVocabQuiz(it, Math.random() < .6 ? 'mean' : 'rev');
    el.innerHTML = `<div class="sesstop"><button class="x" id="bq">✕</button><div class="grow"><div class="bar red"><i style="width:${left / 60 * 100}%" id="tb"></i></div></div><div class="combo">${score} ✓</div></div><div class="stage" id="stage"></div>`;
    $('#bq').onclick = () => { alive = false; clearInterval(tm); el.remove(); render(); };
    ex.auto = null;
    renderQuiz($('#stage'), ex, ok => {
      if (ok) { score++; combo++; sfx('ok'); if (combo % 5 === 0) { left = Math.min(60, left + 3); toast('+3 s bonus'); } } else { combo = 0; left = Math.max(0, left - 3); sfx('ko'); }
      setTimeout(next, ok ? 250 : 900);
    });
  };
  const tm = setInterval(() => { left--; const tb = $('#tb'); if (tb) tb.style.width = (left / 60 * 100) + '%'; if (left <= 0) end(); }, 1000);
  next();
}
function read1Drill(base) {
  let pool = shuffle(base.filter(w => w.ez && w.ez.includes(w.w) && !w.lv));
  if (pool.length < 5) pool = shuffle(W4.filter(w => w.no > 1000 && w.ez.includes(w.w))).slice(0, 40);
  if (pool.length < 5) return toast('Apprenez au moins 5 mots N4 pour ce mode.');
  const items = []; const used = new Set();
  for (const w of pool) { if ([...used].some(u => w.ez.includes(u) || u.includes(w.w))) continue; used.add(w.w); items.push(w); if (items.length === 5) break; }
  const letters = 'ABCDE'; const bank = shuffle(items);
  const el = document.createElement('div'); el.className = 'sess'; el.id = 'sess'; document.body.appendChild(el);
  const ans = {};
  const draw = (checked) => {
    el.innerHTML = `<div class="sesstop"><button class="x" id="rq">✕</button><div class="grow"><b>Épreuve type 阅读 · 1ʳᵉ partie</b></div></div><div class="stage">
      <p class="muted">Comme à l'examen : choisissez le mot qui convient pour chaque phrase. Chaque mot ne sert qu'une fois.</p>
      <div class="wbank">${bank.map((w, i) => `<span class="zh"><b>${letters[i]}</b> ${esc(w.w)}</span>`).join('')}</div>
      ${items.map((w, qi) => `<div class="card"><div class="zh" style="font-size:20px">${qi + 1}. ${esc(w.ez).replace(esc(w.w), `<span class="blankchip">${ans[qi] != null ? esc(bank[ans[qi]].w) : '（　）'}</span>`)}</div>
        <div class="row wrap" style="margin-top:8px">${bank.map((b, bi) => `<button class="opt zh" style="padding:6px 12px;font-size:16px" data-q="${qi}" data-b="${bi}" ${checked ? 'disabled' : ''}>${letters[bi]}</button>`).join('')}</div>
        ${checked ? `<div class="small" style="margin-top:6px">${bank[ans[qi]] === w ? '✅' : '❌'} Réponse : <b>${letters[bank.indexOf(w)]} ${esc(w.w)}</b> (${esc(w.p)}) — ${esc(w.ef)}</div>` : ''}</div>`).join('')}
      <div style="height:80px"></div></div><div class="continue"><button class="btn full" id="rc">${checked ? 'Terminer' : 'Corriger'}</button></div>`;
    $('#rq').onclick = () => { el.remove(); render(); };
    $$('[data-q]', el).forEach(b => b.onclick = () => { ans[+b.dataset.q] = +b.dataset.b; sfx('tap'); draw(false); });
    $('#rc').onclick = () => {
      if (checked) { el.remove(); render(); return; }
      if (Object.keys(ans).length < 5) return toast('Répondez aux 5 phrases.');
      let sc = 0; items.forEach((w, qi) => { const ok = bank[ans[qi]] === w; if (ok) sc++; const id = idOf(w), c = S.cards[id]; if (c && c.due <= TODAY()) grade(id, ok ? 2 : 0); else if (!ok) softMiss(id); });
      addXP(sc * 12); dayRec().ans += 5; dayRec().ok += sc; save(); sfx(sc >= 4 ? 'done' : 'ko'); if (sc === 5) confetti();
      toast(`${sc}/5 · +${sc * 12} XP`); draw(true);
    };
  };
  draw(false);
}
function triage13() {
  const todo = W13.filter(w => S.known13[w.no] === undefined);
  if (!todo.length) return toast('Triage terminé ! Les mots « à apprendre » arrivent dans vos séances.');
  const el = document.createElement('div'); el.className = 'sess'; el.id = 'sess'; document.body.appendChild(el);
  let i = 0; let reveal = false;
  const draw = () => {
    if (i >= todo.length) { el.remove(); render(); return; }
    const w = todo[i];
    const done = W13.length - todo.length + i;
    el.innerHTML = `<div class="sesstop"><button class="x" id="tq">✕</button><div class="bar"><i style="width:${done / W13.length * 100}%"></i></div><div class="combo">${done}/1000</div></div>
      <div class="stage"><div class="qlabel">Rattrapage niveaux 1–3 · connaissez-vous ce mot ?</div>
      <div class="prompt"><div class="big zh">${esc(w.w)}</div>${reveal ? `<div class="py">${esc(w.p)}</div><div class="fr">${esc(w.fr)}</div><div class="muted">niveau ${w.lvl}</div>` : '<div class="muted">Dites le sens à voix haute, puis révélez.</div>'}</div></div>
      <div class="continue">${reveal ? `<div class="row"><button class="btn ghost grow" id="no">✗ À apprendre</button><button class="btn jade grow" id="yes">✓ Je le connais</button></div>` : `<button class="btn full" id="rv">Révéler</button>`}</div>`;
    $('#tq').onclick = () => { save(); el.remove(); render(); };
    if (!reveal) $('#rv').onclick = () => { reveal = true; speak(w.w); draw(); };
    else {
      $('#yes').onclick = () => { S.known13[w.no] = true; addXP(1); i++; reveal = false; sfx('tap'); if (i % 20 === 0) save(); draw(); };
      $('#no').onclick = () => { S.known13[w.no] = false; addXP(1); i++; reveal = false; if (i % 20 === 0) save(); draw(); };
    }
  };
  draw();
}

/* =========================================================
   EXAMENS BLANCS
   ========================================================= */
function examMenu() {
  return D.EX.map((E, k) => {
    const r = S.exams[k + 1];
    return `<div class="card"><div class="row"><div class="grow"><b>Examen blanc n° ${k + 1}</b><div class="muted small">70 questions · ≈ 85 min · 听力 32 · 阅读 32 · 写作 6</div>
      ${r ? `<div class="small" style="margin-top:4px">Meilleur score : <b>${r.pct}%</b> (听力 ${r.L}/32 · 阅读 ${r.R}/32${r.W != null ? ' · 写作 ' + r.W + '/20' : ''}) · ${fmtDay(r.day)}</div>` : ''}</div><div style="font-size:34px">${r ? (r.pct >= 70 ? '🎓' : '📝') : '📄'}</div></div>
      <div class="row" style="margin-top:10px"><button class="btn grow" data-exam="${k}" data-mode="real">Conditions réelles</button><button class="btn ghost grow" data-exam="${k}" data-mode="train">Entraînement</button></div></div>`;
  }).join('') + `<div class="card small muted">🎧 L'audio est lu par la synthèse vocale chinoise de votre appareil (voix homme/femme simulées). ${ttsOK() ? '✅ Voix chinoise détectée.' : '⚠️ Aucune voix chinoise détectée : le texte de l\'audio sera affiché à la place (installez une voix « Chinois (Chine) » dans les réglages de votre appareil).'}<br>En <b>conditions réelles</b> : chaque audio n'est joué qu'une fois, lecture 30 min, écriture 25 min. En <b>entraînement</b> : réécoute illimitée et script consultable.</div>`;
}
function startExam(k, mode) {
  const E = D.EX[k];
  // construire la liste des questions
  const Q = [];
  E.L.forEach(q => Q.push({ sec: 'L', n: q.n, o: q.o, sc: E.scripts[q.n] }));
  E.R1.forEach(q => Q.push({ sec: 'R1', n: q.n, q: q.q, o: q.o }));
  E.R2.forEach(q => Q.push({ sec: 'R2', n: q.n, p: q.p, q: q.q, o: q.o }));
  E.R3.forEach(g => { for (let n = g.a; n <= g.b; n++) Q.push({ sec: 'R3', n, p: g.p, o: g.o, a: g.a, b: g.b }); });
  E.W1.forEach(q => Q.push({ sec: 'W1', n: q.n, img: q.img, w: q.w }));
  Q.push({ sec: 'W2', n: 70, q: E.W2 });
  const X = { k, mode, E, Q, i: 0, ans: {}, played: {}, t0: Date.now(), secT: { R: 30 * 60, W: 25 * 60 }, secStart: {} };
  const el = document.createElement('div'); el.className = 'sess'; el.id = 'sess'; document.body.appendChild(el);
  let timer = null;
  const secOf = q => q.sec[0];
  const draw = () => {
    const q = X.Q[X.i]; const sec = secOf(q);
    if ((sec === 'R' || sec === 'W') && !X.secStart[sec]) X.secStart[sec] = Date.now();
    const remain = sec !== 'L' && X.mode === 'real' ? Math.max(0, X.secT[sec] - Math.floor((Date.now() - X.secStart[sec]) / 1000)) : null;
    const secName = { L: '一、听力', R: '二、阅读', W: '三、写作' }[sec];
    const secQs = X.Q.map((qq, i) => ({ qq, i })).filter(o => secOf(o.qq) === sec);
    el.innerHTML = `<div class="sesstop"><button class="x" id="eq">✕</button><div class="grow"><b class="zh">${secName}</b> <span class="muted small">Examen ${k + 1} · ${X.mode === 'real' ? 'conditions réelles' : 'entraînement'}</span></div><div class="timer" id="tmr">${remain != null ? fmtT(remain) : ''}</div></div>
      <div class="stage" id="stage">${qView(q)}<details style="margin-top:14px"><summary class="small">Aller à une question (${secQs.filter(o => X.ans[o.qq.n] != null).length}/${secQs.length} répondues)</summary><div class="qnav">${secQs.map(o => `<button class="${X.ans[o.qq.n] != null ? 'a' : ''} ${o.i === X.i ? 'cur' : ''}" data-go="${o.i}">${o.qq.n}</button>`).join('')}</div></details><div style="height:90px"></div></div>
      <div class="continue"><div class="row"><button class="btn ghost" id="prev" ${X.i === 0 || (X.mode === 'real' && (sec === 'L' || secOf(X.Q[X.i - 1]) !== sec)) ? 'disabled' : ''}>←</button><button class="btn grow" id="next">${X.i === X.Q.length - 1 ? 'Terminer l\'examen' : 'Suivant →'}</button></div></div>`;
    $('#eq').onclick = () => { if (confirm('Abandonner l\'examen ?')) { clearInterval(timer); speechSynthesis && speechSynthesis.cancel(); el.remove(); render(); } };
    $('#prev').onclick = () => { X.i--; draw(); };
    $('#next').onclick = () => {
      speechSynthesis && speechSynthesis.cancel();
      if (X.i === X.Q.length - 1) { if (confirm('Terminer et corriger l\'examen ?')) finish(); return; }
      const nq = X.Q[X.i + 1];
      if (X.mode === 'real' && secOf(nq) !== sec && !confirm(`Passer à la partie suivante ? Vous ne pourrez plus revenir à « ${secName} ».`)) return;
      X.i++; draw();
    };
    $$('[data-go]', el).forEach(b => b.onclick = () => { if (X.mode === 'real' && sec === 'L') return; X.i = +b.dataset.go; draw(); });
    $$('[data-a]', el).forEach(b => b.onclick = () => { X.ans[q.n] = b.dataset.a; sfx('tap'); if (q.sec === 'R1' || q.sec === 'R3') { const y = $('#stage').scrollTop; draw(); $('#stage').scrollTop = y; } else $$('[data-a]', el).forEach(bb => bb.classList.toggle('sel', bb === b)); });
    const ta = $('textarea', el); if (ta) { ta.oninput = () => { X.ans[q.n] = ta.value; const c = $('#cc'); if (c) c.textContent = [...ta.value.replace(/\s/g, '')].length; }; }
    const pb = $('#play', el); if (pb) pb.onclick = () => playQ(q, true);
    const sb = $('#showsc', el); if (sb) sb.onclick = () => { $('#sc').style.display = 'block'; };
    if (q.sec === 'L') playQ(q, false);
  };
  const playQ = (q, manual) => {
    const key = q.sc.g || q.n;
    if (!ttsOK()) { const s = $('#sc'); if (s) s.style.display = 'block'; return; }
    if (X.mode === 'real' && X.played[key] && manual) return toast('En conditions réelles, l\'audio n\'est joué qu\'une fois.');
    if (!manual && X.played[key] && (X.mode === 'real' || q.sc.g)) { if (q.sc.g && X.played[key] && !X.played['q' + q.n]) { X.played['q' + q.n] = 1; speak(q.sc.q.replace(/^问：/, ''), { queue: false }); } return; }
    X.played[key] = 1; X.played['q' + q.n] = 1;
    const btn = $('#play'); if (btn) btn.textContent = '🔊 Lecture…';
    const txt = q.sc.s + ' 问：' + q.sc.q.replace(/^问：/, '');
    setTimeout(() => speakDialogue(txt, () => { const b = $('#play'); if (b) b.textContent = X.mode === 'real' ? '✓ Audio joué' : '▶ Réécouter'; }), manual ? 0 : 500);
  };
  const qView = q => {
    const opt = (o, i) => { const L = 'ABCDE'[i]; return `<button class="opt ${X.ans[q.n] === L ? 'sel' : ''}" data-a="${L}"><span class="k">${L}</span><span class="zh">${esc(o)}</span></button>`; };
    if (q.sec === 'L') {
      const part = q.n <= 14 ? '第一部分' : '第二部分';
      return `<div class="qlabel">${part} · question ${q.n}</div><div style="text-align:center;margin:10px 0 16px"><button class="btn ${ttsOK() ? '' : 'ghost'}" id="play">${ttsOK() ? (X.played[q.sc.g || q.n] && X.mode === 'real' ? '✓ Audio joué' : '▶ Écouter') : '🔇 Pas de voix : lire le script'}</button>
        ${X.mode === 'train' || !ttsOK() ? `<button class="btn ghost" id="showsc" style="margin-left:6px">📄 Script</button>` : ''}</div>
        <div id="sc" class="passage zh" style="display:none;font-size:17px">${q.sc.g ? '' : ''}${esc(q.sc.s)}<br><b>${esc(q.sc.q)}</b></div>
        <div class="opts">${q.o.map(opt).join('')}</div>`;
    }
    if (q.sec === 'R1') return `<div class="qlabel">阅读 第一部分 · question ${q.n} · choisissez le mot</div><div class="wbank">${q.o.map((o, i) => `<span class="zh"><b>${'ABCDE'[i]}</b> ${esc(o)}</span>`).join('')}</div>
      <div class="passage zh">${esc(q.q).replace('（\u3000）', `<span class="blankchip">${X.ans[q.n] ? X.ans[q.n] : '（　）'}</span>`)}</div><div class="opts two">${q.o.map(opt).join('')}</div>`;
    if (q.sec === 'R2') return `<div class="qlabel">阅读 第二部分 · question ${q.n}</div><div class="passage zh">${esc(q.p)}</div><p class="zh" style="font-size:19px;font-weight:700">${esc(q.q)}</p><div class="opts">${q.o.map(opt).join('')}</div>`;
    if (q.sec === 'R3') return `<div class="qlabel">阅读 第三部分 · question ${q.n} · quelle phrase va dans le trou (${q.n}) ?</div><div class="passage zh">${esc(q.p).replace(/（(\d+)）/g, (m, n) => `<span class="blankchip" style="${+n === q.n ? 'outline:2px solid var(--red)' : ''}">${X.ans[+n] ? X.ans[+n] : '(' + n + ')'}</span>`)}</div><div class="opts">${q.o.map(opt).join('')}</div>`;
    if (q.sec === 'W1') return `<div class="qlabel">写作 第一部分 · question ${q.n} · écrivez une phrase avec le mot imposé</div><div class="passage">🖼️ <span class="zh">${esc(q.img)}</span></div><div class="mid zh" style="text-align:center;margin:10px 0">${esc(q.w)}</div><textarea class="zh" placeholder="Écrivez votre phrase en caractères…">${esc(X.ans[q.n] || '')}</textarea>`;
    return `<div class="qlabel">写作 第二部分 · question 70 · au moins 80 caractères</div><div class="passage zh">${esc(q.q)}</div><textarea class="zh" style="min-height:240px" placeholder="Votre texte…">${esc(X.ans[70] || '')}</textarea><div class="muted small">Caractères : <b id="cc">${[...(X.ans[70] || '').replace(/\s/g, '')].length}</b> / 80 minimum</div>`;
  };
  const finish = () => {
    clearInterval(timer);
    let L = 0, R = 0; const res = {};
    X.Q.forEach(q => { if (q.sec[0] === 'L' || q.sec[0] === 'R') { const ok = X.ans[q.n] === X.E.key[q.n]; res[q.n] = ok; if (ok) { if (q.sec === 'L') L++; else R++; } } });
    X.res = res; X.L = L; X.R = R;
    review();
  };
  const review = () => {
    const E = X.E; const pct = Math.round(100 * (X.L + X.R) / 64);
    el.innerHTML = `<div class="sesstop"><button class="x" id="eq">✕</button><div class="grow"><b>Correction · examen ${k + 1}</b></div></div><div class="stage">
      <div class="card hero"><h2>${pct}% aux QCM</h2><div class="sub">听力 <b>${X.L}/32</b> (${Math.round(X.L / .32)}%) · 阅读 <b>${X.R}/32</b> (${Math.round(X.R / .32)}%)</div><div class="sub" style="margin-top:6px">${pct >= 70 ? '🎓 Objectif atteint (≥ 70 % par partie conseillé).' : 'Objectif conseillé : ≥ 70 % par partie. Revoyez les explications ci-dessous.'}</div></div>
      <h3>写作 — auto-évaluation</h3><p class="muted small">Comparez avec le modèle et notez-vous honnêtement : 0 = hors sujet/incompréhensible, 1 = compréhensible avec fautes, 2 = correct.</p>
      ${E.W1.map(w => `<div class="card"><b>${w.n}. ${esc(w.w)}</b><div class="small muted">${esc(w.img)}</div><div class="zh">Vous : ${esc(X.ans[w.n] || '—')}</div><div class="zh" style="color:var(--good)">Modèle : ${esc(E.expl[w.n])}</div><div class="row" style="margin-top:6px">${[0, 1, 2].map(p => `<button class="opt" style="padding:6px 14px" data-w="${w.n}" data-p="${p}">${p}</button>`).join('')}</div></div>`).join('')}
      <div class="card"><b>70.</b> <span class="zh">${esc(E.W2)}</span><div class="zh" style="margin:6px 0">Vous (${[...(X.ans[70] || '').replace(/\s/g, '')].length} car.) : ${esc(X.ans[70] || '—')}</div><details><summary>Rédaction modèle</summary><div class="zh" style="margin-top:6px">${esc(E.expl[70])}</div><div class="doc small">${E.expl['70c']}</div></details>
      <p class="small">Note sur 10 (sujet 3, organisation 3, langue 4) : <input type="number" min="0" max="10" id="w70" style="width:80px;display:inline-block" value="${X.w70 ?? ''}"></p></div>
      <button class="btn full jade" id="savew">Enregistrer le score</button>
      <h3>Corrigé détaillé</h3>
      ${X.Q.filter(q => q.sec[0] !== 'W').map(q => `<div class="card small"><b>${q.n}.</b> ${X.res[q.n] ? '✅' : '❌'} Votre réponse : <b>${X.ans[q.n] || '—'}</b> · Bonne réponse : <b>${E.key[q.n]}</b> <span class="zh">(${esc(q.o['ABCDE'.indexOf(E.key[q.n])] || '')})</span>
        <div style="margin-top:4px">${esc(E.expl[q.n] || '')}</div>${q.sec === 'L' ? `<details><summary>Script</summary><div class="zh">${esc(q.sc.s)} <b>${esc(q.sc.q)}</b></div><button class="say" data-say="${esc(q.sc.s)}">🔊</button></details>` : ''}</div>`).join('')}
      <div style="height:30px"></div></div>`;
    const wp = X.wp || {};
    $$('[data-w]', el).forEach(b => { if (wp[b.dataset.w] == +b.dataset.p) b.classList.add('sel'); b.onclick = () => { wp[b.dataset.w] = +b.dataset.p; X.wp = wp; $$(`[data-w="${b.dataset.w}"]`, el).forEach(bb => bb.classList.toggle('sel', bb === b)); }; });
    $('#eq').onclick = () => { el.remove(); render(); };
    $('#savew').onclick = () => {
      if (X.saved) return toast('Score déjà enregistré.');
      X.saved = true; $('#savew').disabled = true;
      const w70 = clamp(+($('#w70').value || 0), 0, 10); X.w70 = w70;
      const W = Object.values(wp).reduce((a, b) => a + b, 0) + w70;
      const prev = S.exams[k + 1];
      const rec = { pct, L: X.L, R: X.R, W, day: TODAY(), mode: X.mode };
      if (!prev || pct >= prev.pct) S.exams[k + 1] = rec;
      addXP(X.L * 5 + X.R * 5 + W * 3); S.gems += pct >= 70 ? 50 : 15;
      save(); checkBadges(); sfx('done'); confetti();
      toast(`Score enregistré · +${X.L * 5 + X.R * 5 + W * 3} XP`);
    };
  };
  const fmtT = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  timer = setInterval(() => {
    const q = X.Q[X.i]; if (!q) return; const sec = secOf(q);
    if (X.mode !== 'real' || sec === 'L' || !X.secStart[sec]) return;
    const remain = X.secT[sec] - Math.floor((Date.now() - X.secStart[sec]) / 1000);
    const t = $('#tmr'); if (t) t.textContent = fmtT(Math.max(0, remain));
    if (remain <= 0) {
      if (sec === 'R') { toast('⏰ Temps écoulé pour la lecture : passage à l\'écriture.'); X.i = X.Q.findIndex(qq => qq.sec[0] === 'W'); draw(); }
      else { toast('⏰ Temps écoulé : correction.'); finish(); }
    }
  }, 1000);
  draw();
}


/* ---------- installation comme application ---------- */
const LOGO = window.HSK_LOGO || '';
let DEFER = null;
const STANDALONE = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const IS_IOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
addEventListener('beforeinstallprompt', e => { e.preventDefault(); DEFER = e; if (!$('#sess')) render(); });
addEventListener('appinstalled', () => { DEFER = null; toast('📲 Application installée !'); render(); });
function installCard() {
  if (STANDALONE() || S.set.hideInstall) return '';
  const web = /^https?:/.test(location.protocol);
  let how;
  if (DEFER) how = `<button class="btn full" style="margin-top:10px" data-install>📲 Installer l'application</button>`;
  else if (!web) how = `<div class="muted small">Vous utilisez la version « fichier ». Pour avoir l'icône sur l'écran d'accueil, ouvrez la version en ligne de l'application (voir le mode d'emploi fourni).</div>`;
  else if (IS_IOS) how = `<div class="small">Dans <b>Safari</b> : touchez <b>Partager</b> <span style="font-size:18px">⬆️</span>, puis <b>« Sur l'écran d'accueil »</b>.</div>`;
  else how = `<div class="small">Dans le menu du navigateur <b>⋮</b>, choisissez <b>« Installer l'application »</b> ou <b>« Ajouter à l'écran d'accueil »</b>.</div>`;
  return `<div class="card row" style="align-items:flex-start"><img src="${LOGO}" alt="" width="52" height="52" style="border-radius:13px;flex:none"><div class="grow"><b>Installez 汉语之路 sur votre écran d'accueil</b><div class="muted small" style="margin:2px 0 6px">Plein écran, hors ligne, avec son icône.</div>${how}</div><button class="x" data-hideinst aria-label="Masquer">✕</button></div>`;
}
document.addEventListener('click', e => {
  if (e.target.closest('[data-install]') && DEFER) { DEFER.prompt(); DEFER.userChoice.finally(() => { DEFER = null; render(); }); }
  if (e.target.closest('[data-hideinst]')) { S.set.hideInstall = true; save(); render(); }
});
if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));

/* =========================================================
   ÉCRANS PRINCIPAUX
   ========================================================= */
let TAB = 'home';
let LIB = { seg: 'w4', q: '', filter: 'all', lim: 60 };
function render() {
  const P = plan();
  const lvl = levelOf(S.xp); const lf = levelFloor(lvl), ln = levelFloor(lvl + 1);
  const app = $('#app');
  const top = `<div class="top"><div class="brand zh" style="display:flex;align-items:center;gap:8px"><img src="${LOGO}" alt="" width="34" height="34" style="border-radius:9px">汉语之路 <b>HSK 4</b></div><div class="chips"><span class="chip flame" title="Série">🔥 ${streakAlive() ? S.streak : 0}</span><span class="chip gem" title="Jades">💎 ${S.gems}</span><span class="chip" title="Niveau">⭐ ${lvl + 1}</span></div></div>`;
  let body = '';
  if (TAB === 'home') body = homeView(P, lvl, lf, ln);
  if (TAB === 'train') body = trainView();
  if (TAB === 'exam') body = `<div class="h">Examens blancs</div>${examMenu()}`;
  if (TAB === 'lib') body = libView();
  if (TAB === 'me') body = meView(P, lvl, lf, ln);
  app.innerHTML = top + body;
  bindView();
  $$('nav.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === TAB));
}
function counts() {
  const w4s = W4.filter(w => isSeen('w' + w.no)).length, w4m = countStage(W4, 'w', 'no', 3), w4g = countStage(W4, 'w', 'no', 2);
  const gs = GR.filter(g => isSeen('g' + g.n)).length, gm = countStage(GR, 'g', 'n', 2);
  const cs = CH.filter(c => isSeen('c' + c.ch)).length, hs = HW.filter(c => isSeen('h' + c.ch)).length;
  const k13 = W13.filter(w => S.known13[w.no] === true || isSeen('b' + w.no)).length, t13 = W13.filter(w => S.known13[w.no] !== undefined).length;
  return { w4s, w4m, w4g, gs, gm, cs, hs, k13, t13 };
}
function homeView(P, lvl, lf, ln) {
  const C = counts();
  const due = dueList().length;
  const dr = S.days[TODAY()] || { xp: 0 };
  const gp = Math.min(100, Math.round(100 * dr.xp / S.set.goal));
  const newToday = Math.min(P.newW, P.unseenW) + (S.lastGrammarDay === TODAY() ? 0 : P.newG) + P.newC + P.newH + (S.set.catchup ? P.new13 : 0);
  const estMin = Math.max(5, Math.round(Math.min(due, S.set.maxRev) * 0.18 + newToday * 0.9));
  const wd = dayToDate(TODAY()).getDay(); const hr = new Date().getHours();
  const hello = hr < 12 ? '早上好' : hr < 18 ? '下午好' : '晚上好';
  // carte du parcours (semaines)
  const start = S.created, exam = P.exam; const nW = Math.max(1, Math.ceil((exam - start) / 7)); const curW = Math.floor((TODAY() - start) / 7);
  const weeks = Array.from({ length: nW }, (_, i) => i);
  const targetAt = w => Math.min(1019, Math.round(1019 * (w + 1) / Math.max(1, Math.ceil((exam - 28 - start) / 7))));
  const path = weeks.map(w => `<div class="wk ${w < curW ? 'done' : ''} ${w === curW ? 'now' : ''} ${w === nW - 1 ? 'exam' : ''}">S${w + 1}<b>${w === nW - 1 ? '🎓' : targetAt(w) >= 1019 ? '🔁' : targetAt(w)}</b>${w === nW - 1 ? 'examen' : targetAt(w) >= 1019 ? 'révision' : 'mots'}</div>`).join('');
  const onTrack = C.w4s >= Math.min(1019, Math.round(1019 * Math.max(0, TODAY() - start) / Math.max(1, exam - 28 - start)));
  const wotd = W4[(TODAY() * 7919) % W4.length];
  return installCard() + `<div class="card hero"><div class="row"><div class="grow"><h2 class="zh">${hello} ！</h2><div class="sub">J-${Math.max(0, P.examLeft)} avant l'examen (${fmtDay(P.exam)})</div></div>
      <div class="ringwrap"><div class="ring" style="--p:${gp}"><div>${dr.xp}<br><span style="font-size:10px;opacity:.85">/ ${S.set.goal} XP</span></div></div></div></div>
    <div class="stats3"><div><b>${due}</b>révisions</div><div><b>${newToday}</b>nouveautés</div><div><b>${estMin}′</b>estimé</div><div><b>${streakAlive() && S.lastDay === TODAY() ? '✅' : '⏳'}</b>${S.lastDay === TODAY() ? 'série OK' : 'série à faire'}</div></div>
    <button class="bigbtn" id="go">${due + newToday ? '▶ Séance du jour' : '✓ Tout est à jour'}</button></div>
  <div class="card"><div class="row"><b class="grow">Votre parcours</b><span class="small ${onTrack ? '' : ''}" style="color:${onTrack ? 'var(--good)' : 'var(--bad)'};font-weight:700">${onTrack ? 'Dans les temps ✓' : 'En retard : augmentez le rythme'}</span></div>
    <div class="path" id="path">${path}</div>
    <div class="prog"><span>Mots HSK 4</span><div class="bar"><i style="width:${C.w4s / 10.19}%"></i></div><span>${C.w4s}/1019</span></div>
    <div class="prog"><span>Grammaire</span><div class="bar red"><i style="width:${C.gs / .95}%"></i></div><span>${C.gs}/95</span></div>
    <div class="prog"><span>Caractères</span><div class="bar gold"><i style="width:${C.cs / 4.41}%"></i></div><span>${C.cs}/441</span></div>
    ${S.set.paper ? `<div class="prog"><span>Écriture</span><div class="bar gold"><i style="width:${C.hs / 4}%"></i></div><span>${C.hs}/400</span></div>` : ''}
    <div class="prog"><span>Niveaux 1–3</span><div class="bar"><i style="width:${C.t13 / 10}%"></i></div><span>${C.t13 ? C.k13 + ' sus' : 'à trier'}</span></div>
    <div class="muted small">Rythme calculé : <b>${P.newW} mots/jour</b> pour finir le vocabulaire le ${fmtDay(P.target)} (4 semaines de révision avant l'examen).</div></div>
  ${C.t13 < 1000 ? `<div class="card" style="border-color:var(--gold)"><b>🧭 Étape 1 : triez les 1 000 mots des niveaux 1–3</b><div class="muted small">Ils sont supposés connus au HSK 4. Le triage (≈ 30 min) envoie les mots inconnus dans vos séances. ${C.t13}/1000 triés.</div><button class="btn full" style="margin-top:10px" data-arc="triage">Continuer le triage</button></div>` : ''}
  <div class="h">Défis rapides</div>
  <div class="grid2">
    <button class="tile" data-arc="blitz"><div class="ic">⏱️</div><b>Éclair 60 s</b><div class="muted">Un max de bonnes réponses</div><span class="rec">🏅 ${S.records.blitz || 0}</span></button>
    <button class="tile" data-arc="read1"><div class="ic">🧩</div><b>Format examen 阅读</b><div class="muted">5 phrases, 5 mots</div></button>
    <button class="tile" data-arc="tones"><div class="ic">🎵</div><b>Maître des tons</b><div class="muted">Le bon pinyin</div></button>
    <button class="tile" data-arc="listen"><div class="ic">👂</div><b>Oreille d'or</b><div class="muted">Écoute → caractère</div></button>
  </div>
  <div class="card"><div class="qlabel">Mot du jour</div><div class="row"><span class="big zh" style="font-size:44px">${esc(wotd.w)}</span><div class="grow"><div class="py">${esc(wotd.p)} ${sayBtn(wotd.w)}</div><div>${esc(wotd.fr)}</div></div></div><div class="ex"><div class="zh">${esc(wotd.ez)}</div><div class="t">${esc(wotd.ef)}</div></div></div>`;
}
function trainView() {
  const T = [
    ['weak', '🎯', 'Points faibles', 'Les 20 éléments que vous ratez le plus'],
    ['cloze', '📝', 'Phrases à trous', 'Le mot juste en contexte'],
    ['grammar', '📜', 'Défi grammaire', 'Structures déjà étudiées'],
    ['write', '🖌️', 'Pinceau', 'Écrire les caractères de mémoire'],
    ['blitz', '⏱️', 'Éclair 60 s', 'Battez votre record'],
    ['read1', '🧩', 'Format examen 阅读 1', '5 phrases à compléter'],
    ['tones', '🎵', 'Maître des tons', 'Choisir le bon pinyin'],
    ['listen', '👂', 'Oreille d\'or', 'Reconnaître à l\'oreille'],
    ['triage', '🧭', 'Triage niveaux 1–3', 'Repérer les mots à rattraper'],
  ];
  return `<div class="h">S'entraîner</div><p class="muted">Ces modes complètent la séance du jour (qui reste la priorité : elle suit votre planning et la répétition espacée).</p>
    <div class="grid2">${T.map(([k, ic, t, d]) => `<button class="tile" data-arc="${k}"><div class="ic">${ic}</div><b>${t}</b><div class="muted">${d}</div></button>`).join('')}</div>
    <div class="h">Apprendre en avance</div>
    <div class="card"><p class="muted small" style="margin-top:0">Vous avez du temps ? Ajoutez des nouveautés en plus du planning.</p>
    <div class="grid2"><button class="btn ghost" data-extra="w">+10 mots</button><button class="btn ghost" data-extra="g">+1 grammaire</button><button class="btn ghost" data-extra="c">+10 caractères</button><button class="btn ghost" data-extra="h">+5 à écrire</button></div></div>
    <div class="h">Lire le guide</div>
    <div class="grid2"><button class="tile" data-doc="guide"><div class="ic">📘</div><b>Guide de l'examen</b><div class="muted">Format, stratégie, plan</div></button><button class="tile" data-doc="fiches"><div class="ic">🗂️</div><b>Fiches de synthèse</b><div class="muted">Connecteurs, confusions, collocations</div></button></div>`;
}
function extra(kind) {
  let items = [];
  if (kind === 'w') items = W4.filter(w => !isSeen('w' + w.no)).slice(0, 10);
  if (kind === 'g') items = GR.filter(g => !isSeen('g' + g.n)).slice(0, 1);
  if (kind === 'c') items = CH.filter(c => !isSeen('c' + c.ch)).slice(0, 10);
  if (kind === 'h') items = HW.filter(c => !isSeen('h' + c.ch)).slice(0, 5);
  if (!items.length) return toast('Tout est déjà vu dans cette catégorie 🎉');
  startSession('custom', { title: 'Nouveautés en avance', queue: items.map(it => ({ id: idOf(it), k: 'intro' })) });
}
function libView_v1() {
  const segs = [['w4', 'Mots N4'], ['w13', 'Mots N1–3'], ['g', 'Grammaire'], ['c', 'Caractères'], ['h', 'À écrire'], ['doc', 'Guide']];
  let list = '';
  const q = LIB.q.trim().toLowerCase(); const nq = normPy(q);
  const match = it => !q || (it.w && it.w.includes(LIB.q.trim())) || (it.fr && it.fr.toLowerCase().includes(q)) || (it.p && nq && normPy(it.p).startsWith(nq));
  const st = id => isSeen(id) ? 's' + stage(id) : '';
  const filt = id => LIB.filter === 'all' || (LIB.filter === 'new' && !isSeen(id)) || (LIB.filter === 'learn' && isSeen(id) && stage(id) < 3) || (LIB.filter === 'done' && stage(id) === 3);
  if (LIB.seg === 'w4' || LIB.seg === 'w13') {
    const arr = (LIB.seg === 'w4' ? W4 : W13).filter(it => match(it) && filt(idOf(it)));
    list = `<div class="muted small">${arr.length} mots</div>` + arr.slice(0, LIB.lim).map(it => `<div class="li" data-open="${idOf(it)}"><span class="dot ${st(idOf(it))}"></span><span class="w zh">${esc(it.w)}</span><div class="m"><div><b>${esc(it.p)}</b> <span class="muted small">${esc(it.pos)}</span></div><div class="muted">${esc(it.fr)}</div></div>${sayBtn(it.w)}</div>`).join('') + (arr.length > LIB.lim ? `<button class="btn ghost full" id="more" style="margin-top:10px">Afficher plus</button>` : '');
  } else if (LIB.seg === 'g') {
    const arr = GR.filter(g => (!q || g.c.includes(LIB.q) || g.ti.toLowerCase().includes(q) || g.e.toLowerCase().includes(q)) && filt('g' + g.n));
    list = arr.map(g => `<div class="li" data-open="g${g.n}"><span class="dot ${st('g' + g.n)}"></span><div class="m"><div><b>${g.n}. ${esc(g.ti)}</b></div><div class="zh muted">${esc(g.c)}</div></div></div>`).join('');
  } else if (LIB.seg === 'c' || LIB.seg === 'h') {
    const arr = (LIB.seg === 'c' ? CH : HW).filter(c => (!q || c.ch === LIB.q.trim() || normPy(c.p) === nq) && filt(idOf(c)));
    list = `<div class="muted small">${arr.length} caractères</div><div class="chargrid">${arr.map(c => `<button class="zh ${st(idOf(c))}" data-open="${idOf(c)}">${esc(c.ch)}<small>${esc(c.p)}</small></button>`).join('')}</div>`;
  } else {
    list = `<div class="grid2"><button class="tile" data-doc="guide"><div class="ic">📘</div><b>Guide de l'examen</b></button><button class="tile" data-doc="fiches"><div class="ic">🗂️</div><b>Fiches de synthèse</b></button></div>`;
  }
  return `<div class="h">Bibliothèque</div><div class="seg">${segs.map(([k, t]) => `<button data-seg="${k}" class="${LIB.seg === k ? 'on' : ''}">${t}</button>`).join('')}</div>
    ${LIB.seg !== 'doc' ? `<input type="text" id="search" placeholder="Rechercher : caractère, pinyin ou français" value="${esc(LIB.q)}">
    <div class="seg" style="margin-top:6px">${[['all', 'Tout'], ['new', 'Pas vus'], ['learn', 'En cours'], ['done', 'Maîtrisés']].map(([k, t]) => `<button data-filt="${k}" class="${LIB.filter === k ? 'on' : ''}">${t}</button>`).join('')}</div>` : ''}
    <div class="card" style="padding:8px 12px">${list || '<p class="muted">Aucun résultat.</p>'}</div>`;
}
function openItem(id) {
  const it = ITEMS.get(id); const c = S.cards[id];
  const info = c ? `<div class="muted small">Statut : <b>${STAGE_NAME[stage(id)]}</b> · prochaine révision : ${c.due <= TODAY() ? "aujourd'hui" : fmtDay(c.due)} · erreurs : ${c.l}</div>` : '<div class="muted small">Pas encore étudié.</div>';
  const m = modal(lessonHTML(it).replace('padHTML', '') + info + `<div class="row" style="margin-top:12px">${!c ? `<button class="btn grow" data-learn>Apprendre maintenant</button>` : ''}<button class="btn ghost grow" data-know>${c && stage(id) === 3 ? 'Déjà maîtrisé' : 'Je le connais déjà'}</button></div>`);
  bindPad(m);
  const l = $('[data-learn]', m); if (l) l.onclick = () => { m.remove(); startSession('custom', { title: 'Apprentissage', queue: [{ id, k: 'intro' }] }); };
  $('[data-know]', m).onclick = () => { const t = TODAY(); S.cards[id] = Object.assign(S.cards[id] || { first: t, l: 0 }, { ivl: 21, ease: 2.6, n: 3, due: t + 21, last: t }); if (it.t === 'b') S.known13[it.no] = true; save(); m.remove(); toast('Marqué comme maîtrisé (il reviendra dans 3 semaines pour vérification).'); render(); };
}
function meView(P, lvl, lf, ln) {
  const C = counts();
  const acc = S.totalAns ? Math.round(100 * S.totalCorrect / S.totalAns) : 0;
  // heatmap 20 semaines
  const t = TODAY(); const startH = t - 139 - ((dayToDate(t).getDay() + 6) % 7);
  let heat = ''; for (let d = startH; d <= t; d++) { const x = (S.days[d] || {}).xp || 0; heat += `<i class="${x ? x < 100 ? 'l1' : x < 250 ? 'l2' : x < 500 ? 'l3' : 'l4' : ''}" title="${isoDay(d)} : ${x} XP"></i>`; }
  // projection
  const days = Object.keys(S.days).map(Number).filter(d => d > t - 14);
  const nw14 = days.reduce((a, d) => a + (S.days[d].nw || 0), 0);
  const per = nw14 / 14; const remaining = 1019 - C.w4s;
  const eta = per > 0 ? t + Math.ceil(remaining / per) : null;
  const voices = VOICES.map(v => `<option ${v.name === S.set.voice ? 'selected' : ''}>${esc(v.name)}</option>`).join('');
  return `<div class="card hero"><div class="row"><div style="font-size:54px">🏮</div><div class="grow"><div class="zh" style="font-size:22px;font-weight:800">${LEVELS[Math.min(lvl, LEVELS.length - 1)]}</div><div class="sub">Niveau ${lvl + 1} · ${S.xp} XP</div>
    <div class="bar" style="background:rgba(255,255,255,.25);margin-top:6px"><i style="width:${Math.round(100 * (S.xp - lf) / (ln - lf))}%;background:var(--gold)"></i></div><div class="sub small">${ln - S.xp} XP avant le niveau ${lvl + 2}</div></div></div>
    <div class="stats3"><div><b>🔥${streakAlive() ? S.streak : 0}</b>série</div><div><b>${S.best}</b>record</div><div><b>🧊${S.freeze}</b>gels</div><div><b>${acc}%</b>précision</div></div></div>
  <div class="card"><b>Maîtrise du programme</b>
    <div class="prog"><span>Mots vus</span><div class="bar"><i style="width:${C.w4s / 10.19}%"></i></div><span>${C.w4s}</span></div>
    <div class="prog"><span>Mots solides</span><div class="bar"><i style="width:${C.w4g / 10.19}%"></i></div><span>${C.w4g}</span></div>
    <div class="prog"><span>Mots maîtrisés</span><div class="bar"><i style="width:${C.w4m / 10.19}%"></i></div><span>${C.w4m}</span></div>
    <div class="prog"><span>Grammaire</span><div class="bar red"><i style="width:${C.gs / .95}%"></i></div><span>${C.gs}/95</span></div>
    <div class="prog"><span>Caractères</span><div class="bar gold"><i style="width:${C.cs / 4.41}%"></i></div><span>${C.cs}/441</span></div>
    <div class="prog"><span>À écrire</span><div class="bar gold"><i style="width:${C.hs / 4}%"></i></div><span>${C.hs}/400</span></div>
    <p class="small muted">${eta && S.sessions >= 3 ? `À votre rythme des 14 derniers jours (${per.toFixed(1)} mots/jour), vous aurez vu tout le vocabulaire le <b>${fmtDay(eta)}</b> ${eta <= P.target ? '✅ avant l\'objectif.' : '⚠️ après l\'objectif du ' + fmtDay(P.target) + '.'}` : 'Faites quelques séances pour obtenir une projection.'}</p></div>
  <div class="card"><b>Activité (20 dernières semaines)</b><div class="heat" style="margin-top:8px">${heat}</div></div>
  <div class="card"><b>Badges (${Object.keys(S.badges).length}/${BADGES.length})</b><div>${BADGES.map(([id, ic, name]) => `<div class="badge ${S.badges[id] ? 'on' : ''}"><div class="bi">${ic}</div>${name}</div>`).join('')}</div></div>
  <div class="card"><b>Réglages</b>
    <div class="switch"><span>Date de l'examen</span><input type="date" id="sexam" value="${S.set.exam}" style="width:auto"></div>
    <div class="switch"><span>Nouveaux mots / jour<br><span class="muted small">0 = automatique (${plan().newW} actuellement)</span></span><input type="number" id="snew" min="0" max="60" value="${S.set.newPerDay}" style="width:90px"></div>
    <div class="switch"><span>Objectif quotidien (XP)</span><input type="number" id="sgoal" min="50" max="2000" step="50" value="${S.set.goal}" style="width:90px"></div>
    <div class="switch"><span>Examen sur papier<br><span class="muted small">(entraînement à l'écriture manuscrite)</span></span><input type="checkbox" id="spaper" ${S.set.paper ? 'checked' : ''}></div>
    <div class="switch"><span>Rattrapage niveaux 1–3 dans les séances</span><input type="checkbox" id="scatch" ${S.set.catchup ? 'checked' : ''}></div>
    <div class="switch"><span>Sons et vibrations</span><input type="checkbox" id="ssound" ${S.set.sound ? 'checked' : ''}></div>
    <div class="switch"><span>Voix chinoise</span><input type="checkbox" id="stts" ${S.set.tts ? 'checked' : ''}></div>
    <div class="switch"><span>Voix</span><select id="svoice" style="width:55%">${voices || '<option>Aucune voix chinoise détectée</option>'}</select></div>
    <div class="switch"><span>Vitesse de la voix</span><input type="range" id="srate" min="0.5" max="1.2" step="0.05" value="${S.set.rate}" style="width:45%"></div>
    <button class="btn ghost full" style="margin-top:10px" id="testv">🔊 Tester la voix</button></div>
  <div class="card"><b>Sauvegarde</b><p class="muted small">La progression est enregistrée dans ce navigateur, sur cet appareil. Exportez-la régulièrement (et pour passer sur un autre appareil).</p>
    <div class="row"><button class="btn grow" id="exp">⬇️ Exporter</button><label class="btn ghost grow" style="cursor:pointer">⬆️ Importer<input type="file" id="imp" accept=".json,application/json" style="display:none"></label></div>
    <div class="row" style="margin-top:10px"><button class="btn ghost grow" id="cpy">📋 Copier</button><button class="btn ghost grow" id="pst">📥 Coller</button></div>
    <button class="btn ghost full" style="margin-top:10px;color:var(--bad)" id="reset">Réinitialiser toute la progression</button></div>
  <p class="muted small" style="text-align:center">Contenu : syllabus officiel HSK 2025 (niveau 4) · traductions et exemples rédigés pour ce programme.</p>`;
}
function bindView_v1() {
  const go = $('#go'); if (go) go.onclick = () => startSession('daily');
  $$('[data-arc]').forEach(b => b.onclick = () => arcade(b.dataset.arc));
  $$('[data-extra]').forEach(b => b.onclick = () => extra(b.dataset.extra));
  $$('[data-doc]').forEach(b => b.onclick = () => { const m = modal(`<div class="doc">${D.GUIDE[b.dataset.doc]}</div>`); });
  $$('[data-exam]').forEach(b => b.onclick = () => startExam(+b.dataset.exam, b.dataset.mode));
  $$('[data-seg]').forEach(b => b.onclick = () => { LIB.seg = b.dataset.seg; LIB.lim = 60; render(); });
  $$('[data-filt]').forEach(b => b.onclick = () => { LIB.filter = b.dataset.filt; render(); });
  $$('[data-open]').forEach(b => b.onclick = () => openItem(b.dataset.open));
  const sr = $('#search'); if (sr) { sr.addEventListener('compositionend', () => sr.oninput({})); sr.oninput = (ev) => { if (ev && ev.isComposing) return; LIB.q = sr.value; LIB.lim = 60; const p = sr.selectionStart; render(); const n = $('#search'); n.focus(); n.setSelectionRange(p, p); }; }
  const mo = $('#more'); if (mo) mo.onclick = () => { LIB.lim += 120; render(); };
  const path = $('#path'); if (path) { const now = $('.wk.now', path); if (now) path.scrollLeft = now.offsetLeft - path.clientWidth / 2 + 31; }
  const on = (id, f) => { const e = $('#' + id); if (e) e.onchange = () => { f(e); save(); render(); }; };
  on('sexam', e => { if (e.value) S.set.exam = e.value; });
  on('snew', e => S.set.newPerDay = clamp(+e.value || 0, 0, 60));
  on('sgoal', e => S.set.goal = clamp(+e.value || 300, 50, 2000));
  on('spaper', e => S.set.paper = e.checked);
  on('scatch', e => S.set.catchup = e.checked);
  on('ssound', e => S.set.sound = e.checked);
  on('stts', e => S.set.tts = e.checked);
  on('svoice', e => S.set.voice = e.value);
  on('srate', e => S.set.rate = +e.value);
  const tv = $('#testv'); if (tv) tv.onclick = () => { if (!VOICES.length) toast('Aucune voix chinoise : ajoutez « Chinois (Chine) » dans les réglages de synthèse vocale de votre appareil.'); speak('你好！祝你通过HSK四级考试！'); };
  const ex = $('#exp'); if (ex) ex.onclick = () => {
    const blob = new Blob([JSON.stringify(S)], { type: 'application/json' }); const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `hsk4-progression-${isoDay(TODAY())}.json`; document.body.appendChild(a); a.click(); a.remove();
  };
  const im = $('#imp'); if (im) im.onchange = () => { const f = im.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { importText(r.result); }; r.readAsText(f); };
  const cpb = $('#cpy'); if (cpb) cpb.onclick = copyBackup; const psb = $('#pst'); if (psb) psb.onclick = pasteBackup;
  const rs = $('#reset'); if (rs) rs.onclick = () => { if (confirm('Effacer toute la progression ? (Exportez-la d\'abord si besoin.)') && confirm('Vraiment tout effacer ?')) { S = DEFAULT(); save(); render(); } };
}
$$('nav.tabs button').forEach(b => b.onclick = () => { TAB = b.dataset.tab; sfx('tap'); render(); window.scrollTo(0, 0); });

function importText(txt) {
  try {
    const o = JSON.parse(String(txt).trim()); if (!o || !o.cards || !o.set) throw 0;
    S = Object.assign(DEFAULT(), o); S.set = Object.assign(DEFAULT().set, o.set || {}); save(); toast('Progression importée ✓'); render(); return true;
  } catch (e) { toast('Sauvegarde invalide.'); return false; }
}
function copyBackup() {
  const txt = JSON.stringify(S);
  const show = () => { const m = modal(`<h3>Sauvegarde</h3><p class="muted small">Copiez tout ce texte et gardez-le (Notes, e-mail…).</p><textarea readonly style="min-height:200px;font-size:11px">${esc(txt)}</textarea>`); const ta = $('textarea', m); ta.focus(); ta.select(); };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(() => toast('📋 Sauvegarde copiée dans le presse-papiers'), show); else show();
}
function pasteBackup() {
  const m = modal(`<h3>Restaurer une sauvegarde</h3><p class="muted small">Collez ici le texte d'une sauvegarde (cela remplace la progression actuelle).</p><textarea id="pbk" style="min-height:180px;font-size:12px"></textarea><button class="btn full" style="margin-top:10px" id="pgo">Restaurer</button>`);
  $('#pgo', m).onclick = () => { if (importText($('#pbk', m).value)) m.remove(); };
}

/* ---------- premier lancement ---------- */
function onboarding() {
  if (localStorage.getItem(KEY)) return;
  const m = modal(`<div style="text-align:center"><div style="font-size:64px">🏮</div><h2 class="zh" style="margin:4px 0">欢迎！ Bienvenue</h2><p>Cette application vous fait parcourir <b>tout le programme du HSK 4 nouvelle formule</b> : 1 019 mots, 95 points de grammaire, 441 caractères (+ 400 à écrire) et 2 examens blancs.</p></div>
    <div class="card"><b>1. Date de votre examen</b><input type="date" id="obd" value="${S.set.exam}" style="margin-top:8px"><div class="muted small" style="margin-top:6px">Le rythme quotidien est calculé pour finir le programme 4 semaines avant, puis réviser.</div></div>
    <div class="card"><b>2. Format</b><div class="switch"><span>Examen sur papier (écriture à la main)</span><input type="checkbox" id="obp" checked></div></div>
    <div class="card small"><b>Comment ça marche</b><ul><li>Chaque jour, une <b>séance</b> : révisions espacées + nouveautés (≈ 20–40 min).</li><li>Les bonnes réponses rapportent des <b>XP</b>, les combos les multiplient, la <b>série</b> 🔥 récompense la régularité.</li><li>Commencez par le <b>triage des niveaux 1–3</b> pour combler les lacunes.</li><li>Pensez à <b>exporter</b> votre progression de temps en temps (onglet Profil).</li></ul></div>`, () => { save(); render(); });
  const btn = $('[data-close]', m); btn.textContent = 'Commencer 加油！'; btn.className = 'bigbtn';
  m.querySelector('#obd').onchange = e => { if (e.target.value) S.set.exam = e.target.value; };
  m.querySelector('#obp').onchange = e => { S.set.paper = e.target.checked; };
}

/* =========================================================
   汉语之路 v4 — moteur fondé sur les sciences de l'apprentissage
   FSRS-4.5 · séances calibrées en minutes · pré-test · réapprentissage
   successif · carnet (effet de génération) · quêtes · mode balade
   ========================================================= */

/* ---------- migration et réglages v4 ---------- */
(function migrate() {
  const d = DEFAULT().set;
  S.set = Object.assign({ len: 15, retention: 0.9, pretest: true, carnetEvery: 4, bonusOn: false, cue: '', cueTime: '08:30' }, d, S.set);
  S.v4 = S.v4 || { since: TODAY() };
  S.carnet = S.carnet || [];
  S.prov = S.prov || [];
  S.quests = S.quests || {};
  S.log = S.log || {};
  Object.values(S.cards).forEach(c => { if (c.s == null) { c.s = Math.max(0.5, c.ivl || 0.5); c.d = clamp(5 + ((c.ease || 2.5) - 2.5) * -3.3, 1, 10); c.reps = c.n || 0; } });
})();

/* ---------- FSRS-4.5 (Ye et al. ; paramètres par défaut open-spaced-repetition) ---------- */
const FW = [0.4872, 1.4003, 3.7145, 13.8206, 5.1618, 1.2298, 0.8975, 0.031, 1.6474, 0.1367, 1.0461, 2.1072, 0.0793, 0.3246, 1.587, 0.2272, 2.8755];
const F_DECAY = -0.5, F_FACTOR = 19 / 81;
const fR = (t, s) => Math.pow(1 + F_FACTOR * t / s, F_DECAY);
const fInterval = (s, r) => s / F_FACTOR * (Math.pow(r, 1 / F_DECAY) - 1);
const fD0 = g => clamp(FW[4] - (g - 3) * FW[5], 1, 10);
function retr(id, day = TODAY()) { const c = S.cards[id]; if (!c || c.s == null) return 0; return fR(Math.max(0, day - (c.last ?? day)), c.s); }
// g : 1 raté, 2 difficile, 3 bien, 4 facile
function fsrs(id, g, opts = {}) {
  const t = TODAY();
  let c = S.cards[id];
  if (!c) {
    c = S.cards[id] = { first: t, l: 0, n: 0, reps: 0, s: FW[g - 1], d: fD0(g), last: t };
  } else {
    const el = Math.max(0, t - (c.last ?? t));
    const R = fR(el, c.s);
    const d1 = c.d - FW[6] * (g - 3);
    c.d = clamp(FW[7] * fD0(4) + (1 - FW[7]) * d1, 1, 10);
    if (g === 1) {
      c.s = Math.min(c.s, FW[11] * Math.pow(c.d, -FW[12]) * (Math.pow(c.s + 1, FW[13]) - 1) * Math.exp(FW[14] * (1 - R)));
      c.l = (c.l || 0) + 1;
    } else if (el > 0) {
      c.s = c.s * (1 + Math.exp(FW[8]) * (11 - c.d) * Math.pow(c.s, -FW[9]) * (Math.exp(FW[10] * (1 - R)) - 1) * (g === 2 ? FW[15] : 1) * (g === 4 ? FW[16] : 1));
    }
    c.s = Math.max(0.1, c.s);
    c.last = t;
  }
  c.reps = (c.reps || 0) + 1; c.n = g === 1 ? 0 : (c.n || 0) + 1;
  let ivl = g === 1 ? 0 : Math.max(1, Math.round(fInterval(c.s, S.set.retention || 0.9)));
  if (ivl > 3) ivl = Math.max(1, Math.round(ivl * (0.95 + Math.random() * 0.1)));   // léger étalement de la charge
  if (opts.fresh && g > 1) ivl = 1;                                                      // réapprentissage le lendemain
  ivl = Math.min(ivl, 365);
  // réviser au moins une fois juste avant l'examen
  const exam = parseIso(S.set.exam);
  if (t < exam - 2 && t + ivl > exam - 1 && ivl > 2) ivl = Math.max(1, exam - 1 - t);
  c.ivl = ivl; c.due = t + ivl;
  c.ease = +(3.4 - c.d * 0.2).toFixed(2);        // compatibilité (tri « points faibles »)
  return c;
}
function grade(id, q) { return fsrs(id, [1, 2, 3, 4][clamp(q, 0, 3)]); }
function softMiss(id) { const c = S.cards[id]; if (!c) return; c.l = (c.l || 0) + 1; c.s = Math.max(0.5, c.s * 0.6); c.ivl = Math.max(1, Math.round(c.ivl / 2)); c.due = Math.min(c.due, TODAY() + 1); }
function stage(id) { const c = S.cards[id]; if (!c) return 0; const s = c.s ?? c.ivl; if (s >= 21) return 3; if (s >= 5) return 2; return 1; }

/* ---------- journal quotidien enrichi ---------- */
function dayRec() { const k = TODAY(); return S.days[k] || (S.days[k] = { xp: 0, ans: 0, ok: 0, nw: 0, ms: 0, ng: 0, nc: 0, nh: 0, rv: 0, rvok: 0, maxc: 0, bal: 0, wr: 0, bz: 0, cn: 0, pr: 0, pf: 0, ses: 0 }); }
const dget = (k, d = TODAY()) => ((S.days[d] || {})[k] || 0);

/* ---------- séance du jour calibrée en minutes ---------- */
const COST = { rev: 9, w: 55, b: 30, x: 45, g: 150, c: 25, h: 40 };
function buildDaily(minutes) {
  const P = plan(); const t = TODAY();
  const budget = minutes * 60;
  const due = dueList().map(id => ({ id, r: retr(id) })).sort((a, b) => a.r - b.r);   // les plus fragiles d'abord
  const quota = {
    w: Math.max(0, P.newW - dget('nw')), g: S.lastGrammarDay === t ? 0 : Math.max(0, P.newG - dget('ng')),
    c: Math.max(0, P.newC - dget('nc')), h: S.set.paper ? Math.max(0, P.newH - dget('nh')) : 0,
    b: S.set.catchup ? Math.max(0, P.new13 - dget('nb')) : 0, x: S.set.bonusOn ? 1 : 0,
  };
  // charge de révision élevée : on réduit les nouveautés (éviter l'avalanche)
  const backlog = due.length; const brake = backlog > 150 ? 0.3 : backlog > 80 ? 0.6 : 1;
  ['w', 'c', 'h', 'b'].forEach(k => quota[k] = Math.round(quota[k] * brake));
  const newPool = [];
  if (quota.g) newPool.push(...GR.filter(g => !isSeen('g' + g.n)).slice(0, quota.g));
  newPool.push(...W13.filter(w => S.known13[w.no] === false && !isSeen('b' + w.no)).slice(0, quota.b));
  newPool.push(...W4.filter(w => !isSeen('w' + w.no)).slice(0, quota.w));
  newPool.push(...CH.filter(c => !isSeen('c' + c.ch)).slice(0, quota.c));
  newPool.push(...HW.filter(c => !isSeen('h' + c.ch)).slice(0, quota.h));
  newPool.push(...XW.filter(x => !isSeen('x' + x.no)).slice(0, quota.x));
  // répartition du budget : 60 % révisions si des nouveautés restent, sinon 100 %
  let used = 0; const rev = [], news = [];
  const revBudget = newPool.length ? budget * 0.6 : budget;
  for (const d of due) { if (used + COST.rev > revBudget && rev.length >= 5) break; rev.push({ id: d.id, k: 'quiz' }); used += COST.rev; }
  for (const it of newPool) { const c = COST[it.t] || 40; if (used + c > budget && news.length >= 1) break; news.push({ id: idOf(it), k: 'intro' }); used += c; }
  if (!news.length && newPool.length && minutes >= 5) news.push({ id: idOf(newPool[0]), k: 'intro' });
  // intercalage : révisions espacées entre les nouveautés
  const revS = rev.slice(); const out = [];
  news.forEach(n => { for (let j = 0; j < 3 && revS.length; j++) out.push(revS.shift()); out.push(n); });
  out.push(...revS);
  return { queue: out, nDue: backlog, nRev: rev.length, nNew: news.length, estMin: Math.max(1, Math.round(used / 60)) };
}
function startSession(kind, opts = {}) {
  if (kind === 'daily') {
    const b = buildDaily(opts.minutes || S.set.len || 15);
    SESSION = newSession(`Séance de ${opts.minutes || S.set.len} min`, b.queue, { daily: true });
  } else if (kind === 'custom') {
    SESSION = newSession(opts.title, opts.queue, opts);
  }
  if (!SESSION.queue.length) { toast('🎉 Rien à réviser pour le moment : tout est à jour !'); SESSION = null; return; }
  dayRec().ses++;
  renderSession();
}

/* ---------- déroulé d'une séance ---------- */
function renderSession() {
  const s = SESSION; if (!s) return;
  let el = $('#sess');
  if (!el) { el = document.createElement('div'); el.id = 'sess'; el.className = 'sess'; document.body.appendChild(el); }
  if (s.i >= s.queue.length) return finishSession();
  const step = s.queue[s.i]; const it = ITEMS.get(step.id);
  if (!it) { s.i++; return renderSession(); }
  const pct = Math.round(100 * s.i / s.queue.length);
  el.innerHTML = `<div class="sesstop"><button class="x" data-quit aria-label="Quitter">✕</button><div class="bar gold"><i style="width:${pct}%"></i></div><div class="combo">${s.combo >= 3 ? '🔥×' + s.combo : ''}</div></div>
    <div class="stage" id="stage"></div><div class="feedback" id="fb"></div>`;
  $('[data-quit]', el).onclick = () => { if (confirm('Quitter la séance ? Les réponses déjà données sont enregistrées.')) { try { speechSynthesis.cancel(); } catch (e) {} el.remove(); SESSION = null; save(); render(); } };
  const st = $('#stage', el);
  if (step.k === 'intro') {
    // 1) pré-test : deviner avant d'apprendre (effet de pré-test)
    if (S.set.pretest && isW(it) && !step.pre && it.t !== 'b' && !it.lv) {
      const ex = makeVocabQuiz(it, 'mean'); ex.label = '🤔 Devinez avant d\'apprendre (sans pénalité)'; ex.auto = it.w;
      renderQuiz(st, ex, ok => {
        step.pre = true; dayRec().pr++;
        const fb = $('#fb'); fb.className = 'feedback ' + (ok ? 'good' : 'bad');
        fb.innerHTML = `<h3>${ok ? 'Bien deviné ! 🎯' : 'Pas grave 🙂'}</h3><div class="det">${ok ? 'Votre intuition fonctionne déjà.' : 'Avoir cherché la réponse aide à mieux retenir la correction.'}</div><button class="btn">Découvrir le mot</button>`;
        requestAnimationFrame(() => fb.classList.add('show'));
        $('.btn', fb).onclick = () => renderSession();
      });
      return;
    }
    // 2) fiche de leçon (+ carnet facultatif)
    const wantCarnet = isW(it) && S.set.carnetEvery > 0 && (s.introduced + 1) % S.set.carnetEvery === 0;
    st.innerHTML = lessonHTML(it) + (wantCarnet ? `<div class="card" style="border-color:var(--gold)"><b>✍️ Mon carnet</b> <span class="muted small">(facultatif · +15 XP)</span><div class="muted small">Écrivez une phrase sur <i>votre</i> vie avec <b class="zh">${esc(it.w)}</b> : c'est l'une des façons les plus efficaces de mémoriser.</div><textarea id="carnet" class="zh" style="min-height:70px;margin-top:6px" placeholder="ex. ${esc(it.ez || '')}"></textarea></div>` : '') +
      `<div style="height:90px"></div><div class="continue"><button class="btn full jade" id="cont">J'ai compris → je m'entraîne</button></div>`;
    bindPad(st); bindLessonExtras(st, it);
    if (isW(it)) setTimeout(() => speak(it.w), 250);
    $('#cont').onclick = () => {
      sfx('tap'); s.introduced++;
      const dr = dayRec();
      if (it.t === 'w') dr.nw++; if (it.t === 'g') { dr.ng++; S.lastGrammarDay = TODAY(); } if (it.t === 'c') dr.nc++; if (it.t === 'h') dr.nh++; if (it.t === 'b') dr.nb = (dr.nb || 0) + 1;
      const ta = $('#carnet');
      if (ta && ta.value.trim()) { S.carnet.unshift({ id: step.id, w: it.w, t: ta.value.trim(), d: TODAY() }); dr.cn++; addXP(15); toast('✍️ Phrase ajoutée à votre carnet'); }
      const at = Math.min(s.queue.length, s.i + 3 + rnd(3));
      s.queue.splice(at, 0, { id: step.id, k: 'quiz', fresh: true });
      s.i++; save(); renderSession();
    };
    return;
  }
  const ex = itemQuiz(it);
  if (ex.type === 'write') return renderWrite(st, it, step);
  s.qT = Date.now();
  renderQuiz(st, ex, (ok, q) => answer(step, it, ok, q, ex));
}
function renderWrite(st, it, step) {
  const h = charHint(it);
  st.innerHTML = `<div class="qlabel">Écrivez le caractère de mémoire</div><div class="prompt">${h ? `<div class="mid zh">${esc(h.masked)}</div><div class="py">${esc(h.p)}</div><div class="muted">${esc(h.fr)}</div>` : ''}<div class="muted">Caractère : <b>${esc(it.p)}</b></div></div>${padHTML(false)}
    <div style="height:90px"></div><div class="continue"><button class="btn full" id="reveal">Comparer avec le modèle</button></div>`;
  bindPad(st);
  $('#reveal').onclick = () => {
    const pad = $('.pad', st); const g = document.createElement('div'); g.className = 'ghost zh'; g.textContent = it.ch; pad.prepend(g);
    const so = strokeSVG(it.ch);
    if (so) { const d = document.createElement('div'); d.innerHTML = `<div class="muted small" style="text-align:center">Ordre des traits</div>${so}`; pad.after(d); }
    $('.continue', st).innerHTML = `<div class="row"><button class="btn ghost grow" id="wko">✗ Raté</button><button class="btn jade grow" id="wok">✓ Correct</button></div>`;
    $('#wko').onclick = () => { dayRec().wr++; answer(step, it, false, 0, { after: it.ch }); };
    $('#wok').onclick = () => { dayRec().wr++; answer(step, it, true, 2, { after: it.ch }); };
  };
}
// Note de rappel : 1 raté, 2 difficile (réponse lente), 3 bien, 4 facile (bouton)
function answer(step, it, ok, q, ex) {
  const s = SESSION; const id = step.id; const dr = dayRec();
  const ms = s.qT ? Date.now() - s.qT : 0; s.qT = 0;
  dr.ans++; S.totalAns++;
  const cc = S.cards[id];
  const counts = !!(step.fresh || s.opts.daily || (cc && cc.due <= TODAY()));
  const wasMissed = s.pending.get(id);
  let G = ok ? 3 : 1;
  if (ok && !step.fresh && ms > (ex && ex.input ? 16000 : 9000)) G = 2;     // hésitation = rappel difficile
  if (ok && wasMissed) G = 2;
  if (ok) {
    s.ok++; s.combo++; dr.ok++; S.totalCorrect++;
    s.maxCombo = Math.max(s.maxCombo, s.combo); dr.maxc = Math.max(dr.maxc, s.combo); S.records.combo = Math.max(S.records.combo || 0, s.combo);
    const mult = s.combo >= 10 ? 2 : s.combo >= 5 ? 1.5 : 1;
    const gain = Math.round((step.fresh ? 12 : 10) * mult); s.xp += gain; addXP(gain);
    sfx(s.combo === 5 || s.combo === 10 || s.combo === 20 ? 'combo' : 'ok');
    s.pending.delete(id);
  } else {
    s.ko++; s.combo = 0; sfx('ko');
    if (!wasMissed) s.mistakes.push(id);
    s.pending.set(id, true);
    s.queue.splice(Math.min(s.queue.length, s.i + 4 + rnd(4)), 0, { id, k: 'quiz', fresh: step.fresh });   // réapprentissage dans la séance
  }
  // statistiques de rétention réelle (révisions programmées uniquement)
  if (counts && !step.fresh && !wasMissed) { dr.rv++; if (ok) dr.rvok++; }
  const commit = g => {
    if (!counts) { if (!ok && !wasMissed) softMiss(id); return; }
    if (!ok) { if (!wasMissed) fsrs(id, 1); return; }
    fsrs(id, g, { fresh: step.fresh && !S.cards[id] });
  };
  save();
  const fb = $('#fb');
  fb.className = 'feedback ' + (ok ? 'good' : 'bad');
  fb.innerHTML = `<h3>${ok ? pick(['Excellent !', 'Bravo !', '太好了！', 'Parfait !', '对了！', 'Très bien !']) + (s.combo >= 5 ? ` · combo ×${s.combo}` : '') : pick(['Pas tout à fait…', 'Presque !', 'On le revoit tout à l\'heure'])}</h3>
    <div class="det">${detailOf(it, ex)}</div>
    ${ok && counts && !step.fresh ? `<div class="row" style="margin-bottom:8px"><button class="btn ghost grow small" data-g="2">😓 Hésité</button><button class="btn ghost grow small" data-g="4">⚡ Facile</button></div>` : ''}
    <button class="btn" id="fbgo">Continuer</button>`;
  requestAnimationFrame(() => fb.classList.add('show'));
  if (ex && ex.after) speak(ex.after);
  let gSel = G;
  $$('[data-g]', fb).forEach(b => b.onclick = () => { gSel = +b.dataset.g; $$('[data-g]', fb).forEach(x => x.classList.toggle('sel', x === b)); });
  $('#fbgo', fb).onclick = () => { commit(gSel); save(); s.i++; renderSession(); };
}
function finishSession() {
  const s = SESSION; SESSION = null;
  const el = $('#sess'); const mins = Math.max(1, Math.round((Date.now() - s.t0) / 60000));
  const dr = dayRec(); dr.ms += mins;
  const acc = s.ok + s.ko ? Math.round(100 * s.ok / (s.ok + s.ko)) : 100;
  let bonus = 0;
  if (s.opts.daily) { bonus += 30; S.sessions++; }
  const perfect = s.ko === 0 && s.ok >= 10;
  if (perfect) { bonus += 50; S.records.perfect = (S.records.perfect || 0) + 1; dr.pf++; }
  if (s.opts.onFinish) s.opts.onFinish(s);
  if (bonus) addXP(bonus);
  const gems = Math.floor(s.xp / 100) + (perfect ? 5 : 0); S.gems += gems;
  // récompense variable : un proverbe débloqué après chaque séance du jour
  let prov = null;
  if (s.opts.daily && D.PROV) { const locked = D.PROV.map((p, i) => i).filter(i => !S.prov.includes(i)); if (locked.length) { const i = pick(locked); S.prov.push(i); prov = D.PROV[i]; } }
  save(); checkBadges(); const qdone = checkQuests();
  sfx('done'); confetti();
  const medal = acc >= 95 ? '🏆' : acc >= 80 ? '🥇' : acc >= 60 ? '🥈' : '🥉';
  el.innerHTML = `<div class="stage summary"><div class="medal">${medal}</div><h2>${esc(s.title)} terminée !</h2>
    <p class="muted">${perfect ? '✨ Séance parfaite : +50 XP bonus !' : pick(['Chaque séance vous rapproche du HSK 4.', '加油！Revenez demain : le sommeil consolide ce que vous venez d\'apprendre.', 'Les erreurs d\'aujourd\'hui reviendront demain : c\'est voulu, c\'est ce qui les fixe.'])}</p>
    <div class="kpis"><div><b>+${s.xp + bonus}</b>XP</div><div><b>${acc}%</b>précision</div><div><b>🔥${S.streak}</b>série</div><div><b>${s.introduced}</b>nouveautés</div><div><b>×${s.maxCombo}</b>meilleur combo</div><div><b>+${gems}</b>💎</div></div>
    ${qdone.length ? `<div class="card" style="text-align:left;border-color:var(--gold)"><b>🎁 Quête accomplie</b>${qdone.map(q => `<div class="small">${q}</div>`).join('')}</div>` : ''}
    ${prov ? `<div class="card" style="text-align:left"><div class="qlabel">📜 Proverbe débloqué</div><div class="mid zh" style="font-size:26px">${esc(prov.z)} ${sayBtn(prov.z)}</div><div class="py">${esc(prov.p)}</div><div>${esc(prov.f)}</div><div class="muted small">${esc(prov.n)}</div></div>` : ''}
    ${s.mistakes.length ? `<div class="card" style="text-align:left"><b>À retenir (erreurs du jour)</b>${s.mistakes.slice(0, 12).map(id => { const it = ITEMS.get(id); if (!it) return ''; return `<div class="li">${it.w ? `<span class="w zh">${esc(it.w)}</span><div class="m"><div><b>${esc(it.p)}</b></div><div class="muted">${esc(it.fr)}</div></div>${sayBtn(it.w)}` : it.ch ? `<span class="w zh">${esc(it.ch)}</span><div class="m">${esc(it.p)}</div>` : `<div class="m"><b class="zh">${esc(it.c)}</b><div class="muted">${esc(it.ti)}</div></div>`}</div>`; }).join('')}</div>` : ''}
    <button class="bigbtn" id="fin">Continuer</button></div>`;
  $('#fin').onclick = () => { el.remove(); render(); };
}

/* ---------- séries : gel + réparation (une série réparable démotive moins) ---------- */
function touchStreak() {
  const t = TODAY();
  if (S.lastDay === t) return;
  if (S.lastDay === t - 1) S.streak++;
  else if (S.lastDay !== null && S.lastDay < t - 1) {
    const gap = t - S.lastDay - 1;
    if (gap <= S.freeze) { S.freeze -= gap; S.streak++; toast(`🧊 ${gap} gel(s) de série utilisé(s) : votre série est sauvée !`); }
    else { if (S.streak >= 3) S.repair = { prev: S.streak, day: t }; S.streak = 1; }
  } else S.streak = 1;
  S.lastDay = t; S.best = Math.max(S.best, S.streak);
  if (S.streak > 0 && S.streak % 7 === 0) { S.freeze = Math.min(3, S.freeze + 1); S.gems += 20; }
}
function addXP(n) {
  const before = levelOf(S.xp);
  S.xp += n; dayRec().xp += n;
  touchStreak();
  if (S.repair && S.repair.day === TODAY() && dayRec().xp >= 2 * S.set.goal) {
    S.streak = S.repair.prev + 1; S.best = Math.max(S.best, S.streak); S.repair = null;
    setTimeout(() => { toast(`🔧 Série réparée : ${S.streak} jours !`); confetti(); }, 300);
  }
  const after = levelOf(S.xp);
  if (after > before) setTimeout(() => levelUp(after), 400);
}

/* ---------- quêtes quotidiennes (objectifs proches, variés, choisis par date) ---------- */
const QUESTS = [
  { id: 'ok30', t: 'Donner 30 bonnes réponses', n: 30, f: () => dget('ok') },
  { id: 'ok60', t: 'Donner 60 bonnes réponses', n: 60, f: () => dget('ok') },
  { id: 'combo10', t: 'Atteindre un combo ×10', n: 10, f: () => dget('maxc') },
  { id: 'new8', t: 'Apprendre 8 nouveaux mots', n: 8, f: () => dget('nw') },
  { id: 'bal10', t: 'Écouter 10 mots en mode balade', n: 10, f: () => dget('bal') },
  { id: 'wr3', t: 'Écrire 3 caractères de mémoire', n: 3, f: () => dget('wr') },
  { id: 'bz', t: 'Jouer une partie d\'Éclair 60 s', n: 1, f: () => dget('bz') },
  { id: 'cn1', t: 'Écrire une phrase dans mon carnet', n: 1, f: () => dget('cn') },
  { id: 'pf', t: 'Réussir une séance parfaite', n: 1, f: () => dget('pf') },
  { id: 'pair', t: 'Faire un tour de « paires piégeuses »', n: 1, f: () => dget('pair') },
  { id: 'ses2', t: 'Faire 2 séances aujourd\'hui (matin + soir)', n: 2, f: () => dget('ses') },
];
function todayQuests() {
  const t = TODAY(); const r = n => ((t * 9301 + n * 49297) % 233280) / 233280;
  const pool = QUESTS.slice(); const out = [];
  for (let k = 0; k < 3; k++) { const i = Math.floor(r(k + 1) * pool.length); out.push(pool.splice(i, 1)[0]); }
  return out;
}
function checkQuests() {
  const t = TODAY(); const done = S.quests[t] = S.quests[t] || {}; const msgs = [];
  todayQuests().forEach(q => {
    if (!done[q.id] && q.f() >= q.n) {
      done[q.id] = 1;
      const roll = Math.random(); let rew;
      if (roll < 0.15 && S.freeze < 3) { S.freeze++; rew = '🧊 1 gel de série'; }
      else { const g = 10 + rnd(31); S.gems += g; rew = `💎 +${g}`; }
      msgs.push(`✓ ${q.t} → ${rew}`);
    }
  });
  if (Object.keys(done).length === 3 && !done.all) { done.all = 1; S.gems += 30; addXP(50); msgs.push('🏅 Les 3 quêtes du jour : +30 💎 +50 XP'); }
  if (msgs.length) save();
  return msgs;
}

/* ---------- décomposition des caractères et ordre des traits (à la demande) ---------- */
function decompHTML(ch) {
  const x = (D.CX || {})[ch]; if (!x) return '';
  const known = c => { const it = ITEMS.get('c' + c) || ITEMS.get('h' + c); const w = ALLW.find(w => w.w === c); return `<b class="zh" style="font-size:20px">${esc(c)}</b>${it ? ' ' + esc(it.p) : w ? ' ' + esc(w.p) : ''}${w ? ' <span class="muted small">' + esc(w.fr.split(/[;,]/)[0]) + '</span>' : ''}`; };
  let h = `<div class="ex"><div class="small muted">${esc(x.t || 'Composition')}</div>`;
  if (x.s) h += `<div>🧩 Clé sémantique ${known(x.s)} → <i>${esc(x.sh || '')}</i></div>`;
  if (x.p) h += `<div>🔊 Composant phonétique ${known(x.p)}${x.pp ? ' (son « ' + esc(x.pp) + ' »)' : ''}</div>`;
  if (x.h) h += `<div>💡 ${esc(x.h)}</div>`;
  if (!x.s && x.k && x.k.length) h += `<div>Composants : ${x.k.map(known).join(' + ')}</div>`;
  return h + `<div class="small muted">Clé (radical) : <span class="zh">${esc(x.r || '—')}</span></div></div>`;
}
let SVGUID = 0;
function strokeSVG(ch) {
  const g = (window.HSK_STROKES || {})[ch]; if (!g) return '';
  const u = 'k' + (++SVGUID);
  const len = m => m.reduce((a, p, i) => i ? a + Math.hypot(p[0] - m[i - 1][0], p[1] - m[i - 1][1]) : 0, 0) + 30;
  let defs = '', back = '', anim = '';
  g.s.forEach((d, i) => {
    defs += `<clipPath id="${u}${i}"><path d="${d}"/></clipPath>`;
    back += `<path d="${d}" fill="var(--line)"/>`;
    const m = g.m[i], L = Math.round(len(m));
    anim += `<polyline points="${m.map(p => p.join(',')).join(' ')}" clip-path="url(#${u}${i})" fill="none" stroke="var(--red)" stroke-width="140" stroke-linecap="round" stroke-linejoin="round" style="stroke-dasharray:${L};stroke-dashoffset:${L};animation:drawS .55s linear ${(i * 0.65).toFixed(2)}s forwards"/>`;
  });
  return `<div class="strokes" data-ch="${esc(ch)}"><svg viewBox="0 0 1024 1024" width="150" height="150"><defs>${defs}</defs><g transform="scale(1,-1) translate(0,-900)">${back}${anim}</g></svg><div class="small muted">${g.s.length} traits · <button class="linkbtn" data-replay="${esc(ch)}">rejouer</button></div></div>`;
}
document.addEventListener('click', e => { const b = e.target.closest('[data-replay]'); if (b) { const w = b.closest('.strokes'); w.outerHTML = strokeSVG(b.dataset.replay); } });
function lessonHTML(it) {
  let h = lessonHTML_v1(it);
  if (it.t === 'c' || it.t === 'h') {
    h += `<div class="row wrap" style="margin-top:6px"><button class="btn ghost small" data-decomp="${esc(it.ch)}">🔍 Décomposer</button>${(window.HSK_STROKES || {})[it.ch] ? `<button class="btn ghost small" data-anim="${esc(it.ch)}">✍️ Ordre des traits</button>` : ''}</div><div class="xtra"></div>`;
  } else if (isW(it)) {
    const cs = [...new Set([...it.w])].filter(c => (D.CX || {})[c]);
    if (cs.length) h += `<div class="row wrap" style="margin-top:6px">${cs.map(c => `<button class="btn ghost small zh" data-decomp="${esc(c)}">🔍 ${esc(c)}</button>`).join('')}</div><div class="xtra"></div>`;
  }
  return h;
}
function bindLessonExtras(root, it) {
  $$('[data-decomp]', root).forEach(b => b.onclick = () => { const x = $('.xtra', root); if (x) x.innerHTML = decompHTML(b.dataset.decomp); });
  $$('[data-anim]', root).forEach(b => b.onclick = () => { const x = $('.xtra', root); if (x) x.innerHTML = `<div style="text-align:center">${strokeSVG(b.dataset.anim)}</div>`; });
}

/* ---------- mode balade (mains libres, audio) ---------- */
let FRVOICE = null;
function frVoice() { if (!('speechSynthesis' in window)) return null; return FRVOICE || (FRVOICE = speechSynthesis.getVoices().find(v => /^fr/i.test(v.lang)) || null); }
function speakFr(text) {
  return new Promise(res => {
    try { const u = new SpeechSynthesisUtterance(text); const v = frVoice(); if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'fr-FR'; u.rate = 1; u.onend = u.onerror = () => res(); speechSynthesis.speak(u); setTimeout(res, 1500 + text.length * 120); } catch (e) { res(); }
  });
}
const wait = ms => new Promise(r => setTimeout(r, ms));
function balade() {
  if (!ttsOK()) return toast('🔇 Il faut une voix chinoise sur l\'appareil pour le mode balade (Profil > Voix).');
  let items = W4.concat(W13, XW).filter(w => isSeen(idOf(w))).sort((a, b) => retr(idOf(a)) - retr(idOf(b))).slice(0, 40);
  if (items.length < 5) items = W4.slice(0, 20);
  const el = document.createElement('div'); el.className = 'sess'; el.id = 'sess'; document.body.appendChild(el);
  let i = 0, playing = true, stop = false;
  const draw = (w, phase) => {
    el.innerHTML = `<div class="sesstop"><button class="x" id="bx">✕</button><div class="grow"><b>🎧 Mode balade</b> <span class="muted small">${i + 1}/${items.length}</span></div></div>
      <div class="stage" style="text-align:center"><p class="muted small">Écoutez, répétez à voix haute dans la pause (« shadowing »). Idéal en marchant ou dans les transports. Gardez l'écran allumé.</p>
      <div class="big zh">${esc(w.w)}</div><div class="py">${esc(w.p)}</div><div class="fr">${phase > 0 ? esc(w.fr) : '…'}</div>
      ${w.ez && phase > 1 ? `<div class="ex"><div class="zh">${esc(w.ez)}</div><div class="p">${esc(w.ep)}</div><div class="t">${esc(w.ef)}</div></div>` : ''}
      <div class="row" style="justify-content:center;margin-top:16px"><button class="btn" id="bp">${playing ? '⏸ Pause' : '▶ Reprendre'}</button><button class="btn ghost" id="bn">Suivant ⏭</button></div></div>`;
    $('#bx').onclick = () => { stop = true; try { speechSynthesis.cancel(); } catch (e) {} el.remove(); checkQuests(); save(); render(); };
    $('#bp').onclick = () => { playing = !playing; if (playing) run(); else { try { speechSynthesis.cancel(); } catch (e) {} } draw(w, phase); };
    $('#bn').onclick = () => { try { speechSynthesis.cancel(); } catch (e) {} i = (i + 1) % items.length; draw(items[i], 0); if (playing) run(true); };
  };
  let runId = 0;
  const run = async (restart) => {
    const my = ++runId;
    while (!stop && playing && my === runId) {
      const w = items[i]; draw(w, 0);
      await speak(w.w, { rate: 0.8 }); if (my !== runId || !playing) return; await wait(1800);
      draw(w, 1); await speakFr(w.fr.replace(/\([^)]*\)/g, '').split(';')[0]); if (my !== runId || !playing) return; await wait(600);
      await speak(w.w, { rate: 0.8 }); await wait(1800);
      if (w.ez) { draw(w, 2); await speak(w.ez, { rate: 0.85 }); if (my !== runId || !playing) return; await wait(Math.min(6000, 1500 + w.ez.length * 250)); }
      dayRec().bal++; i = (i + 1) % items.length;
    }
  };
  draw(items[0], 0); run();
}

/* ---------- paires piégeuses (discrimination par entrelacement) ---------- */
function pairsDrill() {
  const items = shuffle(D.PAIRS || []).slice(0, 10); let k = 0, score = 0;
  const el = document.createElement('div'); el.className = 'sess'; el.id = 'sess'; document.body.appendChild(el);
  const draw = () => {
    if (k >= items.length) {
      dayRec().pair = (dayRec().pair || 0) + 1; addXP(score * 8); save(); const q = checkQuests(); sfx('done'); if (score >= 8) confetti();
      el.innerHTML = `<div class="stage summary"><div class="medal">🎯</div><h2>${score}/${items.length}</h2><p class="muted">Comparer des mots proches côte à côte aide à les distinguer.</p><p>+${score * 8} XP</p>${q.map(x => `<div class="small">${x}</div>`).join('')}<button class="bigbtn" id="fin">Terminer</button></div>`;
      $('#fin').onclick = () => { el.remove(); render(); }; return;
    }
    const p = items[k]; const opts = shuffle([p.a, p.b]);
    el.innerHTML = `<div class="sesstop"><button class="x" id="px">✕</button><div class="bar gold"><i style="width:${k / items.length * 100}%"></i></div><div class="combo">${score} ✓</div></div>
      <div class="stage"><div class="qlabel">Paires piégeuses · ${esc(p.a)} ou ${esc(p.b)} ?</div><div class="prompt"><div class="sent zh">${esc(p.z).replace('＿', '<span class="blank">？</span>')}</div></div>
      <div class="opts two">${opts.map(o => `<button class="opt zh" data-o="${esc(o)}">${esc(o)}</button>`).join('')}</div></div><div class="feedback" id="fb"></div>`;
    $('#px').onclick = () => { el.remove(); render(); };
    $$('[data-o]', el).forEach(b => b.onclick = () => {
      const ok = b.dataset.o === p.ok; if (ok) { score++; sfx('ok'); } else { sfx('ko'); b.classList.add('ko'); }
      $$('[data-o]', el).forEach(x => { if (x.dataset.o === p.ok) x.classList.add('ok'); x.disabled = true; });
      const fb = $('#fb'); fb.className = 'feedback ' + (ok ? 'good' : 'bad');
      fb.innerHTML = `<h3>${ok ? 'Exact !' : 'Piège !'}</h3><div class="det"><span class="zh">${esc(p.z.replace('＿', p.ok))}</span><br>${esc(p.e)}</div><button class="btn">Continuer</button>`;
      requestAnimationFrame(() => fb.classList.add('show')); speak(p.z.replace('＿', p.ok));
      $('.btn', fb).onclick = () => { k++; draw(); };
    });
  };
  draw();
}

/* ---------- « Mon chinois » : phrases sur votre vie ---------- */
function persoDrill() {
  const items = shuffle(D.PERSO || []).slice(0, 10); let k = 0, score = 0;
  const el = document.createElement('div'); el.className = 'sess'; el.id = 'sess'; document.body.appendChild(el);
  const draw = () => {
    if (k >= items.length) { addXP(score * 10); save(); checkQuests(); sfx('done'); el.innerHTML = `<div class="stage summary"><div class="medal">🫖</div><h2>${score}/${items.length}</h2><p class="muted">Des phrases qui parlent de vous se retiennent mieux (effet d'auto-référence).</p><button class="bigbtn" id="fin">Terminer</button></div>`; $('#fin').onclick = () => { el.remove(); render(); }; return; }
    const p = items[k];
    const it = p.id ? ITEMS.get(p.id) : { w: p.w, pos: '' };
    const ds = shuffle(W4.filter(x => x.w !== p.w && !p.z.includes(x.w) && x.w.length === p.w.length && ![...x.w].some(c => p.w.includes(c)) && posKey(x.pos) === posKey(it.pos || ''))).slice(0, 3);
    const ds2 = ds.length === 3 ? ds : shuffle(W4.filter(x => x.w !== p.w && !p.z.includes(x.w) && x.w.length === p.w.length)).slice(0, 3);
    const opts = shuffle([p.w, ...ds2.map(x => x.w)]);
    el.innerHTML = `<div class="sesstop"><button class="x" id="px">✕</button><div class="bar gold"><i style="width:${k / items.length * 100}%"></i></div><div class="combo">${score} ✓</div></div>
      <div class="stage"><div class="qlabel">Mon chinois · ${esc(p.th)}</div><div class="prompt"><div class="sent zh">${esc(p.z).replace(esc(p.w), '<span class="blank">？</span>')}</div><div class="muted" style="margin-top:6px">${esc(p.f)}</div></div>
      <div class="opts two">${opts.map(o => `<button class="opt zh" data-o="${esc(o)}">${esc(o)}</button>`).join('')}</div></div><div class="feedback" id="fb"></div>`;
    $('#px').onclick = () => { el.remove(); render(); };
    $$('[data-o]', el).forEach(b => b.onclick = () => {
      const ok = b.dataset.o === p.w; if (ok) { score++; sfx('ok'); } else { sfx('ko'); b.classList.add('ko'); }
      $$('[data-o]', el).forEach(x => { if (x.dataset.o === p.w) x.classList.add('ok'); x.disabled = true; });
      if (p.id && S.cards[p.id] && !ok) softMiss(p.id);
      const fb = $('#fb'); fb.className = 'feedback ' + (ok ? 'good' : 'bad');
      fb.innerHTML = `<h3>${ok ? '对了！' : 'Presque !'}</h3><div class="det"><span class="zh">${esc(p.z)}</span><div class="small">${esc(p.p)}</div></div><button class="btn">Continuer</button>`;
      requestAnimationFrame(() => fb.classList.add('show')); speak(p.z);
      $('.btn', fb).onclick = () => { k++; draw(); };
    });
  };
  draw();
}

/* ---------- rappel quotidien (fichier agenda .ics) ---------- */
function icsReminder() {
  const [hh, mm] = (S.set.cueTime || '08:30').split(':').map(Number);
  const d = dayToDate(TODAY()); const p = n => String(n).padStart(2, '0');
  const dt = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}T${p(hh)}${p(mm)}00`;
  const cue = (S.set.cue || 'mon moment habituel').replace(/[,;\\]/g, ' ');
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//HanyuZhilu//HSK4//FR', 'BEGIN:VEVENT', `UID:hsk4-${Date.now()}@hanyu-zhilu`, `DTSTAMP:${dt}`, `DTSTART:${dt}`, 'DURATION:PT15M', 'RRULE:FREQ=DAILY',
    'SUMMARY:汉语之路 · séance HSK 4 (15 min)', `DESCRIPTION:Quand ${cue}, je fais ma séance de chinois.`, 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Séance HSK 4', 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const a = document.createElement('a'); a.href = 'data:text/calendar;charset=utf-8,' + encodeURIComponent(ics); a.download = 'rappel-hsk4.ics';
  document.body.appendChild(a); a.click(); a.remove();
  toast('📅 Ouvrez le fichier pour ajouter le rappel quotidien à votre agenda.');
}

/* ---------- prévisions (rétention attendue le jour de l'examen) ---------- */
function forecast() {
  const exam = parseIso(S.set.exam); const day = Math.max(TODAY(), exam);
  const avg = (arr, idf) => arr.reduce((a, it) => a + retr(idf(it), day), 0) / arr.length;
  const w = avg(W4, it => 'w' + it.no), g = avg(GR, it => 'g' + it.n), c = avg(CH, it => 'c' + it.ch);
  const total = 0.6 * w + 0.25 * g + 0.15 * c;
  const days = Object.keys(S.days).map(Number).filter(d => d > TODAY() - 30);
  const rv = days.reduce((a, d) => a + (S.days[d].rv || 0), 0), rvok = days.reduce((a, d) => a + (S.days[d].rvok || 0), 0);
  const load = Array.from({ length: 7 }, (_, k) => Object.values(S.cards).filter(cd => (k === 0 ? cd.due <= TODAY() : cd.due === TODAY() + k)).length);
  return { w, g, c, total, rv, trueRet: rv ? rvok / rv : null, load };
}

/* ---------- écrans ---------- */
function homeView(P, lvl, lf, ln) {
  const C = counts();
  const dr = S.days[TODAY()] || { xp: 0 };
  const gp = Math.min(100, Math.round(100 * dr.xp / S.set.goal));
  const b = buildDaily(S.set.len);
  const hr = new Date().getHours(); const hello = hr < 12 ? '早上好' : hr < 18 ? '下午好' : '晚上好';
  const start = S.created, exam = P.exam; const nW = Math.max(1, Math.ceil((exam - start) / 7)); const curW = Math.floor((TODAY() - start) / 7);
  const targetAt = w => Math.min(1019, Math.round(1019 * (w + 1) / Math.max(1, Math.ceil((exam - 28 - start) / 7))));
  const path = Array.from({ length: nW }, (_, w) => `<div class="wk ${w < curW ? 'done' : ''} ${w === curW ? 'now' : ''} ${w === nW - 1 ? 'exam' : ''}">S${w + 1}<b>${w === nW - 1 ? '🎓' : targetAt(w) >= 1019 ? '🔁' : targetAt(w)}</b>${w === nW - 1 ? 'examen' : targetAt(w) >= 1019 ? 'révision' : 'mots'}</div>`).join('');
  const onTrack = C.w4s >= Math.min(1019, Math.round(1019 * Math.max(0, TODAY() - start) / Math.max(1, exam - 28 - start)));
  const qs = todayQuests(); const qd = S.quests[TODAY()] || {};
  const perso = (D.PERSO || [])[(TODAY() * 7) % Math.max(1, (D.PERSO || []).length)];
  const fc = forecast();
  const lens = [5, 15, 30];
  return installCard() + `<div class="card hero"><div class="row"><div class="grow"><h2 class="zh">${hello} ！</h2><div class="sub">J-${Math.max(0, P.examLeft)} avant l'examen (${fmtDay(P.exam)})</div></div>
      <div class="ringwrap"><div class="ring" style="--p:${gp}"><div>${dr.xp}<br><span style="font-size:10px;opacity:.85">/ ${S.set.goal} XP</span></div></div></div></div>
    <div class="stats3"><div><b>${b.nDue}</b>à réviser</div><div><b>${b.nNew}</b>nouveautés</div><div><b>${Math.round(fc.total * 100)}%</b>prévu le jour J</div><div><b>${S.lastDay === TODAY() ? '✅' : '⏳'}</b>${S.lastDay === TODAY() ? 'série OK' : 'série à faire'}</div></div>
    <div class="lenrow">${lens.map(m => `<button class="lenchip ${S.set.len === m ? 'on' : ''}" data-len="${m}">${m} min</button>`).join('')}</div>
    <button class="bigbtn" id="go">${b.queue.length ? `▶ Séance de ${S.set.len} min` : '✓ Tout est à jour'}</button>
    ${S.set.cue ? `<div class="sub small" style="margin-top:10px">📌 Votre plan : quand <b>${esc(S.set.cue)}</b>, je fais ma séance.</div>` : ''}</div>
  ${S.repair && S.repair.day === TODAY() ? `<div class="card" style="border-color:#e8590c"><b>🔧 Réparez votre série de ${S.repair.prev} jours</b><div class="muted small">Gagnez ${2 * S.set.goal} XP aujourd'hui (le double de l'objectif) et votre série est restaurée.</div><div class="bar" style="margin-top:8px"><i style="width:${Math.min(100, dr.xp / (2 * S.set.goal) * 100)}%"></i></div></div>` : ''}
  <div class="card"><div class="row"><b class="grow">🎯 Quêtes du jour</b><span class="muted small">${qs.filter(q => qd[q.id]).length}/3</span></div>
    ${qs.map(q => { const v = Math.min(q.n, q.f()); return `<div class="prog" style="grid-template-columns:1fr 90px 44px"><span class="small">${qd[q.id] ? '✅' : '◻️'} ${esc(q.t)}</span><div class="bar gold"><i style="width:${v / q.n * 100}%"></i></div><span class="small">${v}/${q.n}</span></div>`; }).join('')}
    <div class="muted small">Chaque quête rapporte une récompense surprise ; les 3 : bonus.</div></div>
  <div class="card"><div class="row"><b class="grow">Votre parcours</b><span class="small" style="color:${onTrack ? 'var(--good)' : 'var(--bad)'};font-weight:700">${onTrack ? 'Dans les temps ✓' : 'En retard : allongez une séance'}</span></div>
    <div class="path" id="path">${path}</div>
    <div class="prog"><span>Mots HSK 4</span><div class="bar"><i style="width:${C.w4s / 10.19}%"></i></div><span>${C.w4s}/1019</span></div>
    <div class="prog"><span>Grammaire</span><div class="bar red"><i style="width:${C.gs / .95}%"></i></div><span>${C.gs}/95</span></div>
    <div class="prog"><span>Caractères</span><div class="bar gold"><i style="width:${C.cs / 4.41}%"></i></div><span>${C.cs}/441</span></div>
    ${S.set.paper ? `<div class="prog"><span>Écriture</span><div class="bar gold"><i style="width:${C.hs / 4}%"></i></div><span>${C.hs}/400</span></div>` : ''}
    <div class="prog"><span>Niveaux 1–3</span><div class="bar"><i style="width:${C.t13 / 10}%"></i></div><span>${C.t13 ? C.k13 + ' sus' : 'à trier'}</span></div>
    <div class="muted small">Rythme : <b>${P.newW} mots/jour</b> pour finir le vocabulaire le ${fmtDay(P.target)}, puis 4 semaines de consolidation.</div></div>
  ${C.t13 < 1000 ? `<div class="card" style="border-color:var(--gold)"><b>🧭 Étape 1 : triez les 1 000 mots des niveaux 1–3</b><div class="muted small">Supposés connus au HSK 4. Les mots inconnus rejoignent vos séances. ${C.t13}/1000 triés.</div><button class="btn full" style="margin-top:10px" data-arc="triage">Continuer le triage</button></div>` : ''}
  <div class="h">Défis rapides</div>
  <div class="grid2">
    <button class="tile" data-arc="balade"><div class="ic">🎧</div><b>Mode balade</b><div class="muted">Audio mains libres</div></button>
    <button class="tile" data-arc="blitz"><div class="ic">⏱️</div><b>Éclair 60 s</b><div class="muted">Battez votre record</div><span class="rec">🏅 ${S.records.blitz || 0}</span></button>
    <button class="tile" data-arc="pairs"><div class="ic">⚖️</div><b>Paires piégeuses</b><div class="muted">以为 ou 认为 ?</div></button>
    <button class="tile" data-arc="perso"><div class="ic">🫖</div><b>Mon chinois</b><div class="muted">Thé, vin, yoga, voyages…</div></button>
  </div>
  ${perso ? `<div class="card"><div class="qlabel">Ma phrase du jour · ${esc(perso.th)}</div><div class="zh" style="font-size:21px">${esc(perso.z)} ${sayBtn(perso.z)}</div><div class="muted small">${esc(perso.p)}</div><div class="t" style="font-style:italic;color:#2b6ca3">${esc(perso.f)}</div></div>` : ''}`;
}
function trainView() {
  const T = [
    ['balade', '🎧', 'Mode balade', 'Écouter et répéter, sans écran'],
    ['perso', '🫖', 'Mon chinois', 'Phrases sur votre vie'],
    ['pairs', '⚖️', 'Paires piégeuses', 'Mots faciles à confondre'],
    ['weak', '🎯', 'Points faibles', 'Ce que vous ratez le plus'],
    ['cloze', '📝', 'Phrases à trous', 'Le mot juste en contexte'],
    ['grammar', '📜', 'Défi grammaire', 'Structures déjà étudiées'],
    ['write', '🖌️', 'Pinceau', 'Écrire de mémoire'],
    ['blitz', '⏱️', 'Éclair 60 s', 'Vitesse de rappel'],
    ['read1', '🧩', 'Format examen 阅读 1', '5 phrases, 5 mots'],
    ['tones', '🎵', 'Maître des tons', 'Le bon pinyin'],
    ['listen', '👂', 'Oreille d\'or', 'Reconnaître à l\'oreille'],
    ['triage', '🧭', 'Triage niveaux 1–3', 'Combler les lacunes'],
  ];
  return `<div class="h">S'entraîner</div><p class="muted small">La séance du jour reste la priorité (elle suit votre planning et la répétition espacée). Ces modes s'y ajoutent sans perturber le calendrier de révision.</p>
    <div class="grid2">${T.map(([k, ic, t, d]) => `<button class="tile" data-arc="${k}"><div class="ic">${ic}</div><b>${t}</b><div class="muted">${d}</div></button>`).join('')}</div>
    <div class="h">Apprendre en avance</div>
    <div class="card"><div class="grid2"><button class="btn ghost" data-extra="w">+10 mots</button><button class="btn ghost" data-extra="g">+1 grammaire</button><button class="btn ghost" data-extra="c">+10 caractères</button><button class="btn ghost" data-extra="h">+5 à écrire</button></div>
    <div class="switch"><span>Vocabulaire bonus perso dans les séances<br><span class="muted small">30 mots hors programme : céramique, thé, vin, yoga, voyages…</span></span><input type="checkbox" id="sbonus" ${S.set.bonusOn ? 'checked' : ''}></div></div>
    <div class="h">Lire</div>
    <div class="grid2"><button class="tile" data-doc="guide"><div class="ic">📘</div><b>Guide de l'examen</b></button><button class="tile" data-doc="fiches"><div class="ic">🗂️</div><b>Fiches de synthèse</b></button></div>`;
}
const SCIENCE = [
  ['🧠', 'Se tester plutôt que relire', 'Chaque exercice vous fait retrouver la réponse de mémoire. La pratique du test et l\'espacement sont les deux techniques jugées « très utiles » par la grande revue de Dunlosky et al. (2013), loin devant la relecture et le surlignage.'],
  ['📈', 'FSRS : l\'algorithme de révision', 'Chaque élément a une « stabilité » et une « difficulté ». L\'application vous le redonne quand la probabilité de vous en souvenir descend vers 90 %. FSRS prédit mieux l\'oubli que l\'ancien algorithme SM-2 pour la quasi-totalité des utilisateurs testés (benchmark open-spaced-repetition).'],
  ['🔁', 'Réapprentissage successif', 'Un mot raté revient dans la même séance jusqu\'à être réussi, puis le lendemain. C\'est la « successive relearning » de Rawson & Dunlosky, aux effets très importants sur la rétention à long terme.'],
  ['🤔', 'Deviner avant d\'apprendre', 'Le pré-test (deviner le sens d\'un mot inconnu avant de le voir) améliore la mémorisation de la correction, même quand on se trompe.'],
  ['⚖️', 'Comparer ce qui se ressemble', 'Mélanger les exemples aide surtout quand les catégories sont proches et faciles à confondre (Brunmair & Richter, 2019). D\'où les « paires piégeuses », plutôt qu\'un mélange aléatoire de tous les mots.'],
  ['✍️', 'Produire ses propres phrases', 'Écrire une phrase sur sa propre vie (carnet, « Mon chinois ») mobilise la génération et l\'auto-référence, deux leviers d\'encodage plus profond.'],
  ['📌', 'Le plan « si… alors… »', 'Décider à l\'avance quand et où vous ferez votre séance (« quand je prends mon café, je fais ma séance ») a un effet moyen à fort sur la réalisation des objectifs (méta-analyse Gollwitzer & Sheeran, 2006 : d ≈ 0,65).'],
  ['🔥', 'Séries, gels et réparation', 'Une série encourage la régularité ; une série cassée démotive, sauf si on peut la réparer (Silverman & Barasch, 2023). D\'où les gels et la réparation.'],
  ['🎮', 'Le jeu, avec mesure', 'La gamification a des effets positifs mais modestes sur l\'apprentissage (Sailer & Homner, 2020). Ici elle sert la régularité ; le cœur reste la récupération espacée.'],
  ['🔍', 'Décomposer les caractères… à la demande', 'Connaître les composants aide à retenir le sens, mais tout afficher en permanence peut surcharger (Hou & Jiang, 2022). La décomposition et l\'ordre des traits s\'affichent quand vous le demandez.'],
  ['😴', 'Le sommeil consolide', 'Les nouveautés sont revues le lendemain. Une courte séance le soir puis une révision le matin tire parti de la consolidation pendant le sommeil.'],
];
function meView(P, lvl, lf, ln) {
  const C = counts(); const fc = forecast();
  const acc = S.totalAns ? Math.round(100 * S.totalCorrect / S.totalAns) : 0;
  const t = TODAY(); const startH = t - 139 - ((dayToDate(t).getDay() + 6) % 7);
  let heat = ''; for (let d = startH; d <= t; d++) { const x = (S.days[d] || {}).xp || 0; heat += `<i class="${x ? x < 100 ? 'l1' : x < 250 ? 'l2' : x < 500 ? 'l3' : 'l4' : ''}" title="${isoDay(d)} : ${x} XP"></i>`; }
  const totalMin = Object.values(S.days).reduce((a, d) => a + (d.ms || 0), 0);
  const maxL = Math.max(1, ...fc.load);
  const voices = VOICES.map(v => `<option ${v.name === S.set.voice ? 'selected' : ''}>${esc(v.name)}</option>`).join('');
  return `<div class="card hero"><div class="row"><div style="font-size:54px">🏮</div><div class="grow"><div class="zh" style="font-size:22px;font-weight:800">${LEVELS[Math.min(lvl, LEVELS.length - 1)]}</div><div class="sub">Niveau ${lvl + 1} · ${S.xp} XP · ${totalMin} min d'étude</div>
    <div class="bar" style="background:rgba(255,255,255,.25);margin-top:6px"><i style="width:${Math.round(100 * (S.xp - lf) / (ln - lf))}%;background:var(--gold)"></i></div><div class="sub small">${ln - S.xp} XP avant le niveau ${lvl + 2}</div></div></div>
    <div class="stats3"><div><b>🔥${streakAlive() ? S.streak : 0}</b>série</div><div><b>${S.best}</b>record</div><div><b>🧊${S.freeze}</b>gels</div><div><b>${acc}%</b>précision</div></div></div>
  <div class="card"><b>📊 Tableau de bord</b>
    <div class="kpis" style="margin:10px 0"><div><b>${Math.round(fc.total * 100)}%</b><span class="small">rétention prévue le jour J*</span></div><div><b>${fc.trueRet == null ? '—' : Math.round(fc.trueRet * 100) + '%'}</b><span class="small">rétention réelle (30 j, ${fc.rv} rév.)</span></div><div><b>${Math.round((S.set.retention || .9) * 100)}%</b><span class="small">cible FSRS</span></div></div>
    <div class="small muted">* Probabilité moyenne de rappel le jour de l'examen si vous arrêtiez aujourd'hui (mots 60 %, grammaire 25 %, caractères 15 % ; éléments non vus = 0). Elle monte à chaque séance.</div>
    <div class="prog"><span>Mots (J)</span><div class="bar"><i style="width:${fc.w * 100}%"></i></div><span>${Math.round(fc.w * 100)}%</span></div>
    <div class="prog"><span>Grammaire (J)</span><div class="bar red"><i style="width:${fc.g * 100}%"></i></div><span>${Math.round(fc.g * 100)}%</span></div>
    <div class="prog"><span>Caractères (J)</span><div class="bar gold"><i style="width:${fc.c * 100}%"></i></div><span>${Math.round(fc.c * 100)}%</span></div>
    <div style="margin-top:10px"><b class="small">Révisions prévues (7 jours)</b><div class="loadbars">${fc.load.map((n, k) => `<div><i style="height:${Math.round(n / maxL * 60) + 2}px"></i><span>${n}</span><small>${k === 0 ? 'auj.' : 'J+' + k}</small></div>`).join('')}</div></div>
    <div class="prog"><span>Mots vus</span><div class="bar"><i style="width:${C.w4s / 10.19}%"></i></div><span>${C.w4s}</span></div>
    <div class="prog"><span>Mots solides</span><div class="bar"><i style="width:${C.w4g / 10.19}%"></i></div><span>${C.w4g}</span></div>
    <div class="prog"><span>Mots maîtrisés</span><div class="bar"><i style="width:${C.w4m / 10.19}%"></i></div><span>${C.w4m}</span></div></div>
  <div class="card"><b>Activité (20 dernières semaines)</b><div class="heat" style="margin-top:8px">${heat}</div></div>
  <div class="card"><b>Badges (${Object.keys(S.badges).length}/${BADGES.length})</b><div>${BADGES.map(([id, ic, name]) => `<div class="badge ${S.badges[id] ? 'on' : ''}"><div class="bi">${ic}</div>${name}</div>`).join('')}</div></div>
  <div class="card"><b>🔬 Pourquoi ça marche</b><p class="muted small">Chaque mécanisme de l'application repose sur un résultat de recherche.</p>${SCIENCE.map(([ic, t, d]) => `<details style="margin:6px 0"><summary>${ic} ${t}</summary><p class="small" style="margin:6px 0 0">${d}</p></details>`).join('')}</div>
  <div class="card"><b>Mon plan</b>
    <div class="switch"><span>Date de l'examen</span><input type="date" id="sexam" value="${S.set.exam}" style="width:auto"></div>
    <div class="switch" style="display:block"><span>Quand ferai-je ma séance ? (« quand… »)</span><input type="text" id="scue" value="${esc(S.set.cue)}" placeholder="ex. je prends mon café du matin" style="margin-top:6px"></div>
    <div class="switch"><span>Heure du rappel</span><input type="time" id="stime" value="${esc(S.set.cueTime)}" style="width:auto"></div>
    <button class="btn ghost full" id="ics" style="margin-top:8px">📅 Ajouter un rappel quotidien à mon agenda</button></div>
  <div class="card"><b>Réglages</b>
    <div class="switch"><span>Durée de séance par défaut</span><select id="slen" style="width:auto">${[5, 10, 15, 20, 30, 45].map(m => `<option value="${m}" ${S.set.len === m ? 'selected' : ''}>${m} min</option>`).join('')}</select></div>
    <div class="switch"><span>Rétention visée (FSRS)<br><span class="muted small">90 % conseillé ; 95 % = plus de révisions</span></span><select id="sret" style="width:auto">${[0.85, 0.9, 0.95].map(r => `<option value="${r}" ${S.set.retention === r ? 'selected' : ''}>${r * 100} %</option>`).join('')}</select></div>
    <div class="switch"><span>Nouveaux mots / jour<br><span class="muted small">0 = automatique (${plan().newW} actuellement)</span></span><input type="number" id="snew" min="0" max="60" value="${S.set.newPerDay}" style="width:90px"></div>
    <div class="switch"><span>Objectif quotidien (XP)</span><input type="number" id="sgoal" min="50" max="2000" step="50" value="${S.set.goal}" style="width:90px"></div>
    <div class="switch"><span>Deviner avant d'apprendre (pré-test)</span><input type="checkbox" id="spre" ${S.set.pretest ? 'checked' : ''}></div>
    <div class="switch"><span>Proposer le carnet tous les</span><select id="scar" style="width:auto">${[[0, 'jamais'], [3, '3 mots'], [4, '4 mots'], [6, '6 mots']].map(([v, l]) => `<option value="${v}" ${S.set.carnetEvery === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <div class="switch"><span>Examen sur papier (écriture)</span><input type="checkbox" id="spaper" ${S.set.paper ? 'checked' : ''}></div>
    <div class="switch"><span>Rattrapage niveaux 1–3</span><input type="checkbox" id="scatch" ${S.set.catchup ? 'checked' : ''}></div>
    <div class="switch"><span>Sons et vibrations</span><input type="checkbox" id="ssound" ${S.set.sound ? 'checked' : ''}></div>
    <div class="switch"><span>Voix chinoise</span><input type="checkbox" id="stts" ${S.set.tts ? 'checked' : ''}></div>
    <div class="switch"><span>Voix</span><select id="svoice" style="width:55%">${voices || '<option>Aucune voix chinoise détectée</option>'}</select></div>
    <div class="switch"><span>Vitesse de la voix</span><input type="range" id="srate" min="0.5" max="1.2" step="0.05" value="${S.set.rate}" style="width:45%"></div>
    <button class="btn ghost full" style="margin-top:10px" id="testv">🔊 Tester la voix</button></div>
  <div class="card"><b>Sauvegarde</b><p class="muted small">La progression est enregistrée sur ce téléphone. Exportez-la régulièrement (et pour changer d'appareil).</p>
    <div class="row"><button class="btn grow" id="exp">⬇️ Exporter</button><label class="btn ghost grow" style="cursor:pointer">⬆️ Importer<input type="file" id="imp" accept=".json,application/json" style="display:none"></label></div>
    <div class="row" style="margin-top:10px"><button class="btn ghost grow" id="cpy">📋 Copier</button><button class="btn ghost grow" id="pst">📥 Coller</button></div>
    <button class="btn ghost full" style="margin-top:10px;color:var(--bad)" id="reset">Réinitialiser toute la progression</button></div>
  <p class="muted small" style="text-align:center">Contenu : syllabus officiel HSK 2025 (niveau 4) · décomposition et tracés : Make Me a Hanzi · algorithme : FSRS-4.5.</p>`;
}
function libView() {
  if (!['carnet', 'prov', 'bonus'].includes(LIB.seg)) {
    return libView_v1().replace('<button data-seg="doc"', '<button data-seg="carnet" class="">Carnet</button><button data-seg="prov" class="">Proverbes</button><button data-seg="bonus" class="">Bonus</button><button data-seg="doc"');
  }
  const segs = [['w4', 'Mots N4'], ['w13', 'Mots N1–3'], ['g', 'Grammaire'], ['c', 'Caractères'], ['h', 'À écrire'], ['carnet', 'Carnet'], ['prov', 'Proverbes'], ['bonus', 'Bonus'], ['doc', 'Guide']];
  let list = '';
  if (LIB.seg === 'carnet') list = S.carnet.length ? S.carnet.map((c, i) => `<div class="li"><span class="w zh" style="font-size:20px">${esc(c.w)}</span><div class="m" style="white-space:normal"><div class="zh">${esc(c.t)}</div><div class="muted small">${fmtDay(c.d)}</div></div>${sayBtn(c.t)}<button class="x" data-delc="${i}" aria-label="Supprimer">🗑</button></div>`).join('') : '<p class="muted">Votre carnet est vide : il se remplit pendant les séances (une phrase tous les quelques mots).</p>';
  if (LIB.seg === 'prov') list = `<p class="muted small">${S.prov.length}/${(D.PROV || []).length} proverbes débloqués (un par séance du jour).</p>` + (D.PROV || []).map((p, i) => S.prov.includes(i) ? `<div class="li"><div class="m" style="white-space:normal"><div class="zh" style="font-size:20px">${esc(p.z)}</div><div class="py small">${esc(p.p)}</div><div>${esc(p.f)}</div><div class="muted small">${esc(p.n)}</div></div>${sayBtn(p.z)}</div>` : `<div class="li"><div class="m muted">🔒 Proverbe ${i + 1}</div></div>`).join('');
  if (LIB.seg === 'bonus') list = `<p class="muted small">Hors programme HSK 4, choisis pour vos centres d'intérêt. Activez-les dans Entraîner > Apprendre en avance.</p>` + XW.map(it => `<div class="li" data-open="x${it.no}"><span class="dot ${isSeen('x' + it.no) ? 's' + stage('x' + it.no) : ''}"></span><span class="w zh">${esc(it.w)}</span><div class="m"><div><b>${esc(it.p)}</b></div><div class="muted">${esc(it.fr)}</div></div>${sayBtn(it.w)}</div>`).join('');
  return `<div class="h">Bibliothèque</div><div class="seg">${segs.map(([k, t]) => `<button data-seg="${k}" class="${LIB.seg === k ? 'on' : ''}">${t}</button>`).join('')}</div><div class="card" style="padding:8px 12px">${list}</div>`;
}
function bindView() {
  bindView_v1();
  $$('[data-len]').forEach(b => b.onclick = () => { S.set.len = +b.dataset.len; save(); render(); });
  const go = $('#go'); if (go) go.onclick = () => startSession('daily', { minutes: S.set.len });
  $$('[data-arc]').forEach(b => b.onclick = () => {
    const k = b.dataset.arc;
    if (k === 'balade') return balade();
    if (k === 'pairs') return pairsDrill();
    if (k === 'perso') return persoDrill();
    if (k === 'blitz') { dayRec().bz++; save(); }
    arcade(k);
  });
  $$('[data-delc]').forEach(b => b.onclick = () => { if (confirm('Supprimer cette phrase du carnet ?')) { S.carnet.splice(+b.dataset.delc, 1); save(); render(); } });
  const on = (id, f) => { const e = $('#' + id); if (e) e.onchange = () => { f(e); save(); render(); }; };
  on('slen', e => S.set.len = +e.value);
  on('sret', e => S.set.retention = +e.value);
  on('spre', e => S.set.pretest = e.checked);
  on('scar', e => S.set.carnetEvery = +e.value);
  on('sbonus', e => S.set.bonusOn = e.checked);
  on('scue', e => S.set.cue = e.value.trim());
  on('stime', e => S.set.cueTime = e.value || '08:30');
  const ic = $('#ics'); if (ic) ic.onclick = icsReminder;
}
/* les lessons ouvertes depuis la bibliothèque profitent aussi des extras */
const _openItem = openItem;
openItem = function (id) { _openItem(id); const m = $$('.modal').pop(); if (m) bindLessonExtras(m, ITEMS.get(id)); };   // eslint-disable-line no-func-assign

/* ---------- premier lancement : objectif + plan si-alors ---------- */
function onboarding() {
  if (localStorage.getItem(KEY)) return;
  const cues = ['je prends mon café du matin', 'je monte dans le métro', 'je fais ma pause déjeuner', 'je finis ma séance de yoga', 'je me couche'];
  const m = modal(`<div style="text-align:center"><img src="${LOGO}" width="72" height="72" style="border-radius:18px" alt=""><h2 class="zh" style="margin:8px 0 4px">欢迎！ Bienvenue</h2><p>Tout le programme du <b>HSK 4 nouvelle formule</b> : 1 019 mots, 95 points de grammaire, 441 caractères (+ 400 à écrire), 2 examens blancs, avec un moteur de révision fondé sur la recherche.</p></div>
    <div class="card"><b>1. Date de votre examen</b><input type="date" id="obd" value="${S.set.exam}" style="margin-top:8px"></div>
    <div class="card"><b>2. Votre plan « si… alors… »</b><div class="muted small">Décider précisément quand et où augmente nettement les chances de tenir un objectif. Choisissez un moment déjà ancré dans votre journée :</div>
      <div class="wbank">${cues.map(c => `<button class="lenchip" data-cue="${esc(c)}">${esc(c)}</button>`).join('')}</div>
      <input type="text" id="obc" placeholder="ou écrivez le vôtre…"><div class="row" style="margin-top:8px"><span class="small grow">Heure du rappel</span><input type="time" id="obt" value="${S.set.cueTime}" style="width:auto"></div></div>
    <div class="card"><b>3. Durée habituelle</b><div class="lenrow">${[5, 15, 30].map(x => `<button class="lenchip ${x === 15 ? 'on' : ''}" data-obl="${x}">${x} min</button>`).join('')}</div>
      <div class="switch"><span>Examen sur papier (écriture à la main)</span><input type="checkbox" id="obp" checked></div></div>`, () => { save(); render(); });
  const btn = $('[data-close]', m); btn.textContent = 'Commencer 加油！'; btn.className = 'bigbtn';
  $('#obd', m).onchange = e => { if (e.target.value) S.set.exam = e.target.value; };
  $('#obp', m).onchange = e => { S.set.paper = e.target.checked; };
  $('#obc', m).oninput = e => { S.set.cue = e.target.value.trim(); };
  $('#obt', m).onchange = e => { S.set.cueTime = e.target.value || '08:30'; };
  $$('[data-cue]', m).forEach(b => b.onclick = () => { S.set.cue = b.dataset.cue; $('#obc', m).value = b.dataset.cue; $$('[data-cue]', m).forEach(x => x.classList.toggle('on', x === b)); });
  $$('[data-obl]', m).forEach(b => b.onclick = () => { S.set.len = +b.dataset.obl; $$('[data-obl]', m).forEach(x => x.classList.toggle('on', x === b)); });
}

/* ---------- démarrage ---------- */
render();
onboarding();
setTimeout(() => { loadVoices(); FRVOICE = null; }, 600);
