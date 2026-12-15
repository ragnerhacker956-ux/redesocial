import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User as FirebaseUser } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db, googleProvider } from '../lib/firebase';
import {
  checkIsAdmin,
  fetchIncomingFriendRequests,
  fetchMyGroupInvites,
  fetchSiteSettings,
  fetchUserPrivateInfo,
  fetchUserProfile,
  listMyGroups,
  subscribeUserConversations,
  subscribeUserNotifications,
  touchUserPresence,
} from '../lib/solvexApi';
import { DEFAULT_AVATAR, DEFAULT_COVER } from '../lib/validation';
import type {
  Conversation,
  Gender,
  Group,
  GroupInviteItem,
  NotificationItem,
  SiteSettings,
  UserPrivateInfo,
  UserProfile,
} from '../types/solvex';

interface FirebaseContextValue {
  authReady: boolean;
  firebaseUser: FirebaseUser | null;
  profile: UserProfile | null;
  privateInfo: UserPrivateInfo | null;
  isAdmin: boolean;
  needsOnboarding: boolean;
  siteSettings: SiteSettings;
  notifications: NotificationItem[];
  unreadNotificationsCount: number;
  conversations: Conversation[];
  unreadMessagesCount: number;
  pendingRequestsCount: number;
  sidebarGroups: Group[];
  groupInvites: GroupInviteItem[];
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  refreshSidebarData: () => Promise<void>;
}

const DEFAULT_SETTINGS: SiteSettings = {
  siteName: 'Solvex Cybersecurity',
  language: 'pt-BR',
  siteVersion: '1.0',
};

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

export const FirebaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [privateInfo, setPrivateInfo] = useState<UserPrivateInfo | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(DEFAULT_SETTINGS);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [pendingRequestsCount, setPendingRequestsCount] = useState(0);
  const [sidebarGroups, setSidebarGroups] = useState<Group[]>([]);
  const [groupInvites, setGroupInvites] = useState<GroupInviteItem[]>([]);

  const loadUserDetails = useCallback(async (u: FirebaseUser) => {
    const [prof, priv, adminFlag, settings] = await Promise.all([
      fetchUserProfile(u.uid),
      fetchUserPrivateInfo(u.uid).catch(() => null),
      checkIsAdmin(u.uid, u.email, u.emailVerified),
      fetchSiteSettings().catch(() => DEFAULT_SETTINGS),
    ]);
    setProfile(prof);
    setPrivateInfo(priv);
    setIsAdmin(adminFlag);
    setSiteSettings(settings);

    if (prof) {
      const [reqs, grps, invites] = await Promise.all([
        fetchIncomingFriendRequests(u.uid),
        listMyGroups(u.uid),
        fetchMyGroupInvites(u.uid).catch(() => []),
      ]);
      setPendingRequestsCount(reqs.length);
      setSidebarGroups(grps);
      setGroupInvites(invites);
    } else {
      setPendingRequestsCount(0);
      setSidebarGroups([]);
      setGroupInvites([]);
    }
  }, []);

  useEffect(() => {
    fetchSiteSettings()
      .then(setSiteSettings)
      .catch(() => setSiteSettings(DEFAULT_SETTINGS));

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        try {
          await loadUserDetails(user);
        } catch (err) {
          console.error('Erro ao carregar sessão do usuário:', err);
        }
      } else {
        setProfile(null);
        setPrivateInfo(null);
        setIsAdmin(false);
        setNotifications([]);
        setConversations([]);
        setPendingRequestsCount(0);
        setSidebarGroups([]);
        setGroupInvites([]);
      }
      setAuthReady(true);
    });

    return unsubscribe;
  }, [loadUserDetails]);

  const uid = firebaseUser?.uid;
  const hasProfile = Boolean(profile);

  useEffect(() => {
    if (!authReady || !uid || !hasProfile) return;

    const unsubNotif = subscribeUserNotifications(uid, setNotifications);
    const unsubConv = subscribeUserConversations(uid, setConversations);
    const unsubProfile = onSnapshot(doc(db, 'users', uid), (snap) => {
      if (!snap.exists()) return;
      const d = snap.data();
      setProfile({
        uid: String(d.uid || snap.id),
        username: String(d.username || ''),
        usernameLower: String(d.usernameLower || ''),
        firstName: String(d.firstName || ''),
        lastName: String(d.lastName || ''),
        fullname: String(d.fullname || ''),
        specialty: String(d.specialty || ''),
        gender: (d.gender as Gender) || 'other',
        bio: String(d.bio || ''),
        avatarUrl: String(d.avatarUrl || DEFAULT_AVATAR) || DEFAULT_AVATAR,
        coverUrl: String(d.coverUrl || DEFAULT_COVER) || DEFAULT_COVER,
        visibility: 'public',
        xp: Math.max(0, Number(d.xp || 0)),
        lastActivity: d.lastActivity?.toMillis ? Math.floor(d.lastActivity.toMillis() / 1000) : Math.floor(Date.now() / 1000),
        createdAt: d.createdAt?.toMillis ? Math.floor(d.createdAt.toMillis() / 1000) : 0,
        updatedAt: d.updatedAt?.toMillis ? Math.floor(d.updatedAt.toMillis() / 1000) : 0,
      });
    });

    touchUserPresence(uid);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        touchUserPresence(uid);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        touchUserPresence(uid);
      }
    }, 120000);

    return () => {
      unsubNotif();
      unsubConv();
      unsubProfile();
      document.removeEventListener('visibilitychange', handleVisibility);
      window.clearInterval(intervalId);
    };
  }, [authReady, uid, hasProfile]);

  const signInWithGoogle = useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (auth.currentUser) {
      await loadUserDetails(auth.currentUser);
    }
  }, [loadUserDetails]);

  const refreshSidebarData = useCallback(async () => {
    if (!auth.currentUser) return;
    const [reqs, grps, invites] = await Promise.all([
      fetchIncomingFriendRequests(auth.currentUser.uid),
      listMyGroups(auth.currentUser.uid),
      fetchMyGroupInvites(auth.currentUser.uid).catch(() => []),
    ]);
    setPendingRequestsCount(reqs.length);
    setSidebarGroups(grps);
    setGroupInvites(invites);
  }, []);

  const unreadNotificationsCount = useMemo(
    () => notifications.filter((n) => !n.viewed).length,
    [notifications]
  );

  const unreadMessagesCount = useMemo(() => {
    if (!uid) return 0;
    return conversations.reduce((sum, c) => {
      if (c.participantA === uid) return sum + c.unreadByA;
      if (c.participantB === uid) return sum + c.unreadByB;
      return sum;
    }, 0);
  }, [conversations, uid]);

  const value = useMemo<FirebaseContextValue>(
    () => ({
      authReady,
      firebaseUser,
      profile,
      privateInfo,
      isAdmin,
      needsOnboarding: Boolean(authReady && firebaseUser && !profile),
      siteSettings,
      notifications,
      unreadNotificationsCount,
      conversations,
      unreadMessagesCount,
      pendingRequestsCount,
      sidebarGroups,
      groupInvites,
      signInWithGoogle,
      logout,
      refreshProfile,
      refreshSidebarData,
    }),
    [
      authReady,
      firebaseUser,
      profile,
      privateInfo,
      isAdmin,
      siteSettings,
      notifications,
      unreadNotificationsCount,
      conversations,
      unreadMessagesCount,
      pendingRequestsCount,
      sidebarGroups,
      groupInvites,
      signInWithGoogle,
      logout,
      refreshProfile,
      refreshSidebarData,
    ]
  );

  return <FirebaseContext.Provider value={value}>{children}</FirebaseContext.Provider>;
};

export function useFirebase(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) throw new Error('useFirebase deve ser usado dentro de FirebaseProvider.');
  return ctx;
}
