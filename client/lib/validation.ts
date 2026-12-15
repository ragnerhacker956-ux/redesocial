import type {
  LessonType,
  PostCategory,
  ReactionType,
  TrainingCategory,
  TrainingDifficulty,
} from '../types/solvex';

export const DEFAULT_AVATAR = '/themes/goblue/images/nopictures/users/larger.jpg';
export const DEFAULT_COVER = '/themes/goblue/images/background.jpg';
export const SOLVEX_LOGO = '/assets/aistudio/Log_tipo_futurista_de_ciberseguran_a_Solvex_cd3cc604.png';
export const ADMIN_EMAIL = 'biscato310@gmail.com';

export const VALID_CATEGORIES: PostCategory[] = [
  'Geral',
  'Pentest Web',
  'AppSec & Código',
  'Red Team',
  'Blue Team & Defesa',
  'CTF & Write-up',
  'Bug Bounty',
];

export const TRAINING_CATEGORIES: TrainingCategory[] = [
  'Pentest Web',
  'AppSec & Código',
  'Red Team',
  'Blue Team & Defesa',
  'CTF & Write-up',
  'Bug Bounty',
  'Engenharia Reversa',
  'Redes & Infra',
];

export const TRAINING_DIFFICULTIES: TrainingDifficulty[] = [
  'Iniciante',
  'Intermediário',
  'Avançado',
  'Especialista',
];

export const LESSON_TYPE_META: Record<LessonType, { label: string; icon: string }> = {
  theory: { label: 'Aula Teórica', icon: 'fa-book-open' },
  lab: { label: 'Laboratório Prático', icon: 'fa-terminal' },
  ctf: { label: 'Desafio CTF / Flag', icon: 'fa-flag' },
  quiz: { label: 'Avaliação Técnica', icon: 'fa-circle-check' },
};

export const REACTION_META: Record<ReactionType, { icon: string; label: string }> = {
  like: { icon: '👍', label: 'Útil' },
  love: { icon: '🔥', label: 'Excelente' },
  haha: { icon: '💡', label: 'Insight' },
  wow: { icon: '😮', label: 'Surpreso' },
  sad: { icon: '⚠️', label: 'Alerta' },
  angry: { icon: '🛡️', label: 'Crítico' },
};

export const USERNAME_PATTERN = /^[a-zA-Z0-9_-]{3,32}$/;
export const USERNAME_LOWER_PATTERN = /^[a-z0-9_-]{3,32}$/;

export const LIMITS = {
  FIRST_NAME_MAX: 60,
  LAST_NAME_MAX: 60,
  FULLNAME_MAX: 125,
  SPECIALTY_MAX: 100,
  BIO_MAX: 600,
  URL_MAX: 500,
  POST_TEXT_MAX: 5000,
  POST_CODE_MAX: 10000,
  LOCATION_MAX: 120,
  TAGGED_UIDS_MAX: 10,
  COMMENT_TEXT_MAX: 2000,
  GROUP_TITLE_MIN: 2,
  GROUP_TITLE_MAX: 100,
  GROUP_DESC_MAX: 1000,
  MESSAGE_TEXT_MAX: 4000,
  SITE_NAME_MAX: 80,
  TRAINING_TITLE_MIN: 3,
  TRAINING_TITLE_MAX: 120,
  TRAINING_SUMMARY_MAX: 1000,
  LESSON_MODULE_MAX: 80,
  LESSON_TITLE_MAX: 120,
  LESSON_CONTENT_MAX: 12000,
  LESSON_CODE_MAX: 10000,
  CHALLENGE_PROMPT_MAX: 1000,
  CHALLENGE_ANSWER_MAX: 300,
};

export function sanitizeStr(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function friendlyTime(unixSeconds: number): string {
  if (!unixSeconds) return 'Agora';
  const diff = Math.max(0, Math.floor(Date.now() / 1000) - unixSeconds);
  if (diff < 60) return 'Agora mesmo';
  if (diff < 3600) {
    const mins = Math.floor(diff / 60);
    return `há ${mins} min`;
  }
  if (diff < 86400) {
    const hrs = Math.floor(diff / 3600);
    return `há ${hrs} h`;
  }
  const days = Math.floor(diff / 86400);
  if (days < 30) return `há ${days} dia${days > 1 ? 's' : ''}`;
  return new Date(unixSeconds * 1000).toLocaleDateString('pt-BR');
}

export function formatReadableError(error: unknown): string {
  if (!(error instanceof Error)) return 'Ocorreu um erro inesperado.';
  try {
    const parsed = JSON.parse(error.message) as { error?: string };
    if (parsed?.error) {
      if (parsed.error.includes('Quota exceeded')) {
        return 'Cota diária do Firestore excedida. Tente novamente após o reset diário.';
      }
      if (parsed.error.includes('Missing or insufficient permissions')) {
        return 'Acesso restrito ou permissão insuficiente para esta operação.';
      }
      return parsed.error;
    }
  } catch {
    // non-JSON error
  }
  return error.message;
}
