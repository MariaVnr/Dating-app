// Початкові дані: словник інтересів і обліковий запис адміністратора.
// Запуск: npm run db:seed -w server  (можна повторювати — дублікатів не буде)
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

const INTERESTS: Record<string, string[]> = {
  Спорт: ['Біг', 'Фітнес', 'Йога', 'Велоспорт', 'Плавання', 'Футбол', 'Танці', 'Скелелазіння'],
  Мистецтво: ['Музика', 'Кіно', 'Театр', 'Малювання', 'Фотографія', 'Література', 'Живі концерти'],
  Відпочинок: ['Подорожі', 'Походи', 'Кемпінг', 'Настільні ігри', 'Відеоігри', 'Кулінарія', 'Кава'],
  Розвиток: ['Програмування', 'Іноземні мови', 'Психологія', 'Наука', 'Історія', 'Волонтерство'],
  Інше: ['Тварини', 'Мода', 'Автомобілі', 'Садівництво', 'Медитація', 'Стендап'],
};

async function main() {
  for (const [category, names] of Object.entries(INTERESTS)) {
    for (const name of names) {
      await prisma.interest.upsert({
        where: { name },
        update: { category },
        create: { name, category },
      });
    }
  }

  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  if (email && password) {
    await prisma.user.upsert({
      where: { email },
      update: {},
      create: {
        email,
        passwordHash: await argon2.hash(password),
        role: 'ADMIN',
        status: 'ACTIVE',
        name: 'Адміністратор',
        birthDate: new Date('1990-01-01'),
        gender: 'FEMALE',
      },
    });
  }

  const count = await prisma.interest.count();
  console.log(`Seed готово: інтересів ${count}, адміністратор ${email ?? '(не задано)'}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
