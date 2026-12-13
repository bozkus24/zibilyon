/* Zibilyon — sahne: dikey maden kuyusu, dünya üretimi ve çizimi (tam piksel, tam sayı ölçek).
   game.js çağırır: window.ZibilyonSahne({...}) -> {Sahne, TON, hash, puruz, bekle}.
   Oyun durumuna dokunmaz; yalnız aşağıdaki sabitleri ve yardımcıları kullanır. */
'use strict';
window.ZibilyonSahne = function ({$, S, Ses, az, sayi, G, KAT, PUAN, CEVHER_PUAN, MAX_DERINLIK}) {
  // ── Sahne: dikey maden kuyusu (tam piksel, tam sayı ölçek) ──
  const W = 160, H = 120, YUZEY = 40, KUYU_X = 60, KUYU_W = 48;
  const R = 2;                                                // ince piksel: 1 dünya birimi = R x R ince piksel (mantık birimde, çizim ince ızgarada)
  const OLCEK_M = 1;                                          // 1 metre kaç dünya pikseli (masaüstünde ~5 ekran pikseli)
  const yDunya = d => YUZEY + Math.round(d * OLCEK_M);        // 7000 m -> 7000 px: her soruda birkaç ekran boyu iniş
  const DUNYA_H = yDunya(MAX_DERINLIK) + 70;
  // Dünya ve parıltı tuvalleri ~14 000 ince piksel boyundadır. Birçok telefonun ekran kartı tek dokuda 4096-8192
  // pikselden uzununu tutamaz; o zaman tarayıcı tuvali işlemciye bırakır ve her kare yavaşlar. Üretim bitince
  // tuval DILIM boyunda parçalara bölünür, çizim yalnız görünen parçalardan yapılır (görüntü birebir aynı).
  const DILIM = 2048;
  /** Üretimin (generator) parçası: her dilimden sonra yield eder, arkadaki üretimde ana iş parçacığı kilitlenmez. */
  function* dilimle(c, k) {
    k.width = c.width; k.height = c.height; k.dilim = [];
    for (let y = 0; y < c.height; y += DILIM) {
      const t = document.createElement('canvas'); t.width = c.width; t.height = Math.min(DILIM, c.height - y);
      t.getContext('2d').drawImage(c, 0, y, c.width, t.height, 0, 0, c.width, t.height); k.dilim.push(t);
      yield;
    }
    c.width = c.height = 0;   // büyük tuvalin belleği hemen bırakılır
  }
  /** drawImage(k, 0, sy, sw, sh, dx, dy, dw, dh) ile aynı: kaynak aralığı (ince piksel) dilimlere bölünerek çizilir. */
  function kesitCiz(x, k, sy, sh, dx, dy, dw, dh) {
    const son = sy + sh, olcek = dh / sh;
    for (let a = sy; a < son;) {
      const i = Math.floor(a / DILIM), t = k.dilim[i]; if (!t) break;
      const ty = a - i * DILIM, h = Math.min(son - a, t.height - ty);
      x.drawImage(t, 0, ty, k.width, h, dx, dy + (a - sy) * olcek, dw, h * olcek); a += h;
    }
  }
  function bant(d) {
    if (d < 0) return 'gok'; if (d < 400) return 'toprak'; if (d < 1200) return 'kaya'; if (d < 2400) return 'komur';
    if (d < 3600) return 'demir'; if (d < 4800) return 'gumus'; if (d < 6000) return 'altin'; if (d < MAX_DERINLIK) return 'elmas'; return 'magma';
  }
  // Her bant için [baskın, orta, vurgu] ton. Baskın ton orta koyulukta; en koyu ton vurgudur,
  // yoksa derin bantlar düz siyah bir duvara dönüşüyor.
  const TON = {toprak: ['toprak-2', 'toprak-1', 'toprak-3'], kaya: ['kaya-2', 'kaya-3', 'kaya-1'], komur: ['komur-2', 'komur-1', 'kaya-2'],
    demir: ['kaya-2', 'demir-1', 'demir-2'], gumus: ['kaya-2', 'kaya-3', 'gumus-1'], altin: ['kaya-2', 'kaya-3', 'altin-1'], elmas: ['elmas-1', 'kaya-1', 'elmas-2'], magma: ['magma-1', 'demir-1', 'magma-2']};
  const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];   // 4x4 düzenli tarama eşikleri (0-15)
  // Aynı tonların koyudan açığa sırası (kabartma gölgesi bir basamak kaydırır)
  const RAMPA = {toprak: ['toprak-1', 'toprak-2', 'toprak-3'], kaya: ['kaya-1', 'kaya-2', 'kaya-3'], komur: ['komur-1', 'komur-2', 'kaya-2'],
    demir: ['kaya-2', 'demir-1', 'demir-2'], gumus: ['kaya-2', 'kaya-3', 'gumus-1'], altin: ['kaya-2', 'kaya-3', 'altin-1'], elmas: ['kaya-1', 'elmas-1', 'elmas-2'], magma: ['demir-1', 'magma-1', 'magma-2']};
  function hash(x, y) { let h = Math.imul(x * 374761393 + y * 668265263, 1274126177); h ^= h >>> 13; return (h >>> 0) / 4294967296; }
  /** Yumuşatılmış değer gürültüsü: kaya dokusunun ve dalgalı katman sınırlarının temeli. */
  function puruz(i, y, olcek) {
    const xa = i / olcek, ya = y / olcek, xi = Math.floor(xa), yi = Math.floor(ya);
    const xf = xa - xi, yf = ya - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), e = hash(xi + 1, yi + 1);
    return (a + (b - a) * u) * (1 - v) + (c + (e - c) * u) * v;
  }
  const rgb = c => {
    const m = /^#([0-9a-f]{6})$/i.exec(c);
    if (m) { const n = parseInt(m[1], 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
    const t = document.createElement('canvas').getContext('2d'); t.fillStyle = c; t.fillRect(0, 0, 1, 1); return [...t.getImageData(0, 0, 1, 1).data].slice(0, 3);
  };
  // Kuyu boyunca sol kenardaki notlar: [derinlik, metin, başlık mı]
  const NOTLAR = [[220, 'kökler burada biter'], [400, 'KAYA KATMANI', true], [800, 'gün ışığı çoktan kayboldu'], [1200, 'KÖMÜR DAMARLARI', true],
    [1900, 'eski vagon hâlâ rayda'], [2400, 'DEMİR KUŞAĞI', true], [3000, 'duvarlardan su sızıyor'], [3600, 'GÜMÜŞ DAMARLARI', true],
    [4200, 'fener ışığında damarlar parlıyor'], [4800, 'ALTIN DAMARLARI', true], [5400, 'kaya elle tutulmayacak kadar sıcak'],
    [6000, 'ELMAS KUŞAĞI', true], [6600, 'buraya pek az kazmacı indi'],
    [7000, 'ZİBİLYON ÇEKİRDEĞİ · kusursuz kazı burada biter', true]];
  const rastgele = tohum => { let n = (tohum >>> 0) || 1; return () => { n = (Math.imul(n, 1664525) + 1013904223) >>> 0; return n / 4294967296; }; };

  class Sahne {
    // Tek tam ekran tuval: giriş ekranında logo altında kuyu başı, oyunda kafes iki arayüz katmanı arasında.
    constructor(tuval) {
      this.c = tuval; this.x = tuval.getContext('2d'); this.kamera = 0; this.durum = 'bekle'; this.kare = 0;
      this.parcalar = []; this.cevher = null; this.giris = true; this.gecis = 0; this.hiz = 0; this.isiklar = []; this.kademe = null;
      this.kz = window.ZibilyonKazim && $('kazim') ? window.ZibilyonKazim.kur($('kazim')) : null;
      this.ic = $('isci-katman'); this.icx = this.ic ? this.ic.getContext('2d') : null;   // tünel işçileri ve iskele katmanı
      this.cetvel = $('cetvel'); this.hudD = $('hud-derinlik'); this.hudS = $('hud-skor'); this.hudSon = -1;
      this.boyut(); addEventListener('resize', () => this.boyut());
      if (window.ResizeObserver) new ResizeObserver(() => this.ciz()).observe($('oyun'));   // panel boyu değişince yeniden ortala
      if (window.visualViewport) visualViewport.addEventListener('resize', () => this.boyut());
      setInterval(() => { if (!document.hidden && !this.anim) { this.kare++; this.ciz(); } }, 600);
      // Yüzey görünürken duman akıcı aksın diye sık yeniden çizim (hareket azaltmada yok)
      setInterval(() => { if (!document.hidden && !this.anim && !az.matches && this.canliGorunur()) this.ciz(); }, 110);
    }
    boyut() {
      // Ölçek: oyun mantığı dünya biriminde (telefonda ~3,3, masaüstünde ~6 CSS pikseli), çizim R kat ince pikselde.
      // İnce piksel cihaz pikselinde tam sayıdır (keskin kalır). Dünya ekran genişliğinde yeniden üretilir.
      // Android'de klavye açılınca pencere boyu kısalır; ölçek o yüzden değişmesin (dünya baştan üretilir, sahne zıplar).
      // Aynı genişlikte görülen en büyük boy kullanılır; döndürmede (genişlik değişince) sıfırlanır.
      if (innerWidth !== this.sonGen) { this.sonGen = innerWidth; this.enBoy = innerHeight; } else this.enBoy = Math.max(this.enBoy, innerHeight);
      const kaba = Math.max(2, Math.floor(Math.min(innerWidth / 110, this.enBoy / 150)));
      this.dpr = window.devicePixelRatio || 1;
      this.cihaz = Math.max(1, Math.round(kaba * this.dpr / R));   // bir ince pikselin cihaz pikseli
      this.ince = this.cihaz / this.dpr; this.olcek = R * this.ince;   // olcek: bir dünya biriminin CSS pikseli
      document.documentElement.style.setProperty('--olcek', this.olcek);   // logo ve büyük skor sahneyle aynı piksel boyunda
      // Logo sahne pikselinin ~1,25 katı (cihaz pikselinde tam sayı, keskin); dar ekranda köşe tuşlarının arasına sığacak kadar.
      // "ZİBİLYON" gölgesiyle ~65 yazı pikseli genişliğinde; iki yanda köşe tuşu payı 64 px.
      const logo = Math.max(1, Math.min(Math.round(this.olcek * this.dpr * 1.25), Math.floor((innerWidth - 128) * this.dpr / 65)));
      document.documentElement.style.setProperty('--logo-olcek', logo / this.dpr);
      this.sutun = Math.ceil(innerWidth / this.olcek); this.satir = Math.ceil(innerHeight / this.olcek);
      const dw = Math.max(W, this.sutun), gizli = Math.max(0, Math.floor((dw - this.sutun) / 2));
      if (dw !== this.DW || (this.dunya && gizli !== this.gizliU)) {   // görünen kenar değişince kulübe yeniden ortalanır
        this.DW = dw; this.KX = Math.floor((dw - KUYU_W) / 2);
        if (!this.dunya) {   // ilk açılış: yüzey hemen çizilir, maden bir sonraki karede tamamlanır (boş ekran beklemesi yok)
          this.yeniden(YUZEY + 260); this.arkadaUret();
        } else this.yeniden();
      }
      else if (!this.gok || this.gok.width !== this.sutun * R || this.gok.height !== (this.satir + YUZEY) * R) this.gokYap();
      this.c.width = this.sutun * R; this.c.height = this.satir * R;
      this.c.style.width = this.sutun * this.olcek + 'px'; this.c.style.height = this.satir * this.olcek + 'px';
      if (this.ic) { this.ic.width = this.sutun * R; this.ic.height = this.satir * R; this.ic.style.width = this.c.style.width; this.ic.style.height = this.c.style.height; }
      if (this.cetvelOlcek !== this.olcek) this.cetvelKur();
      this.ciz();
    }
    /** Dünyayı üretir. H: üretilecek yükseklik (ilk boyamada yalnız yüzey; tam dünya hemen ardından). */
    /** Dünyayı hemen (eşzamanlı) üretir; arkada süren bir üretim varsa iptal edilir. */
    yeniden(H = DUNYA_H) { this.arkaIptal(); for (const _ of this.uretim(H)) { /* sonuna kadar */ } }
    /** Tam dünyayı arkada, ~8 ms'lik dilimlerle üretir: açılışta ana iş parçacığı uzun süre kilitlenmez
     *  (yavaş telefonda "Başla" dokunuşu gecikmesin). Kamera henüz üretilmemiş derinliğe inerse ciz() tamamlatır. */
    arkadaUret() {
      this.arkaIptal();
      const g = this.arka = this.uretim(DUNYA_H);
      const adim = () => {
        if (this.arka !== g) return;
        const son = performance.now() + 8;
        while (performance.now() < son) if (g.next().done) { this.arka = null; return; }
        this.arkaZaman = setTimeout(adim, 0);
      };
      this.arkaZaman = setTimeout(adim, 0);
    }
    arkaIptal() { clearTimeout(this.arkaZaman); this.arka = null; }
    tamamla() { const g = this.arka; if (!g) return; this.arkaIptal(); while (!g.next().done) { /* bitir */ } }
    *uretim(H) {
      // Dünya bir kez önceden çizilir; kamera yalnız bu görüntüden kesit alır. İkinci tuval (parilti)
      // yalnız ışıldayan damarları ve fenerleri tutar, karanlığın üstüne eklenir.
      const DW = this.DW, KX = this.KX, SAG = KX + KUYU_W;
      const d = document.createElement('canvas'); d.width = DW * R; d.height = H * R;
      const x = d.getContext('2d'); x.setTransform(R, 0, 0, R, 0, 0); x.imageSmoothingEnabled = false;
      const pl = document.createElement('canvas'); pl.width = DW * R; pl.height = H * R;
      const q = pl.getContext('2d'); q.setTransform(R, 0, 0, R, 0, 0); q.imageSmoothingEnabled = false;
      const renk = {}, r = t => renk[t] || (renk[t] = S.renk(t));
      const rgbOnb = {}, RGB = t => rgbOnb[t] || (rgbOnb[t] = rgb(r(t)));
      const gece = true;   // yalnız gece madeni
      const derin = y => (y - YUZEY) / OLCEK_M;
      const bantXY = (i, y) => bant(Math.max(0, derin(y) + 190 * (puruz(i, y, 46) - 0.5)));   // dalgalı katman sınırları
      const isiklar = [], pirilti = [];   // pirilti: ara sıra yıldız gibi parlayan cevher noktaları [x, y, renk]

      // ── Zemin: tek ImageData geçişi, ince ızgarada (her dünya birimi R x R ince piksel). Gürültü kesirli koordinatla
      //    örneklenir: taş lekelerinin kenarları, tortu çizgileri ve çim uçları ince pikselde çizilir. Yavaş değişen
      //    gürültü (13, 70) birim başına bir kez hesaplanır; ince doku ve sınırlar her ince pikselde. ──
      const DWf = DW * R, Hf = H * R, YZ = YUZEY * R;
      const img = x.createImageData(DWf, Hf), v = img.data;
      const koy = (i, y, t) => { const c = RGB(t), o = (y * DWf + i) * 4; v[o] = c[0]; v[o + 1] = c[1]; v[o + 2] = c[2]; v[o + 3] = 255; };
      const tortu = Array.from({length: DWf}, (_, i) => Math.round(5 * R * puruz(i / R, 0, 40)));
      const damarKay = Array.from({length: DWf}, (_, i) => Math.round(12 * R * puruz(i / R, 3, 52)));
      // çim ucu: dalgalı taban + ince pikselde tırtık; üstünde tek ince piksel genişliğinde 1-3 boy otlar
      const cimY = Array.from({length: DWf}, (_, i) => (YUZEY - 4) * R + Math.round(2 * R * puruz(i / R, 0, 9)) - (hash(i, 5) < .35 ? 1 : 0));
      const yavas = new Float32Array(DW + 1);
      // Satır önbelleği: puruz() aynı satırda her ince piksel için dört köşe hash'ini yeniden hesaplıyordu. Satırın dikey
      // karışımı (a..c ve b..e) kafes noktası başına bir kez hesaplanır, piksel yalnız yatay karışımı yapar. Matematiksel
      // olarak aynı formül (yalnız kayan nokta yuvarlaması farklı): yavaş telefonda üretim yaklaşık iki kat hızlanır.
      const satirTablo = s => new Float64Array(Math.ceil((DW + 2) / s) + 6);
      const satirDoldur = (A, s, yy) => {
        const ya = yy / s, yi = Math.floor(ya), yf = ya - yi, v = yf * yf * (3 - 2 * yf);
        for (let k = 0; k < A.length; k++) { const a = hash(k - 2, yi), c = hash(k - 2, yi + 1); A[k] = a + (c - a) * v; }
      };
      const sp = (A, xx, s) => { const xa = xx / s, xi = Math.floor(xa), xf = xa - xi, u = xf * xf * (3 - 2 * xf), k = xi + 2; return A[k] + (A[k + 1] - A[k]) * u; };
      const T46 = satirTablo(46), T32 = satirTablo(3.2), T7u = satirTablo(7), T7a = satirTablo(7), T6 = satirTablo(6), T5 = satirTablo(5);
      for (let y = 0; y < Hf; y++) { if ((y & 15) === 15) yield;   // 16 ince satırda bir: yavaş telefonda tek adım ~40 ms'yi geçmez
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
        const ui = i / R, b = bant(Math.max(0, derin(uy) + 190 * (sp(T46, ui, 46) - 0.5))), ton = TON[b];   // = bantXY(ui, uy)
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
      // Zemin tablosuna (img) doğrudan yazılır, tuvale sonra bir kez basılır: binlerce küçük fillRect ve renk değişimi
      // tam dünyada yavaş telefonda yarım saniyeyi aşıyordu. Renkler opak, koordinatlar tam sayı: sonuç fillRect ile aynı.
      const dolgu = (fx, fy, w, h, t) => {
        const c = RGB(t), xa = Math.max(0, fx), xb = Math.min(DWf, fx + w), ya = Math.max(0, fy), yb2 = Math.min(Hf, fy + h);
        for (let yy = ya; yy < yb2; yy++) for (let xx = xa; xx < xb; xx++) { const o = (yy * DWf + xx) * 4; v[o] = c[0]; v[o + 1] = c[1]; v[o + 2] = c[2]; v[o + 3] = 255; }
      };
      // ince ızgarada: yarım adımlı yürüyüş, 1-3 ince piksel kalınlık; damarın üst kenarı açık ton, alt kenarı koyu (hacim)
      // Görünmeyeni atla: açılıştaki kısa dünyada (H küçük) tuvalin altına düşecek çizimler hiç yapılmaz. Her bölüm kendi
      // tohumunu ve durumsuz karmayı kullandığı için atlama, görünen kısmı değiştirmez (tam dünyayla birebir aynı).
      const gorunmez = yUst => yUst > H;
      const damar = (tohum, y0, y1, tonlar, isik, yogunluk, adim) => {
        if (gorunmez(y0 - 10)) return;                                  // yürüyüş y0'ın en çok 6 birim üstüne çıkar
        const rnd = rastgele(tohum), adet = Math.max(4, Math.round(DW * (y1 - y0) / yogunluk));
        q.setTransform(1, 0, 0, 1, 0, 0);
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
            if (isik && rnd() < .3) { q.fillStyle = r(isik); q.fillRect(ix, iy, 1, 1); if (rnd() < .12) pirilti.push([ix / R, iy / R, isik]); }
          }
        }
        q.setTransform(R, 0, 0, R, 0, 0);
      };
      const yb = m => yDunya(m);
      damar(5, yb(400), yb(1200), ['kaya-3', 'kaya-1'], null, 2600, 40); yield;
      damar(11, yb(1200), yb(2400), ['komur-1', 'komur-2', 'siyah'], null, 1500, 70); yield;
      damar(23, yb(2400), yb(3600), ['demir-1', 'demir-2', 'demir-3'], null, 1700, 60); yield;
      damar(31, yb(3600), yb(4800), ['gumus-1', 'gumus-2', 'gumus-3'], 'gumus-3', 2000, 55); yield;
      damar(37, yb(4800), yb(6000), ['altin-1', 'altin-2', 'altin-3'], 'altin-3', 2200, 55); yield;
      damar(53, yb(6000), yb(MAX_DERINLIK), ['elmas-1', 'elmas-2', 'elmas-3'], 'elmas-3', 2200, 55); yield;
      damar(71, yb(MAX_DERINLIK), H, ['magma-2', 'magma-3'], 'magma-3', 1100, 50);
      yield;
      // Tam dünya ~14.000 ince satır: tek seferde basmak yavaş telefonda uzun kilitler; şeritler halinde basılır
      for (let y0 = 0; y0 < Hf; y0 += 1024) { x.putImageData(img, 0, 0, 0, y0, DWf, Math.min(1024, Hf - y0)); yield; }

      yield;
      // ── Katman süsleri (ince ızgarada): dallanan kökler, solucanlar, gölgeli çakıllar, yosun, çatlaklar, sızıntılar,
      //    pas akıntıları, gümüş telleri, külçeler, zümrüt ve mor kristaller. Konumlar dünya biriminde, çizim ince pikselde. ──
      const F = (renk, fx, fy, w = 1, h = 1) => { x.fillStyle = r(renk); x.fillRect(fx / R, fy / R, w / R, h / R); };
      const Q = (renk, fx, fy, w = 1, h = 1) => { q.fillStyle = r(renk); q.fillRect(fx / R, fy / R, w / R, h / R); };
      const cakil = (I, Y, w) => { F('kaya-2', I, Y + 1, w, 2); F('kaya-3', I + 1, Y, w - 2, 1); F('kaya-3', I, Y + 1); F('kaya-1', I + 1, Y + 3, w - 1, 1); F('kaya-1', I + w - 1, Y + 1, 1, 2); };
      for (let y = YUZEY; y < H - 12; y += 4) { if ((y & 255) === 252) yield; for (let i = 0; i < DW; i += 4) {
        if (i > KX - 12 && i < SAG + 12) continue;                     // kuyu çevresi boş kalsın
        const b = bantXY(i, y), h = hash(i + 7, y + 3), m = derin(y), I = i * R, Y = y * R;
        if (b === 'toprak') {
          if (m < 220 && h < .07) {                                    // dallanan kök: ana kök, yan dallar, kıl kökler
            for (let j = 0; j < 13; j++) { const k = I + Math.round(Math.sin(j * .6 + h * 90) * 1.2); F(j > 10 ? 'toprak-1' : 'ahsap-1', k, Y + j); if (j % 3 === 1) F('ahsap-2', k - 1, Y + j); }
            for (let j = 0; j < 4; j++) { F('ahsap-1', I - 1 - j, Y + 4 + (j >> 1)); F('ahsap-1', I + 2 + j, Y + 7 + (j >> 1)); }
            F('toprak-1', I - 5, Y + 6); F('toprak-1', I + 6, Y + 9);
          }
          else if (h < .02) { for (let k = 0; k < 9; k++) F(k === 8 ? 'demir-2' : 'demir-3', I + k, Y + Math.round(Math.sin(k * .9 + h * 50))); F('demir-2', I + 2, Y + 1); }   // solucan
          else if (h < .025) S.dunya(x, S.FOSIL, i, y, 'fosil');
          else if (h < .027) S.dunya(x, S.KEMIK, i, y, 'kemik');
          else if (h < .07) { cakil(I, Y, 4); if (h < .05) cakil(I + 5, Y + 2, 3); }                               // çakıl
          else if (m < 400 && h < .1) { F('cim', I, Y + 1, 4, 1); F('cim-1', I + 1, Y + 2, 3, 1); F('zumrut', I + 1, Y); F('cim-3', I + 4, Y); F('zumrut', I + 5, Y + 1); }   // yosun
        } else if (b === 'kaya') {
          if (h > .985 && m < 1300) { F('cim', I, Y, 6, 1); F('cim-1', I + 1, Y + 1, 4, 1); F('zumrut', I + 2, Y - 1); F('cim-3', I + 4, Y - 2); }   // nemli yosun
          if (h < .018) { for (let k = 0; k < 10; k++) { const yy = Y + k, xx = I + k + Math.round(Math.sin(k * 1.7) * 1.5); F('siyah', xx, yy); if (k % 3 === 0) F('kaya-3', xx - 1, yy); } F('siyah', I + 4, Y + 3, 3, 1); }   // çatlak
          else if (h < .04) { cakil(I, Y, 6); F('kaya-3', I + 2, Y + 1); }
          else if (h < .042) S.dunya(x, S.FOSIL, i, y, 'fosil');
        } else if (b === 'komur') {
          if (h < .05) { F('kaya-3', I, Y); F('kaya-3', I + 2, Y + 2, 2, 1); F('komur-3', I + 5, Y + 1); F('kaya-3', I + 6, Y); }
          else if (h < .058) { S.dunya(x, S.AMETIST, i, y, 'ametist'); Q('mor-2', I + 6, Y, 2, 4); Q('mor-3', I + 6, Y); Q('mor-2', I + 2, Y + 6); }   // ametist kümesi
        } else if (b === 'demir') {
          if (h > .985) { S.dunya(x, S.AMETIST, i, y, 'ametist'); Q('mor-3', I + 6, Y + 2); }
          if (h < .05) { F('elmas-2', I, Y, 1, 4); F('elmas-3', I, Y); F('elmas-2', I, Y + 6, 1, 2); F('elmas-2', I + 1, Y + 11); F('elmas-1', I + 1, Y + 1, 1, 3); }   // su sızıntısı
          else if (h < .07) { F('demir-3', I, Y, 1, 10); F('demir-2', I + 1, Y + 1, 1, 9); F('demir-3', I + 2, Y + 4, 1, 7); F('demir-1', I + 3, Y + 6, 1, 4); }   // pas akıntısı
        } else if (b === 'gumus') {
          if (h < .03) { for (let k = 0; k < 7; k++) F(k % 2 ? 'gumus-2' : 'gumus-3', I + k, Y + Math.round(2 * Math.sin(k * 1.1))); F('gumus-3', I + 3, Y + 3, 1, 2); Q('gumus-3', I, Y); Q('gumus-3', I + 4, Y + 2); }   // doğal gümüş teli
          else if (h < .05) { F('gumus-2', I, Y); F('gumus-1', I + 1, Y + 1); }
          else if (h > .985) { S.dunya(x, S.AMETIST, i, y, 'ametist'); }
        } else if (b === 'altin') {
          if (h < .016) { S.dunya(x, S.KULCE, i, y, 'kulce'); Q('altin-3', I + 2, Y, 4, 1); }
          else if (h < .04) { F('altin-3', I, Y); F('altin-2', I + 1, Y + 1); Q('altin-3', I, Y); }
          else if (h > .982) {                                         // zümrüt: altıgen kesitli küçük kristal
            F('zumrut-1', I, Y + 1, 4, 3); F('zumrut-2', I + 1, Y, 2, 4); F('zumrut-3', I + 1, Y + 1, 1, 2); F('zumrut-4', I + 1, Y); F('siyah', I, Y + 4, 4, 1);
            Q('zumrut', I, Y, 4, 4);
          }
        } else if (b === 'elmas' && h > .975) {
          F('mor-1', I, Y + 1, 4, 3); F('mor-2', I + 1, Y, 2, 4); F('mor-3', I + 1, Y); F('beyaz', I + 1, Y + 1); Q('mor-3', I, Y, 4, 4);   // mor kristal
        } else if (b === 'elmas' && h < .04) {
          S.dunya(x, S.KRISTAL, i, y, 'kristal');
          Q('elmas-3', I + 8, Y + 10); Q('elmas-3', I + 4, Y + 4); Q('elmas-3', I + 12, Y + 16);
        }
      } }

      yield;
      // ── Yan galeriler: kuyudan açılan eski tüneller; ahşap dikmeler, ray, asılı fener ──
      // [derinlik, taraf, eşya, işçi pozu, baret rengi]
      // Her işçinin bir görevi var (boş duran yok): kaz = tünel ucunda kazar; it = vagon iter;
      // araba = el arabasını boş götürür, tünelin sonunda doldurur, dolu getirip kuyunun ağzında boşaltır.
      // 6. alan: uzun = tünel dünyanın kenarına kadar uzanır (ekranın sonuna kadar gider)
      const GALERI = [[380, 'sol', null, 'kaz+araba', 'beyaz'], [1150, 'sag', null, 'kaz+araba', 'sari', true], [1900, 'sol', null, 'araba', 'kirmizi'],
        [2300, 'sag', 'vagon', 'it', 'kirmizi'], [2900, 'sol', null, 'kaz+araba', 'mor', true], [3500, 'sag', null, 'araba', 'beyaz'], [4150, 'sol', null, 'kaz', 'sari'],
        [4800, 'sag', null, 'araba', 'mor', true], [5450, 'sol', 'vagon', 'it', 'beyaz'], [6150, 'sag', null, 'kaz+araba', 'kirmizi', true], [6650, 'sol', null, 'araba', 'sari']];
      const isciler = [], gizli = Math.max(0, Math.floor((DW - this.sutun) / 2));   // dar ekranda iki kenarda görünmeyen sütunlar
      for (const [m, taraf, esya, poz_, renk, uzun] of GALERI) {
        // tünel 32 birim: işçiler Kazım boyunda (23), başlarının üstünde kiriş payı kalır
        yield;                                                          // arkada üretimde her galeri ayrı dilim
        const alt = yDunya(m), ust = alt - 32, uz = uzun ? (taraf === 'sol' ? KX : DW - SAG) : Math.min(taraf === 'sol' ? KX : DW - SAG, 120);
        if (uz < 30 || gorunmez(ust - 8)) continue;
        const x0 = taraf === 'sol' ? KX - uz : SAG, x1 = x0 + uz;
        x.fillStyle = 'rgba(0,0,0,.74)'; x.fillRect(x0, ust, uz, alt - ust);
        // ince ızgarada: pürüzlü tavan ve taban kenarı, balast taşları, traversler, üç tonlu ray, damarlı dikmeler ve payandalar
        const X0 = x0 * R, X1 = x1 * R, U = ust * R, A = alt * R;
        for (let k = X0; k < X1; k++) { F('kaya-1', k, U - 2, 1, 2); if (hash(k, U) < .4) F('kaya-2', k, U - 3); if (hash(k, U + 1) < .25) F('kaya-1', k, U); F('kaya-1', k, A, 1, 2); if (hash(k, A) < .3) F('kaya-2', k, A); }
        for (let k = X0; k < X1; k++) { const t = hash(k, A + 5); F(t < .3 ? 'kaya-3' : t < .7 ? 'kaya-2' : 'kaya-1', k, A - 2 - (t < .2 ? 1 : 0), 1, 2 + (t < .2 ? 1 : 0)); }   // balast
        for (let k = X0 + 2; k < X1 - 6; k += 10) { F('ahsap-2', k, A - 4, 6, 1); F('ahsap-1', k, A - 3, 6, 2); F('toprak-1', k + 5, A - 3, 1, 2); }   // traversler
        F('gumus-2', X0, A - 8, X1 - X0, 1); F('kaya-3', X0, A - 7, X1 - X0, 1); F('kaya-1', X0, A - 6, X1 - X0, 1); F('kaya-2', X0, A - 5, X1 - X0, 1);   // çelik ray
        for (let i = taraf === 'sol' ? x1 - 6 : x0 + 4; taraf === 'sol' ? i > x0 : i < x1 - 2; i += taraf === 'sol' ? -28 : 28) {
          const I = i * R, boy = (alt - ust - 4) * R;
          F('toprak-3', I, U, 1, boy); F('ahsap-2', I + 1, U, 2, boy); F('ahsap-1', I + 3, U, 1, boy);                       // dikme
          for (let y = U + 6; y < U + boy - 3; y += 5) if (hash(I, y) < .4) F('ahsap-1', I + 1 + (hash(I + 1, y) < .5 ? 1 : 0), y, 1, 3);
          F('toprak-3', I - 8, U, 20, 1); F('ahsap-2', I - 8, U + 1, 20, 3); F('ahsap-1', I - 8, U + 4, 20, 1); F('toprak-1', I - 8, U + 5, 20, 1);   // başlık kirişi
          F('gumus-1', I + 1, U + 2, 2, 2); F('gumus-3', I + 1, U + 2);
          for (let j = 0; j < 6; j++) { F('ahsap-2', I - 1 - j, U + 6 + j); F('toprak-1', I - 1 - j, U + 7 + j); F('ahsap-2', I + 4 + j, U + 6 + j); F('toprak-1', I + 4 + j, U + 7 + j); }   // payanda
        }
        const fx = taraf === 'sol' ? x1 - 34 : x0 + 30;                     // fener işçinin başının üstüne düşmesin
        F('kaya-3', fx * R + 5, U + 4); F('siyah', fx * R + 5, U + 5); F('kaya-3', fx * R + 5, U + 6);
        S.dunya(x, S.FENER, fx, ust + 3, 'fener');
        q.fillStyle = r('altin-1'); q.fillRect(fx - 1, ust + 4, 7, 5); q.fillRect(fx, ust + 3, 5, 7);   // sıcak hale
        isiklar.push({x: fx + 2, y: ust + 7, r: 20});
        for (const poz of (poz_ || '').split('+').filter(Boolean)) {   // işçiler her karede ciz() içinde canlandırılır; burada yalnız yerleri belirlenir
          // işçi 24x23 birim, ayakları rayda (alt - 4)
          const sol = taraf === 'sol', y = alt - 27, kazanVar = poz_.includes('kaz'), kenarda = sol ? x0 <= 0 : x1 >= DW;
          if (poz === 'araba') {
            // yol (bileşik çizimin sol kenarı, 40 birim: işçi + araba): kuyu ağzı -> tünel sonu (kazan varsa onun önü).
            // Tünel ekran kenarına uzanıyor ve yol kısaysa (telefon) araba kenardan çıkıp ekran dışında doldurur.
            const kuyu = sol ? x1 - 41 : x0 + 1;
            let son = sol ? Math.max(x0, gizli) + (kazanVar ? 27 : 2) : Math.min(x1, DW - gizli) - 41 - (kazanVar ? 26 : 1);
            if (!kazanVar && kenarda && (sol ? kuyu - son : son - kuyu) < 40) son = sol ? -44 : DW + 4;
            if ((sol ? kuyu - son : son - kuyu) >= 8) isciler.push({poz, y, renk: renk === 'mor' ? 'sari' : 'mor', kuyu, son, sol, faz: hash(m, 7) * 20000});
            continue;
          }
          // it: işçi kuyu tarafında, vagonu tünelin içine doğru iter (eller vagonun kenarında)
          // kazan tünelin sonunda kazar; tünel ekran dışına uzanıyorsa (telefon) görünen kenarda durur
          const px = poz === 'kaz' ? (sol ? Math.max(x0, gizli) + 1 : Math.min(x1, DW - gizli) - 25) : (sol ? x1 - 25 : x0 + 1);
          if (px >= x0 && px + 24 <= x1 + 1) {
            isciler.push({x: px, y, poz, renk, ayna: sol, faz: hash(m, 3) * 1000}); isiklar.push({x: px + 12, y: y + 6, r: 16});
            if (esya === 'vagon' && poz === 'it') this.vagonCiz(x, sol ? px - 21 : px + 17, alt - 22, m);
          }
        }
      }

      // ── Kuyu (ince ızgarada): arka duvar karartılır; harçlı taş örgü, kılavuz rayları ve kelepçeleri, havalandırma
      //    borusu ve flanşları, merdiven, kirişler (damarlı, cıvatalı) ve fenerler ──
      const Y0 = YUZEY, KH = H - Y0;
      // Kuyu ağzının ardındaki çim (karşı kenar) biraz gölgede: arka planda kalır, kafes onun önünde kuyunun içinde durur
      x.save(); x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(0,0,0,.38)'; x.fillRect(KX, Y0 - 8, KUYU_W, 8); x.restore();
      x.fillStyle = 'rgba(0,0,0,.66)'; x.fillRect(KX, Y0, KUYU_W, KH);
      x.setTransform(1, 0, 0, 1, 0, 0);
      const f = (renk, px, py, w = 1, h = 1) => { x.fillStyle = r(renk); x.fillRect(px, py, w, h); };
      const KXf = KX * R, SAGf = SAG * R, Y0f = Y0 * R, KHf = Hf - Y0f;
      for (let i = KXf + 8; i < SAGf - 4; i += 12) { x.fillStyle = 'rgba(0,0,0,.3)'; x.fillRect(i, Y0f, 1, KHf); x.fillStyle = 'rgba(255,255,255,.035)'; x.fillRect(i + 1, Y0f, 1, KHf); }   // arka duvar tahta derzleri
      for (let i = 0; i < 12; i++) { x.fillStyle = `rgba(0,0,0,${.32 - i * .025})`; x.fillRect(KXf + 4 + i, Y0f, 1, KHf); x.fillRect(SAGf - 5 - i, Y0f, 1, KHf); }   // kenar gölgesi
      for (let y = Y0f; y < Hf; y += 10) {                                // kuyu ağzını saran taş örgü: harç, parlak üst kenar, gölgeli alt, benek
        if ((y - Y0f) % 2000 === 1990) yield;                              // arkada üretimde dilimlere bölünür
        const kay = (y / 10) & 1;
        for (const x0 of [KXf - 8, SAGf]) {
          f('kaya-2', x0, y, 8, 9); f('kaya-1', x0, y + 9, 8, 1);
          const ek = x0 + (kay ? 3 : 5); f('kaya-1', ek, y, 1, 9);
          for (const [a0, a1] of [[x0, ek], [ek + 1, x0 + 8]]) if (a1 > a0) { f('kaya-3', a0, y, a1 - a0, 1); f('kaya-3', a0, y, 1, 8); f('kaya-1', a0, y + 8, a1 - a0, 1); }
          for (let k = 0; k < 3; k++) if (hash(x0 + k, y) < .5) f(hash(x0, y + k) < .5 ? 'kaya-3' : 'kaya-1', x0 + 1 + Math.floor(hash(x0 + 7, y + k) * 6), y + 2 + Math.floor(hash(x0 + 9, y + k) * 5));
        }
      }
      f('siyah', KXf, Y0f, 1, KHf); f('kaya-1', KXf + 1, Y0f, 1, KHf); f('kaya-3', KXf + 2, Y0f, 1, KHf); f('siyah', SAGf - 1, Y0f, 1, KHf); f('kaya-1', SAGf - 2, Y0f, 1, KHf);
      for (const rx of [(KX + 12) * R, (KX + 38) * R]) {                  // asansör kılavuz rayları: parlak yüz, gövde, gölge; cıvatalı kelepçeler
        f('kaya-3', rx, Y0f, 1, KHf); f('kaya-2', rx + 1, Y0f, 2, KHf); f('kaya-1', rx + 3, Y0f, 1, KHf);
        for (let y = (YUZEY + 6) * R; y < Hf; y += 44) { f('kaya-2', rx - 2, y, 8, 4); f('kaya-3', rx - 2, y, 8, 1); f('kaya-1', rx - 2, y + 4, 8, 2); f('gumus-2', rx - 1, y + 1); f('gumus-2', rx + 4, y + 1); }
      }
      f('kaya-3', SAGf - 6, Y0f, 1, KHf); f('kaya-2', SAGf - 5, Y0f, 2, KHf); f('kaya-1', SAGf - 3, Y0f, 1, KHf);   // havalandırma borusu
      for (let y = (YUZEY + 14) * R; y < Hf; y += 60) { f('kaya-1', SAGf - 8, y, 8, 4); f('kaya-3', SAGf - 8, y, 8, 1); f('demir-2', SAGf - 8, y + 4, 8, 1); f('demir-1', SAGf - 7, y + 5, 6, 1); f('gumus-2', SAGf - 7, y + 2); f('gumus-2', SAGf - 2, y + 2); }
      x.setTransform(R, 0, 0, R, 0, 0);
      for (let y = YUZEY + 2; y < H - 10; y += 8) { if ((y - YUZEY) % 800 === 794) { x.setTransform(R, 0, 0, R, 0, 0); yield; } S.dunya(x, S.MERDIVEN, KX + 3, y, 'merdiven'); }
      x.setTransform(1, 0, 0, 1, 0, 0);
      for (let m = 250; m < MAX_DERINLIK; m += 250) {                     // kirişler: parlak üst kenar, damarlı gövde, gölgeli alt, uçlarda cıvata
        if (gorunmez(yDunya(m) - 2)) break;
        const y = yDunya(m) * R, x0 = KXf + 2, w = KUYU_W * R - 4;
        f('toprak-3', x0, y, w, 1); f('ahsap-2', x0, y + 1, w, 3); f('ahsap-1', x0, y + 4, w, 1); f('toprak-1', x0, y + 5, w, 1); f('siyah', x0, y + 6, w, 1);
        for (let i = x0; i < x0 + w; i++) if (hash(i, y) < .12) f('ahsap-1', i, y + 1 + Math.floor(hash(i, y + 1) * 3), 2 + Math.floor(hash(i, y + 2) * 4), 1);
        for (const bx of [x0 + 2, x0 + w - 4]) { f('gumus-1', bx, y + 2, 2, 2); f('gumus-3', bx, y + 2); }
      }
      x.setTransform(R, 0, 0, R, 0, 0);
      for (let m = 250; m < MAX_DERINLIK; m += 250) {
        const y = yDunya(m); if (gorunmez(y - 2)) break;
        if (m % 500 === 250) {                                       // kirişin altında duvar feneri
          S.dunya(x, S.FENER, SAG - 8, y + 4, 'fener');
          q.fillStyle = r('altin-1'); q.fillRect(SAG - 9, y + 5, 7, 5); q.fillRect(SAG - 8, y + 4, 5, 7);
          isiklar.push({x: SAG - 6, y: y + 8, r: 16});
        } else if (hash(m, 5) < .5) S.dunya(x, S.SARKIT, KX + 12 + Math.floor(hash(m, 6) * (KUYU_W - 28)), y + 3, 'sarkit');
      }
      // Derinlik tabelaları kaldırıldı: derinlik zaten soldaki cetvelde yazıyor (kullanıcı kararı)
      yield;

      // ── Yüzey: çim tutamları, kuyu başı iskelesi, makara ve kulübe ──
      // madenci kulübesi (28 birim): ekranın görünen sol kenarı ile kuyu başı feneri arasındaki boşluğun ortasında (her ekranda).
      // Boşluk kulübeden darsa (dar telefon) yine ortalanır: iki yandan eşit taşar; sağ ucu saçak hizasında, fenerin altında kalır.
      const solKenar = gizli, sagKenar = KX - 11, KUL = 28;
      this.gizliU = gizli;
      const kx2 = Math.round((solKenar + sagKenar - KUL) / 2);
      for (let i = 2; i < DW; i += 7) if (hash(i, 9) < .5 && (i < KX - 14 || i > SAG + 12)) S.dunya(x, S.CIM_TUTAM, i, YUZEY - 7, 'cim-tutam');
      for (let i = 4; i < DW - 3; i += 5) if (hash(i, 21) < .3 && (((i < kx2 - 3 || i > kx2 + KUL + 1) && i < KX - 6) || i > SAG + 34)) {   // kır çiçekleri (kulübenin önünde değil)
        const c = Math.floor(hash(i, 22) * S.CICEK.length); S.dunya(x, S.CICEK[c], i, YUZEY - 5, 'cicek-' + c);
      }
      this.iskele = this.iskeleYap(KX, SAG, DW);                      // kuyu başı iskelesi: işçi katmanında
      this.baca = null;
      if (kx2 + KUL > 0) {
        const ky2 = YUZEY - 26;
        S.dunya(x, gece ? S.KULUBE : S.KULUBE_GUNDUZ, kx2, ky2, gece ? 'kulube-gece' : 'kulube-gunduz');
        this.baca = {x: kx2 + 20, y: ky2};                            // duman her karede ciz() içinde yükselir
        x.fillStyle = r('kaya-2'); x.fillRect(kx2 + 14, YUZEY - 3, 8, 1);   // kapı önü taşı
        if (gece) { q.fillStyle = r('altin-1'); q.fillRect(kx2 + 4, ky2 + 14, 9, 8); q.fillStyle = r('fener'); q.fillRect(kx2 + 6, ky2 + 16, 2, 1); }
      }
      const kx3 = SAG + 12;                                           // sağda cevher yığını ve kürek
      if (kx3 + 22 < DW) {
        S.dunya(x, S.YIGIN, kx3, YUZEY - 9, 'yigin');
        x.fillStyle = r('ahsap-1'); for (let j = 0; j < 9; j++) x.fillRect(kx3 + 19 - Math.floor(j / 2), YUZEY - 14 + j, 1, 1);
        x.fillStyle = r('kaya-3'); x.fillRect(kx3 + 13, YUZEY - 6, 3, 3); x.fillStyle = r('siyah'); x.fillRect(kx3 + 13, YUZEY - 3, 3, 1);
      }

      yield;
      // ── Zibilyon çekirdeği: en dipte magma odası ──
      const cy = yDunya(MAX_DERINLIK) + 30, cx = KX + KUYU_W / 2;
      for (let fy = (cy - 12) * R; fy < H * R; fy++) for (let fi = (KX + 2) * R; fi < (SAG - 2) * R; fi++) {   // ince ızgarada kaynayan magma
        const i = fi / R, y = fy / R, dx = (i - cx) / 20, dy = (y - (cy + 8)) / 13, d = dx * dx + dy * dy;
        if (d >= 1) continue;
        const n = puruz(i, y, 4) + .08 * (hash(fi, fy) - .5) + (d > .86 ? -.2 : 0);   // kenarda soğumuş kabuk
        F(n < .4 ? 'magma-1' : n < .75 ? 'magma-2' : n < .9 ? 'magma-3' : 'fener', fi, fy);
        if (n > .75) Q('magma-3', fi, fy);
      }
      if (!gorunmez(cy - 14)) {
        x.drawImage(S.cevher('zibilyon', 32), cx - 8, cy + 1, 16, 16);   // 32'lik asıl çizim ince ızgarada
        q.fillStyle = r('fener'); q.fillRect(cx - 2, cy + 7, 4, 3);
        isiklar.push({x: cx, y: cy + 8, r: 34});
      }

      yield;
      pirilti.sort((a, b) => a[1] - b[1]);
      const dunya = {}, parilti = {}; yield* dilimle(d, dunya); yield* dilimle(pl, parilti);
      this.dunya = dunya; this.parilti = parilti; this.pirilti = pirilti; this.isiklar = isiklar; this.karanlikAnahtar = null; this.isciler = isciler; this.gokYap(); this.cetvelKur(); this.ciz();
    }
    // kafes 32 piksel; tabanı derinlik çizgisinde. Yüzeyde 4 piksel aşağıda, kuyunun ağzına oturur (çimin üstünde durmaz);
    // fark ilk 20 m'de yumuşakça kapanır, derinde taban yine çizgidedir.
    kafesY(d) { return yDunya(d) - 32 + Math.round(4 * Math.max(0, 1 - d / 20)); }
    /** Halat örgüsü kamerayla kayar: inerken halat akıyormuş gibi görünür. */
    halatFaz() { return Math.round(yDunya(this.kamera)); }
    /** Bacadan tüten duman: zamana bağlı, art arda yükselen, sağa savrulup büyüyerek sönen pikseller. */
    dumanGorunur() { return this.ofset() + YUZEY > 0; }   // yüzey (gök, duman) ekrandaysa
    /** Maden vagonu, işçilerle aynı ölçekte (28x18 dünya birimi): cevher yığını, perçinli çelik tekne, şasi, iki teker.
     *  (vx, vy) sol üst; teker altı vy + 17'de, rayın üstünde. */
    vagonCiz(x, vx, vy, tohum) {
      const p = (renk, px, py, w = 1, h = 1) => { x.fillStyle = S.renk(renk); x.fillRect(vx + px, vy + py, w, h); };
      for (let i = 3; i <= 24; i++) {                                       // cevher yığını: ortası yüksek, pürüzlü
        const tepe = Math.max(0, 2 - Math.floor(Math.min(i - 3, 24 - i) / 3) + (hash(i, tohum) < .3 ? 1 : 0));
        for (let j = tepe; j < 3; j++) p(j === tepe ? 'komur-3' : hash(i + j, tohum) < .25 ? 'kaya-3' : 'komur-2', i, j);
      }
      p('siyah', 1, 3, 26, 1); p('kaya-3', 1, 4, 26, 1);                    // ağız: dış çizgi ve parlak dudak
      for (let j = 5; j <= 12; j++) {                                       // tekne: aşağı doğru daralır
        const ic = Math.floor((j - 5) / 3), a0 = 2 + ic, a1 = 25 - ic;
        p('kaya-2', a0, j, a1 - a0 + 1, 1); p('siyah', a0 - 1, j); p('siyah', a1 + 1, j); p('kaya-3', a0, j);
        for (const k of [8, 14, 20]) if (k > a0 && k < a1) p('kaya-1', k, j);
        if (hash(j, tohum + 5) < .5) p('demir-1', a0 + 2 + Math.floor(hash(j, tohum) * (a1 - a0 - 4)), j);   // pas lekesi
      }
      for (const k of [8, 14, 20]) { p('gumus-2', k - 1, 6); p('gumus-2', k - 1, 11); }   // perçinler
      p('siyah', 4, 13, 20, 1); p('kaya-1', 3, 14, 22, 1);                  // tekne altı ve şasi
      for (const cx of [7, 20]) {                                           // tekerler
        p('gumus-1', cx - 1, 14, 3, 1); p('gumus-1', cx - 2, 15, 1, 2); p('gumus-1', cx + 2, 15, 1, 2); p('kaya-3', cx - 1, 17, 3, 1);   // çelik jant
        p('kaya-1', cx - 1, 15, 3, 2); p('gumus-2', cx, 15); p('gumus-3', cx - 1, 14);
      }
    }
    /** Kuyu başı iskelesi (ince ızgarada): damarlı ahşap dikmeler, demir kuşaklar ve cıvatalar, üç tonlu payandalar,
     *  tahta ekli kiriş, zincirle asılı fener ve makara. Dünya üretilirken bir kez çizilir; her karede işçi katmanına basılır.
     *  Flamalar burada değil: dalgalandıkları için her karede bayrakCiz ile çizilir. */
    iskeleYap(KX, SAG, DW) {
      const c = document.createElement('canvas'); c.width = DW * R; c.height = YUZEY * R;
      const g = c.getContext('2d'), p = (renk, x, y, w = 1, h = 1) => { g.fillStyle = S.renk(renk); g.fillRect(x, y, w, h); };
      g.imageSmoothingEnabled = false;
      const YB = YUZEY * R;
      // dikmeler: 6 ince piksel; sol kenar parlak, gövde iki ton ahşap, sağ kenar gölge; damar çizgileri, demir kuşak ve cıvata
      for (const x0 of [(KX - 5) * R, (SAG + 2) * R]) {
        p('toprak-3', x0, 20, 1, YB - 20); p('ahsap-2', x0 + 1, 20, 3, YB - 20); p('ahsap-1', x0 + 4, 20, 1, YB - 20); p('toprak-1', x0 + 5, 20, 1, YB - 20);
        for (let y = 22; y < YB - 2; y += 3) if (hash(x0, y) < .35) p('ahsap-1', x0 + 1 + Math.floor(hash(x0 + 1, y) * 3), y, 1, 2 + Math.floor(hash(x0 + 2, y) * 4));   // damar
        for (let y = 30; y < YB - 4; y += 18) { p('gumus-1', x0, y, 6, 2); p('gumus-3', x0, y, 3, 1); p('siyah', x0, y + 2, 6, 1); p('siyah', x0 + 4, y, 1, 1); }       // demir kuşak
      }
      // payandalar: dikmeden içeri ve aşağı inen çapraz kiriş (üst kenar parlak, gövde, alt kenar gölge)
      for (let j = 0; j <= 27; j++) for (const xx of [(KX - 3) * R + j, (SAG + 2) * R + 1 - j]) {
        p('toprak-3', xx, 28 + j); p('ahsap-2', xx, 29 + j, 1, 2); p('toprak-1', xx, 31 + j);
      }
      // kiriş: 10 ince piksel; parlak üst kenar, damarlı gövde, tahta ekleri ve çiviler, gölgeli alt
      const bx = (KX - 9) * R, bw = (KUYU_W + 18) * R;
      p('toprak-3', bx, 14, bw, 1); p('ahsap-2', bx, 15, bw, 5); p('ahsap-1', bx, 20, bw, 2); p('toprak-1', bx, 22, bw, 1); p('siyah', bx, 23, bw, 1);
      for (let xx = bx; xx < bx + bw; xx++) if (hash(xx, 3) < .14) p('ahsap-1', xx, 16 + Math.floor(hash(xx, 4) * 4), 3 + Math.floor(hash(xx, 5) * 5), 1);   // damar
      for (let xx = bx + 22; xx < bx + bw - 4; xx += 22) { p('ahsap-1', xx, 15, 1, 5); p('toprak-3', xx + 1, 15, 1, 5); p('gumus-2', xx - 3, 16); p('gumus-2', xx + 3, 18); }   // ekler, çiviler
      for (const xx of [(KX - 4) * R, (SAG + 3) * R]) { p('gumus-1', xx, 17, 3, 3); p('gumus-3', xx, 17); p('siyah', xx + 1, 20, 2, 1); }   // dikme cıvataları
      // kuyu başı feneri: sol dikmenin dışında, kirişe zincirle asılı (ışığı her karede titreyerek ciz() içinde)
      p('kaya-3', (KX - 8) * R, 24); p('siyah', (KX - 8) * R + 1, 25); p('kaya-3', (KX - 8) * R, 26);
      g.setTransform(R, 0, 0, R, 0, 0); S.dunya(g, S.FENER, KX - 10, 13, 'fener'); g.setTransform(1, 0, 0, 1, 0, 0);
      // makara dikmesi ve makara (halat sağ kenarından iner)
      p('toprak-1', (KX + 20) * R, 8, 4, 8); p('ahsap-2', (KX + 20) * R, 8, 2, 8); p('toprak-3', (KX + 20) * R, 8, 1, 8);
      g.setTransform(R, 0, 0, R, 0, 0); S.dunya(g, S.MAKARA, KX + 17, 0, 'makara');
      return c;
    }
    /** İskelenin iki dikmesi üstünde dalgalanan flama (işçi katmanında, ince ızgarada). (x, y): direğin üstü (dünya birimi).
     *  Rüzgâr ikisinde de sağa eser; dalga bezin ucuna doğru büyür, kareler 130 ms'de bir ilerler (piksel adımlı). */
    bayrakCiz(g, x, y, t, k) {
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
      const X = x * R, Y = y * R, p = (renk, px, py, w = 1, h = 1) => { g.fillStyle = S.renk(renk); g.fillRect(px, py, w, h); };
      p('gumus-3', X, Y, 1, 28); p('gumus-1', X + 1, Y + 1, 1, 27);        // direk: parlak yüz, gölge
      p('altin-3', X, Y - 2, 2, 2); p('altin-1', X + 1, Y - 1);             // tepe topuzu
      const faz = Math.floor(t / 130) * .9 + k * 2.1;
      for (let i = 0; i < 18; i++) {
        const a = i / 3.6 - faz, dalga = Math.round((.2 + i / 9) * Math.sin(a));        // dalga bezin ucuna doğru büyür
        const boy = Math.max(2, Math.round(10 - i * .45)), ust = Y + 2 + dalga + Math.floor((10 - boy) / 2), egim = Math.cos(a);
        p(egim < -.6 ? 'demir-1' : 'demir-2', X + 2 + i, ust, 1, boy);                    // kıvrım: dönen yüz koyu, gelen yüz açık
        p(egim > .5 ? 'demir-3' : 'demir-2', X + 2 + i, ust); p('demir-1', X + 2 + i, ust + boy - 1);
        if (i < 13 && boy > 4) p(egim < -.6 ? 'altin-1' : 'altin-2', X + 2 + i, ust + (boy >> 1) - 1, 1, 2);   // altın şerit ortadan geçer
      }
      g.restore();
    }
    /** Duman ya da tünel işçisi ekrandaysa sahne sık çizilir (akıcı hareket). */
    canliGorunur() {
      if (this.dumanGorunur()) return true;
      const oy = this.ofset();
      if (oy + YUZEY > 0) return true;                                      // yüzey ekranda: flamalar dalgalanır
      if ((this.isciler || []).some(w => w.y + oy > -28 && w.y + oy < this.satir)) return true;
      const [lo, son] = this.piriltiAralik(oy); if (son > lo) return true;      // cevher pırıltısı ekranda
      return this.kamera > 200;                                                // kuyuda su damlaları
    }
    /** El arabacısının döngüsü: boş git -> doldur -> dolu dön -> boşalt. Dönen: {x, ayna, poz, k, dolu}.
     *  Yürürken adım karesi kat edilen yoldan gelir (ADIM_PX'te bir kare): ayaklar yerde kaymaz, hızla uyumlu.
     *  Doldururken ve boşaltırken işçi durur: bacaklar sabit. x tam piksele yuvarlanır. */
    arabaDurum(w, t) {
      const L = Math.abs(w.kuyu - w.son), YURU = L / 18 * 1000, DOLDUR = 2600, BOSALT = 1400, DONGU = 2 * YURU + DOLDUR + BOSALT, ADIM_PX = 5;
      const u = (t + w.faz) % DONGU, ileri = w.sol ? -1 : 1;   // tünel sonuna giden yön (sol tünelde sola)
      const yarim = v => Math.round(v), adim = yol => Math.floor(yol / ADIM_PX) % 4;
      if (u < YURU) { const yol = L * u / YURU; return {x: yarim(w.kuyu + ileri * yol), ayna: w.sol, poz: 'yuru', k: adim(yol), dolu: false}; }
      if (u < YURU + DOLDUR) { const f = (u - YURU) / DOLDUR; return {x: w.son, ayna: w.sol, poz: 'yukle', k: Math.floor((u - YURU) / 420) % 2, dolu: f > .5}; }
      const g = u - YURU - DOLDUR;
      if (g < YURU) { const yol = L * g / YURU; return {x: yarim(w.son - ileri * yol), ayna: !w.sol, poz: 'yuru', k: adim(yol), dolu: true}; }
      return {x: w.kuyu, ayna: !w.sol, poz: 'dur', k: 0, dolu: g - YURU < BOSALT * .5, bosalt: true};
    }
    /** Tünel işçileri ayrı katmanda (dünya çözünürlüğünde) çizilir: 24x23 haritalar, Kazım'la aynı piksel boyu.
     *  Kazma sallar (vuruşta kıvılcım), vagon iter, el arabasıyla taş taşır. Görünen bir şey varsa true. */
    iscileriCiz(ox, oy) {
      const g = this.icx; if (!g) return false;
      g.setTransform(R, 0, 0, R, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, this.sutun, this.satir);
      g.imageSmoothingEnabled = false;
      const t = az.matches ? 0 : performance.now(); let var_ = false;
      if (this.iskele && oy + YUZEY > 0) {                                  // kuyu başı iskelesi ve iki dikmenin üstünde flamalar
        g.drawImage(this.iskele, ox, oy, this.iskele.width / R, YUZEY); var_ = true;
        for (const [k, dx] of [[0, this.KX - 4], [1, this.KX + KUYU_W + 3]]) this.bayrakCiz(g, ox + dx, oy - 7, t, k);
      }
      const nokta = (renk, px, py) => { g.fillStyle = S.renk(renk); g.fillRect(px, py, 1, 1); };
      const kare = (poz, k, renk) => S.tuvalInce(S.isciKare(poz, k, renk), 'isci-' + poz + k + renk);   // ince çizim: yarım boyda basılır
      const bas = (c, px, py) => g.drawImage(c, px, py, c.width / R, c.height / R);
      for (const w of this.isciler || []) {
        const py = w.y + oy; if (py < -28 || py > this.satir) continue;
        var_ = true;
        if (w.poz === 'araba') {
          const d = this.arabaDurum(w, t), px = d.x + ox;
          const c = kare(d.poz, d.k, w.renk), dolu = d.dolu ? 'dolu' : 'bos';
          const b = S.tuvalInce(S.EL_ARABASI[dolu], 'araba-' + dolu);
          g.save(); if (d.ayna) { g.translate(px + 40, py); g.scale(-1, 1); } else g.translate(px, py);
          bas(b, 15, 12); bas(c, 0, 0); g.restore();   // araba önce: eller sapların üstünde
          if (d.bosalt && d.dolu) {   // boşaltırken arabadan taş dökülür
            const sx = d.ayna ? px - 1 : px + 40, yon = d.ayna ? -1 : 1, f = (t >> 6) & 7;
            nokta('komur-2', sx + yon * f, py + 15 + f); nokta('kaya-3', sx + yon * (f + 2), py + 19 + (f >> 1));
          }
          continue;
        }
        const px = w.x + ox, hiz = w.poz === 'kaz' ? 420 : 600, k = Math.floor((t + w.faz) / hiz) % 2;   // it: bacaklar sabit, yalnız itiş nefesi
        const c = kare(w.poz, k, w.renk);
        if (w.ayna) { g.save(); g.translate(px + 24, py); g.scale(-1, 1); bas(c, 0, 0); g.restore(); } else bas(c, px, py);
        if (w.poz === 'kaz' && k === 1) {                                     // vuruşta kıvılcım: kazmanın ucunda, duvarda
          const sx = w.ayna ? px : px + 23, yon = w.ayna ? -1 : 1, z = (t >> 7) & 1;
          nokta('altin-3', sx, py + 10); nokta('altin-3', sx + yon * 2, py + 8 + z * 2); nokta('fener', sx - yon, py + 12 + z);
          nokta('beyaz', sx + yon * 3, py + 11 - z * 2);
        }
      }
      return var_;
    }
    /** Karanlık katmanını basamaklı yapar: ışık düşüşü dört kademeye iner, kademeler arası dünyaya sabit 4x4 düzenli
     *  taramayla (dither) karışır. Yumuşak degrade yerine piksel sanatına uygun ışık; desen kamerayla kaymaz. */
    isikBasamakla(g, sutun, satir, kar, ox, oy) {
      const id = g.getImageData(0, 0, sutun, satir), a = id.data, adim = kar * 255 / 3;
      // Saydamlık yalnız 256 değer alabilir: kesir ve iki komşu basamak önceden tabloya yazılır, piksel döngüsü yalnız
      // karşılaştırır (aynı formül, aynı sonuç; kazı animasyonunda her karede çalıştığı için yavaş telefonda belirgin kazanç).
      const kes = this.isikKes || (this.isikKes = new Float64Array(256)), alt = this.isikAlt || (this.isikAlt = new Uint8Array(256)), ust = this.isikUst || (this.isikUst = new Uint8Array(256));
      for (let d = 0; d < 256; d++) {
        const v = d / adim, k = Math.floor(v);
        kes[d] = (v - k) * 16; alt[d] = Math.min(255, Math.round(k * adim)); ust[d] = Math.min(255, Math.round((k + 1) * adim));
      }
      for (let yy = 0; yy < satir; yy++) {
        const by = ((yy - oy) & 3) * 4;
        for (let xx = 0, o = yy * sutun * 4 + 3; xx < sutun; xx++, o += 4) {
          const d = a[o];
          a[o] = kes[d] > BAYER4[by + ((xx - ox) & 3)] ? ust[d] : alt[d];
        }
      }
      g.putImageData(id, 0, 0);
    }
    /** Ekrandaki pırıltı noktalarının aralığı (y'ye göre sıralı dizide ikili arama). */
    piriltiAralik(oy) {
      const P = this.pirilti || [], ust = -oy, alt = ust + this.satir;
      let lo = 0, hi = P.length; while (lo < hi) { const m = (lo + hi) >> 1; if (P[m][1] < ust) lo = m + 1; else hi = m; }
      let son = lo; while (son < P.length && P[son][1] < alt) son++;
      return [lo, son];
    }
    /** Gümüş, altın ve elmas damarlarında ara sıra beliren yıldız pırıltısı (karanlığın üstünde). Basamaklı: nokta -> artı -> yıldız. */
    piriltiCiz(x, ox, oy) {
      const P = this.pirilti; if (!P || !P.length) return;
      const [lo, son] = this.piriltiAralik(oy), t = az.matches ? 0 : performance.now();
      if (!t) return;
      for (let i = lo; i < son; i++) {
        const [px, py, rk] = P[i], f = (t / 1000 + hash(px, py) * 9) % 3.6; if (f > .6) continue;
        const g = 1 - Math.abs(f - .3) / .3, sx = px + ox, sy = py + oy, h = 1 / R, kol = g > .75 ? 3 : g > .35 ? 2 : 1;   // ince pikselde: kollar 1-3
        x.fillStyle = S.renk(rk);
        x.fillRect(sx - kol * h, sy, (2 * kol + 1) * h, h); x.fillRect(sx, sy - kol * h, h, (2 * kol + 1) * h);
        if (g > .75) { x.fillRect(sx - h, sy - h, h, h); x.fillRect(sx + h, sy + h, h, h); x.fillRect(sx + h, sy - h, h, h); x.fillRect(sx - h, sy + h, h, h); }
        x.fillStyle = S.renk('beyaz'); x.fillRect(sx, sy, h, h);
      }
    }
    /** Kuyu kirişlerinden ara sıra düşen su damlası (karanlıktan önce çizilir: yalnız ışığın değdiği yerde görünür). */
    damlaCiz(x, ox, oy) {
      if (az.matches) return;
      const t = performance.now(), ust = -oy - 60, alt = -oy + this.satir;
      x.fillStyle = S.renk('elmas-3');
      for (let m = 250; m < MAX_DERINLIK; m += 250) {
        const by = yDunya(m) + 3; if (by < ust || by > alt) continue;
        for (let k = 0; k < 2; k++) {
          const P = 2200 + hash(m, k + 120) * 2400, u = (t + hash(m, k + 121) * P) % P; if (u > 900) continue;
          const dx = this.KX + 5 + Math.floor(hash(m, k + 122) * (KUYU_W - 10)), dy = by + .5 + (u < 300 ? 0 : Math.round(.00012 * (u - 300) ** 2) / R);
          const h = 1 / R; x.fillRect(dx + ox, dy + oy, h, u < 300 ? (u > 150 ? 2 * h : h) : 3 * h);   // önce kirişin altında birikir (ince damla şişer), sonra düşer
        }
      }
    }
    /** Yüzeyde kıpırdayan ışıklar: kuyu başı fenerinin titreyen halesi ve çimlerin üstünde yanıp sönen ateş böcekleri.
     *  Hepsi dünya pikseliyle; hale düzenli taramayla (dither) seyrelir, yumuşak geçiş yok. */
    yuzeyCanliCiz(x, ox, oy) {
      if (oy + YUZEY <= 0 || oy > this.satir) return;
      const t = az.matches ? 0 : performance.now(), B = BAYER4;
      x.save(); x.setTransform(1, 0, 0, 1, 0, 0);
      const fx = (ox + this.KX - 8) * R + 1, fy = (oy + 17) * R, titre = .07 * Math.sin(t / 95) + .05 * Math.sin(t / 37);
      x.globalCompositeOperation = 'lighter'; x.fillStyle = S.renk('altin-1');
      for (let dy = -19; dy <= 19; dy++) for (let dx = -19; dx <= 19; dx++) {   // fener halesi: merkezde sık, kenara doğru seyrek tarama
        const d = Math.hypot(dx, dy * 1.15) / 19, yog = (.95 + titre) * Math.pow(1 - d, 1.7);
        if (d < 1 && yog * 16 > B[((fy + dy) & 3) * 4 + ((fx + dx) & 3)]) x.fillRect(fx + dx, fy + dy, 1, 1);
      }
      x.globalCompositeOperation = 'source-over';
      const K = this.KX, S2 = K + KUYU_W, DW = this.DW;
      for (let i = 0; i < 9; i++) {                                     // ateş böcekleri: kuyudan uzakta, çimin üstünde süzülür
        const sol = i % 2 === 0, alan = sol ? [4, Math.max(8, K - 16)] : [S2 + 16, Math.max(S2 + 20, DW - 4)];
        const bx = alan[0] + hash(i, 101) * (alan[1] - alan[0]), by = YUZEY - 4 - hash(i, 102) * 10;
        const px = Math.round((bx + 6 * Math.sin(t / (1700 + i * 210) + i) + ox) * R), py = Math.round((by + 3 * Math.sin(t / (1100 + i * 170) + i * 2) + oy) * R);
        const parla = Math.sin(t / (620 + i * 90) + i * 1.7);
        if (parla < .2) continue;
        if (parla > .75) { x.globalAlpha = .4; x.fillStyle = S.renk('altin-2'); x.fillRect(px - 1, py, 3, 1); x.fillRect(px, py - 1, 1, 3); x.globalAlpha = 1; }
        x.fillStyle = S.renk(parla > .75 ? 'fener' : 'altin-3'); x.fillRect(px, py, 1, 1);
      }
      x.restore();
    }
    dumanCiz(x, ox, oy) {
      if (!this.baca) return;
      const bx = (this.baca.x + ox) * R, by = (this.baca.y + oy) * R; if (by < -8 || by > (this.satir + 30) * R) return;
      const t = az.matches ? 1400 : performance.now(), N = 14, P = 4600;
      x.save(); x.setTransform(1, 0, 0, 1, 0, 0);
      for (let i = 0; i < N; i++) {                                       // yuvarlak duman topakları: yükseldikçe büyür, sağa savrulur, söner
        const a = ((t / P) + i / N) % 1, r = 1 + a * 4.2;
        const cx = bx + 2 + a * 18 + Math.sin(a * 6.283 * 1.3 + i * 1.7) * 2.8, cy = by - 2 - a * 52;
        x.globalAlpha = Math.min(1, (1 - a) * 1.4) * .85;
        for (let dy = -Math.ceil(r); dy <= Math.ceil(r); dy++) for (let dx = -Math.ceil(r); dx <= Math.ceil(r); dx++) {
          const d = Math.hypot(dx, dy); if (d > r) continue;
          x.fillStyle = S.renk(dy < -r * .3 && dx < r * .3 ? 'kaya-3' : 'kaya-2'); x.fillRect(Math.round(cx) + dx, Math.round(cy) + dy, 1, 1);
        }
      }
      x.restore();
    }
    /** Gök katmanı (ekran genişliğinde, alt kenarı ufuk çizgisi), ince ızgarada: düzenli taramalı renk geçişi,
     *  Samanyolu tozu, tek ince piksellik yıldızlar, hilal (alacakaranlık çizgisi, kraterler, iki halkalı hale),
     *  üç sıra dağ (uzak soluk sıra, ay ışığı vuran sırtlar, tepeler) ve kademeli çam siluetleri.
     *  Kıpırdayan şeyler (yıldız parıltısı, kayan yıldız, bulut) gokCiz'de her karede eklenir. */
    gokYap() {
      if (!this.sutun) return;
      const G = this.sutun, GH = this.satir + YUZEY, gece = true, Gf = G * R, Hf = GH * R;
      const c = this.gok && this.gok.width === Gf && this.gok.height === Hf ? this.gok : document.createElement('canvas');
      c.width = Gf; c.height = Hf;
      const x = c.getContext('2d'), RGBo = {}, RGB = t => RGBo[t] || (RGBo[t] = rgb(S.renk(t)));
      const img = x.createImageData(Gf, Hf), v = img.data;
      const p = (i, y, t) => { if (i < 0 || y < 0 || i >= Gf || y >= Hf) return; const c3 = RGB(t), o = (y * Gf + i) * 4; v[o] = c3[0]; v[o + 1] = c3[1]; v[o + 2] = c3[2]; v[o + 3] = 255; };
      const bayer = (i, y) => BAYER4[(y & 3) * 4 + (i & 3)] / 16;
      // dikey renk geçişi: dört bant, aralar ince pikselde 4x4 taramayla karışır
      const bantlar = ['siyah', 'kaya-1', 'gok', 'elmas-1'];
      for (let y = 0; y < Hf; y++) {
        const k = Math.pow(y / Hf, 1.6) * (bantlar.length - 1), i0 = Math.min(bantlar.length - 2, Math.floor(k)), f = k - i0;
        for (let i = 0; i < Gf; i++) p(i, y, f > bayer(i, y) ? bantlar[i0 + 1] : bantlar[i0]);
      }
      const yildizlar = [], rnd = rastgele(G * 7919 + GH), ufukY = Hf - YUZEY * R;   // gök cisimleri ufka göre konur
      for (let i = 0; i < G * 9; i++) {                                    // Samanyolu: ufka doğru inen geniş, seyrek toz kuşağı
        const px = Math.floor(rnd() * Gf), py = Math.floor(ufukY - 190 + (px / Gf) * 140 + (rnd() + rnd() + rnd() - 1.5) * 30);
        if (py > 0 && py < ufukY - 8) p(px, py, rnd() < .5 ? 'mor-1' : 'elmas-1');
      }
      for (let i = 0; i < G * GH / 70; i++) {                              // yıldızlar: çoğu tek ince piksel, azı artı biçimli
        const px = Math.floor(rnd() * Gf), py = Math.floor(rnd() * (ufukY - 16)), h = rnd(), boy = rnd(), f = rnd(), sonuk = rnd() < .5;
        const renk = h < .08 ? 'altin-3' : h < .14 ? 'elmas-3' : h < .18 ? 'mor-3' : 'beyaz';
        if (boy < .04) { for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) p(px + a, py + b, sonuk ? 'kaya-3' : renk); p(px, py, 'beyaz'); yildizlar.push({x: px, y: py, b: 1, f}); }
        else if (boy < .12) { p(px, py, renk); p(px + 1, py, renk); p(px, py + 1, renk); p(px + 1, py + 1, sonuk ? 'kaya-3' : renk); if (f < .4) yildizlar.push({x: px, y: py, b: 0, f}); }
        else { p(px, py, sonuk ? 'kaya-3' : renk); if (f < .25) yildizlar.push({x: px, y: py, b: 0, f}); }
      }
      // ay: hale (iki halka, dışa doğru seyrelen tarama), hilal, alacakaranlık çizgisi, denizler ve kraterler
      const ax = Math.round(Gf * .87), ay = Hf - 120, AR = 12.5;
      for (let dy = -27; dy <= 27; dy++) for (let dx = -27; dx <= 27; dx++) {
        const d = Math.hypot(dx, dy); if (d <= AR + .5 || d > 27) continue;
        const yog = d <= 18 ? .5 : d <= 22 ? .28 : .1;
        if (bayer(ax + dx, ay + dy) < yog) p(ax + dx, ay + dy, d <= 18 ? 'elmas-1' : 'gok');
      }
      const krater = [[-7, -2, 2.2], [-4, 6, 1.6], [-6, -8, 1.4], [-9, 3, 1.2], [-2, -5, 1]];
      for (let dy = -13; dy <= 13; dy++) for (let dx = -13; dx <= 13; dx++) {
        const d = Math.hypot(dx + .5, dy + .5); if (d > AR) continue;
        const g2 = Math.hypot(dx + .5 - 6, dy + .5 + 2);
        if (g2 <= 11) continue;                                            // hilalin gölgede kalan kısmı
        let t = 'beyaz';
        if (g2 <= 13.2) t = bayer(ax + dx, ay + dy) < (13.2 - g2) / 2.2 ? 'kum' : 'beyaz';   // alacakaranlık çizgisi taramayla
        if (d > AR - 1.2 && dx > 0) t = 'kum';                             // sağ alt kenar hafif gölge
        if (puruz(dx + 40, dy + 40, 4) > .68) t = 'kum';                    // ay denizleri
        for (const [kx, ky, kr] of krater) { const e = Math.hypot(dx - kx, dy - ky); if (e <= kr) t = e > kr - 1 && dy - ky < 0 ? 'kaya-3' : 'kum'; }
        p(ax + dx, ay + dy, t);
      }
      // uzak dağlar ve yakın tepeler ufukta (dünyadaki çim şeridinin arkasında kalır), profil ince pikselde
      const ufuk = Hf - 4 * R, u = i => i / R;
      const uzakH = i => Math.round(R * (22 + 11 * puruz(u(i), 4, 31) + 4 * puruz(u(i), 5, 11)) + 1.5 * puruz(u(i), 6, 2.2));
      const dagH = i => Math.round(R * (14 + 9 * puruz(u(i), 7, 23) + 5 * puruz(u(i), 8, 9)) + 2 * puruz(u(i), 9, 1.7));
      const tepeH = i => Math.round(R * (5 + 5 * puruz(u(i), 9, 17)) + puruz(u(i), 10, 2));
      for (let i = 0; i < Gf; i++) {
        const uz = uzakH(i);
        for (let y = ufuk - uz; y < ufuk; y++) p(i, y, 'gok');
        if (uz > uzakH(i + 1) || hash(i, 44) < .18) p(i, ufuk - uz, 'elmas-1');   // sırtta ay ışığı
        const dag = dagH(i), sag = dagH(i + 1);
        for (let y = ufuk - dag; y < ufuk; y++) p(i, y, 'kaya-1');
        if (dag >= sag) {                                                  // aya (sağa) bakan yamaçlar: sırt çizgisi + seyrelen tarama
          p(i, ufuk - dag, 'kaya-2'); if (dag > sag + 1) p(i, ufuk - dag + 1, 'kaya-2');
          for (let j = 2; j < 12; j++) if (bayer(i, ufuk - dag + j) < .55 - j * .05) p(i, ufuk - dag + j, 'kaya-2');
        } else if (hash(i, 46) < .3) p(i, ufuk - dag, 'kaya-2');
        for (let j = 4; j < dag - 2; j += 5) if (hash(i, j + 200) < .04) for (let k = 0; k < 3; k++) p(i, ufuk - dag + j + k, 'kaya-2');   // yamaçta kar/taş izleri
        const tepe = tepeH(i);
        for (let y = ufuk - tepe; y < Hf; y++) p(i, y, 'komur-2');
        if (tepeH(i + 1) < tepe || hash(i, 47) < .2) p(i, ufuk - tepe, 'kaya-1');
        if (hash(i, 33) < .012) { p(i, ufuk - tepe + 4, 'fener'); p(i + 1, ufuk - tepe + 4, 'altin-2'); }   // uzak köy ışıkları
      }
      // tepelerde çam ormanı: kademeli dallar, ince gövde; aya bakan sağ uçlar hafif aydınlık
      const cam = (cx, taban, boy) => {
        const kat = Math.max(3, Math.round(boy / 5)), kh = Math.ceil((boy - 1) / kat);
        for (let j = 0; j < boy; j++) {                                    // j: tepeden aşağı; her kademe dardan başlayıp genişler
          const k0 = Math.floor(Math.max(0, j - 1) / kh), r = (Math.max(0, j - 1) % kh + 1) / kh;
          const yar = j === 0 ? 0 : Math.round((k0 + 1) / kat * boy * .3 * (.35 + .65 * r));
          for (let k = -yar; k <= yar; k++) p(cx + k, taban - boy + 1 + j, k === yar && j > 1 && hash(cx + k, j) < .75 ? 'kaya-1' : 'komur-1');
        }
        p(cx, taban + 1, 'komur-1'); p(cx, taban + 2, 'komur-1');
      };
      for (let i = 6; i < Gf - 6; i++) {
        if (puruz(u(i), 12, 26) < .5 || hash(i, 41) > .3) continue;
        const boy = 10 + Math.floor(hash(i, 42) * 9);
        cam(i, ufuk - tepeH(i) + 1, boy);
        i += Math.round(boy * .55) + 2 + Math.floor(hash(i, 45) * 8);      // ağaçlar birbirine yapışmasın, aralık düzensiz
      }
      x.putImageData(img, 0, 0);
      this.gok = c; this.yildizlar = yildizlar; this.gece = gece;
    }
    gokCiz(x, oy) {
      if (!this.gok) return;
      const G = this.gok.width / R, GH = this.gok.height / R, ust = oy + YUZEY - GH; if (oy + YUZEY <= 0) return;
      x.drawImage(this.gok, 0, ust, G, GH);
      const t = az.matches ? 0 : performance.now(), Gf = G * R, Hf = GH * R, uf = ust * R;
      x.save(); x.setTransform(1, 0, 0, 1, 0, 0);                           // kıpırdayanlar da ince pikselde
      const p = (renk, px, py, w = 1, h = 1) => { x.fillStyle = S.renk(renk); x.fillRect(px, py, w, h); };
      if (!az.matches) {
        for (const s of this.yildizlar) {                                   // parıldama
          const v = Math.sin(t / (500 + s.f * 900) + s.f * 40), sy = uf + s.y;
          if (v > .55) { p(s.b ? 'fener' : 'beyaz', s.x, sy); if (s.b && v > .85) { p('fener', s.x - 3, sy, 7, 1); p('fener', s.x, sy - 3, 1, 7); p('beyaz', s.x, sy); } }
          else if (v < -.7 && !s.b) p('kaya-1', s.x, sy);
        }
        const dongu = 9000, k = (t % dongu) / 900;                         // kayan yıldız: 9 sn'de bir, ~0,9 sn
        if (k < 1) {
          const n = Math.floor(t / dongu), sx = Math.round(hash(n, 61) * Gf * .7), sy = Hf - 144 + Math.round(hash(n * 31 + 7, 62) * 40);
          for (let j = 0; j < 18; j++) {
            x.globalAlpha = (1 - j / 18) * (1 - k * .6);
            p(j ? 'elmas-3' : 'beyaz', Math.round(sx + k * 80 - j * 2), Math.round(uf + sy + k * 32 - j * .8));
          }
          x.globalAlpha = 1;
        }
      }
      for (let i = 0; i < 3; i++) {                                       // gece bulutları: yavaşça kayar, ayın önünden geçer
        const w = (26 + Math.floor(hash(i, 91) * 22)) * R, by = uf + Hf - (46 + Math.round(hash(i * 7 + 3, 92) * 40)) * R;
        const bx = Math.round(((hash(i, 93) * (G + 60) + t / (900 + i * 260)) % (G + 60)) - 50) * R;
        for (let k = 0; k < w; k++) {                                     // kabarık üst: yumuşak tümsekler, uçlara doğru incelir
          const uc = Math.min(k, w - 1 - k), kabar = Math.min(uc >> 1, Math.round(3.2 + 3.2 * Math.sin(k * .225 + i * 2) + 2 * Math.sin(k * .085 + i) + .8 * Math.sin(k * .7 + i)));
          if (kabar < 0) continue;
          const tepe = by + 6 - kabar;
          p('elmas-1', bx + k, tepe); if (hash(k, i + 95) < .5) p('elmas-1', bx + k, tepe + 1);   // ay ışığı değen üst kenar
          p('gok', bx + k, tepe + 1 + (hash(k, i + 95) < .5 ? 1 : 0), 1, by + 6 - tepe);
          for (let j = 0; j < 3; j++) if (uc > 4 && BAYER4[((by + 7 + j) & 3) * 4 + ((bx + k) & 3)] < 9 - j * 4) p('gok', bx + k, by + 7 + j);   // alt kenar sise karışır
        }
      }
      x.restore();
    }
    /** Dar ekranda dünya ekrandan geniştir: kuyu ortada kalsın diye yatay kaydırma. */
    ox() { return Math.min(0, Math.floor((this.sutun - this.DW) / 2)); }
    /** Sahne üstü HTML katmanı: sağda derinlik cetveli, solda katman notları, inişte kademe çizgileri.
        Dünya koordinatında bir kez kurulur; her karede yalnız dikey kaydırılır (ucuz). */
    cetvelKur() {
      const c = this.cetvel; if (!c || !this.olcek || this.KX === undefined) return;
      this.cetvelOlcek = this.olcek;
      const o = this.olcek, px = m => Math.round(yDunya(m) * R * this.cihaz) / this.dpr + 'px';
      let h = '';
      for (let m = 100; m <= MAX_DERINLIK; m += 100) {
        h += '<i class="c-tik' + (m % 500 ? '' : ' uzun') + '" style="top:' + px(m) + '"></i>';
        if (m % 500 === 0) h += '<span class="c-etiket" style="top:' + px(m) + '">' + sayi(m) + ' m</span>';
      }
      const gen = Math.max(70, (this.KX + this.ox()) * o - 24);
      for (const [m, metin, baslik] of NOTLAR) h += '<span class="c-not' + (baslik ? ' baslik' : '') + '" style="top:' + px(m) + ';max-width:' + gen + 'px">' + G.escape(metin) + '</span>';
      c.innerHTML = h + '<div class="kademe"></div>';
      this.kademeEl = c.querySelector('.kademe'); this.kademeYaz();
    }
    /** İniş başlarken: her katmanın bu sorudan kazandıracağı derinliği kesikli çizgiyle gösterir. */
    kademeAc(bas, hedef) { this.kademe = {bas, hedef}; this.kademeYaz(); }
    kademeKapat() { this.kademe = null; this.kademeYaz(); }
    kademeYaz() {
      const k = this.kademeEl; if (!k) return;
      if (!this.kademe) { k.replaceChildren(); return; }
      const o = this.olcek;
      k.style.setProperty('--etiket-sol', ((this.KX + KUYU_W + this.ox()) * o + 10) + 'px');
      const kademeler = [...Object.keys(PUAN).map(t => [t, PUAN[t], KAT[t].toLocaleUpperCase('tr-TR')]), ['zibilyon', CEVHER_PUAN, 'ZİBİLYONDA BİR']];
      k.innerHTML = kademeler.map(([t, p, ad]) => {
        const m = this.kademe.bas + p * 10;
        return '<div class="k-cizgi k-' + t + (t === this.kademe.hedef ? ' hedef' : '') + (this.kamera >= m - .5 ? ' gecti" data-calindi="1' : '') + '" data-m="' + m + '" style="top:' + Math.round(yDunya(m) * R * this.cihaz) / this.dpr + 'px"><span><b>' + ad + ' · </b>+' + sayi(p * 10) + ' m</span></div>';
      }).join('');
    }
    /** Arayüz katmanları arasında kalan boşluk (tuval satırı cinsinden). */
    bosluk(giris = this.giris) {
      const ust = giris ? document.querySelector('.acilis-ust') : null, alt = document.querySelector(giris ? '.acilis-alt' : '#oyun');
      const tam = !giris && alt && alt.classList.contains('tam');
      const a = ust ? ust.getBoundingClientRect().bottom : 0, b = !tam && alt && alt.getClientRects().length ? alt.getBoundingClientRect().top : innerHeight;
      const vv = parseFloat(document.documentElement.style.getPropertyValue('--vv-y')) || 0;   // klavye kayması (iOS); satır içi stilden okunur, stil hesaplatmaz
      return [a / this.olcek, Math.max(a, b - vv) / this.olcek];
    }
    ofset() {
      // Giriş: zemin, başlık ile alttaki başlat bölümü arasındaki boşluğun alt kısmında (kule ve ev görünür, altı kaya).
      // Oyun: kafes, üst kenarla oyun paneli arasında ortalanır. "Başla"da gecis 0 -> 1: kamera yumuşakça iner.
      const [ust, alt] = this.bosluk(false), dunyaKafes = this.kafesY(this.kamera);
      const oyunOy = Math.round((ust + alt) / 2 - 16 - dunyaKafes);
      if (this.giris) {
        const [a, b] = this.bosluk(true), zemin = Math.min(b - 2, Math.max(a + 56, Math.round(a + (b - a) * .82)));
        const girisOy = Math.min(this.satir - 3, zemin) - YUZEY;
        return Math.round(girisOy + (oyunOy - girisOy) * this.gecis);
      }
      return oyunOy;
    }
    ciz() {
      if (!this.dunya || !this.sutun) return;
      const x = this.x, sutun = this.sutun, satir = this.satir; x.setTransform(R, 0, 0, R, 0, 0); x.imageSmoothingEnabled = false;
      const ox = this.ox(), oy = this.ofset() + (this.sars || 0);
      if (this.arka && satir - oy > this.dunya.height / R - 8) { this.tamamla(); return; }   // arkadaki üretim bitmeden derine inildi: hemen bitir (sonunda ciz çağrılır)
      this.gokCiz(x, oy);
      const y0 = Math.max(0, -oy), hy = Math.max(0, Math.min(this.dunya.height / R - y0, satir - Math.max(0, oy)));
      if (hy) kesitCiz(x, this.dunya, y0 * R, hy * R, ox, Math.max(0, oy), this.DW, hy);
      if (hy && this.hiz > 2) {           // hareket bulanıklığı: dünya hızla yukarı akarken arkasında silik izler
        const adim = Math.max(1, Math.min(6, Math.round(this.hiz * .7))), n = this.hiz > 3.5 ? 3 : 2;
        x.save(); for (let i = 1; i <= n; i++) { x.globalAlpha = .2 / i; kesitCiz(x, this.dunya, y0 * R, hy * R, ox, Math.max(0, oy) + adim * i, this.DW, hy); } x.restore();
      }
      const alt = Math.max(0, oy) + hy; if (alt < satir) { x.fillStyle = S.renk('magma-1'); x.fillRect(0, alt, sutun, satir - alt); }
      this.dumanCiz(x, ox, oy);
      this.yuzeyCanliCiz(x, ox, oy);
      const isciVar = this.iscileriCiz(ox, oy);
      // hızlı inişte kafes kılavuz raylarında hafifçe titrer
      const titre = this.hiz > 1.6 && Math.random() < Math.min(.6, this.hiz * .15) ? (Math.random() < .5 ? -1 : 1) : 0;
      const kx = ox + this.KX + 14 + titre, ky = this.kafesY(this.kamera) + oy, makara = Math.max(0, oy + 6);
      const halatBoy = Math.max(0, ky + 1 - makara);                                                    // örgülü çelik halat
      // halat titreşimi: hızlanınca ortası yana salınır (uçlar sabit)
      const salin = this.hiz > .6 ? Math.min(2, this.hiz * .5) * Math.sin(performance.now() / 70) : 0;
      const hx = y => kx + 11 + Math.round(salin * Math.sin(Math.PI * Math.min(1, Math.max(0, (y - makara) / Math.max(1, halatBoy)))) - titre * (y - makara) / Math.max(1, halatBoy));
      // ince pikselde üç telli halat: koyu kenarlar, orta tel; parlak örgü noktası satır satır kayar (inerken akar)
      x.save(); x.setTransform(1, 0, 0, 1, 0, 0);
      const faz = this.halatFaz() * R, k1 = S.renk('kaya-1'), k2 = S.renk('kaya-2'), k3 = S.renk('kaya-3');
      for (let y = makara * R; y < (makara + halatBoy) * R; y++) {
        const X = hx(y / R) * R + 1, o = ((y + faz) >> 1) % 3;
        x.fillStyle = k1; x.fillRect(X, y, 3, 1); x.fillStyle = k2; x.fillRect(X + 1, y, 1, 1); x.fillStyle = k3; x.fillRect(X + o, y, 1, 1);
      }
      x.restore();
      // Kafes ve Kazım ayrı katmanda (kazim.js), dünyayla aynı piksel boyunda: tuvalin üstünde, kafesle aynı koordinatta
      if (this.kz) { this.kz.yerlestir(kx * this.olcek, ky * this.olcek, this.olcek); this.kz.ciz(this.durum, this.kare); }
      if (this.cevher) {
        const c = this.cevher; x.drawImage(S.cevher(c.tur, 32), kx + 2, ky - 14 - c.yuk, 16, 16);   // 32'lik cevher ince ızgarada
        if (this.kare % 2) { x.fillStyle = S.renk('fener'); for (const [a, b] of [[kx + 1, ky - 16 - c.yuk], [kx + 19, ky - 6 - c.yuk]]) { x.fillRect(a - .5, b, 1.5, .5); x.fillRect(a, b - .5, .5, 1.5); } }
      }
      const ip = v => Math.round(v * R) / R, h = 1 / R;                   // ince piksele yuvarlama ve bir ince piksel
      for (const p of this.parcalar) { x.fillStyle = S.renk(p.t); x.fillRect(ip(p.x + ox), ip(p.y + oy), 2 * h, h); x.fillRect(ip(p.x + ox), ip(p.y + oy) + h, h, h); }
      this.damlaCiz(x, ox, oy);
      if (this.efekt) for (const p of this.efekt) if (p.tur === 'toz') {   // geçen toz: hızla orantılı dikey çizgi
        x.fillStyle = S.renk(p.renk); x.fillRect(ip(p.x + ox), ip(p.y + oy), h, Math.max(h, Math.min(6, Math.round(this.hiz * 3) * h)));
      }

      // ── Kafa lambası: derinlikle karanlaşan ortam; lamba çevresinde düşüşlü ışık, kazı yönünde koni.
      //    Karanlık ayrı bir katmanda üretilir: destination-out ana tuvali delerdi.
      if (this.karTaban === undefined) this.karTaban = Number(getComputedStyle(document.documentElement).getPropertyValue('--karanlik')) || .55;   // sabit token: bir kez okunur
      const kar = Math.min(.86, this.karTaban * Math.min(1.7, this.kamera / 2300));
      const lx = kx + 11, ly = ky + 9, RL = 30, UZ = 74;
      if (kar > .02) {
        const kt = this.karanlik || (this.karanlik = document.createElement('canvas'));
        // Karanlık yalnız kameraya, lambanın yerine ve derinliğe bağlı: bekleme anında bunlar değişmez, katman yeniden
        // hesaplanmaz (tam ekran piksel döngüsü yavaş telefonda her karede pahalıydı). Sonuç her durumda aynıdır.
        const anahtar = [sutun, satir, kar, ox, oy, lx, ly].join();
        if (kt.width !== sutun * R || kt.height !== satir * R) { kt.width = sutun * R; kt.height = satir * R; this.karanlikAnahtar = null; }
        if (this.karanlikAnahtar !== anahtar) {
        this.karanlikAnahtar = anahtar;
        const g = kt.getContext('2d', {willReadFrequently: true});
        g.setTransform(R, 0, 0, R, 0, 0); g.globalCompositeOperation = 'source-over';
        g.clearRect(0, 0, sutun, satir);
        g.fillStyle = `rgba(0,0,0,${kar})`; g.fillRect(0, 0, sutun, satir);
        g.globalCompositeOperation = 'destination-out';
        const daire = g.createRadialGradient(lx, ly, 1, lx, ly, RL);
        daire.addColorStop(0, 'rgba(0,0,0,1)'); daire.addColorStop(.55, 'rgba(0,0,0,.85)'); daire.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = daire; g.beginPath(); g.arc(lx, ly, RL, 0, 6.283); g.fill();
        const koni = g.createLinearGradient(lx, 0, lx + UZ, 0);
        koni.addColorStop(0, 'rgba(0,0,0,.85)'); koni.addColorStop(.5, 'rgba(0,0,0,.5)'); koni.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = koni; g.beginPath(); g.moveTo(lx, ly - 3); g.lineTo(lx + UZ, ly - UZ / 3.2); g.lineTo(lx + UZ, ly + UZ / 3.2); g.lineTo(lx, ly + 3); g.closePath(); g.fill();
        for (const L of this.isiklar) {                                  // duvar ve galeri fenerleri
          const sx = L.x + ox, sy = L.y + oy; if (sy < -L.r || sy > satir + L.r) continue;
          const gr = g.createRadialGradient(sx, sy, 1, sx, sy, L.r);
          gr.addColorStop(0, 'rgba(0,0,0,.95)'); gr.addColorStop(.5, 'rgba(0,0,0,.6)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = gr; g.beginPath(); g.arc(sx, sy, L.r, 0, 6.283); g.fill();
        }
        this.isikBasamakla(g, sutun * R, satir * R, kar, ox * R, oy * R);
        }
        x.drawImage(kt, 0, 0, sutun, satir);
        if (isciVar) {   // işçi katmanı da aynı karanlıkla örtülür (yalnız işçi piksellerinde)
          const g = this.icx; g.save(); g.globalCompositeOperation = 'source-atop'; g.imageSmoothingEnabled = false;
          g.drawImage(kt, 0, 0, sutun, satir); g.restore();
        }
        // hüzmenin içindeki sıcak toz: konide yavaşça süzülen, ışığa girince parlayan tek tek pikseller
        const t = az.matches ? 0 : performance.now();
        x.save(); x.fillStyle = S.renk('fener');
        for (let i = 0; i < 12; i++) {
          const u = ((t / (5200 + i * 330) + hash(i, 111)) % 1), uz = 10 + u * (UZ - 14), yay = uz / 3.4;
          const px = ip(lx + uz), py = ip(ly + (hash(i, 112) * 2 - 1) * yay + 2 * Math.sin(t / 900 + i));
          x.globalAlpha = (.55 - u * .45) * Math.max(.5, kar); x.fillRect(px, py, h, h);
        }
        x.restore();
      }
      // ── Işıldayan damarlar ve magma karanlığın üstünden sızar ──
      if (hy && kar > .05 && this.parilti) {
        x.save(); x.globalCompositeOperation = 'lighter'; x.globalAlpha = .38 + .14 * (this.kare % 2);
        kesitCiz(x, this.parilti, y0 * R, hy * R, ox, Math.max(0, oy), this.DW, hy);
        x.restore();
      }
      if (hy && kar > .05) this.piriltiCiz(x, ox, oy);
      // ── Ray kıvılcımları: karanlığın üstünde, parlak ──
      if (this.efekt && this.efekt.length) {
        x.save(); x.globalCompositeOperation = 'lighter';
        for (const p of this.efekt) if (p.tur === 'kivilcim') {
          x.globalAlpha = Math.min(1, p.omur / 8); x.fillStyle = S.renk(p.renk);
          const px = ip(p.x + ox), py = ip(p.y + oy); x.fillRect(px, py, h, h);
          if (p.omur > 10) { x.globalAlpha *= .5; x.fillRect(px - Math.sign(p.vx) * h, py + h, h, h); x.fillRect(px - Math.sign(p.vx) * 2 * h, py + 2 * h, h, h); }   // kısa kuyruk
        }
        x.restore();
      }
      // ── Hız çizgileri: derin inişte duvarlar yukarı akar ──
      if (this.hiz > 1) {
        const n = Math.min(14, Math.round(this.hiz * 3)), L = Math.min(52, Math.round(this.hiz * 10));
        x.save(); x.globalAlpha = Math.min(.3, .08 * this.hiz); x.fillStyle = S.renk('beyaz');
        for (let i = 0; i < n; i++) {   // çizgiler ağırlıkla kuyunun dışında akar, kafesin üstünü kapatmaz
          const sol = Math.random() < .5, kenar = ox + this.KX + (sol ? -2 : KUYU_W + 2);
          const px = sol ? kenar - Math.floor(Math.random() * Math.max(1, kenar)) : kenar + Math.floor(Math.random() * Math.max(1, sutun - kenar));
          x.fillRect(px + (Math.random() < .5 ? h : 0), Math.floor(Math.random() * satir), h, L);
        }
        x.restore();
      }
      // Üst köşe göstergeleri kamerayı izler: inerken derinlik ve skor (derinlik / 10) birlikte sayar
      if (this.hudD) {
        const d = Math.max(0, Math.round(Math.min(this.kamera, this.hudTavan ?? Infinity) / 10) * 10);
        if (d !== this.hudSon) { this.hudSon = d; this.hudD.textContent = sayi(d) + ' m'; this.hudS.textContent = sayi(d / 10); }
      }
      if (this.cetvel) {
        this.cetvel.style.transform = 'translate3d(0,' + (oy * this.olcek) + 'px,0)';
        // Seviye çizgileri: kamera geçince işaretlenir; ilk geçişte seviyenin sesi çalar (kömür-ses-demir-ses-…)
        if (this.kademe && this.kademeEl) [...this.kademeEl.children].forEach((e, i) => {
          const g = this.kamera >= Number(e.dataset.m) - .5;
          if (g && !e.classList.contains('gecti')) { e.classList.add('gecti'); if (!e.dataset.calindi) { e.dataset.calindi = '1'; Ses.seviye(i); } } else if (!g) e.classList.remove('gecti');   // varıştaki sekme yeniden çaldırmaz
        });
      }
    }
    /** Girişten oyuna: logo ve panel kaybolurken sahne kayar, Kazım sevinir. */
    async oyunaGec() {
      if (az.matches) { this.giris = false; this.ciz(); return; }
      this.anim = true; this.durum = 'sevinc'; const t0 = performance.now(), sure = 1100;
      await new Promise(son => { const adim = t => { const k = Math.min(1, (t - t0) / sure); this.gecis = k * k * (3 - 2 * k); this.kare = Math.floor(k * 6); this.ciz(); k < 1 ? requestAnimationFrame(adim) : son(); }; requestAnimationFrame(adim); });
      this.giris = false; this.gecis = 0; this.anim = false; this.durum = 'bekle'; this.ciz();
    }
    /**
     * Kafes inişi: fren açılınca kısa sarsıntı -> sabit ivmeyle hızlanma (yerçekimi gibi) -> raylarda kıvılcımlı frenleme
     * -> halatın esnemesiyle küçük bir sekme. Yol uzun, kafes hızlı: Kömür ~2,1 sn, Elmas ~4 sn, zümrüt ~4,4 sn.
     */
    async in(hedef, sinir = 5000) {
      if (az.matches) { this.kamera = hedef; this.ciz(); return; }
      const bas = this.kamera, D = hedef - bas, T = Math.min(sinir, 1800 + Math.abs(D) * 2.6), Ta = T * .76, Tb = T - Ta;
      const a = 2 * D / (Ta * T), vMax = a * Ta;                       // m/ms² ve tepe hızı
      const konum = t => t <= Ta ? .5 * a * t * t : .5 * a * Ta * Ta + vMax * (t - Ta) - .5 * (vMax / Tb) * (t - Ta) * (t - Ta);
      this.anim = true; this.efekt = [];
      Ses.inisBasla();
      for (const s of [-1, 1, 0]) { this.sars = s; this.ciz(); await bekle(55); }   // fren açılır, kafes silkinir
      const t0 = performance.now(); let onceT = t0;
      await new Promise(son => {
        const adim = now => {
          const t = Math.min(T, now - t0), once = this.kamera, dt = Math.min(50, now - onceT); onceT = now;
          this.kamera = bas + konum(t);
          this.hiz = Math.abs(this.kamera - once) * OLCEK_M * (16.7 / Math.max(1, dt));   // piksel / 60 Hz kare
          this.fren = t > Ta && this.hiz > .25;
          this.kare = Math.floor(t / 160);
          this.efektUret(); this.efektIlerlet(dt);
          Ses.inisHiz(this.hiz);
          this.ciz(); t < T ? requestAnimationFrame(adim) : son();
        };
        requestAnimationFrame(adim);
      });
      this.hiz = 0; this.fren = false; this.kamera = hedef; Ses.inisDur();
      // Varış: halat esner, kafes biraz aşağı sekip yerine oturur; tabandan toz kalkar
      const A = Math.min(9, 2 + Math.abs(D) * .008), ky = this.kafesY(hedef) + 32, kx = this.KX + 14;
      for (let i = 0; i < 14; i++) this.parcalar.push({x: kx + 2 + Math.random() * 20, y: ky - 1, vx: (Math.random() - .5) * 2.4, vy: -Math.random() * 1.8, t: i % 2 ? 'kaya-3' : 'toprak-3'});
      this.hudTavan = hedef;
      const s0 = performance.now(); let sonT = s0;
      await new Promise(son => {
        const adim = now => {
          const u = now - s0, dt = Math.min(50, now - sonT); sonT = now;
          this.kamera = Math.max(0, hedef + (Math.sign(D) || 1) * A * Math.exp(-u / 150) * Math.sin(u / 95));   // hareket yönünde sekme
          if (Math.floor(u / 45) !== Math.floor((u - dt) / 45)) this.parcalarIlerlet();
          this.efektIlerlet(dt); this.ciz(); u < 620 ? requestAnimationFrame(adim) : son();
        };
        requestAnimationFrame(adim);
      });
      this.kamera = hedef; this.hudTavan = null;
      this.parcalar = []; this.efekt = []; this.anim = false; this.ciz();
    }
    /** İniş efektleri (dünya koordinatında): frende ray kıvılcımı, hızlanırken yanından geçen toz ve çakıl. */
    efektUret() {
      const e = this.efekt || (this.efekt = []), ky = this.kafesY(this.kamera), sol = this.KX + 13, sag = this.KX + 37;
      if (this.fren) for (let i = 0; i < Math.min(5, 1 + this.hiz * 2); i++) {
        const sagda = Math.random() < .5;
        e.push({x: sagda ? sag : sol, y: ky + (Math.random() < .5 ? 4 : 28), vx: (sagda ? 1 : -1) * (.4 + Math.random() * 1.6), vy: -(.4 + Math.random() * 1.8),
          omur: 8 + Math.random() * 12, tur: 'kivilcim', renk: Math.random() < .3 ? 'beyaz' : Math.random() < .6 ? 'fener' : 'altin-2'});
      }
      if (this.hiz > .8 && Math.random() < Math.min(.9, this.hiz * .25)) {   // kuyuda asılı toz/çakıl: kafes hızla yanından geçer
        e.push({x: this.KX + 4 + Math.random() * (KUYU_W - 8), y: ky + 40 + Math.random() * 90, vx: 0, vy: .2, omur: 90, tur: 'toz', renk: Math.random() < .5 ? 'kaya-3' : 'toprak-3'});
      }
      if (e.length > 160) e.splice(0, e.length - 160);
    }
    efektIlerlet(dt) {
      if (!this.efekt || !this.efekt.length) return;
      const k = dt / 16.7;
      for (const p of this.efekt) { p.x += p.vx * k; p.y += p.vy * k; if (p.tur === 'kivilcim') p.vy += .18 * k; p.omur -= k; }
      this.efekt = this.efekt.filter(p => p.omur > 0);
    }
    async kaz(tur) {
      if (az.matches) { this.durum = 'sevinc'; this.ciz(); return; }
      this.anim = true; const vy = this.kafesY(this.kamera) + 18;
      for (let k = 0; k < 8; k++) {
        this.durum = 'kaz'; this.kare = k;
        this.sars = (k % 4 === 3 && !az.matches) ? 1 : 0;   // vuruşta bir karelik sarsıntı
        if (k % 4 === 3) Ses.kazma();
        if (k % 4 === 3) for (let i = 0; i < 6; i++) this.parcalar.push({x: this.KX + KUYU_W - 2, y: vy, vx: -Math.random() * 2, vy: -Math.random() * 2, t: 'kaya-3'});
        this.parcalarIlerlet(); this.ciz(); await bekle(110);
      }
      void tur; this.cevher = null; this.durum = 'sevinc';   // cevher başın üstünde çıkmaz: katman ortadaki etikette yazıyor
      for (let k = 0; k < 10; k++) { this.kare = k; this.parcalarIlerlet(); this.ciz(); await bekle(90); }
      this.parcalar = []; this.sars = 0; this.anim = false;
    }
    silk() { this.durum = 'silk'; this.cevher = null; this.ciz(); }
    bekleme() { this.durum = 'bekle'; this.cevher = null; this.ciz(); }
    parcalarIlerlet() { const sinir = this.kafesY(this.kamera) + 60; for (const p of this.parcalar) { p.x += p.vx; p.y += p.vy; p.vy += 0.4; } this.parcalar = this.parcalar.filter(p => p.y < sinir); }
  }
  const bekle = ms => new Promise(r => setTimeout(r, ms));
  return {Sahne, TON, hash, puruz, bekle};
};
