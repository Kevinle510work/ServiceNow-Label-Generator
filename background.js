// Background service worker — proxies API calls to ServiceNow
// and opens the bulk label page on extension icon click.

var cachedToken = null;
var cachedTokenExpires = 0;
var pendingTokenPromise = null;

// ─── Open bulk page when extension icon is clicked ──────────
chrome.action.onClicked.addListener(function () {
  var bulkUrl = chrome.runtime.getURL("bulk.html");

  // If bulk page is already open, focus it instead of opening a duplicate
  chrome.tabs.query({ url: bulkUrl }, function (tabs) {
    if (tabs && tabs.length > 0) {
      chrome.tabs.update(tabs[0].id, { active: true });
      chrome.windows.update(tabs[0].windowId, { focused: true });
    } else {
      chrome.tabs.create({ url: bulkUrl });
    }
  });
});

// ─── ServiceNow tab detection ───────────────────────────────
function getServiceNowTab() {
  return new Promise(function (resolve) {
    chrome.tabs.query({
      url: ["https://*.service-now.com/*", "https://*.servicenow.com/*"]
    }, function (tabs) {
      resolve(tabs && tabs.length ? tabs[0] : null);
    });
  });
}

// ─── CSRF token retrieval ───────────────────────────────────
// Deduplicates concurrent calls so parallel fetches share one token lookup.
function getCsrfToken() {
  // Cache for 60s to avoid excessive tab scripting
  if (cachedToken && Date.now() < cachedTokenExpires) {
    return Promise.resolve(cachedToken);
  }

  // If a token fetch is already in flight, piggyback on it
  if (pendingTokenPromise) return pendingTokenPromise;

  pendingTokenPromise = getServiceNowTab().then(function (tab) {
    if (!tab) return null;

    return new Promise(function (resolve) {
      chrome.scripting.executeScript({
        target: { tabId: tab.id, allFrames: true },
        world: "MAIN",
        func: function () {
          try {
            if (typeof window.g_ck !== "undefined" && window.g_ck) return window.g_ck;
          } catch (e) {}
          try {
            var meta = document.querySelector('meta[name="ck"]');
            if (meta && meta.content) return meta.content;
          } catch (e) {}
          try {
            if (window.NOW && window.NOW.g_ck) return window.NOW.g_ck;
          } catch (e) {}
          try {
            if (window.g_form && typeof window.g_form.getUserToken === "function") {
              return window.g_form.getUserToken();
            }
          } catch (e) {}
          return "";
        }
      }, function (results) {
        if (chrome.runtime.lastError || !results) {
          resolve(null);
          return;
        }
        for (var i = 0; i < results.length; i++) {
          var t = results[i] && results[i].result;
          if (t && t !== "undefined" && t.length > 10) {
            cachedToken = t;
            cachedTokenExpires = Date.now() + 60000;
            resolve(t);
            return;
          }
        }
        resolve(null);
      });
    });
  }).then(function (token) {
    pendingTokenPromise = null;
    return token;
  }).catch(function (err) {
    pendingTokenPromise = null;
    throw err;
  });

  return pendingTokenPromise;
}

// ─── API proxy ──────────────────────────────────────────────
chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  if (msg.type !== "SDLG_FETCH") return false;

  getCsrfToken().then(function (token) {
    var headers = { "Accept": "application/json" };
    if (token) headers["X-UserToken"] = token;

    return fetch(msg.url, {
      method: "GET",
      credentials: "include",
      headers: headers
    }).then(function (resp) {
      if (!resp.ok) {
        throw new Error("HTTP " + resp.status + (token ? "" : " (no CSRF token found - is ServiceNow open in another tab?)"));
      }
      return resp.json();
    });
  })
    .then(function (json) {
      sendResponse({ ok: true, json: json });
    })
    .catch(function (err) {
      sendResponse({ ok: false, error: err.message });
    });

  return true; // async response
});
