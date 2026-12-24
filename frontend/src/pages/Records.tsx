import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ArrowDownUp, Eye, Pencil, Pill, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import { api, errorMessage } from "../api";
import { EmptyState, Field, Form, FormActions, LoadingState, Modal, PageActions, Pagination, StatusBadge, TableFrame, currency, dateLabel } from "../components";
import type { Customer, Medicine, PageResult, Supplier } from "../types";

type RecordType = "medicines" | "suppliers" | "customers";
type RecordItem = Medicine | Supplier | Customer;
type HistoryData = { customer: string; total_spend: number; purchases: { invoice_number: string; sold_at: string; total: string; item_count: number }[] };

const blankMedicine = { name: "", category: "", manufacturer: "", batch_number: "", barcode: "", supplier_id: "", purchase_price: "", selling_price: "", quantity: "0", reorder_level: "10", expiry_date: "" };
const blankSupplier = { name: "", contact_person: "", phone: "", email: "", address: "" };
const blankCustomer = { name: "", phone: "", email: "", address: "" };

function recordForm(type: RecordType, record?: RecordItem) {
  if (type === "medicines") {
    if (!record) return { ...blankMedicine };
    const item = record as Medicine;
    return { name: item.name, category: item.category, manufacturer: item.manufacturer, batch_number: item.batch_number, barcode: item.barcode ?? "", supplier_id: item.supplier_id?.toString() ?? "", purchase_price: item.purchase_price, selling_price: item.selling_price, quantity: item.quantity.toString(), reorder_level: item.reorder_level.toString(), expiry_date: item.expiry_date };
  }
  if (type === "suppliers") {
    if (!record) return { ...blankSupplier };
    const item = record as Supplier;
    return { name: item.name, contact_person: item.contact_person ?? "", phone: item.phone, email: item.email ?? "", address: item.address ?? "" };
  }
  if (!record) return { ...blankCustomer };
  const item = record as Customer;
  return { name: item.name, phone: item.phone ?? "", email: item.email ?? "", address: item.address ?? "" };
}

export default function DataPage({ type }: { type: RecordType }) {
  const isMedicines = type === "medicines";
  const title = type === "medicines" ? "Medicine catalog" : type === "suppliers" ? "Supplier directory" : "Customer directory";
  const [records, setRecords] = useState<RecordItem[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [search, setSearch] = useState("");
  const [stockStatus, setStockStatus] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<RecordItem | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [sort, setSort] = useState("name");
  const [sortDesc, setSortDesc] = useState(false);
  const [history, setHistory] = useState<HistoryData | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams({ q: search, page: String(page), page_size: "10" });
    if (isMedicines && stockStatus) params.set("stock_status", stockStatus);
    api.get<PageResult<RecordItem>>(`/${type}?${params}`)
      .then(({ data }) => { if (active) { setRecords(data.items); setTotal(data.total); } })
      .catch((error: unknown) => toast.error(errorMessage(error)))
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [type, search, stockStatus, page, isMedicines]);

  useEffect(() => {
    if (isMedicines) api.get<PageResult<Supplier>>("/suppliers?page_size=100").then(({ data }) => setSuppliers(data.items)).catch((error: unknown) => toast.error(errorMessage(error)));
  }, [isMedicines]);

  const sorted = useMemo(() => [...records].sort((a, b) => {
    const left = String((a as unknown as Record<string, unknown>)[sort] ?? "").toLowerCase();
    const right = String((b as unknown as Record<string, unknown>)[sort] ?? "").toLowerCase();
    return (left < right ? -1 : left > right ? 1 : 0) * (sortDesc ? -1 : 1);
  }), [records, sort, sortDesc]);

  function openForm(record?: RecordItem) {
    setEditing(record ?? null);
    setForm(recordForm(type, record));
    setModal(true);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    let payload: Record<string, unknown> = { ...form };
    if (isMedicines) payload = {
      ...form,
      supplier_id: form.supplier_id ? Number(form.supplier_id) : null,
      barcode: form.barcode.trim() || null,
      purchase_price: form.purchase_price,
      selling_price: form.selling_price,
      quantity: Number(form.quantity),
      reorder_level: Number(form.reorder_level),
    };
    else {
      payload.email = form.email.trim() || null;
      if (type === "suppliers") payload.contact_person = form.contact_person.trim() || null;
      if (type === "customers") payload.phone = form.phone.trim() || null;
      payload.address = form.address.trim() || null;
    }
    try {
      if (editing) await api.put(`/${type}/${editing.id}`, payload);
      else await api.post(`/${type}`, payload);
      toast.success(`${type.slice(0, -1)} ${editing ? "updated" : "added"}`);
      setModal(false);
      setPage(1);
      const { data } = await api.get<PageResult<RecordItem>>(`/${type}?q=${encodeURIComponent(search)}&page=1&page_size=10${isMedicines && stockStatus ? `&stock_status=${stockStatus}` : ""}`);
      setRecords(data.items);
      setTotal(data.total);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function remove(record: RecordItem) {
    const name = "name" in record ? record.name : "Medicine";
    if (!window.confirm(`Remove ${name} from the ${type} list? This cannot be undone.`)) return;
    try {
      await api.delete(`/${type}/${record.id}`);
      toast.success("Record removed");
      setRecords(records.filter((item) => item.id !== record.id));
      setTotal(Math.max(0, total - 1));
    } catch (error) { toast.error(errorMessage(error)); }
  }

  async function viewHistory(customer: Customer) {
    try {
      const { data } = await api.get<HistoryData>(`/customers/${customer.id}/history`);
      setHistory(data);
    } catch (error) { toast.error(errorMessage(error)); }
  }

  const toggleSort = (field: string) => {
    if (sort === field) setSortDesc(!sortDesc);
    else { setSort(field); setSortDesc(false); }
  };
  const heading = (label: string, field: string) => <button className="table-heading" onClick={() => toggleSort(field)}>{label}<ArrowDownUp size={12} /></button>;

  return (
    <div className="content-stack">
      <section className="panel records-panel">
        <div className="records-toolbar"><div><span className="panel-eyebrow">{type === "medicines" ? "YOUR PHARMACY, AT A GLANCE" : type === "suppliers" ? "YOUR SUPPLY NETWORK" : "YOUR COMMUNITY"}</span><h3>{title}</h3></div><PageActions search={search} setSearch={(value) => { setSearch(value); setPage(1); }} actionLabel={type === "medicines" ? "Add medicine" : type === "suppliers" ? "Add supplier" : "Add customer"} onAction={() => openForm()} placeholder={`Search ${type}...`} /></div>
        {isMedicines && <div className="filter-row"><span className="filter-label">Stock status</span>{[["", "All medicines"], ["low", "Low stock"], ["expired", "Expired"], ["healthy", "Healthy"]].map(([value, label]) => <button key={value} className={`filter-chip ${stockStatus === value ? "filter-chip-active" : ""}`} onClick={() => { setStockStatus(value); setPage(1); }}>{label}</button>)}</div>}
        {loading ? <LoadingState /> : records.length === 0 ? <EmptyState title={`No ${type} yet`} message={search ? "Try another search, or add a new record." : `Add your first ${type === "medicines" ? "medicine" : type === "suppliers" ? "supplier" : "customer"} to start building your workspace.`} action={<button className="button button-primary button-small" onClick={() => openForm()}>Add {type.slice(0, -1)}</button>} /> :
          <TableFrame>
            <thead><tr>{isMedicines ? <><th>{heading("Medicine", "name")}</th><th>Category</th><th>Batch / manufacturer</th><th>{heading("Price", "selling_price")}</th><th>{heading("On hand", "quantity")}</th><th>{heading("Expiry", "expiry_date")}</th><th>Status</th><th /></> : type === "suppliers" ? <><th>{heading("Supplier", "name")}</th><th>Contact person</th><th>Phone</th><th>Email</th><th>Address</th><th /></> : <><th>{heading("Customer", "name")}</th><th>Phone</th><th>Email</th><th>Address</th><th>History</th><th /></>}</tr></thead>
            <tbody>{sorted.map((record) => isMedicines ? (() => {
              const medicine = record as Medicine;
              const status = medicine.stock_status ?? (new Date(`${medicine.expiry_date}T23:59:59`) < new Date() ? "expired" : medicine.quantity <= medicine.reorder_level ? "low" : "healthy");
              return <tr key={medicine.id}><td><div className="cell-primary"><span className="medicine-bubble"><Pill size={16} /></span><span><strong>{medicine.name}</strong><small>{medicine.barcode || "No barcode"}</small></span></div></td><td><span className="category-tag">{medicine.category}</span></td><td><span className="cell-secondary"><strong>{medicine.batch_number}</strong><small>{medicine.manufacturer}</small></span></td><td><strong className="price-cell">{currency(medicine.selling_price)}</strong><small className="muted-block">Cost {currency(medicine.purchase_price)}</small></td><td><span className="quantity-cell"><strong>{medicine.quantity}</strong><small>Reorder at {medicine.reorder_level}</small></span></td><td>{dateLabel(medicine.expiry_date)}</td><td><StatusBadge status={status} /></td><td><div className="row-actions"><button onClick={() => openForm(medicine)} aria-label="Edit medicine"><Pencil size={15} /></button><button onClick={() => remove(medicine)} aria-label="Delete medicine"><Trash2 size={15} /></button></div></td></tr>;
            })() : type === "suppliers" ? (() => {
              const supplier = record as Supplier;
              return <tr key={supplier.id}><td><div className="cell-primary"><span className="person-bubble bubble-violet">{supplier.name.slice(0, 1)}</span><strong>{supplier.name}</strong></div></td><td>{supplier.contact_person || "—"}</td><td>{supplier.phone}</td><td>{supplier.email || "—"}</td><td className="table-address">{supplier.address || "—"}</td><td><div className="row-actions"><button onClick={() => openForm(supplier)} aria-label="Edit supplier"><Pencil size={15} /></button><button onClick={() => remove(supplier)} aria-label="Delete supplier"><Trash2 size={15} /></button></div></td></tr>;
            })() : (() => {
              const customer = record as Customer;
              return <tr key={customer.id}><td><div className="cell-primary"><span className="person-bubble bubble-teal">{customer.name.slice(0, 1)}</span><strong>{customer.name}</strong></div></td><td>{customer.phone || "—"}</td><td>{customer.email || "—"}</td><td className="table-address">{customer.address || "—"}</td><td><button className="history-button" onClick={() => viewHistory(customer)}><Eye size={14} /> View</button></td><td><div className="row-actions"><button onClick={() => openForm(customer)} aria-label="Edit customer"><Pencil size={15} /></button><button onClick={() => remove(customer)} aria-label="Delete customer"><Trash2 size={15} /></button></div></td></tr>;
            })())}</tbody>
          </TableFrame>}
        {!loading && total > 0 && <Pagination page={page} pageSize={10} total={total} onPage={setPage} />}
      </section>

      {modal && <Modal title={`${editing ? "Edit" : "Add"} ${type.slice(0, -1)}`} description={isMedicines ? "Keep the details precise so every batch stays traceable." : "A few details go a long way in building a trusted relationship."} onClose={() => setModal(false)} size="modal-wide">
        <Form onSubmit={submit}>
          <div className="form-grid">
            {isMedicines ? <>
              <Field label="Medicine name"><input required minLength={2} maxLength={180} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="e.g. Vitamin C 500mg" /></Field>
              <Field label="Category"><input required minLength={2} maxLength={100} value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} placeholder="e.g. Vitamins" /></Field>
              <Field label="Manufacturer"><input required minLength={2} maxLength={160} value={form.manufacturer} onChange={(event) => setForm({ ...form, manufacturer: event.target.value })} placeholder="Manufacturer name" /></Field>
              <Field label="Batch number"><input required maxLength={80} value={form.batch_number} onChange={(event) => setForm({ ...form, batch_number: event.target.value })} placeholder="Batch identifier" /></Field>
              <Field label="Barcode"><input maxLength={100} value={form.barcode} onChange={(event) => setForm({ ...form, barcode: event.target.value })} placeholder="Optional barcode" /></Field>
              <Field label="Supplier"><select value={form.supplier_id} onChange={(event) => setForm({ ...form, supplier_id: event.target.value })}><option value="">No supplier assigned</option>{suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}</select></Field>
              <Field label="Purchase price"><div className="input-prefix"><span>$</span><input required type="number" min="0" step="0.01" value={form.purchase_price} onChange={(event) => setForm({ ...form, purchase_price: event.target.value })} placeholder="0.00" /></div></Field>
              <Field label="Selling price"><div className="input-prefix"><span>$</span><input required type="number" min="0.01" step="0.01" value={form.selling_price} onChange={(event) => setForm({ ...form, selling_price: event.target.value })} placeholder="0.00" /></div></Field>
              <Field label="Opening quantity"><input required type="number" min="0" step="1" value={form.quantity} onChange={(event) => setForm({ ...form, quantity: event.target.value })} /></Field>
              <Field label="Low-stock threshold"><input required type="number" min="0" step="1" value={form.reorder_level} onChange={(event) => setForm({ ...form, reorder_level: event.target.value })} /></Field>
              <Field label="Expiry date"><input required type="date" value={form.expiry_date} onChange={(event) => setForm({ ...form, expiry_date: event.target.value })} /></Field>
            </> : type === "suppliers" ? <>
              <Field label="Supplier name"><input required minLength={2} maxLength={160} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Company name" /></Field>
              <Field label="Contact person"><input maxLength={120} value={form.contact_person} onChange={(event) => setForm({ ...form, contact_person: event.target.value })} placeholder="Name" /></Field>
              <Field label="Phone number"><input required minLength={3} maxLength={40} value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} placeholder="+1 555 010 1234" /></Field>
              <Field label="Email address"><input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} placeholder="orders@company.com" /></Field>
              <Field label="Address" className="form-span-2"><textarea rows={3} maxLength={2000} value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} placeholder="Street, city, region" /></Field>
            </> : <>
              <Field label="Customer name"><input required minLength={2} maxLength={160} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Full name" /></Field>
              <Field label="Phone number"><input maxLength={40} value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} placeholder="+1 555 010 1234" /></Field>
              <Field label="Email address"><input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} placeholder="name@email.com" /></Field>
              <Field label="Address"><input maxLength={2000} value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} placeholder="City, region" /></Field>
            </>}
          </div>
          <FormActions onCancel={() => setModal(false)} busy={busy} submitLabel={editing ? "Save changes" : `Add ${type.slice(0, -1)}`} />
        </Form>
      </Modal>}
      {history && <Modal title={`${history.customer} · purchase history`} description={`${history.purchases.length} invoices · ${currency(history.total_spend)} total`} onClose={() => setHistory(null)}>
        {history.purchases.length ? <div className="history-list">{history.purchases.map((purchase) => <div className="history-row" key={purchase.invoice_number}><span><strong>{purchase.invoice_number}</strong><small>{dateLabel(purchase.sold_at)}</small></span><span>{purchase.item_count} items</span><b>{currency(purchase.total)}</b></div>)}</div> : <EmptyState title="No purchases yet" message="This customer's invoices will appear here after their first sale." />}
      </Modal>}
    </div>
  );
}
