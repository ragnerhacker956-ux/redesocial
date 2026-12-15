import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { handleFirestoreError, OperationType } from './firestoreErrors';
import {
  ADMIN_EMAIL,
  DEFAULT_AVATAR,
  DEFAULT_COVER,
  LIMITS,
  sanitizeStr,
  USERNAME_LOWER_PATTERN,
  USERNAME_PATTERN,
} from './validation';
import type {
  Conversation,
  DirectMessage,
  EnrichedComment,
  EnrichedPost,
  FriendRequestDoc,
  Gender,
  Group,
  GroupInviteItem,
  GroupMember,
  LessonType,
  NotificationItem,
  PostCategory,
  PostComment,
  PostReaction,
  PrivacyLevel,
  ReactionType,
  SiteSettings,
  TrainingCategory,
  TrainingDifficulty,
  TrainingEnrollment,
  TrainingEnvironment,
  TrainingLesson,
  UserPrivateInfo,
  UserProfile,
  WallPost,
  XpAction,
  XpEvent,
} from '../types/solvex';

function toUnixSec(value: unknown): number {
  if (value instanceof Timestamp) return Math.floor(value.toMillis() / 1000);
  if (typeof value === 'number') return value;
  return Math.floor(Date.now() / 1000);
}

function postDocRef(postId: string, wallType?: 'user' | 'group', ownerUid?: string) {
  if (wallType === 'group' && ownerUid) {
    return doc(db, 'groups', ownerUid, 'posts', postId);
  }
  return doc(db, 'posts', postId);
}

function postSubcollection(
  postId: string,
  sub: 'comments' | 'reactions',
  wallType?: 'user' | 'group',
  ownerUid?: string
) {
  if (wallType === 'group' && ownerUid) {
    return collection(db, 'groups', ownerUid, 'posts', postId, sub);
  }
  return collection(db, 'posts', postId, sub);
}

function mapUserProfile(data: Record<string, unknown>, id: string): UserProfile {
  return {
    uid: String(data.uid || id),
    username: String(data.username || ''),
    usernameLower: String(data.usernameLower || ''),
    firstName: String(data.firstName || ''),
    lastName: String(data.lastName || ''),
    fullname: String(data.fullname || ''),
    specialty: String(data.specialty || ''),
    gender: (data.gender as Gender) || 'other',
    bio: String(data.bio || ''),
    avatarUrl: String(data.avatarUrl || DEFAULT_AVATAR) || DEFAULT_AVATAR,
    coverUrl: String(data.coverUrl || DEFAULT_COVER) || DEFAULT_COVER,
    visibility: 'public',
    xp: Math.max(0, Number(data.xp || 0)),
    lastActivity: toUnixSec(data.lastActivity),
    createdAt: toUnixSec(data.createdAt),
    updatedAt: toUnixSec(data.updatedAt),
  };
}

function mapWallPost(data: Record<string, unknown>, id: string): WallPost {
  return {
    id,
    authorUid: String(data.authorUid || ''),
    ownerUid: String(data.ownerUid || ''),
    wallType: data.wallType === 'group' ? 'group' : 'user',
    category: (data.category as PostCategory) || 'Geral',
    text: String(data.text || ''),
    codeSnippet: String(data.codeSnippet || ''),
    location: String(data.location || ''),
    imageUrl: String(data.imageUrl || ''),
    taggedUids: Array.isArray(data.taggedUids) ? data.taggedUids.map(String) : [],
    access: Number(data.access) === 3 ? 3 : 2,
    likesCount: Number(data.likesCount || 0),
    commentsCount: Number(data.commentsCount || 0),
    createdAt: toUnixSec(data.createdAt),
    updatedAt: toUnixSec(data.updatedAt),
  };
}

function mapGroup(data: Record<string, unknown>, id: string): Group {
  return {
    id,
    ownerUid: String(data.ownerUid || ''),
    title: String(data.title || ''),
    description: String(data.description || ''),
    privacy: Number(data.privacy) === 3 ? 3 : 2,
    coverUrl: String(data.coverUrl || DEFAULT_COVER) || DEFAULT_COVER,
    membersCount: Number(data.membersCount || 1),
    createdAt: toUnixSec(data.createdAt),
    updatedAt: toUnixSec(data.updatedAt),
  };
}

function mapTrainingEnvironment(data: Record<string, unknown>, id: string): TrainingEnvironment {
  return {
    id,
    instructorUid: String(data.instructorUid || ''),
    title: String(data.title || ''),
    summary: String(data.summary || ''),
    category: (data.category as TrainingCategory) || 'Pentest Web',
    difficulty: (data.difficulty as TrainingDifficulty) || 'Iniciante',
    coverUrl: String(data.coverUrl || DEFAULT_COVER) || DEFAULT_COVER,
    estimatedMinutes: Math.max(5, Number(data.estimatedMinutes || 60)),
    visibility: data.visibility === 'draft' ? 'draft' : 'published',
    lessonsCount: Math.max(0, Number(data.lessonsCount || 0)),
    studentsCount: Math.max(0, Number(data.studentsCount || 0)),
    createdAt: toUnixSec(data.createdAt),
    updatedAt: toUnixSec(data.updatedAt),
  };
}

function mapTrainingLesson(data: Record<string, unknown>, id: string): TrainingLesson {
  return {
    id,
    envId: String(data.envId || ''),
    instructorUid: String(data.instructorUid || ''),
    orderIndex: Math.max(1, Number(data.orderIndex || 1)),
    moduleName: String(data.moduleName || 'Módulo 1'),
    title: String(data.title || ''),
    lessonType: (data.lessonType as LessonType) || 'theory',
    content: String(data.content || ''),
    codeLab: String(data.codeLab || ''),
    resourceUrl: String(data.resourceUrl || ''),
    imageUrl: String(data.imageUrl || ''),
    challengePrompt: String(data.challengePrompt || ''),
    challengeAnswer: String(data.challengeAnswer || ''),
    xpReward: Math.max(10, Math.min(100, Number(data.xpReward || 25))),
    createdAt: toUnixSec(data.createdAt),
    updatedAt: toUnixSec(data.updatedAt),
  };
}

function mapTrainingEnrollment(data: Record<string, unknown>, envId: string, uid: string): TrainingEnrollment {
  return {
    envId: String(data.envId || envId),
    uid: String(data.uid || uid),
    completedLessonIds: Array.isArray(data.completedLessonIds)
      ? data.completedLessonIds.map(String)
      : [],
    completedCount: Math.max(0, Number(data.completedCount || 0)),
    progressPct: Math.max(0, Math.min(100, Number(data.progressPct || 0))),
    isCompleted: Boolean(data.isCompleted),
    enrolledAt: toUnixSec(data.enrolledAt),
    updatedAt: toUnixSec(data.updatedAt),
  };
}

async function compressImageForUpload(file: File): Promise<File> {
  if (
    typeof document === 'undefined' ||
    file.type === 'image/gif' ||
    file.size <= 1.5 * 1024 * 1024
  ) {
    return file;
  }

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const maxDim = 1600;
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (!blob || blob.size >= file.size) {
            resolve(file);
            return;
          }
          const baseName = file.name.replace(/\.[^/.]+$/, '') || 'upload';
          resolve(new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' }));
        },
        'image/jpeg',
        0.86
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };

    img.src = objectUrl;
  });
}

export async function uploadImageFile(file: File): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Faça login para enviar imagens.');
  const token = await user.getIdToken();
  const preparedFile = await compressImageForUpload(file);
  const formData = new FormData();
  formData.append('file', preparedFile);

  const response = await fetch('/api/upload', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: formData,
  });

  const rawText = await response.text();
  let payload: { url?: string; error?: string } = {};
  if (rawText) {
    try {
      payload = JSON.parse(rawText) as { url?: string; error?: string };
    } catch {
      const lower = rawText.trim().toLowerCase();
      if (lower.startsWith('<!doctype') || lower.startsWith('<html')) {
        throw new Error(
          `Falha ao enviar imagem: o servidor retornou HTML inesperado (status ${response.status}).`
        );
      }
      throw new Error(
        `Resposta inválida do servidor ao enviar imagem (status ${response.status}).`
      );
    }
  }

  if (!response.ok || !payload.url) {
    throw new Error(payload.error || 'Falha ao enviar imagem.');
  }
  return payload.url;
}

export async function fetchSiteSettings(): Promise<SiteSettings> {
  const path = 'siteSettings/main';
  try {
    const snap = await getDoc(doc(db, 'siteSettings', 'main'));
    if (!snap.exists()) {
      return {
        siteName: 'Solvex Cybersecurity',
        language: 'pt-BR',
        siteVersion: '1.0',
      };
    }
    const data = snap.data();
    return {
      siteName: String(data.siteName || 'Solvex Cybersecurity'),
      language: 'pt-BR',
      siteVersion: String(data.siteVersion || '1.0'),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchSiteAdminEmail(): Promise<string> {
  const path = 'siteAdminConfig/main';
  try {
    const snap = await getDoc(doc(db, 'siteAdminConfig', 'main'));
    if (!snap.exists()) return ADMIN_EMAIL;
    return String(snap.data().ownerEmail || ADMIN_EMAIL);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveAdminSettings(siteName: string, ownerEmail: string): Promise<void> {
  const cleanName = sanitizeStr(siteName, LIMITS.SITE_NAME_MAX);
  const cleanEmail = sanitizeStr(ownerEmail, 180);
  if (!cleanName || !cleanEmail) {
    throw new Error('Informe o nome da rede e o e-mail do administrador.');
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'siteSettings', 'main'), {
    siteName: cleanName,
    language: 'pt-BR',
    siteVersion: '1.0',
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'siteAdminConfig', 'main'), {
    ownerEmail: cleanEmail,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'siteSettings/main');
  }
}

export async function checkIsAdmin(uid: string, email?: string | null, emailVerified?: boolean): Promise<boolean> {
  if (emailVerified && email === ADMIN_EMAIL) {
    return true;
  }
  const path = `admins/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return mapUserProfile(snap.data(), snap.id);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function touchUserPresence(uid: string): Promise<void> {
  if (!uid) return;
  try {
    await updateDoc(doc(db, 'users', uid), {
      lastActivity: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking heartbeat
  }
}

export async function awardXpEvent(params: {
  uid: string;
  action: XpAction;
  points: number;
  label: string;
  refId: string;
}): Promise<boolean> {
  const cleanRef = params.refId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 180);
  const eventId = `${params.action}_${cleanRef}`.slice(0, 240);
  const eventRef = doc(db, 'users', params.uid, 'xpEvents', eventId);
  const userRef = doc(db, 'users', params.uid);

  try {
    const [existingEvent, userSnap] = await Promise.all([getDoc(eventRef), getDoc(userRef)]);
    if (existingEvent.exists() || !userSnap.exists()) return false;

    const currentXp = Math.max(0, Number(userSnap.data()?.xp || 0));
    const points = Math.max(1, Math.min(100, Math.floor(params.points)));
    const batch = writeBatch(db);
    batch.set(eventRef, {
      uid: params.uid,
      action: params.action,
      points,
      label: sanitizeStr(params.label, 140),
      refId: cleanRef,
      createdAt: serverTimestamp(),
    });
    batch.update(userRef, {
      xp: currentXp + points,
      lastActivity: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return true;
  } catch {
    return false;
  }
}

export async function fetchUserXpEvents(uid: string): Promise<XpEvent[]> {
  const path = `users/${uid}/xpEvents`;
  try {
    const q = query(collection(db, 'users', uid, 'xpEvents'), where('uid', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        uid: String(d.data().uid || uid),
        action: d.data().action as XpAction,
        points: Number(d.data().points || 0),
        label: String(d.data().label || ''),
        refId: String(d.data().refId || ''),
        createdAt: toUnixSec(d.data().createdAt),
      }))
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminGrantXp(targetUid: string, points: number, reason: string): Promise<void> {
  const cleanPoints = Math.max(1, Math.min(500, Math.floor(points)));
  const cleanReason = sanitizeStr(reason || 'Condecoração administrativa', 140);
  const eventId = `admin_award_${Date.now()}`;
  const userRef = doc(db, 'users', targetUid);
  const eventRef = doc(db, 'users', targetUid, 'xpEvents', eventId);

  try {
    const userSnap = await getDoc(userRef);
    if (!userSnap.exists()) throw new Error('Usuário não encontrado.');
    const currentXp = Math.max(0, Number(userSnap.data()?.xp || 0));

    const batch = writeBatch(db);
    batch.set(eventRef, {
      uid: targetUid,
      action: 'admin_award',
      points: cleanPoints,
      label: cleanReason,
      refId: eventId,
      createdAt: serverTimestamp(),
    });
    batch.update(userRef, {
      xp: currentXp + cleanPoints,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${targetUid}`);
  }
}

export async function fetchUserPrivateInfo(uid: string): Promise<UserPrivateInfo | null> {
  const path = `users/${uid}/private/info`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'info'));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      uid: String(d.uid || uid),
      email: String(d.email || ''),
      birthdate: String(d.birthdate || ''),
      createdAt: toUnixSec(d.createdAt),
      updatedAt: toUnixSec(d.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchUserByUsername(username: string): Promise<UserProfile | null> {
  const lower = username.trim().toLowerCase();
  if (!USERNAME_LOWER_PATTERN.test(lower)) return null;
  const path = `usernames/${lower}`;
  try {
    const claimSnap = await getDoc(doc(db, 'usernames', lower));
    if (!claimSnap.exists()) return null;
    const uid = String(claimSnap.data().uid || '');
    if (!uid) return null;
    return fetchUserProfile(uid);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createInitialProfile(params: {
  uid: string;
  email: string;
  username: string;
  firstName: string;
  lastName: string;
  specialty: string;
  gender: Gender;
  birthdate: string;
  bio: string;
  avatarUrl?: string;
}): Promise<UserProfile> {
  const username = params.username.trim();
  const usernameLower = username.toLowerCase();

  if (!USERNAME_PATTERN.test(username) || !USERNAME_LOWER_PATTERN.test(usernameLower)) {
    throw new Error('O usuário deve ter entre 3 e 32 caracteres (letras, números, _ ou -).');
  }

  const firstName = sanitizeStr(params.firstName, LIMITS.FIRST_NAME_MAX);
  const lastName = sanitizeStr(params.lastName, LIMITS.LAST_NAME_MAX);
  if (!firstName || !lastName) {
    throw new Error('Nome e sobrenome são obrigatórios.');
  }

  const claimRef = doc(db, 'usernames', usernameLower);
  try {
    const existingClaim = await getDoc(claimRef);
    if (existingClaim.exists() && existingClaim.data().uid !== params.uid) {
      throw new Error('Este nome de usuário (@handle) já está em uso.');
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('já está em uso')) throw error;
    handleFirestoreError(error, OperationType.GET, `usernames/${usernameLower}`);
  }

  const avatar =
    params.avatarUrl && params.avatarUrl.length <= LIMITS.URL_MAX
      ? params.avatarUrl
      : DEFAULT_AVATAR;

  const profilePayload = {
    uid: params.uid,
    username,
    usernameLower,
    firstName,
    lastName,
    fullname: sanitizeStr(`${firstName} ${lastName}`, LIMITS.FULLNAME_MAX),
    specialty: sanitizeStr(params.specialty || 'Pesquisador de Segurança', LIMITS.SPECIALTY_MAX),
    gender: params.gender,
    bio: sanitizeStr(params.bio || '', LIMITS.BIO_MAX),
    avatarUrl: avatar,
    coverUrl: DEFAULT_COVER,
    visibility: 'public',
    xp: 0,
    lastActivity: serverTimestamp(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.set(claimRef, {
    uid: params.uid,
    usernameLower,
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'users', params.uid), profilePayload);
  batch.set(doc(db, 'users', params.uid, 'private', 'info'), {
    uid: params.uid,
    email: sanitizeStr(params.email, 180),
    birthdate: sanitizeStr(params.birthdate || '', 20),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${params.uid}`);
  }

  const created = await fetchUserProfile(params.uid);
  if (!created) throw new Error('Perfil criado, mas não pôde ser carregado.');
  return created;
}

export async function updateProfileInfo(
  uid: string,
  params: {
    firstName: string;
    lastName: string;
    specialty: string;
    gender: Gender;
    bio: string;
    birthdate: string;
    email: string;
  }
): Promise<void> {
  const firstName = sanitizeStr(params.firstName, LIMITS.FIRST_NAME_MAX);
  const lastName = sanitizeStr(params.lastName, LIMITS.LAST_NAME_MAX);
  if (!firstName || !lastName) {
    throw new Error('Nome e sobrenome são obrigatórios.');
  }

  const batch = writeBatch(db);
  batch.update(doc(db, 'users', uid), {
    firstName,
    lastName,
    fullname: sanitizeStr(`${firstName} ${lastName}`, LIMITS.FULLNAME_MAX),
    specialty: sanitizeStr(params.specialty, LIMITS.SPECIALTY_MAX),
    gender: params.gender,
    bio: sanitizeStr(params.bio, LIMITS.BIO_MAX),
    lastActivity: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'users', uid, 'private', 'info'), {
    email: sanitizeStr(params.email, 180),
    birthdate: sanitizeStr(params.birthdate, 20),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function updateProfileImage(
  uid: string,
  field: 'avatarUrl' | 'coverUrl',
  url: string
): Promise<void> {
  const cleanUrl = sanitizeStr(url, LIMITS.URL_MAX);
  try {
    await updateDoc(doc(db, 'users', uid), {
      [field]: cleanUrl,
      lastActivity: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function listPublicUsers(maxCount = 50): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const q = query(
      collection(db, 'users'),
      where('visibility', '==', 'public'),
      limit(maxCount)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapUserProfile(d.data(), d.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchUsersMap(uids: string[]): Promise<Map<string, UserProfile>> {
  const unique = Array.from(new Set(uids.filter(Boolean)));
  const map = new Map<string, UserProfile>();
  await Promise.all(
    unique.map(async (uid) => {
      const profile = await fetchUserProfile(uid);
      if (profile) map.set(uid, profile);
    })
  );
  return map;
}

export async function fetchFriendsUids(uid: string): Promise<string[]> {
  const path = `users/${uid}/friends`;
  try {
    const q = query(collection(db, 'users', uid, 'friends'), where('visibility', '==', 'public'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => String(d.data().uid || d.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchIncomingFriendRequests(uid: string): Promise<FriendRequestDoc[]> {
  const path = 'friendRequests';
  try {
    const q = query(
      collection(db, 'friendRequests'),
      where('toUid', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        fromUid: String(d.data().fromUid),
        toUid: String(d.data().toUid),
        status: d.data().status as 'pending' | 'accepted' | 'rejected',
        createdAt: toUnixSec(d.data().createdAt),
        updatedAt: toUnixSec(d.data().updatedAt),
      }))
      .filter((r) => r.status === 'pending');
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchOutgoingFriendRequests(uid: string): Promise<FriendRequestDoc[]> {
  const path = 'friendRequests';
  try {
    const q = query(
      collection(db, 'friendRequests'),
      where('fromUid', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        fromUid: String(d.data().fromUid),
        toUid: String(d.data().toUid),
        status: d.data().status as 'pending' | 'accepted' | 'rejected',
        createdAt: toUnixSec(d.data().createdAt),
        updatedAt: toUnixSec(d.data().updatedAt),
      }))
      .filter((r) => r.status === 'pending');
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function sendFriendRequest(actor: UserProfile, toUid: string): Promise<void> {
  if (actor.uid === toUid) return;
  const reqId = `${actor.uid}_${toUid}`;
  const path = `friendRequests/${reqId}`;
  try {
    const existing = await getDoc(doc(db, 'friendRequests', reqId));
    if (existing.exists() && existing.data().status === 'pending') return;

    const batch = writeBatch(db);
    batch.set(doc(db, 'friendRequests', reqId), {
      fromUid: actor.uid,
      toUid,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const notifRef = doc(collection(db, 'users', toUid, 'notifications'));
    batch.set(notifRef, {
      ownerUid: toUid,
      actorUid: actor.uid,
      type: 'friend:request',
      subjectId: actor.uid,
      text: `${actor.fullname} enviou uma solicitação de conexão.`,
      url: `/u/${actor.username}`,
      viewed: false,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function acceptFriendRequest(fromUid: string, acceptor: UserProfile): Promise<void> {
  const reqId = `${fromUid}_${acceptor.uid}`;
  const path = `friendRequests/${reqId}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'friendRequests', reqId), {
      status: 'accepted',
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', acceptor.uid, 'friends', fromUid), {
      uid: fromUid,
      visibility: 'public',
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', fromUid, 'friends', acceptor.uid), {
      uid: acceptor.uid,
      visibility: 'public',
      createdAt: serverTimestamp(),
    });
    const notifRef = doc(collection(db, 'users', fromUid, 'notifications'));
    batch.set(notifRef, {
      ownerUid: fromUid,
      actorUid: acceptor.uid,
      type: 'friend:accept',
      subjectId: acceptor.uid,
      text: `${acceptor.fullname} aceitou sua solicitação de conexão.`,
      url: `/u/${acceptor.username}`,
      viewed: false,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    await awardXpEvent({
      uid: acceptor.uid,
      action: 'friend',
      points: 10,
      label: 'Nova conexão aceita na rede',
      refId: fromUid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeConnection(uidA: string, uidB: string): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', uidA, 'friends', uidB));
    batch.delete(doc(db, 'users', uidB, 'friends', uidA));
    batch.delete(doc(db, 'friendRequests', `${uidA}_${uidB}`));
    batch.delete(doc(db, 'friendRequests', `${uidB}_${uidA}`));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uidA}/friends/${uidB}`);
  }
}

export async function createWallPost(params: {
  author: UserProfile;
  ownerUid: string;
  wallType: 'user' | 'group';
  category: PostCategory;
  text: string;
  codeSnippet?: string;
  location?: string;
  imageUrl?: string;
  taggedUids?: string[];
  access: PrivacyLevel;
}): Promise<string> {
  const text = sanitizeStr(params.text, LIMITS.POST_TEXT_MAX);
  const codeSnippet = sanitizeStr(params.codeSnippet || '', LIMITS.POST_CODE_MAX);
  const location = sanitizeStr(params.location || '', LIMITS.LOCATION_MAX);
  const imageUrl = sanitizeStr(params.imageUrl || '', LIMITS.URL_MAX);
  const taggedUids = (params.taggedUids || []).slice(0, LIMITS.TAGGED_UIDS_MAX);

  if (!text && !codeSnippet && !imageUrl) {
    throw new Error('Adicione texto, código ou uma imagem à publicação.');
  }

  const targetCol =
    params.wallType === 'group'
      ? collection(db, 'groups', params.ownerUid, 'posts')
      : collection(db, 'posts');
  const postRef = doc(targetCol);
  const path =
    params.wallType === 'group'
      ? `groups/${params.ownerUid}/posts/${postRef.id}`
      : `posts/${postRef.id}`;

  try {
    await setDoc(postRef, {
      authorUid: params.author.uid,
      ownerUid: params.ownerUid,
      wallType: params.wallType,
      category: params.category,
      text,
      codeSnippet,
      location,
      imageUrl,
      taggedUids,
      access: params.wallType === 'group' ? 3 : params.access,
      likesCount: 0,
      commentsCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await awardXpEvent({
      uid: params.author.uid,
      action: 'post',
      points: 15,
      label: `Publicação técnica em ${params.category}`,
      refId: postRef.id,
    });
    return postRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateWallPost(
  postId: string,
  text: string,
  codeSnippet: string,
  wallType: 'user' | 'group' = 'user',
  ownerUid?: string
): Promise<void> {
  const cleanText = sanitizeStr(text, LIMITS.POST_TEXT_MAX);
  const cleanCode = sanitizeStr(codeSnippet, LIMITS.POST_CODE_MAX);
  if (!cleanText && !cleanCode) {
    throw new Error('A publicação não pode ficar vazia.');
  }
  const ref = postDocRef(postId, wallType, ownerUid);
  try {
    await updateDoc(ref, {
      text: cleanText,
      codeSnippet: cleanCode,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, ref.path);
  }
}

export async function deleteWallPost(
  postId: string,
  wallType: 'user' | 'group' = 'user',
  ownerUid?: string
): Promise<void> {
  const ref = postDocRef(postId, wallType, ownerUid);
  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, ref.path);
  }
}

export async function fetchPostById(postId: string): Promise<WallPost | null> {
  const path = `posts/${postId}`;
  try {
    const snap = await getDoc(doc(db, 'posts', postId));
    if (!snap.exists()) return null;
    return mapWallPost(snap.data(), snap.id);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function listFeedPosts(viewerUid: string, categoryFilter?: string): Promise<WallPost[]> {
  const path = 'posts';
  try {
    const publicQuery = query(
      collection(db, 'posts'),
      where('access', '==', 2),
      limit(60)
    );
    const ownQuery = query(
      collection(db, 'posts'),
      where('authorUid', '==', viewerUid),
      limit(40)
    );
    const [pubSnap, ownSnap] = await Promise.all([getDocs(publicQuery), getDocs(ownQuery)]);
    const postMap = new Map<string, WallPost>();
    for (const d of pubSnap.docs) postMap.set(d.id, mapWallPost(d.data(), d.id));
    for (const d of ownSnap.docs) postMap.set(d.id, mapWallPost(d.data(), d.id));

    return Array.from(postMap.values())
      .filter((p) => p.wallType === 'user')
      .filter((p) => !categoryFilter || categoryFilter === 'Todas' || p.category === categoryFilter)
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listProfilePosts(profileUid: string, viewerUid: string, isFriend: boolean): Promise<WallPost[]> {
  const path = 'posts';
  try {
    if (profileUid === viewerUid) {
      const ownQuery = query(
        collection(db, 'posts'),
        where('authorUid', '==', viewerUid),
        limit(50)
      );
      const snap = await getDocs(ownQuery);
      return snap.docs
        .map((d) => mapWallPost(d.data(), d.id))
        .filter((p) => p.wallType === 'user')
        .sort((a, b) => b.createdAt - a.createdAt);
    }

    const publicQuery = query(
      collection(db, 'posts'),
      where('access', '==', 2),
      limit(100)
    );
    const viewerQuery = query(
      collection(db, 'posts'),
      where('authorUid', '==', viewerUid),
      limit(40)
    );
    const [pubSnap, viewerSnap] = await Promise.all([getDocs(publicQuery), getDocs(viewerQuery)]);
    const postMap = new Map<string, WallPost>();
    for (const d of pubSnap.docs) postMap.set(d.id, mapWallPost(d.data(), d.id));
    for (const d of viewerSnap.docs) postMap.set(d.id, mapWallPost(d.data(), d.id));

    return Array.from(postMap.values())
      .filter((p) => p.wallType === 'user' && (p.authorUid === profileUid || p.ownerUid === profileUid))
      .filter((p) => p.access === 2 || p.authorUid === viewerUid || isFriend)
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listGroupPosts(groupId: string): Promise<WallPost[]> {
  const path = `groups/${groupId}/posts`;
  try {
    const q = query(
      collection(db, 'groups', groupId, 'posts'),
      where('ownerUid', '==', groupId),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapWallPost(d.data(), d.id))
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function enrichWallPosts(posts: WallPost[], viewerUid: string): Promise<EnrichedPost[]> {
  if (posts.length === 0) return [];

  const userUids = new Set<string>();
  const groupIds = new Set<string>();
  for (const p of posts) {
    userUids.add(p.authorUid);
    if (p.wallType === 'user' && p.ownerUid !== p.authorUid) {
      userUids.add(p.ownerUid);
    }
    if (p.wallType === 'group') {
      groupIds.add(p.ownerUid);
    }
    for (const t of p.taggedUids) userUids.add(t);
  }

  const [usersMap, groupsMap] = await Promise.all([
    fetchUsersMap(Array.from(userUids)),
    (async () => {
      const gMap = new Map<string, Group>();
      await Promise.all(
        Array.from(groupIds).map(async (gid) => {
          const g = await fetchGroupById(gid).catch(() => null);
          if (g) gMap.set(gid, g);
        })
      );
      return gMap;
    })(),
  ]);

  const enrichedList = await Promise.all(
    posts.map(async (post) => {
      const commentsCol = postSubcollection(post.id, 'comments', post.wallType, post.ownerUid);
      const reactionsCol = postSubcollection(post.id, 'reactions', post.wallType, post.ownerUid);

      const commentsSnap = await getDocs(
        query(commentsCol, where('postId', '==', post.id), limit(30))
      ).catch((err) => handleFirestoreError(err, OperationType.LIST, commentsCol.path));

      const reactionsSnap = await getDocs(
        query(reactionsCol, where('postId', '==', post.id), limit(100))
      ).catch((err) => handleFirestoreError(err, OperationType.LIST, reactionsCol.path));

      const commentAuthorUids = commentsSnap.docs.map((d) => String(d.data().authorUid || ''));
      const missingCommentAuthors = commentAuthorUids.filter((id) => id && !usersMap.has(id));
      if (missingCommentAuthors.length > 0) {
        const extra = await fetchUsersMap(missingCommentAuthors);
        extra.forEach((v, k) => usersMap.set(k, v));
      }

      const comments: EnrichedComment[] = commentsSnap.docs
        .map((d): PostComment => ({
          id: d.id,
          postId: String(d.data().postId || post.id),
          authorUid: String(d.data().authorUid || ''),
          text: String(d.data().text || ''),
          createdAt: toUnixSec(d.data().createdAt),
        }))
        .sort((a, b) => a.createdAt - b.createdAt)
        .map((c) => ({
          ...c,
          author: usersMap.get(c.authorUid) || fallbackProfile(c.authorUid),
        }));

      const reactionCounts: Partial<Record<ReactionType, number>> = {};
      let viewerReaction: ReactionType | null = null;
      for (const rDoc of reactionsSnap.docs) {
        const r = rDoc.data() as Partial<PostReaction>;
        if (r.subtype) {
          reactionCounts[r.subtype] = (reactionCounts[r.subtype] || 0) + 1;
          if (rDoc.id === viewerUid || r.userId === viewerUid) {
            viewerReaction = r.subtype;
          }
        }
      }

      const author = usersMap.get(post.authorUid) || fallbackProfile(post.authorUid);
      const targetOwner =
        post.wallType === 'user' && post.ownerUid !== post.authorUid
          ? usersMap.get(post.ownerUid) || null
          : null;
      const targetGroup = post.wallType === 'group' ? groupsMap.get(post.ownerUid) || null : null;
      const taggedFriends = post.taggedUids
        .map((id) => usersMap.get(id))
        .filter((u): u is UserProfile => Boolean(u));

      return {
        post,
        author,
        targetOwner,
        targetGroup,
        taggedFriends,
        comments,
        reactionCounts,
        viewerReaction,
      };
    })
  );

  return enrichedList;
}

function fallbackProfile(uid: string): UserProfile {
  return {
    uid,
    username: 'membro',
    usernameLower: 'membro',
    firstName: 'Membro',
    lastName: 'Solvex',
    fullname: 'Membro Solvex',
    specialty: 'Comunidade Solvex',
    gender: 'other',
    bio: '',
    avatarUrl: DEFAULT_AVATAR,
    coverUrl: DEFAULT_COVER,
    visibility: 'public',
    xp: 0,
    lastActivity: 0,
    createdAt: 0,
    updatedAt: 0,
  };
}

export async function togglePostReaction(
  postId: string,
  postAuthorUid: string,
  actor: UserProfile,
  subtype: ReactionType,
  wallType: 'user' | 'group' = 'user',
  ownerUid?: string
): Promise<void> {
  const reactionsCol = postSubcollection(postId, 'reactions', wallType, ownerUid);
  const reactionRef = doc(reactionsCol, actor.uid);
  const postRef = postDocRef(postId, wallType, ownerUid);
  try {
    const existingSnap = await getDoc(reactionRef);
    const batch = writeBatch(db);

    if (existingSnap.exists()) {
      const currentSubtype = existingSnap.data().subtype as ReactionType;
      if (currentSubtype === subtype) {
        batch.delete(reactionRef);
        batch.update(postRef, {
          likesCount: increment(-1),
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.update(reactionRef, {
          postId,
          userId: actor.uid,
          subtype,
          updatedAt: serverTimestamp(),
        });
      }
    } else {
      batch.set(reactionRef, {
        postId,
        userId: actor.uid,
        subtype,
        updatedAt: serverTimestamp(),
      });
      batch.update(postRef, {
        likesCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      if (postAuthorUid !== actor.uid) {
        const notifRef = doc(collection(db, 'users', postAuthorUid, 'notifications'));
        batch.set(notifRef, {
          ownerUid: postAuthorUid,
          actorUid: actor.uid,
          type: 'like:post',
          subjectId: postId,
          text: `${actor.fullname} reagiu à sua publicação técnica.`,
          url: wallType === 'group' && ownerUid ? `/group/${ownerUid}` : `/post/view/${postId}`,
          viewed: false,
          createdAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, reactionRef.path);
  }
}

export async function addPostComment(
  postId: string,
  postAuthorUid: string,
  actor: UserProfile,
  text: string,
  wallType: 'user' | 'group' = 'user',
  ownerUid?: string
): Promise<void> {
  const cleanText = sanitizeStr(text, LIMITS.COMMENT_TEXT_MAX);
  if (!cleanText) throw new Error('O comentário não pode ficar vazio.');

  const commentsCol = postSubcollection(postId, 'comments', wallType, ownerUid);
  const commentRef = doc(commentsCol);
  const postRef = postDocRef(postId, wallType, ownerUid);

  try {
    const batch = writeBatch(db);
    batch.set(commentRef, {
      postId,
      authorUid: actor.uid,
      text: cleanText,
      createdAt: serverTimestamp(),
    });
    batch.update(postRef, {
      commentsCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    if (postAuthorUid !== actor.uid) {
      const notifRef = doc(collection(db, 'users', postAuthorUid, 'notifications'));
      batch.set(notifRef, {
        ownerUid: postAuthorUid,
        actorUid: actor.uid,
        type: 'comments:post',
        subjectId: postId,
        text: `${actor.fullname} comentou na sua publicação técnica.`,
        url: wallType === 'group' && ownerUid ? `/group/${ownerUid}` : `/post/view/${postId}`,
        viewed: false,
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
    await awardXpEvent({
      uid: actor.uid,
      action: 'comment',
      points: 5,
      label: 'Comentário em publicação técnica',
      refId: commentRef.id,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, commentsCol.path);
  }
}

export async function deletePostComment(
  postId: string,
  commentId: string,
  wallType: 'user' | 'group' = 'user',
  ownerUid?: string
): Promise<void> {
  const commentsCol = postSubcollection(postId, 'comments', wallType, ownerUid);
  const commentRef = doc(commentsCol, commentId);
  const postRef = postDocRef(postId, wallType, ownerUid);
  try {
    const batch = writeBatch(db);
    batch.delete(commentRef);
    batch.update(postRef, {
      commentsCount: increment(-1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, commentRef.path);
  }
}

export async function listMyGroups(viewerUid: string): Promise<Group[]> {
  const path = 'groups';
  try {
    const ownQ = query(collection(db, 'groups'), where('ownerUid', '==', viewerUid), limit(40));
    const memQ = query(
      collection(db, 'users', viewerUid, 'groupMemberships'),
      where('uid', '==', viewerUid),
      limit(50)
    );
    const [ownSnap, memSnap] = await Promise.all([getDocs(ownQ), getDocs(memQ)]);
    const map = new Map<string, Group>();
    for (const d of ownSnap.docs) {
      map.set(d.id, mapGroup(d.data(), d.id));
    }
    const missingIds = memSnap.docs
      .map((d) => String(d.data().groupId || d.id))
      .filter((gid) => gid && !map.has(gid));

    if (missingIds.length > 0) {
      const fetched = await Promise.all(
        missingIds.map((gid) => fetchGroupById(gid).catch(() => null))
      );
      for (const g of fetched) {
        if (g) map.set(g.id, g);
      }
    }
    return Array.from(map.values()).sort((a, b) => b.createdAt - a.createdAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchMyGroupInvites(uid: string): Promise<GroupInviteItem[]> {
  const path = `users/${uid}/groupInvites`;
  try {
    const q = query(collection(db, 'users', uid, 'groupInvites'), where('invitedUid', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        groupId: String(d.data().groupId || d.id),
        groupTitle: String(d.data().groupTitle || 'Comunidade Privada'),
        invitedUid: String(d.data().invitedUid || uid),
        invitedByUid: String(d.data().invitedByUid || ''),
        createdAt: toUnixSec(d.data().createdAt),
      }))
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchGroupPendingInviteUids(groupId: string): Promise<string[]> {
  const path = `groups/${groupId}/invites`;
  try {
    const q = query(collection(db, 'groups', groupId, 'invites'), where('groupId', '==', groupId), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => String(d.data().invitedUid || d.id));
  } catch {
    return [];
  }
}

export async function inviteUserToGroup(params: {
  group: Group;
  actor: UserProfile;
  targetUid: string;
}): Promise<void> {
  if (params.targetUid === params.actor.uid) return;
  const path = `groups/${params.group.id}/invites/${params.targetUid}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'groups', params.group.id, 'invites', params.targetUid), {
      groupId: params.group.id,
      invitedUid: params.targetUid,
      invitedByUid: params.actor.uid,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', params.targetUid, 'groupInvites', params.group.id), {
      groupId: params.group.id,
      groupTitle: sanitizeStr(params.group.title, LIMITS.GROUP_TITLE_MAX),
      invitedUid: params.targetUid,
      invitedByUid: params.actor.uid,
      createdAt: serverTimestamp(),
    });
    const notifRef = doc(collection(db, 'users', params.targetUid, 'notifications'));
    batch.set(notifRef, {
      ownerUid: params.targetUid,
      actorUid: params.actor.uid,
      type: 'group:invite',
      subjectId: params.group.id,
      text: `${params.actor.fullname} convidou você para a comunidade privada "${params.group.title}".`,
      url: '/groups/all',
      viewed: false,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function acceptGroupInvite(groupId: string, uid: string): Promise<void> {
  const batch = writeBatch(db);
  batch.set(doc(db, 'groups', groupId, 'members', uid), {
    groupId,
    uid,
    role: 'member',
    joinedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'users', uid, 'groupMemberships', groupId), {
    groupId,
    uid,
    role: 'member',
    joinedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'groups', groupId), {
    membersCount: increment(1),
    updatedAt: serverTimestamp(),
  });
  batch.delete(doc(db, 'groups', groupId, 'invites', uid));
  batch.delete(doc(db, 'users', uid, 'groupInvites', groupId));

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `groups/${groupId}/members/${uid}`);
  }
}

export async function declineGroupInvite(groupId: string, uid: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'groups', groupId, 'invites', uid));
  batch.delete(doc(db, 'users', uid, 'groupInvites', groupId));
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/groupInvites/${groupId}`);
  }
}

export async function fetchGroupById(groupId: string): Promise<Group | null> {
  const path = `groups/${groupId}`;
  try {
    const snap = await getDoc(doc(db, 'groups', groupId));
    if (!snap.exists()) return null;
    return mapGroup(snap.data(), snap.id);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchGroupMembers(groupId: string): Promise<GroupMember[]> {
  const path = `groups/${groupId}/members`;
  try {
    const q = query(collection(db, 'groups', groupId, 'members'), where('groupId', '==', groupId), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      groupId: String(d.data().groupId || groupId),
      uid: String(d.data().uid || d.id),
      role: d.data().role === 'owner' ? 'owner' : 'member',
      joinedAt: toUnixSec(d.data().joinedAt),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createGroup(params: {
  ownerUid: string;
  title: string;
  description: string;
  privacy: PrivacyLevel;
}): Promise<string> {
  const title = sanitizeStr(params.title, LIMITS.GROUP_TITLE_MAX);
  const description = sanitizeStr(params.description, LIMITS.GROUP_DESC_MAX);
  if (title.length < LIMITS.GROUP_TITLE_MIN) {
    throw new Error('O nome da comunidade deve ter pelo menos 2 caracteres.');
  }

  const groupRef = doc(collection(db, 'groups'));
  const memberRef = doc(db, 'groups', groupRef.id, 'members', params.ownerUid);
  const membershipRef = doc(db, 'users', params.ownerUid, 'groupMemberships', groupRef.id);

  try {
    const batch = writeBatch(db);
    batch.set(groupRef, {
      ownerUid: params.ownerUid,
      title,
      description,
      privacy: 3,
      coverUrl: DEFAULT_COVER,
      membersCount: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(memberRef, {
      groupId: groupRef.id,
      uid: params.ownerUid,
      role: 'owner',
      joinedAt: serverTimestamp(),
    });
    batch.set(membershipRef, {
      groupId: groupRef.id,
      uid: params.ownerUid,
      role: 'owner',
      joinedAt: serverTimestamp(),
    });
    await batch.commit();
    return groupRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `groups/${groupRef.id}`);
  }
}

export async function leaveGroup(groupId: string, uid: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'groups', groupId, 'members', uid));
  batch.delete(doc(db, 'users', uid, 'groupMemberships', groupId));
  batch.update(doc(db, 'groups', groupId), {
    membersCount: increment(-1),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `groups/${groupId}/members/${uid}`);
  }
}

export async function removeGroupMember(groupId: string, targetUid: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'groups', groupId, 'members', targetUid));
  batch.delete(doc(db, 'users', targetUid, 'groupMemberships', groupId));
  batch.update(doc(db, 'groups', groupId), {
    membersCount: increment(-1),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `groups/${groupId}/members/${targetUid}`);
  }
}

export function getConversationId(uid1: string, uid2: string): string {
  return uid1 < uid2 ? `${uid1}_${uid2}` : `${uid2}_${uid1}`;
}

export function subscribeUserConversations(
  uid: string,
  onData: (conversations: Conversation[]) => void
): Unsubscribe {
  const qA = query(collection(db, 'conversations'), where('participantA', '==', uid), limit(30));
  const qB = query(collection(db, 'conversations'), where('participantB', '==', uid), limit(30));

  const mapA = new Map<string, Conversation>();
  const mapB = new Map<string, Conversation>();

  const emit = () => {
    const merged = new Map<string, Conversation>([...mapA, ...mapB]);
    const sorted = Array.from(merged.values()).sort((a, b) => b.updatedAt - a.updatedAt);
    onData(sorted);
  };

  const toConv = (id: string, d: Record<string, unknown>): Conversation => ({
    id,
    participantA: String(d.participantA || ''),
    participantB: String(d.participantB || ''),
    lastMessage: String(d.lastMessage || ''),
    lastSenderUid: String(d.lastSenderUid || ''),
    unreadByA: Number(d.unreadByA || 0),
    unreadByB: Number(d.unreadByB || 0),
    updatedAt: toUnixSec(d.updatedAt),
  });

  const unsubA = onSnapshot(
    qA,
    (snap) => {
      mapA.clear();
      snap.docs.forEach((docSnap) => mapA.set(docSnap.id, toConv(docSnap.id, docSnap.data())));
      emit();
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'conversations')
  );

  const unsubB = onSnapshot(
    qB,
    (snap) => {
      mapB.clear();
      snap.docs.forEach((docSnap) => mapB.set(docSnap.id, toConv(docSnap.id, docSnap.data())));
      emit();
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'conversations')
  );

  return () => {
    unsubA();
    unsubB();
  };
}

export function subscribeConversationMessages(
  conversationId: string,
  onData: (messages: DirectMessage[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'conversations', conversationId, 'messages'),
    where('conversationId', '==', conversationId),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({
          id: d.id,
          conversationId: String(d.data().conversationId || conversationId),
          fromUid: String(d.data().fromUid || ''),
          toUid: String(d.data().toUid || ''),
          text: String(d.data().text || ''),
          viewed: Boolean(d.data().viewed),
          createdAt: toUnixSec(d.data().createdAt),
        }))
        .sort((a, b) => a.createdAt - b.createdAt);
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, `conversations/${conversationId}/messages`)
  );
}

export async function sendDirectMessage(fromUid: string, toUid: string, text: string): Promise<void> {
  const cleanText = sanitizeStr(text, LIMITS.MESSAGE_TEXT_MAX);
  if (!cleanText || fromUid === toUid) return;

  const [participantA, participantB] = fromUid < toUid ? [fromUid, toUid] : [toUid, fromUid];
  const conversationId = `${participantA}_${participantB}`;
  const convRef = doc(db, 'conversations', conversationId);
  const msgRef = doc(collection(db, 'conversations', conversationId, 'messages'));

  try {
    const convSnap = await getDoc(convRef);
    const batch = writeBatch(db);
    const preview = cleanText.slice(0, 500);

    if (convSnap.exists()) {
      const existing = convSnap.data();
      batch.update(convRef, {
        lastMessage: preview,
        lastSenderUid: fromUid,
        unreadByA: participantA === toUid ? Number(existing.unreadByA || 0) + 1 : 0,
        unreadByB: participantB === toUid ? Number(existing.unreadByB || 0) + 1 : 0,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(convRef, {
        participantA,
        participantB,
        lastMessage: preview,
        lastSenderUid: fromUid,
        unreadByA: participantA === toUid ? 1 : 0,
        unreadByB: participantB === toUid ? 1 : 0,
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(msgRef, {
      conversationId,
      fromUid,
      toUid,
      text: cleanText,
      viewed: false,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `conversations/${conversationId}`);
  }
}

export async function markConversationRead(conversationId: string, viewerUid: string): Promise<void> {
  if (!conversationId || !viewerUid) return;
  const convRef = doc(db, 'conversations', conversationId);
  try {
    const snap = await getDoc(convRef);
    if (!snap.exists()) return;
    const d = snap.data();
    const isA = d.participantA === viewerUid;
    const currentUnread = isA ? Number(d.unreadByA || 0) : Number(d.unreadByB || 0);
    if (currentUnread === 0) return;

    await updateDoc(convRef, {
      [isA ? 'unreadByA' : 'unreadByB']: 0,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `conversations/${conversationId}`);
  }
}

export function subscribeUserNotifications(
  uid: string,
  onData: (items: NotificationItem[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'users', uid, 'notifications'),
    where('ownerUid', '==', uid),
    limit(30)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({
          id: d.id,
          ownerUid: String(d.data().ownerUid || uid),
          actorUid: String(d.data().actorUid || ''),
          type: d.data().type as NotificationItem['type'],
          subjectId: String(d.data().subjectId || ''),
          text: String(d.data().text || ''),
          url: String(d.data().url || '/home'),
          viewed: Boolean(d.data().viewed),
          createdAt: toUnixSec(d.data().createdAt),
        }))
        .sort((a, b) => b.createdAt - a.createdAt);
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/notifications`)
  );
}

export async function markNotificationsRead(uid: string, unreadIds: string[]): Promise<void> {
  if (unreadIds.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const id of unreadIds.slice(0, 30)) {
      batch.update(doc(db, 'users', uid, 'notifications', id), { viewed: true });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/notifications`);
  }
}

// =========================================================
// Training Environments, Lessons & Enrollments
// =========================================================
export async function listTrainingEnvironments(viewerUid: string): Promise<TrainingEnvironment[]> {
  const path = 'trainingEnvironments';
  try {
    const pubQ = query(
      collection(db, 'trainingEnvironments'),
      where('visibility', '==', 'published'),
      limit(60)
    );
    const ownQ = query(
      collection(db, 'trainingEnvironments'),
      where('instructorUid', '==', viewerUid),
      limit(40)
    );
    const [pubSnap, ownSnap] = await Promise.all([getDocs(pubQ), getDocs(ownQ)]);
    const map = new Map<string, TrainingEnvironment>();
    for (const d of pubSnap.docs) map.set(d.id, mapTrainingEnvironment(d.data(), d.id));
    for (const d of ownSnap.docs) map.set(d.id, mapTrainingEnvironment(d.data(), d.id));
    return Array.from(map.values()).sort((a, b) => b.updatedAt - a.updatedAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchTrainingEnvironmentById(envId: string): Promise<TrainingEnvironment | null> {
  const path = `trainingEnvironments/${envId}`;
  try {
    const snap = await getDoc(doc(db, 'trainingEnvironments', envId));
    if (!snap.exists()) return null;
    return mapTrainingEnvironment(snap.data(), snap.id);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createTrainingEnvironment(params: {
  instructorUid: string;
  title: string;
  summary: string;
  category: TrainingCategory;
  difficulty: TrainingDifficulty;
  coverUrl?: string;
  estimatedMinutes: number;
  visibility: 'published' | 'draft';
}): Promise<string> {
  const title = sanitizeStr(params.title, LIMITS.TRAINING_TITLE_MAX);
  if (title.length < LIMITS.TRAINING_TITLE_MIN) {
    throw new Error('O título do ambiente de ensino deve ter pelo menos 3 caracteres.');
  }

  const envRef = doc(collection(db, 'trainingEnvironments'));
  try {
    await setDoc(envRef, {
      instructorUid: params.instructorUid,
      title,
      summary: sanitizeStr(params.summary, LIMITS.TRAINING_SUMMARY_MAX),
      category: params.category,
      difficulty: params.difficulty,
      coverUrl: sanitizeStr(params.coverUrl || DEFAULT_COVER, LIMITS.URL_MAX) || DEFAULT_COVER,
      estimatedMinutes: Math.max(5, Math.min(10000, Math.floor(params.estimatedMinutes || 60))),
      visibility: params.visibility,
      lessonsCount: 0,
      studentsCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await awardXpEvent({
      uid: params.instructorUid,
      action: 'course_create',
      points: 50,
      label: `Ambiente de ensino criado: ${title}`,
      refId: envRef.id,
    });
    return envRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `trainingEnvironments/${envRef.id}`);
  }
}

export async function updateTrainingEnvironment(
  envId: string,
  params: {
    title: string;
    summary: string;
    category: TrainingCategory;
    difficulty: TrainingDifficulty;
    coverUrl: string;
    estimatedMinutes: number;
    visibility: 'published' | 'draft';
  }
): Promise<void> {
  const title = sanitizeStr(params.title, LIMITS.TRAINING_TITLE_MAX);
  if (title.length < LIMITS.TRAINING_TITLE_MIN) {
    throw new Error('O título do ambiente deve ter pelo menos 3 caracteres.');
  }
  try {
    await updateDoc(doc(db, 'trainingEnvironments', envId), {
      title,
      summary: sanitizeStr(params.summary, LIMITS.TRAINING_SUMMARY_MAX),
      category: params.category,
      difficulty: params.difficulty,
      coverUrl: sanitizeStr(params.coverUrl || DEFAULT_COVER, LIMITS.URL_MAX) || DEFAULT_COVER,
      estimatedMinutes: Math.max(5, Math.min(10000, Math.floor(params.estimatedMinutes || 60))),
      visibility: params.visibility,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `trainingEnvironments/${envId}`);
  }
}

export async function deleteTrainingEnvironment(envId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'trainingEnvironments', envId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `trainingEnvironments/${envId}`);
  }
}

export async function listTrainingLessons(envId: string): Promise<TrainingLesson[]> {
  const path = `trainingEnvironments/${envId}/lessons`;
  try {
    const q = query(
      collection(db, 'trainingEnvironments', envId, 'lessons'),
      where('envId', '==', envId),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapTrainingLesson(d.data(), d.id))
      .sort((a, b) => a.orderIndex - b.orderIndex || a.createdAt - b.createdAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createTrainingLesson(params: {
  envId: string;
  instructorUid: string;
  orderIndex: number;
  moduleName: string;
  title: string;
  lessonType: LessonType;
  content: string;
  codeLab?: string;
  resourceUrl?: string;
  imageUrl?: string;
  challengePrompt?: string;
  challengeAnswer?: string;
  xpReward?: number;
}): Promise<string> {
  const title = sanitizeStr(params.title, LIMITS.LESSON_TITLE_MAX);
  const content = sanitizeStr(params.content, LIMITS.LESSON_CONTENT_MAX);
  if (title.length < 2 || !content) {
    throw new Error('Título e conteúdo didático da aula são obrigatórios.');
  }

  const lessonRef = doc(collection(db, 'trainingEnvironments', params.envId, 'lessons'));
  const envRef = doc(db, 'trainingEnvironments', params.envId);

  try {
    const batch = writeBatch(db);
    batch.set(lessonRef, {
      envId: params.envId,
      instructorUid: params.instructorUid,
      orderIndex: Math.max(1, Math.min(500, Math.floor(params.orderIndex || 1))),
      moduleName: sanitizeStr(params.moduleName || 'Módulo 1', LIMITS.LESSON_MODULE_MAX) || 'Módulo 1',
      title,
      lessonType: params.lessonType,
      content,
      codeLab: sanitizeStr(params.codeLab || '', LIMITS.LESSON_CODE_MAX),
      resourceUrl: sanitizeStr(params.resourceUrl || '', LIMITS.URL_MAX),
      imageUrl: sanitizeStr(params.imageUrl || '', LIMITS.URL_MAX),
      challengePrompt: sanitizeStr(params.challengePrompt || '', LIMITS.CHALLENGE_PROMPT_MAX),
      challengeAnswer: sanitizeStr(params.challengeAnswer || '', LIMITS.CHALLENGE_ANSWER_MAX),
      xpReward: Math.max(10, Math.min(100, Math.floor(params.xpReward || 25))),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(envRef, {
      lessonsCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    await awardXpEvent({
      uid: params.instructorUid,
      action: 'lesson_create',
      points: 25,
      label: `Aula publicada: ${title}`,
      refId: `${params.envId}_${lessonRef.id}`,
    });
    return lessonRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `trainingEnvironments/${params.envId}/lessons`);
  }
}

export async function updateTrainingLesson(
  envId: string,
  lessonId: string,
  params: {
    orderIndex: number;
    moduleName: string;
    title: string;
    lessonType: LessonType;
    content: string;
    codeLab: string;
    resourceUrl: string;
    imageUrl: string;
    challengePrompt: string;
    challengeAnswer: string;
    xpReward: number;
  }
): Promise<void> {
  const title = sanitizeStr(params.title, LIMITS.LESSON_TITLE_MAX);
  const content = sanitizeStr(params.content, LIMITS.LESSON_CONTENT_MAX);
  if (title.length < 2 || !content) {
    throw new Error('Título e conteúdo da aula são obrigatórios.');
  }

  try {
    await updateDoc(doc(db, 'trainingEnvironments', envId, 'lessons', lessonId), {
      orderIndex: Math.max(1, Math.min(500, Math.floor(params.orderIndex || 1))),
      moduleName: sanitizeStr(params.moduleName || 'Módulo 1', LIMITS.LESSON_MODULE_MAX) || 'Módulo 1',
      title,
      lessonType: params.lessonType,
      content,
      codeLab: sanitizeStr(params.codeLab || '', LIMITS.LESSON_CODE_MAX),
      resourceUrl: sanitizeStr(params.resourceUrl || '', LIMITS.URL_MAX),
      imageUrl: sanitizeStr(params.imageUrl || '', LIMITS.URL_MAX),
      challengePrompt: sanitizeStr(params.challengePrompt || '', LIMITS.CHALLENGE_PROMPT_MAX),
      challengeAnswer: sanitizeStr(params.challengeAnswer || '', LIMITS.CHALLENGE_ANSWER_MAX),
      xpReward: Math.max(10, Math.min(100, Math.floor(params.xpReward || 25))),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `trainingEnvironments/${envId}/lessons/${lessonId}`);
  }
}

export async function deleteTrainingLesson(envId: string, lessonId: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'trainingEnvironments', envId, 'lessons', lessonId));
  batch.update(doc(db, 'trainingEnvironments', envId), {
    lessonsCount: increment(-1),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `trainingEnvironments/${envId}/lessons/${lessonId}`);
  }
}

export async function fetchTrainingEnrollment(envId: string, uid: string): Promise<TrainingEnrollment | null> {
  const path = `trainingEnvironments/${envId}/enrollments/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'trainingEnvironments', envId, 'enrollments', uid));
    if (!snap.exists()) return null;
    return mapTrainingEnrollment(snap.data(), envId, uid);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function enrollInTraining(envId: string, uid: string): Promise<void> {
  const enrollRef = doc(db, 'trainingEnvironments', envId, 'enrollments', uid);
  const envRef = doc(db, 'trainingEnvironments', envId);
  try {
    const existing = await getDoc(enrollRef);
    if (existing.exists()) return;

    const batch = writeBatch(db);
    batch.set(enrollRef, {
      envId,
      uid,
      completedLessonIds: [],
      completedCount: 0,
      progressPct: 0,
      isCompleted: false,
      enrolledAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(envRef, {
      studentsCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `trainingEnvironments/${envId}/enrollments/${uid}`);
  }
}

export async function completeTrainingLesson(params: {
  envId: string;
  lesson: TrainingLesson;
  totalLessons: number;
  uid: string;
}): Promise<{ earnedXp: number; completedCourseNow: boolean }> {
  const enrollRef = doc(db, 'trainingEnvironments', params.envId, 'enrollments', params.uid);
  const userRef = doc(db, 'users', params.uid);

  try {
    const [enrollSnap, userSnap] = await Promise.all([getDoc(enrollRef), getDoc(userRef)]);
    if (!enrollSnap.exists()) {
      throw new Error('Matricule-se no treinamento antes de concluir aulas.');
    }

    const current = mapTrainingEnrollment(enrollSnap.data(), params.envId, params.uid);
    if (current.completedLessonIds.includes(params.lesson.id)) {
      return { earnedXp: 0, completedCourseNow: false };
    }

    const nextIds = [...current.completedLessonIds, params.lesson.id].slice(0, 100);
    const completedCount = nextIds.length;
    const total = Math.max(1, params.totalLessons);
    const progressPct = Math.min(100, Math.round((completedCount / total) * 100));
    const isCompleted = completedCount >= total;
    const completedCourseNow = !current.isCompleted && isCompleted;

    const lessonEventId = `lesson_complete_${params.envId}_${params.lesson.id}`.slice(0, 240);
    const lessonEventRef = doc(db, 'users', params.uid, 'xpEvents', lessonEventId);
    const lessonEventSnap = await getDoc(lessonEventRef);

    const prevXp = Math.max(0, Number(userSnap.data()?.xp || 0));
    let totalEarned = 0;

    const batch = writeBatch(db);
    batch.update(enrollRef, {
      completedLessonIds: nextIds,
      completedCount,
      progressPct,
      isCompleted,
      updatedAt: serverTimestamp(),
    });

    if (!lessonEventSnap.exists()) {
      const reward = Math.max(10, Math.min(100, params.lesson.xpReward));
      totalEarned += reward;
      batch.set(lessonEventRef, {
        uid: params.uid,
        action: 'lesson_complete',
        points: reward,
        label: `Aula concluída: ${params.lesson.title}`,
        refId: `${params.envId}_${params.lesson.id}`,
        createdAt: serverTimestamp(),
      });
    }

    if (completedCourseNow) {
      const courseEventId = `course_complete_${params.envId}`.slice(0, 240);
      const courseEventRef = doc(db, 'users', params.uid, 'xpEvents', courseEventId);
      const courseEventSnap = await getDoc(courseEventRef);
      if (!courseEventSnap.exists()) {
        const courseBonus = 50;
        totalEarned += courseBonus;
        batch.set(courseEventRef, {
          uid: params.uid,
          action: 'course_complete',
          points: courseBonus,
          label: 'Treinamento completo finalizado (100%)',
          refId: params.envId,
          createdAt: serverTimestamp(),
        });
      }
    }

    if (totalEarned > 0) {
      batch.update(userRef, {
        xp: prevXp + totalEarned,
        lastActivity: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return { earnedXp: totalEarned, completedCourseNow };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `trainingEnvironments/${params.envId}/enrollments/${params.uid}`);
  }
}

export async function fetchAdminDashboardStats(): Promise<{
  usersCount: number;
  postsCount: number;
  groupsCount: number;
  trainingCount: number;
  usersList: UserProfile[];
}> {
  try {
    const [usersAgg, postsAgg, groupsAgg, trainingAgg, usersList] = await Promise.all([
      getCountFromServer(query(collection(db, 'users'), where('visibility', '==', 'public'))),
      getCountFromServer(query(collection(db, 'posts'), where('access', '==', 2))),
      getCountFromServer(collection(db, 'groups')),
      getCountFromServer(collection(db, 'trainingEnvironments')),
      listPublicUsers(100),
    ]);
    return {
      usersCount: usersAgg.data().count,
      postsCount: postsAgg.data().count,
      groupsCount: groupsAgg.data().count,
      trainingCount: trainingAgg.data().count,
      usersList,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admin_stats');
  }
}
