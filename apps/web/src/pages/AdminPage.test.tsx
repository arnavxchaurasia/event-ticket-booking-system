import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AdminPage } from './AdminPage.tsx';
import { AdminRoute } from '../components/ProtectedRoute.tsx';
import type { EventDto } from '../types/api.ts';

const mockApiRequest = vi.fn();
const mockUseAuth = vi.fn();

vi.mock('../lib/api.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/api.ts')>();
  return {
    ...actual,
    apiRequest: (...args: unknown[]) => mockApiRequest(...args),
  };
});

vi.mock('../context/AuthContext.tsx', () => ({
  useAuth: () => mockUseAuth(),
}));

const sampleEvent: EventDto = {
  id: 'evt-1',
  eventCode: 'ROCK-2027',
  name: 'Rock Night',
  venue: 'Arena Hall',
  category: 'concert',
  startsAt: '2030-01-01T19:00:00.000Z',
  priceCents: 5000,
  seatsTotal: 100,
  seatsAvailable: 80,
  createdAt: '2026-06-01T00:00:00.000Z',
};

describe('AdminPage & AdminRoute (WO-094)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({
      user: { id: 'admin-1', role: 'admin' },
      isAuthenticated: true,
      isAdmin: true,
      login: vi.fn(),
      logout: vi.fn(),
    });
  });

  it('blocks non-admin users from AdminRoute and redirects to /', () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'u1', role: 'user' },
      isAuthenticated: true,
      isAdmin: false,
      login: vi.fn(),
      logout: vi.fn(),
    });

    const client = new QueryClient();
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/admin']}>
          <Routes>
            <Route path="/" element={<p>Public Events</p>} />
            <Route element={<AdminRoute />}>
              <Route path="/admin" element={<AdminPage />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.getByText('Public Events')).toBeInTheDocument();
    expect(screen.queryByText(/manage events/i)).not.toBeInTheDocument();
  });

  it('submits create, add-seats, and delete requests from AdminPage', async () => {
    const user = userEvent.setup();
    mockApiRequest.mockImplementation((path: string, init?: RequestInit) => {
      if (path.startsWith('/events?')) {
        return Promise.resolve({ data: [sampleEvent], nextCursor: null });
      }
      if (path === '/events' && init?.method === 'POST') {
        return Promise.resolve({ ...sampleEvent, id: 'evt-2', eventCode: 'NEW-1', name: 'New Show' });
      }
      if (path === '/events/evt-1/add-seats' && init?.method === 'POST') {
        return Promise.resolve({ ...sampleEvent, seatsTotal: 120, seatsAvailable: 100 });
      }
      if (path === '/events/evt-1' && init?.method === 'DELETE') {
        return Promise.resolve(undefined);
      }
      return Promise.resolve({});
    });

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <AdminPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Rock Night')).toBeInTheDocument();

    // Create event
    await user.type(screen.getByLabelText(/event code/i), 'NEW-1');
    await user.type(screen.getByLabelText(/event name/i), 'New Show');
    await user.type(screen.getByLabelText(/venue/i), 'Main Stage');
    await user.type(screen.getByLabelText(/starts at/i), '2030-05-01T20:00');
    await user.click(screen.getByRole('button', { name: /publish event/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Created "New Show"');

    // Add seats
    await user.type(screen.getByLabelText(/add seats for rock night/i), '20');
    await user.click(screen.getByRole('button', { name: /^add seats$/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('100 / 120 seats');

    // Delete event
    await user.click(screen.getByRole('button', { name: /delete rock night/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Event deleted');
  });

  it('updates an event via PUT from the inline edit form', async () => {
    const user = userEvent.setup();
    let putBody: unknown;
    mockApiRequest.mockImplementation((path: string, init?: RequestInit) => {
      if (path.startsWith('/events?')) {
        return Promise.resolve({ data: [sampleEvent], nextCursor: null });
      }
      if (path === '/events/evt-1' && init?.method === 'PUT') {
        putBody = JSON.parse(String(init?.body));
        return Promise.resolve({ ...sampleEvent, name: 'Rock Night Deluxe', priceCents: 7500 });
      }
      return Promise.resolve({});
    });

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <AdminPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Rock Night')).toBeInTheDocument();

    // Open inline edit form, change the name, save
    await user.click(screen.getByRole('button', { name: /edit rock night/i }));
    const editForm = await screen.findByRole('form', { name: /edit event rock night/i });
    const nameInput = within(editForm).getByLabelText(/event name/i);
    await user.clear(nameInput);
    await user.type(nameInput, 'Rock Night Deluxe');
    await user.click(within(editForm).getByRole('button', { name: /save changes/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Updated "Rock Night Deluxe"');
    expect((putBody as { name: string }).name).toBe('Rock Night Deluxe');
  });
});
