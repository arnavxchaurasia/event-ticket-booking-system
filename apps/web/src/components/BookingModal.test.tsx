import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  QueryClient,
  QueryClientProvider,
  type InfiniteData,
} from '@tanstack/react-query';
import { BookingModal } from './BookingModal.tsx';
import type { EventDto, EventPageDto } from '../types/api.ts';

function makeEvent(overrides: Partial<EventDto> = {}): EventDto {
  return {
    id: 'evt-1',
    eventCode: 'ROCK-2027',
    name: 'Rock Night',
    venue: 'Arena Hall',
    category: 'concert',
    startsAt: '2030-01-01T19:00:00.000Z',
    priceCents: 5000,
    seatsTotal: 100,
    seatsAvailable: 2,
    createdAt: '2026-06-01T00:00:00.000Z',
    ...overrides,
  };
}

function renderWithClient(event: EventDto, queryClient?: QueryClient) {
  const client =
    queryClient ??
    new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
  const onClose = vi.fn();
  const result = render(
    <QueryClientProvider client={client}>
      <BookingModal event={event} onClose={onClose} />
    </QueryClientProvider>,
  );
  return { ...result, client, onClose };
}

describe('BookingModal (WO-073)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('caps the ticket stepper at seatsAvailable and updates live total', async () => {
    const user = userEvent.setup();
    renderWithClient(makeEvent({ seatsAvailable: 2, priceCents: 5000 }));

    const incBtn = screen.getByRole('button', { name: /increase tickets/i });
    const decBtn = screen.getByRole('button', { name: /decrease tickets/i });

    expect(screen.getByTestId('ticket-count')).toHaveTextContent('1');
    expect(screen.getByRole('button', { name: /confirm.*\$50\.00/i })).toBeEnabled();
    expect(decBtn).toBeDisabled();

    await user.click(incBtn);
    expect(screen.getByTestId('ticket-count')).toHaveTextContent('2');
    expect(screen.getByRole('button', { name: /confirm.*\$100\.00/i })).toBeEnabled();
    expect(incBtn).toBeDisabled();

    await user.click(incBtn);
    expect(screen.getByTestId('ticket-count')).toHaveTextContent('2');
  });

  it('disables CTA while pending and prevents double POST', async () => {
    const user = userEvent.setup();
    let resolveFetch!: (value: Response) => void;
    const fetchMock = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve;
        }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderWithClient(makeEvent({ seatsAvailable: 5 }));

    const cta = screen.getByRole('button', { name: /confirm/i });
    await user.click(cta);

    expect(cta).toBeDisabled();
    await user.click(cta);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    resolveFetch(
      new Response(
        JSON.stringify({
          id: 'bkg-1',
          eventId: 'evt-1',
          tickets: 1,
          totalPriceCents: 5000,
          status: 'confirmed',
          createdAt: '2026-06-01T00:00:00.000Z',
          cancelledAt: null,
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      ),
    );
  });

  it('optimistically decrements seats and rolls back with error message on 409', async () => {
    const user = userEvent.setup();
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });

    const event = makeEvent({ seatsAvailable: 5 });
    const cacheKey = ['events', { name: '', venue: '', category: '', minPriceDollars: '', maxPriceDollars: '' }];
    client.setQueryData<InfiniteData<EventPageDto>>(cacheKey, {
      pages: [{ data: [event], nextCursor: null }],
      pageParams: [undefined],
    });

    let rejectOrResolve!: (value: Response) => void;
    globalThis.fetch = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          rejectOrResolve = resolve;
        }),
    ) as unknown as typeof fetch;

    renderWithClient(event, client);

    await user.click(screen.getByRole('button', { name: /increase tickets/i }));
    await user.click(screen.getByRole('button', { name: /confirm/i }));

    // Optimistic decrement applied immediately: 5 -> 3
    await waitFor(() => {
      const cached = client.getQueryData<InfiniteData<EventPageDto>>(cacheKey);
      expect(cached?.pages[0]?.data[0]?.seatsAvailable).toBe(3);
    });

    // Server responds 409 INSUFFICIENT_SEATS
    rejectOrResolve(
      new Response(
        JSON.stringify({
          error: { code: 'INSUFFICIENT_SEATS', message: 'Only 1 seat remains.' },
        }),
        { status: 409, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    // Rolls back to 5 and shows error message
    await waitFor(() => {
      const cached = client.getQueryData<InfiniteData<EventPageDto>>(cacheKey);
      expect(cached?.pages[0]?.data[0]?.seatsAvailable).toBe(5);
    });
    expect(await screen.findByRole('alert')).toHaveTextContent('Only 1 seat remains.');
  });

  it('renders disabled "Sold out" or "Started" CTA when unavailable', () => {
    const { unmount } = renderWithClient(makeEvent({ seatsAvailable: 0 }));
    const soldOutBtn = screen.getByRole('button', { name: /sold out/i });
    expect(soldOutBtn).toBeDisabled();
    unmount();

    renderWithClient(makeEvent({ startsAt: '2020-01-01T00:00:00.000Z', seatsAvailable: 10 }));
    const startedBtn = screen.getByRole('button', { name: /started/i });
    expect(startedBtn).toBeDisabled();
  });

  it('prevents duplicate POST when Confirm is double-clicked synchronously before re-render', async () => {
    let resolveFetch!: (value: Response) => void;
    const fetchMock = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve;
        }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderWithClient(makeEvent({ seatsAvailable: 5 }));

    const cta = screen.getByRole('button', { name: /confirm/i });
    fireEvent.click(cta);
    fireEvent.click(cta);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    resolveFetch(
      new Response(
        JSON.stringify({
          id: 'bkg-1',
          eventId: 'evt-1',
          tickets: 1,
          totalPriceCents: 5000,
          status: 'confirmed',
          createdAt: '2026-06-01T00:00:00.000Z',
          cancelledAt: null,
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      ),
    );
  });

  it('supports one-tap quick-select ticket presets and disables presets above seatsAvailable', async () => {
    const user = userEvent.setup();
    renderWithClient(makeEvent({ seatsAvailable: 3, priceCents: 2500 }));

    const twoBtn = screen.getByRole('button', { name: /^2 tickets$/i });
    const fourBtn = screen.getByRole('button', { name: /^4 tickets$/i });

    expect(twoBtn).toBeEnabled();
    expect(fourBtn).toBeDisabled();

    await user.click(twoBtn);
    expect(screen.getByTestId('ticket-count')).toHaveTextContent('2');
    expect(screen.getByRole('button', { name: /confirm.*\$50\.00/i })).toBeEnabled();
  });
});
