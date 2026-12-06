import { useEffect, useCallback } from 'react';
import {
  Map as GoogleMap,
  AdvancedMarker,
  InfoWindow,
  useAdvancedMarkerRef,
  useMap,
} from '@vis.gl/react-google-maps';
import { ExternalLink, Maximize2, Plus } from 'lucide-react';
import type {
  DiscoveredPlace,
  LatLng,
  LiveWalkingLeg,
  ScheduledStop,
  StopCategory,
  TourStop,
} from '../types/tour';
import { useWalkingRoute } from '../hooks/useWalkingRoute';
import { buildGoogleMapsWalkingUrl, formatDistance } from '../utils/tourSequencer';

const CATEGORY_PIN_HEX: Record<StopCategory, string> = {
  landmark: '#943e2c',
  cafe: '#b57c14',
  viewpoint: '#2e5972',
};

interface StopMarkerProps {
  stop: ScheduledStop;
  orderNumber: number;
  isSelected: boolean;
  onSelect: (placeId: string | null) => void;
}

function StopMarker({ stop, orderNumber, isSelected, onSelect }: StopMarkerProps) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const bgColor = CATEGORY_PIN_HEX[stop.place.category];

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={stop.place.location}
        title={`${orderNumber}. ${stop.place.name}`}
        zIndex={isSelected ? 40 : 20 + orderNumber}
        onClick={() => onSelect(isSelected ? null : stop.place.id)}
      >
        <div
          className={`flex items-center justify-center rounded-full font-mono text-xs font-semibold text-white shadow-md border-2 border-white transition-transform ${
            isSelected ? 'w-8 h-8 scale-110 ring-2 ring-forest/40' : 'w-7 h-7 hover:scale-105'
          }`}
          style={{ backgroundColor: bgColor }}
        >
          {orderNumber}
        </div>
      </AdvancedMarker>

      {isSelected && marker && (
        <InfoWindow
          anchor={marker}
          onCloseClick={() => onSelect(null)}
          maxWidth={260}
        >
          <div className="p-1 text-ink">
            <div className="text-[11px] font-mono uppercase tracking-wider text-ink-soft">
              Stop {orderNumber} · {stop.arrivalClock}–{stop.departureClock}
            </div>
            <div className="font-sans text-sm font-semibold text-ink mt-0.5 leading-snug">
              {stop.place.name}
            </div>
            <div className="text-xs text-ink-muted mt-1">
              {stop.place.primaryTypeLabel}
              {stop.place.rating !== null ? ` · ★ ${stop.place.rating.toFixed(1)}` : ''}
            </div>
            {stop.place.address && (
              <div className="text-[11px] text-ink-soft mt-1 leading-snug">
                {stop.place.address}
              </div>
            )}
            <a
              href={stop.place.googleMapsURI}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium text-forest underline underline-offset-2 mt-2"
            >
              <span>Open in Google Maps</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

interface CandidateMarkerProps {
  place: DiscoveredPlace;
  isSelected: boolean;
  onSelect: (placeId: string | null) => void;
  onAddPlace: (place: DiscoveredPlace) => void;
}

function CandidateMarker({
  place,
  isSelected,
  onSelect,
  onAddPlace,
}: CandidateMarkerProps) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const bgColor = CATEGORY_PIN_HEX[place.category];

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={place.location}
        title={place.name}
        zIndex={isSelected ? 35 : 5}
        onClick={() => onSelect(isSelected ? null : place.id)}
      >
        <div
          className={`rounded-full border border-white shadow-xs transition-transform ${
            isSelected ? 'w-4 h-4 scale-125' : 'w-3 h-3 opacity-75 hover:opacity-100 hover:scale-125'
          }`}
          style={{ backgroundColor: bgColor }}
        />
      </AdvancedMarker>

      {isSelected && marker && (
        <InfoWindow
          anchor={marker}
          onCloseClick={() => onSelect(null)}
          maxWidth={240}
        >
          <div className="p-1 text-ink">
            <div className="text-[11px] font-mono uppercase tracking-wider text-ink-soft">
              Nearby · {place.primaryTypeLabel}
            </div>
            <div className="font-sans text-sm font-semibold text-ink mt-0.5 leading-snug">
              {place.name}
            </div>
            {place.rating !== null && (
              <div className="text-xs text-ink-muted mt-0.5">
                ★ {place.rating.toFixed(1)}
                {place.userRatingCount
                  ? ` (${place.userRatingCount.toLocaleString()})`
                  : ''}
              </div>
            )}
            <div className="mt-2 flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  onAddPlace(place);
                  onSelect(null);
                }}
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-forest text-white text-xs font-medium hover:bg-forest-hover"
              >
                <Plus className="w-3 h-3" />
                <span>Add stop</span>
              </button>
              <a
                href={place.googleMapsURI}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-ink-muted underline underline-offset-2"
              >
                Maps
              </a>
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

interface RouteControllerProps {
  anchor: LatLng;
  stops: TourStop[];
  returnToStart: boolean;
  fitTrigger: number;
  selectedLocation: LatLng | null;
  onLegsChange: (legs: LiveWalkingLeg[] | null) => void;
  onRouteStateChange: (state: { isComputing: boolean; error: string | null }) => void;
}

function RouteController({
  anchor,
  stops,
  returnToStart,
  fitTrigger,
  selectedLocation,
  onLegsChange,
  onRouteStateChange,
}: RouteControllerProps) {
  const map = useMap();
  const { isComputing, error, fitRouteBounds } = useWalkingRoute(
    anchor,
    stops,
    returnToStart,
    onLegsChange
  );

  useEffect(() => {
    onRouteStateChange({ isComputing, error });
  }, [isComputing, error, onRouteStateChange]);

  useEffect(() => {
    if (!map) return;
    if (stops.length === 0) {
      map.panTo(anchor);
      map.setZoom(15);
    }
  }, [map, anchor.lat, anchor.lng, stops.length]);

  useEffect(() => {
    if (fitTrigger > 0) {
      fitRouteBounds();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitTrigger]);

  useEffect(() => {
    if (map && selectedLocation) {
      map.panTo(selectedLocation);
    }
  }, [map, selectedLocation?.lat, selectedLocation?.lng]);

  return null;
}

interface TourMapPanelProps {
  anchorName: string;
  anchorLocation: LatLng;
  scheduledStops: ScheduledStop[];
  nearbyCandidates: DiscoveredPlace[];
  returnToStart: boolean;
  totalWalkMeters: number;
  selectedPlaceId: string | null;
  fitTrigger: number;
  onRequestFit: () => void;
  onSelectPlace: (placeId: string | null) => void;
  onAddPlace: (place: DiscoveredPlace) => void;
  onLegsChange: (legs: LiveWalkingLeg[] | null) => void;
  onRouteStateChange: (state: { isComputing: boolean; error: string | null }) => void;
}

export function TourMapPanel({
  anchorName,
  anchorLocation,
  scheduledStops,
  nearbyCandidates,
  returnToStart,
  totalWalkMeters,
  selectedPlaceId,
  fitTrigger,
  onRequestFit,
  onSelectPlace,
  onAddPlace,
  onLegsChange,
  onRouteStateChange,
}: TourMapPanelProps) {
  const scheduledIds = new Set(scheduledStops.map((s) => s.place.id));
  const extraCandidates = nearbyCandidates
    .filter((p) => !scheduledIds.has(p.id))
    .slice(0, 14);

  const selectedStop = scheduledStops.find((s) => s.place.id === selectedPlaceId);
  const selectedCandidate = extraCandidates.find((p) => p.id === selectedPlaceId);
  const selectedLocation =
    selectedStop?.place.location ?? selectedCandidate?.location ?? null;

  const googleMapsDirUrl = buildGoogleMapsWalkingUrl(
    anchorLocation,
    scheduledStops,
    returnToStart
  );

  const handleMapClick = useCallback(() => {
    if (selectedPlaceId) {
      onSelectPlace(null);
    }
  }, [selectedPlaceId, onSelectPlace]);

  return (
    <div className="bg-surface border border-rule rounded-xl overflow-hidden flex flex-col">
      {/* Map canvas with explicit responsive height */}
      <div className="relative w-full h-[380px] sm:h-[460px] lg:h-[620px] bg-surface-tint">
        <GoogleMap
          defaultCenter={anchorLocation}
          defaultZoom={15}
          mapId="DEMO_MAP_ID"
          gestureHandling="greedy"
          streetViewControl={false}
          mapTypeControl={false}
          fullscreenControl={false}
          onClick={handleMapClick}
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          style={{ width: '100%', height: '100%' }}
        >
          <RouteController
            anchor={anchorLocation}
            stops={scheduledStops}
            returnToStart={returnToStart}
            fitTrigger={fitTrigger}
            selectedLocation={selectedLocation}
            onLegsChange={onLegsChange}
            onRouteStateChange={onRouteStateChange}
          />

          {/* Starting Anchor Marker */}
          <AdvancedMarker
            position={anchorLocation}
            title={`Start: ${anchorName}`}
            zIndex={30}
          >
            <div className="w-7 h-7 rounded-full bg-surface text-forest border-2 border-forest shadow-md flex items-center justify-center font-mono text-[11px] font-bold">
              S
            </div>
          </AdvancedMarker>

          {/* Unscheduled nearby candidate dots */}
          {extraCandidates.map((place) => (
            <CandidateMarker
              key={place.id}
              place={place}
              isSelected={selectedPlaceId === place.id}
              onSelect={onSelectPlace}
              onAddPlace={onAddPlace}
            />
          ))}

          {/* Sequenced numbered stop markers */}
          {scheduledStops.map((stop, idx) => (
            <StopMarker
              key={stop.place.id}
              stop={stop}
              orderNumber={idx + 1}
              isSelected={selectedPlaceId === stop.place.id}
              onSelect={onSelectPlace}
            />
          ))}
        </GoogleMap>

        {/* Subtle recenter button */}
        <button
          type="button"
          onClick={onRequestFit}
          aria-label="Fit walking route on map"
          className="absolute top-3 right-3 z-10 h-9 px-3 rounded-lg bg-surface/95 backdrop-blur-xs border border-rule text-xs font-medium text-ink shadow-xs hover:bg-surface inline-flex items-center gap-1.5"
        >
          <Maximize2 className="w-3.5 h-3.5 text-forest" />
          <span>Fit route</span>
        </button>
      </div>

      {/* Map Footer: Legend + Google Maps Handoff */}
      <div className="px-4 py-3 border-t border-rule bg-paper/55 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-ink-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-terracotta" />
            <span>Landmark</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-ochre" />
            <span>Cafe</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-slate-blue" />
            <span>Viewpoint</span>
          </span>
          {totalWalkMeters > 0 && (
            <span className="font-mono tabular-nums text-ink-soft">
              · {formatDistance(totalWalkMeters)} route
            </span>
          )}
        </div>

        <a
          href={googleMapsDirUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 font-medium text-forest hover:underline underline-offset-4 whitespace-nowrap"
        >
          <span>Open walking route in Google Maps</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>
    </div>
  );
}
