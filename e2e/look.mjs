// Screenshot cepat tanpa onboarding; opsi: tema, lebar, aksi JS sebelum foto.
import { chromium } from 'playwright';
const [url = 'http://localhost:5173/', out = 'e2e/screenshots/look.png', width = '1280', theme = 'light', action = ''] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: Number(width), height: 800 } });
await page.addInitScript((theme) => {
  localStorage.setItem('iotlab.game', JSON.stringify({ onboarded: true }));
  localStorage.setItem('iotlab.prefs', JSON.stringify({ theme, quality: 'medium', lang: 'id' }));
}, theme);
const errs = [];
page.on('console', (m) => { if (m.type() === 'error') errs.push(`[error] ${m.text()}`); });
page.on('pageerror', (e) => errs.push(`[pageerror] ${e.message}`));
await page.goto(url);
await page.waitForTimeout(3500);
if (action) { await page.evaluate(action); await page.waitForTimeout(3000); }
await page.screenshot({ path: out });
console.log(errs.join('\n') || 'NO CONSOLE ERRORS');
await browser.close();
