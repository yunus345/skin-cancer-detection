// Uçtan uca tarayıcı testi: gerçek sunucu (python -m server, derlenmiş frontend'i sunar) + headless Chrome (CDP).
// Bağımlılık yok: Node 22+ (yerleşik WebSocket, fetch) ve kurulu Google Chrome.
//
//   node tests/e2e/web.mjs <senaryo> <adres> <ekran-görüntüsü-klasörü>
//
// Senaryolar ve beklenen sunucu:
//   analiz  normal sunucu                    görüntü yükle; ekrandaki sınıf ve yüzde = /api/predict cevabı;
//                                            LLM anahtarı yok: serbest soru kutusu pasif
//   spa     normal sunucu                    /kayitlar doğrudan + yenileme; /api/yok JSON 404; dist dışına çıkılamaz
//   429     DERMA_RATE_LIMIT=2               3. analizde sunucunun mesajı + "Tekrar dene (N sn)" kilitli ve geri sayıyor
//   503     DERMA_MODEL_DIR=/yok             bekleme ekranı + sunucunun 503 mesajı
//   acilis  sunucu henüz yükleniyorken başlat bekleme ekranı, model hazır olunca sayfa kendiliğinden açılır
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const [scenario, base, outDir] = process.argv.slice(2);
const IMAGE = resolve('data/raw/HAM10000_images_part_1/ISIC_0024317.jpg');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function fail(msg) {
  console.error(`BAŞARISIZ [${scenario}]: ${msg}`);
  process.exitCode = 1;
  throw new Error(msg);
}
const check = (ok, msg) => (ok ? console.log(`  ✓ ${msg}`) : fail(msg));

// --- en küçük CDP istemcisi -----------------------------------------------------------------------------------------
async function openPage() {
  // Port 0: Chrome boş bir port seçer ve profil klasörüne yazar. Sabit port, önceki koşudan kalan bir Chrome'a bağlanabilirdi.
  const profile = mkdtempSync(join(tmpdir(), 'e2e-chrome-'));
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', '--window-size=1440,900',
    `--user-data-dir=${profile}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
  let target;
  for (let i = 0; i < 50 && !target; i++) {
    await sleep(200);
    let port;
    try {
      port = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0];
    } catch {
      continue;
    }
    target = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json()).then((l) => l.find((t) => t.type === 'page')).catch(() => null);
  }
  if (!target) fail('Chrome açılamadı');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r, { once: true }));
  let id = 0;
  const pending = new Map();
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    }
  });
  const send = (method, params = {}) =>
    new Promise((res, rej) => {
      const n = ++id;
      pending.set(n, (m) => (m.error ? rej(new Error(`${method}: ${m.error.message}`)) : res(m.result)));
      ws.send(JSON.stringify({ id: n, method, params }));
    });
  await send('Page.enable');
  await send('DOM.enable');
  const page = {
    send,
    eval: async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result.value,
    goto: async (url) => {
      await send('Page.navigate', { url });
      await sleep(300);
    },
    text: () => page.eval('document.body.innerText'),
    async waitText(re, ms = 30000) {
      const end = Date.now() + ms;
      while (Date.now() < end) {
        const t = await page.text().catch(() => '');
        if (re.test(t)) return t;
        await sleep(200);
      }
      fail(`ekranda ${re} görünmedi. Ekran:\n${(await page.text().catch(() => '')).slice(0, 600)}`);
    },
    /** Kaç /api/predict isteği gönderildi (tarayıcının kendi kaydından). */
    predictCount: () => page.eval(`performance.getEntriesByType('resource').filter((e) => e.name.endsWith('/api/predict')).length`),
    async upload(path) {
      // Aynı dosya iki kez seçilince tarayıcı "change" üretmeyebilir: önce seçimi temizle. Sonra isteğin gerçekten
      // gittiğini say; yoksa test ekranda kalan eski sonucu görüp yanlışlıkla geçerdi.
      const before = await page.predictCount();
      await page.eval(`document.querySelectorAll('input[type=file]').forEach((i) => (i.value = ''))`);
      const { root } = await send('DOM.getDocument', { depth: -1 });
      const { nodeId } = await send('DOM.querySelector', { nodeId: root.nodeId, selector: 'input[type=file]' });
      await send('DOM.setFileInputFiles', { nodeId, files: [path] });
      const end = Date.now() + 60000;
      while ((await page.predictCount()) === before) {
        if (Date.now() > end) fail('yükleme /api/predict isteği göndermedi');
        await sleep(100);
      }
    },
    async shot(name) {
      const { data } = await send('Page.captureScreenshot', { format: 'png' });
      const file = join(outDir, `e2e_${name}.png`);
      writeFileSync(file, Buffer.from(data, 'base64'));
      console.log(`  ekran: ${file}`);
    },
    close: () => {
      ws.close();
      chrome.kill();
    },
  };
  return page;
}

const percent = (p) => `%${Math.floor(p * 100 + 1e-9)}`; // frontend/src/api/format.ts ile aynı kural

async function apiPredict() {
  const form = new FormData();
  form.append('image', new Blob([readFileSync(IMAGE)], { type: 'image/jpeg' }), 'x.jpg');
  form.append('gradcam', 'false');
  return fetch(`${base}/api/predict`, { method: 'POST', body: form }).then((r) => r.json());
}

// --- senaryolar -------------------------------------------------------------------------------------------------------
const scenarios = {
  async analiz(page) {
    const api = await apiPredict();
    const model = await fetch(`${base}/api/model`).then((r) => r.json());
    const name = model.classes.find((c) => c.code === api.most_likely.code).name;
    await page.goto(`${base}/analiz?demo`);
    await page.waitText(/Yalnızca dermoskopi görüntüsü/);
    await page.upload(IMAGE);
    const text = await page.waitText(/Grad-CAM: .* için/, 60000);
    check(text.includes(name), `en olası sınıf ekranda: ${name}`);
    check(text.includes(percent(api.most_likely.probability)), `yüzde ekranda ve API ile aynı: ${percent(api.most_likely.probability)}`);
    check(text.includes('Araştırma amaçlıdır, tanı aracı değildir'), 'sabit uyarı ekranda');
    check(!/ulaşılamıyor/.test(text), 'model rozeti "ulaşılamıyor" değil');
    const heatmap = await page.eval(`[...document.images].some((i) => i.src.startsWith('data:image/png') && i.naturalWidth > 0)`)
      .catch(() => false);
    const svgMap = await page.eval(`!!document.querySelector('image[href^="data:image/png"]')`);
    check(heatmap || svgMap, 'gerçek Grad-CAM haritası yüklendi');
    // Anahtarsız sunucu (run.sh anahtarları geçirmez): /model assistant.llm false, serbest soru kutusu pasif.
    check(model.assistant && model.assistant.llm === false, '/api/model assistant.llm: false (anahtar yok)');
    const ask = await page.eval(`(() => { const i = document.querySelector('input[aria-label="Soru yazın"]'); return i && [i.disabled, i.placeholder]; })()`);
    check(ask && ask[0] && ask[1].startsWith('Serbest soru kapalı'), `soru kutusu pasif: "${ask && ask[1]}"`);
    await page.shot('analiz');
  },

  async spa(page) {
    await page.goto(`${base}/kayitlar?demo`);
    await page.waitText(/Kayıtlar yalnızca bu tarayıcıda saklanır/);
    await page.send('Page.reload');
    await page.waitText(/Kayıtlar yalnızca bu tarayıcıda saklanır/);
    check(true, '/kayitlar doğrudan açıldı ve yenilemede de geldi (SPA yönlendirmesi)');
    const r = await fetch(`${base}/api/yok`);
    check(r.status === 404 && (await r.json()).error === 'bulunamadi', '/api/yok: JSON 404 (index.html değil)');
    const t = await fetch(`${base}/assets/..%2F..%2F..%2Fserver%2Fmain.py`).then((x) => x.text());
    check(!t.includes('create_app'), 'dist dışındaki dosya okunamıyor');
    const cors = await fetch(`${base}/api/health`, { headers: { Origin: 'https://baska-site.example' } });
    check(!cors.headers.get('access-control-allow-origin'), 'CORS başlığı yok: başka site API cevabını okuyamaz');
  },

  async 429(page) {
    await page.goto(`${base}/analiz?demo`);
    await page.waitText(/Yalnızca dermoskopi görüntüsü/);
    for (let i = 1; i <= 2; i++) {
      await page.upload(IMAGE);
      await page.waitText(/Grad-CAM: .* için/, 60000);
    }
    check((await page.predictCount()) === 2, 'ilk 2 analiz gönderildi ve sonuç geldi');
    await page.upload(IMAGE);
    const text = await page.waitText(/Çok fazla istek/, 30000);
    check(/dakikada en fazla 2 analiz\. \d+ saniye sonra tekrar deneyin\./.test(text), 'sunucunun 429 mesajı ekranda');
    const btn = () => page.eval(`(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.startsWith('Tekrar dene')); return b && [b.textContent, b.disabled]; })()`);
    const [label1, disabled] = await btn();
    check(disabled && /Tekrar dene \(\d+ sn\)/.test(label1), `buton kilitli ve geri sayıyor: "${label1}"`);
    await page.shot('429');
    await sleep(2100);
    const [label2] = await btn();
    const n = (l) => Number(l.match(/\((\d+) sn\)/)[1]);
    check(n(label2) < n(label1), `geri sayım ilerliyor: ${n(label1)} -> ${n(label2)}`);
    const ok = await page.eval(`fetch('/api/health').then((r) => r.status)`);
    check(ok === 200, 'sınır yalnızca /predict için: /api/health yine 200');
  },

  async 503(page) {
    await page.goto(`${base}/analiz?demo`);
    // İlk cevap "yükleniyor" olabilir (yükleme daha başarısız olmadan sorulduysa); 3 s'lik yeniden denemede "yüklenemedi".
    const text = await page.waitText(/Model yüklenemedi/, 15000);
    check(text.includes('Model yüklenemedi; sunucu yöneticisinin müdahalesi gerekiyor'), 'sunucunun 503 mesajı ekranda (yüklenemedi)');
    check(!text.includes('Birkaç saniye sonra'), 'kalıcı hatada "birkaç saniye sonra" denmiyor');
    check(text.includes('kendiliğinden yeniden dener'), 'sayfa yeniden deneyeceğini söylüyor');
    await page.shot('503');
  },

  async acilis(page) {
    await page.goto(`${base}/analiz?demo`);
    const first = await page.waitText(/Analiz sunucusu bekleniyor|Yükleniyor|Yalnızca dermoskopi/, 30000);
    check(/Analiz sunucusu bekleniyor|Yükleniyor/.test(first), 'model yüklenirken bekleme ekranı göründü');
    if (/Analiz sunucusu bekleniyor/.test(first)) check(first.includes('Model yükleniyor.'), 'mesaj: yükleniyor (yüklenemedi değil)');
    await page.waitText(/Yalnızca dermoskopi görüntüsü/, 90000);
    check(true, 'model hazır olunca analiz ekranı kendiliğinden açıldı (sayfa yenilenmeden)');
    const text = await page.waitText(/Model hazır/, 10000);
    check(!/ulaşılamıyor/.test(text), 'rozet "Model hazır" (açılıştaki 503 takılı kalmadı)');
  },
};

const page = await openPage();
try {
  console.log(`senaryo: ${scenario} (${base})`);
  await scenarios[scenario](page);
  console.log('  GEÇTİ');
} catch (e) {
  if (!process.exitCode) {
    console.error(`HATA [${scenario}]: ${e.message}`);
    process.exitCode = 1;
  }
} finally {
  page.close();
}
