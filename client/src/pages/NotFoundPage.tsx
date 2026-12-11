import { Link } from 'react-router';

/** 404 — у публічному каркасі (шапка й футер сайту), тож її бачить і гість. */
export function NotFoundPage() {
  return (
    <section className="doc-page">
      <h1>Сторінку не знайдено</h1>
      <Link to="/">На головну</Link>
    </section>
  );
}
