// Поиск по каталогу. Каталог небольшой (сотни товаров), поэтому ищем в памяти:
// разбираем запрос на смысловые части (тип вещи, бренд, пол, цвет, материал, слова модели)
// и оцениваем каждый товар. Названия товаров в основном английские, а покупатели пишут
// по-русски — словари ниже переводят «пуховик» → puffer/down jacket, «найк» → Nike и т.д.
//
// Модуль без обращений к базе: каталог собирает lib/search/catalog.ts.

import { resolveProductTaxonomy } from "@/lib/catalog-taxonomy";

// ---------------------------------------------------------------------------
// Типы данных
// ---------------------------------------------------------------------------

export type RawSearchProduct = {
  id: number;
  name: string;
  price: number | null;
  oldPrice: number | null;
  imageUrl: string | null;
  images: string[] | null;
  description: string | null;
  available: boolean | null;
  premium: boolean | null;
  badge: string | null;
  gender: string | null;
  subcategory: string | null;
  sizeType: string | null;
  article: string | null;
  collabBrandIds: number[] | null;
  createdAt: Date | string;
  brandId: number | null;
  Brand: { id: number; name: string; slug: string; logoUrl: string | null } | null;
  Category: { name: string; slug: string } | null;
  Color: { name: string } | null;
};

export type RawSearchBrand = { id: number; name: string; slug: string; logoUrl: string | null };

type Gender = "men" | "women" | "unisex" | null;

export type SearchDoc = {
  id: number;
  raw: RawSearchProduct;
  nameN: string;
  /** название + подкатегория — по нему проверяем тип вещи */
  typeText: string;
  /** название + цвет из справочника — по нему проверяем цвет и материал */
  attrText: string;
  words: Set<string>;
  descWords: Set<string>;
  brandIds: number[];
  sub: string | null;
  cat: string | null;
  gender: Gender;
  available: boolean;
  premium: boolean;
  discounted: boolean;
  price: number;
  createdAt: number;
  hasImage: boolean;
};

type BrandEntry = RawSearchBrand & {
  normName: string;
  /** латинские написания, по которым бренд упоминается в названиях товаров */
  nameMentions: string[];
  count: number;
};

export type SearchCatalog = {
  docs: SearchDoc[];
  brands: BrandEntry[];
  brandById: Map<number, BrandEntry>;
  /** фраза-синоним (в токенах) → бренд */
  brandPhrases: Array<{ tokens: string[]; brand: BrandEntry }>;
  /** однословные написания брендов — для исправления опечаток */
  brandWords: Array<{ word: string; brand: BrandEntry }>;
  vocab: Map<string, number>;
  vocabByFirst: Map<string, string[]>;
  descVocab: Set<string>;
  builtAt: number;
};

// ---------------------------------------------------------------------------
// Нормализация текста
// ---------------------------------------------------------------------------

export function normalizeSearchText(input: unknown): string {
  let s = String(input ?? "").toLowerCase();
  // й сохраняем: NFD разложил бы её на «и» + знак.
  s = s.replace(/ё/g, "е").replace(/й/g, "\u0001");
  s = s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\u0001/g, "й");
  s = s.replace(/[’'`´]/g, ""); // arc'teryx → arcteryx, l'occitane → loccitane
  s = s.replace(/[^a-z0-9а-я]+/g, " ");
  s = s.replace(/\bt shirts\b/g, "tshirts").replace(/\bt shirt\b/g, "tshirt");
  s = s.replace(/\by 3\b/g, "y3");
  return s.replace(/\s+/g, " ").trim();
}

function tokenize(norm: string): string[] {
  return norm.split(" ").filter((t) => t.length >= 2 || /^\d$/.test(t));
}

const isCyr = (s: string) => /[а-я]/.test(s);

const TRANSLIT: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ж: "zh", з: "z", и: "i", й: "y", к: "k",
  л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "h",
  ц: "ts", ч: "ch", ш: "sh", щ: "sch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya",
};

function translit(s: string): string {
  let out = "";
  for (const ch of s) out += TRANSLIT[ch] ?? ch;
  return out;
}

// Набрал в неправильной раскладке: «тшлу» → «nike», «ienf» → «шута».
const LAYOUT_EN = "qwertyuiop[]asdfghjkl;'zxcvbnm,.`";
const LAYOUT_RU = "йцукенгшщзхъфывапролджэячсмитьбюё";

export function swapKeyboardLayout(raw: string): string | null {
  const lower = String(raw ?? "").toLowerCase();
  const hasCyr = /[а-яё]/.test(lower);
  const hasLat = /[a-z]/.test(lower);
  if (hasCyr === hasLat) return null;
  const [from, to] = hasCyr ? [LAYOUT_RU, LAYOUT_EN] : [LAYOUT_EN, LAYOUT_RU];
  let out = "";
  for (const ch of lower) {
    const i = from.indexOf(ch);
    out += i >= 0 ? to[i] : ch;
  }
  return out;
}

// Расстояние Дамерау — Левенштейна (перестановка соседних букв = одна ошибка).
function editDistance(a: string, b: string, max: number): number {
  const n = a.length;
  const m = b.length;
  if (Math.abs(n - m) > max) return max + 1;
  let prev2: number[] = [];
  let prev: number[] = Array.from({ length: m + 1 }, (_, j) => j);
  for (let i = 1; i <= n; i++) {
    const cur: number[] = [i];
    let rowMin = cur[0];
    for (let j = 1; j <= m; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    prev2 = prev;
    prev = cur;
  }
  return prev[m];
}

// Сколько опечаток прощаем: короткие слова — только точно, иначе «пуховик» превращался в «духов».
function typoLimit(len: number) {
  return len >= 8 ? 2 : len >= 5 ? 1 : 0;
}

// Русская основа для сравнения по началу слова: «баленсиагу» → «баленсиаг».
function cyrStem(word: string): string {
  if (!isCyr(word) || word.length < 5) return word;
  return word.replace(/[аяыиеоуюьй]+$/, "");
}

// Слово из словаря: «стем*» — совпадение по началу, иначе — точное.
function wordMatches(token: string, entry: string, allowPartial: boolean): number {
  if (entry.endsWith("*")) {
    const stem = entry.slice(0, -1);
    if (token.startsWith(stem)) return stem.length;
    // Покупатель ещё печатает: «пухо» → «пуховик*».
    if (allowPartial && token.length >= 4 && stem.startsWith(token)) return token.length - 0.5;
    return 0;
  }
  return token === entry ? entry.length + 100 : 0;
}

// ---------------------------------------------------------------------------
// Словарь типов вещей
// ---------------------------------------------------------------------------

type TypeDef = {
  key: string;
  label: string;
  words: string[];
  subs?: string[];
  cats?: string[];
  rx?: RegExp;
  /** узкий тип: товар обязан подходить под это выражение */
  require?: RegExp;
  /** весь раздел каталога подходит (сумки, парфюм, обувь…) */
  anyInCat?: boolean;
  excludeSubs?: string[];
  /** что показать, если таких вещей нет или мало */
  related?: string[];
};

const TYPES: TypeDef[] = [
  // --- обувь ---
  {
    key: "sneakers", label: "Кроссовки",
    words: ["кроссов*", "кросов*", "кроссв*", "кросач*", "кроссач*", "кросс", "кроссы", "кросы", "кед*", "sneaker*", "trainer*", "snicker*"],
    subs: ["sneakers"], cats: ["footwear"],
    rx: /\b(sneakers?|trainers?|dunk|air force|air max|jordan|samba|gazelle|campus|superstar|990|9060|2002r|1906r?|530|550|mexico 66)\b/,
    related: ["footwear"],
  },
  {
    key: "boots", label: "Ботинки и сапоги",
    words: ["ботин*", "ботик*", "сапог*", "сапож*", "boot*"],
    subs: ["boots"], cats: ["footwear"], rx: /\b(boots?|snowclog|chelsea)\b/, related: ["footwear"],
  },
  {
    key: "chelsea", label: "Челси",
    words: ["челси", "chelsea"],
    subs: ["boots"], cats: ["footwear"], require: /\bchelsea\b/, related: ["boots"],
  },
  {
    key: "loafers", label: "Лоферы",
    words: ["лофер*", "мокасин*", "loafer*", "moccasin*"],
    subs: ["loafers"], cats: ["footwear"], rx: /\b(loafers?|moccasins?)\b/, related: ["dressshoes", "boots"],
  },
  {
    key: "dressshoes", label: "Туфли",
    words: ["туфл*", "туфел*", "туфли", "дерби", "оксфорд*", "лодочк*", "балетк*", "мюли", "derby", "derbies", "oxford*", "pumps", "heels"],
    subs: ["dressshoes", "loafers"], cats: ["footwear"],
    rx: /\b(derby|derbies|oxfords?|loafers?|pumps|mules?|ballet flats?|ballerinas?|mary jane|slingback)\b/,
    related: ["boots", "sneakers"],
  },
  {
    key: "sandals", label: "Сандалии и шлёпанцы",
    words: ["сандал*", "сланц*", "шлеп*", "тапк*", "тапоч*", "слайд*", "сабо", "клоги", "кроксы", "sandal*", "slide*", "slipper*", "clog*", "crocs"],
    subs: ["sandals"], cats: ["footwear"], rx: /\b(sandals?|slides?|slippers?|clogs?|crocs|flip flops?)\b/, related: ["sneakers"],
  },
  { key: "footwear", label: "Обувь", words: ["обув*", "shoe*", "footwear"], cats: ["footwear"], anyInCat: true },

  // --- одежда ---
  {
    key: "puffer", label: "Пуховики",
    words: ["пуховик*", "пухан*", "пуховк*", "пуффер*", "пафер*", "дутая", "дутую", "дутой", "дутые", "puffer*"],
    subs: ["jackets", "coats", "parkas", "vests"], cats: ["clothes"],
    require: /\b(down|puffer|puff|fill|nuptse|insulated|padded|quilted|baffle|parkas?)\b|пух/,
    related: ["jackets", "coats"],
  },
  {
    key: "biker", label: "Косухи",
    words: ["косух*", "biker*"],
    subs: ["jackets"], cats: ["clothes"], require: /\b(biker|moto|leather)\b/, related: ["jackets"],
  },
  {
    key: "denimjacket", label: "Джинсовые куртки",
    words: ["джинсовк*"],
    subs: ["jackets"], cats: ["clothes"], require: /\bdenim\b/, related: ["jackets"],
  },
  {
    key: "bombers", label: "Бомберы",
    words: ["бомбер*", "bomber*"],
    subs: ["jackets", "vests"], cats: ["clothes"], require: /\bbombers?\b/, related: ["jackets"],
  },
  {
    key: "windbreakers", label: "Ветровки",
    words: ["ветровк*", "анорак*", "windbreaker*", "anorak*"],
    subs: ["jackets"], cats: ["clothes"], require: /\b(windbreakers?|windrunner|anoraks?)\b/, related: ["jackets"],
  },
  {
    key: "jackets", label: "Куртки",
    words: ["куртк*", "курточ*", "курток", "jacket*", "jkt", "blouson*"],
    subs: ["jackets", "parkas"], cats: ["clothes"],
    rx: /\b(jackets?|jkt|bombers?|windbreakers?|anoraks?|parkas?|puffer|blouson|windrunner)\b/,
    related: ["coats", "vests"],
  },
  {
    key: "coats", label: "Пальто и тренчи",
    words: ["пальт*", "тренч*", "плащ*", "coat*", "trench*", "overcoat*"],
    subs: ["coats"], cats: ["clothes"], rx: /\b(coats?|trench|overcoat)\b/, related: ["jackets"],
  },
  {
    key: "parkas", label: "Парки",
    words: ["парка", "парки", "парку", "парок", "parka*"],
    subs: ["parkas"], cats: ["clothes"], rx: /\bparkas?\b/, related: ["puffer", "jackets"],
  },
  {
    key: "outerwear", label: "Верхняя одежда",
    words: [],
    subs: ["jackets", "coats", "parkas", "vests"], cats: ["clothes"],
    rx: /\b(jackets?|coats?|parkas?|puffer|bombers?|vests?|gilets?)\b/,
  },
  {
    key: "vests", label: "Жилеты",
    words: ["жилет*", "безрукавк*", "vest*", "gilet*"],
    subs: ["vests"], cats: ["clothes"], rx: /\b(vests?|gilets?)\b/, related: ["jackets"],
  },
  {
    key: "hoodies", label: "Худи и толстовки",
    words: ["худи", "худак*", "худос*", "толстовк*", "зипк*", "hoodie*", "hoody"],
    subs: ["hoodies"], cats: ["clothes"], rx: /\b(hoodies?|hoody)\b|худи|толстовк/, related: ["sweatshirts", "sweaters"],
  },
  {
    key: "sweatshirts", label: "Свитшоты",
    words: ["свитшот*", "свитчот*", "свитшод*", "крюнек*", "sweatshirt*", "crewneck*"],
    subs: ["sweatshirts"], cats: ["clothes"], rx: /\b(sweatshirts?|crewnecks?|crew neck)\b/, related: ["hoodies", "sweaters"],
  },
  {
    key: "sweaters", label: "Свитеры и джемперы",
    words: ["свитер*", "свитр*", "джемпер*", "пуловер*", "трикотаж*", "sweater*", "jumper*", "pullover*", "knitwear"],
    subs: ["sweaters", "cardigans"], cats: ["clothes"],
    rx: /\b(sweaters?|knit|knitted|knitwear|jumpers?|pullovers?|cardigans?)\b/,
    related: ["sweatshirts", "hoodies"],
  },
  {
    key: "cardigans", label: "Кардиганы",
    words: ["кардиган*", "cardigan*"],
    subs: ["cardigans"], cats: ["clothes"], rx: /\bcardigans?\b/, related: ["sweaters"],
  },
  {
    key: "kofta", label: "Кофты",
    words: ["кофт*", "кофточ*"],
    subs: ["hoodies", "sweatshirts", "sweaters", "cardigans"], cats: ["clothes"],
    rx: /\b(hoodies?|sweatshirts?|sweaters?|knit|cardigans?|crewneck)\b/,
  },
  {
    key: "tshirts", label: "Футболки и лонгсливы",
    words: ["футбол*", "футбл*", "майк*", "маек", "лонгслив*", "лонг", "tshirt*", "tee", "tees", "longsleeve*"],
    subs: ["tshirts"], cats: ["clothes"],
    rx: /\b(tshirts?|tees?|longsleeves?|long sleeve|tank top)\b|футболк|лонгслив/,
    related: ["shirts"],
  },
  {
    key: "shirts", label: "Рубашки",
    words: ["рубаш*", "рубах*", "овершот*", "овершерт*", "shirt", "shirts", "overshirt*"],
    subs: ["shirts"], cats: ["clothes"], rx: /\b(shirts?|overshirts?)\b|рубашк/, related: ["tshirts"],
  },
  {
    key: "polo", label: "Поло",
    words: ["поло", "polo*"],
    subs: ["polo"], cats: ["clothes"], rx: /\bpolos?\b/, related: ["tshirts", "shirts"],
  },
  {
    key: "pants", label: "Брюки и штаны",
    words: ["брюк*", "брючк*", "штан*", "джоггер*", "карго", "чинос*", "pant", "pants", "trouser*", "jogger*", "cargo", "chino*", "sweatpants"],
    subs: ["pants", "trousers"], cats: ["clothes"],
    rx: /\b(pants?|trousers?|joggers?|chinos?|sweatpants|belas)\b/,
    related: ["jeans", "shorts"],
  },
  {
    key: "jeans", label: "Джинсы",
    words: ["джинс*", "jeans", "jean"],
    subs: ["jeans"], cats: ["clothes"], rx: /\bjeans?\b|джинсы/, related: ["pants"],
  },
  {
    key: "shorts", label: "Шорты",
    words: ["шорт*", "бермуд*", "shorts", "bermuda*"],
    subs: ["shorts"], cats: ["clothes"], rx: /\b(shorts|sweatshorts|bermudas?)\b/, related: ["pants"],
  },
  {
    key: "tracksuits", label: "Спортивные костюмы",
    words: ["олимпийк*", "tracksuit*"],
    subs: ["tracksuits"], cats: ["clothes"], rx: /\b(tracksuits?|track top|track jacket|track pants?)\b/,
    related: ["hoodies", "pants"],
  },
  {
    key: "suits", label: "Костюмы",
    words: ["костюм*", "suit", "suits"],
    subs: ["suits", "tracksuits"], cats: ["clothes"], rx: /\b(suits?|blazers?|tracksuits?|track top)\b/,
    related: ["jackets"],
  },
  {
    key: "blazers", label: "Пиджаки и жакеты",
    words: ["пиджак*", "блейзер*", "жакет*", "blazer*"],
    subs: ["suits"], cats: ["clothes"], rx: /\b(blazers?|tailored)\b/, related: ["suits", "jackets"],
  },
  {
    key: "dresses", label: "Платья",
    words: ["плать*", "сарафан*", "dress", "dresses"],
    subs: ["dresses"], cats: ["clothes"], rx: /\bdress(es)?\b/,
  },
  { key: "skirts", label: "Юбки", words: ["юбк*", "юбоч*", "skirt*"], subs: ["skirts"], cats: ["clothes"], rx: /\bskirts?\b/ },
  {
    key: "tops", label: "Топы",
    words: ["топ", "топы", "топик*", "корсет*", "бюстье", "top", "tops"],
    subs: ["tops"], cats: ["clothes"], rx: /\b(tops?|corsets?|bustier|tank)\b/, related: ["tshirts"],
  },
  { key: "clothes", label: "Одежда", words: ["одежд*", "шмот*", "clothes", "clothing", "apparel"], cats: ["clothes"], anyInCat: true },

  // --- сумки ---
  {
    key: "backpacks", label: "Рюкзаки",
    words: ["рюкзак*", "ранец", "ранц*", "backpack*"],
    subs: ["backpacks"], rx: /\bbackpacks?\b/, related: ["bags"],
  },
  {
    key: "wallets", label: "Кошельки",
    words: ["кошел*", "бумажник*", "портмоне", "wallet*"],
    subs: ["wallets"], rx: /\bwallets?\b/, related: ["cardholders"],
  },
  {
    key: "cardholders", label: "Кардхолдеры",
    words: ["кардхолдер*", "картхолдер*", "визитниц*", "cardholder*"],
    subs: ["cardholders"], rx: /\b(cardholders?|card holder|card case)\b/, related: ["wallets"],
  },
  {
    key: "travelbags", label: "Дорожные сумки",
    words: ["дорожн*", "keepall", "duffle*", "duffel*", "weekender*"],
    subs: ["travelbags"], rx: /\b(travel|keepall|duffle|duffel|weekender)\b/, related: ["bags"],
  },
  {
    key: "waistbags", label: "Поясные сумки",
    words: ["бананк*", "поясн*", "барсетк*", "waistbag*"],
    subs: ["waistbags"], rx: /\b(waist bag|belt bag|bum bag|waistbag|fanny pack)\b/, related: ["bags"],
  },
  {
    key: "totes", label: "Шоперы и тоуты",
    words: ["шопер*", "тоут*", "tote*", "shopper*"],
    subs: ["totes"], rx: /\b(totes?|shoppers?)\b/, related: ["bags"],
  },
  { key: "clutch", label: "Клатчи", words: ["клатч*", "clutch*"], cats: ["bags"], rx: /\bclutch(es)?\b/, related: ["bags"] },
  {
    key: "bags", label: "Сумки",
    words: ["сумк*", "сумоч*", "сумок", "bag", "bags", "handbag*"],
    cats: ["bags"], anyInCat: true, excludeSubs: ["wallets", "cardholders"],
  },

  // --- аксессуары ---
  {
    key: "belts", label: "Ремни",
    words: ["ремен*", "ремн*", "пояс", "поясом", "belt", "belts"],
    subs: ["belts"], rx: /\bbelts?\b(?! bag)/,
  },
  {
    key: "glasses", label: "Очки",
    words: ["очк*", "очеч*", "оправ*", "glasses", "sunglasses", "eyewear", "shades"],
    subs: ["glasses"], rx: /\b(glasses|sunglasses|eyewear)\b/,
  },
  { key: "watches", label: "Часы", words: ["часы", "часов", "часики", "watch", "watches"], subs: ["watches"], cats: ["accessories"], rx: /\bwatch(es)?\b/, related: ["jewelry"] },
  {
    key: "jewelry", label: "Украшения",
    words: ["украшен*", "бижутер*", "ювелир*", "jewel*"],
    subs: ["jewelry", "rings", "earrings", "bracelets", "necklaces"], cats: ["accessories"],
    rx: /\b(rings?|earrings?|bracelets?|necklaces?|pendants?|chains?|chokers?|jewelry)\b/,
  },
  {
    key: "rings", label: "Кольца",
    words: ["кольц*", "колеч*", "перстен*", "перстн*", "печатк*", "ring", "rings"],
    subs: ["rings"], cats: ["accessories"], rx: /\brings?\b/, related: ["jewelry"],
  },
  {
    key: "earrings", label: "Серьги",
    words: ["серьг*", "серег*", "сережк*", "пусет*", "earring*"],
    subs: ["earrings"], cats: ["accessories"], rx: /\bearrings?\b/, related: ["jewelry"],
  },
  { key: "bracelets", label: "Браслеты", words: ["браслет*", "bracelet*"], subs: ["bracelets"], cats: ["accessories"], rx: /\bbracelets?\b/, related: ["jewelry"] },
  {
    key: "necklaces", label: "Цепочки и подвески",
    words: ["цепоч*", "цепь", "цепи", "цепк*", "подвеск*", "кулон*", "колье", "чокер*", "necklace*", "pendant*", "chain*", "choker*"],
    subs: ["necklaces"], cats: ["accessories"], rx: /\b(necklaces?|pendants?|chains?|chokers?)\b/, related: ["jewelry"],
  },
  {
    key: "keychains", label: "Брелоки",
    words: ["брелок*", "брелк*", "брелоч*", "keychain*", "keyring*"],
    subs: ["keychains"], rx: /\b(keychains?|keyrings?|key ring|bag charm)\b/,
  },
  {
    key: "scarves", label: "Шарфы и платки",
    words: ["шарф*", "палантин*", "платок", "платк*", "снуд*", "шаль*", "бандан*", "scarf", "scarves", "shawl*", "snood*", "bandana*"],
    subs: ["scarves"], rx: /\b(scarf|scarves|shawls?|snoods?|bandanas?)\b/, related: ["beanies", "gloves"],
  },
  {
    key: "gloves", label: "Перчатки и варежки",
    words: ["перчат*", "варежк*", "митенк*", "glove*", "mitten*"],
    subs: ["gloves"], rx: /\b(gloves?|mittens?)\b/, related: ["beanies", "scarves"],
  },
  { key: "socks", label: "Носки", words: ["носк*", "носок", "носоч*", "sock*"], subs: ["socks"], rx: /\bsocks?\b/ },
  { key: "accessories", label: "Аксессуары", words: ["аксессуар*", "accessor*"], cats: ["accessories", "headwear"], anyInCat: true },

  // --- головные уборы ---
  {
    key: "beanies", label: "Шапки",
    words: ["шапк*", "шапок", "шапоч*", "бини", "ушанк*", "beanie*", "toque*"],
    subs: ["beanies"], rx: /\b(beanies?|toques?)\b/, related: ["caps", "scarves"],
  },
  {
    key: "balaclavas", label: "Балаклавы",
    words: ["балаклав*", "балаклов*", "balaclava*"],
    subs: ["balaclavas"], rx: /\bbalaclavas?\b/, related: ["beanies"],
  },
  {
    key: "earmuffs", label: "Меховые наушники",
    words: ["наушник*", "earmuff*"],
    subs: ["earmuffs"], rx: /\bearmuffs?\b/, related: ["beanies", "gloves"],
  },
  {
    key: "caps", label: "Кепки и бейсболки",
    words: ["кепк*", "кепок", "кепоч*", "кепар*", "бейсболк*", "снепбек*", "снэпбек*", "cap", "caps", "snapback*"],
    subs: ["caps"], rx: /\b(caps?|snapbacks?|baseball cap|trucker)\b/, related: ["beanies", "hats"],
  },
  {
    key: "hats", label: "Панамы и шляпы",
    words: ["панам*", "шляп*", "hat", "hats", "bucket"],
    subs: ["hats"], rx: /\b(hats?|bucket hat)\b/, related: ["caps", "beanies"],
  },
  { key: "headwear", label: "Головные уборы", words: [], cats: ["headwear"], anyInCat: true },

  // --- парфюм и косметика ---
  {
    key: "fragrances", label: "Парфюм",
    words: ["парфюм*", "духи", "аромат*", "туалетн*", "одеколон*", "parfum*", "perfume*", "fragrance*", "edp", "edt", "cologne*"],
    cats: ["fragrance"], anyInCat: true,
    rx: /\b(parfum|perfume|eau de|edp|edt|fragrances?|cologne)\b|туалетная вода|парфюмерная вода|духи/,
  },
  {
    key: "cosmetics", label: "Косметика",
    words: ["косметик*", "макияж*", "мейкап*", "бьюти", "makeup", "cosmetic*", "beauty"],
    cats: ["cosmetics"], anyInCat: true,
  },
  {
    key: "lips", label: "Для губ",
    words: ["помад*", "губ*", "блеск*", "бальзам*", "lip", "lips", "lipstick*", "gloss*"],
    cats: ["cosmetics"], rx: /\b(lips?|lipsticks?|gloss|maximizer|balm)\b|губ|помад|блеск/, related: ["cosmetics"],
  },
  { key: "blush", label: "Румяна", words: ["румян*", "blush*"], cats: ["cosmetics"], rx: /\bblush\b|румян/, related: ["cosmetics"] },
  { key: "highlighter", label: "Хайлайтеры", words: ["хайлайт*", "highlight*"], cats: ["cosmetics"], rx: /highlight|хайлайт/, related: ["cosmetics"] },
  { key: "powder", label: "Пудра", words: ["пудр*", "powder*"], cats: ["cosmetics"], rx: /powder|пудр/, related: ["cosmetics"] },
  {
    key: "eyes", label: "Для глаз",
    words: ["тени", "палетк*", "тушь", "eyeshadow*", "palette*", "mascara*"],
    cats: ["cosmetics"], rx: /eyeshadow|palette|mascara|тени|палетк|тушь/, related: ["cosmetics"],
  },
  { key: "advent", label: "Адвент-календари", words: ["адвент*", "advent*", "календар*"], subs: ["advent"], rx: /advent|адвент/ },
];

const TYPE_BY_KEY = new Map(TYPES.map((t) => [t.key, t]));

const TYPE_PHRASES: Array<{ parts: string[]; type: string }> = [
  { parts: ["спортивн*", "костюм*"], type: "tracksuits" },
  { parts: ["спорт", "костюм*"], type: "tracksuits" },
  { parts: ["верхн*", "одежд*"], type: "outerwear" },
  { parts: ["головн*", "убор*"], type: "headwear" },
  { parts: ["дорожн*", "сумк*"], type: "travelbags" },
  { parts: ["спортивн*", "сумк*"], type: "travelbags" },
  { parts: ["поясн*", "сумк*"], type: "waistbags" },
  { parts: ["сумк*", "на", "пояс*"], type: "waistbags" },
  { parts: ["туалетн*", "вод*"], type: "fragrances" },
  { parts: ["парфюмерн*", "вод*"], type: "fragrances" },
  { parts: ["солнцезащитн*", "очк*"], type: "glasses" },
  { parts: ["джинсов*", "куртк*"], type: "denimjacket" },
  { parts: ["кожан*", "куртк*"], type: "biker" },
  { parts: ["down", "jacket*"], type: "puffer" },
  { parts: ["puffer", "jacket*"], type: "puffer" },
  { parts: ["bucket", "bag*"], type: "bags" },
  { parts: ["belt", "bag*"], type: "waistbags" },
  { parts: ["waist", "bag*"], type: "waistbags" },
  { parts: ["card", "holder*"], type: "cardholders" },
  { parts: ["track", "pant*"], type: "pants" },
  { parts: ["адвент", "календар*"], type: "advent" },
];

// ---------------------------------------------------------------------------
// Пол, цвет, материал, прочие уточнения
// ---------------------------------------------------------------------------

const GENDER_WORDS: Array<{ g: "men" | "women" | "kids"; words: string[] }> = [
  { g: "kids", words: ["детск*", "дет", "дети", "детей", "ребен*", "малыш*", "мальчик*", "девочк*", "подрост*", "школьн*", "kids", "kid", "child*", "baby", "junior", "toddler"] },
  { g: "men", words: ["мужск*", "мужчин*", "мужик*", "парн*", "men", "mens", "man", "male"] },
  { g: "women", words: ["женск*", "женщин*", "девуш*", "девчон*", "дамск*", "women", "womens", "woman", "female", "lady", "ladies"] },
];

type ColorDef = { key: string; label: string; query: string[]; doc: RegExp };

const COLORS: ColorDef[] = [
  { key: "black", label: "чёрный", query: ["черн*", "black", "blk"], doc: /\b(black|noir|blk|onyx|obsidian)\b|(^|\s)черн/ },
  { key: "white", label: "белый", query: ["белый", "белая", "белое", "белые", "белого", "белую", "белым", "белых", "белоснежн*", "white"], doc: /\b(white|blanc|ivory)\b|(^|\s)бел(ый|ая|ое|ые)/ },
  { key: "grey", label: "серый", query: ["серый", "серая", "серое", "серые", "серого", "серую", "серым", "серых", "графит*", "grey", "gray"], doc: /\b(grey|gray|graphite|charcoal|heather)\b|(^|\s)сер(ый|ая|ое|ые)/ },
  { key: "red", label: "красный", query: ["красн*", "алый", "алая", "алые", "red"], doc: /\b(red|cherry|crimson|scarlet)\b|(^|\s)красн/ },
  { key: "blue", label: "синий", query: ["синий", "синяя", "синее", "синие", "синего", "синюю", "синим", "синих", "голуб*", "blue", "navy", "indigo"], doc: /\b(blue|navy|indigo|sky|cobalt)\b|(^|\s)(син(ий|яя|ее|ие)|голуб)/ },
  { key: "green", label: "зелёный", query: ["зелен*", "хаки", "оливк*", "оливков*", "green", "olive", "khaki"], doc: /\b(green|olive|khaki|forest|sage|mint)\b|(^|\s)(зелен|хаки|оливк)/ },
  { key: "brown", label: "коричневый", query: ["коричн*", "шоколадн*", "brown", "chestnut", "chocolate"], doc: /\b(brown|chestnut|chocolate|mocha|coffee|cognac)\b|(^|\s)коричн/ },
  { key: "beige", label: "бежевый", query: ["беж*", "песочн*", "кремов*", "молочн*", "beige", "sand", "cream"], doc: /\b(beige|sand|cream|wheat|ecru|oat|oatmeal|bone|nude|taupe)\b|(^|\s)(беж|молочн|кремов|песочн)/ },
  { key: "pink", label: "розовый", query: ["розов*", "pink"], doc: /\b(pink|rose|fuchsia)\b|(^|\s)розов/ },
  { key: "yellow", label: "жёлтый", query: ["желт*", "yellow"], doc: /\b(yellow|lemon|mustard)\b|(^|\s)желт/ },
  { key: "orange", label: "оранжевый", query: ["оранж*", "orange"], doc: /\b(orange|tangerine)\b|(^|\s)оранж/ },
  { key: "purple", label: "фиолетовый", query: ["фиолет*", "сирен*", "лилов*", "purple", "violet", "lilac"], doc: /\b(purple|violet|lilac|lavender|plum)\b|(^|\s)(фиолет|сирен|лилов)/ },
  { key: "burgundy", label: "бордовый", query: ["бордов*", "бордо", "винн*", "burgundy", "bordeaux", "maroon"], doc: /\b(burgundy|bordeaux|wine|maroon|oxblood)\b|(^|\s)(бордов|бордо)/ },
  { key: "silver", label: "серебро", query: ["серебр*", "silver"], doc: /\b(silver|sterling)\b|(^|\s)серебр/ },
  { key: "gold", label: "золото", query: ["золот*", "gold"], doc: /\bgold\b|(^|\s)золот/ },
];

// Материал и сезон — мягкие уточнения: подходящие товары поднимаем выше, остальные не прячем.
const SOFT_HINTS: Array<{ words: string[]; rx: RegExp; weight: number }> = [
  { words: ["кожан*", "кожа", "кожи", "кожей", "leather"], rx: /\bleather\b|кожа/, weight: 40 },
  { words: ["замш*", "suede"], rx: /\bsuede\b|замш/, weight: 40 },
  { words: ["деним*", "джинсовая", "джинсовый", "джинсовое", "джинсовые", "джинсовую", "джинсового", "джинсовых", "джинсовой", "denim"], rx: /\bdenim\b/, weight: 40 },
  { words: ["шерст*", "wool"], rx: /\bwool\b|шерст/, weight: 40 },
  { words: ["кашемир*", "cashmere"], rx: /\bcashmere\b|кашемир/, weight: 40 },
  { words: ["нейлон*", "nylon"], rx: /\bnylon\b|нейлон/, weight: 40 },
  { words: ["хлопк*", "хлопок", "хлопков*", "cotton"], rx: /\bcotton\b|хлоп/, weight: 30 },
  { words: ["вельвет*", "corduroy"], rx: /\bcorduroy\b|вельвет/, weight: 40 },
  { words: ["флис*", "fleece"], rx: /\bfleece\b|флис/, weight: 40 },
  { words: ["камуфляж*", "камо", "милитари", "camo"], rx: /\bcamo\b|камуфляж/, weight: 40 },
  { words: ["вязан*", "knit*"], rx: /\bknit|вязан/, weight: 30 },
  { words: ["платформ*", "platform"], rx: /\bplatform\b|платформ/, weight: 35 },
  { words: ["клетчат*", "клетк*", "клеточк*", "check", "checked", "plaid", "tartan"], rx: /\b(check|checked|plaid|tartan)\b|клетк|клетчат/, weight: 35 },
  { words: ["полосат*", "полоск*", "stripe*", "striped"], rx: /\b(stripes?|striped|diag)\b|полос/, weight: 30 },
  { words: ["оверсайз*", "oversize*"], rx: /\boversized?\b|оверсайз/, weight: 25 },
  {
    words: ["зимн*", "тепл*", "утепл*", "winter"],
    rx: /\b(down|puffer|fill|insulated|padded|winter|snow|snowclog|fleece|wool|beanies?|ugg|boots?|sherpa|shearling|toque|nuptse|tasman)\b|пух|зимн|утепл/,
    weight: 25,
  },
  { words: ["летн*", "summer"], rx: /\b(shorts?|sandals?|tees?|tshirts?|swim|linen|slides?|bermuda)\b/, weight: 25 },
];

const SALE_WORDS = ["скидк*", "распродаж*", "акци*", "sale", "скидон*"];
const PREMIUM_WORDS = ["премиум*", "premium", "люкс*", "luxury", "лакшери"];
const CHEAP_WORDS = ["дешев*", "недорог*", "бюджетн*", "cheap", "дешман*"];

const MODEL_ALIASES: Record<string, string> = {
  форс: "force", форсы: "force", форсов: "force", форсах: "force",
  аир: "air", эир: "air", эйр: "air",
  макс: "max", максы: "max",
  данк: "dunk", данки: "dunk", данков: "dunk", данках: "dunk",
  газель: "gazelle", газели: "gazelle", газелей: "gazelle", газелях: "gazelle",
  кампус: "campus", кампусы: "campus", кампусов: "campus",
  самба: "samba", самбы: "samba", самбах: "samba",
  нупси: "nuptse", нуптсе: "nuptse",
  суперстар: "superstar", суперстары: "superstar",
  буст: "boost", вомеро: "vomero", кортез: "cortez", мексико: "mexico",
  лоу: "low", мид: "mid", хай: "high", ретро: "retro",
};

const STOP_WORDS = new Set([
  "для", "и", "в", "во", "на", "с", "со", "по", "от", "до", "из", "без", "под", "над", "за", "к", "у", "о", "или",
  "the", "and", "for", "of", "with", "in", "on", "or",
  "купить", "куплю", "цена", "цены", "стоимость", "магазин", "интернет", "оригинал", "оригинальные",
  "оригинальный", "оригинальная", "original", "новый", "новые", "новая", "stage", "store", "размер",
  "размеры", "мне", "хочу", "ищу", "найти", "есть", "модные", "модный", "модная", "стильные", "стильный",
]);

// ---------------------------------------------------------------------------
// Бренды: русские и разговорные написания (ключ — slug бренда)
// ---------------------------------------------------------------------------

const BRAND_ALIASES: Record<string, string[]> = {
  "maison-margiela": ["маржела", "марджела", "маржелла", "марджелла", "мейсон маржела", "мезон маржела", "margela", "margiella", "mm6", "мм6", "margiela"],
  "rick-owens": ["рик оуэнс", "рик оуенс", "рик овенс", "рикоуэнс", "оуэнс", "рик", "rick", "drkshdw", "даркшэдоу", "даркшадоу"],
  nike: ["найк", "найки", "наики"],
  goyard: ["гоярд", "гояр", "гойяр", "гоярт"],
  "comme-des-garc-ons": ["комм де гарсон", "ком де гарсон", "комме де гарсон", "гарсон", "кдг", "cdg"],
  "y-3": ["y3", "й3", "уай 3", "уай3"],
  dior: ["диор"],
  yeezy: ["изи", "йизи", "изики", "йизики"],
  "stu-ssy": ["стусси", "стуси", "стасси", "стюсси"],
  "stone-island": ["стон айленд", "стоун айленд", "стон айланд", "стоник", "стоники", "стонайленд"],
  ugg: ["угги", "уги", "угг", "uggs"],
  adidas: ["адидас", "адик", "адидасы", "addidas"],
  diesel: ["дизель", "дизел"],
  carhartt: ["кархарт", "кархартт", "кархат", "carhart", "wip"],
  "denim-tears": ["деним тирс", "денимтирс"],
  "louis-vuitton": ["луи виттон", "луи витон", "луивитон", "луи вуиттон", "лв", "lv", "виттон", "витон", "vuitton"],
  gucci: ["гуччи", "гучи", "guchi"],
  "golden-goose": ["голден гуз", "голден гус", "голденгуз", "ggdb"],
  "arnodefrance-adf": ["арнодефранс", "арно де франс", "adf"],
  supreme: ["суприм", "сюприм", "супрем", "суприме"],
  "maison-mihara-yasuhiro": ["михара", "михара ясухиро", "mihara"],
  balenciaga: ["баленсиага", "баленсияга", "баленс", "balenciga"],
  "a-bathing-ape": ["бейп", "бэйп", "bape", "bathing ape"],
  "onitsuka-tiger": ["оницука", "оницука тайгер", "onitsuka"],
  "cactus-jack": ["кактус джек", "travis scott", "трэвис скотт", "тревис скотт", "тревис", "трэвис"],
  "hell-system": ["хелл систем", "хеллсистем"],
  "new-balance": ["нью баланс", "ньюбаланс", "нью бэланс", "нб", "nb"],
  palace: ["палас", "пэлас", "палес"],
  "gentle-monster": ["джентл монстер", "джентел монстер", "джентл"],
  puma: ["пума"],
  "acne-studios": ["акне", "акне студиос", "acne"],
  dime: ["дайм"],
  "vivienne-westwood": ["вивьен вествуд", "вивьен", "вествуд", "вивьенн"],
  salomon: ["саломон", "соломон", "solomon"],
  arcteryx: ["арктерикс", "артерикс", "arcterix", "arc teryx"],
  "the-north-face": ["норт фейс", "нортфейс", "тнф", "tnf"],
  "marc-jacobs": ["марк джейкобс", "марк якобс", "марк джекобс"],
  "michael-kors": ["майкл корс", "корс", "mk"],
  valentino: ["валентино"],
  "chrome-hearts": ["хром хартс", "кром хартс", "хромхартс", "хром хертс"],
  "calvin-klein": ["кельвин кляйн", "келвин кляйн", "кельвин кляин", "ck"],
  chanel: ["шанель", "шанел"],
  "new-era": ["нью эра", "ньюэра"],
  "air-jordan": ["эир джордан", "аир джордан", "джордан", "джорданы", "jordan"],
  timberland: ["тимберленд", "тимберлэнд", "тимбы", "тимберы", "timbs"],
  longchamp: ["лоншан", "лонгчамп", "лончамп"],
  patagonia: ["патагония"],
  "dr-martens": ["мартинсы", "мартинс", "мартенсы", "мартенс", "др мартинс", "доктор мартинс", "martens", "docs"],
  "kate-spade": ["кейт спейд", "кейт спэйд"],
  "cav-empt": ["кав эмпт"],
  converse: ["конверс", "конверсы"],
  pinko: ["пинко"],
  "saint-laurent": ["сен лоран", "ив сен лоран", "ysl", "исл"],
  loccitane: ["локситан", "локситане"],
  furla: ["фурла"],
  coach: ["коуч", "коач"],
  guess: ["гесс"],
  sensai: ["сенсай"],
  clarins: ["кларанс", "кларинс"],
  reebok: ["рибок"],
  asics: ["асикс", "асиксы"],
  "c-p-company": ["си пи компани", "cp company"],
  lululemon: ["лулулемон"],
  "miu-miu": ["миу миу", "миумиу"],
  dickies: ["дикис", "дикиз"],
  "ami-paris": ["ами", "ами париж", "ами пэрис", "ami"],
  jacquemus: ["жакмюс", "жакмус", "жакемус", "якмус", "жакмюсс"],
  marni: ["марни"],
  ganni: ["ганни", "гани"],
  "paul-smith": ["пол смит", "пол смитт", "пауль смит"],
  "off-white": ["офф вайт", "оф вайт", "офвайт", "оффвайт", "офф уайт", "offwhite"],
  moncler: ["монклер", "монклэр", "монклеры", "монклере"],
  "our-legacy": ["аур легаси", "ауэр легаси", "оур легаси"],
  "moon-boot": ["мун бут", "мун буты", "мунбут", "мунбуты", "луноходы", "луноход", "moonboot"],
};

// Слова из названий брендов, которые сами по себе бренд не означают.
const BRAND_TOKEN_STOP = new Set([
  "boot", "boots", "moon", "white", "off", "paris", "paul", "stone", "louis", "maison", "new", "the", "studios", "studio", "company", "store", "japan", "skate", "co", "system", "tears",
  "denim", "jack", "tiger", "golden", "chrome", "hell", "gentle", "monster", "polar", "freak", "project",
  "saint", "comme", "des", "face", "era", "air", "kate", "bathing", "official", "wip",
]);

// ---------------------------------------------------------------------------
// Сборка каталога
// ---------------------------------------------------------------------------

function normGender(value: string | null): Gender {
  const g = String(value ?? "").trim().toLowerCase();
  if (g === "men" || g === "male" || g === "man" || g === "мужской") return "men";
  if (g === "women" || g === "female" || g === "woman" || g === "женский") return "women";
  if (g === "unisex" || g === "унисекс") return "unisex";
  return null;
}

function stripBrandSuffix(name: string) {
  return name.replace(/\(.*?\)/g, " ").replace(/®|™/g, " ");
}

export function buildSearchCatalog(products: RawSearchProduct[], brands: RawSearchBrand[]): SearchCatalog {
  const brandCounts = new Map<number, number>();
  for (const p of products) if (p.brandId) brandCounts.set(p.brandId, (brandCounts.get(p.brandId) ?? 0) + 1);

  const brandEntries: BrandEntry[] = brands.map((b) => {
    const normName = normalizeSearchText(stripBrandSuffix(b.name));
    const mentions = new Set<string>([normName]);
    if (normName.startsWith("the ")) mentions.add(normName.slice(4));
    return { ...b, normName, nameMentions: Array.from(mentions).filter(Boolean), count: brandCounts.get(b.id) ?? 0 };
  });
  const brandById = new Map(brandEntries.map((b) => [b.id, b]));

  // Однословные части названий, встречающиеся только у одного бренда: «margiela», «owens», «vuitton».
  const tokenOwners = new Map<string, Set<number>>();
  for (const b of brandEntries) {
    for (const t of b.normName.split(" ")) {
      if (t.length < 4 || BRAND_TOKEN_STOP.has(t)) continue;
      if (!tokenOwners.has(t)) tokenOwners.set(t, new Set());
      tokenOwners.get(t)!.add(b.id);
    }
  }

  const phraseMap = new Map<string, BrandEntry>();
  const addPhrase = (phrase: string, brand: BrandEntry) => {
    const norm = normalizeSearchText(phrase);
    if (!norm || phraseMap.has(norm)) return;
    phraseMap.set(norm, brand);
  };
  for (const b of brandEntries) {
    addPhrase(b.normName, b);
    if (b.normName.startsWith("the ")) addPhrase(b.normName.slice(4), b);
    const compact = b.normName.replace(/\s+/g, "");
    if (compact.length >= 4) addPhrase(compact, b);
    addPhrase(b.slug.replace(/-/g, " "), b);
    for (const alias of BRAND_ALIASES[b.slug] ?? []) addPhrase(alias, b);
  }
  for (const [token, owners] of tokenOwners) {
    if (owners.size !== 1) continue;
    const b = brandById.get(Array.from(owners)[0]);
    if (b) addPhrase(token, b);
  }
  // Латинские синонимы бренда тоже ищем в названиях: «jordan» у Nike, «margiela» у MM6.
  for (const [phrase, b] of phraseMap) {
    if (!isCyr(phrase) && phrase.length >= 4 && !b.nameMentions.includes(phrase) && !/^\d+$/.test(phrase)) {
      if (phrase !== b.normName.replace(/\s+/g, "") && phrase !== b.slug.replace(/-/g, " ")) b.nameMentions.push(phrase);
    }
  }

  const brandPhrases = Array.from(phraseMap.entries())
    .map(([phrase, brand]) => ({ tokens: phrase.split(" "), brand }))
    .sort((a, b) => b.tokens.length - a.tokens.length || b.tokens.join(" ").length - a.tokens.join(" ").length);
  const brandWords = brandPhrases.filter((p) => p.tokens.length === 1 && p.tokens[0].length >= 4).map((p) => ({ word: p.tokens[0], brand: p.brand }));

  const vocab = new Map<string, number>();
  const descVocab = new Set<string>();
  const docs: SearchDoc[] = products.map((p) => {
    const brand = p.brandId ? brandById.get(p.brandId) : undefined;
    const collabIds = Array.isArray(p.collabBrandIds) ? p.collabBrandIds.filter((x) => Number.isFinite(x)) : [];
    const collabNames = collabIds.map((id) => brandById.get(id)?.name ?? "").join(" ");
    const nameN = normalizeSearchText(p.name);
    const colorN = normalizeSearchText(p.Color?.name ?? "");
    const rawSubN = normalizeSearchText(p.subcategory ?? "");
    const taxonomy = resolveProductTaxonomy({
      name: p.name,
      subcategory: p.subcategory,
      Category: { slug: p.Category?.slug ?? null },
      sizeType: p.sizeType,
    });
    const sub = taxonomy.subcategorySlug ?? null;
    const cat = taxonomy.categorySlug ?? null;

    const wordSource = [nameN, normalizeSearchText(brand?.name ?? ""), normalizeSearchText(collabNames), colorN, normalizeSearchText(p.article ?? "")]
      .join(" ");
    const words = new Set(tokenize(wordSource));
    const articleCompact = normalizeSearchText(p.article ?? "").replace(/\s+/g, "");
    if (articleCompact.length >= 4) words.add(articleCompact);
    for (const w of words) vocab.set(w, (vocab.get(w) ?? 0) + 1);

    const descWords = new Set(tokenize(normalizeSearchText(String(p.description ?? "").slice(0, 600))));
    for (const w of descWords) descVocab.add(w);

    const images = Array.isArray(p.images) ? p.images.filter(Boolean) : [];
    const price = Number(p.price ?? 0) || 0;
    const oldPrice = Number(p.oldPrice ?? 0) || 0;
    return {
      id: p.id,
      raw: p,
      nameN,
      typeText: `${nameN} ${rawSubN} ${sub ?? ""}`.trim(),
      // «Off-White» — название бренда, а не белый цвет.
      attrText: `${nameN.replace(/\boff white\b/g, "offwhite")} ${colorN}`.trim(),
      words,
      descWords,
      brandIds: [p.brandId, ...collabIds].filter((x): x is number => typeof x === "number" && Number.isFinite(x)),
      sub,
      cat,
      gender: normGender(p.gender),
      available: p.available !== false,
      premium: p.premium === true,
      discounted: (oldPrice > 0 && oldPrice > price) || String(p.badge ?? "").toLowerCase() === "sale",
      price,
      createdAt: new Date(p.createdAt).getTime() || 0,
      hasImage: Boolean((p.imageUrl && p.imageUrl.trim()) || images.length),
    };
  });

  const vocabByFirst = new Map<string, string[]>();
  for (const w of vocab.keys()) {
    const f = w[0];
    if (!vocabByFirst.has(f)) vocabByFirst.set(f, []);
    vocabByFirst.get(f)!.push(w);
  }

  return { docs, brands: brandEntries, brandById, brandPhrases, brandWords, vocab, vocabByFirst, descVocab, builtAt: Date.now() };
}

// ---------------------------------------------------------------------------
// Разбор запроса
// ---------------------------------------------------------------------------

type DetectedBrand = { brand: BrandEntry; via: string };

type Term = {
  token: string;
  /** совпадения в названиях: слово → сила совпадения */
  name: Map<string, number>;
  desc: Set<string>;
  shown: string;
};

export type ParsedQuery = {
  raw: string;
  norm: string;
  types: TypeDef[];
  brands: DetectedBrand[];
  gender: "men" | "women" | "kids" | null;
  colors: ColorDef[];
  soft: Array<{ rx: RegExp; weight: number }>;
  terms: Term[];
  sale: boolean;
  premium: boolean;
  cheap: boolean;
  unknown: string[];
  corrected: boolean;
  /** запрос в «исправленном» виде, для подсказки «Искать: …» */
  display: string[];
};

function matchAny(token: string, entries: string[], allowPartial: boolean) {
  let best = 0;
  for (const e of entries) {
    const s = wordMatches(token, e, allowPartial);
    if (s > best) best = s;
  }
  return best;
}

function phraseTokenMatches(token: string, part: string) {
  return wordMatches(token, part, false) > 0;
}

function brandTokenMatches(token: string, aliasToken: string) {
  if (token === aliasToken) return true;
  // Русские написания склоняются: «баленсиагу», «мартинсами».
  if (isCyr(aliasToken) && aliasToken.length >= 5) {
    const stem = cyrStem(aliasToken);
    return stem.length >= 4 && token.startsWith(stem) && token.length - stem.length <= 3;
  }
  return false;
}

const skeleton = (w: string) => w.replace(/[aeiouyаеиоуыэюя]/g, "");

function termFor(token: string, catalog: SearchCatalog): (Term & { typo: boolean }) | null {
  const name = new Map<string, number>();
  const desc = new Set<string>();
  let shown = token;
  let typo = false;

  const addPrefix = (t: string, strengthExact: number, strengthPrefix: number) => {
    const before = name.size;
    if (catalog.vocab.has(t)) name.set(t, Math.max(name.get(t) ?? 0, strengthExact));
    if (t.length >= 3) {
      for (const w of catalog.vocabByFirst.get(t[0]) ?? []) {
        if (w !== t && w.startsWith(t)) name.set(w, Math.max(name.get(w) ?? 0, strengthPrefix));
      }
    }
    return name.size > before;
  };
  const addFuzzy = (t: string, strength: number, minLimit = 0) => {
    const limit = Math.max(typoLimit(t.length), t.length >= 4 ? minLimit : 0);
    if (!limit) return null;
    let bestD = limit + 1;
    let found: string[] = [];
    for (const w of catalog.vocabByFirst.get(t[0]) ?? []) {
      const d = editDistance(t, w, limit);
      if (d > limit) continue;
      if (d < bestD) {
        bestD = d;
        found = [];
      }
      if (d === bestD) found.push(w);
    }
    // Ошибаются обычно в гласных: «dank» → «dunk», а не «dark».
    const sameSkeleton = found.filter((w) => skeleton(w) === skeleton(t));
    if (sameSkeleton.length) found = sameSkeleton;
    for (const w of found) name.set(w, Math.max(name.get(w) ?? 0, strength));
    return found[0] ?? null;
  };

  const alias = MODEL_ALIASES[token];
  if (alias && addPrefix(alias, 30, 20)) shown = alias;
  addPrefix(token, 30, 20);

  if (isCyr(token)) {
    const lat = translit(token);
    const variants = [lat];
    if (lat.startsWith("k")) variants.push(`c${lat.slice(1)}`);
    if (lat.startsWith("ts")) variants.push(`c${lat.slice(2)}`);
    for (const v of variants) if (addPrefix(v, 26, 18) && shown === token) shown = v;
    if (!name.size) {
      for (const v of variants) {
        const fixed = addFuzzy(v, 12, 1);
        if (fixed) {
          shown = fixed;
          break;
        }
      }
    }
    // Русские слова в названиях (парфюм «Парфюмерная вода …»).
    const stem = cyrStem(token);
    if (stem.length >= 4) {
      for (const w of catalog.vocabByFirst.get(stem[0]) ?? []) if (w.startsWith(stem)) name.set(w, Math.max(name.get(w) ?? 0, 22));
    }
  } else if (!name.size) {
    const fixed = addFuzzy(token, 12);
    if (fixed) {
      shown = fixed;
      typo = true;
    }
  }

  if (token.length >= 4) {
    const stem = cyrStem(token);
    for (const w of catalog.descVocab) if (w === token || w.startsWith(stem)) desc.add(w);
  }
  if (!name.size && !desc.size) return null;
  return { token, name, desc, shown, typo };
}

export function parseSearchQuery(raw: string, catalog: SearchCatalog, opts: { partial?: boolean } = {}): ParsedQuery {
  const norm = normalizeSearchText(raw);
  const tokens = tokenize(norm);
  const used = tokens.map(() => false);
  const display: Array<string | null> = tokens.map(() => null);
  const pq: ParsedQuery = {
    raw, norm, types: [], brands: [], gender: null, colors: [], soft: [], terms: [],
    sale: false, premium: false, cheap: false, unknown: [], corrected: false, display: [],
  };
  const addType = (t: TypeDef | undefined) => {
    if (t && !pq.types.includes(t)) pq.types.push(t);
  };
  const addBrand = (brand: BrandEntry, via: string) => {
    if (!pq.brands.some((b) => b.brand.id === brand.id)) pq.brands.push({ brand, via });
  };

  // 1) Фразы: многословные бренды и типы («stone island», «спортивный костюм»).
  for (const { tokens: phrase, brand } of catalog.brandPhrases) {
    if (phrase.length < 2) continue;
    for (let i = 0; i + phrase.length <= tokens.length; i++) {
      let ok = true;
      for (let k = 0; k < phrase.length; k++) {
        if (used[i + k] || !brandTokenMatches(tokens[i + k], phrase[k])) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      for (let k = 0; k < phrase.length; k++) used[i + k] = true;
      display[i] = brand.name;
      addBrand(brand, phrase.join(" "));
    }
  }
  for (const { parts, type } of TYPE_PHRASES) {
    for (let i = 0; i + parts.length <= tokens.length; i++) {
      let ok = true;
      for (let k = 0; k < parts.length; k++) {
        if (used[i + k] || !phraseTokenMatches(tokens[i + k], parts[k])) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      for (let k = 0; k < parts.length; k++) {
        used[i + k] = true;
        display[i + k] = tokens[i + k];
      }
      addType(TYPE_BY_KEY.get(type));
    }
  }

  // 2) Отдельные слова.
  tokens.forEach((tk, i) => {
    if (used[i]) return;
    const partial = Boolean(opts.partial) && i === tokens.length - 1;

    let brandMatch: { brand: BrandEntry; alias: string; score: number } | null = null;
    for (const { tokens: phrase, brand } of catalog.brandPhrases) {
      if (phrase.length !== 1 || !brandTokenMatches(tk, phrase[0])) continue;
      const score = tk === phrase[0] ? 1000 + phrase[0].length : cyrStem(phrase[0]).length;
      if (!brandMatch || score > brandMatch.score) brandMatch = { brand, alias: phrase[0], score };
    }

    let bestType: TypeDef | undefined;
    let bestScore = 0;
    for (const t of TYPES) {
      const s = matchAny(tk, t.words, true);
      if (s > bestScore) {
        bestScore = s;
        bestType = t;
      }
    }
    if (brandMatch && (brandMatch.score >= 1000 || bestScore < 100) && brandMatch.score >= bestScore) {
      used[i] = true;
      display[i] = brandMatch.brand.name;
      addBrand(brandMatch.brand, brandMatch.alias);
      return;
    }
    if (bestType) {
      used[i] = true;
      display[i] = tk;
      addType(bestType);
      return;
    }

    for (const g of GENDER_WORDS) {
      if (matchAny(tk, g.words, partial)) {
        used[i] = true;
        display[i] = tk;
        pq.gender = g.g;
        return;
      }
    }
    for (const c of COLORS) {
      if (matchAny(tk, c.query, false)) {
        used[i] = true;
        display[i] = tk;
        if (!pq.colors.includes(c)) pq.colors.push(c);
        return;
      }
    }
    for (const h of SOFT_HINTS) {
      if (matchAny(tk, h.words, false)) {
        used[i] = true;
        display[i] = tk;
        pq.soft.push({ rx: h.rx, weight: h.weight });
        return;
      }
    }
    if (matchAny(tk, SALE_WORDS, false)) { used[i] = true; display[i] = tk; pq.sale = true; return; }
    if (matchAny(tk, PREMIUM_WORDS, false)) { used[i] = true; display[i] = tk; pq.premium = true; return; }
    if (matchAny(tk, CHEAP_WORDS, false)) { used[i] = true; display[i] = tk; pq.cheap = true; return; }
    if (STOP_WORDS.has(tk)) { used[i] = true; return; }
  });

  // 3) Оставшееся: опечатки в брендах и типах, затем слова из названий (модель, коллекция).
  tokens.forEach((tk, i) => {
    if (used[i]) return;
    used[i] = true;
    const limit = typoLimit(tk.length);
    const variants = isCyr(tk) ? [tk, translit(tk)] : [tk];

    if (limit) {
      let best: { brand: BrandEntry; d: number } | null = null;
      for (const v of variants) {
        for (const { word, brand } of catalog.brandWords) {
          if (word[0] !== v[0]) continue;
          const d = editDistance(v, word, typoLimit(v.length));
          if (d <= typoLimit(v.length) && (!best || d < best.d)) best = { brand, d };
        }
      }
      if (best) {
        addBrand(best.brand, tk);
        display[i] = best.brand.name;
        pq.corrected = true;
        return;
      }

      let bestType: { t: TypeDef; d: number; word: string } | null = null;
      for (const t of TYPES) {
        for (const e of t.words) {
          const word = e.endsWith("*") ? e.slice(0, -1) : e;
          if (word.length < 4 || word[0] !== tk[0]) continue;
          const probe = e.endsWith("*") ? tk.slice(0, word.length) : tk;
          const wordLimit = Math.min(limit, typoLimit(word.length));
          if (!wordLimit) continue;
          const d = editDistance(probe, word, wordLimit);
          if (d <= wordLimit && (!bestType || d < bestType.d)) bestType = { t, d, word };
        }
      }
      if (bestType) {
        addType(bestType.t);
        display[i] = bestType.t.label.split(" ")[0].toLowerCase();
        pq.corrected = true;
        return;
      }
    }

    const term = termFor(tk, catalog);
    if (term) {
      pq.terms.push(term);
      display[i] = term.shown;
      if (term.typo) pq.corrected = true;
    } else {
      pq.unknown.push(tk);
    }
  });

  pq.display = display.filter((x): x is string => Boolean(x));
  return pq;
}

// ---------------------------------------------------------------------------
// Подбор и ранжирование
// ---------------------------------------------------------------------------

function typeStrength(d: SearchDoc, t: TypeDef): number {
  if (t.cats && d.cat && !t.cats.includes(d.cat)) return 0;
  if (t.excludeSubs && d.sub && t.excludeSubs.includes(d.sub)) return 0;
  const subHit = Boolean(t.subs && d.sub && t.subs.includes(d.sub));
  const rxHit = Boolean(t.rx && t.rx.test(d.typeText));
  if (t.require) {
    if (!t.require.test(d.typeText)) return 0;
    if (t.subs && d.sub && !subHit) return 0;
    return subHit ? 3 : 2;
  }
  if (subHit && rxHit) return 3;
  if (subHit) return 2;
  // Подкатегория у товара другая (например, sneakers), а слово совпало случайно — слабое совпадение.
  if (rxHit) return t.subs && d.sub ? 1 : 2;
  if (t.anyInCat && t.cats && d.cat && t.cats.includes(d.cat)) return 1;
  return 0;
}

function brandHit(d: SearchDoc, b: DetectedBrand): number {
  if (d.brandIds.includes(b.brand.id)) return 80;
  const padded = ` ${d.nameN} `;
  if (b.brand.nameMentions.some((m) => padded.includes(` ${m} `))) return 55;
  return 0;
}

type MatchOptions = {
  types?: TypeDef[];
  ignoreBrands?: boolean;
  termMode?: "and" | "or" | "off";
  gender?: "men" | "women" | null;
  category?: string | null;
  sale?: boolean;
};

type Scored = { doc: SearchDoc; score: number; ts: number };

function runMatch(catalog: SearchCatalog, pq: ParsedQuery, o: MatchOptions): Scored[] {
  const types = o.types ?? pq.types;
  const brands = o.ignoreBrands ? [] : pq.brands;
  const termMode = o.termMode ?? "and";
  const terms = termMode === "off" ? [] : pq.terms;
  const gender = o.gender ?? (pq.gender === "men" || pq.gender === "women" ? pq.gender : null);
  const colorOnly = !types.length && !brands.length && !terms.length && pq.colors.length > 0;
  const now = Date.now();
  const out: Scored[] = [];

  for (const d of catalog.docs) {
    if (o.category && d.cat !== o.category) continue;
    if (gender && d.gender && d.gender !== "unisex" && d.gender !== gender) continue;
    if (o.sale && !d.discounted) continue;

    let score = 0;
    let ts = 0;

    if (types.length) {
      for (const t of types) ts = Math.max(ts, typeStrength(d, t));
      if (!ts) continue;
      score += ts === 3 ? 60 : ts === 2 ? 45 : 30;
    }

    if (brands.length) {
      let best = 0;
      for (const b of brands) best = Math.max(best, brandHit(d, b));
      if (!best) continue;
      score += best;
    }

    if (terms.length) {
      let matched = 0;
      for (const term of terms) {
        let s = 0;
        for (const w of d.words) {
          const v = term.name.get(w);
          if (v && v > s) s = v;
        }
        if (!s) for (const w of term.desc) if (d.descWords.has(w)) { s = 6; break; }
        if (s) {
          matched++;
          score += s;
          if (d.nameN.startsWith(term.shown)) score += 8;
        }
      }
      if (termMode === "and" && matched < terms.length) continue;
      if (termMode === "or" && matched === 0) continue;
    }

    if (pq.colors.length) {
      const hit = pq.colors.some((c) => c.doc.test(d.attrText));
      if (hit) score += 35;
      else if (colorOnly) continue;
    }
    for (const h of pq.soft) if (h.rx.test(d.attrText)) score += h.weight;
    if (pq.premium && d.premium) score += 30;
    if (gender && d.gender === gender) score += 12;
    else if (gender && d.gender === "unisex") score += 4;
    if (d.available) score += 6;
    if (d.hasImage) score += 3;
    if (now - d.createdAt < 45 * 24 * 3600 * 1000) score += 4;

    out.push({ doc: d, score, ts });
  }

  out.sort((a, b) => {
    if (pq.cheap && a.doc.price && b.doc.price && a.doc.price !== b.doc.price) return a.doc.price - b.doc.price;
    if (b.score !== a.score) return b.score - a.score;
    if (a.doc.available !== b.doc.available) return a.doc.available ? -1 : 1;
    return b.doc.createdAt - a.doc.createdAt;
  });
  return out;
}

function hasSignals(pq: ParsedQuery) {
  return pq.types.length + pq.brands.length + pq.terms.length + pq.colors.length > 0 || pq.gender !== null || pq.sale || pq.premium;
}

function lowerFirst(s: string) {
  return s ? s[0].toLowerCase() + s.slice(1) : s;
}

export type SearchResult = {
  items: SearchDoc[];
  total: number;
  related: SearchDoc[];
  relatedTitle: string | null;
  note: string | null;
  brand: BrandEntry | null;
  /** исправленный запрос («тшлу» → «nike», «пуховк» → «пуховик»), если исправляли */
  corrected: string | null;
  /** подсказка, когда ничего не нашли */
  suggestion: string | null;
  types: string[];
};

type SearchOptions = { take?: number; relatedTake?: number; gender?: string | null; category?: string | null; partial?: boolean };

export function searchCatalog(catalog: SearchCatalog, rawQuery: string, opts: SearchOptions = {}): SearchResult {
  const first = searchOnce(catalog, rawQuery, opts);
  // Ничего не нашли, но есть близкое слово («nkie» → Nike) — сразу показываем результаты по нему.
  if (!first.items.length && !first.related.length && !first.note && first.suggestion) {
    const retry = searchOnce(catalog, first.suggestion, opts);
    if (retry.items.length || retry.related.length) return { ...retry, corrected: first.suggestion, suggestion: null };
  }
  return first;
}

function searchOnce(catalog: SearchCatalog, rawQuery: string, opts: SearchOptions): SearchResult {
  const take = Math.max(1, Math.min(opts.take ?? 36, 120));
  const relatedTake = Math.max(0, Math.min(opts.relatedTake ?? 12, 40));
  const genderOpt = normGender(opts.gender ?? null);
  const gender = genderOpt === "men" || genderOpt === "women" ? genderOpt : null;
  const category = opts.category ? String(opts.category) : null;

  let pq = parseSearchQuery(rawQuery, catalog, { partial: opts.partial });
  let corrected: string | null = null;

  // Неправильная раскладка: «тшлу» → «nike». Пробуем, если в исходном запросе ничего не узнали.
  if (!hasSignals(pq) && pq.unknown.length) {
    const swapped = swapKeyboardLayout(rawQuery);
    if (swapped) {
      const alt = parseSearchQuery(swapped, catalog, { partial: opts.partial });
      if (hasSignals(alt)) {
        pq = alt;
        corrected = alt.display.join(" ") || swapped;
      }
    }
  }
  if (!corrected && pq.corrected && pq.display.length) corrected = pq.display.join(" ");

  const result: SearchResult = {
    items: [], total: 0, related: [], relatedTitle: null, note: null,
    brand: pq.brands[0]?.brand ?? null, corrected, suggestion: null, types: pq.types.map((t) => t.key),
  };

  if (pq.gender === "kids") {
    result.note = "Детских вещей пока нет в каталоге.";
    return result;
  }
  if (!hasSignals(pq)) {
    result.suggestion = suggestFor(pq, catalog);
    return result;
  }

  const base: MatchOptions = { gender, category, sale: pq.sale };
  let main = runMatch(catalog, pq, base);
  if (!main.length && pq.sale) main = runMatch(catalog, pq, { ...base, sale: false });
  if (!main.length && pq.terms.length > 1) main = runMatch(catalog, pq, { ...base, termMode: "or" });
  // Слова модели не нашлись вместе с типом/брендом — показываем тип/бренд без них.
  if (!main.length && pq.terms.length && (pq.types.length || pq.brands.length)) {
    main = runMatch(catalog, pq, { ...base, termMode: "off" });
  }
  // Нашлись только случайные совпадения по слову (например, «Track Top» на запрос «корсет») —
  // честно говорим, что таких вещей нет, а найденное показываем как похожее.
  let weakOnly: Scored[] = [];
  if (pq.types.length && main.length && !pq.types.some((t) => t.anyInCat) && main.every((s) => s.ts === 1)) {
    weakOnly = main;
    main = [];
  }
  result.items = main.slice(0, take).map((s) => s.doc);
  result.total = main.length;

  const typeLabel = pq.types.map((t) => lowerFirst(t.label)).join(", ");

  if (main.length < 4 && relatedTake > 0) {
    const seen = new Set(main.map((s) => s.doc.id));
    let related: Scored[] = [];
    let title: string | null = null;

    if (pq.types.length && pq.brands.length) {
      related = runMatch(catalog, pq, { ...base, ignoreBrands: true, termMode: "off" });
      title = `${pq.types[0].label} других брендов`;
      if (!main.length) result.note = `Сейчас нет в наличии: ${typeLabel} ${pq.brands.map((b) => b.brand.name).join(", ")}.`;
    } else if (pq.types.length) {
      const relTypes = Array.from(new Set(pq.types.flatMap((t) => t.related ?? [])))
        .map((k) => TYPE_BY_KEY.get(k))
        .filter((t): t is TypeDef => Boolean(t) && !pq.types.includes(t as TypeDef));
      if (relTypes.length) {
        related = runMatch(catalog, pq, { ...base, types: relTypes, termMode: "off" });
        title = `Похожее: ${relTypes.map((t) => lowerFirst(t.label)).join(", ")}`;
      }
      if (!main.length) result.note = `Сейчас нет в наличии: ${typeLabel}.`;
    } else if (pq.brands.length && !main.length) {
      result.note = `Сейчас нет в наличии товаров ${pq.brands.map((b) => b.brand.name).join(", ")}.`;
    }

    if (weakOnly.length) related = [...weakOnly, ...related];
    result.related = related.filter((s) => !seen.has(s.doc.id)).slice(0, relatedTake).map((s) => s.doc);
    result.relatedTitle = result.related.length ? title ?? "Похожее" : null;
  }

  if (!result.items.length && !result.related.length && !result.note) result.suggestion = suggestFor(pq, catalog);
  return result;
}

// «Возможно, вы искали …» — ближайший бренд, тип вещи или слово из названий.
function suggestFor(pq: ParsedQuery, catalog: SearchCatalog): string | null {
  const tokens = pq.unknown.length ? pq.unknown : tokenize(pq.norm);
  const parts: string[] = [];
  for (const tk of tokens) {
    if (tk.length < 4) continue;
    const variants = isCyr(tk) ? [tk, translit(tk)] : [tk];
    let best: { v: string; d: number } | null = null;
    const consider = (cand: string, d: number) => {
      if (!best || d < best.d) best = { v: cand, d };
    };
    for (const v of variants) {
      const limit = Math.min(2, typoLimit(v.length) + 1);
      for (const { word, brand } of catalog.brandWords) {
        if (word[0] !== v[0]) continue;
        const d = editDistance(v, word, limit);
        if (d <= limit) consider(brand.name, d);
      }
      for (const t of TYPES) {
        for (const e of t.words) {
          if (e.endsWith("*") || e[0] !== v[0]) continue;
          const d = editDistance(v, e, limit);
          if (d <= limit) consider(e, d);
        }
      }
      for (const w of catalog.vocabByFirst.get(v[0]) ?? []) {
        if (w.length < 4) continue;
        const d = editDistance(v, w, limit);
        if (d <= limit) consider(w, d);
      }
    }
    if (best) parts.push((best as { v: string }).v);
  }
  return parts.length ? parts.join(" ") : null;
}

// Бренды для выпадающих подсказок: названия, начинающиеся с набранного текста.
export function suggestBrands(catalog: SearchCatalog, rawQuery: string, limit = 3): BrandEntry[] {
  const norm = normalizeSearchText(rawQuery);
  if (norm.length < 2) return [];
  const out: BrandEntry[] = [];
  const push = (b: BrandEntry) => {
    if (!out.some((x) => x.id === b.id)) out.push(b);
  };
  for (const { tokens, brand } of catalog.brandPhrases) {
    const phrase = tokens.join(" ");
    if (phrase.startsWith(norm) || (norm.length >= 3 && ` ${phrase}`.includes(` ${norm}`))) push(brand);
    if (out.length >= limit * 3) break;
  }
  return out.sort((a, b) => b.count - a.count).slice(0, limit);
}
