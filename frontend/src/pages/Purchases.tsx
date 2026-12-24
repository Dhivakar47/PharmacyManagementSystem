import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ArrowDownToLine, PackagePlus, Plus, Search, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import { api, errorMessage } from "../api";
import { currency, dateLabel, EmptyState, Field, LoadingState, Modal, PageActions, Pagination, TableFrame } from "../components";
import type { Medicine, PageResult, Purchase, Supplier } from "../types";

type PurchaseCartLine = { medicine: Medicine; quantity: number; unitPrice: string };

export default function PurchasesPage() {
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [inventory, setInventory] = useState<Medicine[]>([]);
  const [query, setQuery] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [cart, setCart] = useState<PurchaseCartLine[]>([]);
  const [notes, setNotes] = useState("");
  const [modal, setModal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  async function loadPurchases(nextPage = page) {
    const { data } = await api.get<PageResult<Purchase>>(`/purchases?q=${encodeURIComponent(search)}&page=${nextPage}&page_size=10`);
    setPurchases(data.items);
    setTotal(data.total);
  }

  useEffect(() => {
    api.get<{ items: Supplier[] }>("/suppliers?page_size=100").then(({ data }) => setSuppliers(data.items)).catch((error: unknown) => toast.error(errorMessage(error)));
    api.get<{ items: Medicine[] }>("/medicines?page_size=100").then(({ data }) => setInventory(data.items)).catch((error: unknown) => toast.error(errorMessage(error)));
  }, []);

  useEffect(() => {
    setLoading(true);
    loadPurchases().catch((error: unknown) => toast.error(errorMessage(error))).finally(() => setLoading(false));
  }, [search, page]);

  const candidates = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return inventory.filter((item) => !normalized || `${item.name} ${item.batch_number} ${item.barcode ?? ""}`.toLowerCase().includes(normalized)).slice(0, 20);
  }, [inventory, query]);
  const subtotal = cart.reduce((total, item) => total + Number(item.unitPrice || 0) * item.quantity, 0);

  function addMedicine(medicine: Medicine) {
    setCart((items) => items.some((line) => line.medicine.id === medicine.id)
      ? items.map((line) => line.medicine.id === medicine.id ? { ...line, quantity: line.quantity + 1 } : line)
      : [...items, { medicine, quantity: 1, unitPrice: medicine.purchase_price }]);
  }

  async function submitPurchase(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supplierId) { toast.error("Choose a supplier for this purchase"); return; }
    if (!cart.length) { toast.error("Add at least one medicine to this purchase"); return; }
    setBusy(true);
    try {
      await api.post<Purchase>("/purchases", {
        supplier_id: Number(supplierId),
        notes: notes.trim() || null,
        items: cart.map((line) => ({ medicine_id: line.medicine.id, quantity: line.quantity, unit_price: Number(line.unitPrice).toFixed(2) })),
      });
      toast.success("Purchase recorded · stock levels updated");
      setModal(false);
      setCart([]);
      setSupplierId("");
      setNotes("");
      setPage(1);
      const [{ data: refreshedPurchases }, { data: refreshedInventory }] = await Promise.all([
        api.get<PageResult<Purchase>>(`/purchases?q=${encodeURIComponent(search)}&page=1&page_size=10`),
        api.get<{ items: Medicine[] }>("/medicines?page_size=100"),
      ]);
      setPurchases(refreshedPurchases.items);
      setTotal(refreshedPurchases.total);
      setInventory(refreshedInventory.items);
    } catch (error) { toast.error(errorMessage(error)); }
    finally { setBusy(false); }
  }

  return <div className="content-stack">
    <section className="purchase-banner"><span className="purchase-banner-icon"><PackagePlus size={22} /></span><div><span className="panel-eyebrow">KEEPING GOOD CARE IN STOCK</span><strong>Every delivery, accounted for.</strong><small>Record incoming stock and let the inventory update itself.</small></div><button className="button button-primary" onClick={() => setModal(true)}><Plus size={17} />Record a purchase</button><div className="purchase-banner-art"><span>+</span><i /><i /><i /></div></section>
    <section className="panel records-panel">
      <div className="records-toolbar"><div><span className="panel-eyebrow">YOUR INBOUND STOCK</span><h3>Purchase history</h3></div><PageActions search={search} setSearch={(value) => { setSearch(value); setPage(1); }} placeholder="Search invoice or supplier..." /></div>
      {loading ? <LoadingState label="Loading purchase history..." /> : purchases.length ? <TableFrame><thead><tr><th>Purchase invoice</th><th>Date</th><th>Supplier</th><th>Items</th><th>Units received</th><th>Subtotal</th></tr></thead><tbody>{purchases.map((purchase) => <tr key={purchase.id}><td><span className="cell-primary"><span className="transaction-icon transaction-purchase"><ArrowDownToLine size={15} /></span><strong>{purchase.invoice_number}</strong></span></td><td>{dateLabel(purchase.purchased_at)}</td><td>{suppliers.find((supplier) => supplier.id === purchase.supplier_id)?.name ?? "Supplier"}</td><td><div className="purchase-items-cell">{purchase.items.slice(0, 2).map((item) => <span key={item.id}>{item.medicine_name} × {item.quantity}</span>)}{purchase.items.length > 2 && <small>+{purchase.items.length - 2} more</small>}</div></td><td>{purchase.items.reduce((sum, item) => sum + item.quantity, 0)} units</td><td><strong>{currency(purchase.subtotal)}</strong></td></tr>)}</tbody></TableFrame> : <EmptyState title={search ? "No matching purchases" : "No purchases recorded"} message={search ? "Try another invoice number or supplier name." : "Record your first delivery and stock counts update automatically."} action={!search && <button className="button button-primary button-small" onClick={() => setModal(true)}><Plus size={15} />Record purchase</button>} />}
      {!loading && total > 0 && <Pagination page={page} pageSize={10} total={total} onPage={setPage} />}
    </section>

    {modal && <Modal title="Record a purchase" description="Every line is saved together and inventory increases only when the purchase is complete." onClose={() => setModal(false)} size="modal-wide"><form className="purchase-form" onSubmit={submitPurchase}>
      <div className="form-grid"><Field label="Supplier"><select required value={supplierId} onChange={(event) => setSupplierId(event.target.value)}><option value="">Select a supplier</option>{suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}</select></Field><Field label="Purchase note"><input maxLength={2000} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Optional delivery note or reference" /></Field></div>
      <div className="purchase-picker"><div className="purchase-picker-head"><div><strong>Add medicines</strong><small>Search for catalog items or add a new medicine first.</small></div><label className="search-field"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a medicine..." /></label></div><div className="purchase-picker-results">{candidates.map((medicine) => <button type="button" className="picker-result" key={medicine.id} onClick={() => addMedicine(medicine)}><span><strong>{medicine.name}</strong><small>{medicine.batch_number} · {medicine.quantity} currently on hand</small></span><b>{currency(medicine.purchase_price)}</b><Plus size={16} /></button>)}{!candidates.length && <span className="picker-empty">No matching medicines in the catalog.</span>}</div></div>
      {cart.length > 0 && <div className="purchase-cart"><div className="purchase-cart-head"><span>Line item</span><span>Quantity received</span><span>Unit cost</span><span>Line total</span><span /></div>{cart.map((line) => <div className="purchase-cart-row" key={line.medicine.id}><span className="purchase-line-name"><strong>{line.medicine.name}</strong><small>{line.medicine.batch_number}</small></span><input aria-label={`Quantity of ${line.medicine.name}`} type="number" min="1" max="2000000" step="1" value={line.quantity} onChange={(event) => setCart((items) => items.map((item) => item.medicine.id === line.medicine.id ? { ...item, quantity: Math.max(1, Number(event.target.value)) } : item))} /><div className="input-prefix"><span>$</span><input aria-label={`Unit cost of ${line.medicine.name}`} type="number" min="0" step="0.01" value={line.unitPrice} onChange={(event) => setCart((items) => items.map((item) => item.medicine.id === line.medicine.id ? { ...item, unitPrice: event.target.value } : item))} /></div><strong>{currency(Number(line.unitPrice || 0) * line.quantity)}</strong><button type="button" className="cart-remove" onClick={() => setCart((items) => items.filter((item) => item.medicine.id !== line.medicine.id))} aria-label="Remove item"><Trash2 size={14} /></button></div>)}</div>}
      <div className="purchase-form-bottom"><span>{cart.length} distinct medicines · stock is increased on save</span><strong>Purchase total <b>{currency(subtotal)}</b></strong></div>
      <div className="form-actions"><button type="button" className="button button-quiet" onClick={() => setModal(false)}>Cancel</button><button type="submit" className="button button-primary" disabled={busy || cart.length === 0}>{busy ? "Recording…" : "Record purchase"} <ArrowDownToLine size={16} /></button></div>
    </form></Modal>}
  </div>;
}
