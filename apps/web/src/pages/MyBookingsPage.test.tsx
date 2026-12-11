import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MyBookingsPage } from './MyBookingsPage.tsx';
import { ApiError } from '../lib/api.ts';
import type { BookingDto, EventDto } from '../types/api.ts';

const mockApiRequest = vi.fn();

vi.mock('../lib/api.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/api.ts')>();
  return {
    ...actual,
    apiRequest: (...args: unknown[]) => mockApiRequest(...args),
  };
});

const futureEvent: EventDto = {
  id: 'e-future',
  eventCode: 'FUT-1',
  name: 'Future Show',
  venue: 'Hall A',
  category: 'concert',
  startsAt: '2030-01-01T19:00:00.000Z',
  priceCents: 2500,
  seatsTotal: 100,
  seatsAvailable: 90,
  createdAt: '2026-06-01T00:00:00.000Z',
};

const pastEvent: EventDto = {
  ...futureEvent,
  id: 'e-past',
  eventCode: 'PST-1',
  name: 'Past Show',
  startsAt: '2020-01-01T19:00:00.000Z',
};

function renderBookings(client: QueryClient) {
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <MyBookingsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('MyBookingsPage (WO-094)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows Cancel only on confirmed, not-started bookings', async () => {
    const bookings: BookingDto[] = [
      {
        id: 'b-confirmed-future',
        eventId: 'e-future',
        tickets: 2,
        totalPriceCents: 5000,
        status: 'confirmed',
        createdAt: '2026-06-01T00:00:00.000Z',
        cancelledAt: null,
      },
      {
        id: 'b-confirmed-past',
        eventId: 'e-past',
        tickets: 1,
        totalPriceCents: 2500,
        status: 'confirmed',
        createdAt: '2020-01-01T00:00:00.000Z',
        cancelledAt: null,
      },
      {
        id: 'b-already-cancelled',
        eventId: 'e-future',
        tickets: 1,
        totalPriceCents: 2500,
        status: 'cancelled',
        createdAt: '2026-06-01T00:00:00.000Z',
        cancelledAt: '2026-06-02T00:00:00.000Z',
      },
    ];

    mockApiRequest.mockImplementation((path: string) => {
      if (path === '/bookings/me') return Promise.resolve(bookings);
      if (path.startsWith('/events')) {
        return Promise.resolve({ data: [futureEvent, pastEvent], nextCursor: null });
      }
      return Promise.resolve([]);
    });

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    renderBookings(client);

    const futureTitles = await screen.findAllByText('Future Show');
    expect(futureTitles.length).toBe(2);
    expect(screen.getByText('Past Show')).toBeInTheDocument();

    const cancelButtons = screen.getAllByRole('button', { name: /cancel/i });
    expect(cancelButtons).toHaveLength(1);
  });

  it('optimistically cancels and rolls back with error message on 409', async () => {
    const user = userEvent.setup();
    const booking: BookingDto = {
      id: 'b-1',
      eventId: 'e-future',
      tickets: 2,
      totalPriceCents: 5000,
      status: 'confirmed',
      createdAt: '2026-06-01T00:00:00.000Z',
      cancelledAt: null,
    };

    let resolveCancel!: (value: unknown) => void;
    let rejectCancel!: (err: unknown) => void;

    mockApiRequest.mockImplementation((path: string) => {
      if (path === '/bookings/me') return Promise.resolve([booking]);
      if (path.startsWith('/events')) {
        return Promise.resolve({ data: [futureEvent], nextCursor: null });
      }
      if (path === '/bookings/b-1/cancel') {
        return new Promise((resolve, reject) => {
          resolveCancel = resolve;
          rejectCancel = reject;
        });
      }
      return Promise.resolve([]);
    });

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    renderBookings(client);

    const cancelBtn = await screen.findByRole('button', { name: /cancel/i });
    await user.click(cancelBtn);

    // Optimistically flipped to cancelled
    await waitFor(() => {
      const cached = client.getQueryData<BookingDto[]>(['bookings', 'me']);
      expect(cached?.[0]?.status).toBe('cancelled');
    });

    // Server rejects with 409 BOOKING_ALREADY_CANCELLED
    void resolveCancel;
    rejectCancel(
      new ApiError(409, 'BOOKING_ALREADY_CANCELLED', 'Booking already cancelled'),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Booking already cancelled',
    );
    await waitFor(() => {
      const cached = client.getQueryData<BookingDto[]>(['bookings', 'me']);
      expect(cached?.[0]?.status).toBe('confirmed');
    });
  });
});
