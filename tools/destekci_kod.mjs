// Destekçi kodu üretir (ör. bir satış sayfasında elle dağıtmak için). Kodlar .env'deki sunucu anahtarına bağlıdır;
// liste hiçbir yerde saklanmaz, sunucu kodu imzasından tanır. Çıktıyı repoya koyma.
//   node tools/destekci_kod.mjs [adet]   (varsayılan 1, en çok 1000)
import fs from 'node:fs';
import path from 'node:path';
import {serverKey} from '../server/crypto.mjs';
import {kodUret} from '../server/destekci.mjs';

const envFile = path.join(path.resolve(import.meta.dirname, '..'), '.env');
const key = serverKey(fs.existsSync(envFile) ? fs.readFileSync(envFile, 'utf8').match(/^TRPUZZLE_SERVER_KEY=(.*)$/m)?.[1] : process.env.TRPUZZLE_SERVER_KEY);
const adet = Math.min(1000, Math.max(1, parseInt(process.argv[2] || '1', 10) || 1));
for (let i = 0; i < adet; i++) console.log(kodUret(key));
