// Günün kazı dağılımı: "Bugün oynayanların %X'inden derine kazdın".
// Yalnız GÜNLÜK modda biten oyunlar sayılır; derinlik şifreli oturumdan sunucuda hesaplanır (istemci skor gönderemez).
// Her oturum (rastgele kimlik) bir kez sayılır. Kişisel veri, IP ya da çerez saklanmaz: yalnız {derinlik: kişi sayısı}.
// Sonuç ekranından gelen 1-5 puan ve soru fikri de aynı depoda, kimliksiz (oturum kimliği + tarih) saklanır.
//
// Depo arayüzü (Netlify Blobs ya da bellek):
//   oku(anahtar)                      -> {deger, etag} | null
//   yaz(anahtar, deger, {etag|yeni})  -> true (yazıldı) | false (koşul tutmadı: başkası yazmış)

const TEKRAR = 16, PARCA = 8, BEKLEME = 30000;   // BEKLEME: sayaç artırılamadan kalan işaret bu süreden sonra yeniden denenir   // sayaç 8 parçaya bölünür: aynı anda biten oyunlar çoğunlukla ayrı parçaya yazar
export const KOVA = 250;   // istemci grafiği için öneri (sunucu tam değerleri tutar)

export function bellekDeposu() {
  const m = new Map(); let sayac = 0;
  return {
    anahtarlar: () => m.keys(),   // yalnız testler için
    async listele(onek) { return [...m.keys()].filter(a => a.startsWith(onek)).sort(); },   // geri bildirim okuyucu (tools/geri_bildirim.mjs)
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

  /** Biten günlük oyunu bir kez sayar; günün güncel dağılımını döner.
   *  İşaret iki aşamalıdır: "bekliyor" (sayım üstlenildi) -> sayaç artınca "sayildi". Sayaç artırılamadan kalan
   *  bir işaret BEKLEME ms sonra yeniden üstlenilebilir; "sayildi" olan oyun bir daha sayılmaz. */
  async function kaydet({id, tarih, derinlik}) {
    const isaret = 'oyun/' + tarih + '/' + id;
    let sahip = await depo.yaz(isaret, {derinlik, durum: 'bekliyor', zaman: simdi()}, {yeni: true});
    if (!sahip) {   // daha önce görülmüş: sayılmışsa ya da başka bir istek az önce üstlendiyse dokunma
      const m = await depo.oku(isaret);
      if (!m || !m.deger || m.deger.durum === 'sayildi' || simdi() - (m.deger.zaman || 0) < BEKLEME) return oku(tarih);
      sahip = await depo.yaz(isaret, {...m.deger, zaman: simdi()}, {etag: m.etag});   // takılı kalmış: yeniden üstlen
      if (!sahip) return oku(tarih);
    }
    let artti = false;
    for (let i = 0; i < TEKRAR; i++) {   // iyimser kilit: aynı anda biten oyunlar birbirini ezmesin
      const p = Math.floor(Math.random() * PARCA), k = await depo.oku(anahtar(tarih, p));
      const d = {...((k && k.deger && k.deger.d) || {})};
      d[derinlik] = (d[derinlik] || 0) + 1;
      if (await depo.yaz(anahtar(tarih, p), {d}, k ? {etag: k.etag} : {yeni: true})) { artti = true; break; }
      await bekle(Math.random() * 15 * (i + 1));   // çakıştı: rastgele bekle, yeniden dene
    }
    if (artti) {   // işaret "sayildi": artık hiçbir yeniden deneme saymaz
      for (let i = 0; i < 3; i++) { const m = await depo.oku(isaret); if (m && await depo.yaz(isaret, {...m.deger, durum: 'sayildi'}, {etag: m.etag})) break; }
    }
    onbellek.delete(tarih);
    return oku(tarih);
  }
  /** Kimliksiz geri bildirim: puan (+ isteğe bağlı not) oturum başına bir kez, sonra değiştirilemez; soru fikri oturum başına en çok 3. */
  async function geriBildirim({tur, tarih, id, deger, not, metin}) {
    if (tur === 'puan') return depo.yaz('puan/' + tarih + '/' + id, not ? {deger, not, zaman: simdi()} : {deger, zaman: simdi()}, {yeni: true});
    for (let n = 0; n < 3; n++) if (await depo.yaz('fikir/' + tarih + '/' + id + '-' + n, {metin, zaman: simdi()}, {yeni: true})) return true;
    return false;
  }
  return {oku, kaydet, geriBildirim};
}
