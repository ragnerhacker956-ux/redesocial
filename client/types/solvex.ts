export type Gender = 'male' | 'female' | 'other';

export type PrivacyLevel = 2 | 3;

export type ReactionType = 'like' | 'love' | 'haha' | 'wow' | 'sad' | 'angry';

export type PostCategory =
  | 'Geral'
  | 'Pentest Web'
  | 'AppSec & Código'
  | 'Red Team'
  | 'Blue Team & Defesa'
  | 'CTF & Write-up'
  | 'Bug Bounty';

export type TrainingCategory =
  | 'Pentest Web'
  | 'AppSec & Código'
  | 'Red Team'
  | 'Blue Team & Defesa'
  | 'CTF & Write-up'
  | 'Bug Bounty'
  | 'Engenharia Reversa'
  | 'Redes & Infra';

export type TrainingDifficulty = 'Iniciante' | 'Intermediário' | 'Avançado' | 'Especialista';

export type LessonType = 'theory' | 'lab' | 'ctf' | 'quiz';

export type XpAction =
  | 'post'
  | 'comment'
  | 'friend'
  | 'course_create'
  | 'lesson_create'
  | 'lesson_complete'
  | 'course_complete'
  | 'admin_award';

export interface UserProfile {
  uid: string;
  username: string;
  usernameLower: string;
  firstName: string;
  lastName: string;
  fullname: string;
  specialty: string;
  gender: Gender;
  bio: string;
  avatarUrl: string;
  coverUrl: string;
  visibility: 'public';
  xp: number;
  lastActivity: number;
  createdAt: number;
  updatedAt: number;
}

export interface XpEvent {
  id: string;
  uid: string;
  action: XpAction;
  points: number;
  label: string;
  refId: string;
  createdAt: number;
}

export interface UserPrivateInfo {
  uid: string;
  email: string;
  birthdate: string;
  createdAt: number;
  updatedAt: number;
}

export interface WallPost {
  id: string;
  authorUid: string;
  ownerUid: string;
  wallType: 'user' | 'group';
  category: PostCategory;
  text: string;
  codeSnippet: string;
  location: string;
  imageUrl: string;
  taggedUids: string[];
  access: PrivacyLevel;
  likesCount: number;
  commentsCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface PostComment {
  id: string;
  postId: string;
  authorUid: string;
  text: string;
  createdAt: number;
}

export interface PostReaction {
  postId: string;
  userId: string;
  subtype: ReactionType;
  updatedAt: number;
}

export interface EnrichedComment extends PostComment {
  author: UserProfile;
}

export interface EnrichedPost {
  post: WallPost;
  author: UserProfile;
  targetOwner: UserProfile | null;
  targetGroup: Group | null;
  taggedFriends: UserProfile[];
  comments: EnrichedComment[];
  reactionCounts: Partial<Record<ReactionType, number>>;
  viewerReaction: ReactionType | null;
}

export interface FriendRequestDoc {
  id: string;
  fromUid: string;
  toUid: string;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: number;
  updatedAt: number;
}

export interface Group {
  id: string;
  ownerUid: string;
  title: string;
  description: string;
  privacy: PrivacyLevel;
  coverUrl: string;
  membersCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface GroupMember {
  groupId: string;
  uid: string;
  role: 'owner' | 'member';
  joinedAt: number;
}

export interface GroupInviteItem {
  groupId: string;
  groupTitle: string;
  invitedUid: string;
  invitedByUid: string;
  createdAt: number;
}

export interface Conversation {
  id: string;
  participantA: string;
  participantB: string;
  lastMessage: string;
  lastSenderUid: string;
  unreadByA: number;
  unreadByB: number;
  updatedAt: number;
}

export interface DirectMessage {
  id: string;
  conversationId: string;
  fromUid: string;
  toUid: string;
  text: string;
  viewed: boolean;
  createdAt: number;
}

export interface NotificationItem {
  id: string;
  ownerUid: string;
  actorUid: string;
  type:
    | 'like:post'
    | 'comments:post'
    | 'friend:request'
    | 'friend:accept'
    | 'wall:post:group'
    | 'group:invite'
    | 'training:enroll';
  subjectId: string;
  text: string;
  url: string;
  viewed: boolean;
  createdAt: number;
}

export interface TrainingEnvironment {
  id: string;
  instructorUid: string;
  title: string;
  summary: string;
  category: TrainingCategory;
  difficulty: TrainingDifficulty;
  coverUrl: string;
  estimatedMinutes: number;
  visibility: 'published' | 'draft';
  lessonsCount: number;
  studentsCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface TrainingLesson {
  id: string;
  envId: string;
  instructorUid: string;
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
  createdAt: number;
  updatedAt: number;
}

export interface TrainingEnrollment {
  envId: string;
  uid: string;
  completedLessonIds: string[];
  completedCount: number;
  progressPct: number;
  isCompleted: boolean;
  enrolledAt: number;
  updatedAt: number;
}

export interface SiteSettings {
  siteName: string;
  language: 'pt-BR';
  siteVersion: string;
}
