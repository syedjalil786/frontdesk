// src/features/activity/ActivityLogView.jsx
import { useMemo, useState } from "react";
import { useStore } from "../../lib/store";

/**
 * ActivityLogView
 * - Shows ALL actions (orders, payments, guests, rooms, arrivals, expenses, users)
 * - Includes DELETED actions (ORDER_DELETE, PAYMENT_DELETE, GUEST_DELETE, etc.)
 * - Owner and staff both see the acting user's name/role for every entry
 * - Filters: date range, user, entity, action class, free-text
 * - Minimal UI matching the rest of the app
 */

const onlyD = (s) => (s || "").slice(0, 10);
const fmtDT = (iso) => {
  if (!iso) return "-";
  try {
    const d = new Date(iso);
    return d.toLocaleString();
  } catch {
    return iso;
  }
};

function classifyAction(a = "") {
  const A = a.toUpperCase();
  if (A.includes("DELETE")) return "delete";
  if (A.includes("CREATE") || A.includes("_ADD")) return "create";
  if (A.includes("UPDATE") || A.includes("EDIT") || A.includes("CHANGE")) return "update";
  // specials we emit from the store (check-in/out, room ops, status)
  if (
    A.includes("CHECK_IN") || A.includes("CHECK- IN") ||
    A.includes("CHECK_OUT") || A.includes("CHECK- OUT") ||
    A.includes("ROOM_STATUS") || A.includes("ROOM_ASSIGN") ||
    A.includes("ROOM_MARK_CLEAN") || A.includes("ROOM_MARK_DIRTY")
  ) return "special";
  return "other";
}

function prettyAction(a = "") {
  return a.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function prettyEntity(e = "") {
  const map = {
    guests: "Guest",
    orders: "Order",
    payments: "Payment",
    expenses: "Expense",
    rooms: "Room",
    arrivals: "Arrival",
    users: "User",
  };
  return map[e] || (e ? e[0].toUpperCase() + e.slice(1) : "-");
}

export default function ActivityLogView() {
  const { data, refresh, isOwner } = useStore();

  const raw = data?.activity || [];

  const [q, setQ] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [userF, setUserF] = useState("all");
  const [entityF, setEntityF] = useState("all");
  const [actionF, setActionF] = useState("all");
  const [limit, setLimit] = useState(500);

  // Distinct users in the activity feed (for filter dropdown)
  const users = useMemo(() => {
    const set = new Map();
    for (const a of raw) {
      const key = (a.userId || "") + "|" + (a.userName || "");
      if (!set.has(key)) set.set(key, { userId: a.userId || "", userName: a.userName || "", userRole: a.userRole || "" });
    }
    return Array.from(set.values());
  }, [raw]);

  const entities = useMemo(() => {
    const defaults = ["guests", "orders", "payments", "expenses", "rooms", "arrivals", "users"];
    // include any custom entity strings we might have emitted
    const seen = new Set(defaults);
    for (const a of raw) if (a.entity && !seen.has(a.entity)) seen.add(a.entity);
    return Array.from(seen);
  }, [raw]);

  const rows = useMemo(() => {
    let list = raw.slice(); // newest first (store prepends)
    // date filter
    if (from || to) {
      list = list.filter((a) => {
        const d = onlyD(a.at);
        if (from && d < from) return false;
        if (to && d > to) return false;
        return true;
      });
    }
    // user filter
    if (userF !== "all") {
      list = list.filter((a) => {
        const key = (a.userId || "") + "|" + (a.userName || "");
        return key === userF;
      });
    }
    // entity filter
    if (entityF !== "all") list = list.filter((a) => a.entity === entityF);
    // action class filter
    if (actionF !== "all") list = list.filter((a) => classifyAction(a.action) === actionF);
    // free-text search
    const qq = (q || "").trim().toLowerCase();
    if (qq) {
      list = list.filter((a) => {
        const blob = [
          a.action,
          a.entity,
          a.ref,
          a.userName,
          a.userRole,
          a?.meta?.guestName,
          a?.meta?.roomNo,
          a?.meta?.amount,
          a?.meta?.method,
          a?.meta?.status,
          a?.meta?.note,
          a?.meta?.fromRoom,
          a?.meta?.toRoom,
          a?.meta?.checkInDate,
          a?.meta?.checkOutDate,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return blob.includes(qq);
      });
    }
    // clamp length
    if (limit && Number.isFinite(+limit)) list = list.slice(0, +limit);
    return list;
  }, [raw, from, to, userF, entityF, actionF, q, limit]);

  return (
    <section className="card" data-view="activity">
      <header className="view-head">
        <h2>Activity Log</h2>
        <div className="row">
          <input
            className="input"
            placeholder="Search…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <input
            className="input"
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            title="From"
          />
          <input
            className="input"
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            title="To"
          />
          <select
            className="input"
            value={entityF}
            onChange={(e) => setEntityF(e.target.value)}
            title="Entity"
          >
            <option value="all">All Entities</option>
            {entities.map((e) => (
              <option key={e} value={e}>
                {prettyEntity(e)}
              </option>
            ))}
          </select>
          <select
            className="input"
            value={actionF}
            onChange={(e) => setActionF(e.target.value)}
            title="Action"
          >
            <option value="all">Any Action</option>
            <option value="create">Create</option>
            <option value="update">Update</option>
            <option value="delete">Delete</option>
            <option value="special">Special</option>
            <option value="other">Other</option>
          </select>
          <select
            className="input"
            value={userF}
            onChange={(e) => setUserF(e.target.value)}
            title={isOwner() ? "All users (Owner sees all)" : "All users"}
          >
            <option value="all">{isOwner() ? "All Users (Owner)" : "All Users"}</option>
            {users.map((u) => {
              const key = (u.userId || "") + "|" + (u.userName || "");
              return (
                <option key={key} value={key}>
                  {u.userName || "Anonymous"}
                  {u.userRole ? ` · ${u.userRole}` : ""}
                </option>
              );
            })}
          </select>
          <select
            className="input"
            value={String(limit)}
            onChange={(e) => setLimit(Number(e.target.value))}
            title="Shown"
          >
            <option value="200">200</option>
            <option value="500">500</option>
            <option value="1000">1000</option>
          </select>
          <button className="btn" onClick={refresh}>
            Refresh
          </button>
        </div>
      </header>

      <section className="panel">
        <div className="panel-head">
          <strong>Latest Activity</strong>
          <span className="muted">{rows.length} shown</span>
        </div>

        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Time</th>
                <th>User</th>
                <th>Action</th>
                <th>Entity</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => {
                const kind = classifyAction(a.action);
                const chip =
                  kind === "delete"
                    ? "chip del"
                    : kind === "create"
                    ? "chip add"
                    : kind === "update"
                    ? "chip upd"
                    : kind === "special"
                    ? "chip sp"
                    : "chip";
                const meta = a.meta || {};
                const room =
                  meta.roomNo != null && meta.roomNo !== ""
                    ? ` · Room ${meta.roomNo}`
                    : "";
                const guest = meta.guestName
                  ? `Guest: ${meta.guestName}${room}`
                  : a.ref
                  ? a.ref + (room ? ` · ${room}` : "")
                  : "-";

                const extras = [];
                if (meta.amount != null) extras.push(`Amount: ${meta.amount}`);
                if (meta.method) extras.push(`Method: ${meta.method}`);
                if (meta.status) extras.push(`Status: ${meta.status}`);
                if (meta.note) extras.push(`Note: ${meta.note}`);
                if (meta.fromRoom != null || meta.toRoom != null)
                  extras.push(
                    `Room Change: ${meta.fromRoom || "-"} → ${meta.toRoom || "-"}`
                  );
                if (meta.checkInDate) extras.push(`Check-in: ${onlyD(meta.checkInDate)}`);
                if (meta.checkOutDate)
                  extras.push(`Check-out: ${onlyD(meta.checkOutDate)}`);

                return (
                  <tr key={a.id}>
                    <td>{fmtDT(a.at)}</td>
                    <td>
                      <div className="usercell">
                        <div className="uname">{a.userName || "Anonymous"}</div>
                        <div className="urole">{a.userRole || ""}</div>
                      </div>
                    </td>
                    <td>
                      <span className={chip}>{prettyAction(a.action)}</span>
                    </td>
                    <td>{prettyEntity(a.entity)}</td>
                    <td>
                      <div className="ref">{guest}</div>
                      {extras.length > 0 && (
                        <div className="meta">{extras.join(" · ")}</div>
                      )}
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={5} className="tc muted">
                    No activity
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <style>{css}</style>
    </section>
  );
}

const css = `
[data-view="activity"]{--b:#e5e7eb;--muted:#6b7280}
.view-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}
.row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.btn{height:34px;border:1px solid var(--b);border-radius:10px;background:#fff;padding:0 12px;font-weight:700;cursor:pointer}
.input{height:34px;border:1px solid var(--b);border-radius:10px;background:#f9fafb;padding:0 10px}
.card{background:#fff;border:1px solid var(--b);border-radius:14px;box-shadow:0 8px 24px rgba(2,8,23,.06);padding:12px}

.panel{background:#fff;border:1px solid var(--b);border-radius:12px;box-shadow:0 2px 4px rgba(0,0,0,.04);padding:12px}
.panel-head{display:flex;align-items:center;gap:10px;margin-bottom:8px}
.table-wrap{overflow:auto;border:1px solid var(--b);border-radius:12px}
.table{width:100%;border-collapse:separate;border-spacing:0}
.table thead th{background:#f8fafc;border-bottom:1px solid var(--b);padding:8px 10px;text-align:left;font-weight:700}
.table td{padding:8px 10px;border-bottom:1px solid var(--b)}
.tc{text-align:center}.r{text-align:right}
.muted{color:var(--muted)}

.usercell .uname{font-weight:700}
.usercell .urole{font-size:12px;color:var(--muted)}

.chip{display:inline-block;padding:4px 8px;border-radius:999px;border:1px solid var(--b);background:#fff;font-weight:700;font-size:12px}
.chip.add{background:#ecfdf5;border-color:#10b981;color:#065f46}
.chip.upd{background:#eff6ff;border-color:#3b82f6;color:#1e3a8a}
.chip.del{background:#fef2f2;border-color:#ef4444;color:#7f1d1d}
.chip.sp{background:#f5f3ff;border-color:#8b5cf6;color:#3b0764}

.ref{font-weight:700}
.meta{font-size:12px;color:#4b5563;margin-top:2px}
`;
