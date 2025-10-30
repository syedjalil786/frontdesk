// src/lib/auth.js

// --- SHA-256 -> base64 (browser) ---
export async function hashPassword(plain) {
  const enc = new TextEncoder().encode(String(plain));
  const buf = await crypto.subtle.digest("SHA-256", enc);
  const b = String.fromCharCode(...new Uint8Array(buf));
  return btoa(b); // base64
}

// --- very small local "session" store ---
const KEY = "fd_session_v1";

export function getSession() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const obj = JSON.parse(raw);
    if (!obj || !obj.username) return null;
    // (optional) expiry check
    return obj;
  } catch {
    return null;
  }
}

export function setSession(username) {
  const obj = { username, at: Date.now() };
  localStorage.setItem(KEY, JSON.stringify(obj));
}

export function clearSession() {
  localStorage.removeItem(KEY);
}
