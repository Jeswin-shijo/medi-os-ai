// Screenshots + horizontal-overflow check for the reception screens at 7 widths.
// Usage: API=http://localhost:4500/api WEB=http://localhost:5185 OUT=<dir> npx playwright@1.63.0 ... node scripts/screens-reception.mjs
// Needs a running API (sample providers) and web dev server. Creates a cash visit, a display and a test
// doctor through the API, and removes the devices / deactivates the doctor at the end.
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const API = (process.env.API || 'http://localhost:4500/api').replace(/\/+$/, '');
const WEB = (process.env.WEB || 'http://localhost:5185').replace(/\/+$/, '');
const OUT = process.env.OUT || './t16';
// Local only: this script signs in as admin and creates/edits devices, doctors, visits and tokens.
for (const [name, u] of [['API', API], ['WEB', WEB]]) {
  let host = '';
  try { host = new URL(u).hostname; } catch { /* invalid */ }
  if (!['localhost', '127.0.0.1'].includes(host)) { console.error(`Refusing to run: ${name}=${u} is not localhost / 127.0.0.1.`); process.exit(2); }
}
const WIDTHS = [390, 768, 1024, 1280, 1366, 1440, 1920];
mkdirSync(OUT, { recursive: true });

let chromium;
try { ({ chromium } = await import('playwright')); } catch { ({ chromium } = createRequire(process.cwd() + '/')('playwright')); }

const H = { 'X-MediOS-Client': 'mobile', 'Content-Type': 'application/json' };
async function call(method, path, body, auth) {
  const res = await fetch(API + path, { method, headers: { ...H, ...(auth ? { Authorization: auth } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const j = await res.json().catch(() => null);
  if (res.status >= 300) throw new Error(`${method} ${path} -> ${res.status} ${JSON.stringify(j)}`);
  return j && 'data' in j ? j.data : j;
}

const created = { visitIds: [], tokenLabels: [], usedFallback: false, kiosk: null, display: null, doctor: null, doctorBody: null, adminAuth: '' };
async function setup() {
  const login = await call('POST', '/auth/login', { email: 'admin@medios.ai', password: 'Admin@123' });
  const auth = `Bearer ${login.accessToken}`; created.adminAuth = auth;
  const k = await call('POST', '/queue/displays', { name: 'T16 kiosk', kind: 'kiosk' }, auth);
  const d = await call('POST', '/queue/displays', { name: 'T16 display', kind: 'display' }, auth);
  created.kiosk = k; created.display = d;
  const body = { name: 'Dr. E2E Test', departmentCode: 'gen-med', qualifications: 'MBBS', fee: 300, room: 'Consultation Room', tokenPrefix: 'T', avgConsultMinutes: 10, sessions: [{ days: [0, 1, 2, 3, 4, 5, 6], start: '00:00', end: '23:59' }] };
  created.doctorBody = body;
  const ex = (await call('GET', '/opd/doctors', undefined, auth)).find((x) => x.name === body.name);
  const doc = ex ? await call('PATCH', `/opd/doctors/${ex.id ?? ex._id}`, { ...body, active: true }, auth) : await call('POST', '/opd/doctors', body, auth);
  doc.id = doc.id ?? doc._id; created.doctor = doc;
  // One cash visit waiting for staff, and one paid token to track.
  const kauth = `Kiosk ${k.key}`;
  const pts = await call('GET', '/patients?limit=100', undefined, auth);
  const list = Array.isArray(pts) ? pts : pts.patients ?? pts.items ?? pts.data ?? [];
  const digits = (p) => String(p.phone ?? '').replace(/\D/g, '').slice(-10);
  let cash = 0; let trackCode = ''; let cashVisitId = '';
  for (const p of list.filter((x) => digits(x).length === 10)) {
    if (cash >= 2) break;
    try {
      const sent = await call('POST', '/reception/kiosk/otp/send', { phone: digits(p) }, kauth);
      const ver = await call('POST', '/reception/kiosk/otp/verify', { phone: digits(p), code: sent.sampleCode }, kauth);
      const mine = ver.patients.find((x) => x.patient.uhid === p.uhid); if (!mine) continue;
      const v = await call('POST', '/reception/kiosk/visits', { session: mine.session, doctorId: doctor().id }, kauth);
      created.visitIds.push(v.id);
      await call('POST', `/reception/kiosk/visits/${v.id}/pay`, { method: cash === 0 ? 'CASH' : 'UPI' }, kauth);
      if (cash === 1) {
        await call('POST', `/reception/kiosk/visits/${v.id}/sample-complete`, undefined, kauth);
        for (let i = 0; i < 20 && !trackCode; i++) {
          const vv = await call('GET', `/reception/kiosk/visits/${v.id}`, undefined, kauth);
          trackCode = vv?.token?.trackCode ?? ''; if (vv?.token?.label) created.tokenLabels.push(vv.token.label); if (!trackCode) await new Promise((r) => setTimeout(r, 250));
        }
      }
      if (cash === 0) cashVisitId = v.id;
      cash++;
    } catch { /* patient already has a token; try the next */ }
  }
  if (!trackCode) {
    // Reruns use up the demo patients without a token; fall back to a card tap on the seeded patient that already holds one.
    console.log('card-tap fallback used for the track code (token not created by this run, left alone)');
    created.usedFallback = true;
    try { trackCode = (await call('POST', '/reception/kiosk/identify/card', { cardId: '04:a1:b2:c3' }, kauth)).activeToken?.trackCode ?? ''; } catch { /* none */ }
  }
  return { displayKey: d.key, trackCode, cashVisits: cash, cashVisitId };
}
const doctor = () => created.doctor;

async function cleanup() {
  const a = created.adminAuth; if (!a) return;
  // Only what this run created: its visits (if still awaiting) and its tokens (if still waiting).
  await Promise.allSettled(created.visitIds.map((id) => call('POST', `/reception/visits/${id}/cancel`, undefined, a)));
  try {
    const board = await call('GET', '/queue', undefined, a);
    const mine = new Set(created.tokenLabels);
    await Promise.allSettled((board.tokens ?? []).filter((t) => mine.has(t.label) && t.status === 'waiting').map((t) => call('POST', `/queue/tokens/${t.id ?? t._id}/cancel`, undefined, a)));
  } catch { /* best effort */ }
  await Promise.allSettled([
    created.doctor && call('PATCH', `/opd/doctors/${created.doctor.id}`, { ...created.doctorBody, active: false }, a),
    created.kiosk && call('DELETE', `/queue/displays/${created.kiosk.display.id}`, undefined, a),
    created.display && call('DELETE', `/queue/displays/${created.display.display.id}`, undefined, a),
  ].filter(Boolean));
}

const results = [];
async function overflow(page, name, w) {
  await page.waitForTimeout(500);
  const o = await page.evaluate(() => {
    const el = document.scrollingElement; const iw = window.innerWidth;
    const wide = [...document.querySelectorAll('body *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > iw + 1 && getComputedStyle(e).position !== 'fixed'; }).slice(0, 4).map((e) => `${e.tagName.toLowerCase()}.${String(e.className).slice(0, 30)}`);
    return { sw: el.scrollWidth, iw, wide };
  });
  const bad = o.sw > o.iw;
  results.push({ name, w, bad });
  console.log(`${bad ? 'OVERFLOW' : 'ok      '} ${name} @${w}: scrollWidth ${o.sw} / ${o.iw}${bad ? ' culprits ' + o.wide.join(', ') : ''}`);
  await page.screenshot({ path: `${OUT}/${name}-${w}.png`, fullPage: true });
}

async function signIn(page, email) {
  await page.goto(WEB + '/');
  await page.locator('input[type=email], input[name=email], input[type=text]').first().fill(email);
  await page.locator('input[type=password]').first().fill('Admin@123');
  await page.locator('button[type=submit]').first().click();
  await page.locator('.app-sidebar, nav.sidebar-nav').first().waitFor({ state: 'attached', timeout: 15000 });
}
async function goTo(page, label) {
  const btn = page.locator(`nav.sidebar-nav button[aria-label^="${label}"]`).first();
  if (!(await btn.isVisible())) { await page.getByLabel('Open menu').click(); await page.waitForTimeout(350); }
  await btn.click();
  await page.waitForTimeout(700);
}

const info = await setup().catch(async (err) => { console.error(`Setup failed: ${err.message}`); await cleanup(); process.exit(2); });
console.log(`setup: ${info.cashVisits} visits created, track code ${info.trackCode ? 'yes' : 'NO'}`);
if (!info.cashVisitId || !info.trackCode) {
  console.error('Setup incomplete: need one cash visit and one tracking code. Reseed medios_reception_dev and rerun.');
  await cleanup();
  process.exit(2);
}
const browser = await chromium.launch();
try {
  for (const w of WIDTHS) {
    const h = w < 800 ? 844 : 900;
    for (const role of ['frontdesk', 'admin']) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h } });
      const page = await ctx.newPage();
      await signIn(page, `${role}@medios.ai`);
      await goTo(page, 'Token Queue');
      await page.waitForTimeout(800);
      await overflow(page, `queue-${role}`, w);
      if (role === 'admin') {
        await goTo(page, 'Settings');
        for (const [tab, name] of [['Departments', 'settings-departments'], ['Reception Kiosk', 'settings-reception']]) {
          await page.getByRole('tab', { name: tab }).or(page.getByRole('button', { name: tab })).first().click();
          await page.waitForTimeout(700);
          await overflow(page, name, w);
          if (tab === 'Departments') {
            const edit = page.getByRole('button', { name: /Edit Dr\. E2E Test/ }).first();
            if (!(await edit.isVisible().catch(() => false))) throw new Error('"Edit Dr. E2E Test" button not found on Settings -> Departments');
            await edit.click();
            await page.waitForTimeout(500);
            await overflow(page, 'doctor-dialog', w);
            await page.keyboard.press('Escape');
            await page.getByRole('button', { name: /^(Cancel|Close)$/ }).first().click({ timeout: 1500 }).catch(() => {});
          }
        }
      }
      await ctx.close();
    }
    const ctx = await browser.newContext({ viewport: { width: w, height: h } });
    const page = await ctx.newPage();
    await page.goto(`${WEB}/track#${info.trackCode}`); await page.waitForTimeout(1500);
    await overflow(page, 'track', w);
    await page.goto(`${WEB}/display#key=${info.displayKey}`); await page.waitForTimeout(2000);
    await overflow(page, 'display', w);
    await ctx.close();
  }
} finally {
  await browser.close();
  await cleanup();
}
const bad = results.filter((r) => r.bad);
console.log(bad.length ? `\n${bad.length} overflow(s)` : '\nno horizontal overflow');
process.exit(bad.length ? 1 : 0);
