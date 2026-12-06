import { useEffect, useRef, useState } from 'react';
import { useMap, useMapsLibrary } from '@vis.gl/react-google-maps';
import type { LatLng, LiveWalkingLeg, TourStop, WalkingStep } from '../types/tour';
import { isQuotaError, notifyQuotaExceeded } from '../utils/quotaError';

interface UseWalkingRouteResult {
  legs: LiveWalkingLeg[] | null;
  isComputing: boolean;
  error: string | null;
  fitRouteBounds: () => void;
}

type ComputeRoutesPromise = ReturnType<typeof google.maps.routes.Route.computeRoutes>;

function serializePoint(pt: LatLng): string {
  return `${pt.lat.toFixed(5)},${pt.lng.toFixed(5)}`;
}

interface RawRouteStep {
  distanceMeters?: number;
  instructions?: string;
  navigationInstruction?: {
    instructions?: string;
  };
}

interface RawRouteLeg {
  distanceMeters?: number;
  durationMillis?: number;
  steps?: RawRouteStep[];
}

export function useWalkingRoute(
  anchor: LatLng,
  stops: TourStop[],
  returnToStart: boolean,
  onLegsUpdate?: (legs: LiveWalkingLeg[] | null) => void
): UseWalkingRouteResult {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');

  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastViewportRef = useRef<google.maps.LatLngBounds | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{
    key: string;
    promise: ComputeRoutesPromise;
  } | null>(null);

  const anchorRef = useRef(anchor);
  const stopsRef = useRef(stops);
  const onLegsUpdateRef = useRef(onLegsUpdate);

  useEffect(() => {
    anchorRef.current = anchor;
    stopsRef.current = stops;
    onLegsUpdateRef.current = onLegsUpdate;
  });

  const [legs, setLegs] = useState<LiveWalkingLeg[] | null>(null);
  const [isComputing, setIsComputing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const originKey = serializePoint(anchor);
  const stopKeys = stops.map((s) => `${s.place.id}@${serializePoint(s.place.location)}`).join('|');
  const routeKey = stops.length > 0 ? `${originKey}=>${stopKeys}:loop=${returnToStart}` : '';

  useEffect(() => {
    if (!routeKey) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastViewportRef.current = null;
      lastFetchedKeyRef.current = null;
      inFlightRef.current = null;
      setLegs(null);
      onLegsUpdateRef.current?.(null);
      setError(null);
      setIsComputing(false);
      return;
    }

    if (!routesLib || !map) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      setIsComputing(false);
      return;
    }

    if (lastFetchedKeyRef.current === routeKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      setIsComputing(false);
      return;
    }

    let cancelled = false;
    let activePromise: ComputeRoutesPromise;

    if (inFlightRef.current?.key === routeKey) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;

      const currentStops = stopsRef.current;
      const origin = anchorRef.current;
      const destination = returnToStart
        ? origin
        : currentStops[currentStops.length - 1].place.location;
      const intermediateStops = returnToStart
        ? currentStops
        : currentStops.slice(0, -1);

      const request: google.maps.routes.ComputeRoutesRequest = {
        origin,
        destination,
        ...(intermediateStops.length > 0
          ? {
              intermediates: intermediateStops.map((s) => ({
                location: s.place.location,
              })),
            }
          : {}),
        travelMode: 'WALKING',
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport', 'legs'],
      };

      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRef.current = { key: routeKey, promise: activePromise };
    }

    setIsComputing(true);
    setError(null);

    activePromise
      .then((response) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === routeKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = routeKey;
        setIsComputing(false);

        const primaryRoute = response?.routes?.[0];
        if (!primaryRoute) {
          setLegs(null);
          onLegsUpdateRef.current?.(null);
          setError('No walkable street route returned for these stops.');
          return;
        }

        // Render walking polylines using native createPolylines()
        const createdPolylines = primaryRoute.createPolylines();
        createdPolylines.forEach((polyline: google.maps.Polyline) => {
          polyline.setOptions({
            icons: [],
            strokeColor: '#183e34',
            strokeOpacity: 0.9,
            strokeWeight: 4.5,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = createdPolylines;

        if (primaryRoute.viewport) {
          lastViewportRef.current = primaryRoute.viewport;
          map.fitBounds(primaryRoute.viewport, {
            top: 48,
            right: 48,
            bottom: 48,
            left: 48,
          });
        }

        const rawLegs = (primaryRoute.legs ?? []) as unknown as RawRouteLeg[];
        const parsedLegs: LiveWalkingLeg[] = rawLegs.map((leg) => {
          const steps: WalkingStep[] = (leg.steps ?? [])
            .map((st) => {
              const rawText =
                st.instructions || st.navigationInstruction?.instructions || '';
              return {
                instruction: rawText.replace(/<[^>]+>/g, '').trim(),
                distanceMeters: typeof st.distanceMeters === 'number' ? st.distanceMeters : 0,
              };
            })
            .filter((st) => st.instruction.length > 0);

          return {
            distanceMeters: typeof leg.distanceMeters === 'number' ? leg.distanceMeters : 0,
            durationSeconds:
              typeof leg.durationMillis === 'number' ? leg.durationMillis / 1000 : 0,
            steps,
          };
        });

        setLegs(parsedLegs.length > 0 ? parsedLegs : null);
        onLegsUpdateRef.current?.(parsedLegs.length > 0 ? parsedLegs : null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === routeKey) {
          inFlightRef.current = null;
        }
        // Latch key so failed requests never auto-retry in a loop
        lastFetchedKeyRef.current = routeKey;
        setIsComputing(false);
        setLegs(null);
        onLegsUpdateRef.current?.(null);
        if (isQuotaError(err)) {
          notifyQuotaExceeded();
        }
        setError(
          err instanceof Error ? err.message : 'Unable to calculate walking route.'
        );
        console.error('Walking route computation failed:', err);
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, routeKey, returnToStart]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  const fitRouteBounds = () => {
    if (!map) return;
    if (lastViewportRef.current) {
      map.fitBounds(lastViewportRef.current, {
        top: 48,
        right: 48,
        bottom: 48,
        left: 48,
      });
    } else {
      map.panTo(anchorRef.current);
      map.setZoom(15);
    }
  };

  return {
    legs,
    isComputing,
    error,
    fitRouteBounds,
  };
}
