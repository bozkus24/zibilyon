// Ön yüz yapısal testleri (tarayıcı gerektirmez). Çalıştırma: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {execFileSync} from 'node:child_process';

const kok = new URL('..', import.meta.url).pathname;
const html = fs.readFileSync(kok + 'index.html', 'utf8');

test('baş bölüm: trpuzzle.com/zibilyon/ adresi; çerez/rıza, reklam, analitik ve üçüncü taraf betik yok; canonical, description, OG', () => {
  const bas = html.slice(0, html.indexOf('</head>'));
  assert.doesNotMatch(html, /gtag|adsbygoogle|google-adsense|consent|googletagmanager/);
  assert.doesNotMatch(html, /<script[^>]+src="(https?:)?\/\//);                     // dış betik yok (TrPuzzle'a yalnız bağlantı var)
  assert.doesNotMatch(html, /(src|href)="\/(?!\/)/);                                // kök-mutlak yol yok: sayfa /zibilyon/ altında çalışır
  assert.match(bas, /<link rel="canonical" href="https:\/\/trpuzzle\.com\/zibilyon\/">/);
  assert.match(bas, /<meta name="description" content="[^"]{60,}">/);
  for (const og of ['og:title', 'og:description', 'og:image', 'og:url']) assert.ok(bas.includes(`property="${og}"`), og);
  assert.ok(bas.indexOf('dataset.theme') < bas.indexOf('style.css'), 'tema-init stil dosyasından önce');
  for (const b of ['api.js', 'sprites.js', 'game.js']) assert.ok(html.includes(`<script src="${b}"></script>`), b);
});

test('giriş ekranı: logo, başla tuşu, gün ve bağlantılar', () => {
  for (const id of ['giris', 'sahne', 'giris-basla', 'giris-gun', 'giris-istat', 'giris-yardim', 'giris-arsiv', 'menu-ac', 'giris-ayar', 'menu-istat', 'menu-ayar']) assert.ok(html.includes(`id="${id}"`), id);
  assert.match(html, /<h1 class="acilis-logo">ZİBİLYON<\/h1>/);
});

test('oyun ekranı: tam ekran sahne; bilgi metni, footer ve kaydırılan sayfa yok; gizlilik notu ayarlarda', () => {
  assert.doesNotMatch(html, /tp-bilgi|tp-footer|<footer/);
  assert.match(html, /<canvas class="sahne piksel" id="sahne"/);
  const ayar = html.slice(html.indexOf('<dialog id="ayar-modal"'), html.indexOf('</dialog>', html.indexOf('<dialog id="ayar-modal"')));
  assert.match(ayar, /çerez, reklam ve analitik kullanmaz/);
  assert.doesNotMatch(ayar, /wordfreq|Jersey 10/);   // veri/yazı tipi atfı ayarlarda değil, "Nasıl oynanır"da
  const yardim = html.slice(html.indexOf('<dialog id="yardim-modal"'), html.indexOf('</dialog>', html.indexOf('<dialog id="yardim-modal"')));
  assert.match(yardim, /wordfreq/); assert.match(yardim, /Jersey 10/);
  const css = fs.readFileSync(kok + 'style.css', 'utf8');
  assert.match(css, /html,body\{margin:0;height:100%;overflow:hidden/);
});

test('sıfır harici istek: tüm yüklemeler yerel', () => {
  // Yükleme yapan öğeler: script/img src, link href, CSS url(). <a href> gezinmedir, yükleme değildir.
  const yukleme = [...html.matchAll(/<(?:script|img|iframe|source)\b[^>]*\bsrc="([^"]+)"/g), ...html.matchAll(/<link\b(?![^>]*rel="canonical")[^>]*\bhref="([^"]+)"/g), ...html.matchAll(/url\((?!data:)['"]?([^'")]+)/g)].map(m => m[1]);
  const dis = yukleme.filter(u => /^[a-z]+:\/\//i.test(u) || u.startsWith('//') || u.startsWith('/assets/'));
  assert.ok(yukleme.length > 5);
  assert.deepEqual(dis, []);
  // SVG ad alanı (createElementNS) bir tanımlayıcıdır, ağ isteği değildir; yalnız o muaf.
  for (const f of ['style.css', 'game.js', 'sprites.js', 'api.js']) assert.doesNotMatch(fs.readFileSync(kok + f, 'utf8').replaceAll('http://www.w3.org/2000/svg', ''), /https?:\/\//, f);
  assert.doesNotMatch(fs.readFileSync(kok + 'style.css', 'utf8'), /@import|fonts\.googleapis/);
});

test('istemcide cevap yok: oyun dosyaları cevap tablosu içermez, yalnız göreli api/game kullanılır', () => {
  const js = fs.readFileSync(kok + 'game.js', 'utf8');
  assert.ok(js.includes('API.open') && js.includes('API.move'));
  assert.doesNotMatch(js, /cevaplar\s*[:=]\s*\[/);
  assert.doesNotMatch(js, /fetch\(/, 'tüm istekler api.js üzerinden');
  const api = fs.readFileSync(kok + 'api.js', 'utf8');
  // tek uç nokta (oyun + günün dağılımı); göreli: trpuzzle.com/zibilyon/ altında /zibilyon/api/game olur
  // (mutlak /api/game trpuzzle.com'un kendi fonksiyonuna giderdi)
  assert.deepEqual([...new Set([...api.matchAll(/fetch\('([^']+)'/g)].map(m => m[1]))], ['api/game']);
});

test('paylaşım metni: cevap içermez, katman simgeleri ve derinlik', () => {
  const pencere = {matchMedia: () => ({matches: false}), ZibilyonSprite: {}, addEventListener() {}};
  const ctx = {window: pencere, document: {readyState: 'loading', addEventListener() {}}, matchMedia: pencere.matchMedia, navigator: {}};
  ctx.window.window = ctx.window; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(kok + 'game.js', 'utf8').replace("const S = window.ZibilyonSprite", "const S = window.ZibilyonSprite || {}"), Object.assign(ctx, pencere));
  const m = ctx.window.ZibilyonOyun.paylasMetni({no: 42, puan: 425, derinlik: 4250, cevher: 1, karot: ['komur', 'altin', 'elmas', 'demir', 'gumus', null, 'altin'], sorular: [{}, {}, {cevap: {katman: 'elmas', cevher: true}}, {}, {}, {cevap: null}, {}]});
  assert.equal(m, 'Zibilyon #42 ⛏️ 425 puan · -4.250 m\n⬛🟨◆🔩🥈⬜🟨 · 1 zümrüt\ntrpuzzle.com/zibilyon');
});

test('yayın paketi: dist yalnız statik dosyalar; şifreli katalog, yedek, araçlar ve testler girmez', () => {
  execFileSync('python3', ['tools/build_publish.py'], {cwd: kok, stdio: 'ignore'});
  const liste = execFileSync('find', ['dist', '-type', 'f'], {cwd: kok}).toString().trim().split('\n').sort();
  for (const f of ['dist/index.html', 'dist/style.css', 'dist/game.js', 'dist/sprites.js', 'dist/api.js', 'dist/assets/fonts/OFL-Jersey10.txt', 'dist/_headers']) assert.ok(liste.includes(f), f);
  assert.equal(liste.filter(f => /server|tools|tests|ortak|yedek|\.enc|\.env|netlify|\.py|\.mjs/.test(f)).length, 0, liste.join(' '));
});
