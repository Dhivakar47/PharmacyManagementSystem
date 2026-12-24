export type User = {
  id: number;
  full_name: string;
  email: string;
  role: "admin" | "staff";
  is_active: boolean;
  created_at: string;
};

export type Medicine = {
  id: number;
  name: string;
  category: string;
  manufacturer: string;
  batch_number: string;
  barcode: string | null;
  supplier_id: number | null;
  purchase_price: string;
  selling_price: string;
  quantity: number;
  reorder_level: number;
  expiry_date: string;
  stock_status?: "low" | "healthy" | "expired";
  stock_value?: number;
};

export type Supplier = {
  id: number;
  name: string;
  contact_person: string | null;
  phone: string;
  email: string | null;
  address: string | null;
};

export type Customer = {
  id: number;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
};

export type PageResult<T> = {
  items: T[];
  total: number;
  page: number;
  page_size: number;
};

export type Dashboard = {
  total_medicines: number;
  available_stock: number;
  stock_value: number;
  low_stock_alerts: number;
  expired_medicines: number;
  total_suppliers: number;
  total_customers: number;
  sales_today: number;
  monthly_revenue: number;
  sales_chart: { date: string; revenue: number }[];
  recent_transactions: { id: string; type: "sale" | "purchase"; reference: string; party: string; amount: number; date: string }[];
  low_stock_items: { id: number; name: string; quantity: number; reorder_level: number; category: string }[];
  expiring_soon: { id: number; name: string; expiry_date: string; quantity: number }[];
};

export type SaleLine = {
  id: number;
  medicine_id: number;
  medicine_name: string;
  quantity: number;
  unit_price: string;
  line_total: string;
};

export type Sale = {
  id: number;
  invoice_number: string;
  customer_id: number | null;
  user_id: number;
  sold_at: string;
  subtotal: string;
  discount: string;
  tax_rate: string;
  tax_amount: string;
  total: string;
  payment_method: string;
  notes: string | null;
  items: SaleLine[];
};

export type Purchase = {
  id: number;
  invoice_number: string;
  supplier_id: number;
  user_id: number;
  purchased_at: string;
  subtotal: string;
  notes: string | null;
  items: { id: number; medicine_id: number; medicine_name: string; quantity: number; unit_price: string; line_total: string }[];
};

export type Report = {
  start_date: string;
  end_date: string;
  sales_total: number;
  purchases_total: number;
  sales_less_purchases: number;
  sales_count: number;
  purchase_count: number;
  sales_by_day: { date: string; total: number }[];
  purchases_by_day: { date: string; total: number }[];
};
