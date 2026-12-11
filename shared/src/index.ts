// Спільні для сервера й клієнта схеми валідації та типи.
// Сервер перевіряє ними тіло запиту (ZodValidationPipe), клієнт — форми до відправки.
import './zod-config.js'; // має бути першим: налаштовує мову повідомлень Zod
export * from './enums.js';
export * from './auth.js';
export * from './errors.js';
export * from './age.js';
export * from './cities.js';
export * from './profile.js';
export * from './recommendations.js';
export * from './interactions.js';
export * from './complaints.js';
export * from './admin.js';
export * from './plural.js';
export * from './profile-stats.js';
export * from './chat.js';
