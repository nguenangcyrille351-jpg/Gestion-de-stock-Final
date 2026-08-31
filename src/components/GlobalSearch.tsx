import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, X, Package, Users, Wrench, Receipt, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';

interface SearchResult {
  id: string;
  type: 'product' | 'customer' | 'repair' | 'sale';
  label: string;
  sub: string;
  route: string;
}

const TYPE_META = {
  product: { icon: Package, color: 'text-blue-600', bg: 'bg-blue-50', label: 'Produit' },
  customer: { icon: Users, color: 'text-violet-600', bg: 'bg-violet-50', label: 'Client' },
  repair: { icon: Wrench, color: 'text-amber-600', bg: 'bg-amber-50', label: 'Réparation' },
  sale: { icon: Receipt, color: 'text-emerald-600', bg: 'bg-emerald-50', label: 'Vente' },
} as const;

export default function GlobalSearch() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [highlightIndex, setHighlightIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const search = useCallback(async (q: string) => {
    if (q.trim().length < 2) {
      setResults([]);
      return;
    }

    const safe = q.replace(/[%_,()]/g, ' ').trim();
    if (!safe) {
      setResults([]);
      return;
    }

    setLoading(true);
    try {
      const [productsRes, customersRes, repairsRes, salesRes] = await Promise.all([
        supabase
          .from('products')
          .select('id, name, reference')
          .or(`name.ilike.%${safe}%,reference.ilike.%${safe}%`)
          .limit(5),
        supabase
          .from('customers')
          .select('id, name, phone')
          .or(`name.ilike.%${safe}%,phone.ilike.%${safe}%`)
          .limit(5),
        supabase
          .from('repairs')
          .select('id, device, model, customers(name)')
          .or(`device.ilike.%${safe}%,model.ilike.%${safe}%`)
          .limit(5),
        supabase
          .from('sales')
          .select('id, invoice_number, customers(name)')
          .ilike('invoice_number', `%${safe}%`)
          .limit(5),
      ]);

      const items: SearchResult[] = [];

      for (const p of productsRes.data || []) {
        items.push({
          id: p.id,
          type: 'product',
          label: p.name,
          sub: p.reference,
          route: '/products',
        });
      }

      for (const c of customersRes.data || []) {
        items.push({
          id: c.id,
          type: 'customer',
          label: c.name,
          sub: c.phone || '',
          route: '/customers',
        });
      }

      for (const r of repairsRes.data || []) {
        const custName = (r as Record<string, unknown>).customers as { name: string } | null;
        items.push({
          id: r.id,
          type: 'repair',
          label: `${r.device} ${r.model || ''}`.trim(),
          sub: custName?.name || '',
          route: '/repairs',
        });
      }

      for (const s of salesRes.data || []) {
        const custName = (s as Record<string, unknown>).customers as { name: string } | null;
        items.push({
          id: s.id,
          type: 'sale',
          label: s.invoice_number,
          sub: custName?.name || '',
          route: '/sales',
        });
      }

      setResults(items);
      setHighlightIndex(0);
    } catch {
      setResults([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (query.trim().length >= 2) {
      debounceRef.current = setTimeout(() => search(query), 300);
    } else {
      setResults([]);
    }
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query, search]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  function handleSelect(result: SearchResult) {
    navigate(result.route);
    setOpen(false);
    setQuery('');
    setResults([]);
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (!open || results.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIndex((i) => (i + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIndex((i) => (i - 1 + results.length) % results.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      handleSelect(results[highlightIndex]);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  }

  return (
    <div ref={containerRef} className="relative flex-1 max-w-md">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder="Rechercher produits, clients, ventes..."
          className="w-full pl-9 pr-8 py-2 rounded-lg bg-slate-100 border border-transparent text-sm text-slate-700 placeholder:text-slate-400 focus:bg-white focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 transition"
        />
        {query && (
          <button
            onClick={() => {
              setQuery('');
              setResults([]);
            }}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {open && (query.trim().length >= 2) && (
        <div className="absolute top-full mt-2 w-full bg-white rounded-xl shadow-lg border border-slate-200 overflow-hidden z-50 max-h-96 overflow-y-auto">
          {loading ? (
            <div className="flex items-center justify-center py-6">
              <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
            </div>
          ) : results.length === 0 ? (
            <div className="py-6 text-center text-sm text-slate-400">
              Aucun résultat pour "{query}"
            </div>
          ) : (
            <div className="py-1">
              {results.map((result, i) => {
                const meta = TYPE_META[result.type];
                const Icon = meta.icon;
                return (
                  <button
                    key={`${result.type}-${result.id}`}
                    onClick={() => handleSelect(result)}
                    onMouseEnter={() => setHighlightIndex(i)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-left transition ${
                      i === highlightIndex ? 'bg-blue-50' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${meta.bg}`}>
                      <Icon className={`w-4 h-4 ${meta.color}`} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-900 truncate">
                        {result.label}
                      </p>
                      {result.sub && (
                        <p className="text-xs text-slate-500 truncate">{result.sub}</p>
                      )}
                    </div>
                    <span className="text-xs font-medium text-slate-400 flex-shrink-0">
                      {meta.label}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
