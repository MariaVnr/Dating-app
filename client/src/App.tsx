import { Route, Routes } from 'react-router';
import { Layout } from './components/Layout';
import { RequireAuth } from './components/RequireAuth';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { PlaceholderPage } from './pages/PlaceholderPage';
import { NotFoundPage } from './pages/NotFoundPage';

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />

        <Route element={<RequireAuth />}>
          <Route path="feed" element={<PlaceholderPage title="Рекомендації" uc="UC-05" />} />
          <Route path="likes" element={<PlaceholderPage title="Отримані лайки" uc="UC-14" />} />
          <Route path="chats" element={<PlaceholderPage title="Чати" uc="UC-09" />} />
          <Route path="profile" element={<PlaceholderPage title="Мій профіль" uc="UC-04" />} />
        </Route>

        <Route element={<RequireAuth role="ADMIN" />}>
          <Route
            path="admin"
            element={<PlaceholderPage title="Адміністрування" uc="UC-11, UC-18" />}
          />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
