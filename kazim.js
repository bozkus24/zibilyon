/* Zibilyon — Kazım: piksel sanat madenci, sahneden İKİ KAT çözünürlükte.
 * Tasarım sprites.js'teki 16x24 Kazım'dır (GOVDE, KAZI, SEVINC …). Her poz karesi Scale2x (EPX) ile 32x48'e
 * büyütülür: renkler ve şekil aynı kalır, çapraz kenarlar yumuşar. Sahne tuvali dünya çözünürlüğünde olduğundan
 * yarım piksel çizemez; bu yüzden Kazım tuvalin üstünde ayrı bir katmanda, kafesle aynı koordinatta durur.
 * Kafes de bu katmanda iki kat çözünürlükte çizilir: arkası (KAFES2) Kazım'dan önce, ön çubukları (KAFES_ON2) sonra.
 *
 * KOSTÜMLER (seriyle kazanılır): her kostüm Kazım'ın palet renklerini değiştirir — anahtarlar sprites.js PALET'indeki
 * token adlarıdır (baret, tulum, ten …); yalnız Kazım'da değişir, dünya etkilenmez. `seri`: kazanmak için gereken
 * en iyi seri (gün). İsteğe bağlı `ek`: [[x, y, harita]] (16x24 koordinatında, Kazım'ın üstüne bindirilir).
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
    zumrut: {ad: 'Zümrüt Efsanesi', seri: 150, parilti: '#3dffa0', isilti: '#d6ffe9', renk: {baret: '#62f5a6', 'baret-2': '#14a35a', tulum: '#22b468', 'tulum-2': '#0b6a3a', 'tulum-3': '#86f7bd', fener: '#e2fff0', 'altin-3': '#d6ffe9', 'kaya-3': '#a6ffd0', 'kaya-2': '#22b468'}}
  };
  const SIRA = Object.keys(KOSTUMLER);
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

  const kucuk = () => { const c = document.createElement('canvas'); c.width = GEN; c.height = YUK; return c; };
  let tamponK = null;
  /** Kostümlü poz karesi: 32x52 tuval (Scale2x). kilitli: koyu siluet (kazanılmamış kostüm önizlemesi). */
  function kare(kostumId, durum, kareNo, kilitli = false) {
    const k = KOSTUMLER[kostumId] || KOSTUMLER.madenci;
    tamponK = tamponK || kucuk();
    const kx = tamponK.getContext('2d', {willReadFrequently: true});
    kx.clearRect(0, 0, GEN, YUK);
    S.kazim(kx, 0, UST, durum, kareNo);
    for (const [ex, ey, harita] of k.ek || []) kx.drawImage(S.tuval(harita), ex, ey + UST);
    const img = kx.getImageData(0, 0, GEN, YUK), v = img.data, m = new Map();
    for (const [token, yeni] of Object.entries(k.renk || {})) { const a = rgb(S.renk(token)), b = rgb(yeni); if (a && b) m.set(a.join(','), b); }
    const sil = kilitli ? rgb(S.renk('kaya-2')) : null;
    for (let i = 0; i < v.length; i += 4) {
      if (!v[i + 3]) continue;
      const y = sil || m.get(v[i] + ',' + v[i + 1] + ',' + v[i + 2]);
      if (y) { v[i] = y[0]; v[i + 1] = y[1]; v[i + 2] = y[2]; }
    }
    const c = document.createElement('canvas'); c.width = GEN * 2; c.height = YUK * 2;
    const cx = c.getContext('2d');
    cx.putImageData(new ImageData(new Uint8ClampedArray(scale2x(new Uint32Array(v.buffer), GEN, YUK).buffer), GEN * 2, YUK * 2), 0, 0);
    if (k.isilti && !kilitli) {   // yıldız parıltıları: iki kare dönüşümlü (baret, omuz, bacak)
      const P = kareNo % 2 ? [[11, 6], [25, 22], [7, 33]] : [[21, 4], [8, 19], [24, 37]];
      for (const [px, py] of P) {
        cx.fillStyle = k.isilti; cx.fillRect(px - 1, py, 3, 1); cx.fillRect(px, py - 1, 1, 3);
        cx.fillStyle = '#ffffff'; cx.fillRect(px, py, 1, 1);
      }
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
        x.drawImage(S.tuval(S.KAFES2, 'kafes2'), 0, 0);                            // kafesin arkası (çatı, tel örgü, döşeme)
        if (kk.parilti) { x.save(); x.shadowColor = kk.parilti; x.shadowBlur = 4; }    // özel kostüm: çevresinde ışıma
        x.drawImage(kare(kostum, durum, kareNo), 8, (4 - UST) * 2);                  // Kazım kafeste (4,4); 2x koordinat
        if (kk.parilti) x.restore();
        x.drawImage(S.tuval(S.KAFES_ON2, 'kafes-on2'), 0, 0);                      // ön dikmeler ve güvenlik çubuğu önde
      },
      kostum(id) { kostum = KOSTUMLER[id] ? id : 'madenci'; son = ''; },
      get kostumId() { return kostum; }
    };
  }

  root.ZibilyonKazim = Object.freeze({kur, kare, KOSTUMLER, SIRA, scale2x});
})(window);
