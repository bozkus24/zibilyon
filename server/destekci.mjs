// Destekçi kodları: durumsuz. Kod = ZIB-<4 harf kimlik>-<8 harf imza>; imza sunucu anahtarından türetilen HMAC'tir.
// Kod listesi tutulmaz; sunucu yalnız imzayı denetler. 40 bitlik imza tahminle bulunamaz.
// Doğru kod, cihazda saklanan mühürlü bir destekçi belgesine çevrilir (kişisel veri yok: yalnız kod kimliği).
import {createHmac, hkdfSync, randomBytes, timingSafeEqual} from 'node:crypto';

const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // 32 harf: I, O, 0, 1 yok (karışmasın)
const harfler = (b, n) => Array.from(b.subarray(0, n), x => ABC[x & 31]).join('');
const anahtar = key => Buffer.from(hkdfSync('sha256', key, 'trpuzzle-v1', 'destekci', 32));
const imza = (key, id) => harfler(createHmac('sha256', anahtar(key)).update('destekci:' + id).digest(), 8);

/** Yeni bir destekçi kodu üretir: ZIB-XXXX-XXXX-XXXX. */
export function kodUret(key, id = harfler(randomBytes(4), 4)) {
  const i = imza(key, id);
  return 'ZIB-' + id + '-' + i.slice(0, 4) + '-' + i.slice(4);
}

/** Kod geçerliyse kimliğini (4 harf), değilse null döndürür. Boşluk, tire ve küçük harf yok sayılır. */
export function kodDogrula(key, metin) {
  if (typeof metin !== 'string' || metin.length > 40) return null;
  const m = /^ZIB([A-Z2-9]{4})([A-Z2-9]{8})$/.exec(metin.toUpperCase().replace(/[\s-]/g, ''));
  if (!m) return null;
  const beklenen = Buffer.from(imza(key, m[1])), gelen = Buffer.from(m[2]);
  return timingSafeEqual(beklenen, gelen) ? m[1] : null;
}
