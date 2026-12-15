import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

async function loadTsModule(relPath) {
  const fullPath = path.join(projectRoot, relPath);
  assert.equal(fs.existsSync(fullPath), true, `Expected module to exist: ${relPath}`);
  const source = fs.readFileSync(fullPath, 'utf-8');
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
    fileName: fullPath,
  }).outputText;
  const dataUrl = `data:text/javascript;base64,${Buffer.from(transpiled, 'utf-8').toString('base64')}`;
  return import(dataUrl);
}

test('Transit Fallback: computeFallbackTransitSummary handles Chennai coverage, >2.5km metro walk, non-Chennai, and interstate', async () => {
  const { computeFallbackTransitSummary } = await loadTsModule('lib/redirects.ts');
  assert.equal(typeof computeFallbackTransitSummary, 'function');

  const refDate = new Date('2026-12-14T04:00:00Z'); // 09:30 IST

  // 1. Chennai Central -> Chennai Airport (both near CMRL stations)
  const chennaiDirect = computeFallbackTransitSummary({
    from: 'Chennai Central',
    to: 'Chennai Airport',
    fromLat: 13.0815,
    fromLon: 80.2728,
    toLat: 12.9808,
    toLon: 80.1636,
    distanceKm: 18.0,
    isInterstate: false,
    referenceDate: refDate,
  });

  assert.equal(chennaiDirect.inChennaiCoverage, true);
  assert.ok(chennaiDirect.nearestMetroOrigin);
  assert.ok(chennaiDirect.nearestMetroDest);
  assert.ok(chennaiDirect.metroCorridorStations.length >= 40);
  assert.ok(chennaiDirect.upcomingBus);
  assert.equal(chennaiDirect.busOnly.available, true);
  assert.equal(chennaiDirect.metroOnly.available, true);
  assert.equal(chennaiDirect.busPlusMetro.available, true);
  assert.ok((chennaiDirect.metroOnly.totalEtaMin ?? 0) > 0);
  assert.ok(chennaiDirect.fastestPublicMode);

  // 2. Velachery/Sholinganallur (>2.5 km from Metro) -> Chennai Airport: Metro-only unavailable, Bus + Metro available
  const feederCase = computeFallbackTransitSummary({
    from: 'Sholinganallur, Chennai',
    to: 'Chennai Airport',
    fromLat: 12.9010,
    fromLon: 80.2279,
    toLat: 12.9808,
    toLon: 80.1636,
    distanceKm: 17.5,
    isInterstate: false,
    referenceDate: refDate,
  });

  assert.equal(feederCase.inChennaiCoverage, true);
  assert.equal(feederCase.metroOnly.available, false);
  assert.ok(feederCase.metroOnly.unavailableReason && feederCase.metroOnly.unavailableReason.includes('2.5 km'));
  assert.equal(feederCase.busPlusMetro.available, true);

  // 3. Same nearest Metro station -> Metro-only unavailable
  const sameStation = computeFallbackTransitSummary({
    from: 'Central Station Gate 1',
    to: 'Central Station Gate 2',
    fromLat: 13.0816,
    fromLon: 80.2729,
    toLat: 13.0820,
    toLon: 80.2735,
    distanceKm: 0.4,
    isInterstate: false,
    referenceDate: refDate,
  });
  assert.equal(sameStation.metroOnly.available, false);
  assert.ok(sameStation.metroOnly.unavailableReason?.includes('same nearest metro station'));

  // 4. Non-Chennai intra-city (Delhi)
  const delhiCase = computeFallbackTransitSummary({
    from: 'Connaught Place, Delhi',
    to: 'Dwarka Sector 21, Delhi',
    fromLat: 28.6315,
    fromLon: 77.2167,
    toLat: 28.5522,
    toLon: 77.0588,
    distanceKm: 24.0,
    isInterstate: false,
    referenceDate: refDate,
  });
  assert.equal(delhiCase.inChennaiCoverage, false);
  assert.equal(delhiCase.nearestMetroOrigin, null);
  assert.equal(delhiCase.upcomingBus, null);
  assert.equal(delhiCase.busOnly.available, true);
  assert.equal(delhiCase.metroOnly.available, true);
  assert.equal(delhiCase.busPlusMetro.available, false);

  // 5. Interstate
  const interstateCase = computeFallbackTransitSummary({
    from: 'Chennai',
    to: 'Bengaluru',
    fromLat: 13.0827,
    fromLon: 80.2707,
    toLat: 12.9716,
    toLon: 77.5946,
    distanceKm: 345,
    isInterstate: true,
    referenceDate: refDate,
  });
  assert.equal(interstateCase.inChennaiCoverage, false);
  assert.equal(interstateCase.busOnly.available, false);
  assert.equal(interstateCase.metroOnly.available, false);
  assert.equal(interstateCase.busPlusMetro.available, false);
});

test('Mode Colors: getLeafletModeColors returns distinct light/dark colors for Metro vs Bus', async () => {
  const { getLeafletModeColors, getModeStyle } = await loadTsModule('lib/mode-colors.ts');

  const light = getLeafletModeColors('light');
  const dark = getLeafletModeColors('dark');

  assert.notEqual(light.metroBlue, light.bus);
  assert.notEqual(light.metroGreen, light.bus);
  assert.notEqual(dark.metroBlue, dark.bus);
  assert.notEqual(dark.metroGreen, dark.bus);
  assert.notEqual(light.metroBlue, dark.metroBlue);

  assert.equal(getModeStyle('Metro').mode, 'metro');
  assert.equal(getModeStyle('Bus').mode, 'bus');
  assert.equal(getModeStyle('bus_plus_metro').mode, 'combo');
});

test('Palette Removal: no palette imports, files, or color-picker UI remain', () => {
  assert.equal(fs.existsSync(path.join(projectRoot, 'lib', 'palette.ts')), false);
  assert.equal(fs.existsSync(path.join(projectRoot, 'components', 'theme', 'palette-applier.tsx')), false);

  const providersSrc = fs.readFileSync(path.join(projectRoot, 'app', 'providers.tsx'), 'utf-8');
  assert.equal(providersSrc.includes('PaletteApplier'), false);
  assert.equal(providersSrc.includes('palette'), false);

  const prefsSrc = fs.readFileSync(path.join(projectRoot, 'components', 'profile', 'preferences-form.tsx'), 'utf-8');
  assert.equal(prefsSrc.includes('paletteId'), false);
  assert.equal(prefsSrc.includes('COLOR_PALETTES'), false);
  assert.equal(prefsSrc.includes('PALETTE_PREVIEW_CLASSES'), false);
});

test('Perf & UI Static Audit: 0ms skeleton, no motion.div layout, split Leaflet effects, distinct Metro/Bus cards', () => {
  const resultsPage = fs.readFileSync(path.join(projectRoot, 'app', 'results', 'page.tsx'), 'utf-8');
  assert.equal(/setTimeout\s*\([^)]*400/.test(resultsPage), false, 'results/page.tsx must not have 400ms loader delay');
  assert.equal(/<motion\.div[^>]*\blayout\b/.test(resultsPage), false, 'results/page.tsx must not use motion.div layout');
  assert.ok(resultsPage.includes('TransitComparisonCard'));
  assert.ok(resultsPage.includes('MetroRouteSvg'));

  const leafletMap = fs.readFileSync(path.join(projectRoot, 'components', 'results', 'leaflet-map.tsx'), 'utf-8');
  assert.ok(leafletMap.includes('getLeafletModeColors'));
  assert.ok(leafletMap.includes('roadLayerRef'));
  assert.ok(leafletMap.includes('metroLayerRef'));
  assert.ok(leafletMap.includes('busLayerRef'));
  // Ensure map-init useEffect does not depend on polyline or tripLoading
  assert.ok(
    /setMapReadyTick\s*\([\s\S]*?\},\s*\[\s*from\s*,\s*to\s*,\s*fromLat\s*,\s*fromLon\s*,\s*toLat\s*,\s*toLon\s*\]\s*\)/.test(
      leafletMap
    ),
    'LeafletMap init useEffect must depend only on location props [from, to, fromLat, fromLon, toLat, toLon]'
  );

  const resultsList = fs.readFileSync(path.join(projectRoot, 'components', 'results', 'results-list.tsx'), 'utf-8');
  assert.equal(resultsList.includes('border-blue-500'), false, 'results-list.tsx must not use border-blue-500 for both Metro and Bus');
  assert.ok(resultsList.includes('text-mode-metro'));
  assert.ok(resultsList.includes('text-mode-bus'));
  assert.ok(resultsList.includes('React.memo'));

  const searchBar = fs.readFileSync(path.join(projectRoot, 'components', 'home', 'search-bar.tsx'), 'utf-8');
  assert.ok(searchBar.includes('/health'));
  assert.ok(searchBar.includes('sessionStorage'));
});

test('Metro SVG Contract: >= 12px labels, Blue/Green lines, Central/Alandur interchanges, semantic tokens', () => {
  const svgSrc = fs.readFileSync(path.join(projectRoot, 'components', 'results', 'metro-route-svg.tsx'), 'utf-8');
  assert.ok(svgSrc.includes('Wimco Nagar Depot'));
  assert.ok(svgSrc.includes('Chennai Airport'));
  assert.ok(svgSrc.includes('Central Metro'));
  assert.ok(svgSrc.includes('Alandur'));
  assert.ok(svgSrc.includes('St. Thomas Mount'));
  assert.ok(svgSrc.includes('--metro-blue-line'));
  assert.ok(svgSrc.includes('--metro-green-line'));
  assert.equal(svgSrc.includes('bg-slate-900'), false);
  assert.equal(svgSrc.includes('text-white'), false);

  const fontSizeMatches = [...svgSrc.matchAll(/fontSize\s*=\s*\{?\s*(\d+)\s*\}?/g)];
  assert.ok(fontSizeMatches.length > 0, 'Expected explicit fontSize props on SVG text labels');
  for (const m of fontSizeMatches) {
    const size = Number(m[1]);
    assert.ok(size >= 12, `SVG text fontSize must be >= 12, got ${size}`);
  }
});

test('Metro SVG Station Matching: backend numeric stationIds/names map without substring collisions', async () => {
  const svgSrc = fs.readFileSync(path.join(projectRoot, 'components', 'results', 'metro-route-svg.tsx'), 'utf-8');
  const startIdx = svgSrc.indexOf('interface SchematicStation');
  const endIdx = svgSrc.indexOf('function buildGraphEdges');
  assert.ok(startIdx > 0 && endIdx > startIdx);
  const helperSlice = svgSrc
    .slice(startIdx, endIdx)
    .replace(/GraphQLMetroStationSummary\s*\|\s*GraphQLMetroCorridorNode/g, '{ stationId: string; name: string }')
    + '\nexport { buildSchematicLayout, matchSchematicKey };';
  const transpiled = ts.transpileModule(helperSlice, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const mod = await import(`data:text/javascript;base64,${Buffer.from(transpiled, 'utf-8').toString('base64')}`);
  const { stations, blueKeys, greenKeys, byKey } = mod.buildSchematicLayout();

  // Verify Alandur & Central Metro interchanges remain intact and Green Line has 17 unique stations
  assert.equal(blueKeys.length, 26);
  assert.equal(greenKeys.length, 17);
  assert.equal(new Set(greenKeys).size, 17, 'greenKeys must not contain duplicate station keys');
  assert.equal(byKey['alandur'].isInterchange, true, 'Alandur must retain isInterchange: true');
  assert.deepEqual(byKey['alandur'].lines, ['Blue', 'Green'], 'Alandur must retain Blue & Green lines');
  assert.equal(byKey['central-metro'].isInterchange, true, 'Central Metro must retain isInterchange: true');
  assert.deepEqual(byKey['central-metro'].lines, ['Blue', 'Green']);

  // Backend CMRL station IDs and names that are prefixes/substrings of other stations
  const collisionProbes = [
    { stationId: '141', name: 'Wimco Nagar Depot', expectedKey: 'wimco-depot' },
    { stationId: '142', name: 'Wimco Nagar', expectedKey: 'wimco-nagar' },
    { stationId: '143', name: 'Thiruvottriyur', expectedKey: 'thiruvottriyur' },
    { stationId: '144', name: 'Thiruvottriyur Theradi', expectedKey: 'theradi' },
    { stationId: '147', name: 'New Washermanpet', expectedKey: 'new-washermanpet' },
    { stationId: '101', name: 'Washermanpet', expectedKey: 'washermanpet' },
  ];
  for (const probe of collisionProbes) {
    const matchedKey = mod.matchSchematicKey({ stationId: probe.stationId, name: probe.name }, stations);
    assert.equal(
      matchedKey,
      probe.expectedKey,
      `Station ${probe.name} (${probe.stationId}) mapped to '${matchedKey}' instead of '${probe.expectedKey}'`
    );
  }
});

test('Transit Fallback Night Service: metroOnly waitMin reflects closed-hours wait instead of 4 min', async () => {
  const { computeFallbackTransitSummary } = await loadTsModule('lib/redirects.ts');
  const midnightIst = new Date('2026-12-14T18:35:00Z'); // 00:05 IST
  const res = computeFallbackTransitSummary({
    from: 'Central Metro',
    to: 'Chennai Airport',
    fromLat: 13.0815,
    fromLon: 80.2730,
    toLat: 12.9810,
    toLon: 80.1643,
    distanceKm: 18.2,
    isInterstate: false,
    referenceDate: midnightIst,
  });
  assert.equal(res.metroOnly.available, true);
  assert.ok(
    (res.metroOnly.waitMin ?? 0) >= 240,
    `At 00:05 IST (next train 05:00 AM), expected metroOnly.waitMin >= 240, got ${res.metroOnly.waitMin}`
  );
});
