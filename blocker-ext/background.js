/* FocusForge Blocker — background service worker */
'use strict';

const RULE_ID = 9101;
const DEFAULT_DOMAINS = [
  'youtube.com', 'instagram.com', 'reddit.com', 'twitter.com', 'x.com',
  'facebook.com', 'netflix.com', 'tiktok.com', 'twitch.tv', '9gag.com',
  'snapchat.com', 'pinterest.com', 'quora.com', 'news.ycombinator.com'
];

const state = {
  blocking: false,
  endsAt: 0,
  domains: []
};

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get('domains', (res) => {
    if (!res.domains) chrome.storage.local.set({ domains: DEFAULT_DOMAINS });
  });
});

function setBadge(text, color) {
  chrome.action.setBadgeText({ text: text || '' });
  if (color) chrome.action.setBadgeBackgroundColor({ color });
}

async function clearBlocking() {
  state.blocking = false;
  state.endsAt = 0;
  await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: [RULE_ID] });
  chrome.alarms.clear('ff-unblock');
  chrome.alarms.clear('ff-badge');
  setBadge('');
  await chrome.storage.local.set({ blocking: false, endsAt: 0 });
}

async function applyBlocking(endsAt, domains) {
  const list = (domains && domains.length ? domains : state.domains).filter(Boolean);
  if (!list.length) return { ok: false, err: 'empty blocklist' };
  state.blocking = true;
  state.endsAt = endsAt;
  state.domains = list;
  const blockedUrl = chrome.runtime.getURL('blocked.html') + '?until=' + endsAt;
  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: [RULE_ID],
    addRules: [{
      id: RULE_ID,
      priority: 1,
      condition: { requestDomains: list, resourceTypes: ['main_frame'] },
      action: { type: 'redirect', redirect: { url: blockedUrl } }
    }]
  });
  // failsafe: unblock even if the app dies or the tab is closed
  chrome.alarms.create('ff-unblock', { when: endsAt + 3000 });
  chrome.alarms.create('ff-badge', { periodInMinutes: 1 });
  await updateBadge();
  await chrome.storage.local.set({ blocking: true, endsAt: endsAt, domains: list });
  return { ok: true, endsAt: endsAt, n: list.length };
}

async function updateBadge() {
  if (!state.blocking) { setBadge(''); return; }
  const min = Math.max(0, Math.ceil((state.endsAt - Date.now()) / 60000));
  setBadge(String(min), '#f59e0b');
}

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === 'ff-unblock') await clearBlocking();
  if (alarm.name === 'ff-badge') await updateBadge();
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    try {
      if (msg.type === 'HELLO' || msg.type === 'STATUS') {
        const stored = await chrome.storage.local.get(['blocking', 'endsAt', 'domains']);
        if (stored.domains) state.domains = stored.domains;
        if (stored.blocking && stored.endsAt && stored.endsAt > Date.now()) {
          state.blocking = true; state.endsAt = stored.endsAt;
        } else if (stored.blocking) {
          await clearBlocking();
        }
        sendResponse({
          connected: true, blocking: state.blocking,
          endsAt: state.endsAt, domains: state.domains
        });
        return;
      }
      if (msg.type === 'CONFIG') {
        state.domains = (msg.domains || []).filter(Boolean);
        await chrome.storage.local.set({ domains: state.domains });
        if (state.blocking) await applyBlocking(state.endsAt, state.domains);
        sendResponse({ connected: true, ok: true });
        return;
      }
      if (msg.type === 'BLOCK_START') {
        if (!msg.endsAt || msg.endsAt <= Date.now()) { sendResponse({ ok: false }); return; }
        const res = await applyBlocking(msg.endsAt, msg.domains);
        sendResponse(res);
        return;
      }
      if (msg.type === 'BLOCK_END') {
        await clearBlocking();
        sendResponse({ ok: true, blocking: false });
        return;
      }
      sendResponse({ ok: false, err: 'unknown type' });
    } catch (e) {
      sendResponse({ ok: false, err: String(e && e.message || e) });
    }
  })();
  return true; // async response
});

// restore state on service worker wake
chrome.storage.local.get(['blocking', 'endsAt', 'domains'], (res) => {
  if (res.domains) state.domains = res.domains;
  if (res.blocking && res.endsAt) {
    if (res.endsAt > Date.now()) { state.blocking = true; state.endsAt = res.endsAt; updateBadge(); }
    else clearBlocking();
  }
});
