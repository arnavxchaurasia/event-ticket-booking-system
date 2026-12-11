import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EventTicketCard } from './EventTicketCard.tsx';
import type { EventDto } from '../types/api.ts';

function makeEvent(overrides: Partial<EventDto> = {}): EventDto {
  return {
    id: 'evt-1',
    eventCode: 'ROCK-2027',
    name: 'Rock Night',
    venue: 'Arena Hall',
    category: 'concert',
    startsAt: '2030-01-01T19:00:00.000Z',
    priceCents: 4999,
    seatsTotal: 100,
    seatsAvailable: 25,
    createdAt: '2026-06-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('EventTicketCard (WO-094)', () => {
  it('shows availability badge for >10 seats and passes trigger button to onBook', async () => {
    const user = userEvent.setup();
    const onBook = vi.fn();
    render(<EventTicketCard event={makeEvent({ seatsAvailable: 25 })} onBook={onBook} />);

    expect(screen.getByText('25 available')).toBeInTheDocument();
    expect(screen.getByText('$49.99')).toBeInTheDocument();

    const btn = screen.getByRole('button', { name: /book seats/i });
    expect(btn).toBeEnabled();
    await user.click(btn);
    expect(onBook).toHaveBeenCalledTimes(1);
    expect(onBook.mock.calls[0]?.[1]).toBe(btn);
  });

  it('shows low-seat warning badge when 1..10 seats remain', () => {
    render(<EventTicketCard event={makeEvent({ seatsAvailable: 7 })} onBook={vi.fn()} />);
    expect(screen.getByText('7 left')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /book seats/i })).toBeEnabled();
  });

  it('disables and relabels CTA when sold out', () => {
    render(<EventTicketCard event={makeEvent({ seatsAvailable: 0 })} onBook={vi.fn()} />);
    const btn = screen.getByRole('button', { name: /sold out/i });
    expect(btn).toBeDisabled();
  });

  it('disables and relabels CTA when event has already started', () => {
    render(
      <EventTicketCard
        event={makeEvent({ startsAt: '2020-01-01T00:00:00.000Z', seatsAvailable: 10 })}
        onBook={vi.fn()}
      />,
    );
    const btn = screen.getByRole('button', { name: /started/i });
    expect(btn).toBeDisabled();
  });
});
