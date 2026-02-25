// content_script.js — Speedy-Sheets
// Injected into the dashboard by the browser (see manifest.json).
// Two jobs:
//   1. Signal to the dashboard JS that the extension is installed.
//   2. Keep chrome.storage.local in sync with the dashboard's auth token
//      so background.js can authenticate API calls without touching the page.

// ── 1. Signal extension presence ─────────────────────────────────────────────
// The dashboard should check `window.__SPEEDYSHEETS_EXT_READY === true`
// to know the extension is available before calling chrome.runtime.sendMessage.
window.__SPEEDYSHEETS_EXT_READY = true;

// ── 2. Record which server this tab is running on ────────────────────────────
// background.js reads this so it always POSTs to the right host
// (localhost in dev, production URL in prod).
const serverUrl = window.location.origin + '/api';
chrome.storage.local.set({ serverUrl });

// ── 3. Sync auth token from localStorage → chrome.storage.local ──────────────
// The dashboard stores the JWT as `token` in localStorage after login.
// We mirror it to extension storage so background.js never has to touch the DOM.

function syncToken() {
  const token = localStorage.getItem('token');
  if (token) {
    chrome.storage.local.set({ apiToken: token });
  } else {
    // Clear stale token if the user has logged out
    chrome.storage.local.remove('apiToken');
  }
}

// Sync immediately on page load (covers hard refreshes and direct navigation)
syncToken();

// Re-sync whenever localStorage changes — covers in-page login/logout actions
// (storage events only fire in OTHER tabs for the same origin, so we also
//  poll lightly to catch same-tab changes like a login form submission)
window.addEventListener('storage', (e) => {
  if (e.key === 'token') syncToken();
});

// Light poll: every 5 s while the tab is open, in case the SPA updates
// localStorage without triggering a storage event in the same tab.
setInterval(syncToken, 5000);
