// background.js — Speedy-Sheets
// Silent service worker. No UI. Listens for `syncHistory` messages from the
// dashboard and pushes chrome.history entries to the server in chunks.

// ── Helpers ───────────────────────────────────────────────────────────────────

const FALLBACK_API = 'https://app.saasguidesolutions.com/api';

function getStorageValues(keys) {
  return new Promise(resolve => {
    chrome.storage.local.get(keys, resolve);
  });
}

// ── Message handler ───────────────────────────────────────────────────────────

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action !== 'syncHistory') return false;

  const { startMs, endMs } = request;

  // Pull auth token directly from storage — content_script.js keeps it fresh.
  getStorageValues(['apiToken', 'serverUrl'])
    .then(({ apiToken, serverUrl }) => {
      if (!apiToken) {
        sendResponse({ success: false, error: 'Not logged in — open the dashboard and log in first.' });
        return;
      }

      const apiBase = (serverUrl || FALLBACK_API).replace(/\/$/, '');

      return pullAndSyncHistory(startMs, endMs, apiToken, apiBase)
        .then(result => sendResponse({ success: true, ...result }))
        .catch(err   => sendResponse({ success: false, error: err.message }));
    })
    .catch(err => sendResponse({ success: false, error: err.message }));

  return true; // keep the message channel open for the async response
});

// ── Core: fetch history and POST to server ────────────────────────────────────

async function pullAndSyncHistory(startMs, endMs, apiToken, apiBase) {
  // Pull up to 5 000 history items from Chrome for the requested time window
  const results = await chrome.history.search({
    text:       '',       // empty string = all URLs
    startTime:  startMs,
    endTime:    endMs,
    maxResults: 5000
  });

  if (!results.length) return { imported: 0, unmatched: 0, total: 0 };

  // POST in 500-item chunks to stay within typical server body-size limits
  const CHUNK_SIZE = 500;
  let imported = 0, unmatched = 0, total = 0;

  for (let i = 0; i < results.length; i += CHUNK_SIZE) {
    const chunk = results.slice(i, i + CHUNK_SIZE).map(item => ({
      id:            item.id,
      url:           item.url,
      title:         item.title || '',
      lastVisitTime: item.lastVisitTime
    }));

    const res = await fetch(`${apiBase}/browser-history/sync`, {
      method:  'POST',
      headers: {
        'Content-Type':  'application/json',
        'Authorization': 'Bearer ' + apiToken
      },
      body: JSON.stringify({ items: chunk })
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || `Server error ${res.status}`);
    }

    const data = await res.json();
    imported  += data.imported  || 0;
    unmatched += data.unmatched || 0;
    total     += data.total     || 0;
  }

  return { imported, unmatched, total };
}
