import type { UserRole } from '@/lib/supabase';

export interface Category {
  id: string;
  name: string;
  description: string | null;
  created_at: string;
}

export interface Brand {
  id: string;
  name: string;
  description: string | null;
  created_at: string;
}

export interface Supplier {
  id: string;
  name: string;
  contact_name: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  created_at: string;
}

export interface Product {
  id: string;
  reference: string;
  barcode: string | null;
  name: string;
  category_id: string | null;
  brand_id: string | null;
  model: string | null;
  serial_number: string | null;
  purchase_price: number;
  sale_price: number;
  quantity: number;
  min_threshold: number;
  warranty: string | null;
  supplier_id: string | null;
  image_url: string | null;
  description: string | null;
  created_at: string;
  updated_at: string;
  categories?: { name: string } | null;
  brands?: { name: string } | null;
  suppliers?: { name: string } | null;
}

export interface ProductFormData {
  reference: string;
  barcode: string;
  name: string;
  category_id: string;
  brand_id: string;
  model: string;
  serial_number: string;
  purchase_price: number;
  sale_price: number;
  quantity: number;
  min_threshold: number;
  warranty: string;
  supplier_id: string;
  image_url: string;
  description: string;
}

export const EMPTY_PRODUCT_FORM: ProductFormData = {
  reference: '',
  barcode: '',
  name: '',
  category_id: '',
  brand_id: '',
  model: '',
  serial_number: '',
  purchase_price: 0,
  sale_price: 0,
  quantity: 0,
  min_threshold: 5,
  warranty: '',
  supplier_id: '',
  image_url: '',
  description: '',
};

export const REPAIR_STATUSES = {
  received: 'Reçu',
  diagnostic: 'Diagnostic',
  repairing: 'Réparation',
  completed: 'Terminé',
  delivered: 'Livré',
} as const;

export type RepairStatus = keyof typeof REPAIR_STATUSES;

export interface Customer {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  neighborhood: string | null;
  created_at: string;
}

export interface Sale {
  id: string;
  invoice_number: string;
  customer_id: string | null;
  user_id: string;
  subtotal: number;
  discount: number;
  tax_rate: number;
  tax_amount: number;
  total: number;
  payment_method: string | null;
  status: string;
  customer_signature: string | null;
  seller_signature: string | null;
  created_at: string;
  customers?: { name: string; phone: string | null; address: string | null; neighborhood: string | null } | null;
  sale_items?: SaleItem[];
}

export interface SaleItem {
  id: string;
  sale_id: string;
  product_id: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  products?: { name: string; reference: string } | null;
}

export interface Repair {
  id: string;
  customer_id: string | null;
  device: string;
  brand_id: string | null;
  model: string | null;
  serial_number: string | null;
  reported_issue: string;
  diagnosis: string | null;
  replaced_parts: string | null;
  technician: string | null;
  cost: number;
  status: RepairStatus;
  created_at: string;
  updated_at: string;
  customers?: { name: string } | null;
  brands?: { name: string } | null;
}

export const PURCHASE_STATUSES = {
  pending: 'En attente',
  received: 'Reçue',
  cancelled: 'Annulée',
} as const;

export type PurchaseStatus = keyof typeof PURCHASE_STATUSES;

export interface PurchaseItem {
  id: string;
  purchase_id: string;
  product_id: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  products?: { name: string; reference: string } | null;
}

export interface Purchase {
  id: string;
  reference: string;
  supplier_id: string | null;
  user_id: string;
  status: PurchaseStatus;
  total: number;
  notes: string | null;
  created_at: string;
  suppliers?: { name: string } | null;
  purchase_items?: PurchaseItem[];
}

export interface StockMovement {
  id: string;
  product_id: string;
  user_id: string | null;
  movement_type: 'in' | 'out' | 'adjust';
  quantity: number;
  reason: string | null;
  reference_type: string | null;
  reference_id: string | null;
  created_at: string;
  products?: { name: string; reference: string } | null;
}

export type NotificationType =
  | 'stock_low'
  | 'stock_out'
  | 'repair_update'
  | 'sale_created'
  | 'repair_assigned'
  | 'system';

export interface AppNotification {
  id: string;
  user_id: string | null;
  type: NotificationType;
  title: string;
  message: string;
  link: string | null;
  read: boolean;
  created_at: string;
}

export type { UserRole };

export interface AppSettings {
  id: number;
  company_name: string;
  company_address: string | null;
  company_phone: string | null;
  company_email: string | null;
  company_tax_id: string | null;
  company_logo_url: string | null;
  default_currency: string;
  default_tax_rate: number;
  updated_at: string;
}

export const ROLES = {
  admin: 'Administrateur',
  secretaire: 'Secrétaire',
  magasinier: 'Magasinier',
} as const;

export const RESOURCES: Record<string, string> = {
  dashboard: 'Tableau de bord',
  products: 'Produits',
  categories: 'Catégories',
  brands: 'Marques',
  suppliers: 'Fournisseurs',
  purchases: 'Achats',
  stock: 'Stock',
  sales: 'Ventes',
  customers: 'Clients',
  repairs: 'Dépannage',
  reports: 'Rapports',
  notifications: 'Notifications',
  settings: 'Paramètres',
  cash: 'Caisse',
};

export const RESOURCE_ORDER = Object.keys(RESOURCES);

export const DEFAULT_ROLE_PERMISSIONS: Record<UserRole, string[]> = {
  admin: [
    'dashboard',
    'products',
    'categories',
    'brands',
    'suppliers',
    'purchases',
    'stock',
    'sales',
    'customers',
    'repairs',
    'reports',
    'notifications',
    'settings',
    'cash',
  ],
  secretaire: [
    'dashboard',
    'products',
    'sales',
    'customers',
    'repairs',
    'notifications',
    'cash',
  ],
  magasinier: [
    'dashboard',
    'products',
    'stock',
    'notifications',
  ],
};

export const ROLE_PERMISSIONS: Record<UserRole, string[]> = DEFAULT_ROLE_PERMISSIONS;

export interface CashTransaction {
  id: string;
  type: 'in' | 'out';
  amount: number;
  description: string;
  category: string | null;
  reference_type: string | null;
  reference_id: string | null;
  reference_number: string | null;
  payment_method: string | null;
  customer_name: string | null;
  user_id: string | null;
  created_at: string;
  profiles?: { full_name: string | null; email: string } | null;
}

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash: 'Espèces',
  card: 'Carte bancaire',
  transfer: 'Virement',
  check: 'Chèque',
  mobile: 'Mobile money',
};

export const REFERENCE_TYPE_LABELS: Record<string, string> = {
  sale: 'Vente',
  sale_cancel: 'Annulation vente',
  manual: 'Manuel',
  repair: 'Réparation',
  purchase: 'Achat',
};

export function canAccess(role: UserRole, resource: string): boolean {
  return ROLE_PERMISSIONS[role]?.includes(resource) ?? false;
}
