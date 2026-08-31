import { useState, useEffect, useCallback, useMemo, Fragment, useRef } from 'react';
import {
  Plus,
  Search,
  Trash2,
  Loader2,
  Receipt,
  X,
  Save,
  Eye,
  Calendar,
  ChevronDown,
  ChevronUp,
  ShoppingCart,
  Minus,
  User,
  CreditCard,
  Download,
  Printer,
  Phone,
  MapPin,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { Modal, ConfirmDialog } from '@/components/ui/Modal';
import { type Sale, type SaleItem, type AppSettings } from '@/lib/types';
import { downloadInvoicePDF, printInvoice } from '@/lib/pdfExport';
import SignaturePad from '@/components/ui/SignaturePad';

interface SaleWithRelations extends Sale {
  customers?: { name: string; phone: string | null; address: string | null; neighborhood: string | null } | null;
  sale_items?: SaleItem[];
}

interface ProductOption {
  id: string;
  name: string;
  reference: string;
  sale_price: number;
  quantity: number;
}

interface CustomerOption {
  id: string;
  name: string;
  phone: string | null;
  address: string | null;
  neighborhood: string | null;
}

interface CartItem {
  product_id: string;
  name: string;
  reference: string;
  unit_price: number;
  quantity: number;
}

const PAYMENT_METHODS: Record<string, string> = {
  cash: 'Espèces',
  card: 'Carte bancaire',
  transfer: 'Virement',
  check: 'Chèque',
};

const STATUS_LABELS: Record<string, string> = {
  completed: 'Finalisée',
  cancelled: 'Annulée',
  pending: 'En attente',
};

const STATUS_STYLES: Record<string, string> = {
  completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  cancelled: 'bg-red-50 text-red-700 border-red-200',
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
};

export default function SalesPage() {
  const { isAdmin } = useAuth();
  const [sales, setSales] = useState<SaleWithRelations[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const [createOpen, setCreateOpen] = useState(false);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [customerId, setCustomerId] = useState('');
  const [discount, setDiscount] = useState(0);
  const [taxRate, setTaxRate] = useState(20);
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [customerSignature, setCustomerSignature] = useState<string | null>(null);
  const [sellerSignature, setSellerSignature] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [productSearch, setProductSearch] = useState('');

  const [viewTarget, setViewTarget] = useState<SaleWithRelations | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SaleWithRelations | null>(null);
  const [cancelTarget, setCancelTarget] = useState<SaleWithRelations | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());

  const fetchSales = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error } = await supabase
        .from('sales')
        .select('*, customers(name, phone, address, neighborhood), sale_items(*, products(name, reference))')
        .order('created_at', { ascending: false });

      if (error) throw error;
      setSales((data || []) as SaleWithRelations[]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur lors du chargement';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSales();
  }, [fetchSales]);

  async function loadOptions() {
    const [prodRes, custRes] = await Promise.all([
      supabase
        .from('products')
        .select('id, name, reference, sale_price, quantity')
        .order('name'),
      supabase.from('customers').select('id, name, phone, address, neighborhood').order('name'),
    ]);
    if (prodRes.data) setProducts(prodRes.data as ProductOption[]);
    if (custRes.data) setCustomers(custRes.data as CustomerOption[]);
  }

  const filteredSales = useMemo(() => {
    let result = sales;
    if (statusFilter !== 'all') {
      result = result.filter((s) => s.status === statusFilter);
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(
        (s) =>
          s.invoice_number.toLowerCase().includes(q) ||
          (s.customers?.name && s.customers.name.toLowerCase().includes(q))
      );
    }
    return result;
  }, [sales, search, statusFilter]);

  const statusCounts = useMemo(() => {
    const counts = { completed: 0, cancelled: 0, pending: 0 };
    sales.forEach((s) => {
      counts[s.status as keyof typeof counts] =
        (counts[s.status as keyof typeof counts] ?? 0) + 1;
    });
    return counts;
  }, [sales]);

  const todayRevenue = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return sales
      .filter(
        (s) =>
          s.status === 'completed' && new Date(s.created_at).getTime() >= today.getTime()
      )
      .reduce((sum, s) => sum + s.total, 0);
  }, [sales]);

  function openCreate() {
    setCart([]);
    setCustomerId('');
    setDiscount(0);
    setTaxRate(20);
    setPaymentMethod('cash');
    setCustomerSignature(null);
    setSellerSignature(null);
    setProductSearch('');
    setFormError(null);
    setCreateOpen(true);
    loadOptions();
  }

  const filteredProducts = useMemo(() => {
    if (!productSearch.trim()) return products.filter((p) => p.quantity > 0);
    const q = productSearch.toLowerCase();
    return products.filter(
      (p) =>
        p.quantity > 0 &&
        (p.name.toLowerCase().includes(q) || p.reference.toLowerCase().includes(q))
    );
  }, [products, productSearch]);

  function addToCart(product: ProductOption) {
    const existing = cart.find((c) => c.product_id === product.id);
    if (existing) {
      if (existing.quantity >= product.quantity) return;
      setCart(
        cart.map((c) =>
          c.product_id === product.id ? { ...c, quantity: c.quantity + 1 } : c
        )
      );
    } else {
      setCart([
        ...cart,
        {
          product_id: product.id,
          name: product.name,
          reference: product.reference,
          unit_price: product.sale_price,
          quantity: 1,
        },
      ]);
    }
  }

  function updateCartQty(index: number, delta: number) {
    const item = cart[index];
    const product = products.find((p) => p.id === item.product_id);
    const maxQty = product?.quantity ?? 0;
    const newQty = item.quantity + delta;
    if (newQty < 1) return;
    if (newQty > maxQty) return;
    setCart(cart.map((c, i) => (i === index ? { ...c, quantity: newQty } : c)));
  }

  function setCartQty(index: number, value: number) {
    const item = cart[index];
    const product = products.find((p) => p.id === item.product_id);
    const maxQty = product?.quantity ?? 0;
    const newQty = Math.max(1, Math.min(value, maxQty));
    setCart(cart.map((c, i) => (i === index ? { ...c, quantity: newQty } : c)));
  }

  function removeFromCart(index: number) {
    setCart(cart.filter((_, i) => i !== index));
  }

  const subtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.unit_price * item.quantity, 0),
    [cart]
  );
  const discountedSubtotal = Math.max(0, subtotal - discount);
  const taxAmount = (discountedSubtotal * taxRate) / 100;
  const total = discountedSubtotal + taxAmount;

  async function generateInvoiceNumber(): Promise<string> {
    const { count } = await supabase
      .from('sales')
      .select('*', { count: 'exact', head: true });
    const next = (count ?? 0) + 1;
    return `INV-${String(next).padStart(4, '0')}`;
  }

  async function handleCreate() {
    setFormError(null);
    if (cart.length === 0) {
      setFormError('Veuillez ajouter au moins un produit au panier.');
      return;
    }

    for (const item of cart) {
      const product = products.find((p) => p.id === item.product_id);
      if (!product) {
        setFormError('Un produit est introuvable.');
        return;
      }
      if (item.quantity > product.quantity) {
        setFormError(`Stock insuffisant pour "${item.name}". Disponible: ${product.quantity}`);
        return;
      }
    }

    setSaving(true);
    try {
      const invoiceNumber = await generateInvoiceNumber();

      const { data: sale, error: saleError } = await supabase
        .from('sales')
        .insert({
          invoice_number: invoiceNumber,
          customer_id: customerId || null,
          subtotal,
          discount,
          tax_rate: taxRate,
          tax_amount: taxAmount,
          total,
          payment_method: paymentMethod,
          customer_signature: customerSignature,
          seller_signature: sellerSignature,
          status: 'completed',
        })
        .select()
        .single();

      if (saleError) throw saleError;

      const items = cart.map((item) => ({
        sale_id: sale.id,
        product_id: item.product_id,
        quantity: item.quantity,
        unit_price: item.unit_price,
        line_total: item.unit_price * item.quantity,
      }));

      const { error: itemsError } = await supabase.from('sale_items').insert(items);
      if (itemsError) throw itemsError;

      for (const item of cart) {
        const { data: prod } = await supabase
          .from('products')
          .select('quantity')
          .eq('id', item.product_id)
          .single();
        const newQty = Math.max(0, (prod?.quantity ?? 0) - item.quantity);
        await supabase
          .from('products')
          .update({ quantity: newQty, updated_at: new Date().toISOString() })
          .eq('id', item.product_id);

        await supabase.from('stock_movements').insert({
          product_id: item.product_id,
          movement_type: 'out',
          quantity: item.quantity,
          reason: `Vente ${invoiceNumber}`,
          reference_type: 'sale',
          reference_id: sale.id,
        });
      }

      setCreateOpen(false);
      fetchSales();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur lors de la création';
      setFormError(msg);
    } finally {
      setSaving(false);
    }
  }

  async function handleCancelSale() {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      if (cancelTarget.sale_items && cancelTarget.status === 'completed') {
        for (const item of cancelTarget.sale_items) {
          const { data: prod } = await supabase
            .from('products')
            .select('quantity')
            .eq('id', item.product_id)
            .single();
          const newQty = (prod?.quantity ?? 0) + item.quantity;
          await supabase
            .from('products')
            .update({ quantity: newQty, updated_at: new Date().toISOString() })
            .eq('id', item.product_id);

          await supabase.from('stock_movements').insert({
            product_id: item.product_id,
            movement_type: 'in',
            quantity: item.quantity,
            reason: `Annulation vente ${cancelTarget.invoice_number}`,
            reference_type: 'sale',
            reference_id: cancelTarget.id,
          });
        }
      }

      const { error } = await supabase
        .from('sales')
        .update({ status: 'cancelled' })
        .eq('id', cancelTarget.id);
      if (error) throw error;

      setCancelTarget(null);
      fetchSales();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erreur lors de l'annulation";
      setError(msg);
    } finally {
      setCancelling(false);
    }
  }

  async function handleDeleteSale() {
    if (!deleteTarget) return;
    setDeleting(true);
    const { error } = await supabase.from('sales').delete().eq('id', deleteTarget.id);
    setDeleting(false);
    if (error) {
      setError(error.message);
      return;
    }
    setDeleteTarget(null);
    fetchSales();
  }

  function toggleRow(id: string) {
    const next = new Set(expandedRows);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setExpandedRows(next);
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Ventes</h1>
          <p className="text-slate-500 mt-1">
            {sales.length} vente{sales.length > 1 ? 's' : ''} ·{' '}
            <span className="font-medium text-emerald-600">
              {todayRevenue.toLocaleString('fr-FR', { style: 'currency', currency: 'XOF' })}
            </span>{' '}
            aujourd'hui
          </p>
        </div>
        <button
          onClick={openCreate}
          className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 transition shadow-lg shadow-blue-600/20"
        >
          <Plus className="w-4 h-4" />
          Nouvelle vente
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-3">
        <StatusCard label="Finalisées" count={statusCounts.completed} color="emerald" />
        <StatusCard label="En attente" count={statusCounts.pending} color="amber" />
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
            placeholder="Rechercher par facture ou client..."
            className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
          />
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <FilterChip active={statusFilter === 'all'} onClick={() => setStatusFilter('all')}>
            Toutes ({sales.length})
          </FilterChip>
          {Object.entries(STATUS_LABELS).map(([key, label]) => (
            <FilterChip
              key={key}
              active={statusFilter === key}
              onClick={() => setStatusFilter(key)}
            >
              {label} ({statusCounts[key as keyof typeof statusCounts]})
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
        ) : filteredSales.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-slate-400">
            <Receipt className="w-12 h-12 mb-3" />
            <p className="text-sm">Aucune vente trouvée.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/50">
                  <th className="text-left px-4 py-3 font-medium text-slate-600 w-8" />
                  <th className="text-left px-4 py-3 font-medium text-slate-600">Facture</th>
                  <th className="text-left px-4 py-3 font-medium text-slate-600">Client</th>
                  <th className="text-left px-4 py-3 font-medium text-slate-600">Date</th>
                  <th className="text-right px-4 py-3 font-medium text-slate-600">Total</th>
                  <th className="text-center px-4 py-3 font-medium text-slate-600">Paiement</th>
                  <th className="text-center px-4 py-3 font-medium text-slate-600">Statut</th>
                  <th className="text-center px-4 py-3 font-medium text-slate-600">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredSales.map((sale) => (
                  <Fragment key={sale.id}>
                    <tr className="border-b border-slate-50 hover:bg-slate-50/50 transition">
                      <td className="px-4 py-3">
                        <button
                          onClick={() => toggleRow(sale.id)}
                          className="p-1 rounded hover:bg-slate-100 transition"
                        >
                          {expandedRows.has(sale.id) ? (
                            <ChevronUp className="w-4 h-4 text-slate-400" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-slate-400" />
                          )}
                        </button>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {sale.invoice_number}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {sale.customers?.name ?? '—'}
                      </td>
                      <td className="px-4 py-3 text-slate-500">
                        <span className="flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-slate-400" />
                          {new Date(sale.created_at).toLocaleDateString('fr-FR')}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-slate-900">
                        {sale.total.toLocaleString('fr-FR', {
                          style: 'currency',
                          currency: 'XOF',
                        })}
                      </td>
                      <td className="px-4 py-3 text-center text-slate-600">
                        {sale.payment_method
                          ? PAYMENT_METHODS[sale.payment_method] ?? sale.payment_method
                          : '—'}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border ${STATUS_STYLES[sale.status] ?? ''}`}
                        >
                          {STATUS_LABELS[sale.status] ?? sale.status}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            onClick={() => setViewTarget(sale)}
                            className="p-2 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition"
                            title="Voir le détail"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {sale.status === 'completed' && (
                            <button
                              onClick={() => setCancelTarget(sale)}
                              className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-amber-700 bg-amber-50 hover:bg-amber-100 transition"
                            >
                              Annuler
                            </button>
                          )}
                          {isAdmin && (
                            <button
                              onClick={() => setDeleteTarget(sale)}
                              className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition"
                              title="Supprimer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                    {expandedRows.has(sale.id) && sale.sale_items && (
                      <tr className="bg-slate-50/30">
                        <td />
                        <td colSpan={7} className="px-4 py-3">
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
                                {sale.sale_items.map((item) => (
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
        title="Nouvelle vente"
        size="xl"
      >
        <div className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
              {formError}
            </div>
          )}

          {/* Customer + payment */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                <span className="flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5" />
                  Client
                </span>
              </label>
              <select
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition bg-white"
              >
                <option value="">Vente sans client</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                <span className="flex items-center gap-1.5">
                  <CreditCard className="w-3.5 h-3.5" />
                  Mode de paiement
                </span>
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition bg-white"
              >
                {Object.entries(PAYMENT_METHODS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Product search + add */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Ajouter un produit
            </label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="Rechercher un produit en stock..."
                className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
              />
            </div>
            {productSearch.trim() && (
              <div className="mt-2 max-h-40 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-50">
                {filteredProducts.length === 0 ? (
                  <p className="px-3 py-4 text-sm text-slate-400 text-center">
                    Aucun produit disponible.
                  </p>
                ) : (
                  filteredProducts.slice(0, 8).map((p) => (
                    <button
                      key={p.id}
                      onClick={() => addToCart(p)}
                      className="w-full flex items-center justify-between px-3 py-2.5 hover:bg-blue-50 transition text-left"
                    >
                      <div>
                        <p className="text-sm font-medium text-slate-900">{p.name}</p>
                        <p className="text-xs text-slate-500">
                          {p.reference} · Stock: {p.quantity}
                        </p>
                      </div>
                      <span className="text-sm font-medium text-blue-600">
                        {p.sale_price.toLocaleString('fr-FR', {
                          style: 'currency',
                          currency: 'XOF',
                        })}
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Cart */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Panier ({cart.length} article{cart.length > 1 ? 's' : ''})
            </label>
            {cart.length === 0 ? (
              <div className="text-center py-8 text-slate-400 text-sm border border-dashed border-slate-200 rounded-lg">
                <ShoppingCart className="w-8 h-8 mx-auto mb-2" />
                Panier vide
              </div>
            ) : (
              <div className="space-y-2">
                {cart.map((item, index) => (
                  <div
                    key={item.product_id}
                    className="flex items-center gap-2 p-2 rounded-lg border border-slate-200"
                  >
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">
                        {item.name}
                      </p>
                      <p className="text-xs text-slate-500">{item.reference}</p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => updateCartQty(index, -1)}
                        className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <input
                        type="number"
                        min={1}
                        value={item.quantity}
                        onChange={(e) => setCartQty(index, Number(e.target.value))}
                        className="w-12 text-center px-1 py-1 rounded border border-slate-200 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                      <button
                        onClick={() => updateCartQty(index, 1)}
                        className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <span className="text-sm font-medium text-slate-700 w-20 text-right">
                      {(item.unit_price * item.quantity).toLocaleString('fr-FR', {
                        style: 'currency',
                        currency: 'XOF',
                      })}
                    </span>
                    <button
                      onClick={() => removeFromCart(index)}
                      className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 transition"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Discount + tax */}
          {cart.length > 0 && (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Remise (FCFA)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={discount}
                  onChange={(e) => setDiscount(Math.max(0, Number(e.target.value)))}
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  TVA (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.01"
                  value={taxRate}
                  onChange={(e) => setTaxRate(Math.max(0, Math.min(100, Number(e.target.value))))}
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                />
              </div>
            </div>
          )}

          {cart.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <SignaturePad label="Signature du client" value={customerSignature} onChange={setCustomerSignature} />
              <SignaturePad label="Signature du vendeur" value={sellerSignature} onChange={setSellerSignature} />
            </div>
          )}

          {/* Totals */}
          {cart.length > 0 && (
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 space-y-1.5">
              <div className="flex justify-between text-sm text-slate-600">
                <span>Sous-total</span>
                <span>
                  {subtotal.toLocaleString('fr-FR', { style: 'currency', currency: 'XOF' })}
                </span>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-sm text-red-600">
                  <span>Remise</span>
                  <span>
                    -{discount.toLocaleString('fr-FR', { style: 'currency', currency: 'XOF' })}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-sm text-slate-600">
                <span>TVA ({taxRate}%)</span>
                <span>
                  {taxAmount.toLocaleString('fr-FR', { style: 'currency', currency: 'XOF' })}
                </span>
              </div>
              <div className="flex justify-between text-base font-bold text-slate-900 pt-1.5 border-t border-slate-200">
                <span>Total</span>
                <span>
                  {total.toLocaleString('fr-FR', { style: 'currency', currency: 'XOF' })}
                </span>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2.5 rounded-lg text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 transition"
            >
              Annuler
            </button>
            <button
              onClick={handleCreate}
              disabled={saving || cart.length === 0}
              className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 transition"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Finaliser la vente
            </button>
          </div>
        </div>
      </Modal>

      {/* View modal */}
      <Modal
        open={!!viewTarget}
        onClose={() => setViewTarget(null)}
        title={`Facture ${viewTarget?.invoice_number ?? ''}`}
        size="lg"
      >
        {viewTarget && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2">
                <p className="text-xs text-slate-400 uppercase tracking-wide">Client</p>
                <p className="text-sm font-medium text-slate-900 mt-0.5">
                  {viewTarget.customers?.name ?? 'Vente sans client'}
                </p>
                {(viewTarget.customers?.phone || viewTarget.customers?.neighborhood || viewTarget.customers?.address) && (
                  <div className="mt-1 space-y-0.5 text-xs text-slate-500">
                    {viewTarget.customers?.phone && (
                      <div className="flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5" />
                        {viewTarget.customers.phone}
                      </div>
                    )}
                    {viewTarget.customers?.neighborhood && (
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5" />
                        {viewTarget.customers.neighborhood}
                      </div>
                    )}
                    {viewTarget.customers?.address && (
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5" />
                        {viewTarget.customers.address}
                      </div>
                    )}
                  </div>
                )}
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
                <p className="text-xs text-slate-400 uppercase tracking-wide">Paiement</p>
                <p className="text-sm font-medium text-slate-900 mt-0.5">
                  {viewTarget.payment_method
                    ? PAYMENT_METHODS[viewTarget.payment_method] ?? viewTarget.payment_method
                    : '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400 uppercase tracking-wide">Statut</p>
                <span
                  className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border mt-0.5 ${STATUS_STYLES[viewTarget.status] ?? ''}`}
                >
                  {STATUS_LABELS[viewTarget.status] ?? viewTarget.status}
                </span>
              </div>
            </div>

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
                    {viewTarget.sale_items?.map((item) => (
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

            <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 space-y-1.5">
              <div className="flex justify-between text-sm text-slate-600">
                <span>Sous-total</span>
                <span>
                  {viewTarget.subtotal.toLocaleString('fr-FR', {
                    style: 'currency',
                    currency: 'XOF',
                  })}
                </span>
              </div>
              {viewTarget.discount > 0 && (
                <div className="flex justify-between text-sm text-red-600">
                  <span>Remise</span>
                  <span>
                    -{viewTarget.discount.toLocaleString('fr-FR', {
                      style: 'currency',
                      currency: 'XOF',
                    })}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-sm text-slate-600">
                <span>TVA ({viewTarget.tax_rate}%)</span>
                <span>
                  {viewTarget.tax_amount.toLocaleString('fr-FR', {
                    style: 'currency',
                    currency: 'XOF',
                  })}
                </span>
              </div>
              <div className="flex justify-between text-base font-bold text-slate-900 pt-1.5 border-t border-slate-200">
                <span>Total</span>
                <span>
                  {viewTarget.total.toLocaleString('fr-FR', {
                    style: 'currency',
                    currency: 'XOF',
                  })}
                </span>
              </div>
            </div>
            {(viewTarget.customer_signature || viewTarget.seller_signature) && (
              <div className="grid grid-cols-2 gap-6 pt-2">
                {viewTarget.customer_signature && (
                  <div>
                    <p className="text-xs text-slate-400 uppercase tracking-wide mb-1">Signature du client</p>
                    <img src={viewTarget.customer_signature} alt="Signature client" className="max-h-20 border-t border-slate-200 pt-1" />
                  </div>
                )}
                {viewTarget.seller_signature && (
                  <div>
                    <p className="text-xs text-slate-400 uppercase tracking-wide mb-1">Signature du vendeur</p>
                    <img src={viewTarget.seller_signature} alt="Signature vendeur" className="max-h-20 border-t border-slate-200 pt-1" />
                  </div>
                )}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={async () => {
                  if (!viewTarget) return;
                  const { data } = await supabase.from('settings').select('*').eq('id', 1).maybeSingle();
                  const s = data as AppSettings | null;
                  printInvoice(viewTarget, s ? {
                    name: s.company_name,
                    address: s.company_address,
                    phone: s.company_phone,
                    email: s.company_email,
                    taxId: s.company_tax_id,
                  } : undefined);
                }}
                className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 transition"
              >
                <Printer className="w-4 h-4" />
                Imprimer
              </button>
              <button
                onClick={async () => {
                  if (!viewTarget || downloadingPdf) return;
                  setDownloadingPdf(true);
                  try {
                    const { data } = await supabase.from('settings').select('*').eq('id', 1).maybeSingle();
                    const s = data as AppSettings | null;
                    await downloadInvoicePDF(viewTarget, s ? {
                      name: s.company_name,
                      address: s.company_address,
                      phone: s.company_phone,
                      email: s.company_email,
                      taxId: s.company_tax_id,
                    } : undefined);
                  } finally {
                    setDownloadingPdf(false);
                  }
                }}
                disabled={downloadingPdf}
                className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 transition"
              >
                <Download className="w-4 h-4" />
                {downloadingPdf ? 'Génération...' : 'Télécharger PDF'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Cancel confirmation */}
      <ConfirmDialog
        open={!!cancelTarget}
        title="Annuler la vente"
        message={`Annuler la vente "${cancelTarget?.invoice_number}" ? Le stock des produits sera restauré.`}
        confirmLabel="Annuler la vente"
        loading={cancelling}
        danger
        onConfirm={handleCancelSale}
        onCancel={() => setCancelTarget(null)}
      />

      {/* Delete confirmation */}
      <ConfirmDialog
        open={!!deleteTarget}
        title="Supprimer la vente"
        message={`Supprimer définitivement la vente "${deleteTarget?.invoice_number}" ?`}
        confirmLabel="Supprimer"
        loading={deleting}
        danger
        onConfirm={handleDeleteSale}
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
        active ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
      }`}
    >
      {children}
    </button>
  );
}
