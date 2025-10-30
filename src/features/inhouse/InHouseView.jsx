// src/features/inhouse/InHouseView.jsx
import { useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "../../lib/store";

/* ---------- utilities ---------- */
const id8 = () => Math.random().toString(36).slice(2, 10);
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
const toLocalISODate = (d = new Date()) =>
  new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const onlyD = (s) => (s || "").slice(0, 10);
const sum = (arr, pluck) => (arr || []).reduce((t, x) => t + Number(pluck ? pluck(x) : x), 0);

function nights(aISO, bISO) {
  if (!aISO || !bISO) return 0;
  const a = new Date(aISO + "T00:00:00");
  const b = new Date(bISO + "T00:00:00");
  return Math.max(0, Math.floor((b - a) / 86400000));
}

/* Finance for a single guest
   - Uses checkOutDate if present (planned or actual), else today
   - Min 1 night
*/
function guestFinance(data, g) {
  const effectiveEnd = g.checkOutDate ? onlyD(g.checkOutDate) : toLocalISODate();
  const ni = Math.max(1, nights(onlyD(g.checkInDate), effectiveEnd));
  const room = ni * Number(g.roomRent || 0);
  const orders = sum(
    (data.orders || []).filter((o) => String(o.guestId) === String(g.id)),
    (o) => o.amount ?? o.total ?? 0
  );
  const paid = sum(
    (data.payments || []).filter((p) => String(p.guestId) === String(g.id)),
    (p) => p.amount ?? p.total ?? 0
  );
  const total = room + orders;
  const due = Math.max(0, total - paid);
  return { nights: ni, room, orders, paid, total, due };
}

function moneyFmt(v, sym = "Rs", locale = "en-PK") {
  const n = Number(v || 0);
  try { return `${sym} ${n.toLocaleString(locale)}`; } catch { return `${sym} ${n}`; }
}
function navigate(to) {
  const clean = to.startsWith("/") ? to : `/${to}`;
  if (clean !== location.pathname + location.search) {
    window.history.pushState({}, "", clean);
    window.dispatchEvent(new Event("popstate"));
  }
}

/* ---------- Dropdown helpers ---------- */
function useClickOutside(ref, onClose) {
  useEffect(() => {
    function handler(e) {
      if (!ref.current) return;
      if (!ref.current.contains(e.target)) onClose?.();
    }
    document.addEventListener("mousedown", handler);
    document.addEventListener("touchstart", handler, { passive: true });
    return () => {
      document.removeEventListener("mousedown", handler);
      document.removeEventListener("touchstart", handler);
    };
  }, [ref, onClose]);
}
function Dropdown({ label = "Actions", items = [], align = "right" }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  useClickOutside(wrapRef, () => setOpen(false));

  return (
    <div className={`dd ${align}`} ref={wrapRef}>
      <button className="btn" onClick={() => setOpen((v) => !v)} aria-haspopup="menu" aria-expanded={open ? "true" : "false"}>
        {label} ▾
      </button>
      {open && (
        <div className="dd-menu" role="menu">
          {items.map((it, i) =>
            it === "sep" ? (
              <div className="dd-sep" key={`sep-${i}`} />
            ) : (
              <button
                key={i}
                role="menuitem"
                className={`dd-item ${it.danger ? "danger" : ""}`}
                onClick={() => { setOpen(false); it.onClick?.(); }}
              >
                {it.icon ? <span className="dd-ico">{it.icon}</span> : null}
                {it.label}
              </button>
            )
          )}
        </div>
      )}
    </div>
  );
}

/* ---------- HOTEL EYE POPUP (includes Room No. & additional guests) ---------- */
function openHotelEyeWindow(guest) {
  const g = guest || {};
  const idLabel = (g.idType || "").toLowerCase() === "passport" ? "Passport No" : "NIC";
  const idValue =
    (g.idType || "").toLowerCase() === "passport"
      ? g.passportNo || g.nic || ""
      : g.nic || g.passportNo || "";

  const subGuests = Array.isArray(g.additionalGuests) ? g.additionalGuests : [];
  const roomNo = g.roomNo || "";
  const attList =
    (Array.isArray(g.attachments) && g.attachments.length && g.attachments) ||
    (g.attachment?.dataURL ? [{ id: "a1", name: g.attachment.name || "attachment", dataUrl: g.attachment.dataURL }] : []);

  const rowsSub = subGuests.length
    ? subGuests
        .map(
          (sg, i) => `
        <tr>
          <td>${i + 1}</td>
          <td>${esc(sg.name || "")}</td>
          <td>${esc(sg.fatherName || "")}</td>
          <td>${esc(sg.idNo || "")}</td>
          <td>${esc(sg.phone || "")}</td>
        </tr>`
        )
        .join("")
    : `<tr><td colspan="5" class="muted">No additional guests</td></tr>`;

  const rowsAtt = (attList || []).length
    ? attList
        .map(
          (a, i) => `
        <tr>
          <td>${i + 1}</td>
          <td>${esc(a.name || "attachment")}</td>
          <td><a download="${esc(a.name || "attachment")}" href="${esc(a.dataUrl || a.dataURL || "")}">Download</a></td>
        </tr>`
        )
        .join("")
    : `<tr><td colspan="3" class="muted">No attachments</td></tr>`;

  const html = `
  <!doctype html>
  <html>
    <head>
      <meta charset="utf-8"/>
      <title>Hotel Eye Entry</title>
      <style>
        :root{--b:#e5e7eb;--muted:#64748b;--ink:#0f172a}
        body{font:14px/1.35 system-ui,Segoe UI,Roboto,Arial;margin:16px;color:var(--ink)}
        h1{margin:0 0 10px 0;font-size:18px}
        .grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
        .card{border:1px solid var(--b);border-radius:10px;padding:12px}
        .kv{display:grid;grid-template-columns:160px 1fr;gap:6px;margin-bottom:6px}
        .k{color:var(--muted)}
        table{width:100%;border-collapse:collapse;margin-top:6px}
        th,td{border:1px solid var(--b);padding:8px;text-align:left}
        thead th{background:#f8fafc}
        .muted{color:var(--muted)}
        .actions{display:flex;gap:8px;margin:8px 0}
        .btn{border:1px solid var(--b);padding:6px 10px;border-radius:8px;background:#fff;cursor:pointer}
        @media print{ .actions{display:none} }
      </style>
    </head>
    <body>
      <h1>Hotel Eye Entry</h1>

      <div class="grid">
        <div class="card">
          <div class="kv"><div class="k">Name</div><div>${esc(g.name || "")}</div></div>
          <div class="kv"><div class="k">Father's Name</div><div>${esc(g.fatherName || "")}</div></div>
          <div class="kv"><div class="k">${esc(idLabel)}</div><div>${esc(idValue)}</div></div>
          <div class="kv"><div class="k">Phone</div><div>${esc(g.mobile || g.altMobile || "")}</div></div>
          <div class="kv"><div class="k">Address</div><div>${esc(g.address || "")}</div></div>
          <div class="kv"><div class="k">Room No.</div><div>${esc(roomNo || "-")}</div></div>
          <div class="actions">
            <button class="btn" onclick="window.print()">Print</button>
            <button class="btn" onclick="window.close()">Close</button>
          </div>
        </div>

        <div class="card">
          <strong>Attachments</strong>
          <table>
            <thead><tr><th>#</th><th>File</th><th>Download</th></tr></thead>
            <tbody>${rowsAtt}</tbody>
          </table>
        </div>
      </div>

      <div class="card" style="margin-top:10px">
        <strong>Additional Guests</strong>
        <table>
          <thead><tr><th>#</th><th>Name</th><th>Father's Name</th><th>ID No</th><th>Phone</th></tr></thead>
          <tbody>${rowsSub}</tbody>
        </table>
      </div>
    </body>
  </html>
  `;
  const w = window.open("", "_blank");
  if (!w) { alert("Popup blocked. Please allow popups for this site."); return; }
  w.document.write(html); w.document.close();
}

/* ---------- Attachment lightbox ---------- */
const lightboxRef = { current: null };
function openAttachmentViewer(items) { lightboxRef.current?.open(items); }
function AttachmentLightbox({ refObj }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  useEffect(() => { refObj.current = { open: (arr) => { setItems(arr || []); setOpen(true); } }; }, [refObj]);
  if (!open) return null;
  return (
    <div className="modal-backdrop" onClick={() => setOpen(false)}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <strong>Attachments</strong>
          <button className="btn ghost" onClick={() => setOpen(false)}>Close</button>
        </div>
        {items.length === 0 ? (
          <div className="muted mini">No attachments</div>
        ) : (
          <div className="attgrid">
            {items.map((a, i) => (
              <div key={a.id || i} className="attcard">
                <div className="mini muted">{a.name || "attachment"}</div>
                {String(a.dataUrl || "").startsWith("data:application/pdf") ? (
                  <div className="mini muted" style={{ padding: "8px 0" }}>PDF document</div>
                ) : (
                  <img src={a.dataUrl} alt={a.name || "attachment"} />
                )}
                <a className="btn" href={a.dataUrl} target="_blank" rel="noreferrer">Open</a>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- Edit Guest Modal ---------- */
function EditGuestModal({ guest, rooms, data, onClose, onSave }) {
  const availableRooms = useMemo(() => rooms, [rooms]);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState(() => ({
    id: guest.id,
    name: guest.name || "",
    fatherName: guest.fatherName || "",
    mobile: guest.mobile || "",
    altMobile: guest.altMobile || "",
    address: guest.address || "",
    idType: guest.idType || "ID Card",
    nic: guest.nic || "",
    passportNo: guest.passportNo || "",
    roomNo: guest.roomNo || "",
    roomRent: String(guest.roomRent || ""),
    checkInDate: onlyD(guest.checkInDate) || toLocalISODate(),
    checkOutDate: guest.checkOutDate ? onlyD(guest.checkOutDate) : "",
    checkedOut: !!guest.checkedOut,
    additionalGuests:
      Array.isArray(guest.additionalGuests) && guest.additionalGuests.length
        ? guest.additionalGuests.map((x) => ({
            id: x.id || id8(),
            name: x.name || "",
            fatherName: x.fatherName || "",
            idNo: x.idNo || "",
            phone: x.phone || "",
          }))
        : [{ id: id8(), name: "", fatherName: "", idNo: "", phone: "" }],
    attachments: Array.isArray(guest.attachments) ? guest.attachments.slice() : [],
    note: guest.note || "",
  }));

  const fileRef = useRef(null);
  function onPickFiles(e) {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const readers = files.map(
      (f) =>
        new Promise((res, rej) => {
          const r = new FileReader();
          r.onload = () => res({ id: id8(), name: f.name, dataUrl: r.result });
          r.onerror = rej;
          r.readAsDataURL(f);
        })
    );
    Promise.all(readers).then((items) => {
      setForm((f) => ({ ...f, attachments: [...(f.attachments || []), ...items] }));
      if (fileRef.current) fileRef.current.value = "";
    });
  }
  function removeAttachment(attId) {
    setForm((f) => ({
      ...f,
      attachments: (f.attachments || []).filter((x) => x.id !== attId),
    }));
  }
  function addSubGuest() {
    setForm((f) => ({
      ...f,
      additionalGuests: [...(f.additionalGuests || []), { id: id8(), name: "", fatherName: "", idNo: "", phone: "" }],
    }));
  }
  function updateSub(id, patch) {
    setForm((f) => ({
      ...f,
      additionalGuests: (f.additionalGuests || []).map((x) => (x.id === id ? { ...x, ...patch } : x)),
    }));
  }
  function removeSub(id) {
    setForm((f) => ({ ...f, additionalGuests: (f.additionalGuests || []).filter((x) => x.id !== id) }));
  }

  function submit(e) {
    e.preventDefault();
    if (!form.name) return alert("Enter guest name");
    setSaving(true);
    try {
      const payload = {
        ...guest,
        ...form,
        roomRent: Number(form.roomRent || 0),
        checkInDate: form.checkInDate || toLocalISODate(),
        checkOutDate: form.checkOutDate || "",
        checkedOut: !!form.checkedOut,
      };
      onSave(payload);
    } finally {
      setSaving(false);
    }
  }

  // Finance preview (live)
  const finance = useMemo(() => guestFinance(data, { ...guest, ...form }), [data, form, guest]);
  const currency = data?.settings?.currencySymbol || "Rs";
  const locale = data?.settings?.numberFormat || "en-PK";

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <strong>Edit Guest</strong>
          <div className="row">
            <button className="btn ghost" onClick={onClose}>Close</button>
            {/* Submit button targets the form below by id */}
            <button className="btn primary" type="submit" form="edit-guest-form" disabled={saving} title="Save changes">
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </div>

        <form id="edit-guest-form" onSubmit={submit} className="stack">
          {/* Identity & Contact */}
          <section className="panel">
            <div className="panel-head"><strong>Identity & Contact</strong></div>
            <div className="inline-3">
              <div>
                <label>Name</label>
                <input className="input" value={form.name} onChange={(e)=>setForm(f=>({...f,name:e.target.value}))} required />
              </div>
              <div>
                <label>Father's Name</label>
                <input className="input" value={form.fatherName} onChange={(e)=>setForm(f=>({...f,fatherName:e.target.value}))} />
              </div>
              <div>
                <label>Mobile</label>
                <input className="input" value={form.mobile} onChange={(e)=>setForm(f=>({...f,mobile:e.target.value}))} />
              </div>
            </div>
            <div className="inline-3">
              <div>
                <label>Alt. Mobile</label>
                <input className="input" value={form.altMobile} onChange={(e)=>setForm(f=>({...f,altMobile:e.target.value}))} />
              </div>
              <div>
                <label>ID Type</label>
                <select className="input" value={form.idType} onChange={(e)=>setForm(f=>({...f,idType:e.target.value}))}>
                  <option>ID Card</option>
                  <option>Passport</option>
                  <option>Driving Licence</option>
                  <option>Other</option>
                </select>
              </div>
              <div>
                <label>{form.idType === "Passport" ? "Passport No" : "NIC"}</label>
                <input
                  className="input"
                  value={form.idType === "Passport" ? form.passportNo : form.nic}
                  onChange={(e)=>
                    setForm((f)=> f.idType === "Passport"
                      ? ({...f, passportNo: e.target.value})
                      : ({...f, nic: e.target.value})
                    )
                  }
                />
              </div>
            </div>
            <div>
              <label>Address</label>
              <input className="input" value={form.address} onChange={(e)=>setForm(f=>({...f,address:e.target.value}))} />
            </div>
          </section>

          {/* Stay */}
          <section className="panel">
            <div className="panel-head"><strong>Stay</strong></div>
            <div className="inline-4">
              <div>
                <label>Room</label>
                <select className="input" value={form.roomNo} onChange={(e)=>setForm(f=>({...f,roomNo:e.target.value}))}>
                  {[...availableRooms.filter(r => !r.occupied || r.number === guest.roomNo)].map((r) => (
                    <option key={r.id} value={r.number}>
                      {r.number} {r.type ? `· ${r.type}` : ""} {r.floor ? `· Fl ${r.floor}` : ""}
                    </option>
                  ))}
                  <option value="">— Unassigned —</option>
                </select>
              </div>
              <div>
                <label>Room Rent (per night)</label>
                <input className="input" type="number" min="0" value={form.roomRent} onChange={(e)=>setForm(f=>({...f,roomRent:e.target.value}))} />
              </div>
              <div>
                <label>Check-In</label>
                <input className="input" type="date" value={form.checkInDate} onChange={(e)=>setForm(f=>({...f,checkInDate:e.target.value}))} />
              </div>
              <div>
                <label>Check-Out</label>
                <input className="input" type="date" value={form.checkOutDate} onChange={(e)=>setForm(f=>({...f,checkOutDate:e.target.value}))} />
              </div>
            </div>
            <label className="row mini muted" style={{ gap: 6, marginTop: 8 }}>
              <input type="checkbox" checked={form.checkedOut} onChange={(e)=>setForm(f=>({...f,checkedOut:e.target.checked}))} />
              Mark as checked-out
            </label>
          </section>

          {/* Additional Guests */}
          <section className="panel">
            <div className="panel-head">
              <strong>Additional Guests</strong>
              <button type="button" className="btn" onClick={addSubGuest}>+ Add</button>
            </div>
            <div className="subguests">
              {(form.additionalGuests || []).map((sg, i) => (
                <div key={sg.id} className="subrow">
                  <div className="inline-4">
                    <div>
                      <label>Name</label>
                      <input className="input" value={sg.name} onChange={(e)=>updateSub(sg.id,{name:e.target.value})} />
                    </div>
                    <div>
                      <label>Father's Name</label>
                      <input className="input" value={sg.fatherName} onChange={(e)=>updateSub(sg.id,{fatherName:e.target.value})} />
                    </div>
                    <div>
                      <label>ID No</label>
                      <input className="input" value={sg.idNo} onChange={(e)=>updateSub(sg.id,{idNo:e.target.value})} />
                    </div>
                    <div>
                      <label>Phone</label>
                      <input className="input" value={sg.phone} onChange={(e)=>updateSub(sg.id,{phone:e.target.value})} />
                    </div>
                  </div>
                  {i > 0 && (
                    <div className="row" style={{ marginTop: 8 }}>
                      <button type="button" className="btn ghost danger" onClick={()=>removeSub(sg.id)}>— Remove</button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* Attachments */}
          <section className="panel">
            <div className="panel-head">
              <strong>Attachments</strong>
              <div className="row">
                <label className="btn" htmlFor="editFiles">Attach</label>
                <input id="editFiles" ref={fileRef} type="file" accept="image/*,application/pdf" multiple hidden onChange={onPickFiles} />
              </div>
            </div>

            {(form.attachments || []).length === 0 ? (
              <div className="muted mini">No attachments</div>
            ) : (
              <div className="attlist">
                {form.attachments.map((a) => (
                  <div key={a.id} className="attcard">
                    <div className="mini muted">{a.name || "attachment"}</div>
                    {String(a.dataUrl || "").startsWith("data:application/pdf") ? (
                      <div className="mini muted" style={{ padding: "8px 0" }}>PDF document</div>
                    ) : (
                      <img src={a.dataUrl} alt={a.name} />
                    )}
                    <div className="row">
                      <a className="btn" href={a.dataUrl} target="_blank" rel="noreferrer">Open</a>
                      <button type="button" className="btn ghost danger" onClick={()=>removeAttachment(a.id)}>Delete</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Notes & Finance Preview */}
          <section className="panel">
            <div className="panel-head"><strong>Notes & Finance Preview</strong></div>
            <div className="inline-2">
              <div>
                <label>Note</label>
                <input className="input" value={form.note} onChange={(e)=>setForm(f=>({...f,note:e.target.value}))} />
              </div>
              <div />
            </div>

            <div className="grid4" style={{ marginTop: 8 }}>
              <div className="kv"><div className="k">Nights</div><div className="v">{finance.nights}</div></div>
              <div className="kv"><div className="k">Room</div><div className="v">{moneyFmt(finance.room, currency, locale)}</div></div>
              <div className="kv"><div className="k">Orders</div><div className="v">{moneyFmt(finance.orders, currency, locale)}</div></div>
              <div className="kv"><div className="k">Paid</div><div className="v">{moneyFmt(finance.paid, currency, locale)}</div></div>
              <div className="kv"><div className="k">Total</div><div className="v">{moneyFmt(finance.total, currency, locale)}</div></div>
              <div className="kv"><div className={`v ${finance.due > 0 ? "danger" : ""}`}>{moneyFmt(finance.due, currency, locale)}</div></div>
            </div>
          </section>
        </form>
      </div>
    </div>
  );
}

/* ---------- main view ---------- */
export default function InHouseView() {
  const { data, update, refresh } = useStore();

  const guests = data?.guests || [];
  const rooms = data?.rooms || [];
  const arrivals = data?.arrivals || [];
  const hotelEyeOn = !!(data?.settings?.hotelEyeEntry);
  const currency = data?.settings?.currencySymbol || "Rs";
  const locale = data?.settings?.numberFormat || "en-PK";

  const occupancy = useMemo(() => {
    const map = new Map();
    for (const g of guests) {
      if (!g?.checkedOut && g?.roomNo) {
        const key = String(g.roomNo);
        if (!map.has(key)) map.set(key, []);
        map.get(key).push(g.id);
      }
    }
    return map;
  }, [guests]);

  const roomsList = useMemo(() => {
    return rooms
      .slice()
      .map((r) => {
        const number = String(r.number ?? r.roomNo ?? r.name ?? "");
        const occupied = (occupancy.get(number) || []).length > 0;
        return {
          id: r.id ?? id8(),
          number,
          type: r.type ?? "",
          floor: r.floor ?? "",
          rent: Number(r.rent ?? r.rate ?? 0),
          note: r.note ?? "",
          occupied,
        };
      })
      .sort((a, b) => {
        const na = Number(a.number), nb = Number(b.number);
        if (isFinite(na) && isFinite(nb)) return na - nb;
        return a.number.localeCompare(b.number);
      });
  }, [rooms, occupancy]);

  const [q, setQ] = useState("");
  const [showCheckedOut, setShowCheckedOut] = useState(false);

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    let list = guests.filter((g) => (showCheckedOut ? true : !g.checkedOut));
    if (query) {
      list = list.filter((g) =>
        String(g.name || "").toLowerCase().includes(query) ||
        String(g.mobile || "").toLowerCase().includes(query) ||
        String(g.roomNo || "").toLowerCase().includes(query)
      );
    }
    return list.sort((a, b) => {
      if (!!a.checkedOut !== !!b.checkedOut) return a.checkedOut ? 1 : -1;
      return String(b.checkInDate || "").localeCompare(String(a.checkInDate || ""));
    });
  }, [guests, q, showCheckedOut]);

  const totals = useMemo(() => {
    const t = { guests: 0, room: 0, orders: 0, paid: 0, total: 0, due: 0 };
    for (const g of filtered) {
      const f = guestFinance(data, g);
      t.guests++; t.room += f.room; t.orders += f.orders; t.paid += f.paid; t.total += f.total; t.due += f.due;
    }
    return t;
  }, [filtered, data]);

  /* ---------- Arrivals (mini) + KPI ---------- */
  const today = toLocalISODate();
  const etaKey = (a) => `${a.etaDate || ""} ${a.etaTime || ""}`.trim();
  const scheduledArrivals = useMemo(
    () => (arrivals || []).filter((a) => (a.status || "scheduled") === "scheduled"),
    [arrivals]
  );
  const arrivalsToday = useMemo(
    () => scheduledArrivals.filter((a) => onlyD(a.etaDate) === today),
    [scheduledArrivals, today]
  );
  const overdueArrivals = useMemo(
    () => scheduledArrivals.filter((a) => (onlyD(a.etaDate) || "") < today),
    [scheduledArrivals, today]
  );
  const top5Arrivals = useMemo(
    () => scheduledArrivals.slice().sort((a,b) => etaKey(a).localeCompare(etaKey(b))).slice(0,5),
    [scheduledArrivals]
  );
  const occupiedCount = useMemo(() => roomsList.filter((r) => r.occupied).length, [roomsList]);
  const occupancyPct = roomsList.length ? Math.round((occupiedCount / roomsList.length) * 100) : 0;

  function convertArrival(a) {
    if (!a?.name || !a?.roomNo) { alert("Arrival needs at least Name and Room to convert."); return; }
    const g = {
      id: id8(),
      name: a.name || "",
      fatherName: a.fatherName || "",
      mobile: a.mobile || "",
      address: a.address || "",
      idType: a.idType || "ID Card",
      nic: a.nic || "",
      passportNo: a.passportNo || "",
      roomNo: a.roomNo || "",
      roomRent: Number(a.roomRent || 0),
      checkInDate: today,
      checkOutDate: "",
      checkedOut: false,
      additionalGuests: (a.additionalGuests || []).map((x) => ({ ...x, id: x.id || id8() })),
      attachments: (a.attachments || []).slice(),
      note: a.note || "",
      createdAt: new Date().toISOString(),
    };
    update((draft) => {
      draft.guests = [g, ...(draft.guests || [])];
      draft.arrivals = (draft.arrivals || []).map((x) => (x.id === a.id ? { ...x, status: "arrived" } : x));
    });
    alert("Arrival converted to Check-In");
    refresh();
  }
  function cancelArrival(a) {
    if (!confirm("Cancel this arrival?")) return;
    update((draft) => {
      draft.arrivals = (draft.arrivals || []).map((x) => (x.id === a.id ? { ...x, status: "cancelled" } : x));
    });
  }

  function onReleaseRoom(guest) {
    if (!guest?.roomNo) return;
    if (!confirm(`Release room ${guest.roomNo} for ${guest.name}?`)) return;
    update((draft) => {
      draft.guests = (draft.guests || []).map((g) => (g.id === guest.id ? { ...g, roomNo: "" } : g));
    });
  }
  function onChangeRoom(guest) {
    const current = String(guest.roomNo || "");
    const next = prompt(`Enter new room number (current: ${current || "none"})`, current);
    if (next == null) return;
    const trimmed = String(next).trim();
    if (!trimmed) return;
    const avail = trimmed === current || !roomsList.some((r) => r.number === trimmed && r.occupied);
    if (!avail) { alert("That room appears to be occupied. Pick another."); return; }
    update((draft) => {
      draft.guests = (draft.guests || []).map((g) => (g.id === guest.id ? { ...g, roomNo: trimmed } : g));
    });
  }
  function onReceivePayment(guest) { navigate(`/payments?guest=${encodeURIComponent(guest.id)}`); }
  function onAddOrder(guest) { navigate(`/add-orders?guest=${encodeURIComponent(guest.id)}`); }
  function onCheckout(guest) { navigate(`/check-out?guest=${encodeURIComponent(guest.id)}`); }
  function onHotelEye(guest) {
    if (!(data?.settings?.hotelEyeEntry)) { alert('Enable "Hotel Eye Entry" in Settings → Integrations to use this action.'); return; }
    openHotelEyeWindow(guest);
  }

  const [editing, setEditing] = useState(null);

  return (
    <section className="card" data-view="inhouse">
      <header className="view-head">
        <h2>In-House Guests</h2>
        <div className="row">
          <input className="input" placeholder="Search by name / room / phone…" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 280 }} />
          <label className="row mini muted" style={{ gap: 6 }}>
            <input type="checkbox" checked={showCheckedOut} onChange={(e) => setShowCheckedOut(e.target.checked)} />
            Show checked-out
          </label>
          <button className="btn ghost" onClick={refresh}>Refresh</button>
        </div>
      </header>

      {/* KPI STRIP */}
      <div className="kpi">
        <div className="kcard">
          <div className="klabel">In-House</div>
          <div className="kval">{guests.filter(g=>!g.checkedOut).length}</div>
        </div>
        <div className="kcard">
          <div className="klabel">Occupancy</div>
          <div className="kval">{roomsList.filter(r=>r.occupied).length}/{roomsList.length} <span className="muted mini">({roomsList.length ? Math.round((roomsList.filter(r=>r.occupied).length/roomsList.length)*100) : 0}%)</span></div>
        </div>
        <div className="kcard">
          <div className="klabel">Balance Due (shown)</div>
          <div className={`kval ${totals.due>0?"danger":""}`}>{moneyFmt(totals.due, currency, locale)}</div>
        </div>
        <div className="kcard">
          <div className="klabel">Arrivals</div>
          <div className="kval">{(arrivals || []).filter(a => (a.status||"scheduled")==="scheduled" && onlyD(a.etaDate)===toLocalISODate()).length} <span className="muted mini">today</span> · {(arrivals || []).filter(a => (a.status||"scheduled")==="scheduled" && (onlyD(a.etaDate)||"")<toLocalISODate()).length} <span className="muted mini">overdue</span></div>
        </div>
      </div>

      {/* MINI ARRIVALS QUEUE */}
      <div className="panel">
        <div className="panel-head">
          <strong>Upcoming Arrivals</strong>
          <div className="row mini muted">
            <span>Scheduled: { (arrivals || []).filter(a => (a.status||"scheduled")==="scheduled").length }</span>
            <button className="btn ghost" onClick={()=>navigate("/check-in")}>Open Check-In</button>
          </div>
        </div>
        {(() => {
          const list = (arrivals || []).filter(a => (a.status||"scheduled")==="scheduled")
            .slice().sort((a,b)=>(`${a.etaDate||""} ${a.etaTime||""}`).localeCompare(`${b.etaDate||""} ${b.etaTime||""}`))
            .slice(0,5);
          if (list.length === 0) return <div className="muted mini">No upcoming arrivals.</div>;
          return (
            <table className="table mini">
              <thead>
                <tr>
                  <th>Name</th><th>Phone</th><th>Room</th><th>ETA</th><th className="r">Advance</th><th className="r">Actions</th>
                </tr>
              </thead>
              <tbody>
                {list.map((a)=>(
                  <tr key={a.id}>
                    <td>{a.name || "-"}</td>
                    <td>{a.mobile || "-"}</td>
                    <td>{a.roomNo || "-"}</td>
                    <td>{onlyD(a.etaDate) || "-"} {a.etaTime || ""}</td>
                    <td className="r">{moneyFmt(a.advance || 0, currency, locale)}</td>
                    <td className="r">
                      <div className="row" style={{justifyContent:"flex-end"}}>
                        <button className="btn" onClick={()=>convertArrival(a)}>Convert to Check-In</button>
                        <button className="btn ghost danger" onClick={()=>cancelArrival(a)}>Cancel</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          );
        })()}
      </div>

      <div className="panel">
        <table className="table">
          <thead>
            <tr>
              <th>Guest</th>
              <th>Room</th>
              <th>Check-In</th>
              <th>Check-Out</th>
              <th>Nights</th>
              <th>Room (Rs)</th>
              <th>Orders (Rs)</th>
              <th>Paid (Rs)</th>
              <th>Total (Rs)</th>
              <th>Due (Rs)</th>
              <th>Status</th>
              <th className="r">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr><td colSpan={12} className="tc muted">No guests to show</td></tr>
            ) : (
              filtered.map((g) => {
                const f = guestFinance(data, g);
                const menuItems = [
                  { label: "Edit", onClick: () => setEditing(g) },
                  { label: "Change Room", onClick: () => onChangeRoom(g) },
                  ...(g.roomNo ? [{ label: "Release Room", onClick: () => onReleaseRoom(g) }] : []),
                  "sep",
                  { label: "Add Order", onClick: () => onAddOrder(g) },
                  { label: "Receive Payment", onClick: () => onReceivePayment(g) },
                  { label: "Checkout", onClick: () => onCheckout(g) },
                  "sep",
                  { label: "Hotel Eye Entry", onClick: () => onHotelEye(g) },
                  ...(Array.isArray(g.attachments) && g.attachments.length
                    ? ["sep", { label: "Open Attachments", onClick: () => openAttachmentViewer(g.attachments) }]
                    : []),
                ];
                return (
                  <tr key={g.id}>
                    <td>
                      <div className="g-primary">{g.name || "-"}</div>
                      <div className="g-sub muted mini">
                        {g.mobile || "-"}
                        {g.passportNo || g.nic ? ` · ${g.passportNo || g.nic}` : ""}
                      </div>
                    </td>
                    <td>{g.roomNo || <span className="muted">—</span>}</td>
                    <td>{onlyD(g.checkInDate) || <span className="muted">—</span>}</td>
                    <td>{onlyD(g.checkOutDate) || <span className="muted">—</span>}</td>
                    <td>{f.nights}</td>
                    <td>{moneyFmt(f.room, currency, locale)}</td>
                    <td>{moneyFmt(f.orders, currency, locale)}</td>
                    <td>{moneyFmt(f.paid, currency, locale)}</td>
                    <td>{moneyFmt(f.total, currency, locale)}</td>
                    <td><b className={f.due > 0 ? "danger" : ""}>{moneyFmt(f.due, currency, locale)}</b></td>
                    <td>
                      {g.checkedOut ? <span className="badge gray">Checked-out</span>
                        : g.roomNo ? <span className="badge green">In-house</span>
                        : <span className="badge amber">Unassigned</span>}
                    </td>
                    <td className="r"><Dropdown label="Actions" items={menuItems} /></td>
                  </tr>
                );
              })
            )}
          </tbody>
          <tfoot>
            <tr className="totals">
              <td><b>Totals</b> <span className="muted mini">({totals.guests} guests)</span></td>
              <td /><td /><td /><td />
              <td><b>{moneyFmt(totals.room, currency, locale)}</b></td>
              <td><b>{moneyFmt(totals.orders, currency, locale)}</b></td>
              <td><b>{moneyFmt(totals.paid, currency, locale)}</b></td>
              <td><b>{moneyFmt(totals.total, currency, locale)}</b></td>
              <td><b className={totals.due > 0 ? "danger" : ""}>{moneyFmt(totals.due, currency, locale)}</b></td>
              <td /><td />
            </tr>
          </tfoot>
        </table>
      </div>

      {editing && (
        <EditGuestModal
          guest={editing}
          rooms={roomsList}
          data={data}
          onClose={() => setEditing(null)}
          onSave={(patch) => {
            update((draft) => {
              draft.guests = (draft.guests || []).map((g) => (g.id === editing.id ? { ...g, ...patch } : g));
            });
            setEditing(null);
          }}
        />
      )}

      <AttachmentLightbox refObj={lightboxRef} />
      <style>{styles}</style>
    </section>
  );
}

/* ---------- styles ---------- */
const styles = `
[data-view="inhouse"]{--b:#e5e7eb;--muted:#6b7280;--shadow:0 8px 24px rgba(2,8,23,.06),0 1px 5px rgba(2,8,23,.06)}
.view-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}
.row{display:flex;gap:8px;align-items:center}
.btn{height:36px;border:1px solid var(--b);border-radius:10px;background:#fff;font-weight:700;cursor:pointer;padding:0 12px}
.btn.primary{background:#2563eb;border-color:#2563eb;color:#fff}
.btn.ghost{background:#f8fafc}
.btn.ghost.danger{color:#dc2626}
.input{height:38px;border:1px solid var(--b);border-radius:10px;background:#f9fafb;padding:0 10px}
.card{background:#fff;border:1px solid var(--b);border-radius:14px;box-shadow:var(--shadow);padding:12px}
.panel{background:#fff;border:1px solid var(--b);border-radius:14px;box-shadow:var(--shadow);padding:12px;margin-bottom:10px}
.table{width:100%;border-collapse:separate;border-spacing:0}
.table thead th{background:#f8fafc;border-bottom:1px solid var(--b);padding:10px;text-align:left;font-weight:700}
.table td{padding:10px;border-bottom:1px solid var(--b);vertical-align:top}
.r{text-align:right}.tc{text-align:center}
.g-primary{font-weight:700}
.g-sub{margin-top:2px}
.badge{display:inline-flex;align-items:center;gap:6px;height:24px;padding:0 8px;border-radius:999px;border:1px solid var(--b);font-size:12px}
.badge.green{background:#ecfdf5;border-color:#a7f3d0;color:#065f46}
.badge.gray{background:#f3f4f6;border-color:#e5e7eb;color:#374151}
.badge.amber{background:#fffbeb;border-color:#fde68a;color:#92400e}
.totals td{background:#f8fafc}
.muted{color:var(--muted)} .mini{font-size:12px}
.link{background:none;border:none;padding:0;color:#2563eb;cursor:pointer}
.link:hover{text-decoration:underline}
.danger{color:#b91c1c}

/* KPI strip */
.kpi{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-bottom:10px}
.kcard{border:1px solid var(--b);border-radius:12px;padding:10px;background:#fff}
.klabel{font-size:12px;color:var(--muted);margin-bottom:4px}
.kval{font-weight:800;font-size:18px}

/* Dropdown */
.dd{position:relative;display:inline-block}
.dd.right .dd-menu{right:0}
.dd .dd-menu{
  position:absolute; top:100%; min-width:180px; margin-top:6px; background:#fff;
  border:1px solid var(--b); border-radius:12px; box-shadow:var(--shadow); z-index:20; padding:6px;
}
.dd-item{
  display:flex; align-items:center; gap:8px; width:100%;
  background:none; border:none; text-align:left; cursor:pointer;
  padding:8px 10px; border-radius:8px; font-weight:600; color:#111827;
}
.dd-item:hover{background:#f1f5f9}
.dd-item.danger{color:#b91c1c}
.dd-sep{height:1px;background:#e5e7eb;margin:6px 2px}
.dd-ico{opacity:.7}

/* modal + attachment grid */
.modal-backdrop{position:fixed;inset:0;background:rgba(2,8,23,.45);display:flex;align-items:center;justify-content:center;z-index:60;padding:10px}
.modal{width:min(980px,100%);background:#fff;border-radius:14px;border:1px solid var(--b);box-shadow:0 10px 30px rgba(0,0,0,.2);padding:12px;max-height:92vh;overflow:auto}
.modal.wide{width:min(1100px,100%)}
.modal-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}
.stack{display:grid;gap:12px}
.inline-4{display:grid;grid-template-columns:1fr 1fr 1fr 1fr;gap:8px}
.inline-3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px}
.inline-2{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.grid4{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
.kv .k{font-size:12px;color:var(--muted)}
.kv .v{font-weight:800}
.attlist{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
.attcard{border:1px solid var(--b);border-radius:12px;padding:8px}
.attcard img{width:100%;max-height:140px;object-fit:cover;border-radius:8px;border:1px solid #f1f5f9}
.attgrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}

@media (max-width:1200px){ .inline-4{grid-template-columns:1fr 1fr} }
@media (max-width:900px){
  .inline-3{grid-template-columns:1fr}
  .attgrid{grid-template-columns:repeat(2,minmax(0,1fr))}
  .kpi{grid-template-columns:repeat(2,minmax(0,1fr))}
}
@media (max-width:640px){
  .inline-4{grid-template-columns:1fr}
  .attlist{grid-template-columns:1fr 1fr}
  .attgrid{grid-template-columns:1fr}
  .kpi{grid-template-columns:1fr}
}
`;
