// src/features/payments/PaymentsView.jsx
import { useEffect, useMemo, useState } from "react";
import { useStore } from "../../lib/store";

/* ----------------- helpers ----------------- */
const d10 = (d = new Date()) => d.toISOString().slice(0, 10);
const today = () => d10();
const onlyD = (s) => (s || "").slice(0, 10);
const id8 = () => Math.random().toString(36).slice(2, 10);
const moneyFmt = (fn, v) => (fn ? fn(v) : `Rs ${Number(v || 0).toLocaleString()}`);

function sum(arr, pluck) {
  return (arr || []).reduce((t, x) => t + Number(pluck ? pluck(x) : x), 0);
}
const nnum = (v) => (isFinite(+v) ? +v : 0);

function nights(aISO, bISO) {
  if (!aISO || !bISO) return 0;
  const a = new Date(aISO + "T00:00:00");
  const b = new Date(bISO + "T00:00:00");
  return Math.max(0, Math.floor((b - a) / 86400000));
}

/* ✅ ALIGNMENT FIX:
   Use planned/actual checkOutDate if present; else today.
   Same-day stay counts as 1 night.
*/
function guestFinance(data, g) {
  if (!g) return { room: 0, orders: 0, paid: 0, total: 0, due: 0, nights: 0 };
  const effectiveEnd = g.checkOutDate ? onlyD(g.checkOutDate) : today();
  const ni = Math.max(1, nights(onlyD(g.checkInDate), effectiveEnd));
  const room = ni * nnum(g.roomRent);

  const gid = String(g.id);
  const orders = sum(
    (data.orders || []).filter((o) => String(o.guestId) === gid),
    (o) => o.amount ?? o.total ?? 0
  );
  const paid = sum(
    (data.payments || []).filter((p) => String(p.guestId) === gid),
    (p) => p.amount ?? p.total ?? 0
  );

  const total = room + orders;
  const due = Math.max(0, total - paid);
  return { room, orders, paid, total, due, nights: ni };
}

/* ---------- logo + name from settings (robust) ---------- */
function isUsableLogo(v) {
  if (typeof v !== "string") return false;
  const s = v.trim();
  return (
    !!s &&
    (s.startsWith("data:image/") ||
      /^(https?:)?\/\//i.test(s) ||
      s.startsWith("/") ||
      s.startsWith("./") ||
      s.startsWith("../"))
  );
}

// Match Settings priorities: logo → logoUrl → brandLogo → hotelLogo (then tolerant extras)
function pickLogo(s) {
  const settings = s || {};
  const ordered = [
    settings.logo,
    settings.logoUrl,
    settings.brandLogo,
    settings.hotelLogo,

    // tolerant fallbacks
    settings.logoDataUrl,
    settings.navLogo,
    settings.topbarLogo,
    settings.companyLogo,
    settings.invoiceLogo,
    settings.appLogo,
    settings.brand?.logo,
    settings.brand?.logoUrl,
    settings.theme?.logo,
    settings.theme?.logoUrl,
    settings.appearance?.logo,
    settings.appearance?.logoUrl,
  ];
  for (const c of ordered) {
    if (isUsableLogo(c)) return String(c);
  }
  return "";
}

function pickHotelName(s) {
  return (
    s?.hotelName || // ← first (per your Settings)
    s?.propertyName ||
    s?.name ||
    s?.brandName ||
    s?.companyName ||
    "Hotel"
  );
}

/* ----------------- print (invoice/receipt) ----------------- */
function openPrintable({ type, settings, guest, payment, money, finance }) {
  const prop = settings || {};
  const g = guest || {};
  const logo = pickLogo(prop);
  const hotelName = pickHotelName(prop);
  const title = type === "invoice" ? "Payment Invoice" : "Payment Receipt";
  const payAmt = Number(payment.amount || 0);

  const totalsHtml =
    type === "receipt"
      ? `
        <tfoot>
          <tr><td colspan="3" class="r">Current Paid</td><td class="r"><b>${money(payAmt)}</b></td></tr>
        </tfoot>
      `
      : `
        <tfoot>
          <tr><td colspan="3" class="r">Total</td><td class="r"><b>${money(payAmt)}</b></td></tr>
        </tfoot>
      `;

  const html = `
  <style>
    *{font-family:system-ui,Segoe UI,Roboto,Arial; box-sizing:border-box}
    .wrap{max-width:860px;margin:0 auto;padding:24px}
    .h{display:flex;justify-content:space-between;align-items:center;margin-bottom:16px}
    .brand{display:flex;align-items:center;gap:12px}
    .brand img{height:42px;object-fit:contain}
    .brand .name{font-weight:800;font-size:20px}
    .meta{font-size:12px;color:#6b7280}
    .block{border:1px solid #e5e7eb;border-radius:12px;padding:12px;margin:12px 0;background:#fff}
    .tt{font-weight:700;margin-bottom:4px}
    table{width:100%;border-collapse:collapse}
    th,td{padding:10px;border-bottom:1px solid #e5e7eb;text-align:left}
    tfoot td{font-weight:800}
    .r{text-align:right}
    .muted{color:#6b7280}
    .totals{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:12px}
    .kvs{border:1px solid #e5e7eb;border-radius:12px;padding:10px}
    .kvs .row{display:flex;justify-content:space-between;padding:4px 0}
    .kvs .row.total{font-weight:800}
    .kvs .row.due{color:#111}
    @media print {.no-print{display:none}}
  </style>

  <div class="wrap">
    <div class="h">
      <div class="brand">
        ${logo ? `<img src="${logo}" alt="">` : ""}
        <div>
          <div class="name">${hotelName}</div>
          <div class="meta">
            ${prop.address || ""}${prop.address ? "<br/>" : ""}
            ${prop.phone || ""} ${prop.email ? "· " + prop.email : ""}
          </div>
        </div>
      </div>
      <div style="text-align:right">
        <div style="font-size:20px;font-weight:800">${title}</div>
        <div class="meta">#${payment.code || payment.id}<br/>${onlyD(payment.date || payment.createdAt) || today()}</div>
      </div>
    </div>

    <div class="block">
      <div class="tt">Guest</div>
      <div>${g.name || "-"} &nbsp; ${g.mobile ? "· " + g.mobile : ""}</div>
      <div class="meta">Room ${g.roomNo || "-"} · Check-in ${onlyD(g.checkInDate) || "-"} ${g.checkOutDate ? "· Check-out " + onlyD(g.checkOutDate) : ""}</div>
    </div>

    <table>
      <thead><tr><th>Description</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">Amount</th></tr></thead>
      <tbody>
        <tr>
          <td>Payment</td>
          <td class="r">1</td>
          <td class="r">${money(payAmt)}</td>
          <td class="r">${money(payAmt)}</td>
        </tr>
      </tbody>
      ${totalsHtml}
    </table>

    <div class="totals">
      <div class="kvs">
        <div class="row"><div>Nights</div><div>${finance?.nights ?? "-"}</div></div>
        <div class="row"><div>Room</div><div>${money(finance?.room || 0)}</div></div>
        <div class="row"><div>Orders</div><div>${money(finance?.orders || 0)}</div></div>
        <div class="row"><div>Paid to Date</div><div>${money(finance?.paid || 0)}</div></div>
        <div class="row total"><div>Total</div><div>${money(finance?.total || 0)}</div></div>
        <div class="row due"><div>Balance Due</div><div>${money(finance?.due || 0)}</div></div>
      </div>
      <div class="kvs">
        <div class="row"><div>Method</div><div>${payment.method || "-"}</div></div>
        <div class="row"><div>Reference</div><div>${payment.ref || "-"}</div></div>
        ${prop.receiptNote ? `<div class="row"><div>Note</div><div>${prop.receiptNote}</div></div>` : ""}
      </div>
    </div>

    ${prop.printFooter ? `<div class="note muted">${prop.printFooter}</div>` : ""}
  </div>
  `;

  const w = window.open("", "_blank");
  if (!w) return;
  w.document.write(`<html><head><meta charset="utf-8"><title>${title}</title></head><body>${html}</body></html>`);
  w.document.close();
}

/* ----------------- main view ----------------- */
export default function PaymentsView() {
  const { data, update, money, refresh } = useStore();

  const guests = data?.guests || [];
  const settings = data?.settings || {};
  const payments = data?.payments || [];

  const sym = settings.currencySymbol ?? "Rs";

  /* filters */
  const [q, setQ] = useState("");
  const [dFrom, setDFrom] = useState("");
  const [dTo, setDTo] = useState("");

  /* form state */
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(() => ({
    id: null,
    guestId: "",
    date: today(),
    amount: "",
    method: "Cash",
    ref: "",
    note: "",
  }));

  /* derived */
  const selGuest = useMemo(() => guests.find((g) => g.id === form.guestId) || null, [guests, form.guestId]);

  // Only show NOT checked-out guests in dropdown, but if editing an old record, include that guest
  const dropdownGuests = useMemo(() => {
    const active = guests.filter((g) => !g.checkedOut);
    if (selGuest && selGuest.checkedOut && !active.find((a) => a.id === selGuest.id)) {
      return [selGuest, ...active];
    }
    return active;
  }, [guests, selGuest]);

  // ✅ Finance now matches In-House/Checkout
  const finance = useMemo(
    () => (selGuest ? guestFinance(data, selGuest) : { room: 0, orders: 0, paid: 0, total: 0, due: 0, nights: 0 }),
    [data, selGuest]
  );

  const filtered = useMemo(() => {
    let list = payments.filter(
      (p) =>
        !q ||
        String(p.guestName || "")
          .toLowerCase()
          .includes(q.toLowerCase()) ||
        String(p.ref || "")
          .toLowerCase()
          .includes(q.toLowerCase())
    );
    if (dFrom) list = list.filter((p) => onlyD(p.date || p.createdAt) >= dFrom);
    if (dTo) list = list.filter((p) => onlyD(p.date || p.createdAt) <= dTo);
    return list.sort((a, b) =>
      String(b.date || b.createdAt || "").localeCompare(String(a.date || a.createdAt || ""))
    );
  }, [payments, q, dFrom, dTo]);

  /* actions */
  function resetForm() {
    setEditing(null);
    setForm({ id: null, guestId: "", date: today(), amount: "", method: "Cash", ref: "", note: "" });
  }

  function editPayment(p) {
    setEditing(p);
    setForm({
      id: p.id,
      guestId: p.guestId,
      date: onlyD(p.date || p.createdAt) || today(),
      amount: String(p.amount ?? p.total ?? 0),
      method: p.method || "Cash",
      ref: p.ref || "",
      note: p.note || "",
    });
  }

  function removePayment(p) {
    if (!confirm("Delete this payment?")) return;
    update((draft) => {
      draft.payments = (draft.payments || []).filter((x) => x.id !== p.id);
    });
  }

  function submit(e) {
    e.preventDefault();
    if (!form.guestId) return alert("Select a guest");
    const amt = Number(form.amount);
    if (!isFinite(amt) || amt <= 0) return alert("Enter a valid amount");

    const guest = guests.find((g) => g.id === form.guestId);
    const payload = {
      id: form.id || id8(),
      guestId: form.guestId,
      guestName: guest?.name || "",
      date: form.date || today(),
      amount: amt,
      method: form.method || "Cash",
      ref: form.ref || "",
      note: form.note || "",
      createdAt: new Date().toISOString(),
    };

    update((draft) => {
      const arr = draft.payments || [];
      const i = arr.findIndex((x) => x.id === payload.id);
      if (i >= 0) arr[i] = { ...arr[i], ...payload };
      else arr.unshift(payload);
      draft.payments = arr;
    });
    resetForm();
  }

  /* UI helpers */
  const quickPay = (portion) => {
    if (!selGuest) return;
    const amt = Math.max(0, Math.round(finance.due * portion));
    setForm((f) => ({ ...f, amount: String(amt) }));
  };

  const printReceipt = (p) => {
    const guest = guests.find((g) => g.id === p.guestId);
    const fin = guest ? guestFinance(data, guest) : null;
    openPrintable({
      type: "receipt",
      settings,
      guest,
      payment: p,
      money: (v) => moneyFmt(money, v),
      finance: fin,
    });
  };

  const printInvoice = (p) => {
    const guest = guests.find((g) => g.id === p.guestId);
    const fin = guest ? guestFinance(data, guest) : null;
    openPrintable({
      type: "invoice",
      settings,
      guest,
      payment: p,
      money: (v) => moneyFmt(money, v),
      finance: fin,
    });
  };

  return (
    <section className="card" data-view="payments">
      <header className="view-head">
        <h2>Payments</h2>
        <div className="actions">
          <button className="btn" onClick={refresh}>
            Refresh
          </button>
        </div>
      </header>

      {/* form + list */}
      <div className="grid">
        <form className="panel" onSubmit={submit}>
          <div className="panel-head">
            <strong>{editing ? "Edit Payment" : "Add Payment"}</strong>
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
                    {g.name} {g.roomNo ? `· Room ${g.roomNo}` : ""}
                    {g.checkedOut ? " · (Checked-out)" : ""}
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
              <label>Amount</label>
              <input
                className="input"
                type="number"
                min="0"
                step="1"
                value={form.amount}
                onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
                required
              />
            </div>
            <div>
              <label>Method</label>
              <select
                className="input"
                value={form.method}
                onChange={(e) => setForm((f) => ({ ...f, method: e.target.value }))}
              >
                <option>Cash</option>
                <option>Card</option>
                <option>Bank Transfer</option>
                <option>Online</option>
                <option>Other</option>
              </select>
            </div>
          </div>

          <div className="inline-2">
            <div>
              <label>Reference</label>
              <input
                className="input"
                value={form.ref}
                onChange={(e) => setForm((f) => ({ ...f, ref: e.target.value }))}
                placeholder="Receipt no., Txn id…"
              />
            </div>
            <div>
              <label>Note</label>
              <input
                className="input"
                value={form.note}
                onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
                placeholder="Any note (optional)"
              />
            </div>
          </div>

          {/* guest finance summary */}
          <div className="finance">
            <div className="badge">
              Due: <b>{moneyFmt(money, finance.due)}</b>
            </div>
            <div className="gap"></div>
            <button type="button" className="btn ghost" onClick={() => quickPay(1)}>
              Pay Full
            </button>
            <button type="button" className="btn ghost" onClick={() => quickPay(0.5)}>
              Pay 50%
            </button>
          </div>

          <div className="form-actions">
            <button type="submit" className="btn primary">
              {editing ? "Save" : "Add Payment"}
            </button>
          </div>
        </form>

        {/* list */}
        <section className="panel">
          <div className="panel-head">
            <strong>Payments List</strong>
            <div className="filters">
              <input
                className="input"
                placeholder="Search by guest/ref…"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
              <input className="input" type="date" value={dFrom} onChange={(e) => setDFrom(e.target.value)} />
              <input className="input" type="date" value={dTo} onChange={(e) => setDTo(e.target.value)} />
            </div>
          </div>

          <table className="table mini">
            <thead>
              <tr>
                <th>Date</th>
                <th>Guest</th>
                <th>Method</th>
                <th>Ref</th>
                <th className="r">Amount&nbsp;({sym})</th>
                <th className="r">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="muted tc">
                    No payments
                  </td>
                </tr>
              ) : (
                filtered.map((p) => (
                  <tr key={p.id}>
                    <td>{onlyD(p.date || p.createdAt)}</td>
                    <td>{p.guestName || guests.find((g) => g.id === p.guestId)?.name || "-"}</td>
                    <td>{p.method || "-"}</td>
                    <td>{p.ref || "-"}</td>
                    <td className="r">{moneyFmt(money, p.amount ?? p.total ?? 0)}</td>
                    <td className="r">
                      <div className="row-actions">
                        <button className="link" onClick={() => editPayment(p)}>
                          Edit
                        </button>
                        <button className="link" onClick={() => printReceipt(p)}>
                          Receipt
                        </button>
                        <button className="link" onClick={() => printInvoice(p)}>
                          Invoice
                        </button>
                        <button className="link danger" onClick={() => removePayment(p)}>
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={4}>Total&nbsp;({sym})</td>
                <td className="r">{moneyFmt(money, sum(filtered, (x) => x.amount ?? x.total ?? 0))}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </section>
      </div>

      <style>{styles}</style>
    </section>
  );
}

/* ----------------- styles ----------------- */
const styles = `
[data-view="payments"]{--b:#e5e7eb;--muted:#6b7280;--shadow:0 8px 24px rgba(2,8,23,.06),0 1px 5px rgba(2,8,23,.06)}
.view-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px}
.actions .btn{height:36px}
.grid{display:grid;grid-template-columns:1fr 2fr;gap:12px}
.panel{background:#fff;border:1px solid var(--b);border-radius:14px;box-shadow:var(--shadow);padding:12px}
.panel-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:6px}
.filters{display:flex;gap:6px;align-items:center}
.input{height:38px;border:1px solid var(--b);border-radius:10px;background:#f9fafb;padding:0 10px}
.input.guest-select{border-color:#111827;background:#fffef5;box-shadow:0 0 0 3px rgba(17,24,39,.08)}
.btn{height:38px;border:1px solid var(--b);border-radius:10px;background:#fff;font-weight:700;cursor:pointer}
.btn.primary{background:#111827;border-color:#111827;color:#fff}
.btn.ghost{background:#f8fafc}
.form-row{display:flex;flex-direction:column;gap:6px;margin-bottom:8px}
.inline-3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-bottom:8px}
.inline-2{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px}
.finance{display:flex;align-items:center;gap:8px;margin:4px 0 10px}
.badge{background:#eef2ff;border:1px solid #c7d2fe;color:#1e40af;border-radius:999px;padding:6px 10px;font-weight:700}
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
`;
