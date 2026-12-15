import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { RankBadge, UserAvatar } from '../components/UserIdentity';
import { useFirebase } from '../context/FirebaseContext';
import {
  acceptFriendRequest,
  fetchFriendsUids,
  fetchIncomingFriendRequests,
  fetchOutgoingFriendRequests,
  fetchUsersMap,
  listPublicUsers,
  removeConnection,
  sendFriendRequest,
} from '../lib/solvexApi';
import { formatReadableError } from '../lib/validation';
import type { UserProfile } from '../types/solvex';

export const FriendsPage: React.FC = () => {
  const { profile, refreshSidebarData } = useFirebase();
  const [friends, setFriends] = useState<UserProfile[]>([]);
  const [requests, setRequests] = useState<UserProfile[]>([]);
  const [suggestions, setSuggestions] = useState<UserProfile[]>([]);
  const [outgoingUids, setOutgoingUids] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!profile) return;
    setError(null);
    try {
      const [friendUids, incomingReqs, outgoingReqs, allUsers] = await Promise.all([
        fetchFriendsUids(profile.uid),
        fetchIncomingFriendRequests(profile.uid),
        fetchOutgoingFriendRequests(profile.uid),
        listPublicUsers(60),
      ]);

      const [friendsMap, reqUsersMap] = await Promise.all([
        fetchUsersMap(friendUids),
        fetchUsersMap(incomingReqs.map((r) => r.fromUid)),
      ]);

      const incomingUidSet = new Set(incomingReqs.map((r) => r.fromUid));
      const friendUidSet = new Set(friendUids);

      setFriends(Array.from(friendsMap.values()));
      setRequests(
        incomingReqs
          .map((r) => reqUsersMap.get(r.fromUid))
          .filter((u): u is UserProfile => Boolean(u))
      );
      setOutgoingUids(new Set(outgoingReqs.map((r) => r.toUid)));
      setSuggestions(
        allUsers.filter(
          (u) => u.uid !== profile.uid && !friendUidSet.has(u.uid) && !incomingUidSet.has(u.uid)
        )
      );
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setLoading(false);
    }
  }, [profile]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (!profile) return null;

  return (
    <div className="container-xl py-4">
      {error && <div className="alert alert-danger py-2 small mb-3">{error}</div>}

      {loading ? (
        <div className="sx-card">
          <div className="sx-card-body text-center py-5 text-secondary">
            Carregando conexões...
          </div>
        </div>
      ) : (
        <div className="row g-4">
          <div className="col-lg-8">
            {requests.length > 0 && (
              <div className="sx-card mb-4">
                <div className="sx-card-header">Solicitações Pendentes ({requests.length})</div>
                <div className="sx-card-body">
                  {requests.map((u) => (
                    <div
                      key={u.uid}
                      className="d-flex flex-wrap align-items-center justify-content-between gap-2 py-2 border-bottom"
                      style={{ borderColor: 'rgba(226,232,240,0.08)' }}
                    >
                      <div className="d-flex align-items-center gap-3 min-w-0">
                        <UserAvatar user={u} size={48} />
                        <div className="min-w-0">
                          <Link
                            to={`/u/${u.username}`}
                            className="fw-semibold text-light d-block text-truncate"
                          >
                            {u.fullname}
                          </Link>
                          <RankBadge xp={u.xp} compact />
                          <div className="small mt-1 text-truncate" style={{ color: '#94a3b8' }}>
                            @{u.username} · {u.specialty}
                          </div>
                        </div>
                      </div>
                      <div className="d-flex gap-2 flex-shrink-0">
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={async () => {
                            await acceptFriendRequest(u.uid, profile);
                            await Promise.all([loadData(), refreshSidebarData()]);
                          }}
                        >
                          Aceitar
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={async () => {
                            await removeConnection(u.uid, profile.uid);
                            await Promise.all([loadData(), refreshSidebarData()]);
                          }}
                        >
                          Recusar
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="sx-card">
              <div className="sx-card-header">Minhas Conexões ({friends.length})</div>
              <div className="sx-card-body">
                {friends.length === 0 ? (
                  <p className="text-secondary mb-0">
                    Você ainda não possui conexões. Conecte-se com outros membros ao lado.
                  </p>
                ) : (
                  <div className="row g-3">
                    {friends.map((fr) => (
                      <div key={fr.uid} className="col-md-6">
                        <div
                          className="p-3 rounded-3 d-flex align-items-center justify-content-between gap-2"
                          style={{ border: '1px solid rgba(226,232,240,0.08)' }}
                        >
                          <div className="d-flex align-items-center gap-2 overflow-hidden">
                            <UserAvatar user={fr} size={44} />
                            <div className="overflow-hidden">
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
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm flex-shrink-0"
                            onClick={async () => {
                              await removeConnection(profile.uid, fr.uid);
                              await Promise.all([loadData(), refreshSidebarData()]);
                            }}
                          >
                            Remover
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="col-lg-4">
            <div className="sx-card">
              <div className="sx-card-header">Membros da Comunidade</div>
              <div className="sx-card-body">
                {suggestions.length === 0 ? (
                  <p className="small mb-0" style={{ color: '#94a3b8' }}>
                    Nenhum novo membro disponível para conectar.
                  </p>
                ) : (
                  suggestions.map((s) => {
                    const sent = outgoingUids.has(s.uid);
                    return (
                      <div
                        key={s.uid}
                        className="d-flex align-items-center justify-content-between py-2 border-bottom"
                        style={{ borderColor: 'rgba(226,232,240,0.08)' }}
                      >
                        <div className="d-flex align-items-center gap-2 overflow-hidden">
                          <UserAvatar user={s} size={36} />
                          <div className="overflow-hidden">
                            <Link
                              to={`/u/${s.username}`}
                              className="small fw-semibold d-block text-truncate text-light"
                            >
                              {s.fullname}
                            </Link>
                            <RankBadge xp={s.xp} compact />
                          </div>
                        </div>
                        {sent ? (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm flex-shrink-0"
                            onClick={async () => {
                              await removeConnection(profile.uid, s.uid);
                              await loadData();
                            }}
                          >
                            Solicitado
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm flex-shrink-0"
                            onClick={async () => {
                              await sendFriendRequest(profile, s.uid);
                              await loadData();
                            }}
                          >
                            Conectar
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
