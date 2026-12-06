import { RotateCcw, RefreshCw, Landmark, Coffee, Eye } from 'lucide-react';
import type { StopCategory, WalkingPace } from '../types/tour';

const BUDGET_OPTIONS: Array<{ minutes: number; label: string }> = [
  { minutes: 90, label: '1.5h' },
  { minutes: 120, label: '2h' },
  { minutes: 180, label: '3h' },
  { minutes: 240, label: '4h' },
  { minutes: 300, label: '5h' },
];

const PACE_OPTIONS: Array<{ id: WalkingPace; label: string }> = [
  { id: 'relaxed', label: 'Relaxed' },
  { id: 'steady', label: 'Steady' },
  { id: 'brisk', label: 'Brisk' },
];

const CATEGORY_OPTIONS: Array<{
  id: StopCategory;
  label: string;
  icon: typeof Landmark;
  dotClass: string;
}> = [
  { id: 'landmark', label: 'Landmarks', icon: Landmark, dotClass: 'bg-terracotta' },
  { id: 'cafe', label: 'Cafes', icon: Coffee, dotClass: 'bg-ochre' },
  { id: 'viewpoint', label: 'Viewpoints', icon: Eye, dotClass: 'bg-slate-blue' },
];

interface TourControlsProps {
  budgetMinutes: number;
  onBudgetChange: (minutes: number) => void;
  pace: WalkingPace;
  onPaceChange: (pace: WalkingPace) => void;
  startTime: string;
  onStartTimeChange: (time: string) => void;
  enabledCategories: StopCategory[];
  onToggleCategory: (category: StopCategory) => void;
  returnToStart: boolean;
  onToggleReturnToStart: () => void;
  preferOpenNow: boolean;
  onTogglePreferOpenNow: () => void;
  onAutoSequence: () => void;
  isDiscovering: boolean;
}

export function TourControls({
  budgetMinutes,
  onBudgetChange,
  pace,
  onPaceChange,
  startTime,
  onStartTimeChange,
  enabledCategories,
  onToggleCategory,
  returnToStart,
  onToggleReturnToStart,
  preferOpenNow,
  onTogglePreferOpenNow,
  onAutoSequence,
  isDiscovering,
}: TourControlsProps) {
  return (
    <div className="pt-4 border-t border-rule space-y-4">
      {/* Row 1: Time budget, Pace, Start time */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
        <div className="md:col-span-5">
          <span className="block text-[11px] font-medium uppercase tracking-wider text-ink-soft mb-1.5">
            Time available
          </span>
          <div
            role="group"
            aria-label="Time available"
            className="inline-flex w-full rounded-lg border border-rule bg-paper p-0.5"
          >
            {BUDGET_OPTIONS.map((opt) => {
              const active = budgetMinutes === opt.minutes;
              return (
                <button
                  key={opt.minutes}
                  type="button"
                  onClick={() => onBudgetChange(opt.minutes)}
                  className={`flex-1 py-1.5 text-xs font-mono tabular-nums font-medium rounded-md transition-colors ${
                    active
                      ? 'bg-forest text-surface shadow-xs'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="md:col-span-4">
          <span className="block text-[11px] font-medium uppercase tracking-wider text-ink-soft mb-1.5">
            Walking pace
          </span>
          <div
            role="group"
            aria-label="Walking pace"
            className="inline-flex w-full rounded-lg border border-rule bg-paper p-0.5"
          >
            {PACE_OPTIONS.map((opt) => {
              const active = pace === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onPaceChange(opt.id)}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    active
                      ? 'bg-forest text-surface shadow-xs'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="md:col-span-3">
          <label
            htmlFor="walk-start-time"
            className="block text-[11px] font-medium uppercase tracking-wider text-ink-soft mb-1.5"
          >
            Start time
          </label>
          <input
            id="walk-start-time"
            type="time"
            value={startTime}
            onChange={(e) => onStartTimeChange(e.target.value)}
            className="w-full h-9 px-2.5 rounded-lg border border-rule bg-surface text-xs font-mono tabular-nums text-ink focus:border-forest focus:outline-none"
          />
        </div>
      </div>

      {/* Row 2: Categories + Route Options */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-2">
          {CATEGORY_OPTIONS.map((cat) => {
            const active = enabledCategories.includes(cat.id);
            const Icon = cat.icon;
            return (
              <button
                key={cat.id}
                type="button"
                aria-pressed={active}
                onClick={() => onToggleCategory(cat.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors ${
                  active
                    ? 'border-forest bg-surface-tint text-ink'
                    : 'border-rule bg-surface text-ink-soft hover:text-ink'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${cat.dotClass} ${active ? 'opacity-100' : 'opacity-35'}`} />
                <Icon className="w-3.5 h-3.5" />
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          <label className="inline-flex items-center gap-1.5 text-ink-muted hover:text-ink cursor-pointer select-none">
            <input
              type="checkbox"
              checked={returnToStart}
              onChange={onToggleReturnToStart}
              className="rounded border-rule-strong accent-forest"
            />
            <RotateCcw className="w-3.5 h-3.5 text-ink-soft" />
            <span>Loop to start</span>
          </label>

          <label className="inline-flex items-center gap-1.5 text-ink-muted hover:text-ink cursor-pointer select-none">
            <input
              type="checkbox"
              checked={preferOpenNow}
              onChange={onTogglePreferOpenNow}
              className="rounded border-rule-strong accent-forest"
            />
            <span>Open now</span>
          </label>

          <button
            type="button"
            onClick={onAutoSequence}
            disabled={isDiscovering}
            className="inline-flex items-center gap-1.5 text-forest font-medium hover:underline underline-offset-4 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isDiscovering ? 'animate-spin' : ''}`} />
            <span>Re-sequence</span>
          </button>
        </div>
      </div>
    </div>
  );
}
