import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Calendar, MapPin, Ticket, XCircle } from 'lucide-react';
import { ApiError, apiRequest } from '../lib/api.ts';
import { formatCents, formatDateTime } from '../lib/format.ts';
import { animateStagger } from '../lib/motion.ts';
import { useNow } from '../lib/useNow.ts';
import type { BookingDto, EventDto, EventPageDto } from '../types/api.ts';

export function MyBookingsPage() {
  const queryClient = useQueryClient();
  const now = useNow();
  const [cancelError, setCancelError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const bookingsQuery = useQuery({
    queryKey: ['bookings', 'me'],
    queryFn: () => apiRequest<BookingDto[]>('/bookings/me'),
  });

  const eventsQuery = useQuery({
    queryKey: ['events', 'lookup'],
    queryFn: () => apiRequest<EventPageDto>('/events?limit=100'),
  });

  const eventMap = new Map<string, EventDto>(
    (eventsQuery.data?.data ?? []).map((e) => [e.id, e]),
  );

  const cancelMutation = useMutation<
    BookingDto,
    Error,
    string,
    { previous: BookingDto[] | undefined }
  >({
    mutationFn: (bookingId: string) =>
      apiRequest<BookingDto>(`/bookings/${bookingId}/cancel`, {
        method: 'POST',
      }),
    onMutate: async (bookingId) => {
      setCancelError(null);
      await queryClient.cancelQueries({ queryKey: ['bookings', 'me'] });
      const previous = queryClient.getQueryData<BookingDto[]>(['bookings', 'me']);
      queryClient.setQueryData<BookingDto[]>(['bookings', 'me'], (old) =>
        old?.map((b) =>
          b.id === bookingId
            ? { ...b, status: 'cancelled', cancelledAt: new Date().toISOString() }
            : b,
        ),
      );
      return { previous };
    },
    onError: (err, _id, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['bookings', 'me'], context.previous);
      }
      setCancelError(
        err instanceof ApiError ? err.message : 'Unable to cancel booking.',
      );
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['bookings'] });
      void queryClient.invalidateQueries({ queryKey: ['events'] });
    },
  });

  const bookings = bookingsQuery.data ?? [];

  useEffect(() => {
    if (bookings.length === 0) return;
    return animateStagger(listRef.current);
  }, [bookings.length]);

  return (
    <div className="space-y-8">
      <div className="border-b border-line pb-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-accent mb-2">
          Your Wallet
        </p>
        <h1 className="font-display text-4xl font-bold tracking-tight leading-[0.95]">
          My Bookings
        </h1>
        <p className="text-text-dim mt-2 text-sm leading-relaxed">
          Active passes and past reservations. Cancel confirmed tickets anytime
          before doors open.
        </p>
      </div>

      {cancelError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 p-4 rounded-input bg-stop/10 border border-stop/40 text-stop text-sm"
        >
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{cancelError}</span>
        </div>
      )}

      {bookingsQuery.isLoading && (
        <div className="space-y-4" aria-label="Loading bookings">
          {[0, 1, 2].map((i) => (
            <div key={i} className="ticket p-6 space-y-3 animate-pulse">
              <div className="h-4 w-1/4 rounded bg-surface-2" />
              <div className="h-6 w-1/2 rounded bg-surface-2" />
              <div className="h-4 w-1/3 rounded bg-surface-2" />
            </div>
          ))}
        </div>
      )}

      {bookingsQuery.isError && (
        <div
          role="alert"
          className="p-6 rounded-card bg-surface border border-stop/40 flex items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-stop mt-0.5" />
            <div>
              <h2 className="font-display font-bold text-lg">
                Couldn&apos;t load your bookings
              </h2>
              <p className="text-sm text-text-dim mt-1">
                {bookingsQuery.error instanceof ApiError
                  ? bookingsQuery.error.message
                  : 'Please try again.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void bookingsQuery.refetch()}
            className="px-4 py-2 rounded-input bg-surface-2 border border-line text-sm font-medium"
          >
            Retry
          </button>
        </div>
      )}

      {!bookingsQuery.isLoading &&
        !bookingsQuery.isError &&
        bookings.length === 0 && (
          <div className="p-10 rounded-card bg-surface border border-dashed border-line text-center space-y-3">
            <Ticket className="w-8 h-8 text-accent mx-auto" />
            <h2 className="font-display text-2xl font-bold">
              No tickets booked yet
            </h2>
            <p className="text-sm text-text-dim max-w-md mx-auto">
              Browse upcoming concerts, conferences, and matches to claim your
              first seats.
            </p>
            <Link
              to="/"
              className="inline-flex items-center gap-2 mt-2 px-4 py-2.5 rounded-input bg-accent text-accent-ink text-sm font-semibold hover:brightness-110"
            >
              Explore events
            </Link>
          </div>
        )}

      {!bookingsQuery.isLoading &&
        !bookingsQuery.isError &&
        bookings.length > 0 && (
          <div ref={listRef} className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {bookings.map((booking) => {
              const event = eventMap.get(booking.eventId);
              const hasStarted = event
                ? new Date(event.startsAt).getTime() <= now
                : false;
              const canCancel = booking.status === 'confirmed' && !hasStarted;

              return (
                <article
                  key={booking.id}
                  data-anim="card"
                  className="ticket flex flex-col justify-between"
                >
                  <div className="p-5 sm:p-6 pb-4 border-b border-dashed border-line flex items-center justify-between gap-3">
                    <span className="text-xs font-mono text-text-dim">
                      #{booking.id.slice(0, 8)}
                    </span>
                    <span
                      className={`text-xs font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${
                        booking.status === 'confirmed'
                          ? 'text-go border-go/40 bg-go/10'
                          : 'text-stop border-stop/40 bg-stop/10'
                      }`}
                    >
                      {booking.status}
                    </span>
                  </div>

                  <div className="p-5 sm:p-6 space-y-4">
                    <div>
                      <h2 className="font-display text-xl font-bold text-text">
                        {event ? event.name : `Event ${booking.eventId.slice(0, 8)}`}
                      </h2>
                      {event && (
                        <div className="mt-2 space-y-1 text-sm text-text-dim">
                          <p className="inline-flex items-center gap-1.5">
                            <MapPin className="w-4 h-4 text-accent" />
                            <span>{event.venue}</span>
                          </p>
                          <p className="flex items-center gap-1.5">
                            <Calendar className="w-4 h-4 text-accent" />
                            <span>{formatDateTime(event.startsAt)}</span>
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-line/60">
                      <div>
                        <span className="text-xs text-text-dim block">
                          {booking.tickets}{' '}
                          {booking.tickets === 1 ? 'ticket' : 'tickets'} · Booked{' '}
                          {formatDateTime(booking.createdAt)}
                        </span>
                        <span className="font-display text-xl font-bold text-text">
                          {formatCents(booking.totalPriceCents)}
                        </span>
                      </div>

                      {canCancel && (
                        <button
                          type="button"
                          disabled={cancelMutation.isPending}
                          onClick={() => cancelMutation.mutate(booking.id)}
                          className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-input border border-stop/40 bg-stop/10 text-stop text-sm font-semibold hover:bg-stop/20 active:scale-[0.98] motion-reduce:active:scale-100 transition disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <XCircle className="w-4 h-4" />
                          <span>Cancel</span>
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
    </div>
  );
}
