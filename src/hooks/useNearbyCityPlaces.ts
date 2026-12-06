import { useCallback, useEffect, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import type { DiscoveredPlace, LatLng, StopCategory } from '../types/tour';
import { DEFAULT_DWELL_MINUTES } from '../utils/tourSequencer';
import { isQuotaError, notifyQuotaExceeded } from '../utils/quotaError';

interface UseNearbyCityPlacesResult {
  places: DiscoveredPlace[];
  isLoading: boolean;
  error: string | null;
  lastUpdatedAt: string | null;
  refresh: () => void;
}

const PLACE_FIELDS = [
  'id',
  'displayName',
  'location',
  'formattedAddress',
  'rating',
  'userRatingCount',
  'googleMapsURI',
  'businessStatus',
  'primaryTypeDisplayName',
  'regularOpeningHours',
] as const;

type AttributedSearchNearbyRequest = google.maps.places.SearchNearbyRequest & {
  internalUsageAttributionIds?: string[];
};

type AttributedSearchByTextRequest = google.maps.places.SearchByTextRequest & {
  internalUsageAttributionIds?: string[];
};

async function normalizePlace(
  raw: google.maps.places.Place,
  category: StopCategory
): Promise<DiscoveredPlace | null> {
  if (!raw?.id || !raw.location) return null;
  const lat =
    typeof raw.location.lat === 'function'
      ? raw.location.lat()
      : (raw.location as unknown as LatLng).lat;
  const lng =
    typeof raw.location.lng === 'function'
      ? raw.location.lng()
      : (raw.location as unknown as LatLng).lng;

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  let openNow: boolean | null = null;
  if (raw.regularOpeningHours && typeof raw.isOpen === 'function') {
    try {
      const openVal = await raw.isOpen();
      if (typeof openVal === 'boolean') {
        openNow = openVal;
      }
    } catch {
      openNow = null;
    }
  }

  const name = raw.displayName?.trim() || 'Unnamed place';
  const fallbackUri = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}&query_place_id=${encodeURIComponent(raw.id)}`;

  return {
    id: raw.id,
    name,
    category,
    address: raw.formattedAddress || '',
    location: { lat, lng },
    rating: typeof raw.rating === 'number' ? raw.rating : null,
    userRatingCount: typeof raw.userRatingCount === 'number' ? raw.userRatingCount : null,
    googleMapsURI: raw.googleMapsURI || fallbackUri,
    openNow,
    primaryTypeLabel:
      raw.primaryTypeDisplayName ||
      (category === 'landmark'
        ? 'Landmark'
        : category === 'cafe'
          ? 'Cafe'
          : 'Viewpoint'),
    businessStatus: raw.businessStatus ? String(raw.businessStatus) : null,
    defaultDwellMin: DEFAULT_DWELL_MINUTES[category],
  };
}

export function useNearbyCityPlaces(
  anchor: LatLng,
  radiusMeters: number
): UseNearbyCityPlacesResult {
  const placesLib = useMapsLibrary('places');

  const [places, setPlaces] = useState<DiscoveredPlace[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);
  const [refreshCounter, setRefreshCounter] = useState(0);

  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{
    key: string;
    promise: Promise<DiscoveredPlace[]>;
  } | null>(null);

  const clampedRadius = Math.max(800, Math.min(5000, Math.round(radiusMeters / 250) * 250));
  const anchorLat = Number(anchor.lat.toFixed(4));
  const anchorLng = Number(anchor.lng.toFixed(4));
  const requestKey = `${anchorLat},${anchorLng}:${clampedRadius}:${refreshCounter}`;

  useEffect(() => {
    if (!placesLib) return;
    if (lastFetchedKeyRef.current === requestKey) return;

    let cancelled = false;
    const { Place, SearchNearbyRankPreference } = placesLib;

    const runDiscovery = async (): Promise<DiscoveredPlace[]> => {
      const center = { lat: anchorLat, lng: anchorLng };

      const landmarkReq: AttributedSearchNearbyRequest = {
        fields: [...PLACE_FIELDS],
        locationRestriction: {
          center,
          radius: clampedRadius,
        },
        includedPrimaryTypes: [
          'tourist_attraction',
          'historical_landmark',
          'museum',
          'monument',
          'cultural_landmark',
          'church',
        ],
        maxResultCount: 10,
        rankPreference: SearchNearbyRankPreference.POPULARITY,
        language: 'en-US',
        region: 'us',
        internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
      };

      const cafeReq: AttributedSearchNearbyRequest = {
        fields: [...PLACE_FIELDS],
        locationRestriction: {
          center,
          radius: clampedRadius,
        },
        includedPrimaryTypes: ['cafe', 'coffee_shop', 'bakery', 'tea_house'],
        maxResultCount: 10,
        rankPreference: SearchNearbyRankPreference.POPULARITY,
        language: 'en-US',
        region: 'us',
        internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
      };

      const viewpointTextReq: AttributedSearchByTextRequest = {
        fields: [...PLACE_FIELDS],
        textQuery: 'scenic viewpoint overlook miradouro belvedere promenade park',
        locationBias: {
          center,
          radius: clampedRadius,
        },
        maxResultCount: 8,
        language: 'en-US',
        region: 'us',
        internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
      };

      const [landmarkRes, cafeRes, viewpointRes] = await Promise.allSettled([
        Place.searchNearby(landmarkReq),
        Place.searchNearby(cafeReq),
        Place.searchByText(viewpointTextReq),
      ]);

      const settledErrors: unknown[] = [];
      for (const r of [landmarkRes, cafeRes, viewpointRes]) {
        if (r.status === 'rejected') {
          settledErrors.push(r.reason);
        }
      }

      if (settledErrors.some(isQuotaError)) {
        notifyQuotaExceeded();
      }

      if (settledErrors.length === 3) {
        throw settledErrors[0];
      }

      const rawLandmarks =
        landmarkRes.status === 'fulfilled' ? landmarkRes.value?.places ?? [] : [];
      const rawCafes =
        cafeRes.status === 'fulfilled' ? cafeRes.value?.places ?? [] : [];
      const rawViewpoints =
        viewpointRes.status === 'fulfilled' ? viewpointRes.value?.places ?? [] : [];

      const [landmarks, cafes, viewpoints] = await Promise.all([
        Promise.all(rawLandmarks.map((p) => normalizePlace(p, 'landmark'))),
        Promise.all(rawCafes.map((p) => normalizePlace(p, 'cafe'))),
        Promise.all(rawViewpoints.map((p) => normalizePlace(p, 'viewpoint'))),
      ]);

      const merged: DiscoveredPlace[] = [];
      const seen = new Set<string>();

      // Prioritize explicit viewpoint matches first so scenic overlooks stay tagged as viewpoints
      for (const list of [viewpoints, landmarks, cafes]) {
        for (const item of list) {
          if (!item || seen.has(item.id)) continue;
          seen.add(item.id);
          merged.push(item);
        }
      }

      return merged;
    };

    let activePromise: Promise<DiscoveredPlace[]>;
    if (inFlightRef.current?.key === requestKey) {
      activePromise = inFlightRef.current.promise;
    } else {
      activePromise = runDiscovery();
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    setIsLoading(true);
    setError(null);

    activePromise
      .then((results) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        setPlaces(results);
        setLastUpdatedAt(new Date().toISOString());
        setIsLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        // Latch failed key so we never retry in an infinite loop
        lastFetchedKeyRef.current = requestKey;
        setIsLoading(false);
        if (isQuotaError(err)) {
          notifyQuotaExceeded();
        }
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load nearby places from Google Maps.'
        );
        console.error('Nearby places discovery failed:', err);
      });

    return () => {
      cancelled = true;
    };
  }, [placesLib, anchorLat, anchorLng, clampedRadius, requestKey]);

  const refresh = useCallback(() => {
    lastFetchedKeyRef.current = null;
    inFlightRef.current = null;
    setRefreshCounter((c) => c + 1);
  }, []);

  return {
    places,
    isLoading,
    error,
    lastUpdatedAt,
    refresh,
  };
}
