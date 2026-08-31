import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  Loader2,
  Users,
  X,
  Save,
  Mail,
  Phone,
  MapPin,
  User,
  Eye,
  Receipt,
  Wrench,
  Calendar,
  ShoppingBag,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { Modal, ConfirmDialog } from '@/components/ui/Modal';
import { type Customer, type Sale, type Repair } from '@/lib/types';

interface CustomerWithStats extends Customer {
  sales_count: number;
  repairs_count: number;
  total_spent: number;
}

interface CustomerHistory {
  sales: Sale[];
  repairs: Repair[];
}

const inputCls =
  'w-full px-3 py-2.5 rounded-lg border border-slate-200 bg-white text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition text-sm';

const REPAIR_STATUS_LABELS: Record<string, string> = {
  received: 'Reçu',
  diagnostic: 'Diagnostic',
  repairing: 'Réparation',
  completed: 'Terminé',
  delivered: 'Livré',
};

const SALE_STATUS_LABELS: Record<string, string> = {
  completed: 'Finalisée',
  cancelled: 'Annulée',
  pending: 'En attente',
};

export default function CustomersPage() {
  const { isAdmin } = useAuth();
  const [customers, setCustomers] = useState<CustomerWithStats[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    address: '',
    neighborhood: '',
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [viewTarget, setViewTarget] = useState<CustomerWithStats | null>(null);
  const [history, setHistory] = useState<CustomerHistory | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<CustomerWithStats | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error } = await supabase
        .from('customers')
        .select('*')
        .order('name', { ascending: true });

      if (error) throw error;

      const baseCustomers = (data || []) as Customer[];

      const [salesRes, repairsRes] = await Promise.all([
        supabase.from('sales').select('id, customer_id, total, status'),
        supabase.from('repairs').select('id, customer_id'),
      ]);

      const salesByCustomer = new Map<string, { count: number; total: number }>();
      (salesRes.data || []).forEach((s) => {
        const cid = (s as Record<string, unknown>).customer_id as string | null;
        if (!cid) return;
        if (s.status === 'completed') {
          const existing = salesByCustomer.get(cid) ?? { count: 0, total: 0 };
          existing.count += 1;
          existing.total += Number(s.total);
          salesByCustomer.set(cid, existing);
        }
      });

      const repairsByCustomer = new Map<string, number>();
      (repairsRes.data || []).forEach((r) => {
        const cid = (r as Record<string, unknown>).customer_id as string | null;
        if (!cid) return;
        repairsByCustomer.set(cid, (repairsByCustomer.get(cid) ?? 0) + 1);
      });

      const withStats: CustomerWithStats[] = baseCustomers.map((c) => {
        const salesData = salesByCustomer.get(c.id) ?? { count: 0, total: 0 };
        return {
          ...c,
          sales_count: salesData.count,
          total_spent: salesData.total,
          repairs_count: repairsByCustomer.get(c.id) ?? 0,
        };
      });

      setCustomers(withStats);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur lors du chargement';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const filtered = useMemo(() => {
    if (!search.trim()) return customers;
    const q = search.toLowerCase();
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.email && c.email.toLowerCase().includes(q)) ||
        (c.phone && c.phone.includes(q))
    );
  }, [customers, search]);

  function openAdd() {
    setEditing(null);
    setForm({ name: '', email: '', phone: '', address: '', neighborhood: '' });
    setFormError(null);
    setModalOpen(true);
  }

  function openEdit(cust: Customer) {
    setEditing(cust);
    setForm({
      name: cust.name,
      email: cust.email ?? '',
      phone: cust.phone ?? '',
      address: cust.address ?? '',
      neighborhood: cust.neighborhood ?? '',
    });
    setFormError(null);
    setModalOpen(true);
  }

  async function handleSave() {
    setFormError(null);
    if (!form.name.trim()) {
      setFormError('Le nom est obligatoire.');
      return;
    }
    setSaving(true);
    const payload = {
      name: form.name.trim(),
      email: form.email.trim() || null,
      phone: form.phone.trim() || null,
      address: form.address.trim() || null,
      neighborhood: form.neighborhood.trim() || null,
    };

    let result;
    if (editing) {
      result = await supabase.from('customers').update(payload).eq('id', editing.id);
    } else {
      result = await supabase.from('customers').insert(payload);
    }

    if (result.error) {
      setFormError(result.error.message);
      setSaving(false);
      return;
    }

    setSaving(false);
    setModalOpen(false);
    fetchData();
  }

  async function openHistory(cust: CustomerWithStats) {
    setViewTarget(cust);
    setHistoryLoading(true);
    try {
      const [salesRes, repairsRes] = await Promise.all([
        supabase
          .from('sales')
          .select('*, sale_items(*, products(name, reference))')
          .eq('customer_id', cust.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('repairs')
          .select('*, brands(name)')
          .eq('customer_id', cust.id)
          .order('created_at', { ascending: false }),
      ]);

      if (salesRes.error) throw salesRes.error;
      if (repairsRes.error) throw repairsRes.error;

      setHistory({
        sales: (salesRes.data || []) as Sale[],
        repairs: (repairsRes.data || []) as Repair[],
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur lors du chargement';
      setError(msg);
    } finally {
      setHistoryLoading(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    const { error } = await supabase.from('customers').delete().eq('id', deleteTarget.id);
    setDeleting(false);
    if (error) {
      setError(error.message);
      return;
    }
    setDeleteTarget(null);
    fetchData();
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Clients</h1>
          <p className="text-slate-500 mt-1">
            {customers.length} client{customers.length > 1 ? 's' : ''} enregistré{customers.length > 1 ? 's' : ''}
          </p>
        </div>
        <button
          onClick={openAdd}
          className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 transition shadow-lg shadow-blue-600/20"
        >
          <Plus className="w-4 h-4" />
          Nouveau client
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="text-red-400 hover:text-red-600">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Search */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher par nom, email ou téléphone..."
            className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
          />
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-slate-400">
            <Users className="w-12 h-12 mb-3" />
            <p className="text-sm">Aucun client trouvé.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/50">
                  <th className="text-left px-4 py-3 font-medium text-slate-600">Nom</th>
                  <th className="text-left px-4 py-3 font-medium text-slate-600">Email</th>
                  <th className="text-left px-4 py-3 font-medium text-slate-600">Téléphone</th>
                  <th className="text-center px-4 py-3 font-medium text-slate-600">Achats</th>
                  <th className="text-center px-4 py-3 font-medium text-slate-600">Réparations</th>
                  <th className="text-right px-4 py-3 font-medium text-slate-600">Total dépensé</th>
                  <th className="text-center px-4 py-3 font-medium text-slate-600">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((cust) => (
                  <tr key={cust.id} className="border-b border-slate-50 hover:bg-slate-50/50 transition">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center flex-shrink-0">
                          <User className="w-4 h-4 text-blue-600" />
                        </div>
                        <span className="font-medium text-slate-900">{cust.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {cust.email ? (
                        <a href={`mailto:${cust.email}`} className="text-blue-600 hover:underline flex items-center gap-1.5">
                          <Mail className="w-3.5 h-3.5" />
                          <span className="truncate max-w-[180px]">{cust.email}</span>
                        </a>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {cust.phone ? (
                        <span className="flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-slate-400" />
                          {cust.phone}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
                        <Receipt className="w-3.5 h-3.5" />
                        {cust.sales_count}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
                        <Wrench className="w-3.5 h-3.5" />
                        {cust.repairs_count}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-slate-900">
                      {cust.total_spent.toLocaleString('fr-FR', { style: 'currency', currency: 'XOF' })}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          onClick={() => openHistory(cust)}
                          className="p-2 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition"
                          title="Voir l'historique"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => openEdit(cust)}
                          className="p-2 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition"
                          title="Modifier"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        {isAdmin && (
                          <button
                            onClick={() => setDeleteTarget(cust)}
                            className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition"
                            title="Supprimer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add/Edit modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Modifier le client' : 'Nouveau client'}
        size="lg"
      >
        <div className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
              {formError}
            </div>
          )}
          <FormField label="Nom" required icon={<User className="w-4 h-4" />}>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Jean Dupont"
              className={inputCls}
            />
          </FormField>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Email" icon={<Mail className="w-4 h-4" />}>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="jean.dupont@email.fr"
                className={inputCls}
              />
            </FormField>
            <FormField label="Téléphone" icon={<Phone className="w-4 h-4" />}>
              <input
                type="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="06 12 34 56 78"
                className={inputCls}
              />
            </FormField>
          </div>
          <FormField label="Quartier / Localisation" icon={<MapPin className="w-4 h-4" />}>
            <input
              type="text"
              value={form.neighborhood}
              onChange={(e) => setForm({ ...form, neighborhood: e.target.value })}
              placeholder="Ex: Cocody, Plateau, Yopougon..."
              className={inputCls}
            />
          </FormField>
          <FormField label="Adresse" icon={<MapPin className="w-4 h-4" />}>
            <textarea
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              rows={2}
              placeholder="12 rue du Commerce, 75001 Paris"
              className={`${inputCls} resize-none`}
            />
          </FormField>
          <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              onClick={() => setModalOpen(false)}
              className="px-4 py-2.5 rounded-lg text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 transition"
            >
              Annuler
            </button>
            <button
              onClick={handleSave}
              disabled={saving}
              className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 transition"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              {editing ? 'Enregistrer' : 'Créer'}
            </button>
          </div>
        </div>
      </Modal>

      {/* History modal */}
      <Modal
        open={!!viewTarget}
        onClose={() => {
          setViewTarget(null);
          setHistory(null);
        }}
        title={viewTarget?.name ?? ''}
        subtitle="Historique des achats et réparations"
        size="xl"
      >
        {historyLoading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
          </div>
        ) : viewTarget && history ? (
          <div className="space-y-6">
            {/* Customer info */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <InfoTile label="Email" value={viewTarget.email ?? '—'} icon={Mail} />
              <InfoTile label="Téléphone" value={viewTarget.phone ?? '—'} icon={Phone} />
              <InfoTile
                label="Total dépensé"
                value={viewTarget.total_spent.toLocaleString('fr-FR', { style: 'currency', currency: 'XOF' })}
                icon={ShoppingBag}
              />
            </div>

            {(viewTarget.neighborhood || viewTarget.address) && (
              <div className="flex items-center gap-2 text-sm text-slate-600">
                <MapPin className="w-4 h-4 text-slate-400" />
                {[viewTarget.neighborhood, viewTarget.address].filter(Boolean).join(' — ')}
              </div>
            )}

            {/* Sales history */}
            <div>
              <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 mb-3">
                <Receipt className="w-4 h-4 text-blue-600" />
                Achats ({history.sales.length})
              </h3>
              {history.sales.length === 0 ? (
                <p className="text-sm text-slate-400 py-4 text-center border border-dashed border-slate-200 rounded-lg">
                  Aucun achat enregistré.
                </p>
              ) : (
                <div className="rounded-lg border border-slate-200 overflow-hidden">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-slate-50 text-slate-500">
                        <th className="text-left px-3 py-2 font-medium">Facture</th>
                        <th className="text-left px-3 py-2 font-medium">Date</th>
                        <th className="text-center px-3 py-2 font-medium">Statut</th>
                        <th className="text-right px-3 py-2 font-medium">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {history.sales.map((sale) => (
                        <tr key={sale.id} className="border-t border-slate-100">
                          <td className="px-3 py-2 font-medium text-slate-900">
                            {sale.invoice_number}
                          </td>
                          <td className="px-3 py-2 text-slate-500">
                            <span className="flex items-center gap-1.5">
                              <Calendar className="w-3.5 h-3.5 text-slate-400" />
                              {new Date(sale.created_at).toLocaleDateString('fr-FR')}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-center">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                                sale.status === 'completed'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : sale.status === 'cancelled'
                                  ? 'bg-red-50 text-red-700'
                                  : 'bg-amber-50 text-amber-700'
                              }`}
                            >
                              {SALE_STATUS_LABELS[sale.status] ?? sale.status}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-right font-medium text-slate-900">
                            {sale.total.toLocaleString('fr-FR', { style: 'currency', currency: 'XOF' })}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Repairs history */}
            <div>
              <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 mb-3">
                <Wrench className="w-4 h-4 text-blue-600" />
                Réparations ({history.repairs.length})
              </h3>
              {history.repairs.length === 0 ? (
                <p className="text-sm text-slate-400 py-4 text-center border border-dashed border-slate-200 rounded-lg">
                  Aucune réparation enregistrée.
                </p>
              ) : (
                <div className="rounded-lg border border-slate-200 overflow-hidden">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-slate-50 text-slate-500">
                        <th className="text-left px-3 py-2 font-medium">Appareil</th>
                        <th className="text-left px-3 py-2 font-medium">Marque</th>
                        <th className="text-left px-3 py-2 font-medium">Problème</th>
                        <th className="text-center px-3 py-2 font-medium">Statut</th>
                        <th className="text-left px-3 py-2 font-medium">Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {history.repairs.map((repair) => (
                        <tr key={repair.id} className="border-t border-slate-100">
                          <td className="px-3 py-2 font-medium text-slate-900">
                            {repair.device}
                          </td>
                          <td className="px-3 py-2 text-slate-600">
                            {repair.brands?.name ?? '—'}
                          </td>
                          <td className="px-3 py-2 text-slate-500 max-w-[200px] truncate">
                            {repair.reported_issue ?? '—'}
                          </td>
                          <td className="px-3 py-2 text-center">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700">
                              {REPAIR_STATUS_LABELS[repair.status] ?? repair.status}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-slate-500">
                            {new Date(repair.created_at).toLocaleDateString('fr-FR')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Delete confirmation */}
      <ConfirmDialog
        open={!!deleteTarget}
        title="Supprimer le client"
        message={
          deleteTarget?.sales_count || deleteTarget?.repairs_count
            ? `Ce client a ${deleteTarget?.sales_count} achat(s) et ${deleteTarget?.repairs_count} réparation(s) associés. Les ventes et réparations ne seront pas supprimées mais perdront leur lien client. Voulez-vous continuer ?`
            : `Voulez-vous vraiment supprimer "${deleteTarget?.name}" ?`
        }
        confirmLabel="Supprimer"
        danger
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

function FormField({
  label,
  required,
  icon,
  children,
}: {
  label: string;
  required?: boolean;
  icon?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="flex items-center gap-1.5 text-sm font-medium text-slate-700 mb-1.5">
        {icon && <span className="text-slate-400">{icon}</span>}
        {label}
        {required && <span className="text-red-500">*</span>}
      </label>
      {children}
    </div>
  );
}

function InfoTile({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <div className="rounded-lg border border-slate-200 p-3">
      <div className="flex items-center gap-1.5 text-xs text-slate-400 uppercase tracking-wide mb-1">
        <Icon className="w-3.5 h-3.5" />
        {label}
      </div>
      <p className="text-sm font-medium text-slate-900 truncate">{value}</p>
    </div>
  );
}
