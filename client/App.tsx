import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Layout } from './components/Layout';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AdministratorPage } from './pages/AdministratorPage';
import { FriendsPage } from './pages/FriendsPage';
import { GroupProfilePage } from './pages/GroupProfilePage';
import { GroupsAddPage } from './pages/GroupsAddPage';
import { GroupsAllPage } from './pages/GroupsAllPage';
import { HomePage } from './pages/HomePage';
import { LabPage } from './pages/LabPage';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { MessagesPage } from './pages/MessagesPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { PhotosPage } from './pages/PhotosPage';
import { PostViewPage } from './pages/PostViewPage';
import { ProfilePage } from './pages/ProfilePage';
import { RanksPage } from './pages/RanksPage';
import { SearchPage } from './pages/SearchPage';
import { SitePage } from './pages/SitePage';
import { TrainingHubPage } from './pages/TrainingHubPage';
import { TrainingWorkspacePage } from './pages/TrainingWorkspacePage';

const AppRoutes: React.FC = () => {
  const {
    authReady,
    isAuthenticated,
    supabaseUser,
    profile,
    needsOnboarding,
    sessionError,
    refreshProfile,
    logout,
  } = useAuth();

  if (!authReady) {
    return (
      <div className="container-xl py-5 text-center text-secondary">
        Inicializando sessão segura...
      </div>
    );
  }

  if (supabaseUser && !profile && sessionError) {
    return (
      <Layout>
        <div className="container-xl py-5">
          <div className="sx-card mx-auto" style={{ maxWidth: 540 }}>
            <div className="sx-card-header text-danger">
              <i className="fa fa-triangle-exclamation me-2" />
              Não foi possível carregar seu perfil
            </div>
            <div className="sx-card-body">
              <p className="small text-secondary mb-3">{sessionError}</p>
              <div className="d-flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => refreshProfile().catch(() => undefined)}
                >
                  Tentar Novamente
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => logout().catch(() => undefined)}
                >
                  Sair da Conta
                </button>
              </div>
            </div>
          </div>
        </div>
      </Layout>
    );
  }

  if (profile?.isSuspended && !profile?.isAdmin) {
    return (
      <Layout>
        <div className="container-xl py-5">
          <div className="sx-card mx-auto" style={{ maxWidth: 560 }}>
            <div className="sx-card-header text-danger">
              <i className="fa fa-ban me-2" />
              Conta Temporariamente Suspensa
            </div>
            <div className="sx-card-body">
              <p className="small text-secondary mb-2">
                O acesso desta conta foi suspenso pela moderação da plataforma.
              </p>
              {profile.moderationNote && (
                <div
                  className="p-3 rounded-3 small mb-3"
                  style={{
                    backgroundColor: '#0d1118',
                    border: '1px solid rgba(220,38,38,0.35)',
                    color: '#fca5a5',
                  }}
                >
                  <strong>Motivo registrado:</strong> {profile.moderationNote}
                </div>
              )}
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => logout().catch(() => undefined)}
              >
                Sair da Conta
              </button>
            </div>
          </div>
        </div>
      </Layout>
    );
  }

  const requireMember = (el: React.ReactElement) => {
    if (!isAuthenticated) return <Navigate to="/login" replace />;
    if (needsOnboarding) return <Navigate to="/onboarding" replace />;
    return el;
  };

  return (
    <Layout>
      <Routes>
        <Route
          path="/"
          element={
            isAuthenticated ? (
              <Navigate to={needsOnboarding ? '/onboarding' : '/home'} replace />
            ) : (
              <LandingPage />
            )
          }
        />
        <Route
          path="/login"
          element={
            isAuthenticated ? (
              <Navigate to={needsOnboarding ? '/onboarding' : '/home'} replace />
            ) : (
              <LoginPage initialMode="login" />
            )
          }
        />
        <Route
          path="/register"
          element={
            isAuthenticated ? (
              <Navigate to={needsOnboarding ? '/onboarding' : '/home'} replace />
            ) : (
              <LoginPage initialMode="register" />
            )
          }
        />
        <Route
          path="/onboarding"
          element={
            !supabaseUser ? (
              <Navigate to={isAuthenticated ? '/home' : '/login'} replace />
            ) : profile ? (
              <Navigate to="/home" replace />
            ) : (
              <OnboardingPage />
            )
          }
        />
        <Route path="/site/:slug" element={<SitePage />} />
        <Route path="/home" element={requireMember(<HomePage />)} />
        <Route path="/u/:username" element={requireMember(<ProfilePage />)} />
        <Route path="/u/:username/:subpage" element={requireMember(<ProfilePage />)} />
        <Route path="/friends" element={requireMember(<FriendsPage />)} />
        <Route path="/groups/all" element={requireMember(<GroupsAllPage />)} />
        <Route path="/groups/add" element={requireMember(<GroupsAddPage />)} />
        <Route path="/group/:id" element={requireMember(<GroupProfilePage />)} />
        <Route path="/messages/all" element={requireMember(<MessagesPage />)} />
        <Route path="/messages/message/:username" element={requireMember(<MessagesPage />)} />
        <Route path="/notifications/all" element={requireMember(<NotificationsPage />)} />
        <Route path="/search" element={requireMember(<SearchPage />)} />
        <Route path="/photos" element={requireMember(<PhotosPage />)} />
        <Route path="/post/view/:id" element={requireMember(<PostViewPage />)} />
        <Route path="/training" element={requireMember(<TrainingHubPage />)} />
        <Route path="/training/:id" element={requireMember(<TrainingWorkspacePage />)} />
        <Route path="/lab" element={requireMember(<LabPage />)} />
        <Route
          path="/lab/vulnerabilidades"
          element={requireMember(<LabPage initialTab="sandbox" />)}
        />
        <Route path="/ranks" element={requireMember(<RanksPage />)} />
        <Route path="/administrator" element={requireMember(<AdministratorPage />)} />
        <Route path="*" element={<Navigate to={isAuthenticated ? '/home' : '/'} replace />} />
      </Routes>
    </Layout>
  );
};

export const App: React.FC = () => {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>
    </ErrorBoundary>
  );
};
