// src/lib/tabRefresh.js

const CHANNEL_NAME = "app-hard-refresh";

// Singleton BroadcastChannel (if supported)
let bc = null;
if (typeof window !== "undefined" && "BroadcastChannel" in window) {
  bc = new BroadcastChannel(CHANNEL_NAME);
}

// Start listening in this tab. Call once on app boot.
export function initTabRefresh() {
  // BroadcastChannel listener
  if (bc) {
    bc.onmessage = (e) => {
      if (e?.data?.type === "hard-refresh") window.location.reload();
    };
  }

  // localStorage fallback listener
  window.addEventListener("storage", (ev) => {
    if (ev.key === CHANNEL_NAME && ev.newValue) {
      try {
        const msg = JSON.parse(ev.newValue);
        if (msg?.type === "hard-refresh") window.location.reload();
      } catch {}
    }
  });
}

// Trigger a refresh on ALL tabs (including this one).
export function refreshAllTabs() {
  const msg = { type: "hard-refresh", at: Date.now() };

  // 1) BroadcastChannel
  if (bc) {
    try { bc.postMessage(msg); } catch {}
  }

  // 2) localStorage fallback (fires ‘storage’ in other tabs)
  try {
    localStorage.setItem(CHANNEL_NAME, JSON.stringify(msg));
    // clean up key quickly so next clicks still fire an event
    setTimeout(() => localStorage.removeItem(CHANNEL_NAME), 0);
  } catch {}

  // 3) Refresh THIS tab immediately
  window.location.reload();
}
