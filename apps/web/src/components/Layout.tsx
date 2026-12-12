import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { LogOut, Menu, Moon, ShieldCheck, Sun, Ticket, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useTheme } from '../lib/theme.ts';
import { animatePopover, prefersReducedMotion } from '../lib/motion.ts';
import { ErrorBoundary } from './ErrorBoundary.tsx';

const FOOTER_YEAR = new Date().getFullYear();
const SCROLL_ENTER_PX = 36;
const SCROLL_EXIT_PX = 12;

export function Layout() {
  const { isAuthenticated, isAdmin, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(() =>
    typeof window !== 'undefined' ? window.scrollY > SCROLL_ENTER_PX : false,
  );
  const reducedMotion = prefersReducedMotion();

  const headerRef = useRef<HTMLElement | null>(null);
  const toggleBtnRef = useRef<HTMLButtonElement | null>(null);
  const mobileNavRef = useRef<HTMLElement | null>(null);

  function handleLogout() {
    setMobileOpen(false);
    logout();
    navigate('/login');
  }

  useEffect(() => {
    let rafId = 0;
    let scheduled = false;

    function updateScroll() {
      const y = window.scrollY;
      setIsScrolled((prev) => {
        if (!prev && y > SCROLL_ENTER_PX) return true;
        if (prev && y < SCROLL_EXIT_PX) return false;
        return prev;
      });
    }

    function onScroll() {
      if (scheduled) return;
      scheduled = true;
      rafId = window.requestAnimationFrame(() => {
        scheduled = false;
        updateScroll();
      });
    }

    updateScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const cleanupAnim = animatePopover(mobileNavRef.current);

    const firstLink = mobileNavRef.current?.querySelector<HTMLElement>(
      'a, button',
    );
    firstLink?.focus();

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        setMobileOpen(false);
        toggleBtnRef.current?.focus();
      }
    }

    function onMouseDown(e: MouseEvent) {
      if (
        headerRef.current &&
        !headerRef.current.contains(e.target as Node)
      ) {
        setMobileOpen(false);
      }
    }

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onMouseDown);
    return () => {
      cleanupAnim();
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onMouseDown);
    };
  }, [mobileOpen]);

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `nav-link-underline text-sm font-medium transition-colors px-3.5 py-1.5 rounded-full ${isActive
      ? 'text-text bg-surface border border-line/80 shadow-sm'
      : 'text-text-dim hover:text-text'
    }`;

  const mobileLinkClass = ({ isActive }: { isActive: boolean }) =>
    `block w-full text-left text-sm font-medium transition-colors px-3.5 py-2.5 rounded-input ${isActive
      ? 'bg-surface-2 text-text border border-line'
      : 'text-text-dim hover:text-text hover:bg-surface-2/60'
    }`;

  const themeToggleLabel =
    theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme';

  const headerTransitionClass = reducedMotion
    ? ''
    : 'transition-all duration-300 ease-out';

  return (
    <div className="min-h-screen bg-ink text-text flex flex-col">
      <header
        ref={headerRef}
        data-scrolled={isScrolled ? 'true' : 'false'}
        className={`sticky top-0 z-30 w-full h-20 flex items-start md:items-center ${headerTransitionClass} ${
          isScrolled ? 'md:px-4' : ''
        }`}
      >
        <div
          className={`w-full mx-auto px-4 sm:px-6 flex items-center justify-between gap-4 ${headerTransitionClass} ${
            isScrolled
              ? 'max-w-5xl h-14 bg-ink/85 backdrop-blur-xl border-b md:border border-line/90 md:rounded-2xl shadow-lg'
              : 'max-w-6xl h-20 bg-transparent border-b border-transparent'
          }`}
        >
          <Link
            to="/"
            onClick={() => setMobileOpen(false)}
            className="group flex items-center gap-2.5 font-display font-bold text-xl tracking-tight text-text shrink-0"
          >
            <span
              className={`w-8 h-8 rounded-input bg-accent text-accent-ink flex items-center justify-center shadow-sm ${reducedMotion
                ? ''
                : 'transition-transform duration-200 group-hover:scale-105 group-hover:shadow-md'
                }`}
            >
              <Ticket className="w-4 h-4" />
            </span>
            <span>Stubhouse</span>
          </Link>

          <nav
            className="hidden md:flex items-center gap-1 rounded-full bg-surface/60 border border-line/60 px-1.5 py-1 backdrop-blur-sm"
            aria-label="Main"
          >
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
            <button
              type="button"
              onClick={(e) => toggleTheme(e)}
              aria-label={themeToggleLabel}
              aria-pressed={theme === 'light'}
              className="w-9 h-9 rounded-full border border-line bg-surface hover:bg-surface-2 hover:scale-105 text-text flex items-center justify-center transition-all duration-200 active:scale-95 motion-reduce:hover:scale-100 motion-reduce:active:scale-100"
            >
              {theme === 'light' ? (
                <Moon className="w-4 h-4 sm:w-4 sm:h-4" />
              ) : (
                <Sun className="w-4 h-4 sm:w-4 sm:h-4" />
              )}
            </button>

            <div className="hidden md:flex items-center gap-2">
              {isAuthenticated ? (
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 text-sm font-medium px-3.5 py-2 rounded-input border border-line bg-surface hover:bg-surface-2 text-text transition-colors active:scale-[0.98] motion-reduce:active:scale-100"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign out</span>
                </button>
              ) : (
                <>
                  <Link
                    to="/login"
                    className="text-sm font-medium px-3.5 py-2 rounded-input border border-line bg-surface hover:bg-surface-2 text-text transition-colors active:scale-[0.98] motion-reduce:active:scale-100"
                  >
                    Log in
                  </Link>
                  <Link
                    to="/register"
                    className="text-sm font-semibold px-3.5 py-2 rounded-input bg-accent text-accent-ink hover:brightness-110 transition active:scale-[0.98] motion-reduce:active:scale-100"
                  >
                    Register
                  </Link>
                </>
              )}
            </div>

            <button
              ref={toggleBtnRef}
              type="button"
              className="md:hidden p-2 rounded-input border border-line bg-surface hover:bg-surface-2 text-text transition-colors"
              aria-expanded={mobileOpen}
              aria-controls="mobile-nav-menu"
              aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
              onClick={() => setMobileOpen((open) => !open)}
            >
              {mobileOpen ? (
                <X className="w-5 h-5" />
              ) : (
                <Menu className="w-5 h-5" />
              )}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <nav
            id="mobile-nav-menu"
            ref={mobileNavRef}
            aria-label="Mobile"
            className="md:hidden border-t border-line bg-surface px-4 py-4 space-y-2 transition-opacity"
          >
            <NavLink
              to="/"
              end
              className={mobileLinkClass}
              onClick={() => setMobileOpen(false)}
            >
              Events
            </NavLink>
            {isAuthenticated && (
              <NavLink
                to="/bookings"
                className={mobileLinkClass}
                onClick={() => setMobileOpen(false)}
              >
                My Bookings
              </NavLink>
            )}
            {isAdmin && (
              <NavLink
                to="/admin"
                className={mobileLinkClass}
                onClick={() => setMobileOpen(false)}
              >
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-accent" />
                  Admin
                </span>
              </NavLink>
            )}

            <div className="pt-2 border-t border-dashed border-line space-y-2">
              {isAuthenticated ? (
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full inline-flex items-center justify-center gap-1.5 text-sm font-medium px-3.5 py-2.5 rounded-input border border-line bg-surface-2 text-text"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign out</span>
                </button>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    to="/login"
                    onClick={() => setMobileOpen(false)}
                    className="text-center text-sm font-medium px-3.5 py-2.5 rounded-input border border-line bg-surface-2 text-text"
                  >
                    Log in
                  </Link>
                  <Link
                    to="/register"
                    onClick={() => setMobileOpen(false)}
                    className="text-center text-sm font-semibold px-3.5 py-2.5 rounded-input bg-accent text-accent-ink"
                  >
                    Register
                  </Link>
                </div>
              )}
            </div>
          </nav>
        )}
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <ErrorBoundary>
          <Outlet />
        </ErrorBoundary>
      </main>

      <footer className="border-t border-line mt-auto">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-sm text-text-dim">
          <Link
            to="/"
            className="flex items-center gap-2 font-display font-bold text-text hover:text-accent transition-colors"
          >
            <span className="w-5 h-5 rounded bg-accent text-accent-ink flex items-center justify-center">
              <Ticket className="w-3 h-3" />
            </span>
            <span>Stubhouse</span>
          </Link>
          <p>© {FOOTER_YEAR} Stubhouse — a demo event booking system.</p>
        </div>
      </footer>
    </div>
  );
}
