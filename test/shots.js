// Renders key screens to PNGs for visual review:  node test/shots.js <outDir>
const { launch, tmp } = require('./e2e-helpers');
const path = require('path');
(async () => {
  const out = process.argv[2];
  const { app, page } = await launch({ vault: tmp('v-'), extraConfig: { tutorialDone: true } });
  page.on('pageerror', (e) => console.log('pageerror', e.message));
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(out, 'a-idle.png') });
  await page.evaluate(() => { document.querySelector('#mascot-idle').innerHTML = mascotSVG('cheer'); });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(out, 'a-idle-cheer.png') });
  await page.fill('#editor', "# Today's Plan\n\n## University\n- [ ] Review lecture notes\n- [ ] Finish network assignment\n\n## Health\n- [ ] Go for a run");
  await page.click('#btn-load'); await page.waitForSelector('.task'); await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(out, 'a-focus.png') });
  await page.click('.task'); await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(out, 'a-check.png') });
  await page.click('#key-view'); await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(out, 'a-list.png') });
  await page.click('#btn-help'); await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(out, 'a-tour.png') });
  await app.close();
})().catch((e) => { console.error(e.message.split('\n')[0]); process.exit(1); });
