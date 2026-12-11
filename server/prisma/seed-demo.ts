// Демо-дані для показу: 80 користувачів з анкетами, фото, лайками й парами.
// Запуск:   npm run db:seed:demo -w server             (спочатку прибирає старі демо-дані)
// Прибрати: npm run db:seed:demo -w server -- --clean
// Потрібен словник інтересів: спершу npm run db:seed -w server
import 'dotenv/config';
import { ConfigService } from '@nestjs/config';
import {
  PrismaClient,
  type ComplaintReason,
  type ComplaintStatus,
  type DatingGoal,
  type Gender,
  type InteractionType,
} from '@prisma/client';
import * as argon2 from 'argon2';
import { crc32, deflateSync } from 'node:zlib';
import { UA_CITIES } from '@dating/shared';
import { validateEnv, type Env } from '../src/config/env';
import { FileStorageService } from '../src/files/file-storage.service';
import { utcDay } from '../src/recommendations/profile-card.service';

const DEMO_DOMAIN = '@sparkmatch.test';
const USERS_COUNT = 80;
const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

const prisma = new PrismaClient();
const env = validateEnv(process.env);
// Той самий сервіс, що й у застосунку: фото потраплять у UPLOAD_DIR і відкриватимуться за /uploads/...
const files = new FileStorageService(new ConfigService<Env, true>(env));

// ---------- Випадковість з фіксованим зерном ----------

/**
 * Генератор псевдовипадкових чисел mulberry32: з тим самим зерном дає ту саму послідовність.
 */
function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const random = mulberry32(2026);
const randInt = (min: number, max: number) => min + Math.floor(random() * (max - min + 1));
const pick = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)];
function sample<T>(items: readonly T[], count: number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, count);
}

// ---------- PNG-заглушка без бібліотек ----------

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Блок PNG: довжина даних, тип, дані, контрольна сума CRC32 від типу й даних. */
function pngChunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

/** Однотонне зображення width×height у форматі PNG (RGB, 8 біт на канал). */
function solidPng(width: number, height: number, [r, g, b]: [number, number, number]): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // біт на канал
  header[9] = 2; // тип кольору: RGB

  const row = Buffer.alloc(1 + width * 3);
  for (let x = 0; x < width; x++) row.set([r, g, b], 1 + x * 3);
  const pixels = Buffer.concat(Array.from({ length: height }, () => row));

  return Buffer.concat([
    PNG_SIGNATURE,
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(pixels)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

const PHOTO_COLORS: [number, number, number][] = [
  [233, 30, 99],
  [156, 39, 176],
  [63, 81, 181],
  [3, 169, 244],
  [0, 150, 136],
  [139, 195, 74],
  [255, 193, 7],
  [255, 87, 34],
  [121, 85, 72],
  [96, 125, 139],
];

// ---------- Дані анкет ----------

const NAMES: Record<Gender, string[]> = {
  FEMALE: [
    'Олена',
    'Анна',
    'Марія',
    'Софія',
    'Катерина',
    'Юлія',
    'Дарина',
    'Ірина',
    'Вікторія',
    'Наталія',
    'Оксана',
    'Христина',
    'Аліна',
    'Тетяна',
    'Ольга',
    'Яна',
    'Анастасія',
    "Мар'яна",
    'Леся',
    'Ганна',
  ],
  MALE: [
    'Андрій',
    'Олександр',
    'Дмитро',
    'Максим',
    'Богдан',
    'Іван',
    'Тарас',
    'Сергій',
    'Євген',
    'Роман',
    'Назар',
    'Владислав',
    'Михайло',
    'Остап',
    'Артем',
    'Денис',
    'Юрій',
    'Василь',
    'Олег',
    'Петро',
  ],
};

const BIOS = [
  'Люблю ранкову каву й довгі прогулянки містом.',
  'Шукаю людину, з якою цікаво і говорити, і мовчати.',
  'Подорожую при кожній нагоді, мрію побачити Карпати взимку.',
  'Працюю в ІТ, вечорами граю на гітарі.',
  'Обожнюю настільні ігри та нові знайомства.',
  'Читаю, бігаю, готую. Можу порадити гарну книжку.',
  '',
];

/** Частки цілей знайомства серед демо-користувачів. */
const GOAL_WEIGHTS: [DatingGoal, number][] = [
  ['SERIOUS_RELATIONSHIP', 0.35],
  ['CASUAL_DATING', 0.2],
  ['FRIENDSHIP', 0.2],
  ['COMMUNICATION', 0.25],
];
function randomGoal(): DatingGoal {
  let x = random();
  for (const [goal, weight] of GOAL_WEIGHTS) {
    if ((x -= weight) < 0) return goal;
  }
  return 'COMMUNICATION';
}

function randomCity() {
  const x = random();
  const name = x < 0.4 ? 'Київ' : x < 0.75 ? 'Львів' : pick(UA_CITIES).name;
  return UA_CITIES.find((c) => c.name === name)!;
}

function birthDateForAge(age: number, now: Date): Date {
  const start = Date.UTC(now.getUTCFullYear() - age - 1, now.getUTCMonth(), now.getUTCDate());
  return new Date(start + randInt(1, 364) * DAY_MS);
}

interface DemoUser {
  index: number;
  email: string;
  name: string;
  gender: Gender;
  age: number;
  city: string;
  latitude: number;
  longitude: number;
  goal: DatingGoal;
  preferredGender: Gender | null;
  ageMin: number;
  ageMax: number;
  maxDistanceKm: number;
  lastActiveAt: Date;
  createdAt: Date;
}

const emailFor = (index: number) => `demo${String(index).padStart(2, '0')}${DEMO_DOMAIN}`;

function makeUser(index: number, now: Date): DemoUser {
  const gender: Gender = index % 2 === 1 ? 'FEMALE' : 'MALE';
  const age = randInt(18, 45);
  const city = randomCity();
  const activeToday = random() < 0.5;
  const newToday = index % 13 === 0; // 6 анкет «сьогоднішні» — для них бонус B
  return {
    index,
    email: emailFor(index),
    name: pick(NAMES[gender]),
    gender,
    age,
    city: city.name,
    latitude: city.lat,
    longitude: city.lng,
    goal: randomGoal(),
    preferredGender: random() < 0.85 ? (gender === 'MALE' ? 'FEMALE' : 'MALE') : null,
    ageMin: Math.max(18, age - 6),
    ageMax: Math.min(99, age + 8),
    maxDistanceKm: pick([50, 50, 100, 500]),
    lastActiveAt: new Date(
      now.getTime() - (activeToday ? randInt(0, 10) : 7 * 24 + randInt(0, 12)) * HOUR_MS,
    ),
    createdAt: new Date(
      now.getTime() - (newToday ? randInt(1, 10) * HOUR_MS : randInt(10, 90) * DAY_MS),
    ),
  };
}

/**
 * Сценарій для показу:
 * demo01 (Олена, Київ) — від її імені входимо на захисті. У неї вже 20 оцінок і 5 лайків,
 * тож працює колаборативна частина. demo02–demo04 уже лайкнули її: коли вона лайкне
 * когось із них у стрічці, одразу з'явиться пара («Це взаємно!»).
 */
function applyScenario(users: DemoUser[], now: Date) {
  const kyiv = UA_CITIES.find((c) => c.name === 'Київ')!;
  const common = { city: kyiv.name, latitude: kyiv.lat, longitude: kyiv.lng, lastActiveAt: now };
  Object.assign(users[0], {
    ...common,
    name: 'Олена',
    gender: 'FEMALE',
    age: 23,
    goal: 'SERIOUS_RELATIONSHIP',
    preferredGender: 'MALE',
    ageMin: 20,
    ageMax: 35,
    maxDistanceKm: 500,
  });
  const admirers: [string, number, DatingGoal][] = [
    ['Андрій', 24, 'SERIOUS_RELATIONSHIP'],
    ['Тарас', 26, 'COMMUNICATION'],
    ['Максим', 28, 'SERIOUS_RELATIONSHIP'],
  ];
  admirers.forEach(([name, age, goal], i) => {
    Object.assign(users[i + 1], {
      ...common,
      name,
      gender: 'MALE',
      age,
      goal,
      preferredGender: 'FEMALE',
      ageMin: 20,
      ageMax: 35,
      maxDistanceKm: 50,
    });
  });
}

// ---------- Оцінки ----------

type Rating = { fromUserId: string; toUserId: string; type: InteractionType };

function makeRatings(
  users: (DemoUser & { id: string })[],
  now: Date,
): { ratings: Rating[]; olenaChats: string[] } {
  const ratings = new Map<string, Rating>(); // ключ «хто>кого» — одна оцінка на пару
  const rate = (from: string, to: string, type: InteractionType) =>
    ratings.set(`${from}>${to}`, { fromUserId: from, toUserId: to, type });

  const [olena, ...others] = users;
  const admirers = users.slice(1, 4);

  const ratedByOlena = sample(
    others.filter((u) => u.gender === 'MALE' && u.index > 4),
    20,
  );
  ratedByOlena.forEach((u, i) => rate(olena.id, u.id, i < 5 ? 'LIKE' : 'SKIP'));

  for (const u of users.slice(4, 34)) {
    const pool = others.filter(
      (c) => c.id !== u.id && (u.preferredGender === null || c.gender === u.preferredGender),
    );
    for (const c of sample(pool, randInt(20, 28)))
      rate(u.id, c.id, random() < 0.45 ? 'LIKE' : 'SKIP');
  }

  for (const a of admirers) rate(a.id, olena.id, 'LIKE');

  const reported = new Set(DEMO_COMPLAINTS.map(([, target]) => target));
  const olenaChats = users
    .filter(
      (u) =>
        u.gender === 'MALE' &&
        u.index > 4 &&
        fitsFilters(olena, u) &&
        fitsFilters(u, olena) &&
        !reported.has(u.index) &&
        !ratings.has(`${olena.id}>${u.id}`),
    )
    .sort((a, b) => Number(isActiveToday(b, now)) - Number(isActiveToday(a, now)))
    .slice(0, 4)
    .map((u) => u.id);
  for (const id of olenaChats) {
    rate(olena.id, id, 'LIKE');
    rate(id, olena.id, 'LIKE');
  }
  return { ratings: [...ratings.values()], olenaChats };
}

function fitsFilters(seeker: DemoUser, candidate: DemoUser): boolean {
  return (
    (seeker.preferredGender === null || candidate.gender === seeker.preferredGender) &&
    candidate.age >= seeker.ageMin &&
    candidate.age <= seeker.ageMax
  );
}

const isActiveToday = (u: DemoUser, now: Date) => now.getTime() - u.lastActiveAt.getTime() < DAY_MS;

type DatedRating = Rating & { createdAt: Date };

const between = (from: number, to: number) => new Date(from + random() * Math.max(0, to - from));

function dateRatings(
  ratings: Rating[],
  users: (DemoUser & { id: string })[],
  now: Date,
): DatedRating[] {
  const byId = new Map(users.map((u) => [u.id, u]));
  const twoWeeksAgo = now.getTime() - 14 * DAY_MS;
  return ratings.map((r) => {
    const from = byId.get(r.fromUserId)!;
    const to = byId.get(r.toUserId)!;
    const earliest = Math.max(twoWeeksAgo, from.createdAt.getTime(), to.createdAt.getTime());
    const latest = Math.min(now.getTime(), from.lastActiveAt.getTime());
    return { ...r, createdAt: between(earliest, latest) };
  });
}

function mutualMatches(ratings: DatedRating[]) {
  const likes = new Map(
    ratings.filter((r) => r.type === 'LIKE').map((r) => [`${r.fromUserId}>${r.toUserId}`, r]),
  );
  const pairs = new Map<string, { userAId: string; userBId: string; createdAt: Date }>();
  for (const like of likes.values()) {
    const back = likes.get(`${like.toUserId}>${like.fromUserId}`);
    if (!back) continue;
    const [userAId, userBId] =
      like.fromUserId < like.toUserId
        ? [like.fromUserId, like.toUserId]
        : [like.toUserId, like.fromUserId];
    const createdAt = like.createdAt > back.createdAt ? like.createdAt : back.createdAt;
    pairs.set(`${userAId}>${userBId}`, { userAId, userBId, createdAt });
  }
  return [...pairs.values()];
}

// ---------- Повідомлення (чати) ----------

type Line = ['me' | 'them', string];

const OLENA_DIALOGS: { unread: number; lines: Line[] }[] = [
  {
    unread: 2,
    lines: [
      ['them', 'Привіт! Бачу, ти теж любиш подорожі. Де була востаннє?'],
      ['me', 'Привіт! Восени їздила в Карпати, на Говерлу.'],
      ['them', 'Ого, круто! Я тільки збираюсь туди взимку.'],
      ['me', 'Взимку там дуже гарно, але потрібне добре спорядження.'],
      ['them', 'Порадиш, що взяти?'],
      ['them', "І, може, вип'ємо якось кави - розкажеш детальніше?"],
    ],
  },
  {
    unread: 0,
    lines: [
      ['them', 'Привіт! Як минають вихідні?'],
      ['me', 'Привіт! Була на волонтерстві в притулку для тварин.'],
      ['them', 'Це дуже класно. Давно там допомагаєш?'],
      ['me', 'Уже майже рік, щосуботи.'],
      ['them', 'Я теж хотів спробувати. Туди можна просто прийти?'],
      ['me', 'Так, напиши мені в суботу - розповім, як записатися.'],
      ['them', 'Домовились, дякую!'],
      ['me', 'Нема за що :)'],
    ],
  },
  {
    unread: 1,
    lines: [
      ['me', 'Привіт! Що любиш робити у вільний час?'],
      ['them', 'Привіт! Граю в настільні ігри з друзями. А ти?'],
      ['me', 'О, я теж! Особливо «Кодові імена» великою компанією.'],
      ['them', 'У четвер у нас ігровий вечір в антикафе. Приєднаєшся?'],
    ],
  },
];

/** Репліки для решти пар. */
const SMALL_TALK = [
  'Привіт!',
  'Привіт, як справи?',
  'Добре, дякую! А в тебе?',
  'Теж непогано :)',
  'Чим займаєшся на вихідних?',
  'Люблю гуляти містом і пити каву.',
  'Класні фото в анкеті!',
  'Дякую :)',
  'Може, зустрінемось якось?',
  'Із задоволенням!',
];

type DemoMessage = {
  matchId: string;
  senderId: string;
  text: string;
  createdAt: Date;
  readAt: Date | null;
};

/** count моментів у [from, to], від старих до нових. */
const sortedTimes = (count: number, from: number, to: number) =>
  Array.from({ length: count }, () => between(from, to)).sort((a, b) => +a - +b);

/** Прочитано через 1-60 хв після надсилання, але не пізніше, ніж «зараз». */
const readAfter = (sent: Date, now: Date) =>
  new Date(Math.min(sent.getTime() + randInt(1, 60) * 60 * 1000, now.getTime()));

function makeMessages(
  matches: { id: string; userAId: string; userBId: string; createdAt: Date }[],
  olenaId: string,
  olenaChats: string[],
  now: Date,
): DemoMessage[] {
  const messages: DemoMessage[] = [];
  const partnerOf = (m: { userAId: string; userBId: string }, id: string) =>
    m.userAId === id ? m.userBId : m.userAId;

  // Олена: 3 листування за останні дні; 4-та пара - без повідомлень
  OLENA_DIALOGS.forEach(({ unread, lines }, i) => {
    const partnerId = olenaChats[i];
    const match = matches.find((m) => partnerOf(m, olenaId) === partnerId);
    if (!match) return;
    const end = now.getTime() - 5 * 60 * 1000;
    const start = Math.min(
      Math.max(match.createdAt.getTime(), now.getTime() - 3 * DAY_MS),
      end - HOUR_MS,
    );
    const times = sortedTimes(lines.length, start, end);
    lines.forEach(([who, text], j) => {
      const isUnread = j >= lines.length - unread; // останні unread реплік - від нього, не прочитані
      messages.push({
        matchId: match.id,
        senderId: who === 'me' ? olenaId : partnerId,
        text,
        createdAt: times[j],
        readAt: isUnread ? null : readAfter(times[j], now),
      });
    });
  });

  const scripted = new Set(olenaChats);
  for (const m of matches) {
    const withOlena = m.userAId === olenaId || m.userBId === olenaId;
    if (withOlena && scripted.has(partnerOf(m, olenaId))) continue;
    const times = sortedTimes(randInt(0, 6), m.createdAt.getTime(), now.getTime());
    for (const at of times) {
      const fresh = now.getTime() - at.getTime() < DAY_MS;
      messages.push({
        matchId: m.id,
        senderId: random() < 0.5 ? m.userAId : m.userBId,
        text: pick(SMALL_TALK),
        createdAt: at,
        readAt: fresh ? null : readAfter(at, now),
      });
    }
  }
  return messages;
}

// ---------- Перегляди анкет (статистика профілю) ----------

/**
 * Кожна оцінка — це й перегляд у день оцінки; плюс кожному користувачу 5-15 випадкових
 * переглядів від інших за 14 діб (не раніше реєстрації обох). Повтори тієї ж пари за ту саму
 * добу прибирає skipDuplicates, як і в ProfileCardService.recordView.
 */
function makeViews(ratings: DatedRating[], users: (DemoUser & { id: string })[], now: Date) {
  const views = ratings.map((r) => ({
    viewerId: r.fromUserId,
    targetId: r.toUserId,
    day: utcDay(r.createdAt),
    createdAt: r.createdAt,
  }));
  const twoWeeksAgo = now.getTime() - 14 * DAY_MS;
  for (const target of users) {
    const others = users.filter((u) => u.id !== target.id);
    for (let i = randInt(5, 15); i > 0; i--) {
      const viewer = pick(others);
      const earliest = Math.max(
        twoWeeksAgo,
        target.createdAt.getTime(),
        viewer.createdAt.getTime(),
      );
      const at = between(earliest, now.getTime());
      views.push({ viewerId: viewer.id, targetId: target.id, day: utcDay(at), createdAt: at });
    }
  }
  return views;
}

// ---------- Скарги й блокування (для панелі адміністратора) ----------

/** Скарга: хто (номер demo) на кого, причина, статус, коментар, скільки годин тому. */
type DemoComplaint = [number, number, ComplaintReason, ComplaintStatus, string | null, number];

/**
 * Фіксований набір без random(): послідовність випадкових чисел для решти даних не змінюється.
 * demo40 — 3 нові скарги; demo47 — 2 нові і 1 відхилена; demo55 — 1 нова і 1 відхилена;
 * demo60 і demo66 уже заблоковані — їхні скарги розглянуто (RESOLVED). demo01–demo04 не чіпаємо.
 */
const DEMO_COMPLAINTS: DemoComplaint[] = [
  [5, 40, 'FAKE_PROFILE', 'PENDING', 'Фото взяті з чужого Instagram-акаунту', 3],
  [9, 40, 'FAKE_PROFILE', 'PENDING', null, 20],
  [12, 40, 'SPAM', 'PENDING', 'Одразу просить перейти в Telegram', 30],
  [7, 47, 'OFFENSIVE_MESSAGES', 'PENDING', 'Грубо відповідає після лайку', 6],
  [15, 47, 'OFFENSIVE_MESSAGES', 'PENDING', null, 50],
  [11, 47, 'INAPPROPRIATE_CONTENT', 'REJECTED', null, 120],
  [20, 55, 'OTHER', 'PENDING', 'Вказує неправдивий вік', 12],
  [23, 55, 'SPAM', 'REJECTED', 'Посилання в описі', 96],
  [6, 60, 'SPAM', 'RESOLVED', 'Реклама в кожному повідомленні', 48],
  [8, 66, 'FAKE_PROFILE', 'RESOLVED', 'Шахрайство: просить гроші', 72],
];

/** Заблоковані: demo60 — на 7 днів, demo66 — безстроково. */
const DEMO_BLOCKS: [number, ComplaintReason, number | null, string][] = [
  [60, 'SPAM', 7, 'Масова розсилка реклами'],
  [66, 'FAKE_PROFILE', null, 'Шахрайство, підтверджене кількома скаргами'],
];

async function seedComplaints(users: (DemoUser & { id: string })[], now: Date) {
  const id = (index: number) => users[index - 1].id;
  const ago = (hours: number) => new Date(now.getTime() - hours * HOUR_MS);

  await prisma.complaint.createMany({
    data: DEMO_COMPLAINTS.map(([from, to, reason, status, comment, hours]) => ({
      reporterId: id(from),
      targetId: id(to),
      reason,
      status,
      comment,
      createdAt: ago(hours),
      // Розглянуті — через кілька годин після подання
      resolvedAt: status === 'PENDING' ? null : ago(hours - 2),
    })),
  });
  // Як у ComplaintsService: автор скарги більше не бачить цю анкету (наявна оцінка лишається)
  await prisma.interaction.createMany({
    data: DEMO_COMPLAINTS.map(([from, to, , , , hours]) => ({
      fromUserId: id(from),
      toUserId: id(to),
      type: 'SKIP' as const,
      createdAt: ago(hours), // оцінка — в момент скарги, а не «зараз»
    })),
    skipDuplicates: true,
  });

  for (const [index, reason, days, comment] of DEMO_BLOCKS) {
    await prisma.user.update({
      where: { id: id(index) },
      data: {
        status: 'BLOCKED',
        blockedAt: ago(24),
        blockedUntil: days === null ? null : new Date(ago(24).getTime() + days * DAY_MS),
        blockReason: reason,
        blockComment: comment,
      },
    });
  }
  return DEMO_COMPLAINTS.length;
}

// ---------- Прибирання ----------

/** Видаляє лише демо-користувачів (каскадом — їхні анкети, фото, оцінки, пари, скарги) і файли їхніх фото. */
async function clean(): Promise<number> {
  const where = { email: { endsWith: DEMO_DOMAIN } };
  const photos = await prisma.photo.findMany({
    where: { user: where },
    select: { fileName: true },
  });
  for (const { fileName } of photos) await files.remove(fileName);
  const { count } = await prisma.user.deleteMany({ where });
  return count;
}

// ---------- Створення ----------

async function seed() {
  const interests = await prisma.interest.findMany({ select: { id: true } });
  if (interests.length === 0) {
    throw new Error('Словник інтересів порожній - спершу npm run db:seed -w server');
  }
  await files.onModuleInit(); // створює UPLOAD_DIR, якщо її ще немає

  const now = new Date();
  const users = Array.from({ length: USERS_COUNT }, (_, i) => makeUser(i + 1, now));
  applyScenario(users, now);

  // Один хеш для всіх: пароль однаковий, а Argon2 навмисно повільний
  const passwordHash = await argon2.hash(process.env.DEMO_PASSWORD ?? 'Demo12345');

  const created: (DemoUser & { id: string })[] = [];
  for (const u of users) {
    const { id } = await prisma.user.create({
      data: {
        email: u.email,
        passwordHash,
        status: 'ACTIVE',
        name: u.name,
        birthDate: birthDateForAge(u.age, now),
        gender: u.gender,
        createdAt: u.createdAt,
        lastActiveAt: u.lastActiveAt,
        profile: {
          create: {
            city: u.city,
            latitude: u.latitude,
            longitude: u.longitude,
            bio: pick(BIOS),
            goal: u.goal,
            preferredGender: u.preferredGender,
            ageMin: u.ageMin,
            ageMax: u.ageMax,
            maxDistanceKm: u.maxDistanceKm,
            createdAt: u.createdAt, // від цієї дати рахується бонус B
            interests: {
              create: sample(interests, randInt(4, 8)).map((i) => ({ interestId: i.id })),
            },
          },
        },
      },
      select: { id: true },
    });

    // 1–2 фото; зберігаємо через FileStorageService — він перевіряє підпис PNG, як при завантаженні
    const colors = sample(PHOTO_COLORS, randInt(1, 2));
    for (const [position, color] of colors.entries()) {
      const buffer = solidPng(480, 600, color);
      const fileName = await files.save({ buffer, mimetype: 'image/png', size: buffer.length });
      await prisma.photo.create({ data: { userId: id, fileName, position } });
    }
    created.push({ ...u, id });
  }

  const rated = makeRatings(created, now);
  const ratings = dateRatings(rated.ratings, created, now);
  await prisma.interaction.createMany({ data: ratings });
  const matches = mutualMatches(ratings);
  await prisma.match.createMany({ data: matches });
  const { count: views } = await prisma.profileView.createMany({
    data: makeViews(ratings, created, now),
    skipDuplicates: true,
  });
  const complaints = await seedComplaints(created, now);
  const { count: messages } = await prisma.message.createMany({
    data: makeMessages(
      await prisma.match.findMany({ where: { userA: { email: { endsWith: DEMO_DOMAIN } } } }),
      created[0].id,
      rated.olenaChats,
      now,
    ),
  });

  const withCf = new Set(
    created
      .filter((u) => {
        const mine = ratings.filter((r) => r.fromUserId === u.id);
        return mine.length >= 20 && mine.filter((r) => r.type === 'LIKE').length >= 3;
      })
      .map((u) => u.email),
  );
  console.log(
    `Демо-дані готові: користувачів ${created.length}, оцінок ${ratings.length}, пар ${matches.length}, ` +
      `з колаборативною частиною ${withCf.size}, переглядів ${views}, повідомлень ${messages}, ` +
      `скарг ${complaints}, ` +
      `заблоковано ${DEMO_BLOCKS.length}.`,
  );
  console.log(
    `Вхід: ${emailFor(1)} / пароль DEMO_PASSWORD (за замовчуванням Demo12345). ` +
      `${emailFor(2)} - ${emailFor(4)} уже лайкнули її - лайк у відповідь створить пару.`,
  );
}

async function main() {
  const removed = await clean();
  if (removed > 0) console.log(`Видалено старих демо-користувачів: ${removed}`);
  if (process.argv.includes('--clean')) return;
  await seed();
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
