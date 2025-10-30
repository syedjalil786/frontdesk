// src/lib/live.js
import { useEffect, useRef, useState } from "react";
import { supabase } from "./supabase";

export function useLiveList(table, opts = {}) {
  const { select = "*", match = null, order = ["created_at", false] } = opts;

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const chanRef = useRef(null);

  const sortItems = (arr) => {
    if (!Array.isArray(arr)) return [];
    const [col, asc] = order || [];
    if (!col) return arr;
    const dir = asc ? 1 : -1;
    return [...arr].sort((a, b) => {
      const A = a?.[col], B = b?.[col];
      const nA = Number(A), nB = Number(B);
      if (!Number.isNaN(nA) && !Number.isNaN(nB)) return (nA - nB) * dir;
      return String(A ?? "").localeCompare(String(B ?? "")) * dir;
    });
  };

  useEffect(() => {
    let cancelled = false;

    (async () => {
      // Initial fetch
      let q = supabase.from(table).select(select);
      if (order?.length) q = q.order(order[0], { ascending: !!order[1] });
      if (match) q = q.match(match);
      const { data, error } = await q;
      if (!cancelled) {
        if (error) console.warn(`[${table}] load error`, error);
        setItems(sortItems(data || []));
        setLoading(false);
      }

      // Realtime subscription (explicit events)
      const handleInsert = (payload) => {
        setItems((prev) => sortItems([payload.new, ...prev]));
      };
      const handleUpdate = (payload) => {
        setItems((prev) => sortItems(prev.map((r) => (r.id === payload.new.id ? payload.new : r))));
      };
      const handleDelete = (payload) => {
        setItems((prev) => prev.filter((r) => r.id !== payload.old.id));
      };

      const ch = supabase
        .channel(`${table}-live`)
        .on("postgres_changes", { event: "INSERT", schema: "public", table }, handleInsert)
        .on("postgres_changes", { event: "UPDATE", schema: "public", table }, handleUpdate)
        .on("postgres_changes", { event: "DELETE", schema: "public", table }, handleDelete)
        .subscribe((status) => console.log(`[${table}] channel:`, status));

      chanRef.current = ch;
    })();

    return () => {
      cancelled = true;
      if (chanRef.current) supabase.removeChannel(chanRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table, select, JSON.stringify(match), JSON.stringify(order)]);

  // Optimistic CRUD
  async function insertItem(values) {
    const { data, error } = await supabase.from(table).insert(values).select().single();
    if (error) { console.warn(`[${table}] insert error`, error); return null; }
    setItems((prev) => sortItems([data, ...prev]));
    return data;
  }
  async function updateItem(id, values) {
    const { data, error } = await supabase.from(table).update(values).eq("id", id).select().single();
    if (error) { console.warn(`[${table}] update error`, error); return null; }
    setItems((prev) => sortItems(prev.map((r) => (r.id === data.id ? data : r))));
    return data;
  }
  async function removeItem(id) {
    const { error } = await supabase.from(table).delete().eq("id", id);
    if (error) { console.warn(`[${table}] delete error`, error); return false; }
    setItems((prev) => prev.filter((r) => r.id !== id));
    return true;
  }

  return { items, loading, insertItem, updateItem, removeItem };
}
