import { Navigate } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useAuth } from '@/context/AuthContext';
import { Loader2 } from 'lucide-react';

interface ProtectedRouteProps {
  children: ReactNode;
  resource?: string;
}

export default function ProtectedRoute({
  children,
  resource,
}: ProtectedRouteProps) {
  const { session, profile, loading, hasAccess } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3 text-slate-500">
          <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
          <p className="text-sm">Chargement...</p>
        </div>
      </div>
    );
  }

  if (!session) {
    return <Navigate to="/login" replace />;
  }

  if (!profile) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3 text-slate-500">
          <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
          <p className="text-sm">Chargement du profil...</p>
        </div>
      </div>
    );
  }

  if (!profile.active) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md text-center">
          <h2 className="text-xl font-bold text-slate-900 mb-2">
            Compte désactivé
          </h2>
          <p className="text-slate-500">
            Votre compte a été désactivé. Contactez un administrateur.
          </p>
        </div>
      </div>
    );
  }

  if (resource && !hasAccess(resource)) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}
