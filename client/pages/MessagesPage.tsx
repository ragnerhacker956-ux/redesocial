import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { RankBadge, UserAvatar } from '../components/UserIdentity';
import { useAuth } from '../context/AuthContext';
import {
  fetchConversationMessages,
  fetchUserByUsername,
  getConversationId,
  listPublicUsers,
  markConversationRead,
  sendDirectMessage,
} from '../lib/solvexApi';
import { formatReadableError, friendlyTime, LIMITS } from '../lib/validation';
import type { DirectMessage, UserProfile } from '../types/solvex';

export const MessagesPage: React.FC = () => {
  const { username } = useParams();
  const { profile, conversations, refreshSidebarData } = useAuth();

  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [selectedPartner, setSelectedPartner] = useState<UserProfile | null>(null);
  const [mobileView, setMobileView] = useState<'list' | 'chat'>(username ? 'chat' : 'list');
  const [thread, setThread] = useState<DirectMessage[]>([]);
  const [messageText, setMessageText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMobileView(username ? 'chat' : 'list');
  }, [username]);

  useEffect(() => {
    if (!profile) return;
    listPublicUsers(60)
      .then((list) => setAllUsers(list.filter((u) => u.uid !== profile.uid)))
      .catch((err) => setError(formatReadableError(err)));
  }, [profile]);

  useEffect(() => {
    if (!profile) return;
    if (username) {
      fetchUserByUsername(username)
        .then((u) => {
          if (u && u.uid !== profile.uid) setSelectedPartner(u);
        })
        .catch((err) => setError(formatReadableError(err)));
    } else if (!selectedPartner && allUsers.length > 0) {
      if (conversations.length > 0) {
        const firstConv = conversations[0];
        const partnerUid =
          firstConv.participantA === profile.uid
            ? firstConv.participantB
            : firstConv.participantA;
        const found = allUsers.find((u) => u.uid === partnerUid);
        if (found) {
          setSelectedPartner(found);
          return;
        }
      }
      setSelectedPartner(allUsers[0]);
    }
  }, [username, profile, allUsers, conversations, selectedPartner]);

  const activeConversationId = useMemo(() => {
    if (!profile || !selectedPartner) return null;
    return getConversationId(profile.uid, selectedPartner.uid);
  }, [profile, selectedPartner]);

  const activeConversation = useMemo(
    () =>
      activeConversationId
        ? conversations.find((c) => c.id === activeConversationId) || null
        : null,
    [activeConversationId, conversations]
  );

  const activeConversationExists = Boolean(activeConversation);
  const activeUnreadCount = useMemo(() => {
    if (!profile || !activeConversation) return 0;
    return activeConversation.participantA === profile.uid
      ? activeConversation.unreadByA
      : activeConversation.unreadByB;
  }, [profile, activeConversation]);

  useEffect(() => {
    if (!profile || !activeConversationId || !activeConversationExists) {
      setThread([]);
      return;
    }

    let cancelled = false;

    const loadMessages = async (markRead: boolean) => {
      try {
        const msgs = await fetchConversationMessages(activeConversationId);
        if (cancelled) return;
        setThread((prev) => {
          if (
            prev.length === msgs.length &&
            prev[prev.length - 1]?.id === msgs[msgs.length - 1]?.id
          ) {
            return prev;
          }
          return msgs;
        });
        if (markRead && activeUnreadCount > 0) {
          await markConversationRead(activeConversationId);
          await refreshSidebarData();
        }
      } catch {
        // Non-blocking polling failure
      }
    };

    loadMessages(true);
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadMessages(false);
      }
    }, 4000);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [profile, activeConversationId, activeConversationExists, activeUnreadCount, refreshSidebarData]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [thread.length, activeConversationId]);

  const conversationRows = useMemo(() => {
    if (!profile) return [];
    const convByPartner = new Map<string, { lastMessage: string; updatedAt: number; unread: number }>();
    for (const c of conversations) {
      const partnerUid = c.participantA === profile.uid ? c.participantB : c.participantA;
      const unread = c.participantA === profile.uid ? c.unreadByA : c.unreadByB;
      convByPartner.set(partnerUid, {
        lastMessage: c.lastMessage,
        updatedAt: c.updatedAt,
        unread,
      });
    }
    return allUsers
      .map((u) => {
        const meta = convByPartner.get(u.uid);
        return {
          user: u,
          lastMessage: meta?.lastMessage || '',
          updatedAt: meta?.updatedAt || 0,
          unread: meta?.unread || 0,
        };
      })
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }, [allUsers, conversations, profile]);

  if (!profile) return null;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPartner || !messageText.trim() || sending) return;
    setSending(true);
    setError(null);
    try {
      await sendDirectMessage(selectedPartner.uid, messageText);
      setMessageText('');
      if (activeConversationId) {
        const [msgs] = await Promise.all([
          fetchConversationMessages(activeConversationId).catch(() => []),
          refreshSidebarData(),
        ]);
        setThread(msgs);
      }
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="container-xl py-3 py-md-4">
      {error && <div className="alert alert-danger py-2 small mb-3">{error}</div>}
      <div className="sx-card overflow-hidden">
        <div className="row g-0">
          <div
            className={`col-12 col-md-4 border-end min-w-0 ${
              mobileView === 'chat' ? 'd-none d-md-block' : 'd-block'
            }`}
            style={{ borderColor: 'rgba(226,232,240,0.09)' }}
          >
            <div className="sx-card-header d-flex align-items-center justify-content-between">
              <span>Mensagens Diretas</span>
              <span className="small tabular-nums text-secondary">{conversationRows.length}</span>
            </div>
            <div
              className="list-group list-group-flush"
              style={{ maxHeight: 'min(540px, 68dvh)', overflowY: 'auto' }}
            >
              {conversationRows.length === 0 ? (
                <div className="p-4 text-center small text-secondary">
                  Nenhum outro membro disponível para conversar ainda.
                </div>
              ) : (
                conversationRows.map((conv) => {
                  const isActive = selectedPartner?.uid === conv.user.uid;
                  return (
                    <Link
                      key={conv.user.uid}
                      to={`/messages/message/${conv.user.username}`}
                      onClick={() => setMobileView('chat')}
                      className={`list-group-item list-group-item-action d-flex align-items-center justify-content-between py-3 ${
                        isActive ? 'active' : ''
                      }`}
                    >
                      <div className="d-flex align-items-center gap-2 overflow-hidden min-w-0">
                        <UserAvatar user={conv.user} size={40} />
                        <div className="overflow-hidden min-w-0">
                          <div className="fw-semibold small text-truncate text-light">
                            {conv.user.fullname}
                          </div>
                          <div className="small text-truncate" style={{ color: '#94a3b8' }}>
                            {conv.lastMessage || 'Iniciar conversa'}
                          </div>
                        </div>
                      </div>
                      {conv.unread > 0 && (
                        <span className="sx-notif-count position-static flex-shrink-0">
                          {conv.unread}
                        </span>
                      )}
                    </Link>
                  );
                })
              )}
            </div>
          </div>

          <div
            className={`col-12 col-md-8 flex-column justify-content-between min-w-0 ${
              mobileView === 'list' ? 'd-none d-md-flex' : 'd-flex'
            }`}
          >
            {selectedPartner ? (
              <>
                <div className="min-w-0">
                  <div className="sx-card-header d-flex flex-wrap align-items-center justify-content-between gap-2">
                    <div className="d-flex align-items-center gap-2 min-w-0">
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm d-md-none flex-shrink-0"
                        aria-label="Voltar às conversas"
                        onClick={() => setMobileView('list')}
                      >
                        <i className="fa fa-arrow-left" />
                      </button>
                      <UserAvatar user={selectedPartner} size={34} />
                      <div className="min-w-0">
                        <Link
                          to={`/u/${selectedPartner.username}`}
                          className="text-light d-block text-truncate"
                        >
                          {selectedPartner.fullname}
                        </Link>
                        <RankBadge xp={selectedPartner.xp} compact />
                      </div>
                    </div>
                    <div
                      className="d-flex align-items-center gap-2 gap-sm-3 small fw-normal"
                      style={{ color: '#94a3b8' }}
                    >
                      <UserAvatar user={selectedPartner} size={0} showOnlineText />
                      <span className="d-none d-sm-inline">@{selectedPartner.username}</span>
                    </div>
                  </div>

                  <div ref={scrollRef} className="p-3 p-sm-4 sx-chat-scroll">
                    {thread.length === 0 ? (
                      <div className="text-center py-5 small" style={{ color: '#94a3b8' }}>
                        Nenhuma mensagem ainda. Envie a primeira mensagem para{' '}
                        {selectedPartner.firstName}.
                      </div>
                    ) : (
                      thread.map((msg) => {
                        const isMine = msg.fromUid === profile.uid;
                        return (
                          <div
                            key={msg.id}
                            className={`mb-3 d-flex flex-column ${
                              isMine ? 'align-items-end' : 'align-items-start'
                            }`}
                          >
                            <div className={isMine ? 'sx-chat-mine' : 'sx-chat-theirs'}>
                              {msg.text}
                            </div>
                            <span className="mt-1" style={{ fontSize: 11, color: '#94a3b8' }}>
                              {friendlyTime(msg.createdAt)}
                            </span>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                <div
                  className="p-3 border-top"
                  style={{
                    borderColor: 'rgba(226,232,240,0.09)',
                    background: '#0d1118',
                  }}
                >
                  <form onSubmit={handleSend} className="d-flex gap-2">
                    <input
                      type="text"
                      className="form-control"
                      maxLength={LIMITS.MESSAGE_TEXT_MAX}
                      placeholder="Escreva uma mensagem..."
                      value={messageText}
                      onChange={(e) => setMessageText(e.target.value)}
                      required
                    />
                    <button
                      type="submit"
                      className="btn btn-primary px-3 px-sm-4 text-nowrap flex-shrink-0"
                      disabled={sending}
                    >
                      {sending ? '...' : 'Enviar'}
                    </button>
                  </form>
                </div>
              </>
            ) : (
              <div className="p-5 text-center" style={{ color: '#94a3b8' }}>
                Selecione um pesquisador ao lado para iniciar uma conversa direta.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
