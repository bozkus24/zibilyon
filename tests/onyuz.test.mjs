// Ön yüz yapısal testleri (tarayıcı gerektirmez). Çalıştırma: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {execFileSync} from 'node:child_process';

const kok = new URL('..', import.meta.url).pathname;
const html = fs.readFileSync(kok + 'index.html', 'utf8');

test('baş bölüm: başka siteye bağ yok; çerez/rıza, reklam, analitik ve üçüncü taraf betik yok; description, OG', () => {
  const bas = html.slice(0, html.indexOf('</head>'));
  assert.doesNotMatch(html, /gtag|adsbygoogle|google-adsense|consent|googletagmanager/);
  assert.doesNotMatch(html, /<script[^>]+src="(https?:)?\/\//);                     // dış betik yok
  assert.doesNotMatch(html, /(src|href)="\/(?!\/)/);                                // kök-mutlak yol yok: sayfa her alt yolda çalışır
  assert.doesNotMatch(html, /trpuzzle/i);                                            // Zibilyon bağımsız bir oyun (10 Aralık 2026 kullanıcı kararı)
  assert.doesNotMatch(bas, /rel="canonical"|og:url|og:image/);                      // mutlak adres isteyen etiketler alan adı belli olunca
  assert.match(bas, /<meta name="description" content="[^"]{60,}">/);
  for (const og of ['og:title', 'og:description']) assert.ok(bas.includes(`property="${og}"`), og);
  assert.ok(bas.indexOf('dataset.theme') < bas.indexOf('style.css'), 'tema-init stil dosyasından önce');
  for (const b of ['api.js', 'sprites.js', 'ses.js', 'zemin.js', 'sahne.js', 'game.js']) assert.ok(html.includes(`<script src="${b}"></script>`), b);
  // yükleme sırası: sahne.js ve ses.js game.js'ten önce
  assert.ok(html.indexOf('src="ses.js"') < html.indexOf('src="game.js"') && html.indexOf('src="sahne.js"') < html.indexOf('src="game.js"'));
  assert.ok(html.indexOf('src="zemin.js"') < html.indexOf('src="sahne.js"'), 'zemin.js sahne.js\'ten önce');
});

test('giriş ekranı: logo, başla tuşu, gün ve bağlantılar', () => {
  for (const id of ['giris', 'sahne', 'giris-basla', 'giris-gun', 'giris-seri', 'giris-nasil', 'giris-arsiv', 'menu-ac', 'giris-ayar', 'menu-istat', 'menu-ayar']) assert.ok(html.includes(`id="${id}"`), id);
  assert.match(html, /<h1 class="acilis-logo">ZİBİLYON<\/h1>/);
});

test('oyun ekranı: tam ekran sahne; bilgi metni, footer ve kaydırılan sayfa yok; kısa gizlilik notu menüde', () => {
  assert.doesNotMatch(html, /tp-bilgi|tp-footer|<footer/);
  assert.match(html, /<canvas class="sahne piksel" id="sahne"/);
  const ayar = html.slice(html.indexOf('<dialog id="ayar-modal"'), html.indexOf('</dialog>', html.indexOf('<dialog id="ayar-modal"')));
  assert.doesNotMatch(ayar, /çerez, reklam ve analitik kullanmaz/);   // uzun gizlilik notu ayarlardan kaldırıldı (kullanıcı kararı, 8 Aralık)
  assert.match(html, /<p class="menu-gizlilik">Çerez, reklam ve analitik yok\./);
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
  for (const f of ['style.css', 'game.js', 'ses.js', 'zemin.js', 'sahne.js', 'sprites.js', 'api.js']) assert.doesNotMatch(fs.readFileSync(kok + f, 'utf8').replaceAll('http://www.w3.org/2000/svg', ''), /https?:\/\//, f);
  assert.doesNotMatch(fs.readFileSync(kok + 'style.css', 'utf8'), /@import|fonts\.googleapis/);
});

test('istemcide cevap yok: oyun dosyaları cevap tablosu içermez, yalnız göreli api/game kullanılır', () => {
  const js = fs.readFileSync(kok + 'game.js', 'utf8');
  assert.ok(js.includes('API.open') && js.includes('API.move'));
  for (const f of ['game.js', 'ses.js', 'zemin.js', 'sahne.js', 'sprites.js', 'kazim.js']) {
    const k = fs.readFileSync(kok + f, 'utf8');
    assert.doesNotMatch(k, /cevaplar\s*[:=]\s*\[/, f);
    if (f !== 'game.js') assert.doesNotMatch(k, /fetch\(|XMLHttpRequest|sendBeacon/, f + ' ağ isteği yapmaz');
  }
  assert.doesNotMatch(js, /fetch\(/, 'tüm istekler api.js üzerinden');
  const api = fs.readFileSync(kok + 'api.js', 'utf8');
  // tek uç nokta (oyun + günün dağılımı); göreli: oyun bir alt yolda sunulsa da kendi fonksiyonuna ulaşır
  assert.deepEqual([...new Set([...api.matchAll(/fetch\('([^']+)'/g)].map(m => m[1]))], ['api/game']);
});

test('paylaşım metni: cevap içermez, katman simgeleri ve derinlik', () => {
  const pencere = {matchMedia: () => ({matches: false}), ZibilyonSprite: {}, addEventListener() {}};
  const ctx = {window: pencere, document: {readyState: 'loading', addEventListener() {}}, matchMedia: pencere.matchMedia, navigator: {}};
  ctx.window.window = ctx.window; vm.createContext(ctx);
  for (const f of ['ses.js', 'zemin.js', 'sahne.js']) vm.runInContext(fs.readFileSync(kok + f, 'utf8'), Object.assign(ctx, pencere));
  vm.runInContext(fs.readFileSync(kok + 'game.js', 'utf8').replace("const S = window.ZibilyonSprite", "const S = window.ZibilyonSprite || {}"), Object.assign(ctx, pencere));
  const m = ctx.window.ZibilyonOyun.paylasMetni({no: 42, puan: 425, derinlik: 4250, cevher: 1, karot: ['komur', 'altin', 'elmas', 'demir', 'gumus', null, 'altin'], sorular: [{}, {}, {cevap: {katman: 'elmas', cevher: true}}, {}, {}, {cevap: null}, {}]});
  assert.equal(m, 'Zibilyon #42 ⛏️ 425 puan · -4.250 m\n⬛🟨◆🔩🥈⬜🟨 · 1 zümrüt');   // alan adı belli olunca adres satırı eklenecek
});

test('yayın paketi: dist yalnız statik dosyalar; şifreli katalog, yedek, araçlar ve testler girmez', () => {
  execFileSync('python3', ['tools/build_publish.py'], {cwd: kok, stdio: 'ignore'});
  const liste = execFileSync('find', ['dist', '-type', 'f'], {cwd: kok}).toString().trim().split('\n').sort();
  for (const f of ['dist/index.html', 'dist/style.css', 'dist/game.js', 'dist/ses.js', 'dist/zemin.js', 'dist/sahne.js', 'dist/sprites.js', 'dist/api.js', 'dist/assets/fonts/OFL-Jersey10.txt']) assert.ok(liste.includes(f), f);
  assert.equal(liste.filter(f => /server|tools|tests|ortak|yedek|\.enc|\.env|netlify|\.py|\.mjs/.test(f)).length, 0, liste.join(' '));
  // reklam döneminden kalan gevşek CSP (Report-Only, "https:" serbest) ve ads.txt yayına girmez; başlıklar netlify.toml'da
  assert.ok(!liste.includes('dist/_headers') && !liste.includes('dist/ads.txt'), liste.join(' '));
  // git'te izlenen 404, robots, manifest ve ikonlar pakete girer (build yalnız izlenen dosyaları alır)
  const izlenen = new Set(execFileSync('git', ['ls-files'], {cwd: kok}).toString().trim().split('\n'));
  for (const f of ['404.html', 'hakkinda.html', 'gizlilik.html', 'robots.txt', 'site.webmanifest', 'apple-touch-icon.png', 'icon-512.png', 'icon-maskable-512.png'])
    if (izlenen.has(f)) assert.ok(liste.includes('dist/' + f), f);
  const toml = fs.readFileSync(kok + 'netlify.toml', 'utf8');
  assert.match(toml, /Content-Security-Policy = "default-src 'self'; script-src 'self' 'unsafe-inline';/);
  assert.doesNotMatch(toml, /Report-Only|adsbygoogle|googlesyndication/);
});

const pngBoyut = f => {
  const b = fs.readFileSync(kok + f);
  assert.equal(b.toString('latin1', 1, 4), 'PNG', f);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
};

test('ana ekran simgesi: manifest geçerli, ikonlar doğru boyutta, sayfada bağlı', () => {
  const html = fs.readFileSync(kok + 'index.html', 'utf8');
  assert.match(html, /<link rel="manifest" href="site\.webmanifest">/);
  assert.match(html, /<link rel="apple-touch-icon" href="apple-touch-icon\.png">/);
  const m = JSON.parse(fs.readFileSync(kok + 'site.webmanifest', 'utf8'));
  assert.equal(m.name, 'Zibilyon');
  assert.equal(m.start_url, './');
  assert.equal(m.display, 'standalone');
  assert.ok(m.icons.some(i => i.purpose === 'maskable'));
  for (const i of m.icons) {
    assert.ok(!/^[a-z]+:|^\//i.test(i.src), 'ikon yolu göreli olmalı: ' + i.src);
    assert.deepEqual(pngBoyut(i.src), i.sizes.split('x').map(Number), i.src);
  }
  assert.deepEqual(pngBoyut('apple-touch-icon.png'), [180, 180]);
});

test('robots.txt ve 404 sayfası', () => {
  const robots = fs.readFileSync(kok + 'robots.txt', 'utf8');
  assert.match(robots, /^User-agent: \*$/m);
  assert.match(robots, /^Disallow: \/api\/$/m);
  const s = fs.readFileSync(kok + '404.html', 'utf8');
  assert.match(s, /<meta name="robots" content="noindex">/);
  assert.match(s, /<html lang="tr">/);
  assert.match(s, /BU KUYU BOŞ/);
  assert.match(s, /<a [^>]*href="\/"/);
  // tek dosya: harici istek yok, yalnız yerel yazı tipi
  const yukleme = [...s.matchAll(/(?:src|href)="([^"]+)"|url\(([^)]+)\)/g)].map(m => m[1] || m[2]);
  assert.equal(yukleme.filter(u => /^[a-z]+:\/\/|^\/\//i.test(u)).length, 0, yukleme.join(' '));
  assert.doesNotMatch(s, /<script/);
});

test('bilgi sayfaları: hakkında ve gizlilik; menüden bağlı, tek dosya, göreli yollar, harici istek ve betik yok', () => {
  const html = fs.readFileSync(kok + 'index.html', 'utf8');
  assert.match(html, /<a href="hakkinda\.html">/);
  assert.match(html, /<a href="gizlilik\.html">/);
  for (const ad of ['hakkinda.html', 'gizlilik.html']) {
    const s = fs.readFileSync(kok + ad, 'utf8');
    assert.match(s, /<html lang="tr">/, ad);
    assert.match(s, /<meta name="description" content="[^"]{20,}">/, ad);
    assert.match(s, /<a class="don" href="\.\/">/, ad);
    assert.doesNotMatch(s, /<script|trpuzzle|googlesyndication|analytics/i, ad);
    const yukleme = [...s.matchAll(/(?:src|href)="([^"]+)"|url\(([^)]+)\)/g)].map(m => m[1] || m[2]);
    // yalnız göreli yollar (oyun alt yolda da sunulabilir); e-posta bağı varsa yalnız mailto
    assert.equal(yukleme.filter(u => /^\/|^[a-z]+:/i.test(u) && !u.startsWith('mailto:')).length, 0, ad + ' ' + yukleme.join(' '));
  }
  const g = fs.readFileSync(kok + 'gizlilik.html', 'utf8');
  for (const k of [/Son güncelleme: \d{1,2} \S+ \d{4}/, /localStorage/, /Destekçi belgesi/, /rastgele bir oyun kimliği/, /IP adresini saklamaz/, /Netlify/]) assert.match(g, k);
  // oyunun gerçekte kullandığı yerel depo anahtarlarının hepsi gizlilik sayfasında anlatılan gruplardan biri
  const js = fs.readFileSync(kok + 'game.js', 'utf8');
  const onek = js.match(/const anahtar = \(mod, t\) => 'zibilyon\.' \+ \(mod === 'daily' \? '([a-z]+)\.' : '([a-z]+)\.'\)/);
  assert.ok(onek, 'oyun kaydı anahtarı biçimi değişti: gizlilik sayfasını ve bu testi güncelle');
  const anahtarlar = new Set([...js.matchAll(/'zibilyon\.([a-z]+)/g)].map(m => m[1]).concat(onek.slice(1)));
  assert.deepEqual([...anahtarlar].sort(), ['arsiv', 'ayarlar', 'destekci', 'gun', 'istatistik']);
  const h = fs.readFileSync(kok + 'hakkinda.html', 'utf8');
  // puan tablosu sunucunun puanlarıyla aynı
  for (const [kat, p] of [['Kömür', 10], ['Demir', 15], ['Gümüş', 30], ['Altın', 60], ['Elmas', 85], ['Zümrüt', 100]])
    assert.match(h, new RegExp('>' + kat + '</td>.*?<td>' + p + '</td>', 's'), kat);
});
