import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Package,
  TrendingUp,
  DollarSign,
  ShoppingCart,
  AlertTriangle,
  PackageX,
  Wrench,
  Users,
  ArrowUpRight,
  ArrowDownRight,
  Activity,
  Bell,
  Loader2,
  Receipt,
  Boxes,
  Plus,
  UserPlus,
  Zap,
  Info,
  PackageX as PackageXIcon,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import { useDashboardData } from '@/hooks/useDashboardData';
import { useAuth } from '@/context/AuthContext';
import { ROLES } from '@/lib/types';
import type { UserRole } from '@/lib/supabase';

const PIE_COLORS = ['#2563eb', '#0891b2', '#16a34a', '#d97706', '#dc2626', '#7c3aed'];

export default function DashboardPage() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const {
    stats,
    salesChart,
    categoryChart,
    recentActivity,
    lowStockProducts,
    activeRepairs,
    recentNotifications,
    loading,
    error,
  } = useDashboardData();

  const revenueTrend = useMemo(() => {
    if (!stats || stats.yesterdayRevenue === 0) return null;
    const diff = stats.todayRevenue - stats.yesterdayRevenue;
    const pct = (diff / stats.yesterdayRevenue) * 100;
    return { diff, pct, up: diff >= 0 };
  }, [stats]);

  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Bonjour';
    if (hour < 18) return 'Bon après-midi';
    return 'Bonsoir';
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-center">
        <p className="text-red-700 font-medium">{error}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {greeting}, {profile?.full_name || 'Utilisateur'}
          </h1>
          <p className="text-slate-500 mt-1">
            Voici un aperçu de votre activité aujourd'hui.
          </p>
        </div>
        <div className="flex items-center gap-2 px-4 py-2 bg-blue-50 rounded-xl">
          <span className="text-sm font-medium text-blue-700">
            {profile ? ROLES[profile.role as UserRole] : ''}
          </span>
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          icon={<Package className="w-5 h-5" />}
          label="Total produits"
          value={stats?.totalProducts?.toString() ?? '—'}
          sub="en catalogue"
          color="blue"
        />
        <StatCard
          icon={<DollarSign className="w-5 h-5" />}
          label="Valeur du stock"
          value={formatCurrency(stats?.stockValue ?? 0)}
          sub="prix d'achat"
          color="cyan"
        />
        <StatCard
          icon={<ShoppingCart className="w-5 h-5" />}
          label="Ventes du jour"
          value={stats?.todaySales?.toString() ?? '—'}
          sub={formatCurrency(stats?.todayRevenue ?? 0)}
          color="green"
          trend={revenueTrend ? { up: revenueTrend.up, pct: revenueTrend.pct } : undefined}
        />
        <StatCard
          icon={<TrendingUp className="w-5 h-5" />}
          label="Bénéfice total"
          value={formatCurrency(stats?.totalProfit ?? 0)}
          sub="marge réalisée"
          color="emerald"
        />
      </div>

      {/* Second row of stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          icon={<Boxes className="w-5 h-5" />}
          label="Achats (stock)"
          value={formatCurrency(stats?.totalPurchases ?? 0)}
          sub="valeur d'achat"
          color="slate"
        />
        <StatCard
          icon={<PackageX className="w-5 h-5" />}
          label="Ruptures de stock"
          value={stats?.outOfStockCount?.toString() ?? '—'}
          sub="produits épuisés"
          color="red"
          alert={stats?.outOfStockCount ? stats.outOfStockCount > 0 : false}
        />
        <StatCard
          icon={<AlertTriangle className="w-5 h-5" />}
          label="Stock faible"
          value={stats?.lowStockCount?.toString() ?? '—'}
          sub="sous le seuil"
          color="amber"
          alert={stats?.lowStockCount ? stats.lowStockCount > 0 : false}
        />
        <StatCard
          icon={<Wrench className="w-5 h-5" />}
          label="Réparations en cours"
          value={stats?.activeRepairsCount?.toString() ?? '—'}
          sub={`${formatCurrency(stats?.repairsRevenue ?? 0)} en cours`}
          color="violet"
        />
      </div>

      {/* Quick actions */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4">
        <h2 className="text-sm font-semibold text-slate-900 mb-3">Actions rapides</h2>
        <div className="flex items-center gap-3 flex-wrap">
          <QuickAction icon={Receipt} label="Nouvelle vente" color="emerald" onClick={() => navigate('/sales')} />
          <QuickAction icon={Wrench} label="Nouvelle réparation" color="violet" onClick={() => navigate('/repairs')} />
          <QuickAction icon={Plus} label="Ajouter produit" color="blue" onClick={() => navigate('/products')} />
          <QuickAction icon={UserPlus} label="Nouveau client" color="cyan" onClick={() => navigate('/customers')} />
          <QuickAction icon={Zap} label="Mouvement de stock" color="amber" onClick={() => navigate('/stock')} />
          <QuickAction icon={PackageXIcon} label="Achats" color="slate" onClick={() => navigate('/purchases')} />
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Sales chart */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Évolution des ventes
              </h2>
              <p className="text-sm text-slate-500">7 derniers jours</p>
            </div>
            <div className="flex items-center gap-2 text-sm text-green-600">
              <TrendingUp className="w-4 h-4" />
              <span className="font-medium">Chiffre d'affaires</span>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={280}>
            <AreaChart data={salesChart} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#2563eb" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#2563eb" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="label" stroke="#94a3b8" fontSize={12} tickLine={false} axisLine={false} />
              <YAxis stroke="#94a3b8" fontSize={12} tickLine={false} axisLine={false} tickFormatter={(v) => `${v} F`} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#fff',
                  border: '1px solid #e2e8f0',
                  borderRadius: '12px',
                  fontSize: '13px',
                }}
                formatter={(value) => [formatCurrency(Number(value)), 'CA']}
              />
              <Area
                type="monotone"
                dataKey="revenue"
                stroke="#2563eb"
                strokeWidth={2}
                fill="url(#colorRevenue)"
                name="Chiffre d'affaires"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Category distribution */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6">
          <h2 className="text-lg font-semibold text-slate-900 mb-1">
            Valeur par catégorie
          </h2>
          <p className="text-sm text-slate-500 mb-4">Valeur de stock (prix de vente)</p>
          {categoryChart.length === 0 ? (
            <div className="flex items-center justify-center h-[280px] text-slate-400 text-sm">
              Aucune donnée
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie
                  data={categoryChart}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={90}
                  innerRadius={50}
                  paddingAngle={2}
                >
                  {categoryChart.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#fff',
                    border: '1px solid #e2e8f0',
                    borderRadius: '12px',
                    fontSize: '13px',
                  }}
                  formatter={(value) => formatCurrency(Number(value))}
                />
                <Legend
                  verticalAlign="bottom"
                  iconType="circle"
                  wrapperStyle={{ fontSize: '12px', marginTop: '8px' }}
                />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Alerts, activity and notifications */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Low stock alerts */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-8 h-8 rounded-lg bg-amber-50 flex items-center justify-center">
              <Bell className="w-4 h-4 text-amber-600" />
            </div>
            <h2 className="text-lg font-semibold text-slate-900">
              Alertes de stock
            </h2>
          </div>
          {lowStockProducts.length === 0 ? (
            <p className="text-sm text-slate-400 py-8 text-center">
              Aucune alerte. Tous les stocks sont suffisants.
            </p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {lowStockProducts.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between p-3 rounded-lg bg-slate-50 hover:bg-slate-100 transition"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">
                      {p.name}
                    </p>
                    <p className="text-xs text-slate-500">{p.reference}</p>
                  </div>
                  <span
                    className={`text-xs font-semibold px-2.5 py-1 rounded-full flex-shrink-0 ${
                      p.quantity === 0
                        ? 'bg-red-100 text-red-700'
                        : 'bg-amber-100 text-amber-700'
                    }`}
                  >
                    {p.quantity === 0 ? 'Rupture' : `${p.quantity} restant${p.quantity > 1 ? 's' : ''}`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Active repairs */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-8 h-8 rounded-lg bg-violet-50 flex items-center justify-center">
              <Wrench className="w-4 h-4 text-violet-600" />
            </div>
            <h2 className="text-lg font-semibold text-slate-900">
              Réparations en cours
            </h2>
          </div>
          {activeRepairs.length === 0 ? (
            <p className="text-sm text-slate-400 py-8 text-center">
              Aucune réparation en cours.
            </p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {activeRepairs.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between p-3 rounded-lg bg-slate-50 hover:bg-slate-100 transition"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">
                      {r.device} {r.model}
                    </p>
                    <p className="text-xs text-slate-500">{r.customer_name}</p>
                  </div>
                  <RepairStatusBadge status={r.status} />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent activity */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center">
              <Activity className="w-4 h-4 text-blue-600" />
            </div>
            <h2 className="text-lg font-semibold text-slate-900">
              Dernières activités
            </h2>
          </div>
          {recentActivity.length === 0 ? (
            <p className="text-sm text-slate-400 py-8 text-center">
              Aucune activité récente.
            </p>
          ) : (
            <div className="space-y-3 max-h-64 overflow-y-auto">
              {recentActivity.map((a) => (
                <div key={`${a.type}-${a.id}`} className="flex items-start gap-3">
                  <div className="flex-shrink-0 mt-0.5">
                    {a.type === 'sale' && <Receipt className="w-4 h-4 text-green-600" />}
                    {a.type === 'repair' && <Wrench className="w-4 h-4 text-violet-600" />}
                    {a.type === 'stock' && <ArrowUpRight className="w-4 h-4 text-blue-600" />}
                    {a.type === 'product' && <Package className="w-4 h-4 text-cyan-600" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-slate-700 truncate">{a.description}</p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <p className="text-xs text-slate-400">
                        {formatRelativeTime(a.created_at)}
                      </p>
                      {a.amount !== undefined && a.amount > 0 && (
                        <span className="text-xs font-medium text-green-600">
                          {formatCurrency(a.amount)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent notifications */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center">
                <Bell className="w-4 h-4 text-blue-600" />
              </div>
              <h2 className="text-lg font-semibold text-slate-900">
                Notifications
              </h2>
            </div>
            {stats?.unreadNotifications ? (
              <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 text-xs font-bold text-white bg-red-500 rounded-full">
                {stats.unreadNotifications}
              </span>
            ) : null}
          </div>
          {recentNotifications.length === 0 ? (
            <p className="text-sm text-slate-400 py-8 text-center">
              Aucune notification.
            </p>
          ) : (
            <div className="space-y-3 max-h-64 overflow-y-auto">
              {recentNotifications.map((n) => (
                <button
                  key={n.id}
                  onClick={() => navigate(n.link || '/notifications')}
                  className="flex items-start gap-3 w-full text-left p-2 rounded-lg hover:bg-slate-50 transition"
                >
                  <div className="flex-shrink-0 mt-0.5">
                    {!n.read && <span className="block w-2 h-2 rounded-full bg-blue-500" />}
                    {n.read && <span className="block w-2 h-2 rounded-full bg-transparent" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className={`text-sm truncate ${n.read ? 'font-medium text-slate-600' : 'font-semibold text-slate-900'}`}>
                      {n.title}
                    </p>
                    <p className="text-xs text-slate-500 truncate mt-0.5">{n.message}</p>
                    <p className="text-xs text-slate-400 mt-0.5">{formatRelativeTime(n.created_at)}</p>
                  </div>
                </button>
              ))}
              <button
                onClick={() => navigate('/notifications')}
                className="w-full text-center text-sm text-blue-600 hover:text-blue-700 font-medium pt-2"
              >
                Voir toutes les notifications
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  sub,
  color,
  alert,
  trend,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub: string;
  color: 'blue' | 'cyan' | 'green' | 'emerald' | 'slate' | 'red' | 'amber' | 'violet';
  alert?: boolean;
  trend?: { up: boolean; pct: number };
}) {
  const colors: Record<string, { bg: string; text: string; ring: string }> = {
    blue: { bg: 'bg-blue-50', text: 'text-blue-600', ring: 'ring-blue-100' },
    cyan: { bg: 'bg-cyan-50', text: 'text-cyan-600', ring: 'ring-cyan-100' },
    green: { bg: 'bg-green-50', text: 'text-green-600', ring: 'ring-green-100' },
    emerald: { bg: 'bg-emerald-50', text: 'text-emerald-600', ring: 'ring-emerald-100' },
    slate: { bg: 'bg-slate-100', text: 'text-slate-600', ring: 'ring-slate-200' },
    red: { bg: 'bg-red-50', text: 'text-red-600', ring: 'ring-red-100' },
    amber: { bg: 'bg-amber-50', text: 'text-amber-600', ring: 'ring-amber-100' },
    violet: { bg: 'bg-violet-50', text: 'text-violet-600', ring: 'ring-violet-100' },
  };
  const c = colors[color];

  return (
    <div className={`bg-white rounded-2xl border border-slate-200 p-5 ${alert ? 'ring-2 ' + c.ring : ''}`}>
      <div className="flex items-center justify-between mb-3">
        <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${c.bg}`}>
          <span className={c.text}>{icon}</span>
        </div>
        {alert ? (
          <span className="flex items-center gap-1 text-xs font-medium text-amber-600">
            <AlertTriangle className="w-3 h-3" />
            Attention
          </span>
        ) : trend ? (
          <span className={`flex items-center gap-1 text-xs font-medium ${trend.up ? 'text-green-600' : 'text-red-600'}`}>
            {trend.up ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownRight className="w-3.5 h-3.5" />}
            {Math.abs(trend.pct).toFixed(0)}%
          </span>
        ) : null}
      </div>
      <p className="text-2xl font-bold text-slate-900">{value}</p>
      <p className="text-sm text-slate-500 mt-1">{label}</p>
      <p className="text-xs text-slate-400 mt-0.5">{sub}</p>
    </div>
  );
}

function QuickAction({
  icon: Icon,
  label,
  color,
  onClick,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  color: 'blue' | 'cyan' | 'green' | 'emerald' | 'slate' | 'red' | 'amber' | 'violet';
  onClick: () => void;
}) {
  const colors: Record<string, { bg: string; text: string; hover: string }> = {
    blue: { bg: 'bg-blue-50', text: 'text-blue-600', hover: 'hover:bg-blue-100' },
    cyan: { bg: 'bg-cyan-50', text: 'text-cyan-600', hover: 'hover:bg-cyan-100' },
    green: { bg: 'bg-green-50', text: 'text-green-600', hover: 'hover:bg-green-100' },
    emerald: { bg: 'bg-emerald-50', text: 'text-emerald-600', hover: 'hover:bg-emerald-100' },
    slate: { bg: 'bg-slate-100', text: 'text-slate-600', hover: 'hover:bg-slate-200' },
    red: { bg: 'bg-red-50', text: 'text-red-600', hover: 'hover:bg-red-100' },
    amber: { bg: 'bg-amber-50', text: 'text-amber-600', hover: 'hover:bg-amber-100' },
    violet: { bg: 'bg-violet-50', text: 'text-violet-600', hover: 'hover:bg-violet-100' },
  };
  const c = colors[color];
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl ${c.bg} ${c.hover} transition group`}
    >
      <Icon className={`w-4 h-4 ${c.text}`} />
      <span className="text-sm font-medium text-slate-700">{label}</span>
    </button>
  );
}

function RepairStatusBadge({ status }: { status: string }) {
  const labels: Record<string, { label: string; cls: string }> = {
    received: { label: 'Reçu', cls: 'bg-slate-100 text-slate-700' },
    diagnostic: { label: 'Diagnostic', cls: 'bg-blue-100 text-blue-700' },
    repairing: { label: 'Réparation', cls: 'bg-amber-100 text-amber-700' },
    completed: { label: 'Terminé', cls: 'bg-green-100 text-green-700' },
    delivered: { label: 'Livré', cls: 'bg-emerald-100 text-emerald-700' },
  };
  const s = labels[status] || { label: status, cls: 'bg-slate-100 text-slate-700' };
  return (
    <span className={`text-xs font-semibold px-2.5 py-1 rounded-full flex-shrink-0 ${s.cls}`}>
      {s.label}
    </span>
  );
}

function formatCurrency(value: number): string {
  return `${Math.round(value).toLocaleString('fr-FR')} FCFA`;
}

function formatRelativeTime(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (minutes < 1) return 'À l\'instant';
  if (minutes < 60) return `Il y a ${minutes} min`;
  if (hours < 24) return `Il y a ${hours} h`;
  return `Il y a ${days} j`;
}
