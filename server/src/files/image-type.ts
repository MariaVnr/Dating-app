/**
 * «Магічні байти» — сигнатура на початку файлу, за якою формат визначається за вмістом.
 * mimetype надсилає клієнт, і його легко підробити (текстовий файл з типом image/png),
 * а сигнатуру справжнього зображення — ні.
 */
const SIGNATURES = [
  { type: 'image/png', bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] }, // ‰PNG\r\n␚\n
  { type: 'image/jpeg', bytes: [0xff, 0xd8, 0xff] }, // початок маркера SOI у JPEG
] as const;

export type ImageType = (typeof SIGNATURES)[number]['type'];

/** Розширення для збереженого файлу — за справжнім форматом, а не за назвою від клієнта. */
export const IMAGE_EXTENSIONS: Record<ImageType, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
};

/**
 * Чиста функція: дивиться лише на перші байти буфера.
 * Повертає 'image/png', 'image/jpeg' або null, якщо це не PNG і не JPEG (зокрема порожній буфер).
 */
export function detectImageType(buffer: Buffer): ImageType | null {
  const match = SIGNATURES.find(
    ({ bytes }) => buffer.length >= bytes.length && bytes.every((byte, i) => buffer[i] === byte),
  );
  return match?.type ?? null;
}
