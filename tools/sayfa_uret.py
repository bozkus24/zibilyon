#!/usr/bin/env python3
"""index.html, 404.html ve metin sayfalarını (tools/metin_sayfalari.py: hakkinda.html, gizlilik.html) üretir. Zibilyon bağımsız bir oyundur: çerez/rıza bloğu, reklam etiketi,
üçüncü taraf betik ya da başka bir siteye bağımlılık yoktur.
Kullanım: python3 tools/sayfa_uret.py
"""
from pathlib import Path

import metin_sayfalari

KOK = Path(__file__).resolve().parent.parent
# Alan adı henüz belli değil: canonical, og:url ve mutlak adres isteyen görsel etiketleri (og:image, twitter:image)
# adres belli olunca eklenecek (game.js paylaşım metnine de). Sayfa içi bütün yollar göreli.

TEMA_INIT = '''<script>
/* Tema-init: oyun yalnız gece madenidir (ilk boyamadan önce; açık renkli yanıp sönme olmasın). */
(function(){document.documentElement.dataset.theme="dark";try{if(JSON.parse(localStorage.getItem("zibilyon.ayarlar")||"{}").renkKoru)document.documentElement.dataset.renk="koru";}catch(e){}if(location.hash!=="#arsiv")document.documentElement.classList.add("giris-acik");var h=document.documentElement;h.classList.add("yukleniyor");setTimeout(function(){h.classList.remove("yukleniyor");},4000);})();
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
<link rel="apple-touch-icon" href="apple-touch-icon.png">
<link rel="manifest" href="site.webmanifest">
<meta name="apple-mobile-web-app-title" content="Zibilyon">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Zibilyon">
<meta property="og:title" content="Zibilyon">
<meta property="og:description" content="Kategori sorusuna en nadir cevabı ver, derinlere kaz.">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="Zibilyon">
<meta name="twitter:description" content="Kategori sorusuna en nadir cevabı ver, derinlere kaz.">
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
</div>
<div id="giris" class="acilis">
  <button class="ikon-tus kose sol" id="menu-ac" type="button" aria-label="Menü" aria-haspopup="dialog"><img data-ikon="menu" alt=""></button>
  <button class="ikon-tus kose sag" id="giris-ayar" type="button" aria-label="Ayarlar" aria-haspopup="dialog"><img data-ikon="ayar" alt=""></button>
  <button class="ikon-tus kose sag alt1" id="giris-ses" type="button" data-ses-tus aria-label="Ses efektleri: açık" aria-pressed="true"><img data-ikon="ses" alt=""></button>
  <div class="acilis-icerik">
    <div class="acilis-ust">
      <h1 class="acilis-logo">ZİBİLYON</h1>
      <p class="acilis-alt-baslik"><span>GÜNLÜK KAZI</span></p>
      <p class="acilis-tag">7 soru · 25 saniye · nadir cevap daha derine</p>
    </div>
    <div class="acilis-alt">
      <button class="acilis-nasil" id="giris-nasil" type="button" aria-haspopup="dialog">NASIL OYNANIR</button>
      <button class="tas vurgu acilis-basla" id="giris-basla" type="button">Kazmaya Başla</button>
      <div class="acilis-satir">
        <p class="acilis-gun"><span id="giris-gun"></span><span class="acilis-seri" id="giris-seri"></span></p>
        <div class="acilis-tuslar">
          <button class="tas" id="giris-arsiv-ac" type="button">ARŞİV</button>
          <button class="tas" id="giris-istat-ac" type="button" aria-haspopup="dialog">İSTATİSTİK</button>
        </div>
      </div>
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
      <p class="kapanis-baslik">KAZI DEFTERİ</p>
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

<dialog id="yardim-modal" class="yardim-modal" aria-labelledby="yardim-baslik">
  <div class="modal-ust"><h2 id="yardim-baslik">NASIL OYNANIR</h2><button class="menu-kapat" type="button" data-kapat aria-label="Kapat">X</button></div>
  <ul class="yardim-liste">
    <li>HER GÜN 7 SORU VAR, HERKES AYNI SORULARI ALIR.</li>
    <li>HER SORU İÇİN 25 SANİYEN VAR.</li>
    <li>CEVABIN NE KADAR AZ KİŞİNİN AKLINA GELİRSE O KADAR DERİNE KAZARSIN.</li>
    <li>HERKESİN SÖYLEDİĞİ CEVAP KÖMÜRDE KALIR.</li>
    <li>“BUNU KİMSE BİLMEZ” DEDİĞİN CEVAP ÇOĞU ZAMAN DEMİR ÇIKAR.</li>
    <li>HER SORUNUN TEK BİR ZÜMRÜDÜ VAR. BULURSAN EN DERİNE İNERSİN.</li>
    <li>GÜNDE BİR KAZI HAKKIN VAR. KUSURSUZ BİR GÜN 7.000 METREDE BİTER.</li>
  </ul>
  <p class="yardim-daha"><a href="hakkinda.html">Puanlar ve sık sorulanlar →</a></p>
  <p class="kaynak-not"><small>Veri kaynakları: wordfreq (CC BY-SA 4.0), Vikiveri ve Wikimedia (CC0). Yazı tipi: Jersey 10 (SIL OFL 1.1). Tüm çizimler Zibilyon'a özgüdür.</small></p>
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
    <button type="button" id="menu-kostum"><img data-ikon="kostum" alt="">KOSTÜMLER</button>
  </nav>
  <p class="menu-bolum">HAKKINDA</p>
  <nav class="menu-baglar" aria-label="Bilgi sayfaları"><a href="hakkinda.html">HAKKINDA VE SSS</a><a href="gizlilik.html">GİZLİLİK</a></nav>
  <p class="menu-gizlilik">Çerez, reklam ve analitik yok. İlerlemen ve istatistiklerin yalnız bu tarayıcıda saklanır.
    Cevapların ve gönderdiğin geri bildirim yalnız oyun için sunucuya gider; kimlik bilgisi tutulmaz.</p>
  <p class="menu-alt">zibilyonda bir.</p>
</dialog>

<dialog id="kostum-modal" class="kostum-modal" aria-labelledby="kostum-baslik">
  <h2 id="kostum-baslik">Kostümler</h2>
  <p class="kostum-alt" id="kostum-alt"></p>
  <div class="kostum-kaydir">
    <div class="kostum-izgara" id="kostum-izgara"></div>
    <h3 class="kostum-bolum">Destekçi kostümleri</h3>
    <p class="kostum-alt" id="destekci-alt"></p>
    <div class="kostum-izgara" id="destekci-izgara"></div>
    <form class="destekci-form" id="destekci-form" autocomplete="off">
      <label class="sr" for="destekci-kod">Destekçi kodu</label>
      <input id="destekci-kod" maxlength="40" placeholder="Destekçi kodun" autocapitalize="characters" spellcheck="false" enterkeyhint="done">
      <button class="tas" id="destekci-tus" type="submit">Etkinleştir</button>
    </form>
    <p class="destekci-mesaj" id="destekci-mesaj" role="status" aria-live="polite"></p>
  </div>
  <div class="tuslar"><button class="tas" type="button" data-kapat>Kapat</button></div>
</dialog>

<dialog id="istat-modal" aria-labelledby="istat-baslik">
  <h2 id="istat-baslik">İstatistikler</h2>
  <div class="istat-izgara" id="istat-modal-icerik"></div>
  <table class="katman-tablo" id="istat-katman"></table>
  <div class="tuslar"><button class="tas vurgu" type="button" data-kapat>Kapat</button></div>
</dialog>

<dialog id="ayar-modal" class="ayar-modal" aria-labelledby="ayar-baslik">
  <div class="modal-ust"><h2 id="ayar-baslik">AYARLAR</h2><button class="menu-kapat" type="button" data-kapat aria-label="Ayarları kapat">X</button></div>
  <div class="ayar-satir"><div><p class="ayar-ad" id="ay-renkKoru">RENK KÖRÜ MODU</p><p class="ayar-not">Daha parlak yazılar ve birbirinden daha kolay ayrılan katman renkleri.</p></div>
    <button class="anahtar" type="button" role="switch" data-anahtar="renkKoru" aria-labelledby="ay-renkKoru" aria-checked="false"><span>KAPALI</span></button></div>
  <div class="ayar-satir"><div><p class="ayar-ad" id="ay-duzeltme">CEVAP DÜZELTMELERİ</p><p class="ayar-not">Düzeltilen cevapları puanlamadan önce göster. Kapalıyken doğrudan kabul edilir.</p></div>
    <button class="anahtar" type="button" role="switch" data-anahtar="duzeltme" aria-labelledby="ay-duzeltme" aria-checked="false"><span>KAPALI</span></button></div>
  <div class="ayar-satir"><div><p class="ayar-ad" id="ay-yanlisSil">YANLIŞ CEVABI SİL</p><p class="ayar-not">Kabul edilmeyen cevap kutudan silinir. Kapalıysa yazdığın kalır, düzeltip yeniden gönderirsin.</p></div>
    <button class="anahtar" type="button" role="switch" data-anahtar="yanlisSil" aria-labelledby="ay-yanlisSil" aria-checked="false"><span>KAPALI</span></button></div>
  <!-- İlerlemeyi sıfırla: yayındaki sitede yok (kullanıcı kararı); yalnız önizleme paketi buraya ekler -->
</dialog>
<div class="toast" id="toast" role="status" aria-live="polite"></div>
</div>
<script src="api.js"></script>
<script src="sprites.js"></script>
<script src="kazim.js"></script>
<script src="ses.js"></script>
<script src="zemin.js"></script>
<script src="sahne.js"></script>
<script src="game.js"></script>
'''

BILGI = ''

# 404: Netlify bulunamayan her adreste bu sayfayı o adresin altında gösterir (ör. /a/b/c). Göreli yol orada çalışmaz;
# bu yüzden sayfa kendi kendine yeter: stil satır içi, yazı tipi ve dönüş bağlantısı sitenin kökünü (/) varsayar.
# Oyun bir alt yolda yayınlanırsa KOK_YOL değişir. Betik yok (CSP: yalnız satır içi stil serbest).
KOK_YOL = '/'
KAZMA = [   # 16x16 çapraz piksel kazma: X/x çelik baş (açık/gölge), H/h ahşap sap (açık/gölge)
    '....XXX.........', '....xxXXX.......', '.....xxxXXX.....', '........xxXX....',
    '..........xXX...', '.........HhxXX..', '........Hhh.xXX.', '.......Hhh...xX.',
    '......Hhh....xXX', '.....Hhh......xX', '....Hhh.......xX', '...Hhh.........X',
    '..Hhh...........', '.Hhh............', 'Hhh.............', 'hh..............']


def kazma_svg():
    renk = {'X': '#a8b0bd', 'x': '#5b6270', 'H': '#8a5a2b', 'h': '#4b2e17'}
    kutu = ''.join(f'<rect x="{i}" y="{j}" width="1" height="1" fill="{renk[c]}"/>'
                   for j, satir in enumerate(KAZMA) for i, c in enumerate(satir) if c in renk)
    return f'<svg viewBox="0 0 16 16" width="80" height="80" shape-rendering="crispEdges" aria-hidden="true">{kutu}</svg>'


def sayfa_404():
    return f'''<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Sayfa bulunamadı · Zibilyon</title>
<meta name="robots" content="noindex">
<meta name="theme-color" content="#17151b">
<link rel="icon" type="image/png" href="{KOK_YOL}favicon.png">
<style>
@font-face{{font-family:"Jersey 10";font-display:swap;src:url({KOK_YOL}assets/fonts/jersey-10-latin-400-normal.woff2) format("woff2");unicode-range:U+0000-00FF,U+0131}}
@font-face{{font-family:"Jersey 10";font-display:swap;src:url({KOK_YOL}assets/fonts/jersey-10-latin-ext-400-normal.woff2) format("woff2");unicode-range:U+0100-02BA}}
html{{color-scheme:dark}}
body{{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px 16px;box-sizing:border-box;background:#17151b;color:#f4efe6;
  font:400 22px/1.3 "Jersey 10",ui-monospace,monospace;text-align:center}}
main{{max-width:420px;padding:28px 24px;background:#2b2830;border:2px solid #4d4855;box-shadow:0 6px 0 #0a090c}}
svg{{display:block;margin:0 auto 12px;image-rendering:pixelated}}
.kod{{margin:0;font-size:28px;letter-spacing:6px;color:#b9b0a6}}
h1{{margin:4px 0 12px;font-size:56px;line-height:1;font-weight:400;letter-spacing:2px;color:#ffe27a;text-shadow:0 4px 0 #0a090c}}
p{{margin:0 0 22px;color:#b9b0a6}}
a{{display:inline-block;padding:12px 20px;background:#d49a1a;color:#0a090c;text-decoration:none;letter-spacing:3px;box-shadow:0 4px 0 #7a4f08}}
a:hover,a:focus-visible{{background:#ffe27a;outline:none}}
</style>
</head>
<body>
<main>
{kazma_svg()}
<p class="kod">404</p>
<h1>BU KUYU BOŞ</h1>
<p>Aradığın sayfa burada yok. Ya hiç kazılmadı ya da çoktan göçtü.</p>
<a href="{KOK_YOL}">ZİBİLYON'A DÖN</a>
</main>
</body>
</html>
'''


def main():
    sayfa = BAS.format(tema=TEMA_INIT) + UYGULAMA + '\n' + BILGI + '</body>\n</html>\n'
    (KOK / 'index.html').write_text(sayfa)
    print('index.html yazıldı', len(sayfa), 'bayt')
    (KOK / '404.html').write_text(sayfa_404())
    print('404.html yazıldı')
    for ad, uret in metin_sayfalari.SAYFALAR.items():
        (KOK / ad).write_text(uret())
        print(ad, 'yazıldı')


if __name__ == '__main__':
    main()
