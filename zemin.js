/* Zibilyon — zemin: yeraltının piksel üretimi (zemin dokusu, çim, cevher damarları). Saf hesap, DOM kullanmaz.
   İki yerde aynı kodla çalışır:
   - sayfada (sahne.js'ten önce yüklenir): açılıştaki kısa dünya ve işçi kullanılamazsa tam dünya;
   - işçi iş parçacığında (new Worker('zemin.js')): tam dünya arkada üretilir, oyun bu sırada hiç beklemez
     (yavaş telefonda ilk 15 saniyedeki donmanın sebebi bu hesabın ana iş parçacığında yapılmasıydı).
   Aynı girdiyle iki yol birebir aynı pikselleri üretir. */
'use strict';
(function (kok) {
  function hash(x, y) { let h = Math.imul(x * 374761393 + y * 668265263, 1274126177); h ^= h >>> 13; return (h >>> 0) / 4294967296; }
  /** Yumuşatılmış değer gürültüsü: kaya dokusunun ve dalgalı katman sınırlarının temeli. */
  function puruz(i, y, olcek) {
    const xa = i / olcek, ya = y / olcek, xi = Math.floor(xa), yi = Math.floor(ya);
    const xf = xa - xi, yf = ya - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), e = hash(xi + 1, yi + 1);
    return (a + (b - a) * u) * (1 - v) + (c + (e - c) * u) * v;
  }
  const rastgele = tohum => { let n = (tohum >>> 0) || 1; return () => { n = (Math.imul(n, 1664525) + 1013904223) >>> 0; return n / 4294967296; }; };
  function bant(d, MAX_DERINLIK) {
    if (d < 0) return 'gok'; if (d < 400) return 'toprak'; if (d < 1200) return 'kaya'; if (d < 2400) return 'komur';
    if (d < 3600) return 'demir'; if (d < 4800) return 'gumus'; if (d < 6000) return 'altin'; if (d < MAX_DERINLIK) return 'elmas'; return 'magma';
  }
  // Her bant için [baskın, orta, vurgu] ton. Baskın ton orta koyulukta; en koyu ton vurgudur,
  // yoksa derin bantlar düz siyah bir duvara dönüşüyor.
  const TON = {toprak: ['toprak-2', 'toprak-1', 'toprak-3'], kaya: ['kaya-2', 'kaya-3', 'kaya-1'], komur: ['komur-2', 'komur-1', 'kaya-2'],
    demir: ['kaya-2', 'demir-1', 'demir-2'], gumus: ['kaya-2', 'kaya-3', 'gumus-1'], altin: ['kaya-2', 'kaya-3', 'altin-1'], elmas: ['elmas-1', 'kaya-1', 'elmas-2'], magma: ['magma-1', 'demir-1', 'magma-2']};
  // Aynı tonların koyudan açığa sırası (kabartma gölgesi bir basamak kaydırır)
  const RAMPA = {toprak: ['toprak-1', 'toprak-2', 'toprak-3'], kaya: ['kaya-1', 'kaya-2', 'kaya-3'], komur: ['komur-1', 'komur-2', 'kaya-2'],
    demir: ['kaya-2', 'demir-1', 'demir-2'], gumus: ['kaya-2', 'kaya-3', 'gumus-1'], altin: ['kaya-2', 'kaya-3', 'altin-1'], elmas: ['kaya-1', 'elmas-1', 'elmas-2'], magma: ['demir-1', 'magma-1', 'magma-2']};
  // Üretimin kullandığı bütün renk tokenları: sayfa bunların RGB değerini CSS'ten okuyup verir (işçi CSS göremez).
  const JETONLAR = ['cim', 'cim-1', 'cim-3', 'siyah', 'toprak-1', 'toprak-2', 'toprak-3', 'kaya-1', 'kaya-2', 'kaya-3', 'komur-1', 'komur-2', 'komur-3',
    'demir-1', 'demir-2', 'demir-3', 'gumus-1', 'gumus-2', 'gumus-3', 'altin-1', 'altin-2', 'altin-3', 'elmas-1', 'elmas-2', 'elmas-3', 'magma-1', 'magma-2', 'magma-3'];

  /** Zemin ve damarları v'ye (DW*R x H*R RGBA) yazar. Generator: 16 ince satırda bir yield eder (sayfada arkada üretim).
   *  p: {DW, H, R, YUZEY, OLCEK_M, MAX_DERINLIK, rgb: {token: [r, g, b]}}.
   *  Döner: {isik: [[ix, iy, token]] (parıltı tuvaline sırayla basılacak ince pikseller), pirilti: [[x, y, token]]}. */
  function* zeminUret(p, v) {
    const {DW, H, R, YUZEY, OLCEK_M, MAX_DERINLIK, rgb} = p;
    const yDunya = d => YUZEY + Math.round(d * OLCEK_M);
    const derin = y => (y - YUZEY) / OLCEK_M;
    const RGB = t => rgb[t];
    const isik = [], pirilti = [];

    // ── Zemin: tek ImageData geçişi, ince ızgarada (her dünya birimi R x R ince piksel). Gürültü kesirli koordinatla
    //    örneklenir: taş lekelerinin kenarları, tortu çizgileri ve çim uçları ince pikselde çizilir. Yavaş değişen
    //    gürültü (13, 70) birim başına bir kez hesaplanır; ince doku ve sınırlar her ince pikselde. ──
    const DWf = DW * R, Hf = H * R, YZ = YUZEY * R;
    const koy = (i, y, t) => { const c = RGB(t), o = (y * DWf + i) * 4; v[o] = c[0]; v[o + 1] = c[1]; v[o + 2] = c[2]; v[o + 3] = 255; };
    const tortu = Array.from({length: DWf}, (_, i) => Math.round(5 * R * puruz(i / R, 0, 40)));
    const damarKay = Array.from({length: DWf}, (_, i) => Math.round(12 * R * puruz(i / R, 3, 52)));
    // çim ucu: dalgalı taban + ince pikselde tırtık; üstünde tek ince piksel genişliğinde 1-3 boy otlar
    const cimY = Array.from({length: DWf}, (_, i) => (YUZEY - 4) * R + Math.round(2 * R * puruz(i / R, 0, 9)) - (hash(i, 5) < .35 ? 1 : 0));
    const yavas = new Float32Array(DW + 1);
    // Satır önbelleği: puruz() aynı satırda her ince piksel için dört köşe hash'ini yeniden hesaplıyordu. Satırın dikey
    // karışımı (a..c ve b..e) kafes noktası başına bir kez hesaplanır, piksel yalnız yatay karışımı yapar.
    const satirTablo = s => new Float64Array(Math.ceil((DW + 2) / s) + 6);
    const satirDoldur = (A, s, yy) => {
      const ya = yy / s, yi = Math.floor(ya), yf = ya - yi, w = yf * yf * (3 - 2 * yf);
      for (let k = 0; k < A.length; k++) { const a = hash(k - 2, yi), c = hash(k - 2, yi + 1); A[k] = a + (c - a) * w; }
    };
    const sp = (A, xx, s) => { const xa = xx / s, xi = Math.floor(xa), xf = xa - xi, u = xf * xf * (3 - 2 * xf), k = xi + 2; return A[k] + (A[k + 1] - A[k]) * u; };
    const T46 = satirTablo(46), T32 = satirTablo(3.2), T7u = satirTablo(7), T7a = satirTablo(7), T6 = satirTablo(6), T5 = satirTablo(5);
    for (let y = 0; y < Hf; y++) { if ((y & 15) === 15) yield;
      const uy = y / R;
      if (y >= YZ && y % R === 0) for (let u = 0; u <= DW; u++) yavas[u] = .3 * puruz(u, uy, 13) + .2 * puruz(u, uy, 70);
      if (y >= YZ) { satirDoldur(T46, 46, uy); satirDoldur(T32, 3.2, uy); satirDoldur(T7u, 7, uy - 1); satirDoldur(T7a, 7, uy + 1); satirDoldur(T6, 6, uy); satirDoldur(T5, 5, uy); }
      for (let i = 0; i < DWf; i++) {
      if (y < YZ) {   // gök saydam kalır: ayrı gök katmanı arkadan görünür
        const c0 = cimY[i];
        if (y >= c0) {                                                 // çim şeridi: parlak uç, gövde, gölgeli dip (toprağa taramayla geçer)
          const k = y - c0, dip = y >= YZ - 2;
          koy(i, y, k === 0 ? (hash(i, 15) < .55 ? 'cim-3' : 'cim') : k === 1 && hash(i, 16) < .35 ? 'cim-3' : dip ? ((i + y) & 1 ? 'cim-1' : 'cim') : hash(i, y) < .12 ? 'cim-1' : 'cim');
        } else {
          const boy = hash(i, 6) < .2 ? 1 + Math.floor(hash(i, 7) * 3) : 0;   // tek tük ince ot
          if (boy && y >= c0 - boy) koy(i, y, y === c0 - boy ? (hash(i, 8) < .5 ? 'cim-3' : 'cim') : 'cim');
        }
        continue;
      }
      const ui = i / R, b = bant(Math.max(0, derin(uy) + 190 * (sp(T46, ui, 46) - 0.5)), MAX_DERINLIK), ton = TON[b];   // dalgalı katman sınırı
      let n = .5 * sp(T32, ui, 3.2) + yavas[i >> 1] + .06 * (hash(i, y) - .5);   // ince tane: eşik yakınındaki kenarları pürüzlendirir
      if ((y + tortu[i]) % (13 * R) < 1) n -= .22;                             // tortu çizgisi (bir ince piksel)
      let t = n < .40 ? ton[0] : n < .74 ? ton[1] : ton[2];
      // kabartma: iri pürüzün sol üste bakan yüzleri bir ton aydınlık, sağ alta bakanları bir ton koyu (taşa hacim verir)
      const egim = sp(T7a, ui + 1, 7) - sp(T7u, ui - 1, 7), rampa = RAMPA[b];
      if (egim > .13 || egim < -.15) { const k = rampa.indexOf(t); if (k >= 0) t = rampa[Math.max(0, Math.min(2, k + (egim > 0 ? 1 : -1)))]; }
      if (b === 'komur' && (y + damarKay[i]) % (46 * R) < 5 * R) t = hash(i, y) < .05 ? 'komur-3' : n < .55 ? 'siyah' : 'komur-1';   // kalın kömür damarı
      else if (b === 'demir' && sp(T6, ui, 6) > .8) t = hash(i, y) < .5 ? 'demir-2' : 'demir-3';                         // pas lekesi
      else if (b === 'toprak' && derin(uy) < 60 && sp(T5, ui, 5) > .72) t = 'toprak-1';                                   // nemli üst toprak
      if (y === YZ && hash(i, 77) < .35) t = 'toprak-3';                                                                       // çimin dibinde ince kök izi
      koy(i, y, t);
    } }
    yield;
    // ── Damarlar: rastgele yürüyüşle çizilen cevher kümeleri; altın/elmas/magma ışıldar ──
    // Zemin tablosuna doğrudan yazılır. Işıldayan ince pikseller (parıltı tuvali) sırayla listelenir, sayfa basar.
    const dolgu = (fx, fy, w, h, t) => {
      const c = RGB(t), xa = Math.max(0, fx), xb = Math.min(DWf, fx + w), ya = Math.max(0, fy), yb2 = Math.min(Hf, fy + h);
      for (let yy = ya; yy < yb2; yy++) for (let xx = xa; xx < xb; xx++) { const o = (yy * DWf + xx) * 4; v[o] = c[0]; v[o + 1] = c[1]; v[o + 2] = c[2]; v[o + 3] = 255; }
    };
    // ince ızgarada: yarım adımlı yürüyüş, 1-3 ince piksel kalınlık; damarın üst kenarı açık ton, alt kenarı koyu (hacim)
    // Görünmeyeni atla: açılıştaki kısa dünyada (H küçük) tuvalin altına düşecek çizimler hiç yapılmaz. Her bölüm kendi
    // tohumunu ve durumsuz karmayı kullandığı için atlama, görünen kısmı değiştirmez (tam dünyayla birebir aynı).
    const gorunmez = yUst => yUst > H;
    const damar = (tohum, y0, y1, tonlar, isikTon, yogunluk, adim) => {
      if (gorunmez(y0 - 10)) return;                                  // yürüyüş y0'ın en çok 6 birim üstüne çıkar
      const rnd = rastgele(tohum), adet = Math.max(4, Math.round(DW * (y1 - y0) / yogunluk));
      const son = tonlar.length - 1;
      for (let n = 0; n < adet; n++) {
        let px = rnd() * DW, py = y0 + rnd() * (y1 - y0), aci = rnd() * 6.283, kal = 1 + Math.floor(rnd() * 3);
        for (let a = 0; a < adim * 2; a++) {
          aci += (rnd() - .5) * .8; px += Math.cos(aci) * .65; py += Math.sin(aci) * .4;
          if (py < y0 - 6 || py > y1 + 6) break;
          if (rnd() < .15) kal = Math.max(1, Math.min(3, kal + (rnd() < .5 ? -1 : 1)));
          const ix = Math.round(px * R), iy = Math.round(py * R), ton = Math.floor(rnd() * tonlar.length);
          dolgu(ix, iy, kal, kal, tonlar[Math.min(son, ton)]);
          if (kal > 1) { dolgu(ix, iy, kal - 1, 1, tonlar[son]); dolgu(ix + 1, iy + kal - 1, kal - 1, 1, tonlar[0]); }
          if (isikTon && rnd() < .3) { isik.push([ix, iy, isikTon]); if (rnd() < .12) pirilti.push([ix / R, iy / R, isikTon]); }
        }
      }
    };
    const yb = m => yDunya(m);
    damar(5, yb(400), yb(1200), ['kaya-3', 'kaya-1'], null, 2600, 40); yield;
    damar(11, yb(1200), yb(2400), ['komur-1', 'komur-2', 'siyah'], null, 1500, 70); yield;
    damar(23, yb(2400), yb(3600), ['demir-1', 'demir-2', 'demir-3'], null, 1700, 60); yield;
    damar(31, yb(3600), yb(4800), ['gumus-1', 'gumus-2', 'gumus-3'], 'gumus-3', 2000, 55); yield;
    damar(37, yb(4800), yb(6000), ['altin-1', 'altin-2', 'altin-3'], 'altin-3', 2200, 55); yield;
    damar(53, yb(6000), yb(MAX_DERINLIK), ['elmas-1', 'elmas-2', 'elmas-3'], 'elmas-3', 2200, 55); yield;
    damar(71, yb(MAX_DERINLIK), H, ['magma-2', 'magma-3'], 'magma-3', 1100, 50);
    return {isik, pirilti};
  }

  kok.ZibilyonZemin = {hash, puruz, rastgele, bant, TON, RAMPA, JETONLAR, zeminUret};

  // İşçi iş parçacığı olarak açıldıysa (sayfa yok): tam dünyayı üretip tabloyu kopyalamadan geri gönderir.
  if (typeof document === 'undefined' && typeof postMessage === 'function') {
    kok.onmessage = e => {
      const p = e.data, v = new Uint8ClampedArray(p.DW * p.R * p.H * p.R * 4), g = zeminUret(p, v);
      let r; do r = g.next(); while (!r.done);
      postMessage({veri: v.buffer, isik: r.value.isik, pirilti: r.value.pirilti}, [v.buffer]);
    };
  }
})(typeof window !== 'undefined' ? window : self);
