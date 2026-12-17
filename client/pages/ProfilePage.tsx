import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { RankBadge, RankProgressCard, UserAvatar } from '../components/UserIdentity';
import { WallComposer } from '../components/WallComposer';
import { WallPostCard } from '../components/WallPostCard';
import { useAuth } from '../context/AuthContext';
import {
  acceptFriendRequest,
  fetchFriendRequests,
  fetchFriendsUids,
  fetchUserByUsername,
  fetchUserXpEvents,
  fetchUsersMap,
  listProfilePosts,
  removeConnection,
  sendFriendRequest,
  updateProfileImage,
  updateProfileInfo,
  uploadImageFile,
} from '../lib/solvexApi';
import { formatReadableError, friendlyTime, LIMITS } from '../lib/validation';
import type { EnrichedPost, Gender, UserProfile, XpEvent } from '../types/solvex';

export const ProfilePage: React.FC = () => {
  const { username = '', subpage = 'timeline' } = useParams();
  const { profile: viewer, privateInfo, refreshProfile, refreshSidebarData } = useAuth();

  const [profileUser, setProfileUser] = useState<UserProfile | null>(null);
  const [posts, setPosts] = useState<EnrichedPost[]>([]);
  const [profileFriends, setProfileFriends] = useState<UserProfile[]>([]);
  const [xpEvents, setXpEvents] = useState<XpEvent[]>([]);
  const [isFriend, setIsFriend] = useState(false);
  const [requestSent, setRequestSent] = useState(false);
  const [requestReceived, setRequestReceived] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState(false);

  // Edit state
  const [editFirst, setEditFirst] = useState('');
  const [editLast, setEditLast] = useState('');
  const [editSpecialty, setEditSpecialty] = useState('');
  const [editGender, setEditGender] = useState<Gender>('other');
  const [editBirthdate, setEditBirthdate] = useState('');
  const [editBio, setEditBio] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [busyConnection, setBusyConnection] = useState(false);

  const loadProfile = useCallback(async () => {
    if (!viewer) return;
    setLoading(true);
    setError(null);
    try {
      const target = await fetchUserByUsername(username);
      if (!target) {
        setProfileUser(null);
        setLoading(false);
        return;
      }
      setProfileUser(target);

      const [viewerFriendUids, targetFriendUids, reqData] = await Promise.all([
        fetchFriendsUids(viewer.uid),
        fetchFriendsUids(target.uid),
        fetchFriendRequests(),
      ]);

      const friendFlag = viewerFriendUids.includes(target.uid);
      setIsFriend(friendFlag);
      setRequestSent(reqData.outgoing.some((r) => r.toUid === target.uid));
      setRequestReceived(reqData.incoming.some((r) => r.fromUid === target.uid));

      const [enriched, friendsMap, xpHistory] = await Promise.all([
        listProfilePosts(target.uid),
        fetchUsersMap(targetFriendUids),
        target.uid === viewer.uid ? fetchUserXpEvents(target.uid) : Promise.resolve([]),
      ]);

      setPosts(enriched);
      setProfileFriends(Array.from(friendsMap.values()));
      setXpEvents(xpHistory);

      if (target.uid === viewer.uid) {
        setEditFirst(target.firstName);
        setEditLast(target.lastName);
        setEditSpecialty(target.specialty);
        setEditGender(target.gender);
        setEditBio(target.bio);
      }
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setLoading(false);
    }
  }, [username, viewer]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    if (viewer && profileUser?.uid === viewer.uid) {
      setEditBirthdate(privateInfo?.birthdate || '');
    }
  }, [viewer, profileUser?.uid, privateInfo?.birthdate]);

  if (!viewer) return null;

  if (loading) {
    return (
      <div className="container-xl py-5 text-center text-secondary">Carregando perfil...</div>
    );
  }

  if (!profileUser) {
    return (
      <div className="container-xl py-5">
        <div className="sx-card mx-auto text-center" style={{ maxWidth: 520 }}>
          <div className="sx-card-body py-5">
            <h1 className="h2 text-danger mb-2">404</h1>
            <h2 className="h5 mb-2">Perfil não encontrado</h2>
            <p className="text-secondary small mb-4">
              O perfil solicitado não foi localizado na rede.
            </p>
            <Link to="/home" className="btn btn-primary btn-sm">
              Voltar ao Feed Técnico
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const isOwn = viewer.uid === profileUser.uid;
  const photos = posts.filter((item) => Boolean(item.post.imageUrl));

  const handleUploadImage = async (field: 'avatarUrl' | 'coverUrl', file?: File) => {
    if (!file || !isOwn) return;
    setError(null);
    try {
      const url = await uploadImageFile(file);
      await updateProfileImage(field, url);
      await Promise.all([refreshProfile(), loadProfile()]);
    } catch (err) {
      setError(formatReadableError(err));
    }
  };

  const runConnectionAction = async (fn: () => Promise<void>, refreshSidebar = true) => {
    if (busyConnection) return;
    setBusyConnection(true);
    setError(null);
    try {
      await fn();
      await (refreshSidebar
        ? Promise.all([loadProfile(), refreshSidebarData()])
        : loadProfile());
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setBusyConnection(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwn) return;
    setSavingEdit(true);
    setError(null);
    setSavedBanner(false);
    try {
      await updateProfileInfo({
        firstName: editFirst,
        lastName: editLast,
        specialty: editSpecialty,
        gender: editGender,
        bio: editBio,
        birthdate: editBirthdate,
      });
      await Promise.all([refreshProfile(), loadProfile()]);
      setSavedBanner(true);
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <div className="container-xl py-4">
      {error && <div className="alert alert-danger py-2 small mb-3">{error}</div>}

      <div className="sx-card overflow-hidden mb-4">
        <div className="sx-cover-box">
          <img
            src={profileUser.coverUrl}
            decoding="async"
            className="w-100 h-100 object-fit-cover"
            alt="Capa do perfil"
          />
          <div className="sx-cover-scrim" />
          {isOwn && (
            <div className="position-absolute top-0 end-0 m-2 m-sm-3">
              <label className="btn btn-secondary btn-sm mb-0" style={{ cursor: 'pointer' }}>
                <i className="fa fa-camera me-1" />
                Alterar Capa
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="d-none"
                  onChange={(e) => handleUploadImage('coverUrl', e.target.files?.[0])}
                />
              </label>
            </div>
          )}
        </div>

        <div className="p-3 p-sm-4">
          <div className="sx-profile-hero-row d-flex flex-column flex-md-row align-items-md-end justify-content-between gap-3">
            <div className="d-flex flex-column flex-sm-row align-items-sm-end gap-3 min-w-0">
              <div className="position-relative flex-shrink-0 align-self-start align-self-sm-end">
                <UserAvatar user={profileUser} size={112} className="sx-avatar-lg" />
                {isOwn && (
                  <label
                    className="btn btn-primary btn-sm rounded-circle p-0 d-flex align-items-center justify-content-center position-absolute bottom-0 end-0 m-1"
                    style={{ width: 30, height: 30, cursor: 'pointer', zIndex: 4 }}
                    title="Alterar foto"
                  >
                    <i className="fa fa-camera" style={{ fontSize: 12 }} />
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      className="d-none"
                      onChange={(e) => handleUploadImage('avatarUrl', e.target.files?.[0])}
                    />
                  </label>
                )}
              </div>

              <div className="pb-1 min-w-0">
                <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                  <h1 className="h4 h3-sm mb-0">{profileUser.fullname}</h1>
                  <UserAvatar
                    user={{ ...profileUser, avatarUrl: profileUser.avatarUrl }}
                    size={0}
                    showOnlineText
                  />
                </div>
                <div className="mb-1">
                  <RankBadge xp={profileUser.xp} showXp />
                </div>
                <div className="sx-meta-line">
                  <span>@{profileUser.username}</span>
                  <span aria-hidden="true">·</span>
                  <span>{profileUser.specialty}</span>
                </div>
              </div>
            </div>

            <div className="d-flex flex-wrap gap-2">
              {!isOwn ? (
                <>
                  {isFriend ? (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={busyConnection}
                      onClick={() => runConnectionAction(() => removeConnection(profileUser.uid))}
                    >
                      <i className="fa fa-user-xmark me-1" />
                      Desconectar
                    </button>
                  ) : requestSent ? (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={busyConnection}
                      onClick={() => runConnectionAction(() => removeConnection(profileUser.uid))}
                    >
                      <i className="fa fa-clock me-1" />
                      Cancelar Solicitação
                    </button>
                  ) : requestReceived ? (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={busyConnection}
                      onClick={() => runConnectionAction(() => acceptFriendRequest(profileUser.uid))}
                    >
                      <i className="fa fa-check me-1" />
                      Aceitar Conexão
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={busyConnection}
                      onClick={() => runConnectionAction(() => sendFriendRequest(profileUser.uid), false)}
                    >
                      <i className="fa fa-user-plus me-1" />
                      Conectar
                    </button>
                  )}
                  <Link
                    to={`/messages/message/${profileUser.username}`}
                    className="btn btn-primary btn-sm"
                  >
                    <i className="fa fa-envelope me-1" />
                    Mensagem
                  </Link>
                </>
              ) : (
                <>
                  <Link
                    to={`/u/${profileUser.username}/edit`}
                    className="btn btn-secondary btn-sm"
                  >
                    <i className="fa fa-pen me-1" />
                    Editar Perfil
                  </Link>
                  <Link to="/messages/all" className="btn btn-primary btn-sm">
                    <i className="fa fa-envelope me-1" />
                    Mensagens
                  </Link>
                </>
              )}
            </div>
          </div>

          <div className="sx-segmented mt-4">
            <Link
              to={`/u/${profileUser.username}`}
              className={`sx-seg-btn ${subpage === 'timeline' ? 'active' : ''}`}
            >
              Linha do Tempo
            </Link>
            <Link
              to={`/u/${profileUser.username}/about`}
              className={`sx-seg-btn ${subpage === 'about' ? 'active' : ''}`}
            >
              Sobre
            </Link>
            <Link
              to={`/u/${profileUser.username}/friends`}
              className={`sx-seg-btn ${subpage === 'friends' ? 'active' : ''}`}
            >
              Conexões ({profileFriends.length})
            </Link>
            <Link
              to={`/u/${profileUser.username}/photos`}
              className={`sx-seg-btn ${subpage === 'photos' ? 'active' : ''}`}
            >
              Evidências ({photos.length})
            </Link>
          </div>
        </div>
      </div>

      {subpage === 'edit' && isOwn ? (
        <div className="sx-card">
          <div className="sx-card-header">Editar Perfil</div>
          <div className="sx-card-body">
            {savedBanner && (
              <div className="alert alert-success py-2 small mb-3">
                Configurações do perfil atualizadas.
              </div>
            )}
            <form onSubmit={handleSaveProfile}>
              <div className="row g-3">
                <div className="col-md-6">
                  <label className="form-label small text-secondary">Nome</label>
                  <input
                    type="text"
                    className="form-control"
                    maxLength={LIMITS.FIRST_NAME_MAX}
                    value={editFirst}
                    onChange={(e) => setEditFirst(e.target.value)}
                    required
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label small text-secondary">Sobrenome</label>
                  <input
                    type="text"
                    className="form-control"
                    maxLength={LIMITS.LAST_NAME_MAX}
                    value={editLast}
                    onChange={(e) => setEditLast(e.target.value)}
                    required
                  />
                </div>
                <div className="col-12 col-md-6">
                  <label className="form-label small text-secondary">Especialidade / Atuação</label>
                  <input
                    type="text"
                    className="form-control"
                    maxLength={LIMITS.SPECIALTY_MAX}
                    value={editSpecialty}
                    onChange={(e) => setEditSpecialty(e.target.value)}
                  />
                </div>
                <div className="col-6 col-md-3">
                  <label className="form-label small text-secondary">Gênero</label>
                  <select
                    className="form-select"
                    value={editGender}
                    onChange={(e) => setEditGender(e.target.value as Gender)}
                  >
                    <option value="male">Masculino</option>
                    <option value="female">Feminino</option>
                    <option value="other">Outro</option>
                  </select>
                </div>
                <div className="col-6 col-md-3">
                  <label className="form-label small text-secondary">Nascimento</label>
                  <input
                    type="date"
                    className="form-control"
                    value={editBirthdate}
                    onChange={(e) => setEditBirthdate(e.target.value)}
                  />
                </div>
                <div className="col-12">
                  <label className="form-label small text-secondary">Biografia Técnica</label>
                  <textarea
                    className="form-control"
                    rows={3}
                    maxLength={LIMITS.BIO_MAX}
                    value={editBio}
                    onChange={(e) => setEditBio(e.target.value)}
                  />
                </div>
              </div>
              <button type="submit" className="btn btn-primary mt-3" disabled={savingEdit}>
                {savingEdit ? 'Salvando...' : 'Salvar Alterações'}
              </button>
            </form>
          </div>
        </div>
      ) : subpage === 'about' ? (
        <div className="row g-4">
          <div className="col-lg-7">
            <div className="sx-card mb-4">
              <div className="sx-card-header">Sobre {profileUser.fullname}</div>
              <div className="sx-card-body">
                <p className="mb-2">
                  <strong>Especialidade:</strong> {profileUser.specialty}
                </p>
                <p className="mb-2">
                  <strong>Biografia:</strong> {profileUser.bio || 'Nenhuma biografia informada.'}
                </p>
                <p className="mb-0">
                  <strong>Usuário:</strong> @{profileUser.username}
                </p>
              </div>
            </div>

            {isOwn && (
              <div className="sx-card">
                <div className="sx-card-header">Histórico de Condecorações & XP</div>
                <div className="sx-card-body py-2">
                  {xpEvents.length === 0 ? (
                    <p className="small text-secondary mb-0 py-2">
                      Publique análises técnicas, crie ambientes de ensino ou conclua aulas para acumular XP.
                    </p>
                  ) : (
                    xpEvents.map((ev) => (
                      <div
                        key={ev.id}
                        className="d-flex align-items-center justify-content-between py-2 border-bottom small"
                        style={{ borderColor: 'rgba(226,232,240,0.06)' }}
                      >
                        <div>
                          <div className="text-light">{ev.label}</div>
                          <div style={{ fontSize: 11, color: '#94a3b8' }}>
                            {friendlyTime(ev.createdAt)}
                          </div>
                        </div>
                        <span className="fw-semibold tabular-nums text-danger">+{ev.points} XP</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
          <div className="col-lg-5">
            <RankProgressCard xp={profileUser.xp} />
          </div>
        </div>
      ) : subpage === 'friends' ? (
        <div className="sx-card">
          <div className="sx-card-header">Conexões ({profileFriends.length})</div>
          <div className="sx-card-body">
            {profileFriends.length === 0 ? (
              <p className="text-secondary mb-0">Nenhuma conexão registrada ainda.</p>
            ) : (
              <div className="row g-3">
                {profileFriends.map((fr) => (
                  <div key={fr.uid} className="col-12 col-sm-6 col-lg-4">
                    <div
                      className="p-3 rounded-3 d-flex align-items-center gap-3 min-w-0"
                      style={{ border: '1px solid rgba(226,232,240,0.08)' }}
                    >
                      <UserAvatar user={fr} size={48} />
                      <div className="overflow-hidden min-w-0">
                        <Link
                          to={`/u/${fr.username}`}
                          className="fw-semibold d-block text-truncate text-light"
                        >
                          {fr.fullname}
                        </Link>
                        <RankBadge xp={fr.xp} compact />
                        <div className="small text-truncate mt-1" style={{ color: '#94a3b8' }}>
                          {fr.specialty}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : subpage === 'photos' ? (
        <div className="sx-card">
          <div className="sx-card-header">Evidências e Imagens ({photos.length})</div>
          <div className="sx-card-body">
            {photos.length === 0 ? (
              <p className="text-secondary mb-0">Nenhuma imagem compartilhada ainda.</p>
            ) : (
              <div className="row g-3">
                {photos.map((ph) => (
                  <div key={ph.post.id} className="col-6 col-md-4">
                    <Link to={`/post/view/${ph.post.id}`} className="d-block">
                      <img
                        src={ph.post.imageUrl}
                        loading="lazy"
                        decoding="async"
                        className="img-fluid w-100 rounded border object-fit-cover"
                        style={{ aspectRatio: '4/3' }}
                        alt="Evidência"
                      />
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="row g-4">
          <div className="col-lg-8">
            {isOwn && (
              <WallComposer
                wallType="user"
                wallOwnerUid={profileUser.uid}
                friends={profileFriends}
                onPostCreated={loadProfile}
              />
            )}
            {posts.length === 0 ? (
              <div className="sx-card">
                <div className="sx-card-body text-center py-4 text-secondary">
                  Nenhuma publicação nesta linha do tempo.
                </div>
              </div>
            ) : (
              posts.map((item) => (
                <WallPostCard key={item.post.id} item={item} onRefresh={loadProfile} />
              ))
            )}
          </div>

          <div className="col-lg-4">
            <div className="mb-3">
              <RankProgressCard xp={profileUser.xp} />
            </div>

            <div className="sx-card mb-3">
              <div className="sx-card-header">Sobre</div>
              <div className="sx-card-body">
                <p className="small mb-2" style={{ color: '#cbd5e1' }}>
                  {profileUser.bio || 'Sem biografia cadastrada.'}
                </p>
                <div className="small" style={{ color: '#94a3b8' }}>
                  @{profileUser.username} · {profileUser.specialty}
                </div>
              </div>
            </div>

            <div className="sx-card">
              <div className="sx-card-header">Conexões ({profileFriends.length})</div>
              <div className="sx-card-body">
                {profileFriends.length === 0 ? (
                  <p className="small mb-0" style={{ color: '#94a3b8' }}>
                    Sem conexões ainda.
                  </p>
                ) : (
                  <div className="row g-2">
                    {profileFriends.slice(0, 6).map((fr) => (
                      <div key={fr.uid} className="col-4 text-center">
                        <Link to={`/u/${fr.username}`} className="d-block">
                          <img
                            src={fr.avatarUrl}
                            loading="lazy"
                            decoding="async"
                            className="img-fluid rounded object-fit-cover mb-1"
                            style={{ aspectRatio: '1/1' }}
                            alt={fr.fullname}
                            referrerPolicy="no-referrer"
                          />
                          <div className="small text-truncate text-light" style={{ fontSize: 12 }}>
                            {fr.firstName}
                          </div>
                        </Link>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
