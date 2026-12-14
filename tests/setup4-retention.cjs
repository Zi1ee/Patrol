'use strict';
// Windows isolated test-only installers. Never launches the game or touches a real profile.
// Run with PATROL_SETUP_TEST_ROOT=E:\P4EXE-CLR.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { createHash, randomBytes } = require('node:crypto');

assert.equal(process.platform, 'win32');
assert(process.env.PATROL_SETUP_TEST_ROOT, 'Set PATROL_SETUP_TEST_ROOT to the dedicated test root');
const root = fs.realpathSync.native(process.env.PATROL_SETUP_TEST_ROOT);
assert.match(root, /^E:\\P4EXE-CLR(?:-[a-z0-9-]+)?$/i, 'This regression must stay under a verified E:\\P4EXE-CLR fixture root');

const setup = n => path.join(root, 'build', 'test-preview' + n + '.exe');
for (const n of [5, 40, 41]) {
  assert(fs.lstatSync(setup(n)).isFile(), 'A fixture-only executable is required: ' + setup(n));
  assert.equal(fs.realpathSync.native(setup(n)).toLowerCase(), setup(n).toLowerCase());
}
const fixture = fs.mkdtempSync(path.join(root, 'Fixture-'));
const state = path.join(fixture, 'State');
const desktop = path.join(fixture, 'Desktop');
const games = path.join(fixture, 'Games');
for (const dir of [state, desktop, games]) fs.mkdirSync(dir);
const program = path.join(games, 'Patrol 3');
const previous = program + '.previous-managed';
const retiring = program + '.retiring-managed';
const record = path.join(state, 'install.json');
const extra = path.join(previous, 'test-user-file-' + randomBytes(5).toString('hex') + '.txt');
const extraBytes = randomBytes(24);
const unrelated = path.join(fixture, 'old-download.exe');
const unrelatedBytes = Buffer.from('fixture-only manually downloaded EXE sentinel');
fs.writeFileSync(unrelated, unrelatedBytes, { flag: 'wx' });

const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const version = dir => read(path.join(dir, 'resources', 'app', 'package.json')).version;
const dirs = () => fs.readdirSync(games).sort();
const own = dir => {
  const manifest = path.join(dir, 'installer-ownership.json');
  return createHash('sha256').update(fs.readFileSync(manifest)).digest('hex');
};
const newDigest = () => createHash('sha256');
function fingerprint(dir) {
  const hash = newDigest();
  function walk(top) {
    const entries = fs.readdirSync(top, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const item = path.join(top, entry.name);
      assert(!entry.isSymbolicLink(), 'unexpected link in isolated fixture: ' + item);
      hash.update(path.relative(dir, item) + '\0');
      if (entry.isDirectory()) {
        hash.update('dir\0');
        walk(item);
      } else {
        assert(entry.isFile());
        const stat = fs.statSync(item);
        hash.update(String(stat.size) + '\0' + String(stat.mtimeMs) + '\0');
      }
    }
  }
  walk(dir);
  return hash.digest('hex');
}
function snapshot() {
  return { rack: dirs(), state: fs.readFileSync(record, 'utf8'), bytes: fingerprint(fixture),
    current: own(program), rollback: own(previous), extra: fs.existsSync(extra) ? fs.readFileSync(extra) : null };
}
function run(n, ...args) {
  const output = execFileSync(setup(n), ['install', program, ...args], {
    env: { ...process.env, PATROL_SETUP_FIXTURE: fixture },
    timeout: 240000, windowsHide: true, encoding: 'utf8',
  });
  return JSON.parse(output.trim());
}
function mustInstall(n, ...args) {
  const result = run(n, ...args);
  assert.equal(result.ok, true, result.error || JSON.stringify(result));
  assert.deepEqual(fs.readFileSync(unrelated), unrelatedBytes);
  return result;
}
const versions = ['3.0.0-preview.5', '4.0.0', '4.1.0'];
mustInstall(5);
assert.equal(version(program), versions[0]);
assert.deepEqual(dirs(), ['Patrol 3']);
const first = mustInstall(40);
assert.equal(first.retained.toLowerCase(), previous.toLowerCase());
assert.equal(version(program), versions[1]);
assert.equal(version(previous), versions[0]);
assert.deepEqual(dirs(), ['Patrol 3', 'Patrol 3.previous-managed']);
assert(!fs.existsSync(retiring));
const previous40Manifest = own(program), whole40 = fingerprint(program);
const baseline = snapshot();

const repeat = mustInstall(40);
assert.equal(repeat.alreadyCurrent, true, 'Same release download must not reinstall');
assert.deepEqual(snapshot(), baseline, 'Repeated install should not change files, links, ledger or rollback');

const unapproved = run(41);
assert.equal(unapproved.ok, false, 'Replacing the older rollback requires explicit approval');
assert.deepEqual(snapshot(), baseline, 'Approval refusal should not change anything');

fs.writeFileSync(extra, extraBytes, { flag: 'wx' });
const withExtra = snapshot();
const modified = run(41, 'prune-old-rollback');
assert.equal(modified.ok, false, 'An unlisted user file must block pruning even with approval');
assert.deepEqual(snapshot(), withExtra, 'Pruning refusal must preserve current and older rollback including the user file');
assert.equal(fs.realpathSync.native(extra).toLowerCase(), extra.toLowerCase());
assert.deepEqual(fs.readFileSync(extra), extraBytes);
// This is the exact synthetic file this test created, not installer or user data.
fs.unlinkSync(extra);
const retainedExecutable=path.join(previous,'Patrol 3.exe');
const alias=path.join(fixture,'fixture-hardlink-alias.exe');
fs.linkSync(retainedExecutable,alias);
const withAlias=snapshot();
const linkDenied=run(41,'prune-old-rollback');
assert.equal(linkDenied.ok,false,'An alias anywhere outside the rollback also makes cleanup unsafe');
assert.deepEqual(snapshot(),withAlias,'Hardlink refusal must preserve all files');
assert.equal(fs.statSync(alias).nlink,2);
fs.unlinkSync(alias);
const beforeFailure = snapshot();

const fault = run(41, 'prune-old-rollback', 'fail-after-swap');
assert.equal(fault.ok, false, 'The fixture intentionally aborts the directory swap before commit');
assert.match(fault.error || '', /Injected transaction failure/);
assert.deepEqual(snapshot(), beforeFailure, 'Fault rollback should restore both generations without litter');
assert(!fs.existsSync(retiring));

const approved = mustInstall(41, 'prune-old-rollback');
assert.equal(approved.olderRollbackRemoved, true, 'Only the verified Preview 5 rollback should have been pruned');
assert(!approved.cleanupError&&!approved.retentionError, approved.cleanupError || approved.retentionError || 'No partial cleanup expected');
assert.equal(approved.retained.toLowerCase(), previous.toLowerCase());
assert.equal(version(program), versions[2]);
assert.equal(version(previous), versions[1]);
assert.equal(fingerprint(previous), whole40, 'Just-retired 4.0 must preserve every file and directory');
assert.equal(own(previous), previous40Manifest, 'The just-retired 4.0 ownership manifest must survive unchanged');
assert.deepEqual(dirs(), ['Patrol 3', 'Patrol 3.previous-managed'], 'Exactly one fixed managed rollback is allowed');
assert(!fs.existsSync(retiring));
assert.equal(read(record).Version, versions[2]);
console.log(JSON.stringify({ ok: true, fixture, tests: 'same-version no-op; refusal without approval; extra-file and hardlink blocks; injected pre-commit swap rollback; verified pruning leaves the complete just-retired version and one fixed rollback only' }));
