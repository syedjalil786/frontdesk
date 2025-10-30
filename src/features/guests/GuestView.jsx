// src/features/guests/GuestsView.jsx
import { useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "../../lib/store";

/* -------------- helpers -------------- */
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
const todayISO = () => new Date().toISOString().slice(0, 10);
const nowTime = () => new Date().toTimeString().slice(0, 5);
const uid = () => Math.random().toString(36).slice(2, 10);
const round0 = (n) => Math.round(Number(n || 0));
const dOnly = (s) => (s || "").slice(0, 10);

const digits = (s) => String(s || "").replace(/\D+/g, "");
function normCNIC(v) { const d = digits(v); return d || ""; }
function normPhone(v) {
  let d = digits(v);
  if (d.startsWith("0092")) d = d.slice(4);
  if (d.startsWith("92")) d = d.slice(2);
  if (d.length === 10) d = "0" + d;
  return d || "";
}

function diffNights(aISO, bISO) {
  if (!aISO || !bISO) return 0;
  const a = new Date(aISO + "T00:00:00");
  const b = new Date(bISO + "T00:00:00");
  return Math.max(0, Math.floor((b - a) / 86400000));
}
/* ✅ Always bill at least 1 night */
function nightsForStay(st) {
  const n = diffNights(dOnly(st.checkIn || ""), dOnly(st.checkOut || ""));
  return Math.max(1, n);
}

const MMM = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const fmtD = (iso) => {
  if (!iso) return "—";
  const d = new Date(iso.slice(0,10) + "T00:00:00");
  if (isNaN(d)) return "—";
  const dd = String(d.getDate()).padStart(2,"0");
  return `${dd}-${MMM[d.getMonth()]}-${d.getFullYear()}`;
};

/* Preferred rate map in settings.ratebook keyed by identity */
const getRatebook = (D) => (D?.settings?.ratebook && typeof D.settings.ratebook === "object") ? D.settings.ratebook : {};
const preferredKeyForGuest = (g) => {
  const c = normCNIC(g?.cnic), p = normPhone(g?.mobile);
  if (c) return `cnic:${c}`;
  if (p) return `phone:${p}`;
  return "";
};
const getPreferredRate = (D, key) => Number(getRatebook(D)[key] || 0) || 0;

/* Identity cluster (CNIC/Phone) */
function identityCluster(D, seedGuest) {
  const seedCNIC = normCNIC(seedGuest?.cnic);
  const seedPhone = normPhone(seedGuest?.mobile);
  const ids = new Set();
  const phones = new Set();
  const cnics = new Set();
  if (seedCNIC) cnics.add(seedCNIC);
  if (seedPhone) phones.add(seedPhone);
  const all = D?.guests || [];
  for (const g of all) {
    const c = normCNIC(g.cnic), p = normPhone(g.mobile);
    if ((seedCNIC && c && c === seedCNIC) || (seedPhone && p && p === seedPhone)) {
      ids.add(g.id);
      if (c) cnics.add(c);
      if (p) phones.add(p);
    }
  }
  if (!ids.size && seedGuest?.id) ids.add(seedGuest.id);
  const preferredKey = (cnics.size ? `cnic:${Array.from(cnics)[0]}` :
                        phones.size ? `phone:${Array.from(phones)[0]}` : "");
  return { ids, cnics, phones, preferredKey };
}

/* Identity-level ledger — includes current stay preview AND auto snapshot after checkout */
function computeIdentityLedger(D, idSet) {
  const ids = new Set(idSet || []);
  if (!ids.size) return { stays:[], orders:[], pays:[], attachments:[], roomAmt:0, ordersAmt:0, paidAmt:0, total:0, due:0 };

  const guestsMap = new Map((D?.guests || []).map(g => [String(g.id), g]));

  // Base stays from DB
  const recordedStays = (D?.stays || []).filter(s => ids.has(String(s.guestId)));

  // Live preview for currently checked-in (charges up to today)
  const preview = [];
  for (const gid of ids) {
    const g = guestsMap.get(String(gid));
    if (g && String(g.status || "checked-in").toLowerCase() === "checked-in" && !g.checkedOut) {
      preview.push({
        id: "current_" + gid,
        guestId: gid,
        name: g.name || "",
        roomNo: g.roomNo || "",
        rate: Number(g.roomRent || 0),
        checkIn: g.checkInDate || todayISO(),
        checkOut: todayISO(),
        _preview: true
      });
    }
  }

  // ✅ Auto-snapshot for checked-out guests if a stay entry is missing
  const autos = [];
  for (const gid of ids) {
    const g = guestsMap.get(String(gid));
    if (!g) continue;
    if (g.checkedOut && g.checkInDate && g.checkOutDate) {
      const match = recordedStays.some(
        (s) =>
          String(s.guestId) === String(gid) &&
          dOnly(s.checkIn) === dOnly(g.checkInDate) &&
          dOnly(s.checkOut) === dOnly(g.checkOutDate)
      );
      if (!match) {
        autos.push({
          id: "auto_" + gid + "_" + dOnly(g.checkOutDate),
          guestId: gid,
          name: g.name || "",
          roomNo: g.roomNo || "",
          rate: Number(g.roomRent || 0),
          checkIn: dOnly(g.checkInDate),
          checkOut: dOnly(g.checkOutDate),
          _auto: true
        });
      }
    }
  }

  const stays = [...preview, ...recordedStays, ...autos];

  const orders = (D?.orders || []).filter(o => ids.has(String(o.guestId)));
  const pays   = (D?.payments || []).filter(p => ids.has(String(p.guestId)));

  /* Accurate per-night billing with min 1 night */
  const roomAmt   = stays.reduce((s, st) => s + (nightsForStay(st) * Number(st.rate || 0)), 0);
  const ordersAmt = orders.reduce((s, o) => s + Number(o.amount || 0), 0);
  const paidAmt   = pays.reduce((s, p) => s + Number(p.amount || 0), 0);

  const total = round0(roomAmt + ordersAmt);
  const due   = Math.max(0, round0(total - paidAmt)); // never negative

  // attachments from profiles in identity
  const attachments = [];
  for (const gid of ids) {
    const g = guestsMap.get(String(gid));
    if (g?.attachment?.dataURL) {
      attachments.push({ guestId: gid, name: g.attachment.name || "Attachment", dataURL: g.attachment.dataURL, type: g.attachment.type || "" });
    }
  }
  return { stays, orders, pays, attachments, roomAmt: round0(roomAmt), ordersAmt: round0(ordersAmt), paidAmt: round0(paidAmt), total, due };
}

/* -------------- component -------------- */
export default function GuestsView() {
  const { data: D, update, money, refresh } = useStore();
  const [q, setQ] = useState("");

  // modal state
  const [open, setOpen] = useState(false);
  const [guestId, setGuestId] = useState("");
  const fileInputRef = useRef(null);

  // re-check-in mini form (inside modal)
  const [rcRoom, setRcRoom] = useState("");
  const [rcRate, setRcRate] = useState("");
  const [rcDate, setRcDate] = useState(todayISO());
  const [rcTime, setRcTime] = useState(nowTime());

  const guests = useMemo(
    () => (D?.guests || []).slice().sort((a,b) => (a.name || "").localeCompare(b.name || "")),
    [D?.guests]
  );

  const filtered = useMemo(() => {
    const qq = (q || "").trim().toLowerCase();
    if (!qq) return guests;
    return guests.filter(g =>
      `${g.name||""} ${g.mobile||""} ${g.cnic||""} ${g.roomNo||""}`.toLowerCase().includes(qq)
    );
  }, [guests, q]);

  const currentGuest = useMemo(
    () => (D?.guests || []).find(g => String(g.id) === String(guestId)),
    [D?.guests, guestId]
  );
  const identity = useMemo(
    () => (currentGuest ? identityCluster(D, currentGuest) : null),
    [D, currentGuest]
  );
  const ledger = useMemo(
    () => (identity ? computeIdentityLedger(D, identity.ids) : null),
    [D, identity]
  );

  useEffect(() => {
    if (!currentGuest) return;
    // prefill re-check-in form
    const key = preferredKeyForGuest(currentGuest);
    const prefRate = key ? getPreferredRate(D, key) : 0;
    setRcRoom(currentGuest.roomNo || "");
    setRcRate(String(prefRate || currentGuest.roomRent || 0));
    setRcDate(todayISO());
    setRcTime(nowTime());
  }, [currentGuest, D]);

  /* ---------- actions ---------- */
  function delGuest(id) {
    const g = (D?.guests || []).find(x => String(x.id) === String(id));
    if (!g) return alert("Guest not found");
    const msg = `Delete guest record for "${g.name || "Guest"}"?\n\nThis removes this single profile and its orders/payments.\nOther profiles with same CNIC/Phone remain.\n\nThis cannot be undone.`;
    if (!confirm(msg)) return;

    update(prev => {
      const n = { ...prev };
      // keep a tombstone copy
      n.deletedGuests = [
        { ...g, deletedAt: new Date().toISOString(), deletedBy: prev?.settings?.currentUser || "User" },
        ...(prev.deletedGuests || [])
      ];
      n.guests   = (prev.guests || []).filter(x => String(x.id) !== String(id));
      n.orders   = (prev.orders || []).filter(x => String(x.guestId) !== String(id));
      n.payments = (prev.payments || []).filter(x => String(x.guestId) !== String(id));
      n.stays    = (prev.stays || []).filter(x => String(x.guestId) !== String(id));

      // free room if this profile was in-house
      if (g.roomNo && String(g.status || "checked-in").toLowerCase() === "checked-in" && !g.checkedOut) {
        const idx = (prev.rooms || []).findIndex(r => String(r.guestId || "") === String(g.id));
        if (idx >= 0) {
          const r = { ...prev.rooms[idx] };
          delete r.guestId; r.occupied = false; r.status = "vacant";
          const next = [...prev.rooms]; next[idx] = r; n.rooms = next;
        }
      }
      return n;
    });
  }

  function openAttachment() {
    if (!currentGuest?.attachment?.dataURL) return alert("No attachment on this profile.");
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(`<html><body style="margin:0"><embed src="${currentGuest.attachment.dataURL}" style="width:100%;height:100vh"/></body></html>`);
    w.document.close();
  }

  function onPickAttachment() {
    fileInputRef.current?.click();
  }
  function onFileChosen(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataURL = reader.result;
      update(prev => {
        const n = { ...prev };
        const idx = (prev.guests || []).findIndex(x => String(x.id) === String(guestId));
        if (idx >= 0) {
          const g = { ...prev.guests[idx] };
          g.attachment = { name: f.name, type: f.type, dataURL };
          const next = [...prev.guests]; next[idx] = g; n.guests = next;
        }
        return n;
      });
    };
    reader.readAsDataURL(f);
  }
  function removeAttachment() {
    if (!currentGuest) return;
    update(prev => {
      const n = { ...prev };
      const idx = (prev.guests || []).findIndex(x => String(x.id) === String(currentGuest.id));
      if (idx >= 0) {
        const g = { ...prev.guests[idx] };
        delete g.attachment;
        const next = [...prev.guests]; next[idx] = g; n.guests = next;
      }
      return n;
    });
  }

  /* ---------- printing (ledger) — show payments as negative ---------- */
  function printLedger() {
    if (!currentGuest || !identity || !ledger) return;
    const S = D?.settings || {};
    const title = `Ledger - ${currentGuest.name || "Guest"}`;
    const staysRows = ledger.stays
      .slice().sort((a,b)=>(a.checkIn||"").localeCompare(b.checkIn||""))
      .map((st, i) => {
        const n = nightsForStay(st);
        const amt = n * Number(st.rate || 0);
        return `<tr>
          <td class="r">${i+1}</td>
          <td>${esc(dOnly(st.checkIn||""))}</td>
          <td>${esc(dOnly(st.checkOut||""))}</td>
          <td>${esc(st.roomNo||"")}</td>
          <td class="r">${(money ? money(st.rate||0) : st.rate||0)}</td>
          <td class="r">${n}</td>
          <td class="r">${(money ? money(amt) : amt)}</td>
        </tr>`;
      }).join("");
    const ordersRows = ledger.orders
      .slice().sort((a,b)=>(`${a.date||""} ${a.time||""}`).localeCompare(`${b.date||""} ${b.time||""}`))
      .map(o=>`<tr><td>${esc(dOnly(o.date||""))}</td><td>${esc(o.time||"")}</td><td>${esc(o.item||"")}</td><td>${esc(o.note||"")}</td><td class="r">${money?money(o.amount||0):(o.amount||0)}</td></tr>`).join("");
    const paysRows = ledger.pays
      .slice().sort((a,b)=>(`${a.date||""} ${a.time||""}`).localeCompare(`${b.date||""} ${b.time||""}`))
      .map(p=>`<tr><td>${esc(dOnly(p.date||""))}</td><td>${esc(p.time||"")}</td><td>${esc(p.mode||p.method||"")}</td><td>${esc(p.note||"")}</td><td class="r">-${money?money(p.amount||0):(p.amount||0)}</td></tr>`).join("");

    const css = `
      <style>
        :root{--ink:#111;--muted:#6b7280;--border:#d1d5db;--font:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,Arial}
        @page{size:A4;margin:12mm}
        body{margin:0;background:#fff;color:var(--ink);font-family:var(--font);-webkit-print-color-adjust:exact;print-color-adjust:exact}
        h1{margin:0 0 4mm 0;font-size:18px}
        .muted{color:var(--muted);font-size:12px}
        table{width:100%;border-collapse:collapse;font-size:12px;margin:6px 0}
        th,td{border:1px solid var(--border);padding:6px 8px;text-align:left;vertical-align:top}
        thead th{background:#f8fafc}
        .r{text-align:right}
        .grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
        .box{border:1px solid var(--border);padding:8px;border-radius:6px}
      </style>
    `;
    const html = `<!doctype html><html><head><meta charset="utf-8"/><title>${esc(title)}</title>${css}</head><body>
      <h1>${esc(S.hotelName || "Hotel")} — Guest Identity Ledger</h1>
      <div class="muted">${esc(S.address || "")} ${S.phone ? "• " + esc(S.phone) : ""}</div>

      <div class="grid" style="margin-top:8px">
        <div class="box"><div>Total Bill</div><div class="r"><strong>${money?money(ledger.total):ledger.total}</strong></div></div>
        <div class="box"><div>Total Received</div><div class="r"><strong>-${money?money(ledger.paidAmt):ledger.paidAmt}</strong></div></div>
        <div class="box"><div>Total Orders</div><div class="r"><strong>${money?money(ledger.ordersAmt):ledger.ordersAmt}</strong></div></div>
        <div class="box"><div>Due</div><div class="r"><strong>${money?money(ledger.due):ledger.due}</strong></div></div>
      </div>

      <h2 style="font-size:14px;margin-top:10px">Stays (All Time)</h2>
      <table>
        <thead><tr><th>#</th><th>Check-In</th><th>Check-Out</th><th>Room</th><th class="r">Rate</th><th class="r">Nights</th><th class="r">Room Amt</th></tr></thead>
        <tbody>${staysRows || `<tr><td colspan="7" class="muted">—</td></tr>`}</tbody>
      </table>

      <h2 style="font-size:14px;margin-top:10px">Orders</h2>
      <table><thead><tr><th>Date</th><th>Time</th><th>Item</th><th>Note</th><th class="r">Amount</th></tr></thead>
      <tbody>${ordersRows || `<tr><td colspan="5" class="muted">—</td></tr>`}</tbody></table>

      <h2 style="font-size:14px;margin-top:10px">Payments</h2>
      <table><thead><tr><th>Date</th><th>Time</th><th>Mode</th><th>Note</th><th class="r">Amount</th></tr></thead>
      <tbody>${paysRows || `<tr><td colspan="5" class="muted">—</td></tr>`}</tbody></table>

      <div class="muted" style="margin-top:12px">Printed: ${todayISO()} ${nowTime()}</div>
    </body></html>`;
    const w = window.open("", "_blank"); if (!w) return;
    w.document.write(html); w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } catch {} }, 80);
  }

  function savePreferredRate(value) {
    if (!identity?.preferredKey) return;
    const key = identity.preferredKey;
    const v = Math.max(0, Math.round(Number(value || 0)));
    update(prev => {
      const rb = getRatebook(prev);
      const nextRB = { ...rb };
      if (v > 0) nextRB[key] = v; else delete nextRB[key];
      return { ...prev, settings: { ...(prev.settings || {}), ratebook: nextRB } };
    });
  }

  function recheckIn() {
    if (!currentGuest) return alert("Select a guest first.");
    const rate = Math.max(0, Math.round(Number(rcRate || 0)));
    const room = (rcRoom || "").trim();
    if (!room) return alert("Enter room number");
    const newG = {
      id: uid(),
      name: currentGuest.name || "",
      mobile: currentGuest.mobile || "",
      cnic: currentGuest.cnic || "",
      company: currentGuest.company || "",
      address: currentGuest.address || "",
      status: "checked-in",
      checkedOut: false,
      roomNo: room,
      roomRent: rate,
      checkInDate: rcDate || todayISO(),
      checkInTime: rcTime || nowTime(),
    };
    update(prev => {
      const n = { ...prev };
      n.guests = [newG, ...(prev.guests || [])];
      if (Array.isArray(prev.rooms)) {
        const idx = prev.rooms.findIndex(
          (r) => String(r.number ?? r.no ?? r.roomNo ?? "") === String(room)
        );
        if (idx >= 0) {
          const r = { ...prev.rooms[idx] };
          r.occupied = true; r.status = "occupied"; r.guestId = newG.id;
          const next = [...prev.rooms]; next[idx] = r; n.rooms = next;
        }
      }
      n.audit = [
        { id: uid(), time: new Date().toISOString(), user: prev?.settings?.currentUser || "User", action: "guest:recheckin", details: `${newG.name} room ${room} @ ${rate}` },
        ...(prev.audit || [])
      ];
      return n;
    });
    alert("Re-checked-in successfully.");
  }

  /* ---------- UI ---------- */
  return (
    <section className="card" data-view="guests" style={{ padding: 12 }}>
      <header className="view-header" style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8}}>
        <h2>Guests</h2>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems:"center" }}>
          <input
            className="input sm"
            placeholder="Search by name / mobile / CNIC / room…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            style={{ minWidth: 280 }}
          />
          {/* Refresh */}
          <button className="btn" onClick={refresh} title="Reload data">Refresh</button>
        </div>
      </header>

      <section className="panel" style={styles.panel}>
        <div className="table-wrap" style={{ overflowX: "auto" }}>
          <table className="table mini" style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                <Th>Guest</Th>
                <Th>Mobile</Th>
                <Th>CNIC</Th>
                {/* Check-In & Check-Out */}
                <Th>Check-In</Th>
                <Th>Check-Out</Th>
                <Th>Status</Th>
                <Th>Room</Th>
                <Th align="right">Lifetime Bill</Th>
                <Th align="right">Received (−)</Th>
                <Th align="right">Due</Th>
                <Th className="col-actions">Action</Th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={12} style={{ textAlign: "center", color: "#6b7280" }}>No guests</td></tr>
              ) : (
                filtered.map((g) => {
                  const cluster = identityCluster(D, g);
                  const L = computeIdentityLedger(D, cluster.ids);
                  const st = String(g.checkedOut ? "checked-out" : (g.status || "checked-in")).toLowerCase();
                  return (
                    <tr key={g.id} style={{ borderTop: "1px solid #e5e7eb" }}>
                      <Td><strong>{g.name || "Guest"}</strong></Td>
                      <Td>{g.mobile || ""}</Td>
                      <Td>{g.cnic || ""}</Td>
                      <Td>{fmtD(g.checkInDate)}</Td>
                      <Td>{fmtD(g.checkOutDate)}</Td>
                      <Td><StatusBadge status={st} /></Td>
                      <Td>{g.roomNo || ""}</Td>
                      <Td align="right">{money ? money(L.total) : L.total}</Td>
                      <Td align="right" title="Total Received">{money ? money(-L.paidAmt) : -L.paidAmt}</Td>
                      <Td align="right"><span style={{ color: "#dc2626" }}>{money ? money(L.due) : L.due}</span></Td>
                      <Td>
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                          <button className="btn xs" onClick={() => { setGuestId(g.id); setOpen(true); }}>View</button>
                          <button className="btn xs warn" onClick={() => delGuest(g.id)}>Delete</button>
                        </div>
                      </Td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Modal */}
      {open && currentGuest && identity && ledger && (
        <div className="modal" role="dialog" aria-modal="true" style={styles.modal}>
          <div className="modal-card" role="document" style={styles.modalCard}>
            <div className="modal-head" style={styles.modalHead}>
              <h3 style={{ margin: 0 }}>{currentGuest.name || "Guest"} — Identity Ledger</h3>
              <button className="btn xs" onClick={() => setOpen(false)}>✕</button>
            </div>
            <div className="modal-body" style={styles.modalBody}>

              {/* Summary */}
              <div className="summary" style={styles.summaryGrid}>
                <SummaryCard t="Total Bill" v={money ? money(ledger.total) : ledger.total} />
                <SummaryCard t="Total Received" v={money ? money(-ledger.paidAmt) : -ledger.paidAmt} />
                <SummaryCard t="Total Orders" v={money ? money(ledger.ordersAmt) : ledger.ordersAmt} />
                <SummaryCard t="Due" v={money ? money(ledger.due) : ledger.due} danger />
                <SummaryCard t="Stays Count" v={ledger.stays.length} />
                <SummaryCard t="Orders Count" v={ledger.orders.length} />
                <SummaryCard t="Payments Count" v={ledger.pays.length} />
              </div>

              {/* Preferred Rate */}
              <div className="cardx" style={styles.cardx}>
                <label><strong>Preferred Room Rent</strong> (applies to future stays)</label>
                <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 6 }}>
                  <input
                    className="input sm"
                    type="number"
                    min="0"
                    step="1"
                    placeholder="0"
                    defaultValue={identity.preferredKey ? getPreferredRate(D, identity.preferredKey) : ""}
                    disabled={!identity.preferredKey}
                    onBlur={(e) => identity.preferredKey && savePreferredRate(e.target.value)}
                  />
                  <span className="muted" style={{ color: "#6b7280" }}>
                    {identity.preferredKey ? `key: ${identity.preferredKey}` : "no CNIC/Phone key"}
                  </span>
                </div>
              </div>

              {/* Re-Check-In */}
              <div className="cardx" style={styles.cardx}>
                <h4 style={{ margin: "0 0 6px" }}>Re-Check-In</h4>
                <div style={styles.quickGrid3}>
                  <input className="input" placeholder="Room No" value={rcRoom} onChange={(e) => setRcRoom(e.target.value)} />
                  <input className="input" type="number" min="0" step="1" placeholder="Rate/Night" value={rcRate} onChange={(e) => setRcRate(e.target.value)} />
                  <input className="input" type="date" value={rcDate} onChange={(e) => setRcDate(e.target.value)} />
                  <input className="input" type="time" value={rcTime} onChange={(e) => setRcTime(e.target.value)} />
                  <button className="btn primary" onClick={recheckIn}>Re-Check-In</button>
                </div>
              </div>

              {/* Stays */}
              <div className="cardx" style={styles.cardx}>
                <h4 style={{ margin: 0 }}>Stays (All Time)</h4>
                <div className="table-wrap" style={{ overflowX: "auto", marginTop: 6 }}>
                  <table className="table mini" style={{ width: "100%", borderCollapse: "collapse" }}>
                    <thead>
                      <tr><Th>#</Th><Th>Check-In</Th><Th>Check-Out</Th><Th>Room</Th><Th align="right">Rate</Th><Th align="right">Nights</Th><Th align="right">Room Amt</Th></tr>
                    </thead>
                    <tbody>
                      {ledger.stays.length === 0 ? (
                        <tr><td colSpan={7} style={{ textAlign: "center", color: "#6b7280" }}>—</td></tr>
                      ) : (
                        ledger.stays
                          .slice().sort((a,b)=>(a.checkIn||"").localeCompare(b.checkIn||""))
                          .map((st, i) => {
                            const n = nightsForStay(st);
                            const amt = n * Number(st.rate || 0);
                            return (
                              <tr key={st.id} style={{ borderTop: "1px solid #e5e7eb" }}>
                                <Td align="right">{i + 1}</Td>
                                <Td>{dOnly(st.checkIn || "")}</Td>
                                <Td>{dOnly(st.checkOut || "")}</Td>
                                <Td>{st.roomNo || ""}</Td>
                                <Td align="right">{money ? money(st.rate || 0) : (st.rate || 0)}</Td>
                                <Td align="right">{n}</Td>
                                <Td align="right">{money ? money(amt) : amt}</Td>
                              </tr>
                            );
                          })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Orders & Payments */}
              <div className="grid-2" style={styles.grid2}>
                <div className="cardx" style={styles.cardx}>
                  <h4 style={{ margin: 0 }}>Orders / Invoices</h4>
                  <div className="table-wrap" style={{ overflowX: "auto", marginTop: 6 }}>
                    <table className="table mini" style={{ width: "100%", borderCollapse: "collapse" }}>
                      <thead><tr><Th>Date</Th><Th>Item</Th><Th>Note</Th><Th align="right">Amount</Th></tr></thead>
                      <tbody>
                        {ledger.orders.length === 0 ? (
                          <tr><td colSpan={4} style={{ textAlign: "center", color: "#6b7280" }}>—</td></tr>
                        ) : (
                          ledger.orders
                            .slice().sort((a,b)=>(`${a.date||""} ${a.time||""}`).localeCompare(`${b.date||""} ${b.time||""}`))
                            .map((o) => (
                              <tr key={o.id} style={{ borderTop: "1px solid #e5e7eb" }}>
                                <Td>{dOnly(o.date)} {o.time || ""}</Td>
                                <Td>{o.item || ""}</Td>
                                <Td>{o.note || ""}</Td>
                                <Td align="right">{money ? money(o.amount) : o.amount}</Td>
                              </tr>
                            ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
                <div className="cardx" style={styles.cardx}>
                  <h4 style={{ margin: 0 }}>Payments</h4>
                  <div className="table-wrap" style={{ overflowX: "auto", marginTop: 6 }}>
                    <table className="table mini" style={{ width: "100%", borderCollapse: "collapse" }}>
                      <thead><tr><Th>Date</Th><Th>Mode</Th><Th>Note</Th><Th align="right">Amount (−)</Th></tr></thead>
                      <tbody>
                        {ledger.pays.length === 0 ? (
                          <tr><td colSpan={4} style={{ textAlign: "center", color: "#6b7280" }}>—</td></tr>
                        ) : (
                          ledger.pays
                            .slice().sort((a,b)=>(`${a.date||""} ${a.time||""}`).localeCompare(`${b.date||""} ${b.time||""}`))
                            .map((p) => (
                              <tr key={p.id} style={{ borderTop: "1px solid #e5e7eb" }}>
                                <Td>{dOnly(p.date)} {p.time || ""}</Td>
                                <Td>{p.mode || p.method || ""}</Td>
                                <Td>{p.note || ""}</Td>
                                <Td align="right">{money ? money(-Number(p.amount || 0)) : -Number(p.amount || 0)}</Td>
                              </tr>
                            ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Attachments */}
              <div className="cardx" style={styles.cardx}>
                <h4 style={{ margin: 0 }}>Attachments</h4>
                <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 6, flexWrap: "wrap" }}>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    ref={fileInputRef}
                    style={{ display: "none" }}
                    onChange={onFileChosen}
                  />
                  <button className="btn" onClick={onPickAttachment}>Attach / Replace</button>
                  <button className="btn" onClick={openAttachment} disabled={!currentGuest?.attachment?.dataURL}>Open</button>
                  <button className="btn warn" onClick={removeAttachment} disabled={!currentGuest?.attachment?.dataURL}>Remove</button>
                  <span className="muted" style={{ color: "#6b7280" }}>
                    {currentGuest?.attachment?.name
                      ? `${currentGuest.attachment.name} (${currentGuest.attachment.type || "file"})`
                      : "— no file —"}
                  </span>
                </div>
              </div>
            </div>

            <div className="modal-actions" style={styles.modalActions}>
              <button className="btn" onClick={printLedger}>Print Guest Ledger</button>
              <button className="btn warn" onClick={() => delGuest(currentGuest.id)}>Delete This Guest Record</button>
            </div>
          </div>

          {/* backdrop */}
          <div
            style={styles.backdrop}
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
        </div>
      )}

      <style>{`
        [data-view="guests"]{
          --border:#e6e9ef; --muted:#717a8a; --ink:#0f172a;
          --surface:#ffffff; --soft:#f6f8fb;
        }
        .input{height:36px;padding:0 12px;border-radius:10px;border:1px solid var(--border);background:#f8fafb}
        .input.sm{height:34px}
        .btn{height:34px;padding:0 12px;border-radius:8px;border:1px solid var(--border);background:#fff;font-weight:700;cursor:pointer}
        .btn.xs{height:30px;padding:0 10px}
        .btn.primary{background:#2563eb;color:#fff;border-color:#2563eb}
        .btn.warn{background:#f59e0b;border-color:#d97706;color:#111827;font-weight:800}
        .panel{background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:12px;box-shadow:0 2px 4px rgba(0,0,0,.04);margin-top:12px}
        .table .col-actions{width:200px}
      `}</style>
    </section>
  );
}

/* small bits */
function StatusBadge({ status }) {
  const s = String(status || "checked-in").toLowerCase();
  const tone = s === "arrival" ? "#fff7ed" : s === "checked-out" ? "#fef2f2" : "#ecfdf5";
  const col = s === "arrival" ? "#d97706" : s === "checked-out" ? "#dc2626" : "#16a34a";
  const text = s === "arrival" ? "Arrival" : s === "checked-out" ? "Checked-Out" : "Checked-In";
  return (
    <span style={{ display:"inline-block", padding:"3px 9px", borderRadius:999, background:tone, border:"1px solid #e6e9ef", color:col, fontWeight:700, minWidth:88, textAlign:"center" }}>
      {text}
    </span>
  );
}
function Th({ children, align = "left" }) {
  return <th style={{ background: "#f4f6fa", borderBottom: "1px solid #e5e7eb", padding: 10, textAlign: align, position:"sticky", top:0 }}>{children}</th>;
}
function Td({ children, align = "left" }) {
  return <td style={{ padding: 10, borderBottom: "1px solid #e5e7eb", whiteSpace: "nowrap", verticalAlign: "middle", textAlign: align }}>{children}</td>;
}

/* styles */
const styles = {
  panel: { background:"#fff", border:"1px solid #e6e9ef", borderRadius:14, padding:12, boxShadow:"0 2px 4px rgba(0,0,0,.04)", marginTop:12 },
  modal: { position:"fixed", inset:0, zIndex:9999, display:"block" },
  backdrop: { position:"absolute", inset:0, background:"rgba(2,6,23,.45)" },
  modalCard: { position:"relative", margin:"5vh auto 0", maxWidth:1000, width:"96vw", background:"#fff", border:"1px solid #e6e9ef", borderRadius:12, display:"flex", flexDirection:"column", maxHeight:"92vh", boxShadow:"0 20px 60px rgba(2,8,23,.25)", zIndex:1 },
  modalHead: { display:"flex", alignItems:"center", justifyContent:"space-between", padding:12, borderBottom:"1px solid #e6e9ef" },
  modalBody: { padding:12, overflow:"auto", flex:"1 1 auto" },
  modalActions: { position:"sticky", bottom:0, padding:12, borderTop:"1px solid #e6e9ef", display:"flex", gap:8, justifyContent:"flex-end", background:"#fff", zIndex:2 },
  summaryGrid: { display:"grid", gridTemplateColumns:"repeat(4,minmax(0,1fr))", gap:10, marginBottom:10 },
  cardx: { border:"1px solid #e6e9ef", borderRadius:12, padding:10, background:"#f7f9fc", marginTop:10 },
  grid2: { display:"grid", gridTemplateColumns:"1fr 1fr", gap:12 },
  quickGrid3: { display:"grid", gridTemplateColumns:"1fr 1fr 1fr 1fr 160px", gap:8, alignItems:"end" },
};

function SummaryCard({ t, v, danger }) {
  return (
    <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", padding:10, border:"1px solid #e6e9ef", borderRadius:12, background:"#f9fafb", boxShadow:"0 2px 4px rgba(0,0,0,.04)" }}>
      <div style={{ fontSize:12, color:"#6b7280" }}>{t}</div>
      <div style={{ fontWeight:800, color: danger ? "#dc2626" : "#111" }}>{v}</div>
    </div>
  );
}
