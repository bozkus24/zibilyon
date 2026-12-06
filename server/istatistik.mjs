// Günün kazı dağılımı: "Bugün oynayanların %X'inden derine kazdın".
// Yalnız GÜNLÜK modda biten oyunlar sayılır; derinlik şifreli oturumdan sunucuda hesaplanır (istemci skor gönderemez).
// Her oturum (rastgele kimlik) bir kez sayılır. Kişisel veri, IP ya da çerez saklanmaz: yalnız {derinlik: kişi sayısı}.
//
// Depo arayüzü (Netlify Blobs ya da bellek):
//   oku(anahtar)                      -> {deger, etag} | null
//   yaz(anahtar, deger, {etag|yeni})  -> true (yazıldı) | false (koşul tutmadı: başkası yazmış)

const TEKRAR = 16, PARCA = 8;   // sayaç 8 parçaya bölünür: aynı anda biten oyunlar çoğunlukla ayrı parçaya yazar
export const KOVA = 250;   // istemci grafiği için öneri (sunucu tam değerleri tutar)

export function bellekDeposu() {
  const m = new Map(); let sayac = 0;
  return {
    async oku(a) { return m.has(a) ? {deger: structuredClone(m.get(a).deger), etag: m.get(a).etag} : null; },
    async yaz(a, deger, kosul = {}) {
      const var_ = m.get(a);
      if (kosul.yeni && var_) return false;
      if (kosul.etag !== undefined && (!var_ || var_.etag !== kosul.etag)) return false;
      m.set(a, {deger: structuredClone(deger), etag: String(++sayac)}); return true;
    }
  };
}

export function createIstatistik({depo, onbellekMs = 30000, simdi = () => Date.now()}) {
  const onbellek = new Map();   // tarih -> {zaman, veri}
  const anahtar = (t, p) => 'dagilim/' + t + '/' + p;
  const bekle = ms => new Promise(r => setTimeout(r, ms));

  async function oku(tarih) {
    const o = onbellek.get(tarih);
    if (o && simdi() - o.zaman < onbellekMs) return o.veri;
    const parcalar = await Promise.all(Array.from({length: PARCA}, (_, p) => depo.oku(anahtar(tarih, p))));
    const dagilim = {};
    for (const k of parcalar) if (k && k.deger && typeof k.deger.d === 'object') for (const [m, n] of Object.entries(k.deger.d)) dagilim[m] = (dagilim[m] || 0) + n;
    const veri = {tarih, toplam: Object.values(dagilim).reduce((a, b) => a + b, 0), dagilim};
    onbellek.set(tarih, {zaman: simdi(), veri});
    return veri;
  }

  /** Biten günlük oyunu bir kez sayar; günün güncel dağılımını döner. */
  async function kaydet({id, tarih, derinlik}) {
    if (!(await depo.yaz('oyun/' + tarih + '/' + id, {derinlik}, {yeni: true}))) return oku(tarih);   // zaten sayılmış
    for (let i = 0; i < TEKRAR; i++) {   // iyimser kilit: aynı anda biten oyunlar birbirini ezmesin
      const p = Math.floor(Math.random() * PARCA), k = await depo.oku(anahtar(tarih, p));
      const d = {...((k && k.deger && k.deger.d) || {})};
      d[derinlik] = (d[derinlik] || 0) + 1;
      if (await depo.yaz(anahtar(tarih, p), {d}, k ? {etag: k.etag} : {yeni: true})) break;
      await bekle(Math.random() * 15 * (i + 1));   // çakıştı: rastgele bekle, yeniden dene
    }
    onbellek.delete(tarih);
    return oku(tarih);
  }
  return {oku, kaydet};
}
