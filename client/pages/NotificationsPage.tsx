import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useFirebase } from '../context/FirebaseContext';
import { fetchUsersMap, markNotificationsRead } from '../lib/solvexApi';
import { friendlyTime } from '../lib/validation';
import type { UserProfile } from '../types/solvex';

export const NotificationsPage: React.FC = () => {
  const { profile, notifications } = useFirebase();
  const [actorsMap, setActorsMap] = useState<Map<string, UserProfile>>(new Map());

  useEffect(() => {
    if (notifications.length === 0) return;
    fetchUsersMap(notifications.map((n) => n.actorUid)).then(setActorsMap);
  }, [notifications]);

  if (!profile) return null;

  const handleMarkAllRead = async () => {
    const unreadIds = notifications.filter((n) => !n.viewed).map((n) => n.id);
    if (unreadIds.length > 0) {
      await markNotificationsRead(profile.uid, unreadIds);
    }
  };

  return (
    <div className="container-xl py-4">
      <div className="sx-card mx-auto" style={{ maxWidth: 780 }}>
        <div className="sx-card-header d-flex flex-wrap justify-content-between align-items-center gap-2">
          <span>Notificações</span>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleMarkAllRead}>
            Marcar todas como lidas
          </button>
        </div>
        <div className="sx-card-body">
          {notifications.length === 0 ? (
            <p className="text-secondary text-center py-4 mb-0">
              Nenhuma notificação registrada até o momento.
            </p>
          ) : (
            notifications.map((n) => {
              const actor = actorsMap.get(n.actorUid);
              return (
                <Link
                  key={n.id}
                  to={n.url}
                  className="d-flex align-items-center gap-3 p-3 rounded-3 mb-2 text-decoration-none"
                  style={{
                    background: n.viewed ? 'transparent' : 'rgba(220,38,38,0.08)',
                    border: '1px solid rgba(226,232,240,0.08)',
                  }}
                >
                  <img
                    src={actor?.avatarUrl || '/themes/goblue/images/nopictures/users/small.jpg'}
                    width={42}
                    height={42}
                    className="rounded object-fit-cover flex-shrink-0"
                    alt={actor?.fullname || 'Membro'}
                  />
                  <div className="flex-grow-1">
                    <div className="text-light small">{n.text}</div>
                    <div className="text-secondary" style={{ fontSize: 12 }}>
                      {friendlyTime(n.createdAt)}
                    </div>
                  </div>
                </Link>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
