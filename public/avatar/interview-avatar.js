/*!
 * InterviewAvatar v1.0 — a lightweight talking interviewer avatar with lip sync.
 *
 * Runs entirely in the browser: SVG rendering + Web Speech + Web Audio.
 * No GPU, no cloud AI services, no dependencies. Works on-prem.
 *
 * Lip-sync sources (use whichever your stack provides):
 *   avatar.speak(text)                       browser TTS; visemes estimated from text, re-synced on word boundaries
 *   avatar.playAudio(blobOrUrl)              any TTS audio (Piper, Coqui, XTTS…); visemes derived live from the audio spectrum
 *   avatar.playAudio(src, { cues })          exact timing from Rhubarb Lip Sync JSON, phoneme alignments or viseme lists
 *   avatar.attachStream(mediaStream)         streamed TTS audio (WebRTC / WebSocket → MediaStream)
 *   avatar.connectAnalyser(analyserNode)     plug into an existing Web Audio graph
 *
 * Interview behaviour: avatar.listen({ mic }), avatar.think(ms), avatar.express('smile'), avatar.stop()
 * Events: statechange, start, end, sentence, word, viseme, level, warning
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.InterviewAvatar = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  /* ------------------------------------------------------------------ helpers */
  const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const nowS = () => performance.now() / 1000;
  const ease = (dt, rate) => 1 - Math.exp(-dt * rate);
  const noise = (t) => Math.sin(t) * 0.55 + Math.sin(t * 2.31 + 1.7) * 0.3 + Math.sin(t * 5.13 + 4.1) * 0.15;
  const n2 = (v) => Math.round(v * 100) / 100;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function hexToRgb(h) {
    h = String(h).replace('#', '');
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    const n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const rgbToHex = (c) => '#' + c.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
  const shade = (h, amt) => rgbToHex(hexToRgb(h).map((v) => (amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)));
  const mix = (a, b, t) => { const x = hexToRgb(a), y = hexToRgb(b); return rgbToHex(x.map((v, i) => lerp(v, y[i], t))); };

  // Mirror an absolute-coordinate path (M/L/C/Q/Z only) around x = 200.
  function mirror(d) {
    let k = 0;
    return d.replace(/[A-Za-z]|-?\d*\.?\d+/g, (tok) => {
      if (/[A-Za-z]/.test(tok)) { k = 0; return tok; }
      const out = k % 2 === 0 ? n2(400 - parseFloat(tok)) : tok;
      k++;
      return String(out);
    });
  }

  /* ------------------------------------------------------------------ visemes
   * The 15 standard (Oculus/OVR) visemes, each expressed as mouth-rig parameters:
   * jaw (opening), wide (stretch), round (pucker), teeth (visibility),
   * tongue (raise), press (lips pressed), tuck (lower lip under upper teeth).
   */
  const KEYS = ['jaw', 'wide', 'round', 'teeth', 'tongue', 'press', 'tuck'];
  const V = (jaw, wide, round, teeth, tongue = 0, press = 0, tuck = 0) => ({ jaw, wide, round, teeth, tongue, press, tuck });
  const VISEMES = {
    sil: V(0, 0, 0, 0),
    PP: V(0, -0.05, 0.1, 0, 0, 1),
    FF: V(0.24, 0.12, 0, 1, 0, 0, 1),
    TH: V(0.34, 0.1, 0, 0.38, 1),
    DD: V(0.24, 0.15, 0, 0.8, 0.6),
    kk: V(0.34, 0.1, 0, 0.6, 0.25),
    CH: V(0.24, -0.2, 0.6, 1, 0),
    SS: V(0.13, 0.38, 0, 1, 0),
    nn: V(0.22, 0.12, 0, 0.6, 0.8),
    RR: V(0.26, -0.12, 0.45, 0.4, 0.3),
    aa: V(0.9, 0.15, 0, 0.45, 0.12),
    E: V(0.52, 0.45, 0, 0.7, 0.1),
    I: V(0.3, 0.6, 0, 0.85, 0.1),
    O: V(0.62, -0.25, 0.8, 0.25, 0.1),
    U: V(0.3, -0.38, 1, 0.1, 0),
  };
  const VISEME_NAMES = Object.keys(VISEMES);
  const THINK_MOUTH = V(0.02, -0.15, 0.35, 0, 0, 0.55);

  function mixParams(a, b, t) {
    const o = {};
    for (const k of KEYS) o[k] = lerp(a[k], b[k], t);
    return o;
  }
  function nearestViseme(p) {
    let best = 'sil', bd = Infinity;
    for (const name of VISEME_NAMES) {
      const v = VISEMES[name];
      let d = 0;
      for (const k of KEYS) { const w = k === 'jaw' ? 2 : k === 'press' || k === 'tuck' ? 1.5 : 1; d += w * (v[k] - p[k]) ** 2; }
      if (d < bd) { bd = d; best = name; }
    }
    return best;
  }

  // Phoneme → viseme tables for timed cues
  const ARPABET = {
    AA: 'aa', AE: 'aa', AH: 'aa', AO: 'O', AW: 'aa', AY: 'aa', B: 'PP', CH: 'CH', D: 'DD', DH: 'TH', EH: 'E', ER: 'RR',
    EY: 'E', F: 'FF', G: 'kk', HH: 'kk', IH: 'I', IY: 'I', JH: 'CH', K: 'kk', L: 'nn', M: 'PP', N: 'nn', NG: 'nn',
    OW: 'O', OY: 'O', P: 'PP', R: 'RR', S: 'SS', SH: 'CH', T: 'DD', TH: 'TH', UH: 'U', UW: 'U', V: 'FF', W: 'U',
    Y: 'I', Z: 'SS', ZH: 'CH', SIL: 'sil', SP: 'sil', SPN: 'sil',
  };
  const IPA = {
    'ɑ': 'aa', a: 'aa', 'æ': 'aa', 'ʌ': 'aa', 'ə': 'aa', 'ɐ': 'aa', e: 'E', 'ɛ': 'E', i: 'I', 'ɪ': 'I', j: 'I', o: 'O', 'ɔ': 'O',
    u: 'U', 'ʊ': 'U', w: 'U', p: 'PP', b: 'PP', m: 'PP', f: 'FF', v: 'FF', 'θ': 'TH', 'ð': 'TH', t: 'DD', d: 'DD', k: 'kk',
    g: 'kk', 'ɡ': 'kk', 'ŋ': 'nn', h: 'kk', 'ʃ': 'CH', 'ʒ': 'CH', s: 'SS', z: 'SS', n: 'nn', l: 'nn', r: 'RR', 'ɹ': 'RR',
    'ɝ': 'RR', 'ɚ': 'RR', 'ɾ': 'DD',
  };
  // Rhubarb Lip Sync mouth shapes (https://github.com/DanielSWolf/rhubarb-lip-sync)
  const RHUBARB = { A: 'PP', B: 'DD', C: 'E', D: 'aa', E: 'O', F: 'U', G: 'FF', H: 'nn', X: 'sil' };

  function toViseme(raw, format) {
    if (typeof raw === 'number') return VISEME_NAMES[raw] || 'sil'; // OVR index 0–14
    const s = String(raw).trim();
    if (format === 'rhubarb' && RHUBARB[s]) return RHUBARB[s];
    if (VISEMES[s]) return s;
    const ci = VISEME_NAMES.find((n) => n.toLowerCase() === s.toLowerCase());
    if (ci) return ci;
    const ar = s.toUpperCase().replace(/[0-9]/g, '');
    if (ARPABET[ar]) return ARPABET[ar];
    if (IPA[s]) return IPA[s];
    if (IPA[s[0]]) return IPA[s[0]];
    return 'sil';
  }

  /** Normalise timed cues into [{t0, t1, v}] (seconds). */
  function normalizeCues(c, format) {
    const isRhubarb = !!(c && c.mouthCues);
    const arr = Array.isArray(c) ? c : (c && (c.mouthCues || c.visemes || c.cues || c.phonemes)) || [];
    const fmt = isRhubarb ? 'rhubarb' : format;
    const at = (q) => +(q.start ?? q.time ?? q.t ?? q.offset ?? 0);
    return arr
      .map((q, i) => {
        const t0 = at(q);
        const t1 = q.end != null ? +q.end : arr[i + 1] ? at(arr[i + 1]) : t0 + 0.12;
        return { t0, t1, v: toViseme(q.value ?? q.viseme ?? q.phoneme ?? q.v ?? 'sil', fmt) };
      })
      .filter((s) => s.t1 > s.t0)
      .sort((a, b) => a.t0 - b.t0);
  }

  /* ------------------------------------------------------------- text → visemes
   * A compact English grapheme-to-viseme heuristic. It is not a full G2P, but mouth
   * shapes only need to be plausible and well-timed to read as speech.
   */
  const VOWEL = { a: 'aa', e: 'E', i: 'I', o: 'O', u: 'U', y: 'I' };
  const CONS = { b: 'PP', m: 'PP', p: 'PP', f: 'FF', v: 'FF', t: 'DD', d: 'DD', n: 'nn', l: 'nn', r: 'RR', s: 'SS', z: 'SS', k: 'kk', g: 'kk', q: 'kk', j: 'CH', w: 'U', h: 'kk' };
  const MULTI = [
    ['tion', ['CH', 'aa', 'nn']], ['sion', ['CH', 'aa', 'nn']], ['ough', ['O']], ['tch', ['CH']], ['igh', ['aa', 'I']],
    ['th', ['TH']], ['sh', ['CH']], ['ch', ['CH']], ['ph', ['FF']], ['wh', ['U']], ['ck', ['kk']], ['ng', ['nn']], ['qu', ['kk', 'U']],
    ['oo', ['U']], ['ou', ['aa', 'U']], ['ow', ['O', 'U']], ['oa', ['O']], ['oi', ['O', 'I']], ['oy', ['O', 'I']],
    ['ee', ['I']], ['ea', ['I']], ['ie', ['I']], ['ey', ['E', 'I']], ['ai', ['E', 'I']], ['ay', ['E', 'I']], ['ei', ['E', 'I']],
    ['au', ['O']], ['aw', ['O']], ['ew', ['U']], ['ue', ['U']], ['ur', ['RR']], ['er', ['RR']], ['ir', ['RR']],
    ['ar', ['aa', 'RR']], ['or', ['O', 'RR']], ['gh', []],
  ];
  const DIGITS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
  const WEIGHT = { aa: 1.5, E: 1.35, I: 1.25, O: 1.5, U: 1.35, PP: 1.0, FF: 1.0, TH: 0.95, DD: 0.75, kk: 0.8, CH: 1.1, SS: 1.1, nn: 0.8, RR: 0.95, sil: 1 };

  function wordToVisemes(word) {
    let w = String(word).toLowerCase().replace(/['’]/g, '').replace(/\d/g, (d) => DIGITS[+d]);
    if (w.length > 3 && /[^aeiouy]e$/.test(w) && !w.endsWith('le')) w = w.slice(0, -1); // silent final e
    const out = [];
    let i = 0;
    outer: while (i < w.length) {
      for (const [pat, vs] of MULTI) {
        if (w.startsWith(pat, i)) {
          if (pat === 'gh' && i === 0) out.push('kk');
          else out.push(...vs);
          i += pat.length;
          continue outer;
        }
      }
      const ch = w[i], nx = w[i + 1];
      if (ch === nx && !'aeiou'.includes(ch)) { i++; continue; } // doubled consonant
      if (ch === 'c') out.push(nx && 'eiy'.includes(nx) ? 'SS' : 'kk');
      else if (ch === 'x') out.push('kk', 'SS');
      else if (VOWEL[ch]) out.push(VOWEL[ch]);
      else if (CONS[ch]) out.push(CONS[ch]);
      i++;
    }
    return out.filter((v, k) => v !== out[k - 1]);
  }

  /* ------------------------------------------------------------- pronunciation
   * Words → phonemes from the CMU Pronouncing Dictionary (cmudict.js, loaded lazily if present),
   * with morphology / compound fallbacks; phonemes → visemes with stress, diphthongs, a per-phoneme
   * duration model and anticipatory lip rounding.
   */
  const VOW = ['AA', 'AE', 'AH', 'AO', 'AW', 'AY', 'EH', 'ER', 'EY', 'IH', 'IY', 'OW', 'OY', 'UH', 'UW'];
  const CON = ['B', 'CH', 'D', 'DH', 'F', 'G', 'HH', 'JH', 'K', 'L', 'M', 'N', 'NG', 'P', 'R', 'S', 'SH', 'T', 'TH', 'V', 'W', 'Y', 'Z', 'ZH'];
  const V_CODES = 'abcdefghijklmno', C_CODES = '0123456789pqrstuvwxyz!#$';
  const VOWEL_SET = new Set(VOW);
  let DICT = null, dictPromise = null;
  const USER_DICT = new Map();

  function decodePhones(code) {
    const out = [];
    for (let i = 0; i < code.length; i++) {
      const ch = code[i], lo = ch.toLowerCase();
      const vi = V_CODES.indexOf(lo);
      if (vi >= 0) {
        let st = ch !== lo ? 1 : 0;
        if (code[i + 1] === '^') { st = 2; i++; }
        out.push({ p: VOW[vi], s: st });
      } else {
        const ci = C_CODES.indexOf(ch);
        if (ci >= 0) out.push({ p: CON[ci], s: -1 });
      }
    }
    return out;
  }
  function parseArpabet(str) {
    return String(str).trim().split(/\s+/).map((t) => {
      const m = t.toUpperCase().match(/^([A-Z]+)([012])?$/);
      if (!m) return null;
      return VOWEL_SET.has(m[1]) ? { p: m[1], s: m[2] ? +m[2] : 0 } : { p: m[1], s: -1 };
    }).filter((x) => x && (VOWEL_SET.has(x.p) || CON.includes(x.p)));
  }

  /** Decode the bundled dictionary (cmudict.js) once; resolves to null if it isn't loaded. */
  function loadDictionary() {
    if (DICT) return Promise.resolve(DICT);
    if (dictPromise) return dictPromise;
    const src = typeof window !== 'undefined' && window.InterviewAvatarDict;
    if (!src || !src.gz || typeof DecompressionStream === 'undefined') return Promise.resolve(null);
    dictPromise = (async () => {
      const bin = Uint8Array.from(atob(src.gz), (c) => c.charCodeAt(0));
      const text = await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
      const map = new Map();
      for (const line of text.split('\n')) { const sp = line.indexOf(' '); if (sp > 0) map.set(line.slice(0, sp), line.slice(sp + 1)); }
      DICT = map;
      return map;
    })().catch((e) => { console.warn('[InterviewAvatar] dictionary failed to load:', e); return null; });
    return dictPromise;
  }

  function dictLookup(w) {
    if (USER_DICT.has(w)) return USER_DICT.get(w);
    const c = DICT && DICT.get(w);
    return c ? decodePhones(c) : null;
  }
  const VOICELESS = new Set(['P', 'T', 'K', 'F', 'TH']), SIBILANT = new Set(['S', 'Z', 'SH', 'ZH', 'CH', 'JH']);
  function lookupPhones(word) {
    const w = word.toLowerCase().replace(/’/g, "'");
    let r = dictLookup(w);
    if (r || !DICT) return r;
    // British spellings (Indian English uses them too): normalisation, colour, analyse, centre…
    const us = w.replace(/isation/, 'ization').replace(/ise(d|s|r|rs)?$/, 'ize$1').replace(/ising$/, 'izing').replace(/our(s|ed|ing|ful)?$/, 'or$1')
      .replace(/yse(d|s)?$/, 'yze$1').replace(/tre(s)?$/, 'ter$1').replace(/ogue$/, 'og').replace(/lled$/, 'led').replace(/lling$/, 'ling');
    if (us !== w && (r = dictLookup(us))) return r;
    const last = (b) => b[b.length - 1].p;
    const base = (stem, tail) => { const b = dictLookup(stem); return b ? b.concat(tail(b)) : null; };
    const plural = (b) => parseArpabet(SIBILANT.has(last(b)) ? 'IH0 Z' : VOICELESS.has(last(b)) ? 'S' : 'Z');
    const past = (b) => parseArpabet(last(b) === 'T' || last(b) === 'D' ? 'IH0 D' : VOICELESS.has(last(b)) ? 'T' : 'D');
    const tries = [];
    if (w.endsWith("'s")) tries.push([w.slice(0, -2), plural]);
    if (w.endsWith('ies')) tries.push([w.slice(0, -3) + 'y', plural]);
    if (w.endsWith('es')) tries.push([w.slice(0, -2), plural]);
    if (w.endsWith('s')) tries.push([w.slice(0, -1), plural]);
    if (w.endsWith('ed')) tries.push([w.slice(0, -2), past], [w.slice(0, -1), past]);
    if (w.endsWith('ing')) tries.push([w.slice(0, -3), () => parseArpabet('IH0 NG')], [w.slice(0, -3) + 'e', () => parseArpabet('IH0 NG')]);
    if (w.endsWith('ly')) tries.push([w.slice(0, -2), () => parseArpabet('L IY0')]);
    if (w.endsWith('er')) tries.push([w.slice(0, -2), () => parseArpabet('ER0')], [w.slice(0, -1), () => parseArpabet('ER0')]);
    if (w.endsWith('ness')) tries.push([w.slice(0, -4), () => parseArpabet('N AH0 S')]);
    if (w.endsWith('ment')) tries.push([w.slice(0, -4), () => parseArpabet('M AH0 N T')]);
    for (const [stem, tail] of tries) { r = stem.length > 1 && base(stem, tail); if (r) return r; }
    for (let i = w.length - 3; i >= 3; i--) { // compounds: "dataset" → "data" + "set"
      const a = dictLookup(w.slice(0, i)), b = dictLookup(w.slice(i));
      if (a && b) return a.concat(b);
    }
    return null;
  }

  const LETTERS = {
    A: 'EY1', B: 'B IY1', C: 'S IY1', D: 'D IY1', E: 'IY1', F: 'EH1 F', G: 'JH IY1', H: 'EY1 CH', I: 'AY1', J: 'JH EY1',
    K: 'K EY1', L: 'EH1 L', M: 'EH1 M', N: 'EH1 N', O: 'OW1', P: 'P IY1', Q: 'K Y UW1', R: 'AA1 R', S: 'EH1 S', T: 'T IY1',
    U: 'Y UW1', V: 'V IY1', W: 'D AH1 B AH0 L Y UW0', X: 'EH1 K S', Y: 'W AY1', Z: 'Z IY1',
  };
  function spellPhones(letters) {
    return letters.toUpperCase().split('').flatMap((c) => (LETTERS[c] ? parseArpabet(LETTERS[c]) : []));
  }
  function phonesForWord(word) {
    if (/^[A-Z]$/.test(word)) return spellPhones(word);                          // a single capital = letter name
    if (/^[A-Z]{2,6}s?$/.test(word)) {                                           // acronym: dictionary if known, else spelled
      const known = lookupPhones(word);
      if (known) return known;
      const pl = /s$/.test(word);
      const ph = spellPhones(pl ? word.slice(0, -1) : word);
      return pl ? ph.concat(parseArpabet('Z')) : ph;
    }
    return lookupPhones(word);
  }

  // phoneme → viseme (OVR set); diphthongs glide between two shapes
  const PH_VIS = {
    AA: 'aa', AE: 'aa', AH: 'aa', AO: 'O', AW: ['aa', 'U'], AY: ['aa', 'I'], EH: 'E', ER: 'RR', EY: ['E', 'I'], IH: 'I', IY: 'I',
    OW: ['O', 'U'], OY: ['O', 'I'], UH: 'U', UW: 'U',
    B: 'PP', CH: 'CH', D: 'DD', DH: 'TH', F: 'FF', G: 'kk', HH: null, JH: 'CH', K: 'kk', L: 'nn', M: 'PP', N: 'nn', NG: 'kk',
    P: 'PP', R: 'RR', S: 'SS', SH: 'CH', T: 'DD', TH: 'TH', V: 'FF', W: 'U', Y: 'I', Z: 'SS', ZH: 'CH',
  };
  // typical phoneme durations in seconds at a normal speaking rate (before stress / position adjustments)
  const DUR = {
    AA: 0.115, AE: 0.115, AH: 0.08, AO: 0.115, AW: 0.15, AY: 0.145, EH: 0.09, ER: 0.105, EY: 0.125, IH: 0.07, IY: 0.095,
    OW: 0.125, OY: 0.15, UH: 0.075, UW: 0.1, B: 0.06, CH: 0.095, D: 0.05, DH: 0.035, F: 0.08, G: 0.06, HH: 0.05, JH: 0.075,
    K: 0.065, L: 0.055, M: 0.065, N: 0.055, NG: 0.065, P: 0.07, R: 0.055, S: 0.095, SH: 0.095, T: 0.055, TH: 0.075, V: 0.055,
    W: 0.055, Y: 0.045, Z: 0.07, ZH: 0.075,
  };
  const FUNCTION_WORDS = new Set(('a an the to of and or in on at for from by with as is are was were be been am it its this that these those ' +
    'i you he she we they me my your our their us them do does did have has had can could will would should may might ' +
    'not no so if but than then there what how when where who which about into').split(' '));
  const SPEECH_SCALE = 1.16; // ≈170 words/min at rate 1, typical of desktop voices (per-voice calibration refines it)

  function pushPhones(ph, k, ampW, push) {
    for (let i = 0; i < ph.length; i++) {
      const { p, s } = ph[i];
      const vowel = s >= 0;
      let d = (DUR[p] || 0.07) * k;
      let amp = ampW;
      if (vowel) {
        d *= s === 1 ? 1.15 : s === 2 ? 0.95 : p === 'AH' ? 0.62 : 0.72;
        amp *= s === 1 ? 1 : s === 2 ? 0.88 : 0.66;
      }
      if (p === 'HH') { // breathy onset: the mouth already takes the next vowel's shape, lightly
        const nv = ph.slice(i + 1).find((x) => x.s >= 0);
        const vv = nv ? PH_VIS[nv.p] : 'E';
        push(Array.isArray(vv) ? vv[0] : vv, d, 0.45, 0);
        continue;
      }
      const vis = PH_VIS[p];
      let rnd = 0;
      if (!vowel && vis !== 'PP' && vis !== 'FF' && p !== 'W') { // anticipate rounding: "t" in "two", "sh" in "shoe"
        const nv = [ph[i + 1], ph[i + 2]].find((x) => x && x.s >= 0);
        if (nv && /^(UW|UH|OW|AO|OY)$/.test(nv.p)) rnd = 0.6;
      }
      if (p === 'Y' || p === 'W') amp *= 0.75;
      if (Array.isArray(vis)) { push(vis[0], d * 0.58, amp, 0); push(vis[1], d * 0.42, amp * 0.85, 0); }
      else push(vis, d, vis === 'PP' || vis === 'FF' ? 1 : amp, rnd);
    }
  }

  /* ------------------------------------------------------------- text normalisation
   * The voice and the lips must say the same words, so text is normalised once (numbers, currency,
   * ordinals, tech terms) and both the speech engine and the viseme planner use the result.
   */
  const LEXICON = {
    'NoSQL': 'No S Q L', 'MySQL': 'My S Q L', 'PostgreSQL': 'Postgres Q L', 'C++': 'C plus plus', 'C#': 'C sharp', '.NET': 'dot net',
    'Node.js': 'Node J S', 'Next.js': 'Next J S', 'React.js': 'React J S', 'Vue.js': 'View J S', 'e.g.': 'for example', 'i.e.': 'that is',
    'etc.': 'et cetera', 'vs.': 'versus', 'vs': 'versus', '&': 'and', 'w/': 'with', 'B.Tech': 'B Tech', 'M.Tech': 'M Tech',
    'Ph.D.': 'P H D', 'PhD': 'P H D', 'GitHub': 'Git Hub', 'DevOps': 'Dev Ops', 'OAuth': 'O Auth',
  };
  const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen',
    'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
  const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
  const u100 = (n) => (n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : ''));
  const u1000 = (n) => { const h = Math.floor(n / 100), r = n % 100; return (h ? ONES[h] + ' hundred' + (r ? ' ' : '') : '') + (r || !h ? u100(r) : ''); };
  function numberWords(n) {
    if (!isFinite(n)) return '';
    if (n === 0) return 'zero';
    const parts = [];
    for (const [v, name] of [[1e9, 'billion'], [1e6, 'million'], [1e3, 'thousand']]) if (n >= v) { parts.push(u1000(Math.floor(n / v)) + ' ' + name); n %= v; }
    if (n) parts.push(u1000(n));
    return parts.join(' ');
  }
  const yearWords = (n) => (n >= 2000 && n < 2010 ? numberWords(n) : u100(Math.floor(n / 100)) + ' ' + (n % 100 === 0 ? 'hundred' : n % 100 < 10 ? 'oh ' + ONES[n % 100] : u100(n % 100)));
  function ordinalWords(n) {
    const ws = numberWords(n).split(' '), l = ws.pop();
    const irr = { one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth' };
    return ws.concat(irr[l] || (l.endsWith('y') ? l.slice(0, -1) + 'ieth' : l + 'th')).join(' ');
  }
  const CURRENCY = { $: ['dollar', 'dollars'], '₹': ['rupee', 'rupees'], '€': ['euro', 'euros'], '£': ['pound', 'pounds'] };
  function sayToken(core) {
    let m;
    const num = (x) => parseInt(x.replace(/,/g, ''), 10);
    if ((m = core.match(/^([$₹€£])(\d[\d,]*)$/))) { const n = num(m[2]); return numberWords(n) + ' ' + CURRENCY[m[1]][n === 1 ? 0 : 1]; }
    if ((m = core.match(/^(\d[\d,]*)(\.\d+)?%$/))) return numberWords(num(m[1])) + (m[2] ? ' point ' + m[2].slice(1).split('').map((d) => ONES[+d]).join(' ') : '') + ' percent';
    if ((m = core.match(/^(\d+)(st|nd|rd|th)$/i))) return ordinalWords(+m[1]);
    if (/^\d{4}$/.test(core) && +core >= 1100 && +core < 2100) return yearWords(+core);
    if ((m = core.match(/^(\d[\d,]*)(\.(\d+))?$/))) return numberWords(num(m[1])) + (m[3] ? ' point ' + m[3].split('').map((d) => ONES[+d]).join(' ') : '');
    if (/^[A-Za-z]+(-[A-Za-z]+)+$/.test(core)) return core.replace(/-/g, ' ');
    if (/^[A-Za-z]{2,}\.[A-Za-z]{2,}$/.test(core)) return core.replace('.', ' dot ');
    return null;
  }
  /** Returns { spoken, map } where map links each spoken token back to the original text. */
  function normalizeForSpeech(text) {
    let spoken = '';
    const map = [];
    const re = /\S+|\s+/g;
    let m;
    while ((m = re.exec(text))) {
      const tk = m[0];
      if (/^\s+$/.test(tk)) { spoken += ' '; continue; }
      const lead = tk.match(/^[("'“‘\[]*/)[0];
      const rest = tk.slice(lead.length);
      const trail = rest.match(/[)"'”’\],;:!?]*$/)[0];
      let mid = rest.slice(0, rest.length - trail.length);
      let say = null, tail = '';
      if (LEXICON[mid] != null) say = LEXICON[mid];
      else if (mid.endsWith('.') && LEXICON[mid.slice(0, -1)] != null) { say = LEXICON[mid.slice(0, -1)]; tail = '.'; }
      else {
        const dot = /[^.]\.$/.test(mid) ? '.' : '';
        const core = dot ? mid.slice(0, -1) : mid;
        const r = sayToken(core);
        if (r != null) { say = r; tail = dot; }
      }
      const o0 = m.index + lead.length;
      const midLen = mid.length - (tail ? 1 : 0);
      spoken += lead;
      const s0 = spoken.length;
      spoken += say != null ? say : mid.slice(0, midLen);
      map.push({ o0, o1: o0 + midLen, s0, s1: spoken.length });
      spoken += (say != null ? tail : mid.slice(midLen)) + trail;
    }
    return { spoken: spoken.trim() === spoken ? spoken : spoken, map };
  }

  /** Build a viseme timeline for one (normalised) sentence. k scales all durations (1 = normal rate). */
  function planSpeech(spoken, map, k = 1) {
    map = map || [];
    const words = [], segs = [];
    let t = 0.04;
    const push = (v, d, amp = 1, rnd = 0) => {
      const last = segs[segs.length - 1];
      if (last && last.v === v && Math.abs(last.amp - amp) < 0.08 && last.rnd === rnd) last.t1 += d;
      else segs.push({ v, t0: t, t1: t + d, amp, rnd });
      t += d;
    };
    const re = /([A-Za-z0-9'’À-ɏ]+)|([.!?]+)|([,;:]|\s[-–—]\s|[–—])/g;
    const toks = [];
    let m;
    while ((m = re.exec(spoken))) toks.push(m);
    const nWords = toks.filter((x) => x[1]).length || 1;
    toks.forEach((m, ti) => {
      if (m[1]) {
        const word = m[1];
        const ent = map.find((e) => m.index >= e.s0 && m.index < e.s1);
        const next = toks[ti + 1];
        const final = !next || !!next[2];
        const fw = FUNCTION_WORDS.has(word.toLowerCase());
        const kk = k * (final ? 1.25 : fw ? 0.8 : 1);
        // no two words are articulated with the same energy; energy also eases off toward the end of a sentence
        const hv = Math.sin((words.length + 1) * 12.9898 + word.length * 78.233) * 43758.5453;
        const vary = (0.9 + 0.2 * (hv - Math.floor(hv))) * (1 - 0.1 * (words.length / nWords));
        const w = {
          text: word, charIndex: m.index, charLength: word.length, start: t, end: t, index: words.length, q: false,
          oIndex: ent ? ent.o0 : m.index, oLength: ent ? ent.o1 - ent.o0 : word.length,
        };
        const ph = phonesForWord(word);
        if (ph && ph.length) pushPhones(ph, kk, (fw ? 0.82 : 1) * vary, push);
        else { let vis = wordToVisemes(word); if (!vis.length) vis = ['E']; vis.forEach((v) => push(v, WEIGHT[v] * 0.072 * kk, (fw ? 0.82 : 1) * vary)); }
        w.end = t;
        segs[segs.length - 1].t1 += 0.012 * k;
        t += 0.012 * k;
        words.push(w);
      } else if (m[2]) {
        if (m[2].includes('?')) words.slice(-3).forEach((w) => (w.q = true));
        push('sil', 0.3 * k);
        segs[segs.length - 1].pause = true;
      } else { push('sil', 0.17 * k); segs[segs.length - 1].pause = true; }
    });
    push('sil', 0.06);
    return { text: spoken, words, segs, total: t };
  }

  function splitSentences(text) {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!clean) return [];
    const parts = [];
    const re = /[.!?]+["'”’)\]]*(?=\s|$)/g; // a sentence ends at punctuation followed by a space (so 99.9% and Node.js stay whole)
    let start = 0, m;
    while ((m = re.exec(clean))) {
      const end = m.index + m[0].length;
      if (m[0][0] === '.') {
        const head = clean.slice(Math.max(start, m.index - 6), m.index + 1);
        const next = clean.slice(end).trimStart();
        if (/(\b(e\.g|i\.e|etc|vs|dr|mr|mrs|ms|prof|inc|ltd|st|no|approx)\.$|(^|\s)[A-Za-z]\.$)/i.test(head)) continue; // abbreviation
        if (next && /^[a-z0-9]/.test(next)) continue;                                                          // lowercase continues
      }
      parts.push(clean.slice(start, end).trim());
      start = end;
    }
    if (start < clean.length) parts.push(clean.slice(start).trim());
    const out = [];
    for (let p of parts) {
      while (p.length > 220) {
        let cut = p.lastIndexOf(',', 200);
        if (cut < 60) cut = p.lastIndexOf(' ', 200);
        if (cut < 60) cut = 200;
        out.push(p.slice(0, cut + 1).trim());
        p = p.slice(cut + 1).trim();
      }
      if (p) out.push(p);
    }
    return out;
  }

  /** Break a sentence at its natural pauses (commas, semicolons, dashes) so a voice without word timing
   *  can be re-synchronised every clause. Very long clauses are split before a conjunction. */
  function splitClauses(sentence) {
    const pieces = sentence.replace(/([,;:])\s+/g, '$1\u0000').replace(/\s[-–—]\s/g, ' –\u0000').split('\u0000');
    const out = [];
    for (const p of pieces) {
      let ws = p.trim().split(/\s+/);
      while (ws.length > 14) {
        let cut = -1;
        const mid = Math.floor(ws.length / 2);
        for (let dd = 0; dd < mid - 3 && cut < 0; dd++) for (const j of [mid + dd, mid - dd]) {
          if (j > 3 && j < ws.length - 3 && /^(and|but|or|because|which|so|when|while|where|if)$/i.test(ws[j])) { cut = j; break; }
        }
        if (cut < 0) break;
        out.push(ws.slice(0, cut).join(' '));
        ws = ws.slice(cut);
      }
      out.push(ws.join(' '));
    }
    const merged = [];
    for (const p of out) { // fragments of one or two words stay with their neighbour
      if (merged.length && (p.split(/\s+/).length <= 2 || merged[merged.length - 1].split(/\s+/).length <= 2)) merged[merged.length - 1] += ' ' + p;
      else merged.push(p);
    }
    return merged.filter(Boolean);
  }

  function segParams(s) {
    const amp = s.amp == null ? 1 : s.amp;
    let p = s.v === 'PP' || s.v === 'FF' || Math.abs(amp - 1) < 1e-3 ? VISEMES[s.v] : mixParams(VISEMES.sil, VISEMES[s.v], Math.min(amp, 1.12));
    if (s.rnd) { p = Object.assign({}, p); p.round = Math.max(p.round, s.rnd * 0.8); p.wide = Math.min(p.wide, -0.15 * s.rnd); }
    return p;
  }

  /* Human articulation is not a slideshow of mouth shapes: each sound only controls the parts of the
   * mouth it physically needs (Cohen–Massaro dominance). Lips hold the vowel through t/d/n/k/s,
   * close fully for p/b/m, touch the teeth for f/v, and start forming the next vowel early. */
  const DOMINANCE = {
    //    jaw  wide round teeth tongue press tuck
    sil: [1.3, 1.3, 1.3, 1.3, 1.0, 1.0, 1.0],
    PP: [3.0, 0.6, 0.6, 1.0, 0.3, 9.0, 1.0],
    FF: [2.0, 0.6, 0.6, 3.0, 0.3, 1.0, 7.0],
    TH: [1.2, 0.4, 0.4, 2.0, 5.0, 0.5, 0.5],
    DD: [0.7, 0.25, 0.25, 0.6, 2.5, 0.3, 0.3],
    kk: [0.7, 0.25, 0.25, 0.5, 1.5, 0.3, 0.3],
    nn: [0.7, 0.25, 0.25, 0.5, 2.5, 0.3, 0.3],
    SS: [1.6, 0.8, 0.5, 2.0, 0.5, 0.4, 0.4],
    CH: [1.2, 1.4, 2.4, 1.5, 0.5, 0.4, 0.4],
    RR: [0.8, 0.9, 1.4, 0.5, 0.8, 0.3, 0.3],
    aa: [1.8, 1.0, 1.0, 1.0, 0.6, 0.5, 0.5],
    E: [1.6, 1.3, 1.0, 1.0, 0.6, 0.5, 0.5],
    I: [1.5, 1.5, 1.0, 1.0, 0.6, 0.5, 0.5],
    O: [1.6, 1.2, 1.8, 1.0, 0.6, 0.5, 0.5],
    U: [1.4, 1.3, 2.2, 1.0, 0.6, 0.5, 0.5],
  };
  const plateau = (t, s) => { const d = Math.max(1e-3, s.t1 - s.t0); return clamp(Math.min((t - s.t0) / (0.25 * d), (s.t1 - t) / (0.25 * d))); };

  /** Mouth parameters at time t+lead (anticipation), label = the sound being heard at t. */
  function sampleCoart(segs, t, cache, lead = 0.06) {
    if (!segs.length) return null;
    const find = (tt) => {
      let i = cache.i || 0;
      if (i >= segs.length || segs[i].t0 > tt) i = 0;
      while (i < segs.length - 1 && segs[i].t1 <= tt) i++;
      return i;
    };
    const th = t + 0.03;                                            // the sound reaching the ear this frame
    const li = find(th);
    const ta = t + lead;
    const i = find(ta);
    cache.i = li;
    const out = {}, ws = {};
    for (const k of KEYS) { out[k] = 0; ws[k] = 0; }
    for (let j = Math.max(0, i - 5); j <= Math.min(segs.length - 1, i + 5); j++) {
      const sg = segs[j];
      const d = sg.t1 - sg.t0, c = (sg.t0 + sg.t1) / 2;
      const x = Math.max(0, Math.abs(ta - c) - d * 0.3);           // full influence over the segment's core
      const fall = Math.exp(-Math.pow(x / (0.035 + 0.45 * d), 1.4));
      if (fall < 1e-3) continue;
      const pr = segParams(sg), D = DOMINANCE[sg.v] || DOMINANCE.sil;
      KEYS.forEach((k, ki) => { const w = D[ki] * fall; out[k] += w * pr[k]; ws[k] += w; });
    }
    for (const k of KEYS) out[k] = ws[k] > 0 ? out[k] / ws[k] : VISEMES.sil[k];
    const cur = segs[i];
    if (cur.v === 'PP') { const f = plateau(ta, cur); out.press = Math.max(out.press, f); out.jaw *= 1 - f; }      // lips must meet
    if (cur.v === 'FF') { const f = plateau(ta, cur); out.tuck = Math.max(out.tuck, f); out.teeth = Math.max(out.teeth, f); }
    const heard = segs[li];
    const ok = th >= heard.t0 && th <= heard.t1;
    return { params: out, label: ok ? heard.v : 'sil', pause: !!heard.pause && ok, stress: ok && heard.amp >= 0.99 && /^(aa|E|I|O|U)$/.test(heard.v) };
  }

  function sampleSegs(segs, t, cache) {
    if (!segs.length) return null;
    let i = cache.i || 0;
    if (i >= segs.length || segs[i].t0 > t) i = 0;
    while (i < segs.length - 1 && segs[i].t1 <= t) i++;
    cache.i = i;
    const s = segs[i];
    if (t < s.t0 || t > s.t1) return { params: VISEMES.sil, label: 'sil' };
    const into = (t - s.t0) / Math.max(1e-3, s.t1 - s.t0);
    const nx = segs[i + 1];
    const a = segParams(s);
    // co-articulation: start moving toward the next shape in the last 30% of a segment
    const params = nx && into > 0.7 ? mixParams(a, segParams(nx), ((into - 0.7) / 0.3) * 0.5) : a;
    return { params, label: s.v };
  }

  /* ------------------------------------------------------------------ looks */
  const PERSONAS = {
    meera: { name: 'Meera', skin: '#c08560', hair: '#0f0b0a', hairStyle: 'long', outfit: '#1e2a46', shirt: '#f3efe7', eyes: '#1a110c', glasses: false },
    arjun: { name: 'Arjun', skin: '#9c6a48', hair: '#0f0b0a', hairStyle: 'short', outfit: '#2f3b33', shirt: '#e8eef6', eyes: '#170f0a', glasses: true },
    kavya: { name: 'Kavya', skin: '#b07a58', hair: '#0f0b0a', hairStyle: 'bun', outfit: '#5a2232', shirt: '#fbf7f1', eyes: '#1a110c', glasses: false },
  };

  const HAIR = {
    short: {
      back: 'M 122 206 C 110 130 146 70 204 70 C 266 70 296 128 279 206 Z',
      front:
        'M 123 200 C 116 150 128 104 166 86 C 194 73 240 76 264 96 C 284 113 288 152 278 200 C 275 176 271 156 263 140 C 250 127 230 116 204 112 C 186 110 168 118 156 124 C 141 136 129 164 123 200 Z',
      strands: ['M 158 94 C 182 100 220 104 256 108', 'M 150 104 C 146 112 142 120 138 132'],
    },
    bun: {
      back: 'M 123 206 C 112 132 148 76 200 76 C 252 76 288 132 277 206 Z',
      extra: '<circle cx="200" cy="64" r="29"/>',
      front:
        'M 124 194 C 117 140 146 86 200 83 C 254 86 283 140 276 194 C 272 162 260 134 238 121 C 224 113 211 111 200 115 C 189 111 176 113 162 121 C 140 134 128 162 124 194 Z',
      strands: ['M 196 88 C 186 98 170 108 154 126', 'M 204 88 C 214 98 230 108 246 126'],
    },
    long: {
      back: 'M 200 70 C 130 70 102 124 104 202 C 106 266 98 320 82 376 C 118 390 162 386 178 366 L 222 366 C 238 386 282 390 318 376 C 302 320 294 266 296 202 C 298 124 270 70 200 70 Z',
      front: [
        'M 190 74 C 140 72 110 106 106 162 C 103 206 110 252 100 300 C 113 300 124 290 128 270 C 131 238 128 200 132 172 C 136 142 156 120 182 108 C 187 105 190 101 190 96 Z',
        'M 184 74 C 246 64 292 104 294 164 C 296 210 292 256 300 300 C 287 300 276 290 272 270 C 268 238 272 200 266 172 C 260 144 242 128 216 122 C 200 118 189 112 184 100 Z',
      ],
      strands: ['M 192 80 C 222 84 254 106 270 146', 'M 200 92 C 226 98 252 116 264 150', 'M 184 82 C 156 92 134 118 126 168', 'M 118 200 C 117 232 114 260 108 288', 'M 282 200 C 283 232 286 260 292 288'],
    },
  };

  const FACE = (cd) =>
    `M 200 98 C 246 98 273 132 273 184 C 273 224 263 256 243 277 C 229 291 214 ${n2(296 + cd)} 200 ${n2(296 + cd)} ` +
    `C 186 ${n2(296 + cd)} 171 291 157 277 C 137 256 127 224 127 184 C 127 132 154 98 200 98 Z`;
  const ALMOND = (cx, cy) =>
    `M ${cx - 13.5} ${cy} C ${cx - 9.5} ${cy - 8} ${cx + 9.5} ${cy - 8} ${cx + 13.5} ${cy} C ${cx + 9.5} ${cy + 6.8} ${cx - 9.5} ${cy + 6.8} ${cx - 13.5} ${cy} Z`;
  const BROW_L = 'M 150 176 C 156 166 172 160.5 190 164.5 C 192 165 192.2 169.5 190 170 C 174 167.5 161 169 152.5 178 C 151 179.3 149.3 177.6 150 176 Z';
  const EYE = { L: [172, 194], R: [228, 194] };
  const MOUTH = { cx: 200, cy: 256 };

  function buildSVG(uid, L) {
    const id = (s) => `${uid}-${s}`;
    const skin = L.skin, skinL = shade(skin, 0.13), skinS = shade(skin, -0.13), skinD = shade(skin, -0.3);
    const hair = L.hair, hairL = shade(hair, 0.25), hairD = shade(hair, -0.35);
    const suit = L.outfit, suitL = shade(suit, 0.12), suitD = shade(suit, -0.35);
    const shirt = L.shirt || '#f4f1ea', shirtS = shade(shirt, -0.12);
    const lips = L.lips || mix(shade(skin, -0.2), '#b0524d', 0.5);
    const lipsU = shade(lips, -0.16);
    const brow = L.brows || shade(hair, -0.05);
    const eyeC = L.eyes || '#3a2618';
    const hs = HAIR[L.hairStyle] || HAIR.short;
    const lashC = shade(hair, -0.5);

    const eye = (side) => {
      const [cx, cy] = EYE[side];
      return `
      <g class="ia-eye">
        <path d="${ALMOND(cx, cy)}" fill="#f7f3ee"/>
        <g clip-path="url(#${id('clip' + side)})">
          <g class="ia-iris">
            <circle r="6.8" fill="${eyeC}"/>
            <circle r="6.8" fill="none" stroke="${shade(eyeC, -0.5)}" stroke-width="1.2"/>
            <circle r="3.1" fill="#110b07"/>
            <circle cx="2.2" cy="-2.3" r="1.6" fill="#fff" opacity=".92"/>
          </g>
          <path d="M ${cx - 14} ${cy - 8} C ${cx - 6} ${cy - 4} ${cx + 6} ${cy - 4} ${cx + 14} ${cy - 8} L ${cx + 14} ${cy - 12} L ${cx - 14} ${cy - 12} Z" fill="#000" opacity=".10"/>
          <path class="ia-lid" fill="${skinS}"/>
        </g>
        <path class="ia-lash" fill="none" stroke="${lashC}" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M ${cx - 11} ${cy + 3.5} C ${cx - 5} ${cy + 7.6} ${cx + 5} ${cy + 7.6} ${cx + 11} ${cy + 3.5}" fill="none" stroke="${skinD}" stroke-width="1" opacity=".35"/>
        <path d="M ${cx - 12} ${cy - 9} C ${cx - 6} ${cy - 14} ${cx + 6} ${cy - 14.5} ${cx + 12.5} ${cy - 9.5}" fill="none" stroke="${skinD}" stroke-width="1.2" opacity=".35" stroke-linecap="round"/>
      </g>`;
    };

    const glasses = L.glasses
      ? `<g class="ia-glasses" fill="none" stroke="#1d1d22" stroke-width="2.6" stroke-linejoin="round">
           <rect x="151" y="180" width="42" height="28" rx="10" fill="#fff" fill-opacity=".07"/>
           <rect x="207" y="180" width="42" height="28" rx="10" fill="#fff" fill-opacity=".07"/>
           <path d="M 193 190 C 196 186 204 186 207 190"/>
           <path d="M 151 188 L 129 184"/><path d="M 249 188 L 271 184"/>
         </g>`
      : '';

    return `
<svg class="ia-svg" viewBox="10 30 380 410" preserveAspectRatio="xMidYMax meet" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(L.name || 'Interviewer')}, AI interviewer" style="width:100%;height:100%;display:block;overflow:visible">
  <defs>
    <radialGradient id="${id('face')}" cx="48%" cy="40%" r="64%">
      <stop offset="0" stop-color="${skinL}"/><stop offset=".62" stop-color="${skin}"/><stop offset="1" stop-color="${skinS}"/>
    </radialGradient>
    <linearGradient id="${id('neck')}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${skinD}"/><stop offset=".55" stop-color="${skinS}"/><stop offset="1" stop-color="${skin}"/>
    </linearGradient>
    <linearGradient id="${id('hair')}" gradientUnits="userSpaceOnUse" x1="170" y1="40" x2="250" y2="330">
      <stop offset="0" stop-color="${hairL}"/><stop offset=".55" stop-color="${hair}"/><stop offset="1" stop-color="${hairD}"/>
    </linearGradient>
    <linearGradient id="${id('suit')}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${suitL}"/><stop offset="1" stop-color="${suitD}"/>
    </linearGradient>
    <clipPath id="${id('clipL')}"><path d="${ALMOND(...EYE.L)}"/></clipPath>
    <clipPath id="${id('clipR')}"><path d="${ALMOND(...EYE.R)}"/></clipPath>
    <clipPath id="${id('mclip')}"><path class="ia-mclip"/></clipPath>
  </defs>
  <g class="ia-body">
    <g class="ia-headback">
      <path d="${hs.back}" fill="url(#${id('hair')})"/>
      ${hs.extra ? `<g fill="url(#${id('hair')})">${hs.extra}</g><path d="M 178 84 C 190 90 210 90 222 84" stroke="${hairD}" stroke-width="5" fill="none" stroke-linecap="round"/>` : ''}
    </g>
    <g class="ia-torso">
      <path d="M 173 240 L 173 384 L 227 384 L 227 240 Z" fill="url(#${id('neck')})"/>
      <path d="M 173 268 C 186 292 214 292 227 268 L 227 300 C 212 312 188 312 173 300 Z" fill="${skinD}" opacity=".35"/>
      <path d="M 146 334 C 158 329 168 327 176 326 L 200 368 L 224 326 C 232 327 242 329 254 334 L 248 440 L 152 440 Z" fill="${shirt}"/>
      <path d="M 24 440 C 28 382 70 350 142 336 L 174 328 L 200 410 L 226 328 L 258 336 C 330 350 372 382 376 440 Z" fill="url(#${id('suit')})"/>
      <path d="M 142 336 L 174 328 L 200 410 L 192 424 L 166 368 L 144 358 L 156 348 Z" fill="${suitD}" opacity=".55"/>
      <path d="M 258 336 L 226 328 L 200 410 L 208 424 L 234 368 L 256 358 L 244 348 Z" fill="${suitD}" opacity=".55"/>
      <path d="M 176 324 L 200 366 L 189 372 L 164 342 L 168 330 Z" fill="${shirt}" stroke="${shirtS}" stroke-width="1"/>
      <path d="M 224 324 L 200 366 L 211 372 L 236 342 L 232 330 Z" fill="${shirt}" stroke="${shirtS}" stroke-width="1"/>
      <path d="M 92 380 C 98 400 102 420 104 440" stroke="${suitD}" stroke-width="2" opacity=".35" fill="none"/>
      <path d="M 308 380 C 302 400 298 420 296 440" stroke="${suitD}" stroke-width="2" opacity=".35" fill="none"/>
    </g>
    <g class="ia-head">
      <ellipse cx="129" cy="207" rx="10.5" ry="18.5" fill="${skinS}"/>
      <ellipse cx="271" cy="207" rx="10.5" ry="18.5" fill="${skinS}"/>
      <path d="M 132 198 C 126 201 125 213 131 219" fill="none" stroke="${skinD}" stroke-width="1.6" opacity=".5"/>
      <path d="M 268 198 C 274 201 275 213 269 219" fill="none" stroke="${skinD}" stroke-width="1.6" opacity=".5"/>
      <path class="ia-face" fill="url(#${id('face')})"/>
      <ellipse class="ia-blush" cx="160" cy="240" rx="15" ry="8.5" fill="#d9665c" opacity=".14"/>
      <ellipse class="ia-blush" cx="240" cy="240" rx="15" ry="8.5" fill="#d9665c" opacity=".14"/>
      <path class="ia-fold ia-foldL" fill="none" stroke="${skinD}" stroke-width="1.5" stroke-linecap="round"/>
      <path class="ia-fold ia-foldR" fill="none" stroke="${skinD}" stroke-width="1.5" stroke-linecap="round"/>
      <g class="ia-nose">
        <path d="M 205 207 C 207 216 209 223 210 228" fill="none" stroke="${skinS}" stroke-width="2" opacity=".35" stroke-linecap="round"/>
        <ellipse cx="200" cy="229" rx="5" ry="3.4" fill="${skinL}" opacity=".45"/>
        <path d="M 190 231 C 192 237 196 238.6 200 238.6 C 204 238.6 208 237 210 231" fill="none" stroke="${skinD}" stroke-width="1.8" opacity=".5" stroke-linecap="round"/>
        <path d="M 192 230 C 188 231.5 187 235 190 237" fill="none" stroke="${skinD}" stroke-width="1.5" opacity=".45" stroke-linecap="round"/>
        <path d="M 208 230 C 212 231.5 213 235 210 237" fill="none" stroke="${skinD}" stroke-width="1.5" opacity=".45" stroke-linecap="round"/>
      </g>
      ${eye('L')}${eye('R')}
      <path class="ia-brow ia-browL" d="${BROW_L}" fill="${brow}"/>
      <path class="ia-brow ia-browR" d="${mirror(BROW_L)}" fill="${brow}"/>
      <g class="ia-mouth">
        <path class="ia-lips" fill="${lips}"/>
        <path class="ia-lipU" fill="${lipsU}"/>
        <path class="ia-inner" fill="#3a1417"/>
        <g clip-path="url(#${id('mclip')})">
          <ellipse class="ia-tongue" fill="#b8575a"/>
          <rect class="ia-teethL" fill="#e9e3da" rx="2"/>
          <rect class="ia-teethU" fill="#f7f4ee" rx="2.5"/>
        </g>
        <path class="ia-seam" fill="none" stroke="${shade(lips, -0.45)}" stroke-width="1.5" stroke-linecap="round"/>
        <ellipse class="ia-lipHL" fill="#fff" opacity=".16"/>
        <path class="ia-chin" fill="none" stroke="${skinS}" stroke-width="1.8" opacity=".35" stroke-linecap="round"/>
      </g>
      ${[].concat(hs.front).map((d) => `<path d="${d}" fill="url(#${id('hair')})"/>`).join('')}
      <g fill="none" stroke="${hairL}" stroke-width="1.6" opacity=".35" stroke-linecap="round">${hs.strands.map((d) => `<path d="${d}"/>`).join('')}</g>
      ${glasses}
    </g>
  </g>
</svg>`;
  }

  /* --------------------------------------------------------------- voices */
  function getVoices(timeout = 1500) {
    const synth = typeof window !== 'undefined' && window.speechSynthesis;
    if (!synth) return Promise.resolve([]);
    const v = synth.getVoices();
    if (v.length) return Promise.resolve(v);
    return new Promise((resolve) => {
      const done = () => { synth.removeEventListener('voiceschanged', done); resolve(synth.getVoices()); };
      synth.addEventListener('voiceschanged', done);
      setTimeout(done, timeout);
    });
  }
  function resolveVoice(voice, lang) {
    const synth = window.speechSynthesis;
    if (!synth) return null;
    if (voice && typeof voice === 'object') return voice;
    const all = synth.getVoices();
    if (typeof voice === 'string') {
      const hit = all.find((v) => v.name === voice || v.voiceURI === voice);
      if (hit) return hit;
    }
    const prefs = lang ? [lang] : ['en-IN', 'en-GB', 'en-US', 'en'];
    for (const p of prefs) {
      const local = all.find((v) => v.lang && v.lang.replace('_', '-').startsWith(p) && v.localService);
      if (local) return local;
      const any = all.find((v) => v.lang && v.lang.replace('_', '-').startsWith(p));
      if (any) return any;
    }
    return all[0] || null;
  }

  /* --------------------------------------------------------------- the avatar */
  const STATE_LOOK = {
    idle: { smile: 0.18, brow: 0, tilt: 0, open: 1 },
    speaking: { smile: 0.1, brow: 0, tilt: 0, open: 1 },
    listening: { smile: 0.26, brow: 0.18, tilt: 3.2, open: 1.04 },
    thinking: { smile: 0, brow: 0.1, tilt: -2.4, open: 0.88 },
  };
  const EXPRESSIONS = {
    neutral: { smile: 0, brow: 0 },
    warm: { smile: 0.45, brow: 0.1 },
    smile: { smile: 0.85, brow: 0.22 },
    curious: { smile: 0.12, brow: 0.6 },
  };
  const BABBLE = ['aa', 'DD', 'E', 'nn', 'O', 'kk', 'I', 'SS'];

  class InterviewAvatar extends EventTarget {
    /**
     * @param {HTMLElement|string} container element (or selector) the avatar fills
     * @param {object} [options] { persona, look, animate, voice, rate, pitch, lang }
     */
    constructor(container, options = {}) {
      super();
      if (typeof container === 'string') container = document.querySelector(container);
      if (!container) throw new Error('InterviewAvatar: container not found');
      this.container = container;
      this.options = Object.assign({ persona: 'meera', animate: true, voice: null, rate: 1, pitch: 1, lang: null }, options);
      this.uid = 'ia' + Math.random().toString(36).slice(2, 8);
      this.look = Object.assign({}, PERSONAS[this.options.persona] || PERSONAS.meera, options.look || {});
      this.state = 'idle';
      this.viseme = 'sil';
      this._driver = null;
      this._token = 0;
      this._calib = {};
      try { this._calib = JSON.parse(localStorage.getItem('interviewAvatar.voiceSpeed') || '{}') || {}; } catch (e) { this._calib = {}; }
      try { this._timingMem = JSON.parse(localStorage.getItem('interviewAvatar.voiceTiming') || '{}') || {}; } catch (e) { this._timingMem = {}; }
      this._syncOffset = 0;
      try { this._syncOffset = +(localStorage.getItem('interviewAvatar.syncOffset') || 0) || 0; } catch (e) { /* storage unavailable */ }
      if (options.syncOffset != null) this._syncOffset = +options.syncOffset || 0;
      this._m = Object.assign({}, VISEMES.sil);
      const t = nowS();
      this._st = {
        nextBlink: t + 1.2, blinkStart: -10, dbl: false, gaze: { x: 0, y: 0 }, gazeT: { x: 0, y: 0 }, nextSaccade: t + 0.8,
        nod: 0, nodVel: 0, nextNod: t + 3, talk: 0, tilt: 0, smile: 0.18, browL: 0, browR: 0, energy: 0, expr: null,
        lastEmph: 0, prevJawT: 0, micLevel: 0, open: 1,
      };
      this._reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      this._renderer = null;
      if (this.options.photo) this._makePhotoRenderer(this.options.photo);
      this._build();
      this._loop = this._loop.bind(this);
      if (this.options.animate) this._raf = requestAnimationFrame(this._loop);
      else this._update(0, t);
    }

    /* ---------- public API ---------- */

    /** Change appearance: a persona name ('meera' | 'arjun' | 'kavya') or a partial look object. */
    setLook(look) {
      if (typeof look === 'string') look = PERSONAS[look] || {};
      this.look = Object.assign({}, this.look, look);
      if (!this._renderer) this._build();
      if (!this.options.animate) this._update(0, nowS());
      return this;
    }

    /**
     * Use a photo instead of the illustrated face (needs interview-avatar-photo.js).
     * photo = { src, landmarks, width, height, name?, zoom?, focusY? } from make_face_rig.py; null = back to illustration.
     */
    setPhoto(photo) {
      if (this._renderer) { this._renderer.destroy(); this._renderer = null; }
      if (photo) this._makePhotoRenderer(photo);
      this._build();
      if (!this.options.animate) this._update(0, nowS());
      return this;
    }

    get isPhoto() { return !!this._renderer; }

    /** Speak text with the browser's speech engine, lip-synced. Resolves when finished or stopped. */
    async speak(text, opts = {}) {
      this.stop({ keepState: true });
      const token = ++this._token;
      const o = Object.assign({}, this.options, opts);
      let chunks = splitSentences(text);
      if (!chunks.length) return;
      await Promise.race([loadDictionary(), sleep(2500)]);
      if (token !== this._token) return;
      this._syncReported = false;
      try { const c = this._ctx(); if (c.state === 'suspended') c.resume().catch(() => {}); } catch (e) { /* no Web Audio */ }
      let parts = chunks;
      if (window.speechSynthesis && !o.silent) {
        const vs = await getVoices(1200);
        if (token !== this._token) return;
        if (!vs.length) { o.silent = true; this._warn('No speech voices are installed in this browser — showing lip sync without audio.'); }
        else if (this.voiceHasWordTiming(resolveVoice(o.voice, o.lang)) === false) parts = chunks.flatMap(splitClauses);
      }
      chunks = parts;
      this._setState('speaking');
      this._emit('start', { source: 'speech', text });
      for (let i = 0; i < chunks.length; i++) {
        if (token !== this._token) return;
        this._emit('sentence', { text: chunks[i], index: i, count: chunks.length });
        const r = await this._speakChunk(chunks[i], o, token);
        if (r === 'cancel' || token !== this._token) return;
      }
      this._finish(token);
    }

    /**
     * Play any audio and lip-sync to it.
     * @param {string|Blob|ArrayBuffer|HTMLMediaElement} src
     * @param {object} [opts] { cues, cueFormat:'rhubarb'|'arpabet'|'ipa', lead:seconds, volume }
     */
    async playAudio(src, opts = {}) {
      this.stop({ keepState: true });
      const token = ++this._token;
      const audio = src instanceof HTMLMediaElement ? src : new Audio();
      let objectUrl = null;
      if (!(src instanceof HTMLMediaElement)) {
        if (typeof src === 'string') { audio.src = src; if (/^https?:/i.test(src)) audio.crossOrigin = 'anonymous'; }
        else { objectUrl = URL.createObjectURL(src instanceof Blob ? src : new Blob([src])); audio.src = objectUrl; }
      }
      if (opts.volume != null) audio.volume = opts.volume;
      const cues = opts.cues ? normalizeCues(opts.cues, opts.cueFormat) : null;
      const lead = opts.lead ?? 0.06;
      let an = null, node = null;
      try {
        const ctx = this._ctx();
        if (ctx.state === 'suspended') await ctx.resume().catch(() => {});
        node = audio.__iaNode || (audio.__iaNode = ctx.createMediaElementSource(audio));
        an = ctx.createAnalyser();
        an.fftSize = 1024;
        an.smoothingTimeConstant = 0.35;
        node.connect(an);
        an.connect(ctx.destination);
      } catch (e) {
        this._warn('Web Audio unavailable, using approximate lip sync: ' + e.message);
      }
      const cache = {};
      const drv = { kind: 'audio', analyser: an, a: {}, audio };
      drv.sample = (t) => {
        const live = an ? this._delayLine(drv, this._analyse(an, drv.a), t) : null;
        if (cues) {
          const s = sampleCoart(cues, audio.currentTime - this._delay(), cache, lead);
          return s && { params: s.params, label: s.label, energy: live ? live.energy : s.params.jaw };
        }
        if (live) return live;
        if (audio.paused) return null;
        const v = BABBLE[Math.floor(nowS() * 8) % BABBLE.length];
        return { params: mixParams(VISEMES.sil, VISEMES[v], 0.6), label: v, energy: 0.5 };
      };
      this._driver = drv;
      this._setState('speaking');
      this._emit('start', { source: 'audio' });
      await new Promise((resolve) => {
        drv.cancel = () => { audio.pause(); resolve(); };
        audio.addEventListener('ended', resolve, { once: true });
        audio.addEventListener('error', () => { this._warn('Could not play that audio.'); resolve(); }, { once: true });
        const p = audio.play();
        if (p && p.catch) p.catch((e) => { this._warn('Audio playback blocked: ' + e.message); resolve(); });
      });
      try { an && an.disconnect(); node && node.disconnect(); } catch (e) { /* ignore */ }
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      if (token === this._token) this._finish(token);
    }

    /** Lip-sync to a live MediaStream (e.g. streamed TTS). monitor:true also plays it. Returns a detach function. */
    attachStream(stream, { monitor = false } = {}) {
      this.stop({ keepState: true });
      const ctx = this._ctx();
      ctx.resume && ctx.resume().catch(() => {});
      const src = ctx.createMediaStreamSource(stream);
      const an = ctx.createAnalyser();
      an.fftSize = 1024;
      an.smoothingTimeConstant = 0.35;
      src.connect(an);
      if (monitor) an.connect(ctx.destination);
      const detach = this.connectAnalyser(an);
      return () => { detach(); try { src.disconnect(); an.disconnect(); } catch (e) { /* ignore */ } };
    }

    /** Drive the mouth from an AnalyserNode you already have. Returns a detach function. */
    connectAnalyser(analyser) {
      this.stop({ keepState: true });
      const token = ++this._token;
      const drv = { kind: 'stream', a: {} };
      drv.sample = (t) => this._delayLine(drv, this._analyse(analyser, drv.a), t);
      drv.cancel = () => {};
      this._driver = drv;
      this._setState('speaking');
      this._emit('start', { source: 'stream' });
      return () => { if (this._driver === drv) { this._driver = null; this._finish(token); } };
    }

    /** Enter listening pose. With mic:true the avatar nods while the candidate talks (emits 'level'). */
    async listen({ mic = false } = {}) {
      this.stop({ keepState: true });
      this._setState('listening');
      if (!mic) return true;
      if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)) { this._warn('Microphone not supported here.'); return false; }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
        if (this.state !== 'listening') { stream.getTracks().forEach((t) => t.stop()); return false; }
        const ctx = this._ctx();
        ctx.resume && ctx.resume().catch(() => {});
        const src = ctx.createMediaStreamSource(stream);
        const an = ctx.createAnalyser();
        an.fftSize = 1024;
        src.connect(an);
        this._mic = { stream, src, an, buf: new Float32Array(an.fftSize) };
        return true;
      } catch (e) {
        this._warn('Microphone unavailable: ' + (e.message || e.name));
        return false;
      }
    }

    stopListening() {
      this._releaseMic();
      if (this.state === 'listening') this._setState('idle');
    }

    /** Thinking pose for ms milliseconds (eyes up, lips pursed). */
    async think(ms = 1200) {
      this.stop({ keepState: true });
      const token = ++this._token;
      this._setState('thinking');
      await sleep(ms);
      if (token === this._token && this.state === 'thinking') this._setState('idle');
    }

    /** Facial expression: 'smile' | 'warm' | 'curious' | 'neutral' or {smile, brow}, held for ms. */
    express(name, ms = 2500) {
      const e = typeof name === 'string' ? EXPRESSIONS[name] : name;
      if (!e) return this;
      this._st.expr = { smile: e.smile ?? 0, brow: e.brow ?? 0, until: nowS() + ms / 1000 };
      return this;
    }

    /** Hold one viseme briefly — handy for testing and tuning. */
    previewViseme(v, ms = 900) {
      if (!VISEMES[v]) return this;
      this.stop({ keepState: true });
      const until = nowS() + ms / 1000;
      const drv = { kind: 'preview', cancel: () => {} };
      drv.sample = (t) => {
        if (t > until) { if (this._driver === drv) this._driver = null; return null; }
        return { params: VISEMES[v], label: v, energy: 0 };
      };
      this._driver = drv;
      if (!this.options.animate) { this._m = Object.assign({}, VISEMES[v]); this._update(0, nowS()); }
      return this;
    }

    /** Stop speaking / playback / listening. */
    stop({ keepState = false } = {}) {
      this._token++;
      const d = this._driver;
      this._driver = null;
      if (d && d.cancel) d.cancel();
      if (window.speechSynthesis && (window.speechSynthesis.speaking || window.speechSynthesis.pending)) window.speechSynthesis.cancel();
      this._releaseMic();
      if (!keepState && this.state !== 'idle') { this._setState('idle'); this._emit('end', { stopped: true }); }
      return this;
    }

    destroy() {
      this.stop();
      if (this._renderer) { this._renderer.destroy(); this._renderer = null; }
      cancelAnimationFrame(this._raf);
      this._raf = null;
      if (this._audioCtx) this._audioCtx.close().catch(() => {});
      this.container.innerHTML = '';
    }

    /** Subscribe to an event; returns an unsubscribe function. */
    on(type, fn) {
      const h = (e) => fn(e.detail, e);
      this.addEventListener(type, h);
      return () => this.removeEventListener(type, h);
    }

    get mouth() { return Object.assign({}, this._m); }

    /** Shift lip timing (ms). + = mouth later (e.g. Bluetooth headphones delay the sound). Remembered in this browser. */
    setSyncOffset(ms) {
      this._syncOffset = clamp(+ms || 0, -400, 600);
      try { localStorage.setItem('interviewAvatar.syncOffset', String(this._syncOffset)); } catch (e) { /* storage unavailable */ }
      return this;
    }
    get syncOffset() { return this._syncOffset; }
    /** Audio delay reported by the output device (s), e.g. Bluetooth; 0 if unknown. */
    get deviceLatency() {
      const c = this._audioCtx;
      return c && c.state === 'running' ? Math.min(0.3, (c.outputLatency || 0) + (c.baseLatency || 0)) : 0;
    }
    _delay() { return this._syncOffset / 1000 + this.deviceLatency; }
    /** Has this voice been measured (speed + word timing) in this browser? */
    isVoiceCalibrated(voice = this.options.voice) {
      const v = typeof window !== 'undefined' && window.speechSynthesis ? resolveVoice(voice, this.options.lang) : null;
      const key = v ? v.voiceURI || v.name : 'none';
      return this._calib[key] != null && this._timingMem[key] != null;
    }

    /**
     * One-time silent voice check: speaks a short phrase at zero volume to learn the voice's speed and whether it
     * reports word timing. Call it from a click (browsers require a user gesture). Resolves { wordTiming, speed } or null.
     */
    async calibrateVoice(voice = this.options.voice) {
      const synth = window.speechSynthesis;
      if (!synth) return null;
      if (!(await getVoices(1200)).length) return null;
      await Promise.race([loadDictionary(), sleep(2500)]);
      const v = resolveVoice(voice, this.options.lang);
      const key = v ? v.voiceURI || v.name : 'none';
      const norm = normalizeForSpeech('This is a quick voice check, for perfect lip sync.');
      const plan = planSpeech(norm.spoken, norm.map, SPEECH_SCALE);
      return new Promise((resolve) => {
        const u = new SpeechSynthesisUtterance(norm.spoken);
        try { if (v) { u.voice = v; u.lang = v.lang; } } catch (e) { /* non-native voice object */ }
        u.volume = 0;
        u.rate = 1;
        let t0 = 0, bounds = 0, done = false, timer = null;
        const fin = (ok) => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          if (ok && t0) {
            this._calib[key] = clamp((nowS() - t0) / plan.total, 0.5, 2.2);
            this._timingMem[key] = bounds ? 'word' : 'estimated';
            try {
              localStorage.setItem('interviewAvatar.voiceSpeed', JSON.stringify(this._calib));
              localStorage.setItem('interviewAvatar.voiceTiming', JSON.stringify(this._timingMem));
            } catch (e) { /* storage unavailable */ }
          }
          resolve(ok && t0 ? { wordTiming: !!bounds, speed: this._calib[key], voice: v ? v.name : null } : null);
        };
        u.onstart = () => { t0 = nowS(); };
        u.onboundary = (e) => { if (!e.name || e.name === 'word') bounds++; };
        u.onend = () => fin(true);
        u.onerror = () => fin(false);
        timer = setTimeout(() => {                                   // no start within 3 s, or no end within 10 s more → give up
          if (!t0) { synth.cancel(); fin(false); } else timer = setTimeout(() => { synth.cancel(); fin(false); }, 10000);
        }, 3000);
        this._utterance = u;
        synth.speak(u);
      });
    }

    /** true if this voice reports word timing (exact sync), false if not, null if not known yet. */
    voiceHasWordTiming(voice) {
      if (!voice) return null;
      const m = this._timingMem[voice.voiceURI || voice.name];
      return m === 'word' ? true : m === 'estimated' ? false : voice.localService === false ? false : null;
    }

    /* ---------- internals ---------- */

    _emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }
    _warn(message) { this._emit('warning', { message }); if (typeof console !== 'undefined') console.warn('[InterviewAvatar]', message); }
    _setState(s) {
      if (this.state === s) return;
      const prev = this.state;
      this.state = s;
      this._emit('statechange', { state: s, previous: prev });
    }
    _finish(token) {
      if (token !== this._token) return;
      this._driver = null;
      this._setState('idle');
      this._emit('end', {});
    }
    _ctx() {
      if (!this._audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) throw new Error('Web Audio not supported');
        this._audioCtx = new AC();
      }
      return this._audioCtx;
    }
    _releaseMic() {
      if (!this._mic) return;
      try { this._mic.src.disconnect(); } catch (e) { /* ignore */ }
      this._mic.stream.getTracks().forEach((t) => t.stop());
      this._mic = null;
      this._st.micLevel = 0;
    }

    _speakChunk(text, o, token) {
      const synth = window.speechSynthesis;
      const voice = synth ? resolveVoice(o.voice, o.lang) : null;
      const key = voice ? voice.voiceURI || voice.name : 'none';
      // voices that report word timing are anchored on every word; the overall speed estimate (which includes
      // pauses) is only for voices that don't
      const calib = this._timingMem[key] === 'word' ? 1 : this._calib[key] || 1;
      const rate = o.rate || 1;
      const norm = normalizeForSpeech(text); // the voice and the lips use the same words
      const plan = planSpeech(norm.spoken, norm.map, (SPEECH_SCALE * calib) / rate);
      this._speedMem = this._speedMem || {};
      const drv = { kind: 'speech', plan, mode: 'wait', t0: 0, cache: {}, anchor: null, speed: this._speedMem[key] || 1, lastWord: -1, bounds: 0, silent: !synth || !!o.silent };
      const emitWord = (k) => {
        if (k <= drv.lastWord) return;
        drv.lastWord = k;
        const w = plan.words[k];
        this._emit('word', { index: k, word: text.substr(w.oIndex, w.oLength), spoken: w.text, charIndex: w.oIndex, charLength: w.oLength, sentence: text });
      };
      drv.sample = (t) => {
        if (drv.mode === 'wait') return null;
        t -= this._syncOffset / 1000 + (this.deviceLatency > 0.08 ? this.deviceLatency : 0);   // e.g. Bluetooth delays the sound
        let tt;
        if (drv.mode === 'boundary') {
          const w = plan.words[drv.anchor.k];
          tt = w.start + (t - drv.anchor.time) / drv.speed;
          const nw = plan.words[drv.anchor.k + 1];
          if (nw && tt >= nw.start) { // voice is a little slower than planned: hold the word's last shape briefly, then rest
            if (tt - nw.start < 0.12) tt = nw.start - 0.001;
            else return { params: VISEMES.sil, label: 'sil', energy: 0 };
          }
        } else {
          tt = t - drv.t0;
          while (drv.lastWord + 1 < plan.words.length && plan.words[drv.lastWord + 1].start <= tt) emitWord(drv.lastWord + 1);
        }
        if (tt > plan.total) {
          if (drv.mode === 'free' && !drv.silent) { // voice is slower than estimated — keep talking until onend
            const v = BABBLE[Math.floor(t * 8) % BABBLE.length];
            return { params: mixParams(VISEMES.sil, VISEMES[v], 0.55), label: v, energy: 0.4 };
          }
          return { params: VISEMES.sil, label: 'sil', energy: 0 };
        }
        const s = sampleCoart(plan.segs, tt, drv.cache, 0.06);
        const w = plan.words[Math.max(0, drv.lastWord)];
        return s && { params: s.params, label: s.label, energy: s.params.jaw, brow: w && w.q ? 0.55 : 0, pause: s.pause, stress: s.stress };
      };

      return new Promise((resolve) => {
        let started = false, done = false, timer = null;
        const finish = (reason) => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          if (started && drv.mode === 'free' && !drv.silent && plan.total > 0.8) {
            const ratio = (nowS() - drv.t0) / plan.total; // learn this voice's speed for next time
            this._calib[key] = clamp(calib * lerp(1, ratio, 0.9), 0.5, 2.2);
            try { localStorage.setItem('interviewAvatar.voiceSpeed', JSON.stringify(this._calib)); } catch (e) { /* storage unavailable */ }
          }
          if (drv.bounds > 2) this._speedMem[key] = drv.speed;
          if (started && !drv.silent && voice) {
            const mode = drv.bounds ? 'word' : 'estimated';
            if (this._timingMem[key] !== mode && (mode === 'word' || plan.words.length > 2)) {
              this._timingMem[key] = mode;
              try { localStorage.setItem('interviewAvatar.voiceTiming', JSON.stringify(this._timingMem)); } catch (e) { /* storage unavailable */ }
            }
          }
          if (started && !drv.silent && !this._syncReported) {
            this._syncReported = true;
            this._emit('sync', { mode: drv.bounds ? 'word' : 'estimated', voice: voice ? voice.name : null });
          }
          if (this._driver === drv) this._driver = null;
          resolve(reason);
        };
        const runSilent = (msg) => { // no audible voice: still animate so the UI isn't frozen
          if (msg) this._warn(msg);
          drv.silent = true;
          drv.mode = 'free';
          drv.t0 = nowS();
          started = true;
          setTimeout(() => finish('silent'), plan.total * 1000);
        };
        drv.cancel = () => finish('cancel');
        this._driver = drv;
        if (!synth) { runSilent('Speech synthesis is not available in this browser — showing lip sync without audio.'); return; }
        if (o.silent) { runSilent(); return; }

        const u = new SpeechSynthesisUtterance(norm.spoken);
        try { if (voice) { u.voice = voice; u.lang = voice.lang; } else if (o.lang) u.lang = o.lang; } catch (e) { /* non-native voice object */ }
        u.rate = rate;
        u.pitch = o.pitch ?? 1;
        u.volume = o.volume ?? 1;
        u.onstart = () => { if (drv.silent) return; started = true; drv.t0 = nowS(); if (drv.mode === 'wait') drv.mode = 'free'; };
        u.onboundary = (e) => {
          if (drv.silent || (e.name && e.name !== 'word')) return;
          const t = nowS();
          let k = plan.words.findIndex((w) => e.charIndex >= w.charIndex && e.charIndex < w.charIndex + w.charLength);
          if (k < 0) k = plan.words.findIndex((w) => w.charIndex >= e.charIndex);
          if (k < 0) return;
          if (!started) { started = true; drv.t0 = t; }
          if (drv.anchor && k > drv.anchor.k) {
            const planned = plan.words[k].start - plan.words[drv.anchor.k].start;
            if (planned > 0.05) drv.speed = clamp(lerp(drv.speed, (t - drv.anchor.time) / planned, 0.5), 0.55, 1.9);
          }
          drv.anchor = { k, time: t };
          drv.mode = 'boundary';
          drv.bounds++;
          emitWord(k);
        };
        u.onend = () => { if (!drv.silent) finish('end'); };
        u.onerror = (e) => {
          if (drv.silent) return;
          if (e.error === 'interrupted' || e.error === 'canceled') finish('cancel');
          else { o.silent = true; runSilent("The browser voice couldn't play (" + e.error + ') — showing lip sync without audio.'); }
        };
        this._utterance = u; // keep a reference: some browsers garbage-collect utterances mid-speech
        timer = setTimeout(() => {
          if (!started && !done) { drv.silent = true; o.silent = true; synth.cancel(); runSilent('No speech voice responded — showing lip sync without audio.'); }
        }, 2500);
        synth.speak(u);
      });
    }

    // live analysis happens before the sound leaves the speakers: hold results back by the audio delay
    _delayLine(drv, res, t) {
      const d = this._delay();
      if (d <= 0.005 || t == null) return res;
      const h = drv.hist || (drv.hist = []);
      h.push([t, res]);
      while (h.length > 1 && h[1][0] <= t - d) h.shift();
      return h[0][0] <= t - d ? h[0][1] : { params: VISEMES.sil, label: 'sil', energy: 0 };
    }

    _analyse(an, a) {
      const n = an.fftSize;
      if (!a.td || a.td.length !== n) { a.td = new Float32Array(n); a.fd = new Float32Array(an.frequencyBinCount); }
      an.getFloatTimeDomainData(a.td);
      let sum = 0;
      for (let i = 0; i < n; i++) sum += a.td[i] * a.td[i];
      const db = 20 * Math.log10(Math.sqrt(sum / n) + 1e-9);
      let lvl = clamp((db + 50) / 32);
      a.peak = Math.max(lvl, (a.peak ?? 0.5) * 0.998); // slow auto-gain
      lvl = clamp(lvl / Math.max(a.peak, 0.45));
      an.getFloatFrequencyData(a.fd);
      const hz = an.context.sampleRate / n;
      const band = (lo, hi) => {
        let s = 0;
        const e = Math.min(a.fd.length - 1, Math.ceil(hi / hz));
        for (let i = Math.max(1, Math.floor(lo / hz)); i <= e; i++) s += Math.pow(10, a.fd[i] / 10);
        return s;
      };
      const mid = band(350, 1100), high = band(1100, 3200), sib = band(3800, 9500), low = band(80, 350);
      const sibR = sib / (low + mid + high + sib + 1e-12);
      const f2 = high / (mid + high + 1e-12); // 2nd-formant proxy: high → spread lips (E/I), low → rounded (O/U)
      const f1 = mid / (low + mid + high + 1e-12); // 1st-formant proxy: high → open jaw (aa)
      let cn = 0, cd = 0;
      for (let i = Math.floor(200 / hz), e = Math.min(a.fd.length - 1, Math.ceil(4000 / hz)); i <= e; i++) { const pw = Math.pow(10, a.fd[i] / 10); cn += pw * i * hz; cd += pw; }
      const cen = cn / (cd + 1e-12); // spectral centroid (Hz)
      a.feat = { lvl, sibR, f1, f2, cen };
      let p;
      if (lvl < 0.07) {
        a.press = a.prev > 0.3 ? 1 : (a.press || 0) * 0.85; // abrupt stop → brief lip closure (p/b/m)
        p = mixParams(VISEMES.sil, VISEMES.PP, a.press);
      } else if (sibR > 0.4) {
        p = mixParams(VISEMES.sil, VISEMES.SS, clamp(0.6 + lvl));
      } else {
        a.press = 0;
        const round = Math.max(clamp((0.28 - f2) * 3.4), clamp((780 - cen) / 320));
        const wide = clamp((f2 - 0.36) * 2.2 - 0.3 * round, -0.4, 0.7);
        const jaw = clamp(Math.pow(lvl, 0.85) * (0.35 + 0.65 * clamp((f1 - 0.15) / 0.45)) * (1 - 0.3 * round));
        p = { jaw, wide, round, teeth: clamp(0.25 + wide * 0.7 + (1 - jaw) * 0.2), tongue: 0.1, press: 0, tuck: 0 };
      }
      a.prev = lvl;
      return { params: p, label: nearestViseme(p), energy: lvl };
    }

    _makePhotoRenderer(photo) {
      const PR = InterviewAvatar.PhotoRenderer;
      if (!PR) { this._warn('Photo mode needs interview-avatar-photo.js — showing the illustrated avatar.'); return; }
      try {
        this._renderer = new PR(photo);
        if (photo.name) this.look = Object.assign({}, this.look, { name: photo.name });
      } catch (e) {
        this._renderer = null;
        this._warn('Photo mode unavailable (' + e.message + ') — showing the illustrated avatar.');
      }
    }

    _build() {
      if (this._renderer) {
        this._el = null;
        try {
          this._renderer.mount(this.container, this);
          return;
        } catch (e) {
          this._warn('Photo mode unavailable (' + e.message + ') — showing the illustrated avatar.');
          this._renderer = null;
        }
      }
      this.container.innerHTML = buildSVG(this.uid, this.look);
      const q = (s) => this.container.querySelector(s);
      const qa = (s) => [...this.container.querySelectorAll(s)];
      this._el = {
        body: q('.ia-body'), head: q('.ia-head'), headBack: q('.ia-headback'), torso: q('.ia-torso'), face: q('.ia-face'),
        lips: q('.ia-lips'), lipU: q('.ia-lipU'), inner: q('.ia-inner'), mclip: q('.ia-mclip'), teethU: q('.ia-teethU'),
        teethL: q('.ia-teethL'), tongue: q('.ia-tongue'), seam: q('.ia-seam'), lipHL: q('.ia-lipHL'), chin: q('.ia-chin'),
        foldL: q('.ia-foldL'), foldR: q('.ia-foldR'), blush: qa('.ia-blush'),
        eyes: qa('.ia-eye').map((g, i) => ({ iris: g.querySelector('.ia-iris'), lid: g.querySelector('.ia-lid'), lash: g.querySelector('.ia-lash'), c: i ? EYE.R : EYE.L })),
        browL: q('.ia-browL'), browR: q('.ia-browR'),
      };
    }

    _loop() {
      const t = nowS();
      const dt = clamp(t - (this._lastT ?? t), 0, 0.1);
      this._lastT = t;
      try { this._update(dt, t); } catch (e) { if (!this._errLogged) { this._errLogged = true; console.error('[InterviewAvatar]', e); } }
      if (this._raf) this._raf = requestAnimationFrame(this._loop);
    }

    _update(dt, t) {
      const st = this._st, m = this._m, look = STATE_LOOK[this.state] || STATE_LOOK.idle;
      const amp = this._reduced ? 0.35 : 1;

      // 1. mouth target from the active driver
      let target = this.state === 'thinking' ? THINK_MOUTH : VISEMES.sil, energy = 0, label = 'sil', browBoost = 0;
      const d = this._driver;
      if (d) {
        const s = d.sample(t);
        if (s) {
          target = s.params; energy = s.energy ?? s.params.jaw; label = s.label || nearestViseme(s.params); browBoost = s.brow || 0;
          // people tend to blink at pauses, and lift their brows on some stressed words
          if (s.pause && !st.inPause && t - st.blinkStart > 0.9 && Math.random() < 0.55) st.blinkStart = t + 0.04;
          st.inPause = !!s.pause;
          if (s.stress && !st.inStress && Math.random() < 0.22) st.browPulse = 0.28 + Math.random() * 0.2;
          st.inStress = !!s.stress;
        }
      }
      for (const k of KEYS) {
        const rate = k === 'press' ? 34 : k === 'jaw' ? 24 : 20;
        m[k] += (target[k] - m[k]) * (dt ? ease(dt, rate) : 1);
      }
      if (label !== this.viseme) { this.viseme = label; this._emit('viseme', { viseme: label }); }

      // 2. expression
      if (st.expr && t > st.expr.until) st.expr = null;
      const talkSmile = this.state === 'speaking' ? 0.07 * noise(t * 0.33 + 5.0) : 0;       // expression drifts while talking
      const smileT = (st.expr ? Math.max(st.expr.smile, look.smile) : look.smile) + talkSmile;
      st.smile += (smileT * (1 - 0.6 * m.jaw) - st.smile) * ease(dt, 5);
      st.energy += (energy - st.energy) * ease(dt, 6);

      // emphasis → small nod
      if (target.jaw > 0.6 && st.prevJawT <= 0.6 && t - st.lastEmph > 0.7 && this.state === 'speaking') {
        st.nodVel += 14 + Math.random() * 10;
        st.lastEmph = t;
      }
      st.prevJawT = target.jaw;

      // listening: nod while the candidate talks (or occasionally without a mic)
      if (this._mic) {
        const b = this._mic.buf;
        this._mic.an.getFloatTimeDomainData(b);
        let s = 0;
        for (let i = 0; i < b.length; i++) s += b[i] * b[i];
        const lvl = clamp((20 * Math.log10(Math.sqrt(s / b.length) + 1e-9) + 55) / 35);
        st.micLevel += (lvl - st.micLevel) * ease(dt, 12);
        this._emit('level', { level: st.micLevel });
        if (st.micLevel > 0.25) st.talk += dt;
      }
      if (this.state === 'listening' && t > st.nextNod) {
        const talking = this._mic ? st.talk > 1.0 : true;
        if (talking) {
          st.nodVel += 26 + Math.random() * 12;
          st.talk = 0;
          st.nextNod = t + (this._mic ? 2.2 : 4) + Math.random() * 3;
        }
      }
      // nod spring
      st.nodVel += (-st.nod * 95 - st.nodVel * 13) * dt;
      st.nod += st.nodVel * dt;

      // 3. eyes: blinks + saccades
      if (t >= st.nextBlink) {
        st.blinkStart = t;
        st.nextBlink = st.dbl ? t + 0.36 : t + 2.2 + Math.random() * 3.8;
        st.dbl = !st.dbl && Math.random() < 0.15;
      }
      const bt = t - st.blinkStart, sm = (x) => x * x * (3 - 2 * x);
      const closure = bt < 0 || bt > 0.28 ? 0 : bt < 0.075 ? sm(bt / 0.075) : bt < 0.13 ? 1 : 1 - sm((bt - 0.13) / 0.15);
      st.open += (look.open * (1 - 0.14 * st.smile) - st.open) * ease(dt, 8);
      const openness = clamp(st.open * (1 - closure), 0, 1.08);

      if (this.state === 'thinking') { st.gazeT.x = -3.4; st.gazeT.y = -3.2; }
      else if (t >= st.nextSaccade) {
        const r = this.state === 'speaking' ? 1.8 : this.state === 'listening' ? 1.2 : 3;
        st.gazeT.x = (Math.random() - 0.5) * 2 * r;
        st.gazeT.y = (Math.random() - 0.5) * r * 0.6;
        st.nextSaccade = t + 0.7 + Math.random() * 2.4;
        if (Math.random() < 0.25 && t - st.blinkStart > 1) st.blinkStart = t;
      }
      st.gaze.x += (st.gazeT.x - st.gaze.x) * ease(dt, 22);
      st.gaze.y += (st.gazeT.y - st.gaze.y) * ease(dt, 22);

      // 4. brows
      st.browPulse = (st.browPulse || 0) * Math.exp(-dt * 2.5);
      const browBase = Math.max(look.brow, st.expr ? st.expr.brow : 0) + browBoost + st.energy * 0.12 + st.browPulse;
      const think = this.state === 'thinking' ? 1 : 0;
      st.browL += (browBase + think * 0.45 - st.browL) * ease(dt, 7);
      st.browR += (browBase - think * 0.05 - st.browR) * ease(dt, 7);

      // 5. head + body
      st.tilt += (look.tilt - st.tilt) * ease(dt, 3);
      const rot = (noise(t * 0.55) * 1.3 + st.energy * noise(t * 1.7 + 3.1) * 2.2) * amp + st.tilt;
      const dx = noise(t * 0.4 + 9) * 1.6 * amp;
      const dy = Math.sin(t * 1.6) * 0.5 * amp + st.nod;
      const breath = Math.sin(t * 1.25) * 0.9 * amp;

      this._render(m, { rot, dx, dy, breath, openness, gaze: st.gaze, browL: st.browL, browR: st.browR, smile: st.smile, nod: st.nod });
    }

    _render(m, s) {
      if (this._renderer) { this._renderer.render(m, s); return; }
      const e = this._el;
      if (!e) return;
      e.body.setAttribute('transform', `translate(0 ${n2(s.breath)})`);
      const headT = `translate(${n2(s.dx)} ${n2(s.dy)}) rotate(${n2(s.rot)} 200 320)`;
      e.head.setAttribute('transform', headT);
      e.headBack.setAttribute('transform', headT);
      e.face.setAttribute('d', FACE(m.jaw * 5 * (1 - m.press)));

      // eyes
      for (const eye of e.eyes) {
        const [cx, cy] = eye.c;
        eye.iris.setAttribute('transform', `translate(${n2(cx + s.gaze.x)} ${n2(cy + s.gaze.y + 0.3 * s.nod)})`);
        const edge = cy + 5.1 - 11.6 * s.openness + s.gaze.y * 0.35;
        const c = n2(cy + (edge - cy) / 0.75);
        eye.lid.setAttribute('d', `M ${cx - 17} ${cy - 16} L ${cx + 17} ${cy - 16} L ${cx + 17} ${cy} L ${cx + 13.5} ${cy} C ${cx + 9.5} ${c} ${cx - 9.5} ${c} ${cx - 13.5} ${cy} L ${cx - 17} ${cy} Z`);
        eye.lash.setAttribute('d', `M ${cx - 14.5} ${cy + 0.6} C ${cx - 9.5} ${c} ${cx + 9.5} ${c} ${cx + 14.5} ${cy - 0.6}`);
      }
      e.browL.setAttribute('transform', `translate(0 ${n2(-s.browL * 5)}) rotate(${n2(-s.browL * 2)} 170 170)`);
      e.browR.setAttribute('transform', `translate(0 ${n2(-s.browR * 5)}) rotate(${n2(s.browR * 2)} 230 170)`);
      for (const b of e.blush) b.setAttribute('opacity', n2(0.1 + 0.16 * s.smile));

      // mouth
      const { cx, cy } = MOUTH;
      const sm = s.smile;
      const w = 44 * (1 + 0.3 * m.wide - 0.36 * m.round + 0.12 * sm) * (1 - 0.05 * m.press);
      const hw = w / 2;
      const open = 24 * m.jaw * (1 - 0.92 * m.press);
      const cy0 = cy - 3.2 * sm;
      const upIn = cy - open * 0.25 - 0.6 * sm;
      const loIn = cy + open * 0.75 * (1 - 0.65 * m.tuck);
      const upT = 5 * (1 - 0.3 * m.press) + 1.6 * m.round - 0.6 * m.wide;
      const loT = 6.8 * (1 - 0.25 * m.press) + 1.8 * m.round - 0.8 * m.wide - 2.2 * m.tuck;
      const ihw = hw * (0.9 - 0.18 * m.round);
      const a = ihw * (0.42 + 0.58 * m.round);
      const cY = (target) => n2((target - 0.25 * cy0) / 0.75);
      const upC = cY(upIn), loC = cY(loIn);
      const Lx = n2(cx - hw), Rx = n2(cx + hw), Li = n2(cx - ihw), Ri = n2(cx + ihw);
      const inner = `M ${Li} ${n2(cy0)} C ${n2(cx - a)} ${upC} ${n2(cx + a)} ${upC} ${Ri} ${n2(cy0)} C ${n2(cx + a)} ${loC} ${n2(cx - a)} ${loC} ${Li} ${n2(cy0)} Z`;
      const peakY = upIn - upT - 0.8 * (1 - 0.5 * m.round), dipY = upIn - upT + 1.6 * (1 - 0.6 * m.round), rise = cy0 - peakY;
      const upper =
        `M ${Lx} ${n2(cy0)} C ${n2(cx - hw + 0.12 * w)} ${n2(cy0 - 0.4 * rise)} ${n2(cx - 0.3 * w)} ${n2(peakY)} ${n2(cx - 0.16 * w)} ${n2(peakY)} ` +
        `Q ${n2(cx - 0.07 * w)} ${n2(peakY - 0.2)} ${cx} ${n2(dipY)} Q ${n2(cx + 0.07 * w)} ${n2(peakY - 0.2)} ${n2(cx + 0.16 * w)} ${n2(peakY)} ` +
        `C ${n2(cx + 0.3 * w)} ${n2(peakY)} ${n2(cx + hw - 0.12 * w)} ${n2(cy0 - 0.4 * rise)} ${Rx} ${n2(cy0)}`;
      const loOut = loIn + loT, drop = loOut - cy0;
      const lower =
        `C ${n2(cx + hw - 0.06 * w)} ${n2(cy0 + 0.6 * drop)} ${n2(cx + 0.3 * w)} ${n2(loOut)} ${cx} ${n2(loOut)} ` +
        `C ${n2(cx - 0.3 * w)} ${n2(loOut)} ${n2(cx - hw + 0.06 * w)} ${n2(cy0 + 0.6 * drop)} ${Lx} ${n2(cy0)} Z`;
      e.lips.setAttribute('d', upper + ' ' + lower);
      e.lipU.setAttribute('d', `${upper} L ${Ri} ${n2(cy0)} C ${n2(cx + a)} ${upC} ${n2(cx - a)} ${upC} ${Li} ${n2(cy0)} Z`);
      e.inner.setAttribute('d', inner);
      e.mclip.setAttribute('d', inner);
      e.seam.setAttribute('d', `M ${n2(cx - ihw - 1)} ${n2(cy0)} C ${n2(cx - a)} ${upC} ${n2(cx + a)} ${upC} ${n2(cx + ihw + 1)} ${n2(cy0)}`);
      const tw = ihw * 1.56;
      setRect(e.teethU, cx - tw / 2, upIn - 7, tw, 7 + 1.5 + 5.5 * m.teeth);
      setRect(e.teethL, cx - tw * 0.42, loIn - 1.2 - 3 * m.teeth, tw * 0.84, 9);
      e.teethL.setAttribute('opacity', n2(0.4 + 0.6 * m.teeth));
      e.tongue.setAttribute('cx', cx);
      e.tongue.setAttribute('cy', n2(loIn - 1 - m.tongue * open * 0.45));
      e.tongue.setAttribute('rx', n2(ihw * 0.62));
      e.tongue.setAttribute('ry', n2(5 + 2 * m.jaw));
      e.lipHL.setAttribute('cx', cx);
      e.lipHL.setAttribute('cy', n2(loIn + loT * 0.45));
      e.lipHL.setAttribute('rx', n2(w * 0.17));
      e.lipHL.setAttribute('ry', n2(Math.max(0.5, loT * 0.2)));
      e.chin.setAttribute('d', `M ${cx - 8} ${n2(loOut + 6)} Q ${cx} ${n2(loOut + 9)} ${cx + 8} ${n2(loOut + 6)}`);
      e.foldL.setAttribute('d', `M 184 236 C ${n2(Lx - 9)} ${n2(cy0 - 9)} ${n2(Lx - 8)} ${n2(cy0 - 1)} ${n2(Lx - 4)} ${n2(cy0 + 7)}`);
      e.foldR.setAttribute('d', `M 216 236 C ${n2(Rx + 9)} ${n2(cy0 - 9)} ${n2(Rx + 8)} ${n2(cy0 - 1)} ${n2(Rx + 4)} ${n2(cy0 + 7)}`);
      const fo = n2(0.02 + 0.26 * Math.max(0, s.smile - 0.15) + 0.06 * m.jaw);
      e.foldL.setAttribute('opacity', fo);
      e.foldR.setAttribute('opacity', fo);
    }
  }

  function setRect(r, x, y, w, h) {
    r.setAttribute('x', n2(x));
    r.setAttribute('y', n2(y));
    r.setAttribute('width', n2(Math.max(0, w)));
    r.setAttribute('height', n2(Math.max(0, h)));
  }

  InterviewAvatar.VISEMES = VISEMES;
  InterviewAvatar.VISEME_NAMES = VISEME_NAMES;
  InterviewAvatar.PERSONAS = PERSONAS;
  InterviewAvatar.HAIR_STYLES = Object.keys(HAIR);
  /** Viseme timeline for text (normalised as it will be spoken). k scales durations. */
  InterviewAvatar.planSpeech = (text, k = 1) => { const n = normalizeForSpeech(text); return planSpeech(n.spoken, n.map, SPEECH_SCALE * k); };
  InterviewAvatar.textToVisemes = (text) => InterviewAvatar.planSpeech(text).segs.filter((x) => x.v !== 'sil').map((x) => x.v);
  /** Phonemes (ARPAbet) for each word, as the planner sees them — handy for checking pronunciation. */
  InterviewAvatar.phonemize = (text) => normalizeForSpeech(text).spoken.split(/[^A-Za-z0-9'’]+/).filter(Boolean)
    .map((w) => ({ word: w, phonemes: (phonesForWord(w) || []).map((x) => x.p + (x.s >= 0 ? x.s : '')).join(' ') || null }));
  InterviewAvatar.normalizeForSpeech = (text) => normalizeForSpeech(text).spoken;
  InterviewAvatar.loadDictionary = loadDictionary;
  InterviewAvatar._internals = { sampleCoart, sampleSegs, segParams, KEYS }; // for tests / tooling
  InterviewAvatar.LEXICON = LEXICON;   // add spoken forms, e.g. LEXICON['K8s'] = 'Kubernetes'
  /** Add or override a pronunciation: addPronunciation('Kubernetes', 'K UW2 B ER0 N EH1 T IY0 Z') */
  InterviewAvatar.addPronunciation = (word, arpabet) => USER_DICT.set(String(word).toLowerCase(), parseArpabet(arpabet));
  InterviewAvatar.normalizeCues = normalizeCues;
  InterviewAvatar.getVoices = getVoices;
  InterviewAvatar.version = '1.0.0';
  return InterviewAvatar;
});
