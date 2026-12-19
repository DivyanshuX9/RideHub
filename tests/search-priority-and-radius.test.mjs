import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

function readProjectFile(relPath) {
  const fullPath = path.join(projectRoot, relPath);
  assert.equal(fs.existsSync(fullPath), true, `Expected file to exist: ${relPath}`);
  return fs.readFileSync(fullPath, 'utf-8');
}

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

test('M4 Runtime: matchSavedLocations prioritizes exact/prefix/substring label & address matches', async () => {
  const { matchSavedLocations } = await loadTsModule('lib/saved-location-search.ts');
  assert.equal(typeof matchSavedLocations, 'function');

  const locations = [
    {
      id: 'loc-1',
      user_id: 'u1',
      label: 'Office',
      address: 'Guindy Industrial Estate, Chennai',
      lat: 13.0068,
      lon: 80.2206,
      is_primary: false,
    },
    {
      id: 'loc-2',
      user_id: 'u1',
      label: 'Home',
      address: 'Adyar, Chennai, Tamil Nadu',
      lat: 13.0067,
      lon: 80.2572,
      is_primary: true,
    },
    {
      id: 'loc-3',
      user_id: 'u1',
      label: 'Branch Office North',
      address: 'Anna Nagar, Chennai',
      lat: 13.085,
      lon: 80.2101,
      is_primary: false,
    },
    {
      id: 'loc-4',
      user_id: 'u1',
      label: 'Gym',
      address: 'Near Old Office Road, T Nagar, Chennai',
      lat: 13.0418,
      lon: 80.2341,
      is_primary: false,
    },
  ];

  // Empty query returns all with primary first
  const all = matchSavedLocations(locations, '');
  assert.equal(all.length, 4);
  assert.equal(all[0].id, 'loc-2', 'Primary location must come first on empty query');

  // Exact label "Office" ranks first ahead of "Branch Office North" and address match "Near Old Office Road"
  const officeMatches = matchSavedLocations(locations, 'Office');
  assert.equal(officeMatches.length, 3);
  assert.equal(officeMatches[0].id, 'loc-1', 'Exact label match "Office" must rank first');
  assert.equal(officeMatches[1].id, 'loc-3', 'Label substring "Branch Office North" ranks before address-only match');
  assert.equal(officeMatches[2].id, 'loc-4', 'Address match comes after label matches');

  // Case-insensitive "home"
  const homeMatches = matchSavedLocations(locations, '  home ');
  assert.equal(homeMatches.length, 1);
  assert.equal(homeMatches[0].id, 'loc-2');

  // Address substring "Adyar"
  const adyarMatches = matchSavedLocations(locations, 'Adyar');
  assert.equal(adyarMatches.length, 1);
  assert.equal(adyarMatches[0].id, 'loc-2');

  // Multi-token match across label + address
  const tokenMatches = matchSavedLocations(locations, 'office guindy');
  assert.equal(tokenMatches.length, 1);
  assert.equal(tokenMatches[0].id, 'loc-1');

  // Non-matching query
  assert.deepEqual(matchSavedLocations(locations, 'Nonexistent Place XYZ'), []);
});

test('M4 Runtime: resolveSearchCenter prefers browserCoords, then primary saved, then first saved', async () => {
  const { resolveSearchCenter } = await loadTsModule('lib/saved-location-search.ts');
  assert.equal(typeof resolveSearchCenter, 'function');

  const saved = [
    { id: '1', user_id: 'u1', label: 'Gym', address: 'T Nagar', lat: 13.04, lon: 80.23, is_primary: false },
    { id: '2', user_id: 'u1', label: 'Home', address: 'Adyar', lat: 13.0067, lon: 80.2572, is_primary: true },
  ];

  // Browser coords win when finite
  assert.deepEqual(
    resolveSearchCenter({ lat: 13.0827, lon: 80.2707 }, saved),
    { lat: 13.0827, lon: 80.2707 }
  );

  // Fallback to primary saved location when browser coords missing or non-finite
  assert.deepEqual(resolveSearchCenter(null, saved), { lat: 13.0067, lon: 80.2572 });
  assert.deepEqual(resolveSearchCenter(undefined, saved), { lat: 13.0067, lon: 80.2572 });
  assert.deepEqual(resolveSearchCenter({ lat: Number.NaN, lon: 80.27 }, saved), { lat: 13.0067, lon: 80.2572 });

  // Fallback to first saved location when none is primary
  const noPrimary = [
    { id: '1', user_id: 'u1', label: 'Office', address: 'Guindy', lat: 13.0068, lon: 80.2206, is_primary: false },
    { id: '2', user_id: 'u1', label: 'Gym', address: 'T Nagar', lat: 13.04, lon: 80.23, is_primary: false },
  ];
  assert.deepEqual(resolveSearchCenter(null, noPrimary), { lat: 13.0068, lon: 80.2206 });

  // Undefined when nothing available
  assert.equal(resolveSearchCenter(null, []), undefined);
});

test('M4 Runtime: mergeSavedAndGeocodeResults puts saved first and deduplicates nearby/matching geocode items', async () => {
  const { mergeSavedAndGeocodeResults } = await loadTsModule('lib/saved-location-search.ts');
  assert.equal(typeof mergeSavedAndGeocodeResults, 'function');

  const savedMatches = [
    {
      id: 'loc-office',
      user_id: 'u1',
      label: 'Office',
      address: 'Guindy Industrial Estate, Chennai',
      lat: 13.0068,
      lon: 80.2206,
      is_primary: true,
    },
  ];

  const geocodeResults = [
    // Near-duplicate coords (~20m) & matching address -> deduplicated
    {
      place_id: 'photon:1',
      display_name: 'Guindy Industrial Estate, Chennai, Tamil Nadu',
      lat: '13.0069',
      lon: '80.2207',
      distance_km: 1.2,
      scope: 'local',
    },
    // Exact display_name duplicate -> deduplicated
    {
      place_id: 'photon:2',
      display_name: '  guindy industrial estate, chennai ',
      lat: '13.0200',
      lon: '80.2400',
      distance_km: 3.1,
      scope: 'local',
    },
    // Distinct result -> preserved after saved match
    {
      place_id: 'photon:3',
      display_name: 'Chennai International Airport, Meenambakkam',
      lat: '12.9941',
      lon: '80.1709',
      distance_km: 6.4,
      scope: 'local',
    },
  ];

  const merged = mergeSavedAndGeocodeResults(savedMatches, geocodeResults);
  assert.equal(merged.length, 2, `Expected 1 saved + 1 distinct geocode result, got ${JSON.stringify(merged)}`);
  assert.equal(merged[0].isSaved, true);
  assert.equal(merged[0].savedLabel, 'Office');
  assert.equal(merged[0].place_id, 'saved:loc-office');
  assert.equal(merged[0].display_name, 'Guindy Industrial Estate, Chennai');
  assert.equal(merged[0].lat, '13.0068');
  assert.equal(merged[0].lon, '80.2206');

  assert.equal(merged[1].place_id, 'photon:3');
  assert.equal(Boolean(merged[1].isSaved), false);
});

test('M4 Contracts: useNominatim supports 220ms debounce, scope/distance_km, and local-first sorting', () => {
  const hookSrc = readProjectFile('hooks/use-nominatim.ts');
  assert.match(hookSrc, /export\s+function\s+useNominatim\s*\(\s*query:\s*string,\s*enabled\s*=\s*true,\s*userCoords\?:\s*\{\s*lat:\s*number;\s*lon:\s*number\s*\}/);
  assert.ok(hookSrc.includes('distance_km?: number'));
  assert.ok(hookSrc.includes("scope?: 'local' | 'global'") || hookSrc.includes('scope?: "local" | "global"'));
  assert.ok(hookSrc.includes('isSaved?: boolean'));
  assert.ok(hookSrc.includes('savedLabel?: string'));
  assert.match(hookSrc, /,\s*220\s*\)/, 'useNominatim debounce should be reduced to 220ms');
  assert.ok(hookSrc.includes("scope === 'local'") || hookSrc.includes('scope === "local"'),
    'useNominatim must keep local-scoped results prioritized ahead of global results');
});

test('M4 Contracts: SearchBar, results/page, MapView & LeafletMap wire saved-location-first & 50km center safely', () => {
  const searchBarSrc = readProjectFile('components/home/search-bar.tsx');
  assert.ok(searchBarSrc.includes('useProfile'), 'SearchBar must read savedLocations from useProfile()');
  assert.ok(searchBarSrc.includes('matchSavedLocations'));
  assert.ok(searchBarSrc.includes('resolveSearchCenter'));
  assert.ok(searchBarSrc.includes('mergeSavedAndGeocodeResults'));
  assert.ok(searchBarSrc.includes('Saved'), 'SearchBar dropdown must render a Saved badge');
  assert.ok(searchBarSrc.includes('distance_km'), 'SearchBar dropdown must display distance_km when present');
  // Must retain /health + sessionStorage warmup contract
  assert.ok(searchBarSrc.includes('/health'));
  assert.ok(searchBarSrc.includes('sessionStorage'));
  // To dropdown should open when savedLocations.length > 0 even before 2 chars
  assert.match(searchBarSrc, /savedLocations\.length\s*>\s*0/);

  const resultsPageSrc = readProjectFile('app/results/page.tsx');
  assert.ok(resultsPageSrc.includes('useProfile'));
  assert.ok(resultsPageSrc.includes('matchSavedLocations'));
  assert.ok(resultsPageSrc.includes('resolveSearchCenter'));
  assert.ok(resultsPageSrc.includes('fallbackCenterLat'));
  assert.ok(resultsPageSrc.includes('fallbackCenterLon'));

  const mapViewSrc = readProjectFile('components/results/map-view.tsx');
  assert.ok(mapViewSrc.includes('fallbackCenterLat'));
  assert.ok(mapViewSrc.includes('fallbackCenterLon'));

  const leafletMapSrc = readProjectFile('components/results/leaflet-map.tsx');
  assert.ok(leafletMapSrc.includes('fallbackCenterLat'));
  assert.ok(leafletMapSrc.includes('fallbackCenterLon'));
  assert.ok(leafletMapSrc.includes('useRef'), 'LeafletMap must use a ref for fallbackCenter to preserve init deps');
  assert.ok(
    /setMapReadyTick\s*\([\s\S]*?\},\s*\[\s*from\s*,\s*to\s*,\s*fromLat\s*,\s*fromLon\s*,\s*toLat\s*,\s*toLon\s*\]\s*\)/.test(
      leafletMapSrc
    ),
    'LeafletMap init useEffect dependency array must remain strictly [from, to, fromLat, fromLon, toLat, toLon]'
  );
});
