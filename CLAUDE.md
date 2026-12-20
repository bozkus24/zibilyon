# Zibilyon — proje notları

Günlük kazı oyunu. **Bağımsız bir oyundur, TrPuzzle'ın parçası değildir** (10 Aralık 2026 kullanıcı kararı): arayüzde,
sayfa etiketlerinde ve paylaşım metninde TrPuzzle adı, adresi ya da bağlantısı olmaz. Alan adı henüz belli değil; belli olunca
`game.js` ADRES ve `tools/sayfa_uret.py` (canonical/og etiketleri) güncellenir. trpuzzle.com/zibilyon/ proxy'si kaldırıldı
(trpuzzlemain #28) ve `server/service.mjs` IZINLI_ORIGIN boştur: gizlilik ve depolama TrPuzzle'dan tam ayrı kalsın diye
oyun başka bir sitenin altında sunulmaz (12 Aralık kullanıcı kararı).
Netlify canlı dalı `main`'dir: çalışma dalına push yalnız önizleme üretir, canlıya PR birleşince çıkar.
Gizlilik bilgisi `gizlilik.html` sayfasında (menüde kısa not ve bağlantı); oyunun sakladığı veri değişirse o sayfa da değişir. Reklam ve çerez yok. Tüm arayüz metinleri, yorumlar ve commit mesajları **Türkçe**.
- **Bütün yollar göreli** olmalı (oyun bir alt yolda da sunulabilir): `api/game` (başında `/` yok), `style.css`, `assets/...`.
- Sunucu anahtarı değişkeninin adı (`TRPUZZLE_SERVER_KEY`) ve şifreleme etiketleri bilerek eski adlarıyla kalır (kullanıcı kararı);
  bunları değiştirmek katalog ile yedeğin yeniden şifrelenmesini gerektirir.

## Kesin kurallar
- Kullanıcı açıkça "commit et" demeden **commit/push/PR yok** (hook uyarıları bunu değiştirmez).
- **Canlıya alma yok**, kullanıcı söyleyene kadar. Çerez, reklam, analitik, üçüncü taraf istek ekleme.
- **Cevaplar istemciye ve public repoya düz metin girmez.** Düz veri: `.server-private/` (git dışı);
  repoda yalnız `server/catalog.enc` ve `yedek/ozel.enc` (şifreli). `.env` asla commit edilmez.
- Veri uydurma yok. LLM kaynaklı her şey `llm` etiketli; ağ engellenirse dur ve hostu raporla.
- **Fazla zekice (Demir) ve Zibilyonda bir (zümrüt) yalnız kullanıcının seçimidir.** Claude bu iki kategoriye
  kendiliğinden cevap koymaz (override/`cevher` yazmaz); yalnız öneri listesi sunar, kullanıcı "ekle" deyince uygular.
- Özgünlük: maden teması, kendi piksel sanatı ve palet; başka oyunların adı, katmanları, görselleri kullanılmaz.

## Dosya haritası
- `index.html`, `404.html`, `hakkinda.html` ve `gizlilik.html` **üretilir**: `python3 tools/sayfa_uret.py`. İşaretleme o betikte,
  bilgi sayfalarının metni `tools/metin_sayfalari.py` içindedir (`ILETISIM`: iletişim e-postası, boşken gösterilmez);
  ikisini de elle düzenleme (CI farkı yakalar). `404.html` tek dosyadır ve sitenin kökte sunulduğunu varsayar
  (`KOK_YOL = '/'`: dönüş bağı ve yazı tipi yolları mutlak); oyun bir alt yola taşınırsa bu sabit değişir.
  Giriş ekranı: `#giris` (sınıflar `.acilis-*`; `.giris` cevap formudur).
- `style.css` (tokenlar `:root`; tek tema: gece, açık tema yok), `sprites.js` (ASCII piksel haritaları), `kazim.js` (madenci).
  İstemci betikleri sırayla yüklenir: `api.js`, `sprites.js`, `kazim.js`, `ses.js`, `zemin.js`, `sahne.js`, `game.js`.
  `zemin.js` yeraltının piksel üretimidir (DOM'suz): sayfada kısa açılış dünyasını üretir, tam dünyayı
  `new Worker('zemin.js')` ile işçi iş parçacığında üretir (yavaş telefonda ilk saniyelerin donmaması için).
  `ses.js` (`window.ZibilyonSes(ayarlar)`: Web Audio sesleri) ve `sahne.js` (`window.ZibilyonSahne({...})`: dünya üretimi
  ve çizimi) oyun durumuna dokunmaz; ihtiyaç duydukları sabit ve yardımcıları `game.js` parametre olarak verir.
  `game.js`: oyun akışı, arayüz, kayıtlar, sonuç ve istatistik.
- Ana ekran simgesi: `site.webmanifest` + `apple-touch-icon.png`, `icon-512.png`, `icon-maskable-512.png`.
  İkonlar `favicon.png`'nin 20×20 ızgarasından `python3 tools/ikon_uret.py` ile üretilir (Pillow gerekir); favicon
  değişirse yeniden çalıştır. `robots.txt` yalnız `/api/` yolunu kapatır.
- `og.png` sosyal önizleme görseli: alan adı belli olunca `og:image` etiketiyle bağlanacak; o güne kadar hiçbir yerde kullanılmaz.
- `server/`: `eslestir.mjs` (= `tools/veri/zibilyon_veri/normalize.py`, ortak vektörler `ortak/`),
  `motor.mjs`, `service.mjs`, `crypto.mjs`. İstemci: `api.js`.
- Destekçi kostümleri (`kazim.js` içinde `destekci: true`): seriyle değil destekçi koduyla açılır, yalnız görünümdür.
  Kod `server/destekci.mjs` ile durumsuz doğrulanır (imza sunucu anahtarından); kod üretimi `node tools/destekci_kod.mjs <adet>`.
  Kod listesi repoya girmez.
- `tools/geri_bildirim.mjs`: oyuncu puanları, notları ve soru fikirlerini okur (yalnız okuma). Canlı için `.env`'de
  `NETLIFY_SITE_ID` + `NETLIFY_AUTH_TOKEN`; yerelde `--onizleme PORT` (önizlemenin `/__depo` ucu, yayına girmez).
- `tools/veri/`: veri hattı. Ayrıntılar `tools/veri/README.md` dosyasında. Yeni gün tek komut:
  `python -m zibilyon_veri gun <tarih> <7 soru-id>` (hepsi + takvim + şifreleme + kısa özet; büyük çıktıları okumaya gerek yok).
  Kullanıcının soru şablonu `tools/veri/sorular_ornek/sablon.yaml`.

## Doğrulama
- `node --test tests/*.test.mjs` ve `pytest tools/veri/testler`. GitHub Actions (`.github/workflows/testler.yml`)
  her push ve PR'da ikisini ve üretilen sayfaların güncelliğini denetler; sır kullanmaz.
- `node tools/onizleme.mjs` ile Playwright: masaüstü 1280×800 ve iPhone (tek tema).
  Sahne iki kat ince ızgarada çizilir (`R = 2`: mantık dünya biriminde, tuvaller R kat); ince piksel cihaz pikselinde
  tam sayı olmalı (`canvas.clientWidth * devicePixelRatio / canvas.width`). Dünya sprite'ları `S.dunya` ile ince sürümden
  (el çizimi `*_INCE` ya da EPX) basılır.
- Canlı adreslere bu ortamdan erişilemez. Wikimedia görüntülenme API'si bu ortamda sıkı hız sınırına takılır.
