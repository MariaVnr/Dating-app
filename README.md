# Сайт знайомств з рекомендаційною системою

Веб-застосунок для пошуку пар з гібридною рекомендаційною системою.
Курсова робота з дисципліни «Компоненти програмної інженерії».

## Вимоги

- Node.js 20+ (перевірено на 24), npm 10+
- Docker Desktop (для PostgreSQL і Mailpit)

## Запуск

```bash
npm install
cp server/.env.example server/.env
npm run db:up
npm run db:migrate -w server
npm run db:seed -w server
npm run dev
```

Перевірка: http://localhost:3000/api/health повертає `{"status":"ok","database":"up"}`.

## Структура

| Папка     | Вміст                                     |
| --------- | ----------------------------------------- |
| `shared/` | спільні схеми валідації Zod і типи        |
| `server/` | NestJS API, Prisma, Socket.IO             |
| `client/` | React SPA (Vite, Zustand, TanStack Query) |

## Скрипти

| Команда                       | Дія                                       |
| ----------------------------- | ----------------------------------------- |
| `npm run dev`                 | запуск усього в режимі розробки           |
| `npm run lint`                | перевірка ESLint                          |
| `npm run format`              | форматування Prettier                     |
| `npm test`                    | модульні тести сервера (Jest)             |
| `npm run db:studio -w server` | Prisma Studio — перегляд даних у браузері |
