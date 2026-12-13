'use strict';

const { _electron } = require('playwright-core');
const assert = require('node:assert/strict');
const { mkdtemp } = require('node:fs/promises');
const { join, resolve } = require('node:path');
const { tmpdir } = require('node:os');

async function waitFor(page, predicate) {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    if (await page.evaluate(predicate)) return;
    await new Promise(resolve => setTimeout(resolve, 80));
  }
  throw new Error('Desktop window timed out: ' + predicate.toString());
}

async function main() {
  const profile = await mkdtemp(join(tmpdir(), 'patrol-desktop-test-'));
  const executablePath = process.env.PATROL_DESKTOP_EXE || resolve(__dirname, '../dist/desktop/win-unpacked/Patrol.exe');
  const args = ['--patrol-hidden-test', '--user-data-dir=' + profile];
  let desktop = await _electron.launch({ executablePath, args });
  const errors = [];

  async function gamePage() {
    const page = await desktop.firstWindow();
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    await waitFor(page, () => typeof ready !== 'undefined' && ready);
    return page;
  }

  try {
    const page = await gamePage();
    assert.equal(page.url(), 'patrol://game/index.html');
    assert.equal(await page.evaluate(() => typeof window.require), 'undefined');
    assert.ok(await desktop.evaluate(({ app, Menu }) => app.isPackaged && Menu.getApplicationMenu() === null));
    await page.context().setOffline(true);
    await page.reload();
    await waitFor(page, () => typeof ready !== 'undefined' && ready);

    await page.locator('#launch').click();
    await page.locator('[data-cmd=launch]').click();
    await waitFor(page, () => game.playing);
    assert.equal(await page.evaluate(() => getComputedStyle(skybox).cursor), 'none');
    await page.keyboard.down('ControlLeft');
    await page.keyboard.down('w');
    await waitFor(page, () => ship.boost && input.axisY === 1);
    await page.keyboard.up('w');
    await page.keyboard.up('ControlLeft');
    const area = await page.locator('#world').boundingBox();
    const x = area.x + area.width / 2;
    const y = area.y + area.height / 2;
    await page.mouse.click(x, y, { button: 'left' });
    await page.mouse.click(x, y, { button: 'right' });
    await waitFor(page, () => game.run.ammo < 260 && game.run.reserve === 15);
    await page.keyboard.press('Escape');
    await waitFor(page, () => game.phase === 'paused' && document.pointerLockElement === null);
    assert.notEqual(await page.locator('[data-cmd=resume]').evaluate(button => getComputedStyle(button).cursor), 'none');
    assert.equal(await page.evaluate(() => gl.getError()), 0);
    await page.evaluate(() => { options.language = 'zh'; store.set('options', options); });
    await desktop.close();

    desktop = await _electron.launch({ executablePath, args });
    const reopened = await gamePage();
    assert.equal(await reopened.evaluate(() => options.language), 'zh');
    assert.deepEqual(errors, []);
    console.log('Packaged Windows app, offline flight, mouse weapons, Ctrl + W, and persisted settings passed');
  } finally {
    await desktop.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
