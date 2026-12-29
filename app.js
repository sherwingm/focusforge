/* FocusForge — timer engine, storage, tasks, settings (local-first, free forever) */
'use strict';

var LS_KEY = 'focusforge_v1';
var TIMER_KEY = 'focusforge_timer_v1';
var APP_BUILD = '2026-12-29.4';
var APP_SW = 16; // keep in sync with CACHE in sw.js — used to detect newer deploys

function defaultStore(){
  return {
    v: 1, cycle: 0,
    settings: {
      focusMin: 25, shortMin: 5, longMin: 15, longEvery: 4,
      autoBreak: false, autoFocus: false,
      rolloverHour: 3, streakMinMin: 15, notify: false, ytUrl: '',
      blockingEnabled: false,
      blockDomains: ['youtube.com', 'instagram.com', 'reddit.com', 'x.com', 'facebook.com',
        'netflix.com', 'tiktok.com', 'twitch.tv', '9gag.com', 'quora.com']
    },
    tags: [], tasks: [], sessions: []
  };
}
function loadStore(){
  try {
    var raw = localStorage.getItem(LS_KEY);
    if (raw) {
      var s = JSON.parse(raw);
      if (s && s.v === 1) {
        var d = defaultStore();
        d.settings = Object.assign(d.settings, s.settings || {});
        d.tags = s.tags || []; d.tasks = s.tasks || [];
        d.sessions = s.sessions || []; d.cycle = s.cycle || 0;
        // Pick up sessions added to the bundled history after this device first imported it
        // (matched by fingerprint, so nothing is ever added twice).
        var addedSeed = mergeSeedMissing(d);
        if (addedSeed) {
          try { localStorage.setItem(LS_KEY, JSON.stringify(d)); } catch (e) {}
          d._seedAdded = addedSeed;
        }
        return d;
      }
    }
  } catch (e) {}
  var fresh = defaultStore();
  // First launch: automatically migrate the bundled StudyFoc.us history.
  try {
    if (window.FOCUSFORGE_SEED) {
      var seed = window.FOCUSFORGE_SEED;
      var tagByName = {};
      seed.tags.forEach(function(t){
        var found = fresh.tags.find(function(x){ return x.name === t.name; });
        if (!found) { found = { id: uid(), name: t.name, color: t.color }; fresh.tags.push(found); }
        tagByName[t.name] = found;
      });
      var seen = {};
      seed.sessions.forEach(function(s){
        var fp = hash(s.st + '|' + s.en + '|' + s.dur + '|' + (s.tag || ''));
        if (seen[fp]) return;
        seen[fp] = 1;
        var tg = s.tag ? tagByName[s.tag] : null;
        fresh.sessions.push({
          id: uid(), st: s.st, en: s.en, dur: s.dur || 0,
          tagId: tg ? tg.id : '', taskId: '',
          type: s.type || 'pomodoro', done: !!s.done, desc: s.desc || '',
          source: s.source || 'studyfoc', fp: fp
        });
      });
      localStorage.setItem(LS_KEY, JSON.stringify(fresh));
      fresh._autoImported = true;
    }
  } catch (e) {}
  return fresh;
}
var store = loadStore();
function sessionFp(s){
  return s.fp || hash(s.st + '|' + s.en + '|' + s.dur + '|' + (s.tagId || '') + '|' + (s.type || ''));
}
/* Pull in sessions/tasks/tags written by another tab or by a earlier page instance,
   so a stale tab can never overwrite a freshly recorded session. */
function absorbFromStorage(){
  try {
    var raw = localStorage.getItem(LS_KEY);
    if (!raw) return false;
    var latest = JSON.parse(raw);
    if (!latest || latest.v !== 1 || !latest.sessions) return false;
    var haveId = {}, haveFp = {}, tagIds = {}, changed = false;
    store.sessions.forEach(function(s){
      if (s.id) haveId[s.id] = 1;
      haveFp[sessionFp(s)] = 1;
    });
    store.tags.forEach(function(t){ tagIds[t.id] = 1; });
    (latest.tags || []).forEach(function(t){
      if (t && t.id && !tagIds[t.id]) { store.tags.push(t); tagIds[t.id] = 1; changed = true; }
    });
    (latest.tasks || []).forEach(function(t){
      if (t && t.id && !store.tasks.some(function(x){ return x.id === t.id; })) { store.tasks.push(t); changed = true; }
    });
    (latest.sessions || []).forEach(function(s){
      if (!s) return;
      var k = sessionFp(s);
      if ((s.id && haveId[s.id]) || haveFp[k]) return;
      store.sessions.push(s);
      if (s.id) haveId[s.id] = 1;
      haveFp[k] = 1;
      changed = true;
    });
    if (changed) store.sessions.sort(function(a, b){ return a.st - b.st; });
    return changed;
  } catch (e) { return false; }
}
function save(){
  absorbFromStorage();
  try { localStorage.setItem(LS_KEY, JSON.stringify(store)); } catch (e) {}
  refreshPills();
}
window.addEventListener('storage', function(e){
  if (e.key !== LS_KEY || !e.newValue) return;
  if (absorbFromStorage()) renderAll();
});

function uid(){ return Date.now().toString(36) + Math.random().toString(36).slice(2, 9); }
function hash(s){ var h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return 'h' + (h >>> 0).toString(36); }
function toast(msg){
  var t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(t._tm); t._tm = setTimeout(function(){ t.classList.remove('show'); }, 2600);
}

/* ================= timer engine ================= */
var R = { mode: 'stopwatch', status: 'idle', endsAt: 0, startMs: 0, pausedMs: 0, pausedAt: 0, plannedSec: 0, tagId: '', taskId: '' };

/* Persist the live timer so a reload, closing the tab/app or a phone killing the
   PWA in the background never loses an in-progress session. */
function saveTimerState(){
  try {
    if (R.status === 'idle') { localStorage.removeItem(TIMER_KEY); return; }
    localStorage.setItem(TIMER_KEY, JSON.stringify({
      mode: R.mode, status: R.status, endsAt: R.endsAt, startMs: R.startMs,
      pausedMs: R.pausedMs, pausedAt: R.pausedAt, plannedSec: R.plannedSec,
      tagId: R.tagId || '', taskId: R.taskId || ''
    }));
  } catch (e) {}
}
function restoreTimerState(){
  try {
    var raw = localStorage.getItem(TIMER_KEY);
    if (!raw) return false;
    var t = JSON.parse(raw);
    if (!t || ['stopwatch', 'focus', 'short', 'long'].indexOf(t.mode) < 0) return false;
    if (t.status !== 'running' && t.status !== 'paused') return false;
    if (!(t.startMs > 0)) return false;
    R.mode = t.mode;
    R.status = t.status;
    R.startMs = +t.startMs || 0;
    R.pausedMs = +t.pausedMs || 0;
    R.pausedAt = +t.pausedAt || 0;
    R.plannedSec = +t.plannedSec || modeSeconds(t.mode);
    R.endsAt = +t.endsAt || (R.mode !== 'stopwatch' ? R.startMs + R.plannedSec * 1000 + R.pausedMs : 0);
    R.tagId = typeof t.tagId === 'string' ? t.tagId : '';
    R.taskId = typeof t.taskId === 'string' ? t.taskId : '';
    if (R.status === 'paused' && !R.pausedAt) R.pausedAt = Date.now();
    return true;
  } catch (e) { return false; }
}
/* elapsed seconds, never longer than the planned focus/break length for timers */
function sessionElapsed(){
  var f = focusedSoFar();
  return R.mode === 'stopwatch' ? f : Math.min(f, R.plannedSec);
}

function modeSeconds(m){
  if (m === 'short') return store.settings.shortMin * 60;
  if (m === 'long') return store.settings.longMin * 60;
  if (m === 'focus') return store.settings.focusMin * 60;
  return 0;
}
function setMode(m){
  if (R.status !== 'idle') return;
  R.mode = m;
  R.plannedSec = modeSeconds(m);
  document.querySelectorAll('#mode-row .mode').forEach(function(b){ b.classList.toggle('active', b.dataset.mode === m); });
  var ring = document.getElementById('ring-progress');
  if (ring) ring.setAttribute('class', 'ring-progress ' + modeColor());
  syncControls();
}
function fmt(sec){
  sec = Math.max(0, Math.round(sec));
  var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  if (h) return h + ':' + pad2(m) + ':' + pad2(s);
  return pad2(m) + ':' + pad2(s);
}

/* ================= animated ring progress ================= */
var ringEl = document.getElementById('ring-progress');
var RING_DASH = 728; // 2 * PI * 116
function updateRing(){
  if (!ringEl) return;
  var pct;
  if (R.status === 'idle') pct = R.mode === 'stopwatch' ? 0 : 100;
  else if (R.mode === 'stopwatch') pct = 0; // stopwatch shows elapsed, no target
  else pct = Math.max(0, Math.min(100, ((R.plannedSec - Math.max(0, remaining())) / R.plannedSec) * 100 || 0));
  var offset = RING_DASH * (1 - pct / 100);
  ringEl.style.strokeDashoffset = offset;
}

/* ================= confetti ================= */
var Confetti = { ctx: null, particles: [], running: false };
function confettiInit(){
  var c = document.getElementById('confetti');
  if (!c || Confetti.ctx) return;
  c.width = window.innerWidth; c.height = window.innerHeight;
  Confetti.ctx = c.getContext('2d');
  window.addEventListener('resize', function(){
    if (Confetti.ctx) { Confetti.ctx.canvas.width = window.innerWidth; Confetti.ctx.canvas.height = window.innerHeight; }
  });
}
function confettiBurst(){
  confettiInit();
  if (!Confetti.ctx) return;
  var colors = ['#3ecf8e','#24b47e','#4ade80','#ffd700','#ffffff','#e6eaf2'];
  Confetti.particles = [];
  for (var i = 0; i < 90; i++) {
    Confetti.particles.push({
      x: window.innerWidth / 2 + (Math.random() - 0.5) * 120,
      y: window.innerHeight / 2 + (Math.random() - 0.5) * 60,
      vx: (Math.random() - 0.5) * 14,
      vy: (Math.random() - 0.5) * 14 - 6,
      life: 1.0,
      decay: 0.015 + Math.random() * 0.02,
      color: colors[Math.floor(Math.random() * colors.length)],
      size: 4 + Math.random() * 6,
      rot: Math.random() * 360,
      rotSpeed: (Math.random() - 0.5) * 12
    });
  }
  if (!Confetti.running) {
    Confetti.running = true;
    confettiTick();
  }
}
function confettiTick(){
  if (!Confetti.ctx || Confetti.particles.length === 0) { Confetti.running = false; return; }
  var ctx = Confetti.ctx;
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  var alive = 0;
  Confetti.particles.forEach(function(p){
    p.x += p.vx; p.y += p.vy; p.vy += 0.25; p.life -= p.decay; p.rot += p.rotSpeed;
    if (p.life > 0) { alive++; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot * Math.PI / 180); ctx.globalAlpha = p.life; ctx.fillStyle = p.color; ctx.fillRect(-p.size/2, -p.size/2, p.size, p.size); ctx.restore(); }
  });
  Confetti.particles = Confetti.particles.filter(function(p){ return p.life > 0; });
  if (alive > 0) requestAnimationFrame(confettiTick);
  else { Confetti.running = false; ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height); }
}

/* mode color */
function modeColor(){
  return R.mode === 'long' ? 'calm' : 'emerald';
}
function focusedSoFar(){
  var now = Date.now();
  var paused = R.pausedMs + (R.pausedAt ? now - R.pausedAt : 0);
  return Math.max(0, (now - R.startMs - paused) / 1000);
}
function remaining(){
  return (R.endsAt - (R.status === 'paused' ? R.pausedAt : Date.now())) / 1000;
}
function updateTimeDisplay(){
  var el = document.getElementById('time-display');
  var txt;
  if (R.status === 'idle') txt = fmt(R.mode === 'stopwatch' ? 0 : R.plannedSec);
  else if (R.mode === 'stopwatch') txt = '+' + fmt(focusedSoFar());
  else txt = fmt(remaining());
  el.textContent = txt;
  el.classList.toggle('paused', R.status === 'paused');
  var phase = R.mode === 'short' ? 'Short break' : R.mode === 'long' ? 'Long break' : R.mode === 'focus' ? 'Focus' : 'Stopwatch';
  document.title = (R.status === 'running' || R.status === 'paused' ? txt + ' · ' : '') + phase + ' — FocusForge';
  updateRing();
  var mi = document.getElementById('mode-indicator');
  if (mi) {
    mi.textContent = phase;
    mi.className = 'mode-indicator ' + (R.status !== 'idle' ? 'active' : '') + ' ' + modeColor();
  }
  syncPip();
}

/* no pulse — Supabase style: flat, precise, no breathing animations */
function startPulse(){}
function stopPulse(){}

/* number counting animation for KPI values */
function countEl(el, from, to, durMs){
  var start = performance.now();
  function frame(now){
    var t = Math.min(1, (now - start) / durMs);
    var v = from + (to - from) * t;
    el.textContent = Math.round(v);
    if (t < 1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

var tickTimer = setInterval(function(){
  if (R.status === 'running' && R.mode !== 'stopwatch' && remaining() <= 0) naturalEnd();
  updateTimeDisplay();
  if (R.status === 'running') updateCycleHint();
  if (Ext.blocking && Ext.endsAt <= Date.now()) { Ext.blocking = false; Ext.endsAt = 0; updateExtStatus(); updateShieldPill(); }
  updateShieldPill();
}, 250);

function startTimer(){
  if (R.status === 'paused') { resumeTimer(); return; }
  var tagSel = document.getElementById('tag-select');
  var taskSel = document.getElementById('task-select');
  R.tagId = tagSel ? tagSel.value : '';
  R.taskId = taskSel ? taskSel.value : '';
  R.status = 'running';
  R.startMs = Date.now(); R.pausedMs = 0; R.pausedAt = 0;
  if (R.mode !== 'stopwatch') R.endsAt = Date.now() + R.plannedSec * 1000;
  syncControls();
  blockNow();
  startPulse();
}
function pauseTimer(){
  if (R.status !== 'running') return;
  R.pausedAt = Date.now(); R.status = 'paused'; syncControls();
  unblockNow();
  stopPulse();
}
function resumeTimer(){
  if (R.status !== 'paused') return;
  R.pausedMs += Date.now() - R.pausedAt; R.pausedAt = 0;
  if (R.mode !== 'stopwatch') R.endsAt = R.startMs + R.plannedSec * 1000 + R.pausedMs;
  R.status = 'running'; syncControls();
  blockNow();
  startPulse();
}
function stopTimer(record){
  if (R.status === 'idle') return;
  var focused = sessionElapsed();
  var wasMode = R.mode;
  if (record && focused >= 10) addSession(Math.round(focused), false, Math.round(R.plannedSec));
  R.status = 'idle'; R.pausedAt = 0; R.pausedMs = 0; R.tagId = ''; R.taskId = '';
  R.plannedSec = modeSeconds(wasMode);
  syncControls();
  unblockNow();
  stopPulse();
}
function skip(){
  if (R.status === 'idle') { advancePhase(false); return; }
  var focused = sessionElapsed();
  if (focused >= 10) addSession(Math.round(focused), false, Math.round(R.plannedSec));
  R.status = 'idle'; R.pausedAt = 0; R.pausedMs = 0; R.tagId = ''; R.taskId = '';
  advancePhase(false);
}
function advancePhase(startIt){
  unblockNow();
  var wasFocus = (R.mode === 'focus');
  if (wasFocus) {
    var useLong = (store.cycle > 0 && store.cycle % store.settings.longEvery === 0);
    R.mode = useLong ? 'long' : 'short';
  } else {
    R.mode = 'focus';
  }
  R.plannedSec = modeSeconds(R.mode);
  R.status = 'idle';
  document.querySelectorAll('#mode-row .mode').forEach(function(b){ b.classList.toggle('active', b.dataset.mode === R.mode); });
  if (startIt) {
    R.status = 'running';
    R.startMs = Date.now(); R.pausedMs = 0; R.pausedAt = 0;
    if (R.mode !== 'stopwatch') R.endsAt = Date.now() + R.plannedSec * 1000;
  }
  syncControls();
  if (startIt && R.mode === 'focus') blockNow();
}
function naturalEnd(){
  var planned = R.plannedSec;
  var wasMode = R.mode;
  R.status = 'idle'; R.pausedAt = 0; R.pausedMs = 0; R.tagId = ''; R.taskId = '';
  unblockNow();
  chime();
  if (wasMode === 'focus') {
    // A focus timer ends at its planned length, no matter how long the tab slept.
    addSession(Math.max(Math.round(planned), 1), true, Math.round(planned));
    store.cycle++;
    notify('Focus session complete 🎉', 'Time for a break.');
    advancePhase(store.settings.autoBreak);
    if (!store.settings.autoBreak) toast('Focus done — break time');
  } else {
    notify('Break over', 'Ready to focus?');
    advancePhase(store.settings.autoFocus);
    if (!store.settings.autoFocus) toast('Break over');
  }
  save();
  renderAll();
  updateRing();
  if (wasMode === 'focus') confettiBurst();
}
function updateCycleHint(){
  var el = document.getElementById('cycle-hint');
  var until = store.settings.longEvery - (store.cycle % store.settings.longEvery);
  el.textContent = 'Long break in ' + until + ' focus session' + (until === 1 ? '' : 's');
}

function syncControls(){
  var btnStart = document.getElementById('btn-start');
  var btnStop = document.getElementById('btn-stop');
  var btnSkip = document.getElementById('btn-skip');
  var running = R.status === 'running', paused = R.status === 'paused';
  document.getElementById('quick-row').hidden = R.mode === 'stopwatch';
  btnStart.textContent = running ? 'Pause' : (paused ? 'Resume' : 'Start');
  btnStop.classList.toggle('hidden', R.status === 'idle');
  btnSkip.style.visibility = R.status === 'idle' ? 'hidden' : 'visible';
  document.querySelectorAll('#mode-row .mode').forEach(function(b){ b.disabled = (R.status !== 'idle'); });
  document.getElementById('tag-select').disabled = running || paused;
  document.getElementById('task-select').disabled = running || paused;
  updateTimeDisplay();
  if (R.status === 'idle') updateCycleHint();
  saveTimerState();
}

function addSession(focusedSec, completed, plannedSec){
  var tagSel = document.getElementById('tag-select');
  var taskSel = document.getElementById('task-select');
  var tagId = R.tagId || (tagSel ? tagSel.value : '');
  var taskId = R.taskId || (taskSel ? taskSel.value : '');
  var s = {
    id: uid(),
    st: R.startMs || (Date.now() - focusedSec * 1000),
    en: R.startMs ? R.startMs + focusedSec * 1000 + R.pausedMs : Date.now(),
    dur: focusedSec,
    tagId: (tagId && tagId !== 'none') ? tagId : '',
    taskId: (taskId && taskId !== 'none') ? taskId : '',
    type: R.mode === 'stopwatch' ? 'stopwatch' : 'pomodoro',
    done: !!completed,
    desc: '',
    source: 'app'
  };
  store.sessions.push(s);
  if (s.done && taskId && taskId !== 'none') {
    var t = store.tasks.find(function(x){ return x.id === taskId; });
    if (t) t.doneCount = (t.doneCount || 0) + 1;
  }
  save();
}

/* ================= audio ================= */
var AC = null, noiseNodes = {};
function ensureAudio(){
  if (!AC) {
    try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
  }
  if (AC.state === 'suspended') AC.resume();
}
function chime(){
  ensureAudio();
  if (!AC) return;
  [880, 1174].forEach(function(f, i){
    var o = AC.createOscillator(), g = AC.createGain();
    o.frequency.value = f; o.type = 'sine';
    g.gain.setValueAtTime(0.0001, AC.currentTime + i * 0.18);
    g.gain.exponentialRampToValueAtTime(0.22, AC.currentTime + i * 0.18 + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, AC.currentTime + i * 0.18 + 0.5);
    o.connect(g); g.connect(AC.destination);
    o.start(AC.currentTime + i * 0.18); o.stop(AC.currentTime + i * 0.18 + 0.6);
  });
}
function noiseBuffer(kind){
  var len = AC.sampleRate * 4, buf = AC.createBuffer(1, len, AC.sampleRate), d = buf.getChannelData(0);
  if (kind === 'white') for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  else if (kind === 'pink') {
    var b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (var j = 0; j < len; j++) {
      var w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.96900 * b2 + w * 0.1538520; b3 = 0.86650 * b3 + w * 0.3104856;
      b4 = 0.55000 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.0168980;
      d[j] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    }
  } else {
    var last = 0;
    for (var k = 0; k < len; k++) {
      var w2 = Math.random() * 2 - 1;
      last = (last + 0.02 * w2) / 1.02;
      d[k] = last * 3.5;
    }
  }
  return buf;
}
function setNoise(kind, vol){
  ensureAudio();
  if (!AC) return;
  if (!noiseNodes[kind]) {
    var src = AC.createBufferSource(), g = AC.createGain();
    src.buffer = noiseBuffer(kind); src.loop = true;
    g.gain.value = 0;
    src.connect(g); g.connect(AC.destination); src.start();
    noiseNodes[kind] = g;
  }
  noiseNodes[kind].gain.value = vol * 0.45;
}

/* ================= notifications ================= */
function notify(title, body){
  if (!store.settings.notify) return;
  try {
    if ('Notification' in window && Notification.permission === 'granted') new Notification(title, { body: body });
  } catch (e) {}
}

/* ================= blocker extension bridge ================= */
var Ext = { connected: false, blocking: false, endsAt: 0 };
function extSend(payload){
  if (!Ext.connected) return;
  window.postMessage({ ffExt: payload }, '*');
}
function blockNow(){
  if (!store.settings.blockingEnabled) return;
  if (!Ext.connected) return;
  if (R.mode !== 'focus' || R.status !== 'running') return;
  var domains = (store.settings.blockDomains || []).filter(Boolean);
  if (!domains.length) return;
  extSend({ type: 'BLOCK_START', endsAt: R.endsAt, domains: domains });
}
function unblockNow(){
  Ext.blocking = false; Ext.endsAt = 0;
  if (Ext.connected) extSend({ type: 'BLOCK_END' });
  updateExtStatus();
  updateShieldPill();
}
function updateShieldPill(){
  var pill = document.getElementById('shield-pill');
  if (!pill) return;
  var active = Ext.blocking && Ext.endsAt > Date.now();
  pill.hidden = !active;
  if (active) {
    var s = Math.max(0, Math.ceil((Ext.endsAt - Date.now()) / 1000));
    var m = Math.floor(s / 60);
    document.getElementById('shield-remaining').textContent = m > 0 ? (m + ' min left') : (s + 's left');
  }
}
function updateExtStatus(){
  var el = document.getElementById('ext-status');
  var how = document.getElementById('ext-how');
  if (!el) return;
  if (!Ext.connected) {
    el.innerHTML = '<span style="color:#f87171">not detected</span>';
    if (how) how.hidden = false;
    return;
  }
  if (how) how.hidden = true;
  if (Ext.blocking && Ext.endsAt > Date.now()) {
    var t = new Date(Ext.endsAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    el.innerHTML = '<span style="color:#f0c68a">connected · blocking until ' + t + '</span>';
  } else {
    el.innerHTML = '<span style="color:#34d399">connected ✓</span>';
  }
}
window.addEventListener('message', function(e){
  if (e.source !== window || !e.data || !e.data.ffPage) return;
  var m = e.data;
  if (m.type === 'HELLO') {
    Ext.connected = true;
    extSend({ type: 'CONFIG', domains: store.settings.blockDomains || [] });
    extSend({ type: 'STATUS' });
  } else if (m.type === 'STATUS') {
    var r = m.resp || {};
    Ext.blocking = !!r.blocking; Ext.endsAt = r.endsAt || 0;
    if (r.domains && r.domains.length && !(store.settings.blockDomains || []).length) {
      store.settings.blockDomains = r.domains; save();
    }
  } else if (m.type === 'BLOCK_START') {
    if (m.resp && m.resp.ok) { Ext.blocking = true; Ext.endsAt = m.resp.endsAt; }
    else if (m.resp && m.resp.err) toast('Blocker: ' + m.resp.err);
  } else if (m.type === 'BLOCK_END') {
    Ext.blocking = false; Ext.endsAt = 0;
  } else if (m.type === 'CONFIG') {
    /* acknowledged */
  }
  updateExtStatus();
  updateShieldPill();
});

/* ================= seed import ================= */
function seedSummary(){
  if (!window.FOCUSFORGE_SEED) return null;
  var n = window.FOCUSFORGE_SEED.sessions.length;
  var sec = 0;
  window.FOCUSFORGE_SEED.sessions.forEach(function(s){ sec += s.dur || 0; });
  return { n: n, hm: hm(sec) };
}
/* Merge bundled history into a store without duplicating anything.
   Returns how many sessions were added. */
function mergeSeedMissing(s){
  if (!window.FOCUSFORGE_SEED) return 0;
  var seed = window.FOCUSFORGE_SEED;
  var have = {};
  s.sessions.forEach(function(x){ if (x.fp) have[x.fp] = 1; });
  var tagByName = {};
  seed.tags.forEach(function(t){
    var found = s.tags.find(function(x){ return x.name === t.name; });
    if (!found) { found = { id: uid(), name: t.name, color: t.color }; s.tags.push(found); }
    tagByName[t.name] = found;
  });
  var added = 0;
  seed.sessions.forEach(function(x){
    var fp = hash(x.st + '|' + x.en + '|' + x.dur + '|' + (x.tag || ''));
    if (have[fp]) return;
    have[fp] = 1;
    var tg = x.tag ? tagByName[x.tag] : null;
    s.sessions.push({
      id: uid(), st: x.st, en: x.en, dur: x.dur || 0,
      tagId: tg ? tg.id : '', taskId: '',
      type: x.type || 'pomodoro', done: !!x.done, desc: x.desc || '',
      source: x.source || 'studyfoc', fp: fp
    });
    added++;
  });
  if (added) s.sessions.sort(function(a, b){ return a.st - b.st; });
  return added;
}
function importSeed(){
  if (!window.FOCUSFORGE_SEED) return;
  var added = mergeSeedMissing(store);
  var skipped = window.FOCUSFORGE_SEED.sessions.length - added;
  save();
  renderAll();
  toast('Imported ' + added + ' sessions' + (skipped ? ' (' + skipped + ' duplicates skipped)' : ''));
}

/* ================= log a past session (manual entry) ================= */
function openLogModal(){
  var modal = document.getElementById('log-modal');
  if (!modal) return;
  var now = new Date();
  var start = new Date(now.getTime() - 60 * 60000);
  start.setSeconds(0, 0);
  start.setMinutes(Math.floor(start.getMinutes() / 5) * 5);
  document.getElementById('log-date').value = start.getFullYear() + '-' + pad2(start.getMonth() + 1) + '-' + pad2(start.getDate());
  document.getElementById('log-start').value = pad2(start.getHours()) + ':' + pad2(start.getMinutes());
  document.getElementById('log-dur').value = 60;
  document.getElementById('log-note').value = '';
  var tagSel = document.getElementById('log-tag');
  var currentTag = document.getElementById('tag-select').value;
  tagSel.innerHTML = '<option value="">No tag</option>' + store.tags.map(function(t){
    return '<option value="' + t.id + '">' + escapeHtml(t.name) + '</option>';
  }).join('');
  if (store.tags.some(function(t){ return t.id === currentTag; })) tagSel.value = currentTag;
  updateLogPreview();
  document.getElementById('log-backdrop').hidden = false;
  modal.hidden = false;
  var durEl = document.getElementById('log-dur');
  durEl.focus(); durEl.select();
}
function closeLogModal(){
  var modal = document.getElementById('log-modal');
  if (!modal) return;
  modal.hidden = true;
  document.getElementById('log-backdrop').hidden = true;
}
function logStartDate(){
  var d = document.getElementById('log-date').value;
  var t = document.getElementById('log-start').value;
  var dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || '');
  var tm = /^(\d{2}):(\d{2})/.exec(t || '');
  if (!dm || !tm) return null;
  return new Date(parseInt(dm[1], 10), parseInt(dm[2], 10) - 1, parseInt(dm[3], 10), parseInt(tm[1], 10), parseInt(tm[2], 10), 0, 0);
}
function logDurationMin(){
  var v = parseFloat(document.getElementById('log-dur').value);
  if (!isFinite(v) || v <= 0) return null;
  return Math.round(v);
}
function updateLogPreview(){
  var prev = document.getElementById('log-preview');
  if (!prev) return;
  var st = logStartDate(), mins = logDurationMin();
  document.querySelectorAll('#log-quick .minibtn').forEach(function(b){
    b.classList.toggle('active', parseInt(b.dataset.min, 10) === mins);
  });
  if (!st || !mins) { prev.textContent = 'Pick a date, start time and duration'; prev.classList.add('bad'); return; }
  if (mins > 1440) { prev.textContent = 'Max 24 hours per session'; prev.classList.add('bad'); return; }
  var en = new Date(st.getTime() + mins * 60000);
  var span = pad2(st.getHours()) + ':' + pad2(st.getMinutes()) + ' → ' + pad2(en.getHours()) + ':' + pad2(en.getMinutes());
  if (st.getTime() > Date.now()) { prev.textContent = span + ' · start is in the future'; prev.classList.add('bad'); return; }
  prev.textContent = st.toDateString().slice(4) + ' · ' + span + ' · ' + hm(mins * 60);
  prev.classList.remove('bad');
}
function saveManualSession(){
  var st = logStartDate(), mins = logDurationMin();
  if (!st || !mins) { toast('Pick a date, start time and duration'); return; }
  if (mins > 1440) { toast('Max 24 hours per session'); return; }
  if (st.getTime() > Date.now()) { toast('Start time is in the future'); return; }
  var dur = mins * 60;
  var stMs = st.getTime(), enMs = stMs + dur * 1000;
  var tagId = document.getElementById('log-tag').value || '';
  var tag = store.tags.find(function(t){ return t.id === tagId; });
  var note = document.getElementById('log-note').value.trim();
  store.sessions.push({
    id: uid(), st: stMs, en: enMs, dur: dur,
    tagId: tag ? tag.id : '', taskId: '',
    type: 'manual', done: true, desc: note,
    source: 'manual', updated: Date.now(),
    fp: hash(stMs + '|' + enMs + '|' + dur + '|' + (tag ? tag.name : ''))
  });
  save(); renderAll(); closeLogModal();
  toast('Added ' + hm(dur) + ' on ' + st.toDateString().slice(4));
}
document.addEventListener('click', function(e){
  var b = e.target.closest ? e.target.closest('[data-log-session]') : null;
  if (b) openLogModal();
});
['log-close', 'log-cancel'].forEach(function(id){
  document.getElementById(id).addEventListener('click', closeLogModal);
});
document.getElementById('log-backdrop').addEventListener('click', closeLogModal);
document.getElementById('log-save').addEventListener('click', saveManualSession);
document.getElementById('log-quick').addEventListener('click', function(e){
  var b = e.target.closest('button[data-min]'); if (!b) return;
  document.getElementById('log-dur').value = b.dataset.min;
  updateLogPreview();
});
['log-date', 'log-start', 'log-dur'].forEach(function(id){
  document.getElementById(id).addEventListener('input', updateLogPreview);
  document.getElementById(id).addEventListener('change', updateLogPreview);
});
document.getElementById('log-modal').addEventListener('keydown', function(e){
  if (e.key === 'Enter' && e.target && e.target.tagName === 'INPUT') { e.preventDefault(); saveManualSession(); }
});

/* ================= export / import ================= */
function download(name, text, mime){
  try {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: mime || 'text/plain' }));
    a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 400);
    toast('Downloaded ' + name);
  } catch (e) { toast('Export failed: ' + e.message); }
}
function exportCsv(){
  var tagsById = {}; store.tags.forEach(function(t){ tagsById[t.id] = t; });
  var tasksById = {}; store.tasks.forEach(function(t){ tasksById[t.id] = t; });
  var rows = [['started_at','ended_at','duration_seconds','timer_type','tag','task','completed','description','source']];
  store.sessions.slice().sort(function(a, b){ return a.st - b.st; }).forEach(function(s){
    rows.push([
      new Date(s.st).toISOString(),
      s.en ? new Date(s.en).toISOString() : '',
      s.dur, s.type,
      s.tagId && tagsById[s.tagId] ? tagsById[s.tagId].name : '',
      s.taskId && tasksById[s.taskId] ? tasksById[s.taskId].title.replace(/"/g, "'") : '',
      s.done ? 'true' : 'false',
      String(s.desc || '').replace(/"/g, "'"),
      s.source || 'app'
    ]);
  });
  download('focusforge-sessions.csv', rows.map(function(r){
    return r.map(function(c){ return /[",\n]/.test(String(c)) ? '"' + String(c) + '"' : String(c); }).join(',');
  }).join('\n'), 'text/csv');
}
function exportJson(){ download('focusforge-' + getDeviceId() + '.json', exportSyncBundle(), 'application/json'); }

/* ================= renderers ================= */
function refreshPills(){
  var s = computeStats(store);
  document.getElementById('pill-streak').innerHTML = '🔥 <b>' + s.current + '</b>';
  document.getElementById('pill-streak').title = 'Current streak: ' + s.current + ' days (best ' + s.best + ')';
  document.getElementById('pill-today').textContent = hm(s.todaySec);
}
function refreshSelects(){
  var tagSel = document.getElementById('tag-select');
  var taskSel = document.getElementById('task-select');
  var taskTag = document.getElementById('task-tag');
  var prevTag = tagSel.value, prevTask = taskSel.value, prevTaskTag = taskTag.value;
  var optTags = '<option value="none">No tag</option>' + store.tags.map(function(t){
    return '<option value="' + t.id + '">' + escapeHtml(t.name) + '</option>';
  }).join('');
  tagSel.innerHTML = optTags; taskTag.innerHTML = optTags;
  var open = store.tasks.filter(function(t){ return !t.done; });
  taskSel.innerHTML = '<option value="none">No task</option>' + open.map(function(t){
    var tag = store.tags.find(function(x){ return x.id === t.tagId; });
    return '<option value="' + t.id + '">' + escapeHtml(t.title) + (tag ? ' (' + escapeHtml(tag.name) + ')' : '') + ' [' + (t.doneCount || 0) + '/' + t.est + ']</option>';
  }).join('');
  if (store.tags.some(function(t){ return t.id === prevTag; })) tagSel.value = prevTag;
  if (store.tags.some(function(t){ return t.id === prevTaskTag; })) taskTag.value = prevTaskTag;
  if (open.some(function(t){ return t.id === prevTask; })) taskSel.value = prevTask;
}
function renderTasks(){
  var el = document.getElementById('task-list');
  if (!store.tasks.length) { el.innerHTML = '<div class="empty">No tasks yet — add one above.</div>'; return; }
  var sorted = store.tasks.slice().sort(function(a, b){
    if (a.done !== b.done) return a.done ? 1 : -1;
    return b.created - a.created;
  });
  el.innerHTML = sorted.map(function(t){
    var tag = store.tags.find(function(x){ return x.id === t.tagId; });
    return '<div class="task-row' + (t.done ? ' done' : '') + '" data-id="' + t.id + '">' +
      '<input type="checkbox"' + (t.done ? ' checked' : '') + '/>' +
      '<span class="tagchip" style="background:' + (tag ? tag.color : '#2d3548') + '22;color:' + (tag ? tag.color : '#8b94a7') + ';border:1px solid ' + (tag ? tag.color : '#2d3548') + '55">' + escapeHtml(tag ? tag.name : 'no tag') + '</span>' +
      '<span class="tt">' + escapeHtml(t.title) + '</span>' +
      '<span class="est">' + (t.doneCount || 0) + '/' + t.est + '</span>' +
      '<button class="minibtn" data-act="inc" title="Log a pomodoro">+1</button>' +
      '<button class="xbtn" data-act="del" title="Delete">✕</button>' +
      '</div>';
  }).join('');
}
/* ---- tag manager: tags are fully user-defined (add / rename / recolour / delete) ---- */
function renderTagManager(){
  var el = document.getElementById('tag-list');
  if (!el) return;
  if (!store.tags.length) { el.innerHTML = '<div class="empty">No tags yet — create your first one above.</div>'; return; }
  var sorted = store.tags.slice().sort(function(a, b){ return a.name.localeCompare(b.name); });
  el.innerHTML = sorted.map(function(t){
    var c = t.color || '#4a83ff';
    return '<div class="tag-row" data-id="' + t.id + '">' +
      '<input type="color" data-field="color" value="' + escapeHtml(c) + '" title="Tag colour"/>' +
      '<input type="text" data-field="name" value="' + escapeHtml(t.name) + '" maxlength="40" title="Tag name — edit, then click away to save"/>' +
      '<span class="tagchip" style="background:' + escapeHtml(c) + '22;color:' + escapeHtml(c) + ';border:1px solid ' + escapeHtml(c) + '55">' + escapeHtml(t.name) + '</span>' +
      '<button class="del" data-act="del" type="button" title="Delete this tag">Delete</button></div>';
  }).join('');
}
function openTagManager(){
  renderTagManager();
  document.getElementById('tag-drawer').hidden = false;
  document.getElementById('tag-drawer-backdrop').hidden = false;
  var n = document.getElementById('tag-new-name'); if (n) n.focus();
}
function closeTagManager(){
  document.getElementById('tag-drawer').hidden = true;
  document.getElementById('tag-drawer-backdrop').hidden = true;
}
function tagNameTaken(name, exceptId){
  var n = name.trim().toLowerCase();
  return store.tags.some(function(t){ return t.id !== exceptId && t.name.trim().toLowerCase() === n; });
}
function addTag(){
  var nameEl = document.getElementById('tag-new-name');
  var name = nameEl.value.trim();
  if (!name) { toast('Give the tag a name'); nameEl.focus(); return; }
  if (tagNameTaken(name, null)) { toast('A tag with that name already exists'); return; }
  var color = document.getElementById('tag-new-color').value || '#4a83ff';
  store.tags.push({ id: uid(), name: name, color: color, updated: Date.now() });
  nameEl.value = '';
  save(); renderAll(); renderTagManager();
  toast('Tag "' + name + '" added — pick it from the tag dropdown');
}
function renderSettings(){
  var st = store.settings;
  document.getElementById('set-focus').value = st.focusMin;
  document.getElementById('set-short').value = st.shortMin;
  document.getElementById('set-long').value = st.longMin;
  document.getElementById('set-langevery').value = st.longEvery;
  document.getElementById('set-autobreak').checked = st.autoBreak;
  document.getElementById('set-autofocus').checked = st.autoFocus;
  document.getElementById('set-rollover').value = st.rolloverHour;
  document.getElementById('set-streakmin').value = st.streakMinMin;
  document.getElementById('set-notify').checked = st.notify;
  document.getElementById('set-blocking').checked = !!st.blockingEnabled;
  document.getElementById('block-domains').value = (st.blockDomains || []).join('\n');
  document.getElementById('yt-url').value = st.ytUrl || '';
  updateExtStatus();
  updateShieldPill();
  var sec = 0; store.sessions.forEach(function(s){ sec += s.dur || 0; });
  document.getElementById('data-info').textContent =
    store.sessions.length + ' sessions · ' + hm(sec) + ' of focus · ' + store.tasks.length + ' tasks · ' + store.tags.length + ' tags stored in this browser.';
  var summary = seedSummary();
  document.getElementById('btn-seed-settings').style.display = summary ? '' : 'none';
  var buildEl = document.getElementById('app-build');
  if (buildEl) buildEl.textContent = 'App build ' + APP_BUILD + (navigator.serviceWorker && navigator.serviceWorker.controller ? ' · offline cache active' : ' · no offline cache yet');
}
function renderSeedBanner(){
  var banner = document.getElementById('seed-banner');
  var summary = seedSummary();
  if (store.sessions.length || !summary) { banner.hidden = true; return; }
  banner.hidden = false;
  document.getElementById('btn-seed-import').textContent = '⬇ Import your StudyFoc history — ' + summary.n + ' sessions · ' + summary.hm;
}
function renderYt(){
  var frame = document.getElementById('yt-frame');
  var url = store.settings.ytUrl || '';
  if (!url) { frame.style.display = 'none'; frame.innerHTML = ''; return; }
  var m = url.match(/(?:v=|youtu\.be\/|embed\/)([\w-]{11})/);
  var list = url.match(/list=([\w-]+)/);
  var src = '';
  if (list) src = 'https://www.youtube.com/embed/videoseries?list=' + list[1];
  else if (m) src = 'https://www.youtube.com/embed/' + m[1];
  if (!src) { frame.style.display = 'none'; frame.innerHTML = ''; return; }
  frame.innerHTML = '<iframe width="260" height="146" src="' + src + '" allow="autoplay; encrypted-media" allowfullscreen></iframe>';
  frame.style.display = 'block';
}
function renderAll(){
  refreshPills();
  refreshSelects();
  renderTasks();
  renderSettings();
  renderSeedBanner();
  renderDashboard(store);
}

/* ================= wiring ================= */
document.getElementById('nav-tabs').addEventListener('click', function(e){
  var btn = e.target.closest('.tab');
  if (!btn) return;
  document.querySelectorAll('#nav-tabs .tab').forEach(function(b){ b.classList.toggle('active', b === btn); });
  document.querySelectorAll('.view').forEach(function(v){ v.classList.toggle('active', v.id === 'view-' + btn.dataset.view); });
  if (btn.dataset.view === 'dashboard') renderDashboard(store);
  if (btn.dataset.view === 'settings') renderSettings();
});

document.getElementById('mode-row').addEventListener('click', function(e){
  var b = e.target.closest('.mode'); if (!b) return;
  setMode(b.dataset.mode);
});
document.getElementById('quick-row').addEventListener('click', function(e){
  var b = e.target.closest('button'); if (!b || b.disabled) return;
  var mins = parseInt(b.dataset.add, 10);
  if (R.mode === 'stopwatch') return;
  R.plannedSec += mins * 60;
  if (R.status === 'running') R.endsAt = R.startMs + R.plannedSec * 1000 + R.pausedMs;
  if (R.status === 'paused') R.endsAt = R.startMs + R.plannedSec * 1000 + R.pausedMs;
  if (R.status === 'running' && R.mode === 'focus') blockNow();
  updateTimeDisplay();
  saveTimerState();
  toast('+' + mins + ' min');
});
document.getElementById('btn-start').addEventListener('click', function(){
  ensureAudio();
  if (R.status === 'running') pauseTimer();
  else startTimer();
});
document.getElementById('btn-stop').addEventListener('click', function(){ stopTimer(true); renderAll(); });
document.getElementById('btn-pip').addEventListener('click', function(){ openPip(false); });
document.getElementById('btn-skip').addEventListener('click', function(){ skip(); renderAll(); });
document.getElementById('btn-seed-import').addEventListener('click', importSeed);
document.getElementById('btn-seed-settings').addEventListener('click', importSeed);

/* ambient */
document.querySelectorAll('.noise-row input').forEach(function(inp){
  inp.addEventListener('input', function(){ setNoise(inp.dataset.noise, parseFloat(inp.value)); });
});
document.getElementById('yt-load').addEventListener('click', function(){
  store.settings.ytUrl = document.getElementById('yt-url').value.trim();
  save(); renderYt();
});

/* tasks */
document.getElementById('task-add-btn').addEventListener('click', function(){
  var title = document.getElementById('task-title').value.trim();
  if (!title) { toast('Give the task a name'); return; }
  var est = Math.max(1, parseInt(document.getElementById('task-est').value, 10) || 1);
  store.tasks.push({ id: uid(), title: title, tagId: document.getElementById('task-tag').value, est: est, doneCount: 0, done: false, created: Date.now() });
  document.getElementById('task-title').value = '';
  save(); renderAll();
});
document.getElementById('task-title').addEventListener('keydown', function(e){ if (e.key === 'Enter') document.getElementById('task-add-btn').click(); });
document.getElementById('task-list').addEventListener('click', function(e){
  var btn = e.target.closest('button');
  var row = e.target.closest('.task-row');
  if (!row) return;
  var id = row.dataset.id;
  var t = store.tasks.find(function(x){ return x.id === id; });
  if (!t) return;
  if (btn && btn.dataset.act === 'inc') { t.doneCount = (t.doneCount || 0) + 1; }
  else if (btn && btn.dataset.act === 'del') { store.tasks = store.tasks.filter(function(x){ return x.id !== id; }); }
  else if (e.target.type === 'checkbox') { t.done = e.target.checked; }
  else return;
  save(); renderAll();
});

/* tag manager */
['btn-manage-tags', 'btn-manage-tags-tasks'].forEach(function(id){
  var b = document.getElementById(id);
  if (b) b.addEventListener('click', openTagManager);
});
document.getElementById('tag-drawer-close').addEventListener('click', closeTagManager);
document.getElementById('tag-drawer-backdrop').addEventListener('click', closeTagManager);
document.addEventListener('keydown', function(e){ if (e.key === 'Escape') { closeTagManager(); closeLogModal(); } });
document.getElementById('tag-add-btn').addEventListener('click', addTag);
document.getElementById('tag-new-name').addEventListener('keydown', function(e){ if (e.key === 'Enter') addTag(); });
document.getElementById('tag-list').addEventListener('change', function(e){
  var row = e.target.closest('.tag-row'); if (!row) return;
  var tag = store.tags.find(function(x){ return x.id === row.dataset.id; }); if (!tag) return;
  var field = e.target.dataset.field;
  if (field === 'name') {
    var name = e.target.value.trim();
    if (!name) { toast('Tag name cannot be empty'); renderTagManager(); return; }
    if (tagNameTaken(name, tag.id)) { toast('A tag with that name already exists'); renderTagManager(); return; }
    tag.name = name;
  } else if (field === 'color') {
    tag.color = e.target.value;
  } else return;
  tag.updated = Date.now();
  save(); renderAll(); renderTagManager();
});
document.getElementById('tag-list').addEventListener('click', function(e){
  var btn = e.target.closest('button[data-act="del"]'); if (!btn) return;
  var row = e.target.closest('.tag-row'); if (!row) return;
  var tag = store.tags.find(function(x){ return x.id === row.dataset.id; }); if (!tag) return;
  if (!confirm('Delete tag "' + tag.name + '"?\n\nTasks and sessions using it will become untagged. The sessions themselves are kept.')) return;
  store.tags = store.tags.filter(function(x){ return x.id !== tag.id; });
  store.sessions.forEach(function(s){ if (s.tagId === tag.id) s.tagId = ''; });
  store.tasks.forEach(function(t){ if (t.tagId === tag.id) { t.tagId = 'none'; t.updated = Date.now(); } });
  save(); renderAll(); renderTagManager();
  toast('Tag "' + tag.name + '" deleted');
});

/* settings */
function bindSet(id, fn){
  document.getElementById(id).addEventListener('change', function(e){ fn(e.target); save(); renderAll(); if (R.status === 'idle') { R.plannedSec = modeSeconds(R.mode); updateTimeDisplay(); } });
}
bindSet('set-focus', function(el){ store.settings.focusMin = clampMin(el, 1, 180); });
bindSet('set-short', function(el){ store.settings.shortMin = clampMin(el, 1, 60); });
bindSet('set-long', function(el){ store.settings.longMin = clampMin(el, 1, 90); });
bindSet('set-langevery', function(el){ store.settings.longEvery = clampMin(el, 2, 12); });
bindSet('set-autobreak', function(el){ store.settings.autoBreak = el.checked; });
bindSet('set-autofocus', function(el){ store.settings.autoFocus = el.checked; });
bindSet('set-rollover', function(el){ store.settings.rolloverHour = clampMin(el, 0, 23); });
bindSet('set-streakmin', function(el){ store.settings.streakMinMin = clampMin(el, 1, 720); });
function clampMin(el, lo, hi){
  var v = parseInt(el.value, 10);
  if (isNaN(v)) v = lo;
  v = Math.min(hi, Math.max(lo, v));
  el.value = v; return v;
}
document.getElementById('set-notify').addEventListener('change', function(e){
  var el = e.target;
  if (el.checked && 'Notification' in window) {
    if (Notification.permission === 'granted') { store.settings.notify = true; save(); }
    else Notification.requestPermission().then(function(p){
      store.settings.notify = (p === 'granted');
      el.checked = store.settings.notify;
      if (p !== 'granted') toast('Notifications blocked by the browser');
      save(); renderSettings();
    });
  } else { store.settings.notify = el.checked; save(); }
});

/* blocker settings */
document.getElementById('set-blocking').addEventListener('change', function(e){
  store.settings.blockingEnabled = e.target.checked;
  if (!e.target.checked) unblockNow();
  else blockNow();
  save(); renderSettings();
});
document.getElementById('block-domains').addEventListener('change', function(e){
  var list = e.target.value.split(/\r?\n/).map(function(s){ return s.trim().toLowerCase(); })
    .filter(function(s){ return /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(s); });
  e.target.value = list.join('\n');
  store.settings.blockDomains = list;
  if (Ext.connected) extSend({ type: 'CONFIG', domains: list });
  save();
  if (R.status === 'running' && R.mode === 'focus' && store.settings.blockingEnabled) blockNow();
});

/* data buttons */
document.getElementById('btn-export-json').addEventListener('click', exportJson);
document.getElementById('btn-export-csv').addEventListener('click', exportCsv);
document.getElementById('btn-import-json').addEventListener('click', function(){ document.getElementById('file-json').click(); });
document.getElementById('file-json').addEventListener('change', function(e){
  var f = e.target.files[0];
  if (!f) return;
  var rd = new FileReader();
  rd.onload = function(){
    try {
      var data = parseSyncBundle(rd.result);
      localStorage.setItem(LS_KEY, JSON.stringify(data));
      store = loadStore();
      renderAll();
      toast('Backup restored');
    } catch (err) { toast('Import failed: ' + err.message); }
  };
  rd.readAsText(f);
  e.target.value = '';
});
document.getElementById('btn-merge-json').addEventListener('click', function(){ document.getElementById('file-merge').click(); });
document.getElementById('file-merge').addEventListener('change', function(e){
  var f = e.target.files[0];
  if (!f) return;
  var rd = new FileReader();
  rd.onload = function(){
    try {
      var other = parseSyncBundle(rd.result);
      var before = store.sessions.length;
      store = mergeStores(store, other);
      save(); renderAll();
      toast('Merged — ' + (store.sessions.length - before) + ' new sessions added');
    } catch (err) { toast('Merge failed: ' + err.message); }
  };
  rd.readAsText(f);
  e.target.value = '';
});
document.getElementById('btn-clear').addEventListener('click', function(e){
  var b = e.target;
  if (b.dataset.armed) {
    localStorage.removeItem(LS_KEY);
    localStorage.removeItem(TIMER_KEY);
    store = defaultStore();
    R.status = 'idle'; R.pausedAt = 0; R.pausedMs = 0; R.tagId = ''; R.taskId = '';
    syncControls();
    delete b.dataset.armed; b.textContent = 'Clear all data';
    renderAll();
    toast('All data cleared');
  } else {
    b.dataset.armed = '1'; b.textContent = 'Really clear everything? Click again';
    setTimeout(function(){ delete b.dataset.armed; b.textContent = 'Clear all data'; }, 3500);
  }
});

/* ================= pop-out mini timer (Document PiP) =================
   Small always-on-top window that keeps running when you switch to another
   tab or another app. The main-window tick (250ms) mirrors into it via syncPip(). */
var Pip = { win: null, els: null };
function pipSupported(){ return 'documentPictureInPicture' in window; }
function syncPip(){
  if (!Pip.win || Pip.win.closed || !Pip.els) return;
  var phase = R.mode === 'short' ? 'Short break' : R.mode === 'long' ? 'Long break' : R.mode === 'focus' ? 'Focus' : 'Stopwatch';
  Pip.els.mode.textContent = phase + (R.status === 'paused' ? ' · paused' : R.status === 'running' ? '' : ' · ready');
  Pip.els.time.textContent = document.getElementById('time-display').textContent;
  Pip.els.toggle.textContent = R.status === 'running' ? 'Pause' : (R.status === 'paused' ? 'Resume' : 'Start');
}
function openPip(fromAuto){
  if (!pipSupported()) { if (!fromAuto) toast('Pop-out mini timer needs Chrome on desktop'); return Promise.resolve(false); }
  if (Pip.win && !Pip.win.closed) { try { Pip.win.focus(); } catch (e) {} return Promise.resolve(true); }
  return window.documentPictureInPicture.requestWindow({ width: 280, height: 190 }).then(function(win){
    Pip.win = win;
    var css = 'body{margin:0;background:#0a0a0f;color:#e6eaf2;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;height:100vh;display:flex}' +
      '.pip{margin:auto;text-align:center}' +
      '.pip-mode{font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:#94a3b8}' +
      '.pip-time{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:46px;font-weight:600;margin:4px 0 12px}' +
      '.pip-row{display:flex;gap:8px;justify-content:center}' +
      '.pip button{font:inherit;font-size:13px;padding:8px 18px;border-radius:6px;border:1px solid #334155;background:#0f0f13;color:#94a3b8;cursor:pointer}' +
      '.pip button:hover{color:#e6eaf2;border-color:#334155;background:#141822}' +
      '#pip-toggle{background:#3ecf8e;border-color:#3ecf8e;color:#000;font-weight:500}' +
      '#pip-toggle:hover{background:#24b47e}' +
      '#pip-stop{background:#1a1018;border-color:#4a1d1d;color:#fb7185}' +
      '#pip-stop:hover{border-color:#f472b6;color:#fff}';
    win.document.head.innerHTML = '<style>' + css + '</style>';
    win.document.body.innerHTML = '<div class="pip"><div class="pip-mode" id="pip-mode">Stopwatch</div><div class="pip-time" id="pip-time">00:00</div><div class="pip-row"><button id="pip-toggle" type="button">Start</button><button id="pip-stop" type="button">Stop</button></div></div>';
    Pip.els = {
      mode: win.document.getElementById('pip-mode'),
      time: win.document.getElementById('pip-time'),
      toggle: win.document.getElementById('pip-toggle'),
      stop: win.document.getElementById('pip-stop')
    };
    Pip.els.toggle.onclick = function(){ if (R.status === 'running') pauseTimer(); else if (R.status === 'paused') resumeTimer(); else startTimer(); syncPip(); };
    Pip.els.stop.onclick = function(){ stopTimer(true); renderAll(); syncPip(); };
    win.addEventListener('pagehide', function(){
      Pip.win = null; Pip.els = null;
      var b = document.getElementById('btn-pip'); if (b) b.classList.remove('on');
    });
    var btn = document.getElementById('btn-pip'); if (btn) btn.classList.add('on');
    syncPip();
    return true;
  }).catch(function(){
    if (!fromAuto) toast('Could not open the pop-out timer here');
    return false;
  });
}
/* Switching away mid-session: try to pop the mini timer out automatically.
   (Chrome may require a click first — the ⧉ Mini button always works.) */
document.addEventListener('visibilitychange', function(){
  if (document.hidden && R.status !== 'idle') openPip(true);
});

/* Self-update check: an installed PWA often resumes from memory without ever
   navigating, so it would never see a deploy. On resume (and every few minutes
   while visible) fetch sw.js with no-store and compare its cache version with
   APP_SW. If the server has a newer build, reload with a cache-busting query. */
var _updBusy = false;
function checkForAppUpdate(){
  if (_updBusy || !navigator.onLine) return;
  _updBusy = true;
  fetch('sw.js?chk=' + Date.now(), { cache: 'no-store' }).then(function(r){
    return r.ok ? r.text() : '';
  }).then(function(t){
    var m = /focusforge-v(\d+)/.exec(t);
    if (!m || +m[1] <= APP_SW) { setTimeout(function(){ _updBusy = false; }, 15000); return; }
    location.replace(location.pathname + '?v=' + Date.now() + location.hash);
  }).catch(function(){ _updBusy = false; });
}
document.addEventListener('visibilitychange', function(){
  if (!document.hidden) setTimeout(checkForAppUpdate, 1200);
});
window.addEventListener('pageshow', function(e){ if (e.persisted) setTimeout(checkForAppUpdate, 800); });
window.addEventListener('online', checkForAppUpdate);
setInterval(function(){ if (!document.hidden) checkForAppUpdate(); }, 5 * 60 * 1000);

/* Manual refresh: drop offline caches + worker, reload with a fresh URL.
   Keeps your sessions (localStorage) intact. */
document.getElementById('btn-force-refresh').addEventListener('click', function(){
  toast('Refreshing app…');
  var jobs = [];
  try {
    if (window.caches) jobs.push(caches.keys().then(function(ks){
      return Promise.all(ks.map(function(k){ return caches.delete(k); }));
    }));
  } catch (e) {}
  try {
    if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
      jobs.push(navigator.serviceWorker.getRegistrations().then(function(rs){
        return Promise.all(rs.map(function(r){ return r.unregister(); }));
      }));
    }
  } catch (e) {}
  Promise.all(jobs).catch(function(){}).then(function(){
    location.replace(location.pathname + '?v=' + Date.now());
  });
});

/* init — restore an in-progress timer (survives reload / closing the app);
   otherwise Stopwatch is the default mode every time the app opens */
var _timerRestored = restoreTimerState();
if (!_timerRestored) {
  setMode('stopwatch');
} else {
  document.querySelectorAll('#mode-row .mode').forEach(function(b){ b.classList.toggle('active', b.dataset.mode === R.mode); });
  var _ring = document.getElementById('ring-progress');
  if (_ring) _ring.setAttribute('class', 'ring-progress ' + modeColor());
}
confettiInit();
renderAll();
if (_timerRestored) {
  var _tsel = document.getElementById('tag-select'), _tksel = document.getElementById('task-select');
  function _hasOpt(sel, val){
    return !!(sel && val && val !== 'none' && Array.prototype.some.call(sel.options, function(o){ return o.value === val; }));
  }
  if (_hasOpt(_tsel, R.tagId)) _tsel.value = R.tagId;
  if (_hasOpt(_tksel, R.taskId)) _tksel.value = R.taskId;
  if (R.status === 'running' && R.mode === 'focus') blockNow();
  updateShieldPill();
  var _tm = R.mode === 'stopwatch'
    ? 'Stopwatch is still running — press Stop to log it'
    : 'Timer restored — still ' + (R.status === 'running' ? 'running' : 'paused');
  setTimeout(function(){ toast(_tm); }, 500);
}
syncControls();
renderYt();
if (store._autoImported) {
  delete store._autoImported;
  setTimeout(function(){ toast('Imported your StudyFoc.us history — ' + store.sessions.length + ' sessions'); }, 300);
} else if (store._seedAdded) {
  var seedAddedN = store._seedAdded;
  delete store._seedAdded;
  setTimeout(function(){ toast('Added ' + seedAddedN + ' new session' + (seedAddedN > 1 ? 's' : '') + ' from your bundled history'); }, 300);
}
