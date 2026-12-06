import { Bookmark, Clock, Play, Trash2 } from 'lucide-react';
import type { SavedWalkRecord } from '../types/tour';
import { formatDuration } from '../utils/tourSequencer';

interface SavedWalksPanelProps {
  savedWalks: SavedWalkRecord[];
  hasCurrentStops: boolean;
  onSaveCurrent: () => void;
  onLoadWalk: (record: SavedWalkRecord) => void;
  onDeleteWalk: (id: string) => void;
  isRestoringId: string | null;
}

export function SavedWalksPanel({
  savedWalks,
  hasCurrentStops,
  onSaveCurrent,
  onLoadWalk,
  onDeleteWalk,
  isRestoringId,
}: SavedWalksPanelProps) {
  return (
    <section aria-label="Saved walking tours" className="bg-surface border border-rule rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-rule bg-paper/55 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-ink">Saved Walks</h2>
          <p className="text-xs text-ink-muted mt-0.5">
            Bookmarks store your route preferences and Google Maps Place IDs so live details refresh on load.
          </p>
        </div>

        <button
          type="button"
          disabled={!hasCurrentStops}
          onClick={onSaveCurrent}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-forest text-surface text-xs font-medium hover:bg-forest-hover disabled:opacity-45 shrink-0"
        >
          <Bookmark className="w-3.5 h-3.5" />
          <span>Save current</span>
        </button>
      </div>

      {savedWalks.length === 0 ? (
        <div className="px-5 py-10 text-center">
          <p className="font-display text-base font-medium text-ink">
            No saved walks yet
          </p>
          <p className="text-xs text-ink-muted mt-1 max-w-sm mx-auto">
            Save any sequenced itinerary to keep a reusable half-day city walk ready for later.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-rule">
          {savedWalks.map((walk) => {
            const isRestoring = isRestoringId === walk.id;
            return (
              <li
                key={walk.id}
                className="px-5 py-4 hover:bg-paper/60 transition-colors flex items-start justify-between gap-4"
              >
                <div className="min-w-0 flex-1">
                  <div className="font-sans text-sm font-semibold text-ink truncate">
                    {walk.title}
                  </div>
                  <p className="text-xs text-ink-muted mt-0.5 font-mono tabular-nums">
                    {formatDuration(walk.budgetMinutes)} · {walk.pace} pace · starts{' '}
                    {walk.startTime} · {walk.stopRefs.length} stops
                    {walk.returnToStart ? ' · loop' : ''}
                  </p>
                  {walk.stopRefs.length > 0 && (
                    <p className="text-xs text-ink-soft mt-1 truncate">
                      {walk.stopRefs.map((s) => s.name).join(' → ')}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={isRestoring}
                    onClick={() => onLoadWalk(walk)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-rule bg-surface text-xs font-medium text-ink hover:border-forest hover:text-forest disabled:opacity-50"
                  >
                    {isRestoring ? (
                      <Clock className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                    <span>{isRestoring ? 'Loading…' : 'Load'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteWalk(walk.id)}
                    aria-label={`Delete saved walk ${walk.title}`}
                    className="p-1.5 rounded text-ink-soft hover:text-terracotta hover:bg-terracotta-soft/60"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
