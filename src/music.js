// 建物ごとの曲（すべて自作）。音符は「音名:拍数」。拍数を省くと直前と同じ、「-」は休み、「+」は重ね、「|」は小節の区切り。
// parts: { 音色, 音量, 左右, 譜面, 移調 }、form: 同時に鳴らすパートの組を順に並べたもの。最後まで行くと頭へ戻る。
// 和音を小節ごとに分散して弾く。pat は和音の何番目の音を鳴らすか
export const arp = (chords, pat, d) => chords.split('|').map(c => { const n = c.trim().split(/\s+/); return pat.split(' ').map(q => q.split('+').map(i => n[i]).join('+') + ':' + d).join(' '); }).join(' | ');
const P = (inst, gain, pan, notes, shift = 0) => ({ inst, gain, pan, notes, shift });
const OOM = '0 1+2+3 1+2+3', C = { Dm: 'd3 a3 d4 f4', F: 'f3 c4 f4 a4', Am: 'a2 e3 a3 c4', C: 'c3 g3 c4 e4', G: 'g2 d3 g3 b3', D: 'd3 a3 d4 f#4', Bb: 'bb2 f3 bb3 d4', E: 'e3 g#3 b3 d4', Em: 'e3 b3 e4 g4' };
const ch = s => s.split(' ').map(k => C[k]).join(' | ');

export const MUSIC = {
  tower: { title: '石積みの踊り', style: 'リュートと縦笛、中世風の三拍子', bpm: 126, bar: 3, room: .3, vol: .7, parts: {
    lute: P('lute', .5, -.25, arp(ch('Dm F Dm Am C C Dm Dm Dm F Dm Am C Am Dm Dm'), '0 2 3 2 1 2', .5)),
    pipe: P('flute', .34, .2, 'd5:2 e5:1 | f5:2 e5:1 | d5:1 c5 d5 | a4:3 | c5:2 d5:1 | e5:1 d5 c5 | d5:3 | d5:2 -:1 | f5:2 g5:1 | a5:2 g5:1 | f5:1 e5 d5 | e5:3 | c5:2 d5:1 | e5:1 d5 c5 | d5:3 | d5:2 -:1'),
    low: P('lute', .4, .3, 'd4:2 f4:1 | a4:2 c5:1 | a4:3 | e4:3 | g4:2 e4:1 | g4:3 | f4:2 e4:1 | d4:3 | a4:2 f4:1 | c5:2 a4:1 | a4:2 f4:1 | c5:3 | e4:2 g4:1 | c5:2 a4:1 | f4:2 e4:1 | d4:3'),
    tabor: P('drum', .4, 0, 'd2:1 a2:.5 a2 a2:1 | d2:1.5 a2:.5 a2:1') }, form: ['lute', 'lute pipe', 'lute low tabor', 'lute pipe low tabor'] },
  house: { title: '棟上げのワルツ', style: 'ギターとフィドル、民謡風のワルツ', bpm: 112, bar: 3, room: .2, vol: .68, parts: {
    guitar: P('lute', .42, -.2, arp(ch('G G C G Am Am D G G G C C G D G G'), OOM, 1)),
    fiddle: P('fiddle', .26, .2, 'b4:1 c5 d5 | g5:2 d5:1 | e5:1 d5 c5 | b4:3 | a4:1 b4 c5 | e5:2 d5:1 | c5:1 b4 a4 | b4:2 d5:1 | b4:1 c5 d5 | g5:2 d5:1 | e5:1 f#5 g5 | e5:3 | d5:1 c5 b4 | c5:1 b4 a4 | g4:3 | g4:2 -:1'),
    harm: P('fiddle', .15, -.35, 'g4:3 | b4:3 | g4:3 | g4:3 | e4:3 | c5:2 a4:1 | f#4:3 | g4:3 | g4:3 | b4:3 | g4:3 | c5:3 | b4:3 | f#4:3 | b4:3 | b4:2 -:1'),
    pick: P('harp', .35, .3, arp('g4 b4 d5 g5 | g4 b4 d5 g5 | g4 c5 e5 g5 | g4 b4 d5 g5 | a4 c5 e5 a5 | a4 c5 e5 a5 | f#4 a4 c5 d5 | g4 b4 d5 g5', '0 1 2 3 2 1', .5)) }, form: ['guitar pick', 'guitar fiddle', 'guitar pick harm', 'guitar fiddle harm pick'] },
  mill: { title: '水車のまわる音', style: 'ハープと横笛、流れる八分の六拍子', bpm: 160, bar: 6, room: .35, vol: .74, parts: {
    harp: P('harp', .45, -.15, arp(ch('F Dm F C Bb F C F'), '0 1 2 3 2 1', 1)),
    harp2: P('harp', .45, -.15, arp(ch('F C Bb F Bb F C F'), '0 1 2 3 2 1', 1)),
    a: P('flute', .32, .2, 'c5:3 a4 | f5:3 e5:2 d5:1 | c5:3 bb4:2 a4:1 | g4:6 | bb4:3 d5 | c5:3 a4 | g4:2 a4:1 bb4:2 g4:1 | f4:6'),
    b: P('flute', .32, .2, 'a5:3 g5:2 f5:1 | e5:3 c5 | d5:2 e5:1 f5:2 d5:1 | c5:6 | d5:3 bb4 | c5:3 f5 | e5:2 d5:1 g4:2 e5:1 | f5:6'),
    wheel: P('wood', .16, .4, 'c4:3 g4:3') }, form: ['harp wheel', 'harp a wheel', 'harp2 b wheel', 'harp a', 'harp2 wheel'] },
  cathedral: { title: '石の聖歌', style: 'オルガンと合唱、聖歌風の平行五度', bpm: 58, bar: 4, room: .75, vol: .46, parts: {
    chant: P('choir', .3, -.15, 'd4:2 f4:1 e4 | d4:2 c4 | d4:1 f4 g4 a4 | a4:4 | a4:1 c5 a4 g4 | f4:2 g4 | f4:1 e4 d4 c4 | d4:4'),
    quint: P('choir', .2, .25, 'd4:2 f4:1 e4 | d4:2 c4 | d4:1 f4 g4 a4 | a4:4 | a4:1 c5 a4 g4 | f4:2 g4 | f4:1 e4 d4 c4 | d4:4', 7),
    organ: P('organ', .16, 0, 'd2+d3+a3:4 | d2+d3+a3:2 c2+c3+g3 | d2+d3+a3:4 | a2+e3+a3:4 | f2+c3+a3:4 | f2+c3+a3:2 g2+d3+b3 | f2+c3+a3:2 c2+c3+g3 | d2+d3+a3:4'),
    organ2: P('organ', .15, 0, 'd2+d3+a3:4 | a2+e3+c4:4 | c2+g3+e4:4 | f2+c3+a3:4 | d2+d3+a3+f4:4 | f2+c3+a3:2 g2+d3+b3 | a2+e3+a3:4 | d2+d3+a3+f#4:4'),
    high: P('organ', .13, .1, 'a4:2 d5 | c5:1 b4 a4:2 | g4:2 c5 | a4:4 | f5:2 e5:1 d5 | c5:2 d5 | e5:2 c5 | d5:4'),
    bell: P('bell', .14, .3, 'd4:16') }, form: ['organ bell', 'chant', 'chant quint organ', 'organ2 high', 'chant quint organ bell'] },
  pyramid: { title: 'ナイルの石曳き', style: '葦笛と撥弦、砂漠を思わせる旋法', bpm: 76, bar: 4, room: .4, vol: .7, parts: {
    drone: P('pad', .16, 0, 'd2+a2:8'),
    harp: P('lute', .42, -.25, 'd3:.5 a3 d4 eb4 d4 a3 f#3 a3 | d3 g3 bb3 d4 c4 bb3 g3 a3'),
    ney: P('ney', .34, .2, 'd5:3 eb5:.5 d5 | c5:1 bb4 a4:2 | bb4:1 a4 g4 f#4 | a4:4 | g4:1 a4 bb4 c5 | d5:2 c5:1 bb4 | a4:1 g4 f#4 eb4 | d4:4'),
    ney2: P('ney', .34, .2, 'a4:1 bb4:.5 a4 g4:2 | f#4:1 g4 a4:2 | c5:1 bb4 a4 g4 | a4:3 -:1 | d5:2 eb5:1 d5 | c5:.5 d5 c5 bb4 a4:2 | g4:1 f#4 eb4 f#4 | d4:4'),
    frame: P('drum', .45, 0, 'd2:1 a2:.5 a2 d2:1 a2:1 | d2:.5 d2 a2:1 d2:1 a2:.5 a2') }, form: ['drone harp', 'drone harp ney', 'drone harp frame', 'drone harp ney2 frame', 'drone ney', 'drone harp ney frame'] },
  colosseum: { title: '円形闘技場の行進', style: '角笛と太鼓の行進', bpm: 92, bar: 4, room: .45, vol: .7, parts: {
    horn: P('brass', .26, .1, 'd4:1.5 d4:.5 a4:2 | g4:1 f4 e4:2 | f4:1.5 g4:.5 a4:2 | d4:4 | c5:1.5 bb4:.5 a4:2 | g4:1 a4 f4:2 | e4:1 f4 g4 e4 | d4:4'),
    low: P('brass', .15, -.25, 'd3+a3:4 | c3+g3:4 | f3+c4:4 | d3+a3:4 | f3+c4:4 | bb2+f3:4 | c3+g3:2 a2+e3 | d3+a3:4'),
    lyre: P('harp', .45, .3, arp(ch('Dm C F Dm F Bb Am Dm'), '0 2 3 2 1 2 3 2', .5)),
    drum: P('drum', .55, 0, 'd2:1 d2:.5 d2 a2:1 d2:1 | d2:1 d2:.5 d2 a2:.5 a2 d2:1') }, form: ['drum', 'drum lyre', 'drum horn low', 'lyre low', 'drum horn low lyre'] },
  castle: { title: '石垣の月', style: '箏と尺八、都節の音階', bpm: 64, bar: 4, room: .4, vol: .87, parts: {
    koto: P('koto', .5, -.2, 'd4:1 a4:.5 bb4 a4:1 g4 | eb4:1 d4 a3:2 | bb3:1 d4 eb4:.5 g4 eb4:1 | d4:4 | a4:1 bb4 d5:2 | eb5:.5 d5 bb4:1 a4:2 | g4:1 a4:.5 g4 eb4:1 d4 | d4:4'),
    bass: P('koto', .4, -.3, 'd3:2 a3 | d3 a2 | g2 g3 | d3 a3 | d3 d3 | d3 a2 | g2 a2 | d3:4'),
    shaku: P('ney', .32, .25, 'a4:4 | bb4:2 a4 | g4:3 eb4:1 | d4:4 | d5:4 | bb4:2 a4 | g4:2 eb4 | d4:3 -:1'),
    taiko: P('drum', .55, .1, 'd2:3 d2:.5 d2 | -:4 | d2:3 a2:1 | -:4') }, form: ['koto', 'koto bass taiko', 'bass shaku', 'koto bass shaku taiko'] },
  pagoda: { title: '相輪の風', style: '笙の和音と笛、寺の鐘', bpm: 50, bar: 4, room: .6, vol: .92, parts: {
    sho: P('sho', .07, 0, 'a4+b4+d5+e5:8 | g4+a4+d5+e5:8 | a4+b4+e5+a5:8 | a4+d5+e5+a5:8'),
    fue: P('flute', .3, .2, 'd5:3 e5:1 | g5:2 e5:1 d5 | b4:4 | a4:3 -:1 | b4:2 d5:1 e5 | d5:2 b4:1 a4 | a4:2 e4 | d4:4'),
    koto: P('koto', .45, -.25, 'd3:2 a3:1 d4 | g3:2 b3:1 d4 | e3:2 b3 | a2:2 e3:1 a3 | g3:2 d4 | d3:2 a3 | a2:2 e3 | d3:4'),
    wood: P('wood', .14, .35, 'a4:4 | -:3 a4:.5 a4'),
    bell: P('bell', .24, -.1, 'd3:16') }, form: ['bell sho', 'sho fue bell', 'koto bell wood', 'sho koto fue bell'] },
  parthenon: { title: '柱廊の七拍子', style: '竪琴と二枚リードの笛、七拍子', bpm: 208, bar: 7, room: .3, vol: .7, parts: {
    lyre: P('harp', .45, -.2, arp('a3 c4 e4 a4 | g3 b3 d4 g4 | e3 g3 b3 e4 | a3 c4 e4 a4 | e3 g3 b3 e4 | a3 c4 e4 a4 | g3 b3 d4 f4 | e3 g3 b3 e4', '0 2 3 1 3 2 3', 1)),
    aulos: P('reed', .2, .2, 'e5:3 d5:2 c5 | b4:3 c5:2 d5 | b4:3 a4:2 g4 | a4:7 | g4:3 a4:2 b4 | c5:3 b4:2 a4 | g4:3 f4:2 g4 | e4:5 -:2'),
    low: P('lute', .38, .3, 'e4:3 a4:2 e4 | d4:3 g4:2 d4 | e4:3 b3:2 e4 | c4:3 e4:2 a4 | e4:3 b3:2 g4 | e4:3 a4:2 c4 | d4:3 b3:2 d4 | e4:3 b3:2 e4'),
    frame: P('drum', .4, 0, 'd2:3 a2:2 a2:2 | d2:3 a2:2 a2:1 a2') }, form: ['lyre', 'lyre aulos', 'lyre low frame', 'lyre aulos frame', 'lyre aulos low frame'] },
  aqueduct: { title: '谷を渡る水', style: 'パンの笛と竪琴、ゆったりした八分の六拍子', bpm: 144, bar: 6, room: .4, vol: .69, parts: {
    lyre: P('harp', .45, -.2, arp(ch('G G F G C G Dm G'), '0 2 3 1 3 2', 1)),
    pan: P('ney', .32, .2, 'd5:3 b4:2 c5:1 | d5:3 g5 | f5:2 e5:1 d5:2 c5:1 | d5:6 | e5:3 c5 | d5:2 c5:1 b4:3 | a4:2 b4:1 c5:2 a4:1 | g4:6'),
    pan2: P('ney', .3, .2, 'g4:3 a4:2 b4:1 | d5:6 | c5:3 a4 | b4:6 | c5:2 d5:1 e5:3 | d5:3 g5 | f5:2 e5:1 d5:2 a4:1 | g4:6'),
    pad: P('pad', .14, 0, 'g2+d3:12 | f2+c3:6 | g2+d3:6 | c3+g3:6 | g2+d3:6 | d2+a2:6 | g2+d3:6'),
    drum: P('drum', .3, 0, 'd2:3 a2:2 a2:1') }, form: ['lyre', 'lyre pan', 'lyre pad drum', 'lyre pan2 pad drum', 'lyre pan pad'] },
  eiffel: { title: '鉄のミュゼット', style: 'アコーディオンとピアノ、パリ風のワルツ', bpm: 160, bar: 3, room: .25, vol: .76, parts: {
    piano: P('piano', .34, -.2, arp(ch('Am Am E E E E Am Am'), OOM, 1)),
    piano2: P('piano', .34, -.2, arp(ch('Dm Dm G C Dm Am E Am'), OOM, 1)),
    a: P('accordion', .2, .15, 'e5:2 d#5:1 | e5:1 c5 a4 | b4:2 a#4:1 | b4:1 g#4 e4 | d5:2 c#5:1 | d5:1 b4 g#4 | c5:1 b4 g#4 | a4:3'),
    b: P('accordion', .2, .15, 'a5:2 g5:1 | f5:1 e5 d5 | g5:2 f5:1 | e5:1 d5 c5 | f5:1 e5 d5 | c5:1 b4 a4 | b4:1 c5 g#4 | a4:3'),
    hold: P('accordion', .11, -.3, 'c4+e4:6 | d4+g#4:12 | c4+e4:6') }, form: ['piano', 'piano a', 'piano a hold', 'piano2 b', 'piano a hold', 'piano2 b', 'piano2'] },
  skyscraper: { title: '高層の朝', style: 'シンセとエレピ、現代のビート', bpm: 100, bar: 4, room: .25, vol: .64, parts: {
    pad: P('pad', .13, 0, 'b2+f#3+a3+d4:4 | g2+f#3+b3+d4:4 | d3+a3+c#4+f#4:4 | a2+e3+a3+c#4:4'),
    arp: P('synth', .16, -.3, arp('b3 d4 f#4 a4 | g3 b3 d4 f#4 | d4 f#4 a4 d5 | a3 c#4 e4 a4', '0 1 2 3 2 1 2 3', .5)),
    bass: P('bass', .4, 0, 'b1:1.5 b1:.5 -:1 b1:.5 a1 | g1:1.5 g1:.5 -:1 g1 | d2:1.5 d2:.5 -:1 d2 | a1:1.5 a1:.5 -:1 a1:.5 a1'),
    lead: P('ep', .34, .2, 'f#5:1.5 e5:.5 d5:2 | b4:1 d5 e5:2 | f#5:1.5 a5:.5 f#5:1 e5 | e5:4 | f#5:1.5 e5:.5 d5:1 a4 | b4:1.5 d5:.5 g5:2 | f#5:1 e5 d5 a4 | e5:4'),
    kick: P('kick', .55, 0, 'c2:1.5 c2:.5 -:.5 c2:1.5'),
    snare: P('snare', .2, 0, '-:1 c4 - c4'), hat: P('hat', .09, .25, 'c4:.5 c4 c4 c4 c4 c4 c4 c4:.25 c4') }, form: ['pad arp', 'pad arp bass hat', 'pad bass kick snare hat lead', 'pad arp bass kick snare hat', 'pad arp bass kick snare hat lead', 'pad lead'] },
};
