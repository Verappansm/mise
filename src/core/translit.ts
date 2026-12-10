// Type Latin, get Malayalam. A phonetic scheme close to what Malayalam writers
// already type in chat (Mozhi-style), plus a small dictionary that ranks known
// words first and offers a gloss. More scripts plug in as further tables.

const VOWELS: [string, string, string][] = [
  // latin, independent, sign
  ['aa', 'ആ', 'ാ'], ['ai', 'ഐ', 'ൈ'], ['au', 'ഔ', 'ൗ'], ['ee', 'ഈ', 'ീ'], ['ii', 'ഈ', 'ീ'],
  ['oo', 'ഊ', 'ൂ'], ['uu', 'ഊ', 'ൂ'], ['ae', 'ഏ', 'േ'], ['E', 'ഏ', 'േ'], ['O', 'ഓ', 'ോ'],
  ['a', 'അ', ''], ['i', 'ഇ', 'ി'], ['u', 'ഉ', 'ു'], ['e', 'എ', 'െ'], ['o', 'ഒ', 'ൊ'], ['R', 'ഋ', 'ൃ'],
];

const CONSONANTS: [string, string][] = [
  ['chh', 'ഛ'], ['nj', 'ഞ'], ['ng', 'ങ'], ['kh', 'ഖ'], ['gh', 'ഘ'], ['ch', 'ച'], ['jh', 'ഝ'],
  ['th', 'ത'], ['dh', 'ധ'], ['Th', 'ഠ'], ['Dh', 'ഢ'], ['ph', 'ഫ'], ['bh', 'ഭ'], ['zh', 'ഴ'], ['sh', 'ശ'],
  ['k', 'ക'], ['g', 'ഗ'], ['j', 'ജ'], ['t', 'ട'], ['T', 'ട'], ['d', 'ദ'], ['D', 'ഡ'], ['n', 'ന'], ['N', 'ണ'],
  ['p', 'പ'], ['f', 'ഫ'], ['b', 'ബ'], ['m', 'മ'], ['y', 'യ'], ['r', 'ര'], ['l', 'ല'], ['L', 'ള'],
  ['v', 'വ'], ['w', 'വ'], ['S', 'ഷ'], ['s', 'സ'], ['h', 'ഹ'], ['x', 'ക്സ'], ['z', 'സ'], ['c', 'ക'], ['q', 'ക'],
];

const CHILLU: Record<string, string> = { 'ന': 'ൻ', 'ര': 'ർ', 'ല': 'ൽ', 'ള': 'ൾ', 'ണ': 'ൺ' };
const VIRAMA = '്';

export const DICTIONARY: Record<string, { ml: string; gloss: string }[]> = {
  yaathra: [{ ml: 'യാത്ര', gloss: 'journey, trip' }],
  yathra: [{ ml: 'യാത്ര', gloss: 'journey, trip' }],
  ithaanu: [{ ml: 'ഇതാണ്', gloss: 'this is' }],
  ithanu: [{ ml: 'ഇതാണ്', gloss: 'this is' }],
  avasaanathe: [{ ml: 'അവസാനത്തെ', gloss: 'last, final' }],
  avasanathe: [{ ml: 'അവസാനത്തെ', gloss: 'last, final' }],
  nammal: [{ ml: 'നമ്മൾ', gloss: 'we (inclusive)' }],
  eppozhum: [{ ml: 'എപ്പോഴും', gloss: 'always' }],
  vypinil: [{ ml: 'വൈപ്പിനിൽ', gloss: 'at Vypin' }],
  nirthaarundu: [{ ml: 'നിർത്താറുണ്ട്', gloss: 'usually stop' }],
  amma: [{ ml: 'അമ്മ', gloss: 'mother' }],
  achan: [{ ml: 'അച്ഛൻ', gloss: 'father' }],
  vellam: [{ ml: 'വെള്ളം', gloss: 'water' }],
  vaa: [{ ml: 'വാ', gloss: 'come' }],
  poyi: [{ ml: 'പോയി', gloss: 'went' }],
  venda: [{ ml: 'വേണ്ട', gloss: "don't, no need" }],
};

/** Phonetic transliteration of one Latin word. */
export function toMalayalam(word: string): string {
  let out = '';
  let i = 0;
  let prevConsonant = false;
  const match = <T extends [string, ...string[]]>(table: T[]): T | undefined => table.find(([lat]) => word.startsWith(lat, i));
  while (i < word.length) {
    const v = match(VOWELS);
    if (v) {
      out += prevConsonant ? v[2] : v[1];
      i += v[0].length;
      prevConsonant = false;
      continue;
    }
    const c = match(CONSONANTS);
    if (c) {
      if (prevConsonant) out += VIRAMA;
      out += c[1];
      i += c[0].length;
      prevConsonant = true;
      continue;
    }
    if (prevConsonant) out += VIRAMA;
    out += word[i];
    i++;
    prevConsonant = false;
  }
  if (prevConsonant) {
    const last = out[out.length - 1];
    out = CHILLU[last] ? out.slice(0, -1) + CHILLU[last] : out + VIRAMA;
  }
  return out;
}

export interface Candidate { text: string; gloss?: string }

export function candidates(latin: string): Candidate[] {
  if (!latin) return [];
  const key = latin.toLowerCase();
  const dict = (DICTIONARY[key] ?? []).map((d) => ({ text: d.ml, gloss: d.gloss }));
  const phon = toMalayalam(latin);
  const alt = phon.endsWith(VIRAMA) ? phon.slice(0, -1) + 'ു' : phon + 'ാ';
  const all = [...dict, { text: phon }, { text: alt }];
  const seen = new Set<string>();
  return all.filter((c) => (seen.has(c.text) ? false : (seen.add(c.text), true))).slice(0, 4);
}
