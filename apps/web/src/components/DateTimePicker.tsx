import { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, Clock } from 'lucide-react';
import { animatePopover } from '../lib/motion.ts';

interface DateTimePickerProps {
  id: string;
  value: string;
  onChange: (nextValue: string) => void;
  placeholder?: string;
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const;
const TIME_PRESETS = ['18:00', '19:00', '19:30', '20:00', '21:00'] as const;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function parseLocalDateTime(val: string): {
  year: number;
  month: number;
  day: number;
  hour: string;
  minute: string;
} {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(val.trim());
  if (match) {
    return {
      year: Number(match[1]),
      month: Number(match[2]) - 1,
      day: Number(match[3]),
      hour: match[4]!,
      minute: match[5]!,
    };
  }
  const now = new Date();
  return {
    year: now.getFullYear(),
    month: now.getMonth(),
    day: now.getDate(),
    hour: '19',
    minute: '00',
  };
}

function formatLocalDateTime(
  year: number,
  month: number,
  day: number,
  hour: string,
  minute: string,
): string {
  return `${year}-${pad2(month + 1)}-${pad2(day)}T${hour}:${minute}`;
}

export function DateTimePicker({
  id,
  value,
  onChange,
  placeholder = 'YYYY-MM-DDTHH:mm',
}: DateTimePickerProps) {
  const parsed = useMemo(() => parseLocalDateTime(value), [value]);
  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(parsed.year);
  const [viewMonth, setViewMonth] = useState(parsed.month);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  function handleToggleOpen() {
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        setViewYear(parsed.year);
        setViewMonth(parsed.month);
      }
      return next;
    });
  }

  useEffect(() => {
    if (!open) return;
    const cleanupAnim = animatePopover(popoverRef.current);

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
      }
    }

    function onMouseDown(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onMouseDown);
    return () => {
      cleanupAnim();
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onMouseDown);
    };
  }, [open]);

  const monthLabel = new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
  }).format(new Date(viewYear, viewMonth, 1));

  const firstDayOffset = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);

  function prevMonth() {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function nextMonth() {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  function selectDay(day: number) {
    onChange(
      formatLocalDateTime(viewYear, viewMonth, day, parsed.hour, parsed.minute),
    );
  }

  function selectTime(hhmm: string) {
    const [h, m] = hhmm.split(':');
    if (!h || !m) return;
    onChange(
      formatLocalDateTime(parsed.year, parsed.month, parsed.day, h, m),
    );
  }

  const hasValidValue = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value.trim());

  return (
    <div ref={containerRef} className="relative">
      <div className="flex items-center rounded-input bg-surface-2 border border-line focus-within:border-accent transition-colors">
        <input
          id={id}
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full px-3 py-2 bg-transparent text-sm text-text font-mono focus:outline-none"
        />
        <button
          type="button"
          aria-label="Open calendar picker"
          aria-expanded={open}
          onClick={handleToggleOpen}
          className="px-2.5 py-2 text-text-dim hover:text-accent transition-colors shrink-0"
        >
          <Calendar className="w-4 h-4" />
        </button>
      </div>

      {open && (
        <div
          ref={popoverRef}
          role="dialog"
          aria-label="Choose date and time"
          className="absolute left-0 top-full mt-2 z-40 w-72 rounded-card bg-surface border border-line shadow-2xl p-4 space-y-3"
        >
          {/* Month navigation */}
          <div className="flex items-center justify-between">
            <button
              type="button"
              aria-label="Previous month"
              onClick={prevMonth}
              className="p-1.5 rounded-input border border-line bg-surface-2 text-text-dim hover:text-text transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-display text-sm font-bold text-text">
              {monthLabel}
            </span>
            <button
              type="button"
              aria-label="Next month"
              onClick={nextMonth}
              className="p-1.5 rounded-input border border-line bg-surface-2 text-text-dim hover:text-text transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Weekday headers */}
          <div className="grid grid-cols-7 gap-1 text-center">
            {WEEKDAYS.map((wd) => (
              <span
                key={wd}
                className="text-[11px] font-semibold uppercase tracking-wider text-text-dim py-1"
              >
                {wd}
              </span>
            ))}

            {Array.from({ length: firstDayOffset }).map((_, i) => (
              <span key={`empty-${i}`} />
            ))}

            {days.map((day) => {
              const isSelected =
                hasValidValue &&
                parsed.year === viewYear &&
                parsed.month === viewMonth &&
                parsed.day === day;
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => selectDay(day)}
                  className={`h-8 w-full rounded-input text-xs font-medium transition-colors ${
                    isSelected
                      ? 'bg-accent text-accent-ink font-bold'
                      : 'text-text hover:bg-surface-2'
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>

          {/* Quick time presets + custom time */}
          <div className="pt-2 border-t border-dashed border-line space-y-2">
            <div className="flex items-center justify-between text-xs text-text-dim">
              <span className="inline-flex items-center gap-1 font-medium">
                <Clock className="w-3.5 h-3.5 text-accent" />
                Time
              </span>
              <span className="font-mono text-text">
                {parsed.hour}:{parsed.minute}
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {TIME_PRESETS.map((preset) => {
                const active = `${parsed.hour}:${parsed.minute}` === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => selectTime(preset)}
                    className={`px-2 py-1 rounded-input text-xs font-mono border transition-colors ${
                      active
                        ? 'bg-accent text-accent-ink border-accent font-semibold'
                        : 'bg-surface-2 text-text-dim border-line hover:text-text'
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-end pt-1">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="px-3 py-1.5 rounded-input bg-accent text-accent-ink text-xs font-semibold hover:brightness-110 transition"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
