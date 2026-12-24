import { lazy, Suspense, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, Navigate, Outlet, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { Activity, AlertTriangle, ArrowRight, Bell, Boxes, ChartNoAxesCombined, ChevronDown, ChevronLeft, ChevronRight, Clock3, CreditCard, HeartPulse, LayoutDashboard, LogOut, Menu, PackageCheck, Pill, Settings2, ShieldCheck, ShoppingBag, Truck, Users } from "lucide-react";
import toast from "react-hot-toast";
import { useAuth } from "./auth";
import { api, errorMessage } from "./api";
import type { Dashboard } from "./types";
const DashboardPage = lazy(() => import("./pages/Dashboard"));
const DataPage = lazy(() => import("./pages/Records"));
const InventoryPage = lazy(() => import("./pages/Inventory"));
const PurchasesPage = lazy(() => import("./pages/Purchases"));
const ReportsPage = lazy(() => import("./pages/Reports"));
const SalesPage = lazy(() => import("./pages/Sales"));
const TeamPage = lazy(() => import("./pages/Team"));

type NavEntry = { to: string; label: string; icon: typeof LayoutDashboard; admin?: boolean };
const navMain: NavEntry[] = [
  { to: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { to: "/medicines", label: "Medicines", icon: Pill },
  { to: "/inventory", label: "Inventory", icon: Boxes },
];
const navOperations: NavEntry[] = [
  { to: "/sales", label: "Sales & invoices", icon: CreditCard },
  { to: "/purchases", label: "Purchases", icon: ShoppingBag },
  { to: "/suppliers", label: "Suppliers", icon: Truck },
  { to: "/customers", label: "Customers", icon: Users },
];
const navInsights: NavEntry[] = [
  { to: "/reports", label: "Reports", icon: ChartNoAxesCombined },
  { to: "/team", label: "Team access", icon: ShieldCheck, admin: true },
];

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="loading-screen"><span className="spinner" />Preparing your workspace</div>;
  return user ? children : <Navigate to="/login" replace />;
}

function AuthScreen({ register = false }: { register?: boolean }) {
  const { login, register: createAccount } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", password: "" });

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      if (register) await createAccount(form.name, form.email, form.password);
      else await login(form.email, form.password);
      toast.success(register ? "Your staff account is ready" : "Welcome back");
      navigate("/dashboard", { replace: true });
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-decoration decor-one" /><div className="auth-decoration decor-two" />
      <section className="auth-story">
        <Link to="/login" className="brand brand-light"><span className="brand-mark"><HeartPulse size={23} /></span><span>pharmacy<span className="brand-accent">flow</span></span></Link>
        <div className="auth-story-copy">
          <div className="eyebrow eyebrow-light"><span className="pulse-dot" /> A calmer way to care</div>
          <h1>Better care<br />starts <span>behind the counter.</span></h1>
          <p>One clear view of your inventory, customers, and every moment that matters.</p>
        </div>
        <div className="auth-story-foot"><span>✦ &nbsp;Built for the people who keep us well.</span><span>01 — 04</span></div>
      </section>
      <section className="auth-form-side">
        <div className="auth-form-wrap">
          <div className="auth-mobile-brand"><span className="brand-mark"><HeartPulse size={22} /></span><strong>pharmacy<span>flow</span></strong></div>
          <div className="auth-kicker"><span className="auth-kicker-icon"><Activity size={17} /></span> Pharmacy operations, in rhythm</div>
          <h2>{register ? "Join your pharmacy" : "Welcome back"}</h2>
          <p className="auth-subtitle">{register ? "Create your staff account to get started." : "Sign in to pick up right where you left off."}</p>
          <form onSubmit={submit} className="auth-form">
            {register && <label>Full name<input required minLength={2} maxLength={120} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Jamie Parker" autoComplete="name" /></label>}
            <label>Email address<input required type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} placeholder="you@pharmacy.com" autoComplete="email" /></label>
            <label>Password<input required minLength={register ? 10 : 1} type="password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} placeholder={register ? "At least 10 characters" : "Enter your password"} autoComplete={register ? "new-password" : "current-password"} /></label>
            {register && <div className="auth-note"><ShieldCheck size={16} /> New registrations receive Staff access. Administrators are provisioned by your owner.</div>}
            <button className="button button-primary auth-submit" disabled={busy}>{busy ? "One moment…" : register ? "Create staff account" : "Sign in to workspace"} <ArrowRight size={17} /></button>
          </form>
          <div className="auth-switch">{register ? "Already have an account?" : "New to PharmacyFlow?"} <Link to={register ? "/login" : "/register"}>{register ? "Sign in" : "Create staff account"}</Link></div>
          <div className="auth-safe"><span><ShieldCheck size={15} /> Protected session</span><span>PharmacyFlow · {new Date().getFullYear()}</span></div>
        </div>
      </section>
    </main>
  );
}

function Sidebar({ mobileOpen, closeMobile }: { mobileOpen: boolean; closeMobile: () => void }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const sections = [
    { title: "Workspace", items: navMain },
    { title: "Operations", items: navOperations },
    { title: "Insights & team", items: navInsights },
  ];
  return (
    <>
      {mobileOpen && <button className="sidebar-backdrop" onClick={closeMobile} aria-label="Close navigation" />}
      <aside className={`sidebar ${collapsed ? "sidebar-collapsed" : ""} ${mobileOpen ? "sidebar-mobile-open" : ""}`}>
        <div className="sidebar-top">
          <Link to="/dashboard" className="brand" onClick={closeMobile}><span className="brand-mark"><HeartPulse size={22} /></span>{!collapsed && <span>pharmacy<span className="brand-accent">flow</span></span>}</Link>
          <button className="collapse-button" onClick={() => setCollapsed(!collapsed)} aria-label="Collapse navigation">{collapsed ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}</button>
        </div>
        <div className="workspace-pill"><span className="workspace-avatar">+</span>{!collapsed && <><span className="workspace-name">Goodwell Pharmacy</span><ChevronDown size={14} /></>}</div>
        <nav className="side-nav">
          {sections.map((section) => (
            <div className="nav-section" key={section.title}>
              {!collapsed && <div className="nav-section-label">{section.title}</div>}
              {section.items.filter((item) => !item.admin || user?.role === "admin").map(({ to, label, icon: Icon }) => (
                <Link key={to} to={to} onClick={closeMobile} className={`nav-link ${location.pathname === to ? "nav-link-active" : ""}`} title={collapsed ? label : undefined}>
                  <Icon size={18} strokeWidth={1.8} /><span>{label}</span>
                </Link>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom">
          {!collapsed && <div className="sidebar-tip"><div className="tip-icon"><PackageCheck size={18} /></div><strong>Everything in its place</strong><span>Healthy stock means better care.</span><Link to="/inventory">View inventory <ArrowRight size={13} /></Link></div>}
          <button className="nav-link logout-link" onClick={() => { logout(); navigate("/login"); }} title={collapsed ? "Sign out" : undefined}><LogOut size={18} /><span>Sign out</span></button>
          {!collapsed && <div className="sidebar-user"><span className="avatar">{user?.full_name.split(" ").map((part) => part[0]).slice(0, 2).join("")}</span><span className="user-text"><strong>{user?.full_name}</strong><small>{user?.role === "admin" ? "Administrator" : "Pharmacy staff"}</small></span><Settings2 size={16} /></div>}
        </div>
      </aside>
    </>
  );
}

function AppLayout() {
  const { user } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [alerts, setAlerts] = useState<Pick<Dashboard, "low_stock_alerts" | "expired_medicines"> | null>(null);
  const path = useLocation().pathname;
  useEffect(() => {
    let active = true;
    api.get<Dashboard>("/dashboard")
      .then(({ data }) => { if (active) setAlerts(data); })
      .catch((error: unknown) => toast.error(errorMessage(error)));
    return () => { active = false; };
  }, [user?.id]);
  const titles: Record<string, [string, string]> = {
    "/dashboard": ["Overview", "A little clarity for a big day."],
    "/medicines": ["Medicine library", "Keep every treatment ready when it matters."],
    "/inventory": ["Inventory watch", "Know what’s here, what’s low, and what’s next."],
    "/sales": ["Sales & invoices", "A smooth checkout, from basket to receipt."],
    "/purchases": ["Purchase orders", "Bring the right stock in, with every detail recorded."],
    "/suppliers": ["Suppliers", "Your trusted partners, all in one place."],
    "/customers": ["Customers", "Remember the people behind every visit."],
    "/reports": ["Reports & insights", "A clear picture of how your pharmacy is doing."],
    "/team": ["Team access", "People, permissions, and a little peace of mind."],
  };
  const [title, subtitle] = titles[path] ?? ["Workspace", "PharmacyFlow"];
  return (
    <div className="app-shell">
      <Sidebar mobileOpen={mobileOpen} closeMobile={() => setMobileOpen(false)} />
      <main className="main-shell">
        <header className="topbar">
          <button className="mobile-menu" onClick={() => setMobileOpen(true)} aria-label="Open navigation"><Menu size={21} /></button>
          <div className="breadcrumb"><span>Workspace</span><ChevronRight size={14} /><strong>{title}</strong></div>
          <div className="topbar-actions">
            <div className="topbar-date"><span className="topbar-date-dot" /> Open today <span>·</span> {new Intl.DateTimeFormat("en", { weekday: "short", month: "short", day: "numeric" }).format(new Date())}</div>
            <div className="notification-wrap">
              <button className="icon-button notification-button" aria-label="Inventory alerts" aria-expanded={notificationsOpen} onClick={() => setNotificationsOpen(!notificationsOpen)}><Bell size={18} />{alerts && (alerts.low_stock_alerts + alerts.expired_medicines > 0) && <i />}</button>
              {notificationsOpen && <div className="notification-popover">
                <div className="notification-popover-head"><strong>Stock alerts</strong><span>{(alerts?.low_stock_alerts ?? 0) + (alerts?.expired_medicines ?? 0)} to review</span></div>
                <Link to="/inventory?stock_status=low" onClick={() => setNotificationsOpen(false)}><span className="notification-icon notification-low"><AlertTriangle size={15} /></span><span><strong>Low stock</strong><small>{alerts?.low_stock_alerts ?? "—"} products at reorder level</small></span><ArrowRight size={14} /></Link>
                <Link to="/inventory?stock_status=expired" onClick={() => setNotificationsOpen(false)}><span className="notification-icon notification-expired"><Clock3 size={15} /></span><span><strong>Past expiry</strong><small>{alerts?.expired_medicines ?? "—"} products to review</small></span><ArrowRight size={14} /></Link>
                <Link to="/inventory" onClick={() => setNotificationsOpen(false)} className="notification-all">Open inventory <ArrowRight size={13} /></Link>
              </div>}
            </div>
            <div className="topbar-profile"><span className="avatar avatar-small">{user?.full_name.split(" ").map((part) => part[0]).slice(0, 2).join("")}</span><ChevronDown size={14} /></div>
          </div>
        </header>
        <div className="page-scroll"><div className="page-content"><div className="page-title-row"><div><div className="eyebrow"><span className="eyebrow-line" /> GOOD DAY, {user?.full_name.split(" ")[0]?.toUpperCase()}</div><h1>{title}</h1><p>{subtitle}</p></div>{path === "/dashboard" && <div className="title-badge"><span className="badge-orbit"><HeartPulse size={17} /></span><div><strong>Care, in control</strong><small>Your pharmacy at a glance</small></div></div>}</div><Outlet /></div>
          <footer className="app-footer"><span>PharmacyFlow <span className="footer-dot">·</span> Made for better days behind the counter</span><span><Activity size={13} /> All systems operational</span></footer>
        </div>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <Suspense fallback={<div className="loading-screen"><span className="spinner" />Loading your workspace</div>}><Routes>
      <Route path="/login" element={<AuthGate><AuthScreen /></AuthGate>} />
      <Route path="/register" element={<AuthGate><AuthScreen register /></AuthGate>} />
      <Route path="/" element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="medicines" element={<DataPage type="medicines" />} />
        <Route path="inventory" element={<InventoryPage />} />
        <Route path="suppliers" element={<DataPage type="suppliers" />} />
        <Route path="customers" element={<DataPage type="customers" />} />
        <Route path="purchases" element={<PurchasesPage />} />
        <Route path="sales" element={<SalesPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="team" element={<TeamPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes></Suspense>
  );
}

function AuthGate({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="loading-screen"><span className="spinner" />Preparing your workspace</div>;
  return user ? <Navigate to="/dashboard" replace /> : children;
}
