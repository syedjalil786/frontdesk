// src/features/expenses/ExpensesView.jsx
import { useEffect, useMemo, useState } from "react";
import { useStore } from "../../lib/store";

/* ------------ helpers ------------ */
const todayISO = () => new Date().toISOString().slice(0, 10);
const nowTime = () => new Date().toTimeString().slice(0, 5);
const round0 = (n) => Math.round(Number(n || 0));
const uid = () => Math.random().toString(36).slice(2, 10);
const dOnly = (s) => (s || "").slice(0, 10);

function catKey(c) {
  const s = String(c || "").toLowerCase();
  if (s.startsWith("guest")) return "guest";
  if (s.startsWith("g house") || s.includes("house")) return "house";
  // removed "boss" type entirely
  return "others";
}
function CatBadge({ cat }) {
  const k = catKey(cat);
  const cls = {
    guest: { bg: "#e0f2fe", br: "#bae6fd", fg: "#075985" },
    house: { bg: "#ecfccb", br: "#d9f99d", fg: "#365314" },
    others: { bg: "#f3f4f6", br: "#e5e7eb", fg: "#374151" },
  }[k];
  return (
    <span
      style={{
        display: "inline-block",
        padding: "2px 8px",
        borderRadius: 999,
        border: `1px solid ${cls.br}`,
        background: cls.bg,
        color: cls.fg,
        fontWeight: 700,
        fontSize: 12,
        lineHeight: 1.6,
      }}
    >
      {cat || ""}
    </span>
  );
}

/* small link chip */
function LinkChip({ children }) {
  return (
    <span
      style={{
        fontSize: 11,
        padding: "2px 8px",
        borderRadius: 999,
        border: "1px solid #e5e7eb",
        background: "#f8fafc",
        color: "#334155",
        whiteSpace: "nowrap",
      }}
    >
      {children}
    </span>
  );
}

/* ------------ component ------------ */
export default function ExpensesView() {
  const { data: D, update, money } = useStore();
  const guests = D?.guests || [];
  const orders = D?.orders || [];

  // currency
  const settings = D?.settings || {};
  const sym = settings.currencySymbol ?? "Rs";

  /* Build dynamic categories from data (+ common defaults, minus Boss) */
  const detectedCats = useMemo(() => {
    const set = new Set(
      (D?.expenses || [])
        .map((e) => (e.cat || "").trim())
        .filter(Boolean)
    );
    // remove any legacy boss values
    for (const val of Array.from(set)) {
      if (/^boss/i.test(String(val))) set.delete(val);
    }
    // Common defaults come first
    const base = ["Guest Expense", "G House Expense", "Others"];
    const rest = Array.from(set).filter(
      (c) => !base.some((b) => b.toLowerCase() === c.toLowerCase())
    );
    return [...base, ...rest];
  }, [D?.expenses]);

  /* Filters */
  const [from, setFrom] = useState(todayISO());
  const [to, setTo] = useState(todayISO());
  const [catF, setCatF] = useState("");
  const [q, setQ] = useState("");
  const [onlyLinked, setOnlyLinked] = useState(false);
  const [guestFilter, setGuestFilter] = useState("");

  /* Add form (manual expense) */
  const [cat, setCat] = useState("Guest Expense");
  const [catMode, setCatMode] = useState("select"); // "select" | "custom"
  const [customCat, setCustomCat] = useState("");
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(todayISO());
  const [time, setTime] = useState(nowTime());
  const [notes, setNotes] = useState("");
  const [linkGuest, setLinkGuest] = useState("");
  const [linkOrder, setLinkOrder] = useState("");

  /* Edit modal */
  const [editing, setEditing] = useState(null);
  const [em, setEm] = useState(null); // editable model for expense
  const [emCatMode, setEmCatMode] = useState("select");
  const [emCustomCat, setEmCustomCat] = useState("");

  useEffect(() => {
    setFrom(todayISO());
    setTo(todayISO());
    setDate(todayISO());
    setTime(nowTime());
  }, []);

  const ordersByGuest = useMemo(() => {
    const map = new Map();
    for (const o of orders) {
      const gid = o.guestId || "";
      if (!map.has(gid)) map.set(gid, []);
      map.get(gid).push(o);
    }
    for (const [k, arr] of map) {
      arr.sort((a, b) =>
        String(b.date || b.createdAt || "").localeCompare(String(a.date || a.createdAt || ""))
      );
    }
    return map;
  }, [orders]);

  const guestName = (gid) => guests.find((g) => g.id === gid)?.name || "";
  const guestRoom = (gid) => guests.find((g) => g.id === gid)?.roomNo || "";
  const orderBrief = (oid) => {
    const o = orders.find((x) => x.id === oid);
    if (!o) return "";
    const d = dOnly(o.date || o.createdAt);
    return `${o.item || "Order"} · ${d}${o.time ? " " + o.time : ""}`;
  };

  /* list & stats */
  const filtered = useMemo(() => {
    const f = (from || "0000-01-01").slice(0, 10);
    const t = (to || "9999-12-31").slice(0, 10);
    const qq = (q || "").trim().toLowerCase();
    return (D?.expenses || []).filter((e) => {
      // drop any legacy "boss" expenses from view
      if (/^boss/i.test(String(e.cat || ""))) return false;

      const d = dOnly(e.date);
      if (d < f || d > t) return false;
      if (catF && e.cat !== catF) return false;
      if (onlyLinked && !e.orderId) return false;
      if (guestFilter && e.guestId !== guestFilter) return false;
      if (qq && !(`${e.title || ""} ${e.note || ""}`.toLowerCase().includes(qq))) return false;
      return true;
    });
  }, [D?.expenses, from, to, catF, q, onlyLinked, guestFilter]);

  const totals = useMemo(() => {
    const sum = filtered.reduce((s, e) => s + Number(e.amount || 0), 0);
    const sumCat = (predicate) =>
      filtered.filter((e) => predicate(e.cat || "")).reduce((s, e) => s + Number(e.amount || 0), 0);
    return {
      count: filtered.length,
      total: sum,
      guest: sumCat((c) => /^guest/i.test(c)),
      house: sumCat((c) => /^g house/i.test(c) || /house/i.test(c)),
      others: sumCat(
        (c) => !/^guest/i.test(c) && !(/^g house/i.test(c) || /house/i.test(c))
      ),
    };
  }, [filtered]);

  /* actions */
  function resetFilters() {
    setFrom(todayISO());
    setTo(todayISO());
    setCatF("");
    setQ("");
    setOnlyLinked(false);
    setGuestFilter("");
  }

  function clearForm() {
    setCat("Guest Expense");
    setCatMode("select");
    setCustomCat("");
    setTitle("");
    setAmount("");
    setDate(todayISO());
    setTime(nowTime());
    setNotes("");
    setLinkGuest("");
    setLinkOrder("");
  }

  function resolveCatValue(mode, sel, custom) {
    if (mode === "custom") {
      const val = (custom || "").trim();
      return val || "Others";
    }
    // select mode
    if (sel === "__custom__") return (custom || "").trim() || "Others";
    return sel || "Others";
  }

  function addExpense() {
    const ttl = (title || "").trim();
    const amt = round0(amount || 0);
    if (!ttl) return alert("Title required");
    if (!(amt > 0)) return alert("Amount must be > 0");

    const finalCat = resolveCatValue(catMode, cat, customCat);

    const exp = {
      id: uid(),
      date: date || todayISO(),
      time: time || nowTime(),
      cat: finalCat,
      title: ttl,
      amount: amt,
      note: (notes || "").trim(),
      guestId: linkGuest || "",
      orderId: linkOrder || "",
      source: linkOrder ? "order" : (catKey(finalCat) === "guest" ? "manual-guest" : "manual"),
      createdAt: new Date().toISOString(),
    };

    update((prev) => {
      const n = { ...prev };
      n.expenses = [exp, ...(prev.expenses || [])];
      n.audit = [
        {
          id: uid(),
          time: new Date().toISOString(),
          user: prev?.settings?.currentUser || "User",
          action: "expense:add",
          details: `(${finalCat}) ${sym} ${amt}: ${ttl}${exp.orderId ? ` [order:${exp.orderId}]` : ""}`,
        },
        ...(prev.audit || []),
      ];
      return n;
    });

    clearForm();
  }

  function delExpense(row) {
    if (!confirm("Delete this expense?")) return;
    update((prev) => {
      const n = { ...prev };
      n.expenses = (prev.expenses || []).filter((x) => x.id !== row.id);
      n.audit = [
        {
          id: uid(),
          time: new Date().toISOString(),
          user: prev?.settings?.currentUser || "User",
          action: "expense:delete",
          details: `Deleted expense #${row.id}`,
        },
        ...(prev.audit || []),
      ];
      return n;
    });
  }

  function openEdit(row) {
    setEditing(row);
    const baseCat = row.cat || "Others";
    const isCustom =
      !["Guest Expense", "G House Expense", "Others"].some(
        (c) => c.toLowerCase() === baseCat.toLowerCase()
      );
    setEmCatMode(isCustom ? "custom" : "select");
    setEmCustomCat(isCustom ? baseCat : "");
    setEm({
      id: row.id,
      date: dOnly(row.date) || todayISO(),
      time: row.time || nowTime(),
      cat: isCustom ? "__custom__" : baseCat,
      title: row.title || "",
      amount: String(row.amount ?? ""),
      note: row.note || "",
      guestId: row.guestId || "",
      orderId: row.orderId || "",
    });
  }

  function saveEdit(e) {
    e?.preventDefault?.();
    if (!em) return;
    const ttl = (em.title || "").trim();
    const amt = round0(em.amount || 0);
    if (!ttl) return alert("Title required");
    if (!(amt > 0)) return alert("Amount must be > 0");

    const finalCat = resolveCatValue(emCatMode, em.cat, emCustomCat);

    const payload = {
      ...editing,
      ...em,
      cat: finalCat,
      amount: amt,
    };

    update((prev) => {
      const arr = (prev.expenses || []).slice();
      const i = arr.findIndex((x) => x.id === payload.id);
      if (i >= 0) arr[i] = payload;
      prev.expenses = arr;
      prev.audit = [
        {
          id: uid(),
          time: new Date().toISOString(),
          user: prev?.settings?.currentUser || "User",
          action: "expense:update",
          details: `(${payload.cat}) ${sym} ${payload.amount}: ${payload.title}${payload.orderId ? ` [order:${payload.orderId}]` : ""}`,
        },
        ...(prev.audit || []),
      ];
      return { ...prev };
    });

    setEditing(null);
    setEm(null);
    setEmCustomCat("");
    setEmCatMode("select");
  }

  /* CSV export stays the same */
  function exportCSV() {
    const rows = filtered;
    const header = ["Date", "Time", "Category", "Title", "Amount", "Note", "Guest", "Order ID", "ID"];
    const csvEsc = (v) => {
      const s = String(v ?? "");
      return /[,"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [
      header.join(","),
      ...rows.map((e) =>
        [
          dOnly(e.date),
          e.time || "",
          e.cat || "",
          e.title || "",
          String(round0(e.amount || 0)),
          (e.note || "").replace(/[\r\n]+/g, " "),
          guestName(e.guestId),
          e.orderId || "",
          e.id || "",
        ]
          .map(csvEsc)
          .join(",")
      ),
    ].join("\r\n");

    const blob = new Blob([lines], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `expenses_${from || "all"}_to_${to || "all"}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  /* ------------ UI ------------ */
  const guestOptions = useMemo(
    () =>
      guests
        .slice()
        .sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""))),
    [guests]
  );
  const orderOptionsForAdd = ordersByGuest.get(linkGuest || "") || [];
  const orderOptionsForEdit = ordersByGuest.get(em?.guestId || "") || [];

  return (
    <section className="card" data-view="expenses" style={{ padding: 12 }}>
      <header className="view-header">
        <h2>Expenses</h2>
      </header>

      {/* Toolbar */}
      <div className="x-toolbar" style={styles.toolbar}>
        {/* Date range */}
        <div className="x-block x-range" style={styles.block}>
          <label style={styles.label}>Date</label>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <input className="input sm" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            <span style={styles.sep}>to</span>
            <input className="input sm" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
        </div>

        {/* Category (dynamic) */}
        <div className="x-block x-cat" style={styles.block}>
          <label style={styles.label}>Category</label>
          <select
            className="input sm"
            value={catF}
            onChange={(e) => setCatF(e.target.value)}
            style={{ minWidth: 220 }}
          >
            <option value="">All</option>
            {detectedCats.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        {/* Guest filter */}
        <div className="x-block" style={styles.block}>
          <label style={styles.label}>Guest</label>
          <select className="input sm" value={guestFilter} onChange={(e) => setGuestFilter(e.target.value)}>
            <option value="">All Guests</option>
            {guestOptions.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name} {g.roomNo ? `· Room ${g.roomNo}` : ""}
              </option>
            ))}
          </select>
        </div>

        {/* Search */}
        <div className="x-block x-search" style={styles.block}>
          <label style={styles.label}>Search</label>
          <input className="input sm" placeholder="Title, notes…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>

        {/* Toggles + actions */}
        <div className="x-actions" style={{ display: "flex", gap: 10, alignItems: "end", justifySelf: "end" }}>
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "#374151" }}>
            <input type="checkbox" checked={onlyLinked} onChange={(e) => setOnlyLinked(e.target.checked)} />
            Only linked to orders
          </label>
          <button className="btn sm" onClick={resetFilters}>Reset</button>
          <button className="btn sm primary" onClick={exportCSV}>Export CSV</button>
        </div>

        {/* Stats */}
        <div className="x-stats" style={styles.stats}>
          <div><span>{totals.count}</span> records</div>
          <div>Total: <strong>{money ? money(totals.total) : totals.total}</strong></div>
          <div>Guest: <span>{money ? money(totals.guest) : totals.guest}</span></div>
          <div>House: <span>{money ? money(totals.house) : totals.house}</span></div>
          <div>Others: <span>{money ? money(totals.others) : totals.others}</span></div>
        </div>

        {/* Legend */}
        <div className="x-legend" style={styles.legend}>
          <span style={{ color: "#374151", fontSize: 12, marginRight: 2 }}>Legend:</span>
          <CatBadge cat="Guest Expense" />
          <CatBadge cat="G House Expense" />
          <CatBadge cat="Others" />
          {/* also show any custom cats as neutral */}
          {detectedCats
            .filter((c) => !["Guest Expense","G House Expense","Others"].includes(c))
            .slice(0,6)
            .map((c) => <CatBadge key={c} cat={c} />)}
        </div>
      </div>

      {/* Add Expense */}
      <section className="panel" style={styles.panel}>
        <div className="panel-head" style={styles.panelHead}>
          <h3 style={{ margin: 0 }}>Add Expense</h3>
        </div>

        <div className="form-grid-3" style={styles.formGrid3}>
          <div className="fi">
            <label>Category</label>
            {catMode === "select" ? (
              <div style={{ display: "flex", gap: 8 }}>
                <select
                  className="input"
                  value={cat}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v === "__custom__") {
                      setCatMode("custom");
                      setCustomCat("");
                    } else {
                      setCat(v);
                    }
                  }}
                >
                  {detectedCats.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                  <option value="__custom__">Custom…</option>
                </select>
              </div>
            ) : (
              <div style={{ display: "flex", gap: 8 }}>
                <input
                  className="input"
                  placeholder="Type custom category"
                  value={customCat}
                  onChange={(e) => setCustomCat(e.target.value)}
                />
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    if (!customCat.trim()) return alert("Enter category name");
                    setCatMode("select");
                    setCat("__custom__");
                  }}
                >
                  Use
                </button>
              </div>
            )}
          </div>

          <div className="fi">
            <label>Title</label>
            <input className="input" placeholder="Expense title" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>

          <div className="fi">
            <label>Amount ({sym})</label>
            <input className="input" type="number" min="0" step="1" placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>

          <div className="fi">
            <label>Date</label>
            <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>

          <div className="fi">
            <label>Time</label>
            <input className="input" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </div>

          <div className="fi" style={{ gridColumn: "1 / -1" }}>
            <label>Notes</label>
            <input className="input" placeholder="Optional note" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>

          {/* Optional linking */}
          <div className="fi">
            <label>Link to Guest (optional)</label>
            <select className="input" value={linkGuest} onChange={(e) => { setLinkGuest(e.target.value); setLinkOrder(""); }}>
              <option value="">— None —</option>
              {guestOptions.map((g) => (
                <option key={g.id} value={g.id}>{g.name} {g.roomNo ? `· Room ${g.roomNo}` : ""}</option>
              ))}
            </select>
          </div>

          <div className="fi">
            <label>Link to Order (optional)</label>
            <select className="input" value={linkOrder} onChange={(e) => setLinkOrder(e.target.value)} disabled={!linkGuest}>
              <option value="">— None —</option>
              {(orderOptionsForAdd).map((o) => (
                <option key={o.id} value={o.id}>
                  {dOnly(o.date || o.createdAt)} · {o.item} · {o.time || ""}
                </option>
              ))}
            </select>
          </div>

          <div className="fi"></div>
        </div>

        <div className="actions-bar" style={{ display: "flex", gap: 8, marginTop: 10 }}>
          <button className="btn primary" onClick={addExpense}>Add Expense</button>
          <button className="btn" onClick={clearForm}>Clear</button>
        </div>
      </section>

      {/* List */}
      <section className="panel" style={styles.panel}>
        <div className="panel-head" style={styles.panelHead}>
          <h3 style={{ margin: 0 }}>Expenses List</h3>
        </div>

        <div className="table-wrap" style={{ overflowX: "auto" }}>
          <table className="table mini" style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                <Th>Date</Th>
                <Th>Category</Th>
                <Th>Title</Th>
                <Th>Linked</Th>
                {/* Room column */}
                <Th>Room</Th>
                <Th align="right">Amount ({sym})</Th>
                <Th>Note</Th>
                <Th className="col-actions">Action</Th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: "center", color: "#6b7280", padding: 10 }}>No expenses</td>
                </tr>
              ) : (
                filtered.map((e) => (
                  <tr key={e.id} style={{ borderTop: "1px solid #e5e7eb" }}>
                    <Td>{dOnly(e.date)} {e.time || ""}</Td>
                    <Td><CatBadge cat={e.cat || ""} /></Td>
                    <Td>{e.title || ""}</Td>
                    <Td>
                      {e.orderId ? (
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                          <LinkChip>Order: {orderBrief(e.orderId)}</LinkChip>
                          {e.guestId ? <LinkChip>Guest: {guestName(e.guestId)}</LinkChip> : null}
                        </div>
                      ) : (
                        e.guestId ? <LinkChip>Guest: {guestName(e.guestId)}</LinkChip> : <span style={{ color: "#6b7280", fontSize: 12 }}>—</span>
                      )}
                    </Td>
                    <Td>{e.guestId ? (guestRoom(e.guestId) || "—") : "—"}</Td>
                    <Td align="right">{money ? money(e.amount) : e.amount}</Td>
                    <Td>{e.note || ""}</Td>
                    <Td>
                      <div style={{ display: "flex", gap: 8 }}>
                        <button className="btn xs" onClick={() => openEdit(e)} title="Edit">✏️</button>
                        <button className="btn xs" onClick={() => delExpense(e)} title="Delete">🗑️</button>
                      </div>
                    </Td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot>
              <tr>
                <th colSpan={5} style={{ textAlign: "right" }}>Total (Filtered) ({sym}):</th>
                <th style={{ textAlign: "right" }}>{money ? money(totals.total) : totals.total}</th>
                <th colSpan={2}></th>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* EDIT MODAL */}
      {editing && em && (
        <div className="modal-backdrop" onClick={() => { setEditing(null); setEm(null); }}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <strong>Edit Expense</strong>
              <button className="btn ghost" onClick={() => { setEditing(null); setEm(null); }}>Close</button>
            </div>

            <form onSubmit={saveEdit} className="stack">
              <div className="inline-3">
                <div>
                  <label>Date</label>
                  <input className="input" type="date" value={em.date} onChange={(e)=>setEm(m=>({...m,date:e.target.value}))} />
                </div>
                <div>
                  <label>Time</label>
                  <input className="input" type="time" value={em.time} onChange={(e)=>setEm(m=>({...m,time:e.target.value}))} />
                </div>
                <div>
                  <label>Category</label>
                  {emCatMode === "select" ? (
                    <select
                      className="input"
                      value={em.cat}
                      onChange={(e) => {
                        const v = e.target.value;
                        if (v === "__custom__") {
                          setEmCatMode("custom");
                          setEmCustomCat("");
                          setEm((m) => ({ ...m, cat: "__custom__" }));
                        } else {
                          setEm((m) => ({ ...m, cat: v }));
                        }
                      }}
                    >
                      {detectedCats.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                      <option value="__custom__">Custom…</option>
                    </select>
                  ) : (
                    <div style={{ display: "flex", gap: 8 }}>
                      <input
                        className="input"
                        placeholder="Type custom category"
                        value={emCustomCat}
                        onChange={(e) => setEmCustomCat(e.target.value)}
                      />
                      <button
                        type="button"
                        className="btn"
                        onClick={() => {
                          if (!emCustomCat.trim()) return alert("Enter category name");
                          setEmCatMode("select");
                          setEm((m) => ({ ...m, cat: "__custom__" }));
                        }}
                      >
                        Use
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="inline-2">
                <div>
                  <label>Title</label>
                  <input className="input" value={em.title} onChange={(e)=>setEm(m=>({...m,title:e.target.value}))} />
                </div>
                <div>
                  <label>Amount ({sym})</label>
                  <input className="input" type="number" min="0" step="1" value={em.amount} onChange={(e)=>setEm(m=>({...m,amount:e.target.value}))} />
                </div>
              </div>

              <div>
                <label>Note</label>
                <input className="input" value={em.note} onChange={(e)=>setEm(m=>({...m,note:e.target.value}))} />
              </div>

              <div className="inline-2">
                <div>
                  <label>Link to Guest (optional)</label>
                  <select className="input" value={em.guestId} onChange={(e)=>setEm(m=>({...m,guestId:e.target.value, orderId: ""}))}>
                    <option value="">— None —</option>
                    {guestOptions.map((g) => (
                      <option key={g.id} value={g.id}>{g.name} {g.roomNo ? `· Room ${g.roomNo}` : ""}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label>Link to Order (optional)</label>
                  <select className="input" value={em.orderId} onChange={(e)=>setEm(m=>({...m,orderId:e.target.value}))} disabled={!em.guestId}>
                    <option value="">— None —</option>
                    {(orderOptionsForEdit).map((o) => (
                      <option key={o.id} value={o.id}>
                        {dOnly(o.date || o.createdAt)} · {o.item} · {o.time || ""}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="form-actions" style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button type="button" className="btn ghost" onClick={()=>{ setEditing(null); setEm(null); }}>Cancel</button>
                <button type="submit" className="btn primary">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* quick styles */}
      <style>{`
        [data-view="expenses"]{--b:#e5e7eb;--mut:#6b7280}
        .input{height:36px;padding:0 10px;border-radius:8px;border:1px solid var(--b);background:#f9fafb}
        .input.sm{height:34px}
        .btn{height:34px;padding:0 12px;border-radius:8px;border:1px solid var(--b);background:#fff;font-weight:700;cursor:pointer}
        .btn.primary{background:#2563eb;color:#fff;border-color:#2563eb}
        .btn.ghost{background:#f8fafc}
        .btn.xs{height:28px;padding:0 10px}
        .panel{background:#fff;border:1px solid var(--b);border-radius:12px;padding:12px;box-shadow:0 2px 4px rgba(0,0,0,.04);margin-top:12px}
        .panel-head{display:flex;justify-content:space-between;align-items:center}
        .table .col-actions{width:120px}
        /* modal */
        .modal-backdrop{position:fixed;inset:0;background:rgba(2,8,23,.45);display:flex;align-items:center;justify-content:center;z-index:60;padding:10px}
        .modal{width:min(680px,100%);background:#fff;border-radius:14px;border:1px solid var(--b);box-shadow:0 10px 30px rgba(0,0,0,.2);padding:12px;max-height:92vh;overflow:auto}
        .modal-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}
        .stack{display:grid;gap:12px}
        .inline-3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px}
        .inline-2{display:grid;grid-template-columns:1fr 1fr;gap:8px}
      `}</style>
    </section>
  );
}

/* cells */
function Th({ children, align = "left" }) {
  return (
    <th style={{ background: "#f8fafc", borderBottom: "1px solid #e5e7eb", padding: "8px 10px", textAlign: align }}>
      {children}
    </th>
  );
}
function Td({ children, align = "left" }) {
  return <td style={{ padding: "8px 10px", whiteSpace: "nowrap", textAlign: align }}>{children}</td>;
}

/* inline layout styles */
const styles = {
  toolbar: {
    background: "#fff",
    border: "1px solid #e5e7eb",
    borderRadius: 12,
    padding: 12,
    boxShadow: "0 2px 4px rgba(0,0,0,.04)",
    marginBottom: 12,
    display: "grid",
    rowGap: 10,
    columnGap: 12,
    alignItems: "end",
    gridTemplateColumns: "460px 220px 260px minmax(260px,1fr) auto",
  },
  block: { display: "flex", flexDirection: "column", gap: 4 },
  label: { fontSize: 12, color: "#6b7280" },
  sep: { color: "#6b7280", fontSize: 12 },
  stats: {
    gridColumn: "1 / -1",
    display: "flex",
    gap: 18,
    flexWrap: "wrap",
    fontSize: 13,
    color: "#374151",
    borderTop: "1px solid #e5e7eb",
    paddingTop: 6,
    marginTop: 6,
  },
  legend: { gridColumn: "1 / -1", display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", fontSize: 12 },
  panel: {
    background: "#fff",
    border: "1px solid #e5e7eb",
    borderRadius: 12,
    padding: 12,
    boxShadow: "0 2px 4px rgba(0,0,0,.04)",
    marginTop: 12,
  },
  panelHead: { display: "flex", justifyContent: "space-between", alignItems: "center" },
  formGrid3: { display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 12 },
};
