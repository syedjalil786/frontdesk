// src/features/reports/ReportsView.jsx
import { useMemo, useState } from "react";
import { useStore } from "../../lib/store";

/**
 * ReportsView
 * - Adds a Sales Report: stays (nights), orders income, payments received, dues
 * - Has date range filters; defaults to all-time if empty
 * - Keeps your existing style and sections (summary + tables)
 */

const d10 = (d = new Date()) => d.toISOString().slice(0, 10);
const today = () => d10();
const toD = (s) => (s ? new Date(s) : null);
const clamp1 = (n) => (n <= 0 ? 1 : n);
const onlyD = (s) => (s || "").slice(0, 10);
const asNum = (v) => (isFinite(+v) ? +v : 0);

function nightsBetween(ci, co) {
  if (!ci) return 0;
  const start = new Date(ci);
  const end = co ? new Date(co) : new Date();
  const diff = Math.ceil((end.setHours(12,0,0,0) - start.setHours(12,0,0,0)) / 86400000);
  return clamp1(diff);
}

export default function ReportsView() {
  const { data, money, refresh } = useStore();
  const guests   = data?.guests || [];
  const payments = data?.payments || [];
  const orders   = data?.orders || [];

  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  // date predicate
  const inRange = (iso) => {
    const d = onlyD(iso);
    if (!d) return true;
    if (from && d < from) return false;
    if (to && d > to) return false;
    return true;
  };

  // Per-guest financials in range
  const perGuest = useMemo(() => {
    const map = new Map();
    for (const g of guests) {
      // Stays revenue: for the portion overlapping filter
      const ci = onlyD(g.checkInDate);
      const co = onlyD(g.checkOutDate) || (g.checkedOut ? onlyD(g.checkOutDate) : (to || today()));
      // If filter excludes both dates entirely, still include if either lies within
      const counted =
        (!from && !to) ||
        (ci && inRange(ci)) ||
        (co && inRange(co)) ||
        (from && to && ci && co && !(co < from || ci > to));

      const nights = counted ? nightsBetween(ci || from || today(), co || to || today()) : 0;
      const rate = asNum(g.roomRent ?? g.rate ?? g.pricePerNight ?? g.nightly ?? 0);
      const stay = nights * rate;

      const ord = (orders || [])
        .filter((o) => o.guestId === g.id && inRange(o.date || o.createdAt))
        .reduce((t, o) => t + asNum(o.amount ?? (o.qty || 1) * asNum(o.rate)), 0);

      const pay = (payments || [])
        .filter((p) => p.guestId === g.id && inRange(p.date || p.createdAt))
        .reduce((t, p) => t + asNum(p.amount), 0);

      const dues = stay + ord - pay;

      map.set(g.id, {
        guestId: g.id,
        name: g.name || "",
        roomNo: g.roomNo ?? g.room ?? "",
        nights,
        rate,
        stay,
        orders: ord,
        payments: pay,
        dues,
        checkInDate: ci || "",
        checkOutDate: co || "",
        checkedOut: !!g.checkedOut,
      });
    }
    return Array.from(map.values());
  }, [guests, payments, orders, from, to]);

  const totals = useMemo(() => {
    const t = { guests: perGuest.length, nights: 0, stay: 0, orders: 0, payments: 0, dues: 0 };
    for (const r of perGuest) {
      t.nights += r.nights;
      t.stay += r.stay;
      t.orders += r.orders;
      t.payments += r.payments;
      t.dues += r.dues;
    }
    return t;
  }, [perGuest]);

  const filteredOrders = useMemo(
    () => (orders || []).filter((o) => inRange(o.date || o.createdAt)),
    [orders, from, to]
  );
  const filteredPayments = useMemo(
    () => (payments || []).filter((p) => inRange(p.date || p.createdAt)),
    [payments, from, to]
  );

  return (
    <section className="card" data-view="reports">
      <header className="view-head">
        <h2>Reports</h2>
        <div className="row">
          <input className="input" type="date" value={from} onChange={(e)=>setFrom(e.target.value)} title="From"/>
          <input className="input" type="date" value={to} onChange={(e)=>setTo(e.target.value)} title="To"/>
          <button className="btn" onClick={refresh}>Refresh</button>
        </div>
      </header>

      {/* -------- Sales Report -------- */}
      <section className="panel">
        <div className="panel-head">
          <strong>Sales Report</strong>
          <span className="muted">Summary of stays, orders, payments & dues {from || to ? "(filtered)" : "(all time)"}</span>
        </div>

        <div className="kpis">
          <div className="kpi"><div className="kpi-title">Guests</div><div className="kpi-val">{totals.guests}</div></div>
          <div className="kpi"><div className="kpi-title">Total Nights</div><div className="kpi-val">{totals.nights}</div></div>
          <div className="kpi"><div className="kpi-title">Stay Revenue</div><div className="kpi-val">{money(totals.stay)}</div></div>
          <div className="kpi"><div className="kpi-title">Orders Income</div><div className="kpi-val">{money(totals.orders)}</div></div>
          <div className="kpi"><div className="kpi-title">Payments Received</div><div className="kpi-val">{money(totals.payments)}</div></div>
          <div className="kpi warn"><div className="kpi-title">Dues</div><div className="kpi-val">{money(totals.dues)}</div></div>
        </div>

        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Guest</th>
                <th>Room</th>
                <th>Check-in</th>
                <th>Check-out</th>
                <th className="r">Nights</th>
                <th className="r">Rate</th>
                <th className="r">Stay</th>
                <th className="r">Orders</th>
                <th className="r">Payments</th>
                <th className="r">Dues</th>
              </tr>
            </thead>
            <tbody>
              {perGuest.map((r) => (
                <tr key={r.guestId}>
                  <td>{r.name}</td>
                  <td>{r.roomNo || "-"}</td>
                  <td>{r.checkInDate || "-"}</td>
                  <td>{r.checkOutDate || (r.checkedOut ? r.checkOutDate : "-")}</td>
                  <td className="r">{r.nights}</td>
                  <td className="r">{money(r.rate)}</td>
                  <td className="r">{money(r.stay)}</td>
                  <td className="r">{money(r.orders)}</td>
                  <td className="r">{money(r.payments)}</td>
                  <td className="r"><strong>{money(r.dues)}</strong></td>
                </tr>
              ))}
              {perGuest.length === 0 && (
                <tr><td colSpan={10} className="tc muted">No data in this range</td></tr>
              )}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={4}><strong>Totals</strong></td>
                <td className="r"><strong>{totals.nights}</strong></td>
                <td />
                <td className="r"><strong>{money(totals.stay)}</strong></td>
                <td className="r"><strong>{money(totals.orders)}</strong></td>
                <td className="r"><strong>{money(totals.payments)}</strong></td>
                <td className="r"><strong>{money(totals.dues)}</strong></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* Optional: raw Orders & Payments tables (filtered) */}
      <div className="grid">
        <section className="panel">
          <div className="panel-head"><strong>Orders ({filteredOrders.length})</strong></div>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Date</th><th>Guest</th><th>Item</th><th className="r">Qty</th><th className="r">Rate</th><th className="r">Amount</th></tr></thead>
              <tbody>
                {filteredOrders.map(o => (
                  <tr key={o.id}>
                    <td>{onlyD(o.date || o.createdAt)}</td>
                    <td>{o.guestName || "-"}</td>
                    <td>{o.item}</td>
                    <td className="r">{o.qty || 1}</td>
                    <td className="r">{money(o.rate || 0)}</td>
                    <td className="r"><strong>{money(o.amount || ((o.qty||1)*(o.rate||0)))}</strong></td>
                  </tr>
                ))}
                {filteredOrders.length === 0 && <tr><td colSpan={6} className="tc muted">No orders</td></tr>}
              </tbody>
            </table>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head"><strong>Payments ({filteredPayments.length})</strong></div>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Date</th><th>Guest</th><th>Method</th><th className="r">Amount</th></tr></thead>
              <tbody>
                {filteredPayments.map(p => (
                  <tr key={p.id}>
                    <td>{onlyD(p.date || p.createdAt)}</td>
                    <td>{p.guestName || "-"}</td>
                    <td>{p.method || p.type || "-"}</td>
                    <td className="r"><strong>{money(p.amount || 0)}</strong></td>
                  </tr>
                ))}
                {filteredPayments.length === 0 && <tr><td colSpan={4} className="tc muted">No payments</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <style>{css}</style>
    </section>
  );
}

const css = `
[data-view="reports"]{--b:#e5e7eb;--muted:#6b7280}
.view-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}
.row{display:flex;gap:8px;align-items:center}
.btn{height:34px;border:1px solid var(--b);border-radius:10px;background:#fff;padding:0 12px;font-weight:700;cursor:pointer}
.input{height:34px;border:1px solid var(--b);border-radius:10px;background:#f9fafb;padding:0 10px}
.card{background:#fff;border:1px solid var(--b);border-radius:14px;box-shadow:0 8px 24px rgba(2,8,23,.06);padding:12px}

.panel{background:#fff;border:1px solid var(--b);border-radius:12px;box-shadow:0 2px 4px rgba(0,0,0,.04);padding:12px;margin-bottom:12px}
.panel-head{display:flex;gap:10px;align-items:baseline;margin-bottom:8px}

.kpis{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:10px;margin-bottom:10px}
.kpi{border:1px solid var(--b);border-radius:12px;padding:10px;background:#fafafa}
.kpi .kpi-title{font-size:12px;color:var(--muted)}
.kpi .kpi-val{font-weight:800;font-size:18px}
.kpi.warn .kpi-val{color:#b91c1c}

.table-wrap{overflow:auto;border:1px solid var(--b);border-radius:12px}
.table{width:100%;border-collapse:separate;border-spacing:0}
.table thead th{background:#f8fafc;border-bottom:1px solid var(--b);padding:8px 10px;text-align:left;font-weight:700}
.table td{padding:8px 10px;border-bottom:1px solid var(--b)}
.r{text-align:right}.tc{text-align:center}

.grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}
@media (max-width:1100px){ .kpis{grid-template-columns:repeat(2,1fr)} .grid{grid-template-columns:1fr} }
`;
