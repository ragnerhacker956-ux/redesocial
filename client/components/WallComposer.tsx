import React, { useEffect, useState } from 'react';
import { UserAvatar } from './UserIdentity';
import { useAuth } from '../context/AuthContext';
import { createWallPost, uploadImageFile } from '../lib/solvexApi';
import { formatReadableError, LIMITS, VALID_CATEGORIES } from '../lib/validation';
import type { PostCategory, PrivacyLevel, UserProfile } from '../types/solvex';

interface WallComposerProps {
  wallType: 'user' | 'group';
  wallOwnerUid: string;
  friends: UserProfile[];
  fixedPrivacy?: PrivacyLevel;
  onPostCreated: () => Promise<void> | void;
}

export const WallComposer: React.FC<WallComposerProps> = ({
  wallType,
  wallOwnerUid,
  friends,
  fixedPrivacy,
  onPostCreated,
}) => {
  const { profile, refreshProfile } = useAuth();
  const [text, setText] = useState('');
  const [codeSnippet, setCodeSnippet] = useState('');
  const [location, setLocation] = useState('');
  const [category, setCategory] = useState<PostCategory>('Geral');
  const [privacy, setPrivacy] = useState<PrivacyLevel>(fixedPrivacy ?? 2);
  const [taggedUids, setTaggedUids] = useState<string[]>([]);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const [showCode, setShowCode] = useState(false);
  const [showPhoto, setShowPhoto] = useState(false);
  const [showFriends, setShowFriends] = useState(false);
  const [showLocation, setShowLocation] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!imageFile) {
      setPreviewUrl(null);
      return;
    }
    const objUrl = URL.createObjectURL(imageFile);
    setPreviewUrl(objUrl);
    return () => URL.revokeObjectURL(objUrl);
  }, [imageFile]);

  if (!profile) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!text.trim() && !codeSnippet.trim() && !imageFile) {
      setError('Escreva um texto, adicione código ou anexe uma imagem.');
      return;
    }

    setSubmitting(true);
    try {
      let imageUrl = '';
      if (imageFile) {
        imageUrl = await uploadImageFile(imageFile);
      }

      await createWallPost({
        ownerUid: wallOwnerUid,
        wallType,
        category,
        text,
        codeSnippet,
        location,
        imageUrl,
        taggedUids,
        access: fixedPrivacy ?? privacy,
      });

      setText('');
      setCodeSnippet('');
      setLocation('');
      setTaggedUids([]);
      setImageFile(null);
      setShowCode(false);
      setShowPhoto(false);
      setShowFriends(false);
      setShowLocation(false);
      await Promise.all([onPostCreated(), refreshProfile()]);
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="sx-card mb-3">
      <div className="sx-card-body pb-3">
        {error && <div className="alert alert-danger py-2 small mb-3">{error}</div>}
        <form onSubmit={handleSubmit}>
          <div className="d-flex gap-2 gap-sm-3 align-items-start mb-3">
            <UserAvatar user={profile} size={42} />
            <div className="flex-grow-1 min-w-0">
              <textarea
                className="form-control"
                style={{ borderRadius: 14 }}
                rows={2}
                maxLength={LIMITS.POST_TEXT_MAX}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={`No que você está pesquisando agora, ${profile.firstName}?`}
              />
            </div>
          </div>

          {previewUrl && (
            <div
              className="position-relative mb-3 rounded-3 overflow-hidden"
              style={{ border: '1px solid rgba(226,232,240,0.08)', background: '#0b0e14' }}
            >
              <img
                src={previewUrl}
                alt="Pré-visualização da imagem"
                className="img-fluid w-100"
                style={{ maxHeight: 260, objectFit: 'contain' }}
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm position-absolute top-0 end-0 m-2"
                onClick={() => {
                  setImageFile(null);
                  setShowPhoto(false);
                }}
                aria-label="Remover imagem anexada"
              >
                <i className="fa fa-times" />
              </button>
            </div>
          )}

          {showCode && (
            <div className="mb-3">
              <label className="form-label small text-secondary">
                Trecho de Código / Comando / PoC
              </label>
              <textarea
                className="form-control sx-mono"
                rows={4}
                maxLength={LIMITS.POST_CODE_MAX}
                value={codeSnippet}
                onChange={(e) => setCodeSnippet(e.target.value)}
                placeholder="Cole aqui o snippet em Python, Go, Bash, SQL ou JavaScript..."
              />
            </div>
          )}

          {showFriends && (
            <div className="mb-3">
              <label className="form-label small text-secondary">Mencionar Conexões</label>
              <select
                className="form-select form-select-sm"
                multiple
                size={2}
                value={taggedUids}
                onChange={(e) =>
                  setTaggedUids(
                    Array.from(e.target.selectedOptions)
                      .map((opt) => opt.value)
                      .slice(0, LIMITS.TAGGED_UIDS_MAX)
                  )
                }
              >
                {friends.length === 0 ? (
                  <option disabled>Nenhuma conexão disponível ainda</option>
                ) : (
                  friends.map((f) => (
                    <option key={f.uid} value={f.uid}>
                      {f.fullname} (@{f.username})
                    </option>
                  ))
                )}
              </select>
            </div>
          )}

          {showLocation && (
            <div className="mb-3">
              <label className="form-label small text-secondary">Localização / Lab</label>
              <input
                type="text"
                className="form-control form-control-sm"
                maxLength={LIMITS.LOCATION_MAX}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Ex: São Paulo, BR"
              />
            </div>
          )}

          {showPhoto && (
            <div className="mb-3">
              <label className="form-label small text-secondary">Anexar Foto ou Print</label>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="form-control form-control-sm"
                onChange={(e) => setImageFile(e.target.files?.[0] || null)}
              />
            </div>
          )}

          {/* Facebook-style Quick Action Strip */}
          <div
            className="sx-composer-tools py-2 border-top border-bottom mb-2"
            style={{ borderColor: 'rgba(226,232,240,0.08)' }}
          >
            <button
              type="button"
              className={`sx-composer-tool-btn ${showPhoto ? 'active' : ''}`}
              onClick={() => setShowPhoto((v) => !v)}
            >
              <i className="fa fa-image" style={{ color: '#4ade80' }} />
              <span>Foto / Print</span>
            </button>
            <button
              type="button"
              className={`sx-composer-tool-btn ${showCode ? 'active' : ''}`}
              onClick={() => setShowCode((v) => !v)}
            >
              <i className="fa fa-code" style={{ color: '#38bdf8' }} />
              <span>Código / PoC</span>
            </button>
            <button
              type="button"
              className={`sx-composer-tool-btn ${showFriends ? 'active' : ''}`}
              onClick={() => setShowFriends((v) => !v)}
            >
              <i className="fa fa-user-tag" style={{ color: '#fbbf24' }} />
              <span>Marcar</span>
            </button>
            <button
              type="button"
              className={`sx-composer-tool-btn ${showLocation ? 'active' : ''}`}
              onClick={() => setShowLocation((v) => !v)}
            >
              <i className="fa fa-map-marker-alt" style={{ color: '#f87171' }} />
              <span>Local</span>
            </button>
          </div>

          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 pt-1">
            <div className="d-flex flex-wrap align-items-center gap-2">
              <select
                className="form-select form-select-sm w-auto"
                aria-label="Categoria técnica"
                value={category}
                onChange={(e) => setCategory(e.target.value as PostCategory)}
              >
                {VALID_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              {!fixedPrivacy && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm text-nowrap"
                  onClick={() => setPrivacy((p) => (p === 2 ? 3 : 2))}
                  title="Alterar visibilidade"
                >
                  <i
                    className={`fa ${
                      privacy === 2 ? 'fa-globe-americas' : 'fa-user-friends'
                    } me-1`}
                  />
                  <span>{privacy === 2 ? 'Público' : 'Conexões'}</span>
                </button>
              )}
            </div>

            <button
              type="submit"
              className="btn btn-primary btn-sm px-4 text-nowrap flex-grow-1 flex-sm-grow-0"
              disabled={submitting}
            >
              {submitting ? 'Publicando...' : 'Publicar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
