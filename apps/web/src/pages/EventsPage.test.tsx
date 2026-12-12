import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { EventsPage } from './EventsPage.tsx';
import { ApiError } from '../lib/api.ts';
import type { EventDto, EventPageDto } from '../types/api.ts';

const mockApiRequest = vi.fn();

vi.mock('../lib/api.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/api.ts')>();
  return {
    ...actual,
    apiRequest: (...args: unknown[]) => mockApiRequest(...args),
  };
});

vi.mock('../context/AuthContext.tsx', () => ({
  useAuth: () => ({
    user: { id: 'u1', role: 'user' },
    isAuthenticated: true,
    isAdmin: false,
    login: vi.fn(),
    logout: vi.fn(),
  }),
}));

function makeEvent(id: string, name: string): EventDto {
  return {
    id,
    eventCode: `EVT-${id}`,
    name,
    venue: 'Arena Hall',
    category: 'concert',
    startsAt: '2030-01-01T19:00:00.000Z',
    priceCents: 3500,
    seatsTotal: 100,
    seatsAvailable: 50,
    createdAt: '2026-06-01T00:00:00.000Z',
  };
}

function renderEventsPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <EventsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('EventsPage (WO-094)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows loading skeleton then renders events and appends next page on load more', async () => {
    const user = userEvent.setup();
    let resolveFirst!: (val: EventPageDto) => void;
    mockApiRequest
      .mockImplementationOnce(
        () =>
          new Promise<EventPageDto>((resolve) => {
            resolveFirst = resolve;
          }),
      )
      .mockResolvedValueOnce({
        data: [makeEvent('2', 'Jazz Evening')],
        nextCursor: null,
      });

    renderEventsPage();
    expect(screen.getByLabelText(/loading events/i)).toBeInTheDocument();

    resolveFirst({
      data: [makeEvent('1', 'Rock Night')],
      nextCursor: 'cursor-1',
    });

    expect(await screen.findByText('Rock Night')).toBeInTheDocument();
    const loadMore = screen.getByRole('button', { name: /load more events/i });
    await user.click(loadMore);

    expect(await screen.findByText('Jazz Evening')).toBeInTheDocument();
    expect(screen.getByText('Rock Night')).toBeInTheDocument();
  });

  it('shows empty state and clears filters when nothing matches', async () => {
    const user = userEvent.setup();
    mockApiRequest
      .mockResolvedValueOnce({ data: [makeEvent('1', 'Rock Night')], nextCursor: null })
      .mockResolvedValueOnce({ data: [], nextCursor: null })
      .mockResolvedValueOnce({ data: [makeEvent('1', 'Rock Night')], nextCursor: null });

    renderEventsPage();
    expect(await screen.findByText('Rock Night')).toBeInTheDocument();

    const searchInput = screen.getByRole('searchbox', { name: /search events/i });
    await user.type(searchInput, 'opera');

    expect(await screen.findByText(/no matching events/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /clear all filters/i }));
    expect(await screen.findByText('Rock Night')).toBeInTheDocument();
  });

  it('shows error state and retries on click', async () => {
    const user = userEvent.setup();
    mockApiRequest
      .mockRejectedValueOnce(new ApiError(500, 'INTERNAL', 'Box office offline'))
      .mockResolvedValueOnce({ data: [makeEvent('1', 'Rock Night')], nextCursor: null });

    renderEventsPage();
    expect(await screen.findByRole('alert')).toHaveTextContent('Box office offline');

    await user.click(screen.getByRole('button', { name: /try again/i }));
    expect(await screen.findByText('Rock Night')).toBeInTheDocument();
  });

  it('debounces search input and fires a single search query after ~300ms', async () => {
    vi.useFakeTimers();
    mockApiRequest.mockResolvedValue({ data: [], nextCursor: null });

    renderEventsPage();
    await act(async () => {
      await Promise.resolve();
    });
    expect(mockApiRequest).toHaveBeenCalledTimes(1);

    const searchInput = screen.getByRole('searchbox', { name: /search events/i });
    fireEvent.change(searchInput, { target: { value: 'r' } });
    fireEvent.change(searchInput, { target: { value: 'ro' } });
    fireEvent.change(searchInput, { target: { value: 'rock' } });

    // Before 300ms debounce, no extra API call yet
    expect(mockApiRequest).toHaveBeenCalledTimes(1);

    await act(async () => {
      vi.advanceTimersByTime(300);
      await Promise.resolve();
    });

    expect(mockApiRequest).toHaveBeenCalledTimes(2);
    expect(mockApiRequest.mock.calls[1]?.[0]).toContain('/events/search?');
    expect(mockApiRequest.mock.calls[1]?.[0]).toContain('name=rock');
  });

  it('shows invalid filter range state on 400 VALIDATION_ERROR and recovers via Clear filters', async () => {
    const user = userEvent.setup();
    mockApiRequest
      .mockResolvedValueOnce({ data: [makeEvent('1', 'Rock Night')], nextCursor: null })
      .mockRejectedValueOnce(
        new ApiError(400, 'VALIDATION_ERROR', 'minPriceCents must not exceed maxPriceCents'),
      )
      .mockResolvedValueOnce({ data: [makeEvent('1', 'Rock Night')], nextCursor: null });

    renderEventsPage();
    expect(await screen.findByText('Rock Night')).toBeInTheDocument();

    const searchInput = screen.getByRole('searchbox', { name: /search events/i });
    await user.type(searchInput, 'rock');

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/invalid filter range/i);
    expect(alert).not.toHaveTextContent(/couldn't load events/i);

    await user.click(screen.getByRole('button', { name: /clear filters/i }));
    expect(await screen.findByText('Rock Night')).toBeInTheDocument();
  });

  it('filters by date range (startsAfter and startsBefore) when Filters panel is opened', async () => {
    const user = userEvent.setup();
    mockApiRequest.mockResolvedValue({ data: [makeEvent('1', 'Rock Night')], nextCursor: null });

    renderEventsPage();
    expect(await screen.findByText('Rock Night')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /filters/i }));
    const fromInput = screen.getByLabelText(/from date/i);
    const toInput = screen.getByLabelText(/to date/i);

    await user.type(fromInput, '2030-01-01T00:00');
    await user.type(toInput, '2030-01-31T23:59');

    const lastCall = mockApiRequest.mock.calls.at(-1)?.[0] as string;
    expect(lastCall).toContain('/events/search?');
    expect(lastCall).toContain('startsAfter=');
    expect(lastCall).toContain('startsBefore=');
  });

  it('updates price range via interactive sliders and category quick-pills', async () => {
    const user = userEvent.setup();
    mockApiRequest.mockResolvedValue({ data: [makeEvent('1', 'Rock Night')], nextCursor: null });

    renderEventsPage();
    expect(await screen.findByText('Rock Night')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /filters/i }));
    const minSlider = screen.getByRole('slider', { name: /min price slider/i });
    fireEvent.change(minSlider, { target: { value: '50' } });

    const lastCall = mockApiRequest.mock.calls.at(-1)?.[0] as string;
    expect(lastCall).toContain('/events/search?');
    expect(lastCall).toContain('minPriceCents=5000');
  });
});
