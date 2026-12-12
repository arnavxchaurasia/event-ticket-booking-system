import { useEffect, useRef, useState } from 'react';
import {
  useMutation,
  useQueryClient,
  type InfiniteData,
  type QueryKey,
} from '@tanstack/react-query';
import { AlertCircle, Minus, Plus, Ticket, X } from 'lucide-react';
import { ApiError, apiRequest } from '../lib/api.ts';
import { formatCents, formatDateTime } from '../lib/format.ts';
import { animateModal } from '../lib/motion.ts';
import { useNow } from '../lib/useNow.ts';
import type { BookingDto, EventDto, EventPageDto } from '../types/api.ts';

interface BookingModalProps {
  event: EventDto;
  onClose: () => void;
}

type EventsSnapshot = Array<[QueryKey, InfiniteData<EventPageDto> | undefined]>;

export function BookingModal({ event, onClose }: BookingModalProps) {
  const queryClient = useQueryClient();
  const [tickets, setTickets] = useState(1);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const submittingRef = useRef(false);

  const now = useNow();
  const hasStarted = new Date(event.startsAt).getTime() <= now;
  const soldOut = event.seatsAvailable <= 0;
  const unavailable = hasStarted || soldOut;

  const mutation = useMutation<
    BookingDto,
    Error,
    number,
    { snapshots: EventsSnapshot }
  >({
    mutationFn: (count: number) =>
      apiRequest<BookingDto>(`/events/${event.id}/book`, {
        method: 'POST',
        body: JSON.stringify({ tickets: count }),
      }),
    onMutate: async (count) => {
      setErrorMessage(null);
      await queryClient.cancelQueries({ queryKey: ['events'] });
      const snapshots = queryClient.getQueriesData<InfiniteData<EventPageDto>>({
        queryKey: ['events'],
      });

      queryClient.setQueriesData<InfiniteData<EventPageDto>>(
        { queryKey: ['events'] },
        (old) => {
          if (!old) return old;
          return {
            ...old,
            pages: old.pages.map((page) => ({
              ...page,
              data: page.data.map((item) =>
                item.id === event.id
                  ? {
                      ...item,
                      seatsAvailable: Math.max(0, item.seatsAvailable - count),
                    }
                  : item,
              ),
            })),
          };
        },
      );

      return { snapshots };
    },
    onError: (err, _count, context) => {
      if (context?.snapshots) {
        for (const [key, data] of context.snapshots) {
          queryClient.setQueryData(key, data);
        }
      }
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Could not complete your booking.');
      }
    },
    onSuccess: () => {
      onClose();
    },
    onSettled: () => {
      submittingRef.current = false;
      void queryClient.invalidateQueries({ queryKey: ['events'] });
      void queryClient.invalidateQueries({ queryKey: ['bookings'] });
    },
  });

  // Focus trap, modal entrance & Escape handler
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const cleanupAnim = animateModal(backdropRef.current, dialog);

    const focusables = dialog.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    );
    focusables[0]?.focus();

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'Tab' && dialog) {
        const list = Array.from(
          dialog.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        );
        if (list.length === 0) return;
        const first = list[0]!;
        const last = list[list.length - 1]!;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      cleanupAnim();
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const totalCents = event.priceCents * tickets;
  const ctaText = hasStarted
    ? 'Started'
    : soldOut
      ? 'Sold out'
      : mutation.isPending
        ? 'Booking…'
        : `Confirm · ${formatCents(totalCents)}`;

  return (
    <div
      ref={backdropRef}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/80 backdrop-blur-sm"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="booking-modal-title"
        className="ticket w-full max-w-md overflow-hidden shadow-2xl"
      >
        {/* Stub header */}
        <div className="p-6 pb-4 border-b border-dashed border-line flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-mono text-accent uppercase tracking-wider mb-1">
              {event.eventCode}
            </p>
            <h2
              id="booking-modal-title"
              className="font-display text-2xl font-bold tracking-tight text-text"
            >
              {event.name}
            </h2>
            <p className="text-xs text-text-dim mt-1">
              {event.venue} · {formatDateTime(event.startsAt)}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close booking dialog"
            className="p-1.5 rounded-input border border-line bg-surface-2 text-text-dim hover:text-text"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3.5 rounded-input bg-stop/10 border border-stop/40 text-stop text-sm"
            >
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div className="flex items-center justify-between gap-4 p-4 rounded-input bg-surface-2 border border-line">
            <div>
              <span className="block text-sm font-medium text-text">Tickets</span>
              <span className="text-xs text-text-dim">
                {event.seatsAvailable} seats available
              </span>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label="Decrease tickets"
                disabled={unavailable || tickets <= 1 || mutation.isPending}
                onClick={() => setTickets((t) => Math.max(1, t - 1))}
                className="w-11 h-11 rounded-input border border-line bg-surface flex items-center justify-center text-text hover:bg-ink active:scale-95 motion-reduce:active:scale-100 disabled:opacity-40 disabled:cursor-not-allowed transition"
              >
                <Minus className="w-4 h-4" />
              </button>

              <span
                data-testid="ticket-count"
                className="font-display text-xl font-bold w-6 text-center"
              >
                {tickets}
              </span>

              <button
                type="button"
                aria-label="Increase tickets"
                disabled={
                  unavailable ||
                  tickets >= event.seatsAvailable ||
                  mutation.isPending
                }
                onClick={() =>
                  setTickets((t) => Math.min(event.seatsAvailable, t + 1))
                }
                className="w-11 h-11 rounded-input border border-line bg-surface flex items-center justify-center text-text hover:bg-ink active:scale-95 motion-reduce:active:scale-100 disabled:opacity-40 disabled:cursor-not-allowed transition"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* One-tap quantity presets */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-text-dim">Quick select</span>
            <div className="flex items-center gap-1.5">
              {[1, 2, 4, 6].map((preset) => {
                const active = tickets === preset;
                const presetDisabled =
                  unavailable ||
                  preset > event.seatsAvailable ||
                  mutation.isPending;
                return (
                  <button
                    key={preset}
                    type="button"
                    aria-label={`${preset} ${preset === 1 ? 'ticket' : 'tickets'}`}
                    disabled={presetDisabled}
                    onClick={() => setTickets(preset)}
                    className={`min-h-[36px] px-3 py-1 rounded-full text-xs font-semibold border transition active:scale-95 motion-reduce:active:scale-100 disabled:opacity-35 disabled:cursor-not-allowed ${
                      active
                        ? 'bg-accent text-accent-ink border-accent'
                        : 'bg-surface-2 text-text-dim border-line hover:text-text hover:border-text-dim'
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between text-sm">
            <span className="text-text-dim">
              {tickets} × {formatCents(event.priceCents)}
            </span>
            <span className="font-display text-lg font-bold text-text">
              {formatCents(totalCents)}
            </span>
          </div>

          <button
            type="button"
            disabled={unavailable || mutation.isPending}
            onClick={() => {
              if (!submittingRef.current && !mutation.isPending && !unavailable) {
                submittingRef.current = true;
                mutation.mutate(tickets);
              }
            }}
            className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-input bg-accent text-accent-ink font-semibold hover:brightness-110 transition disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Ticket className="w-4 h-4" />
            <span>{ctaText}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
