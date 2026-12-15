import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { RankBadge, UserAvatar } from '../components/UserIdentity';
import { useFirebase } from '../context/FirebaseContext';
import {
  adminGrantXp,
  fetchAdminDashboardStats,
  fetchSiteAdminEmail,
  saveAdminSettings,
} from '../lib/solvexApi';
import { ADMIN_EMAIL, formatReadableError, LIMITS } from '../lib/validation';
import type { UserProfile } from '../types/solvex';

export const AdministratorPage: React.FC = () => {
  const { profile, isAdmin, siteSettings, refreshProfile } = useFirebase();
  const [siteName, setSiteName] = useState(siteSettings.siteName);
  const [ownerEmail, setOwnerEmail] = useState(ADMIN_EMAIL);
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [stats, setStats] = useState({
    usersCount: 0,
    postsCount: 0,
    groupsCount: 0,
    trainingCount: 0,
  });
  const [grantUid, setGrantUid] = useState('');
  const [grantPoints, setGrantPoints] = useState(100);
  const [grantReason, setGrantReason] = useState('Condecoração oficial por mérito técnico');
  const [granting, setGranting] = useState(false);
  const [grantNotice, setGrantNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDash = useCallback(async () => {
    if (!profile || !isAdmin) return;
    setLoading(true);
    try {
      const [dash, adminMail] = await Promise.all([
        fetchAdminDashboardStats(),
        fetchSiteAdminEmail(),
      ]);
      setStats({
        usersCount: dash.usersCount,
        postsCount: dash.postsCount,
        groupsCount: dash.groupsCount,
        trainingCount: dash.trainingCount,
      });
      setUsersList(dash.usersList);
      if (dash.usersList.length > 0) {
        setGrantUid((prev) => prev || dash.usersList[0].uid);
      }
      setOwnerEmail(adminMail);
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setLoading(false);
    }
  }, [profile, isAdmin]);

  useEffect(() => {
    loadDash();
  }, [loadDash]);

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

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      await saveAdminSettings(siteName, ownerEmail);
      await refreshProfile();
      setSaved(true);
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleGrantXp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grantUid || granting) return;
    setGranting(true);
    setGrantNotice(null);
    setError(null);
    try {
      await adminGrantXp(grantUid, grantPoints, grantReason);
      await Promise.all([loadDash(), refreshProfile()]);
      setGrantNotice(`+${grantPoints} XP concedidos com sucesso.`);
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setGranting(false);
    }
  };

  return (
    <div className="container-xl py-4">
      <div className="sx-card">
        <div className="sx-card-header">Painel Administrativo · {siteSettings.siteName}</div>
        <div className="sx-card-body">
          {error && <div className="alert alert-danger py-2 small mb-4">{error}</div>}
          {saved && (
            <div className="alert alert-success py-2 small mb-4">
              Configurações da plataforma atualizadas no Firestore com sucesso.
            </div>
          )}
          {grantNotice && (
            <div className="alert alert-success py-2 small mb-4">{grantNotice}</div>
          )}

          <div className="row g-3 mb-4">
            <div className="col-6 col-md-3">
              <div
                className="p-3 rounded-3"
                style={{ background: '#0d1118', border: '1px solid rgba(226,232,240,0.08)' }}
              >
                <div className="small" style={{ color: '#94a3b8' }}>
                  Membros Registrados
                </div>
                <div className="fs-3 fw-bold tabular-nums">{stats.usersCount}</div>
              </div>
            </div>
            <div className="col-6 col-md-3">
              <div
                className="p-3 rounded-3"
                style={{ background: '#0d1118', border: '1px solid rgba(226,232,240,0.08)' }}
              >
                <div className="small" style={{ color: '#94a3b8' }}>
                  Publicações Públicas
                </div>
                <div className="fs-3 fw-bold tabular-nums">{stats.postsCount}</div>
              </div>
            </div>
            <div className="col-6 col-md-3">
              <div
                className="p-3 rounded-3"
                style={{ background: '#0d1118', border: '1px solid rgba(226,232,240,0.08)' }}
              >
                <div className="small" style={{ color: '#94a3b8' }}>
                  Comunidades Privadas
                </div>
                <div className="fs-3 fw-bold tabular-nums">{stats.groupsCount}</div>
              </div>
            </div>
            <div className="col-6 col-md-3">
              <div
                className="p-3 rounded-3"
                style={{ background: '#0d1118', border: '1px solid rgba(226,232,240,0.08)' }}
              >
                <div className="small" style={{ color: '#94a3b8' }}>
                  Ambientes de Ensino
                </div>
                <div className="fs-3 fw-bold tabular-nums">{stats.trainingCount}</div>
              </div>
            </div>
          </div>

          <h5 className="mb-3">Configurações da Plataforma</h5>
          <form onSubmit={handleSave} className="mb-4 pb-4 border-bottom" style={{ borderColor: 'rgba(226,232,240,0.08)' }}>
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
                <label className="form-label small text-secondary">E-mail do Administrador</label>
                <input
                  type="email"
                  className="form-control"
                  value={ownerEmail}
                  onChange={(e) => setOwnerEmail(e.target.value)}
                  required
                />
              </div>
            </div>
            <button type="submit" className="btn btn-primary btn-sm mt-3" disabled={saving}>
              {saving ? 'Salvando...' : 'Salvar Configurações'}
            </button>
          </form>

          <h5 className="mb-3">Condecorar Pesquisador (XP & Estrelas)</h5>
          <form onSubmit={handleGrantXp} className="mb-4 pb-4 border-bottom" style={{ borderColor: 'rgba(226,232,240,0.08)' }}>
            <div className="row g-3 align-items-end">
              <div className="col-md-4">
                <label className="form-label small text-secondary">Pesquisador</label>
                <select
                  className="form-select"
                  value={grantUid}
                  onChange={(e) => setGrantUid(e.target.value)}
                >
                  {usersList.map((u) => (
                    <option key={u.uid} value={u.uid}>
                      {u.fullname} (@{u.username}) · {u.xp} XP
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-md-2">
                <label className="form-label small text-secondary">XP (10–150)</label>
                <input
                  type="number"
                  min={10}
                  max={150}
                  className="form-control"
                  value={grantPoints}
                  onChange={(e) => setGrantPoints(Number(e.target.value))}
                  required
                />
              </div>
              <div className="col-md-4">
                <label className="form-label small text-secondary">Motivo da Condecoração</label>
                <input
                  type="text"
                  className="form-control"
                  maxLength={140}
                  value={grantReason}
                  onChange={(e) => setGrantReason(e.target.value)}
                  required
                />
              </div>
              <div className="col-md-2">
                <button type="submit" className="btn btn-primary w-100" disabled={granting}>
                  {granting ? '...' : 'Conceder XP'}
                </button>
              </div>
            </div>
          </form>

          <h5 className="mb-3">Membros Registrados</h5>
          {loading ? (
            <p className="text-secondary small">Carregando membros...</p>
          ) : (
            <div className="table-responsive">
              <table className="table table-sm align-middle">
                <thead>
                  <tr>
                    <th>Pesquisador</th>
                    <th>Usuário</th>
                    <th>Patente</th>
                    <th>Especialidade</th>
                  </tr>
                </thead>
                <tbody>
                  {usersList.map((u) => (
                    <tr key={u.uid}>
                      <td>
                        <div className="d-flex align-items-center gap-2">
                          <UserAvatar user={u} size={28} />
                          <Link to={`/u/${u.username}`} className="text-light">
                            {u.fullname}
                          </Link>
                        </div>
                      </td>
                      <td className="sx-mono small">@{u.username}</td>
                      <td>
                        <RankBadge xp={u.xp} showXp compact />
                      </td>
                      <td className="small">{u.specialty}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
