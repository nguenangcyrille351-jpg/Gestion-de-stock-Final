import { useState, useEffect, useCallback } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Tags,
  Award,
  Truck,
  ShoppingCart,
  Boxes,
  Receipt,
  Users,
  Wrench,
  FileBarChart,
  Bell,
  Settings,
  LogOut,
  Menu,
  X,
  ChevronDown,
  Package as PackageIcon,
  Wallet,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { ROLES } from '@/lib/types';
import type { UserRole } from '@/lib/supabase';
import GlobalSearch from '@/components/GlobalSearch';

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  resource: string;
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Tableau de bord', to: '/', icon: LayoutDashboard, resource: 'dashboard' },
  { label: 'Produits', to: '/products', icon: PackageIcon, resource: 'products' },
  { label: 'Catégories', to: '/categories', icon: Tags, resource: 'categories' },
  { label: 'Marques', to: '/brands', icon: Award, resource: 'brands' },
  { label: 'Fournisseurs', to: '/suppliers', icon: Truck, resource: 'suppliers' },
  { label: 'Achats', to: '/purchases', icon: ShoppingCart, resource: 'purchases' },
  { label: 'Stock', to: '/stock', icon: Boxes, resource: 'stock' },
  { label: 'Ventes', to: '/sales', icon: Receipt, resource: 'sales' },
  { label: 'Clients', to: '/customers', icon: Users, resource: 'customers' },
  { label: 'Dépannage', to: '/repairs', icon: Wrench, resource: 'repairs' },
  { label: 'Rapports', to: '/reports', icon: FileBarChart, resource: 'reports' },
  { label: 'Caisse', to: '/cash', icon: Wallet, resource: 'cash' },
  { label: 'Notifications', to: '/notifications', icon: Bell, resource: 'notifications' },
  { label: 'Paramètres', to: '/settings', icon: Settings, resource: 'settings' },
];

export default function AppLayout() {
  const { profile, signOut, hasAccess } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  const fetchUnreadCount = useCallback(async () => {
    const { count } = await supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('read', false);
    setUnreadCount(count ?? 0);
  }, []);

  useEffect(() => {
    fetchUnreadCount();
    const interval = setInterval(fetchUnreadCount, 30000);
    return () => clearInterval(interval);
  }, [fetchUnreadCount]);

  const visibleItems = NAV_ITEMS.filter((item) => hasAccess(item.resource));

  async function handleSignOut() {
    await signOut();
    navigate('/login');
  }

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Sidebar — desktop */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-64 bg-slate-900 text-slate-300 flex flex-col transition-transform duration-300 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="flex items-center justify-between px-5 h-16 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-blue-600 flex items-center justify-center">
              <PackageIcon className="w-5 h-5 text-white" />
            </div>
            <span className="font-bold text-white text-lg">StockPro</span>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden text-slate-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-1">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition ${
                    isActive
                      ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/20'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800'
                  }`
                }
              >
                <Icon className="w-5 h-5 flex-shrink-0" />
                {item.label}
                {item.resource === 'notifications' && unreadCount > 0 && (
                  <span className="ml-auto inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 text-xs font-bold text-white bg-red-500 rounded-full">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-800">
          <div className="flex items-center gap-3 px-3 py-2 rounded-lg bg-slate-800/50">
            <div className="w-9 h-9 rounded-full bg-blue-600 flex items-center justify-center text-white font-semibold text-sm flex-shrink-0">
              {getInitials(profile?.full_name || profile?.email || '?')}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-white truncate">
                {profile?.full_name || 'Utilisateur'}
              </p>
              <p className="text-xs text-slate-400 truncate">
                {profile ? ROLES[profile.role as UserRole] : ''}
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* Overlay for mobile */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top bar */}
        <header className="sticky top-0 z-20 h-16 bg-white border-b border-slate-200 flex items-center gap-4 px-4 sm:px-6">
          <button
            onClick={() => setSidebarOpen(true)}
            className="lg:hidden text-slate-600 hover:text-slate-900"
          >
            <Menu className="w-6 h-6" />
          </button>

          <div className="hidden lg:block flex-shrink-0">
            <p className="text-sm text-slate-500">
              {new Date().toLocaleDateString('fr-FR', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })}
            </p>
          </div>

          <GlobalSearch />

          <div className="relative flex-shrink-0">
            <button
              onClick={() => setUserMenuOpen((o) => !o)}
              className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-slate-100 transition"
            >
              <div className="w-8 h-8 rounded-full bg-blue-600 flex items-center justify-center text-white font-semibold text-sm">
                {getInitials(profile?.full_name || profile?.email || '?')}
              </div>
              <span className="text-sm font-medium text-slate-700 hidden sm:block">
                {profile?.full_name || 'Utilisateur'}
              </span>
              <ChevronDown className="w-4 h-4 text-slate-400" />
            </button>

            {userMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  onClick={() => setUserMenuOpen(false)}
                />
                <div className="absolute right-0 mt-2 w-56 bg-white rounded-xl shadow-lg border border-slate-200 py-1 z-20">
                  <div className="px-4 py-2 border-b border-slate-100">
                    <p className="text-sm font-medium text-slate-900 truncate">
                      {profile?.full_name || 'Utilisateur'}
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      {profile?.email}
                    </p>
                    <span className="inline-block mt-1.5 text-xs font-medium text-blue-700 bg-blue-50 px-2 py-0.5 rounded">
                      {profile ? ROLES[profile.role as UserRole] : ''}
                    </span>
                  </div>
                  <button
                    onClick={handleSignOut}
                    className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 transition"
                  >
                    <LogOut className="w-4 h-4" />
                    Se déconnecter
                  </button>
                </div>
              </>
            )}
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-x-hidden">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

function getInitials(name: string): string {
  const parts = name.split(' ').filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
