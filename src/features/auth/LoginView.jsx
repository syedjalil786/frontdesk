// src/features/auth/LoginView.jsx
import { useState } from "react";
import { useStore } from "../../lib/store";
import { supabase } from "../../lib/supabase";

/**
 * LoginView
 * - Supports BOTH: Supabase auth (if you have real auth users)
 * - AND local staff/owner accounts created in Settings → Staff Accounts (stored in data.users)
 *   -> local login creates fd_session_v1 in localStorage and signals the app.
 */

export default function LoginView() {
  const { data } = useStore();
  const users = Array.isArray(data?.users) ? data.users : [];

  const [id, setId] = useState("");
  const [pass, setPass] = useState("");
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState("local"); // "local" or "superadmin"
  const [error, setError] = useState("");

  const tryLocal = async () => {
    const key = (id || "").trim().toLowerCase();
    const uIdxByEmail = users.findIndex((u) => (u.email || "").toLowerCase() === key);
    const uIdxByName = users.findIndex((u) => (u.name || "").toLowerCase() === key);
    const idx = uIdxByEmail >= 0 ? uIdxByEmail : uIdxByName;
    if (idx < 0) {
      throw new Error("User not found in Staff Accounts. Switch to SuperAdmin mode if you use auth.");
    }
    const u = users[idx];
    if (u.disabled) throw new Error("This user is disabled.");
    if (!u.password) throw new Error("Password not set for this user.");
    if (String(u.password) !== String(pass)) throw new Error("Invalid password.");

    // create local session
    const sess = {
      username: u.email || u.name || "",
      email: u.email || "",
      name: u.name || "",
      role: u.role || "staff",
      loginAt: new Date().toISOString(),
      type: "local",
    };
    try { localStorage.setItem("fd_session_v1", JSON.stringify(sess)); } catch {}
    try { window.dispatchEvent(new Event("fd_session_changed")); } catch {}
  };

  const trySupabase = async () => {
    const email = id.trim();
    const password = pass;
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message || "SuperAdmin login failed");
  };

  const onSubmit = async (e) => {
    e?.preventDefault?.();
    setError("");
    setLoading(true);
    try {
      if (mode === "local") await tryLocal();
      else await trySupabase();
      // navigate is handled by App (it will detect session change)
    } catch (err) {
      setError(err.message || String(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-wrap">
      <form className="login-card" onSubmit={onSubmit}>
        <h2>Sign in</h2>

        <div className="tabs">
          <button
            type="button"
            className={`tab${mode === "local" ? " is-active" : ""}`}
            onClick={() => setMode("local")}
          >
            Staff/Owner (Local)
          </button>
          <button
            type="button"
            className={`tab${mode === "supabase" ? " is-active" : ""}`}
            onClick={() => setMode("supabase")}
          >
            SuperAdmin Auth
          </button>
        </div>

        <label>{mode === "local" ? "Email or Name" : "Email"}</label>
        <input
          className="input"
          placeholder={mode === "local" ? "e.g. staff@email.com or Ali" : "you@email.com"}
          value={id}
          onChange={(e) => setId(e.target.value)}
          required
        />

        <label>Password</label>
        <input
          className="input"
          type="password"
          placeholder="••••••••"
          value={pass}
          onChange={(e) => setPass(e.target.value)}
          required
        />

        {error ? <div className="err">{error}</div> : null}

        <button className="btn primary" type="submit" disabled={loading}>
          {loading ? "Signing in…" : "Sign in"}
        </button>

        <style>{css}</style>
      </form>
    </div>
  );
}

const css = `
.login-wrap{min-height:100vh;display:grid;place-items:center;background:#f5f7fb}
.login-card{width:100%;max-width:380px;background:#fff;padding:20px;border-radius:14px;border:1px solid #e5e7eb;box-shadow:0 8px 24px rgba(2,8,23,.06)}
h2{margin:0 0 12px}
label{display:block;font-weight:700;margin-top:10px;margin-bottom:6px}
.input{width:100%;height:36px;border:1px solid #e5e7eb;border-radius:10px;background:#f9fafb;padding:0 10px}
.btn{margin-top:14px;width:100%;height:36px;border:1px solid #e5e7eb;border-radius:10px;background:#fff;font-weight:700;cursor:pointer}
.btn.primary{background:#0b3b77;color:#fff;border-color:#0b3b77}
.err{margin-top:10px;color:#b91c1c;font-weight:700}
.tabs{display:flex;gap:6px;margin-bottom:8px}
.tab{flex:1;height:32px;border:1px solid #e5e7eb;border-radius:8px;background:#fff;cursor:pointer;font-weight:700}
.tab.is-active{background:#f1f5f9}
`;
