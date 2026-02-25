// popup_script.js — Speedy-Sheets
// Handles the toolbar popup UI. Two responsibilities:
//   1. "Open Dashboard" button — navigates to the correct host (dev or prod).
//   2. Auth status indicator — reads apiToken from storage and updates the badge.

const DASHBOARD_FALLBACK = 'https://app.saasguidesolutions.com';

// ── Open Dashboard ────────────────────────────────────────────────────────────
document.getElementById('openBtn').addEventListener('click', function () {
  chrome.storage.local.get(['serverUrl'], function (r) {
    // serverUrl is stored as the full API base, e.g. "https://app.../api"
    // Strip the /api suffix to get the app root.
    const url = r.serverUrl
      ? r.serverUrl.replace(/\/api\/?$/, '')
      : DASHBOARD_FALLBACK;

    chrome.tabs.create({ url });
  });
});

// ── Auth status badge ─────────────────────────────────────────────────────────
chrome.storage.local.get(['apiToken'], function (r) {
  const el = document.getElementById('tokenStatus');
  if (r.apiToken) {
    el.textContent = 'Active ✓';
    el.classList.remove('missing');
  } else {
    el.textContent = 'Not logged in';
    el.classList.add('missing');
  }
});
