import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { RankBadge, UserAvatar } from '../components/UserIdentity';
import { WallComposer } from '../components/WallComposer';
import { WallPostCard } from '../components/WallPostCard';
import { useFirebase } from '../context/FirebaseContext';
import {
  enrichWallPosts,
  fetchGroupById,
  fetchGroupMembers,
  fetchGroupPendingInviteUids,
  fetchUsersMap,
  inviteUserToGroup,
  leaveGroup,
  listGroupPosts,
  listPublicUsers,
  removeGroupMember,
} from '../lib/solvexApi';
import { formatReadableError } from '../lib/validation';
import type { EnrichedPost, Group, UserProfile } from '../types/solvex';

export const GroupProfilePage: React.FC = () => {
  const { id = '' } = useParams();
  const { profile, refreshSidebarData } = useFirebase();

  const [group, setGroup] = useState<Group | null>(null);
  const [owner, setOwner] = useState<UserProfile | null>(null);
  const [members, setMembers] = useState<UserProfile[]>([]);
  const [pendingInviteUids, setPendingInviteUids] = useState<string[]>([]);
  const [candidateUsers, setCandidateUsers] = useState<UserProfile[]>([]);
  const [inviteSearch, setInviteSearch] = useState('');
  const [invitingUid, setInvitingUid] = useState<string | null>(null);
  const [posts, setPosts] = useState<EnrichedPost[]>([]);
  const [isMember, setIsMember] = useState(false);
  const [restricted, setRestricted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [inviteNotice, setInviteNotice] = useState<string | null>(null);

  const loadGroup = useCallback(async () => {
    if (!profile || !id) return;
    setLoading(true);
    setError(null);
    setRestricted(false);
    try {
      const grp = await fetchGroupById(id);
      if (!grp) {
        setGroup(null);
        setLoading(false);
        return;
      }
      setGroup(grp);

      const isOwner = grp.ownerUid === profile.uid;
      const [memberRows, rawPosts, pendingUids, allUsers] = await Promise.all([
        fetchGroupMembers(grp.id),
        listGroupPosts(grp.id),
        isOwner ? fetchGroupPendingInviteUids(grp.id) : Promise.resolve([]),
        isOwner ? listPublicUsers(60) : Promise.resolve([]),
      ]);

      const memberUids = memberRows.map((m) => m.uid);
      const [usersMap, enriched] = await Promise.all([
        fetchUsersMap([...memberUids, grp.ownerUid]),
        enrichWallPosts(rawPosts, profile.uid),
      ]);

      setOwner(usersMap.get(grp.ownerUid) || null);
      setMembers(
        memberUids.map((uid) => usersMap.get(uid)).filter((u): u is UserProfile => Boolean(u))
      );
      setPendingInviteUids(pendingUids);
      setCandidateUsers(allUsers);
      setIsMember(memberUids.includes(profile.uid));
      setPosts(enriched);
    } catch (err) {
      const msg = formatReadableError(err);
      if (msg.includes('permissão') || msg.includes('restrito')) {
        setRestricted(true);
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  }, [id, profile]);

  useEffect(() => {
    loadGroup();
  }, [loadGroup]);

  const invitableUsers = useMemo(() => {
    if (!profile) return [];
    const memberSet = new Set(members.map((m) => m.uid));
    const pendingSet = new Set(pendingInviteUids);
    const term = inviteSearch.trim().toLowerCase();
    return candidateUsers
      .filter((u) => u.uid !== profile.uid && !memberSet.has(u.uid) && !pendingSet.has(u.uid))
      .filter(
        (u) =>
          !term ||
          u.fullname.toLowerCase().includes(term) ||
          u.username.toLowerCase().includes(term) ||
          u.specialty.toLowerCase().includes(term)
      )
      .slice(0, 8);
  }, [candidateUsers, members, pendingInviteUids, inviteSearch, profile]);

  if (!profile) return null;

  if (loading) {
    return (
      <div className="container-xl py-5 text-center text-secondary">
        Carregando comunidade privada...
      </div>
    );
  }

  if (restricted || !group) {
    return (
      <div className="container-xl py-5">
        <div className="sx-card mx-auto text-center" style={{ maxWidth: 520 }}>
          <div className="sx-card-body py-5">
            <h1 className="h2 text-danger mb-2">
              <i className="fa fa-lock" />
            </h1>
            <h2 className="h5 mb-2">Comunidade Privada ou Inexistente</h2>
            <p className="text-secondary small mb-4">
              Esta comunidade é oculta e visível apenas para seus integrantes convidados.
            </p>
            <Link to="/groups/all" className="btn btn-primary btn-sm">
              Ir para Minhas Comunidades
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const isOwner = group.ownerUid === profile.uid;

  return (
    <div className="container-xl py-4">
      {error && <div className="alert alert-danger py-2 small mb-3">{error}</div>}
      {inviteNotice && <div className="alert alert-success py-2 small mb-3">{inviteNotice}</div>}

      <div className="sx-card overflow-hidden mb-4">
        <div className="sx-cover-box sx-cover-box-group">
          <img src={group.coverUrl} className="w-100 h-100 object-fit-cover" alt={group.title} />
          <div className="sx-cover-scrim" />
        </div>
        <div className="p-3 p-sm-4 d-flex flex-wrap align-items-center justify-content-between gap-3">
          <div className="min-w-0">
            <h1 className="h4 h3-sm mb-1">
              <i className="fa fa-lock me-2 text-danger" style={{ fontSize: 18 }} />
              {group.title}
            </h1>
            <div className="sx-meta-line">
              <span>Comunidade Privada (Apenas Convidados)</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {group.membersCount} membro{group.membersCount === 1 ? '' : 's'}
              </span>
            </div>
          </div>
          <div>
            {isOwner ? (
              <span className="small fw-semibold text-danger">Organizador da Comunidade</span>
            ) : isMember ? (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={async () => {
                  await leaveGroup(group.id, profile.uid);
                  await refreshSidebarData();
                  setRestricted(true);
                }}
              >
                Sair da Comunidade
              </button>
            ) : (
              <span className="small text-secondary">Acesso por convite</span>
            )}
          </div>
        </div>
      </div>

      <div className="row g-4">
        <div className="col-lg-8">
          {isMember && (
            <WallComposer
              wallType="group"
              wallOwnerUid={group.id}
              friends={members.filter((m) => m.uid !== profile.uid)}
              fixedPrivacy={3}
              onPostCreated={loadGroup}
            />
          )}

          {posts.length === 0 ? (
            <div className="sx-card">
              <div className="sx-card-body text-center py-4 text-secondary">
                Nenhuma publicação nesta comunidade privada ainda.
              </div>
            </div>
          ) : (
            posts.map((item) => (
              <WallPostCard key={item.post.id} item={item} onRefresh={loadGroup} />
            ))
          )}
        </div>

        <div className="col-lg-4">
          <div className="sx-card mb-3">
            <div className="sx-card-header">Sobre a Comunidade</div>
            <div className="sx-card-body">
              <p className="small mb-2" style={{ color: '#cbd5e1' }}>
                {group.description || 'Nenhuma descrição informada.'}
              </p>
              {owner && (
                <div className="small" style={{ color: '#94a3b8' }}>
                  Criada por{' '}
                  <Link to={`/u/${owner.username}`} className="text-light">
                    {owner.fullname}
                  </Link>
                </div>
              )}
            </div>
          </div>

          {isOwner && (
            <div className="sx-card mb-3">
              <div className="sx-card-header d-flex justify-content-between align-items-center">
                <span>Convidar Pesquisador</span>
                {pendingInviteUids.length > 0 && (
                  <span className="small tabular-nums text-secondary">
                    {pendingInviteUids.length} pendente{pendingInviteUids.length > 1 ? 's' : ''}
                  </span>
                )}
              </div>
              <div className="sx-card-body">
                <input
                  type="text"
                  className="form-control form-control-sm mb-2"
                  placeholder="Buscar por nome ou @usuário..."
                  value={inviteSearch}
                  onChange={(e) => setInviteSearch(e.target.value)}
                />
                {invitableUsers.length === 0 ? (
                  <p className="small text-secondary mb-0">
                    Nenhum pesquisador disponível para convite com esse filtro.
                  </p>
                ) : (
                  invitableUsers.map((cand) => (
                    <div
                      key={cand.uid}
                      className="d-flex align-items-center justify-content-between gap-2 py-2 border-bottom"
                      style={{ borderColor: 'rgba(226,232,240,0.06)' }}
                    >
                      <div className="d-flex align-items-center gap-2 overflow-hidden">
                        <UserAvatar user={cand} size={30} />
                        <div className="overflow-hidden">
                          <div className="small fw-semibold text-truncate text-light">
                            {cand.fullname}
                          </div>
                          <div className="text-truncate" style={{ fontSize: 11, color: '#94a3b8' }}>
                            @{cand.username}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm flex-shrink-0"
                        disabled={invitingUid === cand.uid}
                        onClick={async () => {
                          setInvitingUid(cand.uid);
                          setInviteNotice(null);
                          setError(null);
                          try {
                            await inviteUserToGroup({ group, actor: profile, targetUid: cand.uid });
                            setInviteNotice(`Convite privado enviado para ${cand.fullname}.`);
                            await loadGroup();
                          } catch (err) {
                            setError(formatReadableError(err));
                          } finally {
                            setInvitingUid(null);
                          }
                        }}
                      >
                        {invitingUid === cand.uid ? '...' : 'Convidar'}
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          <div className="sx-card">
            <div className="sx-card-header">Participantes ({members.length})</div>
            <div className="sx-card-body py-2">
              {members.map((m) => (
                <div
                  key={m.uid}
                  className="d-flex align-items-center justify-content-between gap-2 py-2 border-bottom"
                  style={{ borderColor: 'rgba(226,232,240,0.06)' }}
                >
                  <div className="d-flex align-items-center gap-2 overflow-hidden">
                    <UserAvatar user={m} size={32} />
                    <div className="overflow-hidden">
                      <Link
                        to={`/u/${m.username}`}
                        className="small fw-semibold d-block text-truncate text-light"
                      >
                        {m.fullname}
                      </Link>
                      <RankBadge xp={m.xp} compact />
                    </div>
                  </div>
                  {isOwner && m.uid !== group.ownerUid && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm flex-shrink-0"
                      title="Remover participante"
                      onClick={async () => {
                        await removeGroupMember(group.id, m.uid);
                        await loadGroup();
                      }}
                    >
                      Remover
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
