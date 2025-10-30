// src/features/rooms/RoomsView.jsx
import { useMemo, useState } from "react";
import { useStore } from "../../lib/store";

/* ---------------- helpers ---------------- */
const id8 = () => Math.random().toString(36).slice(2, 10);
const num = (v) => Number(v || 0);

const STATUS_OPTIONS = ["Ready", "Dirty", "Cleaning", "Out of Service"];

function statusBadgeClass(s) {
  const k = String(s || "").toLowerCase();
  if (k.includes("dirty")) return "pill red";
  if (k.includes("cleaning")) return "pill amber";
  if (["oos", "out", "service", "maint", "repair"].some((x) => k.includes(x)))
    return "pill gray";
  return "pill green"; // Ready
}

/* ---------------- component ---------------- */
export default function RoomsView() {
  const { data, actions, refresh, syncStatus, lastSaved, unsavedChanges, forceSave } = useStore();
  const rooms = data?.rooms || [];
  const guests = data?.guests || [];

  // Map of roomNo -> array of in-house guests staying there
  const roomOccupants = useMemo(() => {
    const m = new Map();
    (guests || [])
      .filter((g) => !g.checkedOut && g.roomNo)
      .forEach((g) => {
        const key = String(g.roomNo);
        if (!m.has(key)) m.set(key, []);
        m.get(key).push(g);
      });
    return m;
  }, [guests]);

  // in-house guests list (for assignment dropdown)
  const inHouseGuests = useMemo(
    () =>
      (guests || [])
        .filter((g) => !g.checkedOut)
        .sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""))),
    [guests]
  );

  const normalizedRooms = useMemo(
    () =>
      rooms
        .map((r) => ({
          id: r.id || id8(),
          number: String(r.number ?? r.roomNo ?? ""),
          type: r.type || "",
          floor: r.floor || "",
          rent: num(r.rent ?? r.rate),
          status: r.status || "Ready",
          note: r.note || "",
        }))
        .sort((a, b) => {
          const na = Number(a.number),
            nb = Number(b.number);
          if (isFinite(na) && isFinite(nb)) return na - nb;
          return a.number.localeCompare(b.number);
        }),
    [rooms]
  );

  // filters
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    return normalizedRooms.filter((r) => {
      const okS = statusFilter === "All" || r.status === statusFilter;
      const okQ =
        !query ||
        r.number.toLowerCase().includes(query) ||
        r.type.toLowerCase().includes(query) ||
        r.floor.toLowerCase().includes(query);
      return okS && okQ;
    });
  }, [normalizedRooms, q, statusFilter]);

  // counters
  const counts = useMemo(() => {
    const all = normalizedRooms.length;
    const ready = normalizedRooms.filter((r) => r.status === "Ready").length;
    const dirty = normalizedRooms.filter((r) => r.status === "Dirty").length;
    const cleaning = normalizedRooms.filter((r) => r.status === "Cleaning").length;
    const oos = normalizedRooms.filter((r) => r.status === "Out of Service").length;
    const occupied = normalizedRooms.filter((r) => (roomOccupants.get(String(r.number)) || []).length > 0).length;
    return { all, ready, dirty, cleaning, oos, occupied };
  }, [normalizedRooms, roomOccupants]);

  // add/edit modal
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    id: null,
    number: "",
    type: "",
    floor: "",
    rent: "",
    status: "Ready",
    note: "",
  });

  function openNew() {
    setEditing(null);
    setForm({
      id: null,
      number: "",
      type: "",
      floor: "",
      rent: "",
      status: "Ready",
      note: "",
    });
    setOpen(true);
  }
  
  function openEdit(r) {
    setEditing(r.id);
    setForm({
      id: r.id,
      number: r.number,
      type: r.type,
      floor: r.floor,
      rent: r.rent,
      status: r.status || "Ready",
      note: r.note || "",
    });
    setOpen(true);
  }
  
  function saveRoom() {
    if (!String(form.number).trim()) return alert("Please enter room number");
    
    const roomData = {
      number: String(form.number).trim(),
      type: String(form.type || ""),
      floor: String(form.floor || ""),
      rent: num(form.rent),
      status: form.status || "Ready",
      note: String(form.note || ""),
    };

    if (editing) {
      // Update existing room
      actions.updateRoom(form.id, roomData);
    } else {
      // Add new room
      actions.addRoom(roomData);
    }
    
    setOpen(false);
  }
  
  function removeRoom(r) {
    if (!confirm(`Remove room ${r.number}?`)) return;
    actions.deleteRoom(r.id);
  }

  function setStatus(r, status) {
    actions.updateRoom(r.id, { status });
  }

  // assign / release per-room
  const [assignSel, setAssignSel] = useState({}); // roomId -> guestId

  function assignToRoom(room) {
    const sel = assignSel[room.id];
    if (!sel) return alert("Select a guest to assign.");
    
    const guest = inHouseGuests.find(g => g.id === sel);
    if (guest) {
      // Update the guest's room assignment
      actions.updateGuest(guest.id, { roomNo: room.number });
    }
    
    setAssignSel((s) => ({ ...s, [room.id]: "" }));
  }

  function releaseRoom(room) {
    const occ = roomOccupants.get(String(room.number)) || [];
    if (occ.length === 0) return alert("No guest to release.");
    
    const ok =
      occ.length > 1
        ? confirm(`Release all ${occ.length} guests from Room ${room.number}?`)
        : confirm(`Release ${occ[0].name || "guest"} from Room ${room.number}?`);
    if (!ok) return;
    
    // Release all guests from this room
    occ.forEach(guest => {
      actions.updateGuest(guest.id, { roomNo: "" });
    });
  }

  // Quick status buttons with auto-save
  const quickStatusButtons = [
    { status: "Ready", label: "Ready", color: "green" },
    { status: "Dirty", label: "Dirty", color: "red" },
    { status: "Cleaning", label: "Cleaning", color: "amber" },
    { status: "Out of Service", label: "OOS", color: "gray" }
  ];

  function formatTimeAgo(timestamp) {
    if (!timestamp) return '';
    const now = new Date();
    const time = new Date(timestamp);
    const diffMs = now - time;
    const diffMins = Math.floor(diffMs / 60000);
    
    if (diffMins < 1) return 'just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    return `${Math.floor(diffMins / 60)}h ago`;
  }

  return (
    <section className="card" data-view="rooms">
      <header className="view-head">
        <h2>Rooms Management</h2>
        <div className="row">
          <div className={`sync-indicator ${syncStatus}`}>
            {syncStatus === 'syncing' && '🔄 Saving...'}
            {syncStatus === 'synced' && `✅ ${unsavedChanges ? 'Unsaved changes' : `Saved ${formatTimeAgo(lastSaved)}`}`}
            {syncStatus === 'error' && '❌ Sync Failed'}
          </div>
          {unsavedChanges && (
            <button className="btn save-btn" onClick={forceSave}>
              💾 Save Now
            </button>
          )}
          <button className="btn ghost" onClick={refresh}>Refresh</button>
          <button className="btn primary" onClick={openNew}>+ Add Room</button>
        </div>
      </header>

      {/* filters + counters */}
      <div className="panel">
        <div className="row wrap">
          <div className="counter"><span className="muted">Total</span><strong>{counts.all}</strong></div>
          <div className="counter"><span className="muted">Occupied</span><strong>{counts.occupied}</strong></div>
          <div className="counter"><span className="muted">Ready</span><strong>{counts.ready}</strong></div>
          <div className="counter"><span className="muted">Dirty</span><strong>{counts.dirty}</strong></div>
          <div className="counter"><span className="muted">Cleaning</span><strong>{counts.cleaning}</strong></div>
          <div className="counter"><span className="muted">OOS</span><strong>{counts.oos}</strong></div>

          <div style={{ flex: 1 }} />
          <input
            className="input"
            placeholder="Search room / type / floor…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            style={{ maxWidth: 280 }}
          />
          <select
            className="input"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            {["All", ...STATUS_OPTIONS].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
      </div>

      {/* table */}
      <div className="panel">
        <table className="table">
          <thead>
            <tr>
              <th>Room</th>
              <th>Guest (in-house)</th>
              <th>Type</th>
              <th>Floor</th>
              <th className="r">Rent</th>
              <th>Status</th>
              <th className="r">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((r) => {
              const occ = roomOccupants.get(String(r.number)) || [];
              const isOcc = occ.length > 0;
              const currentGuests = occ.map((g) => g.name || "-").join(", ");
              return (
                <tr key={r.id}>
                  <td>
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <strong>{r.number}</strong>
                      {isOcc && <span className="pill blue">Occupied</span>}
                    </div>
                  </td>
                  <td>{currentGuests || <span className="muted">—</span>}</td>
                  <td>{r.type || "-"}</td>
                  <td>{r.floor || "-"}</td>
                  <td className="r">{`Rs ${num(r.rent).toLocaleString()}`}</td>
                  <td>
                    <div className="row">
                      <span className={statusBadgeClass(r.status)}>{r.status}</span>
                      <select
                        className="input mini"
                        value={r.status || "Ready"}
                        onChange={(e) => setStatus(r, e.target.value)}
                      >
                        {STATUS_OPTIONS.map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                  </td>
                  <td className="r">
                    {/* row 1: housekeeping quick set */}
                    <div className="row">
                      {quickStatusButtons.map((btn) => (
                        <button 
                          key={btn.status}
                          className={`btn xs ghost ${btn.status === r.status ? 'active' : ''}`}
                          onClick={() => setStatus(r, btn.status)}
                          data-color={btn.color}
                        >
                          {btn.label}
                        </button>
                      ))}
                    </div>
                    {/* row 2: assignment controls */}
                    <div className="row" style={{ marginTop: 6, justifyContent: "flex-end" }}>
                      <select
                        className="input mini"
                        value={assignSel[r.id] || ""}
                        onChange={(e) => setAssignSel((s) => ({ ...s, [r.id]: e.target.value }))}
                        style={{ minWidth: 180 }}
                        title="Select guest to assign to this room"
                      >
                        <option value="">— Select guest —</option>
                        {inHouseGuests.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.name} {g.roomNo ? `· R${g.roomNo}` : ""}
                          </option>
                        ))}
                      </select>
                      <button className="btn xs" onClick={() => assignToRoom(r)}>Assign</button>
                      <button className="btn xs ghost" onClick={() => releaseRoom(r)}>Release</button>
                      <button className="btn xs" onClick={() => openEdit(r)}>Edit</button>
                      <button className="btn xs ghost danger" onClick={() => removeRoom(r)}>Remove</button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={7} className="tc muted">
                  No rooms match the current filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {open && (
        <Modal title={editing ? "Edit Room" : "Add Room"} onClose={() => setOpen(false)}>
          <div className="stack">
            <div className="inline-3">
              <div>
                <label>Room Number *</label>
                <input
                  className="input"
                  value={form.number}
                  onChange={(e) => setForm((f) => ({ ...f, number: e.target.value }))}
                  placeholder="101"
                />
              </div>
              <div>
                <label>Type</label>
                <input
                  className="input"
                  value={form.type}
                  onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}
                  placeholder="Deluxe"
                />
              </div>
              <div>
                <label>Floor</label>
                <input
                  className="input"
                  value={form.floor}
                  onChange={(e) => setForm((f) => ({ ...f, floor: e.target.value }))}
                  placeholder="1"
                />
              </div>
            </div>

            <div className="inline-3">
              <div>
                <label>Rent (per night)</label>
                <input
                  className="input"
                  type="number"
                  min="0"
                  value={form.rent}
                  onChange={(e) => setForm((f) => ({ ...f, rent: e.target.value }))}
                  placeholder="5000"
                />
              </div>
              <div>
                <label>Status</label>
                <select
                  className="input"
                  value={form.status}
                  onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
                >
                  {STATUS_OPTIONS.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div>
                <label>Note</label>
                <input
                  className="input"
                  value={form.note}
                  onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
                  placeholder="Additional notes..."
                />
              </div>
            </div>

            <div className="row" style={{ justifyContent: "flex-end" }}>
              <button className="btn ghost" onClick={() => setOpen(false)}>Cancel</button>
              <button className="btn primary" onClick={saveRoom}>
                {editing ? "Save Changes" : "Add Room"}
              </button>
            </div>
          </div>
        </Modal>
      )}

      <style>{`
        [data-view="rooms"]{
          --b:#e5e7eb;
          --muted:#6b7280;
          --bg:#fff;
          --shadow:0 12px 28px rgba(2,8,23,.06),0 2px 6px rgba(2,8,23,.04);
          --green:#10b981;
          --red:#ef4444;
          --amber:#f59e0b;
          --blue:#3b82f6;
          --gray:#6b7280;
          --primary:#0b3b77;
        }

        .view-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;flex-wrap:wrap;gap:12px}
        .card{background:#fff;border:1px solid var(--b);border-radius:14px;box-shadow:var(--shadow);padding:20px;margin:20px}
        .panel{background:#fff;border:1px solid var(--b);border-radius:14px;box-shadow:var(--shadow);padding:16px;margin-top:12px}
        .row{display:flex;gap:8px;align-items:center}
        .row.wrap{flex-wrap:wrap}
        .btn{height:34px;border:1px solid var(--b);border-radius:8px;background:#fff;font-weight:600;cursor:pointer;padding:0 12px;transition:all 0.2s ease}
        .btn.primary{background:var(--primary);color:white;border-color:var(--primary)}
        .btn.save-btn{background:#f59e0b;color:white;border-color:#f59e0b;animation:pulse 2s infinite}
        .btn.ghost{background:#f8fafc}
        .btn.ghost.danger{color:#dc2626}
        .btn.xs{height:28px;font-size:12px;padding:0 8px}
        .btn.xs.active{font-weight:800;transform:scale(1.05)}
        .btn.xs[data-color="green"].active{background:var(--green);color:white;border-color:var(--green)}
        .btn.xs[data-color="red"].active{background:var(--red);color:white;border-color:var(--red)}
        .btn.xs[data-color="amber"].active{background:var(--amber);color:white;border-color:var(--amber)}
        .btn.xs[data-color="gray"].active{background:var(--gray);color:white;border-color:var(--gray)}
        .input{height:36px;border:1px solid var(--b);border-radius:8px;background:#f9fafb;padding:0 10px;font-size:14px}
        .input.mini{height:30px;font-size:12px}
        .muted{color:var(--muted)} .tc{text-align:center} .r{text-align:right}
        .counter{display:flex;flex-direction:column;min-width:80px;align-items:center;padding:8px;background:#f8fafc;border-radius:8px}
        .counter strong{font-size:18px;font-weight:700}
        .counter .muted{font-size:12px}
        .table{width:100%;border-collapse:separate;border-spacing:0;font-size:14px}
        .table thead th{background:#f8fafc;border-bottom:1px solid var(--b);padding:12px;text-align:left;font-weight:600}
        .table td{padding:12px;border-bottom:1px solid var(--b);vertical-align:top}

        .pill{border:1px solid;border-radius:999px;padding:4px 8px;font-weight:700;font-size:11px;display:inline-block}
        .pill.green{background:#ecfdf5;border-color:#a7f3d0;color:#065f46}
        .pill.red{background:#fef2f2;border-color:#fecaca;color:#991b1b}
        .pill.amber{background:#fffbeb;border-color:#fde68a;color:#92400e}
        .pill.gray{background:#f3f4f6;border-color:#e5e7eb;color:#374151}
        .pill.blue{background:#eef2ff;border-color:#c7d2fe;color:#1e40af}

        .modal-bd{position:fixed;inset:0;background:rgba(2,8,23,.45);display:flex;align-items:center;justify-content:center;padding:20px;z-index:50}
        .modal{background:#fff;border-radius:12px;border:1px solid var(--b);box-shadow:var(--shadow);max-width:600px;width:100%}
        .modal-head{display:flex;align-items:center;justify-content:space-between;padding:16px 20px;border-bottom:1px solid var(--b)}
        .stack{display:flex;flex-direction:column;gap:16px;padding:20px}
        .inline-3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:16px}

        /* Sync indicator */
        .sync-indicator {
          font-size: 12px;
          padding: 6px 12px;
          border-radius: 6px;
          background: #f8fafc;
          border: 1px solid #e5e7eb;
          font-weight: 600;
        }
        .sync-indicator.syncing {
          background: #fffbeb;
          border-color: #fde68a;
          color: #92400e;
        }
        .sync-indicator.synced {
          background: #ecfdf5;
          border-color: #a7f3d0;
          color: #065f46;
        }
        .sync-indicator.error {
          background: #fef2f2;
          border-color: #fecaca;
          color: #991b1b;
        }

        @keyframes pulse {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.02); }
        }

        /* Responsive */
        @media (max-width: 900px){ 
          .inline-3{grid-template-columns:1fr} 
          .view-head{flex-direction:column;align-items:flex-start}
        }

        @media (max-width: 768px){
          .table{font-size:12px}
          .btn.xs{font-size:11px;padding:0 6px}
          .input.mini{min-width:120px}
          .card{margin:10px;padding:16px}
        }
      `}</style>
    </section>
  );
}

/* ---------------- modal ---------------- */
function Modal({ title, onClose, children }) {
  return (
    <div className="modal-bd" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <strong>{title}</strong>
          <button className="btn ghost" onClick={onClose}>
            Close
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}