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

test('parseFilterParam handles all 7 modes, singular aliases, case-insensitivity, and fallback', async () => {
  const { parseFilterParam } = await loadTsModule('lib/ride-filters.ts');

  const cases = [
    ['fastest', 'fastest'],
    ['cheapest', 'cheapest'],
    ['eco', 'eco'],
    ['public', 'public'],
    ['cars', 'cars'],
    ['bikes', 'bikes'],
    ['autos', 'autos'],
    // Singular aliases
    ['car', 'cars'],
    ['bike', 'bikes'],
    ['auto', 'autos'],
    // Case-insensitivity and whitespace trimming
    ['FASTEST', 'fastest'],
    ['  Cheapest ', 'cheapest'],
    ['  EcO  ', 'eco'],
    ['PUBLIC', 'public'],
    ['  CaRs ', 'cars'],
    ['Car', 'cars'],
    ['BiKe', 'bikes'],
    ['  AUTO ', 'autos'],
    // Invalid / null / undefined fallback
    [null, 'fastest'],
    [undefined, 'fastest'],
    ['', 'fastest'],
    ['   ', 'fastest'],
    ['helicopter', 'fastest'],
    ['trucks', 'fastest'],
  ];

  for (const [input, expected] of cases) {
    assert.equal(
      parseFilterParam(input),
      expected,
      `parseFilterParam(${JSON.stringify(input)}) should return ${expected}`
    );
  }
});

test('applyRideFilter enforces word-boundary matching, public exclusion, sorting, tie-breaking, and non-mutation', async () => {
  const { applyRideFilter, isCar, isBike, isAuto } = await loadTsModule('lib/ride-filters.ts');

  const sampleRides = [
    { id: '1', service: 'Uber', type: 'Automatic Sedan', estimated_time: 14, estimated_price: 220, eco_friendly: false, is_public: false, operator: 'Uber Premier' },
    { id: '2', service: 'AutoCab', type: 'Sedan', estimated_time: 14, estimated_price: 190, eco_friendly: false, is_public: false, operator: 'AutoCab Express' },
    { id: '3', service: 'Ola', type: 'Mini', estimated_time: 16, estimated_price: 160, eco_friendly: false, is_public: false, operator: 'Ola Mini' },
    { id: '4', service: 'Rapido', type: 'Bike', estimated_time: 10, estimated_price: 70, eco_friendly: true, is_public: false, operator: 'Rapido Bike' },
    { id: '5', service: 'Bounce', type: 'Scooty', estimated_time: 10, estimated_price: 65, eco_friendly: true, is_public: false, operator: 'Two-Wheeler EV' },
    { id: '6', service: 'Ola', type: 'Auto', estimated_time: 13, estimated_price: 120, eco_friendly: false, is_public: false, operator: 'Ola Auto' },
    { id: '7', service: 'Namma Yatri', type: 'Auto', estimated_time: 12, estimated_price: 115, eco_friendly: false, is_public: false, operator: 'Namma Yatri Auto' },
    { id: '8', service: 'Local', type: 'Tuk', estimated_time: 13, estimated_price: 115, eco_friendly: false, is_public: false, operator: 'E-Rickshaw' },
    { id: '9', service: 'Metro', type: 'Public', estimated_time: 9, estimated_price: 30, eco_friendly: true, is_public: true, operator: 'CMRL' },
    { id: '10', service: 'Bus', type: 'Public', estimated_time: 25, estimated_price: 15, eco_friendly: true, is_public: true, operator: 'MTC' },
    // Public type edge-case with car/auto keywords in operator or is_public=false + type='Public'
    { id: '11', service: 'Feeder', type: 'Public', estimated_time: 20, estimated_price: 20, eco_friendly: true, is_public: false, operator: 'Metro Auto Feeder' },
  ];

  const frozenCopy = Object.freeze(sampleRides.map((r) => Object.freeze({ ...r })));
  const originalOrder = sampleRides.map((r) => r.id);

  // Word-boundary matcher checks
  assert.equal(isCar(sampleRides[0]), true, 'Automatic Sedan must match cars');
  assert.equal(isAuto(sampleRides[0]), false, 'Automatic Sedan must NOT match autos');
  assert.equal(isCar(sampleRides[1]), true, 'AutoCab must match cars');
  assert.equal(isAuto(sampleRides[1]), false, 'AutoCab must NOT match autos');

  assert.equal(isBike(sampleRides[3]), true, 'Rapido Bike must match bikes');
  assert.equal(isBike(sampleRides[4]), true, 'Scooty / Two-Wheeler EV must match bikes');
  assert.equal(isAuto(sampleRides[5]), true, 'Ola Auto must match autos');
  assert.equal(isAuto(sampleRides[6]), true, 'Namma Yatri Auto must match autos');
  assert.equal(isAuto(sampleRides[7]), true, 'Tuk / E-Rickshaw must match autos');

  // Public items excluded from cars/bikes/autos even if type='Public' with is_public=false
  assert.equal(isCar(sampleRides[8]), false);
  assert.equal(isCar(sampleRides[10]), false);
  assert.equal(isAuto(sampleRides[10]), false);
  assert.equal(isBike(sampleRides[10]), false);

  // Cars: sorted by price asc, tie-break time asc
  const cars = applyRideFilter(frozenCopy, 'cars');
  assert.deepEqual(cars.map((r) => r.id), ['3', '2', '1']);

  // Bikes: price asc (id 5 at 65 before id 4 at 70)
  const bikes = applyRideFilter(frozenCopy, 'bikes');
  assert.deepEqual(bikes.map((r) => r.id), ['5', '4']);

  // Autos: price asc, tie-break time asc (id 7: 115/12min, id 8: 115/13min, id 6: 120/13min)
  const autos = applyRideFilter(frozenCopy, 'autos');
  assert.deepEqual(autos.map((r) => r.id), ['7', '8', '6']);

  // Fastest: !is_public, sorted by time asc, tie-break price asc
  // Note: sampleRides[10] has is_public=false so fastest excludes is_public=true (9, 10)
  const fastest = applyRideFilter(frozenCopy, 'fastest');
  assert.equal(fastest.some((r) => r.is_public), false);
  // Ties at 10 min: id 5 (65) before id 4 (70); ties at 13 min: id 8 (115) before id 6 (120); ties at 14 min: id 2 (190) before id 1 (220)
  assert.deepEqual(fastest.map((r) => r.id), ['5', '4', '7', '8', '6', '2', '1', '3', '11']);

  // Cheapest: !is_public, sorted by price asc, tie-break time asc
  const cheapest = applyRideFilter(frozenCopy, 'cheapest');
  assert.equal(cheapest.some((r) => r.is_public), false);
  assert.deepEqual(cheapest.map((r) => r.id), ['11', '5', '4', '7', '8', '6', '3', '2', '1']);

  // Eco: eco_friendly === true
  const eco = applyRideFilter(frozenCopy, 'eco');
  assert.deepEqual(eco.map((r) => r.id), ['4', '5', '9', '10', '11']);

  // Public: is_public === true
  const pub = applyRideFilter(frozenCopy, 'public');
  assert.deepEqual(pub.map((r) => r.id), ['9', '10']);

  // Non-mutation verification
  assert.deepEqual(frozenCopy.map((r) => r.id), originalOrder);
});

test('applyRideFilter partitions computeFallbackRideOptions catalog cleanly across Cars, Bikes, Autos, Public', async () => {
  const { applyRideFilter } = await loadTsModule('lib/ride-filters.ts');
  const { computeFallbackRideOptions } = await loadTsModule('lib/redirects.ts');

  const fallbackRides = computeFallbackRideOptions({
    from: 'Chennai Central',
    to: 'Chennai Airport',
    distanceKm: 18.0,
    referenceDate: new Date('2026-12-14T08:00:00Z'),
  });

  assert.equal(fallbackRides.length, 9);
  const cars = applyRideFilter(fallbackRides, 'cars');
  const bikes = applyRideFilter(fallbackRides, 'bikes');
  const autos = applyRideFilter(fallbackRides, 'autos');
  const pub = applyRideFilter(fallbackRides, 'public');

  assert.equal(cars.length, 4, 'Expected 4 car options (Ola Mini, UberX, Prime Sedan, UberXL)');
  assert.equal(bikes.length, 1, 'Expected 1 bike option (Rapido Bike)');
  assert.equal(autos.length, 2, 'Expected 2 auto options (Ola Auto, Namma Yatri Auto)');
  assert.equal(pub.length, 2, 'Expected 2 public transit options (Metro, Bus)');
  assert.equal(cars.length + bikes.length + autos.length + pub.length, fallbackRides.length);

  for (const list of [cars, bikes, autos]) {
    for (let i = 1; i < list.length; i += 1) {
      const prev = list[i - 1];
      const curr = list[i];
      assert.ok(
        prev.estimated_price < curr.estimated_price ||
          (prev.estimated_price === curr.estimated_price && prev.estimated_time <= curr.estimated_time),
        `Expected ascending price/time sort, got ${prev.estimated_price}/${prev.estimated_time} before ${curr.estimated_price}/${curr.estimated_time}`
      );
    }
  }
});

test('UI & page integration contracts wire FilterType and Cars/Bikes/Autos cleanly', () => {
  const filterBarSrc = fs.readFileSync(path.join(projectRoot, 'components', 'results', 'filter-bar.tsx'), 'utf-8');
  assert.match(filterBarSrc, /import\s*\{\s*FilterType\s*\}\s*from\s*['"]@\/lib\/ride-filters['"]/);
  assert.match(filterBarSrc, /activeFilter:\s*FilterType/);
  assert.match(filterBarSrc, /setActiveFilter:\s*\(filter:\s*FilterType\)\s*=>\s*void/);
  for (const chip of ['Fastest', 'Cheapest', 'Eco-friendly', 'Cars', 'Bikes', 'Autos', 'Public']) {
    assert.equal(filterBarSrc.includes(chip), true, `filter-bar.tsx must render "${chip}" option`);
  }
  for (const mode of ["'cars'", "'bikes'", "'autos'", "'fastest'", "'cheapest'", "'eco'", "'public'"]) {
    assert.equal(filterBarSrc.includes(mode), true, `filter-bar.tsx must handle ${mode}`);
  }

  const resultsListSrc = fs.readFileSync(path.join(projectRoot, 'components', 'results', 'results-list.tsx'), 'utf-8');
  assert.match(resultsListSrc, /import\s*\{[^}]*applyRideFilter[^}]*FilterType[^}]*\}\s*from\s*['"]@\/lib\/ride-filters['"]/);
  assert.match(resultsListSrc, /interface\s+ResultsListProps\s*\{[\s\S]*?filter:\s*FilterType;/);
  assert.match(resultsListSrc, /interface\s+RideOptionCardProps\s*\{[\s\S]*?filter:\s*FilterType;/);
  assert.match(resultsListSrc, /applyRideFilter\s*\(\s*source\s*,\s*filter\s*\)/);

  const resultsPageSrc = fs.readFileSync(path.join(projectRoot, 'app', 'results', 'page.tsx'), 'utf-8');
  assert.match(resultsPageSrc, /import\s*\{\s*FilterType\s*,\s*parseFilterParam\s*\}\s*from\s*['"]@\/lib\/ride-filters['"]/);
  assert.match(resultsPageSrc, /useState<FilterType>\(\(\)\s*=>\s*parseFilterParam\(filterParam\)\)/);
  assert.match(resultsPageSrc, /useEffect\(\(\)\s*=>\s*\{\s*setActiveFilter\(parseFilterParam\(filterParam\)\);\s*\},\s*\[filterParam\]\)/);

  const rideOptionsSrc = fs.readFileSync(path.join(projectRoot, 'components', 'home', 'ride-options.tsx'), 'utf-8');
  assert.match(rideOptionsSrc, /import\s*\{\s*FilterType\s*\}\s*from\s*['"]@\/lib\/ride-filters['"]/);
  assert.match(rideOptionsSrc, /filter:\s*FilterType/);
  assert.equal(rideOptionsSrc.includes("filter: 'cars'"), true);
  assert.equal(rideOptionsSrc.includes("filter: 'bikes'"), true);
  assert.equal(rideOptionsSrc.includes("filter: 'public'"), true);
  assert.equal(rideOptionsSrc.includes("filter: 'eco'"), true);

  const mockDataSrc = fs.readFileSync(path.join(projectRoot, 'lib', 'mock-data.tsx'), 'utf-8');
  assert.match(mockDataSrc, /import\s*\{\s*FilterType\s*,\s*isAuto\s*,\s*isBike\s*,\s*isCar\s*\}\s*from\s*['"]@\/lib\/ride-filters['"]/);
  assert.match(mockDataSrc, /filterRideOptions\s*=\s*\(\s*filter:\s*FilterType\s*\)\s*:\s*RideOption\[\]/);
  assert.equal(mockDataSrc.includes("case 'cars':"), true);
  assert.equal(mockDataSrc.includes("case 'bikes':"), true);
  assert.equal(mockDataSrc.includes("case 'autos':"), true);
});
