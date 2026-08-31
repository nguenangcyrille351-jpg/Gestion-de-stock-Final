import { useState, useEffect, type FormEvent } from 'react';
import { Loader2, Save } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { supabase } from '@/lib/supabase';
import {
  EMPTY_PRODUCT_FORM,
  type ProductFormData,
  type Product,
  type Category,
  type Brand,
  type Supplier,
} from '@/lib/types';

interface ProductFormModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  product?: Product | null;
  categories: Category[];
  brands: Brand[];
  suppliers: Supplier[];
}

export function ProductFormModal({
  open,
  onClose,
  onSaved,
  product,
  categories,
  brands,
  suppliers,
}: ProductFormModalProps) {
  const [form, setForm] = useState<ProductFormData>(EMPTY_PRODUCT_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (product) {
      setForm({
        reference: product.reference,
        barcode: product.barcode ?? '',
        name: product.name,
        category_id: product.category_id ?? '',
        brand_id: product.brand_id ?? '',
        model: product.model ?? '',
        serial_number: product.serial_number ?? '',
        purchase_price: product.purchase_price,
        sale_price: product.sale_price,
        quantity: product.quantity,
        min_threshold: product.min_threshold,
        warranty: product.warranty ?? '',
        supplier_id: product.supplier_id ?? '',
        image_url: product.image_url ?? '',
        description: product.description ?? '',
      });
    } else {
      setForm(EMPTY_PRODUCT_FORM);
    }
    setError(null);
  }, [product, open]);

  function update<K extends keyof ProductFormData>(key: K, value: ProductFormData[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!form.reference.trim() || !form.name.trim()) {
      setError('La référence et le nom sont obligatoires.');
      return;
    }

    setSaving(true);
    const payload = {
      reference: form.reference.trim(),
      barcode: form.barcode.trim() || null,
      name: form.name.trim(),
      category_id: form.category_id || null,
      brand_id: form.brand_id || null,
      model: form.model.trim() || null,
      serial_number: form.serial_number.trim() || null,
      purchase_price: Number(form.purchase_price) || 0,
      sale_price: Number(form.sale_price) || 0,
      quantity: Number(form.quantity) || 0,
      min_threshold: Number(form.min_threshold) || 0,
      warranty: form.warranty.trim() || null,
      supplier_id: form.supplier_id || null,
      image_url: form.image_url.trim() || null,
      description: form.description.trim() || null,
    };

    let result;
    if (product) {
      result = await supabase.from('products').update(payload).eq('id', product.id).select().maybeSingle();
    } else {
      result = await supabase.from('products').insert(payload).select().maybeSingle();
    }

    if (result.error) {
      const msg = result.error.code === '23505'
        ? 'Cette référence existe déjà.'
        : result.error.message;
      setError(msg);
      setSaving(false);
      return;
    }

    setSaving(false);
    onSaved();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={product ? 'Modifier le produit' : 'Nouveau produit'}
      subtitle={product ? product.reference : 'Ajoutez un produit au catalogue'}
      size="xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Référence" required>
            <input
              type="text"
              value={form.reference}
              onChange={(e) => update('reference', e.target.value)}
              className={inputCls}
              placeholder="DESK-001"
            />
          </Field>
          <Field label="Code-barres">
            <input
              type="text"
              value={form.barcode}
              onChange={(e) => update('barcode', e.target.value)}
              className={inputCls}
              placeholder="3700210030011"
            />
          </Field>
        </div>

        <Field label="Nom du produit" required>
          <input
            type="text"
            value={form.name}
            onChange={(e) => update('name', e.target.value)}
            className={inputCls}
            placeholder="Dell OptiPlex 7090 SFF"
          />
        </Field>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Field label="Catégorie">
            <select
              value={form.category_id}
              onChange={(e) => update('category_id', e.target.value)}
              className={inputCls}
            >
              <option value="">—</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </Field>
          <Field label="Marque">
            <select
              value={form.brand_id}
              onChange={(e) => update('brand_id', e.target.value)}
              className={inputCls}
            >
              <option value="">—</option>
              {brands.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </Field>
          <Field label="Fournisseur">
            <select
              value={form.supplier_id}
              onChange={(e) => update('supplier_id', e.target.value)}
              className={inputCls}
            >
              <option value="">—</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </Field>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Field label="Modèle">
            <input
              type="text"
              value={form.model}
              onChange={(e) => update('model', e.target.value)}
              className={inputCls}
            />
          </Field>
          <Field label="Numéro de série">
            <input
              type="text"
              value={form.serial_number}
              onChange={(e) => update('serial_number', e.target.value)}
              className={inputCls}
            />
          </Field>
          <Field label="Garantie">
            <input
              type="text"
              value={form.warranty}
              onChange={(e) => update('warranty', e.target.value)}
              className={inputCls}
              placeholder="2 ans"
            />
          </Field>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <Field label="Prix d'achat (FCFA)">
            <input
              type="number"
              step="0.01"
              min="0"
              value={form.purchase_price}
              onChange={(e) => update('purchase_price', parseFloat(e.target.value) || 0)}
              className={inputCls}
            />
          </Field>
          <Field label="Prix de vente (FCFA)">
            <input
              type="number"
              step="0.01"
              min="0"
              value={form.sale_price}
              onChange={(e) => update('sale_price', parseFloat(e.target.value) || 0)}
              className={inputCls}
            />
          </Field>
          <Field label="Quantité">
            <input
              type="number"
              min="0"
              value={form.quantity}
              onChange={(e) => update('quantity', parseInt(e.target.value) || 0)}
              className={inputCls}
            />
          </Field>
          <Field label="Seuil d'alerte">
            <input
              type="number"
              min="0"
              value={form.min_threshold}
              onChange={(e) => update('min_threshold', parseInt(e.target.value) || 0)}
              className={inputCls}
            />
          </Field>
        </div>

        <Field label="Image (URL)">
          <input
            type="text"
            value={form.image_url}
            onChange={(e) => update('image_url', e.target.value)}
            className={inputCls}
            placeholder="https://..."
          />
        </Field>

        <Field label="Description">
          <textarea
            value={form.description}
            onChange={(e) => update('description', e.target.value)}
            rows={3}
            className={`${inputCls} resize-none`}
          />
        </Field>

        <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-lg text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 transition"
          >
            Annuler
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 transition"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {product ? 'Enregistrer' : 'Créer le produit'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

const inputCls =
  'w-full px-3 py-2.5 rounded-lg border border-slate-200 bg-white text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition text-sm';

function Field({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="block text-sm font-medium text-slate-700 mb-1.5">
        {label}
        {required && <span className="text-red-500 ml-0.5">*</span>}
      </label>
      {children}
    </div>
  );
}
