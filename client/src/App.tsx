import { Navigate, Route, Routes } from 'react-router';
import { AdminLayout } from './components/AdminLayout';
import { ComplaintsPage } from './pages/admin/ComplaintsPage';
import { UsersPage } from './pages/admin/UsersPage';
import { UserPage } from './pages/admin/UserPage';
import { AuthLayout } from './components/AuthLayout';
import { AppLayout } from './components/AppLayout';
import { RequireAuth } from './components/RequireAuth';
import { RequireProfile } from './components/RequireProfile';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { VerifyPage } from './pages/VerifyPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PrivacyPage } from './pages/PrivacyPage';
import { RulesPage } from './pages/RulesPage';
import { BlockedPage } from './pages/BlockedPage';
import { PublicLayout } from './components/PublicLayout';
import { OnboardingPage } from './pages/onboarding/OnboardingPage';
import { ProfilePage } from './pages/profile/ProfilePage';
import { FeedPage } from './pages/feed/FeedPage';
import { UserProfilePage } from './pages/user/UserProfilePage';
import { LikesPage } from './pages/likes/LikesPage';
import { ChatsPage } from './pages/chats/ChatsPage';

export function App() {
  return (
    <Routes>
      {/* Сторінки входу й реєстрації — без шапки, у двоколонковому каркасі */}
      <Route
        path="register"
        element={
          <AuthLayout
            title="Знайомства на основі спільних інтересів"
            text="Рекомендаційна система підбирає людей за інтересами, локацією та цілями знайомства."
          >
            <RegisterPage />
          </AuthLayout>
        }
      />
      <Route
        path="verify"
        element={
          <AuthLayout
            title="Безпека - наш пріоритет"
            text="Одноразовий код підтверджує, що email належить саме вам."
          >
            <VerifyPage />
          </AuthLayout>
        }
      />
      <Route
        path="login"
        element={
          <AuthLayout
            title="Вас уже чекають нові метчі"
            text="Поки вас не було, система підібрала нові профілі за вашими інтересами."
          >
            <LoginPage />
          </AuthLayout>
        }
      />

      {/* UC-15: створення анкети — своя шапка (логотип і «Вийти»), без бічної панелі */}
      <Route element={<RequireAuth />}>
        <Route path="onboarding" element={<OnboardingPage />} />
      </Route>

      {/* Публічні сторінки: своя шапка і футер, доступні і гостю, і тому, хто увійшов.
          Головна сама перенаправляє того, хто увійшов, на його стартову сторінку */}
      <Route element={<PublicLayout />}>
        <Route index element={<HomePage />} />
        <Route path="privacy" element={<PrivacyPage />} />
        <Route path="rules" element={<RulesPage />} />
        <Route path="blocked" element={<BlockedPage />} />
        {/* 404 — у публічному каркасі: її бачить і гість */}
        <Route path="*" element={<NotFoundPage />} />
      </Route>

      {/* Адмінка (UC-11, UC-12, UC-18): свій каркас з бічною панеллю, лише для ADMIN */}
      <Route element={<RequireAuth role="ADMIN" />}>
        <Route path="admin" element={<AdminLayout />}>
          <Route index element={<Navigate to="complaints" replace />} />
          <Route path="complaints" element={<ComplaintsPage />} />
          <Route path="users" element={<UsersPage />} />
          <Route path="users/:userId" element={<UserPage />} />
        </Route>
      </Route>

      {}
      <Route element={<RequireAuth />}>
        <Route element={<RequireProfile />}>
          <Route element={<AppLayout />}>
            <Route path="feed" element={<FeedPage />} />
            <Route path="users/:userId" element={<UserProfilePage />} />
            <Route path="likes" element={<LikesPage />} />
            {/* UC-09, UC-10: список і відкритий чат - одна сторінка */}
            <Route path="chats" element={<ChatsPage />} />
            <Route path="chats/:matchId" element={<ChatsPage />} />
            <Route path="profile" element={<ProfilePage />} />
          </Route>
        </Route>
      </Route>
    </Routes>
  );
}
