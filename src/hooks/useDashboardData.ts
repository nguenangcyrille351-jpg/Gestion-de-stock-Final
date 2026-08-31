import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';

export interface DashboardStats {
  totalProducts: number;
  stockValue: number;
  todaySales: number;
  todayRevenue: number;
  yesterdayRevenue: number;
  totalProfit: number;
  totalPurchases: number;
  outOfStockCount: number;
  lowStockCount: number;
  activeRepairsCount: number;
  repairsRevenue: number;
  totalCustomers: number;
  unreadNotifications: number;
}

export interface SalesChartData {
  date: string;
  label: string;
  revenue: number;
  profit: number;
}

export interface CategoryChartData {
  name: string;
  value: number;
  count: number;
}

export interface RecentActivity {
  id: string;
  type: 'sale' | 'repair' | 'stock' | 'product';
  description: string;
  amount?: number;
  created_at: string;
}

export interface LowStockProduct {
  id: string;
  name: string;
  reference: string;
  quantity: number;
  min_threshold: number;
}

export interface ActiveRepair {
  id: string;
  device: string;
  model: string;
  status: string;
  customer_name: string;
  created_at: string;
}

export interface RecentNotification {
  id: string;
  type: string;
  title: string;
  message: string;
  read: boolean;
  created_at: string;
  link: string | null;
}

export function useDashboardData() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [salesChart, setSalesChart] = useState<SalesChartData[]>([]);
  const [categoryChart, setCategoryChart] = useState<CategoryChartData[]>([]);
  const [recentActivity, setRecentActivity] = useState<RecentActivity[]>([]);
  const [lowStockProducts, setLowStockProducts] = useState<LowStockProduct[]>([]);
  const [activeRepairs, setActiveRepairs] = useState<ActiveRepair[]>([]);
  const [recentNotifications, setRecentNotifications] = useState<RecentNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [
        productsRes,
        todaySalesRes,
        yesterdaySalesRes,
        allSalesRes,
        repairsRes,
        customersRes,
        stockMovementsRes,
        notificationsRes,
      ] = await Promise.all([
        supabase.from('products').select('id, name, reference, purchase_price, sale_price, quantity, min_threshold'),
        supabase.from('sales').select('total, subtotal, discount, tax_amount, created_at').gte('created_at', getTodayStart()),
        supabase.from('sales').select('total').gte('created_at', getYesterdayStart()).lt('created_at', getTodayStart()),
        supabase.from('sales').select('id, invoice_number, total, subtotal, created_at, sale_items(product_id, quantity, unit_price)').order('created_at', { ascending: true }),
        supabase.from('repairs').select('id, device, model, status, customer_id, cost, created_at, customers(name)'),
        supabase.from('customers').select('id', { count: 'exact', head: true }),
        supabase.from('stock_movements').select('id, product_id, movement_type, quantity, reason, reference_type, created_at, products(name)').order('created_at', { ascending: false }).limit(10),
        supabase.from('notifications').select('id, type, title, message, read, created_at, link').order('created_at', { ascending: false }).limit(5),
      ]);

      if (productsRes.error) throw productsRes.error;
      if (todaySalesRes.error) throw todaySalesRes.error;
      if (yesterdaySalesRes.error) throw yesterdaySalesRes.error;
      if (allSalesRes.error) throw allSalesRes.error;
      if (repairsRes.error) throw repairsRes.error;

      const products = productsRes.data || [];
      const todaySales = todaySalesRes.data || [];
      const yesterdaySales = yesterdaySalesRes.data || [];
      const allSales = allSalesRes.data || [];
      const repairs = repairsRes.data || [];
      const notifications = notificationsRes.data || [];

      // Calculate stats
      const stockValue = products.reduce((sum, p) => sum + (Number(p.purchase_price) * p.quantity), 0);
      const outOfStock = products.filter((p) => p.quantity === 0);
      const lowStock = products.filter((p) => p.quantity > 0 && p.quantity <= p.min_threshold);
      const activeRepairs = repairs.filter((r) => ['received', 'diagnostic', 'repairing'].includes(r.status));

      // Total profit: sum of (sale_price - purchase_price) * quantity for each sale item
      let totalProfit = 0;
      const productMap = new Map(products.map((p) => [p.id, p]));
      for (const sale of allSales) {
        const items = (sale as Record<string, unknown>).sale_items as Array<{ product_id: string; quantity: number; unit_price: number }> | undefined;
        if (items) {
          for (const item of items) {
            const product = productMap.get(item.product_id);
            if (product) {
              totalProfit += (Number(item.unit_price) - Number(product.purchase_price)) * item.quantity;
            }
          }
        }
      }

      // Total purchases (sum of purchase_price * quantity for all products)
      const totalPurchases = products.reduce((sum, p) => sum + (Number(p.purchase_price) * p.quantity), 0);

      // Today's revenue
      const todayRevenue = todaySales.reduce((sum, s) => sum + Number(s.total), 0);
      const yesterdayRevenue = yesterdaySales.reduce((sum, s) => sum + Number(s.total), 0);

      // Repairs revenue (all active repairs)
      const repairsRevenue = activeRepairs.reduce((sum, r) => sum + (Number(r.cost) || 0), 0);

      // Unread notifications count
      const unreadNotifications = notifications.filter((n) => !n.read).length;

      setStats({
        totalProducts: products.length,
        stockValue,
        todaySales: todaySales.length,
        todayRevenue,
        yesterdayRevenue,
        totalProfit,
        totalPurchases,
        outOfStockCount: outOfStock.length,
        lowStockCount: lowStock.length,
        activeRepairsCount: activeRepairs.length,
        repairsRevenue,
        totalCustomers: customersRes.count || 0,
        unreadNotifications,
      });

      // Sales chart data (last 7 days)
      const chartData = buildSalesChartData(allSales);
      setSalesChart(chartData);

      // Category distribution
      const catData = await buildCategoryChartData();
      setCategoryChart(catData);

      // Recent activity
      const activity = buildRecentActivity(allSales, repairs, stockMovementsRes.data || []);
      setRecentActivity(activity);

      // Low stock products
      setLowStockProducts(
        [...outOfStock, ...lowStock].map((p) => ({
          id: p.id,
          name: p.name,
          reference: (p as Record<string, unknown>).reference as string,
          quantity: p.quantity,
          min_threshold: p.min_threshold,
        }))
      );

      // Active repairs
      setActiveRepairs(
        activeRepairs.map((r) => ({
          id: r.id,
          device: r.device,
          model: r.model || '',
          status: r.status,
          customer_name: ((r as Record<string, unknown>).customers as { name: string } | null)?.name || '—',
          created_at: r.created_at,
        }))
      );

      // Recent notifications
      setRecentNotifications(
        notifications.map((n) => ({
          id: n.id,
          type: n.type,
          title: n.title,
          message: n.message,
          read: n.read,
          created_at: n.created_at,
          link: n.link,
        }))
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur lors du chargement des données';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  return {
    stats,
    salesChart,
    categoryChart,
    recentActivity,
    lowStockProducts,
    activeRepairs,
    recentNotifications,
    loading,
    error,
    refetch: fetchAll,
  };
}

function getTodayStart(): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

function getYesterdayStart(): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - 1);
  return d.toISOString();
}

function buildSalesChartData(
  sales: Array<Record<string, unknown>>
): SalesChartData[] {
  const days: SalesChartData[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - i);
    days.push({
      date: d.toISOString().slice(0, 10),
      label: d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' }),
      revenue: 0,
      profit: 0,
    });
  }

  for (const sale of sales) {
    const saleDate = new Date(sale.created_at as string).toISOString().slice(0, 10);
    const day = days.find((d) => d.date === saleDate);
    if (day) {
      day.revenue += Number(sale.total);
    }
  }

  return days;
}

async function buildCategoryChartData(): Promise<CategoryChartData[]> {
  const { data, error } = await supabase
    .from('products')
    .select('category_id, categories(name), sale_price, quantity');

  if (error || !data) return [];

  const map = new Map<string, CategoryChartData>();
  for (const p of data) {
    const catName = ((p as Record<string, unknown>).categories as { name: string } | null)?.name || 'Non classé';
    const existing = map.get(catName);
    if (existing) {
      existing.value += Number(p.sale_price) * p.quantity;
      existing.count += 1;
    } else {
      map.set(catName, {
        name: catName,
        value: Number(p.sale_price) * p.quantity,
        count: 1,
      });
    }
  }

  return Array.from(map.values()).sort((a, b) => b.value - a.value);
}

function buildRecentActivity(
  sales: Array<Record<string, unknown>>,
  repairs: Array<Record<string, unknown>>,
  movements: Array<Record<string, unknown>>
): RecentActivity[] {
  const activities: RecentActivity[] = [];

  for (const sale of sales.slice(-5).reverse()) {
    activities.push({
      id: sale.id as string,
      type: 'sale',
      description: `Vente ${(sale as Record<string, unknown>).invoice_number || ''}`,
      amount: Number(sale.total),
      created_at: sale.created_at as string,
    });
  }

  for (const repair of repairs.slice(0, 4)) {
    activities.push({
      id: repair.id as string,
      type: 'repair',
      description: `Réparation: ${repair.device} ${repair.model || ''}`,
      amount: Number(repair.cost) || undefined,
      created_at: repair.created_at as string,
    });
  }

  for (const m of movements.slice(0, 5)) {
    const productName = ((m as Record<string, unknown>).products as { name: string } | null)?.name || 'Produit';
    activities.push({
      id: m.id as string,
      type: 'stock',
      description: `${m.movement_type === 'in' ? 'Entrée' : m.movement_type === 'out' ? 'Sortie' : 'Ajustement'} stock: ${productName}`,
      created_at: m.created_at as string,
    });
  }

  return activities
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 10);
}
