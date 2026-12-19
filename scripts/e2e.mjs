// End-to-end smoke test in Mode Lokal: drives the built game in a real Chrome with WebGL.
// Usage: npm run build && node scripts/e2e.mjs   (serves dist/ on a local port)
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join } from 'node:path';

const DIST = new URL('../dist/', import.meta.url).pathname;
const OUT = process.env.SHOTS || '/tmp/dunia-shots';
await mkdir(OUT, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const server = createServer(async (req, res) => {
  const p = join(DIST, decodeURIComponent((req.url || '/').split('?')[0]).replace(/\/$/, '/index.html'));
  try { const body = await readFile(p); res.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream' }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
}).listen(0);
const url = `http://127.0.0.1:${server.address().port}/`;

const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const results = []; const errors = [];
const check = (name, ok, info = '') => { results.push({ name, ok, info }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info ? ' — ' + info : ''}`); };

async function run(viewport, tag) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, hasTouch: tag === 'mobile' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${tag}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${tag} console: ${m.text()}`); });
  await page.goto(url);
  await page.getByTestId('local-mode').click();
  await page.getByTestId('coins').waitFor({ timeout: 15000 });
  const coins0 = await page.getByTestId('coins').innerText();
  check(`${tag}: local mode starts with 300 coins`, coins0.replace(/\D/g, '') === '300', coins0);
  await page.screenshot({ path: `${OUT}/${tag}-home.png` });

  // aquarium 3D
  await page.getByTestId('nav-aquarium').click();
  await page.locator('canvas').waitFor({ timeout: 20000 });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${OUT}/${tag}-aquarium.png` });
  const px = await page.evaluate(() => { const c = document.querySelector('canvas'); return c ? [c.width, c.height] : null; });
  check(`${tag}: aquarium canvas renders`, !!px && px[0] > 100, JSON.stringify(px));

  // feed (the control dock starts collapsed on phones)
  if (!(await page.getByTestId('feed-food_basic').count())) await page.locator('.dock-handle').click();
  await page.getByTestId('feed-food_basic').click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/${tag}-feeding.png` });
  const feedBtn = await page.getByTestId('feed-food_basic').innerText();
  check(`${tag}: feeding uses one portion`, /×19/.test(feedBtn), feedBtn.replace(/\n/g, ' '));

  // clean + cooldown
  await page.getByTestId('clean').click();
  await page.waitForTimeout(400);
  check(`${tag}: clean starts cooldown`, await page.getByTestId('clean').isDisabled());

  // water change uses one dose of conditioner
  await page.getByTestId('water-10').click();
  await page.waitForTimeout(400);
  const condTxt = await page.getByTestId('conditioner').locator('xpath=..').innerText();
  check(`${tag}: water change uses conditioner`, /9/.test(condTxt), condTxt);
  check(`${tag}: water test strip visible`, await page.getByTestId('water-test').isVisible());

  // filter media: two slots in the starter filter, rinse in tank water
  await page.getByRole('tab', { name: 'Filter' }).click();
  const slots = await page.getByTestId('media-slot').count();
  check(`${tag}: starter filter has 2 media`, slots === 2, String(slots));
  await page.getByTestId('rinse-tank').first().click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/${tag}-filter.png` });
  await page.getByRole('tab', { name: 'Tes air' }).click();
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${OUT}/${tag}-water.png` });

  // fish inspect via list
  await page.getByRole('tab', { name: /Ikan/ }).click();
  await page.getByTestId('fish-row').first().click();
  await page.getByTestId('fish-panel').waitFor();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/${tag}-inspect.png` });
  check(`${tag}: fish inspect panel`, await page.getByTestId('fish-panel').isVisible());
  await page.getByTestId('reset-camera').click();

  // pond 3D
  await page.getByTestId('nav-pond').click();
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${OUT}/${tag}-pond.png` });
  check(`${tag}: pond renders`, await page.locator('canvas').isVisible());

  // shop: buy a fish into the aquarium
  await page.getByTestId('nav-shop').click();
  const coinsBefore = Number((await page.getByTestId('coins').innerText()).replace(/\D/g, ''));
  await page.getByTestId('shop-fantail').getByRole('button').click();
  await page.getByTestId('buy-into-aquarium').click();
  await page.waitForTimeout(500);
  const coins1 = (await page.getByTestId('coins').innerText()).replace(/\D/g, '');
  check(`${tag}: buying Fantail costs 50`, coins1 === String(coinsBefore - 50), `${coinsBefore} -> ${coins1}`);
  await page.screenshot({ path: `${OUT}/${tag}-shop.png` });

  // locked species cannot be bought
  const lockedHasBtn = await page.getByTestId('shop-arowana_red').getByRole('button').count().catch(() => 0);
  check(`${tag}: locked species shows no buy button`, lockedHasBtn === 0);

  // challenges: own 3 fish -> claim
  await page.getByTestId('nav-challenges').click();
  const claim = page.getByTestId('claim-b_own3');
  check(`${tag}: challenge b_own3 claimable`, await claim.isVisible());
  if (await claim.isVisible()) { await claim.click(); await page.waitForTimeout(400); }
  const coins2 = (await page.getByTestId('coins').innerText()).replace(/\D/g, '');
  check(`${tag}: claim adds reward`, Number(coins2) > Number(coins1), `${coins1} -> ${coins2}`);
  check(`${tag}: claim cannot repeat`, (await page.getByTestId('claim-b_own3').count()) === 0);
  await page.screenshot({ path: `${OUT}/${tag}-challenges.png` });

  for (const s of ['collection', 'inventory', 'profile', 'settings']) { await page.getByTestId(`nav-${s}`).click(); await page.waitForTimeout(200); await page.screenshot({ path: `${OUT}/${tag}-${s}.png` }); }

  // persistence: reload keeps progress
  await page.reload();
  await page.getByTestId('coins').waitFor({ timeout: 15000 });
  const coins3 = (await page.getByTestId('coins').innerText()).replace(/\D/g, '');
  check(`${tag}: progress persists after reload`, coins3 === coins2, coins3);

  // add a second aquarium: locked at level 1, then (test setup) give level 3 + coins in the local save
  await page.getByTestId('nav-home').click();
  check(`${tag}: add-aquarium card locked at level 1`, (await page.getByTestId('add-card-aquarium').innerText()).includes('🔒'));
  await page.evaluate(() => { const k = 'dunia-ikan-local-v1'; const s = JSON.parse(localStorage.getItem(k)); s.xp = 600; s.coins = 3000; localStorage.setItem(k, JSON.stringify(s)); });
  await page.reload(); await page.getByTestId('coins').waitFor({ timeout: 15000 });
  await page.getByTestId('nav-home').click();
  const addBtn = page.getByTestId('add-aquarium');
  await addBtn.click(); await addBtn.click();
  await page.locator('.hud-title select').waitFor({ timeout: 5000 });
  const sel = await page.locator('.hud-title select').evaluate((el) => ({ n: el.options.length, cur: el.options[el.selectedIndex].text }));
  check(`${tag}: second aquarium bought and opened`, sel.n === 2 && sel.cur === 'Akuarium 2', JSON.stringify(sel));
  const coins4 = Number((await page.getByTestId('coins').innerText()).replace(/\D/g, ''));
  check(`${tag}: second aquarium cost 600`, coins4 <= 2400 && coins4 > 2000, String(coins4));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/${tag}-new-aquarium.png` });
  // the old aquarium stands next to the new one, with an empty cabinet for the next
  check(`${tag}: neighbour aquarium labelled in 3D`, (await page.getByTestId('unit-label').allTextContents()).includes('Akuarium Utama'));
  // zoom out to see the whole row
  const box = await page.getByTestId('stage').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.35);
  for (let i = 0; i < 12; i++) { await page.mouse.wheel(0, 400); await page.waitForTimeout(60); }
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}/${tag}-aquarium-zoomout.png` });
  check(`${tag}: expansion spot shown for 3rd aquarium`, await page.getByTestId('ghost-aquarium').isVisible());
  await page.getByText('Akuarium Utama', { exact: true }).and(page.getByTestId('unit-label')).click();
  await page.waitForTimeout(1200);
  const cur = await page.locator('.hud-title select').evaluate((el) => el.options[el.selectedIndex].text);
  check(`${tag}: tapping neighbour switches to it`, cur === 'Akuarium Utama', cur);
  await page.screenshot({ path: `${OUT}/${tag}-aquarium-row.png` });
  // pond: dig a second pond from the staked-out plot in the garden
  await page.getByTestId('nav-pond').click(); await page.waitForTimeout(1200);
  const plotBtn = page.getByTestId('ghost-pond').getByTestId('add-pond');
  await plotBtn.click(); await plotBtn.click();
  await page.waitForTimeout(1800);
  const ponds = await page.locator('.hud-title select').evaluate((el) => [...el.options].map((o) => o.text));
  check(`${tag}: second pond dug from the plot`, ponds.length === 2 && ponds.includes('Kolam 2'), JSON.stringify(ponds));
  check(`${tag}: old pond visible next to the new one`, (await page.getByTestId('unit-label').allTextContents()).includes('Kolam Utama'));
  await page.screenshot({ path: `${OUT}/${tag}-pond-row.png` });
  await page.getByTestId('nav-home').click(); await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/${tag}-home-add.png`, fullPage: true });
  await page.getByTestId('nav-settings').click();
  await page.getByTestId('q-low').click();
  await page.getByTestId('nav-aquarium').click(); await page.waitForTimeout(1500);
  check(`${tag}: low quality still renders`, await page.locator('canvas').isVisible());
  await ctx.close();
}

try {
  await run({ width: 1280, height: 800 }, 'desktop');
  await run({ width: 390, height: 844 }, 'mobile');
} catch (e) { check('run without exceptions', false, String(e).slice(0, 400)); }
const relevant = errors.filter((e) => !/WebGL|GPU stall|swiftshader|favicon|fonts\.g/i.test(e));
check('no page errors', relevant.length === 0, relevant.slice(0, 5).join(' | '));
await browser.close(); server.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed. Screenshots: ${OUT}`);
process.exit(failed ? 1 : 0);
