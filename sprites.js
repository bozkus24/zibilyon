/* Zibilyon piksel sanatı. Tüm çizimler bu projeye özgüdür.
   Her sprite bir ASCII haritasıdır; her karakter bir palet tokenına (CSS --px-*) karşılık gelir.
   Renkler çalışma anında CSS tokenlarından okunur (tek tema: gece; renk körü modu bazı tokenları değiştirir).
   '.' saydamdır. Izgara: karo 16x16, karakter 16x24. */
(function (root) {
  'use strict';
  const INCE = new WeakMap();   // harita -> ince (2x) harita; el çizimleri burada kayıtlı, diğerleri ilk kullanımda EPX
  const PALET = {
    a: 'toprak-1', b: 'toprak-2', c: 'toprak-3',
    d: 'kaya-1', e: 'kaya-2', f: 'kaya-3',
    g: 'komur-1', h: 'komur-2', i: 'komur-3',
    j: 'demir-1', k: 'demir-2', l: 'demir-3',
    m: 'altin-1', n: 'altin-2', o: 'altin-3',
    p: 'elmas-1', q: 'elmas-2', r: 'elmas-3',
    s: 'magma-1', t: 'magma-2', u: 'magma-3',
    v: 'ahsap-1', w: 'ahsap-2',
    x: 'cim', y: 'gok', z: 'fener',
    T: 'ten', B: 'baret', U: 'tulum', S: 'siyah', W: 'beyaz',
    D: 'ten-2', C: 'baret-2', E: 'tulum-2', F: 'tulum-3',
    M: 'mor-1', N: 'mor-2', O: 'mor-3', Z: 'zumrut'
  };

  // ── Katman cevher blokları (16x16): üç ton gölge + parlama pikseli ──
  const CEVHER = {
    toprak: [
      '................',
      '........x.......',
      '.......xxc......',
      '.....cccccc.....',
      '...cccbbbbccc...',
      '..ccbbbbbbbbcc..',
      '..cbbbbcbbbbbc..',
      '.cbbbbbbbbbbbbc.',
      '.abbbbbbbbbbbba.',
      '.abbbabbbbbbbba.',
      '..abbbbbbbabba..',
      '..aabbbbbbbbaa..',
      '...aaabbbbaaa...',
      '.....aaaaaa.....',
      '................',
      '................'],
    komur: [
      '................',
      '.....gggg.......',
      '...ggihhigg.....',
      '..ghhhhhhhig....',
      '.gihhhWhhhhig...',
      '.ghhhhhhhhhhg...',
      'ghhhihhhhhhhig..',
      'ghhhhhhhihhhhg..',
      'gihhhhhhhhhhhg..',
      '.ghhhihhhhhihg..',
      '.gihhhhhhhhig...',
      '..ggihhhhigg....',
      '...gggggggg.....',
      '................',
      '................',
      '................'],
    demir: [
      '................',
      '......jjjj......',
      '....jjkkkkjj....',
      '...jkkkllkkkj...',
      '..jkkllkkkkkkj..',
      '..jkklkkkkllkj..',
      '.jkkkkkkllkkkkj.',
      '.jkkllkkkkkkkkj.',
      '.jkkkkkkkkllkkj.',
      '..jkkkllkkkkkj..',
      '..jkkkkkkkkkkj..',
      '...jjkkkkkkjj...',
      '.....jjjjjj.....',
      '................',
      '................',
      '................'],
    altin: [
      '................',
      '.......mm.......',
      '.....mmnnmm.....',
      '...mmnnoonnmm...',
      '..mnnooWonnnnm..',
      '..mnnoonnnnnnm..',
      '.mnnnnnnnnnonnm.',
      '.mnnonnnnnnnnnm.',
      '.mnnnnnnnoonnnm.',
      '..mnnoonnnnnnm..',
      '..mmnnnnnnnnmm..',
      '...mmmnnnnmmm...',
      '.....mmmmmm.....',
      '.......oo.......',
      '................',
      '................'],
    elmas: [
      '................',
      '................',
      '...pppppppppp...',
      '..prrqqqqqqrrp..',
      '.prqqWqqqqqqqrp.',
      '.pppppppppppppp.',
      '..pqqrqqqqrqqp..',
      '...pqqrqqrqqp...',
      '....pqqrrqqp....',
      '.....pqrrqp.....',
      '......pqqp......',
      '.......pp.......',
      '................',
      '...r........r...',
      '................',
      '................'],
    zibilyon: [
      '................',
      '......ssss......',
      '....ssttttss....',
      '...sttuuuutts...',
      '..sttuuzzuutts..',
      '.sttuuzzzzuutts.',
      '.sttuzzzzzzutts.',
      '.sttuuzzzzuutts.',
      '..sttuuzzuutts..',
      '...sttuuuutts...',
      '....ssttttss....',
      '......ssss......',
      '...u........u...',
      '................',
      '................',
      '................']
  };

  // ── Madenci Kazım (16x24): baretli, kafa lambalı; gövde + kare başına kazma bindirmesi ──
  // Kazım (16x24): baret + kafa lambası, bıyık, ışık soldan: sağ yarı gölge (D, C, E), sol kenar parlama (F)
  const GOVDE = [
    '................',
    '.....SSSSSS.....',
    '....SBBBBBCS....',
    '...SBBWzzBBCS...',
    '...SBBzzzBBCS...',
    '..SCCCCCCCCCCS..',
    '...SSSSSSSSSS...',
    '....STTTTTTDS...',
    '....STSTTSTDS...',
    '....STTTTTDDS...',
    '.....SaaaaDS....',
    '...SFUUUUUUES...',
    '..SFUUUUUUUEES..',
    '..SFUUnnUUUEES..',
    '..SFUUUUUUUEES..',
    '...SvvvovvvvS...',
    '...SFUUUUUEES...',
    '...SFUUEEUEES...',
    '...SFUS..SUES...',
    '...SFUS..SUES...',
    '...SUES..SEES...',
    '...SaaS..SaaS...',
    '..SaaaS..SaaaS..',
    '..SSSSS..SSSSS..'];
  const BACAK_SATIR = 18;   // bu satırdan sonrası bacaklar: nefes alırken sabit kalır
  // İnce çizim (32x48, 1 ince piksel = yarım dünya birimi): aynı tasarım, tek piksellik dış çizgi; kaşlar, göz parıltısı,
  // kalın bıyık, lamba camı ve çerçevesi, askı düğmeleri, kemer tokası, bot burnu parlaması.
  const GOVDE_INCE = [
    '................................',
    '................................',
    '...........SSSSSSSSSS...........',
    '.........SSBBBBBBBBBBSS.........',
    '........SBBWWWBBBBBBBBCS........',
    '.......SBBWBBSSSSSSBBBBCS.......',
    '......SBBWBBBSWzzzSBBBBCCS......',
    '......SBWBBBBSzzzzSBBBBCCS......',
    '......SBBBBBBSzzzoSBBBCCCS......',
    '......SBBBBBBSSSSSSBBBCCCS......',
    '....SBBBBBBBBBBBBBBBBBBBCCCS....',
    '....SCCCCCCCCCCCCCCCCCCCCCCS....',
    '.....SSSSSSSSSSSSSSSSSSSSSS.....',
    '........SDDDDDDDDDDDDDDDDS......',
    '........STTTTTTTTTTTTTTDDS......',
    '........STTTaaTTTTaaTTTDDS......',
    '........STTTWSTTTTWSTTTDDS......',
    '........STTTTSTTTTTSTTTDDS......',
    '........STDDTTTTTDTTTDDDDS......',
    '........STTTaaaaaaaaTTDDDS......',
    '.........SaaaaaaaaaaaaDDS.......',
    '..........SaTTTTTTTTaDS.........',
    '......SFFUUUUSDDDDSUUUUEES......',
    '......SFFUUUUUUUUUUUUUUEES......',
    '....SFFUUUUUUUUUUUUUUUUEEEES....',
    '....SFFUUnUUUUUUUUUUnUUEEEES....',
    '....SFFUUUUUonnnUUUUUUUEEEES....',
    '....SFFUUUUUnnnnUUUUUUUEEEES....',
    '....SFFUUUUUUUUUUUUUUUUEEEES....',
    '.....SFUUUUUUUUUUUUUUUUEEES.....',
    '......SwwwwwwwooowwwwwwwwS......',
    '......SvvvvvvvoSovvvvvvvvS......',
    '......SFFUUUUUUUUUUUUEEEES......',
    '......SFFUUUUUUUUUUUUEEEES......',
    '......SFFUUUUUUEEUUUUEEEES......',
    '......SFFUUUUUEEEEUUUEEEES......',
    '......SFFUUUUS....SUUUUEES......',
    '......SFFUUUUS....SUUUUEES......',
    '......SFFUUUUS....SUUUUEES......',
    '......SFFUUUUS....SUUUUEES......',
    '......SUUUEEES....SEEEEEES......',
    '......SUUUEEES....SEEEEEES......',
    '......SbbbbbbS....SbbbbbbS......',
    '......SaaaaaaS....SaaaaaaS......',
    '.....SaaaaaaaS....SaaaaaaaS.....',
    '....SbbaaaaaaS....SaaaaaabbS....',
    '....SaaaaaaaaS....SaaaaaaaaS....',
    '....SSSSSSSSSS....SSSSSSSSSS....'];
  // Bindirmeler: [x, y, harita]; kazma sapı ahşap (w), başı metal (f/e).
  const KAZMA_OMUZ = [11, 4, [
    '.ff..',
    'ffew.',
    '..ew.',
    '...w.',
    '...w.',
    '...w.',
    '...w.',
    '..TT.',
    '..TT.']];
  const ELLER_ASAGI = [0, 12, [
    '.T............T.',
    '.T............T.']];
  const KAZI = [
    [11, 1, ['..ff.', '.ffew', '...w.', '...w.', '...w.', '...w.', '...w.', '...w.', '...w.', '...w.', '..TT.', '..TT.']],  // tepede
    [11, 6, ['...ff', '..ffe', '...ww', '...w.', '..w..', '.TT..', '.TT..']],                                                 // savrulurken
    [11, 9, ['...w.', '..w..', '.TTe.', '.TTff', '...ff']],                                                                   // inerken
    [11, 10, ['..w..', '.TTe.', '.TTff', '...ff', '....f']]                                                                   // vuruş
  ];
  const SEVINC = [1, 8, [
    '.T..........T.',
    '.T..........T.',
    'UU..........UU',
    '.U..........U.']];
  const OMUZ_SILK = [1, 11, [
    'TT..........TT',
    '.U..........U.']];

  // Dinamit (8x16) ve kıvılcım (5x5, iki kare)
  const DINAMIT = [
    '...WW...',
    '...SS...',
    '.tttttt.',
    '.ttuttt.',
    '.tttttt.',
    '.WWWWWW.',
    '.tttttt.',
    '.tttttt.',
    '.ttttut.',
    '.tttttt.',
    '.WWWWWW.',
    '.tttttt.',
    '.tttttt.',
    '.ssssss.',
    '........',
    '........'];
  const KIVILCIM = [
    ['..o..', '.ouo.', 'ouzuo', '.ouo.', '..o..'],
    ['o...o', '.ono.', '.nzn.', '.ono.', 'o...o']];

  // Asansör kafesi (24x30), sarı boyalı çelik; iki katman: ARKA (çatı, çerçeve, arka ızgara, döşeme) madenciden önce,
  // ÖN (yan dikmeler, güvenlik çubuğu) sonra çizilir; madenci kafesin içinde durur.
  // Yükseklik 32: iç boşluk 5..27 (23 satır) madencinin boyu kadar; madenci ky+4'te çizilince botları 28. satırdaki döşemeye basar.
  const KAFES = (() => {
    const W = 24, H = 32, g = Array.from({length: H}, () => Array(W).fill('.'));
    const k = (x, y, c) => { if (x >= 0 && x < W && y >= 0 && y < H) g[y][x] = c; };
    k(11, 0, 'S'); k(12, 0, 'S'); k(10, 1, 'S'); k(11, 1, 'f'); k(12, 1, 'e'); k(13, 1, 'S');          // kanca
    for (let x = 1; x <= 22; x++) { k(x, 2, 'S'); k(x, 3, x < 12 ? 'n' : 'm'); k(x, 4, 'S'); }          // sarı boyalı çelik çatı
    for (const x of [4, 19]) k(x, 3, 'o');                                                              // perçinler
    for (let y = 5; y <= 27; y++) for (let x = 3; x <= 20; x++) k(x, y, (x - 1) % 4 === 0 ? 'e' : y % 6 === 2 ? 'd' : '.');   // arka ızgara
    for (let y = 2; y <= 29; y++) { k(1, y, 'S'); k(2, y, 'n'); k(21, y, 'm'); k(22, y, 'S'); }          // yan dikmeler
    for (let x = 1; x <= 22; x++) { k(x, 28, x % 5 === 0 ? 'v' : 'w'); k(x, 29, 'v'); k(x, 30, 'S'); }  // tahta döşeme
    for (const x of [3, 20]) k(x, 31, 'S');
    return g.map(r => r.join(''));
  })();
  const KAFES_ON = (() => {
    const W = 24, H = 32, g = Array.from({length: H}, () => Array(W).fill('.'));
    const k = (x, y, c) => { g[y][x] = c; };
    for (let y = 5; y <= 27; y++) { k(1, y, 'S'); k(2, y, 'n'); k(21, y, 'm'); k(22, y, 'S'); }
    for (let x = 1; x <= 22; x++) { k(x, 21, 'S'); k(x, 20, x < 12 ? 'n' : 'm'); }                      // güvenlik çubuğu (kalça hizası)
    for (const x of [2, 21]) k(x, 20, 'o');
    return g.map(r => r.join(''));
  })();

  // İnce kafes (48x64): kanca halkası, perçinli çatı (üstte parlak kenar, altta gölge), arkada baklava örgülü çelik
  // tel ve yatay kuşaklar, üç tonlu dikmeler, derzli tahta döşeme ve ayaklar. Kazım (32x52) (8, 6)'da durur.
  const KAFES_INCE = (() => {
    const W = 48, H = 64, g = Array.from({length: H}, () => Array(W).fill('.'));
    const k = (x, y, c) => { if (x >= 0 && x < W && y >= 0 && y < H) g[y][x] = c; };
    const yat = (x0, x1, y, c) => { for (let x = x0; x <= x1; x++) k(x, y, c); };
    for (const [x, y, c] of [[23, 0, 'S'], [24, 0, 'S'], [22, 1, 'S'], [23, 1, 'f'], [24, 1, 'e'], [25, 1, 'S'], [22, 2, 'S'], [25, 2, 'S'], [23, 3, 'S'], [24, 3, 'S']]) k(x, y, c);
    yat(2, 45, 4, 'S'); yat(3, 22, 5, 'o'); yat(23, 44, 5, 'n');                       // çatı
    yat(3, 22, 6, 'n'); yat(23, 44, 6, 'm'); yat(3, 22, 7, 'n'); yat(23, 44, 7, 'm');
    for (let x = 7; x < 44; x += 8) { k(x, 6, 'o'); k(x, 7, x < 23 ? 'm' : 'S'); }         // perçinler
    yat(3, 44, 8, 'm'); yat(2, 45, 9, 'S');
    for (let y = 10; y <= 55; y++) for (let x = 6; x <= 41; x++) {                        // baklava örgü + yatay kuşaklar
      const kus = (y - 10) % 12 === 11;
      k(x, y, kus ? 'd' : (x + y) % 8 === 0 || (x - y + 800) % 8 === 0 ? 'e' : '.');
      if (kus && (x - 6) % 8 === 0) k(x, y, 'e');
    }
    for (let y = 4; y <= 59; y++) { k(2, y, 'S'); k(3, y, 'o'); k(4, y, 'n'); k(5, y, 'n'); k(42, y, 'n'); k(43, y, 'm'); k(44, y, 'm'); k(45, y, 'S'); }
    yat(2, 45, 56, 'c'); yat(2, 45, 57, 'w'); yat(2, 45, 58, 'w'); yat(2, 45, 59, 'v'); yat(2, 45, 60, 'v'); yat(2, 45, 61, 'S');   // döşeme
    for (let x = 9; x < 44; x += 10) { k(x, 57, 'v'); k(x, 58, 'v'); k(x - 1, 57, 'a'); }   // tahta derzleri ve çiviler
    k(2, 56, 'S'); k(45, 56, 'S');
    for (const x of [5, 6, 7, 40, 41, 42]) { k(x, 62, 'S'); k(x, 63, 'S'); }               // ayaklar
    return g.map(r => r.join(''));
  })();
  const KAFES_ON_INCE = (() => {
    const W = 48, H = 64, g = Array.from({length: H}, () => Array(W).fill('.'));
    const k = (x, y, c) => { g[y][x] = c; };
    for (let y = 10; y <= 55; y++) { k(2, y, 'S'); k(3, y, 'o'); k(4, y, 'n'); k(5, y, 'n'); k(42, y, 'n'); k(43, y, 'm'); k(44, y, 'm'); k(45, y, 'S'); }
    for (let x = 2; x <= 45; x++) { k(x, 39, 'S'); k(x, 40, x < 24 ? 'o' : 'n'); k(x, 41, x < 24 ? 'n' : 'm'); k(x, 42, 'S'); }   // güvenlik çubuğu
    k(4, 40, 'W'); k(43, 40, 'o');                                                           // cıvatalar
    return g.map(r => r.join(''));
  })();

  // ── Maden süsleri ──
  const MERDIVEN = [            // 7x8, kuyu duvarına tekrarlanır: iki tonlu dikme, gölgeli basamak, çivi
    'wv...wv',
    'wfwwwfv',
    'wvvvvwv',
    'wv...wv',
    'wv...wv',
    'wfwwwfv',
    'wvvvvwv',
    'wv...wv'];
  const SARKIT = [              // 6x9 sarkıt
    'ffffff',
    '.feeef',
    '.feeef',
    '..fef.',
    '..fef.',
    '..fe..',
    '...f..',
    '...f..',
    '...f..'];
  const KRISTAL = [             // 9x11 kristal kümesi
    '....r....',
    '...rqr...',
    '..rqqqr..',
    '..pqqqp..',
    'r.pqqqp.r',
    'qr.pqp.rq',
    'qqrppprqq',
    'pqqqpqqqp',
    '.pqqpqqp.',
    '..pqpqp..',
    '...ppp...'];
  const VAGON = [               // 16x11 maden vagonu
    '................',
    '.hh..........hh.',
    '.hggggggggggghh.',
    'ihggggggggggghhi',
    'ihhhhhhhhhhhhhhi',
    'ihhhhhhhhhhhhhhi',
    '.ihhhhhhhhhhhhi.',
    '..iiiiiiiiiiii..',
    '..SS..SS..SS....',
    '.SffS.SffS......',
    '..SS..SS........'];
  const FENER = [               // 5x8 duvar feneri (ışığı ayrıca parıltı katmanına düşer)
    '..S..',
    '.SSS.',
    'SzozS',
    'SozoS',
    'SzozS',
    '.SSS.',
    '..S..',
    '.....'];
  const FOSIL = [               // 8x6 sarmal kabuk fosili
    '..cccc..',
    '.cbbbbc.',
    'cbccccbc',
    'cbcbbccc',
    'cbbccbc.',
    '.cccccc.'];
  const KEMIK = [               // 9x4 kemik
    'W.......W',
    'WWWWWWWWW',
    'WWWWWWWWW',
    'W.......W'];
  const KULCE = [               // 5x4 altın külçesi
    '.ooo.',
    'onnno',
    'nnmnn',
    '.mmm.'];
  // 28x24 madenci kulübesi: kiremit çatı, baca, tahta duvar, kapı, çapraz kayıtlı pencere.
  // 'z' pencere camıdır; gündüz sürümünde açık maviye çevrilir.
  const KULUBE = (() => {
    const W = 28, H = 24, g = Array.from({length: H}, () => Array(W).fill('.'));
    const koy = (x, y, c) => { if (x >= 0 && x < W && y >= 0 && y < H) g[y][x] = c; };
    for (let y = 1; y < 9; y++) { koy(19, y, 'S'); koy(20, y, 'f'); koy(21, y, 'e'); koy(22, y, 'S'); }   // baca
    for (let x = 18; x <= 23; x++) koy(x, 0, 'S');
    for (let x = 19; x <= 22; x++) koy(x, 1, 'd');
    for (let y = 0; y < 11; y++) {                                                                       // çatı
      const yar = 2 + Math.round(y * 1.25), x0 = 14 - yar, x1 = 13 + yar;
      for (let x = x0; x <= x1; x++) koy(x, y + 1, x === x0 || x === x1 || y === 0 ? 'S' : y % 3 === 2 ? 'j' : (x + y) % 4 === 0 ? 'l' : 'k');
    }
    for (let x = 1; x <= 26; x++) { koy(x, 12, 'S'); }                                                   // saçak gölgesi
    for (let y = 13; y < 24; y++) for (let x = 2; x <= 25; x++)                                            // tahta duvar
      koy(x, y, x === 2 || x === 25 ? 'S' : y === 23 ? 'v' : (y - 13) % 3 === 2 ? 'v' : (x * 7 + y) % 11 === 0 ? 'v' : 'w');
    for (let y = 15; y < 23; y++) for (let x = 15; x <= 20; x++)                                           // kapı
      koy(x, y, x === 15 || x === 20 || y === 15 ? 'S' : x === 17 ? 'a' : 'b');
    koy(19, 19, 'o');
    for (let y = 15; y <= 21; y++) for (let x = 5; x <= 11; x++)                                           // pencere: 7x7 kare, dört eşit 2x2 cam
      koy(x, y, x === 5 || x === 11 || y === 15 || y === 21 ? 'S' : x === 8 || y === 18 ? 'v' : 'z');
    for (let x = 4; x <= 12; x++) koy(x, 22, 'v');                                                         // pencere pervazı
    return g.map(r => r.join(''));
  })();
  const KULUBE_GUNDUZ = KULUBE.map(r => r.replace(/z/g, 'r'));
  const MAKARA = [              // 9x9 kuyu makarası (tekerlek, parmaklar, göbek)
    '..SSSSS..',
    '.SfffffS.',
    'Sf..S..fS',
    'Sf..S..fS',
    'SfSSdSSfS',
    'Sf..S..fS',
    'Sf..S..fS',
    '.SfffffS.',
    '..SSSSS..'];
  const YIGIN = [               // 18x8 cevher yığını
    '........SS........',
    '......SSffS.......',
    '.....SfffeeS......',
    '...SSfeoefeeSS....',
    '..SfeeeeehffeeS...',
    '.SffeemeeeeffeeS..',
    'SfeeheeeeeeeeheeS.',
    'SSSSSSSSSSSSSSSSSS'];
  // ── Tünel işçileri: 24x23 (Kazım'la aynı oran: 10 satır baş, 7 gövde, 6 bacak); dünya pikseliyle çizilir, sağa bakar; sola bakan aynalanır.
  //    Baret B/C, varyantta değişir. Bacaklar poza bağlı: yürürken adım döngüsü (kat edilen yola göre), kazarken,
  //    iterken, yüklerken ve dururken bacaklar sabittir. Kazma: ahşap sap (w/v), çelik hilal baş (W/f). ──
  const ISCI = {
    kaz: [   // kazma yukarıda / vuruş
      [
      '......SSSSS..SWWWWWS....', '....SSBBBBBSWWffffffWS..', '...SBBBBBBBWff..w...ffW.', '...SBBBBBBBfzzS.w....f..',
      '..SCCCCCCCCCCCCSw.......', '...SSSSSSSSSSSS.w.......', '....SDTTTTTSTS.STTS.....', '....SDTTTTTTTTSSTTS.....',
      '....SDDTTTTTTSSFUS......', '.....SDaaaaaSSFUS.......', '.....SFUUUUEUFUS........', '....SFUUUUUEEUS.........',
      '...SFUUUUUUUES..........', '...SFUUUUUUUES..........', '...SFUUUUUUUES..........', '...SvvvvvovvvS..........',
      '...SFUUUUUUEES..........', '....SFUSSUES............', '....SFUS.SES............', '....SUES.SES............',
      '....SaaS.SaaS...........', '....SaaaSSaaaS..........', '....SSSSSSSSSS..........'],
      [
      '......SSSSS.............', '....SSBBBBBSS...........', '...SBBBBBBBBWS..........', '...SBBBBBBBBzzS.........',
      '..SCCCCCCCCCCCCS....WW..', '...SSSSSSSSSSSS....fWWW.', '....SDTTTTTSTS....f.ffWW', '....SDTTTTTTTTS......ffW',
      '....SDDTTTTTTS......w.ff', '.....SDaaaaaS......v...f', '.....SFUUUUES.SSS.w...f.', '....SFUUUUEUUUUUUSS.....',
      '...SFUUUUUSEEUUUUTT.....', '...SFUUUUUUSSSSSSTT.....', '...SFUUUUUUUES...SS.....', '...SvvvvvovvvS..........',
      '...SFUUUUUUEES..........', '....SFUSSUES............', '....SFUS.SES............', '....SUES.SES............',
      '....SaaS.SaaS...........', '....SaaaSSaaaS..........', '....SSSSSSSSSS..........']],
    yuru: [   // adım döngüsü (kat edilen yola göre)
      [
      '......SSSSS.............', '....SSBBBBBSS...........', '...SBBBBBBBBWS..........', '...SBBBBBBBBzzS.........',
      '..SCCCCCCCCCCCCS........', '...SSSSSSSSSSSS.........', '....SDTTTTTSTS..........', '....SDTTTTTTTTS.........',
      '....SDDTTTTTTS..........', '.....SDaaaaaS...........', '.....SFUUUUES...........', '....SFUUUUUUESSS........',
      '...SFUUUUUEUUUUUSS......', '...SFUUUUUSEEUUUTTS.....', '...SFUUUUUUSSSSSTTS.....', '...SvvvvvovvvS..SS......',
      '...SFUUUUUUEES..........', '...SFUUSSUUES...........', '..SFUS...SUES...........', '.SUES.....SEES..........',
      '.SaaS......SaaS.........', 'SaaaS......SaaaS........', 'SSSS........SSSS........'],
      [
      '......SSSSS.............', '....SSBBBBBSS...........', '...SBBBBBBBBWS..........', '...SBBBBBBBBzzS.........',
      '..SCCCCCCCCCCCCS........', '...SSSSSSSSSSSS.........', '....SDTTTTTSTS..........', '....SDTTTTTTTTS.........',
      '....SDDTTTTTTS..........', '.....SDaaaaaS...........', '.....SFUUUUES...........', '....SFUUUUUUESSS........',
      '...SFUUUUUEUUUUUSS......', '...SFUUUUUSEEUUUTTS.....', '...SFUUUUUUSSSSSTTS.....', '...SvvvvvovvvS..SS......',
      '...SFUUUUUUEES..........', '....SFUUSUES............', '...SFUESUES.............', '..SEESSUES..............',
      '..SaaS.SaaS.............', '..SSS.SaaaS.............', '......SSSSS.............'],
      [
      '......SSSSS.............', '....SSBBBBBSS...........', '...SBBBBBBBBWS..........', '...SBBBBBBBBzzS.........',
      '..SCCCCCCCCCCCCS........', '...SSSSSSSSSSSS.........', '....SDTTTTTSTS..........', '....SDTTTTTTTTS.........',
      '....SDDTTTTTTS..........', '.....SDaaaaaS...........', '.....SFUUUUES...........', '....SFUUUUUUESSS........',
      '...SFUUUUUEUUUUUSS......', '...SFUUUUUSEEUUUTTS.....', '...SFUUUUUUSSSSSTTS.....', '...SvvvvvovvvS..SS......',
      '...SFUUUUUUEES..........', '...SEUUSSUFES...........', '..SEES...SFUS...........', '.SEES.....SUFS..........',
      '.SaaS......SaaS.........', 'SaaaS......SaaaS........', 'SSSS........SSSS........'],
      [
      '......SSSSS.............', '....SSBBBBBSS...........', '...SBBBBBBBBWS..........', '...SBBBBBBBBzzS.........',
      '..SCCCCCCCCCCCCS........', '...SSSSSSSSSSSS.........', '....SDTTTTTSTS..........', '....SDTTTTTTTTS.........',
      '....SDDTTTTTTS..........', '.....SDaaaaaS...........', '.....SFUUUUES...........', '....SFUUUUUUESSS........',
      '...SFUUUUUEUUUUUSS......', '...SFUUUUUSEEUUUTTS.....', '...SFUUUUUUSSSSSTTS.....', '...SvvvvvovvvS..SS......',
      '...SFUUUUUUEES..........', '....SFUUSUES............', '....SUFSEES.............', '...SUFSSEES.............',
      '...SaaSSaaS.............', '..SaaaSSaaS.............', '..SSSSS.SS..............']],
    dur: [   // el arabasını tutar
      [
      '......SSSSS.............', '....SSBBBBBSS...........', '...SBBBBBBBBWS..........', '...SBBBBBBBBzzS.........',
      '..SCCCCCCCCCCCCS........', '...SSSSSSSSSSSS.........', '....SDTTTTTSTS..........', '....SDTTTTTTTTS.........',
      '....SDDTTTTTTS..........', '.....SDaaaaaS...........', '.....SFUUUUES...........', '....SFUUUUUUESSS........',
      '...SFUUUUUEUUUUUSS......', '...SFUUUUUSEEUUUTTS.....', '...SFUUUUUUSSSSSTTS.....', '...SvvvvvovvvS..SS......',
      '...SFUUUUUUEES..........', '....SFUSSUES............', '....SFUS.SES............', '....SUES.SES............',
      '....SaaS.SaaS...........', '....SaaaSSaaaS..........', '....SSSSSSSSSS..........']],
    it: [   // vagon iter
      [
      '......SSSSS.............', '....SSBBBBBSS...........', '...SBBBBBBBBWS..........', '...SBBBBBBBBzzS.........',
      '..SCCCCCCCCCCCCS........', '...SSSSSSSSSSSS.........', '....SDTTTTTSTS..........', '....SDTTTTTTTTS.........',
      '....SDDTTTTTTS..........', '.....SDaaaaaS...........', '.....SFUUUUES.SSS.......', '....SFUUUUEUUUUUUSS.....',
      '...SFUUUUUSEEUUUUTT.....', '...SFUUUUUUSSSSSSTT.....', '...SFUUUUUUUES...SS.....', '...SvvvvvovvvS..........',
      '...SFUUUUUUEES..........', '...SFUUSSUUES...........', '..SFUS..SUUES...........', '.SUES.....SES...........',
      'SaaS......SaaS..........', 'aaS.......SaaaS.........', 'SS........SSSSS.........'],
      [
      '......SSSSS.............', '....SSBBBBBSS...........', '...SBBBBBBBBWS..........', '...SBBBBBBBBzzS.........',
      '..SCCCCCCCCCCCCS........', '...SSSSSSSSSSSS.........', '....SDTTTTTSTS..........', '....SDTTTTTTTTS.........',
      '....SDDTTTTTTS..........', '.....SDaaaaaS...........', '.....SFUUUUES..SSS......', '....SFUUUUEUUUUUUUS.....',
      '...SFUUUUUSEEUUUUUT.....', '...SFUUUUUUSSSSSSST.....', '...SFUUUUUUUES....S.....', '...SvvvvvovvvS..........',
      '...SFUUUUUUEES..........', '...SFUUSSUUES...........', '..SFUS..SUUES...........', '.SUES.....SES...........',
      'SaaS......SaaS..........', 'aaS.......SaaaS.........', 'SS........SSSSS.........']],
    yukle: [   // arabaya taş yükler
      [
      '......SSSSS.............', '....SSBBBBBSS...........', '...SBBBBBBBBWS..........', '...SBBBBBBBBzzS.........',
      '..SCCCCCCCCCCCCS........', '...SSSSSSSSSSSS.........', '....SDTTTTTSTS..........', '....SDTTTTTTTTS.........',
      '....SDDTTTTTTS..........', '.....SDaaaaaS...........', '.....SFUUUUES...........', '....SFUUUUUUESS.........',
      '...SFUUUUUEUUUUS........', '...SFUUUUUSEUUUUS.......', '...SFUUUUUUSSEUUUS......', '...SvvvvvovvvSSUTTS.....',
      '...SFUUUUUUEES.STTS.....', '....SFUSSUES....SS......', '....SFUS.SES............', '....SUES.SES............',
      '....SaaS.SaaS...........', '....SaaaSSaaaS..........', '....SSSSSSSSSS..........'],
      [
      '......SSSSS.............', '....SSBBBBBSS...........', '...SBBBBBBBBWS..........', '...SBBBBBBBBzzS.........',
      '..SCCCCCCCCCCCCS........', '...SSSSSSSSSSSS.........', '....SDTTTTTSTS..........', '....SDTTTTTTTTSShh......',
      '....SDDTTTTTTSShohS.....', '.....SDaaaaaS.STTS......', '.....SFUUUUES.STTS......', '....SFUUUUUUESUUS.......',
      '...SFUUUUUUUSUUS........', '...SFUUUUUEUUUS.........', '...SFUUUUUEEUS..........', '...SvvvvvovvvS..........',
      '...SFUUUUUUEES..........', '....SFUSSUES............', '....SFUS.SES............', '....SUES.SES............',
      '....SaaS.SaaS...........', '....SaaaSSaaaS..........', '....SSSSSSSSSS..........']]
  };
  // El arabası (24x11): sapları işçinin ellerinde, paslı kasa, ahşap teker. Boş ve dolu
  const EL_ARABASI = {
    bos: [
      'ww......................', '.vww....................', '...vww..................', '.....vwSSSSSSSSSSSSSSS..',
      '......SfWffWfffWffffWfS.', '.......SkkkkkkkkkkkkjS..', '.........SjjjjjjjjjS....', '..........SSSSSSSSS.....',
      '..........vv....SwwS....', '..........vv...SwvvwS...', '................SwwS....'],
    dolu: [
      'ww......................', '.vww........hh.oo.......', '...vww....ghhhhonhh.....', '.....vwShhghhhhhhghhhS..',
      '......SfhhhhhhhghhhhWfS.', '.......SkkkkkkkkkkkkjS..', '.........SjjjjjjjjjS....', '..........SSSSSSSSS.....',
      '..........vv....SwwS....', '..........vv...SwvvwS...', '................SwwS....']
  };
  // Baret renkleri: sarı (B/C), kırmızı (k/j), beyaz (W/f), mor (N/M)
  // ── İnce (2x) el çizimleri: dünyada yarım boyda basılır (S.dunya). Olmayanlar EPX ile inceltilir. ──
  const FENER_INCE = [
    '....SS....',
    '...S..S...',
    '...S..S...',
    '..SSSSSS..',
    '.SfffeeeS.',
    'SSSSSSSSSS',
    '.SWzzzzzS.',
    '.SzzzozzS.',
    '.SzzonozS.',
    '.SzzonozS.',
    '.SzzzozzS.',
    '.SzzzzzoS.',
    'SSSSSSSSSS',
    '..SfffeS..',
    '...SSSS...',
    '..........'];   // 10x16: halka, şapka, çerçeveli cam, alev, taban
  const MAKARA_INCE = [
    '........SS........',
    '.....SSSffSSS.....',
    '...SSffffffffSS...',
    '..SSffffSSffffSS..',
    '..SfffSff..SfeeS..',
    '.SfffS..f...ffeeS.',
    '.SffS...SS.ffSeeS.',
    '.Sffff.WfdSf..eeS.',
    'SffS.fSffddS..SeeS',
    'SffS..SddddSe.SeeS',
    '.Sff..fSddS.eeeeS.',
    '.SffSff.SS...SeeS.',
    '.Sffff...e..SeeeS.',
    '..SfeeS..eeSeeeS..',
    '..SSeeeeSSeeeeSS..',
    '...SSeeeeeeeeSS...',
    '.....SSSeeSSS.....',
    '........SS........'];   // 18x18: jant, altı kol, göbek
  const MERDIVEN_INCE = [
    'cwvS......cwvS',
    'cwvS......cwvS',
    'cwvccccccccwvS',
    'cfvwwwwwwwcfvS',
    'cwvvvvvvvvcwvS',
    'cwvSSSSSSScwvS',
    'cwvS......cwvS',
    'cwvS......cwvS',
    'cwvS......cwvS',
    'cwvS......cwvS',
    'cwvccccccccwvS',
    'cfvwwwwwwwcfvS',
    'cwvvvvvvvvcwvS',
    'cwvSSSSSSScwvS',
    'cwvS......cwvS',
    'cwvS......cwvS'];   // 14x16: parlak kenarlı dikmeler, çivili basamaklar, duvara düşen gölge
  // 56x48 kulübe: taş baca (harçlı), kademeli kiremit çatı, saçak, damarlı tahta duvar, çerçeveli ve parıltılı pencere, kapı
  const KULUBE_INCE = [
    '....................................SSSSSSSSSSSS........',
    '....................................ffffffeeeeee........',
    '........................SSSSSSSS....SSSSSSSSSSSS........',
    '.......................SllkkkkllS.....SfffdeeS..........',
    '......................SkjlkkkkjlkS....SfffdeeS..........',
    '....................SkkkjkkkkkjkkkkS..SddddddS..........',
    '...................SjjjjjjjjjjjjjjjjS.SdffeeeS..........',
    '..................SkkllkkkkllkkkkllkkSSdffeeeS..........',
    '................SkkkkjlkkkkjlkkkkjlkkkkSffeeeS..........',
    '...............SkkkkkjkkkkkjkkkkkjkkkkkjSddddS..........',
    '..............SjjjjjjjjjjjjjjjjjjjjjjjjjjSdeeS..........',
    '.............SkkkkllkkkkllkkkkllkkkkllkkkkSeeS..........',
    '............SlkkkkjlkkkkjlkkkkjlkkkkjlkkkkjSeS..........',
    '..........SkjkkkkkjkkkkkjkkkkkjkkkkkjkkkkkjkkS..........',
    '.........SjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjS.........',
    '........SllkkkkllkkkkllkkkkllkkkkllkkkkllkkkkllS........',
    '......SkkjlkkkkjlkkkkjlkkkkjlkkkkjlkkkkjlkkkkjlkkS......',
    '.....SkkkjkkkkkjkkkkkjkkkkkjkkkkkjkkkkkjkkkkkjkkkkS.....',
    '....SjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjS....',
    '...SkkllkkkkllkkkkllkkkkllkkkkllkkkkllkkkkllkkkkllkkS...',
    '..SkkkjlkkkkjlkkkkjlkkkkjlkkkkjlkkkkjlkkkkjlkkkkjlkkkS..',
    'SkkkkkjkkkkkjkkkkkjkkkkkjkkkkkjkkkkkjkkkkkjkkkkkjkkkkkjS',
    'jjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjj',
    'kkkllkkkkllkkkkllkkkkllkkkkllkkkkllkkkkllkkkkllkkkkllkkk',
    '..SSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSS..',
    '..SaSaSaSaSaSaSaSaSaSaSaSaSaSaSaSaSaSaSaSaSaSaSaSaSaSa..',
    '....SccccccccccccccccccccccccccccccccccccccccccccccS....',
    '....SwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwS....',
    '....SwwwwwwwwwwwwwwawwwwwwwwwwwwwwwwwvwwwwawwwwwwwwS....',
    '....SwwwwwwwwwwwwwwvwwwwwwwwwwwwwwwwwwwwwwwvwwwvwwwS....',
    '....SwwwwwSSSSSSSSSSSSSSvwwwwwSSSSSSSSSSSSwwwwvvwwwS....',
    '....SvvvvvSWzzzzvvWzzzzSvvvvvvScbbabbabbbSvvvvvvvvvS....',
    '....ScccccSzzzzzvvzzzzzSccccccScbbabbabbbScccccccccS....',
    '....SwwwwwSzzzzzvvzzzzzSwwwwwwScbbabbabbbSwwwwwwvwwS....',
    '....SawwwwSzzzzzvvzzzzzSwwwwawScbbabbabbbSwwwwwwwwwS....',
    '....SwwwwwSooooovvoooooSwwwwwwScbbabbabbbSwwwwwwvwwS....',
    '....SvwwwwSvvvvvvvvvvvvSwwwwwwScbbabbabbbSwwwwwwwwwS....',
    '....SvvvvvSvvvvvvvvvvvvSvvvvvvScbbabbabbbSvvvvvvvvvS....',
    '....ScccccSWzzzzvvWzzzzSccccccSaaaaaaaaaaScccccccccS....',
    '....SwwwwwSzzzzzvvzzzzzSwwwwwwScbbabbaonbSwwwwwwwwwS....',
    '....SwwwwwSzzzzzvvzzzzzSvwwwwwScbbabbanbbSwwwwwwwwwS....',
    '....SwwwwwSzzzzzvvzzzzzSwwwwwwScbbabbabbbSwwwwwwvwwS....',
    '....SwwwwwSooooovvoooooSwwwwwwScbbabbabbbSwwwwwvwwwS....',
    '....SvvvvvSSSSSSSSSSSSSSvvvvvvScbbabbabbbSvvvvvvvvvS....',
    '....ScccccccccccccccccccccccccScbbabbabbbScccccccccS....',
    '....SwwwvvvvvvvvvvvvvvvvvvwwwwScbbabbabbbSwwwwwwwwwS....',
    '....SwwwwwwwwwwwwwwwwwwawwwwwwScbbabbabbbSwwwwavwwwS....',
    '....SwvwwwwwwwwwwwwwwwwwwwwweeeeeeeeeeeeeeeewwwwwwwS....'];
  INCE.set(FENER, FENER_INCE); INCE.set(MAKARA, MAKARA_INCE); INCE.set(MERDIVEN, MERDIVEN_INCE);
  INCE.set(KULUBE, KULUBE_INCE); INCE.set(KULUBE_GUNDUZ, KULUBE_INCE.map(r => r.replace(/z/g, 'r')));
  const BARET = {sari: ['B', 'C'], kirmizi: ['k', 'j'], beyaz: ['W', 'f'], mor: ['N', 'M']};
  function isciKare(poz, k, renk) {
    const [a, b] = BARET[renk] || BARET.sari;
    return ISCI[poz][k % ISCI[poz].length].map(r => r.replace(/B/g, a).replace(/C/g, b));
  }
  const AMETIST = [             // 7x6 ametist kümesi
    '...O...',
    '..ONO..',
    'O.NNN.O',
    'NOMNMON',
    'MNNMNNM',
    '.MMMMM.'];
  const CICEK = [['.o.', 'ono', '.x.'], ['.W.', 'WoW', '.x.'], ['.k.', 'klk', '.x.'], ['.O.', 'ONO', '.x.']];   // 3x3 çiçekler
  const CIM_TUTAM = [           // 5x4 çim tutamı
    '..x..',
    'x.x.x',
    'xxxxx',
    '.xxx.'];

  // 3x5 rakamlar: grafik ve dağılım etiketleri için
  const RAKAM = {
    '0': ['SSS', 'S.S', 'S.S', 'S.S', 'SSS'], '1': ['.S.', 'SS.', '.S.', '.S.', 'SSS'],
    '2': ['SSS', '..S', 'SSS', 'S..', 'SSS'], '3': ['SSS', '..S', 'SSS', '..S', 'SSS'],
    '4': ['S.S', 'S.S', 'SSS', '..S', '..S'], '5': ['SSS', 'S..', 'SSS', '..S', 'SSS'],
    '6': ['SSS', 'S..', 'SSS', 'S.S', 'SSS'], '7': ['SSS', '..S', '..S', '..S', '..S'],
    '8': ['SSS', 'S.S', 'SSS', 'S.S', 'SSS'], '9': ['SSS', 'S.S', 'SSS', '..S', 'SSS'],
    'm': ['...', '...', 'SSS', 'S.S', 'S.S'], '.': ['...', '...', '...', '...', '.S.'],
    '+': ['...', '.S.', 'SSS', '.S.', '...'], '-': ['...', '...', 'SSS', '...', '...'],
    'S': ['SSS', 'S..', 'SSS', '..S', 'SSS'], 'E': ['SSS', 'S..', 'SS.', 'S..', 'SSS'], 'N': ['S..S', 'SS.S', 'S.SS', 'S..S', 'S..S']
  };

  // Kırık kazma (9x8): boş kazı işareti — baş üstte, sap ortadan kırık (sade)
  const KIRIK_KAZMA = ['..fff....', '.f.e.f...', 'f..w..f..', '...w.....', '....w....', '.........', '.....w...', '......w..'];
  const KILIT = ['..fff..', '.f...f.', '.f...f.', 'nnnnnnn', 'nnnSnnn', 'nnnSnnn', 'nnnnnnn'];   // 7x7 kilit (kazanılmamış kostüm)
  // Arayüz ikonları: tuşlarda 2 CSS pikseli = 1 ikon pikseli (yazının çizgi kalınlığıyla aynı); hep tam sayı ölçek.
  const IKONLAR = { ses: [      // hoparlör + ses dalgaları (12x8)
      '....S.......', '...SS...S...', 'SSSSS.S..S..', 'SSSSS..S.S..', 'SSSSS..S.S..', 'SSSSS.S..S..', '...SS...S...', '....S.......'],
    sessiz: [                   // hoparlör + çarpı (12x8)
      '....S.......', '...SS.......', 'SSSSS.S...S.', 'SSSSS..S.S..', 'SSSSS...S...', 'SSSSS..S.S..', '...SS.S...S.', '....S.......'],
    kostum: [   // tişört (kostümler)
      '...SSSS..SSSS...', '.SSSSSSSSSSSSSS.', 'SSSSSSSSSSSSSSSS', 'SSSSSSSSSSSSSSSS', 'SSS.SSSSSSSS.SSS',
      '....SSSSSSSS....', '....SSSSSSSS....', '....SSSSSSSS....', '....SSSSSSSS....', '................'],
    menu: [                     // üç çizgi (10x7)
      'SSSSSSSSSS', '..........', '..........', 'SSSSSSSSSS', '..........', '..........', 'SSSSSSSSSS'],
    arsiv: [
      '................', '..SSSSSSSSSSSS..', '..SWWWWWWWWWWS..', '..SSSSSSSSSSSS..', '...SwwwwwwwwS...',
      '...SwwSSSSwwS...', '...SwwwwwwwwS...', '...SwwwwwwwwS...', '...SSSSSSSSSS...', '................'],
    istatistik: [
      '................', '.........SS.....', '.........SS.....', '.....SS..SS.....', '.....SS..SS..SS.',
      '.SS..SS..SS..SS.', '.SS..SS..SS..SS.', '.SS..SS..SS..SS.', '.SSSSSSSSSSSSSS.', '................'],
    gunluk: [                   // aşağı ok: bugünün kazısı (yere iner)
      '................', '.......SS.......', '.......SS.......', '.......SS.......', '....SS.SS.SS....',
      '.....SSSSSS.....', '......SSSS......', '.......SS.......', '..SSSSSSSSSSSS..', '................'],
    yardim: [
      '................', '.....SSSSS......', '....SS...SS.....', '.........SS.....', '.......SSS......',
      '......SS........', '......SS........', '................', '......SS........', '................'],
    ayar: [                     // 11x11 dişli çark: sekiz diş, ortada delik
      '....SSS....', '.S..SSS..S.', '.SSSSSSSSS.', '..SSSSSSS..', 'SSSS...SSSS', 'SSSS...SSSS',
      'SSSS...SSSS', '..SSSSSSS..', '.SSSSSSSSS.', '.S..SSS..S.', '....SSS....'] };

  // Renk tokenları önbellekte: getComputedStyle her çağrıda stili yeniden hesaplatabiliyor ve sahne karede yüzlerce renk
  // soruyor (yavaş Android telefonda donmanın ana sebeplerinden biriydi). Renk körü modu değişince temaDegisti() temizler.
  let renkler = new Map();
  function renk(token) {
    let v = renkler.get(token);
    if (v === undefined) { v = getComputedStyle(document.documentElement).getPropertyValue('--px-' + token).trim() || '#f0f'; renkler.set(token, v); }
    return v;
  }
  // Harita -> tuval (1 piksel = 1 birim). Tema değişince önbellek temizlenir.
  let onbellek = new Map();
  function tuval(harita, anahtar) {
    if (anahtar && onbellek.has(anahtar)) return onbellek.get(anahtar);
    const h = harita.length, w = Math.max(...harita.map(r => r.length));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'), renkler = {};
    for (let y = 0; y < h; y++) for (let i = 0; i < harita[y].length; i++) {
      const ch = harita[y][i]; if (ch === '.' || !PALET[ch]) continue;
      x.fillStyle = renkler[ch] || (renkler[ch] = renk(PALET[ch])); x.fillRect(i, y, 1, 1);
    }
    if (anahtar) onbellek.set(anahtar, c);
    return c;
  }
  /** EPX (Scale2x): her pikseli 2x2'ye böler, köşegen kenarları yumuşatır. El çizimi ince sürümü olmayan haritalar için. */
  function epx(m) {
    const h = m.length, w = Math.max(...m.map(r => r.length)), g = (x, y) => (x >= 0 && y >= 0 && x < w && y < h && m[y][x]) || '.';
    const o = Array.from({length: h * 2}, () => Array(w * 2).fill('.'));
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const P = g(x, y), A = g(x, y - 1), B = g(x + 1, y), C = g(x - 1, y), D = g(x, y + 1);
      o[2 * y][2 * x] = C === A && C !== D && A !== B ? A : P;
      o[2 * y][2 * x + 1] = A === B && A !== C && B !== D ? B : P;
      o[2 * y + 1][2 * x] = D === C && D !== B && C !== A ? C : P;
      o[2 * y + 1][2 * x + 1] = B === D && B !== A && D !== C ? D : P;
    }
    return o.map(r => r.join(''));
  }
  function ince(h) { let v = INCE.get(h); if (!v) { v = epx(h); INCE.set(h, v); } return v; }
  function tuvalInce(harita, anahtar) { return tuval(ince(harita), anahtar ? anahtar + '@i' : null); }
  /** Dünyaya çizim (bağlam R=2 ölçekli): haritanın ince sürümü yarım boyda, yani her harita pikseli bir dünya birimi
   *  kaplar ama ayrıntı ince pikseldedir. */
  function dunya(ctx, harita, x, y, anahtar) { const t = tuvalInce(harita, anahtar); ctx.drawImage(t, Math.round(x), Math.round(y), t.width / 2, t.height / 2); }
  function ciz(ctx, harita, x, y, anahtar) { ctx.drawImage(tuval(harita, anahtar), Math.round(x), Math.round(y)); }
  function bindir(ctx, parca, ox, oy, anahtar) { ciz(ctx, parca[2], ox + parca[0], oy + parca[1], anahtar); }

  /** Sayıyı 3x5 rakamlarla çizer; dönen değer kapladığı genişliktir. */
  function yaz(ctx, metin, x, y, token = 'beyaz') {
    ctx.fillStyle = renk(token);
    let kx = x;
    for (const ch of String(metin)) {
      const r = RAKAM[ch];
      if (!r) { kx += 2; continue; }
      r.forEach((satir, j) => [...satir].forEach((p, i) => p !== '.' && ctx.fillRect(kx + i, y + j, 1, 1)));
      kx += r[0].length + 1;
    }
    return kx - x - 1;
  }

  // ── Gerçekçi cevherler (32x32, yordamsal): yükseklik alanından normal, sol üstten ışık, tonlara nicemleme,
  //    koyu dış çizgi ve parlama. Renkler yine palet tokenlarından gelir. ──
  const IS = (() => { const l = [-0.55, -0.65, 0.52], n = Math.hypot(...l); return l.map(v => v / n); })();
  const h32 = (x, y, t) => { let h = Math.imul(x * 374761393 + y * 668265263 + t * 2246822519, 1274126177); h ^= h >>> 13; h = Math.imul(h, 1103515245); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
  const gurultu = (x, y, o, t) => {
    const xa = x / o, ya = y / o, xi = Math.floor(xa), yi = Math.floor(ya), xf = xa - xi, yf = ya - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = h32(xi, yi, t), b = h32(xi + 1, yi, t), c = h32(xi, yi + 1, t), d = h32(xi + 1, yi + 1, t);
    return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
  };
  /** Topak: gürültüyle bozulmuş elips; yükseklik (0..1) ya da dışarıdaysa -1. */
  /** s: ölçek (N / 32). Her piksel, 32'lik ızgaradaki karşılığının merkezinden örneklenir; s = 1 iken eski çizimin aynısı. */
  function topak(N, cx, cy, rx, ry, tohum, pürüz, tumsek = 3, koseli = .22, s = 1) {
    const H = Array.from({length: N}, () => new Float32Array(N).fill(-1));
    for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
      const x = (px + .5) / s - .5, y = (py + .5) / s - .5;
      const aci = Math.atan2(y - cy, x - cx), sinir = 1 + koseli * (gurultu(Math.cos(aci) * 6 + 9, Math.sin(aci) * 6 + 9, 3, tohum) - .5);
      const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
      if (d < sinir) H[py][px] = Math.sqrt(1 - d / sinir) + pürüz * (gurultu(x, y, tumsek, tohum + 7) - .5) + pürüz * .5 * (gurultu(x, y, tumsek / 2, tohum + 9) - .5);
    }
    return H;
  }
  function isik(H, x, y, s = 1) {
    const N = H.length, h = (i, j) => (i < 0 || j < 0 || i >= N || j >= N || H[j][i] < 0) ? 0 : H[j][i], k = 1.6 * s;   // eğim 32'lik birim başına
    const nx = (h(x - 1, y) - h(x + 1, y)) * k, ny = (h(x, y - 1) - h(x, y + 1)) * k, n = Math.hypot(nx, ny, 1);
    return Math.max(0, (nx * IS[0] + ny * IS[1] + IS[2]) / n);
  }
  /** Cevheri N x N ızgarada doğrudan çizer (küçültme yok). Biçim 32'lik ızgarada tanımlıdır; s = N / 32 ile her piksel
   *  32'lik karşılığının merkezinden örneklenir, böylece ışık, ton geçişi, kristal yüzleri ve dış çizgi her boyda o
   *  boyun kendi pikselinde keskin çıkar. N = 32 iken çizim eskisiyle birebir aynıdır. */
  function cizN(tur, N = 32, cizgisiz = false) {
    const s = N / 32, c = document.createElement('canvas'); c.width = c.height = N;
    const x = c.getContext('2d'), R = {}, r = t => R[t] || (R[t] = renk(t));
    const p = (i, j, t) => { x.fillStyle = r(t); x.fillRect(i, j, 1, 1); };
    const doluMu = new Uint8Array(N * N), koy = (i, j, t) => { if (i < 0 || j < 0 || i >= N || j >= N) return; doluMu[j * N + i] = 1; p(i, j, t); };
    const U = i => (i + .5) / s - .5;                                        // piksel -> 32'lik koordinat
    const P = v => Math.min(N - 1, Math.floor((v + .5) * s));               // 32'lik koordinat -> piksel
    const nokta = (liste, t, dolmali = true) => { for (const [i, j] of liste) { const a = P(i), b = P(j); if (!dolmali || doluMu[b * N + a]) p(a, b, t); } };
    const tpk = (cx, cy, rx, ry, tohum, pz, tm, ks) => topak(N, cx, cy, rx, ry, tohum, pz, tm, ks, s);
    const rampa = (H, ton, ek, isikPay = .8, yukPay = .35) => {
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        if (H[j][i] < 0) continue;
        let v = isik(H, i, j, s) * isikPay + H[j][i] * yukPay + (ek ? ek(U(i), U(j)) : 0);
        v += ((i + j * 3) % 4) * .02;                                       // hafif düzenli tarama
        koy(i, j, ton[Math.max(0, Math.min(ton.length - 1, Math.floor(v * ton.length * .92)))]);
      }
    };
    if (tur === 'toprak') {
      const H = tpk(16, 19, 12.5, 9.5, 3, .35);
      rampa(H, ['toprak-1', 'toprak-1', 'toprak-2', 'toprak-2', 'toprak-3']);
      for (const [i0, j0, k0] of [[10, 18, 2], [19, 21, 3], [14, 24, 2], [22, 16, 2], [8, 22, 1]]) {   // çakıllar
        const i = P(i0), j = P(j0), k = Math.max(1, Math.round(k0 * s));
        for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) if (doluMu[(j + b) * N + i + a]) p(i + a, j + b, a + b === 0 ? 'kaya-3' : 'kaya-2');
        if (j + k < N && doluMu[(j + k) * N + i]) p(i, j + k, 'toprak-1');
      }
      nokta([[13, 13], [21, 15], [9, 17]], 'toprak-3');
      // filiz
      for (const [i, j, t] of [[16, 10, 'cim'], [16, 9, 'cim'], [16, 8, 'cim'], [15, 7, 'zumrut'], [14, 6, 'zumrut'], [13, 6, 'cim'], [17, 7, 'cim'], [18, 6, 'zumrut'], [19, 6, 'cim'], [17, 8, 'cim']]) koy(P(i), P(j), t);
    } else if (tur === 'komur') {
      // yüzeyli antrasit: köşeli siluet, çok sayıda kırık yüzey; yüzey normali kürenin normaline yakın + rastgele sapma
      const H = tpk(16, 17, 12.5, 11, 11, .05, 3, .5);
      const tohumlar = Array.from({length: 26}, (_, k) => ({x: 4 + h32(k, 1, 4) * 24, y: 5 + h32(k, 2, 4) * 24, sx: h32(k, 3, 4) * 2 - 1, sy: h32(k, 4, 4) * 2 - 1}));
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        if (H[j][i] < 0) continue;
        const X = U(i), Y = U(j);
        let en = 1e9, ik = 1e9, t0 = null;
        for (const t of tohumlar) { const d = (X - t.x) ** 2 + (Y - t.y) ** 2; if (d < en) { ik = en; en = d; t0 = t; } else if (d < ik) ik = d; }
        const kx = (t0.x - 16) / 13, ky = (t0.y - 17) / 12, nx = kx * 1.1 + t0.sx * .85, ny = ky * 1.1 + t0.sy * .85, n = Math.hypot(nx, ny, 1);
        const v = (nx * IS[0] + ny * IS[1] + IS[2]) / n;
        const kenar = Math.sqrt(ik) - Math.sqrt(en) < .9 / s;               // kırık çizgisi her boyda bir piksel
        koy(i, j, kenar ? (v > .7 ? 'komur-3' : 'siyah') : v > .88 ? 'komur-3' : v > .7 ? 'komur-2' : v > .45 ? 'komur-1' : 'siyah');
      }
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (doluMu[j * N + i] && h32(i, j, 77) < .035 && (U(i) + U(j)) < 30) p(i, j, 'beyaz');   // cam gibi parlama
    } else if (tur === 'demir') {
      const H = tpk(16, 17, 13, 11, 17, .4);
      rampa(H, ['kaya-1', 'kaya-2', 'kaya-2', 'kaya-3', 'kaya-3']);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {                 // hematit damarları
        if (H[j][i] < 0) continue;
        const X = U(i), Y = U(j), g = gurultu(X, Y, 4, 23) * .7 + gurultu(X, Y, 2, 29) * .3;
        if (g > .56) { const v = isik(H, i, j, s) + (g - .56); p(i, j, v > .95 ? 'demir-3' : v > .6 ? 'demir-2' : 'demir-1'); }
      }
      nokta([[11, 10], [12, 10], [20, 13], [15, 19], [9, 16]], 'beyaz');   // metalik pırıltı
    } else if (tur === 'gumus') {
      // gri kaya içinde doğal gümüş: parlak, kıvrımlı teller ve küçük külçeler
      const H = tpk(16, 17, 13, 11, 71, .4);
      rampa(H, ['kaya-1', 'kaya-1', 'kaya-2', 'kaya-2', 'kaya-3']);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        if (H[j][i] < 0) continue;
        const g = gurultu(U(i) * 1.4, U(j) * .7, 3, 83);
        if (g > .62) { const v = isik(H, i, j, s) + (g - .62) * 2; p(i, j, v > 1 ? 'beyaz' : v > .75 ? 'gumus-3' : v > .45 ? 'gumus-2' : 'gumus-1'); }
      }
      nokta([[11, 10], [12, 10], [19, 13], [14, 19], [22, 18]], 'beyaz');
    } else if (tur === 'zumrut') {
      // zümrüt: gri şist kayaç üstünde altıgen, düz tepeli yeşil beril prizmaları; ışık sol üstten
      const Hk = tpk(16, 27, 12, 4, 91, .3);
      rampa(Hk, ['kaya-1', 'kaya-1', 'kaya-2', 'kaya-2', 'kaya-3']);
      const tri = (a, b, d, t) => {                                           // köşeler 32'lik ızgarada; test piksel merkezinde
        const [x0, y0] = a, [x1, y1] = b, [x2, y2] = d, A = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0), e = .02 / s;
        for (let j = Math.floor(Math.min(y0, y1, y2) * s); j <= Math.ceil(Math.max(y0, y1, y2) * s); j++) for (let i = Math.floor(Math.min(x0, x1, x2) * s); i <= Math.ceil(Math.max(x0, x1, x2) * s); i++) {
          const px = (i + .5) / s, py = (j + .5) / s, w0 = ((x1 - px) * (y2 - py) - (x2 - px) * (y1 - py)) / A, w1 = ((x2 - px) * (y0 - py) - (x0 - px) * (y2 - py)) / A;
          if (w0 >= -e && w1 >= -e && 1 - w0 - w1 >= -e) koy(i, j, t);
        }
      };
      const kristal = (cx, alt, ust, gen, egim, tonlar) => {   // altı köşeli prizma: sol yüz, ön yüz, sağ yüz ve sivri tepe
        const L = [cx - gen + egim, ust + 4], M = [cx + egim, ust + 5], R = [cx + gen + egim, ust + 4], T = [cx + egim + 1, ust];
        const Lb = [cx - gen, alt - 1], Mb = [cx, alt], Rb = [cx + gen, alt - 1];
        tri(L, M, Lb, tonlar[0]); tri(M, Mb, Lb, tonlar[0]); tri(M, R, Mb, tonlar[1]); tri(R, Rb, Mb, tonlar[1]);
        tri(L, T, M, tonlar[2]); tri(T, R, M, tonlar[3]);
      };
      // tonlar: [sol yüz, ön yüz, tepe sol, tepe sağ]; zumrut-1 koyu -> zumrut-4 parlama
      kristal(11, 26, 9, 3.2, -1, ['zumrut-2', 'zumrut-1', 'zumrut-3', 'zumrut-2']);
      kristal(20, 27, 6, 3.6, 1, ['zumrut-3', 'zumrut-2', 'zumrut-4', 'zumrut-3']);
      kristal(15.5, 28, 13, 2.6, 0, ['zumrut-3', 'zumrut-1', 'zumrut-4', 'zumrut-2']);
      nokta([[19, 9], [20, 10], [10, 13]], 'beyaz');
      if (s === 1) nokta([[25, 5], [26, 4], [24, 4], [25, 3], [25, 4]], 'beyaz', false);   // pırıltı (artı)
      else { const a = P(25), b = P(4); for (const [i, j] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) if (a + i < N && b + j >= 0) p(a + i, b + j, 'beyaz'); }
    } else if (tur === 'altin') {
      const H = tpk(16, 18, 12.5, 9.5, 41, .55, 6, .35);
      rampa(H, ['demir-1', 'altin-1', 'altin-1', 'altin-2', 'altin-2', 'altin-3', 'fener'], null, 1.05, .2);
      nokta([[10, 12], [11, 12], [10, 13], [17, 14], [22, 17], [13, 20]], 'beyaz');
      nokta([[24, 22], [25, 21], [7, 21], [8, 22]], 'kum');   // kuvars kırıntısı
    } else if (tur === 'elmas') {
      // ham elmas: koyu kimberlit kaya içinde kesilmemiş, sekizyüzlü kristaller (emojiye benzeyen pırlanta kesimi değil)
      const H = tpk(16, 17, 13, 11, 61, .45);
      rampa(H, ['kaya-1', 'kaya-1', 'kaya-2', 'kaya-2', 'kaya-3']);
      const kristal = (cx, cy, a, b) => {
        for (let j = Math.floor((cy - b) * s) - 1; j <= Math.ceil((cy + b) * s) + 1; j++) for (let i = Math.floor((cx - a) * s) - 1; i <= Math.ceil((cx + a) * s) + 1; i++) {
          if (i < 0 || j < 0 || i >= N || j >= N) continue;
          const dx = ((i + .5) / s - cx) / a, dy = ((j + .5) / s - cy) / b, d = Math.abs(dx) + Math.abs(dy);
          if (d > 1) continue;
          const t = d > 1 - .2 / s ? 'elmas-1' : dy < 0 ? (dx < 0 ? 'beyaz' : 'elmas-3') : (dx < 0 ? 'elmas-2' : 'elmas-1');
          if (doluMu[j * N + i]) p(i, j, t);
        }
      };
      kristal(15, 15, 6.5, 7.5); kristal(23, 21, 3.5, 4); kristal(9, 21, 2.5, 3);
      nokta([[12, 11], [13, 10], [22, 19]], 'beyaz');
    } else {   // zibilyon: içi kor gibi yanan efsanevi kristal küre
      const H = tpk(16, 16, 12, 12, 53, .25);
      rampa(H, ['magma-1', 'magma-2', 'magma-2', 'magma-3', 'fener'], (i, j) => .35 * Math.max(0, 1 - Math.hypot(i - 15, j - 15) / 9));
      nokta([[11, 10], [12, 10], [11, 11], [20, 21]], 'beyaz');
    }
    if (cizgisiz) return c;
    // koyu dış çizgi
    const cizgi = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      if (doluMu[j * N + i]) continue;
      if ((i > 0 && doluMu[j * N + i - 1]) || (i < N - 1 && doluMu[j * N + i + 1]) || (j > 0 && doluMu[(j - 1) * N + i]) || (j < N - 1 && doluMu[(j + 1) * N + i])) cizgi.push([i, j]);
    }
    x.fillStyle = r('siyah'); for (const [i, j] of cizgi) x.fillRect(i, j, 1, 1);
    return c;
  }
  /** Cevher görseli, istenen boyda (32 asıl boy). Küçültülmüş kopya değildir: her boy kendi ızgarasında yeniden çizilir
   *  (cizN), dış çizgi de o boyun pikselindedir. Tema değişince önbellek temizlenir. */
  function cevher(tur, boy = 32) {
    const k = 'cvh-' + tur + '-' + boy;
    if (!onbellek.has(k)) onbellek.set(k, cizN(tur, boy));
    return onbellek.get(k);
  }

  // ── Arayüz piksel ikonları (SVG): emoji yerine. Yıldız geometriden üretilir: dış çizgi koyu altın,
  //    sol üst parlak, sağ alt gölgeli. ──
  const YILDIZ = (() => {
    const N = 11, cx = 5.5, cy = 5.9, dis = 5.6, ic = 2.3, nokta = [];
    for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? ic : dis; nokta.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
    const icinde = (x, y) => { let ic2 = false; for (let i = 0, j = 9; i < 10; j = i++) { const [xi, yi] = nokta[i], [xj, yj] = nokta[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) ic2 = !ic2; } return ic2; };
    const g = Array.from({length: N}, (_, y) => Array.from({length: N}, (_, x) => icinde(x + .5, y + .5)));
    return g.map((r, y) => r.map((v, x) => {
      if (!v) return '.';
      const kenar = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => !(g[y + b] && g[y + b][x + a]));
      if (kenar) return 'm';
      const d = (x - cx) + (y - cy);
      return d < -2.5 ? 'z' : d < .5 ? 'o' : 'n';
    }).join(''));
  })();
  const CARPI = ['l.....l', '.l...l.', '..l.l..', '...l...', '..l.l..', '.l...l.', 'l.....l'];   // boş kazı işareti
  /** Piksel haritasını SVG'ye çevirir; renkler CSS tokenlarından gelir, temayla kendiliğinden değişir. */
  function svg(harita, olcek = 2, sinif = '') {
    const NS = 'http://www.w3.org/2000/svg', h = harita.length, w = Math.max(...harita.map(r => r.length));
    const e = document.createElementNS(NS, 'svg');
    e.setAttribute('viewBox', `0 0 ${w} ${h}`); e.setAttribute('width', w * olcek); e.setAttribute('height', h * olcek);
    e.setAttribute('shape-rendering', 'crispEdges'); e.setAttribute('aria-hidden', 'true'); e.setAttribute('class', ('piksel-svg ' + sinif).trim());
    harita.forEach((satir, y) => {
      for (let x = 0; x < satir.length;) {
        const ch = satir[x]; if (ch === '.' || !PALET[ch]) { x++; continue; }
        let son = x; while (son < satir.length && satir[son] === ch) son++;
        const r = document.createElementNS(NS, 'rect');
        r.setAttribute('x', x); r.setAttribute('y', y); r.setAttribute('width', son - x); r.setAttribute('height', 1);
        r.style.fill = `var(--px-${PALET[ch]})`; e.append(r); x = son;
      }
    });
    return e;
  }
  /** Kazım'ı ince ızgarada çizer (ox, oy ince piksel; 32x48). Bindirmeler eski koordinatların iki katında, EPX ile. */
  INCE.set(GOVDE, GOVDE_INCE);
  function kazimInce(ctx, ox, oy, durum, kare) {
    let dy = 0;
    if (durum === 'bekle' && kare % 2) dy = 1;          // nefes: bir ince piksel
    if (durum === 'sevinc' && kare % 2) dy = -2;        // zıplama
    const g = tuval(GOVDE_INCE, 'govde-i'), BS = BACAK_SATIR * 2;
    ctx.drawImage(g, 0, 0, 32, BS, ox, oy + dy, 32, BS);
    ctx.drawImage(g, 0, BS, 32, 48 - BS, ox, oy + BS + (durum === 'sevinc' ? dy : 0), 32, 48 - BS);
    const b = (p, k, ek = 0) => ctx.drawImage(tuvalInce(p[2], k), ox + p[0] * 2, oy + p[1] * 2 + ek);
    if (durum === 'bekle') { b(KAZMA_OMUZ, 'kazma-omuz', dy); b(ELLER_ASAGI, 'eller', dy); }
    else if (durum === 'kaz') b(KAZI[kare % 4], 'kazi-' + (kare % 4));
    else if (durum === 'sevinc') b(SEVINC, 'sevinc', dy);
    else if (durum === 'silk') b(OMUZ_SILK, 'silk');
  }
  /** Kazım'ı çizer. durum: bekle|kaz|sevinc|silk, kare: sayaç. */
  function kazim(ctx, ox, oy, durum, kare) {
    let dy = 0;
    if (durum === 'bekle' && kare % 2) dy = 1;          // nefes
    if (durum === 'sevinc' && kare % 2) dy = -1;        // zıplama
    const g = tuval(GOVDE, 'govde');
    ctx.drawImage(g, 0, 0, 16, BACAK_SATIR, ox, oy + dy, 16, BACAK_SATIR);
    ctx.drawImage(g, 0, BACAK_SATIR, 16, 24 - BACAK_SATIR, ox, oy + BACAK_SATIR + (durum === 'sevinc' ? dy : 0), 16, 24 - BACAK_SATIR);
    if (durum === 'bekle') { bindir(ctx, KAZMA_OMUZ, ox, oy + dy, 'kazma-omuz'); bindir(ctx, ELLER_ASAGI, ox, oy + dy, 'eller'); }
    else if (durum === 'kaz') { const k = KAZI[kare % 4]; bindir(ctx, k, ox, oy, 'kazi-' + (kare % 4)); }
    else if (durum === 'sevinc') bindir(ctx, SEVINC, ox, oy + dy, 'sevinc');
    else if (durum === 'silk') bindir(ctx, OMUZ_SILK, ox, oy, 'silk');
  }

  root.ZibilyonSprite = Object.freeze({
    PALET, CEVHER, DINAMIT, KIVILCIM, KAFES, KAFES_ON, IKONLAR, GOVDE, KAZI, RAKAM,
    MERDIVEN, SARKIT, KRISTAL, VAGON, EL_ARABASI, CIM_TUTAM, KULUBE, KULUBE_GUNDUZ, MAKARA, YIGIN, FENER, FOSIL, KEMIK, KULCE, ISCI, isciKare, AMETIST, CICEK,
    renk, tuval, ciz, kazim, yaz, cevher, svg, epx, ince, tuvalInce, dunya, kazimInce, GOVDE_INCE, KAFES_INCE, KAFES_ON_INCE,
    /** El çizimi ince sürüm kaydı (harita -> 2x harita). */
    inceKaydet(h, v) { INCE.set(h, v); }, YILDIZ, CARPI, KILIT, KIRIK_KAZMA,
    temaDegisti() { onbellek = new Map(); renkler = new Map(); },
    /** Statik ikon: harita -> data URL (ölçekli, bulanıklık yok). */
    png(harita, olcek = 4) {
      const t = tuval(harita), c = document.createElement('canvas');
      c.width = t.width * olcek; c.height = t.height * olcek;
      const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(t, 0, 0, c.width, c.height);
      return c.toDataURL('image/png');
    }
  });
})(window);
