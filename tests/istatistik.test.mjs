// Günün kazı dağılımı: yalnız biten günlük oyun, oturum başına bir kez, kişisel veri olmadan.
// Çalıştırma: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {randomBytes} from 'node:crypto';
import {createService, httpHandler} from '../server/service.mjs';
import {createIstatistik, bellekDeposu} from '../server/istatistik.mjs';

const V = JSON.parse(fs.readFileSync(new URL('../ortak/normalize_vektorleri.json', import.meta.url), 'utf8'));
const key = randomBytes(32);
const cevaplar = ['elma', 'çilek', 'trabzon hurması', 'ağaç kavunu', 'kayısı'].map((ad, i) => ({ad, katman: ['komur', 'demir', 'gumus', 'altin', 'elmas'][i]}));
const soru = () => ({metin: 'Bir meyve söyle', tip: 'cins', kategori_disi_mesaj: 'Bu bir meyve değil.', cevaplar, eslesme: V.tablolar.meyve, cevher: null, ornekler: {}});
const data = {baslangic: '2026-11-01', gunler: [], sorular: {}};
for (let g = 0; g < 10; g++) { const ids = []; for (let i = 0; i < 7; i++) { const id = `s${g}-${i}`; data.sorular[id] = soru(); ids.push(id); } data.gunler.push(ids); }
const clock = () => new Date('2026-11-08T09:00:00Z');
const svc = createService({data, key, clock});

function kur() {
  const depo = bellekDeposu(), ist = createIstatistik({depo, onbellekMs: 0});
  const istek = async govde => {
    const r = await httpHandler(new Request('http://localhost/api/game', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(govde)}), svc, ist);
    return {status: r.status, metin: await r.clone().text(), veri: await r.json()};
  };
  return {depo, ist, istek};
}
/** Bir günü oynar: ilk soruda verilen cevap, kalanı pas. Son hamleden ÖNCEKİ token da döner (tekrar gönderim testi için). */
async function oyna(istek, ilk, mode = 'daily', date) {
  let s = (await istek({action: 'start', game: 'zibilyon', mode, ...(date ? {date} : {})})).veri, onceki;
  s = (await istek({action: 'move', token: s.token, move: {s: 0, t: ilk}})).veri;
  for (let i = 1; i < 7; i++) { onceki = s; s = (await istek({action: 'move', token: s.token, move: {s: i, pas: true}})).veri; }
  return {son: s, onceki};
}

test('biten günlük oyun dağılıma bir kez eklenir; yanıtta oturum kimliği yok', async () => {
  const {istek} = kur();
  const a = await oyna(istek, 'elma');           // kömür: 100 m
  assert.equal(a.son.view.done, true);
  assert.deepEqual(a.son.istatistik.dagilim, {100: 1}); assert.equal(a.son.istatistik.toplam, 1);
  const b = await oyna(istek, 'kayısı');         // elmas: 850 m
  assert.deepEqual(b.son.istatistik.dagilim, {100: 1, 850: 1});
  // Aynı son hamle eski token'la yeniden gönderilirse ikinci kez sayılmaz
  const tekrar = await istek({action: 'move', token: b.onceki.token, move: {s: 6, pas: true}});
  assert.equal(tekrar.veri.istatistik.toplam, 2);
  for (const r of [a.son, b.son]) assert.equal(JSON.stringify(r).includes('kayit'), false);
});

test('arşiv modu ve bitmemiş oyun sayılmaz; okuma uç noktası dağılımı verir', async () => {
  const {istek} = kur();
  await oyna(istek, 'elma', 'archive', '2026-11-03');
  let s = (await istek({action: 'start', game: 'zibilyon'})).veri;
  s = (await istek({action: 'move', token: s.token, move: {s: 0, t: 'çilek'}})).veri;
  assert.equal(s.istatistik, undefined);
  const o = await istek({action: 'istatistik', game: 'zibilyon'});
  assert.equal(o.status, 200); assert.deepEqual(o.veri.istatistik, {tarih: '2026-11-08', toplam: 0, dagilim: {}});
  const arsiv = await istek({action: 'istatistik', game: 'zibilyon', date: '2026-11-03'});
  assert.equal(arsiv.veri.istatistik.toplam, 0);
  assert.equal((await istek({action: 'istatistik', game: 'zibilyon', date: '2026-11-20'})).status, 400);   // gelecek gün yok
});

test('aynı anda biten oyunlar birbirini ezmez (iyimser kilit)', async () => {
  const {ist} = kur();
  await Promise.all(Array.from({length: 20}, (_, i) => ist.kaydet({id: 'o' + i, tarih: '2026-11-08', derinlik: i % 2 ? 300 : 600})));
  const v = await ist.oku('2026-11-08');
  assert.equal(v.toplam, 20); assert.deepEqual(v.dagilim, {300: 10, 600: 10});
});

test('depo yoksa oyun yine çalışır; okuma 503 döner', async () => {
  const r = await httpHandler(new Request('http://localhost/api/game', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({action: 'istatistik', game: 'zibilyon'})}), svc);
  assert.equal(r.status, 503);
});

test('sayaç artırılamazsa oyun kaybolmaz: takılı işaret sonra bir kez sayılır, iki kez sayılmaz', async () => {
  const asil = bellekDeposu(); let bozuk = true, saat = 1e6;
  const depo = {oku: a => asil.oku(a), yaz: (a, d, k) => (bozuk && a.startsWith('dagilim/')) ? Promise.reject(new Error('depo hatası')) : asil.yaz(a, d, k)};
  const ist = createIstatistik({depo, onbellekMs: 0, simdi: () => saat});
  const oyun = {id: 'x1', tarih: '2026-11-08', derinlik: 600};
  await assert.rejects(ist.kaydet(oyun));                 // sayaç yazılamadı; işaret "bekliyor"da kaldı
  bozuk = false;
  assert.equal((await ist.kaydet(oyun)).toplam, 0);       // hemen gelen tekrar: başka istek üstlenmiş olabilir, dokunmaz
  saat += 31000;
  assert.deepEqual((await ist.kaydet(oyun)).dagilim, {600: 1});   // süre geçti: yeniden üstlenip sayar
  assert.equal((await ist.kaydet(oyun)).toplam, 1);       // artık "sayildi": bir daha sayılmaz
  saat += 60000;
  assert.equal((await ist.kaydet(oyun)).toplam, 1);
});

test('geri bildirim: yalnız biten oyundan; puan 1-5 bir kez (notla), fikir oturum başına en çok 3', async () => {
  const {depo, istek} = kur();
  const s = (await istek({action: 'start', game: 'zibilyon'})).veri;
  assert.equal((await istek({action: 'geri_bildirim', token: s.token, tur: 'puan', deger: 5})).status, 400);   // bitmemiş oyun
  const {son} = await oyna(istek, 'elma');
  assert.equal((await istek({action: 'geri_bildirim', token: son.token, tur: 'puan', deger: 9})).status, 400);
  assert.equal((await istek({action: 'geri_bildirim', token: son.token, tur: 'puan', deger: 4, not: 5})).status, 400);   // not yazı olmalı
  assert.equal((await istek({action: 'geri_bildirim', token: son.token, tur: 'puan', deger: 4, not: '  üçüncü soru\nçok dardı  '})).veri.tamam, true);
  assert.equal((await istek({action: 'geri_bildirim', token: son.token, tur: 'puan', deger: 5})).veri.tamam, false);   // gönderilen puan değiştirilemez
  for (let i = 0; i < 3; i++) assert.equal((await istek({action: 'geri_bildirim', token: son.token, tur: 'fikir', metin: 'Bir bulut türü söyle ' + i})).veri.tamam, true);
  assert.equal((await istek({action: 'geri_bildirim', token: son.token, tur: 'fikir', metin: 'dördüncü fikir'})).veri.tamam, false);
  assert.equal((await istek({action: 'geri_bildirim', token: son.token, tur: 'fikir', metin: 'x'})).status, 400);
  const kayitlar = [...depo.anahtarlar()];
  const puanlar = kayitlar.filter(a => a.startsWith('puan/2026-11-08/'));
  assert.equal(puanlar.length, 1);
  const pk = await depo.oku(puanlar[0]); assert.equal(pk.deger.deger, 4); assert.equal(pk.deger.not, 'üçüncü soru çok dardı');
  assert.equal(kayitlar.filter(a => a.startsWith('fikir/2026-11-08/')).length, 3);
});
