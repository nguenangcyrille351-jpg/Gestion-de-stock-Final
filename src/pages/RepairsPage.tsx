import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  Loader2,
  Wrench,
  X,
  Save,
  User,
  Calendar,
  Eye,
  ArrowRight,
  Clock,
  CheckCircle2,
  Package,
  Smartphone,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { Modal, ConfirmDialog } from '@/components/ui/Modal';
import { type Repair, type RepairStatus, type Customer, type Brand } from '@/lib/types';

const STATUS_ORDER: RepairStatus[] = ['received', 'diagnostic', 'repairing', 'completed', 'delivered'];

const STATUS_META: Record<RepairStatus, { label: string; color: string; dot: string; icon: React.ComponentType<{ className?: string }> }> = {
  received: { label: 'Reçu', color: 'bg-slate-100 text-slate-700 border-slate-200', dot: 'bg-slate-400', icon: Package },
  diagnostic: { label: 'Diagnostic', color: 'bg-blue-50 text-blue-700 border-blue-200', dot: 'bg-blue-500', icon: Search },
  repairing: { label: 'Réparation', color: 'bg-amber-50 text-amber-700 border-amber-200', dot: 'bg-amber-500', icon: Wrench },
  completed: { label: 'Terminé', color: 'bg-emerald-50 text-emerald-700 border-emerald-200', dot: 'bg-emerald-500', icon: CheckCircle2 },
  delivered: { label: 'Livré', color: 'bg-violet-50 text-violet-700 border-violet-200', dot: 'bg-violet-500', icon: ArrowRight },
};

const inputCls =
  'w-full px-3 py-2.5 rounded-lg border border-slate-200 bg-white text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition text-sm';

interface RepairForm {
  customer_id: string;
  device: string;
  brand_id: string;
  model: string;
  serial_number: string;
  reported_issue: string;
  diagnosis: string;
  replaced_parts: string;
  technician: string;
  cost: number;
  status: RepairStatus;
}

const EMPTY_FORM: RepairForm = {
  customer_id: '',
  device: '',
  brand_id: '',
  model: '',
  serial_number: '',
  reported_issue: '',
  diagnosis: '',
  replaced_parts: '',
  technician: '',
  cost: 0,
  status: 'received',
};

export default function RepairsPage() {
  const { isAdmin } = useAuth();
  const [repairs, setRepairs] = useState<Repair[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<RepairStatus | 'all'>('all');
  const [viewMode, setViewMode] = useState<'board' | 'list'>('board');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Repair | null>(null);
  const [form, setForm] = useState<RepairForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [viewTarget, setViewTarget] = useState<Repair | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Repair | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [repairsRes, custRes, brandRes] = await Promise.all([
        supabase
          .from('repairs')
          .select('*, customers(name), brands(name)')
          .order('created_at', { ascending: false }),
        supabase.from('customers').select('*').order('name'),
        supabase.from('brands').select('*').order('name'),
      ]);

      if (repairsRes.error) throw repairsRes.error;
      if (custRes.error) throw custRes.error;
      if (brandRes.error) throw brandRes.error;

      setRepairs((repairsRes.data || []) as Repair[]);
      setCustomers((custRes.data || []) as Customer[]);
      setBrands((brandRes.data || []) as Brand[]);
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

  const filteredRepairs = useMemo(() => {
    let result = repairs;
    if (statusFilter !== 'all') {
      result = result.filter((r) => r.status === statusFilter);
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(
        (r) =>
          r.device.toLowerCase().includes(q) ||
          (r.model && r.model.toLowerCase().includes(q)) ||
          (r.serial_number && r.serial_number.toLowerCase().includes(q)) ||
          (r.customers?.name && r.customers.name.toLowerCase().includes(q)) ||
          (r.technician && r.technician.toLowerCase().includes(q))
      );
    }
    return result;
  }, [repairs, search, statusFilter]);

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    STATUS_ORDER.forEach((s) => {
      counts[s] = repairs.filter((r) => r.status === s).length;
    });
    return counts;
  }, [repairs]);

  const repairsByStatus = useMemo(() => {
    const map: Record<RepairStatus, Repair[]> = {
      received: [],
      diagnostic: [],
      repairing: [],
      completed: [],
      delivered: [],
    };
    filteredRepairs.forEach((r) => {
      map[r.status]?.push(r);
    });
    return map;
  }, [filteredRepairs]);

  function openAdd() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setModalOpen(true);
  }

  function openEdit(repair: Repair) {
    setEditing(repair);
    setForm({
      customer_id: repair.customer_id ?? '',
      device: repair.device,
      brand_id: repair.brand_id ?? '',
      model: repair.model ?? '',
      serial_number: repair.serial_number ?? '',
      reported_issue: repair.reported_issue ?? '',
      diagnosis: repair.diagnosis ?? '',
      replaced_parts: repair.replaced_parts ?? '',
      technician: repair.technician ?? '',
      cost: repair.cost,
      status: repair.status,
    });
    setFormError(null);
    setModalOpen(true);
  }

  async function handleSave() {
    setFormError(null);
    if (!form.device.trim()) {
      setFormError('L\'appareil est obligatoire.');
      return;
    }
    if (!form.reported_issue.trim()) {
      setFormError('Le problème signalé est obligatoire.');
      return;
    }

    setSaving(true);
    const payload = {
      customer_id: form.customer_id || null,
      device: form.device.trim(),
      brand_id: form.brand_id || null,
      model: form.model.trim() || null,
      serial_number: form.serial_number.trim() || null,
      reported_issue: form.reported_issue.trim(),
      diagnosis: form.diagnosis.trim() || null,
      replaced_parts: form.replaced_parts.trim() || null,
      technician: form.technician.trim() || null,
      cost: form.cost,
      status: form.status,
      updated_at: new Date().toISOString(),
    };

    let result;
    if (editing) {
      result = await supabase.from('repairs').update(payload).eq('id', editing.id);
    } else {
      result = await supabase.from('repairs').insert(payload);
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

  async function handleAdvanceStatus(repair: Repair) {
    const currentIndex = STATUS_ORDER.indexOf(repair.status);
    if (currentIndex >= STATUS_ORDER.length - 1) return;
    const nextStatus = STATUS_ORDER[currentIndex + 1];
    const { error } = await supabase
      .from('repairs')
      .update({ status: nextStatus, updated_at: new Date().toISOString() })
      .eq('id', repair.id);
    if (error) {
      setError(error.message);
      return;
    }
    fetchData();
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    const { error } = await supabase.from('repairs').delete().eq('id', deleteTarget.id);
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
          <h1 className="text-2xl font-bold text-slate-900">Dépannage</h1>
          <p className="text-slate-500 mt-1">
            {repairs.length} réparation{repairs.length > 1 ? 's' : ''} ·{' '}
            <span className="font-medium text-amber-600">{statusCounts.repairing} en cours</span>
          </p>
        </div>
        <button
          onClick={openAdd}
          className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 transition shadow-lg shadow-blue-600/20"
        >
          <Plus className="w-4 h-4" />
          Nouvelle réparation
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {STATUS_ORDER.map((status) => {
          const meta = STATUS_META[status];
          const Icon = meta.icon;
          return (
            <button
              key={status}
              onClick={() => setStatusFilter(statusFilter === status ? 'all' : status)}
              className={`rounded-xl border p-4 text-left transition ${statusFilter === status ? 'ring-2 ring-blue-500 ring-offset-1' : ''} ${meta.color}`}
            >
              <div className="flex items-center justify-between">
                <Icon className="w-5 h-5" />
                <span className="text-2xl font-bold">{statusCounts[status] ?? 0}</span>
              </div>
              <p className="text-xs font-medium uppercase tracking-wide mt-1 opacity-80">{meta.label}</p>
            </button>
          );
        })}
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
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <div className="flex items-center gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher par appareil, client, technicien..."
              className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
            />
          </div>
          <div className="flex items-center gap-1 bg-slate-100 rounded-lg p-1">
            <button
              onClick={() => setViewMode('board')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition ${viewMode === 'board' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}
            >
              Tableau
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition ${viewMode === 'list' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}
            >
              Liste
            </button>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <FilterChip active={statusFilter === 'all'} onClick={() => setStatusFilter('all')}>
            Toutes ({repairs.length})
          </FilterChip>
          {STATUS_ORDER.map((status) => (
            <FilterChip
              key={status}
              active={statusFilter === status}
              onClick={() => setStatusFilter(status)}
            >
              {STATUS_META[status].label} ({statusCounts[status] ?? 0})
            </FilterChip>
          ))}
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
        </div>
      ) : filteredRepairs.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 flex flex-col items-center justify-center py-16 text-slate-400">
          <Wrench className="w-12 h-12 mb-3" />
          <p className="text-sm">Aucune réparation trouvée.</p>
        </div>
      ) : viewMode === 'board' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4">
          {STATUS_ORDER.map((status) => {
            const meta = STATUS_META[status];
            const items = repairsByStatus[status];
            return (
              <div key={status} className="flex flex-col gap-3">
                <div className={`flex items-center justify-between px-3 py-2 rounded-lg border ${meta.color}`}>
                  <span className="flex items-center gap-2 text-sm font-semibold">
                    <span className={`w-2 h-2 rounded-full ${meta.dot}`} />
                    {meta.label}
                  </span>
                  <span className="text-xs font-bold">{items.length}</span>
                </div>
                <div className="space-y-2 min-h-[60px]">
                  {items.map((repair) => (
                    <RepairCard
                      key={repair.id}
                      repair={repair}
                      onView={() => setViewTarget(repair)}
                      onEdit={() => openEdit(repair)}
                      onAdvance={() => handleAdvanceStatus(repair)}
                      canAdvance={status !== 'delivered'}
                    />
                  ))}
                  {items.length === 0 && (
                    <p className="text-xs text-slate-300 text-center py-4">Vide</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/50">
                  <th className="text-left px-4 py-3 font-medium text-slate-600">Appareil</th>
                  <th className="text-left px-4 py-3 font-medium text-slate-600">Client</th>
                  <th className="text-left px-4 py-3 font-medium text-slate-600">Technicien</th>
                  <th className="text-right px-4 py-3 font-medium text-slate-600">Coût</th>
                  <th className="text-center px-4 py-3 font-medium text-slate-600">Statut</th>
                  <th className="text-left px-4 py-3 font-medium text-slate-600">Date</th>
                  <th className="text-center px-4 py-3 font-medium text-slate-600">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredRepairs.map((repair) => {
                  const meta = STATUS_META[repair.status];
                  return (
                    <tr key={repair.id} className="border-b border-slate-50 hover:bg-slate-50/50 transition">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center flex-shrink-0">
                            <Smartphone className="w-4 h-4 text-blue-600" />
                          </div>
                          <div>
                            <p className="font-medium text-slate-900">{repair.device}</p>
                            {repair.model && (
                              <p className="text-xs text-slate-500">{repair.model}</p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{repair.customers?.name ?? '—'}</td>
                      <td className="px-4 py-3 text-slate-600">{repair.technician ?? '—'}</td>
                      <td className="px-4 py-3 text-right font-medium text-slate-900">
                        {repair.cost.toLocaleString('fr-FR', { style: 'currency', currency: 'XOF' })}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border ${meta.color}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${meta.dot}`} />
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-500">
                        <span className="flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-slate-400" />
                          {new Date(repair.created_at).toLocaleDateString('fr-FR')}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            onClick={() => setViewTarget(repair)}
                            className="p-2 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition"
                            title="Voir le détail"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => openEdit(repair)}
                            className="p-2 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition"
                            title="Modifier"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          {isAdmin && (
                            <button
                              onClick={() => setDeleteTarget(repair)}
                              className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition"
                              title="Supprimer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create/Edit modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Modifier la réparation' : 'Nouvelle réparation'}
        size="xl"
      >
        <div className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
              {formError}
            </div>
          )}

          {/* Customer + Device */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Client" icon={<User className="w-4 h-4" />}>
              <select
                value={form.customer_id}
                onChange={(e) => setForm({ ...form, customer_id: e.target.value })}
                className={inputCls}
              >
                <option value="">Sans client</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Appareil" required icon={<Smartphone className="w-4 h-4" />}>
              <input
                type="text"
                value={form.device}
                onChange={(e) => setForm({ ...form, device: e.target.value })}
                placeholder="iPhone 13, Samsung Galaxy S22..."
                className={inputCls}
              />
            </FormField>
          </div>

          {/* Brand + Model + Serial */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormField label="Marque">
              <select
                value={form.brand_id}
                onChange={(e) => setForm({ ...form, brand_id: e.target.value })}
                className={inputCls}
              >
                <option value="">—</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Modèle">
              <input
                type="text"
                value={form.model}
                onChange={(e) => setForm({ ...form, model: e.target.value })}
                placeholder="Modèle"
                className={inputCls}
              />
            </FormField>
            <FormField label="Numéro de série">
              <input
                type="text"
                value={form.serial_number}
                onChange={(e) => setForm({ ...form, serial_number: e.target.value })}
                placeholder="SN / IMEI"
                className={inputCls}
              />
            </FormField>
          </div>

          {/* Reported issue */}
          <FormField label="Problème signalé" required>
            <textarea
              value={form.reported_issue}
              onChange={(e) => setForm({ ...form, reported_issue: e.target.value })}
              rows={2}
              placeholder="Description du problème par le client..."
              className={`${inputCls} resize-none`}
            />
          </FormField>

          {/* Diagnosis + Replaced parts */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Diagnostic">
              <textarea
                value={form.diagnosis}
                onChange={(e) => setForm({ ...form, diagnosis: e.target.value })}
                rows={2}
                placeholder="Diagnostic technique..."
                className={`${inputCls} resize-none`}
              />
            </FormField>
            <FormField label="Pièces remplacées">
              <textarea
                value={form.replaced_parts}
                onChange={(e) => setForm({ ...form, replaced_parts: e.target.value })}
                rows={2}
                placeholder="Écran, batterie, connecteur..."
                className={`${inputCls} resize-none`}
              />
            </FormField>
          </div>

          {/* Technician + Cost + Status */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormField label="Technicien" icon={<Wrench className="w-4 h-4" />}>
              <input
                type="text"
                value={form.technician}
                onChange={(e) => setForm({ ...form, technician: e.target.value })}
                placeholder="Nom du technicien"
                className={inputCls}
              />
            </FormField>
            <FormField label="Coût (FCFA)">
              <input
                type="number"
                min={0}
                step="0.01"
                value={form.cost}
                onChange={(e) => setForm({ ...form, cost: Math.max(0, Number(e.target.value)) })}
                className={inputCls}
              />
            </FormField>
            <FormField label="Statut">
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as RepairStatus })}
                className={inputCls}
              >
                {STATUS_ORDER.map((status) => (
                  <option key={status} value={status}>
                    {STATUS_META[status].label}
                  </option>
                ))}
              </select>
            </FormField>
          </div>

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

      {/* View modal */}
      <Modal
        open={!!viewTarget}
        onClose={() => setViewTarget(null)}
        title="Détail de la réparation"
        size="lg"
      >
        {viewTarget && (
          <div className="space-y-4">
            <div className="flex items-center gap-3 p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="w-10 h-10 rounded-lg bg-blue-50 flex items-center justify-center">
                <Smartphone className="w-5 h-5 text-blue-600" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900">{viewTarget.device}</p>
                <p className="text-xs text-slate-500">
                  {viewTarget.brands?.name ?? '—'} · {viewTarget.model ?? '—'}
                </p>
              </div>
              <div className="ml-auto">
                <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border ${STATUS_META[viewTarget.status].color}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${STATUS_META[viewTarget.status].dot}`} />
                  {STATUS_META[viewTarget.status].label}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <InfoTile label="Client" value={viewTarget.customers?.name ?? '—'} icon={User} />
              <InfoTile label="Technicien" value={viewTarget.technician ?? '—'} icon={Wrench} />
              <InfoTile label="N° de série" value={viewTarget.serial_number ?? '—'} icon={Package} />
              <InfoTile
                label="Coût"
                value={viewTarget.cost.toLocaleString('fr-FR', { style: 'currency', currency: 'XOF' })}
                icon={Clock}
              />
            </div>

            {viewTarget.reported_issue && (
              <div>
                <p className="text-xs text-slate-400 uppercase tracking-wide mb-1">Problème signalé</p>
                <p className="text-sm text-slate-700 p-3 rounded-lg bg-slate-50 border border-slate-200">
                  {viewTarget.reported_issue}
                </p>
              </div>
            )}
            {viewTarget.diagnosis && (
              <div>
                <p className="text-xs text-slate-400 uppercase tracking-wide mb-1">Diagnostic</p>
                <p className="text-sm text-slate-700 p-3 rounded-lg bg-blue-50 border border-blue-200">
                  {viewTarget.diagnosis}
                </p>
              </div>
            )}
            {viewTarget.replaced_parts && (
              <div>
                <p className="text-xs text-slate-400 uppercase tracking-wide mb-1">Pièces remplacées</p>
                <p className="text-sm text-slate-700 p-3 rounded-lg bg-emerald-50 border border-emerald-200">
                  {viewTarget.replaced_parts}
                </p>
              </div>
            )}

            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <p className="text-xs text-slate-400">
                Créée le {new Date(viewTarget.created_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}
              </p>
              {viewTarget.status !== 'delivered' && (
                <button
                  onClick={() => {
                    handleAdvanceStatus(viewTarget);
                    setViewTarget(null);
                  }}
                  className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 transition"
                >
                  Passer à: {STATUS_META[STATUS_ORDER[STATUS_ORDER.indexOf(viewTarget.status) + 1]].label}
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Delete confirmation */}
      <ConfirmDialog
        open={!!deleteTarget}
        title="Supprimer la réparation"
        message={`Voulez-vous vraiment supprimer la réparation de "${deleteTarget?.device}" ?`}
        confirmLabel="Supprimer"
        danger
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

function RepairCard({
  repair,
  onView,
  onEdit,
  onAdvance,
  canAdvance,
}: {
  repair: Repair;
  onView: () => void;
  onEdit: () => void;
  onAdvance: () => void;
  canAdvance: boolean;
}) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-2 hover:shadow-md transition group">
      <div className="flex items-start justify-between">
        <button onClick={onView} className="flex items-center gap-2 text-left flex-1 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center flex-shrink-0">
            <Smartphone className="w-4 h-4 text-blue-600" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-900 truncate">{repair.device}</p>
            <p className="text-xs text-slate-500 truncate">{repair.customers?.name ?? '—'}</p>
          </div>
        </button>
        <button
          onClick={onEdit}
          className="p-1.5 rounded-lg text-slate-300 hover:text-blue-600 hover:bg-blue-50 transition opacity-0 group-hover:opacity-100"
        >
          <Pencil className="w-3.5 h-3.5" />
        </button>
      </div>
      {repair.technician && (
        <p className="text-xs text-slate-500 flex items-center gap-1.5">
          <Wrench className="w-3 h-3 text-slate-400" />
          {repair.technician}
        </p>
      )}
      <div className="flex items-center justify-between pt-1 border-t border-slate-100">
        <span className="text-xs font-medium text-slate-700">
          {repair.cost.toLocaleString('fr-FR', { style: 'currency', currency: 'XOF' })}
        </span>
        {canAdvance && (
          <button
            onClick={onAdvance}
            className="flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700 transition"
          >
            Avancer <ArrowRight className="w-3 h-3" />
          </button>
        )}
      </div>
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
        active ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
      }`}
    >
      {children}
    </button>
  );
}
