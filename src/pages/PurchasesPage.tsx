import { useState, useEffect, useCallback, useMemo, Fragment } from 'react';
import {
  Plus,
  Search,
  Trash2,
  Loader2,
  ShoppingCart,
  X,
  Save,
  Eye,
  Package,
  Calendar,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { Modal, ConfirmDialog } from '@/components/ui/Modal';
import { type Purchase, type PurchaseItem, type PurchaseStatus, PURCHASE_STATUSES } from '@/lib/types';

interface PurchaseWithRelations extends Purchase {
  suppliers?: { name: string } | null;
  purchase_items?: PurchaseItem[];
}

interface ProductOption {
  id: string;
  name: string;
  reference: string;
  purchase_price: number;
}

interface SupplierOption {
  id: string;
  name: string;
}

interface DraftItem {
  product_id: string;
  quantity: number;
  unit_price: number;
}

const STATUS_STYLES: Record<PurchaseStatus, string> = {
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  received: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  cancelled: 'bg-red-50 text-red-700 border-red-200',
};

export default function PurchasesPage() {
  const { isAdmin } = useAuth();
  const [purchases, setPurchases] = useState<PurchaseWithRelations[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<PurchaseStatus | 'all'>('all');

  const [createOpen, setCreateOpen] = useState(false);
  const [suppliers, setSuppliers] = useState<SupplierOption[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [draftSupplier, setDraftSupplier] = useState('');
  const [draftNotes, setDraftNotes] = useState('');
  const [draftItems, setDraftItems] = useState<DraftItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [viewTarget, setViewTarget] = useState<PurchaseWithRelations | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PurchaseWithRelations | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error } = await supabase
        .from('purchases')
        .select('*, suppliers(name), purchase_items(*, products(name, reference))')
        .order('created_at', { ascending: false });

      if (error) throw error;
      setPurchases((data || []) as PurchaseWithRelations[]);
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

  async function loadOptions() {
    const [supRes, prodRes] = await Promise.all([
      supabase.from('suppliers').select('id, name').order('name'),
      supabase.from('products').select('id, name, reference, purchase_price').order('name'),
    ]);
    if (supRes.data) setSuppliers(supRes.data as SupplierOption[]);
    if (prodRes.data) setProducts(prodRes.data as ProductOption[]);
  }

  const filtered = useMemo(() => {
    let result = purchases;
    if (statusFilter !== 'all') {
      result = result.filter((p) => p.status === statusFilter);
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(
        (p) =>
          p.reference.toLowerCase().includes(q) ||
          (p.suppliers?.name && p.suppliers.name.toLowerCase().includes(q))
      );
    }
    return result;
  }, [purchases, search, statusFilter]);

  function openCreate() {
    setDraftSupplier('');
    setDraftNotes('');
    setDraftItems([]);
    setFormError(null);
    setCreateOpen(true);
    loadOptions();
  }

  function addDraftItem() {
    setDraftItems([...draftItems, { product_id: '', quantity: 1, unit_price: 0 }]);
  }

  function updateDraftItem(index: number, field: keyof DraftItem, value: string | number) {
    const updated = [...draftItems];
    if (field === 'product_id') {
      updated[index].product_id = value as string;
      const prod = products.find((p) => p.id === value);
      if (prod) updated[index].unit_price = prod.purchase_price;
    } else if (field === 'quantity') {
      updated[index].quantity = Math.max(1, Number(value));
    } else if (field === 'unit_price') {
      updated[index].unit_price = Math.max(0, Number(value));
    }
    setDraftItems(updated);
  }

  function removeDraftItem(index: number) {
    setDraftItems(draftItems.filter((_, i) => i !== index));
  }

  const draftTotal = useMemo(
    () => draftItems.reduce((sum, item) => sum + item.quantity * item.unit_price, 0),
    [draftItems]
  );

  async function generateReference(): Promise<string> {
    const { count } = await supabase
      .from('purchases')
      .select('*', { count: 'exact', head: true });
    const next = (count ?? 0) + 1;
    return `PO-${String(next).padStart(4, '0')}`;
  }

  async function handleCreate() {
    setFormError(null);
    if (!draftSupplier) {
      setFormError('Veuillez sélectionner un fournisseur.');
      return;
    }
    if (draftItems.length === 0) {
      setFormError('Veuillez ajouter au moins un produit.');
      return;
    }
    if (draftItems.some((item) => !item.product_id)) {
      setFormError('Veuillez sélectionner un produit pour chaque ligne.');
      return;
    }

    setSaving(true);
    try {
      const reference = await generateReference();
      const total = draftItems.reduce(
        (sum, item) => sum + item.quantity * item.unit_price,
        0
      );

      const { data: purchase, error: purchaseError } = await supabase
        .from('purchases')
        .insert({
          reference,
          supplier_id: draftSupplier,
          status: 'pending',
          total,
          notes: draftNotes.trim() || null,
        })
        .select()
        .single();

      if (purchaseError) throw purchaseError;

      const items = draftItems.map((item) => ({
        purchase_id: purchase.id,
        product_id: item.product_id,
        quantity: item.quantity,
        unit_price: item.unit_price,
        line_total: item.quantity * item.unit_price,
      }));

      const { error: itemsError } = await supabase.from('purchase_items').insert(items);
      if (itemsError) throw itemsError;

      setCreateOpen(false);
      fetchData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur lors de la création';
      setFormError(msg);
    } finally {
      setSaving(false);
    }
  }

  async function handleReceive(purchase: PurchaseWithRelations) {
    if (!purchase.purchase_items || purchase.purchase_items.length === 0) return;
    setLoading(true);
    try {
      for (const item of purchase.purchase_items) {
        const { data: prod } = await supabase
          .from('products')
          .select('quantity')
          .eq('id', item.product_id)
          .single();
        const newQty = (prod?.quantity ?? 0) + item.quantity;
        await supabase.from('products').update({ quantity: newQty }).eq('id', item.product_id);

        await supabase.from('stock_movements').insert({
          product_id: item.product_id,
          movement_type: 'in',
          quantity: item.quantity,
          reason: `Réception commande ${purchase.reference}`,
          reference_type: 'purchase',
          reference_id: purchase.id,
        });
      }

      await supabase.from('purchases').update({ status: 'received' }).eq('id', purchase.id);
      fetchData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur lors de la réception';
      setError(msg);
      setLoading(false);
    }
  }

  async function handleCancel(purchase: PurchaseWithRelations) {
    const { error } = await supabase
      .from('purchases')
      .update({ status: 'cancelled' })
      .eq('id', purchase.id);
    if (error) {
      setError(error.message);
      return;
    }
    fetchData();
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    const { error } = await supabase.from('purchases').delete().eq('id', deleteTarget.id);
    setDeleting(false);
    if (error) {
      setError(error.message);
      return;
    }
    setDeleteTarget(null);
    fetchData();
  }

  function toggleRow(id: string) {
    const next = new Set(expandedRows);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setExpandedRows(next);
  }

  const statusCounts = useMemo(() => {
    const counts = { pending: 0, received: 0, cancelled: 0 };
    purchases.forEach((p) => {
      counts[p.status] = (counts[p.status] ?? 0) + 1;
    });
    return counts;
  }, [purchases]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Achats</h1>
          <p className="text-slate-500 mt-1">
            {purchases.length} commande{purchases.length > 1 ? 's' : ''} d'achat
          </p>
        </div>
        <button
          onClick={openCreate}
          className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 transition shadow-lg shadow-blue-600/20"
        >
          <Plus className="w-4 h-4" />
          Nouvelle commande
        </button>
      </div>

      {/* Stats cards */}
      <div className="grid grid-cols-3 gap-3">
        <StatusCard label="En attente" count={statusCounts.pending} color="amber" />
        <StatusCard label="Reçues" count={statusCounts.received} color="emerald" />
        <StatusCard label="Annulées" count={statusCounts.cancelled} color="red" />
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
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher par référence ou fournisseur..."
            className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
          />
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <FilterChip active={statusFilter === 'all'} onClick={() => setStatusFilter('all')}>
            Toutes ({purchases.length})
          </FilterChip>
          {(Object.keys(PURCHASE_STATUSES) as PurchaseStatus[]).map((status) => (
            <FilterChip
              key={status}
              active={statusFilter === status}
              onClick={() => setStatusFilter(status)}
            >
              {PURCHASE_STATUSES[status]} ({statusCounts[status]})
            </FilterChip>
          ))}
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
            <ShoppingCart className="w-12 h-12 mb-3" />
            <p className="text-sm">Aucune commande trouvée.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/50">
                  <th className="text-left px-4 py-3 font-medium text-slate-600 w-8" />
                  <th className="text-left px-4 py-3 font-medium text-slate-600">Référence</th>
                  <th className="text-left px-4 py-3 font-medium text-slate-600">Fournisseur</th>
                  <th className="text-left px-4 py-3 font-medium text-slate-600">Date</th>
                  <th className="text-right px-4 py-3 font-medium text-slate-600">Total</th>
                  <th className="text-center px-4 py-3 font-medium text-slate-600">Statut</th>
                  <th className="text-center px-4 py-3 font-medium text-slate-600">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((purchase) => (
                  <Fragment key={purchase.id}>
                    <tr
                      className="border-b border-slate-50 hover:bg-slate-50/50 transition"
                    >
                      <td className="px-4 py-3">
                        <button
                          onClick={() => toggleRow(purchase.id)}
                          className="p-1 rounded hover:bg-slate-100 transition"
                        >
                          {expandedRows.has(purchase.id) ? (
                            <ChevronUp className="w-4 h-4 text-slate-400" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-slate-400" />
                          )}
                        </button>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {purchase.reference}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {purchase.suppliers?.name ?? '—'}
                      </td>
                      <td className="px-4 py-3 text-slate-500">
                        <span className="flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-slate-400" />
                          {new Date(purchase.created_at).toLocaleDateString('fr-FR')}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-slate-900">
                        {purchase.total.toLocaleString('fr-FR', {
                          style: 'currency',
                          currency: 'XOF',
                        })}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border ${STATUS_STYLES[purchase.status]}`}
                        >
                          {PURCHASE_STATUSES[purchase.status]}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            onClick={() => setViewTarget(purchase)}
                            className="p-2 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition"
                            title="Voir le détail"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {purchase.status === 'pending' && (
                            <button
                              onClick={() => handleReceive(purchase)}
                              className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 transition"
                            >
                              Recevoir
                            </button>
                          )}
                          {purchase.status === 'pending' && (
                            <button
                              onClick={() => handleCancel(purchase)}
                              className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-amber-700 bg-amber-50 hover:bg-amber-100 transition"
                            >
                              Annuler
                            </button>
                          )}
                          {isAdmin && (
                            <button
                              onClick={() => setDeleteTarget(purchase)}
                              className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition"
                              title="Supprimer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                    {expandedRows.has(purchase.id) && purchase.purchase_items && (
                      <tr className="bg-slate-50/30">
                        <td />
                        <td colSpan={6} className="px-4 py-3">
                          <div className="rounded-lg border border-slate-200 overflow-hidden">
                            <table className="w-full text-xs">
                              <thead>
                                <tr className="bg-slate-100/50 text-slate-500">
                                  <th className="text-left px-3 py-2 font-medium">Produit</th>
                                  <th className="text-left px-3 py-2 font-medium">Référence</th>
                                  <th className="text-right px-3 py-2 font-medium">Qté</th>
                                  <th className="text-right px-3 py-2 font-medium">Prix unit.</th>
                                  <th className="text-right px-3 py-2 font-medium">Total</th>
                                </tr>
                              </thead>
                              <tbody>
                                {purchase.purchase_items.map((item) => (
                                  <tr key={item.id} className="border-t border-slate-100">
                                    <td className="px-3 py-2 text-slate-700">
                                      {item.products?.name ?? '—'}
                                    </td>
                                    <td className="px-3 py-2 text-slate-500">
                                      {item.products?.reference ?? '—'}
                                    </td>
                                    <td className="px-3 py-2 text-right text-slate-700">
                                      {item.quantity}
                                    </td>
                                    <td className="px-3 py-2 text-right text-slate-600">
                                      {item.unit_price.toLocaleString('fr-FR', {
                                        style: 'currency',
                                        currency: 'XOF',
                                      })}
                                    </td>
                                    <td className="px-3 py-2 text-right font-medium text-slate-900">
                                      {item.line_total.toLocaleString('fr-FR', {
                                        style: 'currency',
                                        currency: 'XOF',
                                      })}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Nouvelle commande d'achat"
        size="xl"
      >
        <div className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Fournisseur <span className="text-red-500">*</span>
              </label>
              <select
                value={draftSupplier}
                onChange={(e) => setDraftSupplier(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition bg-white"
              >
                <option value="">Sélectionner...</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Notes</label>
              <input
                type="text"
                value={draftNotes}
                onChange={(e) => setDraftNotes(e.target.value)}
                placeholder="Notes optionnelles..."
                className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
              />
            </div>
          </div>

          {/* Items */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="block text-sm font-medium text-slate-700">
                Produits <span className="text-red-500">*</span>
              </label>
              <button
                onClick={addDraftItem}
                className="flex items-center gap-1 text-sm text-blue-600 hover:text-blue-700 font-medium"
              >
                <Plus className="w-4 h-4" />
                Ajouter une ligne
              </button>
            </div>
            {draftItems.length === 0 ? (
              <div className="text-center py-8 text-slate-400 text-sm border border-dashed border-slate-200 rounded-lg">
                <Package className="w-8 h-8 mx-auto mb-2" />
                Aucun produit ajouté
              </div>
            ) : (
              <div className="space-y-2">
                {draftItems.map((item, index) => (
                  <div key={index} className="flex items-center gap-2">
                    <select
                      value={item.product_id}
                      onChange={(e) => updateDraftItem(index, 'product_id', e.target.value)}
                      className="flex-1 px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition bg-white"
                    >
                      <option value="">Sélectionner un produit...</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.reference})
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      value={item.quantity}
                      onChange={(e) => updateDraftItem(index, 'quantity', e.target.value)}
                      className="w-20 px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                      placeholder="Qté"
                    />
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={item.unit_price}
                      onChange={(e) => updateDraftItem(index, 'unit_price', e.target.value)}
                      className="w-28 px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                      placeholder="Prix"
                    />
                    <span className="text-sm font-medium text-slate-700 w-24 text-right">
                      {(item.quantity * item.unit_price).toLocaleString('fr-FR', {
                        style: 'currency',
                        currency: 'XOF',
                      })}
                    </span>
                    <button
                      onClick={() => removeDraftItem(index)}
                      className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Total */}
          <div className="flex items-center justify-between pt-3 border-t border-slate-100">
            <span className="text-sm font-medium text-slate-600">Total</span>
            <span className="text-lg font-bold text-slate-900">
              {draftTotal.toLocaleString('fr-FR', { style: 'currency', currency: 'XOF' })}
            </span>
          </div>

          <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2.5 rounded-lg text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 transition"
            >
              Annuler
            </button>
            <button
              onClick={handleCreate}
              disabled={saving}
              className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 transition"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Créer la commande
            </button>
          </div>
        </div>
      </Modal>

      {/* View modal */}
      <Modal
        open={!!viewTarget}
        onClose={() => setViewTarget(null)}
        title={`Commande ${viewTarget?.reference ?? ''}`}
        size="lg"
      >
        {viewTarget && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-slate-400 uppercase tracking-wide">Fournisseur</p>
                <p className="text-sm font-medium text-slate-900 mt-0.5">
                  {viewTarget.suppliers?.name ?? '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400 uppercase tracking-wide">Date</p>
                <p className="text-sm font-medium text-slate-900 mt-0.5">
                  {new Date(viewTarget.created_at).toLocaleDateString('fr-FR', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400 uppercase tracking-wide">Statut</p>
                <span
                  className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border mt-0.5 ${STATUS_STYLES[viewTarget.status]}`}
                >
                  {PURCHASE_STATUSES[viewTarget.status]}
                </span>
              </div>
              <div>
                <p className="text-xs text-slate-400 uppercase tracking-wide">Total</p>
                <p className="text-sm font-bold text-slate-900 mt-0.5">
                  {viewTarget.total.toLocaleString('fr-FR', {
                    style: 'currency',
                    currency: 'XOF',
                  })}
                </p>
              </div>
            </div>

            {viewTarget.notes && (
              <div>
                <p className="text-xs text-slate-400 uppercase tracking-wide">Notes</p>
                <p className="text-sm text-slate-600 mt-0.5">{viewTarget.notes}</p>
              </div>
            )}

            <div>
              <p className="text-xs text-slate-400 uppercase tracking-wide mb-2">Produits</p>
              <div className="rounded-lg border border-slate-200 overflow-hidden">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-slate-500">
                      <th className="text-left px-3 py-2 font-medium">Produit</th>
                      <th className="text-right px-3 py-2 font-medium">Qté</th>
                      <th className="text-right px-3 py-2 font-medium">Prix unit.</th>
                      <th className="text-right px-3 py-2 font-medium">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {viewTarget.purchase_items?.map((item) => (
                      <tr key={item.id} className="border-t border-slate-100">
                        <td className="px-3 py-2 text-slate-700">
                          {item.products?.name ?? '—'}
                        </td>
                        <td className="px-3 py-2 text-right text-slate-700">
                          {item.quantity}
                        </td>
                        <td className="px-3 py-2 text-right text-slate-600">
                          {item.unit_price.toLocaleString('fr-FR', {
                            style: 'currency',
                            currency: 'XOF',
                          })}
                        </td>
                        <td className="px-3 py-2 text-right font-medium text-slate-900">
                          {item.line_total.toLocaleString('fr-FR', {
                            style: 'currency',
                            currency: 'XOF',
                          })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Delete confirmation */}
      <ConfirmDialog
        open={!!deleteTarget}
        title="Supprimer la commande"
        message={`Voulez-vous vraiment supprimer la commande "${deleteTarget?.reference}" ?`}
        confirmLabel="Supprimer"
        danger
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

function StatusCard({
  label,
  count,
  color,
}: {
  label: string;
  count: number;
  color: 'amber' | 'emerald' | 'red';
}) {
  const styles = {
    amber: 'bg-amber-50 text-amber-700 border-amber-200',
    emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    red: 'bg-red-50 text-red-700 border-red-200',
  };
  return (
    <div className={`rounded-xl border p-4 ${styles[color]}`}>
      <p className="text-xs font-medium uppercase tracking-wide opacity-80">{label}</p>
      <p className="text-2xl font-bold mt-1">{count}</p>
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
        active
          ? 'bg-blue-600 text-white'
          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
      }`}
    >
      {children}
    </button>
  );
}
