import { PAGE_SIZE, type AccountStatus, type ComplaintStatus } from '@dating/shared';
import { ChevronLeftIcon, ChevronRightIcon } from '../../components/icons';

/** Перші літери слів імені: «Олександр К.» -> «ОК», «Ірина» -> «І». */
function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
}

/** Кольори кружечків з макета; колір обирається за id, тож у людини він завжди однаковий. */
const AVATAR_COLORS = ['#34d1bf', '#f5a623', '#4facfe', '#c56cf0', '#74b9ff', '#ff7675', '#55c57a'];

function colorFor(id: string): string {
  let sum = 0;
  for (const ch of id) sum += ch.charCodeAt(0);
  return AVATAR_COLORS[sum % AVATAR_COLORS.length];
}

/** Фото людини або кружечок з ініціалами. */
export function Avatar({
  id,
  name,
  photoUrl,
  size = 32,
}: {
  id: string;
  name: string;
  photoUrl: string | null;
  size?: number;
}) {
  const style = { width: size, height: size, fontSize: Math.round(size * 0.4) };
  if (photoUrl) return <img className="avatar" src={photoUrl} alt="" style={style} />;
  return (
    <span className="avatar" style={{ ...style, background: colorFor(id) }} aria-hidden="true">
      {initials(name)}
    </span>
  );
}

/** Скарга: лише «Нова» або «Закрита» (розглянута будь-яким рішенням). */
export function ComplaintStatusBadge({ status }: { status: ComplaintStatus }) {
  return status === 'PENDING' ? (
    <span className="badge badge-new">Нова</span>
  ) : (
    <span className="badge badge-ok">Закрита</span>
  );
}

/** Статус акаунта; заблокований зі строком — «Тимчасово». */
export function AccountStatusBadge({
  status,
  blockedUntil,
}: {
  status: AccountStatus;
  blockedUntil: string | null;
}) {
  if (status === 'ACTIVE') return <span className="badge badge-ok">Активний</span>;
  if (status === 'PENDING') return <span className="badge badge-muted">Неактивний</span>;
  return blockedUntil ? (
    <span className="badge badge-warn">Тимчасово</span>
  ) : (
    <span className="badge badge-new">Заблоковано</span>
  );
}

export function Pagination({
  page,
  total,
  onChange,
}: {
  page: number;
  total: number;
  onChange: (page: number) => void;
}) {
  if (total === 0) return null;
  const from = (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, total);
  const pages = Math.ceil(total / PAGE_SIZE);

  return (
    <div className="admin-pagination">
      <span>
        Показано {from}-{to} з {total}
      </span>
      <div className="admin-pages">
        <button
          type="button"
          aria-label="Попередня сторінка"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
        >
          <ChevronLeftIcon size={16} />
        </button>
        <span className="admin-page-current" aria-label={`Сторінка ${page} з ${pages}`}>
          {page}
        </span>
        <button
          type="button"
          aria-label="Наступна сторінка"
          disabled={page >= pages}
          onClick={() => onChange(page + 1)}
        >
          <ChevronRightIcon size={16} />
        </button>
      </div>
    </div>
  );
}
