// background.js — Timesheet Tracker
// Silent background worker. No UI. Just listens for sync requests from
// the dashboard and pulls chrome.history for the requested date range.

// API URL is read from storage so it follows whichever server the user is
// logged into (set by content_script.js when a tab loads the dashboard).
// Falls back to localhost for local development.
const FALLBACK_API = 'https://app.saasguidesolutions.com/api';

async function getApiUrl() {
  return new Promise(resolve => {
    chrome.storage.local.get(['serverUrl'], (r) => {
      resolve((r.serverUrl || FALLBACK_API).replace(/\/$/, ''));
    });
  });
}

// ── Message handler ───────────────────────────────────────────────────────────
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'syncHistory') {
    const { startMs, endMs, apiToken } = request;

    if (!apiToken) {
      sendResponse({ success: false, error: 'Not logged in — open dashboard and log in first' });
      return true;
    }

    pullAndSyncHistory(startMs, endMs, apiToken)
      .then(result => sendResponse({ success: true, ...result }))
      .catch(err   => sendResponse({ success: false, error: err.message }));

    return true; // keep message channel open for async response
  }
});

// ── Core: pull history and POST to server ─────────────────────────────────────

async function pullAndSyncHistory(startMs, endMs, apiToken) {
  const API_URL = await getApiUrl();

  // Pull raw visits from Chrome history API
  const results = await chrome.history.search({
    text:       '',       // empty = all URLs
    startTime:  startMs,
    endTime:    endMs,
    maxResults: 5000
  });

  if (!results.length) return { imported: 0, unmatched: 0, total: 0 };

  // Send to server in chunks — server does session grouping and client matching
  const CHUNK = 500;
  let imported = 0, unmatched = 0, total = 0;

  for (let i = 0; i < results.length; i += CHUNK) {
    const chunk = results.slice(i, i + CHUNK).map(item => ({
      id:            item.id,
      url:           item.url,
      title:         item.title || '',
      lastVisitTime: item.lastVisitTime
    }));

    const res = await fetch(API_URL + '/browser-history/sync', {
      method:  'POST',
      headers: {
        'Content-Type':  'application/json',
        'Authorization': 'Bearer ' + apiToken
      },
      body: JSON.stringify({ items: chunk })
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Server error ' + res.status);
    }

    const data = await res.json();
    imported  += data.imported  || 0;
    unmatched += data.unmatched || 0;
    total     += data.total     || 0;
  }

  return { imported, unmatched, total };
}
