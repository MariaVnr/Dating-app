import type { ReactNode } from 'react';
import { Link } from 'react-router';

/** Каркас текстової сторінки */
export function DocPage({
  title,
  intro,
  children,
}: {
  title: string;
  intro: string;
  children: ReactNode;
}) {
  return (
    <article className="doc-page" aria-labelledby="doc-title">
      <Link to="/" className="doc-back">
        {'<- На головну'}
      </Link>
      <h1 id="doc-title">{title}</h1>
      <p className="doc-intro">{intro}</p>
      {children}
    </article>
  );
}
