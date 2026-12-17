import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { RankBadge, UserAvatar } from '../components/UserIdentity';
import { useAuth } from '../context/AuthContext';
import { isUserOnline } from '../lib/ranks';
import {
  adminDeleteComment,
  adminDeleteGroup,
  adminDeletePost,
  adminDeleteTrainingEnvironment,
  adminFetchUserXpHistory,
  adminGrantXp,
  adminSetTrainingVisibility,
  adminSetUserAdmin,
  adminSetUserSuspended,
  adminUpdateGroupModeration,
  fetchAdminDashboardStats,
  saveAdminSettings,
} from '../lib/solvexApi';
import { ADMIN_EMAIL, formatReadableError, friendlyTime, LIMITS, VALID_CATEGORIES } from '../lib/validation';
import type {
  AdminDashboardData,
  AdminModerationComment,
  AdminUserRecord,
  EnrichedPost,
  Group,
  TrainingEnvironment,
  XpEvent,
} from '../types/solvex';

type AdminTab = 'overview' | 'users' | 'content' | 'spaces' | 'audit';
type UserFilterMode = 'all' | 'active24h' | 'admins' | 'suspended';
type ContentSubTab = 'posts' | 'comments';

interface PendingActionState {
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  requiresReason?: boolean;
  defaultReason?: string;
  onConfirm: (reason: string) => Promise<void>;
}

const ACTION_LABELS: Record<string, string> = {
  xp_grant: 'Condecoração XP',
  xp_deduct: 'Dedução XP',
  promote_admin: 'Promoção Admin',
  revoke_admin: 'Revogação Admin',
  suspend_user: 'Suspensão de Conta',
  unsuspend_user: 'Reativação de Conta',
  delete_post: 'Exclusão de Post',
  delete_comment: 'Exclusão de Comentário',
  update_group: 'Edição de Comunidade',
  delete_group: 'Exclusão de Comunidade',
  toggle_training_visibility: 'Visibilidade de Treinamento',
  delete_training: 'Exclusão de Treinamento',
  update_settings: 'Configuração da Rede',
};

function escapeCsvCell(value: string | number | boolean): string {
  const str = String(value ?? '');
  if (/[",\n\r;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export const AdministratorPage: React.FC = () => {
  const { profile, isAdmin, siteSettings, refreshProfile } = useAuth();

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [dashboard, setDashboard] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Settings form
  const [siteName, setSiteName] = useState(siteSettings.siteName);
  const [ownerEmail, setOwnerEmail] = useState(ADMIN_EMAIL);
  const [savingSettings, setSavingSettings] = useState(false);

  // XP adjustment form
  const [xpTargetUid, setXpTargetUid] = useState('');
  const [xpMode, setXpMode] = useState<'grant' | 'deduct'>('grant');
  const [xpPoints, setXpPoints] = useState(100);
  const [xpReason, setXpReason] = useState('Condecoração oficial por mérito técnico');
  const [adjustingXp, setAdjustingXp] = useState(false);

  // Filters
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<UserFilterMode>('all');

  const [contentSubTab, setContentSubTab] = useState<ContentSubTab>('posts');
  const [contentSearch, setContentSearch] = useState('');
  const [postCategoryFilter, setPostCategoryFilter] = useState<string>('Todas');
  const [expandedPostIds, setExpandedPostIds] = useState<Record<string, boolean>>({});

  const [spaceSearch, setSpaceSearch] = useState('');
  const [auditSearch, setAuditSearch] = useState('');

  // Confirmation & XP history drawer/modal state
  const [pendingAction, setPendingAction] = useState<PendingActionState | null>(null);
  const [pendingReason, setPendingReason] = useState('');
  const [executingPending, setExecutingPending] = useState(false);

  const [inspectedUser, setInspectedUser] = useState<AdminUserRecord | null>(null);
  const [inspectedXpHistory, setInspectedXpHistory] = useState<XpEvent[]>([]);
  const [loadingXpHistory, setLoadingXpHistory] = useState(false);

  const loadDash = useCallback(
    async (silent = false) => {
      if (!profile || !isAdmin) return;
      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      try {
        const dash = await fetchAdminDashboardStats();
        setDashboard(dash);
        setOwnerEmail(dash.ownerEmail || ADMIN_EMAIL);
        if (dash.usersList.length > 0) {
          setXpTargetUid((prev) => prev || dash.usersList[0].uid);
        }
      } catch (err) {
        setError(formatReadableError(err));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [profile, isAdmin]
  );

  useEffect(() => {
    loadDash(false);
  }, [loadDash]);

  useEffect(() => {
    setSiteName(siteSettings.siteName);
  }, [siteSettings.siteName]);

  const openConfirmation = (action: PendingActionState) => {
    setPendingReason(action.defaultReason || '');
    setPendingAction(action);
  };

  const executeConfirmation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingAction || executingPending) return;
    setExecutingPending(true);
    setError(null);
    setNotice(null);
    try {
      await pendingAction.onConfirm(pendingReason.trim());
      setPendingAction(null);
      setPendingReason('');
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setExecutingPending(false);
    }
  };

  const handleInspectUser = async (user: AdminUserRecord) => {
    setInspectedUser(user);
    setLoadingXpHistory(true);
    setInspectedXpHistory([]);
    try {
      const history = await adminFetchUserXpHistory(user.uid);
      setInspectedXpHistory(history);
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setLoadingXpHistory(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setError(null);
    setNotice(null);
    try {
      await saveAdminSettings(siteName, ownerEmail);
      await Promise.all([loadDash(true), refreshProfile()]);
      setNotice('Configurações da plataforma atualizadas com sucesso.');
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setSavingSettings(false);
    }
  };

  const handleAdjustXp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!xpTargetUid || adjustingXp) return;
    const rawPts = Math.abs(Math.round(Number(xpPoints) || 0));
    if (rawPts < 1 || rawPts > 5000) {
      setError('Informe um valor entre 1 e 5000 XP.');
      return;
    }
    const signedPoints = xpMode === 'deduct' ? -rawPts : rawPts;
    setAdjustingXp(true);
    setError(null);
    setNotice(null);
    try {
      await adminGrantXp(xpTargetUid, signedPoints, xpReason);
      await Promise.all([loadDash(true), refreshProfile()]);
      setNotice(
        signedPoints > 0
          ? `+${signedPoints} XP concedidos ao pesquisador.`
          : `${signedPoints} XP deduzidos pela moderação.`
      );
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setAdjustingXp(false);
    }
  };

  const handleExportCsv = () => {
    if (!dashboard) return;
    const headers = [
      'UID',
      'Nome Completo',
      'Username',
      'Email',
      'Especialidade',
      'XP',
      'Admin',
      'Suspenso',
      'Motivo Suspensao',
      'Cadastro Unix',
      'Ultima Atividade Unix',
    ];
    const rows = dashboard.usersList.map((u) =>
      [
        u.uid,
        u.fullname,
        `@${u.username}`,
        u.email,
        u.specialty,
        u.xp,
        u.isAdmin ? 'Sim' : 'Nao',
        u.isSuspended ? 'Sim' : 'Nao',
        u.moderationNote,
        u.createdAt,
        u.lastActivity,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
    const csv = `\uFEFF${headers.join(',')}\n${rows.join('\n')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `solvex-relatorio-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  };

  const filteredUsers = useMemo(() => {
    const list = dashboard?.usersList || [];
    const q = userSearch.trim().toLowerCase();
    const cutoff24h = Math.floor(Date.now() / 1000) - 86400;

    return list.filter((u) => {
      if (userFilter === 'active24h' && u.lastActivity < cutoff24h) return false;
      if (userFilter === 'admins' && !u.isAdmin) return false;
      if (userFilter === 'suspended' && !u.isSuspended) return false;
      if (!q) return true;
      return (
        u.fullname.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.specialty.toLowerCase().includes(q)
      );
    });
  }, [dashboard?.usersList, userSearch, userFilter]);

  const filteredPosts = useMemo(() => {
    const list = dashboard?.recentPosts || [];
    const q = contentSearch.trim().toLowerCase();
    return list.filter((item) => {
      if (postCategoryFilter !== 'Todas' && item.post.category !== postCategoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.author.fullname.toLowerCase().includes(q) ||
        item.author.username.toLowerCase().includes(q) ||
        item.post.text.toLowerCase().includes(q) ||
        item.post.codeSnippet.toLowerCase().includes(q) ||
        item.post.category.toLowerCase().includes(q)
      );
    });
  }, [dashboard?.recentPosts, contentSearch, postCategoryFilter]);

  const filteredComments = useMemo(() => {
    const list = dashboard?.recentComments || [];
    const q = contentSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (c) =>
        c.author.fullname.toLowerCase().includes(q) ||
        c.author.username.toLowerCase().includes(q) ||
        c.text.toLowerCase().includes(q) ||
        c.postPreview.toLowerCase().includes(q)
    );
  }, [dashboard?.recentComments, contentSearch]);

  const filteredGroups = useMemo(() => {
    const list = dashboard?.groupsList || [];
    const q = spaceSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (g) => g.title.toLowerCase().includes(q) || g.description.toLowerCase().includes(q)
    );
  }, [dashboard?.groupsList, spaceSearch]);

  const filteredTraining = useMemo(() => {
    const list = dashboard?.trainingList || [];
    const q = spaceSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.summary.toLowerCase().includes(q)
    );
  }, [dashboard?.trainingList, spaceSearch]);

  const filteredLogs = useMemo(() => {
    const list = dashboard?.moderationLogs || [];
    const q = auditSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (l) =>
        l.actor.fullname.toLowerCase().includes(q) ||
        l.actor.username.toLowerCase().includes(q) ||
        l.targetLabel.toLowerCase().includes(q) ||
        l.reason.toLowerCase().includes(q) ||
        (ACTION_LABELS[l.action] || l.action).toLowerCase().includes(q)
    );
  }, [dashboard?.moderationLogs, auditSearch]);

  if (!profile) return null;

  if (!isAdmin) {
    return (
      <div className="container-xl py-5">
        <div className="sx-card mx-auto text-center" style={{ maxWidth: 520 }}>
          <div className="sx-card-body py-5">
            <h1 className="h3 text-danger mb-2">403</h1>
            <h2 className="h5 mb-2">Acesso Restrito</h2>
            <p className="text-secondary small mb-3">
              Apenas administradores autorizados podem acessar este painel.
            </p>
            <Link to="/home" className="btn btn-primary btn-sm">
              Voltar ao Feed Técnico
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const stats = dashboard?.stats;
  const maxDailyTotal = Math.max(
    1,
    ...(dashboard?.dailySeries || []).map((d) => d.newUsers + d.newPosts + d.newComments)
  );
  const maxPostCategoryCount = Math.max(
    1,
    ...(dashboard?.postsByCategory || []).map((c) => c.count)
  );
  const maxRankCount = Math.max(
    1,
    ...(dashboard?.rankDistribution || []).map((r) => r.count)
  );
  const completionRate =
    stats && stats.enrollmentsCount > 0
      ? Math.round((stats.completedEnrollmentsCount / stats.enrollmentsCount) * 100)
      : 0;

  return (
    <div className="container-xl py-4">
      {/* Header & Top Actions */}
      <div className="d-flex flex-wrap justify-content-between align-items-start gap-3 mb-3">
        <div>
          <div className="sx-meta-line mb-1">
            <span>Administração</span>
            <span>·</span>
            <span>{siteSettings.siteName}</span>
          </div>
          <h1 className="h4 mb-0">Central de Estatísticas &amp; Moderação</h1>
        </div>
        <div className="d-flex flex-wrap align-items-center gap-2">
          <button
            type="button"
            className="btn btn-secondary btn-sm text-nowrap"
            onClick={handleExportCsv}
            disabled={!dashboard || loading}
          >
            <i className="fa fa-download me-1" />
            Exportar CSV
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm text-nowrap"
            onClick={() => loadDash(true)}
            disabled={loading || refreshing}
          >
            <i className={`fa fa-rotate me-1 ${refreshing ? 'fa-spin' : ''}`} />
            {refreshing ? 'Atualizando...' : 'Atualizar Dados'}
          </button>
        </div>
      </div>

      {/* Segmented Navigation */}
      <div className="sx-segmented mb-4" role="tablist" aria-label="Seções do painel administrativo">
        <button
          type="button"
          className={`sx-seg-btn border-0 ${activeTab === 'overview' ? 'active' : 'bg-transparent'}`}
          onClick={() => setActiveTab('overview')}
        >
          <i className="fa fa-chart-line me-1" />
          Estatísticas Gerais
        </button>
        <button
          type="button"
          className={`sx-seg-btn border-0 ${activeTab === 'users' ? 'active' : 'bg-transparent'}`}
          onClick={() => setActiveTab('users')}
        >
          <i className="fa fa-users-gear me-1" />
          Usuários ({stats?.usersCount ?? 0})
        </button>
        <button
          type="button"
          className={`sx-seg-btn border-0 ${activeTab === 'content' ? 'active' : 'bg-transparent'}`}
          onClick={() => setActiveTab('content')}
        >
          <i className="fa fa-shield-halved me-1" />
          Moderação de Conteúdo
        </button>
        <button
          type="button"
          className={`sx-seg-btn border-0 ${activeTab === 'spaces' ? 'active' : 'bg-transparent'}`}
          onClick={() => setActiveTab('spaces')}
        >
          <i className="fa fa-layer-group me-1" />
          Comunidades &amp; Academia
        </button>
        <button
          type="button"
          className={`sx-seg-btn border-0 ${activeTab === 'audit' ? 'active' : 'bg-transparent'}`}
          onClick={() => setActiveTab('audit')}
        >
          <i className="fa fa-clipboard-list me-1" />
          Auditoria &amp; Rede
        </button>
      </div>

      {dashboard?.schemaUpgradeRequired && (
        <div
          className="alert py-2 px-3 small mb-3"
          style={{
            backgroundColor: 'rgba(217, 119, 6, 0.12)',
            border: '1px solid rgba(217, 119, 6, 0.35)',
            color: '#fcd34d',
          }}
        >
          <i className="fa fa-database me-2" />
          Para habilitar suspensão de contas, dedução de XP e histórico de auditoria no banco, execute
          o script atualizado em <span className="sx-mono">supabase/schema.sql</span> no SQL Editor do
          Supabase.
        </div>
      )}

      {error && (
        <div className="alert alert-danger py-2 px-3 small mb-3 d-flex justify-content-between align-items-center gap-2">
          <span>{error}</span>
          <button
            type="button"
            className="btn-close btn-close-white"
            aria-label="Fechar erro"
            onClick={() => setError(null)}
          />
        </div>
      )}

      {notice && (
        <div className="alert alert-success py-2 px-3 small mb-3 d-flex justify-content-between align-items-center gap-2">
          <span>{notice}</span>
          <button
            type="button"
            className="btn-close btn-close-white"
            aria-label="Fechar aviso"
            onClick={() => setNotice(null)}
          />
        </div>
      )}

      {/* Confirmation Banner / Dialog */}
      {pendingAction && (
        <div
          className="sx-card mb-4"
          style={{
            borderColor: pendingAction.danger ? 'rgba(220,38,38,0.55)' : 'rgba(217,119,6,0.45)',
            backgroundColor: '#131722',
          }}
        >
          <div className="sx-card-header d-flex justify-content-between align-items-center">
            <span className={pendingAction.danger ? 'text-danger' : 'text-warning'}>
              <i className="fa fa-triangle-exclamation me-2" />
              {pendingAction.title}
            </span>
            <button
              type="button"
              className="btn btn-sm btn-secondary"
              onClick={() => setPendingAction(null)}
              disabled={executingPending}
            >
              Cancelar
            </button>
          </div>
          <form onSubmit={executeConfirmation} className="sx-card-body">
            <p className="small text-secondary mb-3">{pendingAction.description}</p>
            {pendingAction.requiresReason && (
              <div className="mb-3">
                <label className="form-label small text-secondary">Motivo / Justificativa</label>
                <input
                  type="text"
                  className="form-control"
                  maxLength={240}
                  value={pendingReason}
                  onChange={(e) => setPendingReason(e.target.value)}
                  placeholder="Descreva o motivo para registro na auditoria..."
                  required
                />
              </div>
            )}
            <div className="d-flex flex-wrap gap-2">
              <button
                type="submit"
                className={`btn btn-sm ${pendingAction.danger ? 'btn-danger' : 'btn-primary'}`}
                disabled={executingPending}
              >
                {executingPending ? 'Aplicando...' : pendingAction.confirmLabel}
              </button>
              <button
                type="button"
                className="btn btn-sm btn-secondary"
                onClick={() => setPendingAction(null)}
                disabled={executingPending}
              >
                Voltar
              </button>
            </div>
          </form>
        </div>
      )}

      {loading && !dashboard ? (
        <div className="sx-card">
          <div className="sx-card-body py-5 text-center text-secondary small">
            Carregando métricas reais e registros de moderação...
          </div>
        </div>
      ) : null}

      {/* TAB 1: OVERVIEW & GENERAL STATISTICS */}
      {dashboard && stats && activeTab === 'overview' && (
        <div className="d-flex flex-column gap-4">
          {/* Primary KPI Strip */}
          <div className="sx-card">
            <div className="sx-card-header d-flex justify-content-between align-items-center">
              <span>Indicadores Gerais da Plataforma</span>
              <span className="sx-meta-line">
                <span className="sx-mono text-success">{stats.onlineNowCount} online agora</span>
                <span>·</span>
                <span className="sx-mono">{stats.active24hCount} ativos (24h)</span>
              </span>
            </div>
            <div className="sx-card-body">
              <div className="row g-3">
                <div className="col-6 col-md-4 col-xl-2">
                  <div className="pb-2 border-bottom" style={{ borderColor: 'rgba(226,232,240,0.08)' }}>
                    <div className="small text-secondary">Pesquisadores</div>
                    <div className="fs-3 fw-bold tabular-nums">{stats.usersCount}</div>
                    <div className="sx-meta-line">
                      <span className="tabular-nums">+{stats.newUsers7dCount} (7d)</span>
                      <span>·</span>
                      <span className="tabular-nums">{stats.active7dCount} ativos</span>
                    </div>
                  </div>
                </div>
                <div className="col-6 col-md-4 col-xl-2">
                  <div className="pb-2 border-bottom" style={{ borderColor: 'rgba(226,232,240,0.08)' }}>
                    <div className="small text-secondary">Publicações</div>
                    <div className="fs-3 fw-bold tabular-nums">{stats.postsCount}</div>
                    <div className="sx-meta-line">
                      <span className="tabular-nums">{stats.publicPostsCount} feed</span>
                      <span>·</span>
                      <span className="tabular-nums">{stats.groupPostsCount} grupos</span>
                    </div>
                  </div>
                </div>
                <div className="col-6 col-md-4 col-xl-2">
                  <div className="pb-2 border-bottom" style={{ borderColor: 'rgba(226,232,240,0.08)' }}>
                    <div className="small text-secondary">Interações</div>
                    <div className="fs-3 fw-bold tabular-nums">
                      {stats.commentsCount + stats.reactionsCount}
                    </div>
                    <div className="sx-meta-line">
                      <span className="tabular-nums">{stats.commentsCount} coment.</span>
                      <span>·</span>
                      <span className="tabular-nums">{stats.reactionsCount} reações</span>
                    </div>
                  </div>
                </div>
                <div className="col-6 col-md-4 col-xl-2">
                  <div className="pb-2 border-bottom" style={{ borderColor: 'rgba(226,232,240,0.08)' }}>
                    <div className="small text-secondary">Comunidades</div>
                    <div className="fs-3 fw-bold tabular-nums">{stats.groupsCount}</div>
                    <div className="sx-meta-line">
                      <span className="tabular-nums">{stats.publicGroupsCount} púb.</span>
                      <span>·</span>
                      <span className="tabular-nums">{stats.privateGroupsCount} priv.</span>
                    </div>
                  </div>
                </div>
                <div className="col-6 col-md-4 col-xl-2">
                  <div className="pb-2 border-bottom" style={{ borderColor: 'rgba(226,232,240,0.08)' }}>
                    <div className="small text-secondary">Academia</div>
                    <div className="fs-3 fw-bold tabular-nums">{stats.trainingCount}</div>
                    <div className="sx-meta-line">
                      <span className="tabular-nums">{stats.lessonsCount} aulas</span>
                      <span>·</span>
                      <span className="tabular-nums">{completionRate}% conclusão</span>
                    </div>
                  </div>
                </div>
                <div className="col-6 col-md-4 col-xl-2">
                  <div className="pb-2 border-bottom" style={{ borderColor: 'rgba(226,232,240,0.08)' }}>
                    <div className="small text-secondary">XP Distribuído</div>
                    <div className="fs-3 fw-bold tabular-nums">{stats.totalXpDistributed}</div>
                    <div className="sx-meta-line">
                      <span className="tabular-nums">{stats.adminsCount} admins</span>
                      <span>·</span>
                      <span
                        className="tabular-nums"
                        style={{ color: stats.suspendedCount > 0 ? '#f87171' : undefined }}
                      >
                        {stats.suspendedCount} susp.
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 7-Day Activity Series */}
          <div className="sx-card">
            <div className="sx-card-header d-flex flex-wrap justify-content-between align-items-center gap-2">
              <span>Atividade Real dos Últimos 7 Dias</span>
              <div className="sx-meta-line small">
                <span style={{ color: '#22c55e' }}>■ Cadastros</span>
                <span>·</span>
                <span style={{ color: '#dc2626' }}>■ Publicações</span>
                <span>·</span>
                <span style={{ color: '#fbbf24' }}>■ Comentários</span>
              </div>
            </div>
            <div className="sx-card-body">
              <div className="d-grid gap-3">
                <div
                  className="d-flex align-items-end justify-content-between gap-2 pt-2"
                  style={{ height: 170, borderBottom: '1px solid rgba(226,232,240,0.1)' }}
                >
                  {dashboard.dailySeries.map((day) => {
                    const total = day.newUsers + day.newPosts + day.newComments;
                    const totalPct = Math.round((total / maxDailyTotal) * 100);
                    const usersPct = total > 0 ? (day.newUsers / total) * totalPct : 0;
                    const postsPct = total > 0 ? (day.newPosts / total) * totalPct : 0;
                    const commentsPct = total > 0 ? (day.newComments / total) * totalPct : 0;
                    return (
                      <div
                        key={day.dateKey}
                        className="d-flex flex-column align-items-center flex-fill h-100 justify-content-end pb-2"
                        title={`${day.label}: ${day.newUsers} cadastros, ${day.newPosts} posts, ${day.newComments} comentários`}
                      >
                        <div className="small sx-mono text-secondary mb-1" style={{ fontSize: 11 }}>
                          {total}
                        </div>
                        <div
                          className="w-100 d-flex flex-column justify-content-end rounded-top overflow-hidden"
                          style={{ maxWidth: 42, height: '110px', backgroundColor: '#0d1118' }}
                        >
                          {commentsPct > 0 && (
                            <div style={{ height: `${commentsPct}%`, backgroundColor: '#fbbf24' }} />
                          )}
                          {postsPct > 0 && (
                            <div style={{ height: `${postsPct}%`, backgroundColor: '#dc2626' }} />
                          )}
                          {usersPct > 0 && (
                            <div style={{ height: `${usersPct}%`, backgroundColor: '#22c55e' }} />
                          )}
                        </div>
                        <div className="small sx-mono mt-1" style={{ fontSize: 11, color: '#94a3b8' }}>
                          {day.label}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="table-responsive">
                  <table className="table table-sm align-middle mb-0">
                    <thead>
                      <tr>
                        <th>Dia</th>
                        <th className="text-end">Novos Membros</th>
                        <th className="text-end">Publicações</th>
                        <th className="text-end">Comentários</th>
                        <th className="text-end">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dashboard.dailySeries.map((d) => (
                        <tr key={d.dateKey}>
                          <td className="sx-mono small">{d.label}</td>
                          <td className="text-end tabular-nums">{d.newUsers}</td>
                          <td className="text-end tabular-nums">{d.newPosts}</td>
                          <td className="text-end tabular-nums">{d.newComments}</td>
                          <td className="text-end fw-semibold tabular-nums">
                            {d.newUsers + d.newPosts + d.newComments}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>

          {/* Category Breakdown & Military Rank Distribution */}
          <div className="row g-4">
            <div className="col-lg-6">
              <div className="sx-card h-100">
                <div className="sx-card-header">Distribuição Temática (Posts &amp; Academia)</div>
                <div className="sx-card-body">
                  <h6 className="small text-secondary text-uppercase mb-3">
                    Publicações por Categoria
                  </h6>
                  {dashboard.postsByCategory.length === 0 ? (
                    <p className="small text-secondary mb-4">Nenhuma publicação registrada.</p>
                  ) : (
                    <div className="d-flex flex-column gap-2 mb-4">
                      {dashboard.postsByCategory.map((item) => {
                        const pct = Math.round((item.count / maxPostCategoryCount) * 100);
                        return (
                          <div key={item.category}>
                            <div className="d-flex justify-content-between small mb-1">
                              <span>{item.category}</span>
                              <span className="sx-mono tabular-nums">{item.count}</span>
                            </div>
                            <div
                              className="w-100 rounded-1 overflow-hidden"
                              style={{ height: 6, backgroundColor: '#0d1118' }}
                            >
                              <div
                                style={{
                                  width: `${pct}%`,
                                  height: '100%',
                                  backgroundColor: '#dc2626',
                                }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <h6 className="small text-secondary text-uppercase mb-2">
                    Ambientes de Ensino ({stats.publishedTrainingCount} publicados ·{' '}
                    {stats.draftTrainingCount} rascunhos)
                  </h6>
                  {dashboard.trainingByCategory.length === 0 ? (
                    <p className="small text-secondary mb-0">Nenhum ambiente criado ainda.</p>
                  ) : (
                    <div className="table-responsive">
                      <table className="table table-sm mb-0">
                        <tbody>
                          {dashboard.trainingByCategory.map((t) => (
                            <tr key={t.category}>
                              <td className="small">{t.category}</td>
                              <td className="text-end sx-mono tabular-nums small">{t.count}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="col-lg-6">
              <div className="sx-card h-100">
                <div className="sx-card-header">Hierarquia de Patentes da Comunidade</div>
                <div className="sx-card-body">
                  <div className="d-flex flex-column gap-2">
                    {dashboard.rankDistribution.map((item) => {
                      const pct = Math.round((item.count / maxRankCount) * 100);
                      return (
                        <div key={item.rankId}>
                          <div className="d-flex justify-content-between small mb-1">
                            <span style={{ color: item.accentColor }}>{item.title}</span>
                            <span className="sx-mono tabular-nums">{item.count}</span>
                          </div>
                          <div
                            className="w-100 rounded-1 overflow-hidden"
                            style={{ height: 6, backgroundColor: '#0d1118' }}
                          >
                            <div
                              style={{
                                width: `${pct}%`,
                                height: '100%',
                                backgroundColor: item.accentColor,
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: USERS & RANK / ACCOUNT MODERATION */}
      {dashboard && activeTab === 'users' && (
        <div className="d-flex flex-column gap-4">
          {/* XP Adjustment Card */}
          <div className="sx-card">
            <div className="sx-card-header">Condecoração &amp; Ajuste Disciplinar de XP</div>
            <div className="sx-card-body">
              <form onSubmit={handleAdjustXp}>
                <div className="row g-3 align-items-end">
                  <div className="col-12 col-lg-4">
                    <label className="form-label small text-secondary">Pesquisador</label>
                    <select
                      className="form-select"
                      value={xpTargetUid}
                      onChange={(e) => setXpTargetUid(e.target.value)}
                    >
                      {dashboard.usersList.map((u) => (
                        <option key={u.uid} value={u.uid}>
                          {u.fullname} (@{u.username}) · {u.xp} XP
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-6 col-sm-4 col-lg-2">
                    <label className="form-label small text-secondary">Operação</label>
                    <select
                      className="form-select"
                      value={xpMode}
                      onChange={(e) => setXpMode(e.target.value === 'deduct' ? 'deduct' : 'grant')}
                    >
                      <option value="grant">+ Conceder XP</option>
                      <option value="deduct">- Deduzir XP</option>
                    </select>
                  </div>
                  <div className="col-6 col-sm-4 col-lg-2">
                    <label className="form-label small text-secondary">Pontos (1–5000)</label>
                    <input
                      type="number"
                      min={1}
                      max={5000}
                      className="form-control"
                      value={xpPoints}
                      onChange={(e) => setXpPoints(Number(e.target.value))}
                      required
                    />
                  </div>
                  <div className="col-12 col-sm-4 col-lg-2">
                    <button
                      type="submit"
                      className={`btn w-100 text-nowrap ${xpMode === 'deduct' ? 'btn-danger' : 'btn-primary'}`}
                      disabled={adjustingXp}
                    >
                      {adjustingXp ? 'Aplicando...' : xpMode === 'deduct' ? 'Deduzir XP' : 'Conceder XP'}
                    </button>
                  </div>
                  <div className="col-12">
                    <label className="form-label small text-secondary">Motivo registrado no log</label>
                    <input
                      type="text"
                      className="form-control"
                      maxLength={160}
                      value={xpReason}
                      onChange={(e) => setXpReason(e.target.value)}
                      required
                    />
                  </div>
                </div>
              </form>
            </div>
          </div>

          {/* User XP History Inspector */}
          {inspectedUser && (
            <div className="sx-card">
              <div className="sx-card-header d-flex justify-content-between align-items-center">
                <span>
                  Histórico de XP · {inspectedUser.fullname} (@{inspectedUser.username})
                </span>
                <button
                  type="button"
                  className="btn btn-sm btn-secondary"
                  onClick={() => setInspectedUser(null)}
                >
                  Fechar
                </button>
              </div>
              <div className="sx-card-body">
                {loadingXpHistory ? (
                  <p className="small text-secondary mb-0">Carregando eventos de XP...</p>
                ) : inspectedXpHistory.length === 0 ? (
                  <p className="small text-secondary mb-0">
                    Nenhum evento de pontuação registrado para este usuário.
                  </p>
                ) : (
                  <div className="table-responsive">
                    <table className="table table-sm mb-0">
                      <thead>
                        <tr>
                          <th>Data</th>
                          <th>Ação</th>
                          <th>Descrição</th>
                          <th className="text-end">XP</th>
                        </tr>
                      </thead>
                      <tbody>
                        {inspectedXpHistory.map((ev) => (
                          <tr key={ev.id}>
                            <td className="sx-mono small">{friendlyTime(ev.createdAt)}</td>
                            <td className="sx-mono small">{ev.action}</td>
                            <td className="small">{ev.label}</td>
                            <td
                              className={`text-end sx-mono tabular-nums fw-semibold ${
                                ev.points >= 0 ? 'text-success' : 'text-danger'
                              }`}
                            >
                              {ev.points >= 0 ? `+${ev.points}` : ev.points}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Users Moderation Directory */}
          <div className="sx-card">
            <div className="sx-card-header d-flex flex-wrap justify-content-between align-items-center gap-2">
              <span>Diretório &amp; Moderação de Pesquisadores</span>
              <span className="sx-mono small text-secondary tabular-nums">
                {filteredUsers.length} exibidos
              </span>
            </div>
            <div className="sx-card-body">
              <div className="row g-2 mb-3 align-items-center">
                <div className="col-12 col-md-5">
                  <input
                    type="search"
                    className="form-control"
                    placeholder="Buscar por nome, @usuário, e-mail ou especialidade..."
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                  />
                </div>
                <div className="col-12 col-md-7">
                  <div className="sx-segmented">
                    {(
                      [
                        { id: 'all', label: 'Todos' },
                        { id: 'active24h', label: 'Ativos 24h' },
                        { id: 'admins', label: 'Administradores' },
                        { id: 'suspended', label: 'Suspensos' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        className={`sx-seg-btn border-0 ${
                          userFilter === opt.id ? 'active' : 'bg-transparent'
                        }`}
                        onClick={() => setUserFilter(opt.id)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {filteredUsers.length === 0 ? (
                <p className="small text-secondary mb-0 py-3">
                  Nenhum pesquisador encontrado para o filtro selecionado.
                </p>
              ) : (
                <div className="table-responsive">
                  <table className="table table-sm align-middle mb-0">
                    <thead>
                      <tr>
                        <th>Pesquisador</th>
                        <th>Patente / XP</th>
                        <th>Status / Função</th>
                        <th>Atividade</th>
                        <th className="text-end">Ações de Moderação</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredUsers.map((u) => {
                        const isMainOwner = u.email.toLowerCase() === ADMIN_EMAIL.toLowerCase();
                        const isSelf = u.uid === profile.uid;
                        const online = isUserOnline(u.lastActivity);

                        return (
                          <tr key={u.uid}>
                            <td>
                              <div className="d-flex align-items-center gap-2">
                                <UserAvatar user={u} size={32} />
                                <div className="min-w-0">
                                  <div className="d-flex align-items-center gap-2">
                                    <Link to={`/u/${u.username}`} className="text-light fw-medium">
                                      {u.fullname}
                                    </Link>
                                  </div>
                                  <div className="sx-meta-line small">
                                    <span className="sx-mono">@{u.username}</span>
                                    {u.email && (
                                      <>
                                        <span>·</span>
                                        <span className="text-truncate">{u.email}</span>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td>
                              <RankBadge xp={u.xp} showXp compact />
                            </td>
                            <td className="small">
                              <div className="sx-meta-line">
                                <span
                                  style={{
                                    color: u.isSuspended
                                      ? '#f87171'
                                      : online
                                        ? '#4ade80'
                                        : '#94a3b8',
                                  }}
                                >
                                  {u.isSuspended ? 'Suspenso' : online ? 'Online' : 'Ativo'}
                                </span>
                                <span>·</span>
                                <span style={{ color: u.isAdmin ? '#fbbf24' : '#94a3b8' }}>
                                  {isMainOwner ? 'Admin Principal' : u.isAdmin ? 'Admin' : 'Membro'}
                                </span>
                              </div>
                              {u.isSuspended && u.moderationNote && (
                                <div className="small text-danger mt-1">{u.moderationNote}</div>
                              )}
                            </td>
                            <td className="small sx-mono text-secondary">
                              {friendlyTime(u.lastActivity)}
                            </td>
                            <td className="text-end">
                              <div className="d-inline-flex flex-wrap justify-content-end gap-1">
                                <button
                                  type="button"
                                  className="btn btn-sm btn-secondary"
                                  onClick={() => handleInspectUser(u)}
                                  title="Ver histórico de XP"
                                >
                                  XP Log
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-sm btn-secondary"
                                  onClick={() => {
                                    setXpTargetUid(u.uid);
                                    window.scrollTo({ top: 0, behavior: 'smooth' });
                                  }}
                                >
                                  Ajustar XP
                                </button>
                                {!isMainOwner && !isSelf && (
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-secondary"
                                    onClick={() =>
                                      openConfirmation({
                                        title: u.isAdmin
                                          ? `Revogar privilégio Admin de @${u.username}`
                                          : `Promover @${u.username} a Administrador`,
                                        description: u.isAdmin
                                          ? 'O usuário perderá acesso às ferramentas administrativas e de moderação.'
                                          : 'O usuário terá acesso total ao Painel Administrativo e ações de moderação.',
                                        confirmLabel: u.isAdmin ? 'Revogar Admin' : 'Confirmar Promoção',
                                        danger: u.isAdmin,
                                        onConfirm: async () => {
                                          await adminSetUserAdmin(u.uid, !u.isAdmin);
                                          await loadDash(true);
                                          setNotice(
                                            !u.isAdmin
                                              ? `@${u.username} promovido a administrador.`
                                              : `Privilégio administrativo removido de @${u.username}.`
                                          );
                                        },
                                      })
                                    }
                                  >
                                    {u.isAdmin ? 'Tirar Admin' : 'Dar Admin'}
                                  </button>
                                )}
                                {!isMainOwner && !isSelf && (
                                  <button
                                    type="button"
                                    className={`btn btn-sm ${
                                      u.isSuspended ? 'btn-primary' : 'btn-outline-danger'
                                    }`}
                                    onClick={() =>
                                      openConfirmation({
                                        title: u.isSuspended
                                          ? `Reativar conta de @${u.username}`
                                          : `Suspender conta de @${u.username}`,
                                        description: u.isSuspended
                                          ? 'A conta voltará a ter acesso completo ao feed, grupos e academia.'
                                          : 'O pesquisador ficará bloqueado de interagir na rede até ser reativado.',
                                        confirmLabel: u.isSuspended ? 'Reativar Conta' : 'Suspender Conta',
                                        danger: !u.isSuspended,
                                        requiresReason: !u.isSuspended,
                                        defaultReason: !u.isSuspended
                                          ? 'Violação das diretrizes técnicas da comunidade'
                                          : '',
                                        onConfirm: async (reason) => {
                                          await adminSetUserSuspended(u.uid, !u.isSuspended, reason);
                                          await loadDash(true);
                                          setNotice(
                                            !u.isSuspended
                                              ? `Conta @${u.username} suspensa pela moderação.`
                                              : `Conta @${u.username} reativada.`
                                          );
                                        },
                                      })
                                    }
                                  >
                                    {u.isSuspended ? 'Reativar' : 'Suspender'}
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: CONTENT MODERATION (POSTS & COMMENTS) */}
      {dashboard && activeTab === 'content' && (
        <div className="sx-card">
          <div className="sx-card-header d-flex flex-wrap justify-content-between align-items-center gap-2">
            <span>Moderação de Publicações &amp; Comentários</span>
            <div className="sx-segmented">
              <button
                type="button"
                className={`sx-seg-btn border-0 ${
                  contentSubTab === 'posts' ? 'active' : 'bg-transparent'
                }`}
                onClick={() => setContentSubTab('posts')}
              >
                Publicações ({dashboard.recentPosts.length})
              </button>
              <button
                type="button"
                className={`sx-seg-btn border-0 ${
                  contentSubTab === 'comments' ? 'active' : 'bg-transparent'
                }`}
                onClick={() => setContentSubTab('comments')}
              >
                Comentários ({dashboard.recentComments.length})
              </button>
            </div>
          </div>
          <div className="sx-card-body">
            <div className="row g-2 mb-4">
              <div className="col-12 col-md-8">
                <input
                  type="search"
                  className="form-control"
                  placeholder={
                    contentSubTab === 'posts'
                      ? 'Filtrar publicações por autor, texto, trecho de código ou categoria...'
                      : 'Filtrar comentários por autor ou conteúdo...'
                  }
                  value={contentSearch}
                  onChange={(e) => setContentSearch(e.target.value)}
                />
              </div>
              {contentSubTab === 'posts' && (
                <div className="col-12 col-md-4">
                  <select
                    className="form-select"
                    value={postCategoryFilter}
                    onChange={(e) => setPostCategoryFilter(e.target.value)}
                  >
                    <option value="Todas">Todas as categorias</option>
                    {VALID_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {contentSubTab === 'posts' ? (
              filteredPosts.length === 0 ? (
                <p className="small text-secondary mb-0 py-3">
                  Nenhuma publicação encontrada para este filtro.
                </p>
              ) : (
                <div className="d-flex flex-column gap-3">
                  {filteredPosts.map((item: EnrichedPost) => {
                    const isExpanded = Boolean(expandedPostIds[item.post.id]);
                    return (
                      <div
                        key={item.post.id}
                        className="pb-3 border-bottom"
                        style={{ borderColor: 'rgba(226,232,240,0.08)' }}
                      >
                        <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-2">
                          <div className="d-flex align-items-center gap-2 min-w-0">
                            <UserAvatar user={item.author} size={30} />
                            <div className="min-w-0">
                              <div className="d-flex flex-wrap align-items-center gap-2">
                                <Link to={`/u/${item.author.username}`} className="fw-semibold text-light">
                                  {item.author.fullname}
                                </Link>
                                <span className="sx-mono small text-secondary">
                                  @{item.author.username}
                                </span>
                              </div>
                              <div className="sx-meta-line small">
                                <span>{item.post.category}</span>
                                <span>·</span>
                                <span>
                                  {item.post.wallType === 'group' && item.targetGroup
                                    ? `Comunidade: ${item.targetGroup.title}`
                                    : 'Feed Público'}
                                </span>
                                <span>·</span>
                                <span>{friendlyTime(item.post.createdAt)}</span>
                                <span>·</span>
                                <span className="tabular-nums">
                                  {item.post.likesCount} reações · {item.post.commentsCount} coment.
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="d-flex flex-wrap gap-2">
                            <Link to={`/post/view/${item.post.id}`} className="btn btn-sm btn-secondary">
                              Abrir
                            </Link>
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-danger"
                              onClick={() =>
                                openConfirmation({
                                  title: `Remover publicação #${item.post.id}`,
                                  description: `Esta ação apagará permanentemente a publicação de @${item.author.username} e seus comentários.`,
                                  confirmLabel: 'Excluir Publicação',
                                  danger: true,
                                  requiresReason: true,
                                  defaultReason: 'Conteúdo incompatível com as diretrizes técnicas',
                                  onConfirm: async (reason) => {
                                    await adminDeletePost(
                                      item.post.id,
                                      `Post #${item.post.id} (@${item.author.username})`,
                                      reason
                                    );
                                    await loadDash(true);
                                    setNotice(`Publicação #${item.post.id} removida pela moderação.`);
                                  },
                                })
                              }
                            >
                              Remover
                            </button>
                          </div>
                        </div>

                        {item.post.text && (
                          <p className="small text-light mb-2" style={{ whiteSpace: 'pre-wrap' }}>
                            {isExpanded ? item.post.text : item.post.text.slice(0, 280)}
                            {item.post.text.length > 280 && !isExpanded ? '...' : ''}
                          </p>
                        )}

                        {(item.post.codeSnippet || item.post.imageUrl || item.post.text.length > 280) && (
                          <button
                            type="button"
                            className="btn btn-link btn-sm p-0 text-secondary"
                            onClick={() =>
                              setExpandedPostIds((prev) => ({
                                ...prev,
                                [item.post.id]: !prev[item.post.id],
                              }))
                            }
                          >
                            {isExpanded ? 'Ocultar anexos / código' : 'Inspecionar anexos / código'}
                          </button>
                        )}

                        {isExpanded && item.post.codeSnippet && (
                          <pre className="sx-code-block">{item.post.codeSnippet}</pre>
                        )}
                        {isExpanded && item.post.imageUrl && (
                          <div className="mt-2">
                            <img
                              src={item.post.imageUrl}
                              alt="Evidência anexada"
                              className="rounded-2"
                              style={{ maxHeight: 220, maxWidth: '100%', objectFit: 'contain' }}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )
            ) : filteredComments.length === 0 ? (
              <p className="small text-secondary mb-0 py-3">
                Nenhum comentário encontrado para este filtro.
              </p>
            ) : (
              <div className="table-responsive">
                <table className="table table-sm align-middle mb-0">
                  <thead>
                    <tr>
                      <th>Autor</th>
                      <th>Comentário</th>
                      <th>Publicação Alvo</th>
                      <th>Data</th>
                      <th className="text-end">Ação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredComments.map((c: AdminModerationComment) => (
                      <tr key={c.id}>
                        <td>
                          <div className="d-flex align-items-center gap-2">
                            <UserAvatar user={c.author} size={26} />
                            <div>
                              <div className="small fw-semibold text-light">{c.author.fullname}</div>
                              <div className="sx-mono small text-secondary">@{c.author.username}</div>
                            </div>
                          </div>
                        </td>
                        <td className="small" style={{ maxWidth: 360 }}>
                          {c.text}
                        </td>
                        <td className="small text-secondary" style={{ maxWidth: 240 }}>
                          <Link to={`/post/view/${c.postId}`} className="text-secondary">
                            #{c.postId} · {c.postPreview}
                          </Link>
                        </td>
                        <td className="sx-mono small text-secondary">{friendlyTime(c.createdAt)}</td>
                        <td className="text-end">
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-danger"
                            onClick={() =>
                              openConfirmation({
                                title: `Remover comentário #${c.id}`,
                                description: `Excluir comentário de @${c.author.username}: "${c.text.slice(0, 120)}"`,
                                confirmLabel: 'Excluir Comentário',
                                danger: true,
                                requiresReason: true,
                                defaultReason: 'Comentário inadequado removido pela moderação',
                                onConfirm: async (reason) => {
                                  await adminDeleteComment(
                                    c.postId,
                                    c.id,
                                    `Comentário #${c.id} (@${c.author.username})`,
                                    reason
                                  );
                                  await loadDash(true);
                                  setNotice(`Comentário #${c.id} removido com sucesso.`);
                                },
                              })
                            }
                          >
                            Excluir
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: COMMUNITIES & TRAINING ACADEMY MODERATION */}
      {dashboard && activeTab === 'spaces' && (
        <div className="d-flex flex-column gap-4">
          <div className="sx-card">
            <div className="sx-card-body py-3">
              <input
                type="search"
                className="form-control"
                placeholder="Buscar comunidades ou ambientes de treinamento por título, descrição ou categoria..."
                value={spaceSearch}
                onChange={(e) => setSpaceSearch(e.target.value)}
              />
            </div>
          </div>

          <div className="sx-card">
            <div className="sx-card-header d-flex justify-content-between align-items-center">
              <span>Comunidades ({filteredGroups.length})</span>
            </div>
            <div className="sx-card-body">
              {filteredGroups.length === 0 ? (
                <p className="small text-secondary mb-0">Nenhuma comunidade encontrada.</p>
              ) : (
                <div className="table-responsive">
                  <table className="table table-sm align-middle mb-0">
                    <thead>
                      <tr>
                        <th>Comunidade</th>
                        <th>Privacidade</th>
                        <th>Chat</th>
                        <th className="text-end">Membros</th>
                        <th className="text-end">Moderação</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredGroups.map((g: Group) => (
                        <tr key={g.id}>
                          <td>
                            <Link to={`/group/${g.id}`} className="fw-semibold text-light">
                              {g.title}
                            </Link>
                            {g.description && (
                              <div className="small text-secondary text-truncate" style={{ maxWidth: 320 }}>
                                {g.description}
                              </div>
                            )}
                          </td>
                          <td className="small">
                            <span style={{ color: g.privacy === 2 ? '#4ade80' : '#fbbf24' }}>
                              {g.privacy === 2 ? 'Pública' : 'Privada'}
                            </span>
                          </td>
                          <td className="small text-secondary">
                            {g.whoCanMessage === 'admins' ? 'Apenas Admins' : 'Todos'}
                          </td>
                          <td className="text-end sx-mono tabular-nums">{g.membersCount}</td>
                          <td className="text-end">
                            <div className="d-inline-flex flex-wrap justify-content-end gap-1">
                              <button
                                type="button"
                                className="btn btn-sm btn-secondary"
                                onClick={async () => {
                                  setError(null);
                                  try {
                                    await adminUpdateGroupModeration(g.id, {
                                      title: g.title,
                                      privacy: g.privacy === 2 ? 3 : 2,
                                      whoCanMessage: g.whoCanMessage,
                                    });
                                    await loadDash(true);
                                    setNotice(`Privacidade de "${g.title}" atualizada.`);
                                  } catch (err) {
                                    setError(formatReadableError(err));
                                  }
                                }}
                              >
                                {g.privacy === 2 ? 'Tornar Privada' : 'Tornar Pública'}
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm btn-secondary"
                                onClick={async () => {
                                  setError(null);
                                  try {
                                    await adminUpdateGroupModeration(g.id, {
                                      title: g.title,
                                      privacy: g.privacy,
                                      whoCanMessage: g.whoCanMessage === 'admins' ? 'all' : 'admins',
                                    });
                                    await loadDash(true);
                                    setNotice(`Permissão de chat de "${g.title}" atualizada.`);
                                  } catch (err) {
                                    setError(formatReadableError(err));
                                  }
                                }}
                              >
                                {g.whoCanMessage === 'admins' ? 'Liberar Chat' : 'Restringir Chat'}
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-danger"
                                onClick={() =>
                                  openConfirmation({
                                    title: `Excluir comunidade "${g.title}"`,
                                    description:
                                      'Todos os membros, mensagens, enquetes e publicações internas serão apagados permanentemente.',
                                    confirmLabel: 'Excluir Comunidade',
                                    danger: true,
                                    requiresReason: true,
                                    defaultReason: 'Comunidade encerrada pela administração',
                                    onConfirm: async (reason) => {
                                      await adminDeleteGroup(g.id, g.title, reason);
                                      await loadDash(true);
                                      setNotice(`Comunidade "${g.title}" excluída.`);
                                    },
                                  })
                                }
                              >
                                Excluir
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          <div className="sx-card">
            <div className="sx-card-header">
              <span>Ambientes de Ensino &amp; Academia ({filteredTraining.length})</span>
            </div>
            <div className="sx-card-body">
              {filteredTraining.length === 0 ? (
                <p className="small text-secondary mb-0">Nenhum ambiente de treinamento encontrado.</p>
              ) : (
                <div className="table-responsive">
                  <table className="table table-sm align-middle mb-0">
                    <thead>
                      <tr>
                        <th>Ambiente</th>
                        <th>Categoria / Nível</th>
                        <th>Status</th>
                        <th className="text-end">Aulas / Alunos</th>
                        <th className="text-end">Moderação</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredTraining.map((env: TrainingEnvironment) => (
                        <tr key={env.id}>
                          <td>
                            <Link to={`/training/${env.id}`} className="fw-semibold text-light">
                              {env.title}
                            </Link>
                          </td>
                          <td className="small text-secondary">
                            {env.category} · {env.difficulty}
                          </td>
                          <td className="small">
                            <span
                              style={{
                                color: env.visibility === 'published' ? '#4ade80' : '#fbbf24',
                              }}
                            >
                              {env.visibility === 'published' ? 'Publicado' : 'Rascunho'}
                            </span>
                          </td>
                          <td className="text-end sx-mono tabular-nums small">
                            {env.lessonsCount} aulas · {env.studentsCount} alunos
                          </td>
                          <td className="text-end">
                            <div className="d-inline-flex flex-wrap justify-content-end gap-1">
                              <button
                                type="button"
                                className="btn btn-sm btn-secondary"
                                onClick={async () => {
                                  const nextVis =
                                    env.visibility === 'published' ? 'draft' : 'published';
                                  setError(null);
                                  try {
                                    await adminSetTrainingVisibility(env.id, nextVis, env.title);
                                    await loadDash(true);
                                    setNotice(
                                      nextVis === 'published'
                                        ? `Treinamento "${env.title}" publicado.`
                                        : `Treinamento "${env.title}" movido para rascunho.`
                                    );
                                  } catch (err) {
                                    setError(formatReadableError(err));
                                  }
                                }}
                              >
                                {env.visibility === 'published' ? 'Ocultar (Rascunho)' : 'Publicar'}
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-danger"
                                onClick={() =>
                                  openConfirmation({
                                    title: `Excluir treinamento "${env.title}"`,
                                    description:
                                      'O ambiente, todas as aulas e o progresso dos alunos serão removidos permanentemente.',
                                    confirmLabel: 'Excluir Treinamento',
                                    danger: true,
                                    requiresReason: true,
                                    defaultReason: 'Treinamento removido pela moderação',
                                    onConfirm: async (reason) => {
                                      await adminDeleteTrainingEnvironment(
                                        env.id,
                                        env.title,
                                        reason
                                      );
                                      await loadDash(true);
                                      setNotice(`Treinamento "${env.title}" removido.`);
                                    },
                                  })
                                }
                              >
                                Excluir
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: AUDIT LOGS & PLATFORM SETTINGS */}
      {dashboard && activeTab === 'audit' && (
        <div className="d-flex flex-column gap-4">
          <div className="sx-card">
            <div className="sx-card-header">Configurações Gerais da Plataforma</div>
            <div className="sx-card-body">
              <form onSubmit={handleSaveSettings}>
                <div className="row g-3">
                  <div className="col-md-6">
                    <label className="form-label small text-secondary">Nome da Rede</label>
                    <input
                      type="text"
                      className="form-control"
                      maxLength={LIMITS.SITE_NAME_MAX}
                      value={siteName}
                      onChange={(e) => setSiteName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label small text-secondary">
                      E-mail do Administrador
                    </label>
                    <input
                      type="email"
                      className="form-control"
                      value={ownerEmail}
                      onChange={(e) => setOwnerEmail(e.target.value)}
                      required
                    />
                  </div>
                </div>
                <button type="submit" className="btn btn-primary btn-sm mt-3" disabled={savingSettings}>
                  {savingSettings ? 'Salvando...' : 'Salvar Configurações'}
                </button>
              </form>
            </div>
          </div>

          <div className="sx-card">
            <div className="sx-card-header d-flex flex-wrap justify-content-between align-items-center gap-2">
              <span>Histórico de Auditoria &amp; Moderação</span>
              <span className="sx-mono small text-secondary tabular-nums">
                {filteredLogs.length} registros
              </span>
            </div>
            <div className="sx-card-body">
              <div className="mb-3">
                <input
                  type="search"
                  className="form-control"
                  placeholder="Filtrar auditoria por moderador, ação, alvo ou motivo..."
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                />
              </div>
              {filteredLogs.length === 0 ? (
                <p className="small text-secondary mb-0 py-3">
                  {dashboard.schemaUpgradeRequired
                    ? 'A tabela moderation_logs ainda não foi criada no Supabase. Execute supabase/schema.sql para registrar ações administrativas.'
                    : 'Nenhuma ação de moderação registrada até o momento.'}
                </p>
              ) : (
                <div className="table-responsive">
                  <table className="table table-sm align-middle mb-0">
                    <thead>
                      <tr>
                        <th>Data</th>
                        <th>Moderador</th>
                        <th>Ação</th>
                        <th>Alvo</th>
                        <th>Motivo / Detalhes</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredLogs.map((log) => (
                        <tr key={log.id}>
                          <td className="sx-mono small text-secondary">
                            {friendlyTime(log.createdAt)}
                          </td>
                          <td className="small">
                            <span className="fw-medium text-light">{log.actor.fullname}</span>
                            <span className="sx-mono text-secondary ms-1">
                              @{log.actor.username}
                            </span>
                          </td>
                          <td className="small fw-semibold">
                            {ACTION_LABELS[log.action] || log.action}
                          </td>
                          <td className="small text-light">{log.targetLabel || log.targetId}</td>
                          <td className="small text-secondary">{log.reason || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
