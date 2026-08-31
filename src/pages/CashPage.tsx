import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Wallet,
  TrendingUp,
  TrendingDown,
  Plus,
  Loader2,
  X,
  ArrowDownCircle,
  ArrowUpCircle,
  Receipt,
  Search,
  Calendar,
  FileText,
  FileSpreadsheet,
  FileDown,
  Printer,
  ChevronDown,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import type { CashTransaction } from '@/lib/types';
import { PAYMENT_METHOD_LABELS, REFERENCE_TYPE_LABELS } from '@/lib/types';
import { Modal } from '@/components/ui/Modal';
import {
  downloadCashReportPDF,
  downloadCashReportCSV,
  downloadCashReportExcel,
  printCashReport,
  type CashReportData,
  type CompanyInfo,
} from '@/lib/cashExport';

const currency = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} FCFA`;

const EXPENSE_CATEGORIES = [
  'Produits ménagers',
  'Nutrition',
  'Eau & Électricité',
  'Transport',
  'Fournitures',
  'Maintenance',
  'Salaires',
  'Communication',
  'Autre',
];

type DateFilter = 'today' | 'yesterday' | 'week' | 'month' | 'custom' | 'all';

const DATE_FILTER_LABELS: Record<DateFilter, string> = {
  today: "Aujourd'hui",
  yesterday: 'Hier',
  week: 'Cette semaine',
  month: 'Ce mois',
  custom: 'Période personnalisée',
  all: 'Tout l\'historique',
};

function startOfDay(d: Date): Date {
  const r = new Date(d);
  r.setHours(0, 0, 0, 0);
  return r;
}

function endOfDay(d: Date): Date {
  const r = new Date(d);
  r.setHours(23, 59, 59, 999);
  return r;
}

function getRange(filter: DateFilter, customStart?: string, customEnd?: string): { start: Date; end: Date } {
  const now = new Date();
  switch (filter) {
    case 'today':
      return { start: startOfDay(now), end: endOfDay(now) };
    case 'yesterday': {
      const y = new Date(now);
      y.setDate(y.getDate() - 1);
      return { start: startOfDay(y), end: endOfDay(y) };
    }
    case 'week': {
      const start = startOfDay(now);
      const day = start.getDay() || 7; // Monday = 1
      start.setDate(start.getDate() - (day - 1));
      return { start, end: endOfDay(now) };
    }
    case 'month': {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      return { start, end: endOfDay(now) };
    }
    case 'custom': {
      if (customStart && customEnd) {
        return {
          start: startOfDay(new Date(customStart)),
          end: endOfDay(new Date(customEnd)),
        };
      }
      return { start: new Date(0), end: endOfDay(now) };
    }
    default:
      return { start: new Date(0), end: endOfDay(now) };
  }
}

function fmtRangeLabel(start: Date, end: Date): string {
  const f = (d: Date) =>
    d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  if (start.getTime() === 0) return 'Tout l\'historique';
  return `${f(start)} → ${f(end)}`;
}

export default function CashPage() {
  const { profile } = useAuth();
  const [transactions, setTransactions] = useState<CashTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [dateFilter, setDateFilter] = useState<DateFilter>('today');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [search, setSearch] = useState('');
  const [exporting, setExporting] = useState(false);
  const [company, setCompany] = useState<CompanyInfo | null>(null);

  const fetchTransactions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: fetchError } = await supabase
        .from('cash_transactions')
        .select('*')
        .order('created_at', { ascending: false });

      if (fetchError) throw fetchError;

      const rawTransactions = (data || []) as CashTransaction[];
      const userIds = [...new Set(rawTransactions.map((t) => t.user_id).filter(Boolean))] as string[];
      let transactionsWithProfiles = rawTransactions;

      if (userIds.length > 0) {
        const { data: profiles, error: profilesError } = await supabase
          .rpc('get_user_names', { p_user_ids: userIds });

        if (!profilesError && profiles) {
          const profilesById = new Map(
            (profiles as { id: string; full_name: string | null; email: string }[]).map(
              (p) => [p.id, p]
            )
          );
          transactionsWithProfiles = rawTransactions.map((t) => ({
            ...t,
            profiles: t.user_id ? profilesById.get(t.user_id) ?? null : null,
          }));
        }
      }

      setTransactions(transactionsWithProfiles);
    } catch (err) {
      setError(
        err instanceof Error
          ? 'Impossible de charger l\'historique de caisse.'
          : 'Erreur lors du chargement'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchCompany = useCallback(async () => {
    try {
      const { data } = await supabase
        .from('settings')
        .select('company_name, company_address, company_phone, company_email, company_tax_id, company_logo_url')
        .eq('id', 1)
        .maybeSingle();
      if (data) {
        setCompany({
          name: data.company_name ?? 'StockPro',
          address: data.company_address,
          phone: data.company_phone,
          email: data.company_email,
          taxId: data.company_tax_id,
          logo_url: data.company_logo_url,
        });
      }
    } catch {
      // ignore — exports fall back to defaults
    }
  }, []);

  useEffect(() => {
    fetchTransactions();
    fetchCompany();
  }, [fetchTransactions, fetchCompany]);

  const range = useMemo(
    () => getRange(dateFilter, customStart, customEnd),
    [dateFilter, customStart, customEnd]
  );

  const periodLabel = useMemo(() => fmtRangeLabel(range.start, range.end), [range]);

  const filteredTx = useMemo(() => {
    let list = transactions.filter((t) => {
      const d = new Date(t.created_at);
      return d >= range.start && d <= range.end;
    });
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (t) =>
          t.description.toLowerCase().includes(q) ||
          (t.category ?? '').toLowerCase().includes(q) ||
          (t.reference_number ?? '').toLowerCase().includes(q) ||
          (t.customer_name ?? '').toLowerCase().includes(q) ||
          (t.profiles?.full_name ?? '').toLowerCase().includes(q)
      );
    }
    return list;
  }, [transactions, range, search]);

  const stats = useMemo(() => {
    const totalIn = filteredTx.filter((t) => t.type === 'in').reduce((s, t) => s + t.amount, 0);
    const totalOut = filteredTx.filter((t) => t.type === 'out').reduce((s, t) => s + t.amount, 0);
    const balance = totalIn - totalOut;
    return { totalIn, totalOut, balance, count: filteredTx.length };
  }, [filteredTx]);

  const overallBalance = useMemo(() => {
    const totalIn = transactions.filter((t) => t.type === 'in').reduce((s, t) => s + t.amount, 0);
    const totalOut = transactions.filter((t) => t.type === 'out').reduce((s, t) => s + t.amount, 0);
    return totalIn - totalOut;
  }, [transactions]);

  const todayStats = useMemo(() => {
    const today = startOfDay(new Date());
    const todayTx = transactions.filter((t) => new Date(t.created_at) >= today);
    const totalIn = todayTx.filter((t) => t.type === 'in').reduce((s, t) => s + t.amount, 0);
    const totalOut = todayTx.filter((t) => t.type === 'out').reduce((s, t) => s + t.amount, 0);
    return { totalIn, totalOut, balance: totalIn - totalOut, count: todayTx.length };
  }, [transactions]);

  function buildReportData(): CashReportData {
    return {
      periodLabel,
      startDate: range.start.toISOString(),
      endDate: range.end.toISOString(),
      transactions: filteredTx,
      totalIn: stats.totalIn,
      totalOut: stats.totalOut,
      balance: stats.balance,
      count: stats.count,
      generatedBy: profile?.full_name || profile?.email || '—',
    };
  }

  async function handleExport(kind: 'pdf' | 'csv' | 'excel' | 'print') {
    if (filteredTx.length === 0) return;
    setExporting(true);
    try {
      const report = buildReportData();
      if (kind === 'pdf') await downloadCashReportPDF(report, company ?? undefined);
      else if (kind === 'csv') downloadCashReportCSV(report);
      else if (kind === 'excel') downloadCashReportExcel(report);
      else printCashReport(report, company ?? undefined);
    } catch {
      setError('L\'export a échoué. Réessayez.');
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Caisse</h1>
          <p className="text-slate-500 mt-1">
            Gérez les entrées et sorties d'argent de l'entreprise
          </p>
        </div>
        <button
          onClick={() => setAddOpen(true)}
          className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 transition shadow-sm"
        >
          <Plus className="w-4 h-4" />
          Nouvelle opération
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

      {/* Balance cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-gradient-to-br from-blue-600 to-blue-700 rounded-2xl p-5 text-white">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs font-medium text-blue-100 uppercase tracking-wide">Solde en caisse</p>
            <Wallet className="w-5 h-5 text-blue-200" />
          </div>
          <p className="text-2xl font-bold">{currency(overallBalance)}</p>
          <p className="text-xs text-blue-200 mt-1">Solde total cumulé</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">Entrées du jour</p>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 flex items-center justify-center">
              <ArrowDownCircle className="w-4 h-4 text-emerald-600" />
            </div>
          </div>
          <p className="text-xl font-bold text-emerald-600">{currency(todayStats.totalIn)}</p>
          <p className="text-xs text-slate-500 mt-0.5">{todayStats.count} opération(s)</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">Sorties du jour</p>
            <div className="w-8 h-8 rounded-lg bg-red-50 flex items-center justify-center">
              <ArrowUpCircle className="w-4 h-4 text-red-600" />
            </div>
          </div>
          <p className="text-xl font-bold text-red-600">{currency(todayStats.totalOut)}</p>
          <p className="text-xs text-slate-500 mt-0.5">Dépenses du jour</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">Solde du jour</p>
            <div className="w-8 h-8 rounded-lg bg-amber-50 flex items-center justify-center">
              <Receipt className="w-4 h-4 text-amber-600" />
            </div>
          </div>
          <p className={`text-xl font-bold ${todayStats.balance >= 0 ? 'text-slate-900' : 'text-red-600'}`}>
            {currency(todayStats.balance)}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">Entrées - Sorties</p>
        </div>
      </div>

      {/* Filter bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 bg-white rounded-lg border border-slate-200 p-1 w-fit">
          {(Object.keys(DATE_FILTER_LABELS) as DateFilter[]).map((f) => (
            <button
              key={f}
              onClick={() => setDateFilter(f)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition ${
                dateFilter === f ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {DATE_FILTER_LABELS[f]}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {dateFilter === 'custom' && (
            <div className="flex items-center gap-2 bg-white rounded-lg border border-slate-200 px-3 py-1.5">
              <Calendar className="w-4 h-4 text-slate-400" />
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="text-xs text-slate-700 outline-none bg-transparent"
              />
              <span className="text-slate-400 text-xs">→</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="text-xs text-slate-700 outline-none bg-transparent"
              />
            </div>
          )}

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher..."
              className="pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 focus:border-blue-400 focus:ring-2 focus:ring-blue-100 outline-none w-full sm:w-56"
            />
          </div>

          <ExportMenu
            disabled={exporting || filteredTx.length === 0}
            onExport={handleExport}
          />
        </div>
      </div>

      {/* Period label */}
      <div className="flex items-center gap-2 text-sm text-slate-500">
        <Calendar className="w-4 h-4" />
        <span>Période analysée : <span className="font-medium text-slate-700">{periodLabel}</span></span>
      </div>

      {/* Period summary */}
      <div className="grid grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 text-center">
          <p className="text-xs text-slate-500 mb-1">Entrées</p>
          <p className="text-lg font-bold text-emerald-600">{currency(stats.totalIn)}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 text-center">
          <p className="text-xs text-slate-500 mb-1">Sorties</p>
          <p className="text-lg font-bold text-red-600">{currency(stats.totalOut)}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 text-center">
          <p className="text-xs text-slate-500 mb-1">Solde net</p>
          <p className={`text-lg font-bold ${stats.balance >= 0 ? 'text-slate-900' : 'text-red-600'}`}>
            {currency(stats.balance)}
          </p>
        </div>
      </div>

      {/* Transactions table */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5">
        <h2 className="text-sm font-semibold text-slate-900 mb-4 flex items-center gap-2">
          <Receipt className="w-4 h-4 text-blue-600" />
          Historique des opérations
          <span className="text-xs font-normal text-slate-400">({filteredTx.length})</span>
        </h2>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
          </div>
        ) : filteredTx.length === 0 ? (
          <p className="text-sm text-slate-400 text-center py-12">Aucune opération sur cette période.</p>
        ) : (
          <div className="overflow-x-auto -mx-5 px-5">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200">
                  <th className="text-left py-2.5 px-3 font-medium text-slate-500">Date</th>
                  <th className="text-left py-2.5 px-3 font-medium text-slate-500 hidden md:table-cell">Réf.</th>
                  <th className="text-left py-2.5 px-3 font-medium text-slate-500">Type</th>
                  <th className="text-left py-2.5 px-3 font-medium text-slate-500">Description</th>
                  <th className="text-left py-2.5 px-3 font-medium text-slate-500 hidden lg:table-cell">Utilisateur</th>
                  <th className="text-left py-2.5 px-3 font-medium text-slate-500 hidden xl:table-cell">Client</th>
                  <th className="text-left py-2.5 px-3 font-medium text-slate-500 hidden lg:table-cell">Paiement</th>
                  <th className="text-right py-2.5 px-3 font-medium text-slate-500">Montant</th>
                </tr>
              </thead>
              <tbody>
                {filteredTx.map((t) => (
                  <tr key={t.id} className="border-b border-slate-100 hover:bg-slate-50 transition">
                    <td className="py-3 px-3 text-slate-500 whitespace-nowrap">
                      {new Date(t.created_at).toLocaleString('fr-FR', {
                        day: '2-digit',
                        month: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="py-3 px-3 text-slate-500 hidden md:table-cell font-mono text-xs">
                      {t.reference_number ?? '—'}
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-full text-xs font-medium ${
                          t.type === 'in'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-red-50 text-red-700'
                        }`}
                      >
                        {t.type === 'in' ? <ArrowDownCircle className="w-3 h-3" /> : <ArrowUpCircle className="w-3 h-3" />}
                        {t.reference_type ? (REFERENCE_TYPE_LABELS[t.reference_type] ?? t.reference_type) : (t.type === 'in' ? 'Entrée' : 'Sortie')}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-medium text-slate-900">
                      {t.description}
                      {t.category && (
                        <span className="ml-2 px-1.5 py-0.5 rounded bg-slate-100 text-xs text-slate-500">{t.category}</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-slate-500 hidden lg:table-cell">
                      {t.profiles?.full_name ?? t.profiles?.email ?? '—'}
                    </td>
                    <td className="py-3 px-3 text-slate-500 hidden xl:table-cell">
                      {t.customer_name ?? '—'}
                    </td>
                    <td className="py-3 px-3 text-slate-500 hidden lg:table-cell">
                      {t.payment_method ? (PAYMENT_METHOD_LABELS[t.payment_method] ?? t.payment_method) : '—'}
                    </td>
                    <td className={`py-3 px-3 text-right font-semibold whitespace-nowrap ${t.type === 'in' ? 'text-emerald-600' : 'text-red-600'}`}>
                      {t.type === 'in' ? '+' : '−'} {currency(t.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-200">
                  <td className="py-3 px-3 font-semibold text-slate-900" colSpan={7}>
                    Solde net ({filteredTx.length} opération{filteredTx.length > 1 ? 's' : ''})
                  </td>
                  <td className={`py-3 px-3 text-right font-bold ${stats.balance >= 0 ? 'text-slate-900' : 'text-red-600'}`}>
                    {currency(stats.balance)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      <AddExpenseModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onAdded={() => {
          setAddOpen(false);
          fetchTransactions();
        }}
        userName={profile?.full_name ?? ''}
      />
    </div>
  );
}

// =========================================================
// Export dropdown menu
// =========================================================

function ExportMenu({
  disabled,
  onExport,
}: {
  disabled: boolean;
  onExport: (kind: 'pdf' | 'csv' | 'excel' | 'print') => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        disabled={disabled}
        className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition"
      >
        <FileDown className="w-4 h-4" />
        <span className="hidden sm:inline">Exporter</span>
        <ChevronDown className="w-3.5 h-3.5" />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute right-0 mt-2 w-52 bg-white rounded-xl shadow-lg border border-slate-200 py-1 z-20">
            <button
              onClick={() => { setOpen(false); onExport('pdf'); }}
              className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 transition"
            >
              <FileText className="w-4 h-4 text-red-500" />
              Export PDF
            </button>
            <button
              onClick={() => { setOpen(false); onExport('excel'); }}
              className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 transition"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              Export Excel
            </button>
            <button
              onClick={() => { setOpen(false); onExport('csv'); }}
              className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 transition"
            >
              <FileDown className="w-4 h-4 text-blue-500" />
              Export CSV
            </button>
            <div className="border-t border-slate-100 my-1" />
            <button
              onClick={() => { setOpen(false); onExport('print'); }}
              className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 transition"
            >
              <Printer className="w-4 h-4 text-slate-500" />
              Imprimer
            </button>
          </div>
        </>
      )}
    </div>
  );
}

// =========================================================
// Add Expense Modal
// =========================================================

function AddExpenseModal({
  open,
  onClose,
  onAdded,
  userName: _userName,
}: {
  open: boolean;
  onClose: () => void;
  onAdded: () => void;
  userName: string;
}) {
  const [type, setType] = useState<'in' | 'out'>('out');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function reset() {
    setType('out');
    setAmount('');
    setDescription('');
    setCategory(EXPENSE_CATEGORIES[0]);
    setError(null);
  }

  async function handleSave() {
    setError(null);
    const numAmount = parseFloat(amount);
    if (!numAmount || numAmount <= 0) {
      setError('Le montant doit être supérieur à 0.');
      return;
    }
    if (!description.trim()) {
      setError('La description est obligatoire.');
      return;
    }

    setSaving(true);
    try {
      const { error: insertError } = await supabase.from('cash_transactions').insert({
        type,
        amount: numAmount,
        description: description.trim(),
        category: type === 'out' ? category : null,
        reference_type: 'manual',
      });

      if (insertError) throw insertError;

      reset();
      onAdded();
    } catch {
      setError('Erreur lors de l\'enregistrement. Réessayez.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Nouvelle transaction" size="md">
      <div className="space-y-4">
        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
            {error}
          </div>
        )}

        {/* Type selector */}
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setType('out')}
            className={`flex items-center gap-2 px-4 py-3 rounded-xl border-2 transition ${
              type === 'out'
                ? 'border-red-500 bg-red-50 text-red-700'
                : 'border-slate-200 text-slate-500 hover:border-slate-300'
            }`}
          >
            <TrendingDown className="w-5 h-5" />
            <span className="text-sm font-medium">Sortie (dépense)</span>
          </button>
          <button
            type="button"
            onClick={() => setType('in')}
            className={`flex items-center gap-2 px-4 py-3 rounded-xl border-2 transition ${
              type === 'in'
                ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                : 'border-slate-200 text-slate-500 hover:border-slate-300'
            }`}
          >
            <TrendingUp className="w-5 h-5" />
            <span className="text-sm font-medium">Entrée</span>
          </button>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            Montant <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <input
              type="number"
              min="0"
              step="1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0"
              className="w-full pl-3 pr-16 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">FCFA</span>
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            Description <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={type === 'out' ? 'Ex: Achat paquet de détergent' : 'Ex: Apport en caisse'}
            className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
          />
        </div>

        {type === 'out' && (
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Catégorie</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition bg-white"
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        )}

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
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            Enregistrer
          </button>
        </div>
      </div>
    </Modal>
  );
}
