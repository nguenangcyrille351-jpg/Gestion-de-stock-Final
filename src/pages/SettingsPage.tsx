import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Building2,
  Users,
  Save,
  Loader2,
  CheckCircle2,
  X,
  Shield,
  UserCircle2,
  Mail,
  Phone,
  MapPin,
  Receipt,
  Percent,
  Plus,
  Trash2,
  UserPlus,
  KeyRound,
  BookOpen,
  Download,
  Pencil,
  Camera,
} from 'lucide-react';
import { supabase, type Profile, type UserRole } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { RESOURCES, RESOURCE_ORDER, ROLES } from '@/lib/types';
import type { AppSettings } from '@/lib/types';
import { Modal, ConfirmDialog } from '@/components/ui/Modal';
import { downloadUserManual } from '@/lib/userManual';

type Tab = 'company' | 'users' | 'permissions';

export default function SettingsPage() {
  const { isAdmin, profile } = useAuth();
  const [tab, setTab] = useState<Tab>('company');

  if (!isAdmin) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-slate-400">
        <Shield className="w-12 h-12 mb-3" />
        <p className="text-sm">Vous n'avez pas accès à cette page.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Paramètres</h1>
          <p className="text-slate-500 mt-1">
            Gérez les informations de votre entreprise et vos utilisateurs
          </p>
        </div>
        <button
          type="button"
          onClick={() => downloadUserManual()}
          className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 transition"
        >
          <BookOpen className="w-4 h-4" />
          Télécharger le manuel
          <Download className="w-4 h-4" />
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-white rounded-xl border border-slate-200 p-1 w-fit">
        <button
          onClick={() => setTab('company')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition ${
            tab === 'company'
              ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/20'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Building2 className="w-4 h-4" />
          Entreprise
        </button>
        <button
          onClick={() => setTab('users')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition ${
            tab === 'users'
              ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/20'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Users className="w-4 h-4" />
          Utilisateurs
        </button>
        <button
          onClick={() => setTab('permissions')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition ${
            tab === 'permissions'
              ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/20'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <KeyRound className="w-4 h-4" />
          Autorisations
        </button>
      </div>

      {tab === 'company' ? (
        <CompanySettings />
      ) : tab === 'users' ? (
        <UserManagement currentUserId={profile?.id} />
      ) : (
        <PermissionsManagement />
      )}
    </div>
  );
}

// =========================================================
// Company Settings
// =========================================================

function CompanySettings() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const fetchSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error } = await supabase
        .from('settings')
        .select('*')
        .eq('id', 1)
        .maybeSingle();

      if (error) throw error;
      setSettings(data as AppSettings | null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur lors du chargement';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  async function handleSave() {
    if (!settings) return;
    setSaving(true);
    setError(null);
    setSuccess(false);

    const { error } = await supabase
      .from('settings')
      .update({
        company_name: settings.company_name,
        company_address: settings.company_address,
        company_phone: settings.company_phone,
        company_email: settings.company_email,
        company_tax_id: settings.company_tax_id,
        company_logo_url: settings.company_logo_url,
        default_currency: settings.default_currency,
        default_tax_rate: settings.default_tax_rate,
      })
      .eq('id', 1);

    if (error) {
      setError(error.message);
      setSaving(false);
      return;
    }

    setSaving(false);
    setSuccess(true);
    setTimeout(() => setSuccess(false), 3000);
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  if (!settings && !loading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
        <p className="text-sm text-slate-500">
          Impossible de charger les paramètres. Vérifiez votre connexion.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="text-red-400 hover:text-red-600">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {success && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          Paramètres enregistrés avec succès.
        </div>
      )}

      {/* Company identity */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-10 h-10 rounded-lg bg-blue-50 flex items-center justify-center">
            <Building2 className="w-5 h-5 text-blue-600" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Identité de l'entreprise</h2>
            <p className="text-sm text-slate-500">Ces informations apparaissent sur les factures et rapports</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field
            label="Nom de l'entreprise"
            icon={Building2}
            value={settings?.company_name ?? ''}
            onChange={(v) => setSettings((s) => (s ? { ...s, company_name: v } : s))}
          />
          <Field
            label="Numéro fiscal (SIRET / TVA)"
            icon={Receipt}
            value={settings?.company_tax_id ?? ''}
            onChange={(v) => setSettings((s) => (s ? { ...s, company_tax_id: v } : s))}
          />
          <Field
            label="Email"
            icon={Mail}
            value={settings?.company_email ?? ''}
            onChange={(v) => setSettings((s) => (s ? { ...s, company_email: v } : s))}
          />
          <Field
            label="Téléphone"
            icon={Phone}
            value={settings?.company_phone ?? ''}
            onChange={(v) => setSettings((s) => (s ? { ...s, company_phone: v } : s))}
          />
          <div className="sm:col-span-2">
            <Field
              label="Adresse"
              icon={MapPin}
              value={settings?.company_address ?? ''}
              onChange={(v) => setSettings((s) => (s ? { ...s, company_address: v } : s))}
            />
          </div>
        </div>
      </div>

      {/* Financial defaults */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-10 h-10 rounded-lg bg-emerald-50 flex items-center justify-center">
            <Percent className="w-5 h-5 text-emerald-600" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Paramètres financiers</h2>
            <p className="text-sm text-slate-500">Valeurs par défaut appliquées aux nouvelles ventes</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Devise
            </label>
            <select
              value={settings?.default_currency ?? 'XOF'}
              onChange={(e) => setSettings((s) => (s ? { ...s, default_currency: e.target.value } : s))}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition bg-white"
            >
              <option value="XOF">Franc CFA (FCFA)</option>
              <option value="EUR">Euro (€)</option>
              <option value="USD">Dollar US ($)</option>
              <option value="MAD">Dirham marocain (MAD)</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Taux de TVA par défaut (%)
            </label>
            <input
              type="number"
              min="0"
              max="100"
              step="0.1"
              value={settings?.default_tax_rate ?? 20}
              onChange={(e) =>
                setSettings((s) => (s ? { ...s, default_tax_rate: parseFloat(e.target.value) || 0 } : s))
              }
              className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
            />
          </div>
        </div>
      </div>

      {/* Save bar */}
      <div className="flex justify-end">
        <button
          onClick={handleSave}
          disabled={saving}
          className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 transition shadow-lg shadow-blue-600/20"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Enregistrer les modifications
        </button>
      </div>
    </div>
  );
}

function Field({
  label,
  icon: Icon,
  value,
  onChange,
}: {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <label className="block text-sm font-medium text-slate-700 mb-1.5">{label}</label>
      <div className="relative">
        <Icon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
        />
      </div>
    </div>
  );
}

// =========================================================
// User Management
// =========================================================

function UserManagement({ currentUserId }: { currentUserId?: string }) {
  const { refreshProfile } = useAuth();
  const [users, setUsers] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Profile | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Profile | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      setUsers(data as Profile[]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur lors du chargement';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  async function handleRoleChange(userId: string, newRole: UserRole) {
    const { error } = await supabase
      .from('profiles')
      .update({ role: newRole })
      .eq('id', userId);

    if (error) {
      setError(error.message);
      return;
    }

    setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, role: newRole } : u)));
    if (userId === currentUserId) refreshProfile();
  }

  async function handleToggleActive(userId: string, active: boolean) {
    const { error } = await supabase
      .from('profiles')
      .update({ active })
      .eq('id', userId);

    if (error) {
      setError(error.message);
      return;
    }

    setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, active } : u)));
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    const { error } = await supabase.from('profiles').delete().eq('id', deleteTarget.id);
    setDeleting(false);
    if (error) {
      setError(error.message);
      return;
    }
    setDeleteTarget(null);
    fetchUsers();
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="text-red-400 hover:text-red-600">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Utilisateurs</h2>
          <p className="text-sm text-slate-500">
            {users.length} utilisateur{users.length > 1 ? 's' : ''} enregistré{users.length > 1 ? 's' : ''}
          </p>
        </div>
        <button
          onClick={() => setAddOpen(true)}
          className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 transition shadow-lg shadow-blue-600/20"
        >
          <UserPlus className="w-4 h-4" />
          Ajouter un utilisateur
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200">
                <th className="text-left text-xs font-semibold text-slate-500 uppercase tracking-wider px-6 py-3">
                  Utilisateur
                </th>
                <th className="text-left text-xs font-semibold text-slate-500 uppercase tracking-wider px-6 py-3">
                  Rôle
                </th>
                <th className="text-left text-xs font-semibold text-slate-500 uppercase tracking-wider px-6 py-3">
                  Statut
                </th>
                <th className="text-right text-xs font-semibold text-slate-500 uppercase tracking-wider px-6 py-3">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((user) => (
                <tr key={user.id} className="hover:bg-slate-50 transition">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      {user.avatar_url ? (
                        <img src={user.avatar_url} alt="" className="w-9 h-9 rounded-full object-cover flex-shrink-0" />
                      ) : (
                        <div className="w-9 h-9 rounded-full bg-blue-600 flex items-center justify-center text-white font-semibold text-sm flex-shrink-0">
                          {getInitials(user.full_name || user.email)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {user.full_name || 'Sans nom'}
                          {user.id === currentUserId && (
                            <span className="ml-2 text-xs text-blue-600 font-normal">(vous)</span>
                          )}
                        </p>
                        <p className="text-xs text-slate-500 truncate">{user.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <select
                      value={user.role}
                      onChange={(e) => handleRoleChange(user.id, e.target.value as UserRole)}
                      disabled={user.id === currentUserId}
                      className="text-sm border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60 disabled:cursor-not-allowed bg-white"
                    >
                      {(Object.keys(ROLES) as UserRole[]).map((r) => (
                        <option key={r} value={r}>
                          {ROLES[r]}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-6 py-4">
                    <button
                      onClick={() => handleToggleActive(user.id, !user.active)}
                      disabled={user.id === currentUserId}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium transition disabled:opacity-60 disabled:cursor-not-allowed ${
                        user.active
                          ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                          : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${user.active ? 'bg-emerald-500' : 'bg-slate-400'}`}
                      />
                      {user.active ? 'Actif' : 'Inactif'}
                    </button>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <button
                      onClick={() => setEditTarget(user)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition mr-1"
                      title="Modifier l'utilisateur"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setDeleteTarget(user)}
                      disabled={user.id === currentUserId}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add user modal */}
      <AddUserModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onAdded={() => {
          setAddOpen(false);
          fetchUsers();
        }}
      />

      <EditUserModal
        user={editTarget}
        open={!!editTarget}
        onClose={() => setEditTarget(null)}
        onUpdated={() => {
          setEditTarget(null);
          fetchUsers();
        }}
      />

      {/* Delete confirmation */}
      <ConfirmDialog
        open={!!deleteTarget}
        title="Supprimer l'utilisateur"
        message={`Voulez-vous vraiment supprimer le compte de ${deleteTarget?.email} ? Cette action est irréversible.`}
        confirmLabel="Supprimer"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
        loading={deleting}
      />
    </div>
  );
}

// =========================================================
// Add User Modal
// =========================================================

function AddUserModal({
  open,
  onClose,
  onAdded,
}: {
  open: boolean;
  onClose: () => void;
  onAdded: () => void;
}) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('magasinier');
  const [avatarData, setAvatarData] = useState('');
  const [avatarPreview, setAvatarPreview] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function reset() {
    setFullName('');
    setEmail('');
    setPassword('');
    setRole('magasinier');
    setAvatarData('');
    setAvatarPreview('');
    setError(null);
  }

  async function handleCreate() {
    setError(null);
    if (!email.trim() || !password.trim()) {
      setError('Email et mot de passe sont obligatoires.');
      return;
    }
    if (password.length < 6) {
      setError('Le mot de passe doit contenir au moins 6 caractères.');
      return;
    }

    setSaving(true);
    try {
      const { error: createError } = await supabase.functions.invoke('create-user', {
        body: {
          email: email.trim(),
          password,
          full_name: fullName.trim(),
          role,
          avatar_data: avatarData,
          avatar_content_type: avatarData ? avatarData.split(';')[0].replace('data:', '') : '',
        },
      });

      if (createError) throw new Error('Impossible de créer cet utilisateur. Vérifiez les informations saisies.');

      reset();
      onAdded();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur lors de la création';
      setError(msg);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Ajouter un utilisateur" size="md">
      <div className="space-y-4">
        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
            {error}
          </div>
        )}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            Nom complet
          </label>
          <div className="relative">
            <UserCircle2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Jean Dupont"
              className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
            />
          </div>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            Email <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="jean@entreprise.com"
              className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
            />
          </div>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            Mot de passe <span className="text-red-500">*</span>
          </label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Minimum 6 caractères"
            className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
          />
        </div>
        <AvatarPicker value={avatarPreview} onChange={(dataUrl) => { setAvatarData(dataUrl); setAvatarPreview(dataUrl); }} />
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            Rôle
          </label>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as UserRole)}
            className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition bg-white"
          >
            {(Object.keys(ROLES) as UserRole[]).map((r) => (
              <option key={r} value={r}>
                {ROLES[r]}
              </option>
            ))}
          </select>
        </div>
        <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
          <button
            onClick={onClose}
            className="px-4 py-2.5 rounded-lg text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 transition"
          >
            Annuler
          </button>
          <button
            onClick={handleCreate}
            disabled={saving}
            className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 transition"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            Créer l'utilisateur
          </button>
        </div>
      </div>
    </Modal>
  );
}

function PermissionsManagement() {
  const [permissions, setPermissions] = useState<Record<UserRole, Set<string>>>({
    admin: new Set(),
    secretaire: new Set(),
    magasinier: new Set(),
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const loadPermissions = useCallback(async () => {
    setLoading(true);
    setError(null);
    const { data, error: loadError } = await supabase.from('role_permissions').select('role, resource');
    if (loadError) {
      setError('Impossible de charger les autorisations.');
      setLoading(false);
      return;
    }

    const next: Record<UserRole, Set<string>> = {
      admin: new Set(),
      secretaire: new Set(),
      magasinier: new Set(),
    };
    (data ?? []).forEach((row) => {
      if (row.role in next && row.resource in RESOURCES) {
        next[row.role as UserRole].add(row.resource);
      }
    });
    setPermissions(next);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadPermissions();
  }, [loadPermissions]);

  async function togglePermission(role: UserRole, resource: string) {
    const enabled = permissions[role].has(resource);
    setSaving(`${role}:${resource}`);
    setError(null);
    const result = enabled
      ? await supabase.from('role_permissions').delete().eq('role', role).eq('resource', resource)
      : await supabase.from('role_permissions').insert({ role, resource });

    if (result.error) {
      setError('Impossible de modifier cette autorisation.');
    } else {
      setPermissions((current) => {
        const next = { ...current, [role]: new Set(current[role]) };
        if (enabled) next[role].delete(resource);
        else next[role].add(resource);
        return next;
      });
      setSuccess(true);
      setTimeout(() => setSuccess(false), 2500);
    }
    setSaving(null);
  }

  if (loading) {
    return <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-blue-600" /></div>;
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Autorisations par rôle</h2>
        <p className="text-sm text-slate-500">Choisissez les écrans accessibles à chaque type d'utilisateur.</p>
      </div>
      {error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">{error}</div>}
      {success && <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm">Autorisation enregistrée.</div>}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px]">
            <thead><tr className="bg-slate-50 border-b border-slate-200">
              <th className="text-left text-xs font-semibold text-slate-500 uppercase tracking-wider px-6 py-3">Écran</th>
              {(Object.keys(ROLES) as UserRole[]).map((role) => <th key={role} className="text-center text-xs font-semibold text-slate-500 uppercase tracking-wider px-6 py-3">{ROLES[role]}</th>)}
            </tr></thead>
            <tbody className="divide-y divide-slate-100">
              {RESOURCE_ORDER.map((resource) => <tr key={resource} className="hover:bg-slate-50 transition">
                <td className="px-6 py-4 text-sm font-medium text-slate-800">{RESOURCES[resource]}</td>
                {(Object.keys(ROLES) as UserRole[]).map((role) => {
                  const key = `${role}:${resource}`;
                  const enabled = permissions[role].has(resource);
                  return <td key={role} className="px-6 py-4 text-center"><button type="button" onClick={() => togglePermission(role, resource)} disabled={saving === key} aria-label={`${enabled ? 'Retirer' : 'Donner'} l'accès ${RESOURCES[resource]} à ${ROLES[role]}`} className={`w-10 h-6 rounded-full p-1 transition ${enabled ? 'bg-blue-600' : 'bg-slate-300'} disabled:opacity-50`}><span className={`block w-4 h-4 rounded-full bg-white transition ${enabled ? 'translate-x-4' : ''}`} /></button></td>;
                })}
              </tr>)}
            </tbody>
          </table>
        </div>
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

// =========================================================
// Avatar Picker
// =========================================================

function AvatarPicker({ value, onChange }: { value: string; onChange: (dataUrl: string) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);

  function handleFile(file: File) {
    if (!file.type.startsWith('image/')) return;
    if (file.size > 3 * 1024 * 1024) return;
    const reader = new FileReader();
    reader.onload = () => onChange(reader.result as string);
    reader.readAsDataURL(file);
  }

  return (
    <div className="flex items-center gap-4">
      <div className="relative">
        {value ? (
          <img src={value} alt="" className="w-16 h-16 rounded-full object-cover border-2 border-slate-200" />
        ) : (
          <div className="w-16 h-16 rounded-full bg-slate-100 border-2 border-slate-200 flex items-center justify-center text-slate-400">
            <Camera className="w-6 h-6" />
          </div>
        )}
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-blue-600 text-white flex items-center justify-center shadow-sm hover:bg-blue-700 transition"
          title="Choisir une photo"
        >
          <Camera className="w-3.5 h-3.5" />
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleFile(file);
            e.target.value = '';
          }}
        />
      </div>
      <div>
        <p className="text-sm font-medium text-slate-700">Photo de profil</p>
        <p className="text-xs text-slate-500">JPG, PNG ou WebP — 3 Mo max</p>
        {value && (
          <button
            type="button"
            onClick={() => onChange('')}
            className="text-xs text-red-500 hover:text-red-600 mt-1"
          >
            Retirer la photo
          </button>
        )}
      </div>
    </div>
  );
}

// =========================================================
// Edit User Modal
// =========================================================

function EditUserModal({
  user,
  open,
  onClose,
  onUpdated,
}: {
  user: Profile | null;
  open: boolean;
  onClose: () => void;
  onUpdated: () => void;
}) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('magasinier');
  const [active, setActive] = useState(true);
  const [avatarData, setAvatarData] = useState('');
  const [avatarPreview, setAvatarPreview] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setFullName(user.full_name ?? '');
      setEmail(user.email);
      setRole(user.role);
      setActive(user.active);
      setAvatarData('');
      setAvatarPreview(user.avatar_url ?? '');
      setError(null);
      setPassword('');
    }
  }, [user]);

  async function handleSave() {
    if (!user) return;
    setError(null);
    if (!email.trim()) {
      setError('L\'email est obligatoire.');
      return;
    }
    if (password && password.length < 6) {
      setError('Le mot de passe doit contenir au moins 6 caractères.');
      return;
    }

    setSaving(true);
    try {
      const { error: updateError } = await supabase.functions.invoke('create-user', {
        body: {
          action: 'update',
          user_id: user.id,
          email: email.trim(),
          password: password || undefined,
          full_name: fullName.trim(),
          role,
          active,
          avatar_data: avatarData,
          avatar_content_type: avatarData ? avatarData.split(';')[0].replace('data:', '') : '',
        },
      });

      if (updateError) throw new Error('Impossible de modifier cet utilisateur.');

      onUpdated();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur lors de la modification';
      setError(msg);
    } finally {
      setSaving(false);
    }
  }

  if (!user) return null;

  return (
    <Modal open={open} onClose={onClose} title="Modifier l'utilisateur" size="md">
      <div className="space-y-4">
        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
            {error}
          </div>
        )}
        <AvatarPicker value={avatarPreview} onChange={(dataUrl) => { setAvatarData(dataUrl); setAvatarPreview(dataUrl); }} />
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">Nom complet</label>
          <div className="relative">
            <UserCircle2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Jean Dupont"
              className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
            />
          </div>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            Email <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
            />
          </div>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            Nouveau mot de passe
          </label>
          <p className="text-xs text-slate-500 mb-1.5">Laisser vide pour conserver le mot de passe actuel.</p>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Minimum 6 caractères"
            className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">Rôle</label>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as UserRole)}
            className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition bg-white"
          >
            {(Object.keys(ROLES) as UserRole[]).map((r) => (
              <option key={r} value={r}>
                {ROLES[r]}
              </option>
            ))}
          </select>
        </div>
        <label className="flex items-center gap-2.5 cursor-pointer">
          <button
            type="button"
            onClick={() => setActive(!active)}
            className={`w-10 h-6 rounded-full p-1 transition ${active ? 'bg-emerald-500' : 'bg-slate-300'}`}
          >
            <span className={`block w-4 h-4 rounded-full bg-white transition ${active ? 'translate-x-4' : ''}`} />
          </button>
          <span className="text-sm text-slate-700">{active ? 'Compte actif' : 'Compte désactivé'}</span>
        </label>
        <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
          <button
            onClick={onClose}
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
            Enregistrer
          </button>
        </div>
      </div>
    </Modal>
  );
}
