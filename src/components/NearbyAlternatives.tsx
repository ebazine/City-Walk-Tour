import { useState } from 'react';
import { Check, ExternalLink, Plus } from 'lucide-react';
import type { DiscoveredPlace, LatLng, StopCategory } from '../types/tour';
import { estimateWalkMeters, estimateWalkMinutes, formatDistance } from '../utils/tourSequencer';
import type { WalkingPace } from '../types/tour';

interface NearbyAlternativesProps {
  anchorLocation: LatLng;
  pace: WalkingPace;
  places: DiscoveredPlace[];
  scheduledPlaceIds: Set<string>;
  isLoading: boolean;
  onAddPlace: (place: DiscoveredPlace) => void;
  onSelectPlace: (placeId: string) => void;
}

const FILTER_TABS: Array<{ id: 'all' | StopCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'landmark', label: 'Landmarks' },
  { id: 'cafe', label: 'Cafes' },
  { id: 'viewpoint', label: 'Viewpoints' },
];

const CATEGORY_DOT: Record<StopCategory, string> = {
  landmark: 'bg-terracotta',
  cafe: 'bg-ochre',
  viewpoint: 'bg-slate-blue',
};

export function NearbyAlternatives({
  anchorLocation,
  pace,
  places,
  scheduledPlaceIds,
  isLoading,
  onAddPlace,
  onSelectPlace,
}: NearbyAlternativesProps) {
  const [filter, setFilter] = useState<'all' | StopCategory>('all');

  const filtered =
    filter === 'all' ? places : places.filter((p) => p.category === filter);

  return (
    <section aria-label="Nearby Google Maps places" className="bg-surface border border-rule rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-rule bg-paper/55 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-ink">
            Nearby Places to Add
          </h2>
          <p className="text-xs text-ink-muted mt-0.5">
            Live landmarks, cafes, and viewpoints within walking distance.
          </p>
        </div>

        <div
          role="group"
          aria-label="Filter nearby places"
          className="inline-flex rounded-lg border border-rule bg-surface p-0.5"
        >
          {FILTER_TABS.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                  active
                    ? 'bg-forest text-surface'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {isLoading && places.length === 0 && (
        <div className="p-5 space-y-3">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="animate-pulse h-12 bg-rule/50 rounded-lg" />
          ))}
        </div>
      )}

      {!isLoading && filtered.length === 0 && (
        <div className="px-5 py-10 text-center text-xs text-ink-muted">
          No places found in this category near your starting point.
        </div>
      )}

      {filtered.length > 0 && (
        <ul className="divide-y divide-rule max-h-[620px] overflow-y-auto">
          {filtered.map((place) => {
            const inWalk = scheduledPlaceIds.has(place.id);
            const walkM = estimateWalkMeters(anchorLocation, place.location);
            const walkMin = estimateWalkMinutes(walkM, pace);

            return (
              <li
                key={place.id}
                className="px-5 py-3.5 hover:bg-paper/60 transition-colors flex items-start justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => onSelectPlace(place.id)}
                    className="text-left inline-flex items-center gap-2 group"
                  >
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${CATEGORY_DOT[place.category]}`}
                    />
                    <span className="font-sans text-sm font-semibold text-ink group-hover:text-forest truncate">
                      {place.name}
                    </span>
                  </button>

                  <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">
                    <span>{place.primaryTypeLabel}</span>
                    {place.rating !== null && (
                      <>
                        {' · '}
                        <span className="font-mono tabular-nums text-ink">
                          ★ {place.rating.toFixed(1)}
                        </span>
                      </>
                    )}
                    {' · '}
                    <span className="font-mono tabular-nums">
                      {walkMin} min ({formatDistance(walkM)}) from start
                    </span>
                    {place.openNow === true && (
                      <>
                        {' · '}
                        <span className="text-forest">Open</span>
                      </>
                    )}
                    {place.openNow === false && (
                      <>
                        {' · '}
                        <span className="text-terracotta">Closed</span>
                      </>
                    )}
                  </p>

                  {place.address && (
                    <p className="text-[11px] text-ink-soft mt-0.5 truncate">
                      {place.address}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0 pt-0.5">
                  <a
                    href={place.googleMapsURI}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Open ${place.name} on Google Maps`}
                    className="p-1.5 text-ink-soft hover:text-forest"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  {inWalk ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium text-forest bg-surface-tint">
                      <Check className="w-3.5 h-3.5" />
                      <span>In walk</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onAddPlace(place)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-rule bg-surface text-xs font-medium text-ink hover:border-forest hover:text-forest transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add</span>
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
