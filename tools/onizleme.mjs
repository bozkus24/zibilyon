// Yerel önizleme: oyunu kök dizinde, gerçek şifreli katalog ve sunucu motoruyla sunar.
// Canlı siteye istek yok.
//   ZIBILYON_ONIZLEME_TARIH=2026-12-01 PORT=8097 node tools/onizleme.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {Readable} from 'node:stream';
import {serverKey, decryptCatalog} from '../server/crypto.mjs';
import {createService, httpHandler} from '../server/service.mjs';
import {createIstatistik, bellekDeposu} from '../server/istatistik.mjs';

const root = path.resolve(import.meta.dirname, '..');
const env = fs.readFileSync(path.join(root, '.env'), 'utf8').match(/^TRPUZZLE_SERVER_KEY=(.*)$/m)?.[1];
const key = serverKey(env), data = decryptCatalog(fs.readFileSync(path.join(root, 'server/catalog.enc')), key);
const tarih = process.env.ZIBILYON_ONIZLEME_TARIH || data.baslangic;
if (!/^\d{4}-\d{2}-\d{2}$/.test(tarih)) throw new Error('Geçersiz önizleme tarihi');
const zaman = Date.parse(tarih + 'T12:00:00Z');
const t0 = Date.now();
const service = createService({data, key, clock: () => new Date(zaman + Date.now() - t0)});
const depo = bellekDeposu();
const istatistik = createIstatistik({depo, onbellekMs: 0});   // yerel: bellek, sunucu kapanınca silinir
const mime = {'.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml'};
const YASAK = /(^|\/)(\.|server|tools|tests|ortak|yedek|netlify)/;

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://' + req.headers.host);
    if (url.pathname === '/api/game') {
      const o = {method: req.method, headers: req.headers};
      if (!['GET', 'HEAD'].includes(req.method)) { o.body = Readable.toWeb(req); o.duplex = 'half'; }
      const r = await httpHandler(new Request(url, o), service, istatistik);
      res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(Buffer.from(await r.arrayBuffer())); return;
    }
    if (url.pathname === '/__depo' && req.method === 'GET') {
      // Yalnız yerel önizleme: geri bildirim okuyucusu (node tools/geri_bildirim.mjs --onizleme PORT) bellekteki kayıtları buradan alır.
      // Yayına ve Netlify fonksiyonuna girmez; sunucu yalnız 127.0.0.1'de dinler.
      const onek = url.searchParams.get('onek') || '';
      if (!/^(puan|fikir|dagilim)\//.test(onek)) throw 0;
      const liste = await Promise.all((await depo.listele(onek)).map(async a => ({anahtar: a, deger: (await depo.oku(a)).deger})));
      res.writeHead(200, {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'}); res.end(JSON.stringify(liste)); return;
    }
    let dosya;
    {
      const rel = decodeURIComponent(url.pathname.slice(1)) || 'index.html';
      if (YASAK.test(rel)) throw 0;
      dosya = path.resolve(root, rel); if (!dosya.startsWith(root + path.sep)) throw 0;
    }
    if (!fs.existsSync(dosya) || fs.statSync(dosya).isDirectory()) throw 0;
    let icerik = fs.readFileSync(dosya);
    if (path.extname(dosya) === '.html') {
      // Yerel test saati: yayın dosyalarına hiç girmez.
      icerik = Buffer.from(icerik.toString().replace('<head>', `<head><script>/* Yerel önizleme saati */{const D=Date,K=${zaman - t0};window.Date=class extends D{constructor(...a){super(...(a.length?a:[D.now()+K]))}static now(){return D.now()+K}}}</script>`));
    }
    res.writeHead(200, {'Content-Type': mime[path.extname(dosya)] || 'application/octet-stream', 'Cache-Control': 'no-store'});
    res.end(req.method === 'HEAD' ? undefined : icerik);
  } catch { res.writeHead(404); res.end('Bulunamadı'); }
});
server.listen(Number(process.env.PORT || 8097), '127.0.0.1', () => console.log(`Önizleme: http://127.0.0.1:${server.address().port}/ (tarih ${tarih})`));
