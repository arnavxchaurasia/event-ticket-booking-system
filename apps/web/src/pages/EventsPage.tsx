import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { AlertCircle, Search, SlidersHorizontal, Ticket, X } from 'lucide-react';
import { ApiError, apiRequest } from '../lib/api.ts';
import { animateHero, animatePopover, animateStagger } from '../lib/motion.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { EventTicketCard } from '../components/EventTicketCard.tsx';
import { BookingModal } from '../components/BookingModal.tsx';
import { DateTimePicker } from '../components/DateTimePicker.tsx';
import { PriceRangeSlider } from '../components/PriceRangeSlider.tsx';
import {
  EVENT_CATEGORIES,
  type EventCategory,
  type EventDto,
  type EventPageDto,
} from '../types/api.ts';

interface SearchFiltersState {
  name: string;
  venue: string;
  category: EventCategory | '';
  minPriceDollars: string;
  maxPriceDollars: string;
  startsAfter: string;
  startsBefore: string;
}

const INITIAL_FILTERS: SearchFiltersState = {
  name: '',
  venue: '',
  category: '',
  minPriceDollars: '',
  maxPriceDollars: '',
  startsAfter: '',
  startsBefore: '',
};

const ISO_LOCAL_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

export function EventsPage() {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const [filters, setFilters] = useState<SearchFiltersState>(INITIAL_FILTERS);
  const [debouncedName, setDebouncedName] = useState('');
  const [debouncedVenue, setDebouncedVenue] = useState('');
  const [showFilters, setShowFilters] = useState(false);

  const [selectedEvent, setSelectedEvent] = useState<EventDto | null>(null);
  const [slowLoad, setSlowLoad] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const heroRef = useRef<HTMLElement | null>(null);
  const filterRef = useRef<HTMLDivElement | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedName(filters.name.trim());
      setDebouncedVenue(filters.venue.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [filters.name, filters.venue]);

  const validStartsAfter = ISO_LOCAL_RE.test(filters.startsAfter.trim())
    ? filters.startsAfter.trim()
    : '';
  const validStartsBefore = ISO_LOCAL_RE.test(filters.startsBefore.trim())
    ? filters.startsBefore.trim()
    : '';

  const hasActiveFilters =
    debouncedName.length > 0 ||
    debouncedVenue.length > 0 ||
    filters.category !== '' ||
    filters.minPriceDollars.trim().length > 0 ||
    filters.maxPriceDollars.trim().length > 0 ||
    validStartsAfter.length > 0 ||
    validStartsBefore.length > 0;

  const queryKey = [
    'events',
    {
      name: debouncedName,
      venue: debouncedVenue,
      category: filters.category,
      minPriceDollars: filters.minPriceDollars,
      maxPriceDollars: filters.maxPriceDollars,
      startsAfter: validStartsAfter,
      startsBefore: validStartsBefore,
    },
  ] as const;

  const {
    data,
    isLoading,
    isError,
    error,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    refetch,
  } = useInfiniteQuery({
    queryKey,
    initialPageParam: undefined as string | undefined,
    placeholderData: keepPreviousData,
    queryFn: async ({ pageParam }) => {
      const params = new URLSearchParams();
      params.set('limit', '12');
      if (pageParam) params.set('cursor', pageParam);

      if (!hasActiveFilters) {
        return apiRequest<EventPageDto>(`/events?${params.toString()}`);
      }

      if (debouncedName) params.set('name', debouncedName);
      if (debouncedVenue) params.set('venue', debouncedVenue);
      if (filters.category) params.set('category', filters.category);

      const minNum = Number(filters.minPriceDollars);
      if (filters.minPriceDollars.trim() && Number.isFinite(minNum) && minNum >= 0) {
        params.set('minPriceCents', String(Math.round(minNum * 100)));
      }
      const maxNum = Number(filters.maxPriceDollars);
      if (filters.maxPriceDollars.trim() && Number.isFinite(maxNum) && maxNum >= 0) {
        params.set('maxPriceCents', String(Math.round(maxNum * 100)));
      }
      if (validStartsAfter) {
        const d = new Date(validStartsAfter);
        if (!Number.isNaN(d.getTime())) params.set('startsAfter', d.toISOString());
      }
      if (validStartsBefore) {
        const d = new Date(validStartsBefore);
        if (!Number.isNaN(d.getTime())) params.set('startsBefore', d.toISOString());
      }

      return apiRequest<EventPageDto>(`/events/search?${params.toString()}`);
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });

  const events = data?.pages.flatMap((p) => p.data) ?? [];

  useEffect(() => animateHero(heroRef.current), []);

  useEffect(() => {
    if (!showFilters) return;
    return animatePopover(filterRef.current);
  }, [showFilters]);

  useEffect(() => {
    if (events.length === 0) return;
    return animateStagger(gridRef.current);
  }, [events.length]);

  useEffect(() => {
    if (!isLoading) {
      const id = window.setTimeout(() => setSlowLoad(false), 0);
      return () => window.clearTimeout(id);
    }
    const timer = window.setTimeout(() => setSlowLoad(true), 2500);
    return () => window.clearTimeout(timer);
  }, [isLoading]);

  function handleBookClick(event: EventDto, trigger: HTMLButtonElement) {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    triggerRef.current = trigger;
    setSelectedEvent(event);
  }

  function handleCloseModal() {
    setSelectedEvent(null);
    triggerRef.current?.focus();
  }

  return (
    <div className="space-y-8">
      {/* Editorial Hero */}
      <section
        ref={heroRef}
        className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-line pb-8"
      >
        <div className="max-w-2xl">
          <div data-anim="hero" className="flex flex-wrap items-center gap-3 mb-2">
            <p className="text-xs font-semibold uppercase tracking-widest text-accent">
              Live Box Office
            </p>
            {!isLoading && !isError && events.length > 0 && (
              <span className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-surface-2 border border-line text-text-dim">
                {events.length} {events.length === 1 ? 'show' : 'shows'} listed
              </span>
            )}
          </div>
          <h1
            data-anim="hero"
            className="font-display font-extrabold tracking-tight leading-[0.95] text-text"
            style={{ fontSize: 'clamp(2.25rem, 4.5vw, 4rem)' }}
          >
            Nights worth showing up for.
          </h1>
          <p
            data-anim="hero"
            className="text-text-dim mt-3 text-base leading-relaxed max-w-[60ch]"
          >
            Concerts, conferences, theatre, and match-day tickets with live seat
            counts straight from the box office.
          </p>
        </div>

        <button
          data-anim="hero"
          type="button"
          onClick={() => setShowFilters((v) => !v)}
          className="self-start md:self-auto inline-flex items-center gap-2 px-4 py-2.5 rounded-input border border-line bg-surface hover:bg-surface-2 text-sm font-medium transition-colors active:scale-[0.98] motion-reduce:active:scale-100"
        >
          <SlidersHorizontal className="w-4 h-4 text-accent" />
          <span>{showFilters ? 'Hide filters' : 'Filters'}</span>
        </button>
      </section>

      {/* Search & Filters Bar */}
      <section aria-label="Search events" className="space-y-4">
        <div className="relative">
          <Search className="w-4 h-4 text-text-dim absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <label htmlFor="event-search-name" className="sr-only">
            Search events by name
          </label>
          <input
            id="event-search-name"
            type="search"
            value={filters.name}
            onChange={(e) => setFilters((f) => ({ ...f, name: e.target.value }))}
            placeholder="Search concerts, plays, conferences…"
            className="w-full pl-10 pr-4 py-3 rounded-input bg-surface border border-line text-text placeholder:text-text-dim"
          />
        </div>

        {/* One-tap Category Quick-Pills */}
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Category quick filters">
          {(['', ...EVENT_CATEGORIES] as const).map((cat) => {
            const active = filters.category === cat;
            return (
              <button
                key={cat || 'all'}
                type="button"
                aria-pressed={active}
                onClick={() => setFilters((f) => ({ ...f, category: cat }))}
                className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-medium capitalize border transition active:scale-95 motion-reduce:active:scale-100 ${
                  active
                    ? 'bg-accent text-accent-ink border-accent font-semibold shadow-sm'
                    : 'bg-surface border-line/80 text-text-dim hover:text-text hover:bg-surface-2'
                }`}
              >
                {cat || 'All'}
              </button>
            );
          })}
        </div>

        {showFilters && (
          <div
            ref={filterRef}
            className="p-4 sm:p-5 rounded-card bg-surface border border-line grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 shadow-sm"
          >
            <div>
              <label htmlFor="filter-venue" className="block text-xs font-medium text-text-dim mb-1.5">
                Venue
              </label>
              <input
                id="filter-venue"
                type="text"
                value={filters.venue}
                onChange={(e) => setFilters((f) => ({ ...f, venue: e.target.value }))}
                placeholder="Arena, Theatre…"
                className="w-full px-3 py-2 rounded-input bg-surface-2 border border-line text-sm text-text"
              />
            </div>

            <div>
              <label htmlFor="filter-category" className="block text-xs font-medium text-text-dim mb-1.5">
                Category
              </label>
              <select
                id="filter-category"
                value={filters.category}
                onChange={(e) =>
                  setFilters((f) => ({
                    ...f,
                    category: e.target.value as EventCategory | '',
                  }))
                }
                className="w-full px-3 py-2 rounded-input bg-surface-2 border border-line text-sm text-text"
              >
                <option value="">All categories</option>
                {EVENT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="filter-min-price" className="block text-xs font-medium text-text-dim mb-1.5">
                Min price ($)
              </label>
              <input
                id="filter-min-price"
                type="number"
                min={0}
                value={filters.minPriceDollars}
                onChange={(e) =>
                  setFilters((f) => ({ ...f, minPriceDollars: e.target.value }))
                }
                placeholder="0"
                className="w-full px-3 py-2 rounded-input bg-surface-2 border border-line text-sm text-text"
              />
            </div>

            <div>
              <label htmlFor="filter-max-price" className="block text-xs font-medium text-text-dim mb-1.5">
                Max price ($)
              </label>
              <div className="flex gap-2">
                <input
                  id="filter-max-price"
                  type="number"
                  min={0}
                  value={filters.maxPriceDollars}
                  onChange={(e) =>
                    setFilters((f) => ({ ...f, maxPriceDollars: e.target.value }))
                  }
                  placeholder="250"
                  className="w-full px-3 py-2 rounded-input bg-surface-2 border border-line text-sm text-text"
                />
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={() => setFilters(INITIAL_FILTERS)}
                    aria-label="Clear filters"
                    className="px-3 py-2 rounded-input border border-line bg-surface-2 hover:bg-ink text-text-dim hover:text-text"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            <div className="sm:col-span-2 lg:col-span-2">
              <label htmlFor="filter-starts-after" className="block text-xs font-medium text-text-dim mb-1.5">
                From date
              </label>
              <DateTimePicker
                id="filter-starts-after"
                value={filters.startsAfter}
                onChange={(val) => setFilters((f) => ({ ...f, startsAfter: val }))}
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-2">
              <label htmlFor="filter-starts-before" className="block text-xs font-medium text-text-dim mb-1.5">
                To date
              </label>
              <DateTimePicker
                id="filter-starts-before"
                value={filters.startsBefore}
                onChange={(val) => setFilters((f) => ({ ...f, startsBefore: val }))}
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-4 pt-1">
              <PriceRangeSlider
                minPriceDollars={filters.minPriceDollars}
                maxPriceDollars={filters.maxPriceDollars}
                onChange={(nextMin, nextMax) =>
                  setFilters((f) => ({
                    ...f,
                    minPriceDollars: nextMin,
                    maxPriceDollars: nextMax,
                  }))
                }
              />
            </div>
          </div>
        )}
      </section>

      {/* Loading Skeletons */}
      {isLoading && (
        <div
          aria-label="Loading events"
          className="grid grid-cols-1 md:grid-cols-3 gap-6"
        >
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className={`ticket p-6 space-y-4 animate-pulse ${
                i === 0 ? 'md:col-span-2' : ''
              }`}
            >
              <div className="h-4 w-1/3 rounded bg-surface-2" />
              <div className="h-7 w-2/3 rounded bg-surface-2" />
              <div className="h-4 w-1/2 rounded bg-surface-2" />
              <div className="h-10 w-28 rounded bg-surface-2 ml-auto" />
            </div>
          ))}
          {slowLoad && (
            <p className="md:col-span-3 text-center text-xs text-text-dim pt-2">
              Waking up the box office API (Render free tier · 0.1 vCPU) — initial load may take a few seconds…
            </p>
          )}
        </div>
      )}

      {/* Error State */}
      {isError && (() => {
        const isFilterValidationError =
          error instanceof ApiError && error.code === 'VALIDATION_ERROR';
        return (
          <div
            role="alert"
            className="p-6 rounded-card bg-surface border border-stop/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-stop mt-0.5 shrink-0" />
              <div>
                <h2 className="font-display font-bold text-lg text-text">
                  {isFilterValidationError
                    ? 'Invalid filter range'
                    : "Couldn't load events"}
                </h2>
                <p className="text-sm text-text-dim mt-1">
                  {error instanceof ApiError
                    ? error.message
                    : 'Something went wrong while contacting the box office.'}
                </p>
              </div>
            </div>
            {isFilterValidationError ? (
              <button
                type="button"
                onClick={() => setFilters(INITIAL_FILTERS)}
                className="px-4 py-2 rounded-input bg-surface-2 border border-line text-sm font-medium hover:border-text-dim transition"
              >
                Clear filters
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void refetch()}
                className="px-4 py-2 rounded-input bg-surface-2 border border-line text-sm font-medium hover:border-text-dim transition"
              >
                Try again
              </button>
            )}
          </div>
        );
      })()}

      {/* Empty State */}
      {!isLoading && !isError && events.length === 0 && (
        <div className="p-10 rounded-card bg-surface border border-dashed border-line text-center space-y-3">
          <Ticket className="w-8 h-8 text-accent mx-auto" />
          <h2 className="font-display text-2xl font-bold text-text">
            No matching events on the bill
          </h2>
          <p className="text-sm text-text-dim max-w-md mx-auto">
            {hasActiveFilters
              ? 'Try loosening your search or price range to see more upcoming shows.'
              : 'Check back soon — new shows are added regularly.'}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => setFilters(INITIAL_FILTERS)}
              className="mt-2 inline-flex items-center gap-2 px-4 py-2 rounded-input bg-surface-2 border border-line text-sm font-medium hover:border-text-dim"
            >
              Clear all filters
            </button>
          )}
        </div>
      )}

      {/* Asymmetric Editorial Ticket Grid */}
      {!isLoading && !isError && events.length > 0 && (
        <>
          <div ref={gridRef} className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {events.map((event, idx) => (
              <EventTicketCard
                key={event.id}
                event={event}
                featured={idx === 0}
                onBook={handleBookClick}
              />
            ))}
          </div>

          {hasNextPage && (
            <div className="flex justify-center pt-4">
              <button
                type="button"
                disabled={isFetchingNextPage}
                onClick={() => void fetchNextPage()}
                className="px-6 py-2.5 rounded-input border border-line bg-surface hover:bg-surface-2 text-sm font-medium transition disabled:opacity-50"
              >
                {isFetchingNextPage ? 'Loading more…' : 'Load more events'}
              </button>
            </div>
          )}
        </>
      )}

      {selectedEvent && (
        <BookingModal event={selectedEvent} onClose={handleCloseModal} />
      )}
    </div>
  );
}
