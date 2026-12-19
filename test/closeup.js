const { launch, tmp } = require('./e2e-helpers');
const path = require('path');
(async () => {
  const out = process.argv[2];
  const { app, page } = await launch({ vault: tmp('v-'), extraConfig: { tutorialDone: true } });
  await page.evaluate(() => {
    document.body.innerHTML = mascotDefs() + '<div id="x"></div>';
    const x = document.getElementById('x'); // styled from script: the app's CSP blocks inline style attributes
    x.style.cssText = 'position:fixed;inset:0;background:linear-gradient(#FF9F8A,#F2557A 55%,#5B3A9E);display:flex;flex-wrap:wrap;justify-content:center;align-items:center';
    for (const [m, f, w, h] of [['idle', 'full', 180, 212], ['cheer', 'full', 180, 212], ['wow', 'full', 120, 142], ['oops', 'full', 120, 142], ['wave', 'full', 120, 142], ['idle', 'bust', 200, 186], ['idle', 'bust', 78, 76]]) {
      const d = document.createElement('div'); d.style.cssText = `width:${w}px;height:${h}px`; d.innerHTML = mascotSVG(m, f); x.appendChild(d);
    }
    document.querySelectorAll('.mascot').forEach((m) => { m.style.width = '100%'; m.style.height = '100%'; m.style.overflow = 'visible'; });
  });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(out, 'closeup.png') });
  await page.evaluate(() => { const x = document.getElementById('x'); x.innerHTML = mascotSVG('idle'); x.firstElementChild.style.cssText = 'width:380px;height:448px'; });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(out, 'closeup-big.png') });
  await app.close();
})().catch((e) => { console.error(e.message.split('\n')[0]); process.exit(1); });
