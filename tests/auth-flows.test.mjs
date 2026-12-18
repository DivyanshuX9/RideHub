import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

function extractFunctionFromTs(relPath, fnName) {
  const fullPath = path.join(projectRoot, relPath);
  const source = fs.readFileSync(fullPath, 'utf-8');
  const sf = ts.createSourceFile(fullPath, source, ts.ScriptTarget.ES2022, true);
  let targetNode = null;

  function visit(node) {
    if (ts.isFunctionDeclaration(node) && node.name?.text === fnName) {
      targetNode = node;
      return;
    }
    ts.forEachChild(node, visit);
  }
  visit(sf);
  assert.ok(targetNode, `Expected function ${fnName} in ${relPath}`);

  const snippet = source.slice(targetNode.pos, targetNode.end);
  const transpiled = ts.transpileModule(`export ${snippet}`, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  return transpiled;
}

test('AuthContext contracts: authEpochRef race guard, 2500ms AbortController timeout, 401/200/5xx handling, and error surfacing', async () => {
  const authContextPath = path.join(projectRoot, 'components', 'auth', 'auth-context.tsx');
  const src = fs.readFileSync(authContextPath, 'utf-8');

  // Timeout & AbortController for empty-localStorage cookie restore
  assert.match(src, /const\s+SESSION_CHECK_TIMEOUT_MS\s*=\s*2500\s*;/);
  assert.match(src, /new\s+AbortController\(\)/);
  assert.match(src, /setTimeout\(\(\)\s*=>\s*controller\.abort\(\)\s*,\s*SESSION_CHECK_TIMEOUT_MS\)/);
  assert.match(src, /credentials:\s*["']include["']/);
  assert.match(src, /finally\s*\{[\s\S]*if\s*\(!controller\.signal\.aborted\)\s*\{\s*setHydrated\(true\);\s*\}/);

  // authEpochRef monotonic race guard across verifyWithBackend + all auth transitions + storage listener
  assert.match(src, /const\s+authEpochRef\s*=\s*useRef\(0\)/);
  assert.match(src, /const\s+epoch\s*=\s*authEpochRef\.current/);
  assert.match(src, /if\s*\(authEpochRef\.current\s*!==\s*epoch\)\s*return/);

  const epochIncrementMatches = src.match(/authEpochRef\.current/g) || [];
  assert.ok(epochIncrementMatches.length >= 10, 'authEpochRef must guard verifyWithBackend, login, signup, guest, google, logout, and storage events');
  assert.match(src, /loginAsGuest[\s\S]*authEpochRef\.current\s*\+=\s*1/);
  assert.match(src, /loginWithGoogle[\s\S]*authEpochRef\.current\s*\+=\s*1/);
  assert.match(src, /logout[\s\S]*authEpochRef\.current\s*\+=\s*1/);
  assert.match(src, /addEventListener\(["']storage["']/);

  // 401 clears storage + Apollo cache; 200 syncs id, username, sessionToken; network/5xx preserves cached session
  assert.match(src, /if\s*\(res\.status\s*===\s*401\)\s*\{\s*clearClientSession\(\);\s*return;\s*\}/);
  assert.match(src, /clearClientSession[\s\S]*apolloClient\.clearStore\(\)/);
  assert.match(src, /if\s*\(res\.ok\)\s*\{[\s\S]*data\.username[\s\S]*data\.session_token[\s\S]*persist\(synced\)/);
  assert.equal(src.includes('Preserve cached localStorage session'), true);

  // Public AuthContextType fields preserved + extended
  for (const member of ['user:', 'isGuest:', 'hydrated:', 'authError:', 'clearAuthError:', 'refreshSession:', 'login:', 'signup:', 'loginAsGuest:', 'loginWithGoogle:', 'logout:']) {
    assert.equal(src.includes(member), true, `AuthContextType must include ${member}`);
  }

  // Runtime check of extractBackendError extracted directly from auth-context.tsx
  const fnJs = extractFunctionFromTs('components/auth/auth-context.tsx', 'extractBackendError');
  const mod = await import(`data:text/javascript;base64,${Buffer.from(fnJs, 'utf-8').toString('base64')}`);
  const { extractBackendError } = mod;

  assert.equal(extractBackendError(409, { detail: 'Username already taken' }, 'signup'), 'Username already taken');
  assert.equal(extractBackendError(401, null, 'login'), 'Invalid username or password');
  assert.equal(
    extractBackendError(422, { detail: [{ msg: 'Value error, Password too weak' }] }, 'signup'),
    'Password too weak'
  );
  assert.match(extractBackendError(429, null, 'login'), /Too many attempts/i);
  assert.match(extractBackendError(503, null, 'login'), /unavailable/i);
  assert.match(extractBackendError(500, null, 'signup'), /Server error/i);
});

test('/login page contracts: StrictMode refs, safe relative next guard, next_origin, replaceState cleanup, and form validation', async () => {
  const loginPath = path.join(projectRoot, 'app', 'login', 'page.tsx');
  const src = fs.readFileSync(loginPath, 'utf-8');

  // StrictMode single-use oauth_code invariants
  assert.equal(src.includes('isMountedRef'), true);
  assert.match(src, /exchangedCodeRef\.current\s*!==\s*oauthCode/);
  assert.equal(/let\s+cancelled\s*=\s*false/.test(src), false);

  // Runtime check of getSafeNextPath extracted directly from app/login/page.tsx
  const fnJs = extractFunctionFromTs('app/login/page.tsx', 'getSafeNextPath');
  const mod = await import(`data:text/javascript;base64,${Buffer.from(fnJs, 'utf-8').toString('base64')}`);
  const { getSafeNextPath } = mod;

  const nextCases = [
    [null, '/profile'],
    ['', '/profile'],
    ['//evil.com', '/profile'],
    ['//evil.com/profile', '/profile'],
    ['\\\\evil', '/profile'],
    ['/\\evil.com', '/profile'],
    ['https://evil.com/phish', '/profile'],
    ['http://localhost:3000/profile', '/profile'],
    ['javascript:alert(1)', '/profile'],
    ['profile', '/profile'],
    ['/profile', '/profile'],
    ['/bookings', '/bookings'],
    ['/results?from=Chennai&to=Airport', '/results?from=Chennai&to=Airport'],
  ];
  for (const [input, expected] of nextCases) {
    assert.equal(
      getSafeNextPath(input),
      expected,
      `getSafeNextPath(${JSON.stringify(input)}) must return ${expected}`
    );
  }

  // Google OAuth next_origin forwarding
  assert.match(src, /encodeURIComponent\(window\.location\.origin\)/);
  assert.match(src, /\/auth\/google\?next_origin=\$\{nextOrigin\}/);

  // Cleanup ?oauth_code= via history.replaceState on failure without calling router.replace or clearing error banner
  assert.match(
    src,
    /catch\s*\(err\)\s*\{[\s\S]*?setError\([\s\S]*?\);[\s\S]*?window\.history\.replaceState\(null,\s*["']["'],\s*["']\/login["']\)/
  );
  assert.doesNotMatch(src, /catch\s*\(err\)\s*\{[\s\S]*?router\.replace\(/);

  // Validation of oauth_code exchange payload fields
  assert.match(src, /typeof\s+data\.id\s*!==\s*["']string["'][\s\S]*typeof\s+data\.username\s*!==\s*["']string["'][\s\S]*typeof\s+data\.session_token\s*!==\s*["']string["']/);

  // Username/password client validation & double-submit guard
  assert.match(src, /const\s+USERNAME_PATTERN\s*=\s*\/\^\[a-zA-Z0-9_\.-\]\{3,50\}\$\//);
  assert.match(src, /trimmedUsername\.toLowerCase\(\)\.startsWith\(["']g_["']\)/);
  assert.match(src, /password\.length\s*<\s*8/);
  assert.match(src, /password\.length\s*>\s*128/);
  assert.match(src, /const\s+handleSubmit\s*=\s*async\s*\([^)]*\)\s*=>\s*\{[\s\S]*?if\s*\(loading\)\s*return;/);
  assert.match(src, /const\s+handleGuestLogin\s*=\s*\(\)\s*=>\s*\{\s*if\s*\(loading\)\s*return;/);
  assert.match(src, /const\s+handleGoogleLogin\s*=\s*\(\)\s*=>\s*\{\s*if\s*\(loading\)\s*return;/);

  // Accessible labels & password visibility toggle
  assert.equal(src.includes('htmlFor="auth-username"'), true);
  assert.equal(src.includes('htmlFor="auth-password"'), true);
  assert.equal(src.includes('autoComplete="username"'), true);
  assert.equal(src.includes('showPassword ? "Hide password" : "Show password"'), true);
});

test('.env.example contains valid frontend API config and no stale backend/NextAuth secret vars', () => {
  const envExamplePath = path.join(projectRoot, '.env.example');
  assert.equal(fs.existsSync(envExamplePath), true, 'RideHub/.env.example must exist');
  const content = fs.readFileSync(envExamplePath, 'utf-8');

  assert.match(content, /^NEXT_PUBLIC_API_URL=http:\/\/localhost:8000$/m);

  const forbiddenVars = [
    'JWT_SECRET',
    'SUPABASE_SERVICE_KEY',
    'SUPABASE_SERVICE_ROLE_KEY',
    'SESSION_SECRET',
    'GOOGLE_CLIENT_SECRET',
    'NEXTAUTH_SECRET',
    'NEXTAUTH_URL',
    'DATABASE_URL',
  ];
  for (const key of forbiddenVars) {
    assert.equal(
      content.includes(key),
      false,
      `RideHub/.env.example must not contain stale/server variable ${key}`
    );
  }
});
