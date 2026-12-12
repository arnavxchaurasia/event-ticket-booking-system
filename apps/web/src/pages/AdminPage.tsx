import { useEffect, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Pencil, Plus, Save, Trash2, X } from 'lucide-react';
import { ApiError, apiRequest } from '../lib/api.ts';
import { formatCents, formatDateTime } from '../lib/format.ts';
import { animateStagger } from '../lib/motion.ts';
import { DateTimePicker } from '../components/DateTimePicker.tsx';
import {
  EVENT_CATEGORIES,
  type EventCategory,
  type EventDto,
  type EventPageDto,
} from '../types/api.ts';

const createEventSchema = z.object({
  eventCode: z.string().min(1, 'Event code is required'),
  name: z.string().min(1, 'Name is required'),
  venue: z.string().min(1, 'Venue is required'),
  category: z.enum(['concert', 'conference', 'sports', 'theatre', 'other']),
  startsAt: z.string().min(1, 'Start date/time is required'),
  priceDollars: z.coerce.number().min(0, 'Price must be 0 or higher'),
  seatsTotal: z.coerce.number().int().min(1, 'At least 1 seat required'),
});

type CreateEventForm = z.infer<typeof createEventSchema>;

export function AdminPage() {
  const queryClient = useQueryClient();
  const [banner, setBanner] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [seatInputs, setSeatInputs] = useState<Record<string, string>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<{
    name: string;
    venue: string;
    category: EventCategory;
    priceDollars: string;
    startsAt: string;
  }>({ name: '', venue: '', category: 'concert', priceDollars: '', startsAt: '' });

  function startEditing(evt: EventDto) {
    setEditingId(evt.id);
    setEditForm({
      name: evt.name,
      venue: evt.venue,
      category: evt.category,
      priceDollars: (evt.priceCents / 100).toFixed(2),
      startsAt: evt.startsAt.slice(0, 16),
    });
  }

  const eventsQuery = useQuery({
    queryKey: ['events', 'admin'],
    queryFn: () => apiRequest<EventPageDto>('/events?limit=100'),
  });

  const {
    control,
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CreateEventForm>({
    resolver: zodResolver(createEventSchema),
    defaultValues: { category: 'concert', startsAt: '', seatsTotal: 100, priceDollars: 25 },
  });
  const listRef = useRef<HTMLDivElement | null>(null);

  const createMutation = useMutation({
    mutationFn: (form: CreateEventForm) =>
      apiRequest<EventDto>('/events', {
        method: 'POST',
        body: JSON.stringify({
          eventCode: form.eventCode.trim(),
          name: form.name.trim(),
          venue: form.venue.trim(),
          category: form.category as EventCategory,
          startsAt: new Date(form.startsAt).toISOString(),
          priceCents: Math.round(form.priceDollars * 100),
          seatsTotal: form.seatsTotal,
        }),
      }),
    onSuccess: (created) => {
      setBanner({ type: 'ok', text: `Created "${created.name}" (${created.eventCode}).` });
      reset();
      void queryClient.invalidateQueries({ queryKey: ['events'] });
    },
    onError: (err) => {
      setBanner({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Failed to create event.',
      });
    },
  });

  const addSeatsMutation = useMutation({
    mutationFn: ({ id, count }: { id: string; count: number }) =>
      apiRequest<EventDto>(`/events/${id}/add-seats`, {
        method: 'POST',
        body: JSON.stringify({ seats: count }),
      }),
    onSuccess: (updated) => {
      setBanner({
        type: 'ok',
        text: `Updated "${updated.name}": ${updated.seatsAvailable} / ${updated.seatsTotal} seats.`,
      });
      void queryClient.invalidateQueries({ queryKey: ['events'] });
    },
    onError: (err) => {
      setBanner({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Failed to add seats.',
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest<void>(`/events/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setBanner({ type: 'ok', text: 'Event deleted.' });
      void queryClient.invalidateQueries({ queryKey: ['events'] });
    },
    onError: (err) => {
      setBanner({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Failed to delete event.',
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id }: { id: string }) =>
      apiRequest<EventDto>(`/events/${id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: editForm.name.trim(),
          venue: editForm.venue.trim(),
          category: editForm.category,
          startsAt: new Date(editForm.startsAt).toISOString(),
          priceCents: Math.round(Number(editForm.priceDollars) * 100),
        }),
      }),
    onSuccess: (updated) => {
      setBanner({ type: 'ok', text: `Updated "${updated.name}".` });
      setEditingId(null);
      void queryClient.invalidateQueries({ queryKey: ['events'] });
    },
    onError: (err) => {
      setBanner({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Failed to update event.',
      });
    },
  });

  const events = eventsQuery.data?.data ?? [];

  useEffect(() => {
    if (events.length === 0) return;
    return animateStagger(listRef.current);
  }, [events.length]);

  return (
    <div className="space-y-10">
      <div className="border-b border-line pb-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-accent mb-2">
          Promoter Console
        </p>
        <h1 className="font-display text-4xl font-bold tracking-tight leading-[0.95]">
          Manage Events
        </h1>
        <p className="text-text-dim mt-2 text-sm">
          Publish new shows, add capacity, or remove unbooked listings.
        </p>
      </div>

      {banner && (
        <div
          role="alert"
          className={`flex items-start gap-2.5 p-4 rounded-input border text-sm ${
            banner.type === 'ok'
              ? 'bg-go/10 border-go/40 text-go'
              : 'bg-stop/10 border-stop/40 text-stop'
          }`}
        >
          {banner.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          )}
          <span>{banner.text}</span>
        </div>
      )}

      {/* Create Event Form */}
      <section className="ticket p-6 sm:p-8 space-y-5">
        <h2 className="font-display text-2xl font-bold">Publish new event</h2>

        <form
          onSubmit={handleSubmit((data) => createMutation.mutate(data))}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
          noValidate
        >
          <div>
            <label htmlFor="admin-code" className="block text-xs font-medium text-text-dim mb-1.5">
              Event Code
            </label>
            <input
              id="admin-code"
              type="text"
              {...register('eventCode')}
              placeholder="ROCK-2027"
              className="w-full px-3 py-2 rounded-input bg-surface-2 border border-line text-sm text-text"
            />
            {errors.eventCode && (
              <p className="text-stop text-xs mt-1">{errors.eventCode.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="admin-name" className="block text-xs font-medium text-text-dim mb-1.5">
              Event Name
            </label>
            <input
              id="admin-name"
              type="text"
              {...register('name')}
              placeholder="Midnight Encore"
              className="w-full px-3 py-2 rounded-input bg-surface-2 border border-line text-sm text-text"
            />
            {errors.name && (
              <p className="text-stop text-xs mt-1">{errors.name.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="admin-venue" className="block text-xs font-medium text-text-dim mb-1.5">
              Venue
            </label>
            <input
              id="admin-venue"
              type="text"
              {...register('venue')}
              placeholder="Grand Hall"
              className="w-full px-3 py-2 rounded-input bg-surface-2 border border-line text-sm text-text"
            />
            {errors.venue && (
              <p className="text-stop text-xs mt-1">{errors.venue.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="admin-category" className="block text-xs font-medium text-text-dim mb-1.5">
              Category
            </label>
            <select
              id="admin-category"
              {...register('category')}
              className="w-full px-3 py-2 rounded-input bg-surface-2 border border-line text-sm text-text"
            >
              {EVENT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="admin-starts" className="block text-xs font-medium text-text-dim mb-1.5">
              Starts At (local)
            </label>
            <Controller
              name="startsAt"
              control={control}
              render={({ field }) => (
                <DateTimePicker
                  id="admin-starts"
                  value={field.value}
                  onChange={field.onChange}
                />
              )}
            />
            {errors.startsAt && (
              <p className="text-stop text-xs mt-1">{errors.startsAt.message}</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="admin-price" className="block text-xs font-medium text-text-dim mb-1.5">
                Price ($)
              </label>
              <input
                id="admin-price"
                type="number"
                step="0.01"
                min={0}
                {...register('priceDollars')}
                className="w-full px-3 py-2 rounded-input bg-surface-2 border border-line text-sm text-text"
              />
            </div>

            <div>
              <label htmlFor="admin-seats" className="block text-xs font-medium text-text-dim mb-1.5">
                Total Seats
              </label>
              <input
                id="admin-seats"
                type="number"
                min={1}
                {...register('seatsTotal')}
                className="w-full px-3 py-2 rounded-input bg-surface-2 border border-line text-sm text-text"
              />
            </div>
          </div>

          <div className="sm:col-span-2 lg:col-span-3 pt-2">
            <button
              type="submit"
              disabled={isSubmitting || createMutation.isPending}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-input bg-accent text-accent-ink font-semibold text-sm hover:brightness-110 transition disabled:opacity-40"
            >
              <Plus className="w-4 h-4" />
              <span>{createMutation.isPending ? 'Publishing…' : 'Publish event'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Existing Events List */}
      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold">Upcoming catalog</h2>

        {eventsQuery.isLoading && (
          <div className="p-6 rounded-card bg-surface border border-line animate-pulse h-24" />
        )}

        {!eventsQuery.isLoading && events.length === 0 && (
          <p className="text-sm text-text-dim">No upcoming events in catalog.</p>
        )}

        <div ref={listRef} className="space-y-3">
          {events.map((evt) => (
            <div
              key={evt.id}
              data-anim="card"
              className="rounded-card bg-surface border border-line"
            >
              <div className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-mono text-text-dim">{evt.eventCode}</p>
                  <h3 className="font-display text-lg font-bold text-text">{evt.name}</h3>
                  <p className="text-xs text-text-dim">
                    {evt.venue} · {formatDateTime(evt.startsAt)} ·{' '}
                    {formatCents(evt.priceCents)} · {evt.seatsAvailable}/
                    {evt.seatsTotal} seats
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    aria-label={`Add seats for ${evt.name}`}
                    placeholder="+Seats"
                    value={seatInputs[evt.id] ?? ''}
                    onChange={(e) =>
                      setSeatInputs((s) => ({ ...s, [evt.id]: e.target.value }))
                    }
                    className="w-24 px-3 py-1.5 rounded-input bg-surface-2 border border-line text-sm text-text"
                  />
                  <button
                    type="button"
                    disabled={addSeatsMutation.isPending}
                    onClick={() => {
                      const count = Number(seatInputs[evt.id] ?? 0);
                      if (Number.isInteger(count) && count >= 1) {
                        addSeatsMutation.mutate({ id: evt.id, count });
                      }
                    }}
                    className="min-h-[40px] px-3 py-1.5 rounded-input border border-line bg-surface-2 hover:border-text-dim text-xs font-semibold transition active:scale-[0.98] motion-reduce:active:scale-100 disabled:opacity-40"
                  >
                    Add seats
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      editingId === evt.id ? setEditingId(null) : startEditing(evt)
                    }
                    aria-label={`Edit ${evt.name}`}
                    className="min-h-[40px] inline-flex items-center gap-1 px-3 py-1.5 rounded-input border border-line bg-surface-2 hover:border-text-dim text-xs font-semibold transition active:scale-[0.98] motion-reduce:active:scale-100"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    disabled={deleteMutation.isPending}
                    onClick={() => deleteMutation.mutate(evt.id)}
                    aria-label={`Delete ${evt.name}`}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-input border border-stop/40 bg-stop/10 text-stop text-xs font-semibold hover:bg-stop/20"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>

              {editingId === evt.id && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    updateMutation.mutate({ id: evt.id });
                  }}
                  aria-label={`Edit event ${evt.name}`}
                  className="border-t border-line p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
                >
                  <div>
                    <label htmlFor={`edit-name-${evt.id}`} className="block text-xs font-medium text-text-dim mb-1.5">
                      Event Name
                    </label>
                    <input
                      id={`edit-name-${evt.id}`}
                      type="text"
                      value={editForm.name}
                      onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
                      className="w-full px-3 py-2 rounded-input bg-surface-2 border border-line text-sm text-text"
                    />
                  </div>
                  <div>
                    <label htmlFor={`edit-venue-${evt.id}`} className="block text-xs font-medium text-text-dim mb-1.5">
                      Venue
                    </label>
                    <input
                      id={`edit-venue-${evt.id}`}
                      type="text"
                      value={editForm.venue}
                      onChange={(e) => setEditForm((f) => ({ ...f, venue: e.target.value }))}
                      className="w-full px-3 py-2 rounded-input bg-surface-2 border border-line text-sm text-text"
                    />
                  </div>
                  <div>
                    <label htmlFor={`edit-category-${evt.id}`} className="block text-xs font-medium text-text-dim mb-1.5">
                      Category
                    </label>
                    <select
                      id={`edit-category-${evt.id}`}
                      value={editForm.category}
                      onChange={(e) =>
                        setEditForm((f) => ({ ...f, category: e.target.value as EventCategory }))
                      }
                      className="w-full px-3 py-2 rounded-input bg-surface-2 border border-line text-sm text-text"
                    >
                      {EVENT_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor={`edit-starts-${evt.id}`} className="block text-xs font-medium text-text-dim mb-1.5">
                      Starts At (local)
                    </label>
                    <DateTimePicker
                      id={`edit-starts-${evt.id}`}
                      value={editForm.startsAt}
                      onChange={(nextVal) => setEditForm((f) => ({ ...f, startsAt: nextVal }))}
                    />
                  </div>
                  <div>
                    <label htmlFor={`edit-price-${evt.id}`} className="block text-xs font-medium text-text-dim mb-1.5">
                      Price ($)
                    </label>
                    <input
                      id={`edit-price-${evt.id}`}
                      type="number"
                      step="0.01"
                      min={0}
                      value={editForm.priceDollars}
                      onChange={(e) => setEditForm((f) => ({ ...f, priceDollars: e.target.value }))}
                      className="w-full px-3 py-2 rounded-input bg-surface-2 border border-line text-sm text-text"
                    />
                  </div>
                  <div className="flex items-end gap-2">
                    <button
                      type="submit"
                      disabled={updateMutation.isPending}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-input bg-accent text-accent-ink font-semibold text-sm hover:brightness-110 transition disabled:opacity-40"
                    >
                      <Save className="w-4 h-4" />
                      <span>{updateMutation.isPending ? 'Saving…' : 'Save changes'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-input border border-line bg-surface-2 text-text-dim hover:text-text text-sm"
                    >
                      <X className="w-4 h-4" />
                      <span>Cancel</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
