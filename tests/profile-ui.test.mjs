import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

function readProjectFile(relPath) {
  const fullPath = path.join(projectRoot, relPath);
  assert.equal(fs.existsSync(fullPath), true, `Expected file to exist: ${relPath}`);
  return fs.readFileSync(fullPath, 'utf-8');
}

const M3_FILES = [
  'types/profile.ts',
  'components/profile/profile-context.tsx',
  'app/providers.tsx',
  'components/profile/profile-info.tsx',
  'components/profile/saved-locations.tsx',
  'components/profile/location-picker-modal.tsx',
  'components/profile/location-picker-map.tsx',
  'app/profile/page.tsx',
];

const ALLOWED_NEXT_PUBLIC_KEYS = new Set([
  'NEXT_PUBLIC_API_URL',
  'NEXT_PUBLIC_TOMTOM_API_KEY',
  'NEXT_PUBLIC_HERE_API_KEY',
  'NEXT_PUBLIC_ROUTING_PROVIDER_ORDER',
]);

test('M3 Wiring: ProfileProvider mounted in app/providers.tsx without palette, AuthContext untouched', () => {
  const providersSrc = readProjectFile('app/providers.tsx');
  assert.ok(providersSrc.includes('ProfileProvider'), 'app/providers.tsx must mount ProfileProvider');
  assert.ok(providersSrc.includes('AuthProvider'), 'app/providers.tsx must keep AuthProvider');
  assert.equal(providersSrc.includes('PaletteApplier'), false, 'app/providers.tsx must not contain PaletteApplier');
  assert.equal(providersSrc.toLowerCase().includes('palette'), false, 'app/providers.tsx must not contain palette');

  // Ensure ProfileProvider is nested inside AuthProvider
  const authIdx = providersSrc.indexOf('<AuthProvider>');
  const profIdx = providersSrc.indexOf('<ProfileProvider>');
  const profCloseIdx = providersSrc.indexOf('</ProfileProvider>');
  const authCloseIdx = providersSrc.indexOf('</AuthProvider>');
  assert.ok(authIdx !== -1 && profIdx > authIdx && profCloseIdx > profIdx && authCloseIdx > profCloseIdx,
    'ProfileProvider must be nested inside AuthProvider');

  // AuthContext remains untouched & decoupled from profile
  const authSrc = readProjectFile('components/auth/auth-context.tsx');
  for (const member of [
    'user:', 'isGuest:', 'hydrated:', 'authError:', 'clearAuthError:',
    'refreshSession:', 'login:', 'signup:', 'loginAsGuest:', 'loginWithGoogle:', 'logout:',
  ]) {
    assert.equal(authSrc.includes(member), true, `AuthContextType must retain ${member}`);
  }
  assert.equal(authSrc.includes('ProfileProvider'), false);
  assert.equal(authSrc.includes('saved_locations'), false);
});

test('M3 ProfileContext: guest isolation, no unauth 401 fetch, race guard & CRUD actions', () => {
  const typesSrc = readProjectFile('types/profile.ts');
  for (const symbol of ['SavedLocation', 'ProfileData', 'SavedLocationPayload']) {
    assert.equal(typesSrc.includes(symbol), true, `types/profile.ts must export/define ${symbol}`);
  }

  const ctxSrc = readProjectFile('components/profile/profile-context.tsx');
  assert.ok(ctxSrc.includes('ProfileProvider'));
  assert.ok(ctxSrc.includes('useProfile'));
  assert.ok(ctxSrc.includes('useAuth'));
  assert.ok(ctxSrc.includes('ridehub_guest_profile_v1'), 'Guest preview profile must persist in ridehub_guest_profile_v1');
  assert.ok(ctxSrc.includes('AbortController'), 'Authenticated profile fetch must use AbortController');
  assert.match(ctxSrc, /!\s*hydrated\s*\|\|\s*!\s*user/, 'Must skip /profile fetch when !hydrated || !user');
  assert.ok(ctxSrc.includes('isGuest'), 'Must branch cleanly for guest mode without calling GET /profile');
  assert.ok(ctxSrc.includes('Authorization') && ctxSrc.includes('Bearer'), 'Must send Bearer token to /profile');
  assert.match(ctxSrc, /credentials:\s*["']include["']/, 'Must include credentials for cookie session');

  for (const apiMethod of [
    'refreshProfile',
    'updateDisplayName',
    'addSavedLocation',
    'updateSavedLocation',
    'deleteSavedLocation',
  ]) {
    assert.equal(ctxSrc.includes(apiMethod), true, `ProfileContext must expose ${apiMethod}`);
  }
});

test('M3 ProfileInfo & ProfilePage: display_name editing & GuestProfile wiring', () => {
  const infoSrc = readProjectFile('components/profile/profile-info.tsx');
  assert.ok(infoSrc.includes('useProfile'), 'ProfileInfo must read from useProfile()');
  assert.ok(infoSrc.includes('updateDisplayName'), 'ProfileInfo must call updateDisplayName');
  assert.match(infoSrc, /60/, 'ProfileInfo must enforce/indicate 60-char display_name limit');
  assert.ok(infoSrc.includes('Save') && infoSrc.includes('Cancel'), 'ProfileInfo must provide Save & Cancel actions');

  const pageSrc = readProjectFile('app/profile/page.tsx');
  // GuestProfile must use ProfileInfo instead of hardcoded <h3>Guest User</h3>
  assert.equal(pageSrc.includes('<h3>Guest User</h3>'), false, 'GuestProfile must not hardcode <h3>Guest User</h3>');
  const guestFnStart = pageSrc.indexOf('function GuestProfile');
  const profileFnStart = pageSrc.indexOf('export default function ProfilePage');
  assert.ok(guestFnStart !== -1 && profileFnStart > guestFnStart);
  const guestSlice = pageSrc.slice(guestFnStart, profileFnStart);
  const authSlice = pageSrc.slice(profileFnStart);

  assert.ok(guestSlice.includes('<ProfileInfo'), 'GuestProfile must render <ProfileInfo />');
  assert.ok(guestSlice.includes('Saved Places'), 'GuestProfile must include Saved Places tab');
  assert.ok(guestSlice.includes('<SavedLocations'), 'GuestProfile must render <SavedLocations />');

  assert.ok(authSlice.includes('<ProfileInfo'), 'ProfilePage must render <ProfileInfo />');
  assert.ok(authSlice.includes('Saved Places'), 'ProfilePage must include Saved Places tab');
  assert.ok(authSlice.includes('<SavedLocations'), 'ProfilePage must render <SavedLocations />');
});

test('M3 SavedLocations, LocationPickerModal & LocationPickerMap contracts', () => {
  const savedSrc = readProjectFile('components/profile/saved-locations.tsx');
  assert.ok(savedSrc.includes('useProfile'));
  assert.ok(savedSrc.includes('LocationPickerModal'));
  assert.ok(savedSrc.includes('Primary'));
  assert.ok(savedSrc.includes('tabular-nums'), 'Coordinates in SavedLocations must use tabular-nums');
  assert.ok(savedSrc.includes('AlertDialog'), 'Delete confirmation must use AlertDialog');
  assert.ok(savedSrc.includes('Home') && savedSrc.includes('Office'), 'Empty state must offer Home/Office starter buttons');

  const modalSrc = readProjectFile('components/profile/location-picker-modal.tsx');
  for (const preset of ['Home', 'Office', 'Gym', 'Airport', 'Custom']) {
    assert.equal(modalSrc.includes(preset), true, `LocationPickerModal must support preset ${preset}`);
  }
  assert.ok(modalSrc.includes('useNominatim'), 'LocationPickerModal must integrate useNominatim for address search');
  assert.ok(modalSrc.includes('LocationPickerMap') || modalSrc.includes('location-picker-map'),
    'LocationPickerModal must integrate LocationPickerMap');
  assert.ok(modalSrc.includes('is_primary') || modalSrc.includes('isPrimary'),
    'LocationPickerModal must support primary toggle');

  const mapSrc = readProjectFile('components/profile/location-picker-map.tsx');
  assert.ok(mapSrc.includes('leaflet') || mapSrc.includes('L.map'), 'LocationPickerMap must use Leaflet');
  assert.ok(mapSrc.includes('reverseGeocode'), 'LocationPickerMap must populate address via reverseGeocode');
  assert.ok(mapSrc.includes('navigator.geolocation'), 'LocationPickerMap must support current GPS location');
  assert.ok(mapSrc.includes('draggable'), 'LocationPickerMap marker must be draggable');
});

test('M3 generative_ui & Security Audit: semantic tokens, >=12px text, responsive layout, no unauthorized env vars', () => {
  const nextPublicRegex = /process\.env\.(NEXT_PUBLIC_[A-Z0-9_]+)/g;
  const sub12pxRegex = /\btext-\[(?:[1-9]|1[01])px\]/;

  for (const relPath of M3_FILES) {
    const src = readProjectFile(relPath);

    // No hardcoded bg-slate-900 or text-white
    assert.equal(src.includes('bg-slate-900'), false, `${relPath} must not hardcode bg-slate-900`);
    assert.equal(src.includes('text-white'), false, `${relPath} must not hardcode text-white`);

    // No sub-12px typography like text-[10px] or text-[11px]
    assert.equal(sub12pxRegex.test(src), false, `${relPath} must not use font sizes below 12px (text-[10px]/text-[11px])`);

    // No unauthorized NEXT_PUBLIC_* env vars
    let match;
    while ((match = nextPublicRegex.exec(src)) !== null) {
      assert.equal(
        ALLOWED_NEXT_PUBLIC_KEYS.has(match[1]),
        true,
        `${relPath} references unauthorized env var ${match[1]}`
      );
    }
  }

  // Responsive profile tabs & grid
  const profilePageSrc = readProjectFile('app/profile/page.tsx');
  assert.ok(profilePageSrc.includes('overflow-x-auto'), 'Profile TabsList must allow horizontal scroll on mobile');
  assert.ok(profilePageSrc.includes('grid-cols-1 md:grid-cols-3'), 'Profile page must stack on mobile and expand on md:');

  // Responsive modal sizing
  const modalSrc = readProjectFile('components/profile/location-picker-modal.tsx');
  assert.ok(modalSrc.includes('max-h-[90vh]') && modalSrc.includes('overflow-y-auto'),
    'LocationPickerModal must constrain height and scroll cleanly on mobile viewports');
});
