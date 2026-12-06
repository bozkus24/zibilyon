// Zibilyon cevap servisi (/api/game). Anahtar yoksa ya da katalog çözülemezse
// kapalı başarısız olur (503); istemciye asla yedek cevap verisi gönderilmez.
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {serverKey, decryptCatalog} from '../../server/crypto.mjs';
import {createService, httpHandler} from '../../server/service.mjs';
import {createIstatistik} from '../../server/istatistik.mjs';
import {getStore} from '@netlify/blobs';
let service, istatistik;
/** Netlify Blobs: güçlü tutarlılık + koşullu yazma (iyimser kilit). Yalnız {derinlik: sayı} ve oturum kimliği saklanır. */
function blobDeposu() {
  const st = getStore({name: 'zibilyon-istatistik', consistency: 'strong'});
  return {
    async oku(a) { const r = await st.getWithMetadata(a, {type: 'json'}); return r ? {deger: r.data, etag: r.etag} : null; },
    async yaz(a, deger, k = {}) { const r = await st.setJSON(a, deger, k.yeni ? {onlyIfNew: true} : k.etag ? {onlyIfMatch: k.etag} : {}); return r.modified !== false; }
  };
}
export default async function handler(request) {
  try {
    if (!service) {
      const key = serverKey();
      const data = decryptCatalog(readFileSync(join(process.cwd(), 'server/catalog.enc')), key);
      service = createService({data, key});
      try { istatistik = createIstatistik({depo: blobDeposu()}); } catch { istatistik = null; }   // depo yoksa oyun yine çalışır
    }
    return await httpHandler(request, service, istatistik);
  } catch (e) {
    // Sebep Netlify fonksiyon kayıtlarına yazılır (anahtarın kendisi asla yazılmaz); istemciye yalnız 503 gider.
    service = null;
    const m = String(e && e.message || e);
    const neden = m === 'SERVER_NOT_CONFIGURED' ? 'TRPUZZLE_SERVER_KEY yok ya da geçersiz (64 onaltılık karakter olmalı; Functions kapsamında tanımlı mı, yeniden yayın yapıldı mı?)'
      : e && e.code === 'ENOENT' ? 'server/catalog.enc bulunamadı (netlify.toml included_files)'
      : /authenticate|bad decrypt|Unsupported state/i.test(m) ? 'katalog bu anahtarla çözülemedi (anahtar katalogla eşleşmiyor)'
      : 'beklenmeyen hata: ' + m.slice(0, 200);
    console.error('[zibilyon] oyun sunucusu açılamadı: ' + neden);
    return Response.json({error: 'SERVICE_UNAVAILABLE'}, {status: 503, headers: {'Cache-Control': 'no-store'}});
  }
}
export const config = {path: '/api/game', rateLimit: {windowLimit: 120, windowSize: 60, aggregateBy: ['ip', 'domain']}};
