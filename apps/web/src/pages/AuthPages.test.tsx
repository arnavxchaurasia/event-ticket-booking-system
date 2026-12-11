import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LoginPage } from './LoginPage.tsx';
import { RegisterPage } from './RegisterPage.tsx';
import { ApiError } from '../lib/api.ts';

const mockApiRequest = vi.fn();
const mockLogin = vi.fn();

vi.mock('../lib/api.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/api.ts')>();
  return {
    ...actual,
    apiRequest: (...args: unknown[]) => mockApiRequest(...args),
  };
});

vi.mock('../context/AuthContext.tsx', () => ({
  useAuth: () => ({
    user: null,
    isAuthenticated: false,
    isAdmin: false,
    login: mockLogin,
    logout: vi.fn(),
  }),
}));

describe('LoginPage & RegisterPage (WO-094)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  function renderAuth(initialPath: '/login' | '/register') {
    const client = new QueryClient();
    return render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[initialPath]}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/" element={<p>Events Home</p>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
  }

  it('LoginPage validates email/password with Zod before submitting', async () => {
    const user = userEvent.setup();
    renderAuth('/login');

    await user.type(screen.getByLabelText(/email/i), 'bad-email');
    await user.type(screen.getByLabelText(/password/i), '123');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByText(/valid email/i)).toBeInTheDocument();
    expect(screen.getByText(/at least 8 characters/i)).toBeInTheDocument();
    expect(mockApiRequest).not.toHaveBeenCalled();
  });

  it('LoginPage renders inline API error on 401 and navigates on success', async () => {
    const user = userEvent.setup();
    mockApiRequest
      .mockRejectedValueOnce(new ApiError(401, 'UNAUTHORIZED', 'Invalid email or password'))
      .mockResolvedValueOnce({ accessToken: 'jwt-token', user: { id: 'u1', email: 'a@b.com', role: 'user' } });

    renderAuth('/login');

    await user.type(screen.getByLabelText(/email/i), 'a@b.com');
    await user.type(screen.getByLabelText(/password/i), 'secret123');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');

    await user.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByText('Events Home')).toBeInTheDocument();
    expect(mockLogin).toHaveBeenCalledWith('jwt-token');
  });

  it('RegisterPage renders inline 409 EMAIL_TAKEN error and navigates to /login on success', async () => {
    const user = userEvent.setup();
    mockApiRequest
      .mockRejectedValueOnce(new ApiError(409, 'EMAIL_TAKEN', 'Email already registered'))
      .mockResolvedValueOnce({ id: 'u1', email: 'a@b.com', role: 'user' });

    renderAuth('/register');

    await user.type(screen.getByLabelText(/email/i), 'a@b.com');
    await user.type(screen.getByLabelText(/password/i), 'secret123');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Email already registered');

    await user.click(screen.getByRole('button', { name: /create account/i }));
    expect(await screen.findByText(/sign in to your pass/i)).toBeInTheDocument();
  });
});
