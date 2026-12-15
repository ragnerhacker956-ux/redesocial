import React from 'react';
import { getRankInfo, isUserOnline, type MilitaryRank } from '../lib/ranks';
import type { UserProfile } from '../types/solvex';

interface UserAvatarProps {
  user: Pick<UserProfile, 'avatarUrl' | 'fullname' | 'lastActivity'>;
  size?: number;
  className?: string;
  showOnlineText?: boolean;
}

export const UserAvatar: React.FC<UserAvatarProps> = ({
  user,
  size = 40,
  className = 'rounded object-fit-cover',
  showOnlineText = false,
}) => {
  const online = isUserOnline(user.lastActivity);
  const dotSize = size >= 90 ? 18 : size >= 44 ? 12 : 10;

  return (
    <span className="d-inline-flex align-items-center gap-2 flex-shrink-0">
      <span
        className="position-relative d-inline-block flex-shrink-0"
        style={{ width: size, height: size }}
      >
        <img
          src={user.avatarUrl}
          width={size}
          height={size}
          className={className}
          style={{ width: size, height: size }}
          alt={user.fullname}
          referrerPolicy="no-referrer"
        />
        {online && (
          <span
            className="sx-online-dot"
            style={{ width: dotSize, height: dotSize }}
            title="Online agora"
            aria-label="Usuário online"
          />
        )}
      </span>
      {showOnlineText && (
        <span
          className="small"
          style={{ color: online ? '#4ade80' : '#94a3b8', fontSize: 12, fontWeight: 500 }}
        >
          {online ? 'Online' : 'Offline'}
        </span>
      )}
    </span>
  );
};

interface StarRowProps {
  rank: MilitaryRank;
  size?: number;
}

export const RankStars: React.FC<StarRowProps> = ({ rank, size = 12 }) => {
  if (rank.stars <= 0) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={rank.accentColor}
        strokeWidth="2.2"
        aria-hidden="true"
      >
        <path d="M12 3l8 4v6c0 5-3.4 7.8-8 9-4.6-1.2-8-4-8-9V7l8-4z" />
      </svg>
    );
  }

  return (
    <span
      className="d-inline-flex align-items-center gap-1"
      aria-label={`${rank.stars} estrela${rank.stars > 1 ? 's' : ''}`}
    >
      {Array.from({ length: rank.stars }).map((_, idx) => (
        <svg
          key={idx}
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill={rank.accentColor}
          aria-hidden="true"
        >
          <path d="M12 2.4l2.92 5.92 6.53.95-4.72 4.6 1.11 6.5L12 17.3l-5.84 3.07 1.11-6.5-4.72-4.6 6.53-.95L12 2.4z" />
        </svg>
      ))}
    </span>
  );
};

interface RankBadgeProps {
  xp?: number;
  showXp?: boolean;
  compact?: boolean;
}

export const RankBadge: React.FC<RankBadgeProps> = ({
  xp = 0,
  showXp = false,
  compact = false,
}) => {
  const info = getRankInfo(xp);
  return (
    <span
      className="d-inline-flex align-items-center gap-1 sx-rank-inline"
      style={{ color: info.current.accentColor, fontSize: compact ? 11 : 12 }}
      title={`${info.current.title} (${info.xp} XP)`}
    >
      <RankStars rank={info.current} size={compact ? 10 : 12} />
      <span className="fw-semibold">{info.current.title}</span>
      {showXp && (
        <span className="tabular-nums text-secondary" style={{ fontSize: 11 }}>
          · {info.xp} XP
        </span>
      )}
    </span>
  );
};

export const RankProgressCard: React.FC<{ xp?: number }> = ({ xp = 0 }) => {
  const info = getRankInfo(xp);
  return (
    <div className="sx-card">
      <div className="sx-card-header d-flex justify-content-between align-items-center">
        <span>Patente Militar</span>
        <span className="tabular-nums small" style={{ color: info.current.accentColor }}>
          {info.xp} XP
        </span>
      </div>
      <div className="sx-card-body">
        <div className="d-flex align-items-center justify-content-between gap-2 mb-2">
          <div>
            <div className="h5 mb-1" style={{ color: info.current.accentColor }}>
              {info.current.title}
            </div>
            <div className="d-flex align-items-center gap-2">
              <RankStars rank={info.current} size={15} />
              <span className="small text-secondary">
                {info.current.stars === 0
                  ? 'Sem estrelas (Recruta)'
                  : `${info.current.stars} estrela${info.current.stars > 1 ? 's' : ''}${
                      info.current.tier === 'officer'
                        ? ' douradas'
                        : info.current.tier === 'command'
                        ? ' de comando'
                        : ' de praça'
                    }`}
              </span>
            </div>
          </div>
        </div>
        <p className="small mb-3" style={{ color: '#94a3b8' }}>
          {info.current.description}
        </p>

        <div
          className="rounded-pill overflow-hidden mb-2"
          style={{ height: 7, background: 'rgba(226,232,240,0.08)' }}
        >
          <div
            style={{
              width: `${info.progressPct}%`,
              height: '100%',
              background: info.current.accentColor,
              transition: 'width 200ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          />
        </div>

        <div className="d-flex justify-content-between small" style={{ color: '#94a3b8' }}>
          {info.next ? (
            <>
              <span>Próxima: {info.next.title}</span>
              <span className="tabular-nums">Faltam {info.xpToNext} XP</span>
            </>
          ) : (
            <span>Patente máxima alcançada</span>
          )}
        </div>
      </div>
    </div>
  );
};
