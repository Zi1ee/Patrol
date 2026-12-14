'use strict';
// Windows-only isolated regression. Set PATROL_SETUP_TEST_ROOT to this script's directory.
// Requires fixture-only 4.0 and 4.1 setup executables and local playwright-core.
const { strict: assert } = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { createHash, randomBytes } = require('node:crypto');

assert.equal(process.platform, 'win32');
assert(process.env.PATROL_SETUP_TEST_ROOT, 'Set PATROL_SETUP_TEST_ROOT explicitly');
const root = fs.realpathSync.native(process.env.PATROL_SETUP_TEST_ROOT);
assert.equal(root.toLowerCase(), fs.realpathSync.native(__dirname).toLowerCase());
assert.match(root, /^E:\\/i, 'Fixture must install and save only on E:');
const setup = n => path.join(root, 'build', 'test-preview' + n + '.exe');
for (const n of [40, 41]) {
  assert(fs.lstatSync(setup(n)).isFile(), 'A fixture-only setup executable is required: ' + setup(n));
}
const { _electron } = require('playwright-core');
const fixture = fs.mkdtempSync(path.join(root, 'Fixture-'));
const state = path.join(fixture, 'State');
const desktop = path.join(fixture, 'Desktop');
const games = path.join(fixture, 'Games');
const profile = path.join(fixture, 'SyntheticProfile');
for (const dir of [state, desktop, games, profile]) fs.mkdirSync(dir);
const program = path.join(games, 'Patrol 3');
const game = path.join(program, 'Patrol 3.exe');
const db = path.join(profile, 'patrol.mv.db');
const backups = path.join(profile, 'PatrolBackups');
const manual = path.join(fixture, 'Patrol 3 manual');
fs.mkdirSync(manual);
const manualFiles = new Map([
  [path.join(manual, 'old-extracted.txt'), 'manual copy, not installer owned'],
  [path.join(fixture, 'old-download.zip'), 'fixture-only old ZIP'],
  [path.join(fixture, 'old-download.exe'), 'fixture-only old EXE'],
]);
for (const [file, content] of manualFiles) fs.writeFileSync(file, content, { flag: 'wx' });
const checkManual = () => {
  for (const [file, content] of manualFiles) assert.equal(fs.readFileSync(file, 'utf8'), content);
};
const expected = n => n === 40 ? '4.0.0' : '4.1.0';
const installed = () => JSON.parse(fs.readFileSync(path.join(state, 'install.json'), 'utf8'));
const hash = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const user = 'fixture_' + randomBytes(4).toString('hex');
const password = randomBytes(12).toString('hex') + '-7A';
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let app, page;
const pageErrors = [];

function run(n, extra = []) {
  const raw = execFileSync(setup(n), ['install', program, ...extra], {
    env: { ...process.env, PATROL_SETUP_FIXTURE: fixture },
    timeout: 180000, windowsHide: true, encoding: 'utf8',
  });
  return JSON.parse(raw.trim());
}
function mustInstall(n, extra) {
  const result = run(n, extra);
  assert.equal(result.ok, true, result.error || JSON.stringify(result));
  assert.equal(installed().Version, expected(n));
  assert.equal(installed().Path.toLowerCase(), program.toLowerCase());
  checkManual();
  return result;
}
async function open(n) {
  assert(fs.realpathSync.native(game).toLowerCase().startsWith(fixture.toLowerCase() + '\\'));
  app = await _electron.launch({
    executablePath: game, cwd: program, timeout: 30000,
    args: ['--patrol-hidden-test', '--user-data-dir=' + profile,
      '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows'],
  });
  const identity = await app.evaluate(({app}) => ({ path:app.getPath('userData'), version:app.getVersion() }));
  assert.equal(path.resolve(identity.path).toLowerCase(), profile.toLowerCase());
  assert.equal(identity.version, expected(n));
  page = await app.firstWindow({timeout:30000});
  page.on('pageerror', error => {pageErrors.push(error.message);});
  await page.waitForURL(/^http:\/\/127\.0\.0\.1:\d+\/$/, {timeout:75000});
  await page.waitForFunction(() => typeof ready !== 'undefined' && ready && ui.view === 'account', null, {timeout:30000});
  const state = await page.evaluate(() => window.patrolUpdates.state());
  assert.equal(state.current, expected(n));
  assert.equal(state.managed, true, 'Actual installed app must recognize managed-install marker');
  assert.equal(state.trusted, false, 'Unsigned fixture app must not be trusted for auto install');
}
async function close() {
  if (!app) return;
  const old = app;
  try {
    const ended = old.waitForEvent('close', {timeout:35000});
    await old.evaluate(({BrowserWindow}) => {
      const window = BrowserWindow.getAllWindows()[0];
      if (window) setTimeout(() => window.close(), 10);
    });
    await ended;
    app = null;
    await sleep(1600);
  } catch(error) {
    await old.close().catch(() => {});
    app = null;
    throw error;
  }
}
async function click(selector) {
  await page.locator(selector).last().evaluate(el => {
    if (!el || el.disabled) throw Error('Unavailable fixture action');
    el.click();
  }, undefined, {timeout:7000});
}
async function sign(register) {
  const type = register ? 'register' : 'login';
  if (!(await page.locator('[data-account-form="'+type+'"]').count())) await click('[data-cmd="account-'+type+'"]');
  await page.fill('[name=username]', user);
  await page.fill('[name=password]', password);
  if (register) await page.fill('[name=confirmation]', password);
  await click('[data-account-form] button[type=submit]');
  await page.waitForFunction(name => account.profile?.username === name && ui.view !== 'account', user, {timeout:25000});
}
async function snapshot() {
  return page.evaluate(() => ({
    id:account.profile.id, pilotXp:account.profile.pilotXp,
    funds:[account.inventory.coins,account.inventory.diamonds,account.inventory.parts],
    aircraft:account.inventory.hangar.aircraft, items:account.inventory.hangar.items,
    fitted:account.inventory.hangar.fitted, active:account.inventory.hangar.active
  }));
}
async function assertPrefs() {
  const actual = await page.evaluate(() => ({tutorial:tutorial.saves().next, hud:options.hudMap}));
  assert.deepEqual(actual, {tutorial:8, hud:1.2});
}
async function main() {
  mustInstall(40);
  await open(40);
  await sign(true);
  const denied = run(41);
  assert.equal(denied.ok, false, 'Upgrade must not run while the fixture game is open');
  assert.match(denied.error || '', /\u9000\u51fa\s*Patrol 3|close(?:\s+the)?\s+game/i);
  assert.equal(installed().Version, expected(40));
  assert.equal(await page.evaluate(() => account.profile.username), user);
  await page.evaluate(async () => {
    options.hudMap = 1.2;
    store.set('options', options);
    store.set('tutorial3', {completed:tutorial.steps.slice(0, 8).map(step => step.id),next:8});
    if (!await account.flushPreferences()) throw Error('Synthetic preferences failed to save');
  });
  await assertPrefs();
  const before=await snapshot();
  await close();
  const previousHash = hash(db);
  const oldGameHash=hash(game);
  const fault = run(41, ['fail-after-swap']);
  assert.equal(fault.ok,false,'The fixture intentionally interrupts the program-directory swap');
  assert.match(fault.error || '', /Injected transaction failure/);
  assert.equal(installed().Version,expected(40));
  assert.equal(hash(db),previousHash,'Rollback must not write the game database');
  checkManual();
  assert.equal(hash(game),oldGameHash,'Failure must restore the exact old launch executable');
  const upgrade=mustInstall(41);
  assert.equal(upgrade.retained,program+'.previous-managed');
  assert.equal(hash(path.join(upgrade.retained,'Patrol 3.exe')),oldGameHash,'Managed rollback must remain a complete launchable program');
  assert.ok(fs.statSync(path.join(upgrade.retained,'resources','server.jar')).isFile(),'Managed rollback dependencies remain');
  assert.equal(hash(db), previousHash, 'Installer must not write the game save');
  await open(41);
  const rollback = path.join(backups, 'before-'+expected(41)+'-'+previousHash+'.mv.db');
  assert(fs.lstatSync(rollback).isFile(), 'Managed app must make a pre-upgrade H2 backup');
  assert.equal(hash(rollback), previousHash);
  await sign(false);
  await assertPrefs();
  assert.deepEqual(await snapshot(),before,'Pilot and carried inventory must survive schema migration');
  await close();
  await open(41);
  await sign(false);
  await assertPrefs();
  assert.deepEqual(await snapshot(),before,'Pilot and carried inventory must survive schema migration');
  await close();
  assert.deepEqual(pageErrors, []);
  checkManual();
  console.log(JSON.stringify({ok:true,fixture,tests:'4.0 running game refused; 4.0.0 -> 4.1.0 at same E: path; same account, lesson and HUD settings after relaunch; injected install rollback and unchanged database; matching H2 backup; intact single managed rollback; fixture manual files preserved.'}));
}
main().catch(async error => {
  await close().catch(() => {});
  console.error(error);
  process.exitCode = 1;
});
