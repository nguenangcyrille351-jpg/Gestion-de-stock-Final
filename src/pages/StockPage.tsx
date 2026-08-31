import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Search,
  Loader2,
  Boxes,
  X,
  Save,
  ArrowDownToLine,
  ArrowUpFromLine,
  SlidersHorizontal,
  AlertTriangle,
  CheckCircle2,
  Package,
  History,
  TrendingDown,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { Modal } from '@/components/ui/Modal';
import { type Product, type StockMovement } from '@/lib/types';

type Tab = 'overview' | 'movements';

interface ProductStock extends Product {
  stock_status: 'ok' | 'low' | 'out';
}

export default function StockPage() {
  const { isAdmin, isMagasinier } = useAuth();
  const canAdjust = isAdmin || isMagasinier;

  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [products, setProducts] = useState<ProductStock[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [search, setSearch] = useState('');
  const [stockFilter, setStockFilter] = useState<'all' | 'low' | 'out'>('all');

  const [adjustProduct, setAdjustProduct] = useState<ProductStock | null>(null);
  const [adjustType, setAdjustType] = useState<'in' | 'out' | 'adjust'>('in');
  const [adjustQty, setAdjustQty] = useState(1);
  const [adjustReason, setAdjustReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [prodRes, moveRes] = await Promise.all([
        supabase
          .from('products')
          .select('*, categories(name), brands(name), suppliers(name)')
          .order('name', { ascending: true }),
        supabase
          .from('stock_movements')
          .select('*, products(name, reference)')
          .order('created_at', { ascending: false })
          .limit(100),
      ]);

      if (prodRes.error) throw prodRes.error;
      if (moveRes.error) throw moveRes.error;

      const withStatus = (prodRes.data || []).map((p) => {
        let stock_status: 'ok' | 'low' | 'out' = 'ok';
        if (p.quantity <= 0) stock_status = 'out';
        else if (p.quantity <= p.min_threshold) stock_status = 'low';
        return { ...p, stock_status } as ProductStock;
      });

      setProducts(withStatus);
      setMovements((moveRes.data || []) as StockMovement[]);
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

  const stats = useMemo(() => {
    const totalProducts = products.length;
    const totalUnits = products.reduce((sum, p) => sum + p.quantity, 0);
    const lowStock = products.filter((p) => p.stock_status === 'low').length;
    const outStock = products.filter((p) => p.stock_status === 'out').length;
    const stockValue = products.reduce(
      (sum, p) => sum + p.quantity * p.purchase_price,
      0
    );
    return { totalProducts, totalUnits, lowStock, outStock, stockValue };
  }, [products]);

  const filteredProducts = useMemo(() => {
    let result = products;
    if (stockFilter === 'low') result = result.filter((p) => p.stock_status === 'low');
    else if (stockFilter === 'out') result = result.filter((p) => p.stock_status === 'out');
    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.reference.toLowerCase().includes(q) ||
          (p.barcode && p.barcode.toLowerCase().includes(q))
      );
    }
    return result;
  }, [products, search, stockFilter]);

  function openAdjust(product: ProductStock, type: 'in' | 'out' | 'adjust') {
    setAdjustProduct(product);
    setAdjustType(type);
    setAdjustQty(1);
    setAdjustReason('');
    setFormError(null);
  }

  async function handleAdjust() {
    if (!adjustProduct) return;
    setFormError(null);

    if (adjustQty <= 0) {
      setFormError('La quantité doit être supérieure à 0.');
      return;
    }
    if (adjustType === 'out' && adjustQty > adjustProduct.quantity) {
      setFormError(`Stock insuffisant. Disponible: ${adjustProduct.quantity}`);
      return;
    }

    setSaving(true);
    try {
      let newQty = adjustProduct.quantity;
      if (adjustType === 'in') newQty += adjustQty;
      else if (adjustType === 'out') newQty -= adjustQty;
      else newQty = adjustQty;

      const { error: updateError } = await supabase
        .from('products')
        .update({ quantity: newQty, updated_at: new Date().toISOString() })
        .eq('id', adjustProduct.id);
      if (updateError) throw updateError;

      const { error: moveError } = await supabase.from('stock_movements').insert({
        product_id: adjustProduct.id,
        movement_type: adjustType,
        quantity: adjustType === 'adjust' ? adjustQty - adjustProduct.quantity : adjustQty,
        reason: adjustReason.trim() || null,
      });
      if (moveError) throw moveError;

      setAdjustProduct(null);
      fetchData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur lors de la mise à jour';
      setFormError(msg);
    } finally {
      setSaving(false);
    }
  }

  const MOVEMENT_LABELS: Record<string, string> = {
    in: 'Entrée',
    out: 'Sortie',
    adjust: 'Ajustement',
  };
  const MOVEMENT_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
    in: ArrowDownToLine,
    out: ArrowUpFromLine,
    adjust: SlidersHorizontal,
  };
  const MOVEMENT_COLORS: Record<string, string> = {
    in: 'text-emerald-600 bg-emerald-50',
    out: 'text-red-600 bg-red-50',
    adjust: 'text-blue-600 bg-blue-50',
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Stock</h1>
        <p className="text-slate-500 mt-1">Gestion des quantités et mouvements</p>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="text-red-400 hover:text-red-600">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <StatCard label="Produits" value={String(stats.totalProducts)} icon={Package} color="blue" />
        <StatCard label="Unités en stock" value={String(stats.totalUnits)} icon={Boxes} color="slate" />
        <StatCard
          label="Valeur du stock"
          value={stats.stockValue.toLocaleString('fr-FR', { style: 'currency', currency: 'XOF' })}
          icon={TrendingDown}
          color="slate"
        />
        <StatCard
          label="Stock faible"
          value={String(stats.lowStock)}
          icon={AlertTriangle}
          color="amber"
        />
        <StatCard
          label="Rupture"
          value={String(stats.outStock)}
          icon={AlertTriangle}
          color="red"
        />
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-slate-200">
        <TabButton active={tab === 'overview'} onClick={() => setTab('overview')} icon={Boxes}>
          État du stock
        </TabButton>
        <TabButton
          active={tab === 'movements'}
          onClick={() => setTab('movements')}
          icon={History}
        >
          Mouvements
        </TabButton>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
        </div>
      ) : tab === 'overview' ? (
        <>
          {/* Filters */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher par nom, référence ou code-barres..."
                className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
              />
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <FilterChip active={stockFilter === 'all'} onClick={() => setStockFilter('all')}>
                Tous ({products.length})
              </FilterChip>
              <FilterChip active={stockFilter === 'low'} onClick={() => setStockFilter('low')}>
                Stock faible ({stats.lowStock})
              </FilterChip>
              <FilterChip active={stockFilter === 'out'} onClick={() => setStockFilter('out')}>
                Rupture ({stats.outStock})
              </FilterChip>
            </div>
          </div>

          {/* Table */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            {filteredProducts.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-slate-400">
                <Boxes className="w-12 h-12 mb-3" />
                <p className="text-sm">Aucun produit trouvé.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/50">
                      <th className="text-left px-4 py-3 font-medium text-slate-600">Produit</th>
                      <th className="text-left px-4 py-3 font-medium text-slate-600">Référence</th>
                      <th className="text-left px-4 py-3 font-medium text-slate-600">Catégorie</th>
                      <th className="text-right px-4 py-3 font-medium text-slate-600">Qté</th>
                      <th className="text-right px-4 py-3 font-medium text-slate-600">Seuil min.</th>
                      <th className="text-center px-4 py-3 font-medium text-slate-600">État</th>
                      <th className="text-right px-4 py-3 font-medium text-slate-600">Valeur</th>
                      {canAdjust && <th className="px-4 py-3 w-32" />}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredProducts.map((p) => (
                      <tr key={p.id} className="border-b border-slate-50 hover:bg-slate-50/50 transition">
                        <td className="px-4 py-3">
                          <span className="font-medium text-slate-900">{p.name}</span>
                        </td>
                        <td className="px-4 py-3 text-slate-500">{p.reference}</td>
                        <td className="px-4 py-3 text-slate-600">
                          {p.categories?.name ?? '—'}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <span className="font-medium text-slate-900">{p.quantity}</span>
                        </td>
                        <td className="px-4 py-3 text-right text-slate-500">{p.min_threshold}</td>
                        <td className="px-4 py-3 text-center">
                          <StockBadge status={p.stock_status} />
                        </td>
                        <td className="px-4 py-3 text-right text-slate-600">
                          {(p.quantity * p.purchase_price).toLocaleString('fr-FR', {
                            style: 'currency',
                            currency: 'XOF',
                          })}
                        </td>
                        {canAdjust && (
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                onClick={() => openAdjust(p, 'in')}
                                className="p-2 rounded-lg text-emerald-600 hover:bg-emerald-50 transition"
                                title="Entrée"
                              >
                                <ArrowDownToLine className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => openAdjust(p, 'out')}
                                className="p-2 rounded-lg text-red-600 hover:bg-red-50 transition"
                                title="Sortie"
                              >
                                <ArrowUpFromLine className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => openAdjust(p, 'adjust')}
                                className="p-2 rounded-lg text-blue-600 hover:bg-blue-50 transition"
                                title="Ajuster"
                              >
                                <SlidersHorizontal className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : (
        /* Movements tab */
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          {movements.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-slate-400">
              <History className="w-12 h-12 mb-3" />
              <p className="text-sm">Aucun mouvement enregistré.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/50">
                    <th className="text-left px-4 py-3 font-medium text-slate-600">Type</th>
                    <th className="text-left px-4 py-3 font-medium text-slate-600">Produit</th>
                    <th className="text-left px-4 py-3 font-medium text-slate-600">Référence</th>
                    <th className="text-right px-4 py-3 font-medium text-slate-600">Quantité</th>
                    <th className="text-left px-4 py-3 font-medium text-slate-600">Motif</th>
                    <th className="text-left px-4 py-3 font-medium text-slate-600">Date</th>
                  </tr>
                </thead>
                <tbody>
                  {movements.map((m) => {
                    const Icon = MOVEMENT_ICONS[m.movement_type] ?? Package;
                    return (
                      <tr key={m.id} className="border-b border-slate-50 hover:bg-slate-50/50 transition">
                        <td className="px-4 py-3">
                          <span className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs font-medium ${MOVEMENT_COLORS[m.movement_type]}`}>
                            <Icon className="w-3.5 h-3.5" />
                            {MOVEMENT_LABELS[m.movement_type] ?? m.movement_type}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-900">
                          {m.products?.name ?? '—'}
                        </td>
                        <td className="px-4 py-3 text-slate-500">
                          {m.products?.reference ?? '—'}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <span
                            className={`font-medium ${
                              m.movement_type === 'in'
                                ? 'text-emerald-600'
                                : m.movement_type === 'out'
                                ? 'text-red-600'
                                : 'text-blue-600'
                            }`}
                          >
                            {m.movement_type === 'out' ? '-' : m.movement_type === 'in' ? '+' : ''}
                            {m.quantity}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-500">
                          {m.reason ?? '—'}
                        </td>
                        <td className="px-4 py-3 text-slate-500">
                          {new Date(m.created_at).toLocaleDateString('fr-FR', {
                            day: '2-digit',
                            month: '2-digit',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Adjust modal */}
      <Modal
        open={!!adjustProduct}
        onClose={() => setAdjustProduct(null)}
        title={
          adjustType === 'in'
            ? 'Entrée de stock'
            : adjustType === 'out'
            ? 'Sortie de stock'
            : 'Ajustement de stock'
        }
        size="md"
      >
        {adjustProduct && (
          <div className="space-y-4">
            {formError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
                {formError}
              </div>
            )}

            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <p className="text-sm font-medium text-slate-900">{adjustProduct.name}</p>
              <p className="text-xs text-slate-500 mt-0.5">
                Réf: {adjustProduct.reference} · Stock actuel: {adjustProduct.quantity} unités
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                {adjustType === 'adjust' ? 'Nouvelle quantité' : 'Quantité'}
                <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                min={adjustType === 'adjust' ? 0 : 1}
                value={adjustQty}
                onChange={(e) => setAdjustQty(Math.max(0, Number(e.target.value)))}
                className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
              />
              {adjustType === 'adjust' && (
                <p className="text-xs text-slate-400 mt-1">
                  Différence: {adjustQty - adjustProduct.quantity > 0 ? '+' : ''}
                  {adjustQty - adjustProduct.quantity} unités
                </p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Motif</label>
              <input
                type="text"
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                placeholder={
                  adjustType === 'in'
                    ? 'Réception, inventaire...'
                    : adjustType === 'out'
                    ? 'Perte, casse, vol...'
                    : "Correction d'inventaire..."
                }
                className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
              />
            </div>

            {adjustType === 'out' && adjustQty > adjustProduct.quantity && (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 text-sm flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                Stock insuffisant. Disponible: {adjustProduct.quantity} unités.
              </div>
            )}

            <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
              <button
                onClick={() => setAdjustProduct(null)}
                className="px-4 py-2.5 rounded-lg text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 transition"
              >
                Annuler
              </button>
              <button
                onClick={handleAdjust}
                disabled={saving}
                className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 transition"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                Enregistrer
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function StatCard({
  label,
  value,
  icon: Icon,
  color,
}: {
  label: string;
  value: string;
  icon: React.ComponentType<{ className?: string }>;
  color: 'blue' | 'amber' | 'red' | 'slate';
}) {
  const styles = {
    blue: 'bg-blue-50 text-blue-700',
    amber: 'bg-amber-50 text-amber-700',
    red: 'bg-red-50 text-red-700',
    slate: 'bg-slate-100 text-slate-700',
  };
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">{label}</p>
          <p className="text-xl font-bold text-slate-900 mt-1">{value}</p>
        </div>
        <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${styles[color]}`}>
          <Icon className="w-5 h-5" />
        </div>
      </div>
    </div>
  );
}

function StockBadge({ status }: { status: 'ok' | 'low' | 'out' }) {
  if (status === 'ok') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
        <CheckCircle2 className="w-3 h-3" />
        En stock
      </span>
    );
  }
  if (status === 'low') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200">
        <AlertTriangle className="w-3 h-3" />
        Faible
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-red-50 text-red-700 border border-red-200">
      <AlertTriangle className="w-3 h-3" />
      Rupture
    </span>
  );
}

function TabButton({
  active,
  onClick,
  icon: Icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition ${
        active
          ? 'border-blue-600 text-blue-600'
          : 'border-transparent text-slate-500 hover:text-slate-700'
      }`}
    >
      <Icon className="w-4 h-4" />
      {children}
    </button>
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
