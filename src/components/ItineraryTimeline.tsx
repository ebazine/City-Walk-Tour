import { useState } from 'react';
import {
  ArrowUp,
  ArrowDown,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Footprints,
  Minus,
  Plus,
  Route,
  Trash2,
} from 'lucide-react';
import type { StopCategory, TourSchedule } from '../types/tour';
import { formatDistance, formatDuration } from '../utils/tourSequencer';

const CATEGORY_META: Record<
  StopCategory,
  { label: string; badgeBg: string }
> = {
  landmark: { label: 'Landmark', badgeBg: 'bg-terracotta text-white' },
  cafe: { label: 'Cafe', badgeBg: 'bg-ochre text-white' },
  viewpoint: { label: 'Viewpoint', badgeBg: 'bg-slate-blue text-white' },
};

interface ItineraryTimelineProps {
  anchorName: string;
  startTime: string;
  budgetMinutes: number;
  returnToStart: boolean;
  schedule: TourSchedule;
  selectedStopId: string | null;
  walkMode: boolean;
  isDiscovering: boolean;
  isComputingRoute: boolean;
  discoveryError: string | null;
  routeError: string | null;
  onSelectStop: (placeId: string) => void;
  onMoveStop: (fromIndex: number, toIndex: number) => void;
  onAdjustDwell: (index: number, delta: number) => void;
  onRemoveStop: (index: number) => void;
  onToggleCompleted: (index: number) => void;
  onOptimizeOrder: () => void;
  onSaveWalk: () => void;
  onRetryDiscovery: () => void;
  justSaved: boolean;
}

export function ItineraryTimeline({
  anchorName,
  startTime,
  budgetMinutes,
  returnToStart,
  schedule,
  selectedStopId,
  walkMode,
  isDiscovering,
  isComputingRoute,
  discoveryError,
  routeError,
  onSelectStop,
  onMoveStop,
  onAdjustDwell,
  onRemoveStop,
  onToggleCompleted,
  onOptimizeOrder,
  onSaveWalk,
  onRetryDiscovery,
  justSaved,
}: ItineraryTimelineProps) {
  const [expandedStepsId, setExpandedStepsId] = useState<string | null>(null);

  const budgetRatio = Math.min(
    100,
    Math.round((schedule.totalElapsedMin / Math.max(1, budgetMinutes)) * 100)
  );
  const completedCount = schedule.stops.filter((s) => s.completed).length;

  return (
    <section aria-label="Sequenced walking itinerary" className="bg-surface border border-rule rounded-xl overflow-hidden">
      {/* KPI Summary Header */}
      <div className="px-5 py-4 border-b border-rule bg-paper/55">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-ink">
              Half-Day Walking Sequence
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              {schedule.stops.length > 0 ? (
                <>
                  <span className="font-mono tabular-nums font-medium text-ink">
                    {formatDuration(schedule.totalElapsedMin)}
                  </span>{' '}
                  of{' '}
                  <span className="font-mono tabular-nums">
                    {formatDuration(budgetMinutes)}
                  </span>{' '}
                  · {formatDistance(schedule.totalWalkMeters)} walking · ends{' '}
                  <span className="font-mono tabular-nums font-medium text-ink">
                    {schedule.finishClock}
                  </span>
                </>
              ) : (
                'Select a neighborhood and time window to sequence nearby stops.'
              )}
            </p>
          </div>

          <div className="flex items-center gap-3 text-xs">
            {schedule.stops.length >= 3 && (
              <button
                type="button"
                onClick={onOptimizeOrder}
                className="inline-flex items-center gap-1 text-ink-muted hover:text-ink font-medium"
                title="Shorten walking distance between your current stops"
              >
                <Route className="w-3.5 h-3.5" />
                <span>Optimize path</span>
              </button>
            )}
            {schedule.stops.length > 0 && (
              <button
                type="button"
                onClick={onSaveWalk}
                className="inline-flex items-center gap-1 text-forest hover:underline underline-offset-4 font-medium"
              >
                {justSaved ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Saved</span>
                  </>
                ) : (
                  <>
                    <Bookmark className="w-3.5 h-3.5" />
                    <span>Save walk</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Time-budget progress bar */}
        {schedule.stops.length > 0 && (
          <div className="mt-3">
            <div className="h-1.5 w-full rounded-full bg-rule/80 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  schedule.overBudgetMin > 0 ? 'bg-terracotta' : 'bg-forest'
                }`}
                style={{ width: `${budgetRatio}%` }}
              />
            </div>
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-soft font-mono tabular-nums">
              <span>
                {schedule.stops.length} stops · {formatDuration(schedule.totalWalkMin)} walk ·{' '}
                {formatDuration(schedule.totalDwellMin)} at stops
                {walkMode ? ` · ${completedCount}/${schedule.stops.length} visited` : ''}
              </span>
              <span
                className={
                  schedule.overBudgetMin > 0 ? 'text-terracotta font-medium' : 'text-ink-muted'
                }
              >
                {schedule.overBudgetMin > 0
                  ? `${formatDuration(schedule.overBudgetMin)} over budget`
                  : `${formatDuration(schedule.remainingBudgetMin)} buffer left`}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Errors */}
      {discoveryError && (
        <div role="alert" className="px-5 py-3 bg-terracotta-soft/60 border-b border-rule text-xs text-terracotta flex items-center justify-between gap-3">
          <span>{discoveryError}</span>
          <button
            type="button"
            onClick={onRetryDiscovery}
            className="underline font-medium shrink-0"
          >
            Try again
          </button>
        </div>
      )}

      {routeError && !discoveryError && (
        <div className="px-5 py-2.5 bg-ochre-soft/60 border-b border-rule text-xs text-ink-muted">
          Live street routing unavailable right now — showing estimated walking legs.
        </div>
      )}

      {/* Loading skeleton */}
      {isDiscovering && schedule.stops.length === 0 && (
        <div className="p-5 space-y-4">
          {[1, 2, 3].map((n) => (
            <div key={n} className="animate-pulse flex gap-3.5">
              <div className="w-7 h-7 rounded-full bg-rule shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-4 bg-rule rounded w-1/2" />
                <div className="h-3 bg-rule/70 rounded w-3/4" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Empty state */}
      {!isDiscovering && schedule.stops.length === 0 && !discoveryError && (
        <div className="px-5 py-10 text-center">
          <p className="font-display text-base font-medium text-ink">
            No stops match your current filters
          </p>
          <p className="text-xs text-ink-muted mt-1 max-w-sm mx-auto">
            Enable at least one category, widen your time window, or turn off “Open now” to include nearby landmarks and viewpoints.
          </p>
        </div>
      )}

      {/* Sequenced Stops List */}
      {schedule.stops.length > 0 && (
        <div className="divide-y divide-rule">
          {/* Departure row */}
          <div className="px-5 py-3 bg-surface flex items-center justify-between text-xs text-ink-muted">
            <div className="flex items-center gap-3">
              <span className="w-6 h-6 rounded-full border-2 border-forest bg-surface flex items-center justify-center font-mono text-[10px] font-semibold text-forest shrink-0">
                S
              </span>
              <div>
                <span className="font-mono tabular-nums font-medium text-ink mr-2">
                  {startTime}
                </span>
                <span>Depart from {anchorName}</span>
              </div>
            </div>
            {isComputingRoute && (
              <span className="text-[11px] text-ink-soft font-mono">
                Updating route…
              </span>
            )}
          </div>

          {schedule.stops.map((stop, index) => {
            const meta = CATEGORY_META[stop.place.category];
            const isSelected = selectedStopId === stop.place.id;
            const stepsExpanded = expandedStepsId === stop.place.id;

            return (
              <div
                key={stop.place.id}
                className={`px-5 py-4 transition-colors ${
                  isSelected ? 'bg-surface-tint/80' : 'bg-surface hover:bg-paper/60'
                } ${stop.completed ? 'opacity-65' : ''}`}
              >
                {/* Walking leg connector */}
                <div className="flex items-center justify-between gap-2 mb-2.5 pl-9 text-xs text-ink-soft">
                  <div className="flex items-center gap-1.5 font-mono tabular-nums">
                    <Footprints className="w-3.5 h-3.5 text-forest" />
                    <span>
                      {stop.legFromPrevMin} min walk · {formatDistance(stop.legFromPrevMeters)}
                    </span>
                    {!stop.isLiveLeg && (
                      <span className="text-ink-soft/80">· est.</span>
                    )}
                  </div>
                  {stop.stepsFromPrev.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedStepsId(stepsExpanded ? null : stop.place.id)
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-muted hover:text-ink"
                    >
                      <span>Directions</span>
                      {stepsExpanded ? (
                        <ChevronUp className="w-3 h-3" />
                      ) : (
                        <ChevronDown className="w-3 h-3" />
                      )}
                    </button>
                  )}
                </div>

                {/* Expandable walking step instructions */}
                {stepsExpanded && stop.stepsFromPrev.length > 0 && (
                  <ol className="ml-9 mb-3 pl-4 border-l border-rule space-y-1.5 text-xs text-ink-muted list-decimal">
                    {stop.stepsFromPrev.map((st, sIdx) => (
                      <li key={sIdx} className="leading-snug">
                        <span>{st.instruction}</span>
                        {st.distanceMeters > 0 && (
                          <span className="font-mono text-[11px] text-ink-soft ml-1.5">
                            ({formatDistance(st.distanceMeters)})
                          </span>
                        )}
                      </li>
                    ))}
                  </ol>
                )}

                {/* Main Stop Row */}
                <div className="flex items-start gap-3">
                  {/* Numbered marker */}
                  <button
                    type="button"
                    onClick={() => onSelectStop(stop.place.id)}
                    aria-label={`Highlight stop ${index + 1}: ${stop.place.name}`}
                    className={`w-6 h-6 rounded-full flex items-center justify-center font-mono text-xs font-semibold shrink-0 mt-0.5 ${meta.badgeBg}`}
                  >
                    {index + 1}
                  </button>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectStop(stop.place.id)}
                        className="text-left group"
                      >
                        <h3
                          className={`font-sans text-[15px] font-semibold text-ink group-hover:text-forest leading-snug ${
                            stop.completed ? 'line-through' : ''
                          }`}
                        >
                          {stop.place.name}
                        </h3>
                      </button>

                      <span className="font-mono text-xs tabular-nums text-ink font-medium shrink-0">
                        {stop.arrivalClock}–{stop.departureClock}
                      </span>
                    </div>

                    {/* Unboxed editorial metadata line (zero pills) */}
                    <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                      <span>{stop.place.primaryTypeLabel || meta.label}</span>
                      {stop.place.rating !== null && (
                        <>
                          {' · '}
                          <span className="font-mono tabular-nums text-ink">
                            ★ {stop.place.rating.toFixed(1)}
                          </span>
                          {stop.place.userRatingCount
                            ? ` (${stop.place.userRatingCount.toLocaleString()})`
                            : ''}
                        </>
                      )}
                      {stop.place.openNow === true && (
                        <>
                          {' · '}
                          <span className="text-forest font-medium">Open now</span>
                        </>
                      )}
                      {stop.place.openNow === false && (
                        <>
                          {' · '}
                          <span className="text-terracotta font-medium">Closed now</span>
                        </>
                      )}
                    </p>

                    {stop.place.address && (
                      <p className="text-xs text-ink-soft mt-0.5 truncate">
                        {stop.place.address}
                      </p>
                    )}

                    {/* Action row */}
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-3">
                        {/* Dwell adjustment */}
                        <div className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
                          <Clock className="w-3.5 h-3.5 text-ink-soft" />
                          <button
                            type="button"
                            onClick={() => onAdjustDwell(index, -5)}
                            aria-label={`Decrease dwell time at ${stop.place.name}`}
                            className="w-5 h-5 rounded border border-rule bg-surface hover:bg-surface-tint flex items-center justify-center text-ink"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="font-mono tabular-nums text-ink font-medium min-w-[40px] text-center">
                            {stop.dwellMin}m
                          </span>
                          <button
                            type="button"
                            onClick={() => onAdjustDwell(index, 5)}
                            aria-label={`Increase dwell time at ${stop.place.name}`}
                            className="w-5 h-5 rounded border border-rule bg-surface hover:bg-surface-tint flex items-center justify-center text-ink"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>

                        <a
                          href={stop.place.googleMapsURI}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-ink-muted hover:text-forest hover:underline underline-offset-2"
                        >
                          <span>Maps</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>

                      <div className="flex items-center gap-1">
                        {walkMode && (
                          <button
                            type="button"
                            onClick={() => onToggleCompleted(index)}
                            className={`px-2 py-1 rounded text-xs font-medium border transition-colors mr-1 ${
                              stop.completed
                                ? 'border-forest bg-forest text-surface'
                                : 'border-rule bg-surface text-ink hover:bg-surface-tint'
                            }`}
                          >
                            {stop.completed ? 'Visited' : 'Check off'}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() => onMoveStop(index, index - 1)}
                          aria-label={`Move ${stop.place.name} earlier`}
                          className="p-1.5 rounded text-ink-soft hover:text-ink hover:bg-surface-tint disabled:opacity-30"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={index === schedule.stops.length - 1}
                          onClick={() => onMoveStop(index, index + 1)}
                          aria-label={`Move ${stop.place.name} later`}
                          className="p-1.5 rounded text-ink-soft hover:text-ink hover:bg-surface-tint disabled:opacity-30"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveStop(index)}
                          aria-label={`Remove ${stop.place.name} from walk`}
                          className="p-1.5 rounded text-ink-soft hover:text-terracotta hover:bg-terracotta-soft/60"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}

          {/* Return leg row */}
          {returnToStart && (
            <div className="px-5 py-3 bg-paper/45 flex items-center justify-between text-xs text-ink-muted">
              <div className="flex items-center gap-3">
                <span className="w-6 h-6 rounded-full border-2 border-forest bg-surface flex items-center justify-center font-mono text-[10px] font-semibold text-forest shrink-0">
                  E
                </span>
                <div>
                  <span className="font-mono tabular-nums font-medium text-ink mr-2">
                    {schedule.finishClock}
                  </span>
                  <span>
                    Return to {anchorName} ({schedule.returnLegMin} min ·{' '}
                    {formatDistance(schedule.returnLegMeters)})
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
