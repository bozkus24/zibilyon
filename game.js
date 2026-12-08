/* Zibilyon — oyun mantığı. Cevaplar istemcide YOKTUR: her hamle /api/game'e gider (api.js),
   sunucu yalnız biten sorunun cevabını ve açıklamasını döner. Süre istemcide tutulur. */
(function () {
  'use strict';
  const BASLANGIC = '2026-12-06';      // Zibilyon #1 = açılış günü (sunucu kataloğunun baslangic'iyle AYNI olmalı)
  const SURE = 25;                     // saniye
  const HAZIRLIK = 3;                  // soru gelince fitil yanmadan önce okuma süresi (saniye); bu sırada kutuya yazılamaz
  const SORU = 7, MAX_DERINLIK = 7000;
  const KAT = {komur: 'Kömür', demir: 'Demir', gumus: 'Gümüş', altin: 'Altın', elmas: 'Elmas'};
  // Bilinmeyen (eski şemalı) katman adı gelirse arayüz çökmesin: bir basamak kaydırılarak okunur
  for (const [eski, yeni] of [['toprak', 'komur']]) Object.defineProperty(KAT, eski, {value: KAT[yeni], enumerable: false});
  const PUAN = {komur: 10, demir: 15, gumus: 30, altin: 60, elmas: 85}, CEVHER_PUAN = 100;   // sunucuyla aynı (Krillion ölçeği)
  const ZUMRUT_KARAKTER = '◆';   // paylaşım metninde zümrüt: emoji değil, her yazı tipinde düz görünen karakter
  const EMOJI = {komur: '⬛', demir: '🔩', gumus: '🥈', altin: '🟨', elmas: '💎'};   // yalnız paylaşım metni (düz yazı)
  const ADRES = 'trpuzzle.com/zibilyon';   // paylaşım metnindeki adres (alan adı değişirse yalnız burası)
  const API = window.ZibilyonApi;
  const S = window.ZibilyonSprite, G = {object: v => v && typeof v === 'object' && !Array.isArray(v) ? v : {}, count: v => Number.isSafeInteger(v) && v >= 0 ? v : 0, escape: v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]))};
  const az = matchMedia('(prefers-reduced-motion: reduce)');
  const $ = id => document.getElementById(id);
  const sayi = n => Number(n || 0).toLocaleString('tr-TR');
  // Europe/Istanbul takvim günü (UTC+3, yaz saati yok); sunucuyla aynı hesap
  const saat = {key: () => new Date(Date.now() + 108e5).toISOString().slice(0, 10)};
  const bugun = () => saat.key();
  const gunFarki = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
  const tarihYaz = t => { const [y, m, d] = t.split('-').map(Number); return d + ' ' + ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'][m - 1] + ' ' + y; };

  // ── Tercihler: yalnız işlevsel localStorage (çerez yok) ──
  const pref = {getItem(k) { try { return localStorage.getItem(k); } catch { return null; } }, setItem(k, v) { try { localStorage.setItem(k, v); } catch { /* yok say */ } }};
  function ayarlar() { try { return G.object(JSON.parse(pref.getItem('zibilyon.ayarlar'))); } catch { return {}; } }
  function ayarYaz(p) { pref.setItem('zibilyon.ayarlar', JSON.stringify({...ayarlar(), ...p})); }
  function tema() { return 'dark'; }   // yalnız gece madeni (gündüz teması kaldırıldı)
  function temaUygula() {
    // Tema gerçekten değiştiyse dünya yeniden üretilir; açılışta (tema zaten gece) üretilmez: eşzamanlı tam üretim yavaş telefonda açılışı kilitler
    const t = tema() === 'light' ? 'light' : 'dark', degisti = document.documentElement.dataset.theme !== t;
    document.documentElement.dataset.theme = t;
    if (degisti) { S.temaDegisti(); sahne && sahne.yeniden(); }
    fitil && fitil.ciz(); ikonlar();
  }

  // ── Sesler: hepsi Web Audio ile kodda üretilir (dosya yok, dış istek yok). Ayarlardan kapatılabilir. ──
  // Ton: yumuşak çan/pop sesleri, hafif yankı; sert kare dalga yok. Süre sesi yalnız son 5 saniyede geri sayım tıkı.
  const Ses = (() => {
    let ctx = null, ana = null, gurultu = null, inis = null;
    const acik = () => ayarlar().ses !== false;
    function hazirla() {
      if (ctx) return ctx;
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
      ctx = new C(); ana = ctx.createGain(); ana.gain.value = .6;
      // Hafif oda yankısı: kendi ürettiğimiz sönümlü gürültü dürtüsü
      const yanki = ctx.createConvolver(), islak = ctx.createGain(), n = Math.floor(ctx.sampleRate * 1.1);
      const ir = ctx.createBuffer(2, n, ctx.sampleRate);
      for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2); }
      yanki.buffer = ir; islak.gain.value = .16;
      ana.connect(ctx.destination); ana.connect(yanki).connect(islak).connect(ctx.destination);
      gurultu = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const v = gurultu.getChannelData(0); for (let i = 0; i < v.length; i++) v[i] = Math.random() * 2 - 1;
      return ctx;
    }
    const simdi = () => ctx.currentTime;
    function ton(f, sure, {tip = 'sine', ses = .15, gecikme = 0, bitis = null, atak = .006} = {}) {
      if (!acik() || !hazirla()) return;
      const o = ctx.createOscillator(), g = ctx.createGain(), t = simdi() + gecikme;
      o.type = tip; o.frequency.setValueAtTime(f, t); if (bitis) o.frequency.exponentialRampToValueAtTime(bitis, t + sure);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(ses, t + atak); g.gain.exponentialRampToValueAtTime(.0006, t + sure);
      o.connect(g).connect(ana); o.start(t); o.stop(t + sure + .03);
    }
    /** Çan: temel + kısa ömürlü üst harmonikler (marimba/çelesta arası) */
    function zil(f, sure, ses, gecikme = 0) {
      ton(f, sure, {ses, gecikme});
      ton(f * 2, sure * .55, {ses: ses * .32, gecikme});
      ton(f * 3.01, sure * .3, {ses: ses * .12, gecikme});
    }
    function patirti(sure, {frek = 1200, q = .7, ses = .3, gecikme = 0, tip = 'bandpass', bitisFrek = null} = {}) {
      if (!acik() || !hazirla()) return;
      const k = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = simdi() + gecikme;
      k.buffer = gurultu; f.type = tip; f.frequency.setValueAtTime(frek, t); f.Q.value = q;
      if (bitisFrek) f.frequency.exponentialRampToValueAtTime(bitisFrek, t + sure);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(ses, t + .01); g.gain.exponentialRampToValueAtTime(.0006, t + sure);
      k.connect(f).connect(g).connect(ana); k.start(t, Math.random()); k.stop(t + sure + .03);
    }
    function surekli(frek, q, ses, tip) {   // döngülü gürültü (iniş rüzgârı)
      const k = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      k.buffer = gurultu; k.loop = true; f.type = tip; f.frequency.value = frek; f.Q.value = q; g.gain.value = 0;
      k.connect(f).connect(g).connect(ana); k.start();
      g.gain.linearRampToValueAtTime(ses, simdi() + .25);
      return {k, f, g};
    }
    function durdur(d, yavas = .25) { if (!d) return; const t = simdi(); d.g.gain.cancelScheduledValues(t); d.g.gain.setValueAtTime(d.g.gain.value, t); d.g.gain.linearRampToValueAtTime(0, t + yavas); d.k.stop(t + yavas + .03); }
    // Katman notaları (C majör pentatonik, nadirleştikçe yükselir ve uzar)
    const DIZI = {komur: [523], demir: [659, 523, 784], gumus: [523, 659], altin: [523, 659, 784], elmas: [523, 659, 784, 1047]};
    return {
      uyandir() { if (!acik() || !hazirla()) return; if (ctx.state !== 'running') ctx.resume().catch(() => {}); },   // iOS: arka plandan dönünce 'interrupted' olabilir
      /** Cevap gönderilince: yumuşak "pop" */
      tik() { ton(520, .09, {ses: .2, bitis: 880}); patirti(.03, {frek: 3000, q: 1, ses: .05}); },
      /** Yanlış: kısa, boğuk iki notalık "bonk" (azarlamaz) */
      yanlis() { ton(294, .16, {tip: 'triangle', ses: .2, bitis: 262}); ton(220, .26, {tip: 'triangle', ses: .17, gecikme: .1, bitis: 196}); },
      /** "Bunu mu demek istedin?": soru tonlamalı iki nota */
      oneri() { zil(587, .22, .12); zil(784, .3, .1, .1); },
      /** Kazma vuruşu: ince metal "tink" + kırıntı */
      kazma() { ton(1700 + Math.random() * 250, .07, {tip: 'triangle', ses: .07}); patirti(.06, {frek: 2400, q: 1.4, ses: .07}); },
      /** Geri sayım: son 5 saniyede saniyede bir tahta tık; son saniye daha tiz ve iki kez */
      geriSayim(n) {
        const f = n <= 1 ? 1320 : 990;
        ton(f, .07, {ses: .22}); ton(f * 1.5, .04, {ses: .06}); patirti(.025, {frek: 4000, q: 2, ses: .08});
        if (n <= 1) ton(f, .07, {ses: .18, gecikme: .16});
      },
      /** Hazırlık 3-2-1: yumuşak, kısa çan (geri sayım tıkından ayrı tınıda) */
      hazirlik(n) { zil(n <= 1 ? 784 : 587, .18, .07); },
      /** Süre biterse: TNT patlar (boğuk, kısa) */
      patlama() { patirti(.7, {frek: 900, q: .5, ses: .4, tip: 'lowpass', bitisFrek: 120}); ton(90, .55, {ses: .45, bitis: 40}); },
      /** Asansör inişi: hızla artan, düşen rüzgâr "vuuş"u */
      inisBasla() {
        if (!acik() || !hazirla() || inis) return;
        inis = surekli(500, 1.1, .09, 'bandpass');
        ton(440, .5, {ses: .05, bitis: 300, atak: .08});
      },
      inisHiz(h) { if (inis) { const k = Math.min(1, h / 6); inis.f.frequency.setTargetAtTime(380 + k * 900, simdi(), .12); inis.g.gain.setTargetAtTime(.05 + k * .08, simdi(), .12); } },
      inisDur() { durdur(inis, .35); inis = null; ton(140, .28, {ses: .28, bitis: 70}); patirti(.12, {frek: 500, q: .6, ses: .08, tip: 'lowpass'}); },
      /** Kazı kartı: katmana göre yükselen çan arpeji; günün cevheri (zümrüt) pırıltılı */
      kart(katman, gem) {
        const notalar = gem ? [523, 659, 784, 1047, 1319, 1568] : DIZI[katman] || [523];
        const ara = gem ? .075 : katman === 'demir' ? .11 : .09;
        notalar.forEach((f, i) => zil(f, i === notalar.length - 1 ? .9 : .35, .13, i * ara));
        if (gem) for (let i = 0; i < 10; i++) ton(2400 + Math.random() * 2200, .12, {ses: .035, gecikme: .45 + i * .06});
      },
      /** İnişte bir maden seviyesi (kesikli çizgi) geçilince: kazma o madene vurur, maden kendi tınısıyla ses verir.
       *  Kömür boğuk taş "tok", demir metal "klank", gümüş çınlama, altın sikke şıngırtısı, elmas kristal, zümrüt pırıltı.
       *  Ana nota her seviyede bir basamak tizleşir (C majör pentatonik): iniş yükselen bir merdiven gibi duyulur. */
      seviye(i) {
        i = Math.min(5, Math.max(0, i)); const f = [523, 587, 659, 784, 880, 1047][i];
        patirti(.035, {frek: 2600 + i * 450, q: 1.6, ses: .09});                       // kazmanın madene vuruşu
        if (i === 0) {          // kömür: boğuk taş, ufalanan kırıntı
          ton(170, .16, {tip: 'triangle', ses: .24, bitis: 85});
          patirti(.2, {frek: 900, q: .7, ses: .13, tip: 'lowpass', bitisFrek: 200, gecikme: .02});
          ton(f, .14, {tip: 'triangle', ses: .06, gecikme: .01});
        } else if (i === 1) {   // demir: tok metal, inharmonik tını
          ton(f * .5, .12, {tip: 'triangle', ses: .1, bitis: f * .46});
          ton(f, .26, {tip: 'triangle', ses: .1, bitis: f * .985}); ton(f * 2.76, .14, {ses: .045}); ton(f * 5.4, .06, {ses: .02});
        } else if (i === 2) {   // gümüş: parlak, uzun çınlama
          ton(f, .55, {ses: .11}); ton(f * 2.42, .34, {ses: .05}); ton(f * 4.07, .16, {ses: .022});
        } else if (i === 3) {   // altın: sikke şıngırtısı (iki hızlı vuruş, dördüncü aralık)
          ton(f, .3, {ses: .07});
          zil(f * 2, .16, .055); zil(f * 2 * 1.335, .38, .06, .065); patirti(.02, {frek: 6500, q: 3, ses: .045, gecikme: .065});
        } else if (i === 4) {   // elmas: cam gibi kristal, uzun kuyruk + iki pırıltı
          ton(f, .3, {ses: .06}); ton(f * 2, .85, {ses: .08}); ton(f * 2 * 2.92, .4, {ses: .025});
          ton(3600, .06, {ses: .025, gecikme: .09}); ton(4300, .06, {ses: .02, gecikme: .17});
        } else {                // zümrüt (zibilyon): hızlı yükselen pırıltı + ışıltı
          [1, 1.25, 1.5, 2].forEach((k, n) => ton(f * k, n === 3 ? .7 : .22, {ses: .07, gecikme: n * .045}));
          for (let n = 0; n < 5; n++) ton(2800 + Math.random() * 2600, .08, {ses: .022, gecikme: .2 + n * .05});
        }
      },
      /** Gün bitince: kısa, sıcak bir akor açılışı */
      sonuc() {
        [392, 523, 659, 784].forEach((f, i) => zil(f, .5, .1, i * .1));
        [523, 659, 784, 1047].forEach(f => zil(f, 1.6, .06, .5));
      },
      dugme() { ton(900, .04, {ses: .07}); },
      sustur() { durdur(inis, .1); inis = null; }
    };
  })();

  // ── Oyun kayıtları (işlevsel localStorage, zibilyon. öneki) ──
  const anahtar = (mod, t) => 'zibilyon.' + (mod === 'daily' ? 'gun.' : 'arsiv.') + t;
  function kayitOku(mod, t) {
    try {
      const r = G.object(JSON.parse(localStorage.getItem(anahtar(mod, t))));
      if (r.surum !== 1 || typeof r.token !== 'string') return null;
      r.ilerle = Math.min(SORU, G.count(r.ilerle)); r.basla = G.object(r.basla);
      return r;
    } catch { return null; }
  }
  function kayitYaz(r) { try { localStorage.setItem(anahtar(r.mod, r.tarih), JSON.stringify(r)); } catch { /* depolama yoksa oyun sürer */ } }
  function istatistik() {
    let s; try { s = G.object(JSON.parse(localStorage.getItem('zibilyon.istatistik'))); } catch { s = {}; }
    const k = G.object(s.katman);
    return {oynanan: G.count(s.oynanan), seri: G.count(s.seri), enIyi: G.count(s.enIyi), enDerin: G.count(s.enDerin), cevher: G.count(s.cevher), toplam: G.count(s.toplam),
      sonTarih: typeof s.sonTarih === 'string' ? s.sonTarih : null, katman: Object.fromEntries(Object.keys(KAT).map(t => [t, G.count(k[t])]))};
  }

  // ── Durum ──
  let oturum = null, kayit = null, bekliyor = false, sureZaman = null, sonGosterilen = -1, bekleyenSoru = null;
  const hazir = () => { const g = $('giris'); return (!g || g.hidden) && !document.querySelector('dialog[open]'); };
  function hazirDene() { if (bekleyenSoru && hazir() && oturum && !oturum.view.done) soruGoster(bekleyenSoru); }
  let sahne = null, fitil = null;

  // ── Sahne: dikey maden kuyusu (tam piksel, tam sayı ölçek) ──
  const W = 160, H = 120, YUZEY = 40, KUYU_X = 60, KUYU_W = 48;
  const OLCEK_M = 1;                                          // 1 metre kaç dünya pikseli (masaüstünde ~5 ekran pikseli)
  const yDunya = d => YUZEY + Math.round(d * OLCEK_M);        // 7000 m -> 7000 px: her soruda birkaç ekran boyu iniş
  const DUNYA_H = yDunya(MAX_DERINLIK) + 70;
  function bant(d) {
    if (d < 0) return 'gok'; if (d < 400) return 'toprak'; if (d < 1200) return 'kaya'; if (d < 2400) return 'komur';
    if (d < 3600) return 'demir'; if (d < 4800) return 'gumus'; if (d < 6000) return 'altin'; if (d < MAX_DERINLIK) return 'elmas'; return 'magma';
  }
  // Her bant için [baskın, orta, vurgu] ton. Baskın ton orta koyulukta; en koyu ton vurgudur,
  // yoksa derin bantlar düz siyah bir duvara dönüşüyor.
  const TON = {toprak: ['toprak-2', 'toprak-1', 'toprak-3'], kaya: ['kaya-2', 'kaya-3', 'kaya-1'], komur: ['komur-2', 'komur-1', 'kaya-2'],
    demir: ['kaya-2', 'demir-1', 'demir-2'], gumus: ['kaya-2', 'kaya-3', 'gumus-1'], altin: ['kaya-2', 'kaya-3', 'altin-1'], elmas: ['elmas-1', 'kaya-1', 'elmas-2'], magma: ['magma-1', 'demir-1', 'magma-2']};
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
      this.ic = $('isci-katman'); this.icx = this.ic ? this.ic.getContext('2d') : null;   // tünel işçileri katmanı (2x)
      this.cetvel = $('cetvel'); this.hudD = $('hud-derinlik'); this.hudS = $('hud-skor'); this.hudSon = -1;
      this.boyut(); addEventListener('resize', () => this.boyut());
      if (window.ResizeObserver) new ResizeObserver(() => this.ciz()).observe($('oyun'));   // panel boyu değişince yeniden ortala
      if (window.visualViewport) visualViewport.addEventListener('resize', () => this.boyut());
      setInterval(() => { if (!document.hidden && !this.anim) { this.kare++; this.ciz(); } }, 600);
      // Yüzey görünürken duman akıcı aksın diye sık yeniden çizim (hareket azaltmada yok)
      setInterval(() => { if (!document.hidden && !this.anim && !az.matches && this.canliGorunur()) this.ciz(); }, 110);
    }
    boyut() {
      // Tam sayı ölçek: telefonda ~3, masaüstünde ~5; dünya ekran genişliğinde yeniden üretilir
      // Android'de klavye açılınca pencere boyu kısalır; ölçek o yüzden değişmesin (dünya baştan üretilir, sahne zıplar).
      // Aynı genişlikte görülen en büyük boy kullanılır; döndürmede (genişlik değişince) sıfırlanır.
      if (innerWidth !== this.sonGen) { this.sonGen = innerWidth; this.enBoy = innerHeight; } else this.enBoy = Math.max(this.enBoy, innerHeight);
      this.olcek = Math.max(2, Math.floor(Math.min(innerWidth / 110, this.enBoy / 150)));
      this.sutun = Math.ceil(innerWidth / this.olcek); this.satir = Math.ceil(innerHeight / this.olcek);
      const dw = Math.max(W, this.sutun);
      if (dw !== this.DW) {
        this.DW = dw; this.KX = Math.floor((dw - KUYU_W) / 2);
        if (!this.dunya) {   // ilk açılış: yüzey hemen çizilir, maden bir sonraki karede tamamlanır (boş ekran beklemesi yok)
          this.yeniden(YUZEY + 260); this.arkadaUret();
        } else this.yeniden();
      }
      else if (!this.gok || this.gok.width !== this.sutun || this.gok.height !== this.satir + YUZEY) this.gokYap();
      this.c.width = this.sutun; this.c.height = this.satir;
      this.c.style.width = this.sutun * this.olcek + 'px'; this.c.style.height = this.satir * this.olcek + 'px';
      if (this.ic) { this.ic.width = this.sutun * 2; this.ic.height = this.satir * 2; this.ic.style.width = this.c.style.width; this.ic.style.height = this.c.style.height; }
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
      const d = document.createElement('canvas'); d.width = DW; d.height = H;
      const x = d.getContext('2d');
      const pl = document.createElement('canvas'); pl.width = DW; pl.height = H;
      const q = pl.getContext('2d');
      const renk = {}, r = t => renk[t] || (renk[t] = S.renk(t));
      const rgbOnb = {}, RGB = t => rgbOnb[t] || (rgbOnb[t] = rgb(r(t)));
      const gece = true;   // yalnız gece madeni
      const derin = y => (y - YUZEY) / OLCEK_M;
      const bantXY = (i, y) => bant(Math.max(0, derin(y) + 190 * (puruz(i, y, 46) - 0.5)));   // dalgalı katman sınırları
      const isiklar = [];

      // ── Zemin: tek ImageData geçişi (piksel piksel fillRect'ten ~20 kat hızlı) ──
      const img = x.createImageData(DW, H), v = img.data;
      const koy = (i, y, t) => { const c = RGB(t), o = (y * DW + i) * 4; v[o] = c[0]; v[o + 1] = c[1]; v[o + 2] = c[2]; v[o + 3] = 255; };
      const tortu = Array.from({length: DW}, (_, i) => Math.round(5 * puruz(i, 0, 40)));
      const damarKay = Array.from({length: DW}, (_, i) => Math.round(12 * puruz(i, 3, 52)));
      const cimY = Array.from({length: DW}, (_, i) => YUZEY - 4 + Math.round(2 * puruz(i, 0, 9)));
      for (let y = 0; y < H; y++) { if ((y & 31) === 31) yield; for (let i = 0; i < DW; i++) {
        if (y < YUZEY) { if (y >= cimY[i]) koy(i, y, 'cim'); continue; }   // gök saydam kalır: ayrı gök katmanı arkadan görünür
        const b = bantXY(i, y), ton = TON[b];
        let n = .5 * puruz(i, y, 3.2) + .3 * puruz(i, y, 13) + .2 * puruz(i, y, 70);
        if ((y + tortu[i]) % 13 < 1) n -= .22;                                   // tortu çizgisi
        let t = n < .40 ? ton[0] : n < .74 ? ton[1] : ton[2];
        if (b === 'komur' && (y + damarKay[i]) % 46 < 5) t = hash(i, y) < .05 ? 'komur-3' : n < .55 ? 'siyah' : 'komur-1';   // kalın kömür damarı
        else if (b === 'demir' && puruz(i, y, 6) > .8) t = hash(i, y) < .5 ? 'demir-2' : 'demir-3';                         // pas lekesi
        else if (b === 'toprak' && derin(y) < 60 && puruz(i, y, 5) > .72) t = 'toprak-1';                                    // nemli üst toprak
        koy(i, y, t);
      } }
      yield;
      x.putImageData(img, 0, 0);
      for (let i = 0; i < DW; i++) if (hash(i, 77) < .35) { x.fillStyle = r('toprak-3'); x.fillRect(i, YUZEY, 1, 1); }

      yield;
      // ── Damarlar: rastgele yürüyüşle çizilen cevher kümeleri; altın/elmas/magma ışıldar ──
      const damar = (tohum, y0, y1, tonlar, isik, yogunluk, adim) => {
        const rnd = rastgele(tohum), adet = Math.max(4, Math.round(DW * (y1 - y0) / yogunluk));
        for (let n = 0; n < adet; n++) {
          let px = rnd() * DW, py = y0 + rnd() * (y1 - y0), aci = rnd() * 6.283;
          for (let a = 0; a < adim; a++) {
            aci += (rnd() - .5) * 1.1; px += Math.cos(aci) * 1.3; py += Math.sin(aci) * .8;
            if (py < y0 - 6 || py > y1 + 6) break;
            const kal = rnd() < .45 ? 2 : 1, ix = Math.round(px), iy = Math.round(py);
            x.fillStyle = r(tonlar[Math.floor(rnd() * tonlar.length)]); x.fillRect(ix, iy, kal, kal);
            if (isik && rnd() < .3) { q.fillStyle = r(isik); q.fillRect(ix, iy, 1, 1); }
          }
        }
      };
      const yb = m => yDunya(m);
      damar(5, yb(400), yb(1200), ['kaya-3', 'kaya-1'], null, 2600, 40);
      damar(11, yb(1200), yb(2400), ['komur-1', 'komur-2', 'siyah'], null, 1500, 70);
      damar(23, yb(2400), yb(3600), ['demir-1', 'demir-2', 'demir-3'], null, 1700, 60);
      damar(31, yb(3600), yb(4800), ['gumus-1', 'gumus-2', 'gumus-3'], 'gumus-3', 2000, 55);
      damar(37, yb(4800), yb(6000), ['altin-1', 'altin-2', 'altin-3'], 'altin-3', 2200, 55);
      damar(53, yb(6000), yb(MAX_DERINLIK), ['elmas-1', 'elmas-2', 'elmas-3'], 'elmas-3', 2200, 55);
      damar(71, yb(MAX_DERINLIK), H, ['magma-2', 'magma-3'], 'magma-3', 1100, 50);

      yield;
      // ── Katman süsleri: kökler, fosiller, çatlaklar, sarkıtlar, sızıntılar, külçeler, kristaller ──
      for (let y = YUZEY; y < H - 12; y += 4) { if ((y & 255) === 252) yield; for (let i = 0; i < DW; i += 4) {
        if (i > KX - 12 && i < SAG + 12) continue;                     // kuyu çevresi boş kalsın
        const b = bantXY(i, y), h = hash(i + 7, y + 3), m = derin(y);
        if (b === 'toprak') {
          if (m < 220 && h < .07) { x.fillStyle = r('ahsap-1'); x.fillRect(i, y, 1, 6); x.fillRect(i + 1, y + 5, 2, 1); x.fillRect(i - 1, y + 2, 1, 1); x.fillRect(i + 1, y + 3, 1, 1); }
          else if (h < .02) { x.fillStyle = r('demir-3'); x.fillRect(i, y, 3, 1); x.fillRect(i + 2, y + 1, 2, 1); x.fillRect(i + 4, y, 1, 1); }   // solucan
          else if (h < .025) S.ciz(x, S.FOSIL, i, y, 'fosil');
          else if (h < .027) S.ciz(x, S.KEMIK, i, y, 'kemik');
          else if (h < .07) { x.fillStyle = r('kaya-3'); x.fillRect(i, y, 2, 1); x.fillStyle = r('kaya-2'); x.fillRect(i, y + 1, 2, 1); }   // çakıl
          else if (m < 400 && h < .1) { x.fillStyle = r('cim'); x.fillRect(i, y, 2, 1); x.fillRect(i + 1, y + 1, 1, 1); x.fillStyle = r('zumrut'); x.fillRect(i + 2, y, 1, 1); }   // yosun
        } else if (b === 'kaya') {
          if (h > .985 && m < 1300) { x.fillStyle = r('cim'); x.fillRect(i, y, 3, 1); x.fillStyle = r('zumrut'); x.fillRect(i + 1, y - 1, 1, 1); }   // nemli yosun
          if (h < .018) { x.fillStyle = r('siyah'); x.fillRect(i, y, 2, 1); x.fillRect(i + 1, y + 1, 2, 1); x.fillRect(i + 2, y + 2, 2, 1); x.fillRect(i + 4, y + 3, 1, 2); }
          else if (h < .04) { x.fillStyle = r('kaya-3'); x.fillRect(i, y, 3, 2); x.fillStyle = r('kaya-1'); x.fillRect(i + 1, y + 2, 2, 1); }
          else if (h < .042) S.ciz(x, S.FOSIL, i, y, 'fosil');
        } else if (b === 'komur') {
          if (h < .05) { x.fillStyle = r('kaya-3'); x.fillRect(i, y, 1, 1); x.fillRect(i + 1, y + 1, 2, 1); x.fillRect(i + 3, y, 1, 1); }
          else if (h < .058) { S.ciz(x, S.AMETIST, i, y, 'ametist'); q.fillStyle = r('mor-2'); q.fillRect(i + 3, y, 1, 2); q.fillRect(i + 1, y + 3, 1, 1); }   // ametist kümesi
        } else if (b === 'demir') {
          if (h > .985) { S.ciz(x, S.AMETIST, i, y, 'ametist'); q.fillStyle = r('mor-3'); q.fillRect(i + 3, y + 1, 1, 1); }
          if (h < .05) { x.fillStyle = r('elmas-2'); x.fillRect(i, y, 1, 2); x.fillRect(i, y + 3, 1, 1); x.fillRect(i, y + 6, 1, 1); }   // su sızıntısı
          else if (h < .07) { x.fillStyle = r('demir-3'); x.fillRect(i, y, 1, 5); x.fillRect(i + 1, y + 2, 1, 4); }                         // pas akıntısı
        } else if (b === 'gumus') {
          if (h < .03) { x.fillStyle = r('gumus-3'); x.fillRect(i, y, 2, 1); x.fillRect(i + 1, y + 1, 1, 2); q.fillStyle = r('gumus-3'); q.fillRect(i, y, 1, 1); }   // doğal gümüş teli
          else if (h < .05) { x.fillStyle = r('gumus-2'); x.fillRect(i, y, 1, 1); }
          else if (h > .985) { S.ciz(x, S.AMETIST, i, y, 'ametist'); }
        } else if (b === 'altin') {
          if (h < .016) { S.ciz(x, S.KULCE, i, y, 'kulce'); q.fillStyle = r('altin-3'); q.fillRect(i + 1, y, 2, 1); }
          else if (h < .04) { x.fillStyle = r('altin-3'); x.fillRect(i, y, 1, 1); q.fillStyle = r('altin-3'); q.fillRect(i, y, 1, 1); }
          else if (h > .982) { x.fillStyle = r('zumrut'); x.fillRect(i, y, 2, 2); x.fillStyle = r('beyaz'); x.fillRect(i, y, 1, 1); q.fillStyle = r('zumrut'); q.fillRect(i, y, 2, 2); }   // zümrüt
        } else if (b === 'elmas' && h > .975) {
          x.fillStyle = r('mor-2'); x.fillRect(i, y, 2, 2); x.fillStyle = r('mor-3'); x.fillRect(i, y, 1, 1); q.fillStyle = r('mor-3'); q.fillRect(i, y, 2, 2);   // mor kristal
        } else if (b === 'elmas' && h < .04) {
          S.ciz(x, S.KRISTAL, i, y, 'kristal');
          q.fillStyle = r('elmas-3'); q.fillRect(i + 4, y + 5, 1, 1); q.fillRect(i + 2, y + 2, 1, 1); q.fillRect(i + 6, y + 8, 1, 1);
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
        const alt = yDunya(m), ust = alt - 32, uz = uzun ? (taraf === 'sol' ? KX : DW - SAG) : Math.min(taraf === 'sol' ? KX : DW - SAG, 120);
        if (uz < 30) continue;
        const x0 = taraf === 'sol' ? KX - uz : SAG, x1 = x0 + uz;
        x.fillStyle = 'rgba(0,0,0,.74)'; x.fillRect(x0, ust, uz, alt - ust);
        x.fillStyle = r('kaya-1'); x.fillRect(x0, ust - 1, uz, 1); x.fillRect(x0, alt, uz, 1);
        for (let i = x0; i < x1; i += 2) if (hash(i, alt) < .5) { x.fillStyle = r('kaya-2'); x.fillRect(i, alt - 1, 1, 1); }   // balast
        for (let i = x0 + 1; i < x1 - 1; i += 5) { x.fillStyle = r('ahsap-1'); x.fillRect(i, alt - 2, 3, 2); x.fillStyle = r('ahsap-2'); x.fillRect(i, alt - 2, 3, 1); }   // traversler
        x.fillStyle = r('kaya-3'); x.fillRect(x0, alt - 4, uz, 1); x.fillStyle = r('kaya-1'); x.fillRect(x0, alt - 3, uz, 1);   // çelik ray (iki ton)
        for (let i = taraf === 'sol' ? x1 - 6 : x0 + 4; taraf === 'sol' ? i > x0 : i < x1 - 2; i += taraf === 'sol' ? -28 : 28) {
          x.fillStyle = r('ahsap-2'); x.fillRect(i, ust, 1, alt - ust - 4); x.fillStyle = r('ahsap-1'); x.fillRect(i + 1, ust, 1, alt - ust - 4);   // dikme
          x.fillStyle = r('ahsap-2'); x.fillRect(i - 4, ust, 10, 1); x.fillStyle = r('ahsap-1'); x.fillRect(i - 4, ust + 1, 10, 2);              // başlık kirişi
          x.fillStyle = r('ahsap-1'); x.fillRect(i - 2, ust + 3, 1, 1); x.fillRect(i - 1, ust + 4, 1, 1); x.fillRect(i + 3, ust + 3, 1, 1); x.fillRect(i + 2, ust + 4, 1, 1);   // payanda
        }
        const fx = taraf === 'sol' ? x1 - 34 : x0 + 30;                     // fener işçinin başının üstüne düşmesin
        x.fillStyle = r('siyah'); x.fillRect(fx + 2, ust + 2, 1, 2);
        S.ciz(x, S.FENER, fx, ust + 3, 'fener');
        q.fillStyle = r('altin-1'); q.fillRect(fx - 1, ust + 4, 7, 5); q.fillRect(fx, ust + 3, 5, 7);   // sıcak hale
        isiklar.push({x: fx + 2, y: ust + 7, r: 20});
        for (const poz of (poz_ || '').split('+').filter(Boolean)) {   // işçiler her karede ciz() içinde canlandırılır; burada yalnız yerleri belirlenir
          // işçi 24x23 birim (Scale2x), ayakları rayda (alt - 4)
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

      // ── Kuyu: arka duvar karartılır; kenarlar, merdiven, kirişler ve fenerler ──
      const KH = H - YUZEY;
      x.fillStyle = 'rgba(0,0,0,.66)'; x.fillRect(KX, YUZEY, KUYU_W, KH);
      for (let i = KX + 4; i < SAG - 2; i += 6) { x.fillStyle = 'rgba(0,0,0,.28)'; x.fillRect(i, YUZEY, 1, KH); }      // arka duvar tahta derzleri
      for (let i = 0; i < 6; i++) { x.fillStyle = `rgba(0,0,0,${.32 - i * .05})`; x.fillRect(KX + 2 + i, YUZEY, 1, KH); x.fillRect(SAG - 3 - i, YUZEY, 1, KH); }   // kenar gölgesi
      for (let y = YUZEY; y < H; y += 5) {                                                         // kuyu ağzını saran taş örgü
        const kay = (y / 5) & 1;
        for (const [x0, gen] of [[KX - 4, 4], [SAG, 4]]) {
          x.fillStyle = r('kaya-2'); x.fillRect(x0, y, gen, 4);
          x.fillStyle = r('kaya-3'); x.fillRect(x0, y, gen, 1);
          x.fillStyle = r('kaya-1'); x.fillRect(x0, y + 4, gen, 1); x.fillRect(x0 + (kay ? 1 : 3), y, 1, 4);
        }
      }
      x.fillStyle = r('siyah'); x.fillRect(KX, YUZEY, 1, KH); x.fillRect(SAG - 1, YUZEY, 1, KH);
      x.fillStyle = r('kaya-3'); x.fillRect(KX + 1, YUZEY, 1, KH);
      for (const rx of [KX + 12, KX + 38]) {                                                              // asansör kılavuz rayları
        x.fillStyle = r('kaya-1'); x.fillRect(rx, YUZEY, 2, KH);
        x.fillStyle = r('kaya-3'); x.fillRect(rx, YUZEY, 1, KH);
        for (let y = YUZEY + 6; y < H; y += 22) { x.fillStyle = r('kaya-2'); x.fillRect(rx - 1, y, 4, 2); x.fillStyle = r('kaya-1'); x.fillRect(rx - 1, y + 2, 4, 1); }
      }
      x.fillStyle = r('kaya-2'); x.fillRect(SAG - 3, YUZEY, 2, KH);                                     // havalandırma borusu
      x.fillStyle = r('kaya-3'); x.fillRect(SAG - 3, YUZEY, 1, KH);
      for (let y = YUZEY + 14; y < H; y += 30) { x.fillStyle = r('kaya-1'); x.fillRect(SAG - 4, y, 4, 2); x.fillStyle = r('demir-2'); x.fillRect(SAG - 4, y + 2, 4, 1); }
      for (let y = YUZEY + 2; y < H - 10; y += 8) S.ciz(x, S.MERDIVEN, KX + 3, y, 'merdiven');
      for (let m = 250; m < MAX_DERINLIK; m += 250) {
        const y = yDunya(m);
        x.fillStyle = r('ahsap-2'); x.fillRect(KX + 1, y, KUYU_W - 2, 2);
        x.fillStyle = r('ahsap-1'); x.fillRect(KX + 1, y + 2, KUYU_W - 2, 1);
        if (m % 500 === 250) {                                       // kirişin altında duvar feneri
          S.ciz(x, S.FENER, SAG - 8, y + 4, 'fener');
          q.fillStyle = r('altin-1'); q.fillRect(SAG - 9, y + 5, 7, 5); q.fillRect(SAG - 8, y + 4, 5, 7);
          isiklar.push({x: SAG - 6, y: y + 8, r: 16});
        } else if (hash(m, 5) < .5) S.ciz(x, S.SARKIT, KX + 12 + Math.floor(hash(m, 6) * (KUYU_W - 28)), y + 3, 'sarkit');
      }
      // Derinlik tabelaları kaldırıldı: derinlik zaten soldaki cetvelde yazıyor (kullanıcı kararı)

      // ── Yüzey: çim tutamları, kuyu başı iskelesi, makara ve kulübe ──
      for (let i = 2; i < DW; i += 7) if (hash(i, 9) < .5 && (i < KX - 14 || i > SAG + 12)) S.ciz(x, S.CIM_TUTAM, i, YUZEY - 7, 'cim-tutam');
      for (let i = 4; i < DW - 3; i += 5) if (hash(i, 21) < .3 && (i < KX - 46 || (i > KX - 12 && i < KX - 6) || i > SAG + 34)) {   // kır çiçekleri
        const c = Math.floor(hash(i, 22) * S.CICEK.length); S.ciz(x, S.CICEK[c], i, YUZEY - 5, 'cicek-' + c);
      }
      this.iskele = this.iskeleYap(KX, SAG, DW);                      // kuyu başı iskelesi: işçi katmanında, iki kat çözünürlükte
      this.baca = null;
      const kx2 = KX - 42;                                            // madenci kulübesi
      if (kx2 > 2) {
        const ky2 = YUZEY - 26;
        S.ciz(x, gece ? S.KULUBE : S.KULUBE_GUNDUZ, kx2, ky2, gece ? 'kulube-gece' : 'kulube-gunduz');
        this.baca = {x: kx2 + 20, y: ky2};                            // duman her karede ciz() içinde yükselir
        x.fillStyle = r('kaya-2'); x.fillRect(kx2 + 14, YUZEY - 3, 8, 1);   // kapı önü taşı
        if (gece) { q.fillStyle = r('altin-1'); q.fillRect(kx2 + 4, ky2 + 14, 9, 8); q.fillStyle = r('fener'); q.fillRect(kx2 + 6, ky2 + 16, 2, 1); }
      }
      const kx3 = SAG + 12;                                           // sağda cevher yığını ve kürek
      if (kx3 + 22 < DW) {
        S.ciz(x, S.YIGIN, kx3, YUZEY - 9, 'yigin');
        x.fillStyle = r('ahsap-1'); for (let j = 0; j < 9; j++) x.fillRect(kx3 + 19 - Math.floor(j / 2), YUZEY - 14 + j, 1, 1);
        x.fillStyle = r('kaya-3'); x.fillRect(kx3 + 13, YUZEY - 6, 3, 3); x.fillStyle = r('siyah'); x.fillRect(kx3 + 13, YUZEY - 3, 3, 1);
      }

      // ── Zibilyon çekirdeği: en dipte magma odası ──
      const cy = yDunya(MAX_DERINLIK) + 30, cx = KX + KUYU_W / 2;
      for (let y = cy - 12; y < H; y++) for (let i = KX + 2; i < SAG - 2; i++) {
        const dx = (i - cx) / 20, dy = (y - (cy + 8)) / 13;
        if (dx * dx + dy * dy >= 1) continue;
        const n = puruz(i, y, 4);
        x.fillStyle = r(n < .4 ? 'magma-1' : n < .75 ? 'magma-2' : 'magma-3'); x.fillRect(i, y, 1, 1);
        if (n > .75) { q.fillStyle = r('magma-3'); q.fillRect(i, y, 1, 1); }
      }
      x.drawImage(S.cevher('zibilyon', 16), cx - 8, cy + 1);
      q.fillStyle = r('fener'); q.fillRect(cx - 2, cy + 7, 4, 3);
      isiklar.push({x: cx, y: cy + 8, r: 34});

      this.dunya = d; this.parilti = pl; this.isiklar = isiklar; this.isciler = isciler; this.gokYap(); this.cetvelKur(); this.ciz();
    }
    kafesY(d) { return yDunya(d) - 32; }   // kafes 32 piksel; tabanı derinlik çizgisinde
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
    /** Kuyu başı iskelesi, İKİ KAT çözünürlükte (dünya biriminin yarısı = 1 piksel): ahşap dikmeler (damar, demir kuşak),
     *  payandalar, perçinli kiriş ve makara. Dünya üretilirken bir kez çizilir; her karede işçi katmanına basılır.
     *  Flamalar burada değil: dalgalandıkları için her karede bayrakCiz ile çizilir. */
    iskeleYap(KX, SAG, DW) {
      const c = document.createElement('canvas'); c.width = DW * 2; c.height = YUZEY * 2;
      const g = c.getContext('2d'), p = (renk, x, y, w = 1, h = 1) => { g.fillStyle = S.renk(renk); g.fillRect(x, y, w, h); };
      const AY = YUZEY * 2;
      // dikmeler: 6 px; sol kenar parlak, gövde koyu ahşap, damar çizgileri, aralıklı demir kuşak
      for (const x0 of [(KX - 5) * 2, (SAG + 2) * 2]) {
        p('toprak-1', x0, 20, 6, AY - 20); p('ahsap-1', x0 + 1, 20, 4, AY - 20); p('ahsap-2', x0 + 1, 20, 1, AY - 20);
        for (let y = 22; y < AY; y += 2) if (hash(x0, y) < .22) p('toprak-1', x0 + 2 + (hash(y, x0) < .5 ? 0 : 1), y, 1, 3);
        for (let y = 30; y < AY - 4; y += 18) { p('gumus-1', x0, y, 6, 2); p('gumus-2', x0, y, 6, 1); p('gumus-3', x0 + 2, y, 1, 1); }
      }
      // payandalar: dikmeden içeri ve aşağı inen 3 px kalın çapraz kiriş (üst kenar parlak)
      for (let j = 0; j <= 26; j++) {
        for (const [x, yon] of [[(KX - 3) * 2 + j, 1], [(SAG + 4) * 2 - 1 - j, -1]]) {
          void yon; const y = 28 + j;
          p('ahsap-2', x, y); p('ahsap-1', x, y + 1, 1, 2); p('toprak-1', x, y + 3);
        }
      }
      // kiriş: 10 px; parlak üst kenar, damarlı gövde, tahta ekleri, gölgeli alt; dikme hizasında cıvatalar
      const bx = (KX - 9) * 2, bw = (KUYU_W + 18) * 2;
      p('toprak-3', bx, 14, bw, 1); p('ahsap-2', bx, 15, bw, 6); p('ahsap-1', bx, 21, bw, 1); p('toprak-1', bx, 22, bw, 2);
      for (let x = bx; x < bx + bw; x++) { if (hash(x, 3) < .18) p('ahsap-1', x, 16 + Math.floor(hash(x, 4) * 4), 2, 1); if (hash(x, 5) < .1) p('toprak-3', x, 16 + Math.floor(hash(x, 6) * 4), 3, 1); }
      for (let x = bx + 22; x < bx + bw - 4; x += 22) p('ahsap-1', x, 15, 1, 6);
      for (const x of [(KX - 5) * 2 + 1, (SAG + 2) * 2 + 1]) for (const y of [16, 19]) { p('gumus-1', x, y, 2, 2); p('gumus-3', x, y, 1, 1); }
      // makara dikmesi ve makara (halat sağ kenarından iner): çelik jant, altı parmak, parlak göbek
      const mx = (KX + 21) * 2, my = 9;
      p('toprak-1', mx - 2, 8, 4, 8); p('ahsap-2', mx - 2, 8, 1, 8);
      for (let y = -9; y <= 9; y++) for (let x = -9; x <= 9; x++) {
        const d = Math.hypot(x, y), a = Math.atan2(y, x), parmak = Math.abs(Math.sin(a * 3)) < .18;
        const renk = d > 8.6 ? null : d > 7.6 ? 'siyah' : d > 6.6 ? (y + x < -2 ? 'gumus-3' : 'gumus-2') : d > 5.6 ? 'gumus-1'
          : d < 1.4 ? 'gumus-3' : d < 2.8 ? (y < 0 ? 'gumus-2' : 'gumus-1') : parmak ? 'gumus-1' : null;
        if (renk) p(renk, mx + x, my + y);
      }
      return c;
    }
    /** İskelenin iki dikmesi üstünde dalgalanan flama (işçi katmanında, iki kat çözünürlük). (x, y): direğin sol üstü.
     *  Rüzgâr ikisinde de sağa eser; dalga bezin ucuna doğru büyür, kareler 130 ms'de bir ilerler (piksel adımlı). */
    bayrakCiz(g, x, y, t, k) {
      const p = (renk, px, py, w = 1, h = 1) => { g.fillStyle = S.renk(renk); g.fillRect(px, py, w, h); };
      p('gumus-1', x, y, 2, 28); p('gumus-3', x, y, 1, 28);              // direk kirişe oturur
      p('altin-2', x - 1, y - 1, 4, 1); p('altin-3', x, y - 2, 2, 1);     // tepe topuzu
      const faz = Math.floor(t / 130) * .9 + k * 2.1;
      for (let i = 0; i < 16; i++) {
        const a = i / 3.2 - faz, dalga = Math.round((.2 + i / 10) * Math.sin(a));          // dalga bezin ucuna doğru büyür
        const boy = Math.max(2, Math.round(9 - i * .45)), ust = y + 1 + dalga + Math.floor((9 - boy) / 2), egim = Math.cos(a);
        p(egim < -.6 ? 'demir-1' : 'demir-2', x + 2 + i, ust, 1, boy);                  // kıvrım: dönen yüz koyu, gelen yüz açık
        p(egim > .6 ? 'demir-3' : 'demir-2', x + 2 + i, ust, 1, 1); p('demir-1', x + 2 + i, ust + boy - 1, 1, 1);
        if (i < 12) p(egim < -.6 ? 'altin-1' : 'altin-2', x + 2 + i, ust + (boy >> 1), 1, 1);  // altın şerit ortadan geçer
      }
    }
    /** Duman ya da tünel işçisi ekrandaysa sahne sık çizilir (akıcı hareket). */
    canliGorunur() {
      if (this.dumanGorunur()) return true;
      const oy = this.ofset();
      if (oy + YUZEY > 0) return true;                                      // yüzey ekranda: flamalar dalgalanır
      return (this.isciler || []).some(w => w.y + oy > -28 && w.y + oy < this.satir);
    }
    /** El arabacısının döngüsü: boş git -> doldur -> dolu dön -> boşalt. Dönen: {x, ayna, poz, k, dolu}.
     *  Yürürken adım karesi kat edilen yoldan gelir (ADIM_PX'te bir kare): ayaklar yerde kaymaz, hızla uyumlu.
     *  Doldururken ve boşaltırken işçi durur: bacaklar sabit. x yarım piksele yuvarlanır (2x katman). */
    arabaDurum(w, t) {
      const L = Math.abs(w.kuyu - w.son), YURU = L / 18 * 1000, DOLDUR = 2600, BOSALT = 1400, DONGU = 2 * YURU + DOLDUR + BOSALT, ADIM_PX = 5;
      const u = (t + w.faz) % DONGU, ileri = w.sol ? -1 : 1;   // tünel sonuna giden yön (sol tünelde sola)
      const yarim = v => Math.round(v * 2) / 2, adim = yol => Math.floor(yol / ADIM_PX) % 4;
      if (u < YURU) { const yol = L * u / YURU; return {x: yarim(w.kuyu + ileri * yol), ayna: w.sol, poz: 'yuru', k: adim(yol), dolu: false}; }
      if (u < YURU + DOLDUR) { const f = (u - YURU) / DOLDUR; return {x: w.son, ayna: w.sol, poz: 'yukle', k: Math.floor((u - YURU) / 420) % 2, dolu: f > .5}; }
      const g = u - YURU - DOLDUR;
      if (g < YURU) { const yol = L * g / YURU; return {x: yarim(w.son - ileri * yol), ayna: !w.sol, poz: 'yuru', k: adim(yol), dolu: true}; }
      return {x: w.kuyu, ayna: !w.sol, poz: 'dur', k: 0, dolu: g - YURU < BOSALT * .5, bosalt: true};
    }
    /** Tünel işçileri ayrı katmanda çizilir: 24x23 haritalar Scale2x ile 48x46'ya büyür (Kazım'la aynı boy ve yöntem).
     *  Kazma sallar (vuruşta kıvılcım), vagon iter, el arabasıyla taş taşır. Koordinatlar dünya biriminde;
     *  katmanda her birim 2 piksel. Görünen bir şey varsa true. */
    iscileriCiz(ox, oy) {
      const g = this.icx; if (!g) return false;
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, this.ic.width, this.ic.height);
      g.imageSmoothingEnabled = false;
      const t = az.matches ? 0 : performance.now(); let var_ = false;
      if (this.iskele && oy + YUZEY > 0) {                                  // kuyu başı iskelesi ve iki dikmenin üstünde flamalar
        g.drawImage(this.iskele, ox * 2, oy * 2); var_ = true;
        for (const [k, dx] of [[0, (this.KX - 5) * 2 + 2], [1, (this.KX + KUYU_W + 2) * 2 + 2]]) this.bayrakCiz(g, ox * 2 + dx, oy * 2 - 14, t, k);
      }
      const nokta = (renk, px, py, n = 2) => { g.fillStyle = S.renk(renk); g.fillRect(px, py, n, n); };   // katman pikseli
      const kare = (poz, k, renk) => S.tuval(S.ikiKat(S.isciKare(poz, k, renk), 'i' + poz + k + renk), 'isci2-' + poz + k + renk);
      for (const w of this.isciler || []) {
        const py = w.y + oy; if (py < -28 || py > this.satir) continue;
        var_ = true;
        if (w.poz === 'araba') {
          const d = this.arabaDurum(w, t), px = d.x + ox;
          const c = kare(d.poz, d.k, w.renk), dolu = d.dolu ? 'dolu' : 'bos';
          const b = S.tuval(S.ikiKat(S.EL_ARABASI[dolu], 'araba' + dolu), 'araba2-' + dolu);
          g.save(); if (d.ayna) { g.translate((px + 40) * 2, py * 2); g.scale(-1, 1); } else g.translate(px * 2, py * 2);
          g.drawImage(b, 30, 24); g.drawImage(c, 0, 0); g.restore();   // araba önce: eller sapların üstünde
          if (d.bosalt && d.dolu) {   // boşaltırken arabadan taş dökülür
            const sx = (d.ayna ? px - 2 : px + 40) * 2, yon = d.ayna ? -1 : 1, f = (t >> 6) & 7;
            nokta('komur-2', sx + yon * f * 2, py * 2 + 30 + f * 2); nokta('kaya-3', sx + yon * (f + 2) * 2, py * 2 + 38 + (f >> 1) * 2);
          }
          continue;
        }
        const px = w.x + ox, hiz = w.poz === 'kaz' ? 420 : 600, k = Math.floor((t + w.faz) / hiz) % 2;   // it: bacaklar sabit, yalnız itiş nefesi
        const c = kare(w.poz, k, w.renk);
        if (w.ayna) { g.save(); g.translate((px + 24) * 2, py * 2); g.scale(-1, 1); g.drawImage(c, 0, 0); g.restore(); } else g.drawImage(c, px * 2, py * 2);
        if (w.poz === 'kaz' && k === 1) {                                     // vuruşta kıvılcım: kazmanın ucunda, duvarda
          const sx = (w.ayna ? px : px + 24) * 2 + (w.ayna ? 0 : -2), yon = w.ayna ? -1 : 1, z = (t >> 7) & 1;
          nokta('altin-3', sx, py * 2 + 20); nokta('altin-3', sx + yon * 4, py * 2 + 16 + z * 4); nokta('fener', sx - yon * 2, py * 2 + 24 + z * 2);
          nokta('beyaz', sx + yon * 6, py * 2 + 22 - z * 4, 1);
        }
      }
      return var_;
    }
    dumanCiz(x, ox, oy) {
      if (!this.baca) return;
      const bx = this.baca.x + ox, by = this.baca.y + oy; if (by < -4 || by > this.satir + 30) return;
      const t = az.matches ? 1400 : performance.now(), N = 9, P = 4600;
      x.save(); x.fillStyle = S.renk('kaya-3');
      for (let i = 0; i < N; i++) {
        const a = ((t / P) + i / N) % 1, boy = 1 + Math.floor(a * 4.2);
        const px = Math.round(bx + a * 9 + Math.sin(a * 6.283 * 1.3 + i * 1.7) * 1.4 - boy / 2 + 1), py = Math.round(by - 1 - a * 26);
        x.globalAlpha = Math.min(1, (1 - a) * 1.4) * .9;
        x.fillRect(px, py, boy, boy);
        if (boy > 2) x.fillRect(px + 1, py - 1, boy - 2, 1);                       // yuvarlak üst
      }
      x.restore();
    }
    /** Gök katmanı (ekran genişliğinde, alt kenarı ufuk çizgisi): renk geçişi, Samanyolu, yıldızlar, ay ya da güneş,
        uzak dağlar ve tepeler. Kıpırdayan şeyler (yıldız parıltısı, kayan yıldız, bulut, kuş) gokCiz'de her karede eklenir. */
    gokYap() {
      if (!this.sutun) return;
      const G = this.sutun, GH = this.satir + YUZEY, gece = true;
      const c = this.gok && this.gok.width === G && this.gok.height === GH ? this.gok : document.createElement('canvas');
      c.width = G; c.height = GH;
      const x = c.getContext('2d'), r = t => S.renk(t);
      x.clearRect(0, 0, G, GH);
      // dikey renk geçişi: üç bant, aralar 4x4 düzenli taramayla (dither) karışır
      const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
      const bantlar = gece ? ['siyah', 'kaya-1', 'gok', 'elmas-1'] : ['elmas-2', 'gok', 'gok', 'gok'];
      for (let y = 0; y < GH; y++) {
        const k = Math.pow(y / GH, gece ? 1.6 : 1.2) * (bantlar.length - 1), i0 = Math.min(bantlar.length - 2, Math.floor(k)), f = k - i0;
        for (let i = 0; i < G; i++) { x.fillStyle = r(f * 16 > BAYER[(y & 3) * 4 + (i & 3)] ? bantlar[i0 + 1] : bantlar[i0]); x.fillRect(i, y, 1, 1); }
      }
      const yildizlar = [], rnd = rastgele(G * 7919 + GH), ufukY = GH - YUZEY;   // gök cisimleri ufka göre konur (görünen kısım)
      if (gece) {
        for (let i = 0; i < G * 2; i++) {                                // Samanyolu: ufka doğru inen geniş, seyrek bir kuşak
          const px = Math.floor(rnd() * G), py = Math.floor(ufukY - 95 + (px / G) * 70 + (rnd() + rnd() - 1) * 16);
          if (py > 0 && py < ufukY - 4) { x.fillStyle = r(rnd() < .5 ? 'mor-1' : 'elmas-1'); x.fillRect(px, py, 1, 1); }
        }
        for (let i = 0; i < G * GH / 120; i++) {                         // yıldızlar (seyrek: göz yormasın)
          const px = Math.floor(rnd() * G), py = Math.floor(rnd() * (ufukY - 8)), h = rnd(), buyuk = rnd() < .05, f = rnd(), sonuk = rnd() < .45;
          const renk = h < .08 ? 'altin-3' : h < .14 ? 'elmas-3' : h < .18 ? 'mor-3' : 'beyaz';
          if (buyuk) { x.fillStyle = r(renk); x.fillRect(px - 1, py, 3, 1); x.fillRect(px, py - 1, 1, 3); yildizlar.push({x: px, y: py, b: 1, f}); }
          else { x.fillStyle = r(sonuk ? 'kaya-3' : renk); x.fillRect(px, py, 1, 1); if (f < .3) yildizlar.push({x: px, y: py, b: 0, f}); }
        }
        const ax = Math.round(G * .87), ay = GH - 60;   // çimin 60 px üstü: girişte görünür                // ay: hale, hilal, kraterler
        x.fillStyle = r('elmas-1'); x.globalAlpha = .5;
        for (let dy = -11; dy <= 11; dy++) for (let dx = -11; dx <= 11; dx++) if (dx * dx + dy * dy <= 121 && dx * dx + dy * dy > 49) x.fillRect(ax + dx, ay + dy, 1, 1);
        x.globalAlpha = 1;
        for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) {
          if (dx * dx + dy * dy > 36) continue;
          const golge = (dx - 3) * (dx - 3) + (dy + 1) * (dy + 1) <= 30;
          if (!golge) { x.fillStyle = r((dx * 3 + dy * 5) % 7 === 0 ? 'kum' : 'beyaz'); x.fillRect(ax + dx, ay + dy, 1, 1); }
        }
      } else {
        const gx = Math.round(G * .87), gy = GH - 60;                 // güneş: hale, ışınlar
        x.fillStyle = r('beyaz'); x.globalAlpha = .45;
        for (let dy = -12; dy <= 12; dy++) for (let dx = -12; dx <= 12; dx++) if (dx * dx + dy * dy <= 144 && dx * dx + dy * dy > 49) x.fillRect(gx + dx, gy + dy, 1, 1);
        x.globalAlpha = 1;
        x.fillStyle = r('altin-3');
        for (const [dx, dy] of [[-10, 0], [9, 0], [0, -10], [0, 9], [-7, -7], [6, -7], [-7, 6], [6, 6]]) x.fillRect(gx + dx, gy + dy, 2, 2);
        for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) {
          const d = dx * dx + dy * dy; if (d > 36) continue;
          x.fillStyle = r(d > 25 ? 'altin-2' : d > 9 ? 'altin-3' : 'fener'); x.fillRect(gx + dx, gy + dy, 1, 1);
        }
      }
      // uzak dağlar ve yakın tepeler ufukta (dünyadaki çim şeridinin arkasında kalır)
      const ufuk = GH - YUZEY + YUZEY - 4;
      for (let i = 0; i < G; i++) {
        const dag = Math.round(14 + 9 * puruz(i, 7, 23) + 5 * puruz(i, 8, 9)), tepe = Math.round(5 + 5 * puruz(i, 9, 17));
        x.fillStyle = r(gece ? 'kaya-1' : 'elmas-2'); x.globalAlpha = gece ? 1 : .55; x.fillRect(i, ufuk - dag, 1, dag); x.globalAlpha = 1;
        if (!gece && dag > 20) { x.fillStyle = r('beyaz'); x.fillRect(i, ufuk - dag, 1, Math.min(3, dag - 20)); }   // yalnız yüksek zirvelerde kar
        x.fillStyle = r(gece ? 'komur-2' : 'cim'); x.fillRect(i, ufuk - tepe, 1, tepe + 4);
        if (gece && hash(i, 33) < .03) { x.fillStyle = r('fener'); x.fillRect(i, ufuk - tepe + 2, 1, 1); }   // uzak köy ışıkları
      }
      this.gok = c; this.yildizlar = yildizlar; this.gece = gece;
    }
    gokCiz(x, oy) {
      if (!this.gok) return;
      const ust = oy + YUZEY - this.gok.height; if (oy + YUZEY <= 0) return;
      x.drawImage(this.gok, 0, ust);
      if (az.matches) return;
      const t = performance.now(), G = this.gok.width, GH = this.gok.height;
      if (this.gece) {
        for (const s of this.yildizlar) {                                 // parıldama
          const v = Math.sin(t / (500 + s.f * 900) + s.f * 40);
          if (v > .55) { x.fillStyle = S.renk(s.b ? 'fener' : 'beyaz'); x.fillRect(s.x, ust + s.y, 1, 1); if (s.b && v > .85) { x.fillRect(s.x - 2, ust + s.y, 5, 1); x.fillRect(s.x, ust + s.y - 2, 1, 5); } }
          else if (v < -.7 && !s.b) { x.fillStyle = S.renk('kaya-1'); x.fillRect(s.x, ust + s.y, 1, 1); }
        }
        const dongu = 9000, k = (t % dongu) / 900;                         // kayan yıldız: 9 sn'de bir, ~0,9 sn
        if (k < 1) {
          const n = Math.floor(t / dongu), sx = Math.round(hash(n, 61) * G * .7), sy = GH - 72 + Math.round(hash(n * 31 + 7, 62) * 20);
          for (let j = 0; j < 8; j++) {
            const px = Math.round(sx + k * 40 - j * 2), py = Math.round(ust + sy + k * 16 - j * .8);
            x.globalAlpha = (1 - j / 8) * (1 - k * .6); x.fillStyle = S.renk(j ? 'elmas-3' : 'beyaz'); x.fillRect(px, py, 1, 1);
          }
          x.globalAlpha = 1;
        }
      } else {
        for (let i = 0; i < 4; i++) {                                     // süzülen bulutlar
          const w = 14 + Math.floor(hash(i, 71) * 14), by = ust + GH - 22 - Math.round(hash(i * 13 + 5, 72) * 34);   // çimin 22-56 px üstü: her ekranda görünür
          const bx = Math.round(((hash(i, 73) * (G + 40) + t / (260 + i * 90)) % (G + 40)) - 30);
          x.fillStyle = S.renk('beyaz');
          x.fillRect(bx, by, w, 3); x.fillRect(bx + 3, by - 2, w - 8, 2); x.fillRect(bx + 6, by - 4, Math.max(3, w - 14), 2); x.fillRect(bx + 2, by + 3, w - 4, 1);
          x.fillStyle = S.renk('kum'); x.fillRect(bx + 1, by + 3, w - 2, 1);
        }
        for (let i = 0; i < 3; i++) {                                     // kuşlar
          const bx = Math.round(((hash(i, 81) * G + t / 90) % (G + 20)) - 10), by = ust + GH - 30 - i * 7, kanat = Math.floor(t / 220 + i) % 2;
          x.fillStyle = S.renk('kaya-1');
          x.fillRect(bx, by, 1, 1); x.fillRect(bx - 1, by - kanat, 1, 1); x.fillRect(bx + 1, by - kanat, 1, 1); x.fillRect(bx - 2, by - 1 + kanat, 1, 1); x.fillRect(bx + 2, by - 1 + kanat, 1, 1);
        }
      }
    }
    /** Dar ekranda dünya ekrandan geniştir: kuyu ortada kalsın diye yatay kaydırma. */
    ox() { return Math.min(0, Math.floor((this.sutun - this.DW) / 2)); }
    /** Sahne üstü HTML katmanı: sağda derinlik cetveli, solda katman notları, inişte kademe çizgileri.
        Dünya koordinatında bir kez kurulur; her karede yalnız dikey kaydırılır (ucuz). */
    cetvelKur() {
      const c = this.cetvel; if (!c || !this.olcek || this.KX === undefined) return;
      this.cetvelOlcek = this.olcek;
      const o = this.olcek, px = m => Math.round(yDunya(m) * o) + 'px';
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
        return '<div class="k-cizgi k-' + t + (t === this.kademe.hedef ? ' hedef' : '') + (this.kamera >= m - .5 ? ' gecti" data-calindi="1' : '') + '" data-m="' + m + '" style="top:' + Math.round(yDunya(m) * o) + 'px"><span><b>' + ad + ' · </b>+' + sayi(p * 10) + ' m</span></div>';
      }).join('');
    }
    /** Arayüz katmanları arasında kalan boşluk (tuval satırı cinsinden). */
    bosluk(giris = this.giris) {
      const ust = giris ? document.querySelector('.acilis-ust') : null, alt = document.querySelector(giris ? '.acilis-alt' : '#oyun');
      const tam = !giris && alt && alt.classList.contains('tam');
      const a = ust ? ust.getBoundingClientRect().bottom : 0, b = !tam && alt && alt.getClientRects().length ? alt.getBoundingClientRect().top : innerHeight;
      const vv = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--vv-y')) || 0;   // klavye kayması (iOS)
      return [a / this.olcek, Math.max(a, b - vv) / this.olcek];
    }
    ofset() {
      // Giriş: yalnız yüzey ve üstü görünür (çim ekranın altında). Oyun: kafes, üst kenarla oyun paneli arasında ortalanır.
      // "Başla"da gecis 0 -> 1: kamera girişten oyun konumuna yumuşakça iner.
      const [ust, alt] = this.bosluk(false), dunyaKafes = this.kafesY(this.kamera);
      const oyunOy = Math.round((ust + alt) / 2 - 16 - dunyaKafes);
      if (this.giris) { const girisOy = this.satir - YUZEY - 3; return Math.round(girisOy + (oyunOy - girisOy) * this.gecis); }
      return oyunOy;
    }
    ciz() {
      if (!this.dunya || !this.sutun) return;
      const x = this.x, sutun = this.sutun, satir = this.satir; x.imageSmoothingEnabled = false;
      const ox = this.ox(), oy = this.ofset() + (this.sars || 0);
      if (this.arka && satir - oy > this.dunya.height - 8) { this.tamamla(); return; }   // arkadaki üretim bitmeden derine inildi: hemen bitir (sonunda ciz çağrılır)
      this.gokCiz(x, oy);
      const y0 = Math.max(0, -oy), hy = Math.max(0, Math.min(this.dunya.height - y0, satir - Math.max(0, oy)));
      if (hy) x.drawImage(this.dunya, 0, y0, this.DW, hy, ox, Math.max(0, oy), this.DW, hy);
      if (hy && this.hiz > 2) {           // hareket bulanıklığı: dünya hızla yukarı akarken arkasında silik izler
        const adim = Math.max(1, Math.min(6, Math.round(this.hiz * .7))), n = this.hiz > 3.5 ? 3 : 2;
        x.save(); for (let i = 1; i <= n; i++) { x.globalAlpha = .2 / i; x.drawImage(this.dunya, 0, y0, this.DW, hy, ox, Math.max(0, oy) + adim * i, this.DW, hy); } x.restore();
      }
      const alt = Math.max(0, oy) + hy; if (alt < satir) { x.fillStyle = S.renk('magma-1'); x.fillRect(0, alt, sutun, satir - alt); }
      this.dumanCiz(x, ox, oy);
      const isciVar = this.iscileriCiz(ox, oy);
      // hızlı inişte kafes kılavuz raylarında hafifçe titrer
      const titre = this.hiz > 1.6 && Math.random() < Math.min(.6, this.hiz * .15) ? (Math.random() < .5 ? -1 : 1) : 0;
      const kx = ox + this.KX + 14 + titre, ky = this.kafesY(this.kamera) + oy, makara = Math.max(0, oy + 6);
      const halatBoy = Math.max(0, ky + 1 - makara);                                                    // örgülü çelik halat
      // halat titreşimi: hızlanınca ortası yana salınır (uçlar sabit)
      const salin = this.hiz > .6 ? Math.min(2, this.hiz * .5) * Math.sin(performance.now() / 70) : 0;
      const hx = y => kx + 11 + Math.round(salin * Math.sin(Math.PI * Math.min(1, Math.max(0, (y - makara) / Math.max(1, halatBoy)))) - titre * (y - makara) / Math.max(1, halatBoy));
      x.fillStyle = S.renk('kaya-1'); for (let y = makara; y < makara + halatBoy; y += 4) x.fillRect(hx(y), y, 2, Math.min(4, makara + halatBoy - y));
      x.fillStyle = S.renk('kaya-3'); for (let y = makara + ((makara + this.halatFaz()) & 1); y < makara + halatBoy; y += 2) x.fillRect(hx(y) + ((y >> 1) & 1), y, 1, 1);
      // kafes Kazım katmanında iki kat çözünürlükte çizilir (kazim.js)
      // Kazım ve kafesin ön çubukları ayrı katmanda, iki kat çözünürlükte (kazim.js): tuvalin üstünde, kafesle aynı koordinatta
      if (this.kz) { this.kz.yerlestir(kx * this.olcek, ky * this.olcek, this.olcek); this.kz.ciz(this.durum, this.kare); }
      if (this.cevher) {
        const c = this.cevher; S.ciz(x, S.CEVHER[c.tur], kx + 2, ky - 14 - c.yuk, 'cevher-' + c.tur);
        if (this.kare % 2) { x.fillStyle = S.renk('fener'); x.fillRect(kx + 1, ky - 16 - c.yuk, 1, 1); x.fillRect(kx + 19, ky - 6 - c.yuk, 1, 1); }
      }
      for (const p of this.parcalar) { x.fillStyle = S.renk(p.t); x.fillRect(Math.round(p.x + ox), Math.round(p.y + oy), 1, 1); }
      if (this.efekt) for (const p of this.efekt) if (p.tur === 'toz') {   // geçen toz: hızla orantılı dikey çizgi
        x.fillStyle = S.renk(p.renk); x.fillRect(Math.round(p.x + ox), Math.round(p.y + oy), 1, Math.max(1, Math.min(6, Math.round(this.hiz * 1.5))));
      }

      // ── Kafa lambası: derinlikle karanlaşan ortam; lamba çevresinde düşüşlü ışık, kazı yönünde koni.
      //    Karanlık ayrı bir katmanda üretilir: destination-out ana tuvali delerdi.
      const kar = Math.min(.86, Number(getComputedStyle(document.documentElement).getPropertyValue('--karanlik')) * Math.min(1.7, this.kamera / 2300));
      const lx = kx + 11, ly = ky + 9, R = 30, UZ = 74;
      if (kar > .02) {
        const kt = this.karanlik || (this.karanlik = document.createElement('canvas'));
        if (kt.width !== sutun || kt.height !== satir) { kt.width = sutun; kt.height = satir; }
        const g = kt.getContext('2d');
        g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over';
        g.clearRect(0, 0, sutun, satir);
        g.fillStyle = `rgba(0,0,0,${kar})`; g.fillRect(0, 0, sutun, satir);
        g.globalCompositeOperation = 'destination-out';
        const daire = g.createRadialGradient(lx, ly, 1, lx, ly, R);
        daire.addColorStop(0, 'rgba(0,0,0,1)'); daire.addColorStop(.55, 'rgba(0,0,0,.85)'); daire.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = daire; g.beginPath(); g.arc(lx, ly, R, 0, 6.283); g.fill();
        const koni = g.createLinearGradient(lx, 0, lx + UZ, 0);
        koni.addColorStop(0, 'rgba(0,0,0,.85)'); koni.addColorStop(.5, 'rgba(0,0,0,.5)'); koni.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = koni; g.beginPath(); g.moveTo(lx, ly - 3); g.lineTo(lx + UZ, ly - UZ / 3.2); g.lineTo(lx + UZ, ly + UZ / 3.2); g.lineTo(lx, ly + 3); g.closePath(); g.fill();
        for (const L of this.isiklar) {                                  // duvar ve galeri fenerleri
          const sx = L.x + ox, sy = L.y + oy; if (sy < -L.r || sy > satir + L.r) continue;
          const gr = g.createRadialGradient(sx, sy, 1, sx, sy, L.r);
          gr.addColorStop(0, 'rgba(0,0,0,.95)'); gr.addColorStop(.5, 'rgba(0,0,0,.6)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = gr; g.beginPath(); g.arc(sx, sy, L.r, 0, 6.283); g.fill();
        }
        x.drawImage(kt, 0, 0);
        if (isciVar) {   // işçi katmanı da aynı karanlıkla örtülür (yalnız işçi piksellerinde)
          const g = this.icx; g.save(); g.globalCompositeOperation = 'source-atop'; g.imageSmoothingEnabled = false;
          g.drawImage(kt, 0, 0, kt.width * 2, kt.height * 2); g.restore();
        }
        // hüzmenin içindeki sıcak toz (madencinin üstünü örtmesin diye yalnız koni, zayıf)
        x.save(); x.globalCompositeOperation = 'lighter';
        const toz = x.createLinearGradient(lx, 0, lx + UZ, 0);
        toz.addColorStop(0, 'rgba(255,242,168,0)'); toz.addColorStop(.35, 'rgba(255,242,168,.1)'); toz.addColorStop(1, 'rgba(255,242,168,0)');
        x.fillStyle = toz; x.globalAlpha = Math.max(.4, kar);
        x.beginPath(); x.moveTo(lx + 8, ly - 2); x.lineTo(lx + UZ, ly - UZ / 3.6); x.lineTo(lx + UZ, ly + UZ / 3.6); x.lineTo(lx + 8, ly + 2); x.closePath(); x.fill();
        x.restore();
      }
      // ── Işıldayan damarlar ve magma karanlığın üstünden sızar ──
      if (hy && kar > .05 && this.parilti) {
        x.save(); x.globalCompositeOperation = 'lighter'; x.globalAlpha = .38 + .14 * (this.kare % 2);
        x.drawImage(this.parilti, 0, y0, this.DW, hy, ox, Math.max(0, oy), this.DW, hy);
        x.restore();
      }
      // ── Ray kıvılcımları: karanlığın üstünde, parlak ──
      if (this.efekt && this.efekt.length) {
        x.save(); x.globalCompositeOperation = 'lighter';
        for (const p of this.efekt) if (p.tur === 'kivilcim') {
          x.globalAlpha = Math.min(1, p.omur / 8); x.fillStyle = S.renk(p.renk);
          const px = Math.round(p.x + ox), py = Math.round(p.y + oy); x.fillRect(px, py, 1, 1);
          if (p.omur > 10) { x.globalAlpha *= .5; x.fillRect(px - Math.sign(p.vx), py + 1, 1, 1); }   // kısa kuyruk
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
          x.fillRect(px, Math.floor(Math.random() * satir), 1, L);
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

  function girisGuncelle() {
    const t = bugun(), r = kayitOku('daily', t), s = istatistik(), b = $('giris-basla');
    b.textContent = r && r.bitti ? 'Sonucu Gör' : r ? 'Devam Et' : 'Kazmaya Başla';
    $('giris-gun').textContent = t < BASLANGIC ? 'İlk kazı ' + tarihYaz(BASLANGIC) + ' günü başlıyor' : '#' + (gunFarki(BASLANGIC, t) + 1) + ' · ' + tarihYaz(t);
    $('giris-istat').innerHTML = s.oynanan ? '<span>Seri <b>' + s.seri + '</b></span><span>En derin <b>' + sayi(s.enDerin) + ' m</b></span><span>Cevher <b>' + s.cevher + '</b></span>' : '<span>7 soru · 25 saniye · nadir cevap daha derine</span>';
  }

  // ── Süre fitili: piksel dinamit, kısalan fitil, son 5 sn kıvılcım ──
  class Fitil {
    constructor(tuval) { this.c = tuval; this.oran = 1; this.kare = 0; }
    ciz() {
      const olc = innerWidth >= 700 ? 3 : 2, gen = Math.max(60, Math.floor(this.c.clientWidth / olc) || 120);
      this.c.width = gen; this.c.height = 16; this.c.style.height = 16 * olc + 'px';
      const x = this.c.getContext('2d'); x.imageSmoothingEnabled = false; x.clearRect(0, 0, gen, 16);
      S.ciz(x, S.DINAMIT, 0, 0, 'dinamit');
      const uz = Math.round((gen - 16) * this.oran);
      x.fillStyle = S.renk('ahsap-2'); x.fillRect(5, 1, 1, 1);
      for (let i = 0; i < uz; i++) { x.fillStyle = S.renk(i % 4 < 2 ? 'ahsap-2' : 'ahsap-1'); x.fillRect(8 + i, 1 + (i % 6 < 3 ? 0 : 1), 1, 1); }
      if (this.oran > 0) S.ciz(x, S.KIVILCIM[this.kare % 2], 6 + uz, 0, 'kivilcim-' + (this.kare % 2));
    }
  }

  // ── Yardımcı arayüz ──
  /** Cevher ikonu: büyükte 32x32 asıl çizim (tam sayı ölçek), küçükte yumuşak küçültülmüş kopya. */
  /** Ekranda cevaplar büyük harfle başlar (Türkçe: i -> İ, ı -> I); veri ve eşleşme değişmez. */
  const buyukIlk = t => { const s = String(t ?? ''); const i = s.search(/\p{L}/u); return i < 0 ? s : s.slice(0, i) + s[i].toLocaleUpperCase('tr-TR') + s.slice(i + 1); };
  /** Arama: büyük/küçük harf ve aksan duyarsız (ı/i, ş/s, ç/c, ğ/g, ö/o, ü/u, â/a) */
  const aramaKatla = t => String(t).toLocaleLowerCase('tr-TR').replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
  function cevherTuval(tur, olcek = 2) {
    const px = 16 * olcek, boy = px >= 32 ? 32 : Math.max(12, Math.round(px)), c = document.createElement('canvas');
    c.width = c.height = boy; c.className = boy === 32 ? 'piksel' : '';
    c.getContext('2d').drawImage(S.cevher(tur, boy), 0, 0);
    c.style.width = c.style.height = px + 'px'; c.setAttribute('aria-hidden', 'true'); return c;
  }
  function ikonlar() {
    document.querySelectorAll('[data-ikon]').forEach(img => { img.src = S.png(S.IKONLAR[img.dataset.ikon], 3); });
    document.querySelectorAll('[data-yildiz]').forEach(k => k.replaceChildren(yildiz(Number(k.dataset.yildiz || 2))));
    document.querySelectorAll('[data-cevher]').forEach(k => { k.replaceChildren(cevherTuval(k.dataset.cevher, Number(k.dataset.olcek || 2))); });
  }
  let toastZaman;
  function toast(m) { const t = $('toast'); t.textContent = m; t.classList.add('acik'); clearTimeout(toastZaman); toastZaman = setTimeout(() => t.classList.remove('acik'), 2200); }
  let sonEkran = null;
  function goster(id) {
    ['oyun-ekran', 'aciklama-ekran', 'sonuc-ekran', 'arsiv-ekran', 'mesaj-ekran'].forEach(e => $(e).classList.toggle('gizli', e !== id));
    $('oyun').classList.toggle('tam', id === 'sonuc-ekran');
    $('oyun').classList.toggle('acik', id === 'aciklama-ekran');
    document.documentElement.classList.toggle('oyunda', id === 'oyun-ekran' || id === 'aciklama-ekran');   // köşe göstergeleri
    const oynaniyor = (id === 'oyun-ekran' || id === 'aciklama-ekran') && !!oturum && !oturum.view.done;
    document.documentElement.classList.toggle('kilitli', oynaniyor);
    // Seçimi yalnız ekran değişince ve yazma kutusu odakta değilken temizle: Safari/iOS'ta kutudaki imleci de siler, klavye kapanır
    const yaziyor = document.activeElement && document.activeElement.matches && document.activeElement.matches('input,textarea');
    if (oynaniyor && sonEkran !== id && !yaziyor) try { getSelection().removeAllRanges(); } catch { /* yok say */ }
    if (sonEkran !== id) { $('oyun').scrollTop = 0; $('sonuc-ekran').scrollTop = 0; }
    requestAnimationFrame(() => sahne && sahne.ciz());   // panel yüksekliği değişti: sahne yeniden ortalanır
    sonEkran = id;
  }
  function bildir(m, hata) { const g = $('geri-bildirim'); g.textContent = m; g.classList.toggle('hata', !!hata); }

  // ── Oturum ──
  async function ac(mod, tarih) {
    durdurSure();
    if (!API) { mesaj('Oyun sunucusuna bağlanılamadı. Sayfayı yenileyip yeniden dene.'); return; }
    if (tarih < BASLANGIC) { mesaj('Zibilyon ' + tarihYaz(BASLANGIC) + ' günü başlıyor. Kazmanı hazırla!'); return; }
    kayit = kayitOku(mod, tarih);
    try {
      let s;
      try { s = kayit ? await API.open({token: kayit.token}) : null; } catch { s = null; }
      if (!s) { s = await API.open({mode: mod, date: tarih}); kayit = {surum: 1, mod, tarih, ilerle: 0, basla: {}}; }
      oturum = s; kayit.token = s.token; kayitYaz(kayit);
      sahne.kademeKapat(); sahne.kamera = oturum.view.done && kayit.ilerle >= SORU ? 0 : oturum.view.derinlik; sahne.bekleme();
      ciz();
    } catch (e) { mesaj(e.message || 'Oyun açılamadı.'); }
  }
  function mesaj(m) { $('mesaj-metin').textContent = m; goster('mesaj-ekran'); }
  function bitenSayisi(v) { return v.sorular.filter(q => q.durum === 'kabul' || q.durum === 'sure').length; }

  // Derinlik sayacı: yeni değere doğru sayarak çıkar (hareket azaltmada anında).
  let derinlikSon = 0, derinlikZaman = null;
  function derinlikYaz(hedef) {
    const el = $('derinlik'); if (!el) return;
    clearInterval(derinlikZaman);
    const bitir = () => { derinlikSon = hedef; el.textContent = sayi(hedef) + ' m'; };
    if (az.matches || derinlikSon === hedef) { bitir(); return; }
    const bas = derinlikSon, t0 = performance.now(), sure = 650;
    derinlikZaman = setInterval(() => {
      const k = Math.min(1, (performance.now() - t0) / sure);
      if (k >= 1) { clearInterval(derinlikZaman); bitir(); return; }
      el.textContent = sayi(Math.round((bas + (hedef - bas) * k) / 10) * 10) + ' m';
    }, 55);
  }

  function ciz() {
    const v = oturum.view;
    derinlikYaz(v.derinlik);
    if (v.done) { if (kayit.ilerle < SORU) { kayit.ilerle = SORU; kayitYaz(kayit); } sonuc(); return; }   // bitince ara ekran yok
    if (bitenSayisi(v) > kayit.ilerle) { aciklama(v.sorular[kayit.ilerle]); return; }
    soruGoster(v.sorular[v.aktif]);
  }

  /** Yedi soruluk ilerleme şeridi: biten sorular katman renginde, oynanan yanıp söner. */
  function ilerleme(v, el) {
    el.replaceChildren();
    v.sorular.forEach((q, i) => {
      const p = document.createElement('i');
      p.className = q.cevap ? 'k-' + q.cevap.katman : q.durum === 'sure' ? 'bos' : i === v.aktif ? 'simdi' : '';
      el.append(p);
    });
    el.setAttribute('aria-label', bitenSayisi(v) + ' / ' + SORU + ' soru bitti');
  }
  function soruGoster(q) {
    goster('oyun-ekran');
    $('soru-no').textContent = (q.s + 1) + '/' + SORU + (oturum.view.mode === 'archive' ? ' · Arşiv: ' + tarihYaz(oturum.view.date) : '');
    ilerleme(oturum.view, $('ilerleme')); ilerleme(oturum.view, $('hud-ilerleme')); $('hud-soru').textContent = 'SORU ' + (q.s + 1) + '/' + SORU;
    $('soru').textContent = q.metin;
    // Yanlış tahminler kutunun altında listelenmez (kullanıcı kararı); geri bildirim satırı yeterli
    const girdi = $('cevap'); girdi.disabled = false; $('kaz').disabled = false;
    // Kutu yalnız yeni soruya geçerken temizlenir; yeniden çizimde oyuncunun yazdığı silinmez
    if (sonGosterilen !== q.s) { bildir(''); sonGosterilen = q.s; girdi.value = ''; }
    // Süre yalnız oyuncu gerçekten soruyu görürken işler: ara sayfa ya da bir pencere açıkken başlamaz.
    if (!hazir()) { durdurSure(); fitil.oran = 1; $('fitil-sn').textContent = SURE; fitil.ciz(); bekleyenSoru = q; return; }
    bekleyenSoru = null;
    if (!kayit.basla[q.s]) { kayit.basla[q.s] = Date.now() + HAZIRLIK * 1000; kayitYaz(kayit); }   // fitil HAZIRLIK sn sonra yanar
    baslatSure(q.s);
    girdi.focus({preventScroll: true});      // yeni soru doğrudan yazma modunda gelir (telefonda klavye açılır)
  }

  function kalan(s) { return Math.max(0, Math.min(SURE, SURE - (Date.now() - kayit.basla[s]) / 1000)); }
  const hazirlikKalan = s => Math.max(0, (kayit.basla[s] - Date.now()) / 1000);
  /** Hazırlık (3-2-1) sırasında kutu odakta kalır (telefonda klavye açık kalsın) ama yazı kabul etmez; Kaz tuşu kapalı */
  let hazirlikta = false;
  function hazirlikAyarla(acik) {
    if (hazirlikta === acik) return; hazirlikta = acik;
    const g = $('cevap'); g.classList.toggle('hazirlikta', acik); g.setAttribute('aria-readonly', String(acik));
    g.placeholder = acik ? 'Soruyu oku…' : 'Cevabını yaz…';
    if (acik) g.value = ''; if (!bekliyor) $('kaz').disabled = acik;
  }
  function baslatSure(s) {
    durdurSure();
    const tik = () => {
      const h = hazirlikKalan(s);
      $('fitil').classList.toggle('hazir', h > 0); hazirlikAyarla(h > 0);
      if (h > 0) {   // hazırlık: fitil tam, yanmıyor; sayaç 3-2-1
        fitil.oran = 1; fitil.ciz(); const n = Math.ceil(h);
        $('fitil-sn').textContent = n; $('fitil').setAttribute('aria-label', 'Süre ' + n + ' saniye sonra başlıyor');
        if (n !== sonHazir) { sonHazir = n; Ses.hazirlik(n); }
        return;
      }
      if (sonHazir !== 0) { sonHazir = 0; $('fitil').setAttribute('aria-label', 'Kalan süre'); }
      const k = kalan(s); fitil.oran = k / SURE; fitil.kare++;
      $('fitil-sn').textContent = Math.ceil(k);
      $('fitil').classList.toggle('son5', k <= 5 && k > 0);
      fitil.ciz();
      const sn = Math.ceil(k);   // son 5 saniye: her yeni saniyede bir geri sayım tıkı
      if (sn <= 5 && sn > 0 && sn !== sonSayim) { sonSayim = sn; Ses.geriSayim(sn); }
      if (k <= 0) { durdurSure(); Ses.patlama(); sonYaziSakla(s); pas(s); }
    };
    let sonSayim = Math.ceil(kalan(s)) <= 5 ? Math.ceil(kalan(s)) : null;   // yenilemede o saniyeyi yeniden çalma
    let sonHazir = hazirlikKalan(s) > 0 ? null : 0;
    tik(); sureZaman = setInterval(tik, 250);
  }
  /** Süre dolarken kutuda kalan (gönderilmemiş) yazı: sonuç ekranında boş kazının yerine tırnak içinde gösterilir */
  function sonYaziSakla(s) {
    const t = ($('cevap').value || '').trim().slice(0, 60); if (!t || !kayit) return;
    kayit.sonYazi = {...(kayit.sonYazi || {}), [s]: t}; kayitYaz(kayit);
  }
  function durdurSure() { clearInterval(sureZaman); sureZaman = null; $('fitil') && $('fitil').classList.remove('son5', 'hazir'); $('cevap') && hazirlikAyarla(false); }

  async function hamle(m, hedef) {
    if (bekliyor) return null; bekliyor = true; $('kaz').disabled = true;
    try { const v = await API.move(oturum, m); void hedef; kayit.token = oturum.token; kayitYaz(kayit); return v; }
    catch (e) { bildir(e.message || 'Bir sorun oldu, yeniden dene.', true); return null; }
    finally { bekliyor = false; $('kaz').disabled = false; }
  }

  async function gonder(ev) {
    ev && ev.preventDefault();
    const v = oturum && oturum.view; if (!v || v.done || bekliyor) return;
    const s = v.aktif, girdi = $('cevap'), t = girdi.value.trim();
    // Dokunma anının içinde (ilk await'ten önce) odak kutuda kalsın: telefonda klavye kapanmaz, yanlışta yeniden dokunmak gerekmez
    girdi.focus({preventScroll: true});
    Ses.uyandir();
    if (hazirlikta) return;   // 3-2-1 bitmeden gönderilemez
    if (!t) { bildir('Önce bir cevap yaz.', true); return; }
    if (kalan(s) <= 0) return;
    Ses.tik();
    const yeni = await hamle({s, t}, girdi); if (!yeni) return;
    const q = yeni.sorular[s];
    if (q.durum === 'kabul') {
      durdurSure(); girdi.disabled = true;
      // Yazma kutusu hemen kalkar; ortada cevap ve katmanı gösteren etiket çıkar, kafesle birlikte iner
      girdi.blur(); bildir(''); $('oyun').classList.add('iniyor');
      etiketGoster(q.cevap);
      const bas = sahne.kamera;
      await sahne.kaz(q.cevap.katman);
      sahne.kademeAc(bas, q.cevap.cevher ? 'zibilyon' : q.cevap.katman);
      await sahne.in(yeni.derinlik);
      etiketGizle();
      if (yeni.done) await yuzeyeCik(q);
      $('oyun').classList.remove('iniyor');
      ciz();
    } else if (q.durum === 'sure') {           // deneme hakkı bitti
      durdurSure(); sahne.silk(); ciz();
    } else {
      const son = q.denemeler[q.denemeler.length - 1];
      if (son.tur === 'oneri') {                  // yazım hatası: öneri kutuya gelir, Enter'la gönderilir
        Ses.oneri(); bildir('Bunu mu demek istedin: ' + buyukIlk(son.oneri) + '?'); girdi.value = son.oneri; girdi.focus({preventScroll: true});
        try { girdi.setSelectionRange(son.oneri.length, son.oneri.length); } catch { /* yok say */ }
        soruGoster(q); return;
      }
      Ses.yanlis(); bildir(son.mesaj || 'Bunu bilemedik, başka dene.', true);
      girdi.classList.remove('salla'); void girdi.offsetWidth; girdi.classList.add('salla');
      // Yanlış cevap kutudan silinir; birden çok cevaba uyan (belirsiz) yazımda metin kalır, oyuncu tamamlar
      if (son.belirsiz) girdi.select(); else girdi.value = '';
      soruGoster(q);
      if (document.activeElement !== girdi) girdi.focus({preventScroll: true});   // yazma modu açık kalır, yeniden dokunmak gerekmez
    }
  }

  let pasSoru = -1;
  async function pas(s) {
    // Süre dolunca yalnız BİR pas gönderilir (birden çok zamanlayıcı ya da yenileme tekrar göndermesin)
    if (pasSoru === s || !oturum || oturum.view.aktif !== s || oturum.view.sorular[s].durum !== 'oyunda') return;
    pasSoru = s;
    const yeni = await hamle({s, pas: true}, $('cevap'));
    if (!yeni) { pasSoru = -1; setTimeout(() => oturum.view.aktif === s && pas(s), 2000); return; }
    sahne.silk(); bildir('Fitil söndü.');
    if (yeni.done) { $('oyun').classList.add('iniyor'); await bekle(500); await yuzeyeCik(yeni.sorular[s]); $('oyun').classList.remove('iniyor'); }
    ciz();
  }

  // Kazı sonrası başlık: cevabın nadirliği. "Zibilyonda bir" katman değil, her sorunun TEK cevabıdır: günün cevheri.
  const UNVAN_KAT = {komur: 'SIRADAN', demir: 'FAZLA ZEKİCE', gumus: 'NADİR', altin: 'ÇOK NADİR', elmas: 'ÇOK DERİN'};
  let sonKartSesi = null;
  const SOZ = {komur: 'Herkesin ilk aklına gelen.', demir: 'Zekice sandın; ama herkes de böyle düşündü.', gumus: 'Az kişinin aklına gelir. Sağlam kazı.',
    altin: 'Gerçekten nadir. Güzel çıkardın!', elmas: 'Neredeyse kimsenin aklına gelmez!'};
  // Zibilyonda bir = zümrüt: metin içi küçük zümrüt simgesi (yıldız ya da "cevher" simgesi kullanılmaz)
  const yildiz = (olcek = 2) => { const c = cevherTuval('zumrut', olcek * .6); c.classList.add('zumrut-ikon'); return c; };
  const ogeYap = (etiket, sinif, metin) => { const e = document.createElement(etiket); if (sinif) e.className = sinif; if (metin !== undefined) e.textContent = metin; return e; };
  function aciklama(q) {
    goster('aciklama-ekran');
    if (sonKartSesi !== q.s + '-' + oturum.view.date) { sonKartSesi = q.s + '-' + oturum.view.date; if (q.cevap) Ses.kart(q.cevap.katman, q.cevap.cevher); }
    const k = $('aciklama-kart'); k.replaceChildren();
    const ust = ogeYap('p', 'soru-ust'); ust.append(ogeYap('span', 'soru-no', (q.s + 1) + '/' + SORU), ogeYap('span', 'ilerleme'), ogeYap('span', 'derinlik', sayi(oturum.view.derinlik) + ' m'));
    ilerleme(oturum.view, ust.querySelector('.ilerleme')); ilerleme(oturum.view, $('hud-ilerleme'));   // üstteki ilerleme cevabın rengini hemen alsın
    const orta = ogeYap('div', 'acik-orta');
    if (q.cevap) {
      const gem = q.cevap.cevher;
      orta.append(cevherTuval(gem ? 'zumrut' : q.cevap.katman, 4), ogeYap('p', 'acik-katman k-' + q.cevap.katman + (gem ? ' zibilyon' : ''), gem ? 'ZİBİLYONDA BİR' : UNVAN_KAT[q.cevap.katman]),
        ogeYap('p', 'acik-cevap', '“' + buyukIlk(q.cevap.ad) + '”'), ogeYap('p', 'acik-m', '+' + sayi(q.cevap.puan * 10) + ' m · ' + (gem ? 'Zümrüt' : KAT[q.cevap.katman] + ' katmanı')),
        ogeYap('p', 'acik-soz', gem ? 'Zibilyonda bir kişinin aklına gelir.' : SOZ[q.cevap.katman]));
      if (gem) { const r = ogeYap('p', 'cevher-rozet'); r.append('Zümrüdü buldun!'); orta.append(r); }
    } else {
      const denedi = (q.denemeler || []).length > 0;
      orta.append(ogeYap('p', 'acik-katman bos', 'BOŞ KAZI'), ogeYap('p', 'acik-cevap', '—'), ogeYap('p', 'acik-m', '+0 m'),
        ogeYap('p', 'acik-soz', q.mesaj || (denedi ? 'Denediklerinin hiçbiri tutmadı.' : 'Fitil söndü, süre bitti.')));
    }
    k.append(ust, orta);   // soru metni kartta tekrar yazılmaz
    const tus = $('devam'); tus.textContent = 'Daha derine ▼';
    tus.focus({preventScroll: true, focusVisible: false});   // Enter'la gelinse de odak çerçevesi çizilmesin
  }
    function devam() {
    kayit.ilerle = Math.min(SORU, kayit.ilerle + 1); kayitYaz(kayit); sahne.kademeKapat();
    sahne.bekleme(); ciz();
  }
  /** Kazı etiketi: kabul edilen cevap ve katmanı, ekranın ortasında piksel çerçeveli dikdörtgen içinde. */
  function etiketGoster(c) {
    const e = $('kazi-etiket'); e.className = 'kazi-etiket k-' + (c.cevher ? 'zibilyon' : c.katman); e.replaceChildren();
    const ust = ogeYap('span', 'ke-cevap', '“' + buyukIlk(c.ad) + '”');   // zümrüt de diğer katmanlar gibi simgesiz: alt satırda "ZÜMRÜT" yazar
    e.append(ust, ogeYap('span', 'ke-kat', (c.cevher ? 'ZÜMRÜT' : KAT[c.katman].toLocaleUpperCase('tr-TR')) + ' · +' + sayi(c.puan * 10) + ' m ▼'));
    e.hidden = false;
  }
  function etiketGizle() { $('kazi-etiket').hidden = true; }
  /** Son soru bitince: kısa bir not, kafes yüzeye çıkar; sonuç ekranı orada kendiliğinden açılır. */
  async function yuzeyeCik(q) {
    toast((q && q.cevap ? KAT[q.cevap.katman] + ' · +' + sayi(q.cevap.puan * 10) + ' m' : 'Boş kazı · 0 m') + ' · kazı bitti!');
    sahne.kademeKapat();
    if (az.matches) return;
    await bekle(700); sahne.durum = 'sevinc';
    await sahne.in(0, 4000);
    Ses.sonuc();
  }

  // ── Sonuç ──
  /** Kazı grafiği: her soru için yüzeyden sarkan, katman dokulu bir sütun; sütun boyu = sorunun puanı (en çok 100).
   *  Solda puan ekseni (0-25-50-75-100) ve kesikli kılavuz çizgileri; sütun altında sayı yazmaz. */
  function grafikTuval(sorular) {
    // Sütunlar ince (5 px), yuva 20 px. DERIN 48: her 25 puan 12 px. İkon ~11 px (3x tuvalde 32 px asıl çizim)
    // Yazılar 3x tuvale 2 kat (sütunlardan ince) çizilir: rakam 6x10 px, sütun 15 px genişlik
    const SUT = 5, YUVA = 20, SOL = 11, USTB = 6, DERIN = 48, IK = 11, OL = 3, ADIM = 25, YK = 2, yazilar = [];
    const gen = SOL + sorular.length * YUVA + 2, Y0 = USTB + 1, boy = Y0 + DERIN + IK + 2;
    const c = document.createElement('canvas'); c.width = gen; c.height = boy;
    const x = c.getContext('2d'), ikonlar = []; x.imageSmoothingEnabled = false;
    x.fillStyle = S.renk('kaya-1'); x.fillRect(0, 0, gen, boy);
    for (let p = 0; p <= 100; p += ADIM) {
      const y = Y0 + DERIN * p / 100, t = String(p);
      x.fillStyle = S.renk(p ? 'kaya-2' : 'kaya-3');
      for (let xx = SOL; xx < gen - 1; xx += 4) x.fillRect(xx, y, 2, 1);   // kesikli çizgi
      yazilar.push([t, (SOL - 2) * OL - (t.length * 4 - 1) * YK, Math.round((y + .5) * OL - 2.5 * YK)]);   // sağa yaslı eksen etiketi, çizgiyle ortalı
    }
    sorular.forEach((q, i) => {
      const orta = SOL + i * YUVA + YUVA / 2, sx = orta - Math.floor(SUT / 2), k = q.cevap ? q.cevap.katman : null;
      const p = k ? Math.max(0, Math.min(100, q.cevap.puan)) : 0;
      const no = String(i + 1);   // soru numarası üstte, sütunun tam ortasında
      yazilar.push([no, Math.round((sx + SUT / 2) * OL - (no.length * 4 - 1) * YK / 2), Math.round((Y0 * OL - 5 * YK) / 2)]);
      const uz = Math.round(DERIN * p / 100), ton = !k ? null : q.cevap.cevher ? ['zumrut-2', 'zumrut-1', 'zumrut-3'] : TON[k];   // zümrüt: katmanı ne olursa olsun yeşil sütun
      for (let yy = 0; yy < uz; yy++) for (let xx = 0; xx < SUT; xx++) {
        const n = .6 * puruz(xx + i * 40, yy, 2.5) + .4 * hash(xx * 7 + i * 131, yy * 3 + 17);
        x.fillStyle = S.renk(n < .55 ? ton[0] : n < .85 ? ton[1] : ton[2]); x.fillRect(sx + xx, Y0 + 1 + yy, 1, 1);
      }
      if (k) ikonlar.push([q.cevap.cevher ? 'zumrut' : k, orta, Y0 + 1 + uz]);
      else { x.fillStyle = S.renk('ui-soluk'); x.fillRect(orta - 3, Y0 + 3, 6, 1); }   // boş kazı: kısa çizgi
    });
    // Üç kat çözünürlük: zemin ve rakamlar 3x büyütülür, maden ikonları 32 px asıl çizimle (bulanık değil, küçük) eklenir
    const c2 = document.createElement('canvas'); c2.width = gen * OL; c2.height = boy * OL;
    const x2 = c2.getContext('2d'); x2.imageSmoothingEnabled = false; x2.drawImage(c, 0, 0, gen * OL, boy * OL);
    for (const [tur, ox, iy] of ikonlar) x2.drawImage(S.cevher(tur, 32), ox * OL - 16 + (SUT % 2 ? Math.floor(OL / 2) : 0), iy * OL);
    for (const [t, tx, ty] of yazilar) kucukYaz(x2, t, tx, ty, YK);
    return c2;
  }
  /** 3x5 rakamları k katı büyüklükte çizer (S.yaz'ın ölçekli hali; yüksek çözünürlüklü tuvalde ince yazı için) */
  function kucukYaz(ctx, metin, x, y, k) {
    const t = document.createElement('canvas'); t.width = metin.length * 4; t.height = 5;
    S.yaz(t.getContext('2d'), metin, 0, 0, 'ui-soluk');
    ctx.drawImage(t, x, y, t.width * k, t.height * k);
  }
  function paylasMetni(v) {
    // Zümrüt bulunan soru emoji değil, ayrı bir düz yazı karakteriyle (◆) gösterilir; katman karesi yerine geçer
    const zumrut = i => !!(v.sorular && v.sorular[i] && v.sorular[i].cevap && v.sorular[i].cevap.cevher);
    const bloklar = v.karot.map((t, i) => zumrut(i) ? ZUMRUT_KARAKTER : t ? EMOJI[t] : '⬜').join('');
    const puan = Number.isFinite(v.puan) ? v.puan : Math.round(v.derinlik / 10);   // sonuç ekranıyla aynı: puan, yanında derinlik
    return 'Zibilyon #' + v.no + ' ⛏️ ' + sayi(puan) + ' puan · -' + sayi(v.derinlik) + ' m\n' + bloklar + (v.cevher ? ' · ' + v.cevher + ' zümrüt' : '')   /* zümrüt sayısı: düz yazı, emoji yok */ + '\n' + ADRES;
  }
  function istatistikIsle(v) {
    if (v.mode !== 'daily' || kayit.islendi) return;
    const s = istatistik(), onceki = Math.max(s.enIyi, s.seri);
    s.oynanan++; s.seri = s.sonTarih && gunFarki(s.sonTarih, v.date) === 1 ? s.seri + 1 : 1; s.enIyi = Math.max(s.enIyi, s.seri);
    // Seri bir kostüm eşiğini ilk kez geçtiyse haber ver (kostüm kalıcı olarak kazanılır)
    const yeni = window.ZibilyonKazim ? Object.values(window.ZibilyonKazim.KOSTUMLER).find(k => k.seri > onceki && k.seri <= s.enIyi) : null;
    if (yeni) setTimeout(() => toast('Yeni kostüm kazandın: ' + yeni.ad + '! Menü → Kostümler'), 1200);
    s.sonTarih = v.date; s.enDerin = Math.max(s.enDerin, v.derinlik); s.cevher += v.cevher; s.toplam += v.derinlik;
    for (const t of v.karot) if (t) s.katman[t]++;
    try { localStorage.setItem('zibilyon.istatistik', JSON.stringify(s)); } catch { /* yok say */ }
    kayit.islendi = true; kayit.bitti = true; kayit.derinlik = v.derinlik; kayit.karot = v.karot; kayitYaz(kayit);
  }
  // Unvanlar katman sırasını izler (Demir "fazla zekice" olduğu için derinlik unvanı değildir).
  // Unvanlar SKORA göre (en çok 700); sınırlar 1 farkla; her unvan kendi katman renginde
  const UNVAN = [[150, '0–150', 'Kömür eşeleyen', 'Madenlerin çoğu orada kaldı.', 'komur'],
    [250, '151–250', 'Gümüş damarcı', 'Yavaş yavaş derinlere alışıyorsun.', 'gumus'],
    [350, '251–350', 'Altın avcısı', 'Güzel kazı, patronun mutlu olacak.', 'altin'],
    [445, '351–445', 'Elmas ustası', 'Sağlam kazı. Sıcaklığa dikkat et!', 'elmas'],
    [700, '446–700', 'Zibilyonda bir', 'Absürt.', 'zibilyon']];
  const unvanSec = p => { const i = UNVAN.findIndex(u => p <= u[0]); return i < 0 ? UNVAN.length - 1 : i; };
  let sonrakiZaman = null;
  /** Sonuç ekranının sonu: soru önerisi ve 1-5 puanlama (yalnız biten oyundan, kimliksiz).
   *  Puan seçilince hemen kaydedilmez: altında not alanı açılır; GÖNDER ile puan + not birlikte gider ve
   *  bundan sonra puan değiştirilemez (kayit.puanim yalnız başarılı gönderimden sonra yazılır). */
  let secilenPuan = null, secilenIcin = null, puanGonderiliyor = false;
  function kapanisKur() {
    const p = $('puanla'), gitti = !!kayit.puanim, sec = gitti ? kayit.puanim : secilenPuan; p.replaceChildren();
    for (let i = 1; i <= 5; i++) {
      const b = ogeYap('button', 'puan-tus' + (sec === i ? ' secili' : ''), String(i)); b.type = 'button';
      b.setAttribute('aria-pressed', String(sec === i)); b.setAttribute('aria-label', 'Bu kazıya ' + i + ' puan ver');
      b.disabled = gitti;
      b.addEventListener('click', () => {
        if (kayit.puanim || puanGonderiliyor) return;
        const ilk = secilenPuan === null; secilenPuan = i; kapanisKur(); Ses.dugme();
        if (ilk && matchMedia('(pointer: fine)').matches) $('puan-not').focus({preventScroll: true});   // dokunmatikte klavye kendiliğinden açılmasın
      });
      p.append(b);
    }
    p.classList.toggle('kilitli', gitti);
    $('puan-not-form').hidden = gitti || secilenPuan === null;
    $('puan-tesekkur').hidden = !gitti;
    $('puan-not-form').onsubmit = async e => {
      e.preventDefault();
      if (kayit.puanim || secilenPuan === null || puanGonderiliyor) return;
      puanGonderiliyor = true; const dugme = $('puan-not-form').querySelector('button'); dugme.disabled = true;
      const not = $('puan-not').value.trim();
      const ok = API.geriBildirim ? await API.geriBildirim(oturum, {tur: 'puan', deger: secilenPuan, ...(not ? {not} : {})}) : false;
      puanGonderiliyor = false; dugme.disabled = false;
      if (ok) { kayit.puanim = secilenPuan; kayitYaz(kayit); $('puan-not').value = ''; kapanisKur(); }
      else toast('Puanın kaydedilemedi; sonra yeniden dene.');
    };
    $('fikir-form').onsubmit = async e => {
      e.preventDefault(); const t = $('fikir').value.trim();
      if (t.length < 3) { toast('Biraz daha yaz.'); return; }
      const ok = API.geriBildirim ? await API.geriBildirim(oturum, {tur: 'fikir', metin: t}) : false;
      if (ok) { $('fikir').value = ''; toast('Teşekkürler! Fikrin bize ulaştı.'); } else toast('Gönderilemedi (oyun başına en çok 3 fikir).');
    };
  }
  function sonrakiYaz() {
    const el = $('sonraki'); clearInterval(sonrakiZaman);
    if (!oturum || oturum.view.mode !== 'daily') { el.textContent = ''; return; }
    const tik = () => {
      const hedef = Date.parse(bugun() + 'T00:00:00Z') + 864e5 - 108e5, k = Math.max(0, Math.floor((hedef - Date.now()) / 1000));
      el.replaceChildren('SONRAKİ KAZI ', ogeYap('b', '', [k / 3600, (k % 3600) / 60, k % 60].map(n => String(Math.floor(n)).padStart(2, '0')).join(':')));
    };
    tik(); sonrakiZaman = setInterval(() => { if ($('sonuc-ekran').classList.contains('gizli')) clearInterval(sonrakiZaman); else tik(); }, 1000);
  }
  // ── Günün dağılımı: "Bugünkü oyuncuların %X'inden iyisin"; sonuç ekranı açıkken dakikada bir yenilenir ──
  const KOVA = 250;   // grafik: 250 m'lik dilimler (0–7.000 m)
  /** "%62'sinden", "%40'ından": ek, sayının okunuşunun son kelimesine göre */
  function yuzdeEki(n) {
    const BIR = ["ından", "inden", "sinden", "ünden", "ünden", "inden", "sından", "sinden", "inden", "undan"];
    const ON = ["", "undan", "sinden", "undan", "ından", "sinden", "ından", "inden", "inden", "ından"];
    return n === 100 ? "ünden" : n % 10 ? BIR[n % 10] : n ? ON[n / 10] : BIR[0];
  }
  function bugunCiz(v, ist) {
    const kutu = $('bugun'); if (!kutu) return;
    const d = ist && ist.dagilim ? ist.dagilim : {}, benim = v.derinlik;
    const kendimDahil = v.mode === 'daily' && (d[benim] || 0) > 0;
    const toplam = ist ? ist.toplam : 0, digerleri = toplam - (kendimDahil ? 1 : 0);
    if (!ist) {   // veri yok: bölüm gizlenmez, durum yazılır
      $('bugun-yuzde').textContent = bugunBekliyor ? 'Günün dağılımı yükleniyor…' : 'Günün dağılımı şu an alınamadı.';
      $('bugun-alt').textContent = 'Bağlantı gelince burası kendiliğinden güncellenir.';
      $('bugun-tuval').hidden = true; kutu.hidden = false; return;
    }
    if (v.mode !== 'daily' && !toplam) { kutu.hidden = true; return; }
    $('bugun-tuval').hidden = false;
    let alt = 0; for (const [m, n] of Object.entries(d)) if (Number(m) < benim) alt += n;
    const gunluk = v.mode === 'daily', kim = gunluk ? 'Bugünkü oyuncuların' : 'O günkü oyuncuların';
    let baslik;
    if (digerleri <= 0) baslik = 'Bugün kazıyı bitiren ilk kişi sensin!';
    else {
      const y = Math.round(100 * alt / digerleri);
      baslik = y >= 100 ? kim + ' hepsinden iyisin!' : y <= 0 ? (gunluk ? 'Bugün herkes en az senin kadar derine kazdı.' : 'O gün herkes en az senin kadar derine kazdı.') : kim + ' %' + y + "'" + yuzdeEki(y) + ' iyisin';
    }
    $('bugun-yuzde').textContent = baslik;
    $('bugun-alt').textContent = gunluk
      ? (digerleri <= 0 ? 'Başkaları bitirdikçe burası güncellenir.' : 'Bugün ' + sayi(toplam) + ' kişi kazıyı bitirdi · gün boyunca güncellenir')
      : 'O gün ' + sayi(toplam) + ' kişi kazıyı bitirdi (arşiv oyunları sayılmaz)';
    // Piksel histogram: her sütun 250 m'lik dilim; senin dilimin altın renginde, üstünde ok
    const N = Math.floor(MAX_DERINLIK / KOVA) + 1, SG = 4, AR = 1, GEN = N * (SG + AR) - AR + 4, BOY = 44, TAB = 34;
    const say = new Array(N).fill(0); for (const [m, n] of Object.entries(d)) say[Math.min(N - 1, Math.floor(Number(m) / KOVA))] += n;
    const benimK = Math.min(N - 1, Math.floor(benim / KOVA)), enCok = Math.max(1, ...say);
    const c = $('bugun-tuval'); c.width = GEN; c.height = BOY; const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
    x.fillStyle = S.renk('kaya-1'); x.fillRect(0, 0, GEN, BOY);
    x.fillStyle = S.renk('kaya-2'); x.fillRect(0, TAB + 1, GEN, 1);
    say.forEach((n, i) => {
      const h = n ? Math.max(1, Math.round((TAB - 6) * n / enCok)) : 0, sx = 2 + i * (SG + AR);
      if (h) { x.fillStyle = S.renk(i === benimK ? 'altin-2' : 'kaya-3'); x.fillRect(sx, TAB + 1 - h, SG, h); }
      if (i === benimK) { x.fillStyle = S.renk('altin-3'); x.fillRect(sx, TAB - h - 4, SG, 1); x.fillRect(sx + 1, TAB - h - 3, 2, 1); }
    });
    S.yaz(x, '0', 2, TAB + 4, 'kaya-3'); S.yaz(x, '3500', 2 + Math.floor(N / 2) * (SG + AR) - 5, TAB + 4, 'kaya-3'); S.yaz(x, '7000', GEN - 17, TAB + 4, 'kaya-3');
    c.setAttribute('aria-label', baslik + '. Dağılım: ' + say.map((n, i) => n ? sayi(i * KOVA) + ' m: ' + n : '').filter(Boolean).join(', '));
    kutu.hidden = false;
  }
  let bugunZaman = null, bugunBekliyor = false, bugunSon = null;
  async function bugunYukle(v) {
    const ist = API.istatistik ? await API.istatistik(v.date) : null;
    bugunBekliyor = false;
    if (!oturum || oturum.view.date !== v.date || sonEkran !== 'sonuc-ekran') return;
    if (ist) { bugunSon = ist; bugunCiz(v, ist); } else if (!bugunSon) bugunCiz(v, null);   // önceki veri varsa onu koru
  }
  function bugunBaslat(v) {
    clearInterval(bugunZaman); bugunSon = null; bugunBekliyor = true;
    if (oturum.istatistik && oturum.istatistik.tarih === v.date) { bugunSon = oturum.istatistik; bugunCiz(v, bugunSon); }   // bitiş yanıtındaki taze dağılım
    else bugunCiz(v, null);
    bugunYukle(v);
    bugunZaman = setInterval(() => { if (!document.hidden && sonEkran === 'sonuc-ekran') bugunYukle(v); }, 60000);
  }

  function sonuc() {
    durdurSure(); const v = oturum.view; istatistikIsle(v);
    if (!kayit.bitti) { kayit.bitti = true; kayit.derinlik = v.derinlik; kayit.karot = v.karot; kayitYaz(kayit); }
    goster('sonuc-ekran');
    $('sonuc-ust').textContent = v.mode === 'archive' ? 'Arşiv · ' + tarihYaz(v.date) : 'Kazı tamamlandı';
    $('sonuc-baslik').textContent = 'Zibilyon #' + v.no;
    $('sonuc-puan').textContent = sayi(v.puan);                    // büyük sayı: puan; yanında küçük derinlik
    $('sonuc-derinlik').textContent = '-' + sayi(v.derinlik) + ' m';
    const ui = unvanSec(v.puan), u = UNVAN[ui];
    const un = $('sonuc-unvan'); un.textContent = v.derinlik >= MAX_DERINLIK ? 'Kusursuz kazı! Zibilyon çekirdeğine ulaştın.' : u[2] + '. ' + u[3];
    if (v.cevher) un.append(' ' + v.cevher + ' zümrüt.');
    bugunBaslat(v);
    const g = $('grafik'); g.replaceChildren();
    const gt = grafikTuval(v.sorular); gt.className = 'piksel'; gt.setAttribute('aria-hidden', 'true'); g.append(gt);
    $('karot-sr').textContent = 'Kazılan madenler: ' + v.sorular.map((q, i) => (i + 1) + '. ' + (q.cevap ? (q.cevap.cevher ? 'Zümrüt' : KAT[q.cevap.katman]) + ' ' + q.cevap.puan + ' puan' : 'boş')).join(', ');
    // Unvanlar: solda maden simgesi, ortada skor aralığı (katman renginde), sağda açıklama; alınan unvan kalın ve parlak
    const ut = $('unvan-tablo'), govde = document.createElement('tbody'); ut.replaceChildren(govde);
    UNVAN.forEach((x, i) => {
      const tr = ogeYap('tr', 'u-sira k-' + x[4] + (i === ui ? ' sen' : ''));
      const ik = ogeYap('td', 'u-ikon'); ik.append(cevherTuval(x[4] === 'zibilyon' ? 'zumrut' : x[4], 1.25));
      tr.append(ik, ogeYap('td', 'u-aralik', x[1]), ogeYap('td', 'u-metin', x[2] + '. ' + x[3]));
      if (i === ui) tr.setAttribute('aria-current', 'true');
      govde.append(tr);
    });
    // Kazı defteri: her soru, oyuncunun cevabı çerçeveli başta; açılınca tüm cevaplar en nadirden en yaygına
    const ol = $('defter'); ol.replaceChildren();
    for (const q of v.sorular) {
      const li = document.createElement('li'), d = document.createElement('details'), sm = document.createElement('summary');
      const a = q.aciklama || {}, cevher = a.cevher;
      sm.className = 'd-kutu' + (q.cevap ? ' k-' + q.cevap.katman : ' bos');
      const bos = ogeYap('span', 'd-bos'); bos.append(S.svg(S.KIRIK_KAZMA, 2, 'kirik-kazma'));   // boş kazı: kırık kazma
      sm.append(ogeYap('span', 'd-no', String(q.s + 1)), q.cevap ? cevherTuval(q.cevap.cevher ? 'zumrut' : q.cevap.katman, 1.5) : bos);
      const orta = ogeYap('span', 'd-orta');
      // Boş kazı: kısa çizgi; süre dolarken kutuda bir yazı kaldıysa o yazı tırnak içinde
      const kalan = !q.cevap && q.durum === 'sure' && kayit && kayit.sonYazi ? kayit.sonYazi[q.s] : '';
      const cv = ogeYap('b', 'd-cevap' + (q.cevap ? '' : ' bos'), q.cevap ? buyukIlk(q.cevap.ad) : kalan ? '“' + buyukIlk(kalan) + '”' : '—');
      orta.append(ogeYap('small', 'd-soru', q.metin), cv);
      sm.append(orta, ogeYap('span', 'd-m', q.cevap ? '+' + sayi(q.cevap.puan * 10) : '0'));
      d.append(sm);
      // Açılınca: katman süzgeçleri (sayılarıyla), arama kutusu ve kendi içinde kayan tam liste
      // Krillion sırası: önce puan (nadirden yaygına), aynı puanda alfabetik
      const tum = (a.dagilim || []).slice().sort((x, y) => (y[2] || 0) - (x[2] || 0) || x[0].localeCompare(y[0], 'tr'));
      const grup = ([ad, k]) => ad === cevher ? 'zibilyon' : k;
      const sayac = {}; for (const c of tum) sayac[grup(c)] = (sayac[grup(c)] || 0) + 1;
      const ust = ogeYap('div', 'dg-ust'), filtre = ogeYap('div', 'dg-filtre');
      filtre.setAttribute('role', 'group'); filtre.setAttribute('aria-label', 'Katmana göre süz');
      let secili = 'hepsi';
      const ciplar = [['hepsi', 'Tümü', tum.length], ['zibilyon', 'Zibilyonda bir'], ['elmas', KAT.elmas], ['altin', KAT.altin], ['gumus', KAT.gumus], ['demir', 'Fazla zekice'], ['komur', KAT.komur]]
        .filter(([k]) => k === 'hepsi' || sayac[k]).map(([k, ad, n]) => {
          const b = ogeYap('button', 'dg-cip ' + (k === 'hepsi' ? 'hepsi' : 'k-' + k), ad + ' '); b.type = 'button'; b.dataset.k = k;
          b.append(ogeYap('span', 'dg-sayi', sayi(n ?? sayac[k]))); b.setAttribute('aria-pressed', String(k === 'hepsi'));
          b.addEventListener('click', () => { secili = k; ciplar.forEach(x => x.setAttribute('aria-pressed', String(x === b))); uygula(); });
          filtre.append(b); return b;
        });
      const ara = ogeYap('input', 'dg-ara'); ara.type = 'search'; ara.placeholder = 'Tüm cevaplarda ara…'; ara.setAttribute('aria-label', 'Bu sorunun cevaplarında ara');
      ara.autocomplete = 'off'; ara.spellcheck = false; ara.setAttribute('enterkeyhint', 'search');
      if (tum.length > 1) ust.append(filtre, ara);
      const liste = ogeYap('ul', 'dagilim');
      for (const c of tum) {
        const [ad, k, pu] = c, gem = ad === cevher;
        const satir = ogeYap('li', 'k-' + (gem ? 'zibilyon' : k) + (q.cevap && ad === q.cevap.ad ? ' sen' : ''));
        satir.dataset.k = grup(c); satir.dataset.n = aramaKatla(ad);
        const adEl = ogeYap('span', 'dg-ad');
        const ust1 = ogeYap('span', 'dg-adi', buyukIlk(ad));
        adEl.append(ust1);
        if (gem) adEl.append(ogeYap('small', 'dg-not', 'Zibilyonda bir · zümrüt'));
        else if (q.cevap && ad === q.cevap.ad) adEl.append(ogeYap('small', 'dg-not', 'Senin cevabın'));
        satir.append(cevherTuval(gem ? 'zumrut' : k, 1.25), adEl, ogeYap('span', 'dg-m', '+' + sayi((pu || PUAN[k]) * 10)));
        liste.append(satir);
      }
      const yok = ogeYap('li', 'dg-bos', 'Bu aramayla eşleşen cevap yok.'); yok.hidden = true;
      if (!tum.length) liste.append(ogeYap('li', 'dg-bos', 'Tüm cevaplar gün bitince görünür.')); else liste.append(yok);
      function uygula() {
        const t = aramaKatla(ara.value.trim()); let n = 0;
        for (const r of liste.children) if (r.dataset.n !== undefined) { const g = (secili === 'hepsi' || r.dataset.k === secili) && (!t || r.dataset.n.includes(t)); r.hidden = !g; n += g; }
        yok.hidden = n > 0 || !tum.length; liste.scrollTop = 0;
      }
      ara.addEventListener('input', uygula);
      d.append(ust, liste, ogeYap('p', 'd-toplam', sayi(tum.length || a.toplam) + ' cevap · en nadirden en yaygına'));
      // açılınca liste baştan başlasın ve kutu panelde görünür olsun
      d.addEventListener('toggle', () => { if (d.open) { liste.scrollTop = 0; sm.scrollIntoView({block: 'nearest', behavior: az.matches ? 'auto' : 'smooth'}); } });
      li.append(d); ol.append(li);
    }
    const s = istatistik();
    // Seyir defteri: tek satır, dört kalem; ortalama ve en iyi PUAN cinsinden (derinlik / 10)
    const ortPuan = s.oynanan ? Math.round(s.toplam / s.oynanan / 10) : 0;
    $('istat').innerHTML = [['Seri', s.seri], ['Oynanan', s.oynanan], ['Ort.', sayi(ortPuan)], ['En iyi', sayi(Math.round(s.enDerin / 10))]]
      .map(([a, b]) => '<span><small>' + a.toLocaleUpperCase('tr-TR') + '</small> <b>' + G.escape(b) + '</b></span>').join('<i aria-hidden="true">·</i>');
    if (secilenIcin !== kayit) { secilenIcin = kayit; secilenPuan = null; $('puan-not').value = ''; }   // başka kazının sonucu: seçim sıfırlanır
    sonrakiYaz(); kapanisKur();
    const kopyala = async () => { try { await navigator.clipboard.writeText(paylasMetni(v)); toast('Sonuç panoya kopyalandı'); } catch { toast('Kopyalanamadı'); } };
    $('kopyala').onclick = kopyala;
    $('paylas').onclick = async () => {   // paylaşım penceresi yoksa panoya kopyalar
      if (navigator.share) { try { await navigator.share({text: paylasMetni(v)}); return; } catch (e) { if (e.name === 'AbortError') return; } }
      kopyala();
    };
    sahne.kademeKapat(); sahne.kamera = 0; sahne.durum = 'sevinc'; sahne.ciz();
  }

  // ── Arşiv ──
  function arsiv() {
    durdurSure(); bekleyenSoru = null; goster('arsiv-ekran');   // bekleyen soru arşivin üstüne açılmasın (menü kapanınca)
    const ul = $('arsiv-liste'); ul.replaceChildren(); const son = bugun();
    if (son < BASLANGIC) { const li = document.createElement('li'); li.textContent = 'Arşiv, ' + tarihYaz(BASLANGIC) + ' gününden itibaren dolmaya başlayacak.'; ul.append(li); return; }
    for (let i = gunFarki(BASLANGIC, son); i >= 0; i--) {
      const t = new Date(Date.parse(BASLANGIC + 'T00:00:00Z') + i * 864e5).toISOString().slice(0, 10), gunluk = t === son;
      const r = kayitOku(gunluk ? 'daily' : 'archive', t), b = document.createElement('button'), li = document.createElement('li');
      b.type = 'button'; b.className = r && r.bitti ? 'bitti' : '';
      b.innerHTML = '<span>#' + (i + 1) + ' · ' + G.escape(tarihYaz(t)) + (gunluk ? ' (bugün)' : '') + '</span><span>' + (r && r.bitti ? sayi(r.derinlik) + ' m' : r ? 'Devam ediyor' : 'Oyna') + '</span>';
      b.onclick = () => ac(gunluk ? 'daily' : 'archive', t);
      li.append(b); ul.append(li);
    }
  }

  // ── İstatistik penceresi ──
  function istatistikDoldur() {
    const s = istatistik();
    $('istat-modal-icerik').innerHTML = [['Oynanan', s.oynanan], ['Seri', s.seri], ['En iyi seri', s.enIyi], ['En derin', sayi(s.enDerin) + ' m'], ['Zümrüt', s.cevher], ['Elmas', s.katman.elmas]]
      .map(([a, b]) => '<div><b>' + G.escape(b) + '</b><small>' + a + '</small></div>').join('');
    const t = $('istat-katman'); t.replaceChildren();
    for (const k of Object.keys(KAT)) {
      const tr = document.createElement('tr'), a = document.createElement('td'), b = document.createElement('td'), c = document.createElement('td');
      a.append(cevherTuval(k, 1.5)); b.innerHTML = '<b>' + KAT[k] + '</b>'; c.textContent = s.katman[k] + ' kez'; tr.append(a, b, c); t.append(tr);
    }
  }

  // ── Kostümler: en iyi seriyle kazanılır; kazanılan kostüm kalıcıdır, seçim ayarlarda saklanır ──
  const KZ = window.ZibilyonKazim;
  const enIyiSeri = () => { const s = istatistik(); return Math.max(s.enIyi, s.seri); };
  const kostumAcik = id => !!(KZ && KZ.KOSTUMLER[id] && KZ.KOSTUMLER[id].seri <= enIyiSeri());
  function kostumUygula() {
    if (!sahne || !sahne.kz) return;
    const id = ayarlar().kostum; sahne.kz.kostum(kostumAcik(id) ? id : 'madenci'); sahne.ciz();
  }
  function kostumDoldur() {
    if (!KZ) return;
    const seri = enIyiSeri(), giyili = kostumAcik(ayarlar().kostum) ? ayarlar().kostum : 'madenci';
    $('kostum-alt').textContent = 'En iyi serin: ' + seri + ' gün. Kazandığın bir kostüme dokunup giy.';
    const iz = $('kostum-izgara'); iz.replaceChildren();
    for (const id of KZ.SIRA) {
      const k = KZ.KOSTUMLER[id], acik = kostumAcik(id);
      const b = ogeYap('button', 'kostum-kart' + (id === giyili ? ' giyili' : '') + (acik ? '' : ' kilitli')); b.type = 'button'; b.disabled = !acik;
      b.setAttribute('aria-pressed', String(id === giyili));
      const c = KZ.kare(id, 'bekle', 0); c.className = 'kostum-resim';   // kazanılmamış da görünür (kullanılamaz)
      if (k.parilti) c.style.filter = `drop-shadow(0 0 6px ${k.parilti})`;
      const durum = ogeYap('span', 'kostum-durum', id === giyili ? 'Giyiliyor' : acik ? (k.seri ? 'Kazanıldı' : 'Başlangıç') : k.seri + ' günlük seri');
      if (!acik) durum.prepend(S.svg(S.KILIT, 2, 'kilit'), ' ');
      b.append(c, ogeYap('span', 'kostum-ad', k.ad), durum);
      b.setAttribute('aria-label', k.ad + ', ' + (acik ? (id === giyili ? 'giyiliyor' : 'kazanıldı, giymek için dokun') : k.seri + ' günlük seriyle açılır'));
      if (acik) b.addEventListener('click', () => { ayarYaz({kostum: id}); kostumUygula(); Ses.dugme(); kostumDoldur(); });
      iz.append(b);
    }
  }

  /** Köşedeki ses tuşları: ikon ve erişilebilir ad ayara göre */
  function sesTusGuncelle() {
    const acik = ayarlar().ses !== false;
    document.querySelectorAll('[data-ses-tus]').forEach(b => {
      b.setAttribute('aria-pressed', String(acik)); b.setAttribute('aria-label', 'Ses efektleri: ' + (acik ? 'açık (kapatmak için dokun)' : 'kapalı (açmak için dokun)'));
      const img = b.querySelector('img'); img.dataset.ikon = acik ? 'ses' : 'sessiz'; img.src = S.png(S.IKONLAR[img.dataset.ikon], 3);
    });
  }

  // ── Ayarlar ve yardım ──
  function ayarAc() {
    document.querySelectorAll('[data-tema]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tema === tema())));
    document.querySelectorAll('[data-ses]').forEach(b => b.setAttribute('aria-pressed', String((b.dataset.ses === 'acik') === (ayarlar().ses !== false))));
    if ($('sifirla-onay')) { $('sifirla-onay').hidden = true; $('sifirla-kutu').hidden = false; }   // sıfırla yalnız önizlemede var
    $('ayar-modal').showModal();
  }
  /** Oyun kayıtlarını ve istatistikleri siler (tema tercihi kalır), giriş ekranına döner. */
  function sifirla() {
    try {
      const sil = [];
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('zibilyon.') && k !== 'zibilyon.ayarlar') sil.push(k); }
      sil.forEach(k => localStorage.removeItem(k));
    } catch { /* depolama yoksa silinecek bir şey de yok */ }
    location.reload();
  }

  // ── Başlat ──
  function kur() {
    sahne = new Sahne($('sahne')); kostumUygula(); fitil = new Fitil($('fitil-tuval'));
    // Oyun sürerken kopyalama, kesme, sağ tık / uzun basma menüsü, seçim ve sürükleme kapalı (cevap kutusu hariç).
    // Kilit goster() içinde açılıp kapanır; oyun bitince serbest. Paylaş tuşu panoya kendi metnini yazar.
    const yaziAlani = e => e.target instanceof Element && e.target.closest('input,textarea');
    for (const tur of ['copy', 'cut', 'contextmenu', 'selectstart', 'dragstart'])
      document.addEventListener(tur, e => { if (document.documentElement.classList.contains('kilitli') && !yaziAlani(e)) e.preventDefault(); });
    temaUygula();
    $('form').addEventListener('submit', gonder);
    $('kaz').addEventListener('mousedown', e => e.preventDefault());   // "Kaz"a basınca odak kutudan tuşa geçmesin
    // Enter'ı kendimiz yakalarız: formun örtük gönderimi telefonda (iOS "Git") kutudan odağı alıp klavyeyi kapatabiliyor
    // Hazırlıkta yazı girişi engellenir; IME/otomatik tamamlama beforeinput'u atlarsa input'ta temizlenir
    $('cevap').addEventListener('beforeinput', e => { if (hazirlikta && e.cancelable) e.preventDefault(); });
    $('cevap').addEventListener('input', e => { if (hazirlikta && e.target.value) e.target.value = ''; });
    $('cevap').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); gonder(); } });
    $('devam').addEventListener('click', devam);
    $('bugune-don').addEventListener('click', () => ac('daily', bugun()));
    $('mesaj-arsiv').addEventListener('click', arsiv);
    $('arsiv-geri').addEventListener('click', () => ac('daily', bugun()));
    $('sonuc-arsiv').addEventListener('click', arsiv);
    $('giris-ayar').addEventListener('click', ayarAc);
    if ($('sifirla')) {   // yayındaki sitede bu tuş yok; önizleme paketi ekler
      $('sifirla').addEventListener('click', () => { $('sifirla-kutu').hidden = true; $('sifirla-onay').hidden = false; $('sifirla-vazgec').focus(); });
      $('sifirla-vazgec').addEventListener('click', () => { $('sifirla-onay').hidden = true; $('sifirla-kutu').hidden = false; $('sifirla').focus(); });
      $('sifirla-evet').addEventListener('click', sifirla);
    }
    document.querySelectorAll('[data-kapat]').forEach(b => b.addEventListener('click', () => b.closest('dialog').close()));
    document.querySelectorAll('dialog').forEach(d => d.addEventListener('close', () => setTimeout(hazirDene, 0)));
    document.addEventListener('zibilyon:basla', () => setTimeout(hazirDene, 0));
    document.querySelectorAll('[data-tema]').forEach(b => b.addEventListener('click', () => { ayarYaz({tema: b.dataset.tema}); temaUygula(); ayarAc(); }));
    document.querySelectorAll('[data-ses]').forEach(b => b.addEventListener('click', () => { ayarYaz({ses: b.dataset.ses === 'acik'}); if (b.dataset.ses === 'acik') { Ses.uyandir(); Ses.dugme(); } else Ses.sustur(); ayarAc(); sesTusGuncelle(); }));
    // Mobil: sanal klavye açılınca giriş kutusu görünür kalsın
    // Mobil: sanal klavye açılınca alt panel klavyenin üstüne çıkar
    if (window.visualViewport) {
      const klavye = () => {
        const k = Math.max(0, innerHeight - visualViewport.height - visualViewport.offsetTop), d = document.documentElement;
        d.style.setProperty('--klavye', k + 'px'); d.style.setProperty('--gorunur', visualViewport.height + 'px');
        // iOS: klavye açılınca görünen alan aşağı kayar; sahne ve üst katmanlar da onunla kayar (arkada boşluk kalmaz)
        d.style.setProperty('--vv-y', (k > 80 ? Math.round(visualViewport.offsetTop) : 0) + 'px');
        // Klavye açıkken panel görünen alana sığar (soru üstte kalır): sıkı düzen, panel başa kaydırılır
        // Android (Chrome): klavye pencerenin kendisini kısaltır, k 0 kalır; açık olduğunu yazma kutusu odaktayken boyun kısalmasından anlarız
        const odak = document.activeElement && document.activeElement.tagName === 'INPUT';
        const acik = k > 80 || (odak && sahne && sahne.enBoy - visualViewport.height > 120);
        d.classList.toggle('klavye-acik', acik); if (acik) $('oyun').scrollTop = 0;
        sahne && sahne.ciz();
      };
      visualViewport.addEventListener('resize', klavye); visualViewport.addEventListener('scroll', klavye);
      document.addEventListener('focusout', () => setTimeout(klavye, 50));   // kutudan çıkınca sıkı düzen hemen kalksın
    }
    addEventListener('pageshow', e => { if (e.persisted && oturum) ciz(); });
    // "Nasıl oynanır" kendiliğinden açılmaz (kullanıcı kararı); menüden açılır.
    const girisiKapat = () => { $('giris').hidden = true; $('giris').classList.remove('kapaniyor'); document.documentElement.classList.remove('giris-acik'); sahne.giris = false; sahne.ciz(); };
    $('giris-basla').addEventListener('click', async () => {
      Ses.uyandir(); Ses.dugme();
      $('giris-basla').disabled = true; $('giris').classList.add('kapaniyor');
      document.documentElement.classList.remove('giris-acik');   // oyun katmanları görünür olsun, sahne onlara göre kaysın
      await sahne.oyunaGec(); girisiKapat();
      document.dispatchEvent(new Event('zibilyon:basla'));
    });
    const menudenAc = d => { $('menu-modal').close(); d.showModal(); };
    // Menü: o an bulunulan bölüm (günlük kazı ya da arşiv) vurgulu açılır
    const menuAc = () => {
      const ars = sonEkran === 'arsiv-ekran' || (!!oturum && oturum.view.mode !== 'daily');
      $('menu-gunluk').classList.toggle('secili', !ars); $('giris-arsiv').classList.toggle('secili', ars);
      $('menu-modal').showModal();
    };
    $('menu-ac').addEventListener('click', menuAc);
    $('sonuc-menu').addEventListener('click', menuAc);
    $('menu-gunluk').addEventListener('click', () => {   // bugünün kazısı: giriş ekranındaysa ya da zaten günlük oyundaysa yalnız kapanır
      $('menu-modal').close();
      if (document.documentElement.classList.contains('giris-acik')) return;
      if (oturum && oturum.view.mode === 'daily' && sonEkran !== 'arsiv-ekran') return;
      ac('daily', bugun());
    });
    $('sonuc-ayar').addEventListener('click', ayarAc);
    $('giris-yardim').addEventListener('click', () => menudenAc($('yardim-modal')));
    $('giris-arsiv').addEventListener('click', () => { $('menu-modal').close(); girisiKapat(); arsiv(); });
    $('menu-istat').addEventListener('click', () => { istatistikDoldur(); menudenAc($('istat-modal')); });
    const kostumAc = () => { kostumDoldur(); if (!$('kostum-modal').open) $('kostum-modal').showModal(); };
    $('sonuc-kostum').addEventListener('click', kostumAc); $('giris-kostum').addEventListener('click', kostumAc);
    document.querySelectorAll('[data-ses-tus]').forEach(b => b.addEventListener('click', () => {
      const ac = ayarlar().ses === false; ayarYaz({ses: ac});
      if (ac) { Ses.uyandir(); Ses.dugme(); } else Ses.sustur();
      sesTusGuncelle(); toast(ac ? 'Ses efektleri açık' : 'Ses efektleri kapalı');
    }));
    sesTusGuncelle();
    $('menu-ayar').addEventListener('click', () => { $('menu-modal').close(); ayarAc(); });
    // Menü penceresi: dışına tıklayınca kapanır
    $('menu-modal').addEventListener('click', e => { if (e.target === $('menu-modal')) $('menu-modal').close(); });
    if (location.hash === '#arsiv') { girisiKapat(); arsiv(); }
    else {
      const r = kayitOku('daily', bugun());
      if (r && r.bitti) girisiKapat(); else girisGuncelle();      // bugün bittiyse doğrudan sonuç
      ac('daily', bugun());
    }
  }
  window.ZibilyonOyun = {paylasMetni, BASLANGIC};
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', kur) : kur();
})();
