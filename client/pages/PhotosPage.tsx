import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useFirebase } from '../context/FirebaseContext';
import { enrichWallPosts, listFeedPosts } from '../lib/solvexApi';
import { formatReadableError } from '../lib/validation';
import type { EnrichedPost } from '../types/solvex';

export const PhotosPage: React.FC = () => {
  const { profile } = useFirebase();
  const [photoPosts, setPhotoPosts] = useState<EnrichedPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    listFeedPosts(profile.uid)
      .then((posts) => posts.filter((p) => Boolean(p.imageUrl)))
      .then((filtered) => enrichWallPosts(filtered, profile.uid))
      .then(setPhotoPosts)
      .catch((err) => setError(formatReadableError(err)))
      .finally(() => setLoading(false));
  }, [profile]);

  if (!profile) return null;

  return (
    <div className="container-xl py-4">
      <div className="sx-card">
        <div className="sx-card-header">Evidências, Diagramas e Capturas</div>
        <div className="sx-card-body">
          {error && <div className="alert alert-danger py-2 small mb-3">{error}</div>}
          {loading ? (
            <p className="text-secondary text-center py-4 mb-0">Carregando imagens...</p>
          ) : photoPosts.length === 0 ? (
            <p className="text-secondary mb-0">
              Nenhuma imagem publicada ainda. Anexe diagramas ou capturas técnicas ao criar uma
              publicação.
            </p>
          ) : (
            <div className="row g-3">
              {photoPosts.map((item) => (
                <div key={item.post.id} className="col-md-4 col-sm-6">
                  <Link
                    to={`/post/view/${item.post.id}`}
                    className="d-block rounded overflow-hidden border"
                    style={{ borderColor: 'rgba(226,232,240,0.1)' }}
                  >
                    <img
                      src={item.post.imageUrl}
                      className="img-fluid w-100"
                      style={{ height: 220, objectFit: 'cover' }}
                      alt="Evidência técnica"
                    />
                  </Link>
                  <div className="small mt-2 text-secondary">
                    Por {item.author.fullname} · {item.post.category}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
