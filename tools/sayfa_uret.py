#!/usr/bin/env python3
"""index.html üretir. Zibilyon bağımsız bir oyundur: çerez/rıza bloğu, reklam etiketi,
üçüncü taraf betik ya da başka bir siteye bağımlılık yoktur.
Kullanım: python3 tools/sayfa_uret.py
"""
from pathlib import Path

KOK = Path(__file__).resolve().parent.parent
ADRES = 'https://trpuzzle.com/zibilyon/'   # TrPuzzle /zibilyon/ yolu bu siteye vekâlet eder; değişirse burası ve game.js içindeki ADRES

TEMA_INIT = '''<script>
/* Tema-init: oyun yalnız gece madenidir (ilk boyamadan önce; açık renkli yanıp sönme olmasın). */
(function(){document.documentElement.dataset.theme="dark";if(location.hash!=="#arsiv")document.documentElement.classList.add("giris-acik");})();
</script>'''

BAS = '''<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Zibilyon · Günlük kazı oyunu</title>
<meta name="description" content="Zibilyon: günlük Türkçe kazı ve bilgi oyunu. Yedi kategori sorusuna en nadir doğru cevabı ver, madenci Kazım'la derinlere in.">
<meta name="theme-color" content="#17151b">
<link rel="icon" type="image/png" href="favicon.png">
<link rel="canonical" href="{adres}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Zibilyon">
<meta property="og:title" content="Zibilyon">
<meta property="og:description" content="Kategori sorusuna en nadir cevabı ver, derinlere kaz.">
<meta property="og:image" content="{adres}og.png?v=2">
<meta property="og:image:width" content="512">
<meta property="og:image:height" content="512">
<meta property="og:url" content="{adres}">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="Zibilyon">
<meta name="twitter:description" content="Kategori sorusuna en nadir cevabı ver, derinlere kaz.">
<meta name="twitter:image" content="{adres}og.png?v=2">
{tema}
<link rel="preload" href="assets/fonts/jersey-10-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="style.css">
</head>
<body>
'''

UYGULAMA = '''<canvas class="sahne piksel" id="sahne" role="img" aria-label="Maden kuyusu: madenci Kazım kafeste"></canvas>
<canvas class="isci-katman piksel" id="isci-katman" aria-hidden="true"></canvas>
<div class="kazim-katman" id="kazim" aria-hidden="true"></div>
<div class="cetvel" id="cetvel" aria-hidden="true"></div>
<div class="kazi-etiket" id="kazi-etiket" role="status" aria-live="polite" hidden></div>
<div class="hud" aria-label="Kazı durumu">
  <div class="hud-kutu sol"><small>DERİNLİK</small><b id="hud-derinlik">0 m</b></div>
  <div class="hud-orta" aria-hidden="true"><span class="ilerleme" id="hud-ilerleme"></span><small id="hud-soru">SORU 1/7</small></div>
  <div class="hud-kutu sag"><small>SKOR</small><b id="hud-skor">0</b></div>
</div>
<div class="sonuc-koseler">
  <button class="ikon-tus kose-sabit sol" id="sonuc-menu" type="button" aria-label="Menü" aria-haspopup="dialog"><img data-ikon="menu" alt=""></button>
  <button class="ikon-tus kose-sabit sag" id="sonuc-ayar" type="button" aria-label="Ayarlar" aria-haspopup="dialog"><img data-ikon="ayar" alt=""></button>
  <button class="ikon-tus kose-sabit sag alt1" id="sonuc-ses" type="button" data-ses-tus aria-label="Ses efektleri: açık" aria-pressed="true"><img data-ikon="ses" alt=""></button>
  <button class="ikon-tus kose-sabit sag alt2" id="sonuc-kostum" type="button" aria-label="Kostümler" aria-haspopup="dialog"><img data-ikon="kostum" alt=""></button>
</div>
<div id="giris" class="acilis">
  <button class="ikon-tus kose sol" id="menu-ac" type="button" aria-label="Menü" aria-haspopup="dialog"><img data-ikon="menu" alt=""></button>
  <button class="ikon-tus kose sag" id="giris-ayar" type="button" aria-label="Ayarlar" aria-haspopup="dialog"><img data-ikon="ayar" alt=""></button>
  <button class="ikon-tus kose sag alt1" id="giris-ses" type="button" data-ses-tus aria-label="Ses efektleri: açık" aria-pressed="true"><img data-ikon="ses" alt=""></button>
  <button class="ikon-tus kose sag alt2" id="giris-kostum" type="button" aria-label="Kostümler" aria-haspopup="dialog"><img data-ikon="kostum" alt=""></button>
  <div class="acilis-icerik">
    <div class="acilis-ust">
      <h1 class="acilis-logo">ZİBİLYON</h1>
      <p class="acilis-tag">En nadir cevabı ver, derinlere kaz.</p>
    </div>
    <div class="acilis-alt">
      <button class="tas vurgu acilis-basla" id="giris-basla" type="button">Kazmaya Başla</button>
      <p class="acilis-gun" id="giris-gun"></p>
      <p class="acilis-istat" id="giris-istat"></p>
    </div>
  </div>
</div>
<div id="app">
<main id="oyun">
  <section id="oyun-ekran" class="panel" aria-labelledby="soru">
    <p class="soru-ust"><span class="soru-no" id="soru-no">1/7</span><span class="ilerleme" id="ilerleme" role="img"></span><span class="derinlik" id="derinlik" aria-live="polite" aria-label="Derinlik">0 m</span></p>
    <h2 class="soru" id="soru">Yükleniyor…</h2>
    <div class="fitil" id="fitil" role="timer" aria-label="Kalan süre"><canvas class="piksel" id="fitil-tuval" aria-hidden="true"></canvas><span class="fitil-sn" id="fitil-sn" aria-live="off">25</span></div>
    <form class="giris" id="form" autocomplete="off">
      <label class="sr" for="cevap">Cevabın</label>
      <input id="cevap" name="cevap" type="text" lang="tr" maxlength="60" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="go" placeholder="Cevabını yaz…">
      <button class="tas vurgu" id="kaz" type="submit">Kaz</button>
    </form>
    <p class="geri-bildirim" id="geri-bildirim" role="status" aria-live="polite"></p>
  </section>

  <section id="aciklama-ekran" class="panel gizli" aria-live="polite">
    <div id="aciklama-kart"></div>
    <div class="tuslar ortala"><button class="tas vurgu" id="devam" type="button">Daha derine ▼</button></div>
  </section>

  <section id="sonuc-ekran" class="panel gizli" aria-labelledby="sonuc-baslik">
    <p class="soru-no sonuc-ust" id="sonuc-ust">Kazı tamamlandı</p>
    <h2 class="soru" id="sonuc-baslik">Zibilyon</h2>
    <p class="buyuk-sayi sonuc-skor"><span id="sonuc-puan">0</span><span class="sonuc-m" id="sonuc-derinlik">-0 m</span></p>
    <p class="unvan" id="sonuc-unvan"></p>
    <div class="bugun" id="bugun" hidden>
      <p class="bugun-yuzde" id="bugun-yuzde"></p>
      <canvas class="piksel" id="bugun-tuval" role="img"></canvas>
      <p class="bugun-alt" id="bugun-alt"></p>
    </div>
    <h3 class="ara-baslik">Kazılan madenler <small>soru başına puan</small></h3>
    <div class="grafik" id="grafik"></div>
    <p class="sr" id="karot-sr"></p>
    <h3 class="ara-baslik">Unvanlar <small>skora göre</small></h3>
    <table class="unvan-tablo" id="unvan-tablo"></table>
    <div class="sonuc-tuslar">
      <button class="st-tus st-kopyala" id="kopyala" type="button">SONUCU KOPYALA</button>
      <button class="st-tus st-paylas" id="paylas" type="button">PAYLAŞ</button>
      <button class="st-tus st-arsiv" id="sonuc-arsiv" type="button">ARŞİV</button>
    </div>
    <h3 class="ara-baslik">Cevapların nadirliği <small>bir soruya dokun, tüm cevapları gör</small></h3>
    <ol class="defter" id="defter"></ol>
    <div class="kapanis">
      <p class="kapanis-baslik">SEYİR DEFTERİ</p>
      <div class="istat" id="istat"></div>
      <p class="sonraki" id="sonraki"></p>
      <form class="fikir" id="fikir-form" autocomplete="off">
        <label class="kapanis-baslik" for="fikir">SORU FİKRİN Mİ VAR? NE SORALIM, YAZ</label>
        <div class="fikir-satir"><input id="fikir" maxlength="80" lang="tr" placeholder="bir bulut türü söyle…" enterkeyhint="send"><button class="fikir-gonder" type="submit">GÖNDER</button></div>
      </form>
      <p class="kapanis-baslik" id="puanla-baslik">BU KAZI NASILDI? 1 = İDARE EDER · 5 = HARİKA</p>
      <div class="puanla" id="puanla" role="group" aria-labelledby="puanla-baslik"></div>
      <form class="fikir puan-not" id="puan-not-form" autocomplete="off" hidden>
        <label class="kapanis-baslik" for="puan-not">NOTUN VAR MI? NE İYİYDİ, NE DEĞİLDİ</label>
        <div class="fikir-satir"><input id="puan-not" maxlength="200" lang="tr" placeholder="üçüncü soru çok dardı…" enterkeyhint="send"><button class="fikir-gonder" type="submit">GÖNDER</button></div>
      </form>
      <p class="puan-tesekkur" id="puan-tesekkur" hidden>Teşekkürler! Puanın kaydedildi.</p>
    </div>
  </section>

  <section id="arsiv-ekran" class="panel gizli" aria-labelledby="arsiv-baslik">
    <h2 class="soru" id="arsiv-baslik">Arşiv</h2>
    <p>Geçmiş günlerin kazılarını oyna. Arşiv oyunları istatistiğe işlemez.</p>
    <ul class="arsiv-liste" id="arsiv-liste"></ul>
    <div class="tuslar"><button class="tas" id="arsiv-geri" type="button">Bugüne dön</button></div>
  </section>

  <section id="mesaj-ekran" class="panel gizli">
    <p id="mesaj-metin" role="status"></p>
    <div class="tuslar"><button class="tas vurgu" id="bugune-don" type="button">Yeniden dene</button><button class="tas" id="mesaj-arsiv" type="button">Arşiv</button></div>
  </section>
</main>

<dialog id="yardim-modal" aria-labelledby="yardim-baslik">
  <h2 id="yardim-baslik">Nasıl oynanır?</h2>
  <p>Her gün <b>7 soru</b> gelir: “Bir meyve söyle” gibi. Her soru için <b>25 saniyen</b> var. Aklına gelen <b>tek</b> cevabı yaz, “Kaz”a bas.</p>
  <p>Cevabın ne kadar <b>nadir</b>sa o kadar derine inersin. Herkesin söyleyeceği cevaplar yüzeyde kalır, kimsenin aklına gelmeyenler elmasa ulaşır.</p>
  <table class="katman-tablo"><tbody>
    <tr><td><span data-cevher="zumrut" data-olcek="1.5"></span></td><td><b>Zibilyonda bir</b></td><td>+1.000 m</td><td>zümrüt: her soruda tek cevap, elle seçilir</td></tr>
    <tr><td><span data-cevher="elmas" data-olcek="1.5"></span></td><td><b>Elmas</b></td><td>+850 m</td><td>çok derin: neredeyse kimsenin aklına gelmez</td></tr>
    <tr><td><span data-cevher="altin" data-olcek="1.5"></span></td><td><b>Altın</b></td><td>+600 m</td><td>çok nadir</td></tr>
    <tr><td><span data-cevher="gumus" data-olcek="1.5"></span></td><td><b>Gümüş</b></td><td>+300 m</td><td>nadir</td></tr>
    <tr><td><span data-cevher="demir" data-olcek="1.5"></span></td><td><b>Demir</b></td><td>+150 m</td><td>fazla zekice: “kimse bilmez” sanılan ama herkesin söylediği</td></tr>
    <tr><td><span data-cevher="komur" data-olcek="1.5"></span></td><td><b>Kömür</b></td><td>+100 m</td><td>sıradan: herkesin ilk aklına gelen</td></tr>
  </tbody></table>
  <p>Her soruda <b>tek bir cevap</b> “Zibilyonda bir”dir: maden karşılığı nadir bir <b>zümrüt</b> <span data-yildiz="2"></span>. Onu bulursan kart yeşil parıldar.</p>
  <p>Kabul edilmeyen cevapta süre işlemeye devam eder; tekrar deneyebilirsin. Fitil sönerse o soru 0 metre.</p>
  <p>Günde <b>tek kazı</b>: yedi sorunun derinlikleri toplanır, kusursuz gün 7.000 metrede biter.</p>
  <p class="kaynak-not"><small>Veri kaynakları: wordfreq (CC BY-SA 4.0), Vikiveri ve Wikimedia (CC0). Yazı tipi: Jersey 10 (SIL OFL 1.1). Tüm çizimler Zibilyon'a özgüdür.</small></p>
  <div class="tuslar"><button class="tas vurgu" type="button" data-kapat>Anladım</button></div>
</dialog>

<dialog id="menu-modal" class="menu" aria-labelledby="menu-baslik">
  <div class="menu-ust">
    <div><p class="menu-ust-etiket">ZİBİLYON</p><h2 class="menu-baslik" id="menu-baslik">MENÜ</h2></div>
    <button class="menu-kapat" type="button" data-kapat aria-label="Menüyü kapat">X</button>
  </div>
  <p class="menu-bolum">KAZIYA GİR</p>
  <nav class="menu-izgara" aria-label="Menü">
    <button type="button" id="menu-gunluk"><img data-ikon="gunluk" alt="">GÜNLÜK KAZI</button>
    <button type="button" id="giris-arsiv"><img data-ikon="arsiv" alt="">ARŞİV</button>
    <button type="button" id="menu-istat"><img data-ikon="istatistik" alt="">İSTATİSTİKLER</button>
    <button type="button" id="menu-ayar"><img data-ikon="ayar" alt="">AYARLAR</button>
    <button type="button" id="giris-yardim"><img data-ikon="yardim" alt="">NASIL OYNANIR</button>
  </nav>
  <p class="menu-bolum">TRPUZZLE</p>
  <a class="menu-trp" href="https://trpuzzle.com/">TÜM OYUNLAR</a>
  <p class="menu-trp-alt"><a href="https://trpuzzle.com/hakkinda.html">Hakkında</a> · <a href="https://trpuzzle.com/iletisim.html">İletişim</a> · <a href="https://trpuzzle.com/gizlilik.html">Gizlilik</a> · <a href="https://trpuzzle.com/kosullar.html">Koşullar</a></p>
  <p class="menu-alt">zibilyonda bir.</p>
</dialog>

<dialog id="kostum-modal" class="kostum-modal" aria-labelledby="kostum-baslik">
  <h2 id="kostum-baslik">Kostümler</h2>
  <p class="kostum-alt" id="kostum-alt"></p>
  <div class="kostum-izgara" id="kostum-izgara"></div>
  <div class="tuslar"><button class="tas" type="button" data-kapat>Kapat</button></div>
</dialog>

<dialog id="istat-modal" aria-labelledby="istat-baslik">
  <h2 id="istat-baslik">İstatistikler</h2>
  <div class="istat" id="istat-modal-icerik"></div>
  <table class="katman-tablo" id="istat-katman"></table>
  <div class="tuslar"><button class="tas vurgu" type="button" data-kapat>Kapat</button></div>
</dialog>

<dialog id="ayar-modal" aria-labelledby="ayar-baslik">
  <h2 id="ayar-baslik">Ayarlar</h2>
  <p>Ses</p>
  <div class="secim"><button class="tas" type="button" data-ses="acik" aria-pressed="true">Açık</button><button class="tas" type="button" data-ses="kapali" aria-pressed="false">Kapalı</button></div>
  <!-- İlerlemeyi sıfırla: yayındaki sitede yok (kullanıcı kararı); yalnız önizleme paketi buraya ekler -->
  <p><small>Zibilyon çerez, reklam ve analitik kullanmaz. İlerlemen ve tercihlerin yalnız bu tarayıcıda durur; cevapların yalnız kontrol için oyun sunucusuna gider. Günü bitirince yalnız kazı derinliğin, kimliksiz olarak günün dağılımına eklenir; isteğe bağlı kazı puanın ve soru önerin de kimliksiz saklanır.</small></p>
  <div class="tuslar"><button class="tas vurgu" type="button" data-kapat>Kapat</button></div>
</dialog>
<div class="toast" id="toast" role="status" aria-live="polite"></div>
</div>
<script src="api.js"></script>
<script src="sprites.js"></script>
<script src="kazim.js"></script>
<script src="game.js"></script>
'''

BILGI = ''


def main():
    sayfa = BAS.format(adres=ADRES, tema=TEMA_INIT) + UYGULAMA + '\n' + BILGI + '</body>\n</html>\n'
    (KOK / 'index.html').write_text(sayfa)
    print('index.html yazıldı', len(sayfa), 'bayt')


if __name__ == '__main__':
    main()
