"""Metin sayfaları: hakkinda.html (hakkında ve sık sorulanlar) ve gizlilik.html.
tools/sayfa_uret.py çağırır; sayfaları elle düzenleme.

Her sayfa tek dosyadır (stil satır içi, betik yok, yalnız yerel yazı tipi) ve index.html'in yanında durur:
bütün yollar göreli, oyun bir alt yolda sunulsa da çalışır.
Metinler oyunun gerçek davranışını anlatır; davranış değişirse (saklanan veri, puanlar, süre) burası da değişir.
"""
from html import escape

# İletişim e-postası: belli olunca buraya yazılır; boşken sayfalar oyun içi geri bildirim yolunu gösterir.
ILETISIM = ''
GUNCELLEME = '20 Aralık 2026'   # gizlilik metni her değiştiğinde güncellenir

STIL = '''@font-face{font-family:"Jersey 10";font-display:swap;src:url(assets/fonts/jersey-10-latin-400-normal.woff2) format("woff2");unicode-range:U+0000-00FF,U+0131}
@font-face{font-family:"Jersey 10";font-display:swap;src:url(assets/fonts/jersey-10-latin-ext-400-normal.woff2) format("woff2");unicode-range:U+0100-02BA}
html{color-scheme:dark;-webkit-text-size-adjust:100%}
body{margin:0;background:#17151b;color:#e9e3da;font:400 22px/1.4 "Jersey 10",ui-monospace,monospace}
.sayfa{box-sizing:border-box;max-width:720px;margin:0 auto;padding:20px 16px 48px}
.ust{display:flex;align-items:center;justify-content:space-between;gap:12px;padding-bottom:14px;border-bottom:2px dashed #4d4855}
.logo{color:#ffe27a;text-decoration:none;font-size:30px;letter-spacing:3px;text-shadow:0 3px 0 #0a090c}
.don{color:#17151b;background:#d49a1a;text-decoration:none;padding:6px 12px;letter-spacing:2px;box-shadow:0 3px 0 #7a4f08;white-space:nowrap}
.don:hover,.don:focus-visible,.logo:focus-visible{outline:none;filter:brightness(1.15)}
h1{margin:28px 0 6px;font-size:48px;line-height:1;font-weight:400;letter-spacing:2px;color:#ffe27a;text-shadow:0 4px 0 #0a090c}
.alt{margin:0 0 8px;color:#b9b0a6}
h2{display:flex;align-items:center;gap:12px;margin:34px 0 10px;font-size:24px;font-weight:400;letter-spacing:4px;color:#b9b0a6}
h2::after{content:"";flex:1;border-top:2px dashed #4d4855}
h3{margin:22px 0 4px;font-size:24px;font-weight:400;color:#ffe27a}
p,li{margin:0 0 10px}
ul{margin:0 0 10px;padding-left:22px}
li::marker{color:#d49a1a}
a{color:#ffe27a}
b{font-weight:400;color:#ffffff}
.kutu{margin:18px 0;padding:14px 16px;background:#2b2830;border:2px solid #4d4855;box-shadow:0 4px 0 #0a090c}
.kutu p:last-child,.kutu ul:last-child{margin-bottom:0}
table{width:100%;border-collapse:collapse;margin:6px 0 12px}
th,td{padding:4px 8px;text-align:left;border-bottom:2px dashed #4d4855}
th{font-weight:400;color:#b9b0a6}
td:last-child,th:last-child{text-align:right}
.k-komur{color:#9a9aa6}.k-demir{color:#d07f55}.k-gumus{color:#eef2f7}.k-altin{color:#ffe27a}.k-elmas{color:#3fb7d9}.k-zumrut{color:#2fc47a}
.alt-bag{margin-top:40px;padding-top:14px;border-top:2px dashed #4d4855;color:#b9b0a6}
.alt-bag a{margin-right:16px}
@media (max-width:420px){body{font-size:20px}h1{font-size:40px}.logo{font-size:26px}}'''


def sablon(ad, baslik, aciklama, govde):
    return f'''<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{escape(baslik)} · Zibilyon</title>
<meta name="description" content="{escape(aciklama)}">
<meta name="theme-color" content="#17151b">
<link rel="icon" type="image/png" href="favicon.png">
<link rel="apple-touch-icon" href="apple-touch-icon.png">
<link rel="preload" href="assets/fonts/jersey-10-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>
<style>
{STIL}
</style>
</head>
<body>
<div class="sayfa">
<header class="ust"><a class="logo" href="./">ZİBİLYON</a><a class="don" href="./">OYUNA DÖN</a></header>
<main>
{govde}
</main>
<footer class="alt-bag">{alt_baglar(ad)}</footer>
</div>
</body>
</html>
'''


def alt_baglar(ad):
    bag = [('./', 'Oyun'), ('hakkinda.html', 'Hakkında ve SSS'), ('gizlilik.html', 'Gizlilik')]
    return ''.join(f'<a href="{h}"' + (' aria-current="page"' if h == ad else '') + f'>{m}</a>' for h, m in bag)


def iletisim():
    yol = ('<p>Kazıyı bitirince sonuç ekranında iki kutu çıkar: kazıya verdiğin puanın altına not yazabilir, '
           'bir de soru fikri gönderebilirsin. İkisi de doğrudan okunur; bir cevabın eksik ya da yanlış olduğunu '
           'düşünüyorsan en hızlı yol bu.</p>')
    if ILETISIM:
        return yol + f'<p>Başka her konu için: <a href="mailto:{escape(ILETISIM)}">{escape(ILETISIM)}</a></p>'
    return yol


def hakkinda():
    govde = f'''<h1>HAKKINDA</h1>
<p class="alt">Zibilyon nedir, nasıl puanlar, sık sorulanlar.</p>

<div class="kutu">
<p>Zibilyon günlük bir kazı ve bilgi oyunu. Her gün herkese aynı <b>7 kategori sorusu</b> gelir ("bir ülke söyle",
"bir gezegen söyle" gibi). Her soru için <b>25 saniyen</b> var. Doğru olan ama az kişinin aklına gelecek bir cevap
verirsen madenci Kazım daha derine iner.</p>
<p>Zibilyon bağımsız bir oyundur: hesap, reklam, çerez ya da analitik yok.</p>
</div>

<h2>PUANLAR</h2>
<p>Her doğru cevap, ne kadar nadir olduğuna göre bir katmana düşer. Puanın on katı, inilen metredir.</p>
<table>
<thead><tr><th>Katman</th><th>Ne demek</th><th>Puan</th></tr></thead>
<tbody>
<tr><td class="k-komur">Kömür</td><td>Çok kişinin ilk aklına gelen cevap</td><td>10</td></tr>
<tr><td class="k-demir">Demir</td><td>Akla "bunu kimse bilmez" diye gelen ama aslında sık verilen cevap</td><td>15</td></tr>
<tr><td class="k-gumus">Gümüş</td><td>Daha az kişinin söyleyeceği cevap</td><td>30</td></tr>
<tr><td class="k-altin">Altın</td><td>Nadir cevap</td><td>60</td></tr>
<tr><td class="k-elmas">Elmas</td><td>Çok nadir cevap</td><td>85</td></tr>
<tr><td class="k-zumrut">Zümrüt</td><td>Her sorunun tek bir zümrüdü var</td><td>100</td></tr>
</tbody>
</table>
<p>Kusursuz bir gün yedi zümrütle 7.000 metrede biter.</p>

<h2>SIK SORULANLAR</h2>

<h3>Cevap listeleri nasıl hazırlanıyor?</h3>
<p>Her soru için önce aday cevaplar toplanır: çoğunlukla Vikiveri gibi açık bilgi kaynaklarından, bazen yapay zekâ
önerilerinden. Aynı şeyin farklı yazımları tek cevapta birleştirilir, soruya uymayanlar elenir. Liste yayına girmeden
önce elle gözden geçirilir.</p>

<h3>Bir cevabın ne kadar nadir olduğuna nasıl karar veriliyor?</h3>
<p>Ölçmeye çalışılan şey şu: bu soru rastgele birine sorulsa, aklına bu cevabın gelme olasılığı ne? Tek bir kaynak bunu
söylemediği için birkaç işaret birleştirilir: kelimenin Türkçede ne kadar sık geçtiği, Türkçe Vikipedi makalesinin ne
kadar okunduğu, kaç dilde makalesi olduğu ve yapay zekâdan alınan bir tahmin. Cevaplar her sorunun içinde bu
birleşik değere göre sıralanır ve katmanlara ayrılır. Son kararı yine elle yapılan kontrol verir.</p>

<h3>"Bunu kimse bilmez" dediğim cevap neden Demir çıktı?</h3>
<p>Çünkü tam da bu yüzden çok kişi onu söylüyor. Bazı cevaplar "ilginç seçim" diye akla gelir ama herkesin aklına aynı
ilginç seçim gelir. Bu tür cevaplar Kömür'den biraz fazla, Gümüş'ten az puan alır.</p>

<h3>Zümrüt nasıl seçiliyor?</h3>
<p>Her sorunun zümrüdü elle seçilir. Listedeki en nadir cevap olmak zorunda değildir.</p>

<h3>Doğru cevabım neden kabul edilmedi?</h3>
<p>Büyük olasılıkla listede yok. Listeler geniş tutulmaya çalışılıyor ama bazı doğru cevaplar gözden kaçabiliyor.
Böyle bir şey olursa kazının sonunda puanının altına bir not bırak; eksikler oradan tamamlanıyor.</p>

<h3>"Bunu mu demek istedin?" ne demek?</h3>
<p>Yazdığın cevap listedeki bir cevaba çok benziyor ama birebir aynı değilse (kısaltma, ek, takma ad, küçük bir yazım
hatası) oyun önce sorar. Öneriyi gönderirsen o cevap sayılır. Kendi yazımında ısrar edip aynısını yeniden gönderirsen de
kabul edilir. Bu soruyu hiç görmek istemiyorsan Ayarlar'dan "Cevap düzeltmeleri"ni kapat.</p>

<h3>Yeni sorular ne zaman geliyor?</h3>
<p>Her gün Türkiye saatiyle gece yarısı. Günlük kazıyı günde bir kez oynayabilirsin.</p>

<h3>Kaçırdığım günleri oynayabilir miyim?</h3>
<p>Evet, Arşiv'den. Arşivde oynanan kazılar o günün "oynayanların yüzde kaçından derine indin" hesabına girmez.</p>

<h3>İlerlemem başka bir cihaza ya da tarayıcıya taşınır mı?</h3>
<p>Hayır. Hesap olmadığı için seri, istatistik ve kostümler yalnız oynadığın tarayıcıda durur. Tarayıcının site
verilerini temizlersen bunlar da silinir.</p>

<h3>Kostümler nasıl açılıyor?</h3>
<p>Günlük kazıdaki en uzun serin uzadıkça yeni kostümler açılır. Menüden "Kostümler"e girip açık olanlardan birini giydirebilirsin.</p>

<h3>Soru önerebilir miyim?</h3>
<p>Evet. Kazının sonundaki soru fikri kutusuna yaz. Bir kazıdan en çok üç fikir gönderebilirsin.</p>

<h2>İLETİŞİM</h2>
{iletisim()}

<h2>KAYNAKLAR</h2>
<p>Veri kaynakları: wordfreq (CC BY-SA 4.0), Vikiveri ve Wikimedia (CC0). Yazı tipi: Jersey 10 (SIL Open Font License 1.1).
Bütün çizimler, sesler ve metinler Zibilyon'a özgüdür.</p>'''
    return sablon('hakkinda.html', 'Hakkında', 'Zibilyon nedir, cevaplar nasıl puanlanır ve sık sorulan sorular.', govde)


def gizlilik():
    govde = f'''<h1>GİZLİLİK</h1>
<p class="alt">Son güncelleme: {GUNCELLEME}</p>

<div class="kutu">
<p><b>Kısaca:</b> Zibilyon'u oynamak için hesap, ad ya da e-posta gerekmez. Çerez, reklam, analitik ve üçüncü taraf
betik yok; sayfa her şeyini (yazı tipleri dahil) kendi sunucusundan yükler. İlerlemen yalnız tarayıcında durur.
Sunucuya yalnız oyunun çalışması için gerekenler gider ve hiçbiri seni tanımlamaz.</p>
</div>

<h2>TARAYICINDA KALANLAR</h2>
<p>Şunlar tarayıcının yerel deposunda (localStorage) tutulur. Bunlar çerez değildir ve hiçbir yere gönderilmez:</p>
<ul>
<li><b>Ayarlar:</b> ses, renk körü modu, cevap düzeltmeleri, yanlış cevabı silme ve giydiğin kostüm.</li>
<li><b>Oyun kayıtları:</b> oynadığın her gün için oyunun şifreli durumu (yazdığın cevaplar dahil) ve ilerlemen. Yarıda
kalan bir kazıya buradan devam edersin.</li>
<li><b>İstatistikler:</b> oynanan gün, seri, en iyi skor, en derin nokta, bulduğun zümrütler.</li>
<li><b>Destekçi belgesi:</b> destekçi kodu girdiysen, destekçi kostümlerini açan şifreli bir belge. İçinde
yalnız kodun kısa kimliği vardır; adın, e-postan ya da ödeme bilgin yoktur.</li>
</ul>
<p>Bunları silmek için tarayıcının ayarlarından bu sitenin verilerini temizlemen yeterli.</p>

<h2>SUNUCUYA GİDENLER</h2>
<h3>Cevapların</h3>
<p>Yazdığın her cevap, doğru olup olmadığını ve hangi katmana düştüğünü öğrenmek için sunucuya gönderilir. Sunucu
cevaplarını bir veritabanına yazmaz: oyunun durumu şifreli bir jeton olarak senin tarayıcında durur ve her hamlede
sunucuya geri gönderilir. Cevap listeleri de tarayıcına hiç gelmez; bu yüzden kontrolü sunucu yapar.</p>

<h3>Günlük kazının sonucu</h3>
<p>Günlük kazıyı bitirdiğinde o günün tarihi, ulaştığın derinlik ve <b>rastgele bir oyun kimliği</b> saklanır.
"Bugün oynayanların yüzde kaçından derine indin" bilgisi bundan hesaplanır. Kimlik, aynı oyunun iki kez sayılmasını
önlemek içindir. Sunucu her yeni oyunda bu kimliği baştan rastgele üretir; kimlik seni ya da cihazını tanımlamaz,
farklı günlerdeki oyunlarını birbirine bağlamaz. Arşivden oynanan kazılar saklanmaz.</p>

<h3>Puan, not ve soru fikri</h3>
<p>Kazının sonunda puan verirsen puan (1-5), isteğe bağlı notun (en çok 200 karakter), tarih ve rastgele oyun kimliği
saklanır. Soru fikri gönderirsen yazdığın metin (en çok 80 karakter), tarih ve aynı kimlik saklanır. Bunları yalnız
oyunu geliştirmek için okuyoruz. <b>Notlara ve fikirlere ad, e-posta, telefon gibi kişisel bilgi yazma.</b></p>

<h3>Destekçi kodu</h3>
<p>Destekçi kodu girersen kod, geçerli olup olmadığını öğrenmek için sunucuya gönderilir. Sunucu kodu bir yere
yazmaz; kodun imzasını denetler ve geçerliyse tarayıcına yukarıdaki destekçi belgesini verir.</p>

<h2>IP ADRESİ VE SUNUCU KAYITLARI</h2>
<p>Zibilyon IP adresini saklamaz. Otomatik isteklerle kötüye kullanımı önlemek için dakikada 120 istek sınırı vardır;
bu sınırı barındırma sağlayıcısı IP adresine bakarak anlık uygular. Barındırma sağlayıcısı, hizmetin işleyişi için
standart sunucu kayıtları tutabilir.</p>

<h2>VERİYİ KİM İŞLİYOR</h2>
<p>Site ve oyun sunucusu Netlify'da barındırılır; yukarıda sayılan oyun sonuçları ve geri bildirimler de Netlify'ın
veri deposunda durur. Başka hiçbir hizmetle veri paylaşılmaz, hiçbir veri satılmaz ya da kiralanmaz.</p>

<h2>NE KADAR SAKLANIR</h2>
<p>Oyun sonuçları, puanlar, notlar ve soru fikirleri şimdilik süresiz saklanır. Kimliksiz oldukları için bir kayıt
belirli bir kişiyle eşleştirilemez; bu yüzden tek bir kişiye ait kayıtlar bulunup silinemez. Bu da notlara kişisel
bilgi yazmaman için bir neden daha.</p>

<h2>DEĞİŞİKLİKLER</h2>
<p>Oyunun topladığı bilgi değişirse bu sayfa güncellenir ve yukarıdaki tarih değişir. Çerez, reklam ya da analitik
eklenirse bu önceden burada yazar.</p>

<h2>İLETİŞİM</h2>
{iletisim()}'''
    return sablon('gizlilik.html', 'Gizlilik', 'Zibilyon hangi bilgiyi nerede tutar: çerez, reklam ve analitik yok; ilerleme yalnız tarayıcında.', govde)


SAYFALAR = {'hakkinda.html': hakkinda, 'gizlilik.html': gizlilik}
