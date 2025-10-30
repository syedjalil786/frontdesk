import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";

export default function AccountPanel() {
  const [email, setEmail] = useState("");
  const [pwd, setPwd] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setEmail(data?.user?.email || ""));
  }, []);

  async function changePassword(e) {
    e.preventDefault();
    if (!pwd || pwd.length < 8) {
      setMsg("Password must be at least 8 characters.");
      return;
    }
    setBusy(true);
    setMsg("");
    const { error } = await supabase.auth.updateUser({ password: pwd });
    setMsg(error ? error.message : "Password updated.");
    setBusy(false);
  }

  async function signOut() {
    await supabase.auth.signOut();
    // App.jsx listens to auth state and will redirect to Login
  }

  return (
    <section data-account-panel>
      <div className="ap-head">
        <h3>Account</h3>
        <div className="muted">{email || "Signed in"}</div>
      </div>

      <form className="ap-row" onSubmit={changePassword}>
        <input
          className="ap-input"
          type="password"
          placeholder="New password (min 8 chars)"
          value={pwd}
          onChange={(e) => setPwd(e.target.value)}
          minLength={8}
          required
        />
        <button className="ap-btn primary" disabled={busy}>
          {busy ? "Saving…" : "Change password"}
        </button>
        {msg ? <div className="ap-msg">{msg}</div> : null}
      </form>

      <div className="ap-actions">
        <button className="ap-btn" onClick={signOut}>Sign out</button>
      </div>

      {/* Scoped styles—won’t affect the rest of your Settings UI */}
      <style>{`
        [data-account-panel]{
          border:1px solid #e5e7eb; border-radius:12px; padding:12px; margin:12px 0;
          background:#fff; box-shadow:0 8px 24px rgba(2,8,23,.04),0 1px 5px rgba(2,8,23,.04)
        }
        [data-account-panel] .ap-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}
        [data-account-panel] .muted{color:#6b7280;font-size:12px}
        [data-account-panel] .ap-row{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:8px}
        [data-account-panel] .ap-input{height:40px;border:1px solid #e5e7eb;border-radius:10px;padding:0 10px;background:#fff;min-width:240px;flex:1}
        [data-account-panel] .ap-btn{height:40px;border:1px solid #e5e7eb;border-radius:10px;background:#fff;font-weight:700;padding:0 12px;cursor:pointer}
        [data-account-panel] .ap-btn.primary{background:#2563eb;border-color:#2563eb;color:#fff}
        [data-account-panel] .ap-msg{color:#2563eb;font-weight:700}
        [data-account-panel] .ap-actions{display:flex;gap:10px}
      `}</style>
    </section>
  );
}
