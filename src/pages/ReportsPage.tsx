import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Loader2,
  X,
  TrendingUp,
  TrendingDown,
  DollarSign,
  ShoppingBag,
  Wrench,
  Package,
  Users,
  Award,
  AlertTriangle,
  Calendar,
  Download,
  Search,
  ArrowUpDown,
  Wallet,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { type Sale, type Product, type Repair, type AppSettings } from '@/lib/types';
import { printReport } from '@/lib/pdfExport';

type Period = 'today' | '7d' | '30d' | '90d' | 'all';

const PERIOD_LABELS: Record<Period, string> = {
  today: 'Aujourd\'hui',
  '7d': '7 derniers jours',
  '30d': '30 derniers jours',
  '90d': '90 derniers jours',
  all: 'Tout l\'historique',
};

const REPAIR_STATUS_LABELS: Record<string, string> = {
  received: 'Reçu',
  diagnostic: 'Diagnostic',
  repairing: 'Réparation',
  completed: 'Terminé',
  delivered: 'Livré',
};

const REPAIR_STATUS_COLORS: Record<string, string> = {
  received: 'bg-slate-400',
  diagnostic: 'bg-blue-500',
  repairing: 'bg-amber-500',
  completed: 'bg-emerald-500',
  delivered: 'bg-violet-500',
};

interface ReportData {
  totalRevenue: number;
  totalProfit: number;
  totalSales: number;
  avgSaleValue: number;
  totalRepairs: number;
  repairsRevenue: number;
  stockValue: number;
  stockUnits: number;
  totalProducts: number;
  totalCustomers: number;
  lowStockCount: number;
  outOfStockCount: number;
  cashIn: number;
  cashOut: number;
  cashBalance: number;
  cashTxCount: number;
}

interface ChartPoint {
  label: string;
  revenue: number;
}

interface TopProduct {
  id: string;
  name: string;
  reference: string;
  quantity_sold: number;
  revenue: number;
}

interface TopCustomer {
  id: string;
  name: string;
  purchases: number;
  total_spent: number;
}

interface CategoryShare {
  name: string;
  value: number;
  count: number;
}

const currency = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} FCFA`;

export default function ReportsPage() {
  const [period, setPeriod] = useState<Period>('30d');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [report, setReport] = useState<ReportData | null>(null);
  const [chartData, setChartData] = useState<ChartPoint[]>([]);
  const [topProducts, setTopProducts] = useState<TopProduct[]>([]);
  const [allSoldProducts, setAllSoldProducts] = useState<TopProduct[]>([]);
  const [productSearch, setProductSearch] = useState('');
  const [sortKey, setSortKey] = useState<'name' | 'quantity_sold' | 'revenue'>('revenue');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [topCustomers, setTopCustomers] = useState<TopCustomer[]>([]);
  const [categoryShare, setCategoryShare] = useState<CategoryShare[]>([]);
  const [repairStatusData, setRepairStatusData] = useState<{ status: string; label: string; count: number }[]>([]);

  const periodStart = useMemo(() => {
    if (period === 'all') return new Date(0);
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    if (period === 'today') return d;
    const days = period === '7d' ? 7 : period === '30d' ? 30 : 90;
    d.setDate(d.getDate() - (days - 1));
    return d;
  }, [period]);

  const fetchReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const startDate = periodStart.toISOString();

      const [salesRes, productsRes, repairsRes, customersRes, salesItemsRes, cashRes] = await Promise.all([
        supabase.from('sales').select('*, sale_items(*)').gte('created_at', startDate).order('created_at', { ascending: true }),
        supabase.from('products').select('*, categories(name)'),
        supabase.from('repairs').select('*').gte('created_at', startDate),
        supabase.from('customers').select('id', { count: 'exact', head: true }),
        supabase.from('sale_items').select('product_id, quantity, unit_price, line_total, products(name, reference), sales!inner(created_at, status)').gte('sales.created_at', startDate),
        supabase.from('cash_transactions').select('*').gte('created_at', startDate).order('created_at', { ascending: false }),
      ]);

      if (salesRes.error) throw salesRes.error;
      if (productsRes.error) throw productsRes.error;
      if (repairsRes.error) throw repairsRes.error;
      if (salesItemsRes.error) throw salesItemsRes.error;
      if (cashRes.error) throw cashRes.error;

      const sales = (salesRes.data || []) as Sale[];
      const products = (productsRes.data || []) as Product[];
      const repairs = (repairsRes.data || []) as Repair[];
      const customerCount = customersRes.count || 0;
      const cashTx = (cashRes.data || []) as Array<{ type: string; amount: number; description: string; category: string | null; created_at: string }>;
      const cashIn = cashTx.filter((t) => t.type === 'in').reduce((s, t) => s + t.amount, 0);
      const cashOut = cashTx.filter((t) => t.type === 'out').reduce((s, t) => s + t.amount, 0);
      const saleItems = (salesItemsRes.data || []) as unknown as Array<{
        product_id: string;
        quantity: number;
        unit_price: number;
        line_total: number;
        products: { name: string; reference: string } | null;
        sales: { created_at: string; status: string } | null;
      }>;

      // Filter completed sales only
      const completedSales = sales.filter((s) => s.status === 'completed');
      const completedSaleItems = saleItems.filter((item) => item.sales?.status === 'completed');

      // KPIs
      const totalRevenue = completedSales.reduce((sum, s) => sum + s.total, 0);
      const totalSales = completedSales.length;
      const avgSaleValue = totalSales > 0 ? totalRevenue / totalSales : 0;

      // Profit calculation
      const productMap = new Map(products.map((p) => [p.id, p]));
      let totalProfit = 0;
      for (const item of completedSaleItems) {
        const product = productMap.get(item.product_id);
        if (product) {
          totalProfit += (item.unit_price - product.purchase_price) * item.quantity;
        }
      }

      // Repairs
      const repairsRevenue = repairs.reduce((sum, r) => sum + r.cost, 0);

      // Stock
      const stockValue = products.reduce((sum, p) => sum + p.purchase_price * p.quantity, 0);
      const stockUnits = products.reduce((sum, p) => sum + p.quantity, 0);
      const lowStockCount = products.filter((p) => p.quantity > 0 && p.quantity <= p.min_threshold).length;
      const outOfStockCount = products.filter((p) => p.quantity === 0).length;

      setReport({
        totalRevenue,
        totalProfit,
        totalSales,
        avgSaleValue,
        totalRepairs: repairs.length,
        repairsRevenue,
        stockValue,
        stockUnits,
        totalProducts: products.length,
        totalCustomers: customerCount,
        lowStockCount,
        outOfStockCount,
        cashIn,
        cashOut,
        cashBalance: cashIn - cashOut,
        cashTxCount: cashTx.length,
      });

      // Chart data
      setChartData(buildChartData(completedSales, period));

      // Top products
      const productAgg = new Map<string, TopProduct>();
      for (const item of completedSaleItems) {
        const existing = productAgg.get(item.product_id);
        if (existing) {
          existing.quantity_sold += item.quantity;
          existing.revenue += item.line_total;
        } else {
          productAgg.set(item.product_id, {
            id: item.product_id,
            name: item.products?.name ?? '—',
            reference: item.products?.reference ?? '—',
            quantity_sold: item.quantity,
            revenue: item.line_total,
          });
        }
      }
      const sortedProducts = Array.from(productAgg.values()).sort((a, b) => b.revenue - a.revenue);
      setTopProducts(sortedProducts.slice(0, 5));
      setAllSoldProducts(sortedProducts);

      // Top customers
      const custAgg = new Map<string, TopCustomer>();
      for (const sale of completedSales) {
        if (!sale.customer_id) continue;
        const existing = custAgg.get(sale.customer_id);
        if (existing) {
          existing.purchases += 1;
          existing.total_spent += sale.total;
        } else {
          custAgg.set(sale.customer_id, {
            id: sale.customer_id,
            name: sale.customers?.name ?? '—',
            purchases: 1,
            total_spent: sale.total,
          });
        }
      }
      // Fetch customer names for sales that don't have them joined
      const missingIds = Array.from(custAgg.values()).filter((c) => c.name === '—').map((c) => c.id);
      if (missingIds.length > 0) {
        const { data: custData } = await supabase.from('customers').select('id, name').in('id', missingIds);
        if (custData) {
          for (const c of custData) {
            const entry = custAgg.get(c.id);
            if (entry) entry.name = c.name;
          }
        }
      }
      setTopCustomers(Array.from(custAgg.values()).sort((a, b) => b.total_spent - a.total_spent).slice(0, 5));

      // Category share
      const catMap = new Map<string, CategoryShare>();
      for (const p of products) {
        const catName = (p as unknown as Record<string, unknown>).categories as { name: string } | null;
        const name = catName?.name ?? 'Non classé';
        const existing = catMap.get(name);
        const value = p.sale_price * p.quantity;
        if (existing) {
          existing.value += value;
          existing.count += 1;
        } else {
          catMap.set(name, { name, value, count: 1 });
        }
      }
      setCategoryShare(Array.from(catMap.values()).sort((a, b) => b.value - a.value));

      // Repair status distribution
      const statusMap = new Map<string, number>();
      repairs.forEach((r) => {
        statusMap.set(r.status, (statusMap.get(r.status) ?? 0) + 1);
      });
      setRepairStatusData(
        Object.entries(REPAIR_STATUS_LABELS).map(([status, label]) => ({
          status,
          label,
          count: statusMap.get(status) ?? 0,
        }))
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur lors du chargement';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [periodStart, period]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  async function handleExport() {
    if (!report) return;
    const { data } = await supabase.from('settings').select('*').eq('id', 1).maybeSingle();
    const s = data as AppSettings | null;
    printReport({
      periodLabel: PERIOD_LABELS[period],
      totalRevenue: report.totalRevenue,
      totalProfit: report.totalProfit,
      totalSales: report.totalSales,
      avgSaleValue: report.avgSaleValue,
      totalRepairs: report.totalRepairs,
      repairsRevenue: report.repairsRevenue,
      stockValue: report.stockValue,
      stockUnits: report.stockUnits,
      totalProducts: report.totalProducts,
      totalCustomers: report.totalCustomers,
      lowStockCount: report.lowStockCount,
      outOfStockCount: report.outOfStockCount,
      topProducts: topProducts.map((p) => ({ name: p.name, reference: p.reference, quantity_sold: p.quantity_sold, revenue: p.revenue })),
      topCustomers: topCustomers.map((c) => ({ name: c.name, purchases: c.purchases, total_spent: c.total_spent })),
    }, s ? {
      name: s.company_name,
      address: s.company_address,
      phone: s.company_phone,
      email: s.company_email,
      taxId: s.company_tax_id,
    } : undefined);
  }

  const maxRevenue = useMemo(() => Math.max(...chartData.map((d) => d.revenue), 1), [chartData]);
  const maxProductRevenue = useMemo(() => Math.max(...topProducts.map((p) => p.revenue), 1), [topProducts]);

  const filteredSoldProducts = useMemo(() => {
    let list = allSoldProducts;
    if (productSearch.trim()) {
      const q = productSearch.toLowerCase();
      list = list.filter((p) => p.name.toLowerCase().includes(q) || p.reference.toLowerCase().includes(q));
    }
    const sorted = [...list].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'name') cmp = a.name.localeCompare(b.name);
      else if (sortKey === 'quantity_sold') cmp = a.quantity_sold - b.quantity_sold;
      else cmp = a.revenue - b.revenue;
      return sortDir === 'desc' ? -cmp : cmp;
    });
    return sorted;
  }, [allSoldProducts, productSearch, sortKey, sortDir]);

  const toggleSort = (key: 'name' | 'quantity_sold' | 'revenue') => {
    if (sortKey === key) {
      setSortDir(sortDir === 'asc' ? 'desc' : 'asc');
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  };
  const totalCatValue = useMemo(() => categoryShare.reduce((s, c) => s + c.value, 0), [categoryShare]);
  const totalRepairs = useMemo(() => repairStatusData.reduce((s, r) => s + r.count, 0), [repairStatusData]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Rapports</h1>
          <p className="text-slate-500 mt-1">Analyse de performance et statistiques</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 bg-white rounded-lg border border-slate-200 p-1">
            {(Object.keys(PERIOD_LABELS) as Period[]).map((p) => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition ${
                  period === p ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {PERIOD_LABELS[p]}
              </button>
            ))}
          </div>
          <button
            onClick={handleExport}
            className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg text-sm font-medium text-white bg-slate-800 hover:bg-slate-900 transition"
          >
            <Download className="w-4 h-4" />
            <span className="hidden sm:inline">Exporter PDF</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="text-red-400 hover:text-red-600">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
        </div>
      ) : report && (
        <>
          {/* KPI cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard
              label="Chiffre d'affaires"
              value={currency(report.totalRevenue)}
              icon={DollarSign}
              color="blue"
            />
            <KpiCard
              label="Bénéfice"
              value={currency(report.totalProfit)}
              icon={report.totalProfit >= 0 ? TrendingUp : TrendingDown}
              color={report.totalProfit >= 0 ? 'emerald' : 'red'}
            />
            <KpiCard
              label="Ventes"
              value={String(report.totalSales)}
              sub={`Moyenne: ${currency(report.avgSaleValue)}`}
              icon={ShoppingBag}
              color="violet"
            />
            <KpiCard
              label="Réparations"
              value={String(report.totalRepairs)}
              sub={currency(report.repairsRevenue)}
              icon={Wrench}
              color="amber"
            />
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard
              label="Valeur du stock"
              value={currency(report.stockValue)}
              sub={`${report.stockUnits} unités`}
              icon={Package}
              color="slate"
            />
            <KpiCard
              label="Produits"
              value={String(report.totalProducts)}
              icon={Package}
              color="blue"
            />
            <KpiCard
              label="Clients"
              value={String(report.totalCustomers)}
              icon={Users}
              color="violet"
            />
            <KpiCard
              label="Alertes stock"
              value={String(report.lowStockCount + report.outOfStockCount)}
              sub={`${report.outOfStockCount} épuisé(s), ${report.lowStockCount} faible(s)`}
              icon={AlertTriangle}
              color="red"
            />
          </div>

          {/* Revenue chart */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-blue-600" />
                Évolution du chiffre d'affaires
              </h2>
            </div>
            {chartData.length === 0 ? (
              <p className="text-sm text-slate-400 text-center py-8">Aucune donnée pour cette période.</p>
            ) : (
              <div className="flex items-end gap-2 h-48">
                {chartData.map((point, i) => {
                  const heightPct = (point.revenue / maxRevenue) * 100;
                  return (
                    <div key={i} className="flex-1 flex flex-col items-center gap-1.5 group">
                      <div className="relative w-full flex-1 flex items-end">
                        <div
                          className="w-full rounded-t-md bg-gradient-to-t from-blue-500 to-blue-400 hover:from-blue-600 hover:to-blue-500 transition-all min-h-[4px] relative"
                          style={{ height: `${Math.max(heightPct, 2)}%` }}
                        >
                          <div className="absolute -top-7 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition pointer-events-none whitespace-nowrap text-xs font-medium text-slate-700 bg-white px-2 py-0.5 rounded shadow-sm border border-slate-100">
                            {currency(point.revenue)}
                          </div>
                        </div>
                      </div>
                      <span className="text-[10px] text-slate-500 truncate w-full text-center">{point.label}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Two-column: Top products + Top customers */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Top products */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2 mb-4">
                <Award className="w-4 h-4 text-blue-600" />
                Top 5 produits vendus
              </h2>
              {topProducts.length === 0 ? (
                <p className="text-sm text-slate-400 text-center py-8">Aucune vente sur cette période.</p>
              ) : (
                <div className="space-y-3">
                  {topProducts.map((p, i) => (
                    <div key={p.id} className="space-y-1">
                      <div className="flex items-center justify-between text-sm">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="flex-shrink-0 w-6 h-6 rounded-full bg-blue-50 text-blue-600 text-xs font-bold flex items-center justify-center">
                            {i + 1}
                          </span>
                          <span className="font-medium text-slate-900 truncate">{p.name}</span>
                        </div>
                        <span className="font-medium text-slate-900 flex-shrink-0 ml-2">{currency(p.revenue)}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-blue-500"
                            style={{ width: `${(p.revenue / maxProductRevenue) * 100}%` }}
                          />
                        </div>
                        <span className="text-xs text-slate-500 flex-shrink-0">{p.quantity_sold} vendus</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Top customers */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2 mb-4">
                <Users className="w-4 h-4 text-blue-600" />
                Top 5 clients
              </h2>
              {topCustomers.length === 0 ? (
                <p className="text-sm text-slate-400 text-center py-8">Aucun client sur cette période.</p>
              ) : (
                <div className="space-y-3">
                  {topCustomers.map((c, i) => (
                    <div key={c.id} className="flex items-center justify-between p-2 rounded-lg hover:bg-slate-50 transition">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="flex-shrink-0 w-8 h-8 rounded-full bg-violet-50 text-violet-600 text-sm font-bold flex items-center justify-center">
                          {i + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 truncate">{c.name}</p>
                          <p className="text-xs text-slate-500">{c.purchases} achat{c.purchases > 1 ? 's' : ''}</p>
                        </div>
                      </div>
                      <span className="text-sm font-semibold text-slate-900 flex-shrink-0">{currency(c.total_spent)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* All sold products table */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-blue-600" />
                Tous les produits vendus
                <span className="text-xs font-normal text-slate-400">({allSoldProducts.length})</span>
              </h2>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="Rechercher un produit..."
                  className="pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 focus:border-blue-400 focus:ring-2 focus:ring-blue-100 outline-none w-full sm:w-64"
                />
              </div>
            </div>
            {allSoldProducts.length === 0 ? (
              <p className="text-sm text-slate-400 text-center py-8">Aucune vente sur cette période.</p>
            ) : (
              <div className="overflow-x-auto -mx-5 px-5">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200">
                      <th className="text-left py-2.5 px-3 font-medium text-slate-500">
                        <button onClick={() => toggleSort('name')} className="flex items-center gap-1 hover:text-slate-700">
                          Produit
                          <ArrowUpDown className={`w-3 h-3 ${sortKey === 'name' ? 'text-blue-600' : 'text-slate-300'}`} />
                        </button>
                      </th>
                      <th className="text-left py-2.5 px-3 font-medium text-slate-500 hidden sm:table-cell">Référence</th>
                      <th className="text-center py-2.5 px-3 font-medium text-slate-500">
                        <button onClick={() => toggleSort('quantity_sold')} className="flex items-center gap-1 hover:text-slate-700 mx-auto">
                          Qté
                          <ArrowUpDown className={`w-3 h-3 ${sortKey === 'quantity_sold' ? 'text-blue-600' : 'text-slate-300'}`} />
                        </button>
                      </th>
                      <th className="text-right py-2.5 px-3 font-medium text-slate-500">
                        <button onClick={() => toggleSort('revenue')} className="flex items-center gap-1 hover:text-slate-700 ml-auto">
                          Chiffre d'affaires
                          <ArrowUpDown className={`w-3 h-3 ${sortKey === 'revenue' ? 'text-blue-600' : 'text-slate-300'}`} />
                        </button>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredSoldProducts.map((p) => (
                      <tr key={p.id} className="border-b border-slate-100 hover:bg-slate-50 transition">
                        <td className="py-2.5 px-3 font-medium text-slate-900">{p.name}</td>
                        <td className="py-2.5 px-3 text-slate-500 hidden sm:table-cell">{p.reference}</td>
                        <td className="py-2.5 px-3 text-center text-slate-700">{p.quantity_sold}</td>
                        <td className="py-2.5 px-3 text-right font-medium text-slate-900">{currency(p.revenue)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-200">
                      <td className="py-3 px-3 font-semibold text-slate-900" colSpan={2}>Total ({filteredSoldProducts.length} produit{filteredSoldProducts.length > 1 ? 's' : ''})</td>
                      <td className="py-3 px-3 text-center font-semibold text-slate-900">{filteredSoldProducts.reduce((s, p) => s + p.quantity_sold, 0)}</td>
                      <td className="py-3 px-3 text-right font-semibold text-slate-900">{currency(filteredSoldProducts.reduce((s, p) => s + p.revenue, 0))}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>

          {/* Two-column: Category share + Repair status */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Category share */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2 mb-4">
                <Package className="w-4 h-4 text-blue-600" />
                Valeur du stock par catégorie
              </h2>
              {categoryShare.length === 0 ? (
                <p className="text-sm text-slate-400 text-center py-8">Aucune donnée.</p>
              ) : (
                <div className="space-y-3">
                  {categoryShare.map((cat, i) => {
                    const pct = totalCatValue > 0 ? (cat.value / totalCatValue) * 100 : 0;
                    return (
                      <div key={cat.name} className="space-y-1">
                        <div className="flex items-center justify-between text-sm">
                          <span className="font-medium text-slate-900">{cat.name}</span>
                          <span className="text-slate-600">{currency(cat.value)}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{ width: `${pct}%`, backgroundColor: BAR_COLORS[i % BAR_COLORS.length] }}
                            />
                          </div>
                          <span className="text-xs text-slate-500 flex-shrink-0 w-12 text-right">{pct.toFixed(0)}%</span>
                        </div>
                        <p className="text-xs text-slate-400">{cat.count} produit{cat.count > 1 ? 's' : ''}</p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Repair status distribution */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2 mb-4">
                <Wrench className="w-4 h-4 text-blue-600" />
                Réparations par statut
              </h2>
              {totalRepairs === 0 ? (
                <p className="text-sm text-slate-400 text-center py-8">Aucune réparation sur cette période.</p>
              ) : (
                <div className="space-y-3">
                  {repairStatusData.map((r) => {
                    const pct = totalRepairs > 0 ? (r.count / totalRepairs) * 100 : 0;
                    return (
                      <div key={r.status} className="space-y-1">
                        <div className="flex items-center justify-between text-sm">
                          <span className="flex items-center gap-2 font-medium text-slate-900">
                            <span className={`w-2.5 h-2.5 rounded-full ${REPAIR_STATUS_COLORS[r.status]}`} />
                            {r.label}
                          </span>
                          <span className="text-slate-600">{r.count}</span>
                        </div>
                        <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${REPAIR_STATUS_COLORS[r.status]}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Cash register summary */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2 mb-4">
              <Wallet className="w-4 h-4 text-blue-600" />
              Caisse — {PERIOD_LABELS[period]}
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="text-center p-3 rounded-xl bg-emerald-50">
                <p className="text-xs text-emerald-700 mb-1">Entrées</p>
                <p className="text-lg font-bold text-emerald-600">{currency(report.cashIn)}</p>
              </div>
              <div className="text-center p-3 rounded-xl bg-red-50">
                <p className="text-xs text-red-700 mb-1">Sorties</p>
                <p className="text-lg font-bold text-red-600">{currency(report.cashOut)}</p>
              </div>
              <div className="text-center p-3 rounded-xl bg-slate-100">
                <p className="text-xs text-slate-600 mb-1">Solde net</p>
                <p className={`text-lg font-bold ${report.cashBalance >= 0 ? 'text-slate-900' : 'text-red-600'}`}>{currency(report.cashBalance)}</p>
              </div>
              <div className="text-center p-3 rounded-xl bg-blue-50">
                <p className="text-xs text-blue-700 mb-1">Transactions</p>
                <p className="text-lg font-bold text-blue-600">{report.cashTxCount}</p>
              </div>
            </div>
          </div>

          {/* Period info */}
          <div className="flex items-center justify-center gap-2 text-xs text-slate-400">
            <Calendar className="w-3.5 h-3.5" />
            Données du {periodStart.toLocaleDateString('fr-FR')} au {new Date().toLocaleDateString('fr-FR')}
          </div>
        </>
      )}
    </div>
  );
}

const BAR_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ef4444', '#06b6d4', '#ec4899'];

function KpiCard({
  label,
  value,
  sub,
  icon: Icon,
  color,
}: {
  label: string;
  value: string;
  sub?: string;
  icon: React.ComponentType<{ className?: string }>;
  color: 'blue' | 'emerald' | 'red' | 'amber' | 'violet' | 'slate';
}) {
  const colorMap = {
    blue: 'bg-blue-50 text-blue-600',
    emerald: 'bg-emerald-50 text-emerald-600',
    red: 'bg-red-50 text-red-600',
    amber: 'bg-amber-50 text-amber-600',
    violet: 'bg-violet-50 text-violet-600',
    slate: 'bg-slate-100 text-slate-600',
  };
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4">
      <div className="flex items-center justify-between mb-2">
        <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">{label}</p>
        <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${colorMap[color]}`}>
          <Icon className="w-4 h-4" />
        </div>
      </div>
      <p className="text-xl font-bold text-slate-900">{value}</p>
      {sub && <p className="text-xs text-slate-500 mt-0.5">{sub}</p>}
    </div>
  );
}

function buildChartData(sales: Sale[], period: Period): ChartPoint[] {
  if (sales.length === 0) return [];

  if (period === 'today') {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    const key = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
    const revenue = sales
      .filter((s) => new Date(s.created_at).toISOString().slice(0, 10) === key)
      .reduce((sum, s) => sum + s.total, 0);
    return [{ label, revenue }];
  }

  const days = period === '7d' ? 7 : period === '30d' ? 30 : period === '90d' ? 90 : 30;
  const points: ChartPoint[] = [];

  if (period === 'all') {
    // Group by month
    const monthMap = new Map<string, { revenue: number; sortKey: string }>();
    for (const sale of sales) {
      const d = new Date(sale.created_at);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('fr-FR', { month: 'short', year: '2-digit' });
      const existing = monthMap.get(key);
      if (existing) {
        existing.revenue += sale.total;
      } else {
        monthMap.set(key, { revenue: sale.total, sortKey: key });
      }
      // Store label separately
    }
    // Rebuild with labels
    const sorted = Array.from(monthMap.entries()).sort((a, b) => a[0].localeCompare(b[0]));
    for (const [key, data] of sorted) {
      const [y, m] = key.split('-');
      const d = new Date(Number(y), Number(m) - 1);
      points.push({
        label: d.toLocaleDateString('fr-FR', { month: 'short', year: '2-digit' }),
        revenue: data.revenue,
      });
    }
    // Limit to last 12 months
    return points.slice(-12);
  }

  // Group by day
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const label = days <= 7
      ? d.toLocaleDateString('fr-FR', { weekday: 'short' })
      : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
    points.push({ label, revenue: 0 });
    // Store key for matching
    (points[points.length - 1] as unknown as Record<string, string>)._key = key;
  }

  for (const sale of sales) {
    const saleKey = new Date(sale.created_at).toISOString().slice(0, 10);
    const point = points.find((p) => (p as unknown as Record<string, string>)._key === saleKey);
    if (point) point.revenue += sale.total;
  }

  // Clean up internal key
  return points.map((p) => {
    const { _key, ...rest } = p as unknown as Record<string, unknown>;
    void _key;
    return rest as unknown as ChartPoint;
  });
}
