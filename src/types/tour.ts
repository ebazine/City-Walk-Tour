export type StopCategory = 'landmark' | 'cafe' | 'viewpoint';

export type WalkingPace = 'relaxed' | 'steady' | 'brisk';

export interface LatLng {
  lat: number;
  lng: number;
}

export interface AnchorPreset {
  id: string;
  label: string;
  neighborhood: string;
  city: string;
  location: LatLng;
}

export interface DiscoveredPlace {
  id: string;
  name: string;
  category: StopCategory;
  address: string;
  location: LatLng;
  rating: number | null;
  userRatingCount: number | null;
  googleMapsURI: string;
  openNow: boolean | null;
  primaryTypeLabel: string;
  businessStatus: string | null;
  defaultDwellMin: number;
}

export interface TourStop {
  place: DiscoveredPlace;
  dwellMin: number;
  completed: boolean;
}

export interface WalkingStep {
  instruction: string;
  distanceMeters: number;
}

export interface LiveWalkingLeg {
  distanceMeters: number;
  durationSeconds: number;
  steps: WalkingStep[];
}

export interface ScheduledStop extends TourStop {
  index: number;
  legFromPrevMeters: number;
  legFromPrevMin: number;
  arrivalMinFromStart: number;
  departureMinFromStart: number;
  arrivalClock: string;
  departureClock: string;
  isLiveLeg: boolean;
  stepsFromPrev: WalkingStep[];
}

export interface TourSchedule {
  stops: ScheduledStop[];
  returnLegMeters: number;
  returnLegMin: number;
  totalWalkMeters: number;
  totalWalkMin: number;
  totalDwellMin: number;
  totalElapsedMin: number;
  finishClock: string;
  remainingBudgetMin: number;
  overBudgetMin: number;
  usesLiveRoutes: boolean;
}

export interface GroundingSource {
  title: string;
  uri: string;
  placeId?: string;
  reviewSnippets: Array<{
    uri?: string;
    title?: string;
    text?: string;
  }>;
}

export interface GroundingBrief {
  markdown: string;
  sources: GroundingSource[];
  generatedAt: string;
}

export interface SavedWalkStopRef {
  placeId: string;
  name: string;
  category: StopCategory;
  dwellMin: number;
}

export interface SavedWalkRecord {
  id: string;
  savedAt: string;
  title: string;
  anchorName: string;
  anchorLocation: LatLng;
  budgetMinutes: number;
  pace: WalkingPace;
  startTime: string;
  returnToStart: boolean;
  categories: StopCategory[];
  stopRefs: SavedWalkStopRef[];
}
