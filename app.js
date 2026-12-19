/* Kurs OWPC – aplikacja jednoplikowa. Treść: content.json (budowana skryptem tools/build.py). */
'use strict';
const dcopy = x => x == null ? x : JSON.parse(JSON.stringify(x)); // dane z zapisu w chmurze są tylko do odczytu – pracujemy na kopii
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DAY = 864e5, LS = 'owpc-kurs-v1', GH = !!window.OWPC_GH;
const LET = 'abcd';
let D = null, CARDS = [], CI = {}, TOP = {}, ROUTE = '', RUN = null, SESS = null, QZ = null, TRN = null;
const now = () => Date.now();
const dayStart = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return +d; };
const fmtDate = t => new Date(t).toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' });
const fmtShort = t => new Date(t).toLocaleDateString('pl-PL', { day: 'numeric', month: 'short' });
const pct = (a, b) => b ? Math.round(100 * a / b) : 0;
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = (a, n) => shuffle(a).slice(0, n);
/* Wyjaśnienie w ramce: każda odpowiedź w osobnej linii z literą (poprawna – zielona), jak w kursie OWM (16 XII 2026) */
function exHTML(c) {
  const t = String(c.e || '');
  if (c.k !== 'mc') return `<p class="exp">${esc(t)}</p>`;
  if (/<[a-z\/]/i.test(t)) return `<div class="exp">${t}</div>`;
  const ok = new Set([...(c.ans || '')]), nO = (c.o || []).length || 4;
  const clean = x => {
    let y = x.trim().replace(/[;,]\s*$/, '');
    y = y.replace(/((?:,|\si|\soraz|\sa|\slub|\salbo)\s+)([a-d]) – /g, (w, pre, l) => LET.indexOf(l) < nO ? pre + '\u0001' + l + '\u0002' : w);
    if (!/[.!?…)]$/.test(y)) y += '.';
    return esc(y).replace(/\u0001([a-d])\u0002/g, '<b class="exi">$1</b> ').replace(/^(Stan na [^:]{3,20}:)/, '<b>$1</b>');
  };
  let h = '';
  for (const ln of t.split('\n').map(x => x.trim()).filter(Boolean)) {
    const re = /(^|[.;]\s+)((?:[a-d], )*[a-d]) – /g, m = []; let r;
    while ((r = re.exec(ln))) m.push({ at: r.index + r[1].length, len: r[0].length - r[1].length, l: r[2] });
    if (!m.length || m[0].l.split(', ').some(l => LET.indexOf(l) >= nO)) { h += `<p class="exp">${clean(ln)}</p>`; continue; }
    if (m[0].at > 0) h += `<p class="exp">${clean(ln.slice(0, m[0].at))}</p>`;
    const segs = m.map((x, i) => ({ l: x.l, body: ln.slice(x.at + x.len, i + 1 < m.length ? m[i + 1].at : ln.length) }));
    segs.sort((a, b) => a.l.charCodeAt(0) - b.l.charCodeAt(0));
    segs.forEach(x => { const good = x.l.split(', ').some(k => ok.has(k)); h += `<div class="exl${good ? ' good' : ''}"><b>${esc(x.l)}</b><span>${clean(x.body)}</span></div>`; });
  }
  return h;
}
const exBox = c => c.e ? `<div class="ex exbox"><div class="exh">Wyjaśnienie</div>${exHTML(c)}</div>` : '';
const uBox = c => c.u ? `<div class="note exbox uw"><div class="exh">Uwaga</div><div class="exp">${c.k === 'mc' ? c.u : esc(c.u)}</div></div>` : '';

const plural = (n, a, b, c) => n === 1 ? a : (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20)) ? b : c;
const fold = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l').replace(/<[^>]+>/g, ' ');
// błąd skryptu widoczny jako komunikat, a nie cicha awaria (zasada wspólna kursów)
let errShown = 0;
window.addEventListener('error', e => { if (!e || !e.message || /^Script error/.test(e.message) || /ResizeObserver/.test(e.message)) return; if (Date.now() - errShown < 8000) return; errShown = Date.now(); try { toast('Błąd aplikacji: ' + String(e.message).slice(0, 90) + ' – odśwież stronę; postęp jest zapisany.'); } catch (x) {} });
window.addEventListener('unhandledrejection', e => { const m = e && e.reason && (e.reason.message || String(e.reason)); if (!m || Date.now() - errShown < 8000 || /abort|network|fetch/i.test(m)) return; errShown = Date.now(); try { toast('Błąd aplikacji: ' + String(m).slice(0, 90)); } catch (x) {} });
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 2400); }

/* ---------- stan i zapis ---------- */
function blank() { return { cards: {}, tests: [], lessons: {}, sheets: {}, settings: { newPerDay: 'auto', ret: .9, maxIvl: 'auto', target: 'okr', _srs2: 1, _srs3: 1 }, day: { date: 0, newDone: 0 }, acc: {}, rej: {}, mapst: {}, upd: 0 }; }
function load() { try { const s = JSON.parse(localStorage.getItem(LS)); if (s && s.cards) return Object.assign(blank(), s); } catch (e) {} return blank(); }
let S = load();
function persist() { try { localStorage.setItem(LS, JSON.stringify(S)); } catch (e) {} }
const NSH = 6;
const SY = { db: null, uid: null, dirty: new Set(), timer: null, busy: false, state: 'pending' };   // state: pending → on / off
function shard(id) { let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h % NSH; }
const cver = v => Math.max(v.last || 0, v.cap || 0);
function touch(name) { SY.dirty.add(name); if (!SY.db) return; clearTimeout(SY.timer); SY.timer = setTimeout(flush, 2500); }
function save(cardId) { persist(); if (cardId) touch('c' + shard(cardId)); else touch('meta'); }
function docRef(name) { return SY.db.collection('data/users/' + SY.uid).doc('owpc_' + name); }
async function flush() {
  if (!SY.db || SY.busy || !SY.dirty.size) return;
  SY.busy = true;
  const names = [...SY.dirty]; SY.dirty.clear();
  try {
    for (const n of names) {
      if (n === 'meta') { const u = Date.now(); S.upd = u; persist(); await docRef('meta').set({ tests: S.tests.slice(-120), lessons: S.lessons, sheets: S.sheets, settings: S.settings, day: S.day, acc: S.acc, rej: S.rej || {}, mapst: S.mapst, upd: u }); }
      else { const i = +n.slice(1); const m = {}; for (const [id, v] of Object.entries(S.cards)) if (shard(id) === i) m[id] = v; await docRef(n).set({ m }); }
    }
    setSync(true);
  } catch (e) { names.forEach(n => SY.dirty.add(n)); setSync(false); }
  SY.busy = false;
  if (SY.dirty.size) { clearTimeout(SY.timer); SY.timer = setTimeout(flush, 4000); }
}
function setSync(on, final) {
  const prev = SY.state; if (on) SY.state = 'on'; else if (final) SY.state = 'off';
  if (prev !== SY.state) softRender();   // komunikat o kopii i tekst w ustawieniach zależą od stanu synchronizacji
  const el = $('#sync'); if (!el) return; el.classList.toggle('on', !!on); el.title = on ? 'Postęp zapisuje się na Twoim koncie (synchronizacja)' : 'Postęp zapisany tylko na tym urządzeniu'; }
async function syncInit() {
  setSync(false);
  if (!window.claude || typeof window.claude.use !== 'function') { setSync(false, true); return; }
  try {
    const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
    if (!db || !user) { setSync(false, true); return; }
    const uid = await user.id(); if (!uid) { setSync(false, true); return; }
    SY.db = db; SY.uid = uid; setSync(true);
    const err = () => setSync(false);
    for (let i = 0; i < NSH; i++) {
      docRef('c' + i).onSnapshot(s => {
        if (!s.exists) { touch('c' + i); return; }
        const r = (dcopy(s.data()) || {}).m || {}; let ch = false, local = false;
        for (const [id, v] of Object.entries(r)) { const l = S.cards[id]; if (!l || cver(v) > cver(l)) { S.cards[id] = v; ch = true; } }
        for (const [id, v] of Object.entries(S.cards)) if (shard(id) === i && (!r[id] || cver(v) > cver(r[id]))) local = true;
        if (ch) { persist(); softRender(); } if (local) touch('c' + i);
      }, err);
    }
    docRef('meta').onSnapshot(s => {
      if (!s.exists) { touch('meta'); return; }
      const m = dcopy(s.data()) || {}; let ch = false;
      const ids = new Set(S.tests.map(t => t.id));
      for (const t of m.tests || []) if (!ids.has(t.id)) { S.tests.push(t); ch = true; }
      S.tests.sort((a, b) => a.date - b.date);
      if (ch && CARDS.length) rescoreTests(true);
      for (const [k, v] of Object.entries(m.lessons || {})) if (!S.lessons[k]) { S.lessons[k] = v; ch = true; }
      S.rej = S.rej || {}; for (const [k, v] of Object.entries(m.rej || {})) { const cur = new Set(S.rej[k] || []); const n0 = cur.size; (v || []).forEach(x => cur.add(x)); if (cur.size !== n0) { S.rej[k] = [...cur]; ch = true; } }
      for (const [k, v] of Object.entries(m.acc || {})) { const cur = new Set(S.acc[k] || []); const n0 = cur.size; (v || []).forEach(x => cur.add(x)); if (cur.size !== n0) { S.acc[k] = [...cur]; ch = true; } }
      for (const [k, v] of Object.entries(m.mapst || {})) if (!S.mapst[k] || (v.t || 0) > (S.mapst[k].t || 0)) { S.mapst[k] = v; ch = true; }
      for (const [k, v] of Object.entries(m.sheets || {})) if (!S.sheets[k] || (v.date || 0) > (S.sheets[k].date || 0)) { S.sheets[k] = v; ch = true; }
      if ((m.upd || 0) > (S.upd || 0)) { if (m.settings) { S.settings = { ...S.settings, ...m.settings }; migSettings(); } if (m.day && m.day.date >= S.day.date) S.day = m.day; S.upd = m.upd; ch = true; }
      if (ch) { persist(); softRender(); }
    }, err);
  } catch (e) { setSync(false, true); }
}
let softT = null;
// odświeżenie po synchronizacji tylko w widokach „do oglądania” – nigdy w trakcie treningu, testu, sesji czy przeglądu wyniku
const SOFT_OK = ['', 'fiszki', 'testy', 'lekcje', 'analiza', 'arkusze', 'wiecej', 'ustawienia'];
function softRender() { clearTimeout(softT); softT = setTimeout(() => { const r = location.hash.slice(1).split('-')[0]; if (!RUN && !SESS && !QZ && !TRN && SOFT_OK.includes(r)) route(); }, 500); }

/* ---------- powtórki: FSRS-4.5 (jak w Anki), z przeniesieniem starych „pudełek” ---------- */
const FW = [0.4872, 1.4003, 3.7145, 13.8206, 5.1618, 1.2298, 0.8975, 0.031, 1.6474, 0.1367, 1.0461, 2.1072, 0.0793, 0.3246, 1.587, 0.2272, 2.8755];
const F_DECAY = -0.5, F_FACTOR = 19 / 81, GRADE = { bad: 1, mid: 2, ok: 3, easy: 4 };
const clampD = d => Math.min(10, Math.max(1, d));
const fR = (days, S) => Math.pow(1 + F_FACTOR * Math.max(0, days) / Math.max(.1, S), F_DECAY);
const fIvl = (S, r) => S / F_FACTOR * (Math.pow(r, 1 / F_DECAY) - 1);
const fD0 = g => clampD(FW[4] - (g - 3) * FW[5]);
const retention = () => S.settings.ret || .9;
function examDates() { return { okr: Date.parse(D.dates.okr + 'T10:00:00'), ctr: Date.parse(D.dates.ctr + 'T10:00:00') }; }
function nextExam(t) { const e = examDates(); if (t < e.okr) return e.okr; if (t < e.ctr) return e.ctr; return 0; }
function daysTo(ts, t = now()) { return Math.round((dayStart(ts) - dayStart(t)) / DAY); }
const OLDBOX = [.5, 1, 3, 7, 14, 30];
function migrate(st) { if (!st || st.S) return st; const n = st.n || 1, w = st.w || 0; return { ...st, S: OLDBOX[Math.min(5, st.b || 0)], D: clampD(4.5 + 4 * w / n), v: 2 }; }
const hashN = str => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
// Najdłuższy odstęp: przed etapem ok. 1/3 czasu do niego (np. 26 dni → 9 dni), ale nie mniej niż 5 dni – żeby powtórek nie było setki dziennie
/* Powtórki – model z kursu OZA: FSRS + kroki nauki w minutach + wybór „Odstępy” (jak często wracają karty). */
const LSTEPS = [1, 5, 20], RSTEPS = [5, 20], MINUTE = 60000;
const MODES = { x: [0.12, 2, 'intensywne (do 2 dni)'], vs: [0.2, 4, 'bardzo krótkie (do 4 dni)'], s: [0.3, 7, 'krótkie (do 7 dni)'], m: [0.5, 14, 'średnie (do 14 dni)'], std: [1, 365, 'standardowe FSRS'] };
const srsMode = () => S.settings && MODES[S.settings.mode] ? S.settings.mode : 'x';
const ivlOf = st => { const [mul, mx] = MODES[srsMode()]; return Math.max(1, Math.min(mx, Math.round(fIvl(st, 0.9) * mul))); };
function maxIvl() { return MODES[srsMode()][1]; }
function examCap(days, t, c) { const ex = nextExam(t), target = ex === examDates().okr ? 1 : 2; if (ex && (!c || lvlRank[c.lvl] <= target)) { const left = daysTo(ex, t); if (left > 1) return Math.min(days, left - 1); } return days; }
function schedule(st, res, t, c) {
  const g = GRADE[res] || 3; const old = migrate(st); let s = old ? { ...old } : null;
  const fresh = !s || !s.n; let el = 0, prevIvl = 0;
  if (!s) s = { n: 0, w: 0, S: FW[g - 1], D: fD0(g), v: 3 };
  else {
    el = (dayStart(t) - dayStart(s.last || t)) / DAY; prevIvl = Math.max(1, Math.round(((s.due || t) - (s.last || t)) / DAY));
    if (el >= 1) {
      const R = fR(el, s.S), Dd = s.D;
      if (g === 1) s.S = Math.min(s.S, FW[11] * Math.pow(Dd, -FW[12]) * (Math.pow(s.S + 1, FW[13]) - 1) * Math.exp(FW[14] * (1 - R)));
      else s.S = s.S * (1 + Math.exp(FW[8]) * (11 - Dd) * Math.pow(s.S, -FW[9]) * (Math.exp(FW[10] * (1 - R)) - 1) * (g === 2 ? FW[15] : 1) * (g === 4 ? FW[16] : 1));
    } else if (g === 1) s.S = Math.min(s.S, FW[0]);
    s.D = clampD(FW[7] * fD0(3) + (1 - FW[7]) * (s.D - FW[6] * (g - 3)));
  }
  s.n = (s.n || 0) + 1; if (g === 1) s.w = (s.w || 0) + 1; s.last = t; s.g = g; s.v = 3; delete s.b;
  // kroki nauki: nowa karta 1 → 5 → 20 min, pomylona 5 → 20 min; karta wraca w tej samej sesji
  const wasLrn = !!(old && old.lrn), rel = wasLrn ? !!old.rel : !fresh, steps = rel ? RSTEPS : LSTEPS, half = Math.round((steps[0] + steps[1]) / 2);
  const k = wasLrn ? Math.min(old.step || 0, steps.length - 1) : 0;
  let m = null;
  if (g === 1) { s.step = 0; m = steps[0]; }
  else if (fresh) { if (g === 2) { s.step = 0; m = half; } else if (g === 3) { s.step = 1; m = steps[1]; } }
  else if (wasLrn) { if (g === 2) { s.step = k; m = k === 0 ? half : Math.round(steps[k] * 1.5); } else if (g === 3 && k + 1 < steps.length) { s.step = k + 1; m = steps[k + 1]; } }
  if (m !== null) { s.lrn = 1; if (rel) s.rel = 1; else delete s.rel; s.due = t + m * MINUTE; return s; }
  delete s.step; delete s.rel; delete s.lrn;
  let days;
  if (fresh) days = Math.min(2, ivlOf(s.S));                                        // nowa karta oceniona „Łatwe”
  else if (wasLrn) days = rel ? Math.min(ivlOf(s.S), g === 4 ? 2 : 1) : g === 4 ? Math.min(3, Math.max(2, ivlOf(s.S))) : 1;
  else {
    days = ivlOf(s.S);
    if (el >= 1) {                                                                  // kolejność odstępów: trudne < dobrze < łatwe
      const R = fR(el, old.S), rec = gg => old.S * (1 + Math.exp(FW[8]) * (11 - old.D) * Math.pow(old.S, -FW[9]) * (Math.exp(FW[10] * (1 - R)) - 1) * (gg === 2 ? FW[15] : 1) * (gg === 4 ? FW[16] : 1));
      if (g === 3) days = Math.max(days, ivlOf(rec(2)) + 1); if (g === 4) days = Math.max(days, ivlOf(rec(2)) + 2, ivlOf(rec(3)) + 1);
    }
    days = Math.min(days, maxIvl());
  }
  days = Math.max(1, examCap(days, t, c));
  s.due = dayStart(t) + days * DAY; return s;
}
// po skróceniu odstępów karty zaplanowane dalej, niż pozwala tryb, wracają wcześniej
function capExisting() {
  let k = 0;
  for (const [id, raw] of Object.entries(S.cards)) {
    const st = migrate(raw); if (!st || !st.due || st.lrn || !st.last || !st.S) continue;
    const iv = Math.max(1, examCap(ivlOf(st.S), st.last, CI[id])), due = dayStart(st.last) + iv * DAY;
    if (st.due > due + DAY / 2) { S.cards[id] = { ...st, due }; touch('c' + shard(id)); k++; }
  }
  if (k) persist(); return k;
}
function srsReschedule() { try { return capExisting(); } catch (e) { return 0; } }
function srsModeHTML() { return `<label class="srsmode" style="display:flex;flex-direction:column;gap:4px;max-width:340px;margin:10px 0 14px"><span class="small muted">Odstępy między powtórkami</span><select data-srsmode>${Object.entries(MODES).map(([k, v]) => `<option value="${k}" ${srsMode() === k ? 'selected' : ''}>${v[2]}</option>`).join('')}</select></label>`; }
document.addEventListener('change', e => { const el = e.target && e.target.closest ? e.target.closest('select[data-srsmode]') : null; if (!el) return; S.settings.mode = el.value; const n = srsReschedule(); save(); touch('meta'); toast('Odstępy: ' + MODES[srsMode()][2] + (n ? ` – przybliżono kart: ${n}` : '')); if (location.hash === '#fiszki') window.dispatchEvent(new Event('hashchange')); });
const isDue = (s, t) => s && s.due <= dayStart(t) + DAY - 1;
const mastered = s => { const m = migrate(s); return !!(m && m.S >= 14); };
const recall = (s, t = now()) => { const m = migrate(s); return m ? fR((t - (m.last || t)) / DAY, m.S) : 0; };
function ivlLabel(st, res, c) { const t = now(), n = schedule(st, res, t, c); if (n.lrn) return `${Math.max(1, Math.round((n.due - t) / 60000))} min`; const d = Math.round((n.due - dayStart(t)) / DAY); return d <= 1 ? '1 dzień' : d < 31 ? `${d} dni` : d < 365 ? `${Math.round(d / 30)} mies.` : 'rok'; }
function rollDay() { const d = dayStart(now()); if (S.day.date !== d) { S.day = { date: d, newDone: 0 }; } }
function planNew(filter) { const t = now(), ex = nextExam(t); let fresh = 0; for (const c of CARDS) { if (filter && !filter(c)) continue; if (!S.cards[c.id]) fresh++; } const days = ex ? Math.max(1, daysTo(ex, t) - 4) : 60; return { fresh, days, per: Math.ceil(fresh / days) }; }
function forecast(filter, n = 7) { const t0 = dayStart(now()); const out = Array(n).fill(0); for (const c of CARDS) { if (filter && !filter(c)) continue; const s = S.cards[c.id]; if (!s) continue; const d = Math.max(0, Math.floor((s.due - t0) / DAY)); if (d < n) out[d]++; } return out; }

/* ---------- budowa kart ---------- */
const POOLS = {
  szk: { n: 'Testy szkolne 2013–2025', d: '540 pytań wielokrotnego wyboru z 13 edycji (dział I)', lvl: 'szk' },
  okr1: { n: 'Testy okręgowe cz. I', d: '540 pytań wielokrotnego wyboru (działy I–II)', lvl: 'okr' },
  okr2: { n: 'Zadania otwarte – okręgowy cz. II', d: 'wszystkie 13 arkuszy cz. II rozbite na pytania z kluczem', lvl: 'okr' },
  new: { n: 'Nowe pytania (stan 2026)', d: 'aktualni szefowie instytucji, liczby, przepisy – sprawdzone w X–XI 2026', lvl: 'okr' },
  bc: { n: 'Pojęcia, Konstytucja, osoby', d: 'karty pojęć, skrótów, liczb i zdjęć', lvl: 'okr' },
  map: { n: 'Mapa Europy i siedziby', d: 'numery z mapy olimpijskiej, stolice, lata wejścia do NATO i UE, siedziby instytucji', lvl: 'okr' },
  qz: { n: 'Quizy finałowe 2014–2025', d: '900 pytań ustnych z III części etapu centralnego', lvl: 'ctr' },
  ctr: { n: 'Zadania etapu centralnego', d: 'cz. I i II stopnia centralnego rozbite na pytania', lvl: 'ctr' },
  aut: { n: 'Pytania autorskie – prognoza 2026/27', d: 'nowe pytania i zadania ułożone według schematów z lat 2013–2025: rocznice, aktualności, „pewniaki”, KPP', lvl: 'okr' },
  kpp: { n: 'Karta praw podstawowych UE', d: 'program zmienny XIV edycji: 54 artykuły (cytaty, tematy, tytuły), preambuła, moc prawna, historia', lvl: 'ctr' },
};
function buildCards() {
  const C = [];
  for (const m of D.mc) C.push({ ...m, k: 'mc', ans: m.k, pool: m.st === 'szk' ? 'szk' : m.st === 'okr1' ? 'okr1' : m.st === 'aut' ? 'aut' : (m.t === 'KPP' ? 'kpp' : 'new'), lvl: m.st === 'szk' ? 'szk' : m.st === 'okr1' ? 'okr' : (m.lvl || 'szk') });
  const TXM = {}; for (const t of D.tasks || []) if (t.tx) TXM[t.sid + '|' + t.no] = t.tx;
  for (const o of D.op) C.push({ ...o, ctx: TXM[o.sid + '|' + o.no], k: 'op', pool: o.st === 'okr2' ? 'okr2' : o.st === 'aut' ? 'aut' : 'ctr', lvl: o.st === 'okr2' ? 'okr' : o.st === 'aut' ? (o.lvl || 'okr') : 'ctr', src: sheetLabel(o.sid) + ' · zad. ' + o.no + ' – ' + o.tt, mapimg: o.ty === 'mapa' && o.st === 'aut' ? 1 : 0 });
  for (const q of D.qz) C.push({ id: q.id, k: 'qz', pool: 'qz', lvl: 'ctr', t: q.t, q: q.q, a: q.a, u: q.u, cat: q.cat, ed: q.ed, src: `Quiz finałowy ${q.ed} OWPC (${q.yr}), kat. ${q.cn}: ${q.cat}` });
  for (const b of D.basic) C.push({ id: b.id, k: 'bc', pool: b.lvl === 'ctr' ? 'kpp' : 'bc', lvl: b.lvl, t: b.t, q: b.f, a: b.b, e: b.x, img: b.img, l: b.l, tg: b.tg || [] });
  if (D.kpp) {
    for (const a of D.kpp.arts) {
      C.push({ id: 'K-A' + a.n, k: 'bc', pool: 'kpp', lvl: 'ctr', t: 'KPP', q: `KPP UE – art. ${a.n}: jaki ma tytuł i co gwarantuje?`, a: `„${a.title}” (tytuł ${a.tyt} – ${a.tytn})`, e: a.key });
      C.push({ id: 'K-T' + a.n, k: 'bc', pool: 'kpp', lvl: 'ctr', t: 'KPP', q: `KPP UE: w którym artykule i tytule jest „${a.title}”?`, a: `art. ${a.n}, tytuł ${a.tyt} – ${a.tytn}`, e: a.key });
    }
    D.kpp.facts.forEach((f, i) => C.push({ id: 'K-F' + (i + 1), k: 'bc', pool: 'kpp', lvl: 'ctr', t: 'KPP', q: f.q, a: f.a, e: '' }));
    if (D.kpp_drill) D.kpp_drill.forEach(x => C.push({ id: x.id, k: 'bc', pool: 'kpp', lvl: 'ctr', t: 'KPP', q: x.q, a: x.a, e: x.e, tg: ['kpp', x.g] }));
  }
  if (D.mapa) {
    for (const s of D.mapa.states) {
      C.push({ id: 'M-N' + s.n, k: 'bc', pool: 'map', lvl: 'okr', t: 'MAP', q: `Państwo nr ${s.n} (${s.n > 46 ? 'mapa kursu' : 'mapa olimpijska'}) – podaj nazwę i stolicę.`, a: `${s.name} – ${s.cap}`, e: accLine(s), mapimg: 1 });
      C.push({ id: 'M-S' + s.n, k: 'bc', pool: 'map', lvl: 'okr', t: 'MAP', q: `${s.name}: numer na mapie, stolica, rok wejścia do NATO i do Wspólnot/UE?`, a: `nr ${s.n}; ${s.cap}; NATO: ${s.nato || 'nie należy'}; UE: ${s.ue || (s.cand ? 'kandydat' : 'nie należy')}`, e: s.note || '', mapimg: 1 });
    }
    D.mapa.seats.forEach((s, i) => C.push({ id: 'M-X' + (i + 1), k: 'bc', pool: 'map', lvl: 'okr', t: 'MAP', q: `${s.org.replace(/ – /g, ': ')} – w jakim mieście ma siedzibę? Podaj też państwo i jego numer na mapie.`, a: `${s.city}; ${(D.mapa.states.find(x => x.n === s.n) || {}).name || ''} (nr ${s.n})`, e: '' }));
  }
  // pola odpowiedzi kart mapy (interaktywne testy)
  if (D.mapa) for (const c of C) {
    const m = /^M-([NSX])(\d+)$/.exec(c.id); if (!m) continue;
    if (m[1] === 'X') { const x = D.mapa.seats[+m[2] - 1], st = stN(x.n) || {}; c.f = [{ l: 'miasto', k: [x.city], m: 'txt' }, { l: 'państwo', k: st.names || [st.name], m: 'txt' }, { l: 'nr na mapie', k: [String(x.n)], m: 'map' }]; continue; }
    const st = stN(m[2]); if (!st) continue;
    if (m[1] === 'N') c.f = [{ l: 'państwo', k: st.names || [st.name], m: 'txt' }, { l: 'stolica', k: st.caps || [st.cap], m: 'txt' }];
    else c.f = [{ l: 'nr na mapie', k: [String(st.n)], m: 'map' }, { l: 'stolica', k: st.caps || [st.cap], m: 'txt' }, { l: 'rok wejścia do NATO', k: st.nato ? ((st.org && st.org.nato.a) || [String(st.nato)]).filter(x => x !== 'nie') : ['nie należy'], m: st.nato ? 'num' : 'txt' }, { l: 'rok wejścia do Wspólnot / UE', k: st.ue ? ((st.org && st.org.ue.a) || [String(st.ue)]).filter(x => x !== 'nie' && x !== 'kandydat') : [st.cand ? 'nie należy (kandydat)' : 'nie należy'], m: st.ue ? 'num' : 'txt' }];
  }
  CARDS = C; CI = {}; for (const c of C) CI[c.id] = c; SHEETS = null; TASKX = null;
}
function accLine(s) { return `NATO: ${s.nato || 'nie'} · Wspólnoty/UE: ${s.ue || (s.cand ? 'kandydat' : 'nie')} · Rada Europy: ${s.re || 'nie'}${s.note ? ' · ' + s.note : ''}`; }
function sheetLabel(sid) { const [y, p, q] = sid.split('_'); if (p === 'aut') return 'Zadanie autorskie – prognoza XIV OWPC (2026/27), wzór: ' + ({ okr: 'okręgowy cz. II', okr3: 'okręgowy cz. II (zestaw 2)', map: 'okręgowy cz. II – część z mapą', src: 'okręgowy cz. II – teksty źródłowe', ctr: 'centralny cz. I', kpp: 'centralny cz. II (KPP UE)', kpp2: 'centralny cz. II (KPP UE) – zestaw A', kpp3: 'centralny cz. II (KPP UE) – zestaw B', kpp4: 'centralny cz. II (KPP UE) – zestaw C', kpp5: 'centralny cz. II (KPP UE) – zestaw D', kpp6: 'centralny cz. II (KPP UE) – zestaw E', kpp7: 'centralny cz. II (KPP UE) – zestaw F' }[q] || ''); const ed = { 2013: 'I', 2014: 'II', 2015: 'III', 2016: 'IV', 2017: 'V', 2018: 'VI', 2019: 'VII', 2020: 'VIII', 2021: 'IX', 2022: 'X', 2023: 'XI', 2024: 'XII', 2025: 'XIII' }[y]; return `${{ okr2: 'Okręgowy cz. II', ctr1: 'Centralny cz. I', ctr2: 'Centralny cz. II' }[p]} ${ed} OWPC (${y}/${String(+y.slice(2) + 1).padStart(2, '0')})`; }
const lvlRank = { szk: 0, okr: 1, ctr: 2 };

/* ---------- nawigacja ---------- */
const NAV = [
  ['', 'Start', '<path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z"/>'],
  ['analiza', 'Analiza', '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'],
  ['lekcje', 'Lekcje', '<path d="M4 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4zM20 4h-7a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h8z"/>'],
  ['fiszki', 'Fiszki', '<rect x="3" y="6" width="14" height="14" rx="2"/><path d="M7 2h12a2 2 0 0 1 2 2v12"/>'],
  ['testy', 'Testy', '<path d="M9 11l2 2 4-4M5 3h14v18H5z"/>'],
  ['mapa', 'Mapa', '<path d="M9 3 3 6v15l6-3 6 3 6-3V3l-6 3zM9 3v15M15 6v15"/>'],
  ['szukaj', 'Szukaj', '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>'],
];
const svg = p => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
function navHTML() {
  const cur = (location.hash.replace(/^#\/?/, '').split(/[-/]/)[0] || ''); 
  const map = { schematy: 'analiza', lekcja: 'lekcje', sesja: 'fiszki', test: 'testy', trening: 'testy', wynik: 'testy', arkusz: 'testy', arkusze: 'testy', quiz: 'testy' };
  const act = map[cur] ?? cur;
  $('#tabs').innerHTML = NAV.map(([h, n]) => `<a href="#${h}" class="${act === h ? 'on' : ''}">${n}</a>`).join('');
  const nv = k => NAV.find(n => n[0] === k); const bot = [nv(''), nv('lekcje'), nv('fiszki'), nv('testy'), ['wiecej', 'Więcej', '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>']];
  $('#bottom').innerHTML = bot.map(([h, n, p]) => `<a href="#${h}" class="${act === h || (h === 'wiecej' && ['analiza', 'mapa', 'szukaj', 'wiecej', 'schematy'].includes(act)) ? 'on' : ''}">${svg(p)}<span>${n}</span></a>`).join('');
}
function route() {
  const h = location.hash.replace(/^#\/?/, ''); const parts = h.split(/[-/]/); const p = parts[0] === 'start' ? '' : parts[0]; const a = parts[1], b = parts.slice(2).join('-');
  if (RUN && p !== 'test') pauseRun();   // wyjście z testu = pauza (test zapisany, do wznowienia)
  if (p !== 'quiz') { if (QZ && QZ.timer) clearInterval(QZ.timer); QZ = null; }
  if (p !== 'sesja') SESS = null;
  if (p !== 'trening') TRN = null;
  ROUTE = h; navHTML(); $('#app').onclick = null;
  const app = $('#app');
  const V = { '': vHome, analiza: vAnaliza, lekcje: vLekcje, lekcja: vLekcja, fiszki: vFiszki, sesja: vSesja, testy: vTesty, trening: vTrening, test: vTest, wynik: vWynik, quiz: vQuiz, arkusze: vArkusze, arkusz: vArkusz, mapa: vMapa, szukaj: vSzukaj, wiecej: vWiecej, ustawienia: vUstawienia, schematy: vSchematy };
  (V[p] || vHome)(app, a, b);
  if (!p || !['sesja', 'test', 'quiz'].includes(p)) window.scrollTo(0, 0);
}
function ask(msg, yes, onYes) {
  const d = document.createElement('div'); d.className = 'modal';
  d.innerHTML = `<div class="mbox" role="dialog" aria-modal="true"><p>${esc(msg)}</p><div class="row" style="justify-content:flex-end"><button class="btn" data-x="0">Anuluj</button><button class="btn red" data-x="1">${esc(yes)}</button></div></div>`;
  document.body.appendChild(d); const close = () => d.remove();
  d.onclick = e => { const x = e.target.dataset.x; if (e.target === d || x === '0') close(); if (x === '1') { close(); onYes(); } };
  d.querySelector('[data-x="1"]').focus();
}
function stopRun() { if (RUN && RUN.timer) clearInterval(RUN.timer); RUN = null; }
const go = h => { location.hash = h; };

/* ---------- START ---------- */
function stats(filter) {
  const t = now(); let total = 0, seen = 0, mast = 0, due = 0;
  for (const c of CARDS) { if (filter && !filter(c)) continue; total++; const s = S.cards[c.id]; if (s) { seen++; if (mastered(s)) mast++; if (isDue(s, t)) due++; } }
  return { total, seen, mast, due };
}
function vHome(app) {
  rollDay();
  const e = examDates(), t = now();
  const dOkr = daysTo(e.okr, t), dCtr = daysTo(e.ctr, t);
  const okrPhase = dOkr >= 0;
  const st = stats(c => lvlRank[c.lvl] <= (okrPhase ? 1 : 2));
  const lastT = S.tests.slice(-3).reverse();
  const lessonsDone = Object.keys(S.lessons).length;
  app.innerHTML = `
  <section class="hero">
    <div>
      <div class="eyebrow">Olimpiada Wiedzy o Prawach Człowieka w Świecie Współczesnym · COPTIOSH</div>
      <h1>Kurs na <em>pierwsze miejsce</em> w XIV edycji</h1>
      <p class="lead">Wszystkie arkusze z 13 edycji (szkolne, okręgowe i centralne) do rozwiązania na ekranie i jako fiszki z kluczem i wyjaśnieniem, spis powtarzających się schematów pytań, lekcje według programu, generator testów w formacie każdego etapu.</p>
      <div class="row"><a class="btn pri big" href="#sesja">Powtórka na dziś</a><a class="btn big" href="#testy">Test próbny</a><a class="btn big" href="#analiza">Co jest na którym etapie</a></div>
    </div>
    <div class="count">
      <div class="k">${okrPhase ? 'Stopień okręgowy' : 'Stopień centralny'}</div>
      <div class="big">${okrPhase ? (dOkr > 0 ? dOkr : 'dziś') : (dCtr > 0 ? dCtr : 'dziś')}<small>${(okrPhase ? dOkr : dCtr) > 0 ? plural(okrPhase ? dOkr : dCtr, 'dzień', 'dni', 'dni') : ''}</small></div>
      <div class="r"><span>${okrPhase ? 'sobota 19 XII 2026: cz. I 10.00, cz. II do 13.30' : 'sobota 5 VI 2027'}</span></div>
      <div class="r"><span>Lista do finału</span><b>5 III 2027</b></div>
      <div class="r"><span>Finał (cz. I, II i quiz)</span><b>5 VI 2027</b></div>
    </div>
  </section>
  <div class="grid g4" style="margin-top:16px">
    <div class="card kpi"><div class="n">${st.due}</div><div class="l">kart do powtórki dziś</div></div>
    <div class="card kpi"><div class="n">${st.seen}<span class="small muted"> / ${st.total}</span></div><div class="l">kart przerobionych ${okrPhase ? '(zakres okręgowy)' : ''}</div><div class="bar" style="margin-top:8px"><i style="width:${pct(st.seen, st.total)}%"></i></div></div>
    <div class="card kpi"><div class="n">${st.mast}</div><div class="l">kart opanowanych (odstęp ≥ 14 dni)</div></div>
    <div class="card kpi"><div class="n">${lessonsDone}<span class="small muted"> / ${D.lessons.filter(l => !l.hidden).length}</span></div><div class="l">lekcji przeczytanych</div></div>
  </div>
  ${runBanner()}
  ${backupHTML()}
  ${todayHTML()}
  <h2>Plan do etapu okręgowego</h2>
  ${planHTML(dOkr)}
  <h2>Na skróty</h2>
  <div class="grid g3">
    <a class="tile" href="#schematy"><b>Schematy pytań</b><span>co się powtarza w arkuszach 2013–2025: ${D.schemy ? D.schemy.sch.length : ''} schematów, ściąga z kluczem i test z każdego</span></a>
    <a class="tile" href="#lekcje"><b>Lekcje i ściągi</b><span>${D.lessons.filter(l => !l.hidden).length} lekcji według działów I–III programu i programu zmiennego (KPP UE)</span></a>
    <a class="tile" href="#fiszki"><b>Fiszki z arkuszy</b><span>${CARDS.length} kart: pytanie z odpowiedziami na froncie, poprawna odpowiedź i wyjaśnienie na odwrocie</span></a>
    <a class="tile" href="#testy"><b>Generator testów</b><span>szkolny, okręgowy cz. I i II, centralny cz. I i II, quiz finałowy na czas</span></a>
    <a class="tile" href="#testy"><b>Arkusze archiwalne</b><span>wszystkie ${allSheets().filter(s => s.part !== 'aut').length} oryginalne arkusze olimpiady z lat 2013–2025 do rozwiązania na ekranie, z zegarem i odpowiedziami</span></a>
    <a class="tile" href="#mapa"><b>Mapa Europy</b><span>mapa w numeracji z arkuszy olimpiady; trening: stolice i lata wejścia do NATO, UE, RE, euro, Schengen, ONZ</span></a>
    <a class="tile" href="#analiza"><b>Analiza etapów</b><span>co i jakie zadania są na okręgowym, a co na centralnym</span></a>
    <a class="tile" href="#lekcja-L29"><b>Prognoza 2026/27</b><span>tendencje z 13 edycji i ${CARDS.filter(c => c.pool === 'aut').length} pytań i zadań autorskich (rocznice, aktualności, KPP)</span></a>
    <a class="tile" href="#sesja-p-aut"><b>Fiszki: prognoza</b><span>pytania autorskie w formacie testu i zadań otwartych każdego etapu</span></a>
  </div>
  ${lastT.length ? `<h2>Ostatnie testy</h2><div class="card">${lastT.map(testRow).join('')}</div>` : ''}
  <p class="small muted" style="margin-top:28px">Stan materiałów: ${fmtDate(Date.parse(D.built))}. Fakty bieżące (szefowie instytucji, liczby państw, ratyfikacje) sprawdzone 13–18 XII 2026 r. na stronach urzędowych – pytania o „obecny stan” w testach pytają o stan na ten dzień, a klucz z roku testu jest w notce „Uwaga”.</p>`;
  bindBanner(app);
}
/* ---------- plan dnia: najsłabsze tematy ważone częstością na etapie ---------- */
function weakTopics() {
  const t0 = now(), ex = nextExam(t0), target = ex === examDates().okr ? 1 : 2;
  const A = {};
  const get = t => A[t] || (A[t] = { t, w: 0, n: 0, ok: 0, tot: 0, seen: 0 });
  for (const c of CARDS) {
    if (lvlRank[c.lvl] > target || c.t === 'MAP' || !TOP[c.t]) continue;
    const a = get(c.t); a.tot++;
    const y = +String(c.yr || c.sid || '').slice(0, 4);
    if ((c.pool === 'okr1' || c.pool === 'okr2' || (target === 2 && c.pool === 'ctr')) && y >= 2021) a.w++;
    const st = S.cards[c.id];
    if (st) { a.seen++; a.n++; if ((st.g || (st.b > 0 ? 3 : 1)) > 1) a.ok++; }
  }
  const lim = t0 - 45 * DAY;
  for (const tt of S.tests) if (tt.date >= lim) for (const r of tt.res || []) { const c = CI[r.id]; if (!c || !A[c.t]) continue; A[c.t].n++; if (r.pts >= 1) A[c.t].ok++; }
  const W = Math.max(1, ...Object.values(A).map(a => a.w));
  return Object.values(A).filter(a => a.tot >= 8).map(a => {
    const acc = (a.ok + 1) / (a.n + 2), cov = a.seen / a.tot, imp = .25 + a.w / W;
    return { ...a, acc, cov, pri: imp * (.6 * (1 - acc) + .4 * (1 - cov)) };
  }).sort((x, y) => y.pri - x.pri);
}
function backupHTML() {
  if (SY.db || SY.state !== 'off') return '';   // komunikat tylko gdy wiadomo, że synchronizacji nie ma (np. wersja z GitHuba)
  const seen = Object.keys(S.cards).length + S.tests.length; if (seen < 20) return '';
  const d = S.lastExport ? Math.floor((now() - S.lastExport) / DAY) : null; if (d !== null && d < 7) return '';
  return `<div class="callout noprint" style="margin-top:16px"><b>Postęp jest zapisany tylko w tej przeglądarce.</b> ${d === null ? 'Nie masz jeszcze kopii.' : `Ostatnia kopia: ${d} dni temu.`} Pobierz kopię raz w tygodniu – przyda się, gdy przeglądarka wyczyści dane (np. Safari po kilku dniach bez wizyty) albo zechcesz uczyć się na innym urządzeniu. <a href="#ustawienia">Ustawienia → Pobierz kopię</a>${GH ? ' · na telefonie dodaj kurs do ekranu początkowego – wtedy dane są bezpieczniejsze i kurs działa offline.' : ''}</div>`;
}
function todayHTML() {
  rollDay();
  const t0 = now(), ex = nextExam(t0); if (!ex) return '';
  const target = ex === examDates().okr ? 1 : 2, inScope = c => lvlRank[c.lvl] <= target;
  const st = stats(inScope), lim = newLimit(), leftNew = Math.max(0, lim - S.day.newDone);
  const wk = weakTopics(), top = wk.slice(0, 2), today = dayStart(t0);
  const did = k => S.tests.some(x => x.date >= today && (k === 'mini' ? /^Mini-test/.test(x.title) : x.kind === k));
  const lastOf = k => { const L = S.tests.filter(x => x.kind === k); return L.length ? Math.floor((today - dayStart(L[L.length - 1].date)) / DAY) : null; };
  const L = D.lessons.filter(l => !l.hidden && (l.t || []).includes(top[0] && top[0].t)).sort((a, b) => (S.lessons[a.id] || 0) - (S.lessons[b.id] || 0))[0];
  const items = [];
  items.push({ ok: st.due === 0 && leftNew === 0, h: `Fiszki: ${st.due} ${plural(st.due, 'powtórka', 'powtórki', 'powtórek')} + do ${leftNew} nowych`, d: `ok. ${Math.max(5, Math.round((st.due + leftNew) * 9 / 60))} min · najpierw zakres ${target === 1 ? 'okręgowy' : 'centralny'}`, a: `<a class="btn sm pri" href="#sesja">Zacznij</a>` });
  if (top.length) items.push({ ok: did('mini'), h: `Mini-test z najsłabszych tematów: ${top.map(x => tname(x.t)).join(' + ')}`, d: '15 pytań (testowe i otwarte) · 15 min', a: `<button class="btn sm" id="miniT">Zacznij</button>` });
  if (L) items.push({ ok: S.lessons[L.id] && S.lessons[L.id] >= today, h: `Lekcja: ${esc(L.title)}`, d: `${S.lessons[L.id] ? 'powtórz ściągę' : 'jeszcze nieprzeczytana'} · ok. ${L.min} min`, a: `<a class="btn sm" href="#lekcja-${L.id}">Otwórz</a>` });
  if (target === 1) {
    const l1 = lastOf('okr1'), sims = S.tests.filter(x => x.sim && x.part === 2 && x.date >= today - 6 * DAY).length;
    if (!sims && (l1 === null || l1 >= 3)) items.push({ ok: false, h: l1 === null ? 'Pierwszy test „Okręgowy cz. I” (40 min)' : `Test „Okręgowy cz. I” – ostatni ${l1} ${plural(l1, 'dzień', 'dni', 'dni')} temu`, d: 'co 3 dni, na czas', a: `<button class="btn sm" data-pre="okr1">Zacznij</button>` });
    const dO = daysTo(examDates().okr, t0);
    if (!sims && dO >= 1) items.push({ ok: false, h: dO === 1 ? 'Pełna symulacja okręgowego – dziś, ostatnia przed etapem' : 'Pełna symulacja okręgowego w tym tygodniu', d: dO === 1 ? 'cz. I + cz. II, 80 min – najlepiej o 10.00, o tej samej porze co jutro' : 'cz. I + cz. II, 80 min – najlepiej o 10.00, jak w dniu etapu', a: `<button class="btn sm" data-pre="okrsim">Zacznij</button>` });
  } else {
    const l = lastOf('ctr1'); if (l === null || l >= 5) items.push({ ok: false, h: 'Test „Centralny cz. I”', d: 'mapa + zadania, 50 min', a: `<button class="btn sm" data-pre="ctr1">Zacznij</button>` });
  }
  setTimeout(() => {
    const m = $('#miniT'); if (m) m.onclick = () => startTest({ kind: 'custom', title: 'Mini-test: ' + top.map(x => tname(x.t)).join(' + '), pool: 'mcop', topics: top.map(x => x.t), n: 15, mins: 15 });
    $$('[data-pre]').forEach(b => b.onclick = () => startTest({ ...PRESETS.find(x => x.kind === b.dataset.pre) }));
  }, 0);
  return `<h2>Dziś</h2><div class="grid g2 today"><div class="card">${items.map(i => `<div class="titem ${i.ok ? 'done' : ''}"><span class="tick">${i.ok ? '✓' : ''}</span><span><b>${i.h}</b><br><span class="small muted">${i.d}</span></span><span>${i.ok ? '' : i.a}</span></div>`).join('')}</div>
  <div class="card"><h3 style="margin-top:0">Tematy do podciągnięcia</h3>${wk.slice(0, 6).map(a => `<div class="wkt"><span class="lbl">${esc(tname(a.t))}</span><span class="t"><i style="width:${a.n ? Math.round(a.acc * 100) : 0}%"></i></span><span class="mono small">${a.n ? Math.round(a.acc * 100) + '%' : '–'} · ${Math.round(a.cov * 100)}% przer.</span></div>`).join('')}
  <p class="small muted" style="margin:8px 0 0">Kolejność: skuteczność w fiszkach i testach (ostatnie 45 dni) i to, ile kart tematu jeszcze nie widziałeś – ważone tym, jak często temat był na ${target === 1 ? 'okręgowym' : 'centralnym'} w latach 2021–2025.</p></div></div>`;
}
function planHTML(dOkr) {
  const rows = [
    ['14–22 XI', 'Analiza etapów + lekcje działu II (sądy, UE i NATO, demokracja, prawa dziecka, komitety). Codziennie nowe fiszki w liczbie wyliczonej automatycznie (tak, by zdążyć przed 19 XII) – sekcja „Dziś”.', ['analiza', 'lekcje']],
    ['23 XI – 6 XII', 'Zadania otwarte cz. II (wszystkie 13 arkuszy) + mapa. Co 3 dni test „Okręgowy cz. I” (40 min), raz w tygodniu pełna symulacja (cz. I + cz. II).', ['fiszki', 'testy']],
    ['7–15 XII', 'Powtórki, tylko błędy i pułapki. Dwa pełne arkusze cz. II na czas. Przegląd aktualności i szefów instytucji.', ['testy', 'arkusze']],
    ['16–18 XII', 'Lekkie powtórki, ściągi: komitety traktatowe, Konstytucja (artykuły), lata dokumentów, NATO/UE, siedziby.', ['lekcje']],
    ['19 XII', 'Etap okręgowy. Cz. I: 40 pytań, każde 0/1 – zaznacz wszystkie poprawne i wpisz ich liczbę w kratce.', []],
  ];
  // okresy planu: minione – wyszarzone, bieżący – wyróżniony
  const T0 = dayStart(now()), Y = new Date(examDates().okr).getFullYear(), dt = (m, d) => new Date(Y, m - 1, d).getTime();
  const span = [[dt(11, 14), dt(11, 22)], [dt(11, 23), dt(12, 6)], [dt(12, 7), dt(12, 15)], [dt(12, 16), dt(12, 18)], [dt(12, 19), dt(12, 19)]];
  const cls = i => span[i] ? (span[i][1] < T0 ? 'past' : span[i][0] <= T0 ? 'now' : '') : '';
  return `<div class="card"><table class="plantab"><tbody>${rows.map((r, i) => `<tr class="${cls(i)}"><td class="mono" style="white-space:nowrap;width:120px">${r[0]}${cls(i) === 'now' ? '<br><span class="plnow">teraz</span>' : ''}</td><td>${r[1]}</td><td style="width:1%;white-space:nowrap">${r[2].map(x => `<a class="btn sm" href="#${x === 'arkusze' ? 'testy' : x}">${(NAV.find(n => n[0] === x) || [x, { arkusze: 'Arkusze', quiz: 'Quiz' }[x] || x])[1]}</a>`).join(' ')}</td></tr>`).join('')}</tbody></table>
  <p class="small muted" style="margin:10px 0 0">Po 19 XII plan przełącza się na etap centralny: dział III, KPP UE (40 pkt w cz. II!) i quiz finałowy.</p></div>`;
}
function testRow(t) { return `<div class="row between" style="padding:8px 0;border-bottom:1px solid var(--line)"><span><b>${esc(t.title)}</b> <span class="muted small">· ${fmtShort(t.date)}</span></span><span class="mono">${fmtPts(t.score)} / ${fmtPts(t.max)} pkt</span></div>`; }
const fmtPts = x => Number.isInteger(x) ? x : x.toFixed(1).replace('.', ',');

/* ---------- ANALIZA ---------- */
function bars(rows, max, cls = 'c1', unit = '') {
  return rows.map(([lbl, v, v2]) => `<div class="hb"><span class="lbl" title="${esc(lbl)}">${esc(lbl)}</span><span class="t"><i class="${cls}" style="width:${pct(v, max)}%"></i>${v2 != null ? `<i class="c2" style="width:${pct(v2, max)}%"></i>` : ''}</span><span class="num mono small">${fmtPts(v)}${v2 != null ? '/' + fmtPts(v2) : ''}${unit}</span></div>`).join('');
}
const tname = c => (TOP[c] || {}).n || c;
const anaTabs = cur => `<div class="seg noprint" style="margin:0 0 14px"><a class="btn sm ${cur === 'a' ? 'pri' : ''}" href="#analiza">Analiza etapów</a><a class="btn sm ${cur === 's' ? 'pri' : ''}" href="#schematy">Schematy pytań i Twoje wyniki</a></div>`;
function vAnaliza(app) {
  const A = D.analysis;
  const mcRows = st => Object.entries(A['mc_' + st]).sort((a, b) => b[1] - a[1]).map(([k, v]) => [tname(k), v]);
  const opT = Object.entries(A.op_pts_topic).filter(([k]) => k.startsWith('okr2|')).map(([k, v]) => [k.split('|')[1], v]).sort((a, b) => b[1] - a[1]);
  const opTy = Object.entries(A.op_pts_type).filter(([k]) => k.startsWith('okr2|')).map(([k, v]) => [k.split('|')[1], v]).sort((a, b) => b[1] - a[1]);
  const TYN = { dok: 'dokumenty, daty, organy, które je przyjęły', def: 'pojęcia, opisy, zasady – „co to jest”', liczby: 'liczby i lata (daty, kadencje, składy)', gen: 'generacje i rodzaje praw (tabele z X)', wyp: 'krótka wypowiedź (do 2018/19)', kom: 'komitety traktatowe (eksperci, lata, nazwy)', mapa: 'mapa Europy – numery, stolice, NATO/UE', osoby: 'osoby: szefowie instytucji, RPD, RPO', skroty: 'rozwijanie skrótów + kadencje', logo: 'loga NGO i organizacji', zasady: 'zasady sądów', konst: 'artykuły Konstytucji', chron: 'chronologia' };
  const qzT = Object.entries(A.qz_topic).sort((a, b) => b[1] - a[1]).map(([k, v]) => [tname(k), v]);
  const totOp = A.op_tot.okr2 || 1;
  const kl = A.k_len, kn = Object.values(kl).reduce((a, b) => a + b, 0);
  const my = topicMastery();
  app.innerHTML = anaTabs('a') + `
  <div class="eyebrow">Mapa olimpiady</div><h1>Co się punktuje na którym etapie</h1>
  <p class="lead">Policzone na wszystkich arkuszach 2013/14–2025/26: ${A.mc_szk_n + A.mc_okr1_n} pytań testowych, ${D.op.length} pytań z zadań otwartych cz. II i ${D.qz.length} pytań quizowych.</p>
  <div class="grid g3">
    <div class="card stage"><div class="eyebrow">I stopień – szkolny (6 XI 2026)</div><b>40 pytań wielokrotnego wyboru, 40 min</b><p class="small">Dział I programu. Każde pytanie 0 lub 1 pkt (co najmniej jedna odpowiedź poprawna). Awans: min. 20 pkt.</p></div>
    <div class="card stage"><div class="eyebrow">II stopień – okręgowy (19 XII 2026)</div><b>Cz. I: 40 pytań testowych, 40 min · Cz. II: zadania otwarte 40 pkt, 40 min</b><p class="small">Działy I i II. Do cz. II przechodzi 12 najlepszych z min. 16 pkt. Awans do finału: min. 40/80 pkt i miejsce w limicie okręgu (1–6 miejsc + po 1 za laureatów z zeszłego roku). Remis rozstrzyga cz. I, potem testowa część cz. II, potem wynik szkolny.</p></div>
    <div class="card stage c"><div class="eyebrow">III stopień – centralny (5 VI 2027)</div><b>Cz. I: 50 pkt / 50 min · Cz. II: 40 pkt / 40 min · Cz. III: quiz 10 pkt</b><p class="small">Cz. I – działy I–III; cz. II – wyłącznie program zmienny (KPP UE). Do cz. II przechodzi 50% najlepszych (finaliści). 25 laureatów wg sumy I+II. 10 najlepszych gra quiz; miejsca I–X = suma I+II+III, przy remisie decyduje quiz.</p></div>
  </div>
  <div class="callout"><b>Wniosek strategiczny.</b> Na pierwsze miejsce składają się trzy rzeczy, które da się wytrenować: (1) bezbłędna cz. I okręgowego – rozstrzyga remisy i wejście do cz. II; (2) cz. II centralnego z programu zmiennego – 40 pkt z jednego dokumentu (KPP UE), których większość rywali uczy się dopiero wiosną; (3) quiz – odpowiedź w 15 s, bez zastanawiania się, dlatego trzeba trenować go na czas.</div>

  <h2>Etap okręgowy – część I (test)</h2>
  <div class="grid g2">
    <div class="card"><h3>Tematy pytań testowych</h3><div class="legend"><span><i class="c1"></i>testy okręgowe cz. I (${A.mc_okr1_n})</span></div>${bars(mcRows('okr1'), Math.max(...Object.values(A.mc_okr1)))}</div>
    <div class="card"><h3>Dla porównania: etap szkolny</h3><div class="legend"><span><i class="c2"></i>testy szkolne (${A.mc_szk_n})</span></div>${bars(mcRows('szk'), Math.max(...Object.values(A.mc_szk)), 'c2')}</div>
  </div>
  <div class="card"><h3>Jak zbudowane są pytania testowe</h3>
    <div class="grid g4">${[1, 2, 3, 4].map(n => `<div class="kpi"><div class="n">${pct(kl[n] || 0, kn)}%</div><div class="l">pytań z ${n} ${plural(n, 'poprawną odpowiedzią', 'poprawnymi', 'poprawnymi')}</div></div>`).join('')}</div>
    <p class="small" style="margin-top:12px">Prawie połowa pytań ma więcej niż jedną poprawną odpowiedź, a punkt jest tylko za komplet. ${A.traps} pytań w archiwum ma odpowiedź-pułapkę (podobne nazwy, przekręcone imiona, przesunięte daty). Pytania powtarzają się niemal dosłownie co kilka lat – fiszki z archiwum to najszybszy zysk punktowy.</p></div>
  <div class="callout red"><b>Na okręgowym część I obejmuje działy I i II.</b> Najwięcej pytań: system ONZ i pakty, generacje praw, komitety traktatowe, PRL, prawo międzynarodowe (MTK, tortury, uchodźcy), integracja europejska i NATO, wybory i referenda, mniejszości i prawa socjalne, prawa dziecka.</div>

  <h2>Etap okręgowy – część II (zadania otwarte)</h2>
  <div class="grid g2">
    <div class="card"><h3>Punkty wg tematu (13 arkuszy)</h3>${bars(opT.map(([k, v]) => [tname(k), v]), opT[0] ? opT[0][1] : 1, 'c1', ' pkt')}</div>
    <div class="card"><h3>Punkty wg typu zadania</h3>${bars(opTy.map(([k, v]) => [TYN[k] || k, v]), opTy[0] ? opTy[0][1] : 1, 'c3', ' pkt')}</div>
  </div>
  <div class="card"><h3>Stałe typy zadań w cz. II (2019/20–2025/26)</h3>
    <ul>
      <li><b>Szefowie instytucji</b> – RPO, RPD, TK, NIK, NSA, UNHCHR, UNHCR, MTK, ERPO, przewodniczący KPC, KPGSiK i RPC (w 2025/26 aż 8 pkt). Zaliczane jest tylko imię i nazwisko bez literówek.</li>
      <li><b>Komitety traktatowe</b> – liczba ekspertów, rok rozpoczęcia działalności, nazwa, konwencja (do 10 pkt).</li>
      <li><b>Generacje i rodzaje praw</b> – tabela z X (5–10 pkt): osobiste, polityczne, socjalne, gospodarcze, kulturalne, solidarnościowe.</li>
      <li><b>Skróty instytucji RP + kadencja szefa</b> (NSA 6, KRS 4, UOKiK 5, TK 6, SN 6, RPD 5, UODO 4, TS 4, RPO 5, KRRiT 6, UKE 5, NIK 6, IPN 5).</li>
      <li><b>Artykuły Konstytucji</b> (prawa dziecka: 38, 48, 65, 70, 72), <b>zasady sądów</b> (jednolitość, kolegialność, odrębność, wyłączność).</li>
      <li><b>Dokumenty</b>: kto przyjął i kiedy (PDPC, pakty, konwencje, KPP), rozdziały Karty NZ, angielskie akty 1215/1679/1689.</li>
      <li><b>Logo NGO</b> – nazwa, siedziba, rok (AI, HFPC, HRW, MKCK, La Strada).</li>
      <li><b>Część B – źródło: mapa Europy</b> (od 2023/24): numer, nazwa, stolica państwa; rok wejścia do NATO i UE; siedziby instytucji; państwa łamiące prawa człowieka.</li>
    </ul>
    <p class="small muted">Zasady oceniania: skreślenie lub poprawka = błąd; wpisanie większej liczby odpowiedzi niż trzeba (w tym jednej błędnej) = 0 pkt za zadanie; „przekręcone” nazwiska = błąd; pełne nazwy zamiast skrótów („Zgromadzenie Ogólne ONZ”, a nie „ZO”).</p></div>

  <h2>Etap centralny</h2>
  <div class="grid g2">
    <div class="card"><h3>Część I (50 pkt, działy I–III)</h3><ul class="small">
      <li>Od 2024/25: <b>część I z mapą Europy</b> – siedziby instytucji ONZ/OBWE/NGO (miasto, państwo, nr), państwa z rokiem wejścia do NATO i UE, kolorowe rewolucje, państwa z opisu.</li>
      <li>Szefowie (UNHCR, TK, ONZ, MTK, ERPO), dokładne daty dzienne (KNZ 26 VI 1945, MPPOiP 16 XII 1966), liczba artykułów i rozdziałów dokumentów.</li>
      <li>Prawa człowieka w Afryce (Karta Banjul – Nairobi 1981), w świecie arabskim, konwencje o torturach, protokoły do KPD i MPPOiP, kara śmierci (Protokoły 6 i 13), komitety (liczba ekspertów).</li>
      <li>Dawniej: biogramy polityków, terminy prawnicze, Nagrody Nobla dla organizacji, polscy sędziowie ETPC i MTK, chronologie RPD i RPO.</li></ul></div>
    <div class="card"><h3>Część II (40 pkt, program zmienny)</h3><ul class="small">
      <li>Zawsze jeden dokument lub instytucja – w 2026/27 <b>Karta praw podstawowych UE</b>: system przed Kartą, nazwa, przyjęcie, moc prawna, Lizbona, preambuła i 7 tytułów.</li>
      <li>Typowe polecenia z lat poprzednich: dokładne daty (przyjęcie, wejście w życie, ratyfikacja przez Polskę), liczba artykułów, numery artykułów do treści, protokoły, organy kontroli, uzupełnianie tekstu z lukami, prawda/fałsz.</li>
      <li>Wniosek: znaj numer i tytuł każdego z 54 artykułów KPP i najważniejsze daty – moduł KPP w fiszkach i test „Centralny cz. II”.</li></ul></div>
  </div>
  <div class="grid g2">
    <div class="card"><h3>Quiz finałowy – kategorie (9 edycji)</h3>${bars(qzT, qzT[0][1])}</div>
    <div class="card"><h3>Zasady quizu</h3><p class="small">10 kategorii po 10 pytań; każdy z 10 laureatów dostaje po jednym pytaniu z każdej kategorii. 15 sekund na rozpoczęcie odpowiedzi, liczy się pierwsza odpowiedź, 1 lub 0 pkt. Od 2024/25 kategorie odpowiadają blokom programu (3 × blok I, II, III stałego + 1 z programu zmiennego).</p><p class="small">Typowe kategorie: aktualności roku, członkowie NATO i UE (lata), kadencje, siedziby, skróty, generacje praw, komitety, kara śmierci, UNESCO, mniejszości w RP, tryb ustawodawczy, Konwencja o prawach dziecka.</p><a class="btn pri" href="#quiz">Trenuj quiz na czas</a></div>
  </div>
  <div class="callout"><b>Tendencje i prognoza 2026/27.</b> ${Math.round(100 * 444 / 1080)}% pytań testowych to niemal dosłowne powtórki z innych edycji, a zadania otwarte mają stały szkielet. Na tej podstawie powstało ${CARDS.filter(c => c.pool === 'aut').length} pytań i zadań autorskich (rocznice 2026, aktualności, „pewniaki”, KPP w układzie zadań z lat 2023–2025).<div class="row" style="margin-top:10px"><a class="btn sm pri" href="#lekcja-L29">Lekcja: tendencje i prognoza</a><a class="btn sm" href="#sesja-p-aut">Fiszki: prognoza</a><button class="btn sm" id="autT">Test: prognoza</button></div></div>
  <h2>Co z tego wynika – priorytety</h2>
  <div class="card"><table><thead><tr><th>Priorytet</th><th>Na okręgowy (19 XII)</th><th>Na centralny (5 VI)</th></tr></thead><tbody>
    <tr><td><b>1</b></td><td>Fiszki z testów szkolnych i okręgowych (1080 pytań) – działy I i II</td><td>KPP UE – wszystkie artykuły, daty, moc prawna (40 pkt)</td></tr>
    <tr><td><b>2</b></td><td>Zadania otwarte cz. II – 13 arkuszy z kluczem; komitety, generacje, kadencje, szefowie</td><td>Dział III: organizacje międzynarodowe, konflikty, prawo międzynarodowe PCz</td></tr>
    <tr><td><b>3</b></td><td>Mapa: numery, stolice, NATO/UE, siedziby</td><td>Quiz finałowy na czas (900 pytań archiwalnych)</td></tr>
    <tr><td><b>4</b></td><td>Aktualni szefowie instytucji i aktualności PL/UE</td><td>Aktualności świata 2026/27, szczegółowe daty dzienne</td></tr>
  </tbody></table></div>
  ${my.length ? `<h2>Twoje wyniki wg tematów</h2><div class="card">${bars(my.map(r => [tname(r.t), r.ok, null]), 100, 'c4', '%')}<p class="small muted">Odsetek kart danego tematu ocenionych jako „Umiem” przy ostatniej powtórce (min. 5 kart).</p></div>` : ''}`;
  const at = $('#autT'); if (at) at.onclick = () => startTest({ ...PRESETS.find(p => p.kind === 'aut') });
}
function topicMastery() {
  const agg = {};
  for (const c of CARDS) { const s = S.cards[c.id]; if (!s) continue; const a = agg[c.t] || (agg[c.t] = { t: c.t, n: 0, ok: 0 }); a.n++; if (s.S ? s.g > 1 : s.b > 0) a.ok++; }
  return Object.values(agg).filter(a => a.n >= 5).map(a => ({ t: a.t, ok: pct(a.ok, a.n) })).sort((a, b) => a.ok - b.ok);
}

/* ---------- LEKCJE ---------- */
const GRP = { I: 'Dział I – stopień szkolny (i dalej)', II: 'Dział II – stopień okręgowy', III: 'Dział III – stopień centralny', Z: 'Program zmienny – Karta praw podstawowych UE', A: 'Aktualności i strategia' };
function vLekcje(app) {
  const groups = {};
  for (const l of D.lessons) if (!l.hidden) (groups[l.grp] || (groups[l.grp] = [])).push(l);
  app.innerHTML = `<div class="eyebrow">Moduł merytoryczny</div><h1>Lekcje i ściągi</h1>
  <p class="lead">Lekcje według stałego programu (działy I–III) i programu zmiennego. Każda kończy się ściągą do druku i przyciskami do fiszek i testu z tematu.</p>
  <a class="tile" href="#schematy" style="margin:6px 0 14px"><b>Zacznij od schematów pytań</b><span>${D.schemy ? D.schemy.sch.length : ''} powtarzających się typów pytań z 13 lat arkuszy – ściąga z kluczem i test z każdego. Lekcje to teoria do tych schematów.</span></a>
  <div class="row noprint" style="margin:-4px 0 8px"><button class="btn" id="pdfO">PDF: ściągi na okręgowy</button><button class="btn" id="pdfA">PDF: wszystkie ściągi</button><span class="small muted">ze spisem treści i numerami stron · każda lekcja ma też własny PDF (ściąga + lekcja)</span></div>
  ${D.lessons.length ? '' : '<div class="card empty">Lekcje są w przygotowaniu.</div>'}
  ${Object.keys(GRP).filter(g => groups[g]).map(g => `<h2>${GRP[g]}</h2><div class="toc">${groups[g].map(l => `<a href="#lekcja-${l.id}"><span class="no">${l.id}</span><span><b>${esc(l.title)}</b><span class="mt">${esc(l.prog)} · ${l.min} min · ${l.t.map(tname).join(', ')}</span></span><span class="done-dot ${S.lessons[l.id] ? 'on' : ''}">${S.lessons[l.id] ? '✓' : ''}</span></a>`).join('')}</div>`).join('')}`;
  $('#pdfO').onclick = () => downloadPdf('okregowy', 'Ściągi na okręgowy');
  $('#pdfA').onclick = () => downloadPdf(null, 'Wszystkie ściągi');
}
function vLekcja(app, id) {
  const i = D.lessons.findIndex(l => l.id === id); const l = D.lessons[i];
  if (!l) { app.innerHTML = '<div class="empty">Nie ma takiej lekcji.</div>'; return; }
  const n = l.pool ? CARDS.filter(c => c.pool === l.pool).length : CARDS.filter(c => l.t.includes(c.t)).length;
  const VIS = D.lessons.filter(x => !x.hidden), vi = VIS.indexOf(l.hidden ? (D.lessons.find(x => x.id === l.alt) || l) : l); const prev = VIS[vi - 1], next = VIS[vi + 1];
  app.innerHTML = `<div class="lesson">
    <div class="small noprint"><a href="#lekcje">← Lekcje</a></div>
    <div class="eyebrow" style="margin-top:12px">${esc(GRP[l.grp] || '')} · program: ${esc(l.prog)}</div>
    <h1>${esc(l.title)}</h1>
    ${l.lead ? `<p class="lead">${esc(l.lead)}</p>` : ''}
    ${l.alt ? `<div class="noprint" style="margin:2px 0 10px"><a class="btn sm" href="#lekcja-${l.alt}">⇄ ${esc(l.altl || 'Druga wersja lekcji')}</a></div>` : ''}
    <div class="row noprint" style="margin:6px 0 18px"><button class="btn sm" id="tSc">Pokaż ściągę</button><button class="btn sm" id="pr">Ściąga PDF</button><a class="btn sm" href="${l.pool ? '#sesja-p-' + l.pool : '#sesja-t-' + l.t.join('-')}">${l.pool ? 'Fiszki: pytania autorskie' : 'Fiszki z tematu'} (${n})</a><button class="btn sm" id="tst">Test z tematu</button>${l.pool ? '' : `<a class="btn sm" href="#trening-t-${l.t.join('-')}">Trening z tematu (odpowiedzi od razu)</a>`}</div>
    <div id="lsc" class="sheet" hidden>${l.sc || '<p>Brak ściągi.</p>'}</div>
    <div class="md" id="lmd">${l.h}</div>
    <div class="row noprint" style="margin:24px 0"><button class="btn ${S.lessons[l.id] ? '' : 'pri'}" id="done">${S.lessons[l.id] ? '✓ Przeczytane' : 'Oznacz jako przeczytane'}</button></div>
    <div class="grid g2 noprint">${prev ? `<a class="tile" href="#lekcja-${prev.id}"><span>← poprzednia</span><b>${esc(prev.title)}</b></a>` : '<span></span>'}${next ? `<a class="tile" href="#lekcja-${next.id}" style="text-align:right"><span>następna →</span><b>${esc(next.title)}</b></a>` : ''}</div>
  </div>`;
  if (window.Czytnik) Czytnik.enhance($('#lmd'), { ns: LS, id: l.id, accent: 'var(--un)', cards: false, quiz: t => (D.lc || []).filter(c => { const s = c.src || ''; return s.startsWith('Lekcja ' + l.id + ' ') && (s.endsWith(' – ' + t) || s.endsWith(' · ' + t)); }).map(c => ({ q: c.q, a: c.a, e: c.e })) });
  $('#tSc').onclick = () => { const s = $('#lsc'); s.hidden = !s.hidden; $('#lmd').hidden = !s.hidden ? true : false; $('#tSc').textContent = s.hidden ? 'Pokaż ściągę' : 'Pokaż lekcję'; };
  $('#pr').onclick = () => downloadPdf(l.id, l.title);
  $('#done').onclick = () => { if (S.lessons[l.id]) delete S.lessons[l.id]; else S.lessons[l.id] = now(); save(); vLekcja(app, id); };
  $('#tst').onclick = () => { const pr = l.pool && PRESETS.find(p => p.kind === l.pool); if (pr) startTest({ ...pr }); else startTest({ kind: 'custom', title: 'Test z tematu: ' + l.title, topics: l.t, n: 20, mins: 20 }); };
}

async function downloadPdf(id, title) {
  const url = id ? `sciagi/${id}.pdf` : 'sciagi/wszystkie.pdf';
  const name = id === 'okregowy' ? 'Sciagi-OWPC-okregowy.pdf' : id ? `Sciaga-OWPC-${id}.pdf` : 'Sciagi-OWPC-wszystkie.pdf';
  toast('Przygotowuję PDF…');
  try {
    const blob = await (await fetch(url)).blob();
    const dl = window.claude && window.claude.use ? await window.claude.use('downloads') : null;
    if (dl) { await dl.save({ filename: name, data: blob }); toast('Zapisano PDF'); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); toast('Pobrano PDF');
  } catch (e) { if (e && e.code === 'declined') return; toast('Nie udało się zapisać – otwieram PDF'); window.open(url, '_blank'); }
}

/* ---------- FISZKI ---------- */
function vFiszki(app) {
  srsReschedule();
  rollDay();
  const t = now();
  const f = S.settings.fz || (S.settings.fz = { pools: ['szk', 'okr1', 'okr2', 'new', 'aut', 'bc', 'map'], topic: '', flag: '', _aut: 1 });
  if (!f._aut) { if (f.pools.includes('new') && !f.pools.includes('aut')) f.pools.push('aut'); f._aut = 1; }
  const pstats = Object.keys(POOLS).map(p => ({ p, ...stats(c => c.pool === p) }));
  app.innerHTML = `<div class="eyebrow">Powtórki</div><h1>Fiszki</h1>
  <p class="lead">Front: pytanie (z odpowiedziami a–d, jeśli to test). Możesz zaznaczyć odpowiedź albo wpisać swoją. Odwrót: klucz, wyjaśnienie każdej odpowiedzi, ramka „Uwaga” przy spornych kluczach i źródło. Na każdym przycisku widać, kiedy karta wróci. Nowa karta wraca w tej samej sesji po 1, 5 i 20 minutach, potem następnego dnia; pomylona – po 5 i 20 minutach i następnego dnia. Jak często karty wracają później, wybierasz poniżej w polu „Odstępy między powtórkami”.</p>${srsModeHTML()}${fcHTML()}
  <div class="card"><div class="row between"><b>Zestaw na sesję</b><span class="small muted">nowych dziś: ${S.day.newDone} / ${newLimit()}${S.settings.newPerDay === 'auto' ? ' (auto)' : ''} · <a href="#ustawienia">zmień</a></span></div>
  <div class="seg" id="presets"><button data-p="okr">Wszystko na okręgowy</button><button data-p="ctr">Wszystko na centralny</button><button data-p="o2">Tylko cz. II okręgowego</button><button data-p="kpp">KPP UE</button><button data-p="aut">Prognoza 2026/27</button></div>
  ${pstats.map(s => `<label class="ck deck" style="grid-template-columns:auto minmax(0,1fr) auto"><input type="checkbox" value="${s.p}" ${f.pools.includes(s.p) ? 'checked' : ''} ${s.total ? '' : 'disabled'}><span><b>${POOLS[s.p].n}</b><br><span class="small muted">${POOLS[s.p].d}</span><span class="bar" style="margin-top:6px;max-width:320px"><i style="width:${pct(s.seen, s.total)}%"></i></span></span><span class="small mono" style="text-align:right">${s.total}<br><span class="muted">${s.due ? s.due + ' do powt.' : s.seen + ' przer.'}</span></span></label>`).join('')}
  <div class="grid g2" style="margin-top:12px"><label><span class="small muted">Temat</span><select id="ftopic"><option value="">wszystkie tematy</option>${D.topics.map(x => `<option value="${x.c}" ${f.topic === x.c ? 'selected' : ''}>${esc(x.n)}</option>`).join('')}</select></label>
  <label><span class="small muted">Tylko</span><select id="fflag"><option value="">wszystkie karty</option><option value="bad" ${f.flag === 'bad' ? 'selected' : ''}>moje błędy</option><option value="trap" ${f.flag === 'trap' ? 'selected' : ''}>pułapki i sporne klucze</option><option value="akt" ${f.flag === 'akt' ? 'selected' : ''}>aktualne (zmienne fakty)</option><option value="new" ${f.flag === 'new' ? 'selected' : ''}>tylko nowe</option></select></label></div>
  <div class="row" style="margin-top:14px"><button class="btn pri big" id="go">Zacznij sesję</button><span class="small muted" id="cnt"></span></div></div>`;
  const upd = () => { f.pools = $$('#app input[type=checkbox]:checked').map(x => x.value); f.topic = $('#ftopic').value; f.flag = $('#fflag').value; S.settings.fz = f; persist(); const q = sessQueue(f); $('#cnt').textContent = `${q.due} do powtórki, ${q.fresh} nowych dostępnych`; };
  $$('#app input[type=checkbox]').forEach(x => x.onchange = upd); $('#ftopic').onchange = upd; $('#fflag').onchange = upd;
  $$('#presets button').forEach(b => b.onclick = () => { const P = { okr: ['szk', 'okr1', 'okr2', 'new', 'aut', 'bc', 'map'], ctr: ['ctr', 'qz', 'kpp', 'aut', 'okr1', 'okr2', 'map'], o2: ['okr2', 'map'], kpp: ['kpp'], aut: ['aut'] }[b.dataset.p]; $$('#app input[type=checkbox]').forEach(x => x.checked = P.includes(x.value)); upd(); });
  $('#go').onclick = () => { upd(); save(); go('#sesja'); };
  upd();
}
function filterCard(c, f) {
  if (f.pools && f.pools.length && !f.pools.includes(c.pool)) return false;
  if (f.topics && f.topics.length && !f.topics.includes(c.t)) return false;
  if (f.topic && c.t !== f.topic) return false;
  const s = S.cards[c.id];
  if (f.flag === 'bad' && !(s && s.w)) return false;
  if (f.flag === 'trap' && !(c.tg && (c.tg.includes('pulapka') || c.tg.includes('sporne') || c.tg.includes('blad_klucza')) || c.u)) return false;
  if (f.flag === 'akt' && !((c.tg && c.tg.includes('aktualne')) || /XI 2026|stan na|Stan na/.test(c.u || ''))) return false;
  if (f.flag === 'new' && s) return false;
  return true;
}
function sessQueue(f) {
  const t = now(); const due = [], fresh = [];
  for (const c of CARDS) { if (!filterCard(c, f)) continue; const s = S.cards[c.id]; if (s) { if (isDue(s, t)) due.push(c); } else fresh.push(c); }
  return { due: due.length, fresh: fresh.length, dueL: due, freshL: fresh };
}
function newLimit() { const v = S.settings.newPerDay; if (v !== 'auto' && v) return +v; const ex = nextExam(now()), target = ex === examDates().okr ? 1 : 2; return Math.max(15, Math.min(150, planNew(c => lvlRank[c.lvl] <= target).per)); }
function sessSummary() { const f = SESS && SESS.f; const fc = forecast(f ? (c => filterCard(c, f)) : null, 2); return `Jutro w tym zestawie do powtórki: ${fc[1]} ${plural(fc[1], 'karta', 'karty', 'kart')}. Karty, których nie umiałeś, wracały w tej sesji aż do skutku, a od jutra wrócą w krótkim odstępie.`; }
function vSesja(app, a, b) {
  srsReschedule();
  rollDay();
  if (!SESS) {
    let f = { ...(S.settings.fz || { pools: ['szk', 'okr1', 'okr2'] }) };
    if (a === 't' && b) f = { pools: [], topics: b.split('-'), flag: '' };
    if (a === 'p' && b && POOLS[b]) f = { pools: [b], topics: null, flag: '' };
    const t = now(), q = sessQueue(f);
    const lim = newLimit(), left = Math.max(0, lim - S.day.newDone);
    const ex = nextExam(t), target = ex === examDates().okr ? 1 : 2;
    // zaległe: najpierw karty z zakresu najbliższego etapu, w ich obrębie najniższa przewidywana pamięć
    const dueL = q.dueL.map(c => ({ c, r: (lvlRank[c.lvl] > target ? 1 : 0) + recall(S.cards[c.id], t) })).sort((x, y) => x.r - y.r).map(x => x.c);
    // nowe: najpierw zakres bliższego etapu, potem nowsze edycje i pytania autorskie
    const yr = c => +((c.sid || '').match(/^\d{4}/) || [0])[0];
    const freshL = shuffle(q.freshL).sort((x, y) => ((lvlRank[x.lvl] > target) - (lvlRank[y.lvl] > target)) || (yr(y) >= 2022) - (yr(x) >= 2022));
    const PORTION = 50;
    const nDue = Math.min(dueL.length, PORTION);
    const nNew = (a === 't' || a === 'p' || f.flag === 'new') ? Math.min(30, freshL.length) : Math.min(left, freshL.length, Math.max(0, PORTION - nDue), 25);
    const D0 = dueL.slice(0, nDue), N0 = freshL.slice(0, nNew);
    // przeplatanie: jedna nowa karta co ~3 powtórki, żeby nowe nie lądowały wszystkie na końcu
    const list = []; let di = 0, ni = 0; while (di < D0.length || ni < N0.length) { for (let k = 0; k < 3 && di < D0.length; k++) list.push(D0[di++]); if (ni < N0.length) list.push(N0[ni++]); }
    if (!list.length) { app.innerHTML = `<div class="sess"><h1>Na dziś wszystko zrobione</h1><p class="lead">${q.fresh && !left ? `Dzienny limit nowych kart (${lim}) wyczerpany – możesz go zmienić w ustawieniach albo zrobić test.` : 'Brak kart do powtórki w wybranym zestawie.'}</p><div class="row"><a class="btn pri" href="#fiszki">Zmień zestaw</a><a class="btn" href="#ustawienia">Ustawienia</a><a class="btn" href="#testy">Zrób test</a></div></div>`; return; }
    SESS = { f, a, b, q: list, i: 0, done: 0, ok: 0, back: false, sel: new Set(), typed: '', again: [], isNew: new Set(N0.map(c => c.id)) };
  }
  renderCard(app);
}
function renderCard(app) {
  const s = SESS; const c = s.q[s.i];
  if (!c) { const p = pct(s.ok, s.done); app.innerHTML = `<div class="sess"><div class="eyebrow">Koniec sesji</div><h1>${s.done} ${plural(s.done, 'karta', 'karty', 'kart')}, ${p}% zapamiętanych</h1><p class="lead">${sessSummary()} ${S.day.newDone >= S.settings.newPerDay ? 'Limit nowych kart na dziś wyczerpany.' : ''}</p><div class="row"><button class="btn pri" id="more">Kolejna porcja</button><a class="btn" href="#fiszki">Zestawy</a><a class="btn" href="#start">Start</a></div></div>`; $('#more').onclick = () => { const A = s.a, B = s.b; SESS = null; vSesja(app, A, B); }; return; }
  const st = S.cards[c.id];
  const info = `<span>${esc(POOLS[c.pool].n)} · ${esc(tname(c.t))}</span><span>${s.i + 1} / ${s.q.length}${st ? ` · ${srsInfo(st)}` : ' · nowa'}</span>`;
  app.innerHTML = `<div class="sess">
   <div class="sbar"><a href="#fiszki" class="small">← zestawy</a><span class="sp bar"><i style="width:${pct(s.i, s.q.length)}%"></i></span><span class="mono small">${s.ok}/${s.done}</span></div>
   <div class="flip"><div class="fc ${s.back ? 'back' : ''}" id="fc">
     <div class="face f">${front(c, info)}</div>
     <div class="face b" id="fb">${s.back ? backHTML(c, info) : ''}</div>
   </div></div>
   <div id="act">${s.back ? gradeHTML(c) : `<div class="row" style="justify-content:center;margin-top:14px"><button class="btn pri big" id="flipb">Odwróć kartę</button></div><div class="keys kbdh">spacja – odwróć · 1–4 – ocena</div>`}</div>
  </div>`;
  bindCard(app, c);
}
// tekst zadania z zaznaczoną luką / opisem, o który pyta dane pytanie
function ctxHL(x, ids) {
  const L = ids.flatMap(id => [...String((CI[id] || {}).q || '').matchAll(/\(([a-h]\d?|\d{1,2})\)|Opis ([A-H])/g)].map(m => m[1] ? 'g' + m[1] : 'o' + m[2]));
  let h = x; for (const l of L) h = l[0] === 'g' ? h.split(`<span class="gap">(${l.slice(1)}`).join(`<span class="gap on">(${l.slice(1)}`) : h.split(`<p><b>Opis ${l.slice(1)}.</b>`).join(`<p class="on"><b>Opis ${l.slice(1)}.</b>`);
  return h;
}
function stemHTML(c) {
  let h = (c.ctx ? `<div class="tktx">${ctxHL(c.ctx, [c.id])}</div>` : '') + `<div class="fq">${c.q}</div>`;
  if (c.img) h += `<div class="qimg" style="text-align:center">${c.img}</div>`;
  if (c.mapimg && D.mapa) h += mapDetHTML('Pokaż mapę');
  return h;
}
function front(c, info) {
  const s = SESS;
  let h = `<div class="fmeta">${info}</div>` + stemHTML(c);
  if (c.k === 'mc') h += `<div>${c.o.map((o, i) => `<button class="opt ${s.sel.has(LET[i]) ? 'sel' : ''}" data-l="${LET[i]}"><span class="l">${LET[i]}</span><span>${o}</span></button>`).join('')}</div><p class="small muted" style="margin:6px 0 0">Zaznacz wszystkie poprawne (może być kilka) albo od razu odwróć kartę.</p>`;
  else h += `<input type="text" id="typed" placeholder="Twoja odpowiedź (opcjonalnie)" value="${esc(s.typed)}" autocomplete="off" style="margin-top:6px">`;
  if (c.k === 'op') h += `<div class="src">${esc(c.src)} · ${fmtPts(c.pts)} pkt za całe zadanie</div>`;
  if (c.k === 'qz') h += `<div class="src">${esc(c.src)}</div>`;
  return h;
}
function backHTML(c, info) {
  const s = SESS; let h = `<div class="fmeta">${info}</div>`;
  if (c.k === 'mc') {
    const ok = c.ans.split(''); const chosen = [...s.sel];
    const answered = chosen.length > 0; const g = answered ? mcOk(c, chosen) : 0; const good = !!g;
    h += `<div class="fq" style="font-size:17px">${c.q}</div>${c.img ? `<div class="qimg" style="text-align:center">${c.img}</div>` : ''}`;
    h += c.o.map((o, i) => optRev(c, i, answered ? s.sel.has(LET[i]) : null)).join('');
    h += `<div class="row between" style="margin-top:6px"><span class="ans">Poprawne: ${ok.join(', ')}</span>${answered ? `<span class="verdict ${good ? 'ok' : 'bad'}">${g === 2 ? 'Dobrze (wariant klucza)' : good ? 'Dobrze' : 'Źle'}</span>` : ''}</div>${altNote(c)}`;
  } else {
    h += `${c.ctx ? `<details class="ctxd"><summary>Tekst do zadania</summary><div class="tktx">${ctxHL(c.ctx, [c.id])}</div></details>` : ''}<div class="fq" style="font-size:17px">${c.q}</div>${c.img ? `<div class="qimg" style="text-align:center">${c.img}</div>` : ''}<div class="ans">${esc(c.a)}</div>`;
    if (s.typed) { const a = isAcc(c.id, s.typed), m = scoreOpen(c.id, s.typed, c.a); h += `<div class="small" id="tyv">Twoja odpowiedź: <b>${esc(s.typed)}</b> <span class="verdict ${m >= .8 ? 'ok' : m >= .45 ? 'mid' : 'bad'}" style="margin-left:6px">${a ? 'uznana' : m >= .8 ? 'zgodna' : m >= .45 ? 'częściowo' : 'inna'}</span>${m < .8 ? ` <button class="btn sm" id="accOne" style="margin-left:6px">✓ Uznaję moją odpowiedź</button>` : ''}</div>`; }
  }
  h += exBox(c) + uBox(c);
  if (c.l) h += `<div class="src">${c.l}</div>`;
  if (c.src) h += `<div class="src">${esc(c.src)}</div>`;
  return h;
}
function srsInfo(st) { const m = migrate(st); const r = Math.round(recall(m) * 100); const iv = Math.max(1, Math.round((m.due - (m.last || m.due)) / DAY)); return `pamięć ~${Math.min(99, r)}% · odstęp ${iv} ${plural(iv, 'dzień', 'dni', 'dni')}${m.w ? ` · błędy: ${m.w}` : ''}`; }
function gradeHTML(c) {
  const s = SESS; let sug = '';
  if (c.k === 'mc' && s.sel.size) sug = mcOk(c, [...s.sel]) ? 'g3' : 'g1';
  else if (s.typed) { const m = scoreOpen(c.id, s.typed, c.a); sug = m >= .8 ? 'g3' : m >= .45 ? 'g2' : 'g1'; }
  const st = S.cards[c.id];
  const B = [['g1', 'bad', 'Powtórz'], ['g2', 'mid', 'Trudne'], ['g3', 'ok', 'Dobrze'], ['g4', 'easy', 'Łatwe']];
  return `<div class="grade g4b">${B.map(([cl, r, l], i) => `<button class="${cl} ${sug === cl ? 'sug' : ''}" data-r="${r}"><b>${l}</b><span>${ivlLabel(st, r, c)}</span><kbd>${i + 1}</kbd></button>`).join('')}</div><div class="keys">„Powtórz” – nie wiedziałeś albo zgadywałeś; karta wróci za kilka minut, w tej samej sesji. „Trudne” – pamiętałeś, ale z wysiłkiem lub częściowo. Przy pytaniu testowym jedna zła litera = „Powtórz”.</div>`;
}
function bindCard(app, c) {
  const s = SESS;
  $$('#fc .face.f .opt').forEach(b => b.onclick = () => { const L = b.dataset.l; s.sel.has(L) ? s.sel.delete(L) : s.sel.add(L); b.classList.toggle('sel'); });
  const ti = $('#typed'); if (ti) { ti.oninput = () => s.typed = ti.value; ti.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); flip(); } }; }
  const fb = $('#flipb'); if (fb) fb.onclick = flip;
  $$('#act .grade button').forEach(b => b.onclick = () => grade(b.dataset.r));
  function flip() { s.back = true; $('#fb').innerHTML = backHTML(c, $('#fc .fmeta').innerHTML); $('#fc').classList.add('back'); bindBack(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  function bindBack() { $('#act').innerHTML = gradeHTML(c); $$('#act .grade button').forEach(b => b.onclick = () => grade(b.dataset.r)); const ab = $('#accOne'); if (ab) ab.onclick = () => { setAcc(c.id, s.typed, true); $('#fb').innerHTML = backHTML(c, $('#fc .fmeta').innerHTML); bindBack(); toast('Uznano – ta odpowiedź będzie odtąd zaliczana'); }; }
  if (s.back) bindBack();
  function grade(r) {
    const t = now(); S.cards[c.id] = schedule(S.cards[c.id], r, t, c);
    if ((r === 'ok' || r === 'easy') && c.k !== 'mc' && s.typed && scoreOpen(c.id, s.typed, c.a) < .8) setAcc(c.id, s.typed, true);
    if (s.isNew.has(c.id)) { S.day.newDone++; s.isNew.delete(c.id); touch('meta'); }
    s.done++; if (r !== 'bad') s.ok++;
    { const ns = S.cards[c.id], w = ns.due - t; if (ns.lrn && w <= 30 * 60000) { s.again.push(c.id); s.q.splice(Math.min(s.q.length, s.i + 1 + (w <= 3 * 60000 ? 4 : w <= 10 * 60000 ? 7 : 12)), 0, c); } }
    save(c.id); s.i++; s.back = false; s.sel = new Set(); s.typed = ''; renderCard(app);
  }
  s.flip = flip; s.grade = grade;
}
document.addEventListener('keydown', e => {
  if (!SESS || !location.hash.startsWith('#sesja')) return;
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  if (e.key === ' ' && !SESS.back) { e.preventDefault(); SESS.flip && SESS.flip(); }
  else if (SESS.back && ['1', '2', '3', '4'].includes(e.key)) SESS.grade(['bad', 'mid', 'ok', 'easy'][+e.key - 1]);
  else if (!SESS.back && /^[a-d]$/.test(e.key)) { const b = $(`#fc .face.f .opt[data-l="${e.key}"]`); b && b.click(); }
});
/* podobieństwo odpowiedzi wpisanej do klucza (podpowiedź, nie wyrok) */
function variants(a) {
  const out = new Set(); const base = a.replace(/\[[^\]]*\]/g, ' ').replace(/\([^)]*\)/g, ' ');
  out.add(base); out.add(a.replace(/[[\]()]/g, ' '));
  for (const m of a.matchAll(/\[(?:i\/lub:|lub:)?([^\]]+)\]/g)) out.add(m[1]);
  for (const m of a.matchAll(/\(([^)]+)\)/g)) out.add(m[1]);
  a.split(/;| lub |\/| albo /).forEach(x => out.add(x.replace(/\[[^\]]*\]|\([^)]*\)/g, ' ')));
  return [...out].map(x => toks(x)).filter(x => x.length);
}
const STOP = new Set(['i', 'w', 'z', 'na', 'do', 'ds', 'o', 'oraz', 'od', 'ze', 'r', 'roku', 'rok', 'lat', 'lata', 'art', 'nr', 'a', 'the', 'of', 'nie']);
function toks(s) { return fold(s).replace(/[^a-z0-9\s-]/g, ' ').split(/[\s-]+/).filter(w => w && !STOP.has(w)); }
function matchScore(user, ans) {
  const u = toks(user); if (!u.length) return 0;
  let best = 0;
  for (const v of variants(ans)) {
    const vs = new Set(v); let hit = 0;
    for (const w of u) if (vs.has(w) || [...vs].some(x => x.length > 4 && w.length > 4 && (x.startsWith(w.slice(0, 5)) || w.startsWith(x.slice(0, 5))))) hit++;
    const prec = hit / u.length, rec = Math.min(1, hit / v.length);
    const f = prec + rec ? 2 * prec * rec / (prec + rec) : 0; if (f > best) best = f;
  }
  return best;
}

const srt = x => String(x || '').split('').sort().join('');
function mcOk(c, sel) { const u = srt(Array.isArray(sel) ? sel.join('') : sel); if (!u) return 0; if (u === srt(c.ans)) return 1; return (c.ka || []).some(v => srt(v) === u) ? 2 : 0; }
const altNote = c => c.ka && c.ka.length ? `<div class="small kalt">Zaliczana jest też odpowiedź: <b>${c.ka.map(v => v.split('').join(', ')).join(' albo ')}</b></div>` : '';
function isRej(id, u) { const a = (S.rej || {})[id]; return !!(a && u && a.includes(nrm(u))); }
function setRej(id, u, on) { if (!u || !String(u).trim()) return; S.rej = S.rej || {}; const x = nrm(u); const a = new Set(S.rej[id] || []); if (on) a.add(x); else a.delete(x); if (a.size) S.rej[id] = [...a]; else delete S.rej[id]; }
function isAcc(id, u) { const a = S.acc[id]; return !!(a && u && a.includes(nrm(u))); }
function setAcc(id, u, on) { if (!u || !u.trim()) return; const x = nrm(u); const a = new Set(S.acc[id] || []); if (on) a.add(x); else a.delete(x); if (a.size) S.acc[id] = [...a]; else delete S.acc[id]; persist(); touch('meta'); }
const TFW = { tak: 't', nie: 'n', prawda: 'p', falsz: 'f' };
function tfScore(u, ans) { const A = nrm(ans), U = nrm(u); if (!(A in TFW)) return null; if (U === A || U === TFW[A]) return 1; return 0; }
function scoreOpen(id, u, ans) { if (!u) return 0; if (isAcc(id, u)) return 1; const t = tfScore(u, ans); return t !== null ? t : matchScore(u, ans); }

// Przeliczenie zapisanych wyników: warianty klucza (MC), uznane odpowiedzi, bez połówek
function migSettings() { const st = S.settings; if (!st._srs2) { if (st.newPerDay === 40 || !st.newPerDay) st.newPerDay = 'auto'; st.ret = st.ret || .9; st._srs2 = 1; persist(); } if (!st._srs3) { st.maxIvl = st.maxIvl || 'auto'; st._srs3 = 1; const k = capExisting(); persist(); if (k) { touch('meta'); for (let i = 0; i < NSH; i++) touch('c' + i); } } }
function rescoreTests(notify) {
  let up = 0, ch = 0;
  for (const t of S.tests || []) {
    if (t.v === 2) continue;
    let dirty = false;
    for (const r of t.res || []) {
      const c = CI[r.id]; if (!c) continue;
      let p = r.pts;
      if (r.k === 'mc') { const ok = mcOk(c, r.user || ''); if (ok && p < 1) { p = 1; r.alt = ok === 2 ? 1 : 0; } }
      else { if (r.user && isAcc(r.id, r.user)) { p = 1; r.acc = 1; } else if (!r.manual && r.user) p = matchScore(r.user, c.a) >= .8 ? 1 : 0; if (p > 0 && p < 1) p = 0; }
      if (p !== r.pts) { if (p > r.pts) up++; r.pts = p; dirty = true; }
    }
    if (dirty) { t.score = t.res.reduce((a, r) => a + r.pts, 0); ch++; }
  }
  if (ch) { persist(); touch('meta'); if (notify && up) setTimeout(() => toast(`Doliczono ${up} ${plural(up, 'punkt', 'punkty', 'punktów')} w zapisanych testach (warianty klucza)`), 600); }
  return up;
}

/* ---------- TESTY ---------- */
const PRESETS = [
  { kind: 'okrsim', title: 'Pełna symulacja okręgowego', desc: 'cz. I (40 pytań, 40 min) → cz. II (zadania + mapa, 40 min) · wynik łączny / 80', real: 'Jak 19 XII: po cz. I widzisz, czy przekroczyłbyś próg 16 pkt, potem rozwiązujesz cz. II. Suma obu części decyduje o awansie (min. 40 / 80 i limit miejsc w okręgu).', mins: 40, pri: 1 },
  { kind: 'szk', title: 'Etap szkolny', desc: '40 pytań wielokrotnego wyboru z działu I · 40 min · awans od 20 pkt', real: 'Kolejność i proporcje tematów jak w losowym arkuszu z lat 2023–2025; pytania z innych edycji i autorskie.', mins: 40 },
  { kind: 'okr1', title: 'Okręgowy – część I', desc: '40 pytań wielokrotnego wyboru z działów I–II · 40 min · punkt tylko za komplet liter', real: 'Do cz. II przechodzi 12 najlepszych w okręgu (min. 16 pkt) – w praktyce trzeba zwykle znacznie więcej. Układ jak w losowym arkuszu 2021–2025: najpierw Polska i pojęcia, potem ONZ, komitety, dzieci i mniejszości, na końcu Europa, NGO i świat. Pytania z innych edycji (ok. 50%), szkolne (15%) i autorskie/aktualne (35%).', mins: 40, pri: 1 },
  { kind: 'okr2', title: 'Okręgowy – część II', desc: 'cz. A: zadania otwarte (ok. 30 pkt) + cz. B: mapa (ok. 10 pkt) · 40 min', real: 'Te same typy zadań co w arkuszu 2023, 2024 lub 2025: szefowie instytucji (stan na XII 2026), komitety traktatowe, generacje praw, NGO – siedziba i rok, skróty i kadencje, Konstytucja, mapa. Całe zadania z innych lat i autorskie.', mins: 40, pri: 1 },
  { kind: 'aut', title: 'Prognoza 2026/27 – okręgowy', desc: '24 pytania testowe + 16 pkt zadań otwartych, wyłącznie pytania autorskie', real: 'Ułożone według tendencji z 13 edycji: rocznice 2026, aktualni szefowie instytucji, zmiany prawa, „pewniaki”.', mins: 40 },
  { kind: 'ctr1', title: 'Centralny – część I', desc: 'mapa + zadania otwarte z działów I–III · 50 pkt / 50 min', real: 'Układ arkusza 2024 lub 2025 (mapa na początku), całe zadania z innych lat i autorskie.', mins: 50 },
  { kind: 'ctr2', title: 'Centralny – część II: KPP UE', desc: 'program zmienny 2026/27 · 40 pkt / 40 min', real: 'Artykuły, tytuły, historia i moc prawna Karty praw podstawowych UE.', mins: 40 },
  { kind: 'quiz', title: 'Quiz finałowy', desc: '10 kategorii · 15 sekund na odpowiedź, jak w finale', real: 'Dla 10 najlepszych po cz. I i II centralnego; rozstrzyga też remisy.', mins: 0 },
];
const KIND_N = { szk: 'Szkolny', okr1: 'Okręgowy cz. I', okr2: 'Okręgowy cz. II', aut: 'Prognoza 2026/27', ctr1: 'Centralny cz. I', ctr2: 'Centralny cz. II (KPP)', custom: 'Własne' };
function vTesty(app, all) {
  const t = now(), e = examDates(), dO = daysTo(e.okr, t), dC = daysTo(e.ctr, t);
  const hist = S.tests.slice().reverse();
  const best = k => { if (k === 'okrsim') { const L = simPairs(); if (!L.length) return ''; const P = L.map(x => x.sum); return `<p class="small tbest">Pełnych symulacji: ${L.length} · ostatnio ${fmtPts(P[P.length - 1])}/80 · najlepiej ${fmtPts(Math.max(...P))}/80</p>`; } const L = S.tests.filter(x => x.kind === k); if (!L.length) return ''; const bb = L.reduce((a, x) => (x.score / Math.max(1, x.max) > a.score / Math.max(1, a.max) ? x : a), L[0]), l = L[L.length - 1]; return `<p class="small tbest">Podejść: ${L.length} · ostatnio ${fmtPts(l.score)}/${fmtPts(l.max)} pkt · najlepiej ${fmtPts(bb.score)}/${fmtPts(bb.max)} pkt</p>`; };
  const card = k => { const p = PRESETS.find(x => x.kind === k); return `<div class="tcard"><h3>${p.title}</h3><p class="small"><b>${p.desc}</b></p><p class="small muted">${p.real}</p>${best(k)}${k === 'okrsim' ? `<div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn pri" data-k="okrsim" data-m="test">Na czas – jak 19 XII</button><button class="btn" data-k="okrsim" data-m="tren">Trening z odpowiedziami</button></div>` : `<button class="btn ${p.pri ? 'pri' : ''}" data-k="${k}">Zacznij</button>`}</div>`; };
  const stage = (title, when, keys, open) => `<details class="tstage" ${open ? 'open' : ''}><summary><b>${title}</b><span class="small muted">${when}</span></summary><div class="tcards">${keys.map(card).join('')}</div></details>`;
  const kinds = Object.keys(KIND_N).filter(k => S.tests.some(x => x.kind === k));
  app.innerHTML = `<div class="eyebrow">Sprawdzanie wiedzy</div><h1>Testy próbne</h1>
  <div class="card trn-card"><b>Tryb rozwiązywania</b><div class="seg" id="tmode" style="margin:8px 0 6px"><button data-m="test">Testowy – odpowiedzi na końcu</button><button data-m="tren">Treningowy – odpowiedzi od razu</button></div><p class="small muted" style="margin:0" id="tmoded"></p></div>
  ${runBanner()}
  <details class="tstage" id="archd" ${S.settings.tdArch !== 0 ? 'open' : ''}><summary><b>Arkusze archiwalne 2013–2025</b><span class="small muted">wszystkie oryginalne arkusze olimpiady, do rozwiązania na ekranie</span></summary><div style="padding:0 16px 16px"><p class="small muted" style="margin-top:0">Każdy arkusz jest przepisany na zadania z polami odpowiedzi – bez zdjęć stron. Mapę, chronologie i zadania „zaznacz” rozwiązujesz klikając. Wynik liczy aplikacja według odpowiedzi z arkusza (z poprawkami opisanymi przy pytaniach); skan oryginału jest na stronie arkusza pod przyciskiem „Pokaż oryginał”.</p><div id="arch">${archiveHTML()}</div></div></details>
  <h2 style="margin-top:26px">Testy próbne</h2>
  <p class="lead">Każdy test próbny ma format prawdziwego etapu: ten sam czas, punktacja i układ tematów co wylosowany arkusz z ostatnich lat, ale z innymi pytaniami – z pozostałych edycji i autorskimi. Pytania, które już widziałeś w testach, losują się rzadziej.</p>
  ${stage('Etap okręgowy', dO >= 0 ? `sobota 19 XII 2026 · za ${dO} ${plural(dO, 'dzień', 'dni', 'dni')}` : 'odbył się 19 XII 2026', ['okrsim', 'okr1', 'okr2', 'aut'], dO >= 0)}
  ${stage('Etap centralny', `sobota 5 VI 2027${dC >= 0 ? ` · za ${dC} dni` : ''}`, ['ctr1', 'ctr2', 'quiz'], dO < 0)}
  ${stage('Etap szkolny', 'odbył się 6 XI 2026 – do rozgrzewki', ['szk'], false)}
  <details class="tstage"><summary><b>Własny test</b><span class="small muted">wybrany temat, pula i liczba pytań</span></summary><div style="padding:4px 16px 16px"><div class="grid g3">
   <label><span class="small muted">Pula</span><select id="cpool"><option value="mc">pytania testowe (szkolne + okręgowe + autorskie)</option><option value="op">zadania otwarte (okręgowe i autorskie)</option><option value="mix">wszystko na okręgowy</option><option value="qz">pytania quizowe</option><option value="kpp">KPP UE</option></select></label>
   <label><span class="small muted">Temat</span><select id="ctop"><option value="">wszystkie</option>${D.topics.map(x => `<option value="${x.c}">${esc(x.n)}</option>`).join('')}</select></label>
   <label><span class="small muted">Liczba pytań</span><input type="number" id="cn" value="20" min="5" max="80"></label>
  </div><label class="ck"><input type="checkbox" id="cbad"> tylko pytania, w których się myliłem (w fiszkach lub testach)</label><button class="btn" id="cgo">Generuj</button></div></details>
  <h2>Historia wyników</h2>
  ${hist.length ? `${kinds.length ? `<div class="card tw"><table class="thist"><thead><tr><th>Rodzaj</th><th>Podejść</th><th>Ostatni</th><th>Średnio</th><th>Najlepszy</th></tr></thead><tbody>${simPairs().length ? (() => { const P = simPairs().map(x => x.sum); return `<tr><td><b>Pełna symulacja okręgowego</b> <span class="small muted">/ 80</span></td><td class="mono">${P.length}</td><td class="mono">${fmtPts(P[P.length - 1])}</td><td class="mono">${fmtPts(Math.round(P.reduce((a, b) => a + b, 0) / P.length))}</td><td class="mono">${fmtPts(Math.max(...P))}</td></tr>`; })() : ''}${kinds.map(k => { const L = S.tests.filter(x => x.kind === k), l = L[L.length - 1], mx = Math.max(...L.map(x => x.max)), same = L.every(x => x.max === mx), P = L.map(x => x.score), bb = L.reduce((a, x) => (x.score / Math.max(1, x.max) > a.score / Math.max(1, a.max) ? x : a), L[0]), avg = Math.round(P.reduce((a, b) => a + b, 0) / P.length); return `<tr><td><b>${KIND_N[k]}</b>${same ? ` <span class="small muted">/ ${fmtPts(mx)}</span>` : ''}</td><td class="mono">${L.length}</td><td class="mono">${fmtPts(l.score)}${same ? '' : ' / ' + fmtPts(l.max)} pkt</td><td class="mono">${same ? fmtPts(avg) + ' pkt' : '–'}</td><td class="mono">${fmtPts(bb.score)}${same ? '' : ' / ' + fmtPts(bb.max)} pkt</td></tr>`; }).join('')}</tbody></table></div>` : ''}
  <div class="card">${(all ? hist : hist.slice(0, 8)).map(t => `<a href="#wynik-${t.id}" style="text-decoration:none;color:inherit">${testRow(t)}</a>`).join('')}${!all && hist.length > 8 ? `<button class="btn sm" id="hall" style="margin-top:10px">Pokaż wszystkie (${hist.length})</button>` : ''}</div>` : '<p class="muted">Jeszcze nie ma wyników.</p>'}`;
  bindSkinAndMode(); bindBanner(app); bindArchive(app);
  $('#archd').addEventListener('toggle', e => { S.settings.tdArch = e.target.open ? 1 : 0; persist(); });
  $$('#app [data-k]').forEach(b => b.onclick = () => { const p = PRESETS.find(x => x.kind === b.dataset.k); if (p.kind === 'quiz') go('#quiz'); else startTest(b.dataset.m ? { ...p, mode: b.dataset.m } : { ...p }); });
  const ha = $('#hall'); if (ha) ha.onclick = () => vTesty(app, true);
  $('#cgo').onclick = () => startTest({ kind: 'custom', title: 'Test własny', pool: $('#cpool').value, topics: $('#ctop').value ? [$('#ctop').value] : null, n: Math.max(5, Math.min(80, +$('#cn').value || 20)), bad: $('#cbad').checked, mins: 0 });
}
/* ---------- generator: testy na szkielecie prawdziwych arkuszy ---------- */
let TASKX = null;
function usedInTests() { const u = new Set(); for (const t of S.tests) for (const r of t.res || []) u.add(r.id); return u; }
function wpick(arr, w) { const s = w.reduce((a, b) => a + b, 0); let r = Math.random() * s; for (let i = 0; i < arr.length; i++) { r -= w[i]; if (r <= 0) return arr[i]; } return arr[arr.length - 1]; }
// MC: kolejność i proporcje tematów jak w wylosowanym prawdziwym arkuszu, pytania z innych edycji i autorskie
function mcSkeleton(stage, years) {
  const yr = pick(years, 1)[0];
  const tpl = CARDS.filter(c => c.k === 'mc' && c.pool === stage && c.yr === yr).sort((a, b) => a.n - b.n);
  const used = new Set(), seen = usedInTests();
  const srcs = stage === 'szk'
    ? [[c => c.pool === 'szk' && c.yr !== yr, .6], [c => (c.pool === 'aut' || c.pool === 'new') && lvlRank[c.lvl] <= 0, .4]]
    : [[c => c.pool === 'okr1' && c.yr !== yr, .5], [c => c.pool === 'szk', .15], [c => (c.pool === 'aut' || c.pool === 'new') && lvlRank[c.lvl] <= 1, .35]];
  const MC = CARDS.filter(c => c.k === 'mc');
  const items = tpl.map(c0 => {
    const opts = srcs.map(([f, w]) => [MC.filter(c => c.t === c0.t && f(c) && !used.has(c.id)), w]).filter(o => o[0].length);
    let c = null;
    if (opts.length) { const arr = wpick(opts, opts.map(o => o[1]))[0]; const fr = arr.filter(x => !seen.has(x.id)); c = pick(fr.length ? fr : arr, 1)[0]; }
    if (!c) c = c0; used.add(c.id); return { id: c.id, pts: 1 };
  });
  return { items, yr };
}
function taskIndex() {
  if (TASKX) return TASKX; const m = new Map();
  for (const c of CARDS) if (c.k === 'op') { const k = c.sid + '#' + c.no; let t = m.get(k); if (!t) m.set(k, t = { k, sid: c.sid, no: c.no, ty: c.ty, t: c.t, tt: c.tt, st: c.st, lvl: c.lvl, y: +String(c.sid).slice(0, 4), pts: +c.pts || 0, ids: [] }); t.ids.push(c.id); }
  return TASKX = [...m.values()];
}
// zadania otwarte: ten sam układ zadań (typ, temat, punktacja) co w wylosowanym arkuszu, ale całe zadania z innych lat i autorskie
// zadanie z tekstem z lukami: luki w tekście odpowiadają polom, więc nie wolno go przycinać
function gapTask(t) { const x = (D.tasks || []).find(z => z.sid === t.sid && String(z.no) === String(t.no)); return !!(x && /class="gap"/.test(x.tx || '')); }
function openSkeleton(stage, years) {
  const yr = pick(years, 1)[0], sid = yr + '_' + stage, T = taskIndex(), seen = usedInTests();
  const tpl = T.filter(t => t.sid === sid);
  const okPool = stage === 'okr2' ? t => t.st === 'okr2' || (t.st === 'aut' && t.lvl !== 'ctr') : t => t.st === 'ctr1' || t.st === 'okr2' || (t.st === 'aut' && !/kpp/.test(t.sid));
  const usedT = new Set(); const items = []; let k = 0, mapPts = 0;
  for (const t0 of tpl) {
    const want = Math.max(1, Math.round(t0.pts || t0.ids.length));
    if (t0.ty === 'mapa') { mapPts += want; continue; }
    if (t0.ty === 'wyp') continue;
    let cand = T.filter(t => t.ty === t0.ty && t.sid !== sid && okPool(t) && !usedT.has(t.k) && t.t !== 'KPP' && t.ids.length >= 2);
    if (t0.ty === 'osoby') cand = cand.filter(t => t.st === 'aut'); // szefowie instytucji – tylko stan aktualny
    if (!cand.length && t0.ty === 'osoby') continue;
    const fresh = t => t.ids.filter(i => !seen.has(i)).length / t.ids.length;
    const tk = cand.length ? wpick(cand, cand.map(t => (t.st === 'aut' ? 2.5 : 1) * (t.t === t0.t ? 2 : 1) * (t.y >= 2020 ? 1.5 : 1) * (t.ids.length >= Math.min(6, want) ? 2 : .5) * (.3 + fresh(t)))) : t0;
    usedT.add(tk.k);
    const n = Math.max(t0.ty === 'chron' ? 1 : 2, Math.min(tk.ids.length, want));
    let ids = tk.ids; if (ids.length > n && !gapTask(tk)) { const keep = new Set(pick(ids, n)); ids = ids.filter(i => keep.has(i)); }
    k++; const g = `Zadanie ${k}. ${tk.tt}`; ids.forEach(id => items.push({ id, pts: 1, g }));
  }
  // dopełnienie do punktacji arkusza (zadania częstych typów)
  const goal = tpl.filter(t => t.ty !== 'mapa' && t.ty !== 'wyp').reduce((a, t) => a + Math.max(1, Math.round(t.pts || t.ids.length)), 0);
  for (let guard = 0; items.length < goal - 1 && guard < 6; guard++) {
    const cand = T.filter(t => ['gen', 'kom', 'skroty', 'liczby', 'def', 'dok'].includes(t.ty) && t.sid !== sid && okPool(t) && !usedT.has(t.k) && t.t !== 'KPP' && t.ids.length >= 2);
    const cand2 = cand.filter(t => !gapTask(t) || t.ids.length <= goal - items.length);
    if (!cand2.length) break; const tk = wpick(cand2, cand2.map(t => (t.st === 'aut' ? 2 : 1) * (t.y >= 2020 ? 1.5 : 1))); usedT.add(tk.k);
    const ids = gapTask(tk) ? tk.ids : tk.ids.slice(0, Math.min(tk.ids.length, goal - items.length)); k++; const g = `Zadanie ${k}. ${tk.tt}`; ids.forEach(id => items.push({ id, pts: 1, g }));
  }
  if (mapPts) { const rows = mapRowsB(Math.max(8, mapPts)); rows.forEach(r => { r.g = stage === 'ctr1' ? r.sub.replace('Część B.', 'Część I.') : r.sub; delete r.sub; }); return { items: stage === 'ctr1' ? [...rows, ...items] : [...items, ...rows], yr }; }
  return { items, yr };
}
function mapRowsB(n) {
  if (!n || !D.mapa) return [];
  const st = D.mapa.states.filter(s => s.n !== 41 && s.n !== 8 && s.n <= 46);
  const seats = D.mapa.seats.map((x, i) => ({ ...x, i })).filter(x => x.n && x.n <= 46);
  const aut = CARDS.filter(c => c.k === 'op' && c.st === 'aut' && c.ty === 'mapa' && c.lvl !== 'ctr');
  const shape = c => (c.f || []).map(f => f.l).join('|');
  const autSeat = aut.filter(c => shape(c) === 'miasto|państwo|nr na mapie'), autDesc = aut.filter(c => shape(c) === 'nr na mapie|państwo|stolica');
  // podzadania jak w arkuszu (9.1, 9.2…): w każdym te same kolumny w tej samej kolejności
  const nSeat = Math.max(2, Math.round(n * .3)), nDesc = Math.max(2, Math.round(n * .25)), nNato = Math.max(2, Math.round(n * .25)), nNum = Math.max(2, n - nSeat - nDesc - nNato);
  const kA = Math.min(autSeat.length, Math.ceil(nSeat / 2));
  const G = ['Część B.1 – siedziby instytucji: miasto, państwo, nr na mapie', 'Część B.2 – państwa z opisu: nr na mapie, nazwa, stolica', 'Część B.3 – nr na mapie, stolica, rok wejścia do NATO i do Wspólnot/UE', 'Część B.4 – państwa o podanych numerach: nazwa i stolica'];
  const seatRows = [...pick(autSeat, kA).map(c => ({ id: c.id })), ...pick(seats, nSeat - kA).map(x => ({ id: 'M-X' + (x.i + 1) }))];
  const descRows = pick(autDesc, nDesc).map(c => ({ id: c.id }));
  const natoS = pick(st.filter(s => s.nato || s.ue), nNato), used = new Set(natoS.map(s => s.n));
  const natoRows = natoS.map(s => ({ id: 'M-S' + s.n }));
  const numRows = pick(st.filter(s => !used.has(s.n)), nNum).map(s => ({ id: 'M-N' + s.n }));
  return [[seatRows, G[0]], [descRows, G[1]], [natoRows, G[2]], [numRows, G[3]]].flatMap(([rows, g]) => rows.length >= 2 ? rows.map(r => ({ ...r, pts: 1, sub: g })) : []);
}
function poolBy(fn) { return CARDS.filter(fn); }
/* ---------- tryb treningowy: ten sam silnik co testy (zadanie → „Sprawdź”), bez ocen fiszek ---------- */
function bindSkinAndMode() {
  const sk = $('#skin');
  if (sk) { const cur = () => document.documentElement.getAttribute('data-skin') === 'onz' ? 'onz' : 'old'; const upd = () => $$('#skin button').forEach(b => b.classList.toggle('on', b.dataset.s === cur())); $$('#skin button').forEach(b => b.onclick = () => { if (b.dataset.s === 'onz') document.documentElement.setAttribute('data-skin', 'onz'); else document.documentElement.removeAttribute('data-skin'); try { localStorage.setItem('owpc-skin', b.dataset.s); } catch (e) {} upd(); toast(b.dataset.s === 'onz' ? 'Nowa grafika' : 'Przywrócono starą grafikę'); }); upd(); }
  const tm = $('#tmode');
  if (tm) { const upd = () => { const m = S.settings.tmode === 'tren' ? 'tren' : 'test'; $$('#tmode button').forEach(b => b.classList.toggle('on', b.dataset.m === m)); $('#tmoded').textContent = m === 'tren' ? 'Bez limitu czasu: przy każdym zadaniu przycisk „Sprawdź” pokazuje klucz i wyjaśnienia. Trening nie zmienia fiszek i nie trafia do historii wyników – błędne pytania dodasz do powtórek jednym przyciskiem na końcu.' : 'Jak na olimpiadzie: limit czasu, punktacja, klucz i wyjaśnienia dopiero po oddaniu. Jedno zadanie na ekranie (albo wszystkie na jednej stronie), numery zadań u góry, przegląd przed oddaniem. Przerwany test zapisuje się i można go wznowić.'; }; $$('#tmode button').forEach(b => b.onclick = () => { S.settings.tmode = b.dataset.m; save(); upd(); }); upd(); }
}
function vTrening(app, a, b) {
  if (a === 't' && b) { const tp = b.split('-'); const ids = shuffle(CARDS.filter(c => c.k === 'mc' && c.ans && tp.includes(c.t))).slice(0, 40).map(c => c.id); if (!ids.length) { toast('Brak pytań w tym zakresie'); go('#testy'); return; } runStart({ kind: 'custom', title: 'Trening z tematu: ' + tp.map(tname).join(', '), tasks: ids.map((id, i) => ({ no: String(i + 1), title: '', pts: 1, ids: [id] })), mins: 0, tr: 1 }); return; }
  go('#testy');
}
// lista {id, pts, g} → zadania silnika v2 (kolejne pozycje z tym samym g tworzą jedno zadanie)
function itemsToTasks(items) {
  const T = []; let k = 0;
  for (const it of items) {
    if (!CI[it.id]) continue;
    const last = T[T.length - 1];
    if (it.g && last && last.g === it.g) { last.ids.push(it.id); last.pts += it.pts || 1; continue; }
    k++; T.push({ no: String(k), title: it.g ? it.g.replace(/^Zadanie \d+\.\s*/, '') : '', g: it.g || '', pts: it.pts || 1, ids: [it.id] });
  }
  return T;
}
function startTest(p) {
  if (p.kind === 'okrsim') p = { ...PRESETS.find(x => x.kind === 'okr1'), title: 'Symulacja okręgowego – cz. I', sim: 's' + Date.now().toString(36), part: 1, mode: p.mode };
  let items = [];
  const mcF = (st, extra) => poolBy(c => c.k === 'mc' && st.includes(c.pool) && (!extra || extra(c)));
  const take = (arr, n) => pick(arr, n).map(c => ({ id: c.id, pts: 1 }));
  const SK = { szk: ['mc', 'szk', ['2023/24', '2024/25', '2025/26']], okr1: ['mc', 'okr1', ['2021/22', '2022/23', '2023/24', '2024/25', '2025/26']], okr2: ['op', 'okr2', ['2023', '2024', '2025']], ctr1: ['op', 'ctr1', ['2024', '2025']] }[p.kind];
  if (SK) { const r = SK[0] === 'mc' ? mcSkeleton(SK[1], SK[2]) : openSkeleton(SK[1], SK[2]); items = r.items; p.title = `${p.title} · układ arkusza ${String(r.yr).length === 4 ? r.yr + '/' + String(+r.yr + 1).slice(2) : r.yr}`; }
  else if (p.kind === 'ctr2') items = take(poolBy(c => c.pool === 'kpp' || (c.pool === 'aut' && c.t === 'KPP')), 40);
  else if (p.kind === 'aut') { const m = take(mcF(['aut'], c => c.t !== 'KPP' && (c.lvl !== 'ctr')), 24), o = buildOpenTest(16, ['aut'], 0); items = [...shuffle(m), ...o]; }
  else if (p.kind === 'custom') {
    let pool = p.pool === 'mcop' ? poolBy(c => (c.k === 'mc' || c.k === 'op') && lvlRank[c.lvl] <= (nextExam(now()) === examDates().okr ? 1 : 2) && c.t !== 'KPP') : p.pool === 'mc' ? mcF(['szk', 'okr1', 'new', 'aut']) : p.pool === 'op' ? poolBy(c => c.k === 'op' && (c.pool === 'okr2' || (c.pool === 'aut' && c.lvl !== 'ctr' && c.t !== 'KPP'))) : p.pool === 'qz' ? poolBy(c => c.k === 'qz') : p.pool === 'kpp' ? poolBy(c => c.pool === 'kpp') : poolBy(c => lvlRank[c.lvl] <= 1);
    if (!p.pool) pool = poolBy(c => lvlRank[c.lvl] <= 2);
    if (p.topics) pool = pool.filter(c => p.topics.includes(c.t));
    if (p.bad) { const wr = new Set(); for (const t of S.tests) for (const r of t.res || []) if (r.pts < 1) wr.add(r.id); pool = pool.filter(c => (S.cards[c.id] && S.cards[c.id].w) || wr.has(c.id)); }
    items = take(pool, p.n || 20);
  }
  if (!items.length) { toast('Brak pytań dla tych ustawień'); return; }
  // symulacja: na czas, chyba że wybrano „Trening” (wtedy obie części z odpowiedziami od razu, wynik łączny na końcu)
  const tr = p.sim ? p.mode === 'tren' : (p.mode || S.settings.tmode) === 'tren' && p.mode !== 'test';
  runStart({ kind: p.kind, title: p.title + (tr ? ' – trening' : ''), tasks: itemsToTasks(items), mins: tr ? 0 : p.mins || 0, tr, sim: p.sim, part: p.part });
}
function buildOpenTest(target, stages, mapPts, allowCtr) {
  const pool = CARDS.filter(c => c.k === 'op' && (stages.includes(c.pool) || (allowCtr && c.pool === 'ctr')) && c.ty !== 'wyp' && c.ty !== 'mapa' && (c.pool !== 'aut' || (c.t !== 'KPP' && (allowCtr || c.lvl !== 'ctr'))));
  const out = []; let sum = 0; const usedTask = {};
  for (const c of shuffle(pool)) { if (sum >= target) break; const k = c.sid + c.no; if ((usedTask[k] || 0) >= 2) continue; usedTask[k] = (usedTask[k] || 0) + 1; out.push({ id: c.id, pts: 1 }); sum++; }
  return [...out.sort(() => Math.random() - .5), ...mapRows(mapPts)];
}
function mapRows(n) {
  if (!n || !D.mapa) return [];
  const st = D.mapa.states.filter(s => s.n !== 41 && s.n !== 8 && s.n <= 46);
  const rows = [];
  for (const s of pick(st, n)) {
    const r = Math.random();
    if (r < .34) rows.push({ id: 'M-N' + s.n, pts: 1 }); else if (r < .7) rows.push({ id: 'M-S' + s.n, pts: 1 });
    else { const seats = D.mapa.seats.map((x, i) => ({ ...x, i })).filter(x => x.n === s.n); rows.push(seats.length ? { id: 'M-X' + (pick(seats, 1)[0].i + 1), pts: 1 } : { id: 'M-S' + s.n, pts: 1 }); }
  }
  return rows;
}
function vWynikOld(app, id) {
  const t = S.tests.find(x => x.id === id); if (!t) { go('#testy'); return; }
  const recalc = () => { t.score = t.res.reduce((a, r) => a + r.pts, 0); };
  const thr = { szk: [20, 'awans do okręgowego (min. 20 pkt)'], okr1: [16, 'próg wejścia do cz. II: 16 pkt (w praktyce trzeba znacznie więcej – przechodzi 12 najlepszych w okręgu)'], okr2: [20, 'połowa punktów cz. II (awans wymaga min. 40/80 łącznie)'], ctr1: [20, 'tytuł finalisty: min. 40% (20/50)'], ctr2: [20, 'połowa punktów cz. II'] }[t.kind];
  const byT = {}; for (const r of t.res) { const c = CI[r.id]; if (!c) continue; const a = byT[c.t] || (byT[c.t] = { n: 0, p: 0 }); a.n++; a.p += r.pts; }
  const open = t.res.filter(r => r.k !== 'mc');
  app.innerHTML = `<div class="eyebrow">Wynik testu · ${fmtDate(t.date)} · ${Math.floor(t.dur / 60)} min ${t.dur % 60} s</div><h1>${esc(t.title)}</h1>
  ${simHTML(t)}
  <div class="grid g3 restop"><div class="card"><div class="pts" id="sc">${fmtPts(t.score)} <span class="small muted">/ ${t.max} pkt</span></div><div class="bar" style="margin-top:10px"><i id="scb" style="width:${pct(t.score, t.max)}%"></i></div>${thr ? `<p class="small" style="margin:10px 0 0">${t.score * (t.kind === 'okr2' || t.kind === 'ctr2' ? 40 / t.max : t.kind === 'ctr1' ? 50 / t.max : 1) >= thr[0] ? '✓' : '✗'} ${thr[1]}</p>` : ''}</div>
  <div class="card" style="grid-column:span 2"><h3>Tematy</h3>${bars(Object.entries(byT).sort((a, b) => a[1].p / a[1].n - b[1].p / b[1].n).map(([k, v]) => [tname(k), pct(v.p, v.n)]), 100, 'c4', '%')}</div></div>
  ${open.length ? `<div class="callout"><b>Pytania otwarte sprawdziła aplikacja – po podobieństwie do poprawnej odpowiedzi.</b> To tylko propozycja: jeśli uznajesz swoją odpowiedź za poprawną, kliknij <b>„✓ Uznaję”</b> – wynik przeliczy się od razu, a ta odpowiedź będzie odtąd zaliczana automatycznie (w testach i fiszkach). Jak na olimpiadzie: 1 albo 0 pkt, bez połówek. <div class="row" style="margin-top:8px"><button class="btn sm" id="accAll">Uznaj wszystkie wpisane jako poprawne</button><button class="btn sm" id="claude" hidden>Oceń otwarte z Claude</button></div></div>` : ''}
  <div class="row noprint resact"><button class="btn pri" id="toSrs">Błędne pytania do powtórek</button><a class="btn" href="#testy">Nowy test</a><span class="small muted">${t.res.filter(r => r.pts >= 1).length} dobrze · ${t.res.filter(r => r.pts < 1).length} źle</span></div>
  <h2 class="revh">Przegląd odpowiedzi</h2>
  <div id="rev">${t.res.map((r, i) => grpHead(t.res, i, true) + revHTML(r, i)).join('')}</div>`;
  const setPts = (i, g) => { const r = t.res[i]; r.pts = g; r.manual = 1; if (r.user) setAcc(r.id, r.user, g >= 1); r.acc = g >= 1 && r.user ? 1 : 0; recalc(); persist(); touch('meta'); $('#sc').innerHTML = `${fmtPts(t.score)} <span class="small muted">/ ${t.max} pkt</span>`; $('#scb').style.width = pct(t.score, t.max) + '%'; $$(`#rev [data-i="${i}"]`).forEach(x => x.classList.toggle('on', +x.dataset.g === r.pts)); const v = $('#vd' + i); if (v) { v.className = 'verdict ' + (r.pts >= 1 ? 'ok' : r.pts > 0 ? 'mid' : 'bad'); v.textContent = r.pts >= 1 ? '1 pkt' : r.pts > 0 ? '½ pkt' : '0 pkt'; } const n = $('#an' + i); if (n) n.textContent = r.acc ? 'Uznana – ta odpowiedź będzie odtąd zaliczana automatycznie.' : ''; };
  $$('#rev [data-g]').forEach(b => b.onclick = () => setPts(+b.dataset.i, +b.dataset.g));
  const s2 = $('#sim2'); if (s2) s2.onclick = () => startTest({ ...PRESETS.find(x => x.kind === 'okr2'), title: 'Symulacja okręgowego – cz. II', sim: t.sim, part: 2, mode: t.tr ? 'tren' : 'test' });
  const aa = $('#accAll'); if (aa) aa.onclick = () => { let n = 0; t.res.forEach((r, i) => { if (r.k !== 'mc' && r.user && r.pts < 1) { setPts(i, 1); n++; } }); toast(n ? `Uznano ${n} ${plural(n, 'odpowiedź', 'odpowiedzi', 'odpowiedzi')}` : 'Nie ma nic do uznania'); };
  $('#toSrs').onclick = () => { let n = 0; for (const r of t.res) if (r.pts < 1) { S.cards[r.id] = schedule(S.cards[r.id], 'bad', now()); touch('c' + shard(r.id)); n++; } persist(); toast(n ? `${n} ${plural(n, 'pytanie trafiło', 'pytania trafiły', 'pytań trafiło')} do powtórek` : 'Bez błędów!'); };
  if (!t.saved) { t.saved = true; save(); }
  claudeGrade(t);
}
function optRev(c, j, chosen, tag = 'button') {
  const L = LET[j], ok = c.ans.includes(L);
  const cls = chosen === null ? (ok ? 'right' : '') : ok ? (chosen ? 'right' : 'miss') : (chosen ? 'wrong' : 'dim');
  const mark = chosen === null ? (ok ? '✔' : L) : ok ? '✔' : chosen ? '✘' : L;
  const tagTxt = chosen === null ? (ok ? '<em class="otag">poprawna</em>' : '') : ok && !chosen ? '<em class="otag">⚠ poprawna – pominięta</em>' : !ok && chosen ? '<em class="otag">✘ błędna – zaznaczona</em>' : ok ? '<em class="otag">✔ poprawna</em>' : '';
  return `<${tag} class="opt ${cls}" ${tag === 'button' ? 'disabled' : 'style="cursor:default"'}><span class="l">${mark}</span><span class="ot">${c.o[j]}</span>${tagTxt}</${tag}>`;
}
function simPairs() {
  const m = {}; for (const t of S.tests) if (t.sim) (m[t.sim] = m[t.sim] || {})[t.part] = t;
  return Object.values(m).filter(x => x[1] && x[2]).map(x => { const a = x[1].score, b = Math.round(x[2].score * 40 / Math.max(1, x[2].max)); return { a, b, sum: a + b, t1: x[1], t2: x[2] }; });
}
function simHTML(t) {
  if (!t.sim) return '';
  const TS = TRSIMS[t.sim] || {};
  const p1 = S.tests.find(x => x.sim === t.sim && x.part === 1) || TS[1], p2 = S.tests.find(x => x.sim === t.sim && x.part === 2) || TS[2];
  if (t.part === 1 && !p2) {
    const ok = t.score >= 16;
    return `<div class="callout simbox"><b>Symulacja okręgowego – koniec cz. I: ${fmtPts(t.score)} / 40 pkt.</b> ${ok ? 'Przekraczasz formalny próg 16 pkt. Na etapie do cz. II przechodzi 12 najlepszych w okręgu, więc im więcej, tym pewniej.' : 'Poniżej formalnego progu 16 pkt – na etapie nie przeszedłbyś do cz. II. Możesz ją zrobić treningowo.'} Najpierw przejrzyj błędy poniżej (na etapie między częściami jest przerwa), potem rozwiąż cz. II – 40 minut.<div class="row" style="margin-top:10px"><button class="btn pri" id="sim2">Zacznij cz. II (40 min)</button></div></div>`;
  }
  if (p1 && p2) {
    const a = p1.score, b = Math.round(p2.score * 40 / Math.max(1, p2.max)), sum = a + b;
    return `<div class="card simbox"><h3>Pełna symulacja okręgowego</h3><div class="grid g3"><div><div class="small muted">cz. I</div><div class="pts">${fmtPts(a)}<span class="small muted"> / 40</span></div></div><div><div class="small muted">cz. II</div><div class="pts">${fmtPts(b)}<span class="small muted"> / 40</span></div></div><div><div class="small muted">razem</div><div class="pts">${fmtPts(sum)}<span class="small muted"> / 80</span></div></div></div>
    <div class="bar" style="margin-top:10px"><i style="width:${pct(sum, 80)}%"></i></div>
    <p class="small" style="margin:10px 0 0">${a >= 16 ? '✓' : '✗'} cz. I: próg wejścia do cz. II – 16 pkt · ${sum >= 40 ? '✓' : '✗'} warunek punktowy awansu na centralny – min. 40 / 80 (o awansie decyduje też limit miejsc w okręgu, więc liczy się każdy punkt ponad próg).</p>
    ${t.tr ? '<p class="small muted" style="margin:6px 0 0">Symulacja treningowa – wynik nie trafia do historii.</p></div>' : `<p class="small muted" style="margin:6px 0 0">${t.part === 1 ? `<a href="#wynik-${p2.id}">Wynik cz. II →</a>` : `<a href="#wynik-${p1.id}">← Wynik cz. I</a>`}</p></div>`}`;
  }
  return '';
}
function grpHead(arr, i, res) {
  const g = arr[i].g; if (!g || (i > 0 && arr[i - 1].g === g)) return '';
  const grp = arr.filter(x => x.g === g); const got = res ? grp.reduce((a, r) => a + r.pts, 0) : null;
  const c = CI[arr[i].id] || {}; const from = c.k === 'op' && c.src ? c.src.split(' · ')[0] : String(arr[i].id).startsWith('M-') ? 'mapa olimpijska' : '';
  return `<div class="tgrp"><span><b>${esc(g)}</b>${from ? `<br><span class="small muted" style="font-family:var(--sans);font-weight:400">źródło: ${esc(from)}</span>` : ''}</span><span class="mono small">${res ? fmtPts(got) + ' / ' : ''}${grp.length} pkt</span></div>`;
}
function revHTML(r, i) {
  const c = CI[r.id]; if (!c) return '';
  let body = `${c.ctx ? `<details class="ctxd"><summary>Tekst do zadania</summary><div class="tktx">${ctxHL(c.ctx, [c.id])}</div></details>` : ''}<div class="fq" style="font-size:17px">${c.q}</div>${c.img ? `<div class="qimg">${c.img}</div>` : ''}${c.mapimg ? mapDetHTML('Pokaż mapę') : ''}`;
  if (c.k === 'mc') body += c.o.map((o, j) => optRev(c, j, (r.user || '').includes(LET[j]), 'div')).join('') + `<div class="mcsum">Twoja odpowiedź: <b>${r.user ? r.user.split('').join(', ') : 'brak'}</b> · klucz: <b>${c.ans.split('').join(', ')}</b>${r.alt ? ' · <span class="ok-t">zaliczona jako wariant klucza</span>' : ''}</div>${altNote(c)}`;
  else body += `<div class="small">Twoja odpowiedź: <b>${r.user ? esc(r.user) : '<span class="muted">brak</span>'}</b></div><div class="ans">Poprawna odpowiedź: ${esc(c.a)}</div>${r.user ? `<div class="seg accseg">${[[1, '✓ Uznaję – 1 pkt'], [0, '✗ 0 pkt']].map(([g, l]) => `<button data-i="${i}" data-g="${g}" class="${r.pts === g ? 'on' : ''}">${l}</button>`).join('')}</div><div class="small ok-t" id="an${i}">${r.acc ? 'Uznana – ta odpowiedź będzie odtąd zaliczana automatycznie.' : ''}</div>` : ''}<div class="small" id="cl${i}"></div>`;
  body += exBox(c) + uBox(c);
  return `<div class="tq"><div class="h"><span>${i + 1}. ${esc(tname(c.t))}</span><span id="vd${i}" class="verdict ${r.pts >= 1 ? 'ok' : r.pts > 0 ? 'mid' : 'bad'}">${r.pts >= 1 ? '1 pkt' : r.pts > 0 ? '½ pkt' : '0 pkt'}</span></div>${body}<div class="src">${esc(c.src || '')}</div></div>`;
}
async function claudeGrade(t) {
  const btn = $('#claude'); if (!btn || !window.claude || typeof window.claude.use !== 'function') return;
  let sample = null; try { sample = await window.claude.use('sample'); } catch (e) {}
  if (!sample) return; btn.hidden = false;
  btn.onclick = async () => {
    const open = t.res.map((r, i) => ({ r, i })).filter(x => x.r.k !== 'mc' && x.r.user);
    if (!open.length) { toast('Brak wpisanych odpowiedzi do oceny'); return; }
    btn.disabled = true; btn.textContent = 'Claude ocenia…';
    const list = open.map(({ r, i }) => { const c = CI[r.id]; return { nr: i + 1, pytanie: c.q.replace(/<[^>]+>/g, ''), klucz: c.a, wyjasnienie: c.e || '', odpowiedz_ucznia: r.user }; });
    const prompt = `Jesteś egzaminatorem Olimpiady Wiedzy o Prawach Człowieka. Oceń odpowiedzi ucznia według odpowiedzi wzorcowych: literówki w nazwiskach i nazwach to błąd, kolejność słów i wielkość liter nie mają znaczenia, nawiasy kwadratowe w kluczu oznaczają warianty dopuszczalne lub elementy nieobowiązkowe. Za odpowiedź zgodną z kluczem daj 1, za każdą inną (także niepełną) 0 – na olimpiadzie nie ma połówek. Zwróć wyłącznie JSON: [{"nr":numer,"pkt":0|1,"uwaga":"krótko po polsku, max 20 słów"}].\n\n${JSON.stringify(list)}`;
    try {
      const out = await sample(prompt, { modelTier: 'quick' });
      const m = (out.text || '').match(/\[[\s\S]*\]/); const arr = m ? JSON.parse(m[0]) : [];
      for (const v of arr) { const i = v.nr - 1; if (!t.res[i]) continue; t.res[i].pts = +v.pkt >= 1 ? 1 : 0; const el = $('#cl' + i); if (el) el.innerHTML = `<b>Claude:</b> ${esc(v.uwaga || '')}`; $$(`#rev [data-i="${i}"]`).forEach(x => x.classList.toggle('on', +x.dataset.g === t.res[i].pts)); }
      t.score = t.res.reduce((a, r) => a + r.pts, 0); persist(); touch('meta');
      $('#sc').innerHTML = `${fmtPts(t.score)} <span class="small muted">/ ${t.max} pkt</span>`; $('#scb').style.width = pct(t.score, t.max) + '%';
      btn.textContent = 'Ocenione przez Claude';
    } catch (e) { btn.disabled = false; btn.textContent = 'Oceń otwarte z Claude'; toast(e && e.code === 'rate_limited' ? 'Za dużo zapytań – spróbuj za chwilę' : 'Ocena niedostępna'); }
  };
}

/* ================= SILNIK TESTÓW v2 – arkusze, testy próbne i trening w jednym, spójnym widoku =================
   Zadanie = { no, title, pts, ids: [id karty…] }. Karta MC – zaznaczanie liter; zadanie otwarte – osobne pole na każdy podpunkt
   (c.f z tools/fields.py: txt, num, map, pick, multi, ord, set, long). Wynik liczony na nowo przy każdym otwarciu (uznane odpowiedzi,
   poprawki klucza). Niedokończony test zapisuje się w przeglądarce (RUNK) i można go wznowić. Trening: „Sprawdź” przy zadaniu,
   bez ocen fiszek – nic nie zmienia powtórek, chyba że użytkownik sam kliknie „Błędne do powtórek”. */
const RUNK = 'owpc-run2';
const ROM = n => ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV'][n] || String(n);
const PARTN = { szk: 'Etap szkolny', okr1: 'Okręgowy – cz. I (test)', okr2: 'Okręgowy – cz. II (zadania otwarte)', ctr1: 'Centralny – cz. I', ctr2: 'Centralny – cz. II (program zmienny)', aut: 'Arkusze autorskie – prognoza 2026/27' };
const AUTN = { okr: 'Okręgowy cz. II – zestaw 1', okr3: 'Okręgowy cz. II – zestaw 2', map: 'Okręgowy cz. II – mapa', src: 'Okręgowy cz. II – teksty źródłowe', ctr: 'Centralny cz. I', kpp: 'Centralny cz. II – Karta praw podstawowych UE (prognoza)', kpp2: 'Centralny cz. II – KPP UE, zestaw A (wzór KNZ 2023/24)', kpp3: 'Centralny cz. II – KPP UE, zestaw B (wzór PDPC 2024/25)', kpp4: 'Centralny cz. II – KPP UE, zestaw C (wzór EKPC 2025/26)', kpp5: 'Centralny cz. II – KPP UE, zestaw D (mieszany)', kpp6: 'Centralny cz. II – KPP UE, zestaw E (mieszany)', kpp7: 'Centralny cz. II – KPP UE, zestaw F (luki, odpowiedniki EKPC)' };
const THR = { szk: [.5, 'awans do okręgowego: min. 20 z 40 pkt'], okr1: [.4, 'próg wejścia do cz. II: 16 z 40 pkt (w praktyce trzeba dużo więcej – przechodzi 12 najlepszych w okręgu)'], okr2: [.5, 'połowa punktów cz. II (awans na centralny wymaga min. 40/80 łącznie)'], ctr1: [.4, 'tytuł finalisty: min. 40% punktów'], ctr2: [.5, 'połowa punktów cz. II'] };
let SHEETS = null;
function allSheets() {
  if (SHEETS) return SHEETS;
  const L = [];
  const mc = {};
  for (const c of CARDS) if (c.k === 'mc' && (c.pool === 'szk' || c.pool === 'okr1')) { const id = String(c.yr).slice(0, 4) + '_' + c.pool; (mc[id] = mc[id] || { id, part: c.pool, yr: c.yr, cs: [] }).cs.push(c); }
  for (const s of Object.values(mc)) { s.cs.sort((a, b) => a.n - b.n); const y = +s.id.slice(0, 4); L.push({ id: s.id, part: s.part, yr: s.yr, ed: ROM(y - 2012), y, mc: 1, name: PARTN[s.part], pts: s.cs.length, min: s.cs.length, ids: s.cs.map(c => c.id) }); }
  for (const s of D.sheets) L.push({ ...s, y: +s.id.slice(0, 4), name: PARTN[s.part], orig: 1 });
  const aut = {}; for (const t of D.tasks) if (t.stage === 'aut') (aut[t.sid] = aut[t.sid] || []).push(t);
  for (const [sid, ts] of Object.entries(aut)) { const q = sid.split('_')[2], pts = ts.reduce((a, t) => a + t.pts, 0); L.push({ id: sid, part: 'aut', yr: '2026/27', ed: 'XIV', y: 2026, name: AUTN[q] || 'Arkusz autorski', aut: q, pts, min: Math.round(pts) }); }
  return SHEETS = L;
}
const sheetById = id => allSheets().find(s => s.id === id);
function sheetTasks(s) {
  if (s.mc) return s.ids.map((id, i) => ({ no: String(i + 1), title: '', pts: 1, ids: [id] }));
  return D.tasks.filter(t => t.sid === s.id).map(t => ({ no: t.no, title: t.title, tx: t.tx, pts: t.pts, ty: t.ty, sc: t.sc, sid: t.sid, ids: CARDS.filter(c => c.k === 'op' && c.sid === s.id && c.no === t.no).map(c => c.id) })).filter(t => t.ids.length);
}
const PARTS = { szk: 'Szkolny', okr1: 'Okręgowy cz. I', okr2: 'Okręgowy cz. II', ctr1: 'Centralny cz. I', ctr2: 'Centralny cz. II' };
function sheetTitle(s) { return s.part === 'aut' ? `Prognoza: ${s.name}` : `${PARTS[s.part]} · ${s.ed} ed. ${s.yr}`; }

/* ---------- pola odpowiedzi ---------- */
function fieldsOf(c) {
  if (!c || c.k === 'mc') return null;
  if (c.f) return c.f;
  return [{ l: '', k: [c.a], m: c.ty === 'wyp' ? 'long' : 'txt' }];
}
const MONTHS = ['stycz', 'lut', 'mar', 'kwie', 'maj', 'czerw', 'lip', 'sierp', 'wrze', 'pazdz', 'listop', 'grud'];
const RMON = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10, xi: 11, xii: 12 };
function dnorm(s) {
  // nazwa miesiąca tylko obok liczby: „3 maja”, „maja 1791”; „mają” (czasownik) nigdy
  let f = fold(String(s).replace(/(^|[^\p{L}])mają(?!\p{L})/giu, '$1 ')).replace(/\b(stycz|lut|mar(?=z|c)|kwie|maj|czerw|lip|sierp|wrze|pazdz|listop|grud)[a-z]*/g, (m, g, o, str) => (/(^|\D)([1-9]|[12]\d|3[01])[\s.]*$/.test(str.slice(Math.max(0, o - 5), o)) || /^\s*\d{4}/.test(str.slice(o + m.length, o + m.length + 6))) ? ' ' + (MONTHS.findIndex(x => m.startsWith(x)) + 1) + ' ' : m);
  f = f.replace(/(\d)\s*[.\s]\s*(i{1,3}|iv|vi{0,3}|ix|xi{0,2}|x)\s*[.\s]\s*(\d)/g, (m, a, r, b) => `${a} ${RMON[r]} ${b}`);
  f = f.replace(/(\d)\s*[.\s]\s*(i{1,3}|iv|vi{0,3}|ix|xi{0,2}|x)\s*(?=$|[,;)]|r\b)/g, (m, a, r) => `${a} ${RMON[r]} `);
  return f;
}
const digs = s => (dnorm(s).match(/\d+/g) || []).map(x => String(+x));
const NUMWORDS = /\b(art|ust|pkt|nr|r|rok|roku|lat|lata|w|wiek|wieku|od|do|ok|okolo|mln|tys|zl|proc|osob|ekspertow|czlonkow|sedziow|poslow|posłow|senatorow|sesje|sesji|razy|kadencja|kadencji|tytulow|artykulow|artykuly|rozdzial|tytul|czesci|czesc|panstw|panstwa|dni|miesiecy|miesiace|sedziowie|sedziow|eksperci|osoby|lub|i|a|n|e|p|o|kodeksu|karnego|pdpc|ekpc|kpd|mppoip|konstytucji|rp|karty|paktu|traktatu|tue|tfue|protokolu|ue|onz|nato|ewg|re)\b/g;
const numLike = k => /\d/.test(k) && !dnorm(k.replace(/\([^)]*\)/g, ' ')).replace(/\d+/g, ' ').replace(/[^a-z]+/g, ' ').replace(NUMWORDS, ' ').trim();
const isNameLike = k => /^[A-ZŁŚŻŹĆŃÓÉÁÜ][^\s,;:]*(?:\s+(?:de|van|von|der|bin|al|da|di|la|le|del|y|Ra’ad|Ki|[A-ZŁŚŻŹĆŃÓÉÁÜ][^\s,;:]*)){1,4}$/.test(k.replace(/\s*\([^)]*\)/g, '').trim());
const accKey = (id, fi) => id + '#' + fi;
const TITLES = new Set(['p', 'po', 'prof', 'dr', 'hab', 'mgr', 'sedzia', 'ks', 'gen', 'pan', 'pani']);
function txtStat(c, fd, fi, v) {
  const u = nrm(v || ''); if (!u) return 'empty';
  if (isRej(accKey(c.id, fi), v)) return 'bad';
  if (isAcc(accKey(c.id, fi), v)) return 'ok';
  if ((fd.no || []).some(k => nrm(k) === u)) return 'bad';
  // mylone słowa, za które w kluczach jest 0 pkt („kulturowych” zamiast „kulturalnych”, „Afryki” zamiast „Afrykańskiej”)
  if ((fd.k || []).every(k => { const fk = fold(k); return [['kulturaln', 'kulturow'], ['afrykansk', 'afryki']].some(([a, b]) => fk.includes(a) && fold(v).includes(b) && !fk.includes(b)); })) return 'bad';   // odpowiedzi błędne podobne do klucza (np. „Organizacja Jedności Afrykańskiej” przy Unii Afrykańskiej)
  const ks = (fd.k || []).filter(Boolean); if (!ks.length) return 'bad';
  if (ks.some(k => nrm(k) === u)) return 'ok';
  const k0 = ks[0];
  if (fd.m === 'num' || fd.m === 'map' || numLike(k0)) {
    const dk = digs(k0), du = digs(v);
    if (dk.length) { if (du.join(' ') === dk.join(' ')) return 'ok'; if (ks.some(k => digs(k).join(' ') === du.join(' ') && du.length)) return 'ok'; if (du.length && du.every(x => dk.includes(x))) return 'near'; return 'bad'; }
  }
  const fk = nrm(k0);
  // numer rzymski (rozdział I, generacja II, część III): wystarczy sam numer
  for (const k of ks) { const rk = nrm(k).match(/(?:^|(?:rozdzial|rozdziale|czesc|czesci|tytul|tytule|generacja|generacji|protokol|dzial|ksiega|etap|sesja|edycja) )([ivxl]{1,6})$/); if (rk && (u === rk[1] || u.endsWith(' ' + rk[1]))) return 'ok'; }
  // odpowiedź TAK/NIE (także „nie należy do NATO”): wystarczy samo „tak”/„nie”; dłuższe klucze na „nie…” oceniane normalnie
  if (fk === 'nie' || fk === 'tak' || /^nie (nalezy|jest czlonkiem|jest strona|ratyfikowala|podpisala)\b/.test(fk)) { const yes = fk.startsWith('tak'); if (u === (yes ? 'tak' : 'nie') || u === fk) return 'ok'; if (/^nie (nalezy|jest)/.test(fk) && /^nie (nalezy|jest)/.test(u)) return 'ok'; if (/^(tak|nie)\b/.test(u)) return 'bad'; }
  const person = (c.ty === 'osoby' || /^kto\b|osoba|imię|nazwisk|prezes|przewodnicz|rzecznik|sekretarz|komisarz|autor|twórca|papież|prezydent|premier|dyktator/i.test(fd.l || '') || /^Kto\b/.test(c.q || '')) && isNameLike(k0);
  if (person) {
    const ut = toks(v).filter(w => !TITLES.has(w));
    // ta sama osoba także w innym przypadku („Józefa Stalina” = „Józef Stalin”): wspólny rdzeń, różnica końcówki ≤ 3 litery
    const same = (a, b) => a === b || (a.length >= 4 && b.length >= 4 && Math.abs(a.length - b.length) <= 3 && a.slice(0, Math.min(a.length, b.length) - 1) === b.slice(0, Math.min(a.length, b.length) - 1));
    const has = (arr, w) => arr.some(x => same(x, w));
    for (const k of ks) { const kt = toks(k); if (kt.length === ut.length && kt.every(w => has(ut, w))) return 'ok'; }
    // samo nazwisko albo inna forma – do uznania; dopisek przy poprawnym nazwisku to błąd
    if (ks.some(k => { const kt = toks(k); return ut.length < kt.length && ut.every(w => has(kt, w)); })) return 'near';
    return 'bad';
  }
  const m = Math.max(...ks.map(k => matchScore(v, k)));
  return m >= .8 ? 'ok' : m >= .45 ? 'near' : 'bad';
}
// ocena jednej karty: { fr: [ułamki punktu za każde pole], st: [statusy] }
function evalItem(c, v, man) {
  if (c.k === 'mc') { const sel = Array.isArray(v) ? v : []; const ok = sel.length ? mcOk(c, sel) : 0; return { fr: [ok ? 1 : 0], st: [!sel.length ? 'empty' : ok ? 'ok' : 'bad'], alt: ok === 2 }; }
  const F = fieldsOf(c), V = Array.isArray(v) ? v : [], fr = [], st = [];
  const setIdx = F.map((f, i) => f.m === 'set' ? i : -1).filter(i => i >= 0);
  const setRes = {};
  if (setIdx.length) {   // pola zamienne: każdą odpowiedź dopasuj do innej części klucza
    const used = new Set(), seen = new Set();
    for (const i of setIdx) {
      const val = V[i] || ''; if (!nrm(val)) { setRes[i] = 'empty'; continue; }
      if (seen.has(nrm(val))) { setRes[i] = 'bad'; continue; }   // ta sama odpowiedź drugi raz – bez punktu
      seen.add(nrm(val));
      if (isRej(accKey(c.id, i), val)) { setRes[i] = 'bad'; continue; }
      if (isAcc(accKey(c.id, i), val)) { setRes[i] = 'ok'; continue; }
      let best = 'bad', bj = -1;
      for (const j of setIdx) { if (used.has(j)) continue; const s = txtStat({ ...c, id: '_' }, { ...F[j], m: 'txt' }, j, val); if (s === 'ok') { best = 'ok'; bj = j; break; } if (s === 'near' && best !== 'ok') { best = 'near'; bj = j; } }
      if (bj >= 0 && best === 'ok') used.add(bj);
      setRes[i] = best;
    }
  }
  F.forEach((fd, i) => {
    const val = V[i];
    let s = 'empty', f = 0;
    if (fd.m === 'set') s = setRes[i];
    else if (fd.m === 'pick') { if (val) s = fd.k.some(k => fold(val) === fold(k) && (fd.o || []).some(o => fold(o) === fold(k))) ? 'ok' : 'bad'; }
    else if (fd.m === 'multi') { const a = Array.isArray(val) ? val.map(x => fd.o[x]) : []; if (a.length) { const good = a.filter(x => fd.k.includes(x)).length, bad = a.length - good; f = Math.max(0, (good - bad) / fd.k.length); s = f >= 1 ? 'ok' : f > 0 ? 'part' : 'bad'; } }
    else if (fd.m === 'ord') { const a = Array.isArray(val) ? val.map(x => fd.o[x]) : []; if (a.length) { const good = fd.k.filter((x, j) => a[j] === x).length; f = good / fd.k.length; s = f >= 1 ? 'ok' : f > 0 ? 'part' : 'bad'; } }
    else if (fd.m === 'long') { const m = man && man[accKey(c.id, i)]; if (m != null) { f = m; s = m >= 1 ? 'ok' : m > 0 ? 'part' : 'bad'; } else s = val && val.trim() ? 'man' : 'empty'; }
    else s = txtStat(c, fd, i, val);
    if (s === 'ok') f = 1; else if (s !== 'part') f = s === 'man' ? 0 : f;
    fr.push(f); st.push(s);
  });
  return { fr, st };
}
function evalTask(t, ans, man) {
  let units = 0, got = 0; const items = {};
  for (const id of t.ids) { const c = CI[id]; if (!c) continue; const e = evalItem(c, ans[id], man); items[id] = e; units += e.fr.length; got += e.fr.reduce((a, b) => a + b, 0); }
  const raw = units ? t.pts * got / units : 0;
  let pts = Math.floor(raw + 1e-9);   // tylko pełne punkty – na olimpiadzie nie ma połówek
  // „1 pkt za prawidłowy wiersz” (np. miasto, państwo, nr): gdy punktów jest tyle co wierszy, a wiersz ma kilka pól,
  // liczą się pełne wiersze albo – korzystniej dla ucznia – pełne kolumny (zasada z kluczy okręgowych cz. II)
  const rowsIds = t.ids.filter(id => items[id] && CI[id] && CI[id].k !== 'mc');
  // zasady z klucza: progi („8 pkt za 12 odp.; 7 pkt – 11 odp.…”) albo „po 1 pkt za każde n odpowiedzi”
  // jednostki jak w kluczu: pole = 1 odpowiedź; kolejność/wybór wielokrotny = tyle odpowiedzi, ile elementów klucza
  let nOk = 0, nAll = 0;
  for (const id of t.ids) { const c = CI[id], e = items[id]; if (!c || !e) continue; if (c.k === 'mc') { nAll++; nOk += e.fr[0] >= 1 ? 1 : 0; continue; }
    fieldsOf(c).forEach((fd, j) => { const n = (fd.m === 'ord' || fd.m === 'multi') && fd.k ? fd.k.length : 1; nAll += n; nOk += n > 1 ? Math.round((e.fr[j] || 0) * n) : (e.fr[j] >= 1 ? 1 : 0); }); }
  const top = t.sc && t.sc.scale ? t.sc.scale.reduce((a, r) => Math.max(a, r[1]), 0) : 0;
  if (t.sc && t.sc.scale && nAll === top) { let p = 0; for (const [lo, hi, q] of t.sc.scale) if (nOk >= lo && (nOk <= hi || hi === top)) p = Math.max(p, q); pts = Math.min(t.pts, p); }
  else if (t.sc && t.sc.per && nAll === t.pts * t.sc.per) pts = Math.min(t.pts, Math.floor(nOk / t.sc.per));
  else if (rowsIds.length > 1 && ((t.sc && t.sc.rows) || (!t.sc && rowsIds.length === t.pts && /_aut/.test(t.sid || ''))) && rowsIds.every(id => items[id].fr.length > 1 && items[id].fr.length === items[rowsIds[0]].fr.length)) {
    const rows = rowsIds.filter(id => items[id].fr.every(f => f >= 1)).length;
    const nc = items[rowsIds[0]].fr.length; let cols = 0;
    for (let j = 0; j < nc; j++) if (rowsIds.every(id => items[id].fr[j] >= 1)) cols++;
    pts = Math.min(t.pts, Math.max(rows, cols));
  }
  return { pts, max: t.pts, items, units, got };
}
const answered = v => Array.isArray(v) ? v.some(x => Array.isArray(x) ? x.length : (x && String(x).trim())) : !!(v && String(v).trim());
function filled(t, ans) { let n = 0, f = 0; for (const id of t.ids) { const c = CI[id]; if (!c) continue; const v = ans[id]; if (c.k === 'mc') { n++; if (v && v.length) f++; continue; } const F = fieldsOf(c); F.forEach((fd, i) => { n++; const x = v && v[i]; if (Array.isArray(x) ? x.length : (x && String(x).trim())) f++; }); } return n ? (f === 0 ? 0 : f === n ? 2 : 1) : 0; }

/* ---------- start, zapis, wznowienie ---------- */
function runStart(spec) {
  pauseRun(true);
  RUN = { v: 2, id: 't' + Date.now().toString(36), kind: spec.kind, title: spec.title, sid: spec.sid || null, sim: spec.sim, part: spec.part, mins: spec.mins || 0, tr: spec.tr ? 1 : 0, tasks: spec.tasks, ans: {}, chk: {}, man: {}, pi: 0, all: !!S.settings.pgAll, used: 0, t0: now(), start: now() };
  saveRun(); if (location.hash === '#test') route(); else go('#test');
}
function elapsed(R) { return (R.used || 0) + (R.t0 ? now() - R.t0 : 0); }
function saveRun() { if (!RUN || RUN.v !== 2) return; try { const x = { ...RUN, used: elapsed(RUN), t0: 0 }; delete x.timer; localStorage.setItem(RUNK, JSON.stringify(x)); } catch (e) {} }
let saveT = 0; function saveSoon() { clearTimeout(saveT); saveT = setTimeout(saveRun, 400); }
function loadRun() { try { const x = JSON.parse(localStorage.getItem(RUNK)); return x && x.v === 2 && x.tasks ? x : null; } catch (e) { return null; } }
function dropRun() { try { localStorage.removeItem(RUNK); } catch (e) {} if (RUN && RUN.timer) clearInterval(RUN.timer); RUN = null; }
function pauseRun(silent) { if (!RUN || RUN.v !== 2) return; if (RUN.timer) clearInterval(RUN.timer); RUN.used = elapsed(RUN); RUN.t0 = 0; saveRun(); RUN = null; if (!silent) toast('Test wstrzymany – możesz go wznowić z zakładki Testy'); }
function runBanner() {
  const x = loadRun(); if (!x) return '';
  const done = x.tasks.filter(t => filled(t, x.ans)).length, left = x.mins ? Math.max(0, x.mins * 60000 - x.used) : 0;
  return `<div class="callout runban"><b>Niedokończony ${x.tr ? 'trening' : 'test'}: ${esc(x.title)}</b><br><span class="small">rozwiązane zadania: ${done}/${x.tasks.length}${x.mins ? ` · zostało ${Math.floor(left / 60000)} min ${Math.floor(left % 60000 / 1000)} s` : ''}</span><div class="row" style="margin-top:8px"><button class="btn pri sm" data-run="go">Wznów</button><button class="btn sm" data-run="drop">Porzuć</button></div></div>`;
}
function bindBanner(root) {
  $$('[data-run]', root).forEach(b => b.onclick = () => { if (b.dataset.run === 'go') go('#test'); else ask('Porzucić niedokończony test? Wpisane odpowiedzi przepadną.', 'Porzuć', () => { dropRun(); route(); }); });
}

/* ---------- widok rozwiązywania ---------- */
function vTest(app) {
  if (!RUN) { const x = loadRun(); if (!x) { go('#testy'); return; } RUN = x; }
  const R = RUN; R.t0 = now();
  const T = R.tasks, N = T.length;
  const mcOnly = T.every(t => t.ids.length === 1 && (CI[t.ids[0]] || {}).k === 'mc');
  const navCls = i => { const f = filled(T[i], R.ans); return `pgn ${i === R.pi && !R.all ? 'cur' : ''} ${f === 2 ? 'full' : f === 1 ? 'part' : ''} ${R.tr && R.chk[i] ? 'chk' : ''}`; };
  app.innerHTML = `<div class="sticky noprint runbar"><div class="row between"><span class="rtitle"><b>${esc(R.title)}</b>${R.tr && !/trening/i.test(R.title) ? ' <span class="pill">trening</span>' : ''}</span><span class="row"><span class="timer" id="tm"></span><button class="btn sm" id="rv">Przegląd</button><button class="btn pri sm" id="fin">${R.tr ? 'Zakończ' : 'Oddaj test'}</button></span></div>
  <div class="pgnav" id="pgnav">${T.map((t, i) => `<button class="${navCls(i)}" data-pg="${i}" title="Zadanie ${esc(t.no)}">${esc(t.no)}</button>`).join('')}</div></div>
  <div id="tk"></div>
  <div class="row between noprint pgfoot"><span class="row"><button class="btn" id="prev">← Poprzednie</button><button class="btn pri" id="next">Następne →</button></span><label class="ck small"><input type="checkbox" id="pgall" ${R.all ? 'checked' : ''}> wszystkie zadania na jednej stronie</label></div>`;
  const tk = $('#tk');
  const upNav = () => { $$('#pgnav [data-pg]').forEach(b => b.className = navCls(+b.dataset.pg)); const cur = $('#pgnav .cur'); if (cur && cur.scrollIntoView) { const nav = $('#pgnav'); const l = cur.offsetLeft - nav.clientWidth / 2 + cur.clientWidth / 2; nav.scrollTo ? nav.scrollTo({ left: l, behavior: 'smooth' }) : (nav.scrollLeft = l); } };
  const show = () => {
    tk.innerHTML = R.all ? T.map((t, i) => taskHTML(R, i)).join('') : taskHTML(R, R.pi);
    $('#prev').disabled = R.all || R.pi === 0; $('#next').textContent = R.all || R.pi === N - 1 ? (R.tr ? 'Zakończ trening' : 'Przegląd i oddanie') : 'Następne →';
    upNav(); mountTaskMaps(tk, R);
    if (!R.all) { const f = tk.querySelector('input:not([disabled]),textarea:not([disabled])'); if (f && matchMedia('(pointer:fine)').matches && !mcOnly) f.focus({ preventScroll: true }); }
  };
  const goPg = i => { R.pi = Math.max(0, Math.min(N - 1, i)); R.all = false; $('#pgall').checked = false; saveSoon(); show(); window.scrollTo(0, 0); };
  $('#pgnav').onclick = e => { const b = e.target.closest('[data-pg]'); if (!b) return; if (R.all) { const el = $(`#tk [data-ti="${b.dataset.pg}"]`); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); R.pi = +b.dataset.pg; upNav(); } else goPg(+b.dataset.pg); };
  $('#prev').onclick = () => goPg(R.pi - 1);
  $('#next').onclick = () => { if (R.all || R.pi === N - 1) review(); else goPg(R.pi + 1); };
  $('#pgall').onchange = e => { R.all = e.target.checked; S.settings.pgAll = R.all; persist(); saveSoon(); show(); };
  $('#rv').onclick = review; $('#fin').onclick = () => R.tr ? finishRun() : review();
  // wpisywanie
  tk.oninput = e => { const x = e.target.closest('[data-id][data-fi]'); if (!x || x.tagName === 'DIV') return; const id = x.dataset.id, fi = +x.dataset.fi; const a = R.ans[id] = (R.ans[id] || []).slice(); a[fi] = x.value; saveSoon(); upNav(); };
  tk.onkeydown = e => { if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return; e.preventDefault(); const ins = $$('#tk input:not([disabled]),#tk textarea:not([disabled])'); const i = ins.indexOf(e.target); if (i >= 0 && ins[i + 1]) ins[i + 1].focus(); else e.target.blur(); };
  tk.onfocusin = e => { const x = e.target.closest('input[data-map]'); R.mapF = x ? x : R.mapF; };
  tk.onclick = e => {
    const o = e.target.closest('.opt[data-id]');
    if (o && !o.disabled) { const id = o.dataset.id, L = o.dataset.l; const s = new Set(R.ans[id] || []); s.has(L) ? s.delete(L) : s.add(L); R.ans[id] = [...s].sort(); o.classList.toggle('sel'); o.setAttribute('aria-pressed', o.classList.contains('sel')); saveSoon(); upNav(); return; }
    const ch = e.target.closest('.chip[data-v]');
    if (ch && !ch.disabled) {
      const box = ch.closest('[data-fi]'), id = box.dataset.id, fi = +box.dataset.fi, fd = fieldsOf(CI[id])[fi], v = ch.dataset.v;
      const a = R.ans[id] = (R.ans[id] || []).slice();
      if (fd.m === 'pick') a[fi] = a[fi] === v ? '' : v;
      else if (fd.m === 'multi') { const s = new Set(a[fi] || []); s.has(+v) ? s.delete(+v) : s.add(+v); a[fi] = [...s].sort((x, y) => x - y); }
      else if (fd.m === 'ord') { const s = (a[fi] || []).slice(); const j = s.indexOf(+v); if (j >= 0) s.splice(j, 1); else s.push(+v); a[fi] = s; }
      box.outerHTML = fieldHTML(CI[id], fd, fi, a[fi], R, false); saveSoon(); upNav(); return;
    }
    const clr = e.target.closest('[data-clr]'); if (clr) { const box = clr.closest('[data-fi]'), id = box.dataset.id, fi = +box.dataset.fi; const a = R.ans[id] = (R.ans[id] || []).slice(); a[fi] = []; box.outerHTML = fieldHTML(CI[id], fieldsOf(CI[id])[fi], fi, [], R, false); saveSoon(); upNav(); return; }
    const tgb = e.target.closest('[data-tg]'); if (tgb) { const [id, fi] = tgb.dataset.tg.split('|'); const v = ((R.ans[id] || [])[+fi]) || ''; const k = accKey(id, fi), ok = tgb.dataset.st === 'ok'; if (ok) { setAcc(k, v, false); setRej(k, v, true); toast('Odpowiedź nieuznana'); } else { setRej(k, v, false); setAcc(k, v, true); toast('Odpowiedź uznana'); } persist(); touch('meta'); const sec = tgb.closest('[data-ti]'); sec.outerHTML = taskHTML(R, +sec.dataset.ti); mountTaskMaps(tk, R); upNav(); return; }
    const ck = e.target.closest('[data-chk]'); if (ck) { const i = +ck.dataset.chk; R.chk[i] = 1; saveSoon(); const sec = ck.closest('[data-ti]'); sec.outerHTML = taskHTML(R, i); mountTaskMaps(tk, R); upNav(); return; }
  };
  // zegar
  if (R.timer) clearInterval(R.timer);
  const tick = () => { const el = $('#tm'); if (!el || RUN !== R) { clearInterval(R.timer); return; } const t = elapsed(R); if (R.mins) { const left = R.mins * 60000 - t; if (left <= 0) { el.textContent = '0:00'; clearInterval(R.timer); toast('Koniec czasu – test oddany'); finishRun(); return; } el.textContent = `${Math.floor(left / 60000)}:${String(Math.floor(left % 60000 / 1000)).padStart(2, '0')}`; el.classList.toggle('low', left < 5 * 60000); } else el.textContent = `${Math.floor(t / 60000)}:${String(Math.floor(t % 60000 / 1000)).padStart(2, '0')}`; };
  tick(); R.timer = setInterval(tick, 1000);
  show();
  function review() {
    const st = T.map((t, i) => [i, filled(t, R.ans)]);
    const empty = st.filter(x => !x[1]).length, part = st.filter(x => x[1] === 1).length;
    const d = document.createElement('div'); d.className = 'modal';
    d.innerHTML = `<div class="mbox revbox" role="dialog" aria-modal="true"><h3 style="margin-top:0">Przegląd przed oddaniem</h3><p class="small">${empty ? `Bez odpowiedzi: <b>${empty}</b> ${plural(empty, 'zadanie', 'zadania', 'zadań')}. ` : ''}${part ? `Częściowo: <b>${part}</b>. ` : ''}${!empty && !part ? 'Wszystkie zadania mają odpowiedzi.' : 'Kliknij numer, żeby wrócić do zadania.'}</p>
    <div class="pgnav">${st.map(([i, f]) => `<button class="pgn ${f === 2 ? 'full' : f === 1 ? 'part' : ''}" data-go="${i}">${esc(T[i].no)}</button>`).join('')}</div>
    <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn" data-x="0">Wróć do testu</button><button class="btn pri" data-x="1">${R.tr ? 'Zakończ trening' : 'Oddaj test'}</button></div></div>`;
    document.body.appendChild(d);
    d.onclick = e => { const g = e.target.closest('[data-go]'); if (g) { d.remove(); goPg(+g.dataset.go); return; } const x = e.target.dataset.x; if (e.target === d || x === '0') d.remove(); if (x === '1') { d.remove(); finishRun(); } };
  }
}
function taskHTML(R, i) {
  const t = R.tasks[i], shown = R.tr && R.chk[i], ev = shown ? evalTask(t, R.ans, R.man) : null;
  const one = t.ids.length === 1 && (CI[t.ids[0]] || {}).k === 'mc';
  const pickMap = t.ids.some(id => (fieldsOf(CI[id]) || []).some(f => f.m === 'map'));
  // jedna mapa na całe zadanie – także gdy pytania tylko pokazują mapę (zamiast osobnej mapy przy każdym pytaniu)
  const hasMap = pickMap || (t.ids.length > 1 && t.ids.some(id => (CI[id] || {}).mapimg));
  return `<section class="tk ${one ? 'tk1' : ''} ${tableTask(t) ? 'tktab' : ''}" data-ti="${i}"><div class="tkh"><span><b>Zadanie ${esc(t.no)}.</b>${t.title ? ' ' + esc(t.title) : ''}</span><span class="mono small">${ev ? `${fmtPts(ev.pts)} / ` : ''}${fmtPts(t.pts)} pkt</span></div>
  ${(() => { if (t.tx) return `<div class="tktx">${t.tx}</div>`; const x = new Set(t.ids.map(id => (CI[id] || {}).ctx)).size === 1 && (CI[t.ids[0]] || {}).ctx; if (!x) return '';
    // pytanie wyjęte z zadania: zaznacz jego lukę / opis w tekście
    return `<div class="tktx">${ctxHL(x, t.ids)}</div>`; })()}
  ${hasMap ? `<div class="tkgrid"><div class="tkmap" data-map="${i}"${pickMap ? ' data-pick="1"' : ''}><div class="small muted tkmaph">${pickMap ? 'Mapa do zadania – kliknij państwo, żeby wpisać jego numer w zaznaczone pole „nr”.' : 'Mapa do zadania – numeracja państw jak na mapie olimpijskiej.'}</div><div class="mapslot"></div></div><div class="tkitems">` : ''}
  ${shown && t.ids.some(id => (fieldsOf(CI[id]) || []).some(f => ['txt', 'num', 'map', 'set'].includes(f.m))) ? '<div class="small muted" style="margin:-2px 0 8px">Ocenę każdej odpowiedzi możesz zmienić, klikając ✓ / ✗ obok niej.</div>' : ''}
  ${tableTask(t) ? tableHTML(t, R, shown, ev) : t.ids.map(id => itemHTML(CI[id], R, shown, ev, hasMap)).join('')}${hasMap ? '</div></div>' : ''}
  ${R.tr && !shown ? `<div class="row" style="margin-top:10px"><button class="btn pri" data-chk="${i}">Sprawdź zadanie</button></div>` : ''}</section>`;
}
// zadania-tabele (np. „miasto, państwo, nr na mapie” dla kilku instytucji) – jak w arkuszu: nagłówek raz, wiersz na pozycję
function tableTask(t) {
  if (t.ids.length < 2) return false;
  const C = t.ids.map(id => CI[id]); if (C.some(c => !c || c.k === 'mc')) return false;
  const FF = C.map(c => fieldsOf(c)); const n = FF[0].length;
  if (n < 2 || n > 4) return false;
  return FF.every(F => F.length === n && F.every((f, j) => ['txt', 'num', 'map'].includes(f.m) && ['txt', 'num', 'map'].includes(FF[0][j].m) && (f.m === 'map') === (FF[0][j].m === 'map')));
}
function rowLabel(c) { const q = String(c.q).replace(/\?$/, ''); const i = q.indexOf(' – '); return i > 0 ? q.slice(0, i) : q; }
function rowRest(c) { const q = String(c.q).replace(/[?.]$/, ''); const i = q.indexOf(' – '); return i > 0 ? q.slice(i + 3).replace(/^rozwiń( skrót)? i /, '') : ''; }
function tableHTML(t, R, shown, ev) {
  const C = t.ids.map(id => CI[id]), FF = C.map(c => fieldsOf(c)), n = FF[0].length;
  const heads = FF[0].map((f, j) => { const L = [...new Set(FF.map(F => F[j].l || ''))].filter(Boolean); if (L.length < 2) return L[0] || ''; const W = L.map(x => x.split(' ')); let k = 0; while (W.every(w => w[k] && w[k] === W[0][k])) k++; return k ? W[0].slice(0, k).join(' ') + ' ' + W.map(w => w.slice(k).join(' ')).join(' / ') : L.join(' / '); });
  const cols = FF[0].map((f, j) => { if (f.m === 'map' || f.m === 'num') return 'minmax(76px,.55fr)'; const len = Math.max(...FF.map(F => Math.max(...(F[j].k || ['']).map(k => String(k).length)))); return `minmax(110px,${Math.min(2.4, Math.max(.8, len / 14)).toFixed(2)}fr)`; }).join(' ');
  // długie opisy wierszy: opis nad polami na całą szerokość (zamiast wąskiej kolumny)
  const wide = Math.max(...C.map(c => rowLabel(c).length)) > 34;
  const RR = C.map(rowRest), hint = !FF[0].some(f => f.m === 'map') && new Set(RR).size > 1 && RR.every(x => x && x.length <= 70 && !x.includes(' – '));
  const rows = C.map((c, r) => { const v = R.ans[c.id], e = ev && ev.items[c.id];
    return `<div class="ttq${wide ? ' ttqw' : ''}">${esc(rowLabel(c))}${hint ? `<div class="small muted ttrest">${esc(rowRest(c))}</div>` : ''}${c.img ? `<div class="ttimg">${c.img}</div>` : ''}</div>${FF[r].map((fd, i) => { const st = e && e.st[i]; return `<div class="ttc ${shown && st ? 's-' + st : ''}">${fieldHTML(c, { ...fd, l: '', ph: heads[i] }, i, v && v[i], R, shown, st)}${shown && st && st !== 'ok' && fd.k && fd.k[0] ? `<div class="ttk">${esc(fd.k[0])}</div>` : ''}</div>`; }).join('')}`; }).join('');
  const notes = shown ? C.filter(c => c.e || c.u) : [];
  const keys = notes.length ? `<div class="ttkeys">${notes.map(c => `<div class="small"><b>${esc(rowLabel(c))}</b> – ${c.e ? esc(c.e) : ''}${c.u ? ` <span class="ttu">Uwaga: ${esc(c.u)}</span>` : ''}</div>`).join('')}</div>` : '';
  // krótkie nagłówki: „nr na mapie” → „nr”; wspólny początek kilku kolumn (np. „rok wejścia do”) – raz, nad tymi kolumnami
  const short = heads.map((h, j) => FF[0][j].m === 'map' ? 'nr' : h);
  const idx = short.map((h, j) => j).filter(j => FF[0][j].m !== 'map');
  let cap = '';
  if (idx.length >= 2) { const W = idx.map(j => short[j].split(' ')); let k = 0; while (W.every(w => w.length > k + 1 && w[k] === W[0][k])) k++;
    if (k >= 2) { idx.forEach((j, x) => short[j] = W[x].slice(k).join(' ')); const a0 = idx[0] + (wide ? 1 : 2), a1 = idx[idx.length - 1] + (wide ? 2 : 3); if (idx.every((j, x) => !x || j === idx[x - 1] + 1)) cap = `<div class="ttcap" style="grid-column:${a0}/${a1}">${esc(W[0].slice(0, k).join(' '))}:</div>`; else idx.forEach(j => short[j] = heads[j]); } }
  return `<div class="ttab${wide ? ' wide' : ''}" style="grid-template-columns:${wide ? '' : 'minmax(118px,1fr) '}${cols}">${cap}${wide ? '' : '<div class="tth"></div>'}${short.map((h, j) => `<div class="tth" title="${esc(heads[j])}">${esc(h)}</div>`).join('')}${rows}</div>${keys}`;
}
function itemHTML(c, R, shown, ev, inMap) {
  if (!c) return '';
  const v = R.ans[c.id];
  if (c.k === 'mc') {
    const e = ev && ev.items[c.id];
    const opts = shown ? c.o.map((o, j) => optRev(c, j, (v || []).includes(LET[j]), 'div')).join('') : c.o.map((o, j) => `<button class="opt ${(v || []).includes(LET[j]) ? 'sel' : ''}" data-id="${c.id}" data-l="${LET[j]}" aria-pressed="${(v || []).includes(LET[j])}"><span class="l">${LET[j]}</span><span class="ot">${o}</span></button>`).join('');
    return `<div class="it" data-it="${c.id}"><div class="fq">${c.q}</div>${c.img ? `<div class="qimg">${c.img}</div>` : ''}${opts}${shown ? `<div class="mcsum">Poprawne: <b>${c.ans.split('').join(', ')}</b>${e && e.alt ? ' · <span class="ok-t">zaliczona jako wariant klucza</span>' : ''}</div>${altNote(c)}${exNotes(c)}` : ''}</div>`;
  }
  const F = fieldsOf(c), e = ev && ev.items[c.id];
  return `<div class="it" data-it="${c.id}"><div class="iq">${c.k === 'op' ? esc(qShort(c, F)) : c.q}</div>${c.img ? `<div class="qimg">${c.img}</div>` : ''}${c.mapimg && !inMap && !F.some(f => f.m === 'map') ? mapDetHTML('Pokaż mapę') : ''}
  <div class="flds ${F.length > 1 && F.every(f => ['txt', 'num', 'map', 'set'].includes(f.m)) ? 'multi' : ''}" ${F.length > 1 && F.length <= 3 && F.every(f => ['txt', 'num', 'map', 'set'].includes(f.m)) ? `style="--fcols:${F.map(f => f.m === 'map' || f.m === 'num' ? 'minmax(80px,.6fr)' : `minmax(130px,${Math.min(2.6, Math.max(.9, String((f.k || [''])[0]).length / 14)).toFixed(2)}fr)`).join(' ')}"` : ''}>${F.map((fd, i) => fieldHTML(c, fd, i, v && v[i], R, shown, e && e.st[i])).join('')}</div>
  ${shown ? `<div class="keyrow"><span class="small muted">Poprawna odpowiedź:</span> <b>${keyText(c)}</b></div>${exNotes(c)}` : ''}</div>`;
}
const keyText = c => esc(c.a);
// polecenie bez wyliczenia opcji, gdy te same opcje są przyciskami pod spodem
function qShort(c, F) { const q = String(c.q); if (F.length !== 1 || !['ord', 'pick', 'multi'].includes(F[0].m) || !F[0].o) return q; const i = q.indexOf(':'); if (i < 0) return q; const tail = q.slice(i + 1); return F[0].o.filter(o => tail.includes(o)).length >= Math.min(2, F[0].o.length) ? q.slice(0, i).trim() + '.' : q; }
const exNotes = c => exBox(c) + uBox(c);
const ST_TXT = { ok: '✓', near: '≈', bad: '✗', empty: '–', part: '½', man: '?' };
function fieldHTML(c, fd, i, v, R, shown, st) {
  const lab = fd.l ? `<span class="flab">${esc(fd.l)}</span>` : '';
  const dis = shown ? 'disabled' : '';
  const tg = shown && ['txt', 'num', 'map', 'set'].includes(fd.m) && v && String(v).trim();
  const badge = tg ? `<button type="button" class="fst fbtn ${st}" data-tg="${c.id}|${i}" data-st="${st}" title="Kliknij, żeby zmienić ocenę (uznaj / nie uznawaj)">${ST_TXT[st] || ''}</button>` : shown ? `<span class="fst ${st}" title="${{ ok: 'dobrze', near: 'prawie – do uznania', bad: 'źle', empty: 'brak odpowiedzi', part: 'częściowo', man: 'oceń sam' }[st] || ''}">${ST_TXT[st] || ''}</span>` : '';
  const attrs = `data-id="${c.id}" data-fi="${i}"`;
  if (fd.m === 'pick' || fd.m === 'multi') {
    const sel = fd.m === 'pick' ? [v] : (v || []).map(x => fd.o[x]);
    return `<div class="fld fchips" ${attrs}>${lab}<div class="chips">${fd.o.map((o, j) => { const on = sel.includes(o), good = shown && fd.k.includes(o); return `<button class="chip ${on ? 'on' : ''} ${shown ? (good ? 'good' : on ? 'wrong' : '') : ''}" data-v="${fd.m === 'pick' ? esc(o) : j}" ${dis} aria-pressed="${on}">${esc(o)}</button>`; }).join('')}</div>${badge}</div>`;
  }
  if (fd.m === 'ord') {
    const seq = v || [];
    return `<div class="fld ford" ${attrs}>${lab}<div class="small muted">Klikaj w kolejności od najwcześniejszego. Kliknięcie wybranego usuwa go z listy.</div><div class="chips">${fd.o.map((o, j) => { const p = seq.indexOf(j); return `<button class="chip ${p >= 0 ? 'on' : ''}" data-v="${j}" ${dis}>${p >= 0 ? `<b class="ordn">${p + 1}</b>` : ''}${esc(o)}</button>`; }).join('')}</div>
    ${seq.length ? `<div class="ordseq small">${seq.map((j, p) => `<span class="${shown ? (fd.k[p] === fd.o[j] ? 'okt' : 'badt') : ''}">${p + 1}. ${esc(fd.o[j])}</span>`).join(' ')}</div>` : ''}${!shown && seq.length ? '<button class="btn sm" data-clr="1">Wyczyść</button>' : ''}${shown ? `<div class="small">Poprawnie: ${fd.k.map((x, p) => `${p + 1}. ${esc(x)}`).join(' · ')}</div>` : ''}${badge}</div>`;
  }
  if (fd.m === 'long') return `<label class="fld flong" ${attrs}>${lab}<textarea ${attrs} rows="6" placeholder="Twoja wypowiedź" ${dis}>${esc(v || '')}</textarea>${badge}</label>`;
  const num = fd.m === 'num' || fd.m === 'map';
  if (shown) return `<div class="fld ${fd.m === 'map' ? 'fmap' : ''}">${lab}<span class="frow"><span class="fv ${num ? 'num' : ''}" ${attrs}>${v && String(v).trim() ? esc(v) : '&nbsp;'}</span>${badge}</span></div>`;
  return `<label class="fld ${fd.m === 'map' ? 'fmap' : ''}">${lab}<span class="frow"><input type="text" ${attrs} ${fd.m === 'map' ? 'data-map="1"' : ''} value="${esc(v || '')}" ${num ? 'inputmode="numeric" enterkeyhint="next"' : 'enterkeyhint="next"'} autocomplete="off" autocapitalize="off" spellcheck="false" ${dis} ${fd.ph ? `aria-label="${esc(fd.ph)}"` : ''} placeholder="${esc(fd.ph || (fd.m === 'map' ? 'nr' : ''))}">${badge}</span></label>`;
}
function mountTaskMaps(root, R) {
  $$('.tkmap', root).forEach(async box => {
    if (box.dataset.on) return; box.dataset.on = 1;
    if (!box.dataset.pick) { await mountMap($('.mapslot', box), {}); return; }
    const m = await mountMap($('.mapslot', box), { onPick: n => {
      let f = R.mapF && document.body.contains(R.mapF) && box.closest('[data-ti]').contains(R.mapF) ? R.mapF : null;
      if (!f) f = $$('input[data-map]:not([disabled])', box.closest('[data-ti]')).find(x => !x.value.trim()) || null;
      if (!f) { toast('Zaznacz pole „nr”, do którego wpisać numer'); return; }
      f.value = String(n); f.dispatchEvent(new Event('input', { bubbles: true }));
      const ins = $$('input[data-map]:not([disabled])', box.closest('[data-ti]')); const nx = ins[ins.indexOf(f) + 1]; R.mapF = nx || f;
      toast(`Wpisano nr ${n}`);
    } });
  });
}
function finishRun() {
  const R = RUN; if (!R || R.v !== 2) return;
  if (R.timer) clearInterval(R.timer);
  const dur = Math.round(elapsed(R) / 1000);
  // arkusz: zadania odtwarzane z danych (sid) – w zapisie tylko odpowiedzi, żeby historia mieściła się w synchronizacji
  const t = { v: 2, id: R.id, kind: R.kind, title: R.title, sid: R.sid, sim: R.sim, part: R.part, tr: R.tr, date: now(), dur, tasks: R.sid ? null : R.tasks.map(({ no, title, pts, ids }) => ({ no, title, pts, ids })), ans: R.ans, man: R.man || {}, saved: false };
  rescore2(t);
  dropRun();
  if (t.tr) { if (t.sim) (TRSIMS[t.sim] = TRSIMS[t.sim] || {})[t.part] = t; LASTTR = t; go('#wynik-tr'); return; }
  S.tests.push(t); persist(); touch('meta'); go('#wynik-' + t.id);
}
let LASTTR = null, TRSIMS = {};
function tasksOf(t) { if (t.tasks) return t.tasks; const s = t.sid && sheetById(t.sid); return s ? sheetTasks(s) : []; }
function rescore2(t) {
  let score = 0, max = 0; const res = [];
  for (const tk of tasksOf(t)) {
    const ev = evalTask(tk, t.ans, t.man); score += ev.pts; max += tk.pts;
    for (const id of tk.ids) { const e = ev.items[id]; if (!e) continue; const fr = e.fr.length ? e.fr.reduce((a, b) => a + b, 0) / e.fr.length : 0; res.push({ id, pts: fr >= .999 ? 1 : 0, fr: Math.round(fr * 100) / 100 }); }
  }
  t.score = score; t.max = max; t.res = res; return t;
}

/* ---------- wynik ---------- */
function vWynik2(app, t) {
  rescore2(t);
  const thr = THR[t.kind] || (t.sid ? THR[(sheetById(t.sid) || {}).part] : null);
  const byT = {}; for (const r of t.res) { const c = CI[r.id]; if (!c) continue; const a = byT[c.t] || (byT[c.t] = { n: 0, p: 0 }); a.n++; a.p += r.fr; }
  const sh = t.sid ? sheetById(t.sid) : null;
  const hasOpen = tasksOf(t).some(tk => tk.ids.some(id => (CI[id] || {}).k !== 'mc'));
  app.innerHTML = `<div class="eyebrow">${t.tr ? 'Trening' : 'Wynik testu'} · ${fmtDate(t.date)} · ${Math.floor(t.dur / 60)} min ${t.dur % 60} s</div><h1>${esc(t.title)}</h1>
  ${simHTML(t)}
  <div class="grid g3 restop"><div class="card"><div class="pts" id="sc"></div><div class="bar" style="margin-top:10px"><i id="scb"></i></div><p class="small" id="thr" style="margin:10px 0 0"></p></div>
  <div class="card" style="grid-column:span 2"><h3>Tematy</h3>${bars(Object.entries(byT).sort((a, b) => a[1].p / a[1].n - b[1].p / b[1].n).map(([k, v]) => [tname(k), pct(v.p, v.n)]), 100, 'c4', '%')}</div></div>
  ${hasOpen ? `<div class="callout"><b>Odpowiedzi w polach sprawdza aplikacja.</b> ✓ – dobrze, ≈ – prawie (np. samo nazwisko, inna forma), ✗ – źle. Dopisek przy poprawnym nazwisku liczy się jako błąd, jak przy ocenie na olimpiadzie. Jeśli uznajesz swoją odpowiedź za poprawną, kliknij <b>„Uznaję”</b> – wynik przeliczy się od razu, a ta sama odpowiedź będzie zaliczana zawsze.${window.claude && !GH ? ' <button class="btn sm" id="claude" hidden>Oceń wątpliwe z Claude</button>' : ''}</div>` : ''}
  <div class="row noprint resact"><button class="btn pri" id="toSrs">Błędne do powtórek</button>${sh ? `<button class="btn" id="again">Rozwiąż ponownie</button>` : ''}<a class="btn" href="#testy">Testy</a><span class="small muted" id="okbad"></span></div>
  <h2 class="revh">Przegląd odpowiedzi</h2><div id="rev"></div>
  ${sh && sh.orig ? origHTML(sh) : ''}`;
  const draw = () => {
    rescore2(t);
    $('#sc').innerHTML = `${fmtPts(t.score)} <span class="small muted">/ ${fmtPts(t.max)} pkt</span>`; $('#scb').style.width = pct(t.score, t.max) + '%';
    $('#thr').textContent = thr ? `${t.score / Math.max(1, t.max) >= thr[0] ? '✓' : '✗'} ${thr[1]}` : `${fmtPts(t.score)} / ${fmtPts(t.max)} pkt`;
    $('#okbad').textContent = `${t.res.filter(r => r.fr >= .999).length} dobrze · ${t.res.filter(r => r.fr < .999).length} do poprawy`;
    $('#rev').innerHTML = tasksOf(t).map((tk, i) => revTask(t, tk, i)).join('');
  };
  draw();
  $('#rev').onclick = e => {
    const b = e.target.closest('[data-acc]'); if (b) { const [id, fi] = b.dataset.acc.split('|'); const v = ((t.ans[id] || [])[+fi]) || ''; setAcc(accKey(id, fi), v, b.dataset.on !== '1'); setRej(accKey(id, fi), v, false); persist(); touch('meta'); draw(); return; }
    const rj = e.target.closest('[data-rej]'); if (rj) { const [id, fi] = rj.dataset.rej.split('|'); const v = ((t.ans[id] || [])[+fi]) || ''; const on = rj.dataset.on !== '1'; setRej(accKey(id, fi), v, on); if (on) setAcc(accKey(id, fi), v, false); persist(); touch('meta'); draw(); return; }
    const m = e.target.closest('[data-man]'); if (m) { const [id, fi, val] = m.dataset.man.split('|'); t.man[accKey(id, fi)] = +val; persist(); touch('meta'); draw(); return; }
    const el = e.target.closest('[data-el]'); if (el) { const [id, fi] = el.dataset.el.split('|'); const all = $$(`[data-el="${id}|${fi}"]`); const on = all.filter(x => x.checked).length; t.man[accKey(id, fi)] = Math.round(on / all.length * 100) / 100; persist(); touch('meta'); draw(); }
  };
  $('#toSrs').onclick = () => { let n = 0; for (const r of t.res) if (r.fr < .999 && answered(t.ans[r.id])) { S.cards[r.id] = schedule(S.cards[r.id], 'bad', now(), CI[r.id]); touch('c' + shard(r.id)); n++; } persist(); toast(n ? `${n} ${plural(n, 'pytanie trafiło', 'pytania trafiły', 'pytań trafiło')} do powtórek` : 'Bez błędów!'); };
  const ag = $('#again'); if (ag) ag.onclick = () => startSheet(sh.id, !!t.tr);
  const s2 = $('#sim2'); if (s2) s2.onclick = () => startTest({ ...PRESETS.find(x => x.kind === 'okr2'), title: 'Symulacja okręgowego – cz. II', sim: t.sim, part: 2, mode: t.tr ? 'tren' : 'test' });
  if (!t.saved && !t.tr) { t.saved = true; save(); }
  claudeGrade2(t, draw);
  if (sh && sh.orig) bindOrig(sh);
}
function revTask(t, tk, i) {
  const ev = evalTask(tk, t.ans, t.man);
  return `<section class="tk rev"><div class="tkh"><span><b>Zadanie ${esc(tk.no)}.</b>${tk.title ? ' ' + esc(tk.title) : ''}</span><span class="verdict ${ev.pts >= tk.pts ? 'ok' : ev.pts > 0 ? 'mid' : 'bad'}">${fmtPts(ev.pts)} / ${fmtPts(tk.pts)} pkt</span></div>
  ${tk.ids.map(id => revItem(t, CI[id], ev.items[id])).join('')}</section>`;
}
function revItem(t, c, e) {
  if (!c || !e) return '';
  const v = t.ans[c.id];
  if (c.k === 'mc') return `<div class="it"><div class="fq">${c.q}</div>${c.img ? `<div class="qimg">${c.img}</div>` : ''}${c.o.map((o, j) => optRev(c, j, (v || []).includes(LET[j]), 'div')).join('')}<div class="mcsum">Twoja odpowiedź: <b>${v && v.length ? v.join(', ') : 'brak'}</b> · klucz: <b>${c.ans.split('').join(', ')}</b>${e.alt ? ' · <span class="ok-t">zaliczona jako wariant klucza</span>' : ''}</div>${altNote(c)}${exNotes(c)}<div class="src">${esc(c.src || '')}</div></div>`;
  const F = fieldsOf(c);
  const rows = F.map((fd, i) => {
    const st = e.st[i], val = v && v[i];
    let your = '', key = '';
    if (fd.m === 'pick') { your = val || ''; key = fd.k[0]; }
    else if (fd.m === 'multi') { your = (val || []).map(x => fd.o[x]).join(', '); key = fd.k.join(', '); }
    else if (fd.m === 'ord') { your = (val || []).map((x, p) => `${p + 1}. ${fd.o[x]}`).join(' · '); key = fd.k.map((x, p) => `${p + 1}. ${x}`).join(' · '); }
    else if (fd.m === 'long') { your = val || ''; key = ''; }
    else if (fd.m === 'set') { your = val || ''; key = ''; }
    else { your = val || ''; key = fd.k[0] || ''; }
    const canAcc = ['txt', 'num', 'map', 'set'].includes(fd.m) && val && String(val).trim() && st !== 'empty';
    const accOn = canAcc && isAcc(accKey(c.id, i), val), rejOn = canAcc && isRej(accKey(c.id, i), val);
    let extra = '';
    if (fd.m === 'long') {
      const els = String(c.a).split(/(?<=[.;])\s+(?=[A-ZŁŚŻ0-9„(])/).filter(x => x.trim().length > 3);
      const cur = t.man[accKey(c.id, i)];
      extra = `<div class="small" style="margin-top:6px">Zaznacz elementy odpowiedzi wzorcowej, które są w Twojej wypowiedzi (punkty liczą się proporcjonalnie):</div><div class="kel">${els.map((x, j) => `<label class="ck small"><input type="checkbox" data-el="${c.id}|${i}" ${cur != null && j < Math.round(cur * els.length) ? 'checked' : ''}> ${esc(x)}</label>`).join('')}</div>`;
    }
    return `<div class="rrow ${st}"><span class="rlab">${esc(fd.l || (F.length > 1 ? `pole ${i + 1}` : 'odpowiedź'))}</span><span class="ryour">${your ? esc(your).replace(/\n/g, '<br>') : '<span class="muted">brak</span>'}</span>${key ? `<span class="rkey">${esc(key)}</span>` : '<span></span>'}<span class="fst ${st}">${ST_TXT[st] || ''}</span>${canAcc ? (rejOn ? `<button class="btn sm on" data-rej="${c.id}|${i}" data-on="1">Nieuznane ✗ (cofnij)</button>` : (st !== 'ok' || accOn) ? `<button class="btn sm ${accOn ? 'on' : ''}" data-acc="${c.id}|${i}" data-on="${accOn ? 1 : 0}">${accOn ? 'Uznane ✓ (cofnij)' : 'Uznaję'}</button>` : `<button class="btn sm" data-rej="${c.id}|${i}" data-on="0">Nie uznaję</button>`) : ''}${extra}</div>`;
  }).join('');
  return `<div class="it"><div class="iq">${c.k === 'op' ? esc(c.q) : c.q}</div><div class="rtab">${rows}</div>${F.some(f => f.m === 'set') || F[0].m === 'long' ? `<div class="keyrow small"><span class="muted">Poprawna odpowiedź${F.some(f => f.m === 'set') ? ' (kolejność dowolna)' : ''}:</span> ${esc(c.a)}</div>` : ''}${exNotes(c)}<div class="src">${esc(c.src || '')}</div></div>`;
}
function origHTML(s) {
  if (GH) return `<details class="tstage orig"><summary><b>Oryginał arkusza</b><span class="small muted">plik z arkuszem (COPTIOSH)</span></summary><div class="row" style="padding:0 16px 16px">${s.uT ? `<a class="btn" href="${s.uT}" target="_blank" rel="noopener">Arkusz</a>` : ''}${s.uK ? `<a class="btn" href="${s.uK}" target="_blank" rel="noopener">Klucz</a>` : ''}</div></details>`;
  return `<details class="tstage orig" id="orig"><summary><b>Pokaż oryginał</b><span class="small muted">skany arkusza (${s.T.length} str.) i klucza (${s.K.length} str.)</span></summary><div style="padding:0 16px 16px"><div class="seg"><button class="on" data-ov="T">Arkusz</button>${s.K.length ? '<button data-ov="K">Klucz</button>' : ''}</div><div class="pages" id="opg"></div></div></details>`;
}
function bindOrig(s) {
  const d = $('#orig'); if (!d || GH) return;
  const show = v => { $('#opg').innerHTML = s[v].map((p, i) => `<img loading="lazy" src="media/ark/${p}" alt="${v === 'T' ? 'Arkusz' : 'Klucz'} – strona ${i + 1}">`).join(''); $$('[data-ov]', d).forEach(b => b.classList.toggle('on', b.dataset.ov === v)); };
  $$('[data-ov]', d).forEach(b => b.onclick = () => show(b.dataset.ov));
  d.addEventListener('toggle', () => { if (d.open && !$('#opg').innerHTML) show('T'); });
}
async function claudeGrade2(t, draw) {
  const btn = $('#claude'); if (!btn || !window.claude || typeof window.claude.use !== 'function') return;
  let sample = null; try { sample = await window.claude.use('sample'); } catch (e) {}
  if (!sample) return; btn.hidden = false;
  btn.onclick = async () => {
    const list = [];
    for (const tk of tasksOf(t)) { const ev = evalTask(tk, t.ans, t.man); for (const id of tk.ids) { const c = CI[id], e = ev.items[id]; if (!c || c.k === 'mc') continue; fieldsOf(c).forEach((fd, i) => { const v = (t.ans[id] || [])[i]; if (['txt', 'num', 'map', 'set'].includes(fd.m) && v && (e.st[i] === 'near' || e.st[i] === 'bad')) list.push({ nr: list.length + 1, id, fi: i, pytanie: String(c.q).replace(/<[^>]+>/g, ''), pole: fd.l || '', klucz: fd.m === 'set' ? c.a : (fd.k[0] || c.a), odpowiedz_ucznia: v }); }); } }
    if (!list.length) { toast('Nie ma wątpliwych odpowiedzi'); return; }
    btn.disabled = true; btn.textContent = 'Claude ocenia…';
    const prompt = `Jesteś egzaminatorem Olimpiady Wiedzy o Prawach Człowieka. Oceń każdą odpowiedź ucznia według odpowiedzi wzorcowych: literówka w nazwisku lub nazwie to błąd, dopisek przy nazwisku to błąd, kolejność słów i wielkość liter nie mają znaczenia, sens musi się zgadzać z kluczem. Zwróć wyłącznie tablicę JSON: [{"nr":1,"ok":true,"uwaga":"krótko po polsku"}].\n\n${JSON.stringify(list.map(({ id, fi, ...x }) => x))}`;
    try {
      const out = await sample(prompt, { modelTier: 'quick' });
      const m = (out.text || '').match(/\[[\s\S]*\]/); const arr = m ? JSON.parse(m[0]) : []; let n = 0;
      for (const v of arr) { const x = list[v.nr - 1]; if (x && v.ok) { setAcc(accKey(x.id, x.fi), x.odpowiedz_ucznia, true); n++; } }
      persist(); touch('meta'); draw(); btn.textContent = `Claude uznał ${n} z ${list.length}`;
    } catch (e) { btn.disabled = false; btn.textContent = 'Oceń wątpliwe z Claude'; toast(e && e.code === 'rate_limited' ? 'Za dużo zapytań – spróbuj za chwilę' : 'Ocena niedostępna'); }
  };
}

/* ---------- arkusze: lista i karta arkusza ---------- */
function startSheet(id, tr) {
  const s = sheetById(id); if (!s) { toast('Nie ma takiego arkusza'); return; }
  const tasks = sheetTasks(s);
  runStart({ kind: s.part === 'aut' ? 'arkaut' : s.part, sid: s.id, title: sheetTitle(s) + (tr ? ' – trening' : ''), tasks, mins: tr ? 0 : s.min, tr });
}
function sheetBest(id) { const L = S.tests.filter(t => t.sid === id && !t.tr); if (!L.length) return null; return L.reduce((a, t) => (t.score / t.max > a.score / a.max ? t : a), L[0]); }
function archiveHTML() {
  const tab = S.settings.atab || 'okr2';
  const parts = ['szk', 'okr1', 'okr2', 'ctr1', 'ctr2', 'aut'];
  const L = allSheets().filter(s => s.part === tab).sort((a, b) => b.y - a.y || a.id.localeCompare(b.id));
  return `<div class="seg" id="atab">${parts.map(p => `<button data-at="${p}" class="${p === tab ? 'on' : ''}">${{ szk: 'Szkolny', okr1: 'Okręgowy cz. I', okr2: 'Okręgowy cz. II', ctr1: 'Centralny cz. I', ctr2: 'Centralny cz. II', aut: 'Prognozy' }[p]}</button>`).join('')}</div>
  <div class="arklist">${L.map(s => { const b = sheetBest(s.id); return `<div class="arkrow"><a href="#arkusz-${s.id.replace(/_/g, '-')}" class="arkt"><b>${s.part === 'aut' ? esc(s.name) : `${s.ed} edycja · ${s.yr}`}</b><span class="small muted">${fmtPts(s.pts)} pkt · ${s.min} min${s.zm ? ' · ' + esc(s.zm) : ''}${b ? ` · <span class="okt">najlepiej ${fmtPts(b.score)}/${fmtPts(b.max)}</span>` : ''}</span></a><span class="row"><button class="btn pri sm" data-sh="${s.id}">Rozwiąż</button><button class="btn sm" data-sht="${s.id}">Trening</button></span></div>`; }).join('')}</div>`;
}
function bindArchive(root) {
  const at = $('#atab', root); if (at) at.onclick = e => { const b = e.target.closest('[data-at]'); if (!b) return; S.settings.atab = b.dataset.at; persist(); const box = $('#arch', root); box.innerHTML = archiveHTML(); bindArchive(root); };
  $$('[data-sh]', root).forEach(b => b.onclick = () => startSheet(b.dataset.sh, false));
  $$('[data-sht]', root).forEach(b => b.onclick = () => startSheet(b.dataset.sht, true));
}
function vArkusze() { S.settings.tdArch = 1; go('#testy'); }
function vArkusz(app, a, b) {
  const id = [a, b].filter(Boolean).join('_').replace(/-/g, '_'); const s = sheetById(id); if (!s) { go('#testy'); return; }
  const tasks = sheetTasks(s), hist = S.tests.filter(t => t.sid === s.id && !t.tr).slice().reverse();
  const tys = {}; for (const t of tasks) { const k = t.ty || 'mc'; tys[k] = (tys[k] || 0) + t.pts; }
  app.innerHTML = `<div class="small"><a href="#testy">← Testy</a></div><div class="eyebrow" style="margin-top:12px">${esc(s.name)}</div><h1>${s.part === 'aut' ? esc(s.name) : `${s.ed} OWPC · ${s.yr}`}</h1>${s.zm ? `<p class="lead">Program zmienny: ${esc(s.zm)}</p>` : ''}
  ${runBanner()}
  <div class="card"><p style="margin-top:0">${s.mc ? `${s.pts} pytań wielokrotnego wyboru (jedna lub kilka poprawnych odpowiedzi; punkt tylko za komplet liter), ${s.min} min.` : `${tasks.length} ${plural(tasks.length, 'zadanie', 'zadania', 'zadań')}, ${fmtPts(s.pts)} pkt, ${s.min} min. Każdy podpunkt ma osobne pole; mapy, chronologie i zadania „zaznacz” rozwiązujesz klikając.`}${s.part === 'aut' ? ' Zadania autorskie ułożone według schematów z lat 2013–2025 – nie pochodzą z arkuszy olimpiady.' : ''}</p>
  <div class="row"><button class="btn pri" id="go">Rozwiąż interaktywnie (${s.min} min)</button><button class="btn" id="tr">Trening – odpowiedź po każdym zadaniu</button></div></div>
  ${!s.mc ? `<h2>Zadania w arkuszu</h2><div class="card"><ol class="tlist">${tasks.map(t => `<li><span>${esc(t.title)}</span><span class="mono small muted">${fmtPts(t.pts)} pkt</span></li>`).join('')}</ol></div>` : ''}
  ${hist.length ? `<h2>Twoje podejścia</h2><div class="card">${hist.map(t => `<a href="#wynik-${t.id}" style="text-decoration:none;color:inherit">${testRow(t)}</a>`).join('')}</div>` : ''}
  ${s.orig ? origHTML(s) : ''}`;
  bindBanner(app); $('#go').onclick = () => startSheet(s.id, false); $('#tr').onclick = () => startSheet(s.id, true); if (s.orig) bindOrig(s);
}
// wyniki z silnika v2 (zwykłe i treningi)
function vWynik(app, id) {
  if (id === 'tr') { if (!LASTTR) { go('#testy'); return; } vWynik2(app, LASTTR); return; }
  const t = S.tests.find(x => x.id === id); if (!t) { go('#testy'); return; }
  if (t.v === 2) { vWynik2(app, t); return; }
  vWynikOld(app, id);
}

/* ---------- SCHEMATY PYTAŃ: co się powtarza w arkuszach, ściąga z kluczem i test z każdego schematu ---------- */
const STC = { s: 'szk.', o1: 'okr. I', o2: 'okr. II', c1: 'centr. I', c2: 'centr. II', q: 'quiz' };
const SCHN = { szk: 'szkolny', okr1: 'okręg. I', okr2: 'okręg. II', ctr1: 'centr. I', ctr2: 'centr. II', qz: 'quiz' };
const schById = id => D.schemy.sch.find(x => x.id === id);
function rowQ(c) { if (!c) return ''; if (c.k === 'qz') return esc(`${String(c.cat || '').replace(/:\s*$/, '')}: ${c.q}`); return c.k === 'mc' ? c.q : esc(c.q); }
function rowA(c) { if (!c) return ''; if (c.k === 'mc') return c.ans.split('').map(L => c.o[LET.indexOf(L)]).join('; '); return esc(c.a); }
function schWhere(w) { return w.split(' ').map(x => { const m = /^(\d{4})(s|o1|o2|c1|c2|q)$/.exec(x); return m ? `<span class="yr">${m[1]}<small>${STC[m[2]]}</small></span>` : ''; }).join(''); }
function schStages(x) { return Object.entries(x.st).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<span class="stg">${SCHN[k] || k} <b>${v}</b></span>`).join(''); }
function schTest(x, tr) {
  const rows = x.rows.slice(); const rep = rows.filter(r => r[1] > 1).map(r => r[0]), one = shuffle(rows.filter(r => r[1] === 1).map(r => r[0]));
  const aut = shuffle(x.aut || []).slice(0, 5);
  const ids = shuffle([...rep.slice(0, 12), ...one.slice(0, 20 - Math.min(12, rep.length) - aut.length), ...aut]).filter(id => CI[id]).slice(0, 20);
  if (!ids.length) { toast('Brak pytań w tym schemacie'); return; }
  const tasks = ids.map((id, i) => { const c = CI[id], F = fieldsOf(c); return { no: String(i + 1), title: '', pts: c.k === 'mc' ? 1 : Math.max(1, F.length), ids: [id] }; });
  runStart({ kind: 'custom', title: `Schemat: ${x.n}` + (tr ? ' – trening' : ''), tasks, mins: tr ? 0 : Math.round(tasks.reduce((a, t) => a + t.pts, 0) * 1.1), tr });
}
function schProg(x) { let seen = 0, mast = 0, rs = 0; for (const id of x.ids) { const st = S.cards[id]; if (!st) continue; seen++; if (mastered(st)) mast++; rs += recall(migrate(st)); } return { n: x.ids.length, seen, mast, r: seen ? rs / seen : 0 }; }
const schProgHTML = x => { const p = schProg(x); return p.seen ? `<span class="small">Twoje wyniki: <b>${p.mast}</b> opanowanych · ${p.seen} z ${p.n} przerobionych · pamięć ~${Math.round(p.r * 100)}%</span>` : `<span class="small muted">Jeszcze nie ćwiczony</span>`; };
function vSchematy(app, a, b) {
  if (!D.schemy) { app.innerHTML = '<div class="empty">Brak danych.</div>'; return; }
  if (a) return vSchemat(app, b ? a + '-' + b : a);
  const SC = D.schemy.sch, tot = SC.reduce((s, x) => s + x.ids.length, 0), rep = SC.reduce((s, x) => s + x.rows.filter(r => r[1] > 1).reduce((t, r) => t + r[1], 0), 0);
  const top = SC.filter(x => x.id !== 'akt').slice().sort((p, q) => (q.yrs * 3 + q.rep + q.ids.length / 20) - (p.yrs * 3 + p.rep + p.ids.length / 20)).slice(0, 10);
  const card = x => { const r = x.rows.filter(r => r[1] > 1).slice(0, 3); return `<a class="schc" href="#schematy-${x.id}"><b>${esc(x.n)}</b><span class="small muted">${esc(x.how)}</span><span class="schs">${schStages(x)}</span><span class="small"><b>${x.ids.length}</b> pytań w ${x.yrs} z 13 lat · <b>${x.rep}</b> powtórzonych${(x.aut || []).length ? ` · ${x.aut.length} autorskich` : ''}</span>${r.length ? `<span class="schr">${r.map(z => `<span>×${z[1]} ${rowQ(CI[z[0]]).replace(/<[^>]+>/g, '').slice(0, 90)} → <b>${rowA(CI[z[0]]).replace(/<[^>]+>/g, '').slice(0, 50)}</b></span>`).join('')}</span>` : ''}${schProgHTML(x)}</a>`; };
  const weak = SC.map(x => [x, schProg(x)]).filter(([x, p]) => p.seen >= 5).sort((a, b) => a[1].r - b[1].r).slice(0, 6).map(z => z[0]);
  app.innerHTML = anaTabs('s') + `<div class="eyebrow">Analiza arkuszy 2013–2025</div><h1>Schematy pytań</h1>
  <p class="lead">Wszystkie ${tot} pytania z 13 lat – testy szkolne i okręgowe, zadania otwarte okręgowe i centralne, quizy finałowe – rozpisane na ${SC.length} powtarzających się schematów. Przy każdym: jak pytają, na jakim etapie, ściąga ze wszystkimi pytaniami i kluczem (najpierw te, które padły kilka razy) i test tylko z tego schematu.</p>
  <div class="grid g3"><div class="card kpi"><div class="n">${SC.length}</div><div class="l">schematów w ${D.schemy.grp.length} działach</div></div><div class="card kpi"><div class="n">${rep}</div><div class="l">pytań, które padły więcej niż raz (${pct(rep, tot)}%)</div></div><div class="card kpi"><div class="n">${top.length}</div><div class="l">schematów obecnych prawie co roku – od nich zacznij</div></div></div>
  <div class="row noprint" style="margin:14px 0 0"><button class="btn" id="pdfS">PDF: wszystkie schematy z kluczem</button><span class="small muted">ok. 150 stron A4 · każdy schemat ma też własny PDF</span></div>
  ${weak.length ? `<h2>Twoje najsłabsze schematy</h2><p class="small muted">Według pamięci kart, które już ćwiczyłeś (co najmniej 5 w schemacie) – tu warto zrobić test ze schematu.</p><div class="schgrid">${weak.map(card).join('')}</div>` : ''}
  <h2>Od tego zacznij: schematy z prawie każdego roku</h2><div class="schgrid">${top.map(card).join('')}</div>
  ${D.schemy.grp.map(([g, n]) => { const L = SC.filter(x => x.g === g); return L.length ? `<h2>${esc(n)}</h2><div class="schgrid">${L.map(card).join('')}</div>` : ''; }).join('')}`;
  $('#pdfS').onclick = () => downloadPdf('schematy', 'Schematy pytań');
}
function vSchemat(app, id) {
  const x = schById(id); if (!x) { go('#schematy'); return; }
  const g = (D.schemy.grp.find(z => z[0] === x.g) || [0, ''])[1];
  const lim = 80;
  const rowHTML = r => { const c = CI[r[0]]; return c ? `<tr><td class="mono small ${r[1] > 1 ? 'rep' : ''}">${r[1] > 1 ? '×' + r[1] : ''}</td><td>${rowQ(c)}</td><td><b>${rowA(c)}</b></td><td class="yrs">${schWhere(r[2])}</td></tr>` : ''; };
  app.innerHTML = `<div class="small"><a href="#schematy">← Schematy pytań</a></div><div class="eyebrow" style="margin-top:12px">${esc(g)}</div><h1>${esc(x.n)}</h1>
  <p class="lead">${esc(x.how)}</p>
  <div class="card"><div class="schs">${schStages(x)}</div><p style="margin:8px 0 0">${schProgHTML(x)}</p><p class="small" style="margin:8px 0 0"><b>${x.ids.length}</b> pytań w ${x.yrs} z 13 lat · <b>${x.rep}</b> pytań padło więcej niż raz · ok. ${fmtPts(x.pts)} pkt w arkuszach zadań otwartych${(x.aut || []).length ? ` · ${x.aut.length} pytań autorskich (prognoza) w teście` : ''}</p>
  <div class="row" style="margin-top:12px"><button class="btn pri" id="st">Test z tego schematu (20 pytań)</button><button class="btn" id="tr">Trening</button><a class="btn" href="#sesja-x-${x.id}">Fiszki</a><button class="btn" id="pr">Ściąga PDF</button></div></div>
  <h2>Ściąga: wszystkie pytania tego schematu z kluczem</h2>
  <p class="small muted">Najpierw pytania, które padły kilka razy (×N). Rok = rok szkolny edycji (2015 = 2015/16). Odpowiedzi z arkuszy, z poprawkami kursu; pytania o „obecny” stan pokazują stan z dnia testu.</p>
  <input type="search" id="sf" placeholder="Szukaj w ściądze…" style="margin:4px 0 10px">
  <div class="card tw"><table class="schtab"><thead><tr><th></th><th>Pytanie</th><th>Odpowiedź</th><th>Gdzie</th></tr></thead><tbody id="sb">${x.rows.slice(0, lim).map(rowHTML).join('')}</tbody></table>${x.rows.length > lim ? `<button class="btn sm" id="more" style="margin-top:10px">Pokaż wszystkie (${x.rows.length})</button>` : ''}</div>`;
  $('#st').onclick = () => schTest(x, false); $('#tr').onclick = () => schTest(x, true);
  const more = $('#more'); if (more) more.onclick = () => { $('#sb').innerHTML = x.rows.map(rowHTML).join(''); more.remove(); };
  $('#sf').oninput = e => { const f = fold(e.target.value.trim()); $('#sb').innerHTML = (f ? x.rows.filter(r => { const c = CI[r[0]]; return c && fold(rowQ(c) + ' ' + rowA(c)).includes(f); }) : x.rows.slice(0, lim)).map(rowHTML).join(''); if (more && document.body.contains(more)) more.hidden = !!f; };
  $('#pr').onclick = () => downloadPdf('sch-' + x.id, 'Ściąga: ' + x.n);
}

/* ---------- QUIZ FINAŁOWY ---------- */
const QZ_ED = ['II', 'III', 'IV', 'V', 'VI', 'VII', 'X', 'XI', 'XII'];
function vQuiz(app, a, b) {
  const key = (a || '') + (b || '');
  if (QZ && QZ.key !== key && QZ.i === 0) QZ = null;
  if (!QZ) {
    const ed = QZ_ED.includes(a) ? a : '';
    const all = CARDS.filter(c => c.k === 'qz' && (!ed || c.ed === ed));
    let items;
    if (ed && b === 'all') items = pick(all, all.length);
    else if (ed) { const byCat = {}; for (const c of all) (byCat[c.cat] || (byCat[c.cat] = [])).push(c); items = Object.values(byCat).map(L => pick(L, 1)[0]); }
    else { const byCat = {}; for (const c of all) { const k = c.t; (byCat[k] || (byCat[k] = [])).push(c); } const cats = pick(Object.keys(byCat), 10); items = cats.map(k => pick(byCat[k], 1)[0]); while (items.length < 10) items.push(pick(all, 1)[0]); }
    QZ = { items, i: 0, score: 0, phase: 'ready', res: [], ed, key };
  }
  const q = QZ;
  if (q.i >= q.items.length) {
    const t = { id: 'q' + Date.now().toString(36), kind: 'quiz', title: 'Quiz finałowy' + (q.ed ? ` ${q.ed} OWPC` + (q.items.length > 10 ? ' – wszystkie pytania' : '') : ''), date: now(), dur: 0, max: q.items.length, res: q.res, score: q.score, saved: true };
    S.tests.push(t); save();
    app.innerHTML = `<div class="sess"><div class="eyebrow">Quiz finałowy</div><h1>${q.score} / ${q.items.length} pkt</h1><p class="lead">${q.score >= 0.8 * q.items.length ? 'Poziom podium.' : q.score >= 0.6 * q.items.length ? 'Dobrze – w finale liczy się każdy punkt, bo quiz rozstrzyga remisy.' : 'Trenuj szybkie odpowiedzi: 15 sekund to mało na zastanawianie się.'}</p><div class="card">${q.res.map(r => { const c = CI[r.id]; return `<div class="tq"><div class="h"><span>${esc(c.cat)}</span><span class="verdict ${r.pts ? 'ok' : 'bad'}">${r.pts} pkt</span></div><div>${esc(c.q)}</div><div class="ans">${esc(c.a)}</div></div>`; }).join('')}</div><div class="row"><button class="btn pri" id="again">Jeszcze raz</button>${q.res.some(r => !r.pts) ? '<button class="btn" id="qsrs">Błędne do powtórek</button>' : ''}<a class="btn" href="#testy">Testy</a></div></div>`;
    $('#again').onclick = () => { QZ = null; vQuiz(app); };
    const qs = $('#qsrs'); if (qs) qs.onclick = () => { let n = 0; for (const r of q.res) if (!r.pts) { S.cards[r.id] = schedule(S.cards[r.id], 'bad', now(), CI[r.id]); touch('c' + shard(r.id)); n++; } persist(); qs.disabled = true; toast(`${n} ${plural(n, 'pytanie trafiło', 'pytania trafiły', 'pytań trafiło')} do powtórek`); };
    return;
  }
  const c = q.items[q.i];
  app.innerHTML = `<div class="sess"><div class="sbar"><span class="mono small">${q.ed ? `Quiz ${q.ed} OWPC · ` : ''}Pytanie ${q.i + 1}/${q.items.length}</span><span class="sp"></span><span class="mono">${q.score} pkt</span></div>
   <div class="card"><div class="eyebrow">Kategoria: ${esc(c.cat)}</div>
   ${q.phase === 'ready' ? `<p class="lead">Moderator czyta pytanie – masz 15 sekund, żeby zacząć odpowiadać. Odpowiedz na głos albo wpisz pierwsze słowa.</p><button class="btn pri big" id="st">Pokaż pytanie</button>${q.i === 0 ? `<div class="small" style="margin-top:14px">Quiz z jednego roku (po 1 pytaniu z każdej kategorii albo wszystkie 100): <a href="#quiz">losowy</a>${QZ_ED.map(e => ` · <a href="#quiz-${e}">${e}</a> <a class="muted" href="#quiz-${e}-all">(100)</a>`).join('')}</div>` : ''}` :
    `<div class="qz-q">${esc(c.q)}</div>${q.phase === 'run' ? `<div class="qz-time"><i id="qt" style="width:100%"></i></div><input type="text" id="qa" placeholder="Twoja odpowiedź" autocomplete="off" style="margin-top:12px"><div class="row" style="margin-top:10px"><button class="btn pri" id="sh">Pokaż odpowiedź</button></div>` :
    `<div class="small">Twoja odpowiedź: <b>${esc(q.typed || '—')}</b></div><div class="ans">${esc(c.a)}</div><p class="small muted">${esc(c.src)}</p><div class="grade" style="grid-template-columns:1fr 1fr"><button class="g1" data-p="0">0 pkt</button><button class="g3" data-p="1">1 pkt</button></div>`}`}
   </div></div>`;
  const st = $('#st'); if (st) st.onclick = () => { q.phase = 'run'; q.typed = ''; q.t0 = now(); vQuiz(app); };
  if (q.phase === 'run') {
    const inp = $('#qa'); inp.focus(); inp.oninput = () => q.typed = inp.value; inp.onkeydown = e => { if (e.key === 'Enter') reveal(); };
    $('#sh').onclick = reveal;
    clearInterval(q.timer); q.timer = setInterval(() => { const left = 15000 - (now() - q.t0); const el = $('#qt'); if (el) el.style.width = Math.max(0, left / 150) + '%'; if (left <= 0) reveal(); }, 100);
  }
  $$('[data-p]').forEach(b => b.onclick = () => { const p = +b.dataset.p; q.score += p; q.res.push({ id: c.id, k: 'qz', user: q.typed, pts: p }); q.i++; q.phase = 'ready'; vQuiz(app); });
  function reveal() { clearInterval(q.timer); q.phase = 'show'; vQuiz(app); }
}

/* ---------- MAPA ---------- */
/* ---------- MAPA (własna, SVG) i trening państw ---------- */
let MAPSVG = null, MAPP = null;
function mapSvg() { if (MAPSVG) return Promise.resolve(MAPSVG); if (!MAPP) MAPP = fetch(D.mapa.geo.svg).then(r => { if (!r.ok) throw 0; return r.text(); }).then(t => (MAPSVG = t)); return MAPP; }
const ORGS = [['nato', 'NATO'], ['ue', 'UE (Wspólnoty)'], ['re', 'Rada Europy'], ['eur', 'strefa euro'], ['sch', 'Schengen'], ['onz', 'ONZ']];
const MVIEWS = [['all', 'Cała'], ['west', 'Zachód'], ['north', 'Północ'], ['cent', 'Środek'], ['bal', 'Bałkany'], ['east', 'Wschód']];
const viewOf = n => { const g = D.mapa.geo.groups || {}; for (const k of ['bal', 'cent', 'west', 'north', 'east']) if ((g[k] || []).includes(+n)) return k; return 'all'; };
const stN = n => D.mapa.states.find(s => s.n === +n);
const nrm = s => fold(s).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
function lev(a, b) { const m = a.length, n = b.length; if (Math.abs(m - n) > 3) return 9; let p = Array.from({ length: n + 1 }, (_, j) => j); for (let i = 1; i <= m; i++) { const q = [i]; for (let j = 1; j <= n; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; } return p[n]; }
function orgDisp(s, k) { const o = s.org && s.org[k]; if (!o) return '–'; const a = o.a[0]; if (k === 'ue' && s.ue === 1952) return '1952 (EWWiS) / 1958 (EWG)'; if (a === 'nie') return k === 'ue' && s.cand ? 'nie (kandydat)' : 'nie'; return a; }
function seatsOf(n) { const g = {}; for (const x of D.mapa.seats.filter(x => x.n === +n)) (g[x.city] = g[x.city] || []).push(x.org.split(' – ')[0]); return Object.entries(g).map(([c, o]) => `${c} – ${o.join(', ')}`); }
async function mountMap(el, o = {}) {
  el.innerHTML = '<div class="mapwrap"><p class="small muted" style="padding:20px">Ładowanie mapy…</p></div>';
  let t; try { t = await mapSvg(); } catch (e) { el.innerHTML = '<p class="small muted">Nie udało się wczytać mapy – odśwież stronę.</p>'; return null; }
  el.innerHTML = `${o.views === false ? '' : `<div class="seg mviews">${MVIEWS.map(([k, n]) => `<button data-v="${k}" class="${k === 'all' ? 'on' : ''}">${n}</button>`).join('')}</div>`}<div class="mapwrap">${t}</div>`;
  const svg = $('svg', el); const m = { svg, el };
  // Safari źle skaluje <text> przez transform-box – etykiety centrujemy w kółku i skalujemy rozmiarem czcionki
  $$('.lb', svg).forEach(g => { const c = g.querySelector('circle:not(.pt)'), tx = g.querySelector('text'); if (c && tx) { tx.setAttribute('y', c.getAttribute('cy')); tx.setAttribute('dominant-baseline', 'central'); } });
  const fit = () => { const w = svg.getBoundingClientRect().width; if (!w) return; const upp = svg.viewBox.baseVal.width / w; const k = Math.max(.42, Math.min(1.5, 10.5 * upp / 10.5)); svg.style.setProperty('--ls', k.toFixed(3)); svg.style.setProperty('--ls2', Math.min(k, 1.2).toFixed(3)); };
  m.setView = v => { const b = D.mapa.geo.views[v] || D.mapa.geo.views.all; svg.setAttribute('viewBox', b.join(' ')); $$('.mviews button', el).forEach(x => x.classList.toggle('on', x.dataset.v === v)); fit(); };
  fit(); if (window.ResizeObserver) new ResizeObserver(fit).observe(svg);
  m.mark = (n, cls) => { $$('.' + cls, svg).forEach(p => p.classList.remove(cls)); if (n != null) $$(`[data-n="${n}"]`, svg).forEach(p => p.classList.add(cls)); };
  m.layer = k => { $$('.st', svg).forEach(p => { const s = stN(p.dataset.n); const a = k && s && s.org && s.org[k] ? s.org[k].a[0] : 'nie'; p.classList.toggle('in', !!k && a !== 'nie'); p.classList.toggle('cand', k === 'ue' && !!s && s.cand && a === 'nie'); }); };
  m.labels = on => svg.classList.toggle('nolab', !on);
  m.cities = on => svg.classList.toggle('showct', !!on);
  $$('.mviews button', el).forEach(b => b.onclick = () => m.setView(b.dataset.v));
  if (o.onPick) { svg.classList.add('clk'); svg.addEventListener('click', e => { const p = e.target.closest('[data-n]'); if (p) o.onPick(+p.dataset.n, e); }); }
  return m;
}
document.addEventListener('toggle', e => { const d = e.target; if (!d.classList || !d.classList.contains('mapdet') || !d.open || d.dataset.on) return; d.dataset.on = 1; mountMap($('.mapslot', d)); }, true);
const mapDetHTML = (label, cls = '') => `<details class="mapdet ${cls}"><summary class="small">${label}</summary><div class="mapslot"></div><p class="small muted" style="margin:6px 0 0">Mapa narysowana w kursie (Natural Earth), numeracja państw jak na mapie olimpijskiej (2025/26).</p></details>`;

function vMapa(app) {
  const M = D.mapa; if (!M) { app.innerHTML = '<div class="empty">Brak mapy.</div>'; return; }
  const tab = S.settings.mtab || 'trening';
  app.innerHTML = `<div class="eyebrow">Część B – zadanie ze źródłem</div><h1>Mapa Europy</h1>
  <p class="lead">Mapa narysowana od nowa w numeracji mapy olimpijskiej (arkusz 2025/26) – wszystkie ${M.states.length} państw: numery 1–46 jak na mapie olimpijskiej (nr 8 to Kazachstan), a państwa-miniatury bez numeru na mapie olimpijskiej dostały numery 47–51. W trybie <b>Trening</b> wpisujesz nazwę, stolicę i lata wejścia do NATO, UE, Rady Europy, strefy euro, Schengen czy ONZ – aplikacja sprawdza każde pole, a odpowiedź, którą uznasz za dobrą, zalicza się już zawsze.</p>
  <div class="seg" id="mtab"><button data-t="trening" class="${tab === 'trening' ? 'on' : ''}">Trening</button><button data-t="mapa" class="${tab === 'mapa' ? 'on' : ''}">Przeglądaj mapę</button><button data-t="tab" class="${tab === 'tab' ? 'on' : ''}">Tabela państw</button></div>
  <div id="mbody"></div>`;
  $$('#mtab button').forEach(b => b.onclick = () => { S.settings.mtab = b.dataset.t; persist(); vMapa(app); });
  const body = $('#mbody');
  if (tab === 'tab') { body.innerHTML = mapTable(); return; }
  body.innerHTML = `<div class="mgrid"><div class="card mcard"><div id="mapw"></div>${tab === 'mapa' ? `<div class="row small" style="margin-top:8px;gap:14px"><label class="ck"><input type="checkbox" id="mlab" checked> numery</label><label class="ck"><input type="checkbox" id="mct"> siedziby instytucji</label><a class="small" href="${M.img}" target="_blank" rel="noopener">mapa z arkusza (oryginał)</a></div>` : ''}</div><div class="card mside" id="mside"></div></div>`;
  if (tab === 'mapa') mapBrowse(); else mapTrain();
}
function mapTable() {
  const M = D.mapa;
  return `<div class="card tw"><table><thead><tr><th>Nr</th><th>Państwo</th><th>Stolica</th>${ORGS.map(([, n]) => `<th>${n}</th>`).join('')}</tr></thead><tbody>${M.states.map(s => `<tr><td class="mono">${s.n}</td><td><b>${esc(s.name)}</b>${s.note ? `<div class="small muted">${esc(s.note)}</div>` : ''}</td><td>${esc(s.cap)}</td>${ORGS.map(([k]) => `<td class="mono small">${esc(orgDisp(s, k))}</td>`).join('')}</tr>`).join('')}</tbody></table><p class="small muted">${esc(M.uwaga)} Stan na XI 2026: Cypr poza Schengen, Bułgaria w strefie euro od 1 I 2026 r.</p></div>
  <h2>Siedziby instytucji</h2><div class="card tw"><table><thead><tr><th>Instytucja</th><th>Miasto</th><th>Nr</th></tr></thead><tbody>${M.seats.map(s => `<tr><td>${esc(s.org)}</td><td>${esc(s.city)}</td><td class="mono">${s.n}</td></tr>`).join('')}</tbody></table></div>`;
}
async function mapBrowse() {
  const side = $('#mside');
  side.innerHTML = `<h3>Warstwy</h3><div class="seg" id="mlay"><button data-k="" class="on">bez warstwy</button>${ORGS.map(([k, n]) => `<button data-k="${k}">${n}</button>`).join('')}</div><p class="small muted" id="mleg">Kliknij państwo, żeby zobaczyć szczegóły.</p><div id="minfo"></div>`;
  const show = n => { const s = stN(n); if (!s) return; m.mark(n, 'sel');
    $('#minfo').innerHTML = `<div class="minfo"><div class="row between"><b style="font-size:20px">${s.n} · ${esc(s.name)}</b></div><div>stolica: <b>${esc(s.cap)}</b></div><table class="mt"><tbody>${ORGS.map(([k, nm]) => `<tr><td>${nm}</td><td><b class="mono">${esc(orgDisp(s, k))}</b>${s.org[k].note ? `<div class="small muted">${esc(s.org[k].note)}</div>` : ''}</td></tr>`).join('')}</tbody></table>${s.note ? `<p class="small">${esc(s.note)}</p>` : ''}${seatsOf(n).length ? `<p class="small"><b>Siedziby:</b> ${seatsOf(n).map(esc).join('; ')}</p>` : ''}</div>`; };
  const m = await mountMap($('#mapw'), { onPick: show }); if (!m) return;
  $$('#mlay button').forEach(b => b.onclick = () => { $$('#mlay button').forEach(x => x.classList.toggle('on', x === b)); m.layer(b.dataset.k); const k = b.dataset.k; $('#mleg').innerHTML = k ? `<span class="lgd in"></span> członkowie (${D.mapa.states.filter(s => s.org[k].a[0] !== 'nie').length} z ${D.mapa.states.length} państw na mapie)${k === 'ue' ? ' · <span class="lgd cand"></span> kandydaci' : ''} · stan na XI 2026` : 'Kliknij państwo, żeby zobaczyć szczegóły.'; });
  $('#mlab').onchange = e => m.labels(e.target.checked); $('#mct').onchange = e => m.cities(e.target.checked);
}
const MFIELDS = [['nr', 'Numer'], ['name', 'Państwo'], ['cap', 'Stolica'], ...ORGS];
function mapCheck(s, f, u) {
  const key = `map:${s.n}:${f}`; const v = (u || '').trim();
  if (!v) return { ok: false, exp: mapExp(s, f) };
  if (S.acc[key] && S.acc[key].includes(nrm(v))) return { ok: true, acc: 1, exp: mapExp(s, f) };
  if (f === 'nr') return { ok: parseInt(v, 10) === s.n, exp: String(s.n) };
  if (f === 'name' || f === 'cap') { const L = (f === 'name' ? s.names : s.caps).map(nrm), x = nrm(v); if (L.includes(x)) return { ok: true, exp: mapExp(s, f) }; const d = Math.min(...L.map(y => lev(x, y))); return { ok: false, near: d <= 2 && x.length > 3, exp: mapExp(s, f) }; }
  const acc = s.org[f].a; const x = nrm(v); const yrs = v.match(/\b(1[89]\d\d|20\d\d)\b/g);
  let tok = yrs ? yrs[0] : /kandyd/.test(x) ? 'kandydat' : /^(nie|n|brak|x|0|nie nalezy|nie jest|nie nalezy do)/.test(x) || /^[-–—]+$/.test(v) ? 'nie' : x;
  return { ok: acc.includes(tok), exp: mapExp(s, f) };
}
function mapExp(s, f) { if (f === 'nr') return String(s.n); if (f === 'name') return s.name; if (f === 'cap') return s.cap; return orgDisp(s, f) + (s.org[f].note ? ' – ' + s.org[f].note : ''); }
async function mapTrain() {
  const side = $('#mside');
  const cfg = S.settings.mtr || (S.settings.mtr = { mode: 'num', fields: ['cap', 'nato', 'ue'] });
  const MS = S.mapst || (S.mapst = {});
  let cur = null, clicked = null, done = false;
  const m = await mountMap($('#mapw'), { onPick: n => { if (cfg.mode !== 'click' || done) return; clicked = n; m.mark(n, 'sel'); const el = $('#mclk'); if (el) el.innerHTML = `zaznaczono: nr ${n}`; } });
  if (!m) return;
  const nextState = () => { const L = D.mapa.states; const w = L.map(s => { const r = MS[s.n]; return r ? Math.max(.25, 1 + 2 * (r.bad || 0) - (r.ok || 0) + (now() - (r.t || 0) > DAY ? .5 : 0)) : 3; }); let x = Math.random() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < L.length; i++) { x -= w[i]; if (x <= 0) return L[i]; } return L[L.length - 1]; };
  const fieldsFor = () => [...(cfg.mode === 'num' ? ['name'] : cfg.mode === 'name' ? ['nr'] : []), ...cfg.fields];
  const mastered = () => D.mapa.states.filter(s => MS[s.n] && MS[s.n].last === 1).length;
  function render() {
    done = false; clicked = null; m.mark(null, 'sel'); m.mark(null, 'q'); m.mark(null, 'okm'); m.mark(null, 'badm');
    cur = nextState(); if (cfg.mode === 'num') { m.mark(cur.n, 'q'); }
    const small = m.svg.getBoundingClientRect().width < 620; m.setView(small && cfg.mode === 'num' ? viewOf(cur.n) : 'all');
    const prompt = cfg.mode === 'num' ? `Państwo nr <b>${cur.n}</b> <span class="small muted">(podświetlone na mapie)</span>` : cfg.mode === 'name' ? `<b>${esc(cur.name)}</b> <span class="small muted">– znajdź na mapie i podaj numer</span>` : `Wskaż na mapie: <b>${esc(cur.name)}</b> <span id="mclk" class="small muted">– kliknij państwo</span>`;
    side.innerHTML = `<div class="row between"><div class="seg" id="mmode">${[['num', 'numer → dane'], ['name', 'nazwa → numer'], ['click', 'wskaż na mapie']].map(([k, n]) => `<button data-m="${k}" class="${cfg.mode === k ? 'on' : ''}">${n}</button>`).join('')}</div></div>
    <div class="small muted" style="margin-bottom:4px">Co wpisujesz:</div><div class="seg" id="mfl">${[['cap', 'Stolica'], ...ORGS].map(([k, n]) => `<button data-f="${k}" class="${cfg.fields.includes(k) ? 'on' : ''}">${n}</button>`).join('')}</div>
    <p class="mq">${prompt}</p><form id="mform" autocomplete="off">${fieldsFor().map(f => `<label class="mf"><span>${(MFIELDS.find(x => x[0] === f) || [f, f])[1]}</span><input data-f="${f}" type="text" inputmode="${f === 'name' || f === 'cap' ? 'text' : 'text'}" placeholder="${f === 'nr' ? 'nr na mapie' : f === 'name' || f === 'cap' ? '' : 'rok albo „nie”'}"><em id="r-${f}"></em></label>`).join('')}</form>
    <div class="row" style="margin-top:10px"><button class="btn pri" id="mchk">Sprawdź</button><button class="btn" id="mnext">Pomiń</button></div><div id="mafter"></div>
    <p class="small muted" id="mstat">Opanowane (ostatnio bez błędu): ${mastered()} z ${D.mapa.states.length} · Enter – przejście do kolejnego pola / sprawdzenie. Po sprawdzeniu państwo zostaje na ekranie, dopóki nie klikniesz „Następne państwo”. Lata: wpisz rok przystąpienia albo „nie”; przy UE dla kandydatów zaliczam też „kandydat”.</p>`;
    $$('#mmode button').forEach(b => b.onclick = () => { cfg.mode = b.dataset.m; persist(); render(); });
    $$('#mfl button').forEach(b => b.onclick = () => { const f = b.dataset.f; cfg.fields = cfg.fields.includes(f) ? cfg.fields.filter(x => x !== f) : [...cfg.fields, f]; if (!cfg.fields.length && cfg.mode === 'click') cfg.fields = ['cap']; persist(); render(); });
    $('#mchk').onclick = check; $('#mnext').onclick = render;
    $('#mform').onsubmit = e => { e.preventDefault(); check(); };
    $$('#mform input').forEach((i, k, all) => i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); const nx = all.slice(k + 1).find(x => !x.readOnly); if (nx) nx.focus(); else check(); } });
    const first = $('#mform input'); if (first && matchMedia('(min-width:700px)').matches) first.focus();
  }
  function check() {
    if (done) { recheck(); return; }
    done = true; let all = true; const rs = {};
    if (cfg.mode === 'click') { const ok = clicked === cur.n; all = ok; m.mark(null, 'sel'); if (clicked && !ok) m.mark(clicked, 'badm'); m.mark(cur.n, ok ? 'okm' : 'q'); $('#mclk').innerHTML = ok ? '<span class="verdict ok">✓ dobrze</span>' : `<span class="verdict bad">✗</span> to nr ${cur.n}${clicked ? ` (wskazano nr ${clicked} – ${esc(stN(clicked).name)})` : ''}`; }
    else m.mark(cur.n, 'q');
    for (const i of $$('#mform input')) { const f = i.dataset.f; const r = mapCheck(cur, f, i.value); rs[f] = r; if (!r.ok) all = false; showField(f, r, i.value); i.readOnly = r.ok; }
    const rec = MS[cur.n] || (MS[cur.n] = { ok: 0, bad: 0 }); if (all) rec.ok++; else rec.bad++; rec.last = all ? 1 : 0; rec.t = now(); persist(); touch('meta');
    $('#mnext').hidden = true; $('#mchk').textContent = 'Sprawdź poprawione'; $('#mchk').classList.remove('pri'); $('#mchk').hidden = all;
    after(all);
    $('#mstat').innerHTML = `${all ? '<b class="verdict ok">Komplet!</b>' : '<b class="verdict bad">Są błędy</b> – możesz uznać swoją odpowiedź przyciskiem „uznaję”.'} · Opanowane: ${mastered()} z ${D.mapa.states.length}`;
  }
  function after(all) {
    const s = cur; const box = $('#mafter'); if (!box) return;
    box.innerHTML = `<div class="minfo mcardinfo"><div class="small muted">${all ? 'Wszystko dobrze. Opracuj państwo i przejdź dalej, kiedy chcesz.' : 'Popraw błędne pola (możesz je wpisać jeszcze raz) albo uznaj swoją odpowiedź. Państwo zostaje na ekranie.'}</div><div style="margin-top:8px"><b style="font-size:18px">${s.n} · ${esc(s.name)}</b> – stolica: <b>${esc(s.cap)}</b></div><table class="mt"><tbody>${ORGS.map(([k, nm]) => `<tr><td>${nm}</td><td><b class="mono">${esc(orgDisp(s, k))}</b>${s.org[k].note ? `<div class="small muted">${esc(s.org[k].note)}</div>` : ''}</td></tr>`).join('')}</tbody></table>${s.note ? `<p class="small">${esc(s.note)}</p>` : ''}${seatsOf(s.n).length ? `<p class="small"><b>Siedziby:</b> ${seatsOf(s.n).map(esc).join('; ')}</p>` : ''}</div>
    <div class="row" style="margin-top:12px"><button class="btn pri" id="mgo" disabled>Następne państwo →</button></div>`;
    const go = $('#mgo'); setTimeout(() => { go.disabled = false; }, 700); go.onclick = render;
  }
  function recheck() {
    let all = true;
    for (const i of $$('#mform input')) { const f = i.dataset.f; const r = mapCheck(cur, f, i.value); if (!r.ok) all = false; showField(f, r, i.value); i.readOnly = r.ok; }
    if (cfg.mode === 'click' && clicked !== cur.n) all = false;
    if (all) { $('#mchk').hidden = true; toast('Teraz wszystko dobrze'); }
    const nx = $$('#mform input').find(x => !x.readOnly); if (nx) nx.focus();
  }
  function showField(f, r, v) {
    const el = $('#r-' + f); if (!el) return;
    el.className = r.ok ? 'ok' : r.near ? 'mid' : 'bad';
    el.innerHTML = r.ok ? `✓${r.acc ? ' (uznana wcześniej)' : ''}${f !== 'nr' && f !== 'name' && f !== 'cap' ? ` <span class="muted">${esc(r.exp)}</span>` : ''}` : `${r.near ? 'literówka?' : '✗'} poprawnie: <b>${esc(r.exp)}</b>${v.trim() ? ` <button type="button" class="btn sm" data-acc="${f}">uznaję</button>` : ''}`;
    const b = $('[data-acc]', el); if (b) b.onclick = () => { const key = `map:${cur.n}:${f}`; (S.acc[key] = S.acc[key] || []).push(nrm(v)); persist(); touch('meta'); showField(f, { ok: true, acc: 1, exp: r.exp }, v); const inp = $(`#mform input[data-f="${f}"]`); if (inp) inp.readOnly = true; const left = $$('#mform em.bad, #mform em.mid').length; if (!left && (cfg.mode !== 'click' || clicked === cur.n)) $('#mchk').hidden = true; const rec = MS[cur.n]; if (!left && rec && (cfg.mode !== 'click' || clicked === cur.n)) { rec.bad = Math.max(0, rec.bad - 1); rec.ok++; rec.last = 1; persist(); touch('meta'); } toast('Uznano – ta odpowiedź będzie odtąd zaliczana'); };
  }
  render();
}

/* ---------- SZUKAJ, WIĘCEJ, USTAWIENIA ---------- */
let IDX = null;
function vSzukaj(app) {
  app.innerHTML = `<div class="eyebrow">Wszystkie materiały</div><h1>Szukaj</h1><input type="search" id="q" placeholder="np. CERD, Gregorczyk, art. 72, Banjul, kara śmierci" autofocus><div id="sr" style="margin-top:14px"></div>`;
  if (!IDX) IDX = CARDS.map(c => [fold([c.q, c.a, (c.o || []).join(' '), (c.e || '').replace(/<[^>]+>/g, ' '), c.u, c.src].join(' ')), c]);
  const run = () => {
    const q = fold($('#q').value.trim()); if (q.length < 2) { $('#sr').innerHTML = ''; return; }
    const ws = q.split(/\s+/);
    const les = D.lessons.filter(l => !l.hidden && ws.every(w => fold(l.title + ' ' + l.h).includes(w))).slice(0, 8);
    const hits = IDX.filter(([t]) => ws.every(w => t.includes(w))).slice(0, 80).map(x => x[1]);
    $('#sr').innerHTML = (les.length ? `<h3>Lekcje</h3><div class="lst">${les.map(l => `<a href="#lekcja-${l.id}"><b>${esc(l.title)}</b></a>`).join('')}</div>` : '') + `<h3>Fiszki (${hits.length}${hits.length === 80 ? '+' : ''})</h3>` + hits.map(c => `<details class="card"><summary>${c.q.replace(/<img[^>]*>/g, '[obraz]')}</summary><div style="margin-top:8px">${c.img ? `<div class="qimg">${c.img}</div>` : ''}${c.k === 'mc' ? c.o.map((o, i) => `<div class="${c.ans.includes(LET[i]) ? 'chip ok' : 'chip'}" style="white-space:normal">${LET[i]}) ${o}</div>`).join('') : `<div class="ans">${esc(c.a)}</div>`}${exBox(c)}${uBox(c)}<div class="src">${esc(c.src || POOLS[c.pool].n)}</div></div></details>`).join('');
  };
  let tt; $('#q').oninput = () => { clearTimeout(tt); tt = setTimeout(run, 200); };
}
function vWiecej(app) {
  app.innerHTML = `<h1>Więcej</h1><div class="grid g2">${[['schematy', 'Schematy pytań', 'co się powtarza w arkuszach: ściąga z kluczem i test z każdego schematu'], ['analiza', 'Analiza etapów', 'co i jakie zadania są na okręgowym, a co na centralnym'], ['testy', 'Arkusze archiwalne', 'wszystkie oryginalne arkusze 2013–2025 do rozwiązania na ekranie'], ['mapa', 'Mapa Europy', 'numery, stolice, NATO/UE, siedziby'], ['quiz', 'Quiz finałowy', '10 pytań, 15 sekund na każde'], ['szukaj', 'Szukaj', 'we wszystkich fiszkach i lekcjach'], ['ustawienia', 'Ustawienia', 'limit nowych kart, kopia postępu']].map(([h, n, d]) => `<a class="tile" href="#${h}"><b>${n}</b><span>${d}</span></a>`).join('')}</div>`;
}
function fcHTML() {
  const f = S.settings.fz; const fc = forecast(f ? (c => filterCard(c, f)) : null, 14); const mx = Math.max(1, ...fc);
  if (!fc.some(Boolean)) return '';
  const lab = i => i === 0 ? 'dziś' : i === 1 ? 'jut.' : new Date(dayStart(now()) + i * DAY).toLocaleDateString('pl-PL', { day: 'numeric', month: 'numeric' });
  return `<div class="card fcst"><div class="row between"><b>Powtórki w najbliższych 2 tygodniach</b><span class="small muted">wybrany zestaw · bez nowych kart</span></div><div class="fcb">${fc.map((n, i) => `<div title="${lab(i)}: ${n}"><span class="v">${n || ''}</span><i style="height:${Math.round(n / mx * 100)}%"></i><span class="d">${lab(i)}</span></div>`).join('')}</div></div>`;
}
const setTabs = on => `<div class="seg noprint" style="margin:0 0 14px"><a class="${on === 'u' ? 'on' : ''}" href="#ustawienia">Ustawienia</a><a class="${on === 'z' ? 'on' : ''}" href="#ustawienia/zrodla">Źródła</a></div>`;
function vZrodla(app) {
  const Z = D.zrodla || {}, L = Z.logo || [], M = Z.mapy || [], F = Z.fakty || [];
  const lnk = u => /^https?:/.test(u || '') ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(u.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))}</a>` : esc(u || '');
  const fot = CARDS.filter(c => c.k === 'bc' && c.img && c.l);
  app.innerHTML = `<h1>Ustawienia</h1>${setTabs('z')}
  <div class="card"><h3>Loga i znaki organizacji</h3><p class="small muted">Loga pobrane ze stron organizacji (przy każdym data pobrania). Gdy strona organizacji nie udostępnia pliku, źródłem jest Wikimedia Commons – powód podano w uwagach.</p>
  <div class="zrtab">${L.map(g => `<div class="zr"><img src="media/${esc(g.plik)}" alt=""><div><b>${esc(g.co)}</b><div class="small">Strona: ${lnk(g.strona)}</div><div class="small">Plik: ${lnk(g.plik_zrodlowy)}</div>${g.uwagi ? `<div class="small muted">${esc(g.uwagi)}</div>` : ''}<div class="small muted">pobrano ${esc(g.pobrano)}</div></div></div>`).join('')}</div></div>
  <div class="card"><h3>Mapy</h3>${M.map(m => `<p class="small"><b>${esc(m.co)}</b><br>${esc(m.zrodlo)} – ${lnk(m.url)}</p>`).join('')}</div>
  ${fot.length ? `<div class="card"><h3>Fotografie w fiszkach</h3><ul class="small">${fot.map(c => `<li>${esc(String(c.q).replace(/<[^>]+>/g, ''))}: ${c.l}</li>`).join('')}</ul></div>` : ''}
  <div class="card"><h3>Sprawdzone fakty bieżące</h3><p class="small muted">Stan faktyczny (osoby na stanowiskach, liczby, daty) sprawdzony na stronach rządowych i organizacji międzynarodowych. Data to dzień sprawdzenia.</p>
  <div class="zrf">${F.slice().reverse().map(f => `<div class="small"><span class="mono muted">${esc(f.data)}</span> ${esc(f.fakt)}<br>${String(f.url || '').split(/\s*;\s*/).map(lnk).join(' · ')}</div>`).join('')}</div></div>`;
}
function vUstawienia(app, p) {
  if (p === 'zrodla') return vZrodla(app);
  const ex = nextExam(now()), target = ex === examDates().okr ? 1 : 2, pn = planNew(c => lvlRank[c.lvl] <= target);
  const v = S.settings.newPerDay, ret = S.settings.ret || .9;
  app.innerHTML = `<h1>Ustawienia</h1>${setTabs('u')}<div class="card"><h3>Wygląd</h3><p class="small">Kurs ma nową grafikę („Błękit ONZ”). Poprzednią („akt praw”) możesz przywrócić w każdej chwili – treść i postęp są te same.</p><div class="seg" id="skin"><button data-s="onz">Nowa grafika</button><button data-s="old">Stara grafika</button></div></div><div class="card"><h3>Fiszki</h3>
  <div class="grid g2"><label><span class="small muted">Nowe karty dziennie</span><select id="npm"><option value="auto" ${v === 'auto' ? 'selected' : ''}>automatycznie – tyle, żeby zdążyć przed etapem (teraz ${newLimit()})</option><option value="n" ${v !== 'auto' ? 'selected' : ''}>stała liczba</option></select></label>
  <label><span class="small muted">Stała liczba</span><input type="number" id="npd" min="5" max="300" value="${v === 'auto' ? pn.per : v}" ${v === 'auto' ? 'disabled' : ''}></label>
  ${srsModeHTML()}</div>
  <p class="small muted">Do etapu ${target === 1 ? 'okręgowego' : 'centralnego'}: ${Math.max(0, daysTo(ex))} dni. Nieprzerobionych kart z tego zakresu: ${pn.fresh} – żeby skończyć 4 dni przed etapem, potrzeba ok. ${pn.per} nowych dziennie. Odstępy liczy FSRS: wyższa skuteczność = krótsze odstępy i więcej powtórek.</p>
  <button class="btn pri" id="sv">Zapisz</button></div>
  <div class="card"><h3>Kopia postępu</h3><p class="small">Postęp ${SY.db ? 'synchronizuje się z Twoim kontem Claude – jest ten sam na każdym urządzeniu, na którym otwierasz kurs w Claude' : SY.state === 'pending' ? 'łączy się z Twoim kontem Claude…' : 'jest zapisany tylko w tej przeglądarce'}. Możesz zapisać go do pliku i wczytać na innym urządzeniu.</p><div class="row"><button class="btn" id="ex">Pobierz kopię</button><label class="btn">Wczytaj kopię<input type="file" id="im" accept=".json" hidden></label><button class="btn red" id="rs">Wyczyść postęp</button></div></div>`;
  $('#npm').onchange = () => { $('#npd').disabled = $('#npm').value === 'auto'; };
  $('#sv').onclick = () => { S.settings.newPerDay = $('#npm').value === 'auto' ? 'auto' : Math.max(5, Math.min(300, +$('#npd').value || 40)); save(); touch('meta'); toast('Zapisano'); vUstawienia(app); };
  $('#ex').onclick = async () => { S.lastExport = now(); persist(); const blob = new Blob([JSON.stringify(S)], { type: 'application/json' }); const name = `owpc-postep-${new Date().toISOString().slice(0, 10)}.json`; try { const dl = window.claude && window.claude.use ? await window.claude.use('downloads') : null; if (dl) { await dl.save({ filename: name, data: blob }); return; } } catch (e) {} const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); };
  $('#im').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { const s = JSON.parse(await f.text()); if (!s.cards) throw 0; S = Object.assign(blank(), s); persist(); for (let i = 0; i < NSH; i++) touch('c' + i); touch('meta'); toast('Wczytano kopię'); } catch (err) { toast('To nie jest plik kopii kursu'); } };
  $('#rs').onclick = () => ask('Na pewno usunąć cały postęp (fiszki, testy, lekcje)?', 'Usuń postęp', () => { S = blank(); persist(); for (let i = 0; i < NSH; i++) touch('c' + i); touch('meta'); toast('Wyczyszczono'); });
  bindSkinAndMode();
}

/* ---------- motyw, start ---------- */
function themeBtn() {
  const R = document.documentElement, B = $('#thm'); const mq = matchMedia('(prefers-color-scheme: dark)');
  const eff = () => R.getAttribute('data-owpc') || (R.getAttribute('data-theme') === 'dark' || R.getAttribute('data-theme') === 'light' ? R.getAttribute('data-theme') : mq.matches ? 'dark' : 'light');
  const lab = () => { const d = eff() === 'dark'; B.innerHTML = svg(d ? '<circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/>' : '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>'); B.setAttribute('aria-label', d ? 'Jasny motyw' : 'Ciemny motyw'); };
  B.onclick = () => { const n = eff() === 'dark' ? 'light' : 'dark'; R.setAttribute('data-owpc', n); try { localStorage.setItem('owpc-theme', n); } catch (e) {} lab(); };
  lab(); try { mq.addEventListener('change', lab); } catch (e) {}
}
async function boot() {
  themeBtn();
  try { D = await (await fetch('content.json?v=20261219c')).json(); } catch (e) { $('#app').innerHTML = '<div class="empty">Nie udało się wczytać materiałów. Odśwież stronę.</div>'; return; }
  for (const t of D.topics) TOP[t.c] = t;
  buildCards();
  migSettings(); rescoreTests(true);
  // filtr sesji „z arkusza”
  window.addEventListener('hashchange', route);
  const _vS = vSesja; vSesja = function (app, a, b) { if (a === 'x' && b && !SESS) { const x = schById(b) || schById(b.replace('_', '-')); const list = x ? [...x.ids, ...(x.aut || [])].map(id => CI[id]).filter(Boolean) : []; SESS = { q: shuffle(list), i: 0, done: 0, ok: 0, back: false, sel: new Set(), typed: '', again: [], isNew: new Set(list.filter(c => !S.cards[c.id]).map(c => c.id)) }; } if (a === 's' && b && !SESS) { const sid = b.includes('_') ? b : b.replace('-', '_'); const list = CARDS.filter(c => c.sid === sid || c.sid === a + '_' + b); SESS = { q: list.slice(), i: 0, done: 0, ok: 0, back: false, sel: new Set(), typed: '', again: [], isNew: new Set(list.filter(c => !S.cards[c.id]).map(c => c.id)) }; } return _vS(app, a, b); };
  route(); syncInit();
  if (GH) {
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
    const f = document.createElement('footer'); f.className = 'sitefoot noprint';
    f.innerHTML = 'Nieoficjalny kurs przygotowawczy do Olimpiady Wiedzy o Prawach Człowieka w Świecie Współczesnym. Organizator olimpiady i autor arkuszy archiwalnych: <a href="https://coptiosh.eu/owopc" target="_blank" rel="noopener">COPTIOSH</a>. Postęp zapisuje się tylko w Twojej przeglądarce – nikt inny go nie widzi.';
    document.body.appendChild(f);
  }
}
boot();
