import { useId, useState, type ChangeEvent } from 'react';
import { PHOTO_MAX_MB, PHOTO_MIME_TYPES, PHOTOS_MAX } from '@dating/shared';
import { useDeletePhoto, useMyPhotos, useSetMainPhoto, useUploadPhoto } from '../hooks/profile';
import { errorMessage } from '../utils/form';
import { CameraIcon, PlusIcon, XIcon } from './icons';

/**
 * Фото профілю (FR-24: від 1 до 6): сітка 3×2. Фото завантажується одразу при виборі файлу —
 * воно належить User, тому анкета для цього не потрібна. Порядок — за position, перше — головне.
 */
export function PhotoGrid() {
  const photos = useMyPhotos();
  const upload = useUploadPhoto();
  const remove = useDeletePhoto();
  const makeMain = useSetMainPhoto();
  const [clientError, setClientError] = useState<string>();
  const inputId = useId(); // унікальний id, щоб label-клітинки відкривали саме цей input

  const list = photos.data ?? [];
  const busy = upload.isPending || remove.isPending || makeMain.isPending;

  /** Нова дія — старі помилки вже неактуальні. */
  const resetErrors = () => {
    setClientError(undefined);
    upload.reset();
    remove.reset();
    makeMain.reset();
  };

  const handleFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // інакше вибір того самого файлу вдруге не викличе onChange
    if (!file) return;
    resetErrors();
    // Ті самі обмеження, що й на сервері, — щоб не чекати відповіді на явно невдалий файл
    if (!PHOTO_MIME_TYPES.includes(file.type)) {
      setClientError('Дозволені лише фото у форматі JPEG або PNG');
      return;
    }
    if (file.size > PHOTO_MAX_MB * 1024 * 1024) {
      setClientError(`Розмір фото не може перевищувати ${PHOTO_MAX_MB} МБ`);
      return;
    }
    upload.mutate(file);
  };

  const serverError = [upload, remove, makeMain].find((m) => m.isError)?.error;
  const error = clientError ?? (serverError ? errorMessage(serverError) : undefined);

  return (
    <div className="photos">
      {/* Один справжній input; клітинки «Додати» і «+» — це label для нього */}
      <input
        id={inputId}
        type="file"
        accept="image/jpeg,image/png"
        className="visually-hidden photo-input"
        onChange={handleFile}
        disabled={busy || list.length >= PHOTOS_MAX}
      />
      <div className="photo-grid">
        {Array.from({ length: PHOTOS_MAX }, (_, i) => {
          const photo = list[i];
          if (photo) {
            return (
              <div key={photo.id} className="photo-cell photo-filled">
                <img src={photo.url} alt={i === 0 ? 'Головне фото' : `Фото ${i + 1}`} />
                {i === 0 ? (
                  <span className="photo-badge">Головне</span>
                ) : (
                  <button
                    type="button"
                    className="photo-main-btn"
                    disabled={busy}
                    onClick={() => {
                      resetErrors();
                      makeMain.mutate(photo.id);
                    }}
                  >
                    Зробити головним
                  </button>
                )}
                <button
                  type="button"
                  className="photo-remove"
                  aria-label="Видалити фото"
                  disabled={busy}
                  onClick={() => {
                    resetErrors();
                    remove.mutate(photo.id);
                  }}
                >
                  <XIcon size={14} />
                </button>
              </div>
            );
          }
          // Перша порожня клітинка — «Додати», решта — пунктирні з «+»
          return i === list.length ? (
            <label key={i} htmlFor={inputId} className="photo-cell photo-add">
              {upload.isPending ? (
                'Завантаження…'
              ) : (
                <>
                  <CameraIcon size={24} />
                  Додати
                </>
              )}
            </label>
          ) : (
            <label key={i} htmlFor={inputId} className="photo-cell photo-empty">
              <PlusIcon size={20} />
              <span className="visually-hidden">Додати фото</span>
            </label>
          );
        })}
      </div>
      <p className="field-hint">JPG або PNG до {PHOTO_MAX_MB} МБ.</p>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
