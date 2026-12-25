/* FocusForge Blocker — content script bridge (runs only on FocusForge pages) */
'use strict';

// announce presence so the app knows the extension is installed
try {
  window.postMessage({ ffPage: true, type: 'HELLO', resp: { connected: true } }, '*');
} catch (e) {}

// relay app -> extension
window.addEventListener('message', (e) => {
  if (e.source !== window) return;
  const data = e.data;
  if (!data || !data.ffExt || typeof data.ffExt !== 'object') return;
  let settled = false;
  try {
    chrome.runtime.sendMessage(data.ffExt, (resp) => {
      if (settled) return;
      settled = true;
      let payload = null;
      try { payload = chrome.runtime.lastError ? { ok: false, err: chrome.runtime.lastError.message } : (resp || { ok: false }); }
      catch (_) { payload = { ok: false }; }
      window.postMessage({ ffPage: true, type: data.ffExt.type, resp: payload }, '*');
    });
  } catch (err) {
    window.postMessage({ ffPage: true, type: data.ffExt.type, resp: { ok: false, err: String(err) } }, '*');
  }
  // safety: if no reply within 3s, report timeout
  setTimeout(() => {
    if (!settled) {
      settled = true;
      window.postMessage({ ffPage: true, type: data.ffExt.type, resp: { ok: false, err: 'timeout' } }, '*');
    }
  }, 3000);
});
