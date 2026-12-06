import type {
  AnchorPreset,
  DiscoveredPlace,
  LatLng,
  LiveWalkingLeg,
  ScheduledStop,
  StopCategory,
  TourSchedule,
  TourStop,
  WalkingPace,
} from '../types/tour';

export const STARTING_ANCHORS: AnchorPreset[] = [
  {
    id: 'lisbon-baixa',
    label: 'Lisbon · Baixa & Alfama',
    neighborhood: 'Baixa & Alfama',
    city: 'Lisbon',
    location: { lat: 38.7117, lng: -9.1367 },
  },
  {
    id: 'kyoto-higashiyama',
    label: 'Kyoto · Higashiyama',
    neighborhood: 'Higashiyama',
    city: 'Kyoto',
    location: { lat: 34.9985, lng: 135.7808 },
  },
  {
    id: 'san-francisco-north-beach',
    label: 'San Francisco · North Beach',
    neighborhood: 'North Beach & Telegraph Hill',
    city: 'San Francisco',
    location: { lat: 37.8005, lng: -122.4091 },
  },
  {
    id: 'paris-montmartre',
    label: 'Paris · Montmartre',
    neighborhood: 'Montmartre',
    city: 'Paris',
    location: { lat: 48.8867, lng: 2.3431 },
  },
];

export const PACE_SPEED_KMH: Record<WalkingPace, number> = {
  relaxed: 3.8,
  steady: 4.6,
  brisk: 5.4,
};

export const DEFAULT_DWELL_MINUTES: Record<StopCategory, number> = {
  landmark: 30,
  cafe: 25,
  viewpoint: 18,
};

const STREET_DETOUR_FACTOR = 1.26;
const MIN_DWELL_MINUTES = 10;
const MAX_DWELL_MINUTES = 90;

export function haversineMeters(a: LatLng, b: LatLng): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * sinLng * sinLng;
  return 6371000 * 2 * Math.asin(Math.sqrt(Math.min(1, h)));
}

export function estimateWalkMeters(a: LatLng, b: LatLng): number {
  return Math.round(haversineMeters(a, b) * STREET_DETOUR_FACTOR);
}

export function estimateWalkMinutes(meters: number, pace: WalkingPace): number {
  if (meters <= 15) return 0;
  const kmPerHour = PACE_SPEED_KMH[pace] ?? PACE_SPEED_KMH.steady;
  const metersPerMin = (kmPerHour * 1000) / 60;
  return Math.max(1, Math.round(meters / metersPerMin));
}

export function searchRadiusForBudget(budgetMinutes: number, pace: WalkingPace): number {
  // Keep walking radius walkable for half-day tours (900m - 2600m)
  const kmPerHour = PACE_SPEED_KMH[pace] ?? PACE_SPEED_KMH.steady;
  const raw = Math.round((budgetMinutes / 60) * kmPerHour * 220);
  return Math.max(950, Math.min(2600, raw));
}

export function parseStartTimeMinutes(hhmm: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) return 9 * 60 + 30;
  const hours = Math.min(23, Math.max(0, Number(match[1])));
  const minutes = Math.min(59, Math.max(0, Number(match[2])));
  return hours * 60 + minutes;
}

export function formatClockMinutes(totalMinutes: number): string {
  const wrapped = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatDuration(minutes: number): string {
  const rounded = Math.max(0, Math.round(minutes));
  if (rounded < 60) return `${rounded} min`;
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function formatDistance(meters: number): string {
  if (!Number.isFinite(meters) || meters <= 0) return '0 m';
  if (meters < 1000) return `${Math.round(meters / 10) * 10} m`;
  return `${(Math.round(meters / 100) / 10).toFixed(1)} km`;
}

function candidateQualityScore(place: DiscoveredPlace, anchor: LatLng, radiusMeters: number): number {
  const dist = haversineMeters(anchor, place.location);
  const proximityScore = Math.max(0, 1 - dist / Math.max(1000, radiusMeters * 1.4));
  const ratingScore = place.rating !== null ? Math.max(0, (place.rating - 3.2) / 1.8) : 0.45;
  const popularityScore =
    place.userRatingCount && place.userRatingCount > 0
      ? Math.min(1, Math.log10(place.userRatingCount + 1) / 4)
      : 0.25;
  const openBonus = place.openNow === true ? 0.18 : place.openNow === false ? -0.35 : 0;
  return proximityScore * 0.35 + ratingScore * 0.4 + popularityScore * 0.25 + openBonus;
}

export function optimizeStopOrderTwoOpt(
  anchor: LatLng,
  stops: DiscoveredPlace[],
  returnToStart: boolean
): DiscoveredPlace[] {
  if (stops.length < 3) return [...stops];
  const route = [...stops];

  const pathCost = (list: DiscoveredPlace[]): number => {
    let total = haversineMeters(anchor, list[0].location);
    for (let i = 0; i < list.length - 1; i++) {
      total += haversineMeters(list[i].location, list[i + 1].location);
    }
    if (returnToStart) {
      total += haversineMeters(list[list.length - 1].location, anchor);
    }
    return total;
  };

  let improved = true;
  let iterations = 0;
  while (improved && iterations < 24) {
    improved = false;
    iterations++;
    const baseCost = pathCost(route);
    for (let i = 0; i < route.length - 1; i++) {
      for (let k = i + 1; k < route.length; k++) {
        const candidate = [
          ...route.slice(0, i),
          ...route.slice(i, k + 1).reverse(),
          ...route.slice(k + 1),
        ];
        if (pathCost(candidate) + 15 < baseCost) {
          route.splice(0, route.length, ...candidate);
          improved = true;
          break;
        }
      }
      if (improved) break;
    }
  }
  return route;
}

export interface SequenceOptions {
  anchor: LatLng;
  candidates: DiscoveredPlace[];
  budgetMinutes: number;
  pace: WalkingPace;
  enabledCategories: StopCategory[];
  returnToStart: boolean;
  preferOpenNow: boolean;
  maxStops?: number;
}

/**
 * Selects and sequences real-time Google Maps candidates into a balanced,
 * walkable half-day itinerary fitting the user's time budget.
 */
export function buildHalfDaySequence(options: SequenceOptions): TourStop[] {
  const {
    anchor,
    candidates,
    budgetMinutes,
    pace,
    enabledCategories,
    returnToStart,
    preferOpenNow,
    maxStops = 8,
  } = options;

  if (enabledCategories.length === 0 || candidates.length === 0) return [];

  const radius = searchRadiusForBudget(budgetMinutes, pace);
  const categorySet = new Set<StopCategory>(enabledCategories);

  // Deduplicate by place id and filter closed / unselected categories
  const seenIds = new Set<string>();
  const eligible = candidates.filter((place) => {
    if (!place.id || seenIds.has(place.id)) return false;
    seenIds.add(place.id);
    if (!categorySet.has(place.category)) return false;
    if (
      place.businessStatus === 'CLOSED_PERMANENTLY' ||
      place.businessStatus === 'CLOSED_TEMPORARILY'
    ) {
      return false;
    }
    if (preferOpenNow && place.openNow === false) return false;
    return true;
  });

  if (eligible.length === 0) return [];

  // Rank candidates by composite quality + proximity
  const ranked = [...eligible].sort(
    (a, b) =>
      candidateQualityScore(b, anchor, radius) - candidateQualityScore(a, anchor, radius)
  );

  // Desired category cadence for a balanced half-day city walk:
  // landmark -> viewpoint -> cafe -> landmark -> viewpoint -> landmark -> cafe -> viewpoint
  const cadence: StopCategory[] = [
    'landmark',
    'viewpoint',
    'cafe',
    'landmark',
    'viewpoint',
    'landmark',
    'cafe',
    'viewpoint',
  ].filter((c): c is StopCategory => categorySet.has(c as StopCategory));

  const targetCap = Math.min(
    maxStops,
    Math.max(2, Math.floor(budgetMinutes / 34))
  );

  const chosen: DiscoveredPlace[] = [];
  const usedIds = new Set<string>();
  let currentPoint = anchor;
  let elapsedMin = 0;

  while (chosen.length < targetCap) {
    const desiredCategory = cadence[chosen.length % cadence.length];
    const lastCategory = chosen.length > 0 ? chosen[chosen.length - 1].category : null;

    const pool = ranked.filter((p) => !usedIds.has(p.id));
    if (pool.length === 0) break;

    // Score each remaining candidate by walking proximity from currentPoint + cadence match
    let bestPlace: DiscoveredPlace | null = null;
    let bestScore = -Infinity;
    let bestStepCost = 0;

    for (const place of pool) {
      // Avoid stacking two stops right on top of each other (< 110m)
      const tooCloseToChosen = chosen.some(
        (existing) => haversineMeters(existing.location, place.location) < 110
      );
      if (tooCloseToChosen) {
        continue;
      }

      const walkMeters = estimateWalkMeters(currentPoint, place.location);
      const walkMin = estimateWalkMinutes(walkMeters, pace);
      const dwell = place.defaultDwellMin || DEFAULT_DWELL_MINUTES[place.category];
      const returnMeters = returnToStart ? estimateWalkMeters(place.location, anchor) : 0;
      const returnMin = returnToStart ? estimateWalkMinutes(returnMeters, pace) : 0;

      const projectedTotal = elapsedMin + walkMin + dwell + returnMin;

      // Strictly respect budget once we already have at least 1 stop
      if (chosen.length >= 1 && projectedTotal > budgetMinutes + 5) {
        continue;
      }
      // Avoid very long single walking legs (> 32 min) when closer places exist
      if (chosen.length >= 1 && walkMin > 32) {
        continue;
      }

      const quality = candidateQualityScore(place, anchor, radius);
      const stepProximity = Math.max(0, 1 - walkMeters / 1600);
      const cadenceBonus = place.category === desiredCategory ? 0.35 : 0;
      const avoidDoubleCafePenalty =
        lastCategory === 'cafe' && place.category === 'cafe' ? -0.45 : 0;

      const score = quality * 0.45 + stepProximity * 0.45 + cadenceBonus + avoidDoubleCafePenalty;

      if (score > bestScore) {
        bestScore = score;
        bestPlace = place;
        bestStepCost = walkMin + dwell;
      }
    }

    if (!bestPlace) break;

    chosen.push(bestPlace);
    usedIds.add(bestPlace.id);
    currentPoint = bestPlace.location;
    elapsedMin += bestStepCost;
  }

  // Uncross walking path via 2-opt, then gently preserve non-cafe start if possible
  const optimized = optimizeStopOrderTwoOpt(anchor, chosen, returnToStart);

  // Convert into TourStops with dwell times calibrated to budget
  const stops: TourStop[] = optimized.map((place) => ({
    place,
    dwellMin: place.defaultDwellMin || DEFAULT_DWELL_MINUTES[place.category],
    completed: false,
  }));

  // If the first stop alone exceeded a tight budget (e.g. 60 min), trim dwell times cleanly
  const prelim = computeSchedule(anchor, stops, budgetMinutes, pace, '09:30', returnToStart);
  if (prelim.overBudgetMin > 0 && stops.length > 0) {
    let toTrim = prelim.overBudgetMin;
    for (let i = stops.length - 1; i >= 0 && toTrim > 0; i--) {
      const reducible = Math.max(0, stops[i].dwellMin - 15);
      const cut = Math.min(reducible, toTrim);
      stops[i] = { ...stops[i], dwellMin: stops[i].dwellMin - cut };
      toTrim -= cut;
    }
  }

  return stops;
}

export function computeSchedule(
  anchor: LatLng,
  stops: TourStop[],
  budgetMinutes: number,
  pace: WalkingPace,
  startTime: string,
  returnToStart: boolean,
  liveLegs?: LiveWalkingLeg[] | null
): TourSchedule {
  const startClockMin = parseStartTimeMinutes(startTime);
  const expectedLegs = stops.length + (returnToStart && stops.length > 0 ? 1 : 0);
  const hasMatchingLiveLegs =
    Array.isArray(liveLegs) && liveLegs.length === expectedLegs && expectedLegs > 0;

  let cursorMin = 0;
  let totalWalkMeters = 0;
  let totalWalkMin = 0;
  let totalDwellMin = 0;
  let prevPoint = anchor;

  const scheduledStops: ScheduledStop[] = stops.map((stop, idx) => {
    const liveLeg = hasMatchingLiveLegs ? liveLegs[idx] : null;
    const legMeters = liveLeg
      ? Math.round(liveLeg.distanceMeters)
      : estimateWalkMeters(prevPoint, stop.place.location);
    // Scale live Google Maps walking duration subtly by chosen pace (Google assumes ~4.6 km/h steady)
    const paceMultiplier = PACE_SPEED_KMH.steady / (PACE_SPEED_KMH[pace] ?? PACE_SPEED_KMH.steady);
    const legMin = liveLeg
      ? Math.max(1, Math.round((liveLeg.durationSeconds / 60) * paceMultiplier))
      : estimateWalkMinutes(legMeters, pace);

    const arrivalMinFromStart = cursorMin + legMin;
    const departureMinFromStart = arrivalMinFromStart + stop.dwellMin;

    cursorMin = departureMinFromStart;
    totalWalkMeters += legMeters;
    totalWalkMin += legMin;
    totalDwellMin += stop.dwellMin;
    prevPoint = stop.place.location;

    return {
      ...stop,
      index: idx,
      legFromPrevMeters: legMeters,
      legFromPrevMin: legMin,
      arrivalMinFromStart,
      departureMinFromStart,
      arrivalClock: formatClockMinutes(startClockMin + arrivalMinFromStart),
      departureClock: formatClockMinutes(startClockMin + departureMinFromStart),
      isLiveLeg: Boolean(liveLeg),
      stepsFromPrev: liveLeg?.steps ?? [],
    };
  });

  let returnLegMeters = 0;
  let returnLegMin = 0;
  if (returnToStart && stops.length > 0) {
    const liveReturn = hasMatchingLiveLegs ? liveLegs[stops.length] : null;
    const paceMultiplier = PACE_SPEED_KMH.steady / (PACE_SPEED_KMH[pace] ?? PACE_SPEED_KMH.steady);
    returnLegMeters = liveReturn
      ? Math.round(liveReturn.distanceMeters)
      : estimateWalkMeters(prevPoint, anchor);
    returnLegMin = liveReturn
      ? Math.max(1, Math.round((liveReturn.durationSeconds / 60) * paceMultiplier))
      : estimateWalkMinutes(returnLegMeters, pace);
    totalWalkMeters += returnLegMeters;
    totalWalkMin += returnLegMin;
    cursorMin += returnLegMin;
  }

  const totalElapsedMin = cursorMin;
  const diff = budgetMinutes - totalElapsedMin;

  return {
    stops: scheduledStops,
    returnLegMeters,
    returnLegMin,
    totalWalkMeters,
    totalWalkMin,
    totalDwellMin,
    totalElapsedMin,
    finishClock: formatClockMinutes(startClockMin + totalElapsedMin),
    remainingBudgetMin: diff >= 0 ? diff : 0,
    overBudgetMin: diff < 0 ? Math.abs(diff) : 0,
    usesLiveRoutes: hasMatchingLiveLegs,
  };
}

export function reorderStops(stops: TourStop[], fromIndex: number, toIndex: number): TourStop[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= stops.length ||
    toIndex >= stops.length ||
    fromIndex === toIndex
  ) {
    return stops;
  }
  const next = [...stops];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export function adjustStopDwell(stops: TourStop[], index: number, deltaMinutes: number): TourStop[] {
  return stops.map((stop, i) => {
    if (i !== index) return stop;
    const nextDwell = Math.min(
      MAX_DWELL_MINUTES,
      Math.max(MIN_DWELL_MINUTES, stop.dwellMin + deltaMinutes)
    );
    return { ...stop, dwellMin: nextDwell };
  });
}

export function buildGoogleMapsWalkingUrl(
  anchor: LatLng,
  stops: TourStop[],
  returnToStart: boolean
): string {
  if (stops.length === 0) {
    return `https://www.google.com/maps/search/?api=1&query=${anchor.lat},${anchor.lng}`;
  }
  const formatPoint = (loc: LatLng) => `${loc.lat.toFixed(6)},${loc.lng.toFixed(6)}`;
  const origin = formatPoint(anchor);
  const destination = returnToStart
    ? formatPoint(anchor)
    : formatPoint(stops[stops.length - 1].place.location);
  const waypointStops = returnToStart ? stops : stops.slice(0, -1);

  const params = new URLSearchParams({
    api: '1',
    origin,
    destination,
    travelmode: 'walking',
  });
  if (waypointStops.length > 0) {
    params.set(
      'waypoints',
      waypointStops.map((s) => formatPoint(s.place.location)).join('|')
    );
  }
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}
