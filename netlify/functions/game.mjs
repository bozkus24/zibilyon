// Zibilyon cevap servisi (/api/game). Anahtar yoksa ya da katalog çözülemezse
// kapalı başarısız olur (503); istemciye asla yedek cevap verisi gönderilmez.
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {serverKey, decryptCatalog} from '../../server/crypto.mjs';
import {createService, httpHandler} from '../../server/service.mjs';
import {createIstatistik} from '../../server/istatistik.mjs';
import {getStore} from '@netlify/blobs';
let service, istatistik;
/** Netlify Blobs: güçlü tutarlılık + koşullu yazma (iyimser kilit). Yalnız {derinlik: sayı} ve oturum kimliği saklanır.
 *  Ortam güçlü tutarlılığı desteklemiyorsa (uncachedEdgeURL yok) bir kez kayda yazılır ve olağan tutarlılığa düşülür. */
function blobDeposu() {
  const AD = 'zibilyon-istatistik';
  let st = getStore({name: AD, consistency: 'strong'}), dustu = false;
  async function dene(f) {
    try { return await f(st); } catch (e) {
      const m = String(e && e.message || e);
      if (dustu || !/consisten|uncachedEdgeURL/i.test(m)) throw e;
      console.error('[zibilyon] Blobs güçlü tutarlılık kullanılamadı, olağan tutarlılığa geçildi: ' + m.slice(0, 200));
      dustu = true; st = getStore({name: AD}); return f(st);
    }
  }
  return {
    oku: a => dene(async s => { const r = await s.getWithMetadata(a, {type: 'json'}); return r ? {deger: r.data, etag: r.etag} : null; }),
    yaz: (a, deger, k = {}) => dene(async s => { const r = await s.setJSON(a, deger, k.yeni ? {onlyIfNew: true} : k.etag ? {onlyIfMatch: k.etag} : {}); return r.modified !== false; })
  };
}
export default async function handler(request) {
  try {
    if (!service) {
      const key = serverKey();
      const data = decryptCatalog(readFileSync(join(process.cwd(), 'server/catalog.enc')), key);
      service = createService({data, key});
      try { istatistik = createIstatistik({depo: blobDeposu()}); } catch (e) { istatistik = null; console.error('[zibilyon] dağılım deposu açılamadı: ' + String(e && e.message || e).slice(0, 200)); }   // depo yoksa oyun yine çalışır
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
