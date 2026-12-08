# Zibilyon — proje notları

Günlük kazı oyunu; TrPuzzle'ın 9. oyunu olarak `trpuzzle.com/zibilyon/` altında yayınlanır (8 Aralık 2026 kullanıcı kararı;
trpuzzlemain'deki `/zibilyon/*` proxy'si bu sitenin `trpuzzle-zibilyon` adlı Netlify sitesine bağlanır). Reklam ve çerez yine yok.
Tüm arayüz metinleri, yorumlar ve commit mesajları **Türkçe**.
- Sayfa `/zibilyon/` altında çalıştığı için **bütün yollar göreli** olmalı: `api/game` (başında `/` yok; mutlak `/api/game`
  trpuzzle.com'un kendi fonksiyonuna gider), `style.css`, `assets/...`. TrPuzzle sayfalarına bağlantılar tam adresle verilir.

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
- `index.html` **üretilir**: `python3 tools/sayfa_uret.py`. İşaretleme o betiğin içindedir;
  `index.html`'i elle düzenleme. Giriş ekranı: `#giris` (sınıflar `.acilis-*`; `.giris` cevap formudur).
- `style.css` (tokenlar `:root` + `html[data-theme="light"]`), `sprites.js` (ASCII piksel haritaları), `game.js`.
- `server/`: `eslestir.mjs` (= `tools/veri/zibilyon_veri/normalize.py`, ortak vektörler `ortak/`),
  `motor.mjs`, `service.mjs`, `crypto.mjs`. İstemci: `api.js`.
- `tools/veri/`: veri hattı. Ayrıntılar `tools/veri/README.md` dosyasında.

## Doğrulama
- `node --test tests/*.test.mjs` ve `pytest tools/veri/testler`.
- `node tools/onizleme.mjs` ile Playwright: masaüstü 1280×800 ve iPhone, iki tema.
  Sahne ölçeği tam sayı olmalı (`canvas.clientWidth / canvas.width`).
- Canlı adreslere bu ortamdan erişilemez. Wikimedia görüntülenme API'si bu ortamda sıkı hız sınırına takılır.
