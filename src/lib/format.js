// src/lib/format.js
export function formatCurrency(n, s={}) {
  const { currencySymbol="Rs", numberFormat="en-PK" } = s;
  const v = Number(n || 0);
  return `${currencySymbol}${v.toLocaleString(numberFormat)}`;
}
export function formatDate(iso, s={}) {
  if (!iso) return "";
  const d = new Date(iso), yyyy=d.getFullYear(), mm=String(d.getMonth()+1).padStart(2,"0"), dd=String(d.getDate()).padStart(2,"0");
  switch (s?.dateFormat) {
    case "DD-MM-YYYY": return `${dd}-${mm}-${yyyy}`;
    case "YYYY/MM/DD": return `${yyyy}/${mm}/${dd}`;
    default: return `${yyyy}-${mm}-${dd}`;
  }
}
