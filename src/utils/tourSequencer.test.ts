import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adjustStopDwell,
  buildGoogleMapsWalkingUrl,
  buildHalfDaySequence,
  computeSchedule,
  estimateWalkMinutes,
  formatClockMinutes,
  formatDistance,
  formatDuration,
  optimizeStopOrderTwoOpt,
  reorderStops,
} from './tourSequencer';
import type { DiscoveredPlace, LatLng, TourStop } from '../types/tour';

const ANCHOR: LatLng = { lat: 38.7117, lng: -9.1367 };

function makePlace(
  id: string,
  name: string,
  category: 'landmark' | 'cafe' | 'viewpoint',
  lat: number,
  lng: number,
  rating = 4.6,
  reviews = 500,
  openNow: boolean | null = true
): DiscoveredPlace {
  return {
    id,
    name,
    category,
    address: 'Central District',
    location: { lat, lng },
    rating,
    userRatingCount: reviews,
    googleMapsURI: `https://maps.google.com/?cid=${id}`,
    openNow,
    primaryTypeLabel: category,
    businessStatus: 'OPERATIONAL',
    defaultDwellMin: category === 'landmark' ? 30 : category === 'cafe' ? 25 : 18,
  };
}

const SAMPLE_POOL: DiscoveredPlace[] = [
  makePlace('l1', 'Old Cathedral', 'landmark', 38.7099, -9.1331, 4.7, 3200),
  makePlace('l2', 'Hilltop Castle', 'landmark', 38.7139, -9.1334, 4.8, 5400),
  makePlace('l3', 'Riverfront Arch', 'landmark', 38.7078, -9.1366, 4.7, 4100),
  makePlace('v1', 'Sun Terrace Overlook', 'viewpoint', 38.7118, -9.1299, 4.8, 2800),
  makePlace('v2', 'West Ridge Belvedere', 'viewpoint', 38.7151, -9.1444, 4.7, 1900),
  makePlace('c1', 'Roastery Corner', 'cafe', 38.7112, -9.1349, 4.7, 920),
  makePlace('c2', 'Courtyard Espresso', 'cafe', 38.7134, -9.1381, 4.6, 610),
  makePlace('c3', 'Closed Bakery', 'cafe', 38.7115, -9.1362, 4.9, 1200, false),
];

test('estimateWalkMinutes scales correctly across paces', () => {
  const relaxed = estimateWalkMinutes(1500, 'relaxed');
  const steady = estimateWalkMinutes(1500, 'steady');
  const brisk = estimateWalkMinutes(1500, 'brisk');
  assert.ok(relaxed > steady);
  assert.ok(steady > brisk);
});

test('buildHalfDaySequence respects tighter vs longer time budgets', () => {
  const shortWalk = buildHalfDaySequence({
    anchor: ANCHOR,
    candidates: SAMPLE_POOL,
    budgetMinutes: 90,
    pace: 'steady',
    enabledCategories: ['landmark', 'cafe', 'viewpoint'],
    returnToStart: false,
    preferOpenNow: true,
  });

  const longWalk = buildHalfDaySequence({
    anchor: ANCHOR,
    candidates: SAMPLE_POOL,
    budgetMinutes: 240,
    pace: 'steady',
    enabledCategories: ['landmark', 'cafe', 'viewpoint'],
    returnToStart: false,
    preferOpenNow: true,
  });

  assert.ok(shortWalk.length >= 2);
  assert.ok(longWalk.length > shortWalk.length);

  const shortSchedule = computeSchedule(ANCHOR, shortWalk, 90, 'steady', '09:30', false);
  assert.ok(shortSchedule.totalElapsedMin <= 95);

  // Closed place excluded when preferOpenNow is true
  assert.equal(
    longWalk.some((s) => s.place.id === 'c3'),
    false
  );
});

test('buildHalfDaySequence balances landmarks, cafes, and viewpoints', () => {
  const stops = buildHalfDaySequence({
    anchor: ANCHOR,
    candidates: SAMPLE_POOL,
    budgetMinutes: 180,
    pace: 'steady',
    enabledCategories: ['landmark', 'cafe', 'viewpoint'],
    returnToStart: false,
    preferOpenNow: true,
  });

  const categories = new Set(stops.map((s) => s.place.category));
  assert.equal(categories.has('landmark'), true);
  assert.equal(categories.has('cafe'), true);
  assert.equal(categories.has('viewpoint'), true);
});

test('optimizeStopOrderTwoOpt uncrosses a zigzag path', () => {
  const pNorth = makePlace('n', 'North', 'landmark', 38.720, -9.136);
  const pSouth = makePlace('s', 'South', 'viewpoint', 38.704, -9.136);
  const pMidNorth = makePlace('mn', 'Mid North', 'cafe', 38.716, -9.136);
  const crossed = [pNorth, pSouth, pMidNorth];
  const uncrossed = optimizeStopOrderTwoOpt(ANCHOR, crossed, false);

  const costBefore = computeSchedule(
    ANCHOR,
    crossed.map((p) => ({ place: p, dwellMin: 20, completed: false })),
    180,
    'steady',
    '10:00',
    false
  ).totalWalkMeters;

  const costAfter = computeSchedule(
    ANCHOR,
    uncrossed.map((p) => ({ place: p, dwellMin: 20, completed: false })),
    180,
    'steady',
    '10:00',
    false
  ).totalWalkMeters;

  assert.ok(costAfter <= costBefore);
});

test('computeSchedule applies live Google Routes legs and formats clock times', () => {
  const stops: TourStop[] = [
    { place: SAMPLE_POOL[0], dwellMin: 30, completed: false },
    { place: SAMPLE_POOL[5], dwellMin: 25, completed: false },
  ];

  const schedule = computeSchedule(ANCHOR, stops, 120, 'steady', '09:45', true, [
    { distanceMeters: 420, durationSeconds: 360, steps: [] },
    { distanceMeters: 310, durationSeconds: 240, steps: [] },
    { distanceMeters: 500, durationSeconds: 420, steps: [] },
  ]);

  assert.equal(schedule.usesLiveRoutes, true);
  assert.equal(schedule.totalWalkMeters, 1230);
  assert.equal(schedule.stops[0].arrivalClock, '09:51');
  assert.equal(schedule.stops[0].departureClock, '10:21');
  assert.equal(schedule.stops[1].arrivalClock, '10:25');
  assert.equal(schedule.stops[1].departureClock, '10:50');
  assert.equal(schedule.finishClock, '10:57');
  assert.equal(schedule.overBudgetMin, 0);
});

test('reorderStops and adjustStopDwell enforce bounds', () => {
  const stops: TourStop[] = [
    { place: SAMPLE_POOL[0], dwellMin: 15, completed: false },
    { place: SAMPLE_POOL[1], dwellMin: 85, completed: false },
  ];

  const reordered = reorderStops(stops, 0, 1);
  assert.equal(reordered[0].place.id, 'l2');

  const clampedLow = adjustStopDwell(stops, 0, -20);
  assert.equal(clampedLow[0].dwellMin, 10);

  const clampedHigh = adjustStopDwell(stops, 1, 20);
  assert.equal(clampedHigh[1].dwellMin, 90);
});

test('format helpers and walking URL builder return clean outputs', () => {
  assert.equal(formatClockMinutes(605), '10:05');
  assert.equal(formatDuration(135), '2h 15m');
  assert.equal(formatDuration(45), '45 min');
  assert.equal(formatDistance(1450), '1.5 km');
  assert.equal(formatDistance(350), '350 m');

  const url = buildGoogleMapsWalkingUrl(
    ANCHOR,
    [
      { place: SAMPLE_POOL[0], dwellMin: 30, completed: false },
      { place: SAMPLE_POOL[3], dwellMin: 20, completed: false },
    ],
    false
  );
  assert.ok(url.includes('travelmode=walking'));
  assert.ok(url.includes('waypoints='));
});

test('buildHalfDaySequence avoids stacking adjacent stops within 110m', () => {
  const twinViewpoint = makePlace(
    'v-twin',
    'Twin Overlook',
    'viewpoint',
    38.7119,
    -9.12995,
    4.9
  );
  const seq = buildHalfDaySequence({
    anchor: ANCHOR,
    candidates: [...SAMPLE_POOL, twinViewpoint],
    budgetMinutes: 240,
    pace: 'steady',
    enabledCategories: ['landmark', 'cafe', 'viewpoint'],
    returnToStart: true,
    preferOpenNow: false,
  });

  const hasV1 = seq.some((s) => s.place.id === 'v1');
  const hasTwin = seq.some((s) => s.place.id === 'v-twin');
  assert.equal(hasV1 && hasTwin, false);
});

