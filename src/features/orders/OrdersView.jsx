// src/features/orders/OrdersView.jsx
import { useMemo, useState } from "react";
import { useStore } from "../../lib/store";

/* ---------------- helpers ---------------- */
const d10 = (d = new Date()) => d.toISOString().slice(0, 10);
const today = () => d10();
const onlyD = (s) => (s || "").slice(0, 10);
const id8 = () => Math.random().toString(36).slice(2, 10);
const nnum = (v) => (isFinite(+v) ? +v : 0);
const moneyFmt = (fn, v) => (fn ? fn(v) : `Rs ${Number(v || 0).toLocaleString()}`);
const hhmmNow = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

/* --------- Property identity (for print) --------- */
const isPlaceholder = (v) =>
  !v ||
  String(v).trim() === "" ||
  /^my property$/i.test(String(v).trim()) ||
  /^hotel name$/i.test(String(v).trim());

/* Robust logo acceptance (absolute, data:, or relative path) */
const isUsableLogo = (v) =>
  typeof v === "string" &&
  v.trim() &&
  (v.startsWith("data:image/") ||
    /^(https?:)?\/\//i.test(v) ||
    v.startsWith("/") ||
    v.startsWith("./") ||
    v.startsWith("../"));

/* ✅ Match Settings priorities: logo → logoUrl → brandLogo → hotelLogo, then tolerant extras */
function pickLogo(s = {}) {
  const ordered = [
    s.logo,
    s.logoUrl,
    s.brandLogo,
    s.hotelLogo,

    // tolerant fallbacks (keep but do not override above)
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
    s.branding?.logo,
    s.logoData,
    s.logo_path,
  ];
  for (const c of ordered) {
    if (isUsableLogo(c)) return String(c);
  }
  return "";
}

/* Prefer hotelName (like Checkout/Payments), then propertyName/name, then extras */
function pickName(s = {}) {
  const cand =
    s.hotelName ||
    s.propertyName ||
    s.name ||
    s.brandName ||
    s.companyName ||
    s.siteName ||
    s.property?.name ||
    s.branding?.name ||
    s.propertyTitle ||
    s.title ||
    "";
  return isPlaceholder(cand) ? "" : cand;
}

function pickContacts(s = {}) {
  const bits = [];
  if (s.address) bits.push(s.address);
  if (s.phone) bits.push(s.phone);
  if (s.email) bits.push(s.email);
  if (s.website) bits.push(s.website);
  if (s.taxId || s.ntn || s.gst) bits.push(`Tax ID: ${s.taxId || s.ntn || s.gst}`);
  return bits.join(" · ");
}

/** Print ALL orders of a single guest in a clean invoice-like page */
function openOrdersPrint({ settings, guest, orders, money }) {
  const propName = pickName(settings || {});
  const logo = pickLogo(settings || {});
  const contacts = pickContacts(settings || {});
  const g = guest || {};

  const rows = (orders || []).map((o) => {
    const date = onlyD(o.date || o.createdAt) || "";
    const time = o.time || (o.createdAt ? new Date(o.createdAt).toTimeString().slice(0, 5) : "");
    const qty = Number(o.qty || o.quantity || 1);
    const rate = Number(o.rate ?? o.price ?? o.amount ?? 0);
    const amount = Number(o.amount ?? qty * rate);
    return { date, time, item: o.item || o.name || "—", qty, rate, amount };
  });

  const total = rows.reduce((t, r) => t + (r.amount || 0), 0);

  const html = `
  <style>
    *{font-family:system-ui,Segoe UI,Roboto,Arial; box-sizing:border-box}
    body{background:#fff;margin:0;padding:0}
    .wrap{max-width:900px;margin:0 auto;padding:24px}
    .h{display:flex;justify-content:space-between;align-items:center;margin-bottom:16px}
    .brand{display:flex;align-items:center;gap:12px}
    .brand img{height:48px;object-fit:contain}
    .brand .name{font-weight:800;font-size:22px}
    .meta{font-size:12px;color:#6b7280}
    .block{border:1px solid #e5e7eb;border-radius:12px;padding:12px;margin:12px 0;background:#fff}
    .tt{font-weight:700;margin-bottom:4px}
    table{width:100%;border-collapse:collapse}
    th,td{padding:10px;border-bottom:1px solid #e5e7eb;text-align:left}
    th.r, td.r{ text-align:right }
    tfoot td{font-weight:800}
    .doc-title{font-weight:800;font-size:18px;margin:6px 0}
    @media print{ .wrap{padding:0} }
  </style>
  <div class="wrap">
    <div class="h">
      <div class="brand">
        ${logo ? `<img src="${logo}" alt="">` : ""}
        ${(propName || contacts)
          ? `<div>
               ${propName ? `<div class="name">${propName}</div>` : ""}
               ${contacts ? `<div class="meta">${contacts}</div>` : ""}
             </div>`
          : ""}
      </div>
      <div class="meta">${new Date().toLocaleString()}</div>
    </div>

    <div class="doc-title">Guest Orders Summary</div>

    <div class="block">
      <div class="tt">Guest</div>
      <div>${g.name || "-"} ${g.mobile ? " · " + g.mobile : ""}</div>
      <div class="meta">
        ${g.roomNo ? "Room " + g.roomNo : ""} 
        ${g.checkInDate ? " · Check-in " + onlyD(g.checkInDate) : ""} 
        ${g.checkOutDate ? " · Check-out " + onlyD(g.checkOutDate) : ""}
      </div>
    </div>

    <table>
      <thead>
        <tr><th>Date</th><th>Time</th><th>Item</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">Amount</th></tr>
      </thead>
      <tbody>
        ${rows
          .map(
            (r) =>
              `<tr><td>${r.date}</td><td>${r.time || "-"}</td><td>${r.item}</td><td class="r">${r.qty}</td><td class="r">${money(r.rate)}</td><td class="r">${money(r.amount)}</td></tr>`
          )
          .join("")}
      </tbody>
      <tfoot>
        <tr><td colspan="5">Total</td><td class="r">${money(total)}</td></tr>
      </tfoot>
    </table>

    ${settings?.printFooter ? `<div class="meta" style="margin-top:8px">${settings.printFooter}</div>` : ""}
  </div>
  `;

  const w = window.open("", "_blank");
  if (!w) return;
  w.document.write(html);
  w.document.close();
  w.focus();
  w.print();
}

/* ========================== Component ========================== */
export default function OrdersView() {
  const { data, update, money, refresh } = useStore();

  const guests   = data?.guests || [];
  const orders   = data?.orders || [];
  const settings = data?.settings || {};

  /* filters */
  const [q, setQ] = useState("");
  const [dFrom, setDFrom] = useState("");
  const [dTo, setDTo] = useState("");

  /* form */
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(() => ({
    id: "",
    guestId: "",
    date: today(),
    time: hhmmNow(),
    item: "",
    qty: "1",
    rate: "",
    note: "",
  }));

  /* post-order expense prompt (optional) */
  const [askExpense, setAskExpense] = useState(false);
  const [expForm, setExpForm] = useState(() => ({
    cat: "Guest Expense",
    title: "",
    amount: "",
    note: "",
    date: today(),
    time: hhmmNow(),
  }));
  const [lastOrder, setLastOrder] = useState(null);

  const selGuest = useMemo(
    () => guests.find((g) => g.id === form.guestId) || null,
    [guests, form.guestId]
  );

  // Only active (not checked-out) in dropdown; if editing old order for checked-out guest, keep it visible
  const dropdownGuests = useMemo(() => {
    const active = guests.filter((g) => !g.checkedOut);
    if (!editing || !form.guestId) return active;
    const already = guests.find((g) => g.id === form.guestId);
    if (already && already.checkedOut && !active.find((g) => g.id === already.id)) {
      return [already, ...active];
    }
    return active;
  }, [guests, editing, form.guestId]);

  function resetForm() {
    setEditing(null);
    setForm({
      id: "",
      guestId: "",
      date: today(),
      time: hhmmNow(),
      item: "",
      qty: "1",
      rate: "",
      note: "",
    });
  }

  function editOrder(o) {
    setEditing(o.id);
    setForm({
      id: o.id,
      guestId: o.guestId,
      date: o.date || today(),
      time: o.time || hhmmNow(),
      item: o.item || "",
      qty: String(o.qty || 1),
      rate: String(o.rate || 0),
      note: o.note || "",
    });
  }

  function removeOrder(o) {
    if (!confirm("Delete this order?")) return;
    update((draft) => {
      draft.orders = (draft.orders || []).filter((x) => x.id !== o.id);
    });
  }

  // Idempotent: ensure order exists in store
  function ensureOrderSaved(payload) {
    update((draft) => {
      const arr = draft.orders || [];
      const i = arr.findIndex((x) => x.id === payload.id);
      if (i >= 0) arr[i] = { ...arr[i], ...payload };
      else arr.unshift(payload);
      draft.orders = arr;
    });
  }

  function submit(e) {
    e.preventDefault();
    if (!form.guestId) return alert("Select a guest");
    if (!form.item) return alert("Enter item");
    const qty = Math.max(1, nnum(form.qty));
    const rate = nnum(form.rate);
    const amount = qty * rate;

    const guest = guests.find((g) => g.id === form.guestId);
    const payload = {
      id: form.id || id8(),
      guestId: form.guestId,
      guestName: guest?.name || "",
      roomNo: guest?.roomNo || null, // snapshot room no
      date: form.date || today(),
      time: form.time || hhmmNow(),
      item: form.item,
      qty,
      rate,
      amount,
      note: form.note || "",
      createdAt: new Date().toISOString(),
    };

    // 1) ALWAYS SAVE ORDER FIRST
    ensureOrderSaved(payload);

    // 2) THEN PROMPT FOR OPTIONAL EXPENSE
    setLastOrder(payload);
    setExpForm({
      cat: "Guest Expense",
      title: `Order: ${form.item}`,
      amount: String(amount || 0),
      note: "",
      date: payload.date || today(),
      time: payload.time || hhmmNow(),
    });
    setTimeout(() => setAskExpense(true), 0); // let list render first
    resetForm();
  }

  // Print ALL orders consumed by a single guest (with property logo/name/details)
  function printGuestOrders(guestId) {
    const g = guests.find((x) => x.id === guestId);
    const list = (orders || []).filter((o) => o.guestId === guestId);
    if (!g) return alert("Guest not found");
    if (!list.length) return alert("No orders for this guest yet");
    openOrdersPrint({
      settings,
      guest: g,
      orders: list,
      money: (v) => moneyFmt(money, v),
    });
  }

  const filtered = useMemo(() => {
    const from = (dFrom || "").slice(0, 10);
    const to = (dTo || "").slice(0, 10);
    const qq = (q || "").trim().toLowerCase();
    return (orders || []).filter((o) => {
      const d = onlyD(o.date || o.createdAt);
      if (from && d < from) return false;
      if (to && d > to) return false;
      if (qq) {
        const blob = `${o.item || ""} ${o.note || ""} ${o.guestName || ""} ${o.roomNo || ""}`.toLowerCase();
        if (!blob.includes(qq)) return false;
      }
      return true;
    });
  }, [orders, q, dFrom, dTo, guests]);

  const totals = useMemo(() => {
    const sum = filtered.reduce((t, r) => t + Number(r.amount || 0), 0);
    const qty = filtered.reduce((t, r) => t + Number(r.qty || 0), 0);
    return { sum, qty, count: filtered.length };
  }, [filtered]);

  // helper: resolve room number for order (use snapshot, else live guest)
  const roomNoFor = (o) =>
    o.roomNo ?? guests.find((g) => g.id === o.guestId)?.roomNo ?? "";

  return (
    <section className="card" data-view="orders">
      <header className="view-head">
        <h2>Orders</h2>
        <div className="actions">
          <button className="btn" onClick={refresh}>Refresh</button>
        </div>
      </header>

      <div className="grid">
        {/* form */}
        <form className="panel" onSubmit={submit}>
          <div className="panel-head">
            <strong>{editing ? "Edit Order" : "Add Order"}</strong>
            {editing && (
              <button type="button" className="btn ghost" onClick={resetForm}>
                Cancel
              </button>
            )}
          </div>

          <div className="form-row">
            <label>Guest</label>
            <select
              className="input guest-select"
              value={form.guestId}
              onChange={(e) => setForm((f) => ({ ...f, guestId: e.target.value }))}
              required
            >
              <option value="">— Select Guest —</option>
              {dropdownGuests
                .slice()
                .sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")))
                .map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} {g.roomNo ? `· Room ${g.roomNo}` : ""} {g.checkedOut ? "· (checked-out)" : ""}
                  </option>
                ))}
            </select>
          </div>

          <div className="inline-3">
            <div>
              <label>Date</label>
              <input
                className="input"
                type="date"
                value={form.date}
                onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
                required
              />
            </div>
            <div>
              <label>Time</label>
              <input
                className="input"
                type="time"
                value={form.time}
                onChange={(e) => setForm((f) => ({ ...f, time: e.target.value }))}
                required
              />
            </div>
            <div>
              <label>Qty</label>
              <input
                className="input"
                type="number"
                min="1"
                step="1"
                value={form.qty}
                onChange={(e) => setForm((f) => ({ ...f, qty: e.target.value }))}
                required
              />
            </div>
          </div>

          <div className="inline-2">
            <div>
              <label>Item</label>
              <input
                className="input"
                value={form.item}
                onChange={(e) => setForm((f) => ({ ...f, item: e.target.value }))}
                placeholder="Tea, Sandwich…"
                required
              />
            </div>
            <div>
              <label>Rate</label>
              <input
                className="input"
                type="number"
                step="1"
                min="0"
                value={form.rate}
                onChange={(e) => setForm((f) => ({ ...f, rate: e.target.value }))}
                required
              />
            </div>
          </div>

          <div className="form-row">
            <label>Note (optional)</label>
            <input
              className="input"
              value={form.note}
              onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
              placeholder="Any details…"
            />
          </div>

          <div className="form-actions">
            <button className="btn primary" type="submit">
              {editing ? "Save Changes" : "Add Order"}
            </button>
          </div>
        </form>

        {/* list */}
        <section className="panel">
          <div className="panel-head">
            <strong>All Orders</strong>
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
                value={dFrom}
                onChange={(e) => setDFrom(e.target.value)}
                title="From"
              />
              <input
                className="input"
                type="date"
                value={dTo}
                onChange={(e) => setDTo(e.target.value)}
                title="To"
              />
            </div>
          </div>

          <div className="panel-sub">
            <div className="muted">Count: {totals.count}</div>
            <div className="muted">Qty: {totals.qty}</div>
            <div className="muted">Amount: {moneyFmt(money, totals.sum)}</div>
          </div>

          <table className="table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Time</th>
                <th>Guest</th>
                <th>Room</th>
                <th>Item</th>
                <th className="r">Qty</th>
                <th className="r">Rate</th>
                <th className="r">Amount</th>
                <th className="r">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((o) => (
                <tr key={o.id}>
                  <td>{onlyD(o.date || o.createdAt)}</td>
                  <td>{o.time || (o.createdAt ? new Date(o.createdAt).toTimeString().slice(0, 5) : "")}</td>
                  <td className="tc">{o.guestName || "-"}</td>
                  <td className="tc">{roomNoFor(o) || "-"}</td>
                  <td>{o.item}</td>
                  <td className="r">{o.qty}</td>
                  <td className="r">{moneyFmt(money, o.rate)}</td>
                  <td className="r"><strong>{moneyFmt(money, o.amount)}</strong></td>
                  <td className="r">
                    <div className="row-actions">
                      <button className="link" onClick={() => editOrder(o)}>Edit</button>
                      {/* Print ALL orders for this guest with property logo/name/details */}
                      <button className="link" onClick={() => printGuestOrders(o.guestId)}>Print</button>
                      <button className="link danger" onClick={() => removeOrder(o)}>Delete</button>
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={9} className="tc muted">No orders</td>
                </tr>
              )}
            </tbody>
          </table>
        </section>
      </div>

      <style>{css}</style>

      {/* Optional expense prompt (order is already saved) */}
      {askExpense && (
        <div className="ovr">
          <div className="ovc" onClick={() => setAskExpense(false)} />
          <div className="dlg" role="dialog" aria-modal="true">
            <div className="dlg-head">
              <strong>Add expense for this order?</strong>
            </div>
            <div className="dlg-body">
              <div className="grid2">
                <div>
                  <label>Category</label>
                  <select className="input" value={expForm.cat}
                          onChange={(e)=>setExpForm(f=>({...f,cat:e.target.value}))}>
                    <option>Guest Expense</option>
                    <option>Kitchen</option>
                    <option>Maintenance</option>
                    <option>Supplies</option>
                    <option>Other</option>
                  </select>
                </div>
                <div>
                  <label>Amount</label>
                  <input className="input" type="number" min="0" step="1"
                         value={expForm.amount}
                         onChange={(e)=>setExpForm(f=>({...f,amount:e.target.value}))}/>
                </div>
                <div className="col-span-2">
                  <label>Title</label>
                  <input className="input" value={expForm.title}
                         onChange={(e)=>setExpForm(f=>({...f,title:e.target.value}))}/>
                </div>
                <div className="col-span-2">
                  <label>Note (optional)</label>
                  <input className="input" value={expForm.note}
                         onChange={(e)=>setExpForm(f=>({...f,note:e.target.value}))}/>
                </div>
                <div>
                  <label>Date</label>
                  <input className="input" type="date" value={expForm.date}
                         onChange={(e)=>setExpForm(f=>({...f,date:e.target.value}))}/>
                </div>
                <div>
                  <label>Time</label>
                  <input className="input" type="time" value={expForm.time}
                         onChange={(e)=>setExpForm(f=>({...f,time:e.target.value}))}/>
                </div>
              </div>
            </div>
            <div className="dlg-foot">
              {/* SKIP: just close; order is already saved */}
              <button type="button" className="btn ghost" onClick={() => setAskExpense(false)}>
                Skip (Order already saved)
              </button>
              {/* SAVE EXPENSE */}
              <button
                type="button"
                className="btn primary"
                onClick={() => {
                  const ttl = (expForm.title || '').trim();
                  const amt = Math.round(Number(expForm.amount || 0));
                  if (!ttl) return alert('Title required');
                  if (!(amt > 0)) return alert('Amount must be > 0');

                  // ensure order still exists
                  if (lastOrder) ensureOrderSaved(lastOrder);

                  const g = guests.find(x => x.id === lastOrder?.guestId);
                  const exp = {
                    id: id8(),
                    date: expForm.date || today(),
                    time: expForm.time || hhmmNow(),
                    cat: expForm.cat || 'Guest Expense',
                    title: ttl,
                    amount: amt,
                    note: (expForm.note || '').trim(),
                    // Optional links
                    orderId: lastOrder?.id || null,
                    guestId: lastOrder?.guestId || null,
                    roomNo: g?.roomNo || null,
                  };
                  update(prev => {
                    const n = { ...prev };
                    n.expenses = [exp, ...(prev.expenses || [])];
                    return n;
                  });
                  setAskExpense(false);
                }}
              >
                Save Expense
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

/* ---------------- styles ---------------- */
const css = `
[data-view="orders"]{--b:#e5e7eb;--muted:#6b7280}
.view-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}
.actions{display:flex;gap:8px}
.btn{height:34px;border:1px solid var(--b);border-radius:10px;background:#fff;padding:0 12px;font-weight:700;cursor:pointer}
.btn.ghost{background:#f8fafc}
.btn.primary{background:#0b3b77;color:#fff;border-color:#0b3b77}
.input{height:34px;border:1px solid var(--b);border-radius:10px;background:#f9fafb;padding:0 10px}
.card{background:#fff;border:1px solid var(--b);border-radius:14px;box-shadow:0 8px 24px rgba(2,8,23,.06);padding:12px}
.grid{display:grid;grid-template-columns:420px 1fr;gap:12px}
.panel{background:#fff;border:1px solid var(--b);border-radius:12px;box-shadow:0 2px 4px rgba(0,0,0,.04);padding:12px}
.panel-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}
.panel-sub{display:flex;gap:16px;margin:8px 0 12px}
.form-row{display:flex;flex-direction:column;gap:6px;margin-bottom:8px}
.inline-3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-bottom:8px}
.inline-2{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px}
.form-actions{display:flex;justify-content:flex-end}
.table{width:100%;border-collapse:separate;border-spacing:0}
.table thead th{background:#f8fafc;border-bottom:1px solid var(--b);padding:8px 10px;text-align:left}
.table td{padding:8px 10px;border-bottom:1px solid var(--b)}
.r{text-align:right}.tc{text-align:center}
.row-actions{display:flex;gap:8px;justify-content:flex-end}
.link{background:none;border:none;padding:0;color:#2563eb;cursor:pointer}
.link.danger{color:#dc2626}
.muted{color:var(--muted)}
@media (max-width:1100px){ .grid{grid-template-columns:1fr} }

/* Expense modal */
.ovr{position:fixed;inset:0;z-index:60}
.ovc{position:absolute;inset:0;background:rgba(2,8,23,.45)}
.dlg{position:relative;z-index:61;width:min(560px,92vw);margin:10vh auto;background:#fff;border:1px solid #e5e7eb;border-radius:12px;box-shadow:0 20px 60px rgba(2,8,23,.3);}
.dlg-head{padding:12px 14px;border-bottom:1px solid #e5e7eb;font-weight:800}
.dlg-body{padding:12px 14px}
.dlg-foot{display:flex;gap:8px;justify-content:flex-end;padding:10px 14px;border-top:1px solid #e5e7eb}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.grid2 .col-span-2{grid-column:1 / -1}
`;
