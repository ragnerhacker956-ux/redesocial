import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useFirebase } from '../context/FirebaseContext';
import {
  addPostComment,
  deletePostComment,
  deleteWallPost,
  togglePostReaction,
  updateWallPost,
} from '../lib/solvexApi';
import { formatReadableError, friendlyTime, LIMITS, REACTION_META } from '../lib/validation';
import { RankBadge, UserAvatar } from './UserIdentity';
import type { EnrichedPost, ReactionType } from '../types/solvex';

interface WallPostCardProps {
  item: EnrichedPost;
  onRefresh: () => Promise<void> | void;
}

export const WallPostCard: React.FC<WallPostCardProps> = ({ item, onRefresh }) => {
  const { profile, isAdmin } = useFirebase();
  const { post, author, targetOwner, targetGroup, taggedFriends, comments, reactionCounts, viewerReaction } =
    item;

  const commentInputRef = useRef<HTMLInputElement>(null);
  const [commentText, setCommentText] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [reacting, setReacting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState(post.text);
  const [editCode, setEditCode] = useState(post.codeSnippet);
  const [savingEdit, setSavingEdit] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!profile) return null;

  const canManage =
    profile.uid === post.authorUid || profile.uid === post.ownerUid || isAdmin;

  const totalReactions = Object.values(reactionCounts).reduce((a, b) => a + (b || 0), 0);

  const handleReact = async (subtype: ReactionType) => {
    if (reacting) return;
    setReacting(true);
    setErrorMsg(null);
    try {
      await togglePostReaction(post.id, post.authorUid, profile, subtype, post.wallType, post.ownerUid);
      await onRefresh();
    } catch (err) {
      setErrorMsg(formatReadableError(err));
    } finally {
      setReacting(false);
    }
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim() || submittingComment) return;
    setSubmittingComment(true);
    setErrorMsg(null);
    try {
      await addPostComment(post.id, post.authorUid, profile, commentText, post.wallType, post.ownerUid);
      setCommentText('');
      await onRefresh();
    } catch (err) {
      setErrorMsg(formatReadableError(err));
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    setErrorMsg(null);
    try {
      await deletePostComment(post.id, commentId, post.wallType, post.ownerUid);
      await onRefresh();
    } catch (err) {
      setErrorMsg(formatReadableError(err));
    }
  };

  const handleDeletePost = async () => {
    setErrorMsg(null);
    try {
      await deleteWallPost(post.id, post.wallType, post.ownerUid);
      await onRefresh();
    } catch (err) {
      setErrorMsg(formatReadableError(err));
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingEdit(true);
    setErrorMsg(null);
    try {
      await updateWallPost(post.id, editText, editCode, post.wallType, post.ownerUid);
      setEditing(false);
      await onRefresh();
    } catch (err) {
      setErrorMsg(formatReadableError(err));
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <article className="sx-card mb-3">
      <div className="sx-card-body">
        <div className="d-flex align-items-start justify-content-between gap-2 gap-sm-3">
          <div className="d-flex align-items-center gap-2 gap-sm-3 min-w-0">
            <UserAvatar user={author} size={44} />
            <div className="min-w-0">
              <div className="d-flex flex-wrap align-items-center gap-2">
                <Link to={`/u/${author.username}`} className="fw-semibold text-light">
                  {author.fullname}
                </Link>
                <RankBadge xp={author.xp} compact />
                {targetGroup ? (
                  <>
                    <span className="text-secondary">· em</span>
                    <Link to={`/group/${targetGroup.id}`} className="fw-semibold text-danger">
                      {targetGroup.title}
                    </Link>
                  </>
                ) : targetOwner ? (
                  <>
                    <span className="text-secondary">→</span>
                    <Link to={`/u/${targetOwner.username}`} className="fw-semibold text-light">
                      {targetOwner.fullname}
                    </Link>
                  </>
                ) : null}
              </div>
              <div className="sx-meta-line">
                <span>{post.category}</span>
                <span aria-hidden="true">·</span>
                <Link to={`/post/view/${post.id}`} className="text-secondary">
                  {friendlyTime(post.createdAt)}
                </Link>
                {post.location && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{post.location}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>{post.access === 2 ? 'Público' : 'Conexões'}</span>
              </div>
            </div>
          </div>

          {canManage && (
            <div className="dropdown">
              <button
                type="button"
                className="sx-icon-btn"
                data-bs-toggle="dropdown"
                aria-expanded="false"
                aria-label="Opções da publicação"
              >
                <i className="fa fa-ellipsis" />
              </button>
              <ul className="dropdown-menu dropdown-menu-end">
                <li>
                  <button
                    type="button"
                    className="dropdown-item"
                    onClick={() => {
                      setEditText(post.text);
                      setEditCode(post.codeSnippet);
                      setEditing(true);
                    }}
                  >
                    <i className="fa fa-pen me-2" />
                    Editar
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    className="dropdown-item text-danger"
                    onClick={handleDeletePost}
                  >
                    <i className="fa fa-trash me-2" />
                    Excluir
                  </button>
                </li>
              </ul>
            </div>
          )}
        </div>

        {errorMsg && <div className="alert alert-danger py-2 small mt-3 mb-0">{errorMsg}</div>}

        {editing ? (
          <form onSubmit={handleSaveEdit} className="mt-3 p-3 rounded-3" style={{ background: '#0d1118', border: '1px solid rgba(226,232,240,0.12)' }}>
            <div className="mb-2">
              <label className="form-label small text-secondary">Texto</label>
              <textarea
                className="form-control"
                rows={3}
                maxLength={LIMITS.POST_TEXT_MAX}
                value={editText}
                onChange={(e) => setEditText(e.target.value)}
              />
            </div>
            <div className="mb-3">
              <label className="form-label small text-secondary">Trecho de Código</label>
              <textarea
                className="form-control sx-mono"
                rows={3}
                maxLength={LIMITS.POST_CODE_MAX}
                value={editCode}
                onChange={(e) => setEditCode(e.target.value)}
              />
            </div>
            <div className="d-flex gap-2 justify-content-end">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setEditing(false)}
              >
                Cancelar
              </button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={savingEdit}>
                {savingEdit ? 'Salvando...' : 'Salvar'}
              </button>
            </div>
          </form>
        ) : (
          <div className="mt-3">
            {post.text && (
              <p className="mb-0" style={{ color: '#e2e8f0', whiteSpace: 'pre-line' }}>
                {post.text}
              </p>
            )}
            {post.codeSnippet && (
              <pre className="sx-code-block mb-0">
                <code>{post.codeSnippet}</code>
              </pre>
            )}
            {taggedFriends.length > 0 && (
              <div className="small mt-2" style={{ color: '#94a3b8' }}>
                Com:{' '}
                {taggedFriends.map((f, idx) => (
                  <React.Fragment key={f.uid}>
                    <Link to={`/u/${f.username}`} className="text-light">
                      {f.fullname}
                    </Link>
                    {idx < taggedFriends.length - 1 ? ', ' : ''}
                  </React.Fragment>
                ))}
              </div>
            )}
            {post.imageUrl && (
              <div
                className="mt-3 rounded overflow-hidden border"
                style={{ borderColor: 'rgba(226,232,240,0.1)' }}
              >
                <img
                  src={post.imageUrl}
                  className="img-fluid w-100"
                  style={{ maxHeight: 520, objectFit: 'contain', background: '#07090d' }}
                  alt="Evidência ou anexo da publicação"
                />
              </div>
            )}
          </div>
        )}

        <div
          className="d-flex justify-content-between align-items-center mt-3 small"
          style={{ color: '#94a3b8' }}
        >
          <div>
            {totalReactions > 0 && (
              <>
                {(Object.entries(reactionCounts) as [ReactionType, number][])
                  .filter(([, count]) => count > 0)
                  .map(([key]) => REACTION_META[key]?.icon)
                  .join(' ')}{' '}
                <span className="tabular-nums">
                  {totalReactions} reaç{totalReactions === 1 ? 'ão' : 'ões'}
                </span>
              </>
            )}
          </div>
          <div>
            {comments.length > 0 && (
              <span className="tabular-nums">
                {comments.length} comentário{comments.length === 1 ? '' : 's'}
              </span>
            )}
          </div>
        </div>

        <div className="sx-post-actions">
          <div className="sx-reaction-wrapper">
            <div className="sx-reactions-panel">
              {(Object.entries(REACTION_META) as [ReactionType, { icon: string; label: string }][]).map(
                ([rk, meta]) => (
                  <button
                    key={rk}
                    type="button"
                    className="sx-reaction-choice"
                    onClick={() => handleReact(rk)}
                    disabled={reacting}
                  >
                    {meta.icon} {meta.label}
                  </button>
                )
              )}
            </div>
            <button
              type="button"
              className={`sx-post-action-btn post-control-like ${viewerReaction ? 'reacted' : ''}`}
              onClick={() => handleReact(viewerReaction || 'like')}
              disabled={reacting}
            >
              <i className="fa fa-thumbs-up" />
              <span>
                {viewerReaction && REACTION_META[viewerReaction]
                  ? `${REACTION_META[viewerReaction].icon} ${REACTION_META[viewerReaction].label}`
                  : 'Apoiar'}
              </span>
            </button>
          </div>

          <button
            type="button"
            className="sx-post-action-btn"
            onClick={() => commentInputRef.current?.focus()}
          >
            <i className="fa fa-comment" />
            <span>Comentar</span>
          </button>
        </div>

        <div
          className="mt-3 pt-2 border-top"
          style={{ borderColor: 'rgba(226,232,240,0.08)' }}
        >
          {comments.map((c) => (
            <div key={c.id} className="d-flex align-items-start gap-2 py-2">
              <UserAvatar user={c.author} size={30} className="rounded object-fit-cover mt-1" />
              <div
                className="flex-grow-1 min-w-0 px-3 py-2 rounded-3"
                style={{ background: '#0d1118', border: '1px solid rgba(226,232,240,0.08)' }}
              >
                <div className="d-flex justify-content-between align-items-center flex-wrap gap-1">
                  <div className="d-flex align-items-center gap-2 flex-wrap min-w-0">
                    <Link to={`/u/${c.author.username}`} className="fw-semibold small text-light">
                      {c.author.fullname}
                    </Link>
                    <RankBadge xp={c.author.xp} compact />
                  </div>
                  <span style={{ fontSize: 11, color: '#94a3b8' }}>
                    {friendlyTime(c.createdAt)}
                  </span>
                </div>
                <div className="small mt-1" style={{ color: '#cbd5e1', overflowWrap: 'anywhere' }}>
                  {c.text}
                </div>
              </div>
              {(profile.uid === c.authorUid || isAdmin) && (
                <button
                  type="button"
                  className="btn btn-link btn-sm text-secondary p-1"
                  title="Excluir comentário"
                  onClick={() => handleDeleteComment(c.id)}
                >
                  <i className="fa fa-times" />
                </button>
              )}
            </div>
          ))}

          <form onSubmit={handleCommentSubmit} className="d-flex align-items-center gap-2 pt-2">
            <img
              src={profile.avatarUrl}
              width={30}
              height={30}
              className="rounded object-fit-cover flex-shrink-0"
              alt={profile.fullname}
            />
            <input
              ref={commentInputRef}
              type="text"
              className="form-control form-control-sm min-w-0"
              maxLength={LIMITS.COMMENT_TEXT_MAX}
              placeholder="Escreva um comentário técnico..."
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              required
            />
            <button
              type="submit"
              className="btn btn-primary btn-sm px-3 text-nowrap flex-shrink-0"
              disabled={submittingComment}
            >
              {submittingComment ? '...' : 'Enviar'}
            </button>
          </form>
        </div>
      </div>
    </article>
  );
};
