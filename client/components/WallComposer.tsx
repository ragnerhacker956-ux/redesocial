import React, { useState } from 'react';
import { UserAvatar } from './UserIdentity';
import { useFirebase } from '../context/FirebaseContext';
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
  const { profile, refreshProfile } = useFirebase();
  const [text, setText] = useState('');
  const [codeSnippet, setCodeSnippet] = useState('');
  const [location, setLocation] = useState('');
  const [category, setCategory] = useState<PostCategory>('Geral');
  const [privacy, setPrivacy] = useState<PrivacyLevel>(fixedPrivacy ?? 2);
  const [taggedUids, setTaggedUids] = useState<string[]>([]);
  const [imageFile, setImageFile] = useState<File | null>(null);

  const [showCode, setShowCode] = useState(false);
  const [showPhoto, setShowPhoto] = useState(false);
  const [showFriends, setShowFriends] = useState(false);
  const [showLocation, setShowLocation] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
        author: profile,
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
    <div className="sx-card mb-4">
      <div className="sx-card-header d-flex flex-wrap align-items-center justify-content-between gap-2">
        <span>Nova Publicação Técnica</span>
        <span className="small fw-normal d-none d-sm-inline" style={{ color: '#94a3b8' }}>
          Pesquisa ética · Código · Write-ups
        </span>
      </div>
      <div className="sx-card-body">
        {error && <div className="alert alert-danger py-2 small mb-3">{error}</div>}
        <form onSubmit={handleSubmit}>
          <div className="d-flex gap-2 gap-sm-3 align-items-start mb-3">
            <UserAvatar user={profile} size={40} />
            <div className="flex-grow-1 min-w-0">
              <textarea
                className="form-control"
                rows={3}
                maxLength={LIMITS.POST_TEXT_MAX}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={`Compartilhe uma descoberta ética, metodologia de pentest ou dica de código seguro, ${profile.firstName}...`}
              />
            </div>
          </div>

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
              <label className="form-label small text-secondary">Anexar Captura ou Diagrama</label>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="form-control form-control-sm"
                onChange={(e) => setImageFile(e.target.files?.[0] || null)}
              />
            </div>
          )}

          <div
            className="d-flex flex-wrap align-items-center justify-content-between gap-2 pt-2 border-top"
            style={{ borderColor: 'rgba(226,232,240,0.08)' }}
          >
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

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowCode((v) => !v)}
                title="Adicionar bloco de código"
              >
                <i className="fa fa-code me-1" />
                Código
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowPhoto((v) => !v)}
                title="Anexar imagem"
              >
                <i className="fa fa-camera me-1" />
                Imagem
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowFriends((v) => !v)}
                title="Mencionar conexões"
              >
                <i className="fa fa-user-plus" />
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowLocation((v) => !v)}
                title="Localização"
              >
                <i className="fa fa-map-marker-alt" />
              </button>
            </div>

            <div className="d-flex flex-wrap align-items-center gap-2 ms-auto">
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
                  <span>{privacy === 2 ? 'Público' : 'Apenas Conexões'}</span>
                </button>
              )}
              <button
                type="submit"
                className="btn btn-primary btn-sm px-3 px-sm-4 text-nowrap"
                disabled={submitting}
              >
                {submitting ? 'Publicando...' : 'Publicar'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
