import { useEffect, useMemo, useState } from "react";
import { ArrowDownToLine, FileBarChart2, Printer, RefreshCw, TrendingUp } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import toast from "react-hot-toast";
import { api, errorMessage } from "../api";
import { currency, dateLabel, EmptyState, Field, LoadingState, TableFrame } from "../components";
import type { Report } from "../types";

function isoDate(date: Date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

export default function ReportsPage() {
  const today = new Date();
  const [startDate, setStartDate] = useState(isoDate(new Date(today.getFullYear(), today.getMonth(), 1)));
  const [endDate, setEndDate] = useState(isoDate(today));
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api.get<Report>(`/reports/summary?start_date=${startDate}&end_date=${endDate}`)
      .then(({ data }) => { if (active) setReport(data); })
      .catch((error: unknown) => toast.error(errorMessage(error)))
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [startDate, endDate]);

  const dailyRows = useMemo(() => {
    const values = new Map<string, { date: string; sales: number; purchases: number }>();
    for (const row of report?.sales_by_day ?? []) values.set(row.date, { date: row.date, sales: row.total, purchases: 0 });
    for (const row of report?.purchases_by_day ?? []) {
      const current = values.get(row.date) ?? { date: row.date, sales: 0, purchases: 0 };
      current.purchases = row.total;
      values.set(row.date, current);
    }
    return [...values.values()].sort((a, b) => a.date.localeCompare(b.date));
  }, [report]);

  function exportReport() {
    if (!report) return;
    const rows = [
      ["PharmacyFlow financial activity report", ""],
      ["Date range", `${report.start_date} to ${report.end_date}`],
      ["", ""],
      ["Date", "Sales revenue", "Purchases"],
      ...dailyRows.map((row) => [row.date, row.sales.toFixed(2), row.purchases.toFixed(2)]),
      ["", ""],
      ["Total sales", report.sales_total.toFixed(2)],
      ["Total purchases", report.purchases_total.toFixed(2)],
      ["Sales less purchases (not profit)", report.sales_less_purchases.toFixed(2)],
    ];
    const quote = (value: string) => `"${value.replace(/"/g, '""')}"`;
    const file = new Blob([rows.map((row) => row.map(quote).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = `pharmacy-report-${startDate}-to-${endDate}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
    toast.success("Report downloaded");
  }

  return <div className="content-stack">
    <section className="report-hero"><div><span className="panel-eyebrow">THE BIGGER PICTURE</span><h2>Numbers with<br /><span>a little meaning.</span></h2><p>A useful look at what came in, what went out, and how the work adds up.</p></div><div className="report-hero-mark"><FileBarChart2 size={54} strokeWidth={1.2} /><i /><i /><i /></div></section>
    <section className="panel report-filter-panel"><div className="report-filter-copy"><span className="filter-calendar"><TrendingUp size={18} /></span><span><strong>Choose a date range</strong><small>Sales and purchase records are matched by transaction date.</small></span></div><div className="report-date-fields"><Field label="From"><input type="date" value={startDate} max={endDate} onChange={(event) => setStartDate(event.target.value)} /></Field><span className="date-range-dash">to</span><Field label="Through"><input type="date" value={endDate} min={startDate} onChange={(event) => setEndDate(event.target.value)} /></Field></div><button className="icon-button report-refresh" onClick={() => { const current = new Date(); setEndDate(isoDate(current)); setStartDate(isoDate(new Date(current.getFullYear(), current.getMonth(), 1))); }} aria-label="Reset to this month"><RefreshCw size={16} /></button></section>
    {loading ? <LoadingState label="Bringing the numbers together..." /> : report && <>
      <section className="report-metrics">
        <article className="report-metric report-sales"><span><TrendingUp size={17} /> SALES REVENUE</span><strong>{currency(report.sales_total)}</strong><small>{report.sales_count} completed invoices</small></article>
        <article className="report-metric report-purchases"><span><ArrowDownToLine size={17} /> PURCHASES</span><strong>{currency(report.purchases_total)}</strong><small>{report.purchase_count} supplier orders</small></article>
        <article className="report-metric report-net"><span><FileBarChart2 size={17} /> SALES LESS PURCHASES</span><strong>{currency(report.sales_less_purchases)}</strong><small>Cash-flow comparison, not profit</small></article>
      </section>
      <section className="panel report-chart-panel"><div className="panel-head"><div><span className="panel-eyebrow">PER-DAY COMPARISON</span><h3>Revenue and purchasing</h3></div><div className="report-actions"><button className="button button-quiet button-small" onClick={() => window.print()}><Printer size={15} /> Print</button><button className="button button-quiet button-small" onClick={exportReport}><ArrowDownToLine size={15} /> Export CSV</button></div></div>
        {dailyRows.length ? <div className="report-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={dailyRows} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}><CartesianGrid vertical={false} stroke="#edf1f5" strokeDasharray="4 5" /><XAxis dataKey="date" tickFormatter={(value: string) => new Date(`${value}T12:00:00`).toLocaleDateString("en", { month: "short", day: "numeric" })} axisLine={false} tickLine={false} tick={{ fill: "#98a3b4", fontSize: 11 }} dy={9} /><YAxis axisLine={false} tickLine={false} tick={{ fill: "#98a3b4", fontSize: 11 }} tickFormatter={(value: number) => value === 0 ? "$0" : `$${value}`} /><Tooltip formatter={(value: number, name: string) => [currency(value), name === "sales" ? "Sales" : "Purchases"]} labelFormatter={(value: string) => dateLabel(value)} contentStyle={{ border: "1px solid #edf1f5", borderRadius: 12, boxShadow: "0 12px 30px #18283a12", fontFamily: "DM Sans" }} /><Legend formatter={(value) => value === "sales" ? "Sales" : "Purchases"} /><Bar dataKey="sales" name="sales" fill="#22b990" radius={[5, 5, 0, 0]} maxBarSize={24} /><Bar dataKey="purchases" name="purchases" fill="#7782e7" radius={[5, 5, 0, 0]} maxBarSize={24} /></BarChart></ResponsiveContainer></div> : <EmptyState title="A fresh start" message="Sales and purchase totals will appear after you record your first transaction." />}
      </section>
      <section className="panel report-table-panel"><div className="panel-head"><div><span className="panel-eyebrow">DAY BY DAY</span><h3>Activity breakdown</h3></div><span className="range-chip">{dateLabel(report.start_date)} – {dateLabel(report.end_date)}</span></div>
        {dailyRows.length ? <TableFrame><thead><tr><th>Date</th><th>Sales</th><th>Purchases</th><th>Sales less purchases</th></tr></thead><tbody>{dailyRows.map((row) => <tr key={row.date}><td>{dateLabel(row.date)}</td><td className="report-positive">{currency(row.sales)}</td><td>{currency(row.purchases)}</td><td><strong>{currency(row.sales - row.purchases)}</strong></td></tr>)}</tbody></TableFrame> : <div className="report-empty-row">There is no transaction activity in this date range.</div>}
      </section>
      <div className="report-footnote"><span><FileBarChart2 size={14} /> Reports include only completed transactions.</span><span>Inventory balances are available in the Inventory report.</span></div>
    </>}
  </div>;
}
