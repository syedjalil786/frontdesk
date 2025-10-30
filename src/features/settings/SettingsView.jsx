// src/features/settings/SettingsView.jsx
import { useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "../../lib/store";

/**
 * SETTINGS VIEW
 * - Keeps your existing settings (shallow-merge on save)
 * - Adds Privacy & Access (hide settings for staff, allow staff to view Activity)
 * - Adds Staff Accounts manager (with PASSWORD support)
 * - Preserves your Hotel Eye Entry toggle and all other keys you already use
 */

export default function SettingsView() {
  const { data, update, refresh, money } = useStore();
  const current = data?.settings || {};

  // ---------- Form model ----------
  const [form, setForm] = useState(() => ({
    // Brand / Property
    hotelName: current.hotelName ?? current.propertyName ?? current.name ?? "",
    phone: current.phone ?? current.contact ?? "",
    email: current.email ?? current.contactEmail ?? "",
    address: current.address ?? "",
    totalRooms: Number(current.totalRooms ?? 0),

    // Logo (URL or DataURL)
    logo: current.logo ?? current.logoUrl ?? current.brandLogo ?? current.hotelLogo ?? "",

    // Currency & Format
    currencySymbol: current.currencySymbol ?? current.currency ?? "Rs",
    numberFormat: current.numberFormat ?? "en-PK",
    dateFormat: current.dateFormat ?? "YYYY-MM-DD",

    // House rules
    houseRules: current.houseRules ?? "",

    // Integrations
    hotelEyeEntry: current.hotelEyeEntry ?? false,

    // Access Controls
    hideSettingsForStaff: current.hideSettingsForStaff ?? true,
    allowStaffActivityView: current.allowStaffActivityView ?? false,
  }));

  // Collapsible sections (add your own keys freely, this won't break)
  const [open, setOpen] = useState({
    property: true,
    format: false,
    rules: false,
    integrations: false,
    privacy: false,
    staff: false,
    backup: false,
  });
  const toggle = (k) => setOpen((o) => ({ ...o, [k]: !o[k] }));

  // Sync when current changes (keep local edits if not overridden)
  useEffect(() => {
    setForm((f) => ({
      ...f,
      hotelName: current.hotelName ?? current.propertyName ?? f.hotelName ?? "",
      phone: current.phone ?? f.phone ?? "",
      email: current.email ?? f.email ?? "",
      address: current.address ?? f.address ?? "",
      totalRooms: Number(current.totalRooms ?? f.totalRooms ?? 0),
      logo:
        current.logo ??
        current.logoUrl ??
        current.brandLogo ??
        current.hotelLogo ??
        f.logo ??
        "",

      currencySymbol: current.currencySymbol ?? current.currency ?? f.currencySymbol ?? "Rs",
      numberFormat: current.numberFormat ?? f.numberFormat ?? "en-PK",
      dateFormat: current.dateFormat ?? f.dateFormat ?? "YYYY-MM-DD",

      houseRules: current.houseRules ?? f.houseRules ?? "",

      hotelEyeEntry: current.hotelEyeEntry ?? f.hotelEyeEntry ?? false,

      hideSettingsForStaff: current.hideSettingsForStaff ?? f.hideSettingsForStaff ?? true,
      allowStaffActivityView:
        current.allowStaffActivityView ?? f.allowStaffActivityView ?? false,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current]);

  // ---------- Actions ----------
  function onSave(e) {
    e?.preventDefault?.();
    update((draft) => {
      draft.settings = {
        ...(draft.settings || {}),
        ...form,
        totalRooms: Number(form.totalRooms || 0),
        houseRules: form.houseRules ?? "",
      };
    });
    alert("Settings saved.");
  }
  function onReset() {
    setForm({
      hotelName: current.hotelName ?? current.propertyName ?? current.name ?? "",
      phone: current.phone ?? current.contact ?? "",
      email: current.email ?? current.contactEmail ?? "",
      address: current.address ?? "",
      totalRooms: Number(current.totalRooms ?? 0),
      logo:
        current.logo ??
        current.logoUrl ??
        current.brandLogo ??
        current.hotelLogo ??
        "",

      currencySymbol: current.currencySymbol ?? current.currency ?? "Rs",
      numberFormat: current.numberFormat ?? "en-PK",
      dateFormat: current.dateFormat ?? "YYYY-MM-DD",

      houseRules: current.houseRules ?? "",

      hotelEyeEntry: current.hotelEyeEntry ?? false,

      hideSettingsForStaff: current.hideSettingsForStaff ?? true,
      allowStaffActivityView: current.allowStaffActivityView ?? false,
    });
  }

  // Logo upload (convert to DataURL, stays entirely client-side)
  const fileRef = useRef(null);
  function pickLogo() {
    fileRef.current?.click();
  }
  async function onLogoFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const rd = new FileReader();
    rd.onload = () => {
      const dataUrl = rd.result;
      setForm((f) => ({ ...f, logo: String(dataUrl || "") }));
    };
    rd.readAsDataURL(file);
  }

  // Number format presets
  const locales = useMemo(
    () => [
      "en-PK",
      "en-US",
      "en-GB",
      "en-AU",
      "de-DE",
      "fr-FR",
      "ar-SA",
      "ur-PK",
      "hi-IN",
    ],
    []
  );

  // Date format presets
  const dateFormats = useMemo(
    () => ["YYYY-MM-DD", "DD-MM-YYYY", "MM/DD/YYYY", "DD/MM/YYYY"],
    []
  );

  return (
    <section className="card" data-view="settings">
      <header className="view-head">
        <h2>Settings</h2>
        <div className="row">
          <button className="btn ghost" type="button" onClick={refresh}>
            Refresh
          </button>
        </div>
      </header>

      <form onSubmit={onSave}>
        {/* Property & Contact */}
        <Section
          title="Property & Contact"
          open={open.property}
          onToggle={() => toggle("property")}
          note="General info used across the app & invoices"
        >
          <div className="inline-3">
            <div>
              <label>Hotel / Property Name</label>
              <input
                className="input"
                value={form.hotelName}
                onChange={(e) => setForm((f) => ({ ...f, hotelName: e.target.value }))}
                placeholder="Hotel name"
              />
            </div>
            <div>
              <label>Phone</label>
              <input
                className="input"
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                placeholder="+92 …"
              />
            </div>
            <div>
              <label>Email</label>
              <input
                className="input"
                type="email"
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                placeholder="your@email.com"
              />
            </div>
          </div>

          <div className="inline-3">
            <div className="col-span-2">
              <label>Address</label>
              <input
                className="input"
                value={form.address}
                onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                placeholder="Street, City"
              />
            </div>
            <div>
              <label>Total Rooms</label>
              <input
                className="input"
                type="number"
                min="0"
                value={form.totalRooms}
                onChange={(e) =>
                  setForm((f) => ({ ...f, totalRooms: Number(e.target.value || 0) }))
                }
              />
            </div>
          </div>

          <div className="inline-3">
            <div className="col-span-2">
              <label>Logo URL / Data URL</label>
              <input
                className="input"
                value={form.logo}
                onChange={(e) => setForm((f) => ({ ...f, logo: e.target.value }))}
                placeholder="https://… or data:image/png;base64,…"
              />
              <div className="row" style={{ marginTop: 6 }}>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  style={{ display: "none" }}
                  onChange={onLogoFile}
                />
                <button className="btn ghost" type="button" onClick={pickLogo}>
                  Upload Logo
                </button>
                {form.logo ? (
                  <span className="muted mini">Logo set ({(form.logo || "").length} chars)</span>
                ) : (
                  <span className="muted mini">No logo</span>
                )}
              </div>
            </div>
          </div>
        </Section>

        {/* Currency & Format */}
        <Section
          title="Currency & Format"
          open={open.format}
          onToggle={() => toggle("format")}
          note="How numbers & dates appear"
        >
          <div className="inline-3">
            <div>
              <label>Currency Symbol</label>
              <input
                className="input"
                value={form.currencySymbol}
                onChange={(e) => setForm((f) => ({ ...f, currencySymbol: e.target.value }))}
                placeholder="Rs"
              />
            </div>
            <div>
              <label>Number Format (Locale)</label>
              <select
                className="input"
                value={form.numberFormat}
                onChange={(e) => setForm((f) => ({ ...f, numberFormat: e.target.value }))}
              >
                {locales.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label>Date Format</label>
              <select
                className="input"
                value={form.dateFormat}
                onChange={(e) => setForm((f) => ({ ...f, dateFormat: e.target.value }))}
              >
                {dateFormats.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </Section>

        {/* House Rules */}
        <Section
          title="House Rules"
          open={open.rules}
          onToggle={() => toggle("rules")}
          note="Shown to guests on invoices or check-in forms"
        >
          <textarea
            className="input"
            rows={6}
            value={form.houseRules}
            onChange={(e) => setForm((f) => ({ ...f, houseRules: e.target.value }))}
            placeholder="Rules, timings, policies…"
          />
        </Section>

        {/* Integrations */}
        <Section
          title="Integrations"
          open={open.integrations}
          onToggle={() => toggle("integrations")}
          note="Connect or enable optional flows"
        >
          <div className="inline-3">
            <div>
              <label>Hotel Eye Entry</label>
              <select
                className="input"
                value={String(form.hotelEyeEntry)}
                onChange={(e) =>
                  setForm((f) => ({ ...f, hotelEyeEntry: e.target.value === "true" }))
                }
              >
                <option value="false">Disabled</option>
                <option value="true">Enabled</option>
              </select>
              <div className="muted mini" style={{ marginTop: 6 }}>
                When enabled, relevant tabs can open a popup with guest details & attachments for
                Hotel Eye.
              </div>
            </div>
          </div>
        </Section>

        {/* Privacy & Access */}
        <Section
          title="Privacy & Access"
          open={open.privacy}
          onToggle={() => toggle("privacy")}
          note="Control which staff can see Settings & Activity Log"
        >
          <div className="inline-3">
            <div>
              <label>Hide Settings tab for staff</label>
              <select
                className="input"
                value={String(form.hideSettingsForStaff)}
                onChange={(e) =>
                  setForm((f) => ({ ...f, hideSettingsForStaff: e.target.value === "true" }))
                }
              >
                <option value="true">Yes</option>
                <option value="false">No</option>
              </select>
            </div>
            <div>
              <label>Allow staff to view Activity Log</label>
              <select
                className="input"
                value={String(form.allowStaffActivityView)}
                onChange={(e) =>
                  setForm((f) => ({ ...f, allowStaffActivityView: e.target.value === "true" }))
                }
              >
                <option value="false">No</option>
                <option value="true">Yes</option>
              </select>
            </div>
          </div>
        </Section>

        {/* Staff Accounts (with PASSWORD) */}
        <Section
          title="Staff Accounts"
          open={open.staff}
          onToggle={() => toggle("staff")}
          note="Create/disable staff, set roles, and passwords"
        >
          <StaffManager />
        </Section>

        {/* Backup & Restore (Settings only) */}
        <Section
          title="Backup & Restore (Settings)"
          open={open.backup}
          onToggle={() => toggle("backup")}
          note="Export/Import only the settings object"
        >
          <BackupSettings />
        </Section>
      </form>

      <footer className="footer-actions">
        <button className="btn" type="button" onClick={onReset}>
          Reset Changes
        </button>
        <button className="btn primary" type="button" onClick={onSave}>
          Save Settings
        </button>
      </footer>

      <style>{styles}</style>
    </section>
  );
}

/* ---------- Staff Manager (owner-only UI, with PASSWORD) ---------- */
function StaffManager() {
  const { data, update } = useStore();

  // Best-effort role check (falls back to owner if session not found)
  const isOwner = (() => {
    try {
      const raw = localStorage.getItem("fd_session_v1");
      if (raw) {
        const s = JSON.parse(raw);
        return (s.role || "owner") === "owner";
      }
    } catch {}
    return true;
  })();

  const users = data?.users || [];
  const [userForm, setUserForm] = useState({
    name: "",
    email: "",
    role: "staff",
    password: "",
  });

  function addUser() {
    if (!isOwner) return alert("Only owner can add staff.");
    if (!userForm.name || !userForm.email)
      return alert("Name & email are required.");
    if (!userForm.password || userForm.password.length < 4)
      return alert("Password must be at least 4 characters.");

    const rec = {
      id: Math.random().toString(36).slice(2, 10),
      name: userForm.name,
      email: userForm.email,
      role: userForm.role || "staff",
      password: userForm.password, // NOTE: stored client-side
      disabled: false,
      createdAt: new Date().toISOString(),
    };

    update((draft) => {
      draft.users = [rec, ...(draft.users || [])];
    });

    setUserForm({ name: "", email: "", role: "staff", password: "" });
  }

  function toggleUser(u) {
    if (!isOwner) return;
    update((draft) => {
      const idx = (draft.users || []).findIndex((x) => x.id === u.id);
      if (idx >= 0) draft.users[idx].disabled = !draft.users[idx].disabled;
    });
  }

  function setRole(u, role) {
    if (!isOwner) return;
    update((draft) => {
      const idx = (draft.users || []).findIndex((x) => x.id === u.id);
      if (idx >= 0) draft.users[idx].role = role;
    });
  }

  function resetPassword(u) {
    if (!isOwner) return;
    const p = prompt(
      `Set new password for ${u.name || u.email} (min 4 chars):`,
      ""
    );
    if (!p) return;
    if (p.length < 4) return alert("Password must be at least 4 characters.");
    update((draft) => {
      const idx = (draft.users || []).findIndex((x) => x.id === u.id);
      if (idx >= 0) draft.users[idx].password = p;
    });
  }

  return (
    <div className="stack">
      <div className="row wrap">
        <input
          className="input"
          placeholder="Name"
          value={userForm.name}
          onChange={(e) => setUserForm((f) => ({ ...f, name: e.target.value }))}
        />
        <input
          className="input"
          placeholder="Email"
          type="email"
          value={userForm.email}
          onChange={(e) => setUserForm((f) => ({ ...f, email: e.target.value }))}
        />
        <select
          className="input"
          value={userForm.role}
          onChange={(e) => setUserForm((f) => ({ ...f, role: e.target.value }))}
        >
          <option value="staff">Staff</option>
          <option value="owner">Owner</option>
        </select>
        <input
          className="input"
          placeholder="Password"
          type="password"
          value={userForm.password}
          onChange={(e) =>
            setUserForm((f) => ({ ...f, password: e.target.value }))
          }
        />
        <button className="btn" type="button" onClick={addUser}>
          Add
        </button>
      </div>

      <table className="table" style={{ marginTop: 8 }}>
        <thead>
          <tr>
            <th>Name</th>
            <th>Email</th>
            <th>Role</th>
            <th>Status</th>
            <th className="r">Actions</th>
          </tr>
        </thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id}>
              <td>{u.name || "-"}</td>
              <td>{u.email || "-"}</td>
              <td>
                <select
                  className="input mini"
                  value={u.role || "staff"}
                  onChange={(e) => setRole(u, e.target.value)}
                >
                  <option value="staff">Staff</option>
                  <option value="owner">Owner</option>
                </select>
              </td>
              <td>{u.disabled ? "Disabled" : "Active"}</td>
              <td className="r">
                <div className="row">
                  <button
                    className="btn ghost"
                    type="button"
                    onClick={() => toggleUser(u)}
                  >
                    {u.disabled ? "Enable" : "Disable"}
                  </button>
                  <button
                    className="btn ghost"
                    type="button"
                    onClick={() => resetPassword(u)}
                  >
                    Reset Password
                  </button>
                </div>
              </td>
            </tr>
          ))}
          {users.length === 0 && (
            <tr>
              <td colSpan={5} className="muted tc">
                No staff yet
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

/* ---------- Backup / Restore (settings only) ---------- */
function BackupSettings() {
  const { data, update } = useStore();
  const settings = data?.settings || {};
  const inputRef = useRef(null);

  function downloadJson() {
    const blob = new Blob([JSON.stringify(settings, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const name =
      "settings-" + new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-") + ".json";
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function openPicker() {
    inputRef.current?.click();
  }

  function onPick(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const rd = new FileReader();
    rd.onload = () => {
      try {
        const obj = JSON.parse(String(rd.result || "{}"));
        update((draft) => {
          draft.settings = { ...(draft.settings || {}), ...(obj || {}) };
        });
        alert("Settings imported.");
      } catch {
        alert("Invalid settings file.");
      } finally {
        e.target.value = "";
      }
    };
    rd.readAsText(file);
  }

  return (
    <div className="row wrap">
      <input
        ref={inputRef}
        type="file"
        accept="application/json"
        style={{ display: "none" }}
        onChange={onPick}
      />
      <button className="btn ghost" type="button" onClick={downloadJson}>
        Export Settings
      </button>
      <button className="btn" type="button" onClick={openPicker}>
        Import Settings
      </button>
      <span className="muted mini">
        This only exports/imports the <strong>settings</strong> object (not guests, rooms, etc.).
      </span>
    </div>
  );
}

/* ---------- Collapsible Section ---------- */
function Section({ title, note, open, onToggle, children }) {
  return (
    <section className="panel">
      <div className="panel-head">
        <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
          <button type="button" className="fold" onClick={onToggle}>
            {open ? "▾" : "▸"}
          </button>
          <strong>{title}</strong>
          {note ? <span className="muted mini">· {note}</span> : null}
        </div>
        <button type="button" className="fold" onClick={onToggle}>
          {open ? "Hide" : "Show"}
        </button>
      </div>
      {open ? <div>{children}</div> : null}
    </section>
  );
}

/* ---------- Styles (kept consistent with your app) ---------- */
const styles = `
[data-view="settings"]{--b:#e5e7eb;--muted:#6b7280}
.view-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}
.row{display:flex;gap:8px;align-items:center}
.row.wrap{flex-wrap:wrap}
.card{background:#fff;border:1px solid var(--b);border-radius:14px;box-shadow:0 8px 24px rgba(2,8,23,.06);padding:12px}
.panel{background:#fff;border:1px solid var(--b);border-radius:14px;box-shadow:0 8px 24px rgba(2,8,23,.06);padding:12px;margin:8px 0}
.panel-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}
.input{height:36px;border:1px solid var(--b);border-radius:10px;background:#f9fafb;padding:0 10px;width:100%}
.input.mini{height:30px}
textarea.input{height:auto;padding:8px 10px}
.btn{height:34px;border:1px solid var(--b);border-radius:10px;background:#fff;padding:0 12px;font-weight:700;cursor:pointer}
.btn.primary{background:#0b3b77;color:#fff;border-color:#0b3b77}
.btn.ghost{background:#f8fafc}
.table{width:100%;border-collapse:separate;border-spacing:0}
.table thead th{background:#f8fafc;border-bottom:1px solid var(--b);padding:8px 10px;text-align:left}
.table td{padding:8px 10px;border-bottom:1px solid var(--b)}
.inline-3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px}
.col-span-2{grid-column:span 2}
.mini{font-size:12px}
.muted{color:#6b7280}
.tc{text-align:center}
.footer-actions{display:flex;gap:8px;justify-content:flex-end;margin-top:12px}
.fold{height:28px;border:1px solid var(--b);border-radius:8px;background:#fff;padding:0 8px;cursor:pointer}
@media (max-width:900px){ .inline-3{grid-template-columns:1fr} .col-span-2{grid-column:auto} }
`;
