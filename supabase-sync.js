/* FocusForge Supabase sync — free-tier, conflict-free, RLS-protected by a private Sync Code.
   Runs on top of local-first storage: the app always works offline, and merges on reconnect. */
'use strict';

(function(){
  var cfg = window.FF_SUPABASE || {};
  var URL_ = (cfg.url || '').replace(/\/+$/, '');
  var KEY = cfg.anonKey || '';
  var Ready = !!(URL_ && KEY);
  var DefaultCode = cfg.defaultSyncCode || '';
  // Zero-setup: when no code is stored yet, use the built-in shared code so
  // every device syncs on its own — no links or codes to paste.
  var Code = localStorage.getItem('focusforge_sync_code') || DefaultCode;
  if (Code) { try { localStorage.setItem('focusforge_sync_code', Code); } catch (e) {} }
  var Status = 'off';
  var Busy = false, Timer = null, LastAt = 0;
  var POLL_MS = 30000;

  function randCode(){
    var abc = 'abcdefghjkmnpqrstuvwxyz23456789', out = '';
    var arr = new Uint8Array(24);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(arr);
    else for (var i = 0; i < arr.length; i++) arr[i] = Math.floor(Math.random() * 256);
    for (var j = 0; j < arr.length; j++) out += abc[arr[j] % abc.length];
    return out;
  }
  function cfgEl(id){ return document.getElementById(id); }

  function api(path, method, body){
    var headers = {
      'apikey': KEY,
      'Authorization': 'Bearer ' + KEY,
      'Content-Type': 'application/json',
      'x-ff-code': Code
    };
    if (method === 'POST') headers['Prefer'] = 'resolution=merge-duplicates';
    return fetch(URL_ + '/rest/v1/' + path, {
      method: method,
      headers: headers,
      body: body ? JSON.stringify(body) : undefined
    }).then(function(r){
      if (!r.ok) return r.text().then(function(t){ throw new Error(r.status + ' ' + t.slice(0, 160)); });
      if (r.status === 204) return null;
      // PostgREST returns 201 with an empty body unless return=representation is asked for.
      return r.text().then(function(t){
        if (!t) return null;
        try { return JSON.parse(t); } catch (e) { return null; }
      });
    });
  }

  function setStatus(s, msg){
    Status = s;
    var el = cfgEl('sync-status');
    if (el) {
      var label = { off:'not configured', idle:'offline', ok:'synced', busy:'syncing…', err:'error', new:'code generated' }[s] || s;
      var color = s === 'ok' ? '#34d399' : (s === 'err' ? '#f87171' : (s === 'busy' ? '#f0c68a' : '#8b94a7'));
      el.innerHTML = '<b style="color:' + color + '">' + label + '</b>' + (msg ? ' · ' + msg : '');
    }
  }

  function syncOnce(force){
    if (!Ready || !Code || Busy) return Promise.resolve();
    if (!force && Date.now() - LastAt < 5000) return Promise.resolve();
    Busy = true; setStatus('busy');
    return api('ff_sync?id=eq.' + encodeURIComponent(Code) + '&select=data,updated_at', 'GET')
      .then(function(rows){
        var remote = rows && rows[0] ? rows[0].data : null;
        var remoteAt = rows && rows[0] ? Date.parse(rows[0].updated_at) : 0;
        var localAt = parseInt(localStorage.getItem('focusforge_sync_local_at') || '0', 10);
        var merged = remote ? mergeStores(store, remote) : store;

        if (remote && (merged.sessions.length > store.sessions.length ||
            merged.tasks.length > store.tasks.length ||
            merged.tags.length > store.tags.length)) {
          store = merged;
          save();
          renderAll();
          toast('Synced new sessions from another device');
        }
        // push local state if we have newer local changes or no remote row yet
        if (!remote || localAt > remoteAt || merged.sessions.length > 0 && remote.sessions.length !== merged.sessions.length) {
          return api('ff_sync', 'POST', {
            id: Code, data: store, updated_at: new Date().toISOString()
          }).then(function(){
            localStorage.setItem('focusforge_sync_local_at', String(Date.now()));
            LastAt = Date.now();
            setStatus('ok', new Date().toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'}));
          });
        }
        localStorage.setItem('focusforge_sync_local_at', String(Math.max(localAt, remoteAt)));
        LastAt = Date.now();
        setStatus('ok', new Date().toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'}));
      })
      .catch(function(e){
        if (String(e.message).indexOf('404') >= 0 || String(e.message).indexOf('PGRST') >= 0) {
          setStatus('err', 'run supabase-setup.sql in your project');
        } else {
          setStatus('err', String(e.message).slice(0, 80));
        }
      })
      .then(function(){ Busy = false; });
  }

  function markLocalChange(){
    localStorage.setItem('focusforge_sync_local_at', String(Date.now()));
    if (Ready && Code) syncOnce(true);
  }

  // hook into existing save() so every local change is flagged for push
  var origSave = window.save;
  if (origSave) {
    window.save = function(){
      var r = origSave.apply(this, arguments);
      markLocalChange();
      return r;
    };
  }

  function initUI(){
    var card = cfgEl('sync-card');
    if (!card) return;
    card.hidden = false;
    var codeEl = cfgEl('sync-code');
    var linkEl = cfgEl('sync-link');
    var newBtn = cfgEl('sync-new');
    var copyBtn = cfgEl('sync-copy');
    var nowBtn = cfgEl('sync-now');
    var joinBtn = cfgEl('sync-join');
    var joinInput = cfgEl('sync-join-input');

    function renderCode(){
      if (codeEl) codeEl.textContent = Code || '—';
      if (linkEl) {
        var base = location.href.split('#')[0];
        linkEl.value = Code ? (base.split('?')[0] + '?sync=' + Code) : '';
      }
    }
    renderCode();
    setStatus(Ready ? (Code ? 'idle' : 'new') : 'off');

    if (newBtn) newBtn.onclick = function(){
      Code = randCode();
      localStorage.setItem('focusforge_sync_code', Code);
      localStorage.setItem('focusforge_sync_local_at', String(Date.now()));
      renderCode();
      api('ff_sync', 'POST', { id: Code, data: store, updated_at: new Date().toISOString() })
        .then(function(){ setStatus('ok'); toast('Sync code created — enter it on your other device'); })
        .catch(function(e){ setStatus('err', String(e.message).slice(0, 80)); });
    };
    if (copyBtn) copyBtn.onclick = function(){
      if (!Code) return;
      try { navigator.clipboard.writeText(Code); toast('Sync code copied'); }
      catch (e) { toast('Copy the code shown above'); }
    };
    if (nowBtn) nowBtn.onclick = function(){ if (!Code) { toast('Create a sync code first'); return; } syncOnce(true); };
    if (joinBtn) joinBtn.onclick = function(){
      var c = (joinInput.value || '').trim().toLowerCase();
      if (!/^[a-z2-9]{16,32}$/.test(c)) { toast('Enter a valid sync code'); return; }
      Code = c;
      localStorage.setItem('focusforge_sync_code', Code);
      localStorage.setItem('focusforge_sync_local_at', '0');
      renderCode();
      syncOnce(true).then(function(){ toast('Linked to that sync code'); });
    };

    // support ?sync=<code> link from another device
    var q = new URLSearchParams(location.search).get('sync');
    if (q && /^[a-z2-9]{16,32}$/.test(q) && q !== Code) {
      Code = q;
      localStorage.setItem('focusforge_sync_code', Code);
      localStorage.setItem('focusforge_sync_local_at', '0');
      renderCode();
      syncOnce(true);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initUI);
  else initUI();

  if (Ready && Code) {
    syncOnce(true);
    Timer = setInterval(function(){ syncOnce(false); }, POLL_MS);
    window.addEventListener('focus', function(){ syncOnce(false); });
    document.addEventListener('visibilitychange', function(){ if (!document.hidden) syncOnce(false); });
    window.addEventListener('beforeunload', function(){ markLocalChange(); });
  }
})();
