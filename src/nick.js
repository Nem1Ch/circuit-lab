// Проверка никнейма: формат, «мусорные» ники и запрещённые слова (RU / KZ / EN).
// Тот же список и та же нормализация повторены в базе (supabase/setup.sql генерируется
// из этого файла командой `npm run sql`), поэтому обойти проверку, минуя сайт, нельзя.

export const NICK_MIN = 3;
export const NICK_MAX = 20;
export const PASS_MIN = 4;
export const PASS_MAX = 64;

// Буквы: латиница, русский и казахский алфавит
export const LETTERS = 'A-Za-zА-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІі';
const ALLOWED = new RegExp(`^[${LETTERS}0-9 _.\\-]+$`);
const LETTER = new RegExp(`[${LETTERS}]`, 'g');

// Корни ругательств. Ищутся как подстрока после нормализации (см. normVariants),
// поэтому «Xуй», «h.u.y», «сyка», «fuuuck», «f*ck» тоже ловятся.
export const BANNED = [
  // русский мат и оскорбления
  'хуй', 'хуе', 'хуё', 'хуя', 'хуи', 'нахуй', 'пизд', 'ебат', 'ебан', 'ебал', 'ебло', 'ебну', 'ебуч', 'ебёт', 'уеб', 'уёб',
  'заеб', 'выеб', 'долбоеб', 'бляд', 'блят', 'сука', 'суки', 'сучк', 'сучар', 'мудак', 'мудил', 'мудоз',
  'пидор', 'пидар', 'пидр', 'педик', 'педераст', 'гандон', 'гондон', 'шлюх', 'залуп', 'дроч', 'жопа', 'говн', 'дерьм',
  'дебил', 'чмо', 'шалав', 'проститут', 'секс', 'порн',
  // то же латиницей (транслит)
  'huy', 'huj', 'xuy', 'xyu', 'nahui', 'pizd', 'pzdc', 'ebat', 'eban', 'ebal', 'yeban', 'yebat', 'ebla', 'blyat', 'bliat',
  'suka', 'pidor', 'pidar', 'mudak', 'gandon', 'zalup', 'shluh', 'shlyuh', 'zhopa', 'jopa', 'dolboeb', 'debil',
  // казахский
  'сігейін', 'сігем', 'сіктір', 'сікті', 'сігіп', 'сікейін', 'қотақ', 'қутақ', 'жәлеп', 'жалап', 'көтіңе', 'амыңды',
  'шешеңді', 'шешеңнің', 'иттіңбаласы',
  'sigeyin', 'sigeiin', 'sikeyin', 'siktir', 'kotak', 'qotaq', 'jalap', 'zhalap', 'sheshendi',
  // английский
  'fuck', 'fuk', 'fck', 'shit', 'bitch', 'cunt', 'dick', 'cock', 'pussy', 'whore', 'slut', 'nigg', 'nigga', 'faggot',
  'asshole', 'bastard', 'porn', 'sex', 'nazi', 'hitler', 'rape', 'penis', 'vagina', 'dildo', 'boobs', 'tits',
];

// Ники, которые нельзя занять целиком (служебные и «пустые»)
export const RESERVED = [
  'admin', 'administrator', 'админ', 'администратор', 'moderator', 'модератор', 'root', 'system', 'система',
  'claude', 'circuitlab', 'circuit lab', 'support', 'поддержка',
  'guest', 'гость', 'қонақ', 'user', 'юзер', 'пользователь', 'player', 'игрок', 'ойыншы',
  'test', 'тест', 'name', 'имя', 'аты', 'nick', 'ник', 'nickname', 'никнейм', 'login', 'логин', 'null', 'undefined',
  'qwerty', 'йцукен', 'asdf', 'фыва', 'abc', 'абв', 'aaa', 'ааа', 'xxx', 'ххх',
];

// Похожие буквы: латиница ↔ кириллица, казахские буквы → русские, «цифры вместо букв»
const LAT2CYR = { a: 'а', e: 'е', o: 'о', p: 'р', c: 'с', x: 'х', y: 'у', k: 'к', m: 'м', t: 'т', h: 'н', b: 'в' };
const CYR2LAT = { а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', х: 'x', у: 'y', к: 'k', м: 'm', т: 't', н: 'h', в: 'b' };
const KK2RU = { ә: 'а', ғ: 'г', қ: 'к', ң: 'н', ө: 'о', ұ: 'у', ү: 'у', һ: 'х', і: 'и', ё: 'е' };
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's' };

const map = (s, table) => [...s].map(ch => table[ch] ?? ch).join('');
const squeeze = (s) => s.replace(/[^a-zа-я]/g, '').replace(/(.)\1+/g, '$1');

// Две «очищенные» версии строки: одна для сравнения по-кириллице, другая — по-латинице
export function normVariants(text) {
  const base = map(map(String(text).toLowerCase(), KK2RU), LEET);
  return [squeeze(map(base, LAT2CYR)), squeeze(map(base, CYR2LAT))];
}

// Приводим ник к виду, в котором он хранится как «ключ» (без учёта регистра и лишних пробелов)
export const tidyNick = (nick) => String(nick ?? '').trim().replace(/\s+/g, ' ');
export const nickKey = (nick) => tidyNick(nick).toLowerCase();

const bannedNorm = BANNED.map(normVariants);

// Возвращает null, если ник подходит, иначе код причины (тексты — в i18n: nick.<код>)
export function checkNick(raw) {
  const nick = tidyNick(raw);
  const len = [...nick].length;
  if (len < NICK_MIN) return 'short';
  if (len > NICK_MAX) return 'long';
  if (!ALLOWED.test(nick)) return 'chars';
  const letters = nick.match(LETTER) || [];
  if (letters.length < 2) return 'letters';
  if (new Set(letters.map(l => l.toLowerCase())).size < 2) return 'junk';
  if (RESERVED.includes(nick.toLowerCase())) return 'reserved';
  const [cyr, lat] = normVariants(nick);
  if (bannedNorm.some(([bc, bl]) => cyr.includes(bc) || lat.includes(bl))) return 'bad';
  return null;
}

export function checkPass(pass) {
  const p = String(pass ?? '');
  if (p.length < PASS_MIN) return 'short';
  if (p.length > PASS_MAX) return 'long';
  return null;
}
