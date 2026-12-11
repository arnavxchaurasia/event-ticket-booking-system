import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { LogOut, ShieldCheck, Ticket } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { ErrorBoundary } from './ErrorBoundary.tsx';

export function Layout() {
  const { isAuthenticated, isAdmin, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/login');
  }

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `text-sm font-medium transition-colors px-3 py-1.5 rounded-input ${
      isActive
        ? 'bg-surface-2 text-text border border-line'
        : 'text-text-dim hover:text-text'
    }`;

  return (
    <div className="min-h-screen bg-ink text-text flex flex-col">
      <header className="border-b border-line bg-ink/90 backdrop-blur sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link
            to="/"
            className="flex items-center gap-2.5 font-display font-bold text-xl tracking-tight text-text"
          >
            <span className="w-8 h-8 rounded-input bg-accent text-accent-ink flex items-center justify-center">
              <Ticket className="w-4 h-4" />
            </span>
            <span className="hidden sm:inline">Stubhouse</span>
          </Link>

          <nav className="flex items-center gap-2 sm:gap-3" aria-label="Main">
            <NavLink to="/" end className={navLinkClass}>
              Events
            </NavLink>
            {isAuthenticated && (
              <NavLink to="/bookings" className={navLinkClass}>
                My Bookings
              </NavLink>
            )}
            {isAdmin && (
              <NavLink to="/admin" className={navLinkClass}>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-accent" />
                  Admin
                </span>
              </NavLink>
            )}
          </nav>

          <div className="flex items-center gap-2">
            {isAuthenticated ? (
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 text-sm font-medium px-3.5 py-2 rounded-input border border-line bg-surface hover:bg-surface-2 text-text transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign out</span>
              </button>
            ) : (
              <>
                <Link
                  to="/login"
                  className="text-sm font-medium px-3.5 py-2 rounded-input border border-line bg-surface hover:bg-surface-2 text-text transition-colors"
                >
                  Log in
                </Link>
                <Link
                  to="/register"
                  className="text-sm font-semibold px-3.5 py-2 rounded-input bg-accent text-accent-ink hover:brightness-110 transition"
                >
                  Register
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <ErrorBoundary>
          <Outlet />
        </ErrorBoundary>
      </main>
    </div>
  );
}
