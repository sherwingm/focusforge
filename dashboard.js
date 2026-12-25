/* FocusForge — analytics engine + dashboard rendering (all local, all free) */
'use strict';

function pad2(n){ return String(n).padStart(2, '0'); }
function escapeHtml(s){
  return String(s == null ? '' : s)
    .replace(/&/g, '&' + 'amp;')
    .replace(/</g, '&' + 'lt;')
    .replace(/>/g, '&' + 'gt;')
    .replace(/"/g, '&' + 'quot;')
    .replace(/'/g, '&' + '#39;');
}
function hm(sec){
  sec = Math.round(sec || 0);
  var h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60);
  if (h) return h + 'h ' + pad2(m) + 'm';
  return m + 'm';
}
function dayKey(ts, rolloverHour){
  var d = new Date(ts - rolloverHour * 3600000);
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}

/* ---------- stats ---------- */
function computeStats(store){
  var st = store.settings, rh = st.rolloverHour;
  var sessions = store.sessions || [];
  var tagsById = {};
  (store.tags || []).forEach(function(t){ tagsById[t.id] = t; });

  var days = {}, tagSec = {}, tagN = {}, tagColor = {};
  var hours = new Array(24).fill(0);
  var total = 0, doneCount = 0;

  sessions.forEach(function(s){
    var dur = s.dur || 0;
    total += dur;
    if (s.done) doneCount++;
    var k = dayKey(s.st, rh);
    var d = days[k] || (days[k] = { sec: 0, n: 0, tags: {}, abandoned: 0 });
    d.sec += dur; d.n++;
    if (!s.done && dur === 0) d.abandoned++;
    var nm = 'untagged';
    if (s.tagId && tagsById[s.tagId]) {
      nm = tagsById[s.tagId].name;
      tagColor[nm] = tagsById[s.tagId].color;
    }
    d.tags[nm] = (d.tags[nm] || 0) + 1;
    tagSec[nm] = (tagSec[nm] || 0) + dur;
    tagN[nm] = (tagN[nm] || 0) + 1;
    hours[new Date(s.st).getHours()] += dur;
  });

  var now = Date.now();
  var todayKey = dayKey(now, rh);
  var yestKey = dayKey(now - 24 * 3600000, rh);
  var weekSec = 0;
  for (var i = 0; i < 7; i++) {
    var wk = dayKey(now - i * 86400000, rh);
    if (days[wk]) weekSec += days[wk].sec;
  }

  // streaks over qualifying days
  var minSec = (st.streakMinMin || 15) * 60;
  var keys = Object.keys(days).filter(function(k){ return days[k].sec >= minSec; }).sort();
  var runs = [], cur = 0, prev = null;
  keys.forEach(function(k){
    if (prev === null || dayDiff(prev, k) === 1) cur++;
    else { runs.push(cur); cur = 1; }
    prev = k;
  });
  if (cur) runs.push(cur);
  var best = runs.length ? Math.max.apply(null, runs) : 0;
  var current = 0;
  if (keys.length) {
    var last = keys[keys.length - 1];
    if (last === todayKey || last === yestKey) current = cur;
  }

  var xp = Math.round(total / 60);
  var level = Math.floor(Math.sqrt(xp) / 3.5);
  var nextXp = Math.pow(Math.ceil((level + 1) * 3.5 * 100) / 100, 2);
  nextXp = Math.round(Math.pow((level + 1) * 3.5, 2));

  var thisMonth = todayKey.slice(0, 7), lastMonth = yestKey.slice(0, 7);
  var monthSec = {}, monthN = {};
  Object.keys(days).forEach(function(k){
    var m = k.slice(0, 7);
    monthSec[m] = (monthSec[m] || 0) + days[k].sec;
    monthN[m] = (monthN[m] || 0) + days[k].n;
  });
  var bestDay = null, bestDaySec = 0;
  Object.keys(days).forEach(function(k){
    if (days[k].sec > bestDaySec) { bestDaySec = days[k].sec; bestDay = k; }
  });

  return {
    days: days, hours: hours, tagSec: tagSec, tagN: tagN, tagColor: tagColor,
    total: total, doneCount: doneCount, n: sessions.length,
    todaySec: days[todayKey] ? days[todayKey].sec : 0,
    todayN: days[todayKey] ? days[todayKey].n : 0,
    yestSec: days[yestKey] ? days[yestKey].sec : 0,
    yestN: days[yestKey] ? days[yestKey].n : 0,
    weekSec: weekSec, current: current, best: best,
    xp: xp, level: level, nextXp: nextXp, coins: doneCount,
    todayKey: todayKey, monthSec: monthSec, monthN: monthN,
    thisMonth: thisMonth, lastMonth: lastMonth,
    bestDay: bestDay, bestDaySec: bestDaySec
  };
}
function dayDiff(a, b){
  var da = new Date(a + 'T12:00:00'), db = new Date(b + 'T12:00:00');
  return Math.round((db - da) / 86400000);
}

/* ---------- dashboard ---------- */
function renderDashboard(store){
  var root = document.getElementById('dashboard-root');
  if (!root) return;
  var s = computeStats(store);

  if (!s.n) {
    root.innerHTML =
      '<div class="block empty" style="padding:60px 20px">' +
      '<div style="font-size:15px;color:var(--muted)">No sessions yet.</div>' +
      '<div style="font-size:12.5px;color:var(--faint);margin-top:6px">Run a focus session, or import your history from Settings.</div>' +
      (window.FOCUSFORGE_SEED ? '<button class="primary" style="margin-top:18px" onclick="importSeed()">Import StudyFoc history</button>' : '') +
      '</div>';
    return;
  }

  var dToday = s.todaySec - s.yestSec;
  var html = '';

  /* KPI row */
  html += '<div class="kpi-grid">';
  html += kpi('Today', '⏱', hm(s.todaySec), s.yestSec
    ? '<span style="color:' + (dToday >= 0 ? 'var(--ok)' : 'var(--danger)') + '">' + (dToday >= 0 ? '+' : '−') + hm(Math.abs(dToday)) + '</span> vs yesterday'
    : 'yesterday: —');
  html += kpi('Last 7 days', '📅', hm(s.weekSec), s.n + ' sessions all-time');
  html += kpi('Current streak', '🔥', s.current + ' day' + (s.current === 1 ? '' : 's'), 'best: ' + s.best, 'warm');
  html += kpi('Total focus', 'Σ', hm(s.total), s.doneCount + ' completed · ' + s.n + ' sessions');
  html += kpi('Level', '⚡', s.level, s.xp + ' XP · ' + s.coins + ' coins');
  html += '</div>';
  var mDelta = (s.monthSec[s.thisMonth] || 0) - (s.monthSec[s.lastMonth] || 0);
  html += '<div class="kpi-grid" style="grid-template-columns:repeat(3,1fr)">' +
    kpi('This month', '▦', hm(s.monthSec[s.thisMonth] || 0),
        (s.monthSec[s.lastMonth] ? '<span style="color:' + (mDelta >= 0 ? 'var(--ok)' : 'var(--danger)') + '">' + (mDelta >= 0 ? '+' : '−') + hm(Math.abs(mDelta)) + '</span> vs last month' : 'first month')) +
    kpi('Best day', '★', s.bestDay ? hm(s.bestDaySec) : '—', s.bestDay || 'no data') +
    kpi('XP to level ' + (s.level + 1), '▲', Math.max(0, s.nextXp - s.xp),
        '<div class="xpbar"><i style="width:' + Math.min(100, Math.round(s.xp / s.nextXp * 100)) + '%"></i></div>') +
    '</div>';

  /* heatmap + bars row */
  html += '<div class="dash-grid">';
  html += '<div class="block">' +
    '<div class="block-head"><h3>Focus heatmap</h3><span class="sub">last 12 months</span></div>' +
    heatmapHtml(store, s) + '</div>';
  html += '<div class="block">' +
    '<div class="block-head"><h3>By subject</h3><span class="sub">all time</span></div>' +
    donutHtml(s) + '</div>';
  html += '</div>';

  html += '<div class="dash-grid">';
  html += '<div class="block">' +
    '<div class="block-head"><h3>Last 30 days</h3><span class="sub">daily focus time</span></div>' +
    bars30Html(store, s) + '</div>';
  html += '<div class="block">' +
    '<div class="block-head"><h3>Focus by hour</h3><span class="sub">when you study</span></div>' +
    hoursHtml(s) + '</div>';
  html += '</div>';

  /* history */
  html += historyHtml(store, s);

  root.innerHTML = html;
  bindHistorySelect(store);
}

function kpi(lbl, ico, val, sub, cls){
  return '<div class="kpi' + (cls ? ' ' + cls : '') + '">' +
    '<div class="lbl"><span class="ico">' + ico + '</span>' + lbl + '</div>' +
    '<div class="val">' + val + '</div>' +
    '<div class="sub">' + sub + '</div></div>';
}

function heatmapHtml(store, s){
  var rh = store.settings.rolloverHour;
  var today = new Date();
  var daysBack = 370;
  var start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - daysBack);
  var shift = (start.getDay() + 6) % 7; // back to Monday
  start = new Date(start.getFullYear(), start.getMonth(), start.getDate() - shift);

  var cols = [], d = new Date(start), yearSec = 0;
  var nowEnd = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  while (d < nowEnd) {
    var colDays = [], has = false;
    for (var i = 0; i < 7; i++) {
      var dd = new Date(d);
      var k = dayKey(dd.getTime(), rh);
      var info = s.days[k];
      var min = info ? info.sec / 60 : 0;
      if (dd <= today) yearSec += info ? info.sec : 0;
      var cls = min <= 0 ? '' : (min < 30 ? 'hm-c1' : (min < 60 ? 'hm-c2' : (min < 120 ? 'hm-c3' : 'hm-c4')));
      var tip = dd.toDateString().slice(4) + (info ? ' — ' + hm(info.sec) + ' · ' + info.n + ' session' + (info.n > 1 ? 's' : '') : ' — no focus');
      if (dd <= today) {
        colDays.push('<div class="hm-cell ' + cls + '" data-tip="' + escapeHtml(tip) + '"></div>');
        has = true;
      }
      d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
    }
    if (has) {
      cols.push('<div class="hm-col">' + colDays.join('') + '</div>');
    }
  }
  // month labels: show the month on its first full column
  var MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  var monthsRow = '<div class="hm-months">';
  var lastM = -1;
  for (var c = 0; c < cols.length; c++) {
    var dd2 = new Date(start.getFullYear(), start.getMonth(), start.getDate() + c * 7);
    var show = (lastM !== -1 && dd2.getMonth() !== lastM);
    monthsRow += '<span style="flex:1;min-width:14px">' + (show ? MONTHS[dd2.getMonth()] : '') + '</span>';
    lastM = dd2.getMonth();
  }
  monthsRow += '</div>';

  return '<div class="hm-wrap">' +
    '<div style="padding-left:30px">' + monthsRow + '</div>' +
    '<div style="display:flex">' +
      '<div class="hm-days" style="width:30px"><span>Mon</span><span></span><span>Wed</span><span></span><span>Fri</span><span></span><span></span></div>' +
      '<div class="hm">' + cols.join('') + '</div></div>' +
    '<div class="hm-legend">less <div class="hm-cell"></div><div class="hm-cell hm-c1"></div><div class="hm-cell hm-c2"></div><div class="hm-cell hm-c3"></div><div class="hm-cell hm-c4"></div> more' +
    '<span style="margin-left:auto">' + hm(yearSec) + ' in view</span></div>' +
    '</div>';
}

function donutHtml(s){
  var names = Object.keys(s.tagSec).sort(function(a, b){ return s.tagSec[b] - s.tagSec[a]; });
  var total = s.total || 1;
  var stops = [], acc = 0;
  names.forEach(function(n){
    var pct = s.tagSec[n] / total * 100;
    stops.push((s.tagColor[n] || '#8b94a7') + ' ' + acc.toFixed(2) + '% ' + (acc + pct).toFixed(2) + '%');
    acc += pct;
  });
  var donut = names.length
    ? 'background:conic-gradient(' + stops.join(',') + ')'
    : 'background:var(--card2)';
  var rows = names.map(function(n){
    return '<div class="legend-row" data-tip="' + escapeHtml(n) + ' · ' + s.tagN[n] + ' session' + (s.tagN[n] > 1 ? 's' : '') + '">' +
      '<span class="dot" style="background:' + (s.tagColor[n] || '#8b94a7') + '"></span>' +
      '<span class="nm">' + escapeHtml(n) + '</span>' +
      '<span class="n">' + s.tagN[n] + '</span>' +
      '<span class="t">' + hm(s.tagSec[n]) + '</span></div>';
  }).join('');
  return '<div class="donut-row">' +
    '<div class="donut" style="' + donut + '"><div class="donut-center"><b>' + hm(s.total) + '</b><span>total</span></div></div>' +
    '<div class="legend">' + (rows || '<div class="empty">No tags</div>') + '</div>' +
    '</div>';
}

function bars30Html(store, s){
  var rh = store.settings.rolloverHour;
  var today = new Date();
  var max = 1, bars = [], labels = [];
  var cells = [];
  for (var i = 29; i >= 0; i--) {
    var d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    var k = dayKey(d.getTime() + 12 * 3600000, rh);
    var info = s.days[k];
    var sec = info ? info.sec : 0;
    max = Math.max(max, sec);
    cells.push({ d: d, sec: sec, n: info ? info.n : 0, today: i === 0 });
  }
  cells.forEach(function(c, idx){
    var h = Math.max(2, Math.round(c.sec / max * 100));
    var tip = c.d.toDateString().slice(4) + ' — ' + hm(c.sec) + (c.n ? ' · ' + c.n + ' session' + (c.n > 1 ? 's' : '') : ' · none');
    bars.push('<div class="bar' + (c.today ? ' today' : '') + (c.sec ? '' : ' zero') + '" data-tip="' + escapeHtml(tip) + '"><i style="height:' + h + '%"></i></div>');
    labels.push('<span>' + (idx % 5 === 0 ? c.d.getDate() : '') + '</span>');
  });
  return '<div class="bars">' + bars.join('') + '</div><div class="bar-labels">' + labels.join('') + '</div>';
}

function hoursHtml(s){
  var max = 1;
  s.hours.forEach(function(h){ max = Math.max(max, h); });
  var peak = s.hours.indexOf(Math.max.apply(null, s.hours));
  var bars = [], labels = [];
  for (var i = 0; i < 24; i++) {
    var h = Math.max(2, Math.round(s.hours[i] / max * 100));
    bars.push('<div class="bar' + (i === peak && s.hours[peak] > 0 ? ' peak' : '') + '" data-tip="' + pad2(i) + ':00 — ' + hm(s.hours[i]) + '"><i style="height:' + h + '%"></i></div>');
    labels.push('<span>' + (i % 6 === 0 ? pad2(i) : '') + '</span>');
  }
  return '<div class="hours">' + bars.join('') + '</div><div class="hour-labels">' + labels.join('') + '</div>';
}

function historyHtml(store, s){
  var rh = store.settings.rolloverHour;
  var tagsById = {};
  store.tags.forEach(function(t){ tagsById[t.id] = t; });
  var months = {};
  store.sessions.forEach(function(x){
    var k = dayKey(x.st, rh);
    var m = k.slice(0, 7);
    months[m] = true;
  });
  var mlist = Object.keys(months).sort().reverse();
  var opts = mlist.map(function(m){
    var d = new Date(m + '-15T12:00:00');
    return '<option value="' + m + '">' + ['January','February','March','April','May','June','July','August','September','October','November','December'][d.getMonth()] + ' ' + d.getFullYear() + '</option>';
  }).join('');
  return '<div class="block">' +
    '<div class="block-head"><h3>Day-by-day</h3>' +
    '<select class="monthsel" id="hist-month">' + opts + '</select></div>' +
    '<div id="hist-body"></div></div>';
}

function renderHistoryBody(store, month){
  var s = computeStats(store);
  var rh = store.settings.rolloverHour;
  var tagsById = {};
  store.tags.forEach(function(t){ tagsById[t.id] = t; });
  var keys = Object.keys(s.days).filter(function(k){ return k.slice(0, 7) === month; }).sort().reverse();
  if (!keys.length) return '<div class="empty">No sessions this month.</div>';
  var rows = keys.map(function(k){
    var d = s.days[k];
    var chips = Object.keys(d.tags).map(function(n){
      var color = s.tagColor[n] || '#8b94a7';
      return '<span class="tagchip" style="background:' + color + '22;color:' + color + ';border:1px solid ' + color + '44">' + escapeHtml(n) + (d.tags[n] > 1 ? ' ×' + d.tags[n] : '') + '</span>';
    }).join('');
    var badge = d.abandoned ? ' <span class="badge abandoned">' + d.abandoned + ' abandoned</span>' : '';
    return '<tr><td>' + k.slice(8) + '</td><td class="num">' + d.n + badge + '</td><td class="num">' + hm(d.sec) + '</td><td style="white-space:nowrap">' + chips + '</td></tr>';
  }).join('');
  return '<table><thead><tr><th>Day</th><th class="num">Sessions</th><th class="num">Focus</th><th>Tags</th></tr></thead><tbody>' + rows + '</tbody></table>';
}
function bindHistorySelect(store){
  var sel = document.getElementById('hist-month');
  if (!sel) return;
  sel.addEventListener('change', function(){
    document.getElementById('hist-body').innerHTML = renderHistoryBody(store, sel.value);
  });
  document.getElementById('hist-body').innerHTML = renderHistoryBody(store, sel.value);
}

/* tooltips (event delegation) */
document.addEventListener('mousemove', function(e){
  var t = e.target.closest ? e.target.closest('[data-tip]') : null;
  var tip = document.getElementById('tooltip');
  if (t) {
    tip.innerHTML = t.getAttribute('data-tip').replace(' — ', '<br>').replace(' — ', '<br>');
    tip.style.opacity = '1';
    var x = Math.min(e.clientX + 14, window.innerWidth - tip.offsetWidth - 8);
    tip.style.left = x + 'px';
    tip.style.top = Math.max(8, e.clientY - tip.offsetHeight - 10) + 'px';
  } else tip.style.opacity = '0';
});
