import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Bell,
  X,
  Loader2,
  Check,
  CheckCheck,
  Trash2,
  AlertTriangle,
  PackageX,
  Wrench,
  Receipt,
  UserCog,
  Info,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useNavigate } from 'react-router-dom';
import { type AppNotification, type NotificationType } from '@/lib/types';

const TYPE_META: Record<NotificationType, { label: string; icon: React.ComponentType<{ className?: string }>; color: string; bg: string }> = {
  stock_low: { label: 'Stock faible', icon: AlertTriangle, color: 'text-amber-600', bg: 'bg-amber-50' },
  stock_out: { label: 'Rupture de stock', icon: PackageX, color: 'text-red-600', bg: 'bg-red-50' },
  repair_update: { label: 'Mise à jour réparation', icon: Wrench, color: 'text-blue-600', bg: 'bg-blue-50' },
  sale_created: { label: 'Nouvelle vente', icon: Receipt, color: 'text-emerald-600', bg: 'bg-emerald-50' },
  repair_assigned: { label: 'Réparation assignée', icon: UserCog, color: 'text-violet-600', bg: 'bg-violet-50' },
  system: { label: 'Système', icon: Info, color: 'text-slate-600', bg: 'bg-slate-100' },
};

type FilterType = 'all' | 'unread' | NotificationType;

function timeAgo(date: string): string {
  const diff = Date.now() - new Date(date).getTime();
  const seconds = Math.floor(diff / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (days > 0) return `Il y a ${days} jour${days > 1 ? 's' : ''}`;
  if (hours > 0) return `Il y a ${hours}h`;
  if (minutes > 0) return `Il y a ${minutes}min`;
  return 'À l\'instant';
}

export default function NotificationsPage() {
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterType>('all');
  const [markingAll, setMarkingAll] = useState(false);

  const fetchNotifications = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error } = await supabase
        .from('notifications')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      setNotifications((data || []) as AppNotification[]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur lors du chargement';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  const filtered = useMemo(() => {
    if (filter === 'all') return notifications;
    if (filter === 'unread') return notifications.filter((n) => !n.read);
    return notifications.filter((n) => n.type === filter);
  }, [notifications, filter]);

  const unreadCount = useMemo(() => notifications.filter((n) => !n.read).length, [notifications]);

  const typeCounts = useMemo(() => {
    const counts: Partial<Record<NotificationType, number>> = {};
    notifications.forEach((n) => {
      counts[n.type] = (counts[n.type] ?? 0) + 1;
    });
    return counts;
  }, [notifications]);

  async function handleMarkRead(notif: AppNotification) {
    if (notif.read) {
      if (notif.link) navigate(notif.link);
      return;
    }
    const { error } = await supabase
      .from('notifications')
      .update({ read: true })
      .eq('id', notif.id);
    if (error) {
      setError(error.message);
      return;
    }
    setNotifications((prev) =>
      prev.map((n) => (n.id === notif.id ? { ...n, read: true } : n))
    );
    if (notif.link) navigate(notif.link);
  }

  async function handleMarkAllRead() {
    const unreadIds = notifications.filter((n) => !n.read).map((n) => n.id);
    if (unreadIds.length === 0) return;
    setMarkingAll(true);
    const { error } = await supabase
      .from('notifications')
      .update({ read: true })
      .in('id', unreadIds);
    setMarkingAll(false);
    if (error) {
      setError(error.message);
      return;
    }
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }

  async function handleDelete(notif: AppNotification) {
    const { error } = await supabase
      .from('notifications')
      .delete()
      .eq('id', notif.id);
    if (error) {
      setError(error.message);
      return;
    }
    setNotifications((prev) => prev.filter((n) => n.id !== notif.id));
  }

  async function handleClearRead() {
    const readIds = notifications.filter((n) => n.read).map((n) => n.id);
    if (readIds.length === 0) return;
    const { error } = await supabase
      .from('notifications')
      .delete()
      .in('id', readIds);
    if (error) {
      setError(error.message);
      return;
    }
    setNotifications((prev) => prev.filter((n) => !n.read));
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Notifications</h1>
          <p className="text-slate-500 mt-1">
            {notifications.length} notification{notifications.length > 1 ? 's' : ''}
            {unreadCount > 0 && (
              <span className="ml-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700">
                {unreadCount} non lue{unreadCount > 1 ? 's' : ''}
              </span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleClearRead}
            disabled={notifications.filter((n) => n.read).length === 0}
            className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 transition"
          >
            <Trash2 className="w-4 h-4" />
            <span className="hidden sm:inline">Effacer lues</span>
          </button>
          <button
            onClick={handleMarkAllRead}
            disabled={unreadCount === 0 || markingAll}
            className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 transition"
          >
            {markingAll ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCheck className="w-4 h-4" />}
            <span className="hidden sm:inline">Tout marquer lu</span>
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

      {/* Filters */}
      <div className="flex items-center gap-2 flex-wrap">
        <FilterChip active={filter === 'all'} onClick={() => setFilter('all')}>
          Toutes ({notifications.length})
        </FilterChip>
        <FilterChip active={filter === 'unread'} onClick={() => setFilter('unread')}>
          Non lues ({unreadCount})
        </FilterChip>
        {(Object.keys(TYPE_META) as NotificationType[]).map((type) => {
          const count = typeCounts[type] ?? 0;
          if (count === 0) return null;
          return (
            <FilterChip key={type} active={filter === type} onClick={() => setFilter(type)}>
              {TYPE_META[type].label} ({count})
            </FilterChip>
          );
        })}
      </div>

      {/* List */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-slate-400">
            <Bell className="w-12 h-12 mb-3" />
            <p className="text-sm">Aucune notification.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((notif) => {
              const meta = TYPE_META[notif.type];
              const Icon = meta.icon;
              return (
                <div
                  key={notif.id}
                  className={`flex items-start gap-3 p-4 transition hover:bg-slate-50/50 group ${
                    !notif.read ? 'bg-blue-50/30' : ''
                  }`}
                >
                  {/* Unread indicator */}
                  <div className="w-2 flex-shrink-0 self-stretch flex items-center pt-1">
                    {!notif.read && <span className="w-2 h-2 rounded-full bg-blue-500" />}
                  </div>

                  {/* Icon */}
                  <div className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 ${meta.bg}`}>
                    <Icon className={`w-4.5 h-4.5 ${meta.color}`} />
                  </div>

                  {/* Content */}
                  <button
                    onClick={() => handleMarkRead(notif)}
                    className="flex-1 text-left min-w-0"
                  >
                    <div className="flex items-center gap-2">
                      <p className={`text-sm ${notif.read ? 'font-medium text-slate-700' : 'font-semibold text-slate-900'}`}>
                        {notif.title}
                      </p>
                      {!notif.read && (
                        <span className="text-[10px] font-bold uppercase tracking-wide text-blue-600 bg-blue-100 px-1.5 py-0.5 rounded">
                          Nouveau
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-slate-500 mt-0.5 line-clamp-2">{notif.message}</p>
                    <p className="text-xs text-slate-400 mt-1">{timeAgo(notif.created_at)}</p>
                  </button>

                  {/* Actions */}
                  <div className="flex items-center gap-1 flex-shrink-0">
                    {!notif.read && (
                      <button
                        onClick={() => handleMarkRead(notif)}
                        className="p-2 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition"
                        title="Marquer comme lu"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      onClick={() => handleDelete(notif)}
                      className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition opacity-0 group-hover:opacity-100"
                      title="Supprimer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`px-3 py-1.5 rounded-lg text-sm font-medium transition ${
        active ? 'bg-blue-600 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
      }`}
    >
      {children}
    </button>
  );
}
