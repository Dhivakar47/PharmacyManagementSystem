import { useEffect, useState } from "react";
import { ArrowDownRight, ArrowRight, ArrowUpRight, Boxes, ChartNoAxesCombined, Clock3, PackageCheck, Pill, ShieldAlert, Sparkles, Truck, Users } from "lucide-react";
import { Link } from "react-router-dom";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import toast from "react-hot-toast";
import { api, errorMessage } from "../api";
import { currency, dateLabel, LoadingState, StatusBadge } from "../components";
import type { Dashboard } from "../types";

export default function DashboardPage() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get<Dashboard>("/dashboard")
      .then(({ data: result }) => setData(result))
      .catch((error: unknown) => toast.error(errorMessage(error)))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState label="Gathering your pharmacy snapshot..." />;
  if (!data) return <div className="notice-card">Your dashboard could not be loaded. Refresh to try again.</div>;
  const stats = [
    { label: "Medicine catalog", value: data.total_medicines.toLocaleString(), meta: "Active products", icon: Pill, tone: "mint", link: "/medicines" },
    { label: "Units on hand", value: data.available_stock.toLocaleString(), meta: "Across all batches", icon: Boxes, tone: "blue", link: "/inventory" },
    { label: "Low stock", value: data.low_stock_alerts.toLocaleString(), meta: "Needs a top-up", icon: ShieldAlert, tone: "amber", link: "/inventory?stock_status=low" },
    { label: "Past expiry", value: data.expired_medicines.toLocaleString(), meta: "Remove from shelves", icon: Clock3, tone: "rose", link: "/inventory?stock_status=expired" },
    { label: "Suppliers", value: data.total_suppliers.toLocaleString(), meta: "Trusted partners", icon: Truck, tone: "violet", link: "/suppliers" },
    { label: "Customers", value: data.total_customers.toLocaleString(), meta: "People we care for", icon: Users, tone: "teal", link: "/customers" },
  ];
  return (
    <div className="dashboard-stack">
      <section className="hero-strip">
        <div className="hero-copy"><div className="hero-label"><Sparkles size={14} /> YOUR DAILY PULSE</div><h2>Small details.<br /><span>Better care.</span></h2><p>Every well-stocked shelf is one less thing to worry about.</p><Link to="/sales" className="hero-link">Start a new sale <ArrowRight size={15} /></Link></div>
        <div className="hero-art" aria-hidden="true"><div className="hero-orbit orbit-a" /><div className="hero-orbit orbit-b" /><div className="hero-capsule"><div /><div /></div><div className="hero-spark spark-a">✦</div><div className="hero-spark spark-b">✳</div><div className="hero-mini-card"><span className="hero-mini-icon"><PackageCheck size={17} /></span><span><b>All in rhythm</b><small>Your store, in sync</small></span><i /></div><div className="hero-blur" /></div>
        <div className="hero-footnote"><span>GOODWELL PHARMACY</span><span>✦ &nbsp;Everyday care, done well.</span></div>
      </section>

      <section className="metric-row">
        <article className="metric-card revenue-card"><div className="metric-head"><span>Today’s sales</span><span className="metric-icon metric-icon-green"><ChartNoAxesCombined size={17} /></span></div><strong>{currency(data.sales_today)}</strong><div className="metric-foot"><span className="trend-positive"><ArrowUpRight size={14} /> Today</span><span>Sales revenue</span></div></article>
        <article className="metric-card month-card"><div className="metric-head"><span>Monthly revenue</span><span className="metric-icon metric-icon-blue"><ChartNoAxesCombined size={17} /></span></div><strong>{currency(data.monthly_revenue)}</strong><div className="metric-foot"><span className="trend-positive"><ArrowUpRight size={14} /> This month</span><span>Revenue to date</span></div></article>
        <article className="metric-card inventory-card"><div className="metric-head"><span>On-hand value</span><span className="metric-icon metric-icon-violet"><Boxes size={17} /></span></div><strong>{currency(data.stock_value)}</strong><div className="metric-foot"><span className="trend-neutral">Cost basis</span><span>{data.available_stock.toLocaleString()} units</span></div><small className="inventory-sub">{data.total_medicines} products in your catalog</small></article>
      </section>

      <section className="stat-grid">
        {stats.map(({ label, value, meta, icon: Icon, tone, link }, index) => (
          <Link to={link} className={`stat-card stat-${tone}`} key={label} style={{ animationDelay: `${index * 55}ms` }}>
            <div className="stat-top"><span className="stat-icon"><Icon size={18} /></span><span className="stat-arrow"><ArrowUpRight size={16} /></span></div>
            <strong>{value}</strong><span className="stat-label">{label}</span><small>{meta}</small>
          </Link>
        ))}
      </section>

      <section className="dashboard-grid">
        <article className="panel chart-panel">
          <div className="panel-head"><div><span className="panel-eyebrow">MONEY IN MOTION</span><h3>Sales at a glance</h3></div><span className="range-chip"><span /> Last 7 days</span></div>
          <div className="chart-legend"><span><i className="legend-green" /> Sales revenue</span><span className="chart-total">{currency(data.sales_chart.reduce((sum, day) => sum + day.revenue, 0))}</span></div>
          <div className="sales-chart">{data.sales_chart.some((day) => day.revenue > 0) ? <ResponsiveContainer width="100%" height="100%"><LineChart data={data.sales_chart} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}><defs><linearGradient id="salesStroke" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stopColor="#15b889" /><stop offset="100%" stopColor="#6675e9" /></linearGradient></defs><CartesianGrid vertical={false} stroke="#edf1f5" strokeDasharray="4 5" /><XAxis dataKey="date" tickFormatter={(value: string) => new Date(`${value}T12:00:00`).toLocaleDateString("en", { weekday: "short" })} axisLine={false} tickLine={false} tick={{ fill: "#98a3b4", fontSize: 11 }} dy={10} /><YAxis axisLine={false} tickLine={false} tick={{ fill: "#98a3b4", fontSize: 11 }} tickFormatter={(value: number) => value === 0 ? "$0" : `$${value}`} /><Tooltip formatter={(value: number) => [currency(value), "Sales"]} labelFormatter={(value: string) => dateLabel(value)} contentStyle={{ border: "1px solid #edf1f5", borderRadius: 12, boxShadow: "0 12px 30px #18283a12", fontFamily: "DM Sans" }} /><Line type="monotone" dataKey="revenue" stroke="url(#salesStroke)" strokeWidth={3} dot={{ r: 3, fill: "#fff", stroke: "#20b889", strokeWidth: 2 }} activeDot={{ r: 5, fill: "#20b889", stroke: "#fff", strokeWidth: 3 }} /></LineChart></ResponsiveContainer> : <div className="chart-empty"><span>↗</span><strong>Your sales story starts here</strong><small>Complete your first sale to see daily revenue.</small></div>}</div>
        </article>
        <article className="panel transaction-panel">
          <div className="panel-head"><div><span className="panel-eyebrow">FRESH OFF THE SHELF</span><h3>Recent activity</h3></div><Link className="panel-link" to="/sales">See all <ArrowRight size={14} /></Link></div>
          {data.recent_transactions.length ? <div className="transaction-list">{data.recent_transactions.slice(0, 5).map((transaction) => <div className="transaction-row" key={transaction.id}><span className={`transaction-icon transaction-${transaction.type}`}>{transaction.type === "sale" ? <ArrowUpRight size={16} /> : <ArrowDownRight size={16} />}</span><span className="transaction-main"><strong>{transaction.party}</strong><small>{transaction.reference} · {dateLabel(transaction.date)}</small></span><span className={`transaction-amount ${transaction.type === "sale" ? "amount-in" : "amount-out"}`}>{transaction.type === "sale" ? "+" : "−"}{currency(transaction.amount)}</span></div>)}</div> : <div className="panel-empty"><span className="empty-illustration"><Pill size={22} /></span><strong>Your first transaction is waiting</strong><span>Sales and purchases will show up here.</span><Link to="/sales" className="text-button">Create a sale <ArrowRight size={14} /></Link></div>}
        </article>
      </section>

      <section className="dashboard-grid dashboard-grid-lower">
        <article className="panel attention-panel">
          <div className="panel-head"><div><span className="panel-eyebrow">A LITTLE HEADS-UP</span><h3>Needs your attention</h3></div><Link className="panel-link" to="/inventory">Open inventory <ArrowRight size={14} /></Link></div>
          {data.low_stock_items.length ? <div className="attention-list">{data.low_stock_items.map((item) => <div className="attention-row" key={item.id}><span className="medicine-bubble"><Pill size={17} /></span><span className="attention-name"><strong>{item.name}</strong><small>{item.category}</small></span><span className="stock-mini"><b>{item.quantity}</b><small>left</small></span><StatusBadge status="low" /></div>)}</div> : <div className="clear-state"><span>✓</span><div><strong>All shelves looking good</strong><small>Low-stock alerts will appear here.</small></div></div>}
        </article>
        <article className="panel expiry-panel">
          <div className="panel-head"><div><span className="panel-eyebrow">COMING UP NEXT</span><h3>Expiry watch</h3></div><span className="soft-chip"><Clock3 size={13} /> 45 days</span></div>
          {data.expiring_soon.length ? <div className="expiry-list">{data.expiring_soon.map((item) => <div className="expiry-row" key={item.id}><span className="expiry-date"><strong>{new Date(`${item.expiry_date}T12:00:00`).getDate()}</strong><small>{new Date(`${item.expiry_date}T12:00:00`).toLocaleDateString("en", { month: "short" })}</small></span><span className="expiry-name"><strong>{item.name}</strong><small>{item.quantity} units on hand</small></span><span className="expiry-arrow"><ArrowRight size={15} /></span></div>)}</div> : <div className="clear-state"><span>✓</span><div><strong>No upcoming expiries</strong><small>Nothing due in the next 45 days.</small></div></div>}
        </article>
      </section>
    </div>
  );
}
