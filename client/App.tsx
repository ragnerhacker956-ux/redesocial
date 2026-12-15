import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Layout } from './components/Layout';
import { FirebaseProvider, useFirebase } from './context/FirebaseContext';
import { AdministratorPage } from './pages/AdministratorPage';
import { FriendsPage } from './pages/FriendsPage';
import { GroupProfilePage } from './pages/GroupProfilePage';
import { GroupsAddPage } from './pages/GroupsAddPage';
import { GroupsAllPage } from './pages/GroupsAllPage';
import { HomePage } from './pages/HomePage';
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
  const { authReady, firebaseUser, profile, needsOnboarding } = useFirebase();

  if (!authReady) {
    return (
      <div className="container-xl py-5 text-center text-secondary">
        Inicializando sessão segura...
      </div>
    );
  }

  const requireMember = (el: React.ReactElement) => {
    if (!firebaseUser) return <Navigate to="/login" replace />;
    if (needsOnboarding) return <Navigate to="/onboarding" replace />;
    return el;
  };

  return (
    <Layout>
      <Routes>
        <Route
          path="/"
          element={
            firebaseUser ? (
              <Navigate to={needsOnboarding ? '/onboarding' : '/home'} replace />
            ) : (
              <LandingPage />
            )
          }
        />
        <Route
          path="/login"
          element={
            firebaseUser ? (
              <Navigate to={needsOnboarding ? '/onboarding' : '/home'} replace />
            ) : (
              <LoginPage />
            )
          }
        />
        <Route
          path="/onboarding"
          element={
            !firebaseUser ? (
              <Navigate to="/login" replace />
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
        <Route path="/ranks" element={requireMember(<RanksPage />)} />
        <Route path="/administrator" element={requireMember(<AdministratorPage />)} />
        <Route path="*" element={<Navigate to={firebaseUser ? '/home' : '/'} replace />} />
      </Routes>
    </Layout>
  );
};

export const App: React.FC = () => {
  return (
    <ErrorBoundary>
      <FirebaseProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </FirebaseProvider>
    </ErrorBoundary>
  );
};
