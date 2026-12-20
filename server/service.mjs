// Durumsuz, şifreli token'lı servis; aynı
// token + aynı hamle aynı görünümü verir ve ikinci bir deneme saymaz.
// Tek durum: günün kazı dağılımı (istatistik.mjs) — yalnız derinlik sayıları, kişisel veri yok.
import {randomUUID} from 'node:crypto';
import {seal, unseal} from './crypto.mjs';
import {play, SORU_SAYISI, SORU_BASI_DENEME} from './motor.mjs';
import {kodDogrula} from './destekci.mjs';

export const LIMIT = SORU_SAYISI * SORU_BASI_DENEME; // 84: oturum başına en çok hamle
// Aynı kaynaktan gelen istekler her zaman geçer. Oyun başka bir alan adının arkasında (proxy) sunulursa
// o adres buraya eklenir. TrPuzzle'dan tam ayrı (12 Aralık 2026 kullanıcı kararı): trpuzzle.com proxy'si kaldırıldı,
// oradan gelen istekler kabul edilmez.
export const IZINLI_ORIGIN = new Set([]);
const dateKey = d => new Date(d.getTime() + 10800000).toISOString().slice(0, 10); // Europe/Istanbul (UTC+3)
function validDate(s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s; }
function ensure(c, code = 'INVALID_REQUEST') { if (!c) throw new Error(code); }

export function createService({data, key, clock = () => new Date()}) {
  ensure(data && validDate(data.baslangic) && Array.isArray(data.gunler) && data.sorular, 'SERVER_NOT_CONFIGURED');
  function validateSession(s) {
    ensure(s && s.v === 1 && s.game === 'zibilyon' && ['daily', 'archive'].includes(s.mode) && validDate(s.date), 'INVALID_SESSION');
    ensure(s.date >= data.baslangic && s.date <= dateKey(clock()), 'PUZZLE_UNAVAILABLE');
    ensure(Array.isArray(s.moves) && s.moves.length <= LIMIT, 'INVALID_SESSION');
  }
  return function handle(body) {
    ensure(body && typeof body === 'object' && !Array.isArray(body));
    if (body.action === 'istatistik') {   // günün dağılımı (okuma); asıl okuma httpHandler'da, depodan
      ensure(body.game === 'zibilyon', 'INVALID_GAME');
      const date = body.date || dateKey(clock());
      ensure(validDate(date)); ensure(date >= data.baslangic && date <= dateKey(clock()), 'PUZZLE_UNAVAILABLE');
      return {istatistikTarih: date};
    }
    if (body.action === 'destekci') {   // destekçi kodu -> cihazda saklanan mühürlü belge (kostümleri açar)
      ensure(body.game === 'zibilyon', 'INVALID_GAME');
      const id = kodDogrula(key, body.kod);
      ensure(id, 'KOD_GECERSIZ');
      return {destekci: seal({v: 1, id}, key, 'destekci')};
    }
    if (body.action === 'geri_bildirim') {   // biten oyundan kimliksiz puan (1-5) ya da soru fikri; yazma httpHandler'da
      const ses = unseal(body.token, key); validateSession(ses);
      ensure(play(ses, data).done, 'INVALID_REQUEST');
      const temiz = (t, n) => t.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
      if (body.tur === 'puan') {   // puan ve isteğe bağlı not birlikte, bir kez gönderilir (sonra değiştirilemez)
        ensure(Number.isInteger(body.deger) && body.deger >= 1 && body.deger <= 5);
        ensure(body.not === undefined || typeof body.not === 'string');
        return {geriBildirim: {tur: 'puan', tarih: ses.date, id: ses.id, deger: body.deger, not: temiz(body.not || '', 200)}};
      }
      ensure(body.tur === 'fikir' && typeof body.metin === 'string');
      const metin = temiz(body.metin, 80);
      ensure(metin.length >= 3);
      return {geriBildirim: {tur: 'fikir', tarih: ses.date, id: ses.id, metin}};
    }
    let session, oncedenBitti = true;
    if (body.action === 'start') {
      ensure(body.game === 'zibilyon', 'INVALID_GAME');
      const mode = body.mode || 'daily', date = body.date || dateKey(clock());
      ensure(['daily', 'archive'].includes(mode));          // pratik modu ilk sürümde yok
      ensure(mode !== 'daily' || date === dateKey(clock()));
      session = {v: 1, id: randomUUID(), game: 'zibilyon', date, mode, moves: []};
      validateSession(session);
    } else if (body.action === 'resume' || body.action === 'move') {
      session = unseal(body.token, key); validateSession(session);
      if (body.action === 'move') {
        ensure(session.moves.length < LIMIT, 'GAME_FINISHED');
        ensure(!(oncedenBitti = play(session, data).done), 'GAME_FINISHED');
        ensure(body.move !== undefined);
        session.moves.push(body.move);
      }
    } else throw new Error('INVALID_REQUEST');
    const sonuc = {token: seal(session, key), view: play(session, data)};
    // Bu hamleyle günlük oyun bittiyse (aynı gün içinde) dağılıma bir kez eklenmek üzere işaretlenir; yanıta girmez.
    if (!oncedenBitti && sonuc.view.done && session.mode === 'daily' && session.date === dateKey(clock()))
      Object.defineProperty(sonuc, 'kayit', {value: {id: session.id, tarih: session.date, derinlik: sonuc.view.derinlik}, enumerable: false});
    return sonuc;
  };
}

export async function httpHandler(request, service, istatistik = null) {
  const headers = {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Vary': 'Origin'};
  const out = (body, status = 200) => new Response(JSON.stringify(body), {status, headers});
  if (request.method !== 'POST') return out({error: 'METHOD_NOT_ALLOWED'}, 405);
  const url = new URL(request.url), origin = request.headers.get('origin');
  if (origin && origin !== url.origin && !IZINLI_ORIGIN.has(origin)) return out({error: 'ORIGIN_NOT_ALLOWED'}, 403);
  if (request.headers.get('sec-fetch-site') === 'cross-site' && !IZINLI_ORIGIN.has(origin)) return out({error: 'ORIGIN_NOT_ALLOWED'}, 403);
  if (!/^application\/json(?:;|$)/i.test(request.headers.get('content-type') || '')) return out({error: 'JSON_REQUIRED'}, 415);
  if (Number(request.headers.get('content-length') || 0) > 32768) return out({error: 'REQUEST_TOO_LARGE'}, 413);
  try {
    const reader = request.body?.getReader(); if (!reader) return out({error: 'INVALID_REQUEST'}, 400);
    const chunks = []; let total = 0;
    for (;;) { const {done, value} = await reader.read(); if (done) break; total += value.length; if (total > 32768) { await reader.cancel(); return out({error: 'REQUEST_TOO_LARGE'}, 413); } chunks.push(Buffer.from(value)); }
    let body; try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return out({error: 'INVALID_JSON'}, 400); }
    const r = service(body);
    // Dağılım deposu hataları oyunu bozmaz; sebep fonksiyon kayıtlarına yazılır (kişisel veri yok).
    const depoHata = (ne, e) => console.error('[zibilyon] dağılım deposu (' + ne + '): ' + String(e && e.message || e).slice(0, 200));
    if (r.geriBildirim) {
      if (!istatistik) return out({error: 'SERVICE_UNAVAILABLE'}, 503);
      try { return out({tamam: await istatistik.geriBildirim(r.geriBildirim)}); } catch (e) { depoHata('geri bildirim', e); return out({error: 'SERVICE_UNAVAILABLE'}, 503); }
    }
    if (r.istatistikTarih) {
      if (!istatistik) return out({error: 'SERVICE_UNAVAILABLE'}, 503);
      try { return out({istatistik: await istatistik.oku(r.istatistikTarih)}); } catch (e) { depoHata('okuma', e); return out({error: 'SERVICE_UNAVAILABLE'}, 503); }
    }
    // Dağılım deposu çalışmasa da oyun sürer: hamle yanıtı her durumda döner.
    if (r.kayit && istatistik) try { r.istatistik = await istatistik.kaydet(r.kayit); } catch (e) { depoHata('kayıt', e); }
    return out(r);
  } catch (e) {
    const known = ['INVALID_REQUEST', 'INVALID_SESSION', 'INVALID_MOVE', 'INVALID_GAME', 'PUZZLE_UNAVAILABLE', 'GAME_FINISHED', 'KOD_GECERSIZ'];
    return out({error: known.includes(e.message) ? e.message : 'SERVICE_UNAVAILABLE'}, known.includes(e.message) ? 400 : 503);
  }
}
