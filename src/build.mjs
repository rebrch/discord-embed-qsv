// Builds dist/: index.html (with Discord/OpenGraph embed tags) and card.png (the dark-mode image Discord shows).
import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import * as C from './content.mjs';

const require = createRequire(import.meta.url);
const root = new URL('../', import.meta.url);
const dist = new URL('dist/', root);
// Absolute base for og:image. Production (branch main) and local builds use PROD_URL. Pages preview builds (branch dev)
// use their own deployment URL, so a dev link previews the dev image. Dashboard env vars are ignored because wrangler.toml exists.
const PROD_URL = 'https://qsv.embed.homelab.place';
const preview = process.env.CF_PAGES_BRANCH && process.env.CF_PAGES_BRANCH !== 'main' ? process.env.CF_PAGES_URL : '';
const SITE_URL = (process.env.SITE_URL || preview || PROD_URL).replace(/\/$/, '');

// Discord dark theme palette
const P = {
  bg: '#313338', panel: '#2B2D31', line: '#1E1F22',
  text: '#F2F3F5', muted: '#B5BAC1', faint: '#949BA4',
  blurple: '#5865F2', link: '#A5ACFF',
  gen: '#FEE75C',     // CPU generation tags ("7th+")
  section: '#F47FB0', // sub-section headers (Core, Low-power, Arc GPU, Less common)
  green: '#57F287', yellow: '#FEE75C', orange: '#F0B232', red: '#FF6B6E',
};

// ---------- markup helpers ----------
const segs = (s) => s.split(/(\*\*[^*]+\*\*)/).filter(Boolean)
  .map((t) => (t.startsWith('**') ? { t: t.slice(2, -2), b: true } : { t, b: false }));
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const LINK = /\[([^\]]+)\]\(<?([^)>]+)>?\)/g;
const linkText = (s) => s.replace(LINK, '$1');
const linkPlain = (s) => s.replace(LINK, '$1: $2');
const md2html = (s) => segs(s).map((x) => (x.b ? `<b>${esc(x.t)}</b>` : esc(x.t))).join('')
  .replace(/\[([^\]]+)\]\(&lt;([^)]+?)&gt;\)/g, '<a href="$2">$1</a>');
const tagline = C.meta.description.find((l) => LINK.test(l)) ?? C.meta.description.at(-1); // the contribution line
LINK.lastIndex = 0;
const ogDesc = C.meta.description.map(linkPlain).join('\n');

// ---------- rules: "you need X or newer", worked out from the platform table ----------
const has = (p, codec, cap) => (cap === 'encode' ? p.s[codec] === 'full' : ['full', 'dec'].includes(p.s[codec]));

// -> { text, from } for one platform line, or null if nothing in that line supports it
function rule(codec, cap, line) {
  const list = C.platforms.filter((p) => p.line === line);
  const runs = [];
  list.forEach((p, i) => {
    if (!has(p, codec, cap)) return;
    const last = runs[runs.length - 1];
    if (last && last.end === i - 1) last.end = i; else runs.push({ start: i, end: i });
  });
  if (!runs.length) return null;
  const parts = runs.map(({ start, end }) => {
    const a = list[start], b = list[end], open = end === list.length - 1;
    if (open && line === 'arc' && start === 0) return { label: 'all', names: [] };
    const label = open ? `${a.short} or newer` : start === end ? `${a.short} only` : `${a.short} – ${b.short}`;
    return { label, names: open || start === end ? [a.short] : [a.short, b.short], tags: genTags(a, b, open, start === end) };
  });
  // why a range ends: "Encode support removed after Alder/Raptor Lake", or a gap: "No decode on Alder/Raptor Lake"
  const Cap = cap[0].toUpperCase() + cap.slice(1);
  const why = runs.flatMap(({ end }, i) => {
    if (end === list.length - 1) return [];
    const next = runs[i + 1];
    if (!next) return [`${Cap} support removed after ${list[end].short}`];
    const x = list[end + 1], y = list[next.start - 1];
    return [`No ${cap} on ${x === y ? x.short : `${x.short} – ${y.short}`}`];
  });
  return { parts, why, text: parts.map((x) => x.label).join(', ') };
}

// CPU generation tags for a run of Core platforms, one per platform name: ["7th+"], ["10th*"], ["11th", "14th"]
// (a trailing * points to a note)
function genTags(a, b, open, single) {
  if (!a.cpuGen) return null;
  const star = /\*$/.test(open || single ? a.cpuGen : b.cpuGen) ? '*' : '';
  const split = (g) => {
    const [x, y] = g.replace(/\*$/, '').split('–');
    return [x, y === undefined ? x : x.startsWith('Ultra') && !y.startsWith('Ultra') ? `Ultra ${y}` : y];
  };
  const [first] = split(a.cpuGen), [, last] = split(b.cpuGen);
  if (open) return [`${first}+${star}`];
  if (single) return [`${a.cpuGen.replace(/\*$/, '')}${star}`];
  return [first, `${last}${star}`];
}
const rules = C.codecs.map((c) => ({
  ...c,
  encode: Object.fromEntries(Object.keys(C.lines).map((l) => [l, rule(c.id, 'encode', l)])),
  decode: Object.fromEntries(Object.keys(C.lines).map((l) => [l, rule(c.id, 'decode', l)])),
}));
const R = Object.fromEntries(rules.map((r) => [r.id, r]));

// Merge neighbouring rows of the same codec family (e.g. "VP9 8-bit" + "VP9 10-bit" -> "VP9 8/10-bit") when Core and Arc
// requirements match for both encode and decode. A low-power difference is kept inline: "Apollo Lake or newer (10-bit: Gemini Lake or newer)".
const family = (r) => r.name.match(/^(.*) (\d+)-bit$/);
const same = (a, b) => `${a?.text ?? ''}|${a?.more ?? ''}` === `${b?.text ?? ''}|${b?.more ?? ''}`;
function mergeRows(list) {
  const out = [];
  for (const r of list) {
    const prev = out.at(-1), f = family(r), pf = prev && (prev.fam ?? family(prev));
    if (prev && f && pf && f[1] === pf[1] && !r.group
        && ['encode', 'decode'].every((cap) => ['core', 'arc'].every((l) => same(prev[cap][l], r[cap][l])))) {
      const bits = [...(prev.bits ?? [pf[2]]), f[2]];
      const merged = { ...prev, fam: pf, bits, name: `${f[1]} ${bits.join('/')}-bit` };
      for (const cap of ['encode', 'decode']) {
        const a = prev[cap].low, b = r[cap].low;
        // the difference goes on its own line under the Low-power text: "(10-bit: Gemini Lake or newer)"
        merged[cap] = { ...prev[cap], low: same(a, b) ? a : { text: a ? a.text : 'none', more: `(${f[2]}-bit: ${b ? b.text : 'none'})` } };
      }
      out[out.length - 1] = merged;
    } else out.push(r);
  }
  return out;
}
const rows = mergeRows(rules);

// "Which platform is my CPU?": neighbours in the same line with the same cpuGen become one entry
// ("Haswell + Refresh", "Tiger Lake / Rocket Lake"); example models merge per form factor.
function platformGroups(line) {
  const out = [];
  for (const p of C.platforms.filter((x) => x.line === line)) {
    const prev = out.at(-1);
    if (prev && p.cpuGen && prev.cpuGen === p.cpuGen) {
      const last = prev.names.at(-1);
      prev.names.push(p.name.startsWith(`${last} `) ? `+ ${p.name.slice(last.length + 1)}` : `/ ${p.name}`);
      for (const [k, v] of Object.entries(p.cpus)) prev.cpus[k] = prev.cpus[k] ? `${prev.cpus[k]}, ${v}` : v;
    } else out.push({ names: [p.name], cpuGen: p.cpuGen, cpus: { ...p.cpus } });
  }
  return out.map((g) => {
    const keys = Object.keys(C.formFactors).filter((k) => g.cpus[k]);
    return { name: g.names.join(' '), cpuGen: g.cpuGen, lines: keys.map((k) => ({ label: keys.length > 1 ? C.formFactors[k] : null, models: g.cpus[k] })) };
  });
}

const CAP = { encode: P.green, decode: P.link };
// A rule part as styled segments: platform names bold, then the CPU generation tag
function partSegs(x, nameColor, tags = true) {
  const out = [];
  let rest = x.label;
  x.names.forEach((n, k) => {
    const i = rest.indexOf(n);
    if (i > 0) out.push({ t: rest.slice(0, i) });
    out.push({ t: n, b: true, c: nameColor });
    if (tags && x.tags?.[k]) out.push({ t: x.tags[k], sup: true, c: P.gen }); // badge sits on the name
    rest = rest.slice(i + n.length);
  });
  if (rest) out.push({ t: rest });
  return out;
}
// Several parts joined with ", " kept on the end of the previous part, so a line never starts with a comma
// Rule parts one per line (comma at the end of all but the last)
const partLines = (parts, nameColor) => {
  const all = joinParts(parts, nameColor);
  return parts.map((_, i) => all.filter((x) => x.part === i));
};
// Each part keeps its segments together (`part` id): a range like "Tiger Lake 11th – Alder/Raptor Lake 14th" never wraps inside.
const joinParts = (parts, nameColor, tags = true) => parts.flatMap((p, i) => {
  const out = partSegs(p, nameColor, tags).map((x) => ({ ...x, part: i }));
  if (i < parts.length - 1) out.at(-1).t += ', ';
  return out;
});
// "If you want to encode HEVC, you need Kaby Lake or newer 7th+, or any Arc card."
function headline(h) {
  const r = R[h.codec][h.cap], core = r.core, arc = r.arc, c = CAP[h.cap];
  const out = [{ t: 'If you want to ' }, { t: h.cap, b: true, c }, { t: ' ' }, { t: h.label, b: true, c }, { t: ', you need ' }];
  if (core) out.push(...joinParts(core.parts, P.text, false));
  if (arc) out.push({ t: core ? ', or ' : '' }, ...(arc.text === 'all' ? [{ t: 'any ' }, { t: 'Arc', b: true, c: P.text }, { t: ' card' }] : [{ t: 'an ' }, { t: `Arc ${arc.text}`, b: true, c: P.text }]));
  out.push({ t: '.' });
  return out;
}
const headlines = C.headlines.map((h) => ({ segs: headline(h), aside: h.aside }));

// ---------- image (satori) ----------
const glyph = (c) => (typeof c === 'string' ? c.replace(/≈/g, '~') : c);
const h = (type, style, ...children) => ({ type, props: { style, children: children.flat().filter((c) => c !== null && c !== false && c !== undefined).map(glyph) } });
const rich = (s, style = {}, boldColor = P.text) =>
  h('div', { display: 'flex', flexWrap: 'wrap', ...style },
    segs(s).flatMap((x) => x.t.split(/(?<= )/).map((w) =>
      h('span', x.b ? { fontWeight: 800, color: boldColor, whiteSpace: 'pre' } : { whiteSpace: 'pre' }, w))));
// styled segments [{t, b, c, sup}] -> wrapping text. Lines only break after a space: punctuation and superscripts
// stay glued to the word before them. A superscript sits at the top of its word group (no position offsets).
function segText(list, style = {}) {
  const words = [];
  for (const x of list) {
    const parts = x.sup || x.part !== undefined ? [x.t] : x.t.split(/(?<= )/);
    for (const w of parts) {
      const span = h('span', { whiteSpace: 'pre', ...(x.b ? { fontWeight: 800 } : {}), ...(x.c ? { color: x.c } : {}), ...(x.sup ? SUP : {}) }, w);
      const prev = words.at(-1);
      const glue = prev && (!/\s$/.test(prev.text) || (x.part !== undefined && x.part === prev.part));
      if (glue) { prev.spans.push(span); prev.text += w; } else words.push({ spans: [span], text: w, part: x.part });
    }
  }
  return h('div', { display: 'flex', flexWrap: 'wrap', ...style },
    words.map((g) => (g.spans.length === 1 ? g.spans[0] : h('div', { display: 'flex', alignItems: 'flex-start' }, g.spans))));
}
// generation badge: superscript, not bold
const SUP = { fontSize: 14, fontWeight: 400, marginLeft: 3, marginTop: -1 };
const groupTitle = (t, pad) => h('div', { display: 'flex', padding: pad, fontSize: 21, fontWeight: 800, letterSpacing: 2, color: P.section }, t.toUpperCase());
const sectionTitle = (t, extra = {}) => h('div', { display: 'flex', fontSize: 20, fontWeight: 800, letterSpacing: 2, color: P.faint, ...extra }, t.toUpperCase());
const panel = (style, ...kids) => h('div', { display: 'flex', flexDirection: 'column', background: P.panel, borderRadius: 14, padding: 24, ...style }, ...kids);

function cell(r, cap) {
  const x = r[cap];
  if (!x.core && !x.low && !x.arc) return h('div', { display: 'flex', flex: 1, flexBasis: 0, fontSize: 20, color: P.faint }, 'Not supported');
  const color = cap === 'encode' ? P.green : P.link;
  // one line per platform range, then Low-power and Arc on their own lines
  const extra = (label, v) => v && h('div', { display: 'flex', fontSize: 17, color: P.muted },
    h('div', { display: 'flex', whiteSpace: 'pre' }, `${label}: `),
    h('div', { display: 'flex', flexDirection: 'column' }, h('div', { display: 'flex' }, v.text), v.more && h('div', { display: 'flex' }, v.more)));
  return h('div', { display: 'flex', flexDirection: 'column', flex: 1, flexBasis: 0, gap: 2 },
    ...(x.core
      ? partLines(x.core.parts, color).map((l) => segText(l, { fontSize: 22, fontWeight: 700, color }))
      : [h('div', { display: 'flex', fontSize: 22, fontWeight: 700, color: P.faint }, 'No Core CPU')]),
    ...(x.core?.why ?? []).map((w) => h('div', { display: 'flex', fontSize: 17, color: P.section }, w)),
    extra('Low-power', x.low), extra('Arc', x.arc));
}

function card() {
  const tableRows = [];
  for (const r of rows) {
    if (r.group) tableRows.push(groupTitle(r.group, '20px 0 6px'));
    tableRows.push(h('div', { display: 'flex', alignItems: 'baseline', gap: 18, padding: '9px 0', borderBottom: `2px solid ${P.line}` },
      h('div', { display: 'flex', width: 190, fontSize: 22, fontWeight: 800, color: P.text }, r.name),
      cell(r, 'encode'), cell(r, 'decode')));
  }
  const plat = [];
  for (const [line, label] of Object.entries(C.lines)) {
    const title = groupTitle(label, plat.length ? '16px 0 4px' : '0 0 4px');
    const note = C.lineNotes?.[line];
    plat.push(note ? h('div', { display: 'flex', alignItems: 'baseline', gap: 10 }, title,
      h('div', { display: 'flex', fontSize: 18, fontWeight: 600, color: P.section }, note)) : title);
    for (const g of platformGroups(line)) {
      plat.push(h('div', { display: 'flex', flexDirection: 'column', padding: '5px 0', borderBottom: `2px solid ${P.line}` },
        segText([{ t: g.name, b: true, c: P.text }, ...(g.cpuGen ? [{ t: g.cpuGen, sup: true, c: P.gen }] : [])], { fontSize: 19 }),
        ...g.lines.map((l) => h('div', { display: 'flex', fontSize: 16, color: P.muted, gap: 8 },
          l.label && h('div', { display: 'flex', width: 66, color: P.faint }, l.label),
          h('div', { display: 'flex', flex: 1 }, l.models)))));
    }
  }
  return h('div', {
    display: 'flex', flexDirection: 'column', width: 1800, background: P.bg, color: P.text,
    fontFamily: 'Inter', padding: 44, gap: 24, boxSizing: 'border-box',
  },
  h('div', { display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', borderLeft: `8px solid ${P.blurple}`, paddingLeft: 22 },
    h('div', { display: 'flex', flexDirection: 'column', gap: 6 },
      h('div', { display: 'flex', fontSize: 54, fontWeight: 800 }, C.meta.title),
      h('div', { display: 'flex', fontSize: 22, color: P.faint }, linkText(tagline))),
    h('div', { display: 'flex', fontSize: 20, color: P.faint }, SITE_URL.replace(/^https?:\/\//, ''))),
  // headlines
  panel({ flexDirection: 'row', flexWrap: 'wrap', gap: 14, borderLeft: `6px solid ${P.green}` },
    ...headlines.map((x) => h('div', { display: 'flex', flexDirection: 'column', width: 790 },
      segText(x.segs, { fontSize: 25, color: P.muted }),
      x.aside && h('div', { display: 'flex', fontSize: 18, color: P.faint }, `(${x.aside})`)))),
  h('div', { display: 'flex', gap: 24 },
    panel({ flex: 1 },
      h('div', { display: 'flex', gap: 18, paddingBottom: 10, borderBottom: `3px solid ${P.line}` },
        h('div', { display: 'flex', width: 190, fontSize: 18, fontWeight: 800, letterSpacing: 2, color: P.faint }, 'CODEC'),
        h('div', { display: 'flex', flex: 1, flexBasis: 0, fontSize: 18, fontWeight: 800, letterSpacing: 2, color: P.green }, 'TO ENCODE, YOU NEED'),
        h('div', { display: 'flex', flex: 1, flexBasis: 0, fontSize: 18, fontWeight: 800, letterSpacing: 2, color: P.link }, 'TO DECODE, YOU NEED')),
      ...tableRows,
      // notes sit in the free space under the table, as a bulleted list with hanging indent
      h('div', { display: 'flex', flexDirection: 'column', gap: 8, marginTop: 22 },
        ...C.notes.map((n) => h('div', { display: 'flex', gap: 10 },
          h('div', { display: 'flex', fontSize: 18, color: P.faint }, '•'),
          rich(n, { flex: 1, fontSize: 18, color: P.muted }, P.text))),
        h('div', { display: 'flex', fontSize: 15, color: P.faint, marginTop: 4 }, `Data: ${C.meta.source.name} (${C.meta.source.license}).`))),
    panel({ width: 515 }, sectionTitle('Which platform is my CPU?', { marginBottom: 12 }), ...plat)),
  );
}

async function font(pkg, file) {
  return readFile(require.resolve(`@fontsource/${pkg}/files/${file}`));
}
async function renderPng() {
  const fonts = [
    { name: 'Inter', data: await font('inter', 'inter-latin-400-normal.woff'), weight: 400 },
    { name: 'Inter', data: await font('inter', 'inter-latin-700-normal.woff'), weight: 700 },
    { name: 'Inter', data: await font('inter', 'inter-latin-800-normal.woff'), weight: 800 },
    { name: 'Mono', data: await font('jetbrains-mono', 'jetbrains-mono-latin-700-normal.woff'), weight: 700 },
  ];
  const svg = await satori(card(), { width: 1800, fonts });
  return new Resvg(svg, { background: P.bg, fitTo: { mode: 'original' } }).render().asPng();
}

// ---------- index.html ----------
function page(imgVersion) {
  const img = `${SITE_URL}/card.png?v=${imgVersion}`;
  const segHtml = (list) => {
    const out = [];
    list.forEach((x, i) => {
      if (x.part !== undefined && list[i - 1]?.part !== x.part) out.push('<span class="part">');
      out.push(segOne(x));
      if (x.part !== undefined && list[i + 1]?.part !== x.part) out.push('</span>');
    });
    return out.join('');
  };
  const segOne = (x) => {
    const st = x.c ? ` style="color:${x.c}"` : '';
    if (x.sup) return `<sup class="gen">${esc(x.t)}</sup>`;
    return x.b ? `<b${st}>${esc(x.t)}</b>` : x.c ? `<span${st}>${esc(x.t)}</span>` : esc(x.t);
  };
  const cellHtml = (r, cap) => {
    const x = r[cap];
    if (!x.core && !x.low && !x.arc) return '<td class="none">Not supported</td>';
    const extras = [x.low && `<small class="x"><span>Low-power: </span><span>${esc(x.low.text)}${x.low.more ? `<br>${esc(x.low.more)}` : ''}</span></small>`,
      x.arc && `<small class="x"><span>Arc: </span><span>${esc(x.arc.text)}</span></small>`].filter(Boolean).join('');
    const main = x.core ? partLines(x.core.parts, CAP[cap]).map(segHtml).join('<br>') : 'No Core CPU';
    const why = (x.core?.why ?? []).map((w) => `<small class="why">${esc(w)}</small>`).join('');
    return `<td><span class="main ${cap}">${main}</span>${why}${extras}</td>`;
  };
  const ruleRows = rows.map((r) => `${r.group ? `
        <tr class="group"><td colspan="3">${esc(r.group)}</td></tr>` : ''}
        <tr><th>${esc(r.name)}</th>${cellHtml(r, 'encode')}${cellHtml(r, 'decode')}</tr>`).join('');
  const platList = Object.entries(C.lines).map(([line, label]) => `
        <h3>${esc(label)}${C.lineNotes?.[line] ? ` <span class="note">${esc(C.lineNotes[line])}</span>` : ''}</h3>
        <ul>${platformGroups(line).map((g) => `
          <li><b>${esc(g.name)}</b>${g.cpuGen ? `<sup class="gen">${esc(g.cpuGen)}</sup>` : ''}${g.lines.map((l) => `
            <small>${l.label ? `<span class="ff">${esc(l.label)}</span>` : ''}${esc(l.models)}</small>`).join('')}</li>`).join('')}
        </ul>`).join('');
  const SYM = { full: ['E+D', 'full'], dec: ['D', 'dec'], hyb: ['hyb', 'hyb'] };
  const matrix = `
        <table class="matrix">
          <tr><th>Platform</th><th class="cpugen">CPU gen</th><th>Graphics gen</th>${C.codecs.map((c) => `<th>${esc(c.name)}</th>`).join('')}</tr>${C.platforms.map((p) => `
          <tr><th>${esc(p.name)}</th><td class="cpugen">${esc(p.cpuGen ?? '—')}</td><td>${esc(p.gpu)}</td>${C.codecs.map((c) => {
    const v = SYM[p.s[c.id]];
    return v ? `<td class="${v[1]}">${v[0]}</td>` : '<td class="no">·</td>';
  }).join('')}</tr>`).join('')}
        </table>`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(C.meta.title)}</title>
<meta name="description" content="${esc(ogDesc).replace(/\n/g, '&#10;')}">
<meta name="theme-color" content="${P.blurple}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Quick Sync Decoder">
<meta property="og:url" content="${SITE_URL}/">
<meta property="og:title" content="${esc(C.meta.title)}">
<meta property="og:description" content="${esc(ogDesc).replace(/\n/g, '&#10;')}">
<meta property="og:image" content="${img}">
<meta property="og:image:type" content="image/png">
<meta property="og:image:alt" content="${esc(C.meta.title)}: minimum Intel platform to encode and decode each codec">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${img}">
<style>
  :root{--bg:${P.bg};--panel:${P.panel};--line:${P.line};--text:${P.text};--muted:${P.muted};--faint:${P.faint};
    --blurple:${P.blurple};--link:${P.link};--yellow:${P.yellow};--red:${P.red};--green:${P.green}}
  *{box-sizing:border-box}
  body{margin:0;background:var(--bg);color:var(--text);font:16px/1.45 "gg sans","Noto Sans",Inter,system-ui,sans-serif}
  main{max-width:1440px;margin:0 auto;padding:32px 20px 48px}
  header{border-left:6px solid var(--blurple);padding-left:18px;margin-bottom:24px}
  h1{margin:0;font-size:clamp(28px,4vw,42px);font-weight:800}
  header p{margin:4px 0 0;color:var(--faint)}
  section{background:var(--panel);border-radius:12px;padding:20px;margin-bottom:20px}
  h2{margin:0 0 10px;font-size:14px;letter-spacing:.12em;text-transform:uppercase;color:var(--faint)}
  h3{margin:16px 0 4px;font-size:15px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:${P.section}}
  .headlines{border-left:5px solid var(--green);display:grid;grid-template-columns:1fr 1fr;gap:10px 24px;font-size:18px;color:var(--muted)}
  @media (max-width:800px){.headlines{grid-template-columns:1fr}}
  .headlines p{margin:0}.headlines small{display:block;color:var(--faint);font-size:14px}
  .grid{display:grid;grid-template-columns:1fr 440px;gap:20px;align-items:start}
  @media (max-width:950px){.grid{grid-template-columns:1fr}}
  table{width:100%;border-collapse:collapse}
  .rules th,.rules td{padding:8px 12px 8px 0;border-bottom:2px solid var(--line);text-align:left;vertical-align:baseline}
  .rules thead th{font-size:13px;letter-spacing:.1em;text-transform:uppercase;color:var(--faint)}
  .rules thead th.encode{color:var(--green)}.rules thead th.decode{color:var(--link)}
  .rules tbody th{white-space:nowrap}
  @media (min-width:1100px){.rules .part{white-space:nowrap}}
  .main{font-weight:700}.main.encode{color:var(--green)}.main.decode{color:var(--link)}
  .rules small{display:block;color:var(--muted);font-size:13px}
  .rules small.x{display:flex}.rules small.x>span:first-child{white-space:pre}
  .rules td.none{color:var(--faint)}
  .rules small.why{color:${P.section}}
  .rules tr.group td{padding-top:20px;font-size:15px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:${P.section}}
  ul{list-style:none;margin:0;padding:0}
  li{padding:5px 0;border-bottom:2px solid var(--line)}li small{display:block;color:var(--muted)}
  h3 .note{text-transform:none;letter-spacing:0;font-weight:600;font-size:13px}
  sup.gen{color:${P.gen};font-weight:400;font-size:.68em;margin-left:2px;white-space:nowrap}
  li small .ff{display:inline-block;width:62px;color:var(--faint)}
  ul.notes{list-style:disc;padding-left:20px;margin-top:16px;font-size:14px;color:var(--muted)}ul.notes li{border:0;padding:3px 0}ul.notes li::marker{color:var(--faint)}.notes b{color:var(--text)}
  details summary{cursor:pointer;font-weight:700}
  .scroll{overflow-x:auto;margin-top:12px}
  .matrix{font-size:13px}.matrix th,.matrix td{padding:5px 6px;border-bottom:1px solid var(--line);text-align:center;white-space:nowrap}
  .matrix tr th:first-child{text-align:left}
  /* every other codec column shaded (codecs start at column 4), so a column is easy to follow */
  .matrix tr>:nth-child(2n+5){background:rgba(255,255,255,.045)}
  .matrix .cpugen{color:${P.gen};font-weight:700}
  .matrix .full{color:var(--green);font-weight:700}.matrix .dec{color:var(--link);font-weight:700}.matrix .hyb,.matrix .no{color:var(--faint)}
  .src{color:var(--faint);font-size:14px}
  ul.legend{margin-top:10px;font-size:14px;color:var(--muted)}ul.legend li{border:0;padding:2px 0}ul.legend span{display:inline-block;min-width:32px}
  a{color:var(--link)}
</style>
</head>
<body>
<main>
  <header>
    <h1>${esc(C.meta.title)}</h1>
    <p>${md2html(tagline)}</p>
    <p>View this page <a href="card.png">as an image</a></p>
  </header>
  <section class="headlines">${headlines.map((x) => `
    <p>${segHtml(x.segs)}${x.aside ? `<small>(${esc(x.aside)})</small>` : ''}</p>`).join('')}
  </section>
  <div class="grid">
    <section>
      <table class="rules">
        <thead><tr><th>Codec</th><th class="encode">To encode, you need</th><th class="decode">To decode, you need</th></tr></thead>
        <tbody>${ruleRows}
        </tbody>
      </table>
      <ul class="notes">
        ${C.notes.map((n) => `<li>${md2html(n)}</li>`).join('\n        ')}
      </ul>
    </section>
    <section>
      <h2>Which platform is my CPU?</h2>${platList}
    </section>
  </div>
  <section>
    <details open>
      <summary>Full table by platform</summary>
      <div class="scroll">${matrix}
      </div>
      <ul class="legend matrix">
        <li><span class="full">E+D</span> = encode and decode</li>
        <li><span class="dec">D</span> = decode only</li>
        <li><span class="hyb">hyb</span> = Linux hybrid driver only</li>
        <li><span class="no">·</span> = none</li>
      </ul>
    </details>
  </section>
  <p class="src">Data: <a href="${C.meta.source.url}">${esc(C.meta.source.name)}</a>, ${esc(C.meta.source.license)}.</p>
</main>
</body>
</html>
`;
}

await mkdir(dist, { recursive: true });
const png = await renderPng();
const ver = createHash('sha256').update(png).digest('hex').slice(0, 10);
await Promise.all([
  writeFile(new URL('card.png', dist), png),
  writeFile(new URL('index.html', dist), page(ver)),
  copyFile(new URL('public/_headers', root), new URL('_headers', dist)),
]);
console.log(`dist/ built: card.png v=${ver} (${png.length} B), SITE_URL=${SITE_URL}`);
