import { useState } from 'react';
import { useNavigate } from 'react-router';
import { createProfileSchema, type ProfileView } from '@dating/shared';
import { AlertError } from '../../components/Field';
import { PhotoGrid } from '../../components/PhotoGrid';
import { PersonalFields } from '../../components/profile-form/PersonalFields';
import { PreferenceFields } from '../../components/profile-form/PreferenceFields';
import {
  changedFields,
  fromProfileView,
  type ProfileFormValues,
} from '../../components/profile-form/values';
import { useLogout } from '../../hooks/auth';
import { useMyProfile, useUpdateProfile } from '../../hooks/profile';
import { useFormValidation } from '../../hooks/useFormValidation';
import { errorMessage, serverErrorText } from '../../utils/form';
import { DeleteProfileDialog } from './DeleteProfileDialog';
import { ProfileStatsCards } from './ProfileStatsCards';

/** UC-04: «Мій профіль» — перегляд і редагування анкети (макет 09). */
export function ProfilePage() {
  const profile = useMyProfile();
  if (profile.isPending) return <p className="muted">Завантаження…</p>;
  if (profile.isError) return <AlertError>{errorMessage(profile.error)}</AlertError>;
  return <ProfileEditor profile={profile.data} />;
}

/** Окремий компонент: початковий стан форми будується із завантаженої анкети. */
function ProfileEditor({ profile }: { profile: ProfileView }) {
  // Збережені значення — завжди з кешу; форма — те, що користувач змінює зараз
  const saved = fromProfileView(profile);
  const [form, setForm] = useState<ProfileFormValues>(saved);
  const [justSaved, setJustSaved] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  // Уся анкета перевіряється тією ж схемою, що при створенні: усі поля завжди заповнені
  const validation = useFormValidation(createProfileSchema, form);
  const update = useUpdateProfile();
  const logout = useLogout();
  const navigate = useNavigate();

  // Порівнюємо вже перевірені значення (без зайвих пробілів): «Марія » — не зміна
  const changes = validation.result.success
    ? changedFields(saved, validation.result.data)
    : changedFields(saved, form);
  const hasChanges = Object.keys(changes).length > 0;
  const canSave = validation.isValid && hasChanges && !update.isPending;

  const change = (patch: Partial<ProfileFormValues>) => {
    setForm((f) => ({ ...f, ...patch }));
    setJustSaved(false); // плашка «Зміни збережено» вже неактуальна
    update.reset();
  };

  /** «Скасувати»: повернути збережені значення. */
  const cancel = () => {
    setForm(saved);
    setJustSaved(false);
    update.reset();
  };

  const save = () => {
    if (!canSave) {
      validation.touchAll();
      return;
    }
    // PATCH — лише змінені поля
    update.mutate(changes, {
      onSuccess: (view) => {
        setForm(fromProfileView(view));
        setJustSaved(true);
      },
    });
  };

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <div className="profile-page">
      <form
        className="profile-main"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
        onBlur={validation.handleBlur}
        noValidate
      >
        <h1 className="onb-title">Мій профіль</h1>

        <section className="profile-card" aria-labelledby="photos-title">
          <h2 id="photos-title" className="profile-card-title">
            Фотографії <span className="muted">(мінімум 1, до 6)</span>
          </h2>
          <p className="field-hint">Зміни у фото зберігаються одразу.</p>
          <PhotoGrid />
        </section>

        <section className="profile-card" aria-labelledby="personal-title">
          <h2 id="personal-title" className="profile-card-title">
            Особисті дані
          </h2>
          <PersonalFields
            values={form}
            birthDate={profile.birthDate}
            gender={profile.gender}
            onChange={change}
            errorFor={validation.errorFor}
          />
        </section>

        <section className="profile-card" aria-labelledby="prefs-title">
          <h2 id="prefs-title" className="profile-card-title">
            Інтереси та цілі
          </h2>
          <PreferenceFields values={form} onChange={change} />
        </section>

        <div className="profile-actions">
          {justSaved && (
            <p className="alert-success" role="status">
              Зміни збережено
            </p>
          )}
          {update.isError && <AlertError>{serverErrorText(update.error)}</AlertError>}
          <div className="profile-buttons">
            <button
              type="button"
              className="btn"
              onClick={cancel}
              // Скасовувати нічого, якщо форма збігається зі збереженою
              disabled={Object.keys(changedFields(saved, form)).length === 0 || update.isPending}
            >
              Скасувати
            </button>
            <button type="submit" className="btn primary" disabled={!canSave}>
              {update.isPending ? 'Зберігаємо…' : 'Зберегти'}
            </button>
          </div>
        </div>
      </form>

      <div className="profile-side">
        <ProfileStatsCards />
        <aside className="profile-card account-card" aria-labelledby="account-title">
          <h2 id="account-title" className="profile-card-title">
            Акаунт
          </h2>
          <p className="account-email">
            <span className="field-label">Email</span>
            <span>{profile.email}</span>
          </p>
          <button type="button" className="btn-outline" onClick={handleLogout}>
            Вийти з акаунту
          </button>
          <button type="button" className="link-btn danger" onClick={() => setDeleteOpen(true)}>
            Видалити профіль
          </button>
        </aside>
      </div>

      <DeleteProfileDialog open={deleteOpen} onClose={() => setDeleteOpen(false)} />
    </div>
  );
}
