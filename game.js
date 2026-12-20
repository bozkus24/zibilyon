/* Zibilyon — oyun mantığı. Cevaplar istemcide YOKTUR: her hamle /api/game'e gider (api.js),
   sunucu yalnız biten sorunun cevabını ve açıklamasını döner. Süre istemcide tutulur. */
(function () {
  'use strict';
  const BASLANGIC = '2026-12-11';      // Zibilyon #1 = açılış günü (sunucu kataloğunun baslangic'iyle AYNI olmalı)
  // Arayüzün piksel boyu: ikonlar, cevherler ve piksel yazı çizgileri 2 CSS pikseli; grafik ve fitil geniş ekranda 3.
  // Sahne kendi tam sayı ölçeğiyle (telefonda ~3, masaüstünde ~5) çizilir; logo ve büyük skor o ölçeği izler.
  const UI_PX = 2, grafikPx = () => innerWidth >= 700 ? 3 : 2;
  const SURE = 25;                     // saniye
  const HAZIRLIK = 3;                  // soru gelince fitil yanmadan önce okuma süresi (saniye); bu sırada kutuya yazılamaz
  const SORU = 7, MAX_DERINLIK = 7000;
  const KAT = {komur: 'Kömür', demir: 'Demir', gumus: 'Gümüş', altin: 'Altın', elmas: 'Elmas'};
  // Bilinmeyen (eski şemalı) katman adı gelirse arayüz çökmesin: bir basamak kaydırılarak okunur
  for (const [eski, yeni] of [['toprak', 'komur']]) Object.defineProperty(KAT, eski, {value: KAT[yeni], enumerable: false});
  const PUAN = {komur: 10, demir: 15, gumus: 30, altin: 60, elmas: 85}, CEVHER_PUAN = 100;   // sunucuyla aynı (Krillion ölçeği)
  const ZUMRUT_KARAKTER = '◆';   // paylaşım metninde zümrüt: emoji değil, her yazı tipinde düz görünen karakter
  const EMOJI = {komur: '⬛', demir: '🔩', gumus: '🥈', altin: '🟨', elmas: '💎'};   // yalnız paylaşım metni (düz yazı)
  const ADRES = '';   // paylaşım metninin son satırındaki adres; alan adı belli olunca buraya yazılır (boşken satır eklenmez)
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
  function temaUygula() {
    // Oyun yalnız gece madenidir (tek tema). Renk körü modu gerçekten değiştiyse dünya yeniden üretilir; açılışta
    // (sayfa başındaki betik ikisini de önceden yazar) üretilmez: eşzamanlı tam üretim yavaş telefonda açılışı kilitler
    const kd = document.documentElement.dataset, renk = ayarlar().renkKoru ? 'koru' : '';
    const degisti = kd.theme !== 'dark' || (kd.renk || '') !== renk;
    kd.theme = 'dark'; if (renk) kd.renk = renk; else delete kd.renk;
    if (degisti) { S.temaDegisti(); sahne && sahne.yeniden(); }
    fitil && fitil.ciz(); ikonlar();
  }

  // Sesler: ses.js
  const Ses = window.ZibilyonSes(ayarlar);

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

  // Sahne, dünya üretimi ve çizimi: sahne.js
  const {Sahne, TON, hash, puruz, bekle} = window.ZibilyonSahne({$, S, Ses, az, sayi, G, KAT, PUAN, CEVHER_PUAN, MAX_DERINLIK});

  function girisGuncelle() {
    const t = bugun(), r = kayitOku('daily', t), s = istatistik(), b = $('giris-basla');
    b.textContent = r && r.bitti ? 'Sonucu Gör' : r ? 'Devam Et' : 'Kazmaya Başla';   // iki yandaki ok işaretleri CSS'te
    $('giris-gun').textContent = t < BASLANGIC ? 'İlk kazı ' + tarihYaz(BASLANGIC) : 'KAZI #' + (gunFarki(BASLANGIC, t) + 1);   // yalnız kazı numarası, tarih yok
    $('giris-seri').textContent = 'SERİ ' + s.seri;
  }

  // ── Süre fitili: piksel dinamit, kısalan fitil, son 5 sn kıvılcım ──
  class Fitil {
    constructor(tuval) { this.c = tuval; this.oran = 1; this.kare = 0; }
    ciz() {
      const olc = grafikPx(), gen = Math.max(60, Math.floor(this.c.clientWidth / olc) || 120);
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
  /** Ekranda cevaplar büyük harfle başlar (Türkçe: i -> İ, ı -> I); veri ve eşleşme değişmez. */
  const buyukIlk = t => { const s = String(t ?? ''); const i = s.search(/\p{L}/u); return i < 0 ? s : s.slice(0, i) + s[i].toLocaleUpperCase('tr-TR') + s.slice(i + 1); };
  /** Arama: büyük/küçük harf ve aksan duyarsız (ı/i, ş/s, ç/c, ğ/g, ö/o, ü/u, â/a) */
  const aramaKatla = t => String(t).toLocaleLowerCase('tr-TR').replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
  /** Cevher ikonu, ~16*olcek CSS pikseli boyunda. Küçük ikonlar (32 pikselden azı sığan) ince ızgarada: her ikon pikseli
   *  bir CSS pikseli (cihazda tam sayı piksel) ve cevher o boyda yeniden çizilir; büyükler 32'lik asıl çizimin tam sayı katı. */
  function cevherTuval(tur, olcek = 2) {
    const dpr = window.devicePixelRatio || 1, T = 16 * olcek;
    const p = Math.max(1, Math.round(dpr), Math.round(T * dpr / 32));       // ikon pikseli başına cihaz pikseli
    const n = Math.max(8, Math.round(T * dpr / p)), c = document.createElement('canvas');
    c.width = c.height = n; c.className = 'piksel';
    c.getContext('2d').drawImage(S.cevher(tur, n), 0, 0);
    c.style.width = c.style.height = n * p / dpr + 'px'; c.setAttribute('aria-hidden', 'true'); return c;
  }
  function ikonlar() {
    document.querySelectorAll('[data-ikon]').forEach(img => { img.src = S.png(S.IKONLAR[img.dataset.ikon], UI_PX); });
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
      p.className = q.cevap ? 'k-' + (q.cevap.cevher ? 'zibilyon' : q.cevap.katman) : q.durum === 'sure' ? 'bos' : i === v.aktif ? 'simdi' : '';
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
    // "Cevap düzeltme" kapalıysa yakın yazım (poket -> poker) öneri sorulmadan kabul edilir (d: sunucuya iletilir)
    const yeni = await hamle(anahtarDeger('duzeltme') ? {s, t} : {s, t, d: true}, girdi); if (!yeni) return;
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
      // Yanlış cevap ayara göre kutudan silinir (varsayılan açık); kapalıysa ya da yazım birden çok cevaba uyuyorsa (belirsiz)
      // metin kalır, imleç sona gider: oyuncu düzeltip yeniden gönderir
      if (son.belirsiz) girdi.select();
      else if (ayarlar().yanlisSil !== false) girdi.value = '';
      else try { girdi.setSelectionRange(girdi.value.length, girdi.value.length); } catch { /* yok say */ }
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
    toast((q && q.cevap ? (q.cevap.cevher ? 'Zümrüt' : KAT[q.cevap.katman]) + ' · +' + sayi(q.cevap.puan * 10) + ' m' : 'Boş kazı · 0 m') + ' · kazı bitti!');
    sahne.kademeKapat();
    if (az.matches) return;
    await bekle(700); sahne.durum = 'sevinc';
    await sahne.in(0, 4000);
    Ses.sonuc();
  }

  // ── Sonuç ──
  /** Kazı grafiği: her soru için yüzeyden sarkan, katman dokulu bir sütun; sütun boyu = sorunun puanı (en çok 100).
   *  Solda puan ekseni (0-25-50-75-100) ve kesikli kılavuz çizgileri; sütun altında sayı yazmaz.
   *  Tek çözünürlük: sütun, ikon ve 3x5 rakamlar aynı piksel ızgarasında; tuval tam sayı katla büyütülür (grafikCiz).
   *  hedefGen: sığması istenen genişlik (grafik pikseli); yuva genişliği ona göre seçilir.
   *  K: tuval, grafik pikselinin K katı çözünürlükte üretilir; cevher ikonları bu ince ızgarada (IK*K) yeniden çizilir. */
  function grafikTuval(sorular, hedefGen = 153, K = 1) {
    const SUT = 5, SOL = 14, USTB = 8, DERIN = 48, IK = 11, ADIM = 25, n = Math.max(1, sorular.length);
    const YUVA = Math.max(16, Math.min(32, Math.floor((hedefGen - SOL - 2) / n)));
    const gen = SOL + n * YUVA + 2, Y0 = USTB + 1, boy = Y0 + DERIN + IK + 2;
    const c = document.createElement('canvas'); c.width = gen * K; c.height = boy * K;
    const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.setTransform(K, 0, 0, K, 0, 0);
    x.fillStyle = S.renk('kaya-1'); x.fillRect(0, 0, gen, boy);
    for (let p = 0; p <= 100; p += ADIM) {
      const y = Y0 + DERIN * p / 100, t = String(p);
      x.fillStyle = S.renk(p ? 'kaya-2' : 'kaya-3');
      for (let xx = SOL; xx < gen - 1; xx += 4) x.fillRect(xx, y, 2, 1);   // kesikli çizgi
      S.yaz(x, t, SOL - 2 - (t.length * 4 - 1), y - 2, 'ui-soluk');        // sağa yaslı eksen etiketi, çizgiyle ortalı
    }
    sorular.forEach((q, i) => {
      const orta = SOL + i * YUVA + Math.floor(YUVA / 2), sx = orta - Math.floor(SUT / 2), k = q.cevap ? q.cevap.katman : null;
      const p = k ? Math.max(0, Math.min(100, q.cevap.puan)) : 0;
      const no = String(i + 1);   // soru numarası üstte, sütunun tam ortasında
      S.yaz(x, no, orta - Math.floor((no.length * 4 - 1) / 2), Y0 - 7, 'ui-soluk');
      const uz = Math.round(DERIN * p / 100), ton = !k ? null : q.cevap.cevher ? ['zumrut-2', 'zumrut-1', 'zumrut-3'] : TON[k];   // zümrüt: katmanı ne olursa olsun yeşil sütun
      for (let yy = 0; yy < uz; yy++) for (let xx = 0; xx < SUT; xx++) {
        const n2 = .6 * puruz(xx + i * 40, yy, 2.5) + .4 * hash(xx * 7 + i * 131, yy * 3 + 17);
        x.fillStyle = S.renk(n2 < .55 ? ton[0] : n2 < .85 ? ton[1] : ton[2]); x.fillRect(sx + xx, Y0 + 1 + yy, 1, 1);
      }
      if (k) { x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(S.cevher(q.cevap.cevher ? 'zumrut' : k, IK * K), (orta - Math.floor(IK / 2)) * K, (Y0 + 1 + uz) * K); x.setTransform(K, 0, 0, K, 0, 0); }
      else { x.fillStyle = S.renk('ui-soluk'); x.fillRect(orta - 3, Y0 + 3, 6, 1); }   // boş kazı: kısa çizgi
    });
    return c;
  }
  /** Kazı grafiğini kutusuna tam sayı ölçekle yerleştirir (her grafik pikseli 2 ya da 3 CSS pikseli).
   *  Tuval CSS pikseli çözünürlüğünde üretilir (K = olc), ikonlar böylece bir CSS pikseli ince ızgarada keskin çizilir. */
  function grafikCiz(sorular) {
    const g = $('grafik'); if (!g) return;
    const olc = grafikPx(), alan = (g.clientWidth || Math.min(600, innerWidth - 40)) - 4;
    const gt = grafikTuval(sorular, Math.floor(alan / olc), olc); gt.className = 'piksel'; gt.setAttribute('aria-hidden', 'true');
    gt.style.width = gt.width + 'px'; gt.style.height = gt.height + 'px'; g.replaceChildren(gt);
  }

  function paylasMetni(v) {
    // Zümrüt bulunan soru emoji değil, ayrı bir düz yazı karakteriyle (◆) gösterilir; katman karesi yerine geçer
    const zumrut = i => !!(v.sorular && v.sorular[i] && v.sorular[i].cevap && v.sorular[i].cevap.cevher);
    const bloklar = v.karot.map((t, i) => zumrut(i) ? ZUMRUT_KARAKTER : t ? EMOJI[t] : '⬜').join('');
    const puan = Number.isFinite(v.puan) ? v.puan : Math.round(v.derinlik / 10);   // sonuç ekranıyla aynı: puan, yanında derinlik
    return 'Zibilyon #' + v.no + ' ⛏️ ' + sayi(puan) + ' puan · -' + sayi(v.derinlik) + ' m\n' + bloklar + (v.cevher ? ' · ' + v.cevher + ' zümrüt' : '')   /* zümrüt sayısı: düz yazı, emoji yok */ + (ADRES ? '\n' + ADRES : '');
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
        if (ilk) $('puan-not-form').scrollIntoView({block: 'nearest', behavior: az.matches ? 'auto' : 'smooth'});   // not alanı ve GÖNDER kaydırmadan görünsün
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
  // ── Günün dağılımı: "Bugünkü oyuncuların %X'inden derine kazdın"; sonuç ekranı açıkken dakikada bir yenilenir ──
  // 100'den az kişi bitirdiyse gerçek dağılım yerine varsayılan bir dağılım (ortalama 3.000 m, sapma 1.000 m) çizilir
  // ve yüzde ondan hesaplanır (editör kararı, 8 Aralık 2026).
  const ESIK_GERCEK = 100, VARSAY_ORT = 3000, VARSAY_SAPMA = 1000, BANT = 350;
  /** "%62'sinden", "%40'ından": ek, sayının okunuşunun son kelimesine göre */
  function yuzdeEki(n) {
    const BIR = ["ından", "inden", "sinden", "ünden", "ünden", "inden", "sından", "sinden", "inden", "undan"];
    const ON = ["", "undan", "sinden", "undan", "ından", "sinden", "ından", "inden", "inden", "ından"];
    return n === 100 ? "ünden" : n % 10 ? BIR[n % 10] : n ? ON[n / 10] : BIR[0];
  }
  /** Standart normal birikimli dağılım (Abramowitz-Stegun 7.1.26) */
  function normalBirikim(z) {
    const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
    const e = 1 - t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * Math.exp(-z * z / 2);
    return z >= 0 ? (1 + e) / 2 : (1 - e) / 2;
  }
  function bugunCiz(v, ist) {
    const kutu = $('bugun'); if (!kutu) return;
    if (!ist) ist = {toplam: 0, dagilim: {}};   // veri gelmediyse (yükleniyor ya da depo yanıt vermiyor) varsayılan eğri çizilir
    const d = ist.dagilim || {}, benim = v.derinlik;
    const kendimDahil = v.mode === 'daily' && (d[benim] || 0) > 0;
    const toplam = ist.toplam || 0, digerleri = toplam - (kendimDahil ? 1 : 0);
    $('bugun-tuval').hidden = false;
    const gunluk = v.mode === 'daily', kim = gunluk ? 'Bugünkü oyuncuların' : 'O günkü oyuncuların';
    const gercek = toplam >= ESIK_GERCEK;
    let y;
    if (gercek) { let alt = 0; for (const [m, n] of Object.entries(d)) if (Number(m) < benim) alt += n; y = Math.round(100 * alt / Math.max(1, digerleri)); }
    else y = Math.min(99, Math.max(1, Math.round(100 * normalBirikim((benim - VARSAY_ORT) / VARSAY_SAPMA))));
    const baslik = y >= 100 ? kim + ' hepsinden derine kazdın!'
      : y <= 0 ? (gunluk ? 'Bugün herkes en az senin kadar derine kazdı.' : 'O gün herkes en az senin kadar derine kazdı.')
      : kim + ' %' + y + "'" + yuzdeEki(y) + ' derine kazdın';
    $('bugun-yuzde').textContent = baslik;
    $('bugun-alt').textContent = gercek
      ? (gunluk ? 'Bugün ' + sayi(toplam) + ' kişi kazıyı bitirdi · gün boyunca güncellenir' : 'O gün ' + sayi(toplam) + ' kişi kazıyı bitirdi (arşiv oyunları sayılmaz)')
      : (gunluk ? 'Gün boyunca güncellenir.' : '');
    // Piksel eğri: her sütun bir derinlik dilimi; alan elmas tonunda, üst çizgi açık; senin yerin altın baklava + "SEN"
    // Tam sayı ölçek: tuval genişliği kutuya göre seçilir, her grafik pikseli 2 ya da 3 CSS pikseli olur (bulanık ya da eğri piksel yok)
    const c = $('bugun-tuval'), olc = grafikPx(), alan = (kutu.clientWidth || Math.min(600, innerWidth - 40)) - 4;
    const GEN = Math.max(120, Math.floor(alan / olc)), BOY = 62, SOL = 6, SAG = GEN - 8, TAB = 48, UST = 8, W = SAG - SOL;
    const mx = m => SOL + Math.round(W * Math.min(MAX_DERINLIK, Math.max(0, m)) / MAX_DERINLIK);
    const yog = new Array(W + 1).fill(0), noktalar = Object.entries(d).map(([m, n]) => [Number(m), n]);
    for (let i = 0; i <= W; i++) {
      const m = MAX_DERINLIK * i / W;
      if (gercek) for (const [mm, n] of noktalar) { const z = (m - mm) / BANT; yog[i] += n * Math.exp(-z * z / 2); }
      else { const z = (m - VARSAY_ORT) / VARSAY_SAPMA; yog[i] = Math.exp(-z * z / 2); }
    }
    const enCok = Math.max(1e-9, ...yog), h = yog.map(f => Math.round((TAB - UST) * f / enCok));
    c.width = GEN; c.height = BOY; c.style.width = GEN * olc + 'px'; c.style.height = BOY * olc + 'px';
    const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
    x.fillStyle = S.renk('kaya-1'); x.fillRect(0, 0, GEN, BOY);
    h.forEach((hh, i) => {
      if (!hh) return;
      x.fillStyle = S.renk('elmas-1'); x.fillRect(SOL + i, TAB - hh, 1, hh);
      const onceki = i ? h[i - 1] : hh, ust = Math.max(1, Math.abs(hh - onceki));   // dik kenarlarda çizgi kopmasın
      x.fillStyle = S.renk('elmas-2'); x.fillRect(SOL + i, TAB - Math.max(hh, onceki), 1, Math.min(ust, Math.max(hh, onceki)));
    });
    x.fillStyle = S.renk('kaya-3'); x.fillRect(SOL, TAB, W + 1, 1);
    const bx = mx(benim), etiketX = Math.min(GEN - 14, Math.max(1, bx - 6));
    for (let m = 0; m <= MAX_DERINLIK; m += 1000) {
      const tx = mx(m); x.fillStyle = S.renk('kaya-3'); x.fillRect(tx, TAB + 1, 1, 2);
      const yazi = String(m), gen = yazi.length * 4 - 1, lx = Math.min(GEN - gen - 1, Math.max(1, tx - Math.floor(gen / 2)));
      if (lx + gen < etiketX - 2 || lx > etiketX + 14) S.yaz(x, yazi, lx, TAB + 5, 'kaya-3');
    }
    const by = TAB - h[bx - SOL];
    x.fillStyle = S.renk('altin-3'); x.fillRect(bx, by - 3, 1, 1); x.fillRect(bx - 1, by - 2, 3, 1); x.fillRect(bx - 2, by - 1, 5, 1); x.fillRect(bx - 1, by, 3, 1); x.fillRect(bx, by + 1, 1, 1);
    x.fillStyle = S.renk('altin-2'); x.fillRect(bx, by + 2, 1, Math.max(0, TAB - by - 2));
    S.yaz(x, 'SEN', etiketX, TAB + 5, 'altin-3');
    c.setAttribute('aria-label', baslik + '. Dağılım grafiği; senin derinliğin ' + sayi(benim) + ' m.');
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
  // Pencere boyu değişince sonuç grafikleri yeni genişliğe göre (yine tam sayı ölçekle) yeniden çizilir
  let grafikZaman = null;
  addEventListener('resize', () => {
    clearTimeout(grafikZaman);
    grafikZaman = setTimeout(() => { if (sonEkran === 'sonuc-ekran' && oturum) { bugunCiz(oturum.view, bugunSon); grafikCiz(oturum.view.sorular); } }, 150);
  });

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
    grafikCiz(v.sorular);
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
      sm.className = 'd-kutu' + (q.cevap ? ' k-' + (q.cevap.cevher ? 'zibilyon' : q.cevap.katman) : ' bos');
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
        if (q.cevap && ad === q.cevap.ad) adEl.append(ogeYap('small', 'dg-not', 'Senin cevabın'));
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
    // Kazı defteri (kapanış): tek satır, dört kalem; ortalama ve en iyi PUAN cinsinden (derinlik / 10)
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

  const girisiKapat = () => { $('giris').hidden = true; $('giris').classList.remove('kapaniyor'); document.documentElement.classList.remove('giris-acik'); sahne.giris = false; sahne.ciz(); };

  // ── Kazı defteri (istatistik penceresi): yalnız bu tarayıcıdaki kayıtlardan; hesap yok, hiçbir yere gönderilmez ──
  /** Arşivden bitirilen kazı sayısı (zibilyon.arsiv.* kayıtları). */
  function arsivBiten() {
    let n = 0;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('zibilyon.arsiv.')) { const r = kayitOku('archive', k.slice(15)); if (r && r.bitti) n++; }
      }
    } catch { /* depolama yoksa 0 */ }
    return n;
  }
  function istatistikDoldur() {
    const s = istatistik(), kutu = $('istat-modal-icerik');
    // Şu anki seri: son günlük kazı bugün ya da dün değilse seri bozulmuştur (kayıtta eski değer durur)
    const seri = s.sonTarih && gunFarki(s.sonTarih, bugun()) <= 1 ? s.seri : 0;
    const bolum = (baslik, ...ic) => { const b = ogeYap('section', 'defter-bolum'); b.append(ogeYap('h3', '', baslik), ...ic); return b; };
    const izgara = ogeYap('div', 'istat-izgara');   // 3×2: değer üstte, etiket altta
    izgara.innerHTML = [['Şu anki seri', seri], ['En iyi seri', s.enIyi], ['Günlük kazı', s.oynanan],
      ['En derin kazı', sayi(s.enDerin) + ' m'], ['Ortalama', sayi(s.oynanan ? Math.round(s.toplam / s.oynanan) : 0) + ' m'], ['Zümrüt', s.cevher]]
      .map(([a, b]) => '<div><b>' + G.escape(b) + '</b><small>' + G.escape(a.toLocaleUpperCase('tr-TR')) + '</small></div>').join('');
    const parca = [bolum('BU CİHAZDA', izgara,
      ogeYap('p', 'defter-not', 'Seri, art arda oynanan günlük kazıları sayar. Yeni gün Türkiye saatiyle gece yarısı başlar; arşiv kazıları seriyi uzatmaz.'))];
    // Tamamlanan kazılar: arşiv ekranına götüren satır
    const ars = arsivBiten(), satir = ogeYap('button', 'defter-satir');
    satir.type = 'button';
    satir.append(ogeYap('span', '', 'Günlük ve arşiv kazıların'), ogeYap('span', 'defter-sayi', s.oynanan + ' günlük · ' + ars + ' arşiv →'));
    satir.addEventListener('click', () => { $('istat-modal').close(); $('menu-modal').close(); girisiKapat(); arsiv(); });
    parca.push(bolum('TAMAMLANAN KAZILAR', satir));
    // Bulunan cevherler: katman başına kaç kez
    const t = ogeYap('table', 'katman-tablo');
    for (const [k, ad, n] of [...Object.keys(KAT).map(k => [k, KAT[k], s.katman[k]]), ['zumrut', 'Zümrüt', s.cevher]]) {
      const tr = document.createElement('tr'), a = document.createElement('td'), b = document.createElement('td'), c = document.createElement('td');
      a.append(cevherTuval(k, 1.5)); b.innerHTML = '<b>' + ad + '</b>'; c.className = 'kez'; c.textContent = (n || 0) + ' kez'; tr.append(a, b, c); t.append(tr);
    }
    parca.push(bolum('BULDUĞUN CEVHERLER', t));
    // Kazanılan kostümler: seri kostümleri (kilitliler eşiğiyle), açılmışsa destekçi kostümleri
    if (KZ) {
      const iz = ogeYap('div', 'defter-kostumler');
      for (const id of KZ.SIRA) {
        const k = KZ.KOSTUMLER[id], acik = kostumAcik(id);
        if (k.destekci && !acik) continue;
        const kart = ogeYap('div', 'defter-kostum' + (acik ? '' : ' kilitli')), c = KZ.kare(id, 'bekle', 0, !acik);
        c.className = 'defter-kostum-resim';
        if (acik && k.parilti) c.style.filter = `drop-shadow(0 0 4px ${k.parilti})`;
        kart.append(c, ogeYap('span', 'defter-kostum-ad', k.ad), ogeYap('small', '', acik ? (k.destekci ? 'Destekçi' : 'Kazanıldı') : k.seri + ' günlük seri'));
        iz.append(kart);
      }
      const git = ogeYap('button', 'defter-satir', '');
      git.type = 'button'; git.append(ogeYap('span', '', 'Kostümlerini giy'), ogeYap('span', 'defter-sayi', 'Kostümler →'));
      git.addEventListener('click', () => { $('istat-modal').close(); kostumDoldur(); $('kostum-modal').showModal(); });
      parca.push(bolum('KAZANILAN KOSTÜMLER', iz, git));
    }
    parca.push(ogeYap('p', 'defter-not', 'Defterin yalnız bu tarayıcıda durur. Hesap yok; başka cihaza ya da tarayıcıya taşınmaz, tarayıcı verilerini silersen defter de silinir.'));
    if (!s.oynanan) parca.unshift(ogeYap('p', 'defter-bos', 'Defterin ilk günlük kazınla başlar.'));
    kutu.replaceChildren(...parca);
  }

  // ── Kostümler: seri kostümleri en iyi seriyle, destekçi kostümleri destekçi koduyla açılır (yalnız görünüm).
  //    Kazanılan kostüm kalıcıdır; seçim ayarlarda, destekçi belgesi zibilyon.destekci anahtarında saklanır. ──
  const KZ = window.ZibilyonKazim;
  const enIyiSeri = () => { const s = istatistik(); return Math.max(s.enIyi, s.seri); };
  const destekciMi = () => !!pref.getItem('zibilyon.destekci');
  const kostumAcik = id => { const k = KZ && KZ.KOSTUMLER[id]; return !!k && (k.destekci ? destekciMi() : k.seri <= enIyiSeri()); };
  function kostumUygula() {
    if (!sahne || !sahne.kz) return;
    const id = ayarlar().kostum; sahne.kz.kostum(kostumAcik(id) ? id : 'madenci'); sahne.ciz();
  }
  function kostumKart(id, giyili) {
    const k = KZ.KOSTUMLER[id], acik = kostumAcik(id);
    const b = ogeYap('button', 'kostum-kart' + (id === giyili ? ' giyili' : '') + (acik ? '' : ' kilitli')); b.type = 'button'; b.disabled = !acik;
    b.setAttribute('aria-pressed', String(id === giyili));
    const c = KZ.kare(id, 'bekle', 0); c.className = 'kostum-resim';   // kazanılmamış da görünür (kullanılamaz)
    if (k.parilti) c.style.filter = `drop-shadow(0 0 6px ${k.parilti})`;
    const kosul = k.destekci ? 'Destekçi' : k.seri + ' günlük seri';
    const durum = ogeYap('span', 'kostum-durum', id === giyili ? 'Giyiliyor' : acik ? (k.destekci ? 'Açık' : k.seri ? 'Kazanıldı' : 'Başlangıç') : kosul);
    if (!acik) durum.prepend(S.svg(S.KILIT, 2, 'kilit'), ' ');
    b.append(c, ogeYap('span', 'kostum-ad', k.ad), durum);
    b.setAttribute('aria-label', k.ad + ', ' + (acik ? (id === giyili ? 'giyiliyor' : 'açık, giymek için dokun') : (k.destekci ? 'destekçi koduyla açılır' : k.seri + ' günlük seriyle açılır')));
    if (acik) b.addEventListener('click', () => { ayarYaz({kostum: id}); kostumUygula(); Ses.dugme(); kostumDoldur(); });
    return b;
  }
  function kostumDoldur() {
    if (!KZ) return;
    const seri = enIyiSeri(), giyili = kostumAcik(ayarlar().kostum) ? ayarlar().kostum : 'madenci';
    $('kostum-alt').textContent = 'En iyi serin: ' + seri + ' gün. Açık bir kostüme dokunup giy.';
    $('kostum-izgara').replaceChildren(...KZ.SIRA.filter(id => !KZ.KOSTUMLER[id].destekci).map(id => kostumKart(id, giyili)));
    $('destekci-izgara').replaceChildren(...KZ.SIRA.filter(id => KZ.KOSTUMLER[id].destekci).map(id => kostumKart(id, giyili)));
    const var_ = destekciMi();
    $('destekci-form').hidden = var_;
    $('destekci-alt').textContent = var_ ? 'Bu cihazda destekçi kostümleri açık. Desteğin için teşekkürler!'
      : 'Oyunu destekleyenlere teşekkür kostümleri. Destekçi kodun varsa gir, bu cihazda açılsın.';
  }
  async function destekciEtkinlestir(e) {
    e.preventDefault();
    const kutu = $('destekci-kod'), tus = $('destekci-tus'), mesaj = $('destekci-mesaj'), kod = kutu.value.trim();
    if (!kod) { mesaj.textContent = 'Önce kodunu yaz.'; kutu.focus(); return; }
    tus.disabled = true; mesaj.textContent = 'Kod kontrol ediliyor…';
    try {
      pref.setItem('zibilyon.destekci', await API.destekci(kod));
      if (!destekciMi()) throw new Error('Bu tarayıcı kodu saklayamadı (gizli pencere olabilir).');
      kutu.value = ''; mesaj.textContent = 'Destekçi kostümleri açıldı. Teşekkürler!'; Ses.dugme(); kostumDoldur();
    } catch (h) { mesaj.textContent = h.message; kutu.classList.remove('salla'); void kutu.offsetWidth; kutu.classList.add('salla'); }
    finally { tus.disabled = false; }
  }

  /** Köşedeki ses tuşları: ikon ve erişilebilir ad ayara göre */
  function sesTusGuncelle() {
    const acik = ayarlar().ses !== false;
    document.querySelectorAll('[data-ses-tus]').forEach(b => {
      b.setAttribute('aria-pressed', String(acik)); b.setAttribute('aria-label', 'Ses efektleri: ' + (acik ? 'açık (kapatmak için dokun)' : 'kapalı (açmak için dokun)'));
      const img = b.querySelector('img'); img.dataset.ikon = acik ? 'ses' : 'sessiz'; img.src = S.png(S.IKONLAR[img.dataset.ikon], UI_PX);
    });
  }

  // ── Ayarlar ve yardım ──
  // Ayarlardaki aç/kapa anahtarları ve varsayılanları (ayar hiç yazılmamışsa)
  const ANAHTAR = {ses: true, renkKoru: false, duzeltme: true, yanlisSil: true};
  const anahtarDeger = k => { const v = ayarlar()[k]; return v === undefined ? ANAHTAR[k] : !!v; };
  function ayarAc() {
    document.querySelectorAll('[data-anahtar]').forEach(b => {   // aç/kapa anahtarları: durum ve yazı ayardan
      const a = anahtarDeger(b.dataset.anahtar); b.setAttribute('aria-checked', String(a)); b.firstElementChild.textContent = a ? 'AÇIK' : 'KAPALI';
    });
    if ($('sifirla-onay')) { $('sifirla-onay').hidden = true; $('sifirla-kutu').hidden = false; }   // sıfırla yalnız önizlemede var
    $('ayar-modal').showModal();
  }
  /** Oyun kayıtlarını ve istatistikleri siler (ayarlar kalır), giriş ekranına döner. */
  function sifirla() {
    try {
      const sil = [];
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('zibilyon.') && k !== 'zibilyon.ayarlar' && k !== 'zibilyon.destekci') sil.push(k); }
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
    document.querySelectorAll('[data-anahtar]').forEach(b => b.addEventListener('click', () => {
      const k = b.dataset.anahtar, yeni = !anahtarDeger(k); ayarYaz({[k]: yeni});
      if (k === 'ses') { if (yeni) { Ses.uyandir(); Ses.dugme(); } else Ses.sustur(); sesTusGuncelle(); }
      else { Ses.dugme(); }
      if (k === 'renkKoru') {
        temaUygula();
        if (sonEkran === 'sonuc-ekran' && oturum) {   // sonuç ekranındaki tuvaller yeni renklerle yeniden çizilir
          if (bugunSon) bugunCiz(oturum.view, bugunSon);
          grafikCiz(oturum.view.sorular);
        }
      }
      ayarAc();
    }));
    // Mobil: sanal klavye açılınca giriş kutusu görünür kalsın
    // Mobil: sanal klavye açılınca alt panel klavyenin üstüne çıkar
    if (window.visualViewport) {
      const klavye = () => {
        const k = Math.max(0, innerHeight - visualViewport.height - visualViewport.offsetTop), d = document.documentElement;
        d.style.setProperty('--klavye', k + 'px'); d.style.setProperty('--gorunur', visualViewport.height + 'px');
        // iOS: klavye açılınca görünen alan aşağı kayar; sahne ve üst katmanlar da onunla kayar (arkada boşluk kalmaz)
        // Klavye açıkken panel görünen alana sığar (soru üstte kalır): sıkı düzen, panel başa kaydırılır
        // Android (Chrome): klavye pencerenin kendisini kısaltır, k 0 kalır; açık olduğunu yazma kutusu odaktayken boyun kısalmasından anlarız
        // iOS 26: görünen alan klavyenin tamamı kadar kayabilir (k yine 0 kalır); kayma o durumda da telafi edilir
        const odak = document.activeElement && document.activeElement.tagName === 'INPUT';
        const acik = k > 80 || (odak && sahne && sahne.enBoy - visualViewport.height > 120);
        d.style.setProperty('--vv-y', (acik ? Math.max(0, Math.round(visualViewport.offsetTop)) : 0) + 'px');
        d.classList.toggle('klavye-acik', acik); if (acik) $('oyun').scrollTop = 0;
        sahne && sahne.ciz();
      };
      visualViewport.addEventListener('resize', klavye); visualViewport.addEventListener('scroll', klavye);
      document.addEventListener('focusout', () => setTimeout(klavye, 50));   // kutudan çıkınca sıkı düzen hemen kalksın
    }
    addEventListener('pageshow', e => { if (e.persisted && oturum) ciz(); });
    // "Nasıl oynanır" kendiliğinden açılmaz (kullanıcı kararı); menüden açılır.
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
    $('giris-nasil').addEventListener('click', () => $('yardim-modal').showModal());
    $('giris-arsiv-ac').addEventListener('click', () => { girisiKapat(); arsiv(); });
    $('giris-istat-ac').addEventListener('click', () => { istatistikDoldur(); $('istat-modal').showModal(); });
    $('giris-arsiv').addEventListener('click', () => { $('menu-modal').close(); girisiKapat(); arsiv(); });
    $('menu-istat').addEventListener('click', () => { istatistikDoldur(); menudenAc($('istat-modal')); });
    const kostumAc = () => { kostumDoldur(); if (!$('kostum-modal').open) $('kostum-modal').showModal(); };
        $('menu-kostum').addEventListener('click', () => { $('menu-modal').close(); kostumAc(); });
    $('destekci-form').addEventListener('submit', destekciEtkinlestir);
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
    yuklendi();
  }
  // Açılış: sahne, ikonlar ve piksel yazı tipi hazır olana dek arayüz gizli (boş kutular görünmesin); en çok 1,5 sn beklenir
  function yuklendi() {
    const ac = () => requestAnimationFrame(() => document.documentElement.classList.remove('yukleniyor'));
    Promise.race([document.fonts ? document.fonts.ready : Promise.resolve(), bekle(1500)]).then(() => { if (sahne) sahne.ciz(); ac(); }, ac);
  }
  window.ZibilyonOyun = {paylasMetni, BASLANGIC};
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', kur) : kur();
})();
