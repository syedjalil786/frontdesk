// src/features/checkout/CheckoutView.jsx
// - Prints logo + hotel/property/contact from settings
// - Two invoice modes: "Normal" (orders combined) and "Full" (per-night + each order line)
// - Guest selection list is visually highlighted for quick attention

import { useMemo, useState } from "react";
import { useStore } from "../../lib/store";

/* ---------------- helpers ---------------- */
const dOnly = (s) => (s || "").slice(0, 10);
const todayISO = () => new Date().toISOString().slice(0, 10);
const nowTime = () => new Date().toTimeString().slice(0, 5);
const id8 = () => Math.random().toString(36).slice(2, 10);
const nnum = (v) => (isFinite(+v) ? +v : 0);
const moneyFmt = (fn, v) => (fn ? fn(v) : `Rs ${Number(v || 0).toLocaleString()}`);

const diffDays = (aISO, bISO) => {
  if (!aISO || !bISO) return 0;
  const a = new Date(`${aISO}T00:00:00`);
  const b = new Date(`${bISO}T00:00:00`);
  return Math.max(0, Math.floor((b - a) / 86400000));
};

const amtOf = (obj) => {
  if (!obj || typeof obj !== "object") return 0;
  for (const k of ["amount", "total", "value", "grandTotal", "net", "gross", "price"]) {
    if (obj[k] != null && isFinite(+obj[k])) return +obj[k];
  }
  return 0;
};

/* ✅ Nights rule aligned with In-House:
   - If a Check-Out Date exists (planned or actual), use it
   - Otherwise use today
   - Same-day stay counts as 1 night
*/
function calcNights(g) {
  const ci = dOnly(g.checkInDate);
  const baseCo = g.checkOutDate ? dOnly(g.checkOutDate) : todayISO();
  if (!ci) return 0;
  let n = diffDays(ci, baseCo);
  if (n === 0) n = 1;
  return n;
}

/* Finance identical to In-House logic */
function financeOf(data, g) {
  if (!g) return { nights: 0, room: 0, orders: 0, paid: 0, total: 0, due: 0 };
  const id = String(g.id);
  const nights = calcNights(g);
  const room = nights * nnum(g.roomRent);
  const orders = (data.orders || [])
    .filter((o) => String(o.guestId) === id)
    .reduce((s, o) => s + amtOf(o), 0);
  const paid = (data.payments || [])
    .filter((p) => String(p.guestId) === id)
    .reduce((s, p) => s + amtOf(p), 0);
  const total = room + orders;
  const due = Math.max(0, total - paid);
  return { nights, room, orders, paid, total, due };
}

/* ---------- settings fields (logo + hotel/property + contacts) ---------- */
function getLogo(settings) {
  const s = settings || {};
  // Align with Settings tab priorities; include tolerant extras
  const candidates = [
    s.logo,
    s.logoUrl,
    s.brandLogo,
    s.hotelLogo,
    s.logoDataUrl,
    s.navLogo,
    s.topbarLogo,
    s.companyLogo,
    s.invoiceLogo,
    s.appLogo,
    s.brand?.logo,
    s.brand?.logoUrl,
    s.theme?.logo,
    s.theme?.logoUrl,
    s.appearance?.logo,
    s.appearance?.logoUrl,
  ];
  const isUsable = (v) =>
    typeof v === "string" &&
    v.trim() &&
    (v.startsWith("data:image/") ||
      /^(https?:)?\/\//i.test(v) ||
      v.startsWith("/") ||
      v.startsWith("./") ||
      v.startsWith("../"));
  for (const c of candidates) if (isUsable(c)) return String(c);
  return "";
}

/* 🔁 Name priority updated to match your Settings: hotelName → propertyName → name, then extras */
function getPropertyName(s) {
  return (
    s.hotelName ||
    s.propertyName ||
    s.name ||
    s.brandName ||
    s.siteName ||
    s.companyName ||
    s.hotelTitle ||
    "My Property"
  );
}
function getAddress(s) {
  return s.address || s.location || s.addressLine || s.addr || "";
}
function getPhone(s) {
  return s.phone || s.contact || s.mobile || s.contactPhone || s.tel || "";
}
function getEmail(s) {
  return s.email || s.contactEmail || s.supportEmail || "";
}

/* Produce nightly date array for full invoice room breakdown */
function nightlyDates(ciISO, nights) {
  const out = [];
  if (!ciISO || nights <= 0) return out;
  const base = new Date(`${ciISO}T00:00:00`);
  for (let i = 0; i < nights; i++) {
    const d = new Date(base);
    d.setDate(d.getDate() + i);
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

/* -------- print invoice (opens new tab; black Balance Due) -------- */
function openInvoice({ settings, guest, lines, totals, note, title = "INVOICE" }) {
  const prop = settings || {};
  const g = guest || {};
  const logo = getLogo(prop);

  const name = getPropertyName(prop);
  const addr = getAddress(prop);
  const phone = getPhone(prop);
  const email = getEmail(prop);

  const contactRow = [addr, phone, email].filter(Boolean).join(" · ");

  const headerBrand = `
    <div class="brand">
      ${logo ? `<img src="${logo}" class="logo" alt="logo"/>` : ""}
      ${name ? `<div class="name">${name}</div>` : ""}
    </div>
    <div class="meta">${contactRow}</div>
  `;

  const html = `
  <style>
    *{box-sizing:border-box;font-family:system-ui,Segoe UI,Roboto,Arial}
    .wrap{max-width:880px;margin:0 auto;padding:28px}
    .top{display:flex;justify-content:space-between;align-items:center;margin-bottom:16px}
    .brand{display:flex;align-items:center;gap:12px}
    .logo{height:36px}
    .name{font-size:20px;font-weight:800}
    .meta{font-size:12px;color:#6b7280}
    .doc{font-size:22px;font-weight:800}
    .muted{color:#6b7280}
    .block{border:1px solid #e5e7eb;border-radius:12px;padding:12px;margin:12px 0}
    .two{display:grid;grid-template-columns:1fr 1fr;gap:12px}
    table{width:100%;border-collapse:collapse}
    th,td{padding:10px;border-bottom:1px solid #e5e7eb;text-align:left}
    th{background:#f8fafc}
    tfoot td{font-weight:800}
    .r{text-align:right}
    .actions{position:sticky;top:0;background:#fff;padding-bottom:8px;margin-bottom:8px}
    .btn{border:1px solid #e5e7eb;border-radius:8px;padding:6px 10px;cursor:pointer;background:#fff}
    @media print{ .actions{display:none} }
    .due{background:#fff;color:#000;border:2px solid #000;border-radius:8px;padding:8px 10px;display:inline-block}
  </style>
  <div class="wrap">
    <div class="actions">
      <button class="btn" onclick="window.print()">Print</button>
      <button class="btn" onclick="window.close()">Close</button>
    </div>

    <div class="top">
      <div>${headerBrand}</div>
      <div class="doc">
        ${title}
        <div class="meta" style="font-size:12px;font-weight:600">DATE: ${new Date().toISOString().slice(0,10)}</div>
      </div>
    </div>

    <div class="block two">
      <div>
        <div class="muted" style="font-weight:700;margin-bottom:4px">BILL TO</div>
        <div>${g.name || "-"}</div>
        <div class="muted">${g.mobile || ""}</div>
      </div>
      <div>
        <div class="muted" style="font-weight:700;margin-bottom:4px">STAY</div>
        <div>Room: ${g.roomNo || "-"}</div>
        <div>Check-In: ${dOnly(g.checkInDate) || "-"}</div>
        <div>Check-Out: ${dOnly(g.checkOutDate) || "-"}</div>
        <div>Nights: ${totals.nights}</div>
      </div>
    </div>

    <table>
      <thead><tr><th>Description</th><th class="r">Qty</th><th class="r">Unit Price</th><th class="r">Total</th></tr></thead>
      <tbody>
        ${lines.map(l => `<tr><td>${l.label}</td><td class="r">${l.qty}</td><td class="r">${l.rate}</td><td class="r">${l.total}</td></tr>`).join("")}
      </tbody>
      <tfoot>
        <tr><td colspan="3" class="r">SUBTOTAL</td><td class="r">${totals.subtotal}</td></tr>
        <tr><td colspan="3" class="r">AMOUNT PAID</td><td class="r">${totals.paid}</td></tr>
        <tr><td colspan="3" class="r">Balance Due</td><td class="r"><span class="due">${totals.due}</span></td></tr>
      </tfoot>
    </table>

    ${note ? `<div class="block"><div class="muted" style="font-weight:700;margin-bottom:4px">Note</div>${note}</div>` : ""}
  </div>
  `;

  const w = window.open("", "_blank");
  if (!w) return;
  w.document.write(`<html><head><meta charset="utf-8"><title>${title}</title></head><body>${html}</body></html>`);
  w.document.close();
}

/* ---------------- component ---------------- */
export default function CheckoutView() {
  const { data, update, money, refresh } = useStore();

  const inhouse =
    (data.guests || []).filter(
      (g) => (g.status || "checked-in") !== "checked-out" && !g.checkedOut
    ) || [];

  const [guestId, setGuestId] = useState(inhouse[0]?.id || "");
  const selGuest = useMemo(
    () => inhouse.find((g) => String(g.id) === String(guestId)) || null,
    [inhouse, guestId]
  );

  // ✅ uses same finance as In-House (planned check-out respected)
  const fx = useMemo(
    () => (selGuest ? financeOf(data, selGuest) : { nights: 0, room: 0, orders: 0, paid: 0, total: 0, due: 0 }),
    [selGuest, data]
  );

  const [orderForm, setOrderForm] = useState({ label: "", amount: "" });
  const [payForm, setPayForm] = useState({ method: "Cash", amount: "", ref: "" });
  const [note, setNote] = useState("");

  const guestOrders = useMemo(
    () =>
      (data.orders || [])
        .filter((o) => String(o.guestId) === String(selGuest?.id))
        .sort((a, b) => String(b.date || b.createdAt || "").localeCompare(String(a.date || a.createdAt || ""))),
    [data.orders, selGuest]
  );
  const guestPays = useMemo(
    () =>
      (data.payments || [])
        .filter((p) => String(p.guestId) === String(selGuest?.id))
        .sort((a, b) => String(b.date || b.createdAt || "").localeCompare(String(a.date || a.createdAt || ""))),
    [data.payments, selGuest]
  );

  const sym = (data?.settings?.currencySymbol) ?? "Rs";

  function addOrder(e) {
    e.preventDefault();
    if (!selGuest) return alert("Select a guest");
    const amt = nnum(orderForm.amount);
    if (amt <= 0 || !orderForm.label.trim()) return alert("Enter description & valid amount");
    update((draft) => {
      draft.orders = [
        {
          id: id8(),
          guestId: selGuest.id,
          guestName: selGuest.name || "",
          date: todayISO(),
          amount: amt,
          description: orderForm.label.trim(),
          createdAt: new Date().toISOString(),
        },
        ...(draft.orders || []),
      ];
    });
    setOrderForm({ label: "", amount: "" });
  }

  function addPayment(e) {
    e.preventDefault();
    if (!selGuest) return alert("Select a guest");
    const amt = nnum(payForm.amount);
    if (amt <= 0) return alert("Enter payment amount");
    update((draft) => {
      draft.payments = [
        {
          id: id8(),
          guestId: selGuest.id,
          guestName: selGuest.name || "",
          date: todayISO(),
          amount: amt,
          method: payForm.method || "Cash",
          ref: payForm.ref || "",
          note: "Recorded at checkout",
          createdAt: new Date().toISOString(),
        },
        ...(draft.payments || []),
      ];
    });
    setPayForm({ method: "Cash", amount: "", ref: "" });
  }

  function markCheckedOut() {
    if (!selGuest) return;
    update((draft) => {
      // release room
      if (selGuest.roomNo && Array.isArray(draft.rooms)) {
        const idx = draft.rooms.findIndex(
          (r) => String(r.number ?? r.no ?? r.roomNo ?? r.name) === String(selGuest.roomNo)
        );
        if (idx >= 0) {
          const r = { ...draft.rooms[idx] };
          r.occupied = false;
          r.isOccupied = false;
          r.status = "vacant";
          delete r.guestId;
          draft.rooms[idx] = r;
        }
      }
      // mark guest
      const gi = draft.guests.findIndex((g) => String(g.id) === String(selGuest.id));
      if (gi >= 0) {
        const g = { ...draft.guests[gi] };
        g.status = "checked-out";
        g.checkedOut = true;
        g.checkOutDate = todayISO(); // actual checkout date
        g.checkOutTime = nowTime();
        draft.guests[gi] = g;
      }
      // store stay summary snapshot
      draft.stays = [
        {
          id: `stay_${selGuest.id}_${Date.now()}`,
          guestId: selGuest.id,
          name: selGuest.name || "",
          roomNo: selGuest.roomNo || "",
          rate: selGuest.roomRent || 0,
          checkIn: dOnly(selGuest.checkInDate),
          checkOut: todayISO(),
          nights: fx.nights,
          total: fx.total,
          paid: fx.paid,
          due: fx.due,
        },
        ...(draft.stays || []),
      ];
    });
  }

  /* ---------- Build invoice lines for normal vs full ---------- */
  function buildInvoiceLines(mode, g) {
    const lines = [];
    const nights = fx.nights || 1;
    const rent = nnum(g?.roomRent || 0);

    if (mode === "full") {
      // Room: per-night breakdown
      const dates = nightlyDates(dOnly(g.checkInDate), nights);
      if (dates.length) {
        dates.forEach((d, i) => {
          lines.push({
            label: `Room Night ${i + 1} (${d})`,
            qty: 1,
            rate: moneyFmt(money, rent),
            total: moneyFmt(money, rent),
          });
        });
      } else {
        // Fallback single line if dates missing
        lines.push({
          label: `Room (${nights} night${nights > 1 ? "s" : ""})`,
          qty: nights,
          rate: moneyFmt(money, rent),
          total: moneyFmt(money, nights * rent),
        });
      }

      // Orders: each order as a line
      if (guestOrders.length > 0) {
        guestOrders.forEach((o) => {
          const amt = amtOf(o);
          lines.push({
            label: o.description || o.item || `Order (${dOnly(o.date || o.createdAt)})`,
            qty: 1,
            rate: moneyFmt(money, amt),
            total: moneyFmt(money, amt),
          });
        });
      }
    } else {
      // NORMAL: one line for room, one combined line for orders
      lines.push({
        label: `Room (${nights} night${nights > 1 ? "s" : ""} @ ${moneyFmt(money, rent)})`,
        qty: nights,
        rate: moneyFmt(money, rent),
        total: moneyFmt(money, nights * rent),
      });
      if (fx.orders > 0) {
        lines.push({
          label: "Orders",
          qty: 1,
          rate: moneyFmt(money, fx.orders),
          total: moneyFmt(money, fx.orders),
        });
      }
    }

    return lines;
  }

  function printInvoiceFor(g, mode = "normal") {
    const lines = buildInvoiceLines(mode, g);
    openInvoice({
      settings: data.settings || {},
      guest: g,
      lines,
      totals: {
        nights: fx.nights,
        subtotal: moneyFmt(money, fx.total),
        paid: moneyFmt(money, fx.paid),
        due: moneyFmt(money, fx.due),
      },
      note,
      title: mode === "full" ? "INVOICE (FULL DETAIL)" : "INVOICE",
    });
  }

  function onCheckoutOnly() {
    if (!selGuest) return;
    if (!confirm("Mark this guest as Checked Out?")) return;
    markCheckedOut();
    refresh();
  }
  function onCheckoutAndPrint(mode = "normal") {
    if (!selGuest) return;
    if (!confirm(`Checkout & print ${mode === "full" ? "full" : "normal"} invoice?`)) return;
    markCheckedOut();
    printInvoiceFor({ ...selGuest, checkOutDate: todayISO() }, mode);
    refresh();
  }
  function onPrintOnly(mode = "normal") {
    if (!selGuest) return;
    printInvoiceFor(selGuest, mode);
  }

  const recent = useMemo(
    () =>
      (data.guests || [])
        .filter((g) => g.checkedOut || (g.status || "") === "checked-out")
        .sort((a, b) =>
          String(b.checkOutDate || b.updatedAt || "").localeCompare(String(a.checkOutDate || a.updatedAt || ""))
        )
        .slice(0, 8),
    [data.guests]
  );

  function recall(guest) {
    if (!confirm(`Re-check-in ${guest.name || "guest"}?`)) return;
    update((draft) => {
      const gi = draft.guests.findIndex((g) => String(g.id) === String(guest.id));
      if (gi >= 0) {
        const g = { ...draft.guests[gi] };
        g.status = "checked-in";
        g.checkedOut = false;
        delete g.checkOutDate;
        delete g.checkOutTime;
        draft.guests[gi] = g;
      }
      if (guest.roomNo && Array.isArray(draft.rooms)) {
        const idx = draft.rooms.findIndex(
          (r) => String(r.number ?? r.no ?? r.roomNo ?? r.name) === String(guest.roomNo)
        );
        if (idx >= 0) {
          const r = { ...draft.rooms[idx] };
          r.occupied = true;
          r.isOccupied = true;
          r.status = "occupied";
          r.guestId = guest.id;
          draft.rooms[idx] = r;
        }
      }
    });
    refresh();
  }

  return (
    <section className="card" data-view="checkout">
      <header className="view-head">
        <h2>Check Out</h2>
        <div className="actions">
          <button className="btn" onClick={refresh}>Refresh</button>
        </div>
      </header>

      <section className="panel">
        {/* 🔶 Highlighted Guest Selection */}
        <div className="row">
          <div className="fi hi-select">
            <label className="hi-label">Guest (In-House)</label>
            <select
              className="input hi-input"
              value={guestId}
              onChange={(e) => setGuestId(e.target.value)}
              autoFocus
            >
              {inhouse.length === 0 && <option value="">— No in-house guests —</option>}
              {inhouse
                .slice()
                .sort((a,b)=>String(a.roomNo||"").localeCompare(String(b.roomNo||"")))
                .map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name || "Guest"} {g.roomNo ? `· Room ${g.roomNo}` : ""}
                  </option>
                ))}
            </select>
            <div className="hi-hint">Tip: choose guest first — totals & invoice buttons update automatically.</div>
          </div>

          <div className="fi">
            <label>Checkout Note (prints on invoice)</label>
            <input
              className="input"
              value={note}
              onChange={(e)=>setNote(e.target.value)}
              placeholder="Optional note…"
            />
          </div>
        </div>

        {selGuest ? (
          <>
            <div className="grid">
              <div className="cardx"><div className="t">Nights</div><div className="v">{fx.nights}</div></div>
              <div className="cardx"><div className="t">Room</div><div className="v">{moneyFmt(money, fx.room)}</div></div>
              <div className="cardx"><div className="t">Orders</div><div className="v">{moneyFmt(money, fx.orders)}</div></div>
              <div className="cardx"><div className="t">Received</div><div className="v">{moneyFmt(money, fx.paid)}</div></div>
              <div className="cardx"><div className="t">Balance</div><div className="v red">{moneyFmt(money, fx.due)}</div></div>
            </div>

            <div className="two">
              <div className="bucket">
                <div className="bucket-head">
                  <strong>Orders</strong>
                  <form className="inline" onSubmit={addOrder}>
                    <input className="input" style={{width: "50%"}} placeholder="Description" value={orderForm.label} onChange={(e)=>setOrderForm(f=>({...f,label:e.target.value}))}/>
                    <input className="input" type="number" min="0" step="1" placeholder="Amount" value={orderForm.amount} onChange={(e)=>setOrderForm(f=>({...f,amount:e.target.value}))}/>
                    <button className="btn">Add</button>
                  </form>
                </div>
                <table className="table mini">
                  <thead><tr><th>Date</th><th>Description</th><th className="r">Amount&nbsp;({sym})</th></tr></thead>
                  <tbody>
                    {guestOrders.length===0
                      ? <tr><td colSpan={3} className="muted tc">No orders</td></tr>
                      : guestOrders.map(o=>(
                          <tr key={o.id}>
                            <td>{dOnly(o.date || o.createdAt)}</td>
                            <td>{o.description || o.item || "Order"}</td>
                            <td className="r">{moneyFmt(money, amtOf(o))}</td>
                          </tr>
                        ))
                    }
                  </tbody>
                </table>
              </div>

              <div className="bucket">
                <div className="bucket-head">
                  <strong>Payments</strong>
                  <form className="inline" onSubmit={addPayment}>
                    <select className="input" value={payForm.method} onChange={(e)=>setPayForm(f=>({...f,method:e.target.value}))}>
                      <option>Cash</option><option>Card</option><option>Bank Transfer</option><option>Online</option><option>Other</option>
                    </select>
                    <input className="input" placeholder="Ref" value={payForm.ref} onChange={(e)=>setPayForm(f=>({...f,ref:e.target.value}))}/>
                    <input className="input" type="number" min="0" step="1" placeholder="Amount" value={payForm.amount} onChange={(e)=>setPayForm(f=>({...f,amount:e.target.value}))}/>
                    <button className="btn">Add</button>
                  </form>
                </div>
                <table className="table mini">
                  <thead><tr><th>Date</th><th>Method</th><th>Ref</th><th className="r">Amount&nbsp;({sym})</th></tr></thead>
                  <tbody>
                    {guestPays.length===0
                      ? <tr><td colSpan={4} className="muted tc">No payments</td></tr>
                      : guestPays.map(p=>(
                          <tr key={p.id}>
                            <td>{dOnly(p.date || p.createdAt)}</td>
                            <td>{p.method || "-"}</td>
                            <td>{p.ref || "-"}</td>
                            <td className="r">{moneyFmt(money, amtOf(p))}</td>
                          </tr>
                        ))
                    }
                  </tbody>
                </table>
              </div>
            </div>

            <div className="actions end" style={{gap:8, flexWrap:"wrap"}}>
              {/* Print only */}
              <button className="btn" onClick={()=>onPrintOnly("normal")} disabled={!selGuest}>Print Invoice</button>
              <button className="btn" onClick={()=>onPrintOnly("full")} disabled={!selGuest}>Print (Full Invoice)</button>

              {/* Checkout only */}
              <button className="btn" onClick={onCheckoutOnly} disabled={!selGuest}>Checkout</button>

              {/* Checkout + print (two modes) */}
              <button className="btn primary" onClick={()=>onCheckoutAndPrint("normal")} disabled={!selGuest}>Checkout & Print (Normal)</button>
              <button className="btn" onClick={()=>onCheckoutAndPrint("full")} disabled={!selGuest}>Checkout & Print (Full)</button>
            </div>
          </>
        ) : (
          <div className="muted">Select a guest to proceed.</div>
        )}
      </section>

      <section className="panel">
        <div className="panel-head">
          <strong>Recent Checkouts</strong>
        </div>
        <table className="table mini">
          <thead><tr><th>Date</th><th>Guest</th><th>Room</th><th className="r">Actions</th></tr></thead>
          <tbody>
            {(data.guests || [])
              .filter((g) => g.checkedOut || (g.status || "") === "checked-out")
              .sort((a, b) =>
                String(b.checkOutDate || b.updatedAt || "").localeCompare(String(a.checkOutDate || a.updatedAt || ""))
              )
              .slice(0, 8)
              .map((g) => (
                <tr key={g.id}>
                  <td>{dOnly(g.checkOutDate || g.updatedAt)}</td>
                  <td>{g.name || "-"}</td>
                  <td>{g.roomNo || "-"}</td>
                  <td className="r"><button className="co-link" onClick={()=>recall(g)}>Re-check-in</button></td>
                </tr>
              ))
            }
          </tbody>
        </table>
      </section>

      <style>{styles}</style>
    </section>
  );
}

/* ---------------- STRICTLY SCOPED styles ---------------- */
const styles = `
[data-view="checkout"]{--b:#e5e7eb;--muted:#6b7280;--shadow:0 10px 30px rgba(2,8,23,.06),0 2px 8px rgba(2,8,23,.06);--accent:#2563eb}
[data-view="checkout"] .view-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px}
[data-view="checkout"] .actions .btn{height:36px}
[data-view="checkout"] .panel{background:#fff;border:1px solid var(--b);border-radius:14px;box-shadow:var(--shadow);padding:12px;margin-bottom:12px}
[data-view="checkout"] .panel-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:6px}
[data-view="checkout"] .row{display:grid;grid-template-columns:2fr 3fr;gap:12px;margin-bottom:10px}
[data-view="checkout"] .fi{display:flex;flex-direction:column;gap:6px}
[data-view="checkout"] .input{height:40px;border:1px solid var(--b);border-radius:10px;background:#f9fafb;padding:0 12px}
[data-view="checkout"] .btn{height:40px;border:1px solid var(--b);border-radius:10px;background:#fff;font-weight:700;cursor:pointer}
[data-view="checkout"] .btn.primary{background:var(--accent);border-color:var(--accent);color:#fff}
[data-view="checkout"] .grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px;margin:12px 0}
[data-view="checkout"] .cardx{border:1px solid var(--b);border-radius:12px;padding:10px;background:#fff;box-shadow:var(--shadow)}
[data-view="checkout"] .cardx .t{font-size:12px;color:#6b7280}
[data-view="checkout"] .cardx .v{font-weight:800}
[data-view="checkout"] .red{color:#dc2626}
[data-view="checkout"] .muted{color:var(--muted)}
[data-view="checkout"] .two{display:grid;grid-template-columns:1fr 1fr;gap:12px}
[data-view="checkout"] .bucket{border:1px solid var(--b);border-radius:12px;padding:10px}
[data-view="checkout"] .bucket-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;gap:10px}
[data-view="checkout"] .inline{display:flex;gap:6px;align-items:center}
[data-view="checkout"] .table{width:100%;border-collapse:separate;border-spacing:0}
[data-view="checkout"] .table thead th{background:#f8fafc;border-bottom:1px solid var(--b);padding:8px 10px;text-align:left}
[data-view="checkout"] .table td{padding:8px 10px;border-bottom:1px solid var(--b)}
[data-view="checkout"] .r{text-align:right}
[data-view="checkout"] .tc{text-align:center}
[data-view="checkout"] .co-link{background:none;border:none;padding:0;color:var(--accent);cursor:pointer}
[data-view="checkout"] .actions.end{display:flex;justify-content:flex-end;margin-top:10px;flex-wrap:wrap}

/* 🔶 Highlighted Guest Select */
[data-view="checkout"] .hi-select{
  border:1.5px solid rgba(37,99,235,.25);
  border-radius:12px;
  padding:10px;
  background:linear-gradient(0deg, rgba(37,99,235,.03), rgba(37,99,235,.03)), #fff;
  box-shadow:0 6px 18px rgba(37,99,235,.10);
}
[data-view="checkout"] .hi-label{
  font-weight:800;
  color:#0b1736;
}
[data-view="checkout"] .hi-input{
  height:44px;
  border:1.5px solid rgba(37,99,235,.4);
  background:#f8fbff;
  font-weight:700;
}
[data-view="checkout"] .hi-input:focus{
  outline:3px solid rgba(37,99,235,.25);
  border-color:var(--accent);
  background:#fff;
}
[data-view="checkout"] .hi-hint{
  font-size:12px;
  color:#3556a8;
}

/* responsive */
@media (max-width:1200px){
  [data-view="checkout"] .grid{grid-template-columns:repeat(3,1fr)}
}
@media (max-width:900px){
  [data-view="checkout"] .grid{grid-template-columns:repeat(2,1fr)}
  [data-view="checkout"] .row{grid-template-columns:1fr}
  [data-view="checkout"] .two{grid-template-columns:1fr}
}
`;
