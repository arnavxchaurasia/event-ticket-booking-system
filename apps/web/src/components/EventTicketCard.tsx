import { Calendar, MapPin, Ticket } from 'lucide-react';
import { formatCents, formatEventDate, formatEventTime } from '../lib/format.ts';
import { useNow } from '../lib/useNow.ts';
import type { EventDto } from '../types/api.ts';

interface EventTicketCardProps {
  event: EventDto;
  featured?: boolean;
  onBook: (event: EventDto, trigger: HTMLButtonElement) => void;
}

function seatBadge(seatsAvailable: number, hasStarted: boolean) {
  if (hasStarted) {
    return { label: 'Started', colorClass: 'text-stop border-stop/40 bg-stop/10' };
  }
  if (seatsAvailable <= 0) {
    return { label: 'Sold out', colorClass: 'text-stop border-stop/40 bg-stop/10' };
  }
  if (seatsAvailable <= 10) {
    return {
      label: `${seatsAvailable} left`,
      colorClass: 'text-warn border-warn/40 bg-warn/10',
    };
  }
  return {
    label: `${seatsAvailable} available`,
    colorClass: 'text-go border-go/40 bg-go/10',
  };
}

export function EventTicketCard({
  event,
  featured = false,
  onBook,
}: EventTicketCardProps) {
  const now = useNow();
  const hasStarted = new Date(event.startsAt).getTime() <= now;
  const soldOut = event.seatsAvailable <= 0;
  const disabled = hasStarted || soldOut;
  const badge = seatBadge(event.seatsAvailable, hasStarted);

  const ctaLabel = hasStarted ? 'Started' : soldOut ? 'Sold out' : 'Book seats';

  return (
    <article
      data-anim="card"
      className={`ticket flex flex-col justify-between overflow-hidden ${
        featured ? 'md:col-span-2' : ''
      }`}
    >
      {/* Top stub: date, category, availability */}
      <div className="p-5 sm:p-6 pb-4 flex flex-wrap items-center justify-between gap-3 border-b border-dashed border-line/60">
        <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-text-dim">
          <Calendar className="w-3.5 h-3.5 text-accent" />
          <span>{formatEventDate(event.startsAt)}</span>
          <span aria-hidden="true">·</span>
          <span>{formatEventTime(event.startsAt)}</span>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-medium uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-surface-2 border border-line text-text">
            {event.category}
          </span>
          <span
            className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${badge.colorClass}`}
          >
            {badge.label}
          </span>
        </div>
      </div>

      {/* Main body: title, venue, price + CTA */}
      <div className="p-5 sm:p-6 pt-5 flex-1 flex flex-col justify-between gap-5">
        <div>
          <p className="text-xs font-mono text-text-dim mb-1">{event.eventCode}</p>
          <h2
            className={`font-display font-bold tracking-tight leading-[1.05] text-text ${
              featured ? 'text-2xl sm:text-3xl' : 'text-xl'
            }`}
          >
            {event.name}
          </h2>
          <p className="mt-2 inline-flex items-center gap-1.5 text-sm text-text-dim">
            <MapPin className="w-4 h-4 text-accent shrink-0" />
            <span>{event.venue}</span>
          </p>
        </div>

        <div className="flex items-center justify-between gap-4 pt-2">
          <div className="flex items-baseline gap-1">
            <span className="font-display text-2xl font-bold text-text">
              {formatCents(event.priceCents)}
            </span>
            <span className="text-xs text-text-dim">/ seat</span>
          </div>

          <button
            type="button"
            disabled={disabled}
            onClick={(e) => onBook(event, e.currentTarget)}
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-input bg-accent text-accent-ink font-semibold text-sm hover:brightness-110 transition active:scale-[0.98] motion-reduce:active:scale-100 disabled:opacity-40 disabled:cursor-not-allowed disabled:active:scale-100"
          >
            <Ticket className="w-4 h-4" />
            <span>{ctaLabel}</span>
          </button>
        </div>
      </div>
    </article>
  );
}
