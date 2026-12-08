# Zibilyon

Günlük Türkçe kazı ve bilgi oyunu (TrPuzzle'ın 9. oyunu). Her gün 7 kategori sorusu gelir
("Bir meyve söyle" gibi). Oyuncu en nadir doğru cevabı bulmaya çalışır; cevap ne kadar
nadirse madenci Kazım o kadar derine iner (Toprak 100 m … Elmas 1.000 m, en çok 7.000 m).

> **Durum:** Henüz canlıya alınmadı. Adres `trpuzzle.com/zibilyon/`: trpuzzlemain'deki proxy bu yolu
> `trpuzzle-zibilyon.netlify.app` sitesine bağlar. Adres değişirse `tools/sayfa_uret.py` (ADRES) ve `game.js` (ADRES) güncellenir.
> Sayfa alt yolda çalıştığı için bütün yollar göreli tutulur (`api/game`, başında `/` yok).

## Yapı

| Dosya | İçerik |
|---|---|
| `index.html` | `tools/sayfa_uret.py` çıktısı (giriş ekranı, oyun, bilgi ve gizlilik bölümü) |
| `api.js` | Sunucu istemcisi; yalnız aynı origin'deki `/api/game` |
| `style.css` | Piksel maden teması; 31 renkli palet `--px-*` tokenları, koyu ve açık tema |
| `sprites.js` | Özgün piksel sanatı: ASCII haritalar, çalışma anında `<canvas>`'a çizilir |
| `game.js` | Oyun mantığı. Cevap verisi yok; her hamle `/api/game`'e gider |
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
python3 tools/sayfa_uret.py          # index.html'i yeniden üret
node tools/onizleme.mjs              # http://127.0.0.1:8097/  (gerçek katalog, yerel saat = başlangıç günü)
node --test tests/*.test.mjs         # sunucu, eşleştirici ve ön yüz testleri
pytest tools/veri/testler            # veri hattı testleri
python3 tools/build_publish.py       # dist/ (yalnız statik dosyalar)
```

Sitede çerez, rıza bannerı, reklam, analitik ya da üçüncü taraf istek yoktur; yalnız işlevsel localStorage kullanılır.

## Anahtar ve yedek

`.env` dosyasında tek bir `TRPUZZLE_SERVER_KEY` bulunur (32 bayt hex). Bu anahtar şunlarda kullanılır:

- **Katalog:** `node tools/catalog.mjs encrypt`, kontrol için `node tools/catalog.mjs dogrula`.
- **Oturum token'ları:** sunucu oturum token'larını bu anahtarla mühürler.
- **Yedek:** `node tools/ozel.mjs yedekle` ve `node tools/ozel.mjs ac`. Yedek anahtarı HKDF ile ana anahtardan türetilir.

Anahtar repoya girmez. Kaybolursa katalog da yedek de açılamaz.

## Netlify (canlıya alma kararı verildiğinde)

1. Bu repo için bir Netlify sitesi oluşturulur; adı birebir `trpuzzle-zibilyon` olmalı (trpuzzlemain proxy'si bu ada bağlı).
2. Ortam değişkeni `TRPUZZLE_SERVER_KEY` eklenir (`.env` içindeki değer).
3. Kataloğun başlangıç tarihi (`takvim.json` → şu an 2026-12-01) ile `game.js` içindeki `BASLANGIC` aynı olmalıdır.
