/* Zibilyon — Kazım: piksel sanat madenci, sahneden İKİ KAT çözünürlükte.
 * Tasarım sprites.js'teki eski 16x24 Kazım'dır (GOVDE, KAZI, SEVINC …). Her poz karesi Scale2x (EPX) ile 32x48'e
 * büyütülür: renkler ve şekil aynı kalır, çapraz kenarlar yumuşar. Sahne tuvali dünya çözünürlüğünde olduğundan
 * yarım piksel çizemez; bu yüzden Kazım tuvalin üstünde ayrı bir katmanda, kafesle aynı koordinatta durur.
 * Kafesin ön çubukları (KAFES_ON) da bu katmanda, Kazım'ın önünde çizilir.
 *
 * KOSTÜM SİSTEMİ (seriye bağlı kostümler için hazır):
 *  - Kostüm = palet renklerinin yerine geçen renkler: {baret: '#…', 'baret-2': '#…', tulum: '#…', …}
 *    (anahtarlar sprites.js PALET'indeki token adlarıdır; yalnız Kazım'da değişir, dünya etkilenmez).
 *  - İleride şapka/aksesuar gibi ek parçalar: kostum.ek = [[x, y, harita]] (16x24 koordinatında, Kazım'ın üstüne).
 *  - Yeni kostüm: KOSTUMLER'e kayıt ekle, kz.kostum('id') çağır.
 */
(function (root) {
  'use strict';
  const S = root.ZibilyonSprite;
  /** Kostüm kayıtları. Seri ödülleri buraya: {ad, renk: {token: renk}, ek: [[x, y, harita]], seri: gereken gün}. */
  const KOSTUMLER = {
    madenci: {ad: 'Maden işçisi', renk: {}, ek: [], seri: 0}
  };
  const GEN = 16, YUK = 26, UST = 1;   // poz karesi; zıplamada 1 piksel yukarı taşabilir diye üstte 1 satır pay

  /** Scale2x (EPX): her pikseli 2x2'ye böler; komşu renkler eşleşen köşeleri yumuşatır. Saydam = 0. */
  function scale2x(kaynak, w, h) {
    const hedef = new Uint32Array(w * h * 4), W2 = w * 2;
    const al = (x, y) => (x < 0 || y < 0 || x >= w || y >= h) ? 0 : kaynak[y * w + x];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const P = kaynak[y * w + x], A = al(x, y - 1), B = al(x + 1, y), C = al(x - 1, y), D = al(x, y + 1);
      let e0 = P, e1 = P, e2 = P, e3 = P;
      if (C === A && C !== D && A !== B) e0 = A;
      if (A === B && A !== C && B !== D) e1 = B;
      if (D === C && D !== B && C !== A) e2 = C;
      if (B === D && B !== A && D !== C) e3 = D;
      const o = (y * 2) * W2 + x * 2;
      hedef[o] = e0; hedef[o + 1] = e1; hedef[o + W2] = e2; hedef[o + W2 + 1] = e3;
    }
    return hedef;
  }
  const rgb = c => { const x = document.createElement('canvas').getContext('2d'); x.fillStyle = c; const h = x.fillStyle; return h.startsWith('#') ? [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)) : null; };

  function kur(kap, kostumId = 'madenci') {
    const c = document.createElement('canvas'); c.width = 48; c.height = 64; c.className = 'kazim-tuval'; kap.append(c);
    const x = c.getContext('2d');
    const kucuk = document.createElement('canvas'); kucuk.width = GEN; kucuk.height = YUK;
    const kx = kucuk.getContext('2d', {willReadFrequently: true});
    const buyuk = document.createElement('canvas'); buyuk.width = GEN * 2; buyuk.height = YUK * 2;
    const bx = buyuk.getContext('2d');
    let kostum = KOSTUMLER[kostumId] || KOSTUMLER.madenci, son = '', sonYer = '';

    /** Kostüm renkleri: palet tokenının bugünkü rengi -> kostüm rengi (tema değişince yeniden hesaplanır) */
    function degisim() {
      const m = new Map();
      for (const [token, yeni] of Object.entries(kostum.renk || {})) {
        const a = rgb(S.renk(token)), b = rgb(yeni); if (a && b) m.set(a.join(','), b);
      }
      return m;
    }
    function kareCiz(durum, kare) {
      kx.clearRect(0, 0, GEN, YUK);
      S.kazim(kx, 0, UST, durum, kare);
      for (const [ex, ey, harita] of kostum.ek || []) kx.drawImage(S.tuval(harita), ex, ey + UST);
      const img = kx.getImageData(0, 0, GEN, YUK), v = img.data, m = degisim();
      if (m.size) for (let i = 0; i < v.length; i += 4) { if (!v[i + 3]) continue; const y = m.get(v[i] + ',' + v[i + 1] + ',' + v[i + 2]); if (y) { v[i] = y[0]; v[i + 1] = y[1]; v[i + 2] = y[2]; } }
      const cikti = new ImageData(new Uint8ClampedArray(scale2x(new Uint32Array(v.buffer), GEN, YUK).buffer), GEN * 2, YUK * 2);
      bx.putImageData(cikti, 0, 0);
      x.clearRect(0, 0, 48, 64); x.imageSmoothingEnabled = false;
      x.drawImage(buyuk, 8, (4 - UST) * 2);                                   // Kazım kafeste (4,4); 2x koordinat
      x.drawImage(S.tuval(S.KAFES_ON, 'kafes-on'), 0, 0, 24, 32, 0, 0, 48, 64);   // ön çubuklar önde
    }
    return {
      tuval: c,
      /** x, y: kafesin sol üst köşesi (CSS pikseli); olcek: 1 kafes birimi kaç CSS pikseli */
      yerlestir(px, py, olcek) {
        const a = px + ',' + py + ',' + olcek; if (a === sonYer) return; sonYer = a;
        kap.style.width = 24 * olcek + 'px'; kap.style.height = 32 * olcek + 'px';
        kap.style.transform = `translate3d(${px}px,${py}px,0)`;
      },
      /** Pozu çizer (bekle | kaz | sevinc | silk); yalnız görüntü değişince yeniden çizer. */
      ciz(durum, kare) {
        const k = durum === 'kaz' ? kare % 4 : durum === 'silk' ? 0 : kare % 2;
        const a = durum + k + (document.documentElement.dataset.theme || '') + (kostum.ad || '');
        if (a !== son) { son = a; kareCiz(durum, kare); }
      },
      kostum(id) { kostum = KOSTUMLER[id] || KOSTUMLER.madenci; son = ''; }
    };
  }

  root.ZibilyonKazim = Object.freeze({kur, KOSTUMLER, scale2x});
})(window);
