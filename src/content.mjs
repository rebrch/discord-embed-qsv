// Single source of truth. The page, the Discord image and discord.md are all built from this.
// The "you need X or newer" sentences are worked out from `platforms` automatically: edit the table, not the sentences.
// Inline markup: **bold**. Links ([text](<url>)) only in meta.description.

export const meta = {
  title: 'Intel Quick Sync: What Do You Need?',
  repo: 'https://github.com/rebrch/discord-embed-qsv',
  // Discord embed description (og:description), one entry per line
  description: [
    'Minimum Intel CPU / Arc GPU needed to hardware encode/decode each codec.',
    'Click the image for quick info. Click the link to see full details and the chart.',
  ],
  // Contribution line: under the title on the page and in the image (not in the embed description)
  contribute: 'This list is not complete, you can help by [expanding it](<https://github.com/rebrch/discord-embed-qsv>)',
  // Extra text after the contribution line, image only
  imageNote: 'See the main link and repo for details.',
  source: {
    name: 'Wikipedia: Intel Quick Sync Video, hardware decoding and encoding',
    url: 'https://en.wikipedia.org/w/index.php?title=Intel_Quick_Sync_Video&oldid=1375324355#Hardware_decoding_and_encoding',
    license: 'CC BY-SA 4.0',
  },
};

// Platform lines. "X or newer" is only ever said within one line.
export const lines = {
  core: 'Core',
  low: 'Low-power',
  arc: 'Arc GPU',
};

// Extra text after a line's header in "Which platform is my CPU?" (shown as written, not upper-cased)
export const lineNotes = { core: '(grouped by QSV generation)' };

// Form-factor labels for `cpus`, in display order.
export const formFactors = { desktop: 'Desktop', mobile: 'Mobile', mini: 'Mini PC', server: 'Server', tablet: 'Tablet', card: 'Card' };

// Codecs, in display order. `group` puts a divider before less common codecs.
export const codecs = [
  { id: 'h264', name: 'H.264 (AVC)' },
  { id: 'hevc8', name: 'HEVC 8-bit' },
  { id: 'hevc10', name: 'HEVC 10-bit' },
  { id: 'hevc12', name: 'HEVC 12-bit' },
  { id: 'vp9_8', name: 'VP9 8-bit' },
  { id: 'vp9_10', name: 'VP9 10-bit' },
  { id: 'vp9_12', name: 'VP9 12-bit' },
  { id: 'av1', name: 'AV1' },
  { id: 'vvc', name: 'VVC (H.266)' },
  { id: 'h264_10', name: 'H.264 10-bit', group: 'Less common' },
  { id: 'mpeg2', name: 'MPEG-2' },
  { id: 'vc1', name: 'VC-1' },
  { id: 'jpeg', name: 'JPEG / MJPEG' },
  { id: 'vp8', name: 'VP8' },
];

// The headline sentences at the top: "If you want to <cap> <label>, you need ...".
export const headlines = [
  { cap: 'encode', codec: 'h264', label: 'H.264' },
  { cap: 'encode', codec: 'hevc10', label: 'HEVC', aside: '8-bit only: Skylake' },
  { cap: 'encode', codec: 'av1', label: 'AV1' },
  { cap: 'decode', codec: 'av1', label: 'AV1' },
];

// One row per platform, oldest first within each line.
// s = support per codec id: 'full' = encode + decode, 'dec' = decode only,
// 'hyb' = Linux hybrid driver only (counted as not supported). Leave a codec out for no support.
// cpuGen (Core line only) = Core CPU generation: the yellow badge in the sentences ("Kaby Lake or newer 7th+") and in "Which platform is my CPU?".
// cpus = example models per form factor (keys from `formFactors`). One line each in "Which platform is my CPU?";
// with only one form factor the label is left out. Platforms with the same cpuGen are shown as one entry there.
// A trailing * links to the first note.
export const platforms = [
  { id: 'snb', name: 'Sandy Bridge', short: 'Sandy Bridge', line: 'core', cpuGen: '2nd', gpu: '6', cpus: { desktop: 'i5-2500, i7-2600', server: 'Xeon E3-1245, E3-1275' },
    s: { h264: 'full', mpeg2: 'dec', vc1: 'dec' } },
  { id: 'ivb', name: 'Ivy Bridge', short: 'Ivy Bridge', line: 'core', cpuGen: '3rd', gpu: '7', cpus: { desktop: 'i5-3470, i7-3770', server: 'Xeon E3-1245 v2, E3-1275 v2' },
    s: { h264: 'full', mpeg2: 'full', vc1: 'dec', jpeg: 'dec' } },
  { id: 'hsw', name: 'Haswell', short: 'Haswell', line: 'core', cpuGen: '4th', gpu: '7.5', cpus: { desktop: 'i5-4570, i7-4770', server: 'Xeon E3-1245 v3, E3-1275 v3' },
    s: { h264: 'full', mpeg2: 'full', vc1: 'dec', jpeg: 'dec', vp8: 'hyb' } },
  { id: 'hswr', name: 'Haswell Refresh', short: 'Haswell Refresh', line: 'core', cpuGen: '4th', gpu: '7.5', cpus: { desktop: 'i5-4590, i7-4790' },
    s: { h264: 'full', vp9_8: 'hyb', mpeg2: 'full', vc1: 'dec', jpeg: 'dec', vp8: 'hyb' } },
  { id: 'bdw', name: 'Broadwell', short: 'Broadwell', line: 'core', cpuGen: '5th', gpu: '8', cpus: { mobile: 'i5-5200U, i7-5500U', server: 'Xeon E3-1265L v4, E3-1285 v4' },
    s: { h264: 'full', vp9_8: 'hyb', mpeg2: 'full', vc1: 'dec', jpeg: 'dec', vp8: 'dec' } },
  { id: 'skl', name: 'Skylake', short: 'Skylake', line: 'core', cpuGen: '6th', gpu: '9', cpus: { desktop: 'i5-6500, i7-6700', server: 'Xeon E3-1245 v5, E3-1275 v5' },
    s: { h264: 'full', hevc8: 'full', vp9_8: 'hyb', mpeg2: 'full', vc1: 'dec', jpeg: 'full', vp8: 'full' } },
  { id: 'kbl', name: 'Kaby / Coffee / Comet / Whiskey Lake', short: 'Kaby Lake', line: 'core', cpuGen: '7th–10th', gpu: '9.5', cpus: { desktop: 'i5-7500, i5-8500, i5-10400', server: 'Xeon E3-1245 v6, E-2146G, E-2246G' },
    s: { h264: 'full', hevc8: 'full', hevc10: 'full', vp9_8: 'dec', vp9_10: 'dec', mpeg2: 'full', vc1: 'dec', jpeg: 'full', vp8: 'full' } },
  { id: 'icl', name: 'Ice Lake', short: 'Ice Lake', line: 'core', cpuGen: '10th*', gpu: '11', cpus: { mobile: 'i5-1035G1, i7-1065G7' },
    s: { h264: 'full', hevc8: 'full', hevc10: 'full', vp9_8: 'full', vp9_10: 'full', mpeg2: 'full', vc1: 'dec', jpeg: 'full', vp8: 'full' } },
  { id: 'tgl', name: 'Tiger Lake', short: 'Tiger Lake', line: 'core', cpuGen: '11th', gpu: '12 (Xe)', cpus: { mobile: 'i5-1135G7, i7-1165G7' },
    s: { h264: 'full', hevc8: 'full', hevc10: 'full', hevc12: 'full', vp9_8: 'full', vp9_10: 'full', vp9_12: 'dec', av1: 'dec', mpeg2: 'full', vc1: 'dec', jpeg: 'full', vp8: 'dec' } },
  { id: 'rkl', name: 'Rocket Lake', short: 'Rocket Lake', line: 'core', cpuGen: '11th', gpu: '12 (Xe)', cpus: { desktop: 'i5-11400, i7-11700', server: 'Xeon E-2356G, E-2388G' },
    s: { h264: 'full', hevc8: 'full', hevc10: 'full', hevc12: 'full', vp9_8: 'full', vp9_10: 'full', vp9_12: 'dec', av1: 'dec', mpeg2: 'full', vc1: 'dec', jpeg: 'full' } },
  { id: 'adl', name: 'Alder Lake / Raptor Lake', short: 'Alder/Raptor Lake', line: 'core', cpuGen: '12th–14th', gpu: '12.2', cpus: { desktop: 'i5-12500, i5-13500, i5-14500', mini: 'N100, N150, N305' },
    s: { h264: 'full', hevc8: 'full', hevc10: 'full', hevc12: 'full', vp9_8: 'full', vp9_10: 'full', vp9_12: 'dec', av1: 'dec', mpeg2: 'full', vc1: 'dec', jpeg: 'full' } },
  { id: 'mtl', name: 'Meteor Lake / Arrow Lake', short: 'Meteor Lake', line: 'core', cpuGen: 'Ultra 1–2', gpu: '12.7', cpus: { desktop: 'Ultra 5 245K', mobile: 'Ultra 7 155H' },
    s: { h264: 'full', hevc8: 'full', hevc10: 'full', hevc12: 'dec', vp9_8: 'full', vp9_10: 'full', vp9_12: 'dec', av1: 'full', mpeg2: 'dec', jpeg: 'full', vp8: 'dec' } },
  { id: 'lnl', name: 'Lunar Lake', short: 'Lunar Lake', line: 'core', cpuGen: 'Ultra 2', gpu: 'Xe 2', cpus: { mobile: 'Ultra 7 258V' },
    s: { h264: 'full', hevc8: 'full', hevc10: 'full', hevc12: 'dec', vp9_8: 'full', vp9_10: 'full', vp9_12: 'dec', av1: 'full', vvc: 'dec', mpeg2: 'dec', jpeg: 'full', vp8: 'dec' } },
  { id: 'ptl', name: 'Panther Lake', short: 'Panther Lake', line: 'core', cpuGen: 'Ultra 3', gpu: 'Xe 3', cpus: { mobile: 'Core Ultra Series 3' },
    s: { h264: 'full', h264_10: 'dec', hevc8: 'full', hevc10: 'full', hevc12: 'dec', vp9_8: 'full', vp9_10: 'full', vp9_12: 'dec', av1: 'full', vvc: 'dec', mpeg2: 'dec', jpeg: 'full', vp8: 'dec' } },
  { id: 'bsw', name: 'Braswell / Cherry Trail', short: 'Braswell', line: 'low', gpu: '8', cpus: { mini: 'N3050, N3160, N3710', tablet: 'Atom x5/x7' },
    s: { h264: 'full', hevc8: 'dec', vp9_8: 'hyb', mpeg2: 'full', vc1: 'dec', jpeg: 'full', vp8: 'full' } },
  { id: 'apl', name: 'Apollo Lake', short: 'Apollo Lake', line: 'low', gpu: '9', cpus: { mini: 'J3455, N3450, N4200' },
    s: { h264: 'full', hevc8: 'full', hevc10: 'dec', vp9_8: 'dec', mpeg2: 'full', vc1: 'dec', jpeg: 'full', vp8: 'full' } },
  { id: 'glk', name: 'Gemini Lake', short: 'Gemini Lake', line: 'low', gpu: '9.5', cpus: { mini: 'J4125, N4100, J5005' },
    s: { h264: 'full', hevc8: 'full', hevc10: 'dec', vp9_8: 'dec', vp9_10: 'dec', mpeg2: 'full', vc1: 'dec', jpeg: 'full', vp8: 'full' } },
  { id: 'jsl', name: 'Jasper Lake', short: 'Jasper Lake', line: 'low', gpu: '11', cpus: { mini: 'N4500, N5105, N6005' },
    s: { h264: 'full', hevc8: 'full', hevc10: 'full', vp9_8: 'full', vp9_10: 'full', mpeg2: 'dec', vc1: 'dec', jpeg: 'full', vp8: 'dec' } },
  { id: 'acm', name: 'Arc Alchemist', short: 'Alchemist', line: 'arc', gpu: '12.7', cpus: { card: 'A310, A380, A580, A750, A770' },
    s: { h264: 'full', hevc8: 'full', hevc10: 'full', hevc12: 'dec', vp9_8: 'full', vp9_10: 'full', vp9_12: 'dec', av1: 'full', mpeg2: 'dec', vc1: 'dec', jpeg: 'full' } },
  { id: 'bmg', name: 'Arc Battlemage', short: 'Battlemage', line: 'arc', gpu: 'Xe 2', cpus: { card: 'B570, B580' },
    s: { h264: 'full', hevc8: 'full', hevc10: 'full', hevc12: 'dec', vp9_8: 'full', vp9_10: 'full', vp9_12: 'dec', av1: 'full', mpeg2: 'dec', jpeg: 'full', vp8: 'dec' } },
];

export const notes = [
  '**10th\*** = Ice Lake laptop chips only (model ends in G, e.g. i7-1065G7). Other 10th gen chips are Comet Lake and follow the 7th gen rules.',
  'No integrated graphics, no Quick Sync: Core **F** models and most Xeons need an Arc card instead. Only Xeon E3-12x5/12x6 and E-2xxx**G** models have graphics; multi-socket Xeons never do. Quick Sync on these also depends on the motherboard: its chipset must enable the integrated graphics (e.g. C226, C236, C246).',
  'Up to Gemini Lake, HEVC and VP9 are 4:2:0 only. Panther Lake adds AV1 4:4:4.',
  'Some older chips get extra VP8/VP9 support on Linux through a hybrid (partly software) driver; it is not counted here.',
];
