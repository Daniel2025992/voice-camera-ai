// Understands Hebrew commands and turns them into actions.
// Prefixes (ה ו ב ל כ מ ש) are stripped automatically, so "הכלב", "לכלב" and "וכלב" all match "כלב".

export const KINDS = {
  phone: ['טלפון', 'פלאפון', 'נייד', 'אנדרואיד', 'סמארטפון'],
  hat: ['כובע'],
  crown: ['כתר'],
  glasses: ['משקפיים', 'משקפי'],
  cat: ['חתול', 'חתולה'],
  dog: ['כלב', 'כלבה', 'גור'],
  car: ['מכונית', 'אוטו', 'רכב'],
  heart: ['לב'],
  star: ['כוכב'],
  sun: ['שמש'],
  moon: ['ירח'],
  balloon: ['בלון'],
  gift: ['מתנה', 'מתנות'],
  tree: ['עץ'],
  rocket: ['חללית', 'טיל', 'רקטה'],
  pizza: ['פיצה'],
  icecream: ['גלידה'],
  ball: ['כדור', 'כדורגל', 'כדורסל'],
  robot: ['רובוט'],
  diamond: ['יהלום'],
};

export const KIND_NAMES = {
  phone: 'טלפון אנדרואיד', hat: 'כובע', crown: 'כתר', glasses: 'משקפיים', cat: 'חתול',
  dog: 'כלב', car: 'מכונית', heart: 'לב', star: 'כוכב', sun: 'שמש', moon: 'ירח',
  balloon: 'בלון', gift: 'מתנה', tree: 'עץ', rocket: 'חללית', pizza: 'פיצה',
  icecream: 'גלידה', ball: 'כדור', robot: 'רובוט', diamond: 'יהלום',
};

export const COLORS = {
  'אדום': 0xe53935, 'אדומה': 0xe53935,
  'כחול': 0x1e88e5, 'כחולה': 0x1e88e5,
  'ירוק': 0x43a047, 'ירוקה': 0x43a047,
  'צהוב': 0xfdd835, 'צהובה': 0xfdd835,
  'לבן': 0xf5f5f5, 'לבנה': 0xf5f5f5,
  'שחור': 0x1b1b1b, 'שחורה': 0x1b1b1b,
  'ורוד': 0xec407a, 'ורודה': 0xec407a,
  'סגול': 0x8e24aa, 'סגולה': 0x8e24aa,
  'כתום': 0xfb8c00, 'כתומה': 0xfb8c00,
  'תכלת': 0x4fc3f7, 'זהב': 0xf5c542, 'זהוב': 0xf5c542,
};

const MOVE_OF = new Map([
  ['ימינה', [1, 0, 0]], ['שמאלה', [-1, 0, 0]],
  ['למעלה', [0, 1, 0]], ['מעלה', [0, 1, 0]],
  ['למטה', [0, -1, 0]], ['מטה', [0, -1, 0]],
  ['קדימה', [0, 0, 1]], ['אחורה', [0, 0, -1]],
]);

const WORDS = {
  clear: ['נקה', 'תנקה', 'תנקי', 'נקי'],
  all: ['הכל', 'הכול'],
  undo: ['תבטל', 'בטל', 'ביטול'],
  snap: ['צלם', 'תצלם', 'תצלמי', 'צילום'],
  del: ['תמחק', 'מחק', 'תמחקי', 'מחקי', 'תוריד', 'הורד', 'תעיף', 'הסר', 'תסיר'],
  head: ['ראש', 'פנים'],          // "על הראש" = on the head
  offHead: ['מהראש', 'מהפנים'],   // "מהראש" = off the head
  grow: ['תגדיל', 'הגדל', 'תגדילי', 'הגדילי'],
  shrink: ['תקטין', 'הקטן', 'תקטיני', 'הקטיני'],
  bigWord: ['גדול', 'גדולה', 'ענק', 'ענקית', 'ענקי'],
  smallWord: ['קטן', 'קטנה', 'קטנטן', 'קטנטנה'],
  rotate: ['סובב', 'תסובב', 'תסובבי', 'סובבי'],
  paint: ['צבע', 'תצבע', 'תצבעי', 'צבעי', 'צבוע', 'תהפוך'],
};

const PREFIXES = new Set(['ה', 'ו', 'ב', 'ל', 'כ', 'מ', 'ש']);
const KIND_OF = new Map(Object.entries(KINDS).flatMap(([kind, words]) => words.map((w) => [w, kind])));
const COLOR_OF = new Map(Object.entries(COLORS));

function variants(word) {
  const out = [word];
  let w = word;
  for (let i = 0; i < 2 && w.length > 2 && PREFIXES.has(w[0]); i++) {
    w = w.slice(1);
    out.push(w);
  }
  return out;
}

// Returns one action object, or null when nothing was understood.
export function parse(text) {
  const words = text.replace(/[.,!?"'׳״:;()\-]/g, ' ').split(/\s+/).filter(Boolean);
  const forms = words.map(variants);
  const seen = new Set(forms.flat());
  const has = (list) => list.some((w) => seen.has(w));

  const kinds = [];
  let color = null;
  let move = [0, 0, 0];
  for (const f of forms) {
    const kind = f.map((v) => KIND_OF.get(v)).find(Boolean);
    if (kind && !kinds.includes(kind)) kinds.push(kind);

    const c = f.find((v) => COLOR_OF.has(v));
    if (c && color === null) color = COLOR_OF.get(c);

    const m = f.find((v) => MOVE_OF.has(v));
    if (m) move = move.map((x, i) => x + MOVE_OF.get(m)[i]);
  }

  const moving = move.some((x) => x !== 0);
  const big = has(WORDS.bigWord);
  const small = has(WORDS.smallWord);
  const size = big ? 1.6 : small ? 0.6 : 1;
  const modify = has(WORDS.grow) || has(WORDS.shrink) || has(WORDS.rotate) || has(WORDS.paint);
  const firstKind = kinds[0] ?? null;

  if (has(WORDS.clear) || (has(WORDS.del) && has(WORDS.all))) return { type: 'clear' };
  if (has(WORDS.undo)) return { type: 'undo' };
  if (has(WORDS.snap)) return { type: 'snap' };
  if (has(WORDS.offHead)) return { type: 'detach', kind: firstKind };
  if (has(WORDS.del)) return { type: 'delete', kind: firstKind };
  if (has(WORDS.head)) return { type: 'attach', kind: firstKind, kinds, color, size };
  if (kinds.length && !modify && !moving) return { type: 'add', kinds, color, size };
  if (color !== null && (has(WORDS.paint) || !kinds.length)) return { type: 'color', kind: firstKind, color };

  const grow = has(WORDS.grow) || big;
  const shrink = has(WORDS.shrink) || small;
  if (grow !== shrink && (has(WORDS.grow) || has(WORDS.shrink) || !kinds.length)) {
    return { type: 'scale', kind: firstKind, k: grow ? 1.4 : 1 / 1.4 };
  }
  if (moving) return { type: 'move', kind: firstKind, move };
  if (has(WORDS.rotate)) return { type: 'rotate', kind: firstKind };
  return null;
}
