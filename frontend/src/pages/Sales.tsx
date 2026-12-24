import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Check, Minus, Plus, Printer, Search, ShoppingCart, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import { api, errorMessage } from "../api";
import { currency, dateLabel, EmptyState, Field, LoadingState, Modal, PageActions, Pagination, StatusBadge, TableFrame } from "../components";
import type { Customer, Medicine, PageResult, Sale } from "../types";

type CartLine = { medicine: Medicine; quantity: number };

export default function SalesPage() {
  const [inventory, setInventory] = useState<Medicine[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [query, setQuery] = useState("");
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customerId, setCustomerId] = useState("");
  const [discount, setDiscount] = useState("0.00");
  const [taxRate, setTaxRate] = useState("0");
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [invoice, setInvoice] = useState<Sale | null>(null);
  const [sales, setSales] = useState<Sale[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [invoiceSearch, setInvoiceSearch] = useState("");
  const [salesPage, setSalesPage] = useState(1);
  const [salesTotal, setSalesTotal] = useState(0);
  const [detail, setDetail] = useState<Sale | null>(null);

  useEffect(() => {
    api.get<{ items: Customer[] }>("/customers?page_size=100").then(({ data }) => setCustomers(data.items)).catch((error: unknown) => toast.error(errorMessage(error)));
  }, []);

  useEffect(() => {
    let active = true;
    setHistoryLoading(true);
    api.get<PageResult<Sale>>(`/sales?q=${encodeURIComponent(invoiceSearch)}&page=${salesPage}&page_size=10`)
      .then(({ data }) => { if (active) { setSales(data.items); setSalesTotal(data.total); } })
      .catch((error: unknown) => { if (active) toast.error(errorMessage(error)); })
      .finally(() => { if (active) setHistoryLoading(false); });
    return () => { active = false; };
  }, [invoiceSearch, salesPage]);

  useEffect(() => {
    let active = true;
    setCatalogLoading(true);
    const timer = window.setTimeout(() => {
      api.get<{ items: Medicine[] }>(`/medicines?page_size=100&q=${encodeURIComponent(query)}`)
        .then(({ data }) => { if (active) setInventory(data.items); })
        .catch((error: unknown) => { if (active) toast.error(errorMessage(error)); })
        .finally(() => { if (active) setCatalogLoading(false); });
    }, 180);
    return () => { active = false; window.clearTimeout(timer); };
  }, [query]);

  const subtotal = useMemo(() => cart.reduce((total, item) => total + Number(item.medicine.selling_price) * item.quantity, 0), [cart]);
  const discountAmount = Math.min(subtotal, Math.max(0, Number(discount) || 0));
  const taxAmount = (subtotal - discountAmount) * Math.max(0, Number(taxRate) || 0) / 100;
  const total = subtotal - discountAmount + taxAmount;
  const validItems = inventory.filter((item) => item.quantity > 0 && new Date(`${item.expiry_date}T23:59:59`) >= new Date());

  function addMedicine(medicine: Medicine) {
    setCart((items) => {
      const current = items.find((item) => item.medicine.id === medicine.id);
      if (current) {
        if (current.quantity >= medicine.quantity) { toast.error("That’s all the available stock"); return items; }
        return items.map((item) => item.medicine.id === medicine.id ? { ...item, quantity: item.quantity + 1 } : item);
      }
      return [...items, { medicine, quantity: 1 }];
    });
    toast.success(`${medicine.name} added`);
  }

  function changeQuantity(id: number, change: number) {
    setCart((items) => items.map((item) => item.medicine.id === id ? { ...item, quantity: Math.min(item.medicine.quantity, item.quantity + change) } : item).filter((item) => item.quantity > 0));
  }

  async function submitSale(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!cart.length) { toast.error("Add at least one medicine to the basket"); return; }
    if (Number(discount) > subtotal) { toast.error("Discount cannot be higher than the subtotal"); return; }
    setBusy(true);
    try {
      const { data } = await api.post<Sale>("/sales", {
        customer_id: customerId ? Number(customerId) : null,
        discount: Number(discount || 0).toFixed(2),
        tax_rate: Number(taxRate || 0).toFixed(2),
        payment_method: paymentMethod,
        notes: notes.trim() || null,
        items: cart.map(({ medicine, quantity }) => ({ medicine_id: medicine.id, quantity })),
      });
      setInvoice(data);
      setInventory((items) => items.map((item) => {
        const soldLine = data.items.find((line) => line.medicine_id === item.id);
        return soldLine ? { ...item, quantity: Math.max(0, item.quantity - soldLine.quantity) } : item;
      }));
      setCart([]);
      setCustomerId("");
      setDiscount("0.00");
      setTaxRate("0");
      setNotes("");
      toast.success(`Sale ${data.invoice_number} complete`);
      setSalesPage(1);
      const { data: updated } = await api.get<PageResult<Sale>>(`/sales?q=${encodeURIComponent(invoiceSearch)}&page=1&page_size=10`);
      setSales(updated.items);
      setSalesTotal(updated.total);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally { setBusy(false); }
  }

  async function openInvoice(saleId: number) {
    try { const { data } = await api.get<Sale>(`/sales/${saleId}`); setDetail(data); }
    catch (error) { toast.error(errorMessage(error)); }
  }

  const printInvoice = () => window.print();

  return (
    <div className="sales-workspace">
      <div className="sales-layout">
        <section className="panel product-panel">
          <div className="panel-head"><div><span className="panel-eyebrow">READY WHEN YOU ARE</span><h3>Find a medicine</h3></div><span className="soft-chip"><span className="live-dot" /> In stock</span></div>
          <label className="search-field product-search"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name, batch, or barcode..." /></label>
          {catalogLoading ? <LoadingState label="Looking through the catalog..." /> : validItems.length ? <div className="product-list">{validItems.map((medicine) => <button className="product-tile" key={medicine.id} onClick={() => addMedicine(medicine)} disabled={medicine.quantity <= (cart.find((item) => item.medicine.id === medicine.id)?.quantity ?? 0)}><span className="product-icon"><span><PillGlyph /></span></span><span className="product-copy"><strong>{medicine.name}</strong><small>{medicine.category} · Batch {medicine.batch_number}</small><StatusBadge status={medicine.quantity <= medicine.reorder_level ? "low" : "healthy"} /></span><span className="product-price"><b>{currency(medicine.selling_price)}</b><small>{medicine.quantity} in stock</small></span><span className="product-add"><Plus size={16} /></span></button>)}</div> : <EmptyState title={query ? "No matching medicine" : "Nothing on the shelf yet"} message={query ? "Try another medicine name, batch, or barcode." : "Add a medicine in the catalog before ringing up a sale."} />}
          <div className="product-panel-foot"><span>{validItems.length} medicine{validItems.length === 1 ? "" : "s"} available</span><span>Prices are set in your catalog</span></div>
        </section>

        <section className="panel checkout-panel">
          <div className="checkout-head"><div><span className="checkout-icon"><ShoppingCart size={18} /></span><div><h3>Current sale</h3><span>{cart.length} item{cart.length === 1 ? "" : "s"} in basket</span></div></div><button className="text-button text-danger" onClick={() => setCart([])} disabled={!cart.length}>Clear all</button></div>
          <div className="checkout-body">
            {!cart.length ? <div className="cart-empty"><div className="cart-empty-icon"><ShoppingCart size={24} /></div><strong>Let’s fill this basket</strong><span>Choose an item from the catalog to get started.</span><div className="cart-empty-dots"><i /><i /><i /><i /><i /></div></div> : <div className="cart-lines">{cart.map(({ medicine, quantity }) => <div className="cart-line" key={medicine.id}><span className="cart-medicine-icon"><PillGlyph /></span><span className="cart-line-main"><strong>{medicine.name}</strong><small>{currency(medicine.selling_price)} each</small></span><div className="quantity-stepper"><button type="button" onClick={() => changeQuantity(medicine.id, -1)} aria-label="Reduce quantity"><Minus size={13} /></button><span>{quantity}</span><button type="button" onClick={() => changeQuantity(medicine.id, 1)} disabled={quantity >= medicine.quantity} aria-label="Add quantity"><Plus size={13} /></button></div><strong className="cart-line-total">{currency(Number(medicine.selling_price) * quantity)}</strong><button className="cart-remove" onClick={() => setCart((items) => items.filter((item) => item.medicine.id !== medicine.id))} aria-label={`Remove ${medicine.name}`}><Trash2 size={14} /></button></div>)}</div>}
          </div>
          <form onSubmit={submitSale} className="checkout-form">
            <div className="checkout-fields"><Field label="Customer"><select value={customerId} onChange={(event) => setCustomerId(event.target.value)}><option value="">Walk-in customer</option>{customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}</option>)}</select></Field><Field label="Payment method"><select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}><option value="cash">Cash</option><option value="card">Card</option><option value="transfer">Transfer</option><option value="other">Other</option></select></Field></div>
            <div className="checkout-fields checkout-adjustments"><Field label="Discount"><div className="input-prefix"><span>$</span><input type="number" min="0" max={subtotal} step="0.01" value={discount} onChange={(event) => setDiscount(event.target.value)} /></div></Field><Field label="Tax rate"><div className="input-suffix"><input type="number" min="0" max="100" step="0.01" value={taxRate} onChange={(event) => setTaxRate(event.target.value)} /><span>%</span></div></Field></div>
            <Field label="Invoice note (optional)"><input maxLength={2000} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Add a note for the receipt" /></Field>
            <div className="checkout-totals"><div><span>Subtotal</span><b>{currency(subtotal)}</b></div><div><span>Discount</span><b className="discount-total">−{currency(discountAmount)}</b></div><div><span>Tax ({Number(taxRate) || 0}%)</span><b>{currency(taxAmount)}</b></div><div className="total-line"><strong>Total due</strong><strong>{currency(total)}</strong></div></div>
            <button type="submit" className="button button-primary complete-sale" disabled={busy || cart.length === 0}><span>{busy ? "Completing sale…" : "Complete sale"}</span><span>{currency(total)} <Check size={16} /></span></button>
            <small className="checkout-assurance"><span className="live-dot" /> Stock updates as soon as the sale is complete</small>
          </form>
        </section>
      </div>

      <section className="panel sales-history-panel"><div className="panel-head"><div><span className="panel-eyebrow">THE PAPER TRAIL</span><h3>Recent invoices</h3></div><PageActions search={invoiceSearch} setSearch={(value) => { setInvoiceSearch(value); setSalesPage(1); }} placeholder="Search invoice or customer..." /></div>
        {historyLoading ? <LoadingState label="Loading invoices..." /> : sales.length ? <TableFrame><thead><tr><th>Invoice</th><th>Date</th><th>Customer</th><th>Payment</th><th>Items</th><th>Total</th><th /></tr></thead><tbody>{sales.map((sale) => <tr key={sale.id}><td><button className="invoice-link" onClick={() => openInvoice(sale.id)}>{sale.invoice_number}</button></td><td>{dateLabel(sale.sold_at)}</td><td>{customers.find((customer) => customer.id === sale.customer_id)?.name ?? "Walk-in"}</td><td><span className="payment-tag">{sale.payment_method}</span></td><td>{sale.items.length}</td><td><strong>{currency(sale.total)}</strong></td><td><button className="history-button" onClick={() => openInvoice(sale.id)}><Printer size={14} /> Invoice</button></td></tr>)}</tbody></TableFrame> : <EmptyState title={invoiceSearch ? "No matching invoices" : "No invoices yet"} message={invoiceSearch ? "Try another invoice number or customer name." : "Completed sales will be saved here and ready to print."} />}
        {!historyLoading && salesTotal > 0 && <Pagination page={salesPage} pageSize={10} total={salesTotal} onPage={setSalesPage} />}
      </section>

      {(invoice || detail) && <InvoiceModal sale={invoice ?? detail!} customerName={customers.find((customer) => customer.id === (invoice ?? detail)?.customer_id)?.name ?? "Walk-in customer"} onClose={() => { setInvoice(null); setDetail(null); }} onPrint={printInvoice} />}
    </div>
  );
}

function InvoiceModal({ sale, customerName, onClose, onPrint }: { sale: Sale; customerName: string; onClose: () => void; onPrint: () => void }) {
  return <Modal title="Sale complete" description="Your inventory is up to date. Here’s the printable invoice." onClose={onClose} size="modal-wide"><div className="invoice-paper">
    <div className="invoice-brand"><span className="brand-mark"><Check size={18} /></span><span><b>goodwell</b><small>PHARMACY</small></span><span className="invoice-paid">PAID</span></div>
    <div className="invoice-meta"><div><small>INVOICE</small><strong>{sale.invoice_number}</strong></div><div><small>DATE</small><strong>{dateLabel(sale.sold_at)}</strong></div><div><small>BILLED TO</small><strong>{customerName}</strong></div><div><small>PAYMENT</small><strong>{sale.payment_method.toUpperCase()}</strong></div></div>
    <div className="invoice-lines"><div className="invoice-line invoice-head"><span>ITEM</span><span>QTY</span><span>PRICE</span><span>AMOUNT</span></div>{sale.items.map((item) => <div className="invoice-line" key={item.id}><span>{item.medicine_name}</span><span>{item.quantity}</span><span>{currency(item.unit_price)}</span><b>{currency(item.line_total)}</b></div>)}</div>
    <div className="invoice-totals"><div><span>Subtotal</span><b>{currency(sale.subtotal)}</b></div><div><span>Discount</span><b>−{currency(sale.discount)}</b></div><div><span>Tax · {sale.tax_rate}%</span><b>{currency(sale.tax_amount)}</b></div><div className="invoice-grand"><strong>Total paid</strong><strong>{currency(sale.total)}</strong></div></div>
    {sale.notes && <div className="invoice-note"><small>NOTE</small>{sale.notes}</div>}
    <div className="invoice-thanks">Thank you for trusting Goodwell Pharmacy with your care.</div>
  </div><div className="invoice-actions"><button className="button button-quiet" onClick={onClose}>Close</button><button className="button button-primary" onClick={onPrint}><Printer size={16} /> Print invoice</button></div></Modal>;
}

function PillGlyph() { return <span className="pill-glyph"><i /><i /></span>; }
