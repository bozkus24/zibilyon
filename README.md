# Zibilyon

Günlük Türkçe kazı ve bilgi oyunu; bağımsız bir oyundur. Her gün 7 kategori sorusu gelir
("Bir meyve söyle" gibi). Oyuncu en nadir doğru cevabı bulmaya çalışır; cevap ne kadar
nadirse madenci Kazım o kadar derine iner (Toprak 100 m … Elmas 1.000 m, en çok 7.000 m).

> **Durum:** Henüz canlıya alınmadı; alan adı henüz belli değil. Adres belli olunca `game.js` (ADRES, paylaşım metni),
> `tools/sayfa_uret.py` (canonical, og:url, og:image, twitter:image) ve gerekirse `server/service.mjs` (IZINLI_ORIGIN) güncellenir.
> Bütün yollar göreli tutulur (`api/game`, başında `/` yok); oyun kökte de bir alt yolda da çalışır.

## Yapı

| Dosya | İçerik |
|---|---|
| `index.html`, `404.html` | `tools/sayfa_uret.py` çıktısı (giriş ekranı, oyun, menü ve kısa gizlilik notu; bulunamadı sayfası) |
| `hakkinda.html`, `gizlilik.html` | Bilgi sayfaları; metin `tools/metin_sayfalari.py` içinde, `tools/sayfa_uret.py` üretir |
| `site.webmanifest`, `*icon*.png` | Ana ekran simgesi; ikonlar `tools/ikon_uret.py` ile favicon'dan üretilir |
| `robots.txt` | Tarayıcılara `/api/` kapalı |
| `api.js` | Sunucu istemcisi; yalnız aynı origin'deki `/api/game` |
| `style.css` | Piksel maden teması; 31 renkli palet `--px-*` tokenları; tek tema (gece) |
| `sprites.js` | Özgün piksel sanatı: ASCII haritalar, çalışma anında `<canvas>`'a çizilir |
| `kazim.js` | Madenci Kazım'ın çizimi ve kostümleri |
| `ses.js` | Sesler: Web Audio ile kodda üretilir, ses dosyası yok |
| `zemin.js` | Yeraltının piksel üretimi (zemin, damarlar); tam dünyayı işçi iş parçacığında üretir |
| `sahne.js` | Maden kuyusu sahnesi: dünya üretimi, katmanlar, ışık ve iniş çizimi |
| `game.js` | Oyun akışı ve arayüz. Cevap verisi yok; her hamle `/api/game`'e gider |
| `assets/fonts/` | Jersey 10 (SIL OFL 1.1), yerel woff2 |
| `server/` | Sunucu motoru, ortak eşleştirici, şifreli katalog (`catalog.enc`) |
| `netlify/functions/game.mjs` | `/api/game` (anahtar yoksa kapalı başarısız, 503) |
| `tools/veri/` | Veri hattı (ayrıntı: `tools/veri/README.md`) |
| `yedek/ozel.enc` | `.server-private/` klasörünün şifreli yedeği |

Düz metin cevaplar ve sorular yalnız git dışındaki `.server-private/` altında durur.

## Geliştirme

Kurulum:

```bash
python3 -m venv .venv && . .venv/bin/activate && pip install -r tools/veri/requirements.txt
```

Geliştirme sırasında sık kullanılan komutlar:

```bash
python3 tools/sayfa_uret.py          # index.html, 404.html, hakkinda.html, gizlilik.html'i yeniden üret
python3 tools/ikon_uret.py           # ana ekran ikonları (favicon değişince; Pillow gerekir)
node tools/onizleme.mjs              # http://127.0.0.1:8097/  (gerçek katalog, yerel saat = başlangıç günü)
node --test tests/*.test.mjs         # sunucu, eşleştirici ve ön yüz testleri
pytest tools/veri/testler            # veri hattı testleri
python3 tools/build_publish.py       # dist/ (yalnız statik dosyalar)
```

Aynı testler her push ve PR'da GitHub Actions'ta çalışır (`.github/workflows/testler.yml`).

Sitede çerez, rıza bannerı, reklam, analitik ya da üçüncü taraf istek yoktur; yalnız işlevsel localStorage kullanılır.

## Geri bildirimleri okuma

Sonuç ekranındaki 1-5 puan (isteğe bağlı notuyla) ve soru fikirleri, günün kazı dağılımıyla aynı Netlify Blobs
deposunda (`zibilyon-istatistik`) kimliksiz saklanır. Okumak için (yalnız okur, hiçbir şey silmez):

```bash
node tools/geri_bildirim.mjs              # bütün günler: oyuncu sayısı, puan dağılımı ve ortalaması, notlar, fikirler
node tools/geri_bildirim.mjs --son 7      # son 7 gün
node tools/geri_bildirim.mjs --gun 2026-12-08
node tools/geri_bildirim.mjs --json       # ham kayıtlar
node tools/geri_bildirim.mjs --onizleme 8097   # yerel önizleme sunucusunun bellekteki kayıtları
```

Canlı depo için `.env` dosyasına (git dışı) iki satır eklenir: `NETLIFY_SITE_ID` (Netlify: Site configuration >
Site details) ve `NETLIFY_AUTH_TOKEN` (Netlify: User settings > Applications > Personal access tokens). Ortam
değişkeni olarak da verilebilir. Önce `npm install` gerekir (`@netlify/blobs`).

## Anahtar ve yedek

`.env` dosyasında tek bir `TRPUZZLE_SERVER_KEY` bulunur (32 bayt hex). Bu anahtar şunlarda kullanılır:

- **Katalog:** `node tools/catalog.mjs encrypt`, kontrol için `node tools/catalog.mjs dogrula`.
- **Oturum token'ları:** sunucu oturum token'larını bu anahtarla mühürler.
- **Yedek:** `node tools/ozel.mjs yedekle` ve `node tools/ozel.mjs ac`. Yedek anahtarı HKDF ile ana anahtardan türetilir.

Anahtar repoya girmez. Kaybolursa katalog da yedek de açılamaz.

## Netlify (canlıya alma kararı verildiğinde)

1. Bu repo için bir Netlify sitesi oluşturulur (ad serbest).
2. Ortam değişkeni `TRPUZZLE_SERVER_KEY` eklenir (`.env` içindeki değer).
3. Kataloğun başlangıç tarihi (`takvim.json` → şu an 2026-12-11) ile `game.js` içindeki `BASLANGIC` aynı olmalıdır.
