import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import ProtectedRoute from '@/components/ProtectedRoute';
import AppLayout from '@/components/AppLayout';
import LoginPage from '@/pages/LoginPage';
import { Loader2 } from 'lucide-react';

const DashboardPage = lazy(() => import('@/pages/DashboardPage'));
const ProductsPage = lazy(() => import('@/pages/ProductsPage'));
const CategoriesPage = lazy(() => import('@/pages/CategoriesPage'));
const BrandsPage = lazy(() => import('@/pages/BrandsPage'));
const SuppliersPage = lazy(() => import('@/pages/SuppliersPage'));
const PurchasesPage = lazy(() => import('@/pages/PurchasesPage'));
const StockPage = lazy(() => import('@/pages/StockPage'));
const SalesPage = lazy(() => import('@/pages/SalesPage'));
const CustomersPage = lazy(() => import('@/pages/CustomersPage'));
const RepairsPage = lazy(() => import('@/pages/RepairsPage'));
const ReportsPage = lazy(() => import('@/pages/ReportsPage'));
const NotificationsPage = lazy(() => import('@/pages/NotificationsPage'));
const SettingsPage = lazy(() => import('@/pages/SettingsPage'));
const CashPage = lazy(() => import('@/pages/CashPage'));

function PageLoader() {
  return (
    <div className="flex items-center justify-center py-20">
      <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
    </div>
  );
}

function PublicRoute({ children }: { children: React.ReactNode }) {
  const { session, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }
  if (session) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function AppRoutes() {
  return (
    <Routes>
      <Route
        path="/login"
        element={
          <PublicRoute>
            <LoginPage />
          </PublicRoute>
        }
      />
      <Route
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route
          path="/"
          element={
            <ProtectedRoute resource="dashboard">
              <Suspense fallback={<PageLoader />}>
                <DashboardPage />
              </Suspense>
            </ProtectedRoute>
          }
        />
        <Route
          path="/products"
          element={
            <ProtectedRoute resource="products">
              <Suspense fallback={<PageLoader />}>
                <ProductsPage />
              </Suspense>
            </ProtectedRoute>
          }
        />
        <Route
          path="/categories"
          element={
            <ProtectedRoute resource="categories">
              <Suspense fallback={<PageLoader />}>
                <CategoriesPage />
              </Suspense>
            </ProtectedRoute>
          }
        />
        <Route
          path="/brands"
          element={
            <ProtectedRoute resource="brands">
              <Suspense fallback={<PageLoader />}>
                <BrandsPage />
              </Suspense>
            </ProtectedRoute>
          }
        />
        <Route
          path="/suppliers"
          element={
            <ProtectedRoute resource="suppliers">
              <Suspense fallback={<PageLoader />}>
                <SuppliersPage />
              </Suspense>
            </ProtectedRoute>
          }
        />
        <Route
          path="/purchases"
          element={
            <ProtectedRoute resource="purchases">
              <Suspense fallback={<PageLoader />}>
                <PurchasesPage />
              </Suspense>
            </ProtectedRoute>
          }
        />
        <Route
          path="/stock"
          element={
            <ProtectedRoute resource="stock">
              <Suspense fallback={<PageLoader />}>
                <StockPage />
              </Suspense>
            </ProtectedRoute>
          }
        />
        <Route
          path="/sales"
          element={
            <ProtectedRoute resource="sales">
              <Suspense fallback={<PageLoader />}>
                <SalesPage />
              </Suspense>
            </ProtectedRoute>
          }
        />
        <Route
          path="/customers"
          element={
            <ProtectedRoute resource="customers">
              <Suspense fallback={<PageLoader />}>
                <CustomersPage />
              </Suspense>
            </ProtectedRoute>
          }
        />
        <Route
          path="/repairs"
          element={
            <ProtectedRoute resource="repairs">
              <Suspense fallback={<PageLoader />}>
                <RepairsPage />
              </Suspense>
            </ProtectedRoute>
          }
        />
        <Route
          path="/reports"
          element={
            <ProtectedRoute resource="reports">
              <Suspense fallback={<PageLoader />}>
                <ReportsPage />
              </Suspense>
            </ProtectedRoute>
          }
        />
        <Route
          path="/notifications"
          element={
            <ProtectedRoute resource="notifications">
              <Suspense fallback={<PageLoader />}>
                <NotificationsPage />
              </Suspense>
            </ProtectedRoute>
          }
        />
        <Route
          path="/cash"
          element={
            <ProtectedRoute resource="cash">
              <Suspense fallback={<PageLoader />}>
                <CashPage />
              </Suspense>
            </ProtectedRoute>
          }
        />
        <Route
          path="/settings"
          element={
            <ProtectedRoute resource="settings">
              <Suspense fallback={<PageLoader />}>
                <SettingsPage />
              </Suspense>
            </ProtectedRoute>
          }
        />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
