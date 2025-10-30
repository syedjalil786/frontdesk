// src/features/dashboard/DashboardView.jsx
import { useMemo, useState } from "react";
import { useStore } from "../../lib/store";

/* ---------------- helpers ---------------- */
const d10 = (d = new Date()) =>
  new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const t5 = (d = new Date()) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
const today = () => d10();
const onlyD = (x) => (x || "").slice(0, 10);
const num = (x) => Number(x || 0);
const uniq = (arr) => Array.from(new Set(arr));
const sum = (arr, pluck) => (arr || []).reduce((t, v) => t + num(pluck ? pluck(v) : v), 0);
const id8 = () => Math.random().toString(36).slice(2, 10);

const daysBack = (n) => {
  const arr = [];
  const base = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(base);
    d.setDate(base.getDate() - i);
    arr.push(d10(d));
  }
  return arr;
};

const stayedOn = (g, dayISO) => {
  if (!g) return false;
  const inD = onlyD(g.checkInDate);
  const outD = onlyD(g.checkOutDate) || null;
  if (!inD) return false;
  return dayISO >= inD && (!outD || dayISO < outD);
};

function guestFinance(data, g) {
  const toISO = g.checkedOut ? onlyD(g.checkOutDate) : today();
  const nights = Math.max(
    1,
    Math.floor((new Date(toISO + "T00:00:00") - new Date(onlyD(g.checkInDate) + "T00:00:00")) / 86400000)
  );
  const room = nights * num(g.roomRent);
  const orders = sum(
    (data.orders || []).filter((o) => o.guestId === g.id),
    (o) => o.amount ?? o.total ?? num(o.qty) * num(o.rate)
  );
  const paid = sum(
    (data.payments || []).filter((p) => p.guestId === g.id),
    (p) => p.amount ?? p.total
  );
  const total = room + orders;
  return { room, orders, paid, total, due: Math.max(0, total - paid) };
}

/* tiny filled-area path for simple trend chart */
function areaPath(values, w, h, pad = 4) {
  const n = values.length;
  if (!n) return "";
  const max = Math.max(1, ...values);
  const step = (w - pad * 2) / Math.max(1, n - 1);
  const scaleY = (v) => h - pad - (v / max) * (h - pad * 2);

  let d = `M ${pad},${h - pad} L ${pad},${scaleY(values[0])} `;
  for (let i = 1; i < n; i++) d += `L ${pad + step * i},${scaleY(values[i])} `;
  d += `L ${pad + step * (n - 1)},${h - pad} Z`;
  return d;
}

/* ---------------- component ---------------- */
export default function DashboardView() {
  const { data, money, refresh } = useStore();

  const rooms = data?.rooms || [];
  const guests = data?.guests || [];
  const orders = data?.orders || [];
  const payments = data?.payments || [];
  const arrivals = data?.arrivals || [];
  const settings = data?.settings || {};

  /* ---------- quick navigate that pre-refreshes ---------- */
  const go = (to) => {
    try { typeof refresh === "function" && refresh(); } catch (_) {}
    window.location.assign(to);
  };

  /* ---------- top cards counts ---------- */
  const counts = useMemo(() => {
    const inHouse = guests.filter((g) => !g.checkedOut);
    const occupiedRooms = uniq(inHouse.map((g) => g.roomNo).filter(Boolean));
    const totalRooms = rooms.length || 0;

    const arrivalsToday = (arrivals || []).filter(
      ( a ) => (a.status ?? "scheduled") !== "cancelled" && onlyD(a.etaDate) === today()
    ).length;

    const departuresToday = guests.filter(
      (g) => !g.checkedOut && onlyD(g.checkOutDate) === today()
    ).length;

    const checkedOutToday = guests.filter(
      (g) => g.checkedOut && onlyD(g.checkOutDate) === today()
    ).length;

    const dirty = rooms.filter((r) =>
      String(r.status || "").toLowerCase().includes("dirty")
    ).length;
    const ooo = rooms.filter((r) =>
      ["oos", "out", "maintenance", "repair"].some((k) =>
        String(r.status || "").toLowerCase().includes(k)
      )
    ).length;

    const available = Math.max(0, totalRooms - occupiedRooms.length - ooo);

    return {
      arrivalsToday,
      inHouse: inHouse.length,
      departuresToday,
      checkedOutToday,
      roomStatus: {
        occupied: occupiedRooms.length,
        available,
        dirty,
        maintenance: ooo,
        total: totalRooms,
      },
      nightSummary: {
        occupied: inHouse.length,
        available,
      },
    };
  }, [guests, rooms, arrivals]);

  /* ---------- KPIs ---------- */
  const kpis = useMemo(() => {
    const inHouse = guests.filter((g) => !g.checkedOut);
    const occupiedRooms = uniq(inHouse.map((g) => g.roomNo).filter(Boolean));
    const totalRooms = rooms.length || 0;
    const occupancyPct =
      totalRooms > 0 ? Math.round((occupiedRooms.length / totalRooms) * 100) : 0;

    const outstanding = sum(inHouse, (g) => guestFinance(data, g).due);
    const overdue = inHouse.filter((g) => g.checkOutDate && onlyD(g.checkOutDate) < today()).length;

    const tonight = today();
    const tonightRooms = sum(inHouse.filter((g) => stayedOn(g, tonight)), (g) => num(g.roomRent));
    const revPar = totalRooms > 0 ? tonightRooms / totalRooms : 0;

    return {
      inHouse: inHouse.length,
      occupancy: { used: occupiedRooms.length, total: totalRooms, pct: occupancyPct },
      outstanding,
      overdue,
      revPar,
    };
  }, [data, rooms, guests]);

  /* ---------- Trend ---------- */
  const trend = useMemo(() => {
    const days = daysBack(14);
    const dayMap = {};
    days.forEach((d) => (dayMap[d] = { date: d, room: 0, orders: 0, payments: 0, total: 0 }));

    guests.forEach((g) => {
      days.forEach((d) => {
        if (stayedOn(g, d)) dayMap[d].room += num(g.roomRent);
      });
    });

    orders.forEach((o) => {
      const d = onlyD(o.date || o.createdAt);
      if (dayMap[d]) dayMap[d].orders += num(o.amount ?? o.total ?? num(o.qty) * num(o.rate));
    });

    payments.forEach((p) => {
      const d = onlyD(p.date || p.createdAt);
      if (dayMap[d]) dayMap[d].payments += num(p.amount ?? p.total);
    });

    const list = days.map((d) => {
      const x = dayMap[d];
      x.total = x.room + x.orders;
      return x;
    });

    return {
      list,
      totals: {
        room: sum(list, (x) => x.room),
        orders: sum(list, (x) => x.orders),
        payments: sum(list, (x) => x.payments),
        total: sum(list, (x) => x.total),
      },
    };
  }, [guests, orders, payments]);

  const chartVals = trend.list.map((x) => x.total);
  const chartPath = useMemo(() => areaPath(chartVals, 720, 160), [chartVals]);

  /* ---------- Watchlist ---------- */
  const watchlist = useMemo(() => {
    const list = guests
      .filter((g) => !g.checkedOut)
      .map((g) => ({ g, f: guestFinance(data, g) }))
      .filter((x) => x.f.due > 0)
      .sort((a, b) => b.f.due - a.f.due)
      .slice(0, 5);
    return list;
  }, [guests, data]);

  /* ---------- Departures Today table ---------- */
  const departuresTodayTable = useMemo(
    () =>
      guests
        .filter((g) => !g.checkedOut && onlyD(g.checkOutDate) === today())
        .sort((a, b) => String(a.roomNo || "").localeCompare(String(b.roomNo || ""))),
    [guests]
  );

  const $ = (v) => (typeof money === "function" ? money(v) : `Rs ${num(v).toLocaleString()}`);

  /* ---------- NEW RESERVATION (same model as Check-In's "Record Arrival") ---------- */
  const [reservationOpen, setReservationOpen] = useState(false);
  const [reservation, setReservation] = useState(() => ({
    id: id8(),
    name: "",
    fatherName: "",
    mobile: "",
    address: "",
    idType: "ID Card",
    nic: "",
    passportNo: "",
    roomNo: "",
    roomRent: "",
    etaDate: d10(),
    etaTime: t5(),
    advance: "",
    note: "",
    additionalGuests: [{ id: id8(), name: "", fatherName: "", idNo: "", phone: "" }],
    attachments: [],
    createdAt: new Date().toISOString(),
    reminded: false,
    reminderAt: "",
    status: "scheduled",
  }));

  const { update } = useStore();

  const resetReservation = () =>
    setReservation({
      id: id8(),
      name: "",
      fatherName: "",
      mobile: "",
      address: "",
      idType: "ID Card",
      nic: "",
      passportNo: "",
      roomNo: "",
      roomRent: "",
      etaDate: d10(),
      etaTime: t5(),
      advance: "",
      note: "",
      additionalGuests: [{ id: id8(), name: "", fatherName: "", idNo: "", phone: "" }],
      attachments: [],
      createdAt: new Date().toISOString(),
      reminded: false,
      reminderAt: "",
      status: "scheduled",
    });

  function saveReservation() {
    if (!reservation.name?.trim()) return alert("Enter guest name");
    if (!reservation.roomNo?.trim()) return alert("Select desired room");

    const rec = {
      ...reservation,
      roomRent: num(reservation.roomRent),
      advance: num(reservation.advance),
    };

    update((draft) => {
      draft.arrivals = [rec, ...(draft.arrivals || [])];
    });

    setReservationOpen(false);
    resetReservation();
    alert("Reservation recorded.");
  }

  /* ---------- UI ---------- */
  return (
    <section className="dash" data-view="dashboard">
      <header className="dash-head">
        <div className="brand">
          <div className="title">Smart Dashboard</div>
          <div className="muted">{settings?.propertyName || "Hotel"}</div>
        </div>
        <div className="head-actions">
          <button className="btn" onClick={() => go("/check-in")}>Check In</button>
          <button className="btn" onClick={() => go("/in-house")}>In House</button>
          <button className="btn" onClick={() => go("/payments")}>Payments</button>
          <button className="btn" onClick={() => go("/rooms")}>Rooms</button>
          <button className="btn ghost" onClick={() => refresh()}>Refresh</button>
        </div>
      </header>

      {/* ---- Clickable Card Grid ---- */}
      <div className="cardGrid">
        <Card title="Arrivals" value={counts.arrivalsToday} icon="⤴" onClick={() => go("/check-in")} />
        <Card title="Inhouse" value={counts.inHouse} icon="🏢" onClick={() => go("/in-house")} />
        <Card title="Departures" value={counts.departuresToday} icon="⤵" onClick={() => go("/check-out")} />
        <Card title="Checked Out" value={counts.checkedOutToday} icon="↩" onClick={() => go("/check-out")} />

        <div className="card status">
          <div className="card-title">Room Status</div>
          <div className="statusRow">
            <Badge icon="🛏" label={counts.roomStatus.occupied} />
            <Badge icon="✅" label={counts.roomStatus.available} />
            <Badge icon="🧹" label={counts.roomStatus.dirty} />
            <Badge icon="🛠" label={counts.roomStatus.maintenance} />
          </div>
          <div className="muted tiny">Total Rooms: {counts.roomStatus.total}</div>
        </div>

        <div className="card status">
          <div className="card-title">Night Summary</div>
          <div className="ns">
            <div className="nsItem"><span className="dot blue" /> {counts.nightSummary.occupied} <span className="muted tiny">Occupied</span></div>
            <div className="nsItem"><span className="dot green" /> {counts.nightSummary.available} <span className="muted tiny">Available</span></div>
          </div>
        </div>

        {/* New Reservation opens a reservation/arrival modal here */}
        <Card title="New Reservation" value="+" icon="📅" onClick={() => setReservationOpen(true)} />
        {/* POS renamed to Orders */}
        <Card title="Orders" value="" icon="🧾" onClick={() => go("/orders")} />
        <Card title="New Checkin" value="" icon="🏠" onClick={() => go("/check-in")} />
      </div>

      {/* KPIs */}
      <div className="kpis">
        <div className="kpi">
          <div className="kpi-title">In House</div>
          <div className="kpi-value">{kpis.inHouse}</div>
          <div className="kpi-foot muted">
            Arrivals {guests.filter(g => !g.checkedOut && onlyD(g.checkInDate) === today()).length} ·
            Departures {counts.departuresToday}
          </div>
        </div>

        <div className="kpi">
          <div className="kpi-title">Occupancy</div>
          <div className="kpi-value">
            {kpis.occupancy.used}/{kpis.occupancy.total} ({kpis.occupancy.pct}%)
          </div>
          <div className="kpi-foot muted">Unique rooms occupied today</div>
        </div>

        <div className="kpi warn">
          <div className="kpi-title">Outstanding Dues</div>
          <div className="kpi-value">{$(kpis.outstanding)}</div>
          <div className="kpi-foot muted">Across checked-in guests</div>
        </div>

        <div className="kpi">
          <div className="kpi-title">Overdue Checkouts</div>
          <div className="kpi-value">{kpis.overdue}</div>
          <div className="kpi-foot muted">Past expected date</div>
        </div>

        <div className="kpi">
          <div className="kpi-title">RevPAR (today)</div>
          <div className="kpi-value">{$(kpis.revPar)}</div>
          <div className="kpi-foot muted">Per available room</div>
        </div>
      </div>

      {/* Trend + Watchlist */}
      <div className="row">
        <section className="panel">
          <div className="panel-head">
            <strong>Revenue Trend (last 14 days)</strong>
            <div className="muted tiny">
              Total {$(trend.totals.total)} · Room {$(trend.totals.room)} · Orders {$(trend.totals.orders)}
            </div>
          </div>

          <svg viewBox="0 0 760 180" className="chart">
            <defs>
              <linearGradient id="g1" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="#60a5fa" stopOpacity="0.8" />
                <stop offset="100%" stopColor="#60a5fa" stopOpacity="0.05" />
              </linearGradient>
            </defs>
            <path d={chartPath} fill="url(#g1)" stroke="#3b82f6" strokeWidth="2" />
            {trend.list.map((d, i) => (
              <text key={d.date} x={16 + (720 / Math.max(1, chartVals.length - 1)) * i} y="174" className="tick">
                {d.date.slice(5)}
              </text>
            ))}
          </svg>
        </section>

        <section className="panel">
          <div className="panel-head">
            <strong>Due Watchlist</strong>
            <div className="muted tiny">Top 5 in-house dues</div>
          </div>

          <table className="table mini">
            <thead>
              <tr><th>Guest</th><th>Room</th><th className="r">Due</th><th className="r">Action</th></tr>
            </thead>
            <tbody>
              {watchlist.length === 0 ? (
                <tr><td colSpan={4} className="muted tc">No dues 🎉</td></tr>
              ) : watchlist.map(({ g, f }) => (
                <tr key={g.id}>
                  <td>{g.name}</td>
                  <td>{g.roomNo || "-"}</td>
                  <td className="r">{$(f.due)}</td>
                  <td className="r"><button className="btn xs" onClick={() => go("/payments")}>Pay</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>

      {/* Departures + Activity */}
      <div className="row">
        <section className="panel">
          <div className="panel-head"><strong>Departures Today</strong></div>
          <table className="table mini">
            <thead><tr><th>Guest</th><th>Room</th><th>Out</th><th className="r">Status</th></tr></thead>
            <tbody>
              {departuresTodayTable.length === 0 ? (
                <tr><td colSpan={4} className="muted tc">No departures</td></tr>
              ) : departuresTodayTable.map((g) => (
                <tr key={g.id}>
                  <td>{g.name}</td>
                  <td>{g.roomNo || "-"}</td>
                  <td>{onlyD(g.checkOutDate)}</td>
                  <td className="r"><span className="pill">Checked-In</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="panel">
          <div className="panel-head"><strong>Recent Activity</strong></div>
          <table className="table mini">
            <thead><tr><th>Date</th><th>Type</th><th>Ref/Guest</th><th className="r">Amount</th></tr></thead>
            <tbody>
              {orders.length + payments.length + guests.length === 0 ? (
                <tr><td colSpan={4} className="muted tc">No recent items</td></tr>
              ) : ([
                ...payments.map((p) => ({ t: p.createdAt || p.date, type: "Payment", ref: p.ref || "", who: p.guestName, amount: num(p.amount ?? p.total) })),
                ...orders.map((o) => ({ t: o.createdAt || o.date, type: "Order", ref: o.item || o.title, who: o.guestName, amount: num(o.amount ?? o.total ?? num(o.qty) * num(o.rate)) })),
                ...guests.flatMap((g) => [
                  g.checkInDate ? { t: g.checkInDate, type: "Check-in", ref: g.roomNo ? `Room ${g.roomNo}` : "", who: g.name, amount: 0 } : null,
                  g.checkedOut && g.checkOutDate ? { t: g.checkOutDate, type: "Check-out", ref: g.roomNo ? `Room ${g.roomNo}` : "", who: g.name, amount: 0 } : null
                ].filter(Boolean)),
              ]).sort((a, b) => String(b.t || "").localeCompare(String(a.t || ""))).slice(0, 12).map((a, i) => (
                <tr key={i}>
                  <td>{onlyD(a.t)}</td>
                  <td>{a.type}</td>
                  <td>{a.ref ? `${a.ref} · ` : ""}{a.who || "-"}</td>
                  <td className="r">{a.amount ? $(a.amount) : "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>

      {/* --- New Reservation Modal (copy of Check-In "Record Arrival") --- */}
      {reservationOpen && (
        <Modal title="New Reservation" onClose={() => setReservationOpen(false)}>
          <div className="stack">
            <div className="inline-3">
              <div>
                <label>Name</label>
                <input className="input" value={reservation.name}
                       onChange={(e) => setReservation((f) => ({ ...f, name: e.target.value }))}/>
              </div>
              <div>
                <label>Father's Name</label>
                <input className="input" value={reservation.fatherName}
                       onChange={(e) => setReservation((f) => ({ ...f, fatherName: e.target.value }))}/>
              </div>
              <div>
                <label>Phone</label>
                <input className="input" value={reservation.mobile}
                       onChange={(e) => setReservation((f) => ({ ...f, mobile: e.target.value }))}/>
              </div>
            </div>

            <div>
              <label>Address</label>
              <input className="input" value={reservation.address}
                     onChange={(e) => setReservation((f) => ({ ...f, address: e.target.value }))}/>
            </div>

            <div className="inline-3">
              <div>
                <label>Room</label>
                <input className="input" value={reservation.roomNo}
                       onChange={(e) => setReservation((f) => ({ ...f, roomNo: e.target.value }))}/>
              </div>
              <div>
                <label>Room Rent</label>
                <input className="input" type="number" value={reservation.roomRent}
                       onChange={(e) => setReservation((f) => ({ ...f, roomRent: e.target.value }))}/>
              </div>
              <div>
                <label>Advance</label>
                <input className="input" type="number" value={reservation.advance}
                       onChange={(e) => setReservation((f) => ({ ...f, advance: e.target.value }))}/>
              </div>
            </div>

            <div className="inline-3">
              <div>
                <label>Expected Date</label>
                <input className="input" type="date" value={reservation.etaDate}
                       onChange={(e) => setReservation((f) => ({ ...f, etaDate: e.target.value }))}/>
              </div>
              <div>
                <label>Expected Time</label>
                <input className="input" type="time" value={reservation.etaTime}
                       onChange={(e) => setReservation((f) => ({ ...f, etaTime: e.target.value }))}/>
              </div>
              <div>
                <label>Note</label>
                <input className="input" value={reservation.note}
                       onChange={(e) => setReservation((f) => ({ ...f, note: e.target.value }))}/>
              </div>
            </div>

            <div className="rowR">
              <button className="btn ghost" onClick={() => setReservationOpen(false)}>Close</button>
              <button className="btn" onClick={saveReservation}>Save Reservation</button>
            </div>
          </div>
        </Modal>
      )}

      <style>{styles}</style>
    </section>
  );
}

/* ---------- small UI pieces ---------- */
function Card({ title, icon, value, onClick }) {
  return (
    <button type="button" className="card clickable" onClick={onClick} title={title}>
      <div className="card-title">{title}</div>
      <div className="card-body">
        <div className="ico">{icon}</div>
        <div className="num">{value}</div>
      </div>
    </button>
  );
}
function Badge({ icon, label }) {
  return (
    <div className="badge">
      <span className="bico">{icon}</span>
      <span className="blbl">{label}</span>
    </div>
  );
}
function Modal({ title, onClose, children }) {
  return (
    <div className="modal-bd" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <strong>{title}</strong>
          <button className="btn ghost" onClick={onClose}>Close</button>
        </div>
        {children}
      </div>
    </div>
  );
}

/* ---------------- styles ---------------- */
const styles = `
[data-view="dashboard"]{--b:#e5e7eb;--muted:#6b7280;--bg:#fff;--shadow:0 12px 28px rgba(2,8,23,.06),0 2px 6px rgba(2,8,23,.04)}
.dash{display:flex;flex-direction:column;gap:12px}
.dash-head{display:flex;align-items:flex-end;justify-content:space-between}
.brand .title{font-weight:900;font-size:22px}
.muted{color:var(--muted)} .tiny{font-size:12px}
.head-actions{display:flex;gap:8px;flex-wrap:wrap}
.btn{height:36px;border:1px solid var(--b);border-radius:10px;background:#fff;padding:0 12px;font-weight:700;cursor:pointer;text-decoration:none;color:#111}
.btn.ghost{background:#f8fafc}
.btn.xs{height:28px;padding:0 10px;font-size:12px}

.cardGrid{display:grid;grid-template-columns: repeat(3, 1fr);gap:16px}
.card{background:var(--bg);border:1px solid var(--b);border-radius:14px;padding:14px;box-shadow:var(--shadow);text-decoration:none;color:#111}
.card.clickable{cursor:pointer}
.card.clickable:hover{transform:translateY(-1px);box-shadow:0 16px 30px rgba(2,8,23,.10),0 2px 8px rgba(2,8,23,.06)}
.card-title{text-align:center;font-weight:800;color:#166534;margin-bottom:8px}
.card-body{display:flex;align-items:center;justify-content:center;gap:10px}
.card .ico{font-size:26px;color:#7c3aed;background:#f0f5ff;border-radius:10px;width:44px;height:44px;display:flex;align-items:center;justify-content:center}
.card .num{font-size:28px;font-weight:900;color:#0b63ff}

.card.status .statusRow{display:flex;justify-content:center;gap:16px;margin:8px 0}
.badge{display:flex;align-items:center;gap:6px;border:1px solid var(--b);border-radius:10px;padding:6px 10px;background:#fff}
.bico{font-size:20px}.blbl{font-weight:800;font-size:18px}
.ns{display:flex;justify-content:center;gap:18px;margin:8px 0}
.nsItem{display:flex;align-items:center;gap:8px;font-weight:800}
.dot{width:10px;height:10px;border-radius:50%;display:inline-block}
.dot.blue{background:#2563eb}.dot.green{background:#16a34a}

.kpis{display:grid;grid-template-columns:repeat(5,1fr);gap:12px}
.kpi{background:var(--bg);border:1px solid var(--b);border-radius:14px;box-shadow:var(--shadow);padding:12px}
.kpi.warn{border-color:#fde68a;background:#fffbeb}
.kpi-title{font-size:12px;color:var(--muted);font-weight:700}
.kpi-value{font-size:28px;font-weight:900;margin:4px 0 2px}
.kpi-foot{font-size:12px}

.row{display:grid;grid-template-columns:2fr 1fr;gap:12px}
.panel{background:var(--bg);border:1px solid var(--b);border-radius:14px;box-shadow:var(--shadow);padding:12px}
.panel-head{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px}

.chart{width:100%;height:180px}
.tick{font-size:10px;fill:#9ca3af;text-anchor:middle}

.table{width:100%;border-collapse:separate;border-spacing:0}
.table thead th{background:#f8fafc;border-bottom:1px solid var(--b);padding:8px 10px;text-align:left}
.table td{padding:8px 10px;border-bottom:1px solid var(--b)}
.r{text-align:right}.tc{text-align:center}
.pill{background:#eef2ff;border:1px solid #c7d2fe;border-radius:999px;padding:4px 8px;font-weight:700;color:#1e40af;font-size:12px}

.modal-bd{position:fixed;inset:0;background:rgba(2,8,23,.45);display:flex;align-items:center;justify-content:center;padding:12px;z-index:50}
.modal{background:#fff;border-radius:12px;border:1px solid var(--b);box-shadow:var(--shadow);max-width:920px;width:100%}
.modal-head{display:flex;align-items:center;justify-content:space-between;padding:10px 12px;border-bottom:1px solid var(--b)}

.stack{display:flex;flex-direction:column;gap:12px}
.inline-3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px}
.input{height:36px;border:1px solid var(--b);border-radius:10px;background:#f9fafb;padding:0 10px}
.rowR{display:flex;justify-content:flex-end;gap:8px}

@media (max-width:1200px){
  .kpis{grid-template-columns:repeat(3,1fr)}
  .row{grid-template-columns:1fr}
}
@media (max-width:960px){ .cardGrid{grid-template-columns: repeat(2, 1fr)} }
@media (max-width:640px){
  .cardGrid{grid-template-columns: 1fr}
  .kpis{grid-template-columns:1fr 1fr}
  .inline-3{grid-template-columns:1fr}
}
`;
