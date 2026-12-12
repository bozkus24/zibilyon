// Oyuncu geri bildirimlerini okur: sonuç ekranındaki 1-5 puan (isteğe bağlı notuyla) ve soru fikirleri,
// yanında günün oyuncu sayısı. Yalnız okur; depoya hiçbir şey yazmaz ve silmez.
//
//   node tools/geri_bildirim.mjs                  canlı depo (Netlify Blobs), bütün günler
//   node tools/geri_bildirim.mjs --son 7          son 7 gün (bugün dahil)
//   node tools/geri_bildirim.mjs --gun 2026-12-08 tek gün
//   node tools/geri_bildirim.mjs --json           ham kayıtlar (başka araçlara aktarmak için)
//   node tools/geri_bildirim.mjs --onizleme 8097  yerel önizleme sunucusunun bellekteki deposu
//
// Canlı depo için iki değer gerekir, ortam değişkeni ya da .env satırı olarak (ikisi de git dışı, asla commit edilmez):
//   NETLIFY_SITE_ID     Netlify: Site configuration > General > Site details > Site ID
//   NETLIFY_AUTH_TOKEN  Netlify: User settings > Applications > Personal access tokens
// Kayıtlar kimliksizdir: tarih, rastgele oturum kimliği, puan/not ya da fikir metni. IP ya da kişisel veri yoktur.
import fs from 'node:fs';
import path from 'node:path';

export const DEPO_ADI = 'zibilyon-istatistik';   // netlify/functions/game.mjs ile aynı olmalı
const TARIH = /^\d{4}-\d{2}-\d{2}$/;

/** Depodan [bas, son] aralığındaki kayıtları toplar. depo: {listele(onek) -> anahtarlar, oku(anahtar) -> {deger}|null}.
 *  Dönüş: {gunler: {tarih: {oyuncu, puanlar: [1..5 sayıları], notlar: [{deger, not}], fikirler: [metin]}}} */
export async function topla(depo, {bas = '0000-00-00', son = '9999-99-99'} = {}) {
  const gunler = {};
  const gun = t => gunler[t] ||= {oyuncu: 0, puanlar: [0, 0, 0, 0, 0], notlar: [], fikirler: []};
  const aralikta = t => TARIH.test(t) && t >= bas && t <= son;
  const onekler = bas === son ? ['puan/' + bas + '/', 'fikir/' + bas + '/', 'dagilim/' + bas + '/'] : ['puan/', 'fikir/', 'dagilim/'];
  for (const onek of onekler) {
    const anahtarlar = (await depo.listele(onek)).filter(a => aralikta(a.split('/')[1]));
    const kayitlar = await sinirli(anahtarlar, 8, async a => [a, await depo.oku(a)]);
    for (const [a, k] of kayitlar) {
      const d = k && k.deger, [tur, t] = a.split('/');
      if (!d || typeof d !== 'object') continue;
      if (tur === 'puan' && Number.isInteger(d.deger) && d.deger >= 1 && d.deger <= 5) {
        gun(t).puanlar[d.deger - 1]++;
        if (typeof d.not === 'string' && d.not) gun(t).notlar.push({deger: d.deger, not: d.not, zaman: d.zaman || 0});
      } else if (tur === 'fikir' && typeof d.metin === 'string') {
        gun(t).fikirler.push({metin: d.metin, zaman: d.zaman || 0});
      } else if (tur === 'dagilim' && d.d && typeof d.d === 'object') {
        for (const n of Object.values(d.d)) if (Number.isInteger(n)) gun(t).oyuncu += n;
      }
    }
  }
  for (const g of Object.values(gunler)) {
    g.notlar.sort((a, b) => a.zaman - b.zaman); g.fikirler.sort((a, b) => a.zaman - b.zaman);
    g.notlar = g.notlar.map(({deger, not}) => ({deger, not})); g.fikirler = g.fikirler.map(f => f.metin);
  }
  return {gunler: Object.fromEntries(Object.entries(gunler).sort(([a], [b]) => a.localeCompare(b)))};
}

async function sinirli(liste, n, f) {   // en çok n istek aynı anda
  const sonuc = new Array(liste.length); let i = 0;
  await Promise.all(Array.from({length: Math.min(n, liste.length)}, async () => { while (i < liste.length) { const j = i++; sonuc[j] = await f(liste[j]); } }));
  return sonuc;
}

const ortalama = p => { const n = p.reduce((a, b) => a + b, 0); return n ? p.reduce((a, b, i) => a + b * (i + 1), 0) / n : null; };
const sag = (s, n) => String(s).padStart(n), sol = (s, n) => String(s).padEnd(n);

/** Terminal için düz metin rapor. no: tarih -> kazı numarası (katalog açılabiliyorsa). */
export function raporYaz({gunler}, {baslik = '', no = () => ''} = {}) {
  const tarihler = Object.keys(gunler), satir = [];
  if (baslik) satir.push(baslik, '');
  if (!tarihler.length) { satir.push('Bu aralıkta kayıt yok.'); return satir.join('\n'); }
  satir.push('GÜN          KAZI  OYUNCU  PUAN   ORT    1    2    3    4    5');
  const top = {oyuncu: 0, puanlar: [0, 0, 0, 0, 0]};
  for (const t of tarihler) {
    const g = gunler[t], n = g.puanlar.reduce((a, b) => a + b, 0), o = ortalama(g.puanlar);
    top.oyuncu += g.oyuncu; g.puanlar.forEach((x, i) => top.puanlar[i] += x);
    satir.push(`${t}  ${sag(no(t), 4)}  ${sag(g.oyuncu, 6)}  ${sag(n, 4)}  ${sag(o === null ? '-' : o.toFixed(2), 4)}` + g.puanlar.map(x => sag(x, 5)).join(''));
  }
  if (tarihler.length > 1) {
    const n = top.puanlar.reduce((a, b) => a + b, 0), o = ortalama(top.puanlar);
    satir.push(`${sol('TOPLAM', 18)}  ${sag(top.oyuncu, 6)}  ${sag(n, 4)}  ${sag(o === null ? '-' : o.toFixed(2), 4)}` + top.puanlar.map(x => sag(x, 5)).join(''));
  }
  satir.push('', 'OYUNCU: o gün günlük kazıyı bitirenler. PUAN: puan verenler (oyun başına en çok bir).');
  const notlar = tarihler.flatMap(t => gunler[t].notlar.map(x => `${t}  ${x.deger}/5  ${x.not}`));
  const fikirler = tarihler.flatMap(t => gunler[t].fikirler.map(m => `${t}  ${m}`));
  satir.push('', `NOTLAR (${notlar.length})`, ...(notlar.length ? notlar : ['-']));
  satir.push('', `SORU FİKİRLERİ (${fikirler.length})`, ...(fikirler.length ? fikirler : ['-']));
  return satir.join('\n');
}

/** Netlify Blobs deposu (yalnız okuma). */
export async function netlifyDeposu({siteID, token, fetch}) {   // fetch: yalnız testler için
  const {getStore} = await import('@netlify/blobs');
  const st = getStore({name: DEPO_ADI, siteID, token, ...(fetch ? {fetch} : {})});
  return {
    listele: async onek => (await st.list({prefix: onek})).blobs.map(b => b.key),
    oku: async a => { const d = await st.get(a, {type: 'json'}); return d === null ? null : {deger: d}; }
  };
}

/** Yerel önizleme sunucusunun (tools/onizleme.mjs) bellekteki deposu. */
export function onizlemeDeposu(port) {
  const al = async onek => {
    const r = await fetch(`http://127.0.0.1:${port}/__depo?onek=${encodeURIComponent(onek)}`);
    if (!r.ok) throw new Error('önizleme deposu okunamadı: HTTP ' + r.status);
    return r.json();
  };
  const bellek = new Map();
  return {
    listele: async onek => { const l = await al(onek); for (const k of l) bellek.set(k.anahtar, k.deger); return l.map(k => k.anahtar); },
    oku: async a => bellek.has(a) ? {deger: bellek.get(a)} : null
  };
}

function argumanlar(argv) {
  const s = {json: false, gun: null, son: null, onizleme: null};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], deger = () => { if (i + 1 >= argv.length) hata(a + ' bir değer ister'); return argv[++i]; };
    if (a === '--json') s.json = true;
    else if (a === '--gun') { s.gun = deger(); if (!TARIH.test(s.gun)) hata('--gun YYYY-AA-GG biçiminde olmalı'); }
    else if (a === '--son') { s.son = Number(deger()); if (!Number.isInteger(s.son) || s.son < 1) hata('--son pozitif bir gün sayısı ister'); }
    else if (a === '--onizleme') { s.onizleme = Number(deger()); if (!Number.isInteger(s.onizleme)) hata('--onizleme bir port numarası ister'); }
    else if (a === '-h' || a === '--yardim' || a === '--help') { console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\nimport ')[0].replace(/^\/\/ ?/gm, '')); process.exit(0); }
    else hata('bilinmeyen seçenek: ' + a);
  }
  if (s.gun && s.son) hata('--gun ile --son birlikte kullanılmaz');
  return s;
}
function hata(m) { console.error('geri_bildirim: ' + m); process.exit(2); }

const isoGun = d => d.toISOString().slice(0, 10);
// Oyun günü Türkiye saatine göre döner (UTC+3, yaz saati yok)
const bugunTR = () => isoGun(new Date(Date.now() + 3 * 3600e3));

async function main() {
  const s = argumanlar(process.argv.slice(2));
  const root = path.resolve(import.meta.dirname, '..'), envDosya = path.join(root, '.env');
  const env = fs.existsSync(envDosya) ? fs.readFileSync(envDosya, 'utf8') : '';
  const al = ad => process.env[ad] || env.match(new RegExp('^' + ad + '=(.*)$', 'm'))?.[1]?.trim().replace(/^["']|["']$/g, '');

  let depo, kaynak;
  if (s.onizleme) { depo = onizlemeDeposu(s.onizleme); kaynak = `yerel önizleme (127.0.0.1:${s.onizleme})`; }
  else {
    const siteID = al('NETLIFY_SITE_ID'), token = al('NETLIFY_AUTH_TOKEN');
    if (!siteID || !token) hata('canlı depo için NETLIFY_SITE_ID ve NETLIFY_AUTH_TOKEN gerekir (ortam değişkeni ya da .env). Yerel deneme: --onizleme 8097');
    depo = await netlifyDeposu({siteID, token}); kaynak = 'Netlify Blobs: ' + DEPO_ADI;
  }

  let bas, son;
  if (s.gun) bas = son = s.gun;
  else if (s.son) { son = bugunTR(); bas = isoGun(new Date(Date.parse(son + 'T00:00:00Z') - (s.son - 1) * 864e5)); }
  const veri = await topla(depo, {bas, son});
  if (s.json) { console.log(JSON.stringify(veri, null, 2)); return; }

  // Kazı numarası: katalog açılabiliyorsa başlangıç tarihinden (yalnız tarih okunur; soru ve cevap yazdırılmaz)
  let no = () => '';
  try {
    const {serverKey, decryptCatalog} = await import('../server/crypto.mjs');
    const {baslangic} = decryptCatalog(fs.readFileSync(path.join(root, 'server/catalog.enc')), serverKey(al('TRPUZZLE_SERVER_KEY')));
    const b = Date.parse(baslangic + 'T00:00:00Z');
    no = t => { const n = Math.round((Date.parse(t + 'T00:00:00Z') - b) / 864e5) + 1; return n >= 1 ? '#' + n : ''; };
  } catch {}
  const aralik = s.gun ? s.gun : s.son ? `${bas} … ${son}` : 'bütün günler';
  console.log(raporYaz(veri, {baslik: `Zibilyon geri bildirim — ${aralik} · ${kaynak}`, no}));
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch(e => { console.error('geri_bildirim: ' + String(e && e.message || e).slice(0, 300)); process.exit(1); });
