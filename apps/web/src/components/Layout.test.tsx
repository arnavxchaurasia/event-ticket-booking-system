import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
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
});
