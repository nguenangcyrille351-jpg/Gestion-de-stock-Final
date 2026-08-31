import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  Download,
  Upload,
  Loader2,
  Package,
  AlertTriangle,
  PackageX,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { Modal, ConfirmDialog } from '@/components/ui/Modal';
import { ProductFormModal } from '@/components/products/ProductFormModal';
import {
  type Product,
  type Category,
  type Brand,
  type Supplier,
} from '@/lib/types';

type SortField = 'reference' | 'name' | 'quantity' | 'sale_price' | 'purchase_price';
type SortDir = 'asc' | 'desc';

export default function ProductsPage() {
  const { isAdmin } = useAuth();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState('');
  const [filterBrand, setFilterBrand] = useState('');
  const [filterStock, setFilterStock] = useState<'all' | 'low' | 'out'>('all');
  const [sortField, setSortField] = useState<SortField>('name');
  const [sortDir, setSortDir] = useState<SortDir>('asc');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [prodRes, catRes, brandRes, supRes] = await Promise.all([
        supabase
          .from('products')
          .select('*, categories(name), brands(name), suppliers(name)')
          .order('name', { ascending: true }),
        supabase.from('categories').select('*').order('name'),
        supabase.from('brands').select('*').order('name'),
        supabase.from('suppliers').select('*').order('name'),
      ]);

      if (prodRes.error) throw prodRes.error;
      if (catRes.error) throw catRes.error;
      if (brandRes.error) throw brandRes.error;
      if (supRes.error) throw supRes.error;

      setProducts(prodRes.data as Product[]);
      setCategories(catRes.data as Category[]);
      setBrands(brandRes.data as Brand[]);
      setSuppliers(supRes.data as Supplier[]);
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
    let result = [...products];

    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.reference.toLowerCase().includes(q) ||
          (p.barcode && p.barcode.includes(q)) ||
          (p.model && p.model.toLowerCase().includes(q))
      );
    }

    if (filterCategory) {
      result = result.filter((p) => p.category_id === filterCategory);
    }
    if (filterBrand) {
      result = result.filter((p) => p.brand_id === filterBrand);
    }
    if (filterStock === 'low') {
      result = result.filter((p) => p.quantity > 0 && p.quantity <= p.min_threshold);
    }
    if (filterStock === 'out') {
      result = result.filter((p) => p.quantity === 0);
    }

    result.sort((a, b) => {
      let cmp = 0;
      switch (sortField) {
        case 'reference':
          cmp = a.reference.localeCompare(b.reference);
          break;
        case 'name':
          cmp = a.name.localeCompare(b.name);
          break;
        case 'quantity':
          cmp = a.quantity - b.quantity;
          break;
        case 'sale_price':
          cmp = a.sale_price - b.sale_price;
          break;
        case 'purchase_price':
          cmp = a.purchase_price - b.purchase_price;
          break;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return result;
  }, [products, search, filterCategory, filterBrand, filterStock, sortField, sortDir]);

  function handleSort(field: SortField) {
    if (sortField === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('asc');
    }
  }

  function openAdd() {
    setEditingProduct(null);
    setModalOpen(true);
  }

  function openEdit(product: Product) {
    setEditingProduct(product);
    setModalOpen(true);
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    const { error } = await supabase.from('products').delete().eq('id', deleteTarget.id);
    setDeleting(false);
    if (error) {
      setError(error.message);
      return;
    }
    setDeleteTarget(null);
    fetchData();
  }

  function handleExportCSV() {
    const headers = [
      'reference', 'barcode', 'name', 'category', 'brand', 'model',
      'serial_number', 'purchase_price', 'sale_price', 'quantity',
      'min_threshold', 'warranty', 'supplier', 'description',
    ];
    const rows = filtered.map((p) => [
      p.reference,
      p.barcode ?? '',
      p.name,
      p.categories?.name ?? '',
      p.brands?.name ?? '',
      p.model ?? '',
      p.serial_number ?? '',
      p.purchase_price,
      p.sale_price,
      p.quantity,
      p.min_threshold,
      p.warranty ?? '',
      p.suppliers?.name ?? '',
      (p.description ?? '').replace(/\n/g, ' '),
    ]);

    const csv = [
      headers.join(','),
      ...rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')),
    ].join('\n');

    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `produits_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleImportCSV(file: File) {
    const text = await file.text();
    const lines = text.split('\n').filter((l) => l.trim());
    if (lines.length < 2) {
      setError('Le fichier CSV est vide ou ne contient que des en-têtes.');
      return;
    }

    const headers = parseCSVLine(lines[0]);
    const rows: Record<string, string>[] = [];
    for (let i = 1; i < lines.length; i++) {
      const values = parseCSVLine(lines[i]);
      const row: Record<string, string> = {};
      headers.forEach((h, idx) => {
        row[h] = values[idx] ?? '';
      });
      rows.push(row);
    }

    const catMap = new Map(categories.map((c) => [c.name.toLowerCase(), c.id]));
    const brandMap = new Map(brands.map((b) => [b.name.toLowerCase(), b.id]));
    const supMap = new Map(suppliers.map((s) => [s.name.toLowerCase(), s.id]));

    const payload = rows
      .filter((r) => r.reference && r.name)
      .map((r) => ({
        reference: r.reference,
        barcode: r.barcode || null,
        name: r.name,
        category_id: catMap.get((r.category || '').toLowerCase()) || null,
        brand_id: brandMap.get((r.brand || '').toLowerCase()) || null,
        model: r.model || null,
        serial_number: r.serial_number || null,
        purchase_price: parseFloat(r.purchase_price) || 0,
        sale_price: parseFloat(r.sale_price) || 0,
        quantity: parseInt(r.quantity) || 0,
        min_threshold: parseInt(r.min_threshold) || 5,
        warranty: r.warranty || null,
        supplier_id: supMap.get((r.supplier || '').toLowerCase()) || null,
        description: r.description || null,
      }));

    if (payload.length === 0) {
      setError('Aucune ligne valide trouvée (référence et nom requis).');
      return;
    }

    const { error } = await supabase.from('products').upsert(payload, { onConflict: 'reference' });
    if (error) {
      setError(error.message);
      return;
    }
    setImportOpen(false);
    fetchData();
  }

  const stockValue = useMemo(
    () => filtered.reduce((s, p) => s + p.purchase_price * p.quantity, 0),
    [filtered]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Produits</h1>
          <p className="text-slate-500 mt-1">
            {filtered.length} produit{filtered.length > 1 ? 's' : ''} · Valeur du stock : {formatCurrency(stockValue)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleExportCSV}
            className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 transition"
          >
            <Download className="w-4 h-4" />
            Exporter
          </button>
          <button
            onClick={() => setImportOpen(true)}
            className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 transition"
          >
            <Upload className="w-4 h-4" />
            Importer
          </button>
          {isAdmin && (
            <button
              onClick={openAdd}
              className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 transition shadow-lg shadow-blue-600/20"
            >
              <Plus className="w-4 h-4" />
              Nouveau produit
            </button>
          )}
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

      {/* Filters bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4">
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher par nom, référence, code-barres..."
              className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
            />
          </div>
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="px-3 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition bg-white"
          >
            <option value="">Toutes catégories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          <select
            value={filterBrand}
            onChange={(e) => setFilterBrand(e.target.value)}
            className="px-3 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition bg-white"
          >
            <option value="">Toutes marques</option>
            {brands.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
          <select
            value={filterStock}
            onChange={(e) => setFilterStock(e.target.value as 'all' | 'low' | 'out')}
            className="px-3 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition bg-white"
          >
            <option value="all">Tout le stock</option>
            <option value="low">Stock faible</option>
            <option value="out">Rupture</option>
          </select>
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
            <Package className="w-12 h-12 mb-3" />
            <p className="text-sm">Aucun produit trouvé.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/50">
                  <Th label="Référence" field="reference" sortField={sortField} sortDir={sortDir} onSort={handleSort} />
                  <Th label="Nom" field="name" sortField={sortField} sortDir={sortDir} onSort={handleSort} />
                  <th className="text-left px-4 py-3 font-medium text-slate-600">Catégorie</th>
                  <th className="text-left px-4 py-3 font-medium text-slate-600">Marque</th>
                  <Th label="Prix vente" field="sale_price" sortField={sortField} sortDir={sortDir} onSort={handleSort} align="right" />
                  <Th label="Qté" field="quantity" sortField={sortField} sortDir={sortDir} onSort={handleSort} align="center" />
                  <th className="text-center px-4 py-3 font-medium text-slate-600">Statut</th>
                  {isAdmin && <th className="px-4 py-3 w-20" />}
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => (
                  <tr key={p.id} className="border-b border-slate-50 hover:bg-slate-50/50 transition">
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{p.reference}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{p.name}</div>
                      {p.model && <div className="text-xs text-slate-400">{p.model}</div>}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{p.categories?.name ?? '—'}</td>
                    <td className="px-4 py-3 text-slate-600">{p.brands?.name ?? '—'}</td>
                    <td className="px-4 py-3 text-right font-medium text-slate-900">{formatCurrency(p.sale_price)}</td>
                    <td className="px-4 py-3 text-center font-medium text-slate-900">{p.quantity}</td>
                    <td className="px-4 py-3 text-center">
                      {p.quantity === 0 ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full bg-red-100 text-red-700">
                          <PackageX className="w-3 h-3" /> Rupture
                        </span>
                      ) : p.quantity <= p.min_threshold ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full bg-amber-100 text-amber-700">
                          <AlertTriangle className="w-3 h-3" /> Faible
                        </span>
                      ) : (
                        <span className="inline-flex items-center text-xs font-semibold px-2.5 py-1 rounded-full bg-green-100 text-green-700">
                          En stock
                        </span>
                      )}
                    </td>
                    {isAdmin && (
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => openEdit(p)}
                            className="p-2 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => setDeleteTarget(p)}
                            className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition"
                          >
                            <Trash2 className="w-4 h-4" />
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

      {/* Add/Edit modal */}
      <ProductFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSaved={() => {
          setModalOpen(false);
          fetchData();
        }}
        product={editingProduct}
        categories={categories}
        brands={brands}
        suppliers={suppliers}
      />

      {/* Delete confirmation */}
      <ConfirmDialog
        open={!!deleteTarget}
        title="Supprimer le produit"
        message={`Voulez-vous vraiment supprimer "${deleteTarget?.name}" ? Cette action est irréversible.`}
        confirmLabel="Supprimer"
        danger
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      {/* Import modal */}
      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Importer des produits (CSV)"
        subtitle="Format : référence, nom, catégorie, marque, prix, quantité..."
        size="md"
      >
        <div className="space-y-4">
          <div className="p-4 rounded-lg bg-blue-50 border border-blue-100 text-sm text-blue-700">
            Le fichier CSV doit contenir les colonnes : reference, barcode, name, category, brand, model,
            serial_number, purchase_price, sale_price, quantity, min_threshold, warranty, supplier, description.
            Les lignes avec une référence existante seront mises à jour.
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleImportCSV(file);
            }}
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="w-full flex items-center justify-center gap-2 px-4 py-6 rounded-xl border-2 border-dashed border-slate-300 text-slate-500 hover:border-blue-400 hover:text-blue-600 transition"
          >
            <Upload className="w-5 h-5" />
            Cliquez pour sélectionner un fichier CSV
          </button>
        </div>
      </Modal>
    </div>
  );
}

function Th({
  label,
  field,
  sortField,
  sortDir,
  onSort,
  align = 'left',
}: {
  label: string;
  field: SortField;
  sortField: SortField;
  sortDir: SortDir;
  onSort: (f: SortField) => void;
  align?: 'left' | 'right' | 'center';
}) {
  const active = sortField === field;
  return (
    <th
      className={`px-4 py-3 font-medium text-slate-600 cursor-pointer select-none hover:bg-slate-100 transition ${
        align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left'
      }`}
      onClick={() => onSort(field)}
    >
      <span className="inline-flex items-center gap-1">
        {label}
        {active ? (
          sortDir === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
        ) : (
          <ArrowUpDown className="w-3 h-3 opacity-40" />
        )}
      </span>
    </th>
  );
}

function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (inQuotes) {
      if (char === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        current += char;
      }
    } else {
      if (char === '"') {
        inQuotes = true;
      } else if (char === ',') {
        result.push(current.trim());
        current = '';
      } else {
        current += char;
      }
    }
  }
  result.push(current.trim());
  return result;
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'XOF',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
}
