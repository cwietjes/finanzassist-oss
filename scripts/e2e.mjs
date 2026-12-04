// End-to-End-Prüfung gegen eine laufende Instanz (lokal oder in der CI).
// Voraussetzung: App läuft mit DEMO_LOGIN_ENABLED=true auf einer leeren Datenbank.
// Aufruf: BASE_URL=http://localhost:3000 node scripts/e2e.mjs
import { chromium } from 'playwright';
import sharp from 'sharp';

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const failures = [];
const check = (name, ok, detail = '') => {
    console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${detail ? ` – ${detail}` : ''}`);
    if (!ok) failures.push(name);
};

// Minimales, gültiges PDF mit Text, damit die PDF-Texterkennung wirklich läuft
function makePdf() {
    const text = 'BT /F1 18 Tf 50 750 Td (REWE Markt Summe EUR 12,34 Datum 04.11.2026) Tj ET';
    const objs = [
        '<< /Type /Catalog /Pages 2 0 R >>',
        '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
        '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
        `<< /Length ${text.length} >>\nstream\n${text}\nendstream`,
        '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    ];
    let out = '%PDF-1.4\n';
    const offsets = [];
    objs.forEach((o, i) => { offsets.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
    const xref = out.length;
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offsets.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('');
    out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    return Buffer.from(out, 'latin1');
}

const jpeg = await sharp({ create: { width: 600, height: 800, channels: 3, background: '#fff' } })
    .composite([{ input: Buffer.from('<svg width="600" height="800"><text x="40" y="100" font-size="40">EDEKA Summe 9,99</text></svg>'), top: 0, left: 0 }])
    .jpeg()
    .toBuffer();

const browser = await chromium.launch();
try {
    // --- Ohne Anmeldung: geschützte Wege müssen gesperrt sein
    const anon = await browser.newContext();
    const a = anon.request;
    check('Dashboard ohne Login leitet um', (await a.get(`${BASE}/dashboard`, { maxRedirects: 0 })).status() === 302);
    check('Belegfotos ohne Login gesperrt', (await a.get(`${BASE}/uploads/x.jpg`)).status() === 401);
    check('Steuer-Export ohne Login gesperrt', (await a.get(`${BASE}/api/export/tax`)).status() === 401);
    check('Upload ohne Login gesperrt', (await a.post(`${BASE}/api/upload`, { multipart: { file: { name: 'x.jpg', mimeType: 'image/jpeg', buffer: jpeg } } })).status() === 401);
    await anon.close();

    // --- Mit Demo-Login
    const page = await browser.newPage();
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    await page.goto(`${BASE}/`);
    await page.click('text=Demo ansehen');
    await page.waitForURL('**/dashboard', { timeout: 60000 });
    check('Demo-Login führt zum Dashboard', new URL(page.url()).pathname === '/dashboard');

    const pages = ['/dashboard', '/dashboard/documents', '/dashboard/housing', '/dashboard/finance',
        '/dashboard/prices', '/dashboard/statistics', '/dashboard/finance/calendar'];
    for (const path of pages) {
        const r = await page.goto(BASE + path);
        check(`Seite ${path} lädt`, r.status() === 200, `HTTP ${r.status()}`);
    }

    // Neue Auswertungen
    for (const path of ['/dashboard/monat', '/dashboard/abos', '/dashboard/steuer', '/dashboard/sparziele']) {
        const r = await page.goto(BASE + path);
        check(`Seite ${path} lädt`, r.status() === 200, `HTTP ${r.status()}`);
    }

    // Sparziel anlegen und einzahlen
    await page.goto(`${BASE}/dashboard/sparziele`);
    await page.fill('input[name=name]', 'E2E Urlaub');
    await page.fill('input[name=target]', '1500');
    await page.click('text=Ziel anlegen');
    await page.waitForTimeout(1500);
    check('Sparziel wird angelegt', (await page.locator('text=E2E Urlaub').count()) > 0);
    const deposit = page.locator('form:has(input[name=id]) input[name=amount]').first();
    if (await deposit.count()) {
        await deposit.fill('150');
        await page.locator('form:has(input[name=amount]) button:text("Einzahlen")').first().click();
        await page.waitForTimeout(1500);
        check('Einzahlung wird gutgeschrieben', (await page.locator('text=/150,00.*1.500,00/').count()) > 0);
    }

    // Chat: Frage nach Ausgaben wird direkt aus den Daten beantwortet
    const chat = await page.request.post(`${BASE}/api/chat`, { data: { message: 'Wieviel habe ich insgesamt für Lebensmittel ausgegeben?' } });
    const chatBody = await chat.json().catch(() => ({}));
    check('Chat beantwortet Ausgabenfrage aus den Daten', chat.status() === 200 && /ausgegeben/.test(chatBody.answer || ''), (chatBody.answer || '').slice(0, 90));

    await page.goto(`${BASE}/dashboard/housing`);
    check('Zählerstand wird angezeigt', (await page.locator('text=/2\\.480 kWh/').count()) > 0);

    // --- Upload: Bild und PDF (beide müssen durchlaufen, nicht nur "irgendeine Antwort")
    for (const [name, buffer, mimeType] of [['test-beleg.jpg', jpeg, 'image/jpeg'], ['test-rechnung.pdf', makePdf(), 'application/pdf']]) {
        const r = await page.request.post(`${BASE}/api/upload`, {
            multipart: { file: { name, mimeType, buffer } },
            timeout: 180000,
        });
        const body = await r.json().catch(() => ({}));
        check(`Upload ${name}`, r.status() === 200 && body.success === true, `HTTP ${r.status()} ${body.message || ''}`);
    }

    // Hochgeladenes Foto ist direkt abrufbar (mit Anmeldung) und ohne Anmeldung gesperrt
    const upl = await page.request.post(`${BASE}/api/upload`, { multipart: { file: { name: 'sichtbar.jpg', mimeType: 'image/jpeg', buffer: jpeg } }, timeout: 180000 });
    const uplBody = await upl.json().catch(() => ({}));
    const photoUrl = uplBody.documents?.[0]?.fileUrl;
    if (photoUrl) {
        const got = await page.request.get(`${BASE}${photoUrl}`);
        check('Hochgeladenes Foto ist abrufbar', got.status() === 200 && (got.headers()['content-type'] || '').startsWith('image/'), `HTTP ${got.status()} ${got.headers()['content-type'] || ''}`);
        const anonCtx = await browser.newContext();
        const anonGet = await anonCtx.request.get(`${BASE}${photoUrl}`);
        check('Foto ohne Anmeldung gesperrt', anonGet.status() === 401, `HTTP ${anonGet.status()}`);
        await anonCtx.close();
    } else {
        check('Upload liefert Foto-Adresse', false);
    }

    // --- Server Action über die Oberfläche: Zahlungsstatus umschalten
    await page.goto(`${BASE}/dashboard/documents`);
    const toggleSel = '[title="Klicken, um Zahlungsstatus umzuschalten (Ampelsystem)"]';
    const toggle = page.locator(toggleSel).first();
    if (await toggle.count()) {
        const before = (await toggle.innerText()).trim();
        await toggle.click();
        await page.waitForTimeout(2500);
        await page.reload();
        const after = (await page.locator(toggleSel).first().innerText()).trim();
        check('Zahlungsstatus umschalten (Server Action)', before !== after, `"${before}" → "${after}"`);
    } else {
        check('Zahlungsstatus-Schalter gefunden', false);
    }

    // --- Steuer-Export: gültige ZIP-Datei mit Excel-Übersicht
    const year = new Date().getFullYear();
    const exp = await page.request.get(`${BASE}/api/export/tax?year=${year}`, { timeout: 120000 });
    const zip = await exp.body();
    check('Steuer-Export liefert ZIP', exp.status() === 200 && zip.subarray(0, 2).toString() === 'PK', `HTTP ${exp.status()}, ${zip.length} Bytes`);
    check('Steuer-Export enthält Excel-Übersicht', zip.toString('latin1').includes(`Finanzuebersicht_${year}.xlsx`));

    // Dokumente: Garantie-Liste und Foto-Funktionen
    await page.goto(`${BASE}/dashboard/documents`);
    check('Garantie-Liste wird angezeigt', (await page.locator('text=Aktive Herstellergarantien').count()) > 0);
    check('Garantie ohne Foto wird gekennzeichnet', (await page.locator('text=kein Foto').count()) > 0);
    check('Beleg ohne Foto bietet "Foto hinzufügen"', (await page.locator('button:text("Foto hinzufügen")').count()) > 0);
    check('Beleg mit Foto bietet direkten Foto-Link', (await page.locator('a[title="Foto bzw. PDF des Belegs öffnen"]').count()) > 0);

    // Erinnerungs-Endpunkt: ohne Cron-Secret immer gesperrt
    const rem = await page.request.get(`${BASE}/api/cron/reminders`);
    check('Erinnerungen ohne Secret gesperrt', rem.status() === 401, `HTTP ${rem.status()}`);

    // Beleg-Eingang: mehrere Fotos in einer Anfrage (nur wenn API_SECRET gesetzt ist)
    if (process.env.API_SECRET) {
        const form = new FormData();
        form.append('file', new Blob([jpeg], { type: 'image/jpeg' }), 'multi-1.jpg');
        form.append('file', new Blob([jpeg], { type: 'image/jpeg' }), 'multi-2.jpg');
        const ing = await page.request.post(`${BASE}/api/ingest`, {
            headers: { Authorization: `Bearer ${process.env.API_SECRET}` },
            multipart: form,
            timeout: 180000,
        });
        const ingBody = await ing.json().catch(() => ({}));
        check('Beleg-Eingang: zwei Fotos in einer Anfrage', ing.status() === 200 && ingBody.count === 2, `HTTP ${ing.status()}, ${ingBody.count ?? '?'} Belege`);
    } else {
        console.log('SKIP Beleg-Eingang mehrere Fotos – API_SECRET nicht gesetzt');
    }

    check('Keine Laufzeitfehler im Browser', pageErrors.length === 0, pageErrors.slice(0, 2).join(' | '));
} finally {
    await browser.close();
}

if (failures.length) {
    console.log(`\n${failures.length} Prüfung(en) fehlgeschlagen: ${failures.join(', ')}`);
    process.exit(1);
}
console.log('\nAlle End-to-End-Prüfungen bestanden.');
