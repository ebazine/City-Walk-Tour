import { useCallback, useState, useRef, useEffect } from 'react';
import { LocateFixed, Search, X, Loader2 } from 'lucide-react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import type { AnchorPreset, LatLng } from '../types/tour';
import { STARTING_ANCHORS } from '../utils/tourSequencer';
import { useAutocompleteSuggestions } from '../hooks/useAutocompleteSuggestions';
import { isQuotaError, notifyQuotaExceeded } from '../utils/quotaError';

interface LocationPickerProps {
  anchorName: string;
  anchorLocation: LatLng;
  onSelectAnchor: (name: string, location: LatLng) => void;
}

export function LocationPicker({
  anchorName,
  anchorLocation,
  onSelectAnchor,
}: LocationPickerProps) {
  const placesLib = useMapsLibrary('places');
  const [query, setQuery] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [geoLoading, setGeoLoading] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const { suggestions, isLoading, error, retry, resetSession } =
    useAutocompleteSuggestions(query, anchorLocation);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const handleSelectPrediction = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!placesLib || !suggestion.placePrediction) return;
      const place = suggestion.placePrediction.toPlace();
      const labelFallback = suggestion.placePrediction.text?.text || 'Selected area';
      try {
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location'],
        });
        if (!place.location) return;
        const lat =
          typeof place.location.lat === 'function'
            ? place.location.lat()
            : (place.location as unknown as LatLng).lat;
        const lng =
          typeof place.location.lng === 'function'
            ? place.location.lng()
            : (place.location as unknown as LatLng).lng;

        const chosenName = place.displayName || labelFallback;
        onSelectAnchor(chosenName, { lat, lng });
        setQuery('');
        setDropdownOpen(false);
        setGeoError(null);
        resetSession();
      } catch (err: unknown) {
        if (isQuotaError(err)) {
          notifyQuotaExceeded();
        }
        setGeoError('Could not load coordinates for that place.');
        console.error('Place detail fetch failed:', err);
      }
    },
    [placesLib, onSelectAnchor, resetSession]
  );

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setGeoError('Location services are unavailable in this browser.');
      return;
    }
    setGeoLoading(true);
    setGeoError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoLoading(false);
        onSelectAnchor('Your Current Location', {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
      },
      () => {
        setGeoLoading(false);
        setGeoError('Location permission denied. Search a neighborhood or pick a city below.');
      },
      { enableHighAccuracy: true, timeout: 9000 }
    );
  };

  const handlePresetClick = (preset: AnchorPreset) => {
    setGeoError(null);
    setQuery('');
    setDropdownOpen(false);
    onSelectAnchor(preset.label, preset.location);
  };

  return (
    <div ref={containerRef} className="space-y-3">
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-ink-soft absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onFocus={() => setDropdownOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setDropdownOpen(true);
            }}
            placeholder={`Starting point: ${anchorName} — search any neighborhood or hotel`}
            aria-label="Search starting neighborhood or address"
            className="w-full h-10 pl-9 pr-8 rounded-lg border border-rule bg-surface text-sm text-ink placeholder:text-ink-soft focus:border-forest focus:outline-none transition-colors"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                resetSession();
              }}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-soft hover:text-ink p-0.5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}

          {dropdownOpen && (query.trim().length >= 2 || error) && (
            <div className="absolute left-0 right-0 top-full mt-1.5 bg-surface border border-rule rounded-lg shadow-lg z-40 overflow-hidden">
              {isLoading && (
                <div className="px-3.5 py-2.5 text-xs text-ink-muted flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Searching Google Maps places…</span>
                </div>
              )}

              {error && (
                <div className="px-3.5 py-2.5 text-xs text-terracotta flex items-center justify-between gap-2">
                  <span>{error}</span>
                  <button
                    type="button"
                    onClick={retry}
                    className="underline font-medium shrink-0"
                  >
                    Retry
                  </button>
                </div>
              )}

              {!isLoading && !error && suggestions.length === 0 && (
                <div className="px-3.5 py-2.5 text-xs text-ink-soft">
                  No matching neighborhoods found. Try a street, square, or district name.
                </div>
              )}

              {suggestions.length > 0 && (
                <ul role="listbox" className="divide-y divide-rule/60 max-h-64 overflow-y-auto">
                  {suggestions.map((suggestion) => {
                    const pred = suggestion.placePrediction;
                    if (!pred) return null;
                    const mainText = pred.mainText?.text || pred.text?.text || '';
                    const secondaryText = pred.secondaryText?.text || '';
                    return (
                      <li key={pred.placeId || pred.text?.text}>
                        <button
                          type="button"
                          onClick={() => void handleSelectPrediction(suggestion)}
                          className="w-full text-left px-3.5 py-2.5 hover:bg-surface-tint transition-colors"
                        >
                          <div className="text-sm font-medium text-ink leading-snug">
                            {mainText}
                          </div>
                          {secondaryText && (
                            <div className="text-xs text-ink-soft mt-0.5 truncate">
                              {secondaryText}
                            </div>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={handleUseMyLocation}
          disabled={geoLoading}
          className="h-10 px-3.5 rounded-lg border border-rule bg-surface text-sm font-medium text-ink hover:bg-surface-tint transition-colors inline-flex items-center justify-center gap-2 shrink-0 disabled:opacity-60"
        >
          {geoLoading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <LocateFixed className="w-4 h-4 text-forest" />
          )}
          <span className="whitespace-nowrap">Near me</span>
        </button>
      </div>

      {/* Quick-pick starting neighborhoods */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
        <span className="text-ink-soft font-medium">Quick start:</span>
        {STARTING_ANCHORS.map((preset) => {
          const isSelected = anchorName === preset.label;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => handlePresetClick(preset)}
              className={`transition-colors whitespace-nowrap ${
                isSelected
                  ? 'text-forest font-semibold underline underline-offset-4'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      {geoError && (
        <p role="alert" className="text-xs text-terracotta">
          {geoError}
        </p>
      )}
    </div>
  );
}
