import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Layout } from './Layout.tsx';

const mockUseAuth = vi.fn();

vi.mock('../context/AuthContext.tsx', () => ({
  useAuth: () => mockUseAuth(),
}));

function renderLayout(authState: {
  isAuthenticated: boolean;
  isAdmin: boolean;
}) {
  mockUseAuth.mockReturnValue({
    user: authState.isAuthenticated
      ? { id: 'u1', role: authState.isAdmin ? 'admin' : 'user' }
      : null,
    isAuthenticated: authState.isAuthenticated,
    isAdmin: authState.isAdmin,
    login: vi.fn(),
    logout: vi.fn(),
  });

  const client = new QueryClient();
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<p>Events content</p>} />
            <Route path="/bookings" element={<p>Bookings content</p>} />
            <Route path="/admin" element={<p>Admin content</p>} />
            <Route path="/login" element={<p>Login content</p>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Layout mobile navigation (WO-093)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    delete document.documentElement.dataset.theme;
    Object.defineProperty(window, 'scrollY', { value: 0, writable: true, configurable: true });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('toggles mobile menu with aria-expanded and aria-controls, and closes on Escape returning focus', async () => {
    const user = userEvent.setup();
    renderLayout({ isAuthenticated: true, isAdmin: true });

    const toggle = screen.getByRole('button', { name: /open menu/i });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveAttribute('aria-controls', 'mobile-nav-menu');
    expect(screen.queryByRole('navigation', { name: /mobile/i })).not.toBeInTheDocument();

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const mobileNav = screen.getByRole('navigation', { name: /mobile/i });
    expect(mobileNav).toBeInTheDocument();
    expect(mobileNav).toHaveTextContent('My Bookings');
    expect(mobileNav).toHaveTextContent('Admin');
    expect(mobileNav).toHaveTextContent('Sign out');

    await user.keyboard('{Escape}');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('navigation', { name: /mobile/i })).not.toBeInTheDocument();
    expect(toggle).toHaveFocus();
  });

  it('shows anon links in mobile menu and hides admin link from non-admin', async () => {
    const user = userEvent.setup();
    const { unmount } = renderLayout({ isAuthenticated: false, isAdmin: false });

    await user.click(screen.getByRole('button', { name: /open menu/i }));
    const mobileNav = screen.getByRole('navigation', { name: /mobile/i });
    expect(mobileNav).toHaveTextContent('Log in');
    expect(mobileNav).toHaveTextContent('Register');
    expect(mobileNav).not.toHaveTextContent('Admin');
    unmount();

    renderLayout({ isAuthenticated: true, isAdmin: false });
    await user.click(screen.getByRole('button', { name: /open menu/i }));
    const userMobileNav = screen.getByRole('navigation', { name: /mobile/i });
    expect(userMobileNav).toHaveTextContent('My Bookings');
    expect(userMobileNav).not.toHaveTextContent('Admin');
  });

  it('respects stored theme, toggles data-theme and localStorage, and exposes aria-pressed (WO-UI)', async () => {
    const user = userEvent.setup();
    localStorage.setItem('theme', 'light');
    renderLayout({ isAuthenticated: false, isAdmin: false });

    expect(document.documentElement.dataset.theme).toBe('light');
    const toggleBtn = screen.getByRole('button', { name: /switch to dark theme/i });
    expect(toggleBtn).toHaveAttribute('aria-pressed', 'true');

    await user.click(toggleBtn);
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem('theme')).toBe('dark');
    expect(
      screen.getByRole('button', { name: /switch to light theme/i }),
    ).toHaveAttribute('aria-pressed', 'false');

    await user.click(screen.getByRole('button', { name: /switch to light theme/i }));
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(localStorage.getItem('theme')).toBe('light');
  });

  it('condenses navbar on scroll past 24px and respects prefers-reduced-motion (WO-UI)', () => {
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(0);
      return 1;
    });

    renderLayout({ isAuthenticated: false, isAdmin: false });
    const header = screen.getByRole('banner');
    expect(header).toHaveAttribute('data-scrolled', 'false');
    expect(header.className).toContain('h-20');

    const eventsLink = screen.getByRole('link', { name: /^events$/i });
    expect(eventsLink).toHaveAttribute('aria-current', 'page');

    act(() => {
      Object.defineProperty(window, 'scrollY', { value: 48, writable: true, configurable: true });
      window.dispatchEvent(new Event('scroll'));
    });

    expect(header).toHaveAttribute('data-scrolled', 'true');
    expect(header.className).toContain('h-20');

    // Hysteresis: staying at 20px does not flip back immediately
    act(() => {
      Object.defineProperty(window, 'scrollY', { value: 20, writable: true, configurable: true });
      window.dispatchEvent(new Event('scroll'));
    });
    expect(header).toHaveAttribute('data-scrolled', 'true');

    // Dropping below 12px exits scrolled state
    act(() => {
      Object.defineProperty(window, 'scrollY', { value: 8, writable: true, configurable: true });
      window.dispatchEvent(new Event('scroll'));
    });
    expect(header).toHaveAttribute('data-scrolled', 'false');
  });

  it('omits animated transition classes when prefers-reduced-motion is reduce (WO-UI)', () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    renderLayout({ isAuthenticated: false, isAdmin: false });
    const header = screen.getByRole('banner');
    expect(header.className).not.toMatch(/transition-all|duration-/);
  });

  it('uses document.startViewTransition for circular reveal when supported and motion is allowed (WO-UI)', async () => {
    const user = userEvent.setup();
    const startViewTransition = vi.fn((cb: () => void) => {
      cb();
      return { ready: Promise.resolve(), finished: Promise.resolve() };
    });
    Object.defineProperty(document, 'startViewTransition', {
      value: startViewTransition,
      writable: true,
      configurable: true,
    });

    renderLayout({ isAuthenticated: false, isAdmin: false });
    await user.click(screen.getByRole('button', { name: /switch to light theme/i }));

    expect(startViewTransition).toHaveBeenCalledTimes(1);
    expect(document.documentElement.dataset.theme).toBe('light');

    delete (document as unknown as { startViewTransition?: unknown }).startViewTransition;
  });
});
