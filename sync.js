/* FocusForge merge engine — local-first, conflict-free, deterministic.
   Merges two stores without ever losing rows. Used for phone <-> PC sync via
   exported JSON files, Syncthing, Google Drive, or any file-sharing app. */
'use strict';

function mergeStores(a, b){
  var out = defaultStore();
  out.settings = Object.assign({}, a.settings, b.settings);
  out.cycle = Math.max(a.cycle || 0, b.cycle || 0);

  function byId(list, keyFn){
    var m = {};
    (list || []).forEach(function(x){
      var k = keyFn(x);
      var prev = m[k];
      if (!prev || (x.updated || 0) >= (prev.updated || 0)) m[k] = x;
    });
    return m;
  }
  function fp(s){
    return s.fp || hash(s.st + '|' + s.en + '|' + s.dur + '|' + (s.tagId || '') + '|' + (s.type || ''));
  }
  var tags = byId((a.tags || []).concat(b.tags || []), function(t){ return t.id || t.name; });
  var tasks = byId((a.tasks || []).concat(b.tasks || []), function(t){ return t.id; });
  var sess = byId((a.sessions || []).concat(b.sessions || []), fp);

  out.tags = Object.keys(tags).map(function(k){ return tags[k]; });
  out.tasks = Object.keys(tasks).map(function(k){ return tasks[k]; });
  out.sessions = Object.keys(sess).map(function(k){ return sess[k]; })
    .sort(function(x, y){ return x.st - y.st; });
  return out;
}

function exportSyncBundle(){
  return JSON.stringify({
    v: 1, kind: 'focusforge-sync',
    deviceId: getDeviceId(),
    exportedAt: new Date().toISOString(),
    store: store
  }, null, 2);
}
function parseSyncBundle(text){
  var data = JSON.parse(text);
  if (data && data.v === 1 && data.store && data.store.v === 1) return data.store;
  if (data && data.v === 1 && data.sessions) return data; // plain FocusForge backup
  throw new Error('Not a FocusForge backup or sync bundle');
}
function getDeviceId(){
  var id = localStorage.getItem('focusforge_device');
  if (!id) { id = 'dev_' + uid(); localStorage.setItem('focusforge_device', id); }
  return id;
}
