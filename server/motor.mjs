// Zibilyon sunucu motoru. Tüm cevap verisi bu modülde kalır; istemciye yalnız
// dönen görünüm (view) gider. Bitmemiş ya da henüz açılmamış soruların cevapları
// ve gelecek soruların metinleri ASLA görünüme girmez.
import {eslestir, normalize, katla, bosluksuz} from './eslestir.mjs';
// Birebir: yalnız büyük/küçük harf, Türkçe karakter (ç->c …) ve boşluk farkı. Kısaltma, ek, takma ad, yazım hatası birebir değildir.
const birebir = (a, b) => bosluksuz(katla(normalize(a))) === bosluksuz(katla(normalize(b)));

export const SORU_SAYISI = 7;
export const SORU_BASI_DENEME = 12;
// Katmanlar (yaygından nadire): Kömür (sıradan), Demir (fazla zekice, elle), Gümüş, Altın, Elmas; günün cevheri = zümrüt.
export const KATMANLAR = ['komur', 'demir', 'gumus', 'altin', 'elmas'];
// Krillion'la aynı sayısal ölçek: Kömür 10, Demir 15, Gümüş 30, Altın 60, Elmas 85; günün cevheri (Zibilyonda bir, zümrüt) her zaman 100.
export const PUAN = {komur: 10, demir: 15, gumus: 30, altin: 60, elmas: 85};
// Eski şemalı kataloglar (Toprak'lı) bir basamak kaydırılarak okunur: toprak->komur, komur->demir, demir->gumus.
const ESKI = {toprak: 'komur', komur: 'demir', demir: 'gumus'};
const ESKI_ONB = new WeakMap();   // katalog nesnesine yazılmaz
const eskiMi = soru => { if (!ESKI_ONB.has(soru)) ESKI_ONB.set(soru, soru.cevaplar.some(c => c.katman === 'toprak')); return ESKI_ONB.get(soru); };
const katmanOku = (soru, k) => eskiMi(soru) ? (ESKI[k] || k) : k;
export const CEVHER_PUAN = 100;
const MESAJ = {
  liste_disi: 'Bunu bilemedik, başka dene.',
  belirsiz: 'Bu birden çok cevaba uyuyor; biraz daha aç (ör. hangi ülkenin).',
  tekrar: 'Bunu zaten denedin.',
  hak_bitti: 'Bu soru için deneme hakkın bitti.',
};
const gun = s => Date.parse(s + 'T00:00:00Z') / 864e5;
const hata = (kod = 'INVALID_MOVE') => { throw new Error(kod); };

export function gunlukSorular(data, date) {
  const n = gun(date) - gun(data.baslangic);
  const g = data.gunler[n];
  if (!Array.isArray(g) || g.length !== SORU_SAYISI || !g.every(id => data.sorular[id])) hata('PUZZLE_UNAVAILABLE');
  return {no: n + 1, idler: g};
}

function hamleGecerli(m) {
  if (!m || typeof m !== 'object' || Array.isArray(m) || !Number.isInteger(m.s) || m.s < 0 || m.s >= SORU_SAYISI) return false;
  const anahtar = Object.keys(m).sort().join(',');
  if (anahtar === 'pas,s') return m.pas === true;
  const metin = typeof m.t === 'string' && m.t.length >= 1 && m.t.length <= 60;
  if (anahtar === 's,t') return metin;
  if (anahtar === 'd,s,t') return metin && m.d === true;   // d: "Cevap düzeltme" ayarı kapalı, yakın yazım öneri sorulmadan kabul edilir
  return false;
}

/** Oturumu baştan oynatıp görünümü üretir. Geçersiz hamle INVALID_MOVE fırlatır. */
export function play(session, data) {
  const {date, mode, moves} = session;
  const {no, idler} = gunlukSorular(data, date);
  const durum = idler.map(() => ({denemeler: [], onceki: [], bitti: false, kabul: null}));
  let aktif = 0;
  for (const m of moves) {
    if (!hamleGecerli(m) || aktif >= SORU_SAYISI || m.s !== aktif) hata();
    const d = durum[aktif], soru = data.sorular[idler[aktif]];
    if (m.pas) { d.bitti = true; d.sonuc = 'sure'; aktif++; continue; }
    const r = eslestir(m.t, soru.eslesme, d.onceki);
    if (r.tur === 'bos') hata();
    const n = normalize(m.t);
    // Yazılan cevabın kendisiyle birebir aynı değilse (kısaltma, ek, takma ad, yazım hatası) kendiliğinden kabul edilmez:
    // önce "bunu mu demek istedin?" önerisi gider ve öneri kutuya gelir. Oyuncu öneriyi gönderirse birebir eşleşir;
    // kendi yazımında ısrar edip aynısını yeniden gönderirse kabul edilir. Oyuncu "Cevap düzeltme"yi kapattıysa (m.d) öneri sorulmaz.
    if (r.tur === 'kabul' && !m.d && !birebir(m.t, soru.cevaplar[r.i].ad)) {
      const onceki = d.denemeler[d.denemeler.length - 1];
      if (!(onceki && onceki.tur === 'oneri' && normalize(onceki.t) === n)) {
        const ad = soru.cevaplar[r.i].ad;
        d.denemeler.push({t: m.t.trim().slice(0, 60), tur: 'oneri', oneri: ad, mesaj: 'Bunu mu demek istedin: ' + ad + '?'});
        if (d.denemeler.length >= SORU_BASI_DENEME) { d.bitti = true; d.sonuc = 'sure'; d.hakBitti = true; aktif++; }
        continue;
      }
    }
    const kayit = {t: m.t.trim().slice(0, 60), tur: r.tur};
    if (r.tur === 'kategori_disi') kayit.mesaj = soru.kategori_disi_mesaj;
    else if (r.belirsiz) { kayit.mesaj = MESAJ.belirsiz; kayit.belirsiz = true; }   // birden çok cevaba uyan yazım: oyuncu tamamlasın
    else if (MESAJ[r.tur]) kayit.mesaj = MESAJ[r.tur];
    d.denemeler.push(kayit);
    if (r.tur !== 'tekrar') d.onceki.push(n);
    if (r.tur === 'kabul') {
      d.bitti = true; d.sonuc = 'kabul'; d.kabul = r.i; aktif++;
    } else if (d.denemeler.length >= SORU_BASI_DENEME) {
      d.bitti = true; d.sonuc = 'sure'; d.hakBitti = true; aktif++;
    }
  }
  let puan = 0, cevher = 0, enDerin = null;
  const sorular = idler.map((id, i) => {
    const soru = data.sorular[id], d = durum[i];
    const durumAdi = d.bitti ? d.sonuc : i === aktif ? 'oyunda' : 'bekliyor';
    const g = {s: i, durum: durumAdi};
    if (durumAdi === 'bekliyor') return g;           // gelecek sorunun metni bile gitmez
    g.metin = soru.metin;
    g.denemeler = d.denemeler;
    if (d.hakBitti) g.mesaj = MESAJ.hak_bitti;
    if (!d.bitti) return g;                           // oynanan sorunun cevapları gitmez
    if (d.kabul !== null) {
      const c = soru.cevaplar[d.kabul], kat = katmanOku(soru, c.katman);
      const gem = d.kabul === soru.cevher, p = gem ? CEVHER_PUAN : PUAN[kat];
      g.cevap = {ad: c.ad, katman: kat, puan: p, cevher: gem};
      puan += p;
      if (g.cevap.cevher) cevher++;
      if (!enDerin || p > enDerin.puan) enDerin = {s: i, ad: c.ad, katman: kat, puan: p};
    } else g.cevap = null;
    g.aciklama = {
      cevher: soru.cevher === null || soru.cevher === undefined ? null : soru.cevaplar[soru.cevher].ad,
      ornekler: eskiMi(soru) ? Object.fromEntries(Object.entries(soru.ornekler || {}).map(([k, v]) => [ESKI[k] || k, v])) : soru.ornekler,
      toplam: soru.cevaplar.length,
    };
    return g;
  });
  const done = aktif >= SORU_SAYISI;
  // Gün bitince her sorunun TÜM cevap dağılımı gider (en nadirden en yaygına); oyun sürerken asla.
  if (done) sorular.forEach((g, i) => {
    const soru = data.sorular[idler[i]];
    // [ad, katman, puan]; günün cevheri 100 puanla en başta
    g.aciklama.dagilim = soru.cevaplar.map((c, j) => { const k = katmanOku(soru, c.katman); return {ad: c.ad, katman: k, j, p: j === soru.cevher ? CEVHER_PUAN : PUAN[k]}; })
      .sort((a, b) => b.p - a.p || a.j - b.j).map(({ad, katman, p}) => [ad, katman, p]);
  });
  return {game: 'zibilyon', date, mode, no, done, win: done, attempts: moves.length, aktif: done ? null : aktif,
    sorular, puan, derinlik: puan * 10, cevher, enDerin, karot: done ? sorular.map(x => x.cevap ? x.cevap.katman : null) : null};
}
