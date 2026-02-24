const DASHBOARD_URL = 'https://app.saasguidesolutions.com';

document.getElementById('openBtn').addEventListener('click', function() {
  // Try to use stored serverUrl first (handles both dev and prod gracefully)
  chrome.storage.local.get(['serverUrl'], function(r) {
    const url = r.serverUrl
      ? r.serverUrl.replace('/api', '')  // strip /api suffix if present
      : DASHBOARD_URL;
    chrome.tabs.create({ url });
  });
});

chrome.storage.local.get('apiToken', function(r) {
  var el = document.getElementById('tokenStatus');
  if (r.apiToken) {
    el.textContent = 'Active ✓';
  } else {
    el.textContent = 'Not logged in';
    el.classList.add('missing');
  }
});
