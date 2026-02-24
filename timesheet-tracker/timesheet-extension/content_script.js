// content_script.js
// Runs on the dashboard page. Does two things:
//   1. Tells the page the extension is present (via injected script tag)
//   2. Relays postMessage requests from the page to background.js
//   3. Syncs the login token from page localStorage to extension storage
//   4. Saves the current server origin so background.js uses the right API URL

// ── 1. Signal presence to the page ───────────────────────────────────────────
(function signalPresence() {
  const s = document.createElement('script');
  s.textContent = 'window.__TIMESHEET_EXT_READY = true;';
  (document.head || document.documentElement).appendChild(s);
  s.remove();
})();

// ── 2. Save the server URL so background.js knows where to POST ───────────────
// Derives from the current tab's origin (works for both localhost and prod).
const serverUrl = `${window.location.origin}/api`;
chrome.storage.local.set({ serverUrl });

// ── 3. Sync JWT token: page localStorage → extension chrome.storage ───────────
function syncToken() {
  const token = localStorage.getItem('token');
  if (token) {
    chrome.storage.local.set({ apiToken: token });
  } else {
    chrome.storage.local.remove('apiToken');
  }
}

syncToken();

// Poll every 2s — 'storage' event only fires in OTHER tabs not this one
setInterval(() => {
  const token = localStorage.getItem('token');
  chrome.storage.local.get('apiToken', (stored) => {
    if (token && stored.apiToken !== token)  chrome.storage.local.set({ apiToken: token });
    if (!token && stored.apiToken)           chrome.storage.local.remove('apiToken');
  });
}, 2000);

// ── 4. Relay: page postMessage → background.js → page postMessage reply ───────
window.addEventListener('message', (event) => {
  if (event.source !== window)       return; // only from this tab
  if (!event.data?.__timesheetMsg)   return; // only our messages

  const { msgId, action, startMs, endMs, apiToken } = event.data;

  chrome.runtime.sendMessage({ action, startMs, endMs, apiToken }, (response) => {
    const error = chrome.runtime.lastError?.message;
    window.postMessage({
      __timesheetReply: msgId,
      result: error ? null : response,
      error:  error || null
    }, '*');
  });
});
