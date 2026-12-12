import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from './context/AuthContext.tsx';
import { Layout } from './components/Layout.tsx';
import { AdminRoute, ProtectedRoute } from './components/ProtectedRoute.tsx';
import { EventsPage } from './pages/EventsPage.tsx';

const LoginPage = lazy(() =>
  import('./pages/LoginPage.tsx').then((m) => ({ default: m.LoginPage })),
);
const RegisterPage = lazy(() =>
  import('./pages/RegisterPage.tsx').then((m) => ({ default: m.RegisterPage })),
);
const MyBookingsPage = lazy(() =>
  import('./pages/MyBookingsPage.tsx').then((m) => ({
    default: m.MyBookingsPage,
  })),
);
const AdminPage = lazy(() =>
  import('./pages/AdminPage.tsx').then((m) => ({ default: m.AdminPage })),
);

function RouteSkeleton() {
  return (
    <div
      aria-label="Loading view"
      className="max-w-3xl mx-auto ticket p-6 sm:p-8 space-y-4 animate-pulse motion-reduce:animate-none"
    >
      <div className="h-4 w-1/4 rounded bg-surface-2" />
      <div className="h-8 w-2/3 rounded bg-surface-2" />
      <div className="h-4 w-1/2 rounded bg-surface-2" />
      <div className="h-24 w-full rounded bg-surface-2" />
    </div>
  );
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={<RouteSkeleton />}>
            <Routes>
              <Route element={<Layout />}>
                <Route path="/" element={<EventsPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />

                <Route element={<ProtectedRoute />}>
                  <Route path="/bookings" element={<MyBookingsPage />} />
                </Route>

                <Route element={<AdminRoute />}>
                  <Route path="/admin" element={<AdminPage />} />
                </Route>

                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}
