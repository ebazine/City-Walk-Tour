import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { APIProvider, useMapsLibrary } from '@vis.gl/react-google-maps';
import type {
  DiscoveredPlace,
  GroundingBrief,
  LatLng,
  LiveWalkingLeg,
  SavedWalkRecord,
  StopCategory,
  TourStop,
  WalkingPace,
} from './types/tour';
import {
  DEFAULT_DWELL_MINUTES,
  STARTING_ANCHORS,
  adjustStopDwell,
  buildHalfDaySequence,
  computeSchedule,
  optimizeStopOrderTwoOpt,
  reorderStops,
  searchRadiusForBudget,
} from './utils/tourSequencer';
import { loadSavedWalks, persistSavedWalks } from './utils/storage';
import { isQuotaError, notifyQuotaExceeded } from './utils/quotaError';
import { useNearbyCityPlaces } from './hooks/useNearbyCityPlaces';
import { QuotaBanner } from './components/QuotaBanner';
import { TopBar, type WorkspaceTab } from './components/TopBar';
import { LocationPicker } from './components/LocationPicker';
import { TourControls } from './components/TourControls';
import { ItineraryTimeline } from './components/ItineraryTimeline';
import { TourMapPanel } from './components/TourMapPanel';
import { NearbyAlternatives } from './components/NearbyAlternatives';
import { LocalBriefPanel } from './components/LocalBriefPanel';
import { SavedWalksPanel } from './components/SavedWalksPanel';

function WalkAssistantWorkspace() {
  const placesLib = useMapsLibrary('places');

  const defaultAnchor = STARTING_ANCHORS[0];
  const [anchorName, setAnchorName] = useState<string>(defaultAnchor.label);
  const [anchorLocation, setAnchorLocation] = useState<LatLng>(defaultAnchor.location);
  const [budgetMinutes, setBudgetMinutes] = useState<number>(180);
  const [pace, setPace] = useState<WalkingPace>('steady');
  const [startTime, setStartTime] = useState<string>('09:30');
  const [enabledCategories, setEnabledCategories] = useState<StopCategory[]>([
    'landmark',
    'cafe',
    'viewpoint',
  ]);
  const [returnToStart, setReturnToStart] = useState<boolean>(true);
  const [preferOpenNow, setPreferOpenNow] = useState<boolean>(false);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('planner');
  const [walkMode, setWalkMode] = useState<boolean>(false);
  const [stops, setStops] = useState<TourStop[]>([]);
  const [liveLegs, setLiveLegs] = useState<LiveWalkingLeg[] | null>(null);
  const [routeState, setRouteState] = useState<{
    isComputing: boolean;
    error: string | null;
  }>({ isComputing: false, error: null });
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [fitTrigger, setFitTrigger] = useState<number>(0);

  // Saved walks state
  const [savedWalks, setSavedWalks] = useState<SavedWalkRecord[]>(() => loadSavedWalks());
  const [justSaved, setJustSaved] = useState<boolean>(false);
  const [restoringWalkId, setRestoringWalkId] = useState<string | null>(null);

  // Local brief (Gemini Maps Grounding) state
  const [brief, setBrief] = useState<GroundingBrief | null>(null);
  const [briefLoading, setBriefLoading] = useState<boolean>(false);
  const [briefError, setBriefError] = useState<string | null>(null);

  // Track when user loaded a saved walk so auto-sequencer doesn't immediately overwrite restored stops
  const skipNextAutoSequenceRef = useRef<boolean>(false);

  const searchRadius = useMemo(
    () => searchRadiusForBudget(budgetMinutes, pace),
    [budgetMinutes, pace]
  );

  const {
    places: nearbyPlaces,
    isLoading: isDiscovering,
    error: discoveryError,
    refresh: refreshDiscovery,
  } = useNearbyCityPlaces(anchorLocation, searchRadius);

  // Auto-sequence whenever nearby places or core tour constraints change
  const categoriesKey = enabledCategories.join(',');
  useEffect(() => {
    if (nearbyPlaces.length === 0) return;
    if (skipNextAutoSequenceRef.current) {
      skipNextAutoSequenceRef.current = false;
      return;
    }
    const nextStops = buildHalfDaySequence({
      anchor: anchorLocation,
      candidates: nearbyPlaces,
      budgetMinutes,
      pace,
      enabledCategories,
      returnToStart,
      preferOpenNow,
    });
    setStops(nextStops);
    setLiveLegs(null);
    setSelectedPlaceId(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    nearbyPlaces,
    anchorLocation.lat,
    anchorLocation.lng,
    budgetMinutes,
    pace,
    categoriesKey,
    returnToStart,
    preferOpenNow,
  ]);

  const schedule = useMemo(
    () =>
      computeSchedule(
        anchorLocation,
        stops,
        budgetMinutes,
        pace,
        startTime,
        returnToStart,
        liveLegs
      ),
    [anchorLocation, stops, budgetMinutes, pace, startTime, returnToStart, liveLegs]
  );

  const scheduledPlaceIds = useMemo(
    () => new Set(stops.map((s) => s.place.id)),
    [stops]
  );

  const handleSelectAnchor = useCallback((name: string, location: LatLng) => {
    skipNextAutoSequenceRef.current = false;
    setAnchorName(name);
    setAnchorLocation(location);
    setStops([]);
    setLiveLegs(null);
    setSelectedPlaceId(null);
    setBrief(null);
    setBriefError(null);
    setWalkMode(false);
  }, []);

  const handleToggleCategory = useCallback((category: StopCategory) => {
    setEnabledCategories((prev) => {
      if (prev.includes(category)) {
        if (prev.length === 1) return prev; // Keep at least one category active
        return prev.filter((c) => c !== category);
      }
      return [...prev, category];
    });
  }, []);

  const handleAutoSequence = useCallback(() => {
    skipNextAutoSequenceRef.current = false;
    if (nearbyPlaces.length === 0) {
      refreshDiscovery();
      return;
    }
    const next = buildHalfDaySequence({
      anchor: anchorLocation,
      candidates: nearbyPlaces,
      budgetMinutes,
      pace,
      enabledCategories,
      returnToStart,
      preferOpenNow,
    });
    setStops(next);
    setLiveLegs(null);
    setSelectedPlaceId(null);
  }, [
    nearbyPlaces,
    refreshDiscovery,
    anchorLocation,
    budgetMinutes,
    pace,
    enabledCategories,
    returnToStart,
    preferOpenNow,
  ]);

  const handleMoveStop = useCallback((fromIndex: number, toIndex: number) => {
    setStops((prev) => reorderStops(prev, fromIndex, toIndex));
    setLiveLegs(null);
  }, []);

  const handleAdjustDwell = useCallback((index: number, delta: number) => {
    setStops((prev) => adjustStopDwell(prev, index, delta));
  }, []);

  const handleRemoveStop = useCallback((index: number) => {
    setStops((prev) => prev.filter((_, i) => i !== index));
    setLiveLegs(null);
  }, []);

  const handleToggleCompleted = useCallback((index: number) => {
    setStops((prev) =>
      prev.map((s, i) => (i === index ? { ...s, completed: !s.completed } : s))
    );
  }, []);

  const handleOptimizeOrder = useCallback(() => {
    setStops((prev) => {
      const orderedPlaces = optimizeStopOrderTwoOpt(
        anchorLocation,
        prev.map((s) => s.place),
        returnToStart
      );
      const stopById: Record<string, TourStop> = {};
      for (const item of prev) {
        stopById[item.place.id] = item;
      }
      return orderedPlaces
        .map((p) => stopById[p.id])
        .filter((s): s is TourStop => Boolean(s));
    });
    setLiveLegs(null);
  }, [anchorLocation, returnToStart]);

  const handleAddPlace = useCallback((place: DiscoveredPlace) => {
    setStops((prev) => {
      if (prev.some((s) => s.place.id === place.id)) return prev;
      return [
        ...prev,
        {
          place,
          dwellMin: place.defaultDwellMin || DEFAULT_DWELL_MINUTES[place.category],
          completed: false,
        },
      ];
    });
    setLiveLegs(null);
    setSelectedPlaceId(place.id);
    setActiveTab('planner');
  }, []);

  const handleSaveWalk = useCallback(() => {
    if (stops.length === 0) return;
    const record: SavedWalkRecord = {
      id: `walk-${Date.now()}`,
      savedAt: new Date().toISOString(),
      title: `${anchorName} (${Math.round((budgetMinutes / 60) * 10) / 10}h Walk)`,
      anchorName,
      anchorLocation,
      budgetMinutes,
      pace,
      startTime,
      returnToStart,
      categories: [...enabledCategories],
      stopRefs: stops.map((s) => ({
        placeId: s.place.id,
        name: s.place.name,
        category: s.place.category,
        dwellMin: s.dwellMin,
      })),
    };
    setSavedWalks((prev) => {
      const next = [record, ...prev].slice(0, 20);
      persistSavedWalks(next);
      return next;
    });
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 2200);
  }, [
    stops,
    anchorName,
    anchorLocation,
    budgetMinutes,
    pace,
    startTime,
    returnToStart,
    enabledCategories,
  ]);

  const handleDeleteWalk = useCallback((id: string) => {
    setSavedWalks((prev) => {
      const next = prev.filter((w) => w.id !== id);
      persistSavedWalks(next);
      return next;
    });
  }, []);

  const handleLoadWalk = useCallback(
    async (record: SavedWalkRecord) => {
      setRestoringWalkId(record.id);
      skipNextAutoSequenceRef.current = true;
      setAnchorName(record.anchorName);
      setAnchorLocation(record.anchorLocation);
      setBudgetMinutes(record.budgetMinutes);
      setPace(record.pace);
      setStartTime(record.startTime);
      setReturnToStart(record.returnToStart);
      if (record.categories.length > 0) {
        setEnabledCategories(record.categories);
      }
      setLiveLegs(null);
      setBrief(null);

      // Re-fetch live place details by placeId (ToS-compliant refresh)
      if (placesLib && record.stopRefs.length > 0) {
        try {
          const restored = await Promise.all(
            record.stopRefs.map(async (ref) => {
              const placeObj = new placesLib.Place({ id: ref.placeId });
              await placeObj.fetchFields({
                fields: [
                  'displayName',
                  'location',
                  'formattedAddress',
                  'rating',
                  'userRatingCount',
                  'googleMapsURI',
                  'businessStatus',
                  'primaryTypeDisplayName',
                ],
              });
              if (!placeObj.location) return null;
              const lat =
                typeof placeObj.location.lat === 'function'
                  ? placeObj.location.lat()
                  : (placeObj.location as unknown as LatLng).lat;
              const lng =
                typeof placeObj.location.lng === 'function'
                  ? placeObj.location.lng()
                  : (placeObj.location as unknown as LatLng).lng;
              const name = placeObj.displayName || ref.name;
              const discovered: DiscoveredPlace = {
                id: ref.placeId,
                name,
                category: ref.category,
                address: placeObj.formattedAddress || '',
                location: { lat, lng },
                rating: typeof placeObj.rating === 'number' ? placeObj.rating : null,
                userRatingCount:
                  typeof placeObj.userRatingCount === 'number'
                    ? placeObj.userRatingCount
                    : null,
                googleMapsURI:
                  placeObj.googleMapsURI ||
                  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}&query_place_id=${encodeURIComponent(ref.placeId)}`,
                openNow: null,
                primaryTypeLabel: placeObj.primaryTypeDisplayName || ref.category,
                businessStatus: placeObj.businessStatus
                  ? String(placeObj.businessStatus)
                  : null,
                defaultDwellMin: ref.dwellMin,
              };
              return {
                place: discovered,
                dwellMin: ref.dwellMin,
                completed: false,
              } as TourStop;
            })
          );
          const validStops = restored.filter((s): s is TourStop => Boolean(s));
          if (validStops.length > 0) {
            setStops(validStops);
          } else {
            skipNextAutoSequenceRef.current = false;
          }
        } catch (err: unknown) {
          if (isQuotaError(err)) {
            notifyQuotaExceeded();
          }
          skipNextAutoSequenceRef.current = false;
          console.error('Failed to restore saved walk stops:', err);
        }
      } else {
        skipNextAutoSequenceRef.current = false;
      }

      setRestoringWalkId(null);
      setActiveTab('planner');
    },
    [placesLib]
  );

  const handleRequestBrief = useCallback(
    async (question?: string) => {
      setBriefLoading(true);
      setBriefError(null);
      try {
        const res = await fetch('/api/grounding/tour-brief', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            areaName: anchorName,
            lat: anchorLocation.lat,
            lng: anchorLocation.lng,
            budgetMinutes,
            pace,
            stops: schedule.stops.map((s) => ({
              name: s.place.name,
              category: s.place.category,
              dwellMin: s.dwellMin,
              arrivalClock: s.arrivalClock,
            })),
            question,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || 'Could not generate local walking brief.');
        }
        setBrief(data as GroundingBrief);
      } catch (err: unknown) {
        setBriefError(
          err instanceof Error
            ? err.message
            : 'Unable to load the local walking brief right now.'
        );
      } finally {
        setBriefLoading(false);
      }
    },
    [anchorName, anchorLocation, budgetMinutes, pace, schedule.stops]
  );

  const handleRouteStateChange = useCallback(
    (next: { isComputing: boolean; error: string | null }) => {
      setRouteState((prev) =>
        prev.isComputing === next.isComputing && prev.error === next.error
          ? prev
          : next
      );
    },
    []
  );

  const handleLegsChange = useCallback((nextLegs: LiveWalkingLeg[] | null) => {
    setLiveLegs(nextLegs);
  }, []);

  return (
    <div className="min-h-screen bg-paper text-ink flex flex-col">
      <TopBar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        walkMode={walkMode}
        onToggleWalkMode={() => {
          setWalkMode((v) => !v);
          setActiveTab('planner');
        }}
        hasStops={stops.length > 0}
        savedCount={savedWalks.length}
        nearbyCount={nearbyPlaces.length}
      />

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-4 space-y-4">
        {/* Compact Editorial Control Card */}
        <section
          aria-label="Walk configuration"
          className="bg-surface border border-rule rounded-xl px-4 sm:px-5 py-3.5 space-y-3"
        >
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1.5">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
              <h1 className="text-lg sm:text-xl font-semibold text-ink">
                {anchorName}
              </h1>
              <p className="text-xs text-ink-muted">
                Live Google Maps walking sequence across landmarks, cafes, and viewpoints
              </p>
            </div>
            {walkMode && (
              <div className="text-xs font-mono text-forest font-medium">
                Walk mode active · check off stops as you go
              </div>
            )}
          </div>

          <LocationPicker
            anchorName={anchorName}
            anchorLocation={anchorLocation}
            onSelectAnchor={handleSelectAnchor}
          />

          <TourControls
            budgetMinutes={budgetMinutes}
            onBudgetChange={setBudgetMinutes}
            pace={pace}
            onPaceChange={setPace}
            startTime={startTime}
            onStartTimeChange={setStartTime}
            enabledCategories={enabledCategories}
            onToggleCategory={handleToggleCategory}
            returnToStart={returnToStart}
            onToggleReturnToStart={() => setReturnToStart((v) => !v)}
            preferOpenNow={preferOpenNow}
            onTogglePreferOpenNow={() => setPreferOpenNow((v) => !v)}
            onAutoSequence={handleAutoSequence}
            isDiscovering={isDiscovering}
          />
        </section>

        {/* Main Split Workspace: Left Panel + Right Sticky Map */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-6 space-y-5">
            {activeTab === 'planner' && (
              <ItineraryTimeline
                anchorName={anchorName}
                startTime={startTime}
                budgetMinutes={budgetMinutes}
                returnToStart={returnToStart}
                schedule={schedule}
                selectedStopId={selectedPlaceId}
                walkMode={walkMode}
                isDiscovering={isDiscovering}
                isComputingRoute={routeState.isComputing}
                discoveryError={discoveryError}
                routeError={routeState.error}
                onSelectStop={(id) =>
                  setSelectedPlaceId((prev) => (prev === id ? null : id))
                }
                onMoveStop={handleMoveStop}
                onAdjustDwell={handleAdjustDwell}
                onRemoveStop={handleRemoveStop}
                onToggleCompleted={handleToggleCompleted}
                onOptimizeOrder={handleOptimizeOrder}
                onSaveWalk={handleSaveWalk}
                onRetryDiscovery={refreshDiscovery}
                justSaved={justSaved}
              />
            )}

            {activeTab === 'nearby' && (
              <NearbyAlternatives
                anchorLocation={anchorLocation}
                pace={pace}
                places={nearbyPlaces}
                scheduledPlaceIds={scheduledPlaceIds}
                isLoading={isDiscovering}
                onAddPlace={handleAddPlace}
                onSelectPlace={(id) => setSelectedPlaceId(id)}
              />
            )}

            {activeTab === 'brief' && (
              <LocalBriefPanel
                anchorName={anchorName}
                anchorLocation={anchorLocation}
                budgetMinutes={budgetMinutes}
                pace={pace}
                scheduledStops={schedule.stops}
                brief={brief}
                isLoading={briefLoading}
                error={briefError}
                onRequestBrief={(q) => void handleRequestBrief(q)}
              />
            )}

            {activeTab === 'saved' && (
              <SavedWalksPanel
                savedWalks={savedWalks}
                hasCurrentStops={stops.length > 0}
                onSaveCurrent={handleSaveWalk}
                onLoadWalk={(rec) => void handleLoadWalk(rec)}
                onDeleteWalk={handleDeleteWalk}
                isRestoringId={restoringWalkId}
              />
            )}
          </div>

          <div className="lg:col-span-6 lg:sticky lg:top-20">
            <TourMapPanel
              anchorName={anchorName}
              anchorLocation={anchorLocation}
              scheduledStops={schedule.stops}
              nearbyCandidates={nearbyPlaces}
              returnToStart={returnToStart}
              totalWalkMeters={schedule.totalWalkMeters}
              selectedPlaceId={selectedPlaceId}
              fitTrigger={fitTrigger}
              onRequestFit={() => setFitTrigger((c) => c + 1)}
              onSelectPlace={setSelectedPlaceId}
              onAddPlace={handleAddPlace}
              onLegsChange={handleLegsChange}
              onRouteStateChange={handleRouteStateChange}
            />
          </div>
        </div>
      </main>
    </div>
  );
}

export default function App() {
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  useEffect(() => {
    const handleQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

  const mapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';

  return (
    <>
      <QuotaBanner visible={quotaExceeded} />
      <APIProvider apiKey={mapsApiKey} language="en" region="US">
        <WalkAssistantWorkspace />
      </APIProvider>
    </>
  );
}
