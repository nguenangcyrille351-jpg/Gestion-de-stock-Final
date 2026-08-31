import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Lock,
  Mail,
  Eye,
  EyeOff,
  ArrowRight,
  ShieldCheck,
  Package,
  Wrench,
  TrendingUp,
  Loader2,
  ArrowLeft,
  CheckCircle2,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';

type Mode = 'login' | 'forgot' | 'reset-sent';

export default function LoginPage() {
  const { signIn } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (!email || !password) {
      setError('Veuillez saisir votre email et mot de passe.');
      return;
    }
    setSubmitting(true);
    try {
      const { error } = await signIn(email.trim(), password);
      if (error) {
        setError(
          error === 'Invalid login credentials'
            ? 'Email ou mot de passe incorrect.'
            : error
        );
        return;
      }
      navigate('/');
    } catch {
      setError('Erreur de connexion. Vérifiez votre réseau.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleForgot(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (!email) {
      setError('Veuillez saisir votre email.');
      return;
    }
    setSubmitting(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) {
        setError("Impossible d'envoyer l'email de réinitialisation.");
        return;
      }
      setInfo(
        'Un email de réinitialisation a été envoyé si ce compte existe.'
      );
      setMode('reset-sent');
    } catch {
      setError("Impossible d'envoyer l'email de réinitialisation.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Left — branding */}
      <div className="hidden lg:flex lg:w-1/2 relative overflow-hidden bg-slate-900">
        <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-slate-800 to-blue-950" />
        <div className="absolute -top-24 -right-24 w-96 h-96 bg-blue-600/20 rounded-full blur-3xl" />
        <div className="absolute bottom-0 -left-24 w-96 h-96 bg-cyan-500/10 rounded-full blur-3xl" />

        <div className="relative z-10 flex flex-col justify-between p-12 text-white">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-blue-600 flex items-center justify-center shadow-lg shadow-blue-600/30">
              <Package className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">StockPro</h1>
              <p className="text-xs text-slate-400">Gestion de stock professionnelle</p>
            </div>
          </div>

          <div className="space-y-8 max-w-md">
            <div>
              <h2 className="text-4xl font-bold leading-tight mb-3">
                Gérez votre stock en toute simplicité
              </h2>
              <p className="text-slate-300 text-lg leading-relaxed">
                Ordinateurs, accessoires, composants, réseau, dépannage et maintenance —
                une plateforme unique pour piloter votre activité informatique.
              </p>
            </div>

            <div className="space-y-4">
              <Feature
                icon={<TrendingUp className="w-5 h-5" />}
                title="Tableau de bord en temps réel"
                desc="Ventes, achats, bénéfices et alertes de stock en un coup d'œil."
              />
              <Feature
                icon={<Package className="w-5 h-5" />}
                title="Gestion complète des produits"
                desc="Références, code-barres, fournisseirs, garantie et plus encore."
              />
              <Feature
                icon={<Wrench className="w-5 h-5" />}
                title="Suivi des réparations"
                desc="De la réception à la livraison, suivez chaque intervention."
              />
            </div>
          </div>

          <div className="flex items-center gap-2 text-sm text-slate-400">
            <ShieldCheck className="w-4 h-4" />
            <span>Données sécurisées · Accès protégé par rôles</span>
          </div>
        </div>
      </div>

      {/* Right — form */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md">
          {/* Mobile logo */}
          <div className="lg:hidden flex items-center gap-3 mb-8">
            <div className="w-11 h-11 rounded-xl bg-blue-600 flex items-center justify-center">
              <Package className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">StockPro</h1>
              <p className="text-xs text-slate-500">Gestion de stock</p>
            </div>
          </div>

          {mode === 'login' && (
            <>
              <h2 className="text-2xl font-bold text-slate-900 mb-2">
                Connexion
              </h2>
              <p className="text-slate-500 mb-8">
                Accédez à votre espace de gestion.
              </p>

              <form onSubmit={handleLogin} className="space-y-5">
                <Field label="Email">
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="vous@entreprise.com"
                      autoComplete="email"
                      className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 bg-white text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                    />
                  </div>
                </Field>

                <Field label="Mot de passe">
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      autoComplete="current-password"
                      className="w-full pl-10 pr-11 py-3 rounded-xl border border-slate-200 bg-white text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition"
                      aria-label={showPassword ? 'Masquer' : 'Afficher'}
                    >
                      {showPassword ? (
                        <EyeOff className="w-5 h-5" />
                      ) : (
                        <Eye className="w-5 h-5" />
                      )}
                    </button>
                  </div>
                </Field>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('forgot');
                      setError(null);
                      setInfo(null);
                    }}
                    className="text-sm text-blue-600 hover:text-blue-700 font-medium transition"
                  >
                    Mot de passe oublié ?
                  </button>
                </div>

                {error && <ErrorBanner message={error} />}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold py-3 rounded-xl transition shadow-lg shadow-blue-600/20"
                >
                  {submitting ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <>
                      Se connecter
                      <ArrowRight className="w-5 h-5" />
                    </>
                  )}
                </button>
              </form>

              <p className="mt-8 text-center text-sm text-slate-400">
                Accès réservé au personnel autorisé.
              </p>
            </>
          )}

          {mode === 'forgot' && (
            <>
              <button
                onClick={() => {
                  setMode('login');
                  setError(null);
                  setInfo(null);
                }}
                className="flex items-center gap-2 text-sm text-slate-500 hover:text-slate-700 mb-6 transition"
              >
                <ArrowLeft className="w-4 h-4" />
                Retour à la connexion
              </button>

              <h2 className="text-2xl font-bold text-slate-900 mb-2">
                Récupération de mot de passe
              </h2>
              <p className="text-slate-500 mb-8">
                Saisissez votre email, nous vous enverrons un lien de réinitialisation.
              </p>

              <form onSubmit={handleForgot} className="space-y-5">
                <Field label="Email">
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="vous@entreprise.com"
                      autoComplete="email"
                      className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 bg-white text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                    />
                  </div>
                </Field>

                {error && <ErrorBanner message={error} />}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold py-3 rounded-xl transition shadow-lg shadow-blue-600/20"
                >
                  {submitting ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    'Envoyer le lien'
                  )}
                </button>
              </form>
            </>
          )}

          {mode === 'reset-sent' && (
            <div className="text-center py-8">
              <div className="w-16 h-16 mx-auto mb-6 rounded-full bg-green-100 flex items-center justify-center">
                <CheckCircle2 className="w-8 h-8 text-green-600" />
              </div>
              <h2 className="text-2xl font-bold text-slate-900 mb-3">
                Vérifiez votre boîte de réception
              </h2>
              <p className="text-slate-500 mb-8">{info}</p>
              <button
                onClick={() => {
                  setMode('login');
                  setInfo(null);
                  setPassword('');
                }}
                className="text-blue-600 hover:text-blue-700 font-medium transition"
              >
                Retour à la connexion
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Feature({
  icon,
  title,
  desc,
}: {
  icon: React.ReactNode;
  title: string;
  desc: string;
}) {
  return (
    <div className="flex items-start gap-4">
      <div className="w-10 h-10 rounded-lg bg-blue-600/20 flex items-center justify-center text-blue-400 flex-shrink-0">
        {icon}
      </div>
      <div>
        <h3 className="font-semibold text-white mb-1">{title}</h3>
        <p className="text-sm text-slate-400 leading-relaxed">{desc}</p>
      </div>
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="block text-sm font-medium text-slate-700 mb-1.5">
        {label}
      </label>
      {children}
    </div>
  );
}

function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
      <span className="flex-shrink-0 mt-0.5">⚠</span>
      <span>{message}</span>
    </div>
  );
}
