import React, { useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  List,
  XCircle,
} from 'lucide-react';

interface AccessibleCalendarProps {
  selectedDate: string; // YYYY-MM-DD
  onSelectDate: (isoDate: string) => void;
  minDate?: string; // YYYY-MM-DD
  availableSlots: string[];
  selectedSlot: string;
  onSelectSlot: (slot: string) => void;
  loadingSlots?: boolean;
  doctorName?: string;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function formatReadableDate(iso: string): string {
  const d = parseIsoDate(iso);
  return d.toLocaleDateString('en-IN', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

// Accessible appointment date & slot selector supporting full arrow-key grid navigation,
// a keyboard-friendly List View alternative, and live screen-reader status announcements.
export default function AccessibleCalendar({
  selectedDate,
  onSelectDate,
  minDate = toIsoDate(new Date()),
  availableSlots,
  selectedSlot,
  onSelectSlot,
  loadingSlots = false,
  doctorName,
}: AccessibleCalendarProps) {
  const [viewMode, setViewMode] = useState<'calendar' | 'list'>('calendar');
  const initialDateObj = parseIsoDate(selectedDate || minDate);
  const [viewYear, setViewYear] = useState(initialDateObj.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDateObj.getMonth());
  const [statusMessage, setStatusMessage] = useState('');
  const gridRef = useRef<HTMLDivElement>(null);

  const weeks = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const startOffset = firstDay.getDay();
    const totalDays = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{ iso: string; day: number } | null> = [];

    for (let i = 0; i < startOffset; i++) cells.push(null);
    for (let day = 1; day <= totalDays; day++) {
      cells.push({
        iso: toIsoDate(new Date(viewYear, viewMonth, day)),
        day,
      });
    }
    while (cells.length % 7 !== 0) cells.push(null);

    const rows: Array<Array<{ iso: string; day: number } | null>> = [];
    for (let i = 0; i < cells.length; i += 7) {
      rows.push(cells.slice(i, i + 7));
    }
    return rows;
  }, [viewYear, viewMonth]);

  // Next 14 upcoming dates for List View
  const upcomingDates = useMemo(() => {
    const base = parseIsoDate(minDate);
    const list: Array<{ iso: string; label: string; isSunday: boolean }> = [];
    for (let i = 0; i < 14; i++) {
      const d = new Date(base);
      d.setDate(base.getDate() + i);
      list.push({
        iso: toIsoDate(d),
        label: formatReadableDate(toIsoDate(d)),
        isSunday: d.getDay() === 0,
      });
    }
    return list;
  }, [minDate]);

  const changeMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
    setStatusMessage(`Showing ${MONTH_NAMES[next.getMonth()]} ${next.getFullYear()}`);
  };

  const handleDateSelect = (iso: string) => {
    if (iso < minDate) return;
    onSelectDate(iso);
    setStatusMessage(`Selected ${formatReadableDate(iso)}`);
  };

  const focusDayCell = (targetIso: string) => {
    window.setTimeout(() => {
      const btn = gridRef.current?.querySelector<HTMLButtonElement>(
        `button[data-date="${targetIso}"]`
      );
      btn?.focus();
    }, 10);
  };

  const handleGridKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, currentIso: string) => {
    const curr = parseIsoDate(currentIso);
    let nextDate: Date | null = null;

    if (e.key === 'ArrowRight') {
      nextDate = new Date(curr);
      nextDate.setDate(curr.getDate() + 1);
    } else if (e.key === 'ArrowLeft') {
      nextDate = new Date(curr);
      nextDate.setDate(curr.getDate() - 1);
    } else if (e.key === 'ArrowDown') {
      nextDate = new Date(curr);
      nextDate.setDate(curr.getDate() + 7);
    } else if (e.key === 'ArrowUp') {
      nextDate = new Date(curr);
      nextDate.setDate(curr.getDate() - 7);
    } else if (e.key === 'Home') {
      nextDate = new Date(curr);
      nextDate.setDate(curr.getDate() - curr.getDay());
    } else if (e.key === 'End') {
      nextDate = new Date(curr);
      nextDate.setDate(curr.getDate() + (6 - curr.getDay()));
    } else if (e.key === 'PageUp') {
      e.preventDefault();
      changeMonth(-1);
      return;
    } else if (e.key === 'PageDown') {
      e.preventDefault();
      changeMonth(1);
      return;
    }

    if (nextDate) {
      e.preventDefault();
      const targetIso = toIsoDate(nextDate);
      if (nextDate.getMonth() !== viewMonth || nextDate.getFullYear() !== viewYear) {
        setViewYear(nextDate.getFullYear());
        setViewMonth(nextDate.getMonth());
      }
      focusDayCell(targetIso);
    }
  };

  return (
    <div className="space-y-4">
      {/* View Switcher + Selected Date Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-[#102D46]">
            Selected Date:{' '}
            <span className="text-[#1769AA] font-bold">
              {selectedDate ? formatReadableDate(selectedDate) : 'None selected'}
            </span>
          </p>
        </div>
        <div
          role="group"
          aria-label="Date selection view mode"
          className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1"
        >
          <button
            type="button"
            aria-pressed={viewMode === 'calendar'}
            onClick={() => setViewMode('calendar')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold min-h-[36px] transition-colors ${
              viewMode === 'calendar'
                ? 'bg-[#102D46] text-white'
                : 'text-[#172B3A] hover:bg-white'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
            Calendar Grid
          </button>
          <button
            type="button"
            aria-pressed={viewMode === 'list'}
            onClick={() => setViewMode('list')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold min-h-[36px] transition-colors ${
              viewMode === 'list'
                ? 'bg-[#102D46] text-white'
                : 'text-[#172B3A] hover:bg-white'
            }`}
          >
            <List className="w-3.5 h-3.5" aria-hidden="true" />
            List View
          </button>
        </div>
      </div>

      {/* Screen reader live region */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {statusMessage}
      </div>

      {viewMode === 'calendar' ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between mb-3">
            <button
              type="button"
              onClick={() => changeMonth(-1)}
              aria-label="Previous month"
              className="p-2 rounded-lg border border-slate-200 hover:bg-[#EAF4FA] text-[#102D46] min-h-[40px] min-w-[40px] flex items-center justify-center"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <h2 className="text-sm font-bold text-[#102D46]" aria-live="polite">
              {MONTH_NAMES[viewMonth]} {viewYear}
            </h2>
            <button
              type="button"
              onClick={() => changeMonth(1)}
              aria-label="Next month"
              className="p-2 rounded-lg border border-slate-200 hover:bg-[#EAF4FA] text-[#102D46] min-h-[40px] min-w-[40px] flex items-center justify-center"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div
            ref={gridRef}
            role="grid"
            aria-label={`Appointment calendar for ${MONTH_NAMES[viewMonth]} ${viewYear}`}
            className="space-y-1.5"
          >
            <div role="row" className="grid grid-cols-7 gap-1.5 text-center">
              {WEEKDAYS.map((day) => (
                <div
                  key={day}
                  role="columnheader"
                  className="text-[11px] font-bold uppercase text-slate-600 py-1.5"
                >
                  {day}
                </div>
              ))}
            </div>

            {weeks.map((week, wIdx) => (
              <div key={`week-${wIdx}`} role="row" className="grid grid-cols-7 gap-1.5 text-center">
                {week.map((cell, idx) => {
                  if (!cell) {
                    return <div key={`empty-${wIdx}-${idx}`} role="gridcell" aria-hidden="true" />;
                  }
                  const isPast = cell.iso < minDate;
                  const isSelected = cell.iso === selectedDate;
                  const isToday = cell.iso === toIsoDate(new Date());

                  return (
                    <div key={cell.iso} role="gridcell">
                      <button
                        type="button"
                        data-date={cell.iso}
                        disabled={isPast}
                        aria-label={`${formatReadableDate(cell.iso)}${isSelected ? ', selected' : ''}${isPast ? ', past date unavailable' : ''}`}
                        aria-pressed={isSelected}
                        onClick={() => handleDateSelect(cell.iso)}
                        onKeyDown={(e) => handleGridKeyDown(e, cell.iso)}
                        className={`w-full min-h-[40px] rounded-xl text-xs font-semibold flex flex-col items-center justify-center border transition-colors ${
                          isSelected
                            ? 'bg-[#102D46] text-white border-[#102D46] ring-2 ring-[#1769AA] ring-offset-1'
                            : isPast
                              ? 'bg-slate-50 text-slate-400 border-transparent cursor-not-allowed line-through'
                              : isToday
                                ? 'bg-[#EAF4FA] text-[#102D46] border-[#1769AA] hover:bg-[#1769AA] hover:text-white'
                                : 'bg-white text-[#172B3A] border-slate-200 hover:bg-[#EAF4FA] hover:border-[#1769AA]'
                        }`}
                      >
                        <span>{cell.day}</span>
                        {isSelected && (
                          <Check className="w-3 h-3 text-sky-300" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
          <p className="mt-2.5 text-[11px] text-slate-600">
            Keyboard tip: Use arrow keys to move across dates, Page Up/Down to switch months, and Enter or Space to select.
          </p>
        </div>
      ) : (
        <div
          className="rounded-2xl border border-slate-200 bg-white p-3 max-h-64 overflow-y-auto space-y-1.5"
          role="list"
          aria-label="Upcoming appointment dates list"
        >
          {upcomingDates.map((d) => {
            const isSelected = d.iso === selectedDate;
            return (
              <button
                key={d.iso}
                type="button"
                role="listitem"
                aria-pressed={isSelected}
                onClick={() => handleDateSelect(d.iso)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-left text-xs font-semibold min-h-[44px] transition-colors ${
                  isSelected
                    ? 'bg-[#102D46] text-white border-[#102D46]'
                    : 'bg-slate-50 text-[#172B3A] border-slate-200 hover:bg-[#EAF4FA]'
                }`}
              >
                <span>{d.label}</span>
                <span className="inline-flex items-center gap-1 text-[11px]">
                  {isSelected && <Check className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />}
                  {isSelected ? 'Selected' : d.isSunday ? 'Limited / Check' : 'Select'}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Time Slots Section */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-bold text-[#102D46]">
            Available Time Slots (IST){doctorName ? ` — ${doctorName}` : ''}
          </span>
          <span className="text-[11px] text-slate-600" aria-live="polite">
            {loadingSlots
              ? 'Loading slots...'
              : `${availableSlots.length} slot${availableSlots.length === 1 ? '' : 's'} available`}
          </span>
        </div>

        {loadingSlots ? (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
            Checking real-time availability...
          </div>
        ) : availableSlots.length === 0 ? (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
            <XCircle className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
            <span>No slots available on {formatReadableDate(selectedDate)}. Please choose another date.</span>
          </div>
        ) : (
          <div
            role="group"
            aria-label="Available appointment time slots"
            className="flex flex-wrap gap-2"
          >
            {availableSlots.map((slot) => {
              const isSelected = selectedSlot === slot;
              return (
                <button
                  key={slot}
                  type="button"
                  aria-pressed={isSelected}
                  aria-label={`Time slot ${slot} IST${isSelected ? ', selected' : ', available'}`}
                  onClick={() => {
                    onSelectSlot(slot);
                    setStatusMessage(`Selected time slot ${slot} IST`);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold border min-h-[44px] transition-colors ${
                    isSelected
                      ? 'bg-[#102D46] text-white border-[#102D46] ring-2 ring-[#1769AA] ring-offset-1'
                      : 'bg-slate-50 text-[#172B3A] border-slate-200 hover:bg-[#EAF4FA] hover:border-[#1769AA]'
                  }`}
                >
                  {isSelected ? (
                    <Check className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />
                  ) : (
                    <Clock className="w-3.5 h-3.5 text-[#1769AA]" aria-hidden="true" />
                  )}
                  <span>{slot}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
