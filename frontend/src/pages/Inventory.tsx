import { useEffect, useState } from "react";
import { ArrowDownToLine, ArrowRight, Boxes, CircleAlert, Clock3, FileDown, PackageCheck, Pill } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { api, errorMessage } from "../api";
import { currency, dateLabel, EmptyState, LoadingState, PageActions, Pagination, StatusBadge, TableFrame } from "../components";
import type { Medicine, PageResult } from "../types";

type InventoryPageResult = PageResult<Medicine>;
type InventorySummary = { total_medicines: number; units_on_hand: number; low_stock_count: number; expired_count: number; stock_value: number };

export default function InventoryPage() {
  const [urlParams, setUrlParams] = useSearchParams();
  const [items, setItems] = useState<Medicine[]>([]);
  const [summary, setSummary] = useState<InventorySummary | null>(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState(urlParams.get("stock_status") ?? "");
  const [sortBy, setSortBy] = useState("name");
  const [order, setOrder] = useState("asc");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get<InventorySummary>("/inventory/summary")
      .then(({ data }) => setSummary(data))
      .catch((error: unknown) => toast.error(errorMessage(error)));
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams({ q: search, page: String(page), page_size: "12", sort_by: sortBy, order });
    if (status) params.set("stock_status", status);
    api.get<InventoryPageResult>(`/inventory?${params}`)
      .then(({ data }) => { if (active) { setItems(data.items); setTotal(data.total); } })
      .catch((error: unknown) => toast.error(errorMessage(error)))
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [search, status, page, sortBy, order]);

  const changeStatus = (value: string) => {
    setStatus(value);
    setPage(1);
    if (value) setUrlParams({ stock_status: value });
    else setUrlParams({});
  };
  const counts = summary ?? { total_medicines: total, low_stock_count: items.filter((item) => item.stock_status === "low").length, expired_count: items.filter((item) => item.stock_status === "expired").length, units_on_hand: items.reduce((sum, item) => sum + item.quantity, 0), stock_value: items.reduce((sum, item) => sum + Number(item.stock_value || 0), 0) };

  async function exportReport() {
    if (!total) { toast.error("There are no inventory rows to export"); return; }
    const allItems: Medicine[] = [];
    try {
      let nextPage = 1;
      let pages = 1;
      do {
        const params = new URLSearchParams({ q: search, page: String(nextPage), page_size: "100", sort_by: sortBy, order });
        if (status) params.set("stock_status", status);
        const { data } = await api.get<PageResult<Medicine>>(`/inventory?${params}`);
        allItems.push(...data.items);
        pages = Math.ceil(data.total / data.page_size);
        nextPage += 1;
      } while (nextPage <= pages);
    } catch (error) {
      toast.error(errorMessage(error));
      return;
    }
    const columns = ["Medicine", "Category", "Manufacturer", "Batch", "Barcode", "Quantity", "Reorder level", "Expiry date", "Stock status", "Cost price", "Selling price", "Stock value"];
    const rows = allItems.map((item) => [item.name, item.category, item.manufacturer, item.batch_number, item.barcode ?? "", item.quantity, item.reorder_level, item.expiry_date, item.stock_status, item.purchase_price, item.selling_price, item.stock_value ?? 0]);
    const quote = (value: unknown) => `"${String(value ?? "").replace(/"/g, '""')}"`;
    const file = new Blob([[columns, ...rows].map((row) => row.map(quote).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = `pharmacy-inventory-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
    toast.success("Inventory report downloaded");
  }

  return <div className="content-stack">
    <section className="inventory-banner"><div className="inventory-banner-copy"><span className="panel-eyebrow">YOUR SHELVES, IN THE CLEAR</span><h2>Stock that tells<br /><span>its own story.</span></h2><p>Keep an eye on every batch and catch the little things before they become big ones.</p><Link to="/medicines" className="text-button">Manage medicine catalog <ArrowRight size={15} /></Link></div><div className="inventory-banner-graphic"><div className="shelf shelf-one"><Pill /><span /><span /></div><div className="shelf shelf-two"><span /><Pill /><span /><span /></div><div className="shelf shelf-three"><span /><span /><Pill /></div><div className="shelf-orbit" /></div><button className="button button-quiet inventory-export" onClick={exportReport}><FileDown size={16} /> Export CSV</button></section>
    <div className="inventory-summary">
      <div className="inventory-summary-card"><span className="summary-icon summary-icon-blue"><Boxes size={18} /></span><span><small>Total units on hand</small><strong>{counts.units_on_hand.toLocaleString()}</strong></span></div>
      <div className="inventory-summary-card"><span className="summary-icon summary-icon-amber"><CircleAlert size={18} /></span><span><small>Low-stock products</small><strong>{counts.low_stock_count}</strong></span></div>
      <div className="inventory-summary-card"><span className="summary-icon summary-icon-rose"><Clock3 size={18} /></span><span><small>Expired products</small><strong>{counts.expired_count}</strong></span></div>
      <div className="inventory-summary-card"><span className="summary-icon summary-icon-green"><PackageCheck size={18} /></span><span><small>Total stock value</small><strong>{currency(counts.stock_value)}</strong></span></div>
    </div>
    <section className="panel records-panel">
      <div className="records-toolbar"><div><span className="panel-eyebrow">BATCH-BY-BATCH VISIBILITY</span><h3>Inventory report</h3></div><PageActions search={search} setSearch={(value) => { setSearch(value); setPage(1); }} placeholder="Search medicine, category, batch..." /></div>
      <div className="filter-row inventory-filters"><span className="filter-label">Show</span>{[["", "All stock"], ["low", "Low stock"], ["expired", "Expired"], ["healthy", "Healthy"]].map(([value, label]) => <button key={value} className={`filter-chip ${status === value ? "filter-chip-active" : ""}`} onClick={() => changeStatus(value)}>{label}</button>)}<div className="sort-control"><span>Sort by</span><select value={`${sortBy}-${order}`} onChange={(event) => { const [field, direction] = event.target.value.split("-"); setSortBy(field); setOrder(direction); }}><option value="name-asc">Medicine name A–Z</option><option value="name-desc">Medicine name Z–A</option><option value="quantity-asc">Quantity: low first</option><option value="quantity-desc">Quantity: high first</option><option value="expiry_date-asc">Expiry: soonest</option><option value="expiry_date-desc">Expiry: latest</option></select></div></div>
      {loading ? <LoadingState label="Checking your shelves..." /> : items.length ? <TableFrame><thead><tr><th>Medicine</th><th>Batch</th><th>On hand</th><th>Reorder point</th><th>Expiry date</th><th>Stock value</th><th>Status</th></tr></thead><tbody>{items.map((item) => <tr key={item.id}><td><div className="cell-primary"><span className="medicine-bubble"><Pill size={16} /></span><span><strong>{item.name}</strong><small>{item.category} · {item.manufacturer}</small></span></div></td><td><span className="category-tag">{item.batch_number}</span></td><td><span className={`inventory-quantity ${item.stock_status === "low" ? "inventory-quantity-low" : ""}`}>{item.quantity}</span><small className="muted-block">units</small></td><td>{item.reorder_level} units</td><td><span className={`expiry-cell ${item.stock_status === "expired" ? "expiry-cell-danger" : ""}`}>{dateLabel(item.expiry_date)}</span></td><td><strong>{currency(item.stock_value ?? Number(item.purchase_price) * item.quantity)}</strong></td><td><StatusBadge status={item.stock_status ?? "healthy"} /></td></tr>)}</tbody></TableFrame> : <EmptyState title={status ? "No items in this stock group" : "Your inventory is clear"} message={status ? "Try another status filter or search term." : "Create your medicine catalog and your stock overview will appear here."} action={<Link className="button button-primary button-small" to="/medicines">Add medicine <ArrowRight size={14} /></Link>} />}
      {!loading && total > 0 && <Pagination page={page} pageSize={12} total={total} onPage={setPage} />}
    </section>
    <div className="report-footnote"><span><ArrowDownToLine size={14} /> Inventory value uses purchase price × units on hand.</span><span>CSV export includes every row matching your search and filters.</span></div>
  </div>;
}
