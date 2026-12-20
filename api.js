/* Zibilyon sunucu istemcisi: yalnız aynı origin'deki /api/game.
   Zaman aşımında ya da ağ hatasında son geçerli token korunur; hiçbir durumda yedek cevap verisi yoktur. */
(function (root) {
  'use strict';
  const MESAJ = {
    PUZZLE_UNAVAILABLE: 'Bu günün sorusu henüz açılmadı.',
    INVALID_MOVE: 'Bu hamle geçerli değil.',
    GAME_FINISHED: 'Bu gün zaten tamamlandı.',
    INVALID_SESSION: 'Oyun kaydı doğrulanamadı. Kaydın silinmedi; lütfen yeniden dene.',
    SERVICE_UNAVAILABLE: 'Oyun sunucusu şu an yanıt vermiyor. Biraz sonra yeniden dene.'
  };
  async function istek(govde) {
    const kontrol = new AbortController(), zaman = setTimeout(() => kontrol.abort(), 15000);
    try {
      const y = await fetch('api/game', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(govde), cache: 'no-store', signal: kontrol.signal});
      if (y.status === 429) throw new Error('Çok hızlı denedin. Birkaç saniye bekleyip yeniden dene.');
      const veri = await y.json();
      if (!y.ok || !veri.token || !veri.view) throw new Error(MESAJ[veri.error] || 'Oyun sunucusuna ulaşılamadı. Cevabın kaybolmadı; yeniden dene.');
      return veri;
    } catch (e) {
      if (e.name === 'AbortError' || e instanceof TypeError || e instanceof SyntaxError) throw new Error('Bağlantı kurulamadı. Cevabın kaybolmadı; yeniden dene.');
      throw e;
    } finally { clearTimeout(zaman); }
  }
  /** Günün kazı dağılımı (yalnız okuma): {tarih, toplam, dagilim: {derinlik: kişi}}. Hata olursa null. */
  async function dagilim(tarih) {
    const kontrol = new AbortController(), zaman = setTimeout(() => kontrol.abort(), 10000);
    try {
      const y = await fetch('api/game', {method: 'POST', headers: {'Content-Type': 'application/json'}, cache: 'no-store', signal: kontrol.signal,
        body: JSON.stringify({action: 'istatistik', game: 'zibilyon', ...(tarih ? {date: tarih} : {})})});
      const veri = await y.json();
      return y.ok && veri.istatistik ? veri.istatistik : null;
    } catch { return null; } finally { clearTimeout(zaman); }
  }
  const bekleyen = new WeakSet();
  root.ZibilyonApi = Object.freeze({
    /** Yeni oturum ({mode, date}) ya da kayıtlı oturumu sürdür ({token}). */
    open(secenek = {}) { return istek(secenek.token ? {action: 'resume', token: secenek.token} : {action: 'start', game: 'zibilyon', ...secenek}); },
    istatistik: dagilim,
    /** Biten oyundan kimliksiz geri bildirim: {tur: 'puan', deger: 1-5} ya da {tur: 'fikir', metin}. Başarıda true. */
    async geriBildirim(oturum, govde) {
      try {
        const y = await fetch('api/game', {method: 'POST', headers: {'Content-Type': 'application/json'}, cache: 'no-store',
          body: JSON.stringify({action: 'geri_bildirim', token: oturum.token, ...govde})});
        const v = await y.json(); return !!(y.ok && v.tamam);
      } catch { return false; }
    },
    /** Destekçi kodunu doğrular: başarıda cihazda saklanacak mühürlü belge (dize) döner, aksi halde açıklamalı hata atar. */
    async destekci(kod) {
      const kontrol = new AbortController(), zaman = setTimeout(() => kontrol.abort(), 10000);
      let y, v;
      try {
        y = await fetch('api/game', {method: 'POST', headers: {'Content-Type': 'application/json'}, cache: 'no-store', signal: kontrol.signal,
          body: JSON.stringify({action: 'destekci', game: 'zibilyon', kod})});
        v = await y.json();
      } catch { throw new Error('Bağlantı kurulamadı. Biraz sonra yeniden dene.'); } finally { clearTimeout(zaman); }
      if (y.status === 429) throw new Error('Çok hızlı denedin. Birkaç saniye bekleyip yeniden dene.');
      if (y.ok && typeof v.destekci === 'string') return v.destekci;
      throw new Error(v && v.error === 'KOD_GECERSIZ' ? 'Bu kod geçerli değil. Yazımını kontrol et.' : 'Sunucu şu an yanıt vermiyor. Biraz sonra yeniden dene.');
    },
    /** Hamle gönderir; başarılıysa oturum nesnesinin token ve view alanlarını günceller. */
    async move(oturum, hamle) {
      if (bekleyen.has(oturum)) throw new Error('Önceki cevabın kontrol ediliyor.');
      bekleyen.add(oturum);
      try { const yeni = await istek({action: 'move', token: oturum.token, move: hamle}); Object.assign(oturum, yeni); return yeni.view; }
      finally { bekleyen.delete(oturum); }
    }
  });
})(window);
