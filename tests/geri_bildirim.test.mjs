// Geri bildirim okuyucusu: sunucunun yazdığı anahtarları doğru toplar, aralığı süzer, raporu düz metin verir.
import test from 'node:test';
import assert from 'node:assert/strict';
import {bellekDeposu, createIstatistik} from '../server/istatistik.mjs';
import {topla, raporYaz} from '../tools/geri_bildirim.mjs';

async function ornekDepo() {
  const depo = bellekDeposu();
  let saat = 1000;
  const ist = createIstatistik({depo, onbellekMs: 0, simdi: () => saat++});
  // sunucunun kendi yazma yolları: aynı anahtar biçimi
  await ist.kaydet({id: 'a1', tarih: '2026-12-07', derinlik: 300});
  await ist.kaydet({id: 'a2', tarih: '2026-12-07', derinlik: 500});
  await ist.kaydet({id: 'b1', tarih: '2026-12-08', derinlik: 120});
  await ist.geriBildirim({tur: 'puan', tarih: '2026-12-07', id: 'a1', deger: 5, not: 'çok iyi'});
  await ist.geriBildirim({tur: 'puan', tarih: '2026-12-07', id: 'a2', deger: 2, not: ''});
  await ist.geriBildirim({tur: 'puan', tarih: '2026-12-07', id: 'a2', deger: 1});   // ikinci puan yazılmaz
  await ist.geriBildirim({tur: 'puan', tarih: '2026-12-08', id: 'b1', deger: 4});
  await ist.geriBildirim({tur: 'fikir', tarih: '2026-12-08', id: 'b1', metin: 'Türkiye illeri'});
  await ist.geriBildirim({tur: 'fikir', tarih: '2026-12-08', id: 'b1', metin: 'Nobel alan Türkler'});
  await depo.yaz('oyun/2026-12-07/a1', {bozuk: true});   // ilgisiz anahtarlar yok sayılır
  await depo.yaz('puan/2026-12-09/x', {deger: 9});        // geçersiz puan yok sayılır
  return depo;
}

test('topla: oyuncu sayısı, puan dağılımı, notlar ve fikirler gün gün', async () => {
  const {gunler} = await topla(await ornekDepo());
  assert.deepEqual(Object.keys(gunler), ['2026-12-07', '2026-12-08']);   // geçersiz puanlı 9 Aralık hiç görünmez
  assert.deepEqual(gunler['2026-12-07'], {oyuncu: 2, puanlar: [0, 1, 0, 0, 1], notlar: [{deger: 5, not: 'çok iyi'}], fikirler: []});
  assert.deepEqual(gunler['2026-12-08'], {oyuncu: 1, puanlar: [0, 0, 0, 1, 0], notlar: [], fikirler: ['Türkiye illeri', 'Nobel alan Türkler']});
});

test('topla: tarih aralığı ve tek gün süzülür', async () => {
  const depo = await ornekDepo();
  assert.deepEqual(Object.keys((await topla(depo, {bas: '2026-12-08', son: '2026-12-08'})).gunler), ['2026-12-08']);
  assert.deepEqual(Object.keys((await topla(depo, {bas: '2026-12-07', son: '2026-12-08'})).gunler), ['2026-12-07', '2026-12-08']);
  assert.deepEqual((await topla(depo, {bas: '2027-01-01', son: '2027-01-31'})).gunler, {});
});

test('rapor: tablo, ortalama, toplam, notlar ve fikirler', async () => {
  const veri = await topla(await ornekDepo(), {bas: '2026-12-07', son: '2026-12-08'});
  const r = raporYaz(veri, {baslik: 'Başlık', no: t => '#' + (Number(t.slice(-2)) - 6)});
  assert.match(r, /^Başlık\n/);
  assert.match(r, /2026-12-07 +#1 +2 +2 +3\.50 +0 +1 +0 +0 +1/);
  assert.match(r, /2026-12-08 +#2 +1 +1 +4\.00 +0 +0 +0 +1 +0/);
  assert.match(r, /TOPLAM +3 +3 +3\.67/);
  assert.match(r, /NOTLAR \(1\)\n2026-12-07  5\/5  çok iyi/);
  assert.match(r, /SORU FİKİRLERİ \(2\)\n2026-12-08  Türkiye illeri\n2026-12-08  Nobel alan Türkler/);
  assert.equal(raporYaz({gunler: {}}), 'Bu aralıkta kayıt yok.');
});
