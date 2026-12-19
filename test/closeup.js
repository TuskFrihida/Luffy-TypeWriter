const { launch, tmp } = require('./e2e-helpers');
const path = require('path');
(async () => {
  const out = process.argv[2];
  const { app, page } = await launch({ vault: tmp('v-'), extraConfig: { tutorialDone: true } });
  await page.evaluate(() => {
    document.body.innerHTML = mascotDefs() + '<div id="x" style="position:fixed;inset:0;background:linear-gradient(#FF9F8A,#F2557A 55%,#5B3A9E);display:flex;gap:0;flex-wrap:wrap;justify-content:center;align-items:center"></div>';
    const x = document.getElementById('x');
    for (const m of ['idle', 'cheer']) { const d = document.createElement('div'); d.style.cssText = 'width:240px;height:276px'; d.innerHTML = mascotSVG(m); x.appendChild(d); }
    for (const m of ['wow', 'oops', 'wave']) { const d = document.createElement('div'); d.style.cssText = 'width:150px;height:172px'; d.innerHTML = mascotSVG(m); x.appendChild(d); }
    document.querySelectorAll('.mascot').forEach((m) => { m.style.width = '100%'; m.style.height = '100%'; m.style.overflow = 'visible'; });
  });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(out, 'closeup.png') });
  await app.close();
})().catch((e) => { console.error(e.message.split('\n')[0]); process.exit(1); });
