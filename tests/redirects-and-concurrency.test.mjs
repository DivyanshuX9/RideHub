import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

function getAllSourceFiles(dir, exts = ['.ts', '.tsx', '.js', '.jsx']) {
  let files = [];
  if (!fs.existsSync(dir)) return files;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (['node_modules', '.next', '.git', 'out', 'android'].includes(entry.name)) continue;
      files = files.concat(getAllSourceFiles(fullPath, exts));
    } else if (entry.isFile() && exts.some((ext) => entry.name.endsWith(ext))) {
      files.push(fullPath);
    }
  }
  return files;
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

test('R4 Static Audit: No browser source file calls nominatim.openstreetmap.org directly', () => {
  const sourceDirs = ['app', 'components', 'hooks', 'lib'];
  const violations = [];
  for (const dir of sourceDirs) {
    for (const file of getAllSourceFiles(path.join(projectRoot, dir))) {
      const content = fs.readFileSync(file, 'utf-8');
      if (content.includes('nominatim.openstreetmap.org')) {
        violations.push(path.relative(projectRoot, file));
      }
    }
  }
  assert.equal(
    violations.length,
    0,
    `Direct browser calls to nominatim.openstreetmap.org found in: ${violations.join(', ')}`
  );
});

test('R1 Static Audit: leaflet-map.tsx neutralizes XSS in marker bindPopup using textContent', () => {
  const mapPath = path.join(projectRoot, 'components', 'results', 'leaflet-map.tsx');
  const content = fs.readFileSync(mapPath, 'utf-8');

  // Must not pass raw `from` or `to` directly to bindPopup(...)
  assert.equal(
    /\.bindPopup\s*\(\s*(from|to)\s*\)/.test(content),
    false,
    'leaflet-map.tsx must not pass raw from/to strings directly into bindPopup()'
  );
  // Must construct safe DOM element textContent for popup labels
  assert.equal(
    content.includes('.textContent'),
    true,
    'leaflet-map.tsx must assign popup label via .textContent on a DOM element'
  );
});

test('R2 Redirects: Uber, Ola, Rapido, Namma Yatri, and Google Maps Transit URLs encode trip details with https://', async () => {
  const { buildProviderRedirectUrl, getRedirectLabel } = await loadTsModule('lib/redirects.ts');
  assert.equal(typeof buildProviderRedirectUrl, 'function');
  assert.equal(typeof getRedirectLabel, 'function');

  const trip = {
    from: 'Connaught Place & Gate 2, Delhi',
    to: 'IGI Airport T3, Delhi',
    fromLat: 28.6315,
    fromLon: 77.2167,
    toLat: 28.5562,
    toLon: 77.1,
  };

  const uber = buildProviderRedirectUrl({ service: 'Uber', ...trip });
  const ola = buildProviderRedirectUrl({ service: 'Ola', ...trip });
  const rapido = buildProviderRedirectUrl({ service: 'Rapido', ...trip });
  const nammaYatri = buildProviderRedirectUrl({ service: 'Namma Yatri', ...trip });
  const metro = buildProviderRedirectUrl({ service: 'Metro', ...trip });
  const bus = buildProviderRedirectUrl({ service: 'Bus', ...trip });

  for (const [label, res] of [
    ['Uber', uber],
    ['Ola', ola],
    ['Rapido', rapido],
    ['Namma Yatri', nammaYatri],
    ['Metro', metro],
    ['Bus', bus],
  ]) {
    assert.equal(typeof res.url, 'string', `${label} redirect url must be a string`);
    assert.equal(res.url.startsWith('https://'), true, `${label} URL must start with https://, got ${res.url}`);
    assert.ok(res.label && res.label.length > 0, `${label} must have a non-empty redirect label`);
    // Special '&' in origin label must be URL-encoded so it never injects extra query params
    assert.equal(res.url.includes('Place & Gate'), false, `${label} URL has unencoded & in ${res.url}`);
  }

  assert.ok(uber.url.includes('m.uber.com'), `Unexpected Uber URL: ${uber.url}`);
  assert.ok(uber.url.includes('28.6315') && uber.url.includes('28.5562'), 'Uber URL must include coords');
  assert.ok(uber.url.includes('Connaught+Place') || uber.url.includes('Connaught%20Place'));

  assert.ok(ola.url.includes('book.olacabs.com'), `Unexpected Ola URL: ${ola.url}`);
  assert.ok(ola.url.includes('28.6315') && ola.url.includes('28.5562'), 'Ola URL must include coords');
  assert.ok(ola.url.includes('utm_source=ridehub'));

  assert.equal(rapido.url, 'https://www.rapido.bike/');
  assert.equal(nammaYatri.url, 'https://nammayatri.in/');

  for (const transit of [metro, bus]) {
    const parsed = new URL(transit.url);
    assert.equal(parsed.hostname.includes('google.com'), true);
    assert.equal(parsed.searchParams.get('travelmode'), 'transit');
    assert.ok(parsed.searchParams.get('origin'));
    assert.ok(parsed.searchParams.get('destination'));
  }
});

test('R1/R2 Redirect Security: Unsafe schemes (javascript:, http:, data:) are rejected', async () => {
  const { isSafeRedirectUrl } = await loadTsModule('lib/redirects.ts');
  assert.equal(typeof isSafeRedirectUrl, 'function');

  const unsafeInputs = [
    'javascript:alert(1)',
    'JAVASCRIPT:alert(document.cookie)',
    'http://book.olacabs.com/?lat=13.0&lng=80.2',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    '//evil.example.com/phish',
    '',
    '   ',
  ];

  for (const bad of unsafeInputs) {
    assert.equal(
      isSafeRedirectUrl(bad),
      false,
      `isSafeRedirectUrl must reject unsafe URL ${JSON.stringify(bad)}`
    );
  }

  const safeInputs = [
    'https://m.uber.com/ul/?action=setPickup',
    'https://book.olacabs.com/?lat=13.0827&lng=80.2707',
    'https://www.google.com/maps/dir/?api=1&origin=A&destination=B&travelmode=transit',
  ];

  for (const ok of safeInputs) {
    assert.equal(isSafeRedirectUrl(ok), true, `isSafeRedirectUrl must accept valid HTTPS URL ${ok}`);
  }
});

test('R2/R4 Offline Estimator: Deterministic INR fares & transit options isolated across concurrent calls', async () => {
  const { computeFallbackRideOptions } = await loadTsModule('lib/redirects.ts');
  assert.equal(typeof computeFallbackRideOptions, 'function');

  const refDate = new Date('2026-12-14T08:00:00Z'); // 13:30 IST (standard non-peak)

  const chennaiTrip = {
    from: 'Chennai Central, Chennai',
    to: 'Chennai Airport, Chennai',
    fromLat: 13.0827,
    fromLon: 80.2707,
    toLat: 12.9816,
    toLon: 80.1637,
    distanceKm: 18.5,
    referenceDate: refDate,
  };
  const delhiTrip = {
    from: 'Connaught Place, Delhi',
    to: 'Dwarka Sector 21, Delhi',
    fromLat: 28.6315,
    fromLon: 77.2167,
    toLat: 28.5522,
    toLon: 77.0588,
    distanceKm: 24.0,
    referenceDate: refDate,
  };

  // Concurrent invocations with distinct trips must stay completely isolated
  const [resChennaiA, resDelhi, resChennaiB] = await Promise.all([
    Promise.resolve().then(() => computeFallbackRideOptions(chennaiTrip)),
    Promise.resolve().then(() => computeFallbackRideOptions(delhiTrip)),
    Promise.resolve().then(() => computeFallbackRideOptions(chennaiTrip)),
  ]);

  assert.equal(resChennaiA.length, 9, `Expected 9 ride/transit options, got ${resChennaiA.length}`);
  assert.equal(resDelhi.length, 9);

  const hasPublicTransit = resChennaiA.some((r) => r.is_public);
  assert.equal(hasPublicTransit, true, 'Offline estimator must include public transit options');

  // Interstate omits public transit
  const interstateRes = computeFallbackRideOptions({ ...delhiTrip, isInterstate: true });
  assert.equal(interstateRes.some((r) => r.is_public), false, 'Interstate offline estimate must omit public transit');

  // Verify prices are deterministic for same trip and differ for distinct distances
  assert.deepEqual(resChennaiA, resChennaiB, 'Offline estimator must be deterministic');
  const uberChennai = resChennaiA.find((r) => r.service.toLowerCase() === 'uber');
  const uberDelhi = resDelhi.find((r) => r.service.toLowerCase() === 'uber');
  assert.ok(uberChennai && uberDelhi);
  assert.ok(
    uberDelhi.estimated_price > uberChennai.estimated_price,
    `Longer Delhi trip (${uberDelhi.estimated_price}) should cost more than Chennai (${uberChennai.estimated_price})`
  );

  // Verify every option has HTTPS redirect_url, is_estimate, fare_note, operator
  for (const opt of resChennaiA) {
    assert.equal(opt.is_estimate, true);
    assert.ok(opt.fare_note.length > 0);
    assert.ok(opt.operator.length > 0);
    assert.equal(opt.redirect_url.startsWith('https://'), true);
    assert.ok(opt.redirect_label.length > 0);
  }

  // Verify no shared mutable state leaks across calls
  resChennaiA[0].estimated_price = -999;
  const resChennaiFresh = computeFallbackRideOptions(chennaiTrip);
  assert.ok(resChennaiFresh[0].estimated_price > 0, 'Mutating returned estimate object must not corrupt subsequent calls');
});

test('R2 Regression: Zero-distance & identical-coord offline estimates preserve distance === 0 with min fares', async () => {
  const { computeFallbackRideOptions } = await loadTsModule('lib/redirects.ts');
  const refDate = new Date('2026-12-14T08:00:00Z');

  const explicitZero = computeFallbackRideOptions({
    from: 'A',
    to: 'A',
    distanceKm: 0,
    referenceDate: refDate,
  });
  assert.equal(explicitZero.length, 9);
  for (const opt of explicitZero) {
    assert.equal(opt.distance, 0, `Expected distance === 0 for explicit distanceKm: 0, got ${opt.distance}`);
    assert.ok(opt.estimated_price > 0, `Expected positive min fare for ${opt.service}, got ${opt.estimated_price}`);
  }

  const identicalCoords = computeFallbackRideOptions({
    from: 'A',
    to: 'A',
    fromLat: 13.0827,
    fromLon: 80.2707,
    toLat: 13.0827,
    toLon: 80.2707,
    referenceDate: refDate,
  });
  assert.equal(identicalCoords.length, 9);
  for (const opt of identicalCoords) {
    assert.equal(opt.distance, 0, `Expected distance === 0 for identical coords, got ${opt.distance}`);
    assert.ok(opt.estimated_price > 0, `Expected positive min fare for ${opt.service}, got ${opt.estimated_price}`);
  }
});

test('R1 Regression: app/login/page.tsx guards oauth_code exchange with mount-lifecycle isMountedRef', () => {
  const loginPath = path.join(projectRoot, 'app', 'login', 'page.tsx');
  const content = fs.readFileSync(loginPath, 'utf-8');

  assert.equal(
    content.includes('isMountedRef'),
    true,
    'app/login/page.tsx must use isMountedRef for StrictMode-safe async oauth_code exchange'
  );
  assert.equal(
    /isMountedRef\.current\s*=\s*true[\s\S]*return\s*\(\)\s*=>\s*\{\s*isMountedRef\.current\s*=\s*false/.test(content),
    true,
    'app/login/page.tsx must manage isMountedRef in a dedicated mount/unmount useEffect'
  );
  assert.equal(
    /exchangedCodeRef\.current\s*!==\s*oauthCode/.test(content),
    true,
    'app/login/page.tsx must deduplicate single-use oauth_code via exchangedCodeRef'
  );
  assert.equal(
    /let\s+cancelled\s*=\s*false/.test(content),
    false,
    'app/login/page.tsx must not use per-effect cancelled flag that drops single-use oauth_code exchange on StrictMode remount'
  );
});

test('Chalo Bus Redirect: buildChaloRedirectUrl returns safe https://chalo.com/ link', async () => {
  const { buildChaloRedirectUrl, isSafeRedirectUrl } = await loadTsModule('lib/redirects.ts');
  const chalo = buildChaloRedirectUrl();
  assert.equal(chalo.url, 'https://chalo.com/');
  assert.equal(chalo.label, 'Open in Chalo');
  assert.equal(isSafeRedirectUrl(chalo.url), true);
});

test('Chennai GTFS GraphQL: operations.ts includes busRoutes and stops fields', () => {
  const opsPath = path.join(projectRoot, 'lib', 'graphql', 'operations.ts');
  const content = fs.readFileSync(opsPath, 'utf-8');
  assert.equal(content.includes('busRoutes'), true);
  assert.equal(content.includes('fromStop'), true);
  assert.equal(content.includes('nextDeparture'), true);
  assert.equal(content.includes('offsetMin'), true);
});
