// src/features/checkin/CheckIn.jsx
import { useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "../../lib/store";

/* ---------------- helpers ---------------- */
const id8 = () => Math.random().toString(36).slice(2, 10);

// ISO "YYYY-MM-DD" in local time
const d10 = (d = new Date()) =>
  new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const t5 = (d = new Date()) => {
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
};

// date formatting driven by Settings.dateFormat
function fmtDate(iso, settings = {}) {
  if (!iso) return "";
  const d = new Date(iso);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  switch (settings.dateFormat) {
    case "DD-MM-YYYY":
      return `${dd}-${mm}-${yyyy}`;
    case "YYYY/MM/DD":
      return `${yyyy}/${mm}/${dd}`;
    default:
      return `${yyyy}-${mm}-${dd}`;
  }
}
const onlyD = (s) => (s || "").slice(0, 10);
const sum = (arr, pluck) => (arr || []).reduce((t, x) => t + Number(pluck ? pluck(x) : x), 0);

function nights(aISO, bISO) {
  if (!aISO || !bISO) return 0;
  const a = new Date(aISO + "T00:00:00");
  const b = new Date(bISO + "T00:00:00");
  return Math.max(0, Math.floor((b - a) / 86400000));
}
function guestFinance(data, g) {
  const endISO = g.checkedOut ? onlyD(g.checkOutDate) : d10();
  const ni = Math.max(1, nights(onlyD(g.checkInDate), endISO));
  const room = ni * Number(g.roomRent || 0);
  const orders = sum((data.orders || []).filter((o) => o.guestId === g.id), (o) => o.amount ?? o.total ?? 0);
  const paid = sum((data.payments || []).filter((p) => p.guestId === g.id), (p) => p.amount ?? p.total ?? 0);
  const total = room + orders;
  const due = Math.max(0, total - paid);
  return { room, orders, paid, total, due, nights: ni };
}

function getHotelMeta(settings = {}) {
  const hotelName = settings.hotelName ?? settings.propertyName ?? settings.name ?? "Hotel";
  const logo = settings.logo ?? settings.logoUrl ?? settings.brandLogo ?? settings.hotelLogo ?? "";
  const address = settings.address ?? "";
  const phone = settings.phone ?? settings.contact ?? "";
  const email = settings.email ?? settings.contactEmail ?? "";
  const houseRules = settings.houseRules ?? "";
  return { hotelName, logo, address, phone, email, houseRules };
}
function moneyLocal(v, settings = {}) {
  const sym = settings.currencySymbol ?? "Rs";
  const locale = settings.numberFormat ?? "en-PK";
  const n = Number(v ?? 0);
  return `${sym}${n.toLocaleString(locale)}`;
}

/* ---------------- main ---------------- */
export default function CheckIn() {
  const { data, update, refresh } = useStore();

  const rooms = data?.rooms || [];
  const guests = data?.guests || [];
  const arrivals = data?.arrivals || []; // NEW
  const settings = data?.settings || {};

  /* OCCUPANCY: roomKey -> in-house guests list */
  const occupancy = useMemo(() => {
    const map = new Map();
    for (const g of guests) {
      if (!g?.checkedOut && g?.roomNo) {
        const key = String(g.roomNo);
        if (!map.has(key)) map.set(key, []);
        map.get(key).push(g);
      }
    }
    return map;
  }, [guests]);

  /* available rooms: all rooms not occupied right now */
  const availableRooms = useMemo(() => {
    const list = rooms
      .slice()
      .map((r) => ({
        id: r.id ?? id8(),
        number: String(r.number ?? r.roomNo ?? r.name ?? ""),
        type: r.type ?? "",
        floor: r.floor ?? "",
        rent: Number(r.rent ?? r.rate ?? settings.defaultRoomRate ?? 0),
        note: r.note ?? "",
        occupied: (occupancy.get(String(r.number ?? r.roomNo ?? r.name ?? "")) || []).length > 0,
      }))
      .sort((a, b) => {
        const na = Number(a.number),
          nb = Number(b.number);
        if (isFinite(na) && isFinite(nb)) return na - nb;
        return a.number.localeCompare(b.number);
      });
    return list;
  }, [rooms, occupancy, settings.defaultRoomRate]);

  const defaults = useMemo(() => {
    const idTypes = String(settings.defaultIdTypesCSV ?? "ID Card,Passport,Driving Licence,Other")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    return { idTypes };
  }, [settings.defaultIdTypesCSV]);

  /* ---------------- check-in form state ---------------- */
  const [form, setForm] = useState(() => ({
    id: null,
    // primary guest
    name: "",
    fatherName: "",
    mobile: "",
    altMobile: "",
    address: "",
    // identification
    idType: "ID Card",
    nic: "",
    passportNo: "",
    // stay
    roomNo: "",
    roomRent: "",
    checkInDate: d10(),
    checkOutDate: "",
    // guests+
    additionalGuests: [{ id: id8(), name: "", fatherName: "", idNo: "", phone: "" }],
    // attachments
    attachments: [],
    note: "",
  }));

  const roomRentForSelected = useMemo(() => {
    const r = availableRooms.find((x) => x.number === form.roomNo);
    return r ? Number(r.rent || 0) : Number(form.roomRent || 0) || 0;
  }, [availableRooms, form.roomNo, form.roomRent]);

  useEffect(() => {
    const r = availableRooms.find((x) => x.number === form.roomNo);
    if (r && !form.roomRent) {
      setForm((f) => ({ ...f, roomRent: String(r.rent || 0) }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.roomNo]);

  function reset() {
    setForm({
      id: null,
      name: "",
      fatherName: "",
      mobile: "",
      altMobile: "",
      address: "",
      idType: defaults.idTypes[0] || "ID Card",
      nic: "",
      passportNo: "",
      roomNo: "",
      roomRent: "",
      checkInDate: d10(),
      checkOutDate: "",
      additionalGuests: [{ id: id8(), name: "", fatherName: "", idNo: "", phone: "" }],
      attachments: [],
      note: "",
    });
  }

  /* ---------------- returning guest search ---------------- */
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQ, setSearchQ] = useState("");
  const [showOnlyCheckedOut, setShowOnlyCheckedOut] = useState(false);
  const [detailsGuest, setDetailsGuest] = useState(null); // open details modal

  const searchResults = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    let list = guests.slice();
    if (showOnlyCheckedOut) list = list.filter((g) => !!g.checkedOut);
    if (q) {
      list = list.filter((g) => {
        return (
          String(g.name || "").toLowerCase().includes(q) ||
          String(g.mobile || "").toLowerCase().includes(q) ||
          String(g.nic || "").toLowerCase().includes(q) ||
          String(g.passportNo || "").toLowerCase().includes(q)
        );
      });
    }
    return list.sort((a, b) => String(b.checkInDate || "").localeCompare(String(a.checkInDate || "")));
  }, [guests, searchQ, showOnlyCheckedOut]);

  function prefillFromGuest(g) {
    setSearchOpen(false);
    setDetailsGuest(null);
    setForm({
      id: null,
      name: g.name || "",
      fatherName: g.fatherName || "",
      mobile: g.mobile || "",
      altMobile: g.altMobile || "",
      address: g.address || "",
      idType: g.idType || (defaults.idTypes[0] || "ID Card"),
      nic: g.nic || "",
      passportNo: g.passportNo || "",
      roomNo: "",
      roomRent: String(g.roomRent || ""),
      checkInDate: d10(),
      checkOutDate: "",
      additionalGuests:
        Array.isArray(g.additionalGuests) && g.additionalGuests.length
          ? g.additionalGuests.map((x) => ({
              id: id8(),
              name: x.name || "",
              fatherName: x.fatherName || "",
              idNo: x.idNo || "",
              phone: x.phone || "",
            }))
          : [{ id: id8(), name: "", fatherName: "", idNo: "", phone: "" }],
      attachments: Array.isArray(g.attachments) ? g.attachments.slice() : [],
      note: g.note || "",
    });
  }

  /* ---------------- attachments (upload + scan) ---------------- */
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

  const [scanOpen, setScanOpen] = useState(false);

  /* ---------------- submit check-in ---------------- */
  function submit(e) {
    e.preventDefault();
    if (!form.name) return alert("Please enter guest name");
    if (!form.roomNo) return alert("Please select a room");

    const rec = {
      id: form.id || id8(),
      name: form.name,
      fatherName: form.fatherName || "",
      mobile: form.mobile || "",
      altMobile: form.altMobile || "",
      address: form.address || "",
      idType: form.idType || "ID Card",
      nic: form.nic || "",
      passportNo: form.passportNo || "",
      roomNo: form.roomNo,
      roomRent: Number(form.roomRent || roomRentForSelected || 0),
      checkInDate: form.checkInDate || d10(),
      checkOutDate: form.checkOutDate || "",
      checkedOut: false,
      additionalGuests: (form.additionalGuests || []).map((x) => ({
        id: x.id || id8(),
        name: x.name || "",
        fatherName: x.fatherName || "",
        idNo: x.idNo || "",
        phone: x.phone || "",
      })),
      attachments: (form.attachments || []).slice(),
      note: form.note || "",
      createdAt: new Date().toISOString(),
    };

    update((draft) => {
      const arr = draft.guests || [];
      const idx = arr.findIndex((x) => x.id === rec.id);
      if (idx >= 0) arr[idx] = { ...arr[idx], ...rec };
      else arr.unshift(rec);
      draft.guests = arr;
    });
    alert("Checked in");
    reset();
  }

/* ---------------- print check-in form (UPDATED to include House Rules and blank table) ---------------- */
function printForm() {
  const s = getHotelMeta(settings);
  const line = (v) => (v ? String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;") : "");
  const fmtD2 = (v) => line(fmtDate(v, settings));
  const fmtM = (v) => line(moneyLocal(v, settings));

  // Build House Rules block from Settings (if present)
  const rulesHtml = String(s.houseRules || "").trim()
    ? `
        <div class="block">
          <div class="tt">House Rules</div>
          <div class="rules">
            ${line(s.houseRules)
              .split(/\r?\n/)
              .filter(Boolean)
              .map((r) => `<div class="rule">• ${r}</div>`)
              .join("")}
          </div>
        </div>`
    : "";

  // Blank table for manual entries
  const blankTableHtml = `
      <div class="block">
        <div class="tt">Advance & Payment Records</div>
        <table class="blank-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Advance Rec.</th>
              <th>Rec. By</th>
              <th>Date</th>
              <th>Advance Rec.</th>
              <th>Rec. By</th>
            </tr>
          </thead>
          <tbody>
            ${Array.from({ length: 3 }, () => `
              <tr>
                <td class="blank-cell">&nbsp;</td>
                <td class="blank-cell">&nbsp;</td>
                <td class="blank-cell">&nbsp;</td>
                <td class="blank-cell">&nbsp;</td>
                <td class="blank-cell">&nbsp;</td>
                <td class="blank-cell">&nbsp;</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>

      <div class="block">
    `;

  const html = `
    <meta charset="utf-8" />
    <title>Check-In Form</title>
    <style>
      *{box-sizing:border-box;font-family:system-ui,Segoe UI,Roboto,Arial;margin:0;padding:0}
      body{background:#fff;color:#111827;margin:0;padding:0}
      .wrap{width:100%;margin:0;padding:10px}
      .h{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;border-bottom:2px solid #000;padding-bottom:6px}
      .brand{font-weight:800;font-size:20px}
      .meta{font-size:11px;color:#6b7280}
      .logo{height:40px;max-width:120px;object-fit:contain}
      .block{border:1px solid #e5e7eb;border-radius:6px;padding:8px;margin:6px 0}
      .tt{font-weight:700;margin-bottom:6px;font-size:14px;border-bottom:1px solid #e5e7eb;padding-bottom:3px}
      .grid2{display:grid;grid-template-columns:1fr 1fr;gap:6px}
      .grid3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px}
      .row{display:flex;gap:6px}
      .label{font-size:11px;color:#6b7280}
      .v{font-weight:700;min-height:16px;border-bottom:1px dotted #ccc;padding-bottom:1px;font-size:12px}
      .att{display:flex;gap:6px;flex-wrap:wrap}
      .att img{border:1px solid #e5e7eb;border-radius:6px;max-height:80px}
      .rules .rule{padding:2px 0; line-height:1.3; font-size:11px}
      
      /* Blank table styles */
      .blank-table{width:100%;border-collapse:collapse;margin-top:6px;font-size:11px}
      .blank-table th{background:#f8fafc;border:1px solid #ccc;padding:4px 3px;text-align:center;font-weight:600}
      .blank-table td{height:22px;border:1px solid #ccc;padding:2px}
      .blank-cell{background:#fff;min-width:50px}
      
      .notes-section{margin-top:6px}
      .blank-line{height:18px;border-bottom:1px solid #ccc;margin-bottom:3px}
      
      @media print{
        .no-print{display:none}
        body{margin:0!important;padding:0!important}
        .wrap{width:100%!important;margin:0!important;padding:10px!important}
        .block{break-inside:avoid; margin:4px 0!important}
      }
      
      @page{
        size:A4;
        margin:0!important;
      }
    </style>
    <div class="wrap">
      <div class="h">
        <div>
          <div class="brand">${line(s.hotelName)}</div>
          <div class="meta">${[s.address, s.phone, s.email].filter(Boolean).map(line).join(" · ")}</div>
        </div>
        <div>${s.logo ? `<img class="logo" src="${s.logo}" alt="logo"/>` : ""}</div>
      </div>

      <div class="block">
        <div class="tt">Primary Guest</div>
        <div class="grid3">
          <div><div class="label">Name</div><div class="v">${line(form.name)}</div></div>
          <div><div class="label">Father's Name</div><div class="v">${line(form.fatherName)}</div></div>
          <div><div class="label">Mobile</div><div class="v">${line(form.mobile)}</div></div>
        </div>
        <div class="grid3" style="margin-top:4px">
          <div><div class="label">Alt. Mobile</div><div class="v">${line(form.altMobile)}</div></div>
          <div><div class="label">ID Type</div><div class="v">${line(form.idType)}</div></div>
          <div><div class="label">${form.idType === "Passport" ? "Passport No" : "NIC"}</div><div class="v">${line(form.idType === "Passport" ? form.passportNo : form.nic)}</div></div>
        </div>
        <div style="margin-top:4px"><div class="label">Address</div><div class="v">${line(form.address)}</div></div>
      </div>

      <div class="block">
        <div class="tt">Stay Details</div>
        <div class="grid3">
          <div><div class="label">Room No.</div><div class="v">${line(form.roomNo)}</div></div>
          <div><div class="label">Room Rent</div><div class="v">${fmtM(form.roomRent || 0)}</div></div>
          <div><div class="label">Check-in</div><div class="v">${fmtD2(form.checkInDate)}</div></div>
        </div>
        <div class="grid2" style="margin-top:4px">
          <div><div class="label">Planned Check-out</div><div class="v">${fmtD2(form.checkOutDate)}</div></div>
          <div><div class="label">Note</div><div class="v">${line(form.note)}</div></div>
        </div>
      </div>

      ${blankTableHtml}
      
      ${rulesHtml}
      
      <div class="block" style="margin-top:12px; border-top:2px solid #000; padding-top:6px">
        <div class="grid2">
          <div>
            <div class="label">Guest Signature</div>
            <div style="height:30px; border-bottom:1px solid #ccc; margin-top:12px"></div>
          </div>
          <div>
            <div class="label">Receptionist Signature</div>
            <div style="height:30px; border-bottom:1px solid #ccc; margin-top:12px"></div>
          </div>
        </div>
        <div style="margin-top:6px; font-size:11px; color:#6b7280; text-align:center">
          Date: __________________________ &nbsp;&nbsp;&nbsp;&nbsp; Time: __________________________
        </div>
      </div>
    </div>
    `;
  const w = window.open("", "_blank");
  if (!w) return;
  w.document.write(html);
  w.document.close();
}

  /* ---------------- ARRIVALS (NEW) ---------------- */
  const [arrivalOpen, setArrivalOpen] = useState(false);
  const [arrival, setArrival] = useState(() => ({
    id: id8(),
    name: "",
    fatherName: "",
    mobile: "",
    address: "",
    idType: defaults.idTypes[0] || "ID Card",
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
    reminderAt: "", // ISO
    status: "scheduled", // scheduled|arrived|cancelled
  }));

  // local reminders (while tab is open)
  const timersRef = useRef({}); // id -> timeoutId
  useEffect(() => {
    // clear old timers
    for (const k of Object.keys(timersRef.current)) {
      clearTimeout(timersRef.current[k]);
    }
    timersRef.current = {};
    // set new ones
    (arrivals || []).forEach((a) => {
      if (!a.reminderAt) return;
      const when = new Date(a.reminderAt).getTime();
      const now = Date.now();
      const delay = when - now;
      if (delay <= 0) return; // too late
      timersRef.current[a.id] = setTimeout(() => {
        alert(`Arrival Reminder: ${a.name || "Guest"} (Room ${a.roomNo || "-"}) expected at ${fmtDate(
          a.etaDate,
          settings
        )} ${a.etaTime || ""}`);
        update((draft) => {
          const idx = (draft.arrivals || []).findIndex((x) => x.id === a.id);
          if (idx >= 0) draft.arrivals[idx].reminded = true;
        });
      }, Math.min(delay, 2147483647)); // cap to max setTimeout
    });
    return () => {
      for (const k of Object.keys(timersRef.current)) clearTimeout(timersRef.current[k]);
      timersRef.current = {};
    };
  }, [arrivals, settings, update]);

  function openArrival() {
    setArrival({
      id: id8(),
      name: "",
      fatherName: "",
      mobile: "",
      address: "",
      idType: defaults.idTypes[0] || "ID Card",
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
    setArrivalOpen(true);
  }

  function saveArrival() {
    if (!arrival.name) return alert("Enter guest name");
    if (!arrival.roomNo) return alert("Select desired room");
    const rec = {
      ...arrival,
      roomRent: Number(arrival.roomRent || 0),
      advance: Number(arrival.advance || 0),
    };
    update((draft) => {
      draft.arrivals = [rec, ...(draft.arrivals || [])];
    });
    setArrivalOpen(false);
  }

  function cancelArrival(a) {
    if (!confirm("Cancel this arrival?")) return;
    update((draft) => {
      const idx = (draft.arrivals || []).findIndex((x) => x.id === a.id);
      if (idx >= 0) draft.arrivals[idx].status = "cancelled";
    });
  }

  function setReminder(a, minutes = 0) {
    const at = new Date();
    at.setMinutes(at.getMinutes() + minutes);
    update((draft) => {
      const idx = (draft.arrivals || []).findIndex((x) => x.id === a.id);
      if (idx >= 0) draft.arrivals[idx].reminderAt = at.toISOString();
    });
  }

  function ringNow(a) {
    alert(`Arrival Reminder: ${a.name || "Guest"} (Room ${a.roomNo || "-"})`);
    update((draft) => {
      const idx = (draft.arrivals || []).findIndex((x) => x.id === a.id);
      if (idx >= 0) draft.arrivals[idx].reminded = true;
    });
  }

  function convertToCheckIn(a) {
    // create guest and remove/mark arrival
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
      checkInDate: d10(),
      checkOutDate: "",
      checkedOut: false,
      additionalGuests: (a.additionalGuests || []).map((x) => ({ ...x, id: x.id || id8() })),
      attachments: (a.attachments || []).slice(),
      note: a.note || "",
      createdAt: new Date().toISOString(),
    };
    update((draft) => {
      draft.guests = [g, ...(draft.guests || [])];
      const idx = (draft.arrivals || []).findIndex((x) => x.id === a.id);
      if (idx >= 0) draft.arrivals[idx].status = "arrived";
    });
    alert("Converted to Check-In");
    refresh();
  }

  /* ---------------- UI helpers (check-in) ---------------- */
  const selectedRoom = availableRooms.find((r) => r.number === form.roomNo);
  const isOccupiedSelected = selectedRoom?.occupied;

  function addSubGuest() {
    setForm((f) => ({
      ...f,
      additionalGuests: [...(f.additionalGuests || []), { id: id8(), name: "", fatherName: "", idNo: "", phone: "" }],
    }));
  }
  function removeSubGuest(rowId) {
    setForm((f) => ({
      ...f,
      additionalGuests: (f.additionalGuests || []).filter((x) => x.id !== rowId),
    }));
  }
  function updateSub(rowId, patch) {
    setForm((f) => ({
      ...f,
      additionalGuests: (f.additionalGuests || []).map((x) => (x.id === rowId ? { ...x, ...patch } : x)),
    }));
  }

  function openAttachmentViewer(items) {
    if (attachmentViewerRef.current?.open) {
      attachmentViewerRef.current.open(items);
    }
  }
  
  // add N days to a base ISO date (YYYY-MM-DD) safely in local time
function addDaysISO(baseISO, days) {
  if (!baseISO) return "";
  const [y, m, d] = baseISO.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + Number(days || 0));
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}


  /* ---------------- render ---------------- */
  return (
    <section className="card" data-view="checkin">
      <header className="view-head">
        <h2>Check-In</h2>
        <div className="row">
          <button className="btn ghost" onClick={refresh}>Refresh</button>
          <button className="btn" onClick={() => setSearchOpen(true)} title="Search returning guests">Returning Guests</button>
          <button className="btn" onClick={printForm}>Print Form</button>
          {/* NEW: Record Arrival */}
          <button className="btn primary" onClick={openArrival}>Record Arrival</button>
        </div>
      </header>

      <form onSubmit={submit} className="stack">
        {/* Guest & Stay */}
        <section className="panel">
          <div className="panel-head">
            <strong>Guest & Stay</strong>
            <div className="row">
              <button type="button" className="btn ghost" onClick={reset}>Reset</button>
              <button type="submit" className="btn primary">Check-In</button>
            </div>
          </div>

          <div className="inline-3">
            <div>
              <label>Name</label>
              <input className="input" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required />
            </div>
            <div>
              <label>Father's Name</label>
              <input className="input" value={form.fatherName} onChange={(e) => setForm((f) => ({ ...f, fatherName: e.target.value }))} />
            </div>
            <div>
              <label>Mobile</label>
              <div className="input-with-icon">
                <input className="input bare" value={form.mobile} onChange={(e) => setForm((f) => ({ ...f, mobile: e.target.value }))} />
                <button
                  type="button"
                  className="icon-btn"
                  title="Search by phone"
                  onClick={() => {
                    setSearchQ(form.mobile || "");
                    setSearchOpen(true);
                  }}
                >
                  🔍
                </button>
              </div>
            </div>
          </div>

          <div className="inline-3">
            <div>
              <label>Alt. Mobile</label>
              <input className="input" value={form.altMobile} onChange={(e) => setForm((f) => ({ ...f, altMobile: e.target.value }))} />
            </div>
            <div>
              <label>ID Type</label>
              <select className="input" value={form.idType} onChange={(e) => setForm((f) => ({ ...f, idType: e.target.value }))}>
                {defaults.idTypes.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </div>
            <div>
              <label>{form.idType === "Passport" ? "Passport No" : "NIC"}</label>
              <div className="input-with-icon">
                <input
                  className="input bare"
                  value={form.idType === "Passport" ? form.passportNo : form.nic}
                  onChange={(e) =>
                    setForm((f) =>
                      form.idType === "Passport" ? { ...f, passportNo: e.target.value } : { ...f, nic: e.target.value }
                    )
                  }
                />
                <button
                  type="button"
                  className="icon-btn"
                  title="Search by ID"
                  onClick={() => {
                    const q = form.idType === "Passport" ? form.passportNo || "" : form.nic || "";
                    setSearchQ(q);
                    setSearchOpen(true);
                  }}
                >
                  🔍
                </button>
              </div>
            </div>
          </div>

          <div>
            <label>Address</label>
            <input className="input" value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} />
          </div>

          <div className="inline-4">
            <div>
              <label>Room</label>
              <select
                className={`input ${isOccupiedSelected ? "danger" : ""}`}
                value={form.roomNo}
                onChange={(e) => setForm((f) => ({ ...f, roomNo: e.target.value }))}
                required
              >
                <option value="">— Select Room —</option>
                {availableRooms.map((r) => (
                  <option key={r.id} value={r.number} disabled={r.occupied}>
                    {r.number} {r.type ? `· ${r.type}` : ""} {r.floor ? `· Fl ${r.floor}` : ""} {r.occupied ? "· (Occupied)" : ""}
                  </option>
                ))}
              </select>
              {isOccupiedSelected && <div className="mini muted">This room is currently occupied. Choose another.</div>}
            </div>
            <div>
              <label>Room Rent (per night)</label>
              <input
                className="input"
                type="number"
                min="0"
                value={form.roomRent}
                placeholder={selectedRoom ? String(selectedRoom.rent || 0) : ""}
                onChange={(e) => setForm((f) => ({ ...f, roomRent: e.target.value }))}
              />
            </div>
            <div>
              <label>Check-in</label>
              <input
                className="input"
                type="date"
                value={form.checkInDate}
                onChange={(e) => setForm((f) => ({ ...f, checkInDate: e.target.value }))}
              />
            </div>
            <div>
              <label>Planned Check-out</label>
              <input
                className="input"
                type="date"
                value={form.checkOutDate}
                onChange={(e) => setForm((f) => ({ ...f, checkOutDate: e.target.value }))}
              />
            </div>
          </div>

{/* Quick checkout shortcuts — no other UI touched */}
<div className="row mini" style={{ gap: 6, marginTop: 6, flexWrap: "wrap" }}>
  <span className="muted">Quick:</span>
  {[1, 2, 4, 7].map((n) => (
    <button
      key={n}
      type="button"
      className="btn ghost"
      style={{ height: 26, padding: "0 8px", fontSize: 12 }}
      onClick={() =>
        setForm((f) => ({
          ...f,
          checkOutDate: addDaysISO(f.checkInDate || d10(), n),
        }))
      }
      title={`Set checkout to ${n} day${n > 1 ? "s" : ""} from check-in`}
    >
      {n} day{n > 1 ? "s" : ""}
    </button>
  ))}
</div>
	

          <div>
            <label>Note</label>
            <input className="input" value={form.note} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} />
          </div>
        </section>

        {/* Additional Guests */}
        <section className="panel">
          <div className="panel-head">
            <strong>Additional Guests</strong>
            <div className="row">
              <button type="button" className="btn" onClick={addSubGuest}>
                + Add
              </button>
            </div>
          </div>

          <div className="subguests">
            {(form.additionalGuests || []).map((g, idx) => (
              <div key={g.id} className="subrow">
                <div className="inline-4">
                  <div>
                    <label>Name</label>
                    <input className="input" value={g.name} onChange={(e) => updateSub(g.id, { name: e.target.value })} />
                  </div>
                  <div>
                    <label>Father's Name</label>
                    <input className="input" value={g.fatherName} onChange={(e) => updateSub(g.id, { fatherName: e.target.value })} />
                  </div>
                  <div>
                    <label>ID No</label>
                    <input className="input" value={g.idNo} onChange={(e) => updateSub(g.id, { idNo: e.target.value })} />
                  </div>
                  <div>
                    <label>Phone</label>
                    <input className="input" value={g.phone} onChange={(e) => updateSub(g.id, { phone: e.target.value })} />
                  </div>
                </div>
                {idx > 0 && (
                  <div className="row" style={{ marginTop: 8 }}>
                    <button type="button" className="btn ghost danger" onClick={() => removeSubGuest(g.id)}>
                      — Remove
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* ID & Attachments */}
        <section className="panel">
          <div className="panel-head">
            <strong>ID & Attachments</strong>
            <div className="row">
              <button type="button" className="btn" onClick={() => setScanOpen(true)}>
                Scan ID
              </button>
              <label className="btn ghost" htmlFor="filePick">
                Attach
              </label>
              <input id="filePick" ref={fileRef} type="file" accept="image/*,application/pdf" multiple hidden onChange={onPickFiles} />
            </div>
          </div>

          {(form.attachments || []).length === 0 ? (
            <div className="muted mini">No attachments yet</div>
          ) : (
            <div className="attlist">
              {form.attachments.map((a) => (
                <div key={a.id} className="attcard">
                  <div className="meta mini">{a.name || "scan"}</div>
                  {String(a.dataUrl || "").startsWith("data:application/pdf") ? (
                    <div className="mini muted" style={{ padding: "8px 0" }}>PDF document</div>
                  ) : (
                    <img src={a.dataUrl} alt={a.name} />
                  )}
                  <div className="row">
                    <a className="btn" href={a.dataUrl} target="_blank" rel="noreferrer">
                      Open
                    </a>
                    <button type="button" className="btn ghost danger" onClick={() => removeAttachment(a.id)}>
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </form>

      {/* returning guest modal */}
      {searchOpen && (
        <Modal title="Returning Guests" onClose={() => { setSearchOpen(false); setDetailsGuest(null); }}>
          <div className="row" style={{ marginBottom: 8, flexWrap: "wrap" }}>
            <input
              className="input"
              placeholder="Search by name / phone / NIC / passport…"
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              style={{ width: 320 }}
            />
            <label className="row mini muted" style={{ gap: 6 }}>
              <input type="checkbox" checked={showOnlyCheckedOut} onChange={(e) => setShowOnlyCheckedOut(e.target.checked)} />
              Show only checked-out
            </label>
          </div>

          <div className="list">
            {searchResults.length === 0 ? (
              <div className="muted mini">No results</div>
            ) : (
              <table className="table mini">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Mobile</th>
                    <th>ID</th>
                    <th>Last Room</th>
                    <th>Check-in</th>
                    <th>Check-out</th>
                    <th className="r">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {searchResults.map((g) => (
                    <tr key={g.id}>
                      <td>{g.name}</td>
                      <td>{g.mobile || "-"}</td>
                      <td>{g.passportNo || g.nic || "-"}</td>
                      <td>{g.roomNo || "-"}</td>
                      <td>{fmtDate(g.checkInDate, settings) || "-"}</td>
                      <td>{g.checkedOut ? fmtDate(g.checkOutDate, settings) : "—"}</td>
                      <td className="r">
                        <div className="row" style={{ justifyContent: "flex-end", flexWrap: "wrap" }}>
                          <button className="btn" onClick={() => prefillFromGuest(g)}>Prefill</button>
                          <button className="btn ghost" onClick={() => setDetailsGuest(g)}>Details</button>
                          {Array.isArray(g.attachments) && g.attachments.length > 0 && (
                            <button className="btn ghost" onClick={() => openAttachmentViewer(g.attachments)}>Open Attachments</button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Details sub-modal */}
          {detailsGuest && (
            <GuestDetailsModal
              guest={detailsGuest}
              data={data}
              settings={settings}
              onClose={() => setDetailsGuest(null)}
              onPrefill={() => prefillFromGuest(detailsGuest)}
            />
          )}
        </Modal>
      )}

      {/* scan modal */}
      {scanOpen && (
        <ScanModal
          idType={form.idType}
          onClose={() => setScanOpen(false)}
          onSave={(items) => {
            const imgs = items.filter((x) => !String(x.src).startsWith("data:application/pdf"));
            const payload = imgs.map((img, i) => ({
              id: id8(),
              name: `${form.idType}-${img.label || `scan-${i + 1}`}.jpg`,
              dataUrl: img.src,
            }));
            const pdfs = items
              .filter((x) => String(x.src).startsWith("data:application/pdf"))
              .map((p, i) => ({ id: id8(), name: `id-scan-${i + 1}.pdf`, dataUrl: p.src }));

            setForm((f) => ({
              ...f,
              attachments: [...(f.attachments || []), ...payload, ...pdfs],
            }));
            setScanOpen(false);
          }}
        />
      )}

      {/* global attachment viewer from returning guests */}
      <AttachmentViewer itemsRef={attachmentViewerRef} />

      {/* ARRIVALS SECTION */}
      <section className="panel" style={{ marginTop: 12 }}>
        <div className="panel-head">
          <strong>Arrivals</strong>
          <div className="row">
            <button className="btn" onClick={openArrival}>+ Record Arrival</button>
          </div>
        </div>
        <div className="table-wrap" style={{ overflowX: "auto" }}>
          <table className="table mini">
            <thead>
              <tr>
                <th>Name</th>
                <th>Phone</th>
                <th>ID</th>
                <th>Room</th>
                <th className="r">Rent</th>
                <th>ETA Date</th>
                <th>ETA Time</th>
                <th className="r">Advance</th>
                <th>Status</th>
                <th className="r">Reminder</th>
                <th className="r">Actions</th>
              </tr>
            </thead>
            <tbody>
              {(arrivals || []).length === 0 ? (
                <tr><td colSpan={11} className="muted tc">No arrivals recorded</td></tr>
              ) : (
                (arrivals || [])
                  .slice()
                  .sort((a, b) => String(`${b.etaDate} ${b.etaTime}`).localeCompare(String(`${a.etaDate} ${a.etaTime}`)))
                  .map((a) => (
                    <tr key={a.id}>
                      <td>{a.name || "-"}</td>
                      <td>{a.mobile || "-"}</td>
                      <td>{a.passportNo || a.nic || "-"}</td>
                      <td>{a.roomNo || "-"}</td>
                      <td className="r">{moneyLocal(a.roomRent || 0, settings)}</td>
                      <td>{fmtDate(a.etaDate, settings) || "-"}</td>
                      <td>{a.etaTime || "-"}</td>
                      <td className="r">{moneyLocal(a.advance || 0, settings)}</td>
                      <td>{a.status === "arrived" ? "Arrived" : a.status === "cancelled" ? "Cancelled" : "Scheduled"}</td>
                      <td className="r">
                        <div className="row" style={{justifyContent:"flex-end"}}>
                          <button className="btn ghost" title="Ring now" onClick={() => ringNow(a)}>🔔</button>
                          <button className="btn ghost" title="Snooze 10m" onClick={() => setReminder(a, 10)}>+10m</button>
                          <button className="btn ghost" title="Snooze 30m" onClick={() => setReminder(a, 30)}>+30m</button>
                        </div>
                      </td>
                      <td className="r">
                        <div className="row" style={{justifyContent:"flex-end", flexWrap:"wrap"}}>
                          <button className="btn" onClick={() => convertToCheckIn(a)} disabled={a.status !== "scheduled"}>Convert to Check-In</button>
                          <button className="btn ghost danger" onClick={() => cancelArrival(a)} disabled={a.status !== "scheduled"}>Cancel</button>
                        </div>
                      </td>
                    </tr>
                  ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* ARRIVAL MODAL */}
      {arrivalOpen && (
        <Modal title="Record Arrival" onClose={() => setArrivalOpen(false)}>
          <div className="grid2">
            <div>
              <label>Name</label>
              <input className="input" value={arrival.name} onChange={(e)=>setArrival(a=>({...a,name:e.target.value}))}/>
            </div>
            <div>
              <label>Father's Name</label>
              <input className="input" value={arrival.fatherName} onChange={(e)=>setArrival(a=>({...a,fatherName:e.target.value}))}/>
            </div>
            <div>
              <label>Mobile</label>
              <input className="input" value={arrival.mobile} onChange={(e)=>setArrival(a=>({...a,mobile:e.target.value}))}/>
            </div>
            <div>
              <label>Address</label>
              <input className="input" value={arrival.address} onChange={(e)=>setArrival(a=>({...a,address:e.target.value}))}/>
            </div>
            <div>
              <label>ID Type</label>
              <select className="input" value={arrival.idType} onChange={(e)=>setArrival(a=>({...a,idType:e.target.value}))}>
                {defaults.idTypes.map((t)=> <option key={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label>{arrival.idType==="Passport" ? "Passport No" : "NIC"}</label>
              <input className="input" value={arrival.idType==="Passport" ? (arrival.passportNo||"") : (arrival.nic||"")}
                onChange={(e)=>setArrival(a=> arrival.idType==="Passport" ? ({...a,passportNo:e.target.value}) : ({...a,nic:e.target.value}))}/>
            </div>

            <div>
              <label>Desired Room</label>
              <select className="input" value={arrival.roomNo} onChange={(e)=>setArrival(a=>({...a,roomNo:e.target.value}))}>
                <option value="">— Select —</option>
                {availableRooms.map(r=>(
                  <option key={r.id} value={r.number} disabled={r.occupied}>
                    {r.number} {r.occupied ? "· (Occupied)" : ""}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label>Room Rent</label>
              <input className="input" type="number" min="0" value={arrival.roomRent} onChange={(e)=>setArrival(a=>({...a,roomRent:e.target.value}))}/>
            </div>
            <div>
              <label>Expected Arrival Date</label>
              <input className="input" type="date" value={arrival.etaDate} onChange={(e)=>setArrival(a=>({...a,etaDate:e.target.value}))}/>
            </div>
            <div>
              <label>Expected Arrival Time</label>
              <input className="input" type="time" value={arrival.etaTime} onChange={(e)=>setArrival(a=>({...a,etaTime:e.target.value}))}/>
            </div>
            <div>
              <label>Advance Amount</label>
              <input className="input" type="number" min="0" value={arrival.advance} onChange={(e)=>setArrival(a=>({...a,advance:e.target.value}))}/>
            </div>
            <div>
              <label>Reminder (minutes before ETA)</label>
              <select
                className="input"
                value={arrival.reminderBefore || "0"}
                onChange={(e) => {
                  const mins = Number(e.target.value || 0);
                  const target = new Date(`${arrival.etaDate || d10()}T${(arrival.etaTime || "00:00")}:00`);
                  const at = new Date(target.getTime() - mins * 60000);
                  setArrival((a) => ({ ...a, reminderBefore: mins, reminderAt: at.toISOString() }));
                }}
              >
                <option value="0">No reminder</option>
                <option value="5">5 minutes</option>
                <option value="10">10 minutes</option>
                <option value="15">15 minutes</option>
                <option value="30">30 minutes</option>
                <option value="60">1 hour</option>
              </select>
            </div>

            <div style={{ gridColumn: "1 / -1" }}>
              <label>Note</label>
              <input className="input" value={arrival.note} onChange={(e)=>setArrival(a=>({...a,note:e.target.value}))}/>
            </div>
          </div>

          <div className="row" style={{ justifyContent: "flex-end", marginTop: 10 }}>
            <button className="btn" onClick={() => setArrivalOpen(false)}>Close</button>
            <button className="btn primary" onClick={saveArrival}>Save Arrival</button>
          </div>
        </Modal>
      )}

      <style>{styles}</style>
    </section>
  );
}

/* ---------------- Attachment Viewer ---------------- */
const attachmentViewerRef = { current: null };
function AttachmentViewer({ itemsRef }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);

  useEffect(() => {
    itemsRef.current = {
      open: (arr) => {
        setItems(arr || []);
        setOpen(true);
      },
    };
  }, [itemsRef]);

  if (!open) return null;
  return (
    <div className="modal-backdrop" onClick={() => setOpen(false)}>
      <div className="modal wide" onClick={(e) => e.stopPropagation()}>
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
                <div className="mini muted">{a.name || "scan"}</div>
                {String(a.dataUrl || "").startsWith("data:application/pdf") ? (
                  <div className="mini muted" style={{ padding: "8px 0" }}>PDF document</div>
                ) : (
                  <img src={a.dataUrl} alt={a.name || "scan"} />
                )}
                <a className="btn" href={a.dataUrl} target="_blank" rel="noreferrer">Open</a>
              </div>
            ))}
          </div>
        )}
      </div>
      <style>{`
        .attgrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
        @media (max-width:900px){ .attgrid{grid-template-columns:repeat(2,minmax(0,1fr))} }
        @media (max-width:640px){ .attgrid{grid-template-columns:1fr} }
      `}</style>
    </div>
  );
}

/* ---------------- Guest Details (Returning Guests) ---------------- */
function GuestDetailsModal({ guest, data, settings, onClose, onPrefill }) {
  const finance = useMemo(() => guestFinance(data, guest), [data, guest]);
  const payments = (data.payments || []).filter((p) => p.guestId === guest.id);
  const orders = (data.orders || []).filter((o) => o.guestId === guest.id);

  const money = (v) => moneyLocal(v, settings);
  const dateTxt = (v) => fmtDate(v, settings);

  function openPaymentDoc(p, type = "receipt") {
    const prop = getHotelMeta(settings);
    const g = guest || {};
    const html = `
      <style>
        *{font-family:system-ui,Segoe UI,Roboto,Arial;box-sizing:border-box}
        .wrap{max-width:800px;margin:0 auto;padding:24px}
        .h{display:flex;justify-content:space-between;align-items:center;margin-bottom:16px}
        .brand{font-weight:800;font-size:24px}
        .meta{font-size:12px;color:#6b7280}
        .block{border:1px solid #e5e7eb;border-radius:12px;padding:12px;margin:12px 0}
        table{width:100%;border-collapse:collapse}
        th,td{padding:8px 10px;border-bottom:1px solid #e5e7eb;text-align:left}
        tfoot td{font-weight:800}
        .r{text-align:right}
      </style>
      <div class="wrap">
        <div class="h">
          <div>
            <div class="brand">${prop.hotelName || "Hotel"}</div>
            <div class="meta">${[prop.address, prop.phone, prop.email].filter(Boolean).join(" · ")}</div>
          </div>
          <div>${prop.logo ? `<img src="${prop.logo}" alt="logo" style="height:54px;max-width:180px;object-fit:contain" />` : ""}</div>
        </div>

        <div class="block">
          <div style="font-weight:700;margin-bottom:6px">${type === "invoice" ? "Payment Invoice" : "Payment Receipt"}</div>
          <div class="meta">#${p.code || p.id} · ${dateTxt(p.date || p.createdAt)}</div>
          <div style="margin-top:8px"><b>Guest:</b> ${g.name || "-"} &nbsp; ${g.mobile ? "· " + g.mobile : ""}</div>
          <div class="meta">Room ${g.roomNo || "-"} · Check-in ${dateTxt(g.checkInDate) || "-"} ${g.checkOutDate ? "· Check-out " + dateTxt(g.checkOutDate) : ""}</div>
        </div>

        <table>
          <thead><tr><th>Description</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">Amount</th></tr></thead>
          <tbody>
            <tr><td>Payment</td><td class="r">1</td><td class="r">${money(p.amount)}</td><td class="r">${money(p.amount)}</td></tr>
          </tbody>
          <tfoot>
            <tr><td colspan="3" class="r">Total</td><td class="r">${money(p.amount)}</td></tr>
          </tfoot>
        </table>
      </div>
    `;
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(`<meta charset="utf-8" />${html}`);
    w.document.close();
  }

  // Full invoice for stay (room + orders + paid + due)
  function openFullInvoice() {
    const prop = getHotelMeta(settings);
    const g = guest || {};
    const lines = [];

    lines.push({
      label: `Room Rent (Room ${g.roomNo || "-"})`,
      qty: finance.nights,
      rate: money(g.roomRent || 0),
      total: money(finance.room),
    });

    const sortedOrders = orders
      .slice()
      .sort((a, b) => String(a.date || a.createdAt || "").localeCompare(String(b.date || b.createdAt || "")));
    for (const o of sortedOrders) {
      lines.push({
        label: `Order: ${o.item || o.category || "Item"}${o.note ? ` — ${o.note}` : ""}`,
        qty: 1,
        rate: money(o.amount ?? o.total ?? 0),
        total: money(o.amount ?? o.total ?? 0),
      });
    }

    const html = `
      <style>
        *{box-sizing:border-box;font-family:system-ui,Segoe UI,Roboto,Arial}
        body{color:#111827}
        .wrap{max-width:900px;margin:0 auto;padding:22px}
        .top{display:flex;justify-content:space-between;align-items:center;margin-bottom:14px}
        .brand{display:flex;align-items:center;gap:10px}
        .logo{height:44px;max-width:160px;object-fit:contain}
        .title{font-weight:800;font-size:22px}
        .meta{color:#6b7280;font-size:12px}
        .block{border:1px solid #e5e7eb;border-radius:12px;padding:12px;margin:12px 0}
        .two{display:grid;grid-template-columns:1fr 1fr;gap:10px}
        table{width:100%;border-collapse:collapse}
        th,td{padding:10px;border-bottom:1px solid #e5e7eb;text-align:left;vertical-align:top}
        th{background:#f8fafc}
        tfoot td{font-weight:800}
        .r{text-align:right}
        .due{display:inline-block;border:2px solid #000;border-radius:8px;padding:6px 10px}
        .actions{position:sticky;top:0;background:#fff;padding-bottom:8px}
        .btn{border:1px solid #e5e7eb;border-radius:8px;padding:6px 10px;background:#fff;cursor:pointer}
        @media print{ .actions{display:none} }
      </style>

      <div class="wrap">
        <div class="actions">
          <button class="btn" onclick="window.print()">Print</button>
          <button class="btn" onclick="window.close()">Close</button>
        </div>

        <div class="top">
          <div class="brand">
            ${prop.logo ? `<img class="logo" src="${prop.logo}" alt="logo" />` : ""}
            <div>
              <div class="title">${prop.hotelName || "Hotel"}</div>
              <div class="meta">${[prop.address, prop.phone, prop.email].filter(Boolean).join(" · ")}</div>
            </div>
          </div>
          <div>
            <div class="title">INVOICE</div>
            <div class="meta">Date: ${d10()}</div>
          </div>
        </div>

        <div class="block two">
          <div>
            <div class="meta" style="font-weight:700;margin-bottom:4px">BILL TO</div>
            <div>${g.name || "-"}</div>
            <div class="meta">${g.mobile || ""}</div>
            <div class="meta">${g.address || ""}</div>
          </div>
          <div>
            <div class="meta" style="font-weight:700;margin-bottom:4px">STAY</div>
            <div>Room: ${g.roomNo || "-"}</div>
            <div>Check-In: ${fmtDate(g.checkInDate, settings) || "-"}</div>
            <div>Check-Out: ${g.checkedOut ? fmtDate(g.checkOutDate, settings) : "—"}</div>
            <div>Nights: ${guestFinance(data, g).nights}</div>
          </div>
        </div>

        <table>
          <thead>
            <tr><th>Description</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">Amount</th></tr>
          </thead>
          <tbody>
            ${lines
              .map(
                (l) =>
                  `<tr><td>${l.label}</td><td class="r">${l.qty}</td><td class="r">${l.rate}</td><td class="r">${l.total}</td></tr>`
              )
              .join("")}
          </tbody>
          <tfoot>
            <tr><td colspan="3" class="r">Subtotal</td><td class="r">${money(guestFinance(data, g).total)}</td></tr>
            <tr><td colspan="3" class="r">Amount Paid</td><td class="r">-${money(guestFinance(data, g).paid)}</td></tr>
            <tr><td colspan="3" class="r">Balance Due</td><td class="r"><span class="due">${money(guestFinance(data, g).due)}</span></td></tr>
          </tfoot>
        </table>
      </div>
    `;
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(`<meta charset="utf-8" />${html}`);
    w.document.close();
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <strong>Guest Details</strong>
          <div className="row">
            <button className="btn" onClick={openFullInvoice}>Full Invoice</button>
            <button className="btn" onClick={onPrefill}>Re-check-in (Prefill)</button>
            <button className="btn ghost" onClick={onClose}>Close</button>
          </div>
        </div>

        <div className="grid2">
          <div className="panel">
            <div className="panel-head"><strong>Profile</strong></div>
            <div className="mini"><b>Name:</b> {guest.name || "-"}</div>
            <div className="mini"><b>Phone:</b> {guest.mobile || "-"}</div>
            <div className="mini"><b>ID:</b> {guest.passportNo || guest.nic || "-"}</div>
            <div className="mini"><b>Room:</b> {guest.roomNo || "-"}</div>
            <div className="mini"><b>Stay:</b> {fmtDate(guest.checkInDate, settings)} → {guest.checkedOut ? fmtDate(guest.checkOutDate, settings) : "—"}</div>
          </div>

          <div className="panel">
            <div className="panel-head"><strong>Finance (this stay)</strong></div>
            <div className="mini">Room nights: <b>{guestFinance(data, guest).nights}</b></div>
            <div className="mini">Room: <b>{money(guestFinance(data, guest).room)}</b></div>
            <div className="mini">Orders: <b>{money(guestFinance(data, guest).orders)}</b></div>
            <div className="mini">Paid: <b>{money(guestFinance(data, guest).paid)}</b></div>
            <div className="mini">Total: <b>{money(guestFinance(data, guest).total)}</b></div>
            <div className="mini">Due: <b>{money(guestFinance(data, guest).due)}</b></div>
          </div>
        </div>

        <div className="panel" style={{ marginTop: 8 }}>
          <div className="panel-head"><strong>Orders</strong></div>
          <table className="table mini">
            <thead><tr><th>Date</th><th>Item</th><th className="r">Amount</th></tr></thead>
            <tbody>
              {(data.orders || []).filter((o)=>o.guestId===guest.id).length === 0 ? <tr><td colSpan={3} className="muted tc">No orders</td></tr> :
                (data.orders || []).filter((o)=>o.guestId===guest.id).map(o => (
                  <tr key={o.id}><td>{fmtDate(o.date || o.createdAt, settings)}</td><td>{o.item || o.category || "-"}</td><td className="r">{money(o.amount ?? o.total ?? 0)}</td></tr>
                ))
              }
            </tbody>
          </table>
        </div>

        <div className="panel" style={{ marginTop: 8 }}>
          <div className="panel-head"><strong>Payments (Invoices/Receipts)</strong></div>
          <table className="table mini">
            <thead><tr><th>Date</th><th>Method</th><th>Ref</th><th className="r">Amount</th><th className="r">Actions</th></tr></thead>
            <tbody>
              {(data.payments || []).filter((p)=>p.guestId===guest.id).length === 0 ? (
                <tr><td colSpan={5} className="muted tc">No payments</td></tr>
              ) : (data.payments || []).filter((p)=>p.guestId===guest.id).map((p) => (
                <tr key={p.id}>
                  <td>{fmtDate(p.date || p.createdAt, settings)}</td>
                  <td>{p.method || "-"}</td>
                  <td>{p.ref || "-"}</td>
                  <td className="r">{money(p.amount ?? p.total ?? 0)}</td>
                  <td className="r">
                    <div className="row" style={{ justifyContent: "flex-end" }}>
                      <button className="btn ghost" onClick={() => openPaymentDoc(p, "receipt")}>Open Receipt</button>
                      <button className="btn ghost" onClick={() => openPaymentDoc(p, "invoice")}>Open Invoice</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

      </div>
    </div>
  );
}

/* ---------------- Camera Scan Modal ---------------- */
function ScanModal({ idType, onClose, onSave }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const fileRef = useRef(null);

  const [images, setImages] = useState([]); // [{src, label}]
  const [twoSided, setTwoSided] = useState(true);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("init"); // init|ready|denied|insecure|error
  const [usingEnv, setUsingEnv] = useState(true);
  const [pdfUrl, setPdfUrl] = useState(""); // data:application/pdf
  const [pdfName, setPdfName] = useState("id-scan.pdf");

  const isSecure = typeof window !== "undefined" && (location.protocol === "https:" || location.hostname === "localhost");

  useEffect(() => {
    if (!isSecure) {
      setStatus("insecure");
      setError("Camera requires HTTPS or localhost.");
      return;
    }
    startCamera();
    return stopCamera;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSecure, usingEnv]);

  async function startCamera() {
    setError("");
    setStatus("init");
    try {
      const constraints = {
        video: usingEnv ? { facingMode: { ideal: "environment" } } : { facingMode: "user" },
        audio: false,
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setStatus("ready");
      }
    } catch (e) {
      if (e && (e.name === "NotAllowedError" || e.name === "SecurityError")) {
        setStatus("denied");
        setError("Camera access denied.");
      } else {
        setStatus("error");
        setError("Unable to start camera.");
      }
    }
  }
  function stopCamera() {
    try {
      const stream = videoRef.current?.srcObject;
      const tracks = stream?.getTracks?.() || [];
      tracks.forEach((t) => t.stop());
    } catch {}
  }

  function snap() {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    const w = video.videoWidth;
    const h = video.videoHeight;
    if (!w || !h) return;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(video, 0, 0, w, h);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.9);
    const label = twoSided ? (images.length % 2 === 0 ? "front" : "back") : `page-${images.length + 1}`;
    setImages((arr) => [...arr, { src: dataUrl, label }]);
  }
  function remove(i) {
    setImages((arr) => arr.filter((_, idx) => idx !== i));
  }

  function addFiles(e) {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const readers = files.map(
      (f) =>
        new Promise((res, rej) => {
          const r = new FileReader();
          r.onload = () => {
            const isPdf = String(r.result).startsWith("data:application/pdf");
            res({
              src: r.result,
              label: isPdf ? f.name.replace(/\.[^.]+$/, "") || "document" : f.name.replace(/\.[^.]+$/, "") || `file-${Date.now()}`,
            });
          };
          r.onerror = rej;
          r.readAsDataURL(f);
        })
    );
    Promise.all(readers).then((items) => {
      setImages((arr) => [...arr, ...items]);
      if (fileRef.current) fileRef.current.value = "";
    });
  }

  // jsPDF loader
  async function ensureJsPDF() {
    if (window.jspdf?.jsPDF) return window.jspdf.jsPDF;
    if (!document.getElementById("jspdf_cdn_script")) {
      const s = document.createElement("script");
      s.id = "jspdf_cdn_script";
      s.src = "https://unpkg.com/jspdf@2.5.1/dist/jspdf.umd.min.js";
      s.crossOrigin = "anonymous";
      document.head.appendChild(s);
      await new Promise((res, rej) => {
        s.onload = res;
        s.onerror = rej;
      });
    }
    return window.jspdf?.jsPDF;
  }

  async function buildPdf() {
    try {
      const jsPDF = await ensureJsPDF();
      if (!jsPDF) throw new Error("jsPDF not available");
      const pdf = new jsPDF({ unit: "pt", compress: true });
      let first = true;

      const imgs = images.filter((x) => !String(x.src).startsWith("data:application/pdf"));
      if (imgs.length === 0) {
        alert("Capture or add image pages first.");
        return;
      }

      for (let i = 0; i < imgs.length; i++) {
        const src = imgs[i].src;
        const img = await loadImg(src);
        const pageW = pdf.internal.pageSize.getWidth();
        const pageH = pdf.internal.pageSize.getHeight();
        const imgRatio = img.width / img.height;
        const pageRatio = pageW / pageH;

        let w, h;
        if (imgRatio > pageRatio) {
          w = pageW;
          h = w / imgRatio;
        } else {
          h = pageH;
          w = h * imgRatio;
        }
        const x = (pageW - w) / 2;
        const y = (pageH - h) / 2;

        if (!first) pdf.addPage();
        first = false;
        pdf.addImage(src, "JPEG", x, y, w, h);
      }

      const dataUri = pdf.output("datauristring");
      setPdfUrl(dataUri);
      setPdfName(`id-scan-${new Date().toISOString().slice(0, 10)}.pdf`);

      const w = window.open("", "_blank");
      if (w) {
        w.document.write(`<html><head><meta charset="utf-8"><title>Scan PDF</title></head><body style="margin:0">
          <embed src="${dataUri}" type="application/pdf" style="width:100%;height:100vh"/>
        </body></html>`);
        w.document.close();
      }
    } catch (e) {
      console.error(e);
      alert("Failed to create PDF. Try again.");
    }
  }

  function saveAll() {
    const payload = [...images];
    if (pdfUrl) payload.push({ src: pdfUrl, label: pdfName });
    onSave(payload);
  }

  return (
    <div className="modal-backdrop" onClick={() => { stopCamera(); onClose(); }}>
      <div className="modal small" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <strong>Scan {idType}</strong>
        </div>

        <div className="scan-body">
          {!isSecure && <div className="muted mini" style={{ marginBottom: 6 }}>{error}</div>}
          {status === "denied" && <div className="muted mini" style={{ marginBottom: 6 }}>{error}</div>}
          {status === "error" && <div className="muted mini" style={{ marginBottom: 6 }}>{error}</div>}

        <video ref={videoRef} className="scan-video" />
          <canvas ref={canvasRef} hidden />

          {(images.length > 0 || pdfUrl) && (
            <div className="scanlist">
              {images.map((img, i) => (
                <div key={i} className="scanitem">
                  <div className="mini muted">{img.label}</div>
                  {String(img.src || "").startsWith("data:application/pdf") ? (
                    <div className="mini muted" style={{ padding: "8px 0" }}>PDF</div>
                  ) : (
                    <img src={img.src} alt={img.label} />
                  )}
                  <button className="btn ghost danger" onClick={() => remove(i)}>Delete</button>
                </div>
              ))}
              {pdfUrl && (
                <div className="scanitem">
                  <div className="mini muted">{pdfName}</div>
                  <div className="mini muted" style={{ padding: "8px 0" }}>PDF</div>
                  <a className="btn" href={pdfUrl} target="_blank" rel="noreferrer">Open PDF</a>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="scan-toolbar">
          <label className="row mini muted" style={{ gap: 6 }}>
            <input type="checkbox" checked={twoSided} onChange={(e) => setTwoSided(e.target.checked)} />
            Two-sided (Front/Back)
          </label>

          <div className="row" style={{ flexWrap: "wrap" }}>
            <button type="button" className="btn ghost" onClick={() => setUsingEnv((v) => !v)}>
              Switch ({usingEnv ? "Back→Front" : "Front→Back"})
            </button>
            <button type="button" className="btn" onClick={startCamera}>Retry Camera</button>

            <label className="btn" htmlFor="scanFiles">+ Add files</label>
            <input id="scanFiles" ref={fileRef} type="file" accept="image/*,application/pdf" multiple hidden onChange={addFiles} />

            <button type="button" className="btn" disabled={status !== "ready"} onClick={snap}>Capture</button>
            <button type="button" className="btn" onClick={buildPdf} disabled={images.filter(x=>!String(x.src).startsWith("data:application/pdf")).length===0}>Build PDF</button>

            <button type="button" className="btn primary" disabled={images.length === 0 && !pdfUrl} onClick={saveAll}>
              Save ({images.length + (pdfUrl ? 1 : 0)})
            </button>
            <button type="button" className="btn ghost" onClick={() => { stopCamera(); onClose(); }}>Close</button>
          </div>
        </div>
      </div>

      <style>{`
        .modal.small{ width:min(760px,100%); max-height:90vh; display:flex; flex-direction:column; }
        .scan-body{ flex:1; overflow:auto; padding:2px; }
        .scan-video{ width:100%; max-height:320px; border-radius:12px; background:#000; object-fit:contain; }
        .scanlist{ display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:8px; margin-top:8px }
        .scanitem img{ width:100%; border:1px solid #e5e7eb; border-radius:10px }
        .scan-toolbar{ border-top:1px solid #e5e7eb; padding:10px 8px 8px; display:flex; align-items:center; justify-content:space-between; gap:8px; background:#fff; position:sticky; bottom:0; }
        @media (max-width:900px){ .scanlist{grid-template-columns:repeat(2,minmax(0,1fr))} }
        @media (max-width:640px){ .scanlist{grid-template-columns:1fr} }
      `}</style>
    </div>
  );

  async function loadImg(src) {
    return new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = rej;
      img.src = src;
    });
  }
}

/* ---------------- Modal (generic) ---------------- */
function Modal({ title, onClose, children }) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e)=>e.stopPropagation()}>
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
[data-view="checkin"]{--b:#e5e7eb;--muted:#6b7280;--shadow:0 8px 24px rgba(2,8,23,.06),0 1px 5px rgba(2,8,23,.06)}
.view-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}
.row{display:flex;gap:8px;align-items:center}
.btn{height:36px;border:1px solid var(--b);border-radius:10px;background:#fff;font-weight:700;cursor:pointer;padding:0 12px}
.btn.primary{background:#2563eb;border-color:#2563eb;color:#fff}
.btn.ghost{background:#f8fafc}
.btn.ghost.danger{color:#dc2626}
.input{height:38px;border:1px solid var(--b);border-radius:10px;background:#f9fafb;padding:0 10px}
.input.danger{border-color:#ef4444;background:#fff}
.input-with-icon{position:relative;display:flex}
.input-with-icon .input.bare{padding-right:40px}
.icon-btn{position:absolute;right:4px;top:4px;height:30px;border:1px solid var(--b);border-radius:8px;background:#fff;cursor:pointer;padding:0 8px}
.muted{color:var(--muted)} .mini{font-size:12px}
.card{background:#fff;border:1px solid var(--b);border-radius:14px;box-shadow:var(--shadow);padding:12px}
.stack{display:grid;grid-template-columns:1fr;gap:12px}
.panel{background:#fff;border:1px solid var(--b);border-radius:14px;box-shadow:var(--shadow);padding:12px}
.panel-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}
.inline-4{display:grid;grid-template-columns:1fr 1fr 1fr 1fr;gap:8px}
.inline-3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.table{width:100%;border-collapse:separate;border-spacing:0}
.table thead th{background:#f8fafc;border-bottom:1px solid var(--b);padding:8px 10px;text-align:left}
.table td{padding:8px 10px;border-bottom:1px solid var(--b)}
.r{text-align:right}.tc{text-align:center}
.subguests{display:grid;gap:12px}
.attlist{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
.attcard{border:1px solid var(--b);border-radius:12px;padding:8px}
.attcard img{width:100%;max-height:140px;object-fit:cover;border-radius:8px;border:1px solid #f1f5f9}
.modal-backdrop{position:fixed;inset:0;background:rgba(2,8,23,.45);display:flex;align-items:center;justify-content:center;z-index:60;padding:10px}
.modal{width:min(820px,100%);background:#fff;border-radius:14px;border:1px solid var(--b);box-shadow:0 10px 30px rgba(0,0,0,.2);padding:12px;max-height:92vh;overflow:auto}
.modal.wide{width:min(980px,100%)}
.modal-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:8px}
@media (max-width:1200px){
  .inline-4{grid-template-columns:1fr 1fr}
}
@media (max-width:800px){
  .inline-3{grid-template-columns:1fr}
  .inline-4{grid-template-columns:1fr}
  .attlist{grid-template-columns:1fr 1fr}
}
`;