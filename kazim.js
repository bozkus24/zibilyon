/* Zibilyon — Kazım: piksel sanat madenci, sahneyle AYNI ince ızgarada (1 harita pikseli = 1 ince piksel = yarım dünya birimi).
 * Tasarım sprites.js'teki 32x48 GOVDE_INCE'dir (pozlar: KAZI, SEVINC … iki kat koordinatta). Kazım ve kafes, tuvalin üstünde ayrı bir katmanda
 * (kafesle aynı koordinatta) durur: kafesin arkası (KAFES) Kazım'dan önce, ön çubukları (KAFES_ON) sonra çizilir.
 * Sahnenin bütünü ince ızgarada çizildiği için Kazım ve kafes de 2x çözünürlüktedir (32x52 poz, 48x64 kafes).
 *
 * KOSTÜMLER (seriyle kazanılır): her kostüm Kazım'ın palet renklerini değiştirir — anahtarlar sprites.js PALET'indeki
 * token adlarıdır (baret, tulum, ten …); yalnız Kazım'da değişir, dünya etkilenmez. `seri`: kazanmak için gereken
 * en iyi seri (gün); `destekci: true` olanlar seriyle değil destekçi koduyla açılır. İsteğe bağlı `ek`: [[x, y, harita]] (16x24 koordinatında, EPX ile ince çizilip bindirilir).
 */
(function (root) {
  'use strict';
  const S = root.ZibilyonSprite;
  const KOSTUMLER = {
    madenci: {ad: 'Maden İşçisi', seri: 0, renk: {}},
    gece: {ad: 'Gece Vardiyası', seri: 5, renk: {baret: '#e9edf2', 'baret-2': '#98a1ad', tulum: '#2d3374', 'tulum-2': '#1b1e4a', 'tulum-3': '#4b54ad'}},
    kizil: {ad: 'Kızıl Baret', seri: 14, renk: {baret: '#d8452f', 'baret-2': '#8c2617', tulum: '#5f6d3a', 'tulum-2': '#3c4724', 'tulum-3': '#82925a'}},
    komur: {ad: 'Kömür Ustası', seri: 30, renk: {baret: '#34343a', 'baret-2': '#17171a', tulum: '#4b4b53', 'tulum-2': '#2b2b30', 'tulum-3': '#6e6e78', ten: '#c99d7c', 'ten-2': '#8f6449'}},
    kurtarma: {ad: 'Kurtarma Ekibi', seri: 45, renk: {baret: '#f4f4f0', 'baret-2': '#b9bdb6', tulum: '#e5772a', 'tulum-2': '#a34e14', 'tulum-3': '#f6a464', 'altin-2': '#d9dde3'}},
    // Özel kostümler: parlak, metalik tonlar + çevresinde ışıma (parilti) + yanıp sönen yıldız parıltıları (isilti)
    gumus: {ad: 'Gümüş Damar', seri: 60, parilti: '#cfe3ff', isilti: '#eaf3ff', renk: {baret: '#f7faff', 'baret-2': '#a3afc0', tulum: '#b4c0d0', 'tulum-2': '#6f7c90', 'tulum-3': '#ecf2fa', 'altin-3': '#ffffff', 'altin-2': '#c9d3e0', 'kaya-3': '#ffffff', 'kaya-2': '#b4c0d0'}},
    altin: {ad: 'Altın Kazmacı', seri: 100, parilti: '#ffcc33', isilti: '#fff3b0', renk: {baret: '#ffe680', 'baret-2': '#d49a0c', tulum: '#e3ac24', 'tulum-2': '#a06b08', 'tulum-3': '#ffdc6a', 'altin-3': '#fff6c8', 'kaya-3': '#fff0a0', 'kaya-2': '#e3ac24'}},
    zumrut: {ad: 'Zümrüt Efsanesi', seri: 150, parilti: '#3dffa0', isilti: '#d6ffe9', renk: {baret: '#62f5a6', 'baret-2': '#14a35a', tulum: '#22b468', 'tulum-2': '#0b6a3a', 'tulum-3': '#86f7bd', fener: '#e2fff0', 'altin-3': '#d6ffe9', 'kaya-3': '#a6ffd0', 'kaya-2': '#22b468'}},
    // Destekçi kostümleri (seriyle değil, destekçi koduyla açılır; yalnız görünüm, oyuna etkisi yok)
    ametist: {ad: 'Ametist Kaşifi', destekci: true, parilti: '#c08bff', isilti: '#f1e4ff', renk: {baret: '#b98cff', 'baret-2': '#6b3fb8', tulum: '#4a2d7a', 'tulum-2': '#2c1a4d', 'tulum-3': '#7a52b8', 'altin-3': '#f1e4ff', 'altin-2': '#b98cff', 'kaya-3': '#e2ccff', 'kaya-2': '#8a5fd0'}},
    lav: {ad: 'Lav Dökümcüsü', destekci: true, parilti: '#ff6a2a', isilti: '#ffd2a8', renk: {baret: '#3a2c2c', 'baret-2': '#1e1616', tulum: '#5a2a1c', 'tulum-2': '#341610', 'tulum-3': '#a8442a', fener: '#ffb36b', 'altin-3': '#ffe0b0', 'altin-2': '#ff8a3a', 'kaya-3': '#ffb36b', 'kaya-2': '#e0561e'}},
    fosil: {ad: 'Fosil Avcısı', destekci: true, renk: {baret: '#e8dcc0', 'baret-2': '#a8996f', tulum: '#8a7a52', 'tulum-2': '#5c5034', 'tulum-3': '#b3a27a'}}
  };
  const SIRA = Object.keys(KOSTUMLER);
  const GEN = 32, YUK = 52, UST = 2;   // ince poz karesi; zıplamada 2 ince piksel yukarı taşabilir diye üstte pay

  const rgb = c => { const x = document.createElement('canvas').getContext('2d'); x.fillStyle = c; const h = x.fillStyle; return h.startsWith('#') ? [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)) : null; };

  const kucuk = () => { const c = document.createElement('canvas'); c.width = GEN; c.height = YUK; return c; };
  /** Kostümlü poz karesi: 32x52 tuval (1 piksel = 1 ince piksel). kilitli: koyu siluet (kazanılmamış kostüm önizlemesi). */
  function kare(kostumId, durum, kareNo, kilitli = false) {
    const k = KOSTUMLER[kostumId] || KOSTUMLER.madenci;
    const c = kucuk(), kx = c.getContext('2d', {willReadFrequently: true});
    S.kazimInce(kx, 0, UST, durum, kareNo);
    for (const [ex, ey, harita] of k.ek || []) kx.drawImage(S.tuvalInce(harita), ex * 2, ey * 2 + UST);
    const img = kx.getImageData(0, 0, GEN, YUK), v = img.data, m = new Map();
    for (const [token, yeni] of Object.entries(k.renk || {})) { const a = rgb(S.renk(token)), b = rgb(yeni); if (a && b) m.set(a.join(','), b); }
    const sil = kilitli ? rgb(S.renk('kaya-2')) : null;
    for (let i = 0; i < v.length; i += 4) {
      if (!v[i + 3]) continue;
      const y = sil || m.get(v[i] + ',' + v[i + 1] + ',' + v[i + 2]);
      if (y) { v[i] = y[0]; v[i + 1] = y[1]; v[i + 2] = y[2]; }
    }
    kx.putImageData(img, 0, 0);
    if (k.isilti && !kilitli) {   // yıldız parıltıları: iki kare dönüşümlü (baret, omuz, bacak); küçük artı, ortası beyaz
      const P = kareNo % 2 ? [[11, 7], [24, 23], [7, 33]] : [[21, 5], [9, 19], [24, 37]];
      for (const [px, py] of P) { kx.fillStyle = k.isilti; kx.fillRect(px - 1, py, 3, 1); kx.fillRect(px, py - 1, 1, 3); kx.fillStyle = '#ffffff'; kx.fillRect(px, py, 1, 1); }
    }
    return c;
  }

  function kur(kap, kostumId = 'madenci') {
    const c = document.createElement('canvas'); c.width = 48; c.height = 64; c.className = 'kazim-tuval'; kap.append(c);
    const x = c.getContext('2d');
    let kostum = KOSTUMLER[kostumId] ? kostumId : 'madenci', son = '', sonYer = '';
    return {
      tuval: c,
      /** x, y: kafesin sol üst köşesi (CSS pikseli); olcek: 1 kafes birimi kaç CSS pikseli */
      yerlestir(px, py, olcek) {
        const a = px + ',' + py + ',' + olcek; if (a === sonYer) return; sonYer = a;
        kap.style.width = 24 * olcek + 'px'; kap.style.height = 32 * olcek + 'px';
        kap.style.transform = `translate3d(${px}px,${py}px,0)`;
      },
      /** Pozu çizer (bekle | kaz | sevinc | silk); yalnız görüntü değişince yeniden çizer. */
      ciz(durum, kareNo) {
        const k = durum === 'kaz' ? kareNo % 4 : durum === 'silk' ? 0 : kareNo % 2;
        const a = durum + k + (document.documentElement.dataset.theme || '') + kostum;
        if (a === son) return; son = a;
        x.clearRect(0, 0, 48, 64); x.imageSmoothingEnabled = false;
        const kk = KOSTUMLER[kostum];
        x.drawImage(S.tuval(S.KAFES_INCE, 'kafes-i'), 0, 0);                     // kafesin arkası (çatı, tel örgü, döşeme)
        if (kk.parilti) { x.save(); x.shadowColor = kk.parilti; x.shadowBlur = 4; }    // özel kostüm: çevresinde ışıma
        x.drawImage(kare(kostum, durum, kareNo), 8, 8 - UST);                        // Kazım kafeste (8,8)
        if (kk.parilti) x.restore();
        x.drawImage(S.tuval(S.KAFES_ON_INCE, 'kafes-on-i'), 0, 0);               // ön dikmeler ve güvenlik çubuğu önde
      },
      kostum(id) { kostum = KOSTUMLER[id] ? id : 'madenci'; son = ''; },
      get kostumId() { return kostum; }
    };
  }

  root.ZibilyonKazim = Object.freeze({kur, kare, KOSTUMLER, SIRA});
})(window);
