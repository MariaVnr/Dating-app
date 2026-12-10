/** Тимчасова сторінка для ще не реалізованих модулів. */
export function PlaceholderPage({ title, uc }: { title: string; uc: string }) {
  return (
    <section>
      <h1>{title}</h1>
      <p className="muted">Сторінка буде реалізована разом з відповідним модулем ({uc}).</p>
    </section>
  );
}
