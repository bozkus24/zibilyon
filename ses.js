/* Zibilyon — sesler: hepsi Web Audio ile kodda üretilir (dosya yok, dış istek yok).
   game.js çağırır: const Ses = window.ZibilyonSes(ayarlar). ayarlar(): kayıtlı ayarlar ({ses: false} ise sessiz). */
window.ZibilyonSes = function (ayarlar) {
  'use strict';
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
  return Ses;
};
