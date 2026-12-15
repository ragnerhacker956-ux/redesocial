import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useFirebase } from '../context/FirebaseContext';
import { formatReadableError, SOLVEX_LOGO } from '../lib/validation';

export const LoginPage: React.FC = () => {
  const { signInWithGoogle } = useFirebase();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="sx-hero py-4 py-sm-5">
      <div className="container">
        <div className="row justify-content-center">
          <div className="col-lg-5 col-md-8">
            <div className="sx-card">
              <div className="sx-card-body p-3 p-sm-4">
                <div className="text-center mb-4">
                  <img
                    src={SOLVEX_LOGO}
                    alt="Solvex Cybersecurity"
                    style={{ maxWidth: 'min(240px, 72vw)', width: '100%', height: 'auto' }}
                    referrerPolicy="no-referrer"
                  />
                  <h2 className="h4 mt-3 mb-1">Acessar Conta</h2>
                  <p className="small mb-0" style={{ color: '#94a3b8' }}>
                    Autentique-se com sua conta Google verificada para entrar na comunidade
                  </p>
                </div>

                {error && (
                  <div className="alert alert-danger py-2 small mb-3">
                    <i className="fa fa-triangle-exclamation me-1" />
                    {error}
                  </div>
                )}

                <button
                  type="button"
                  className="btn btn-primary w-100 py-2 mb-3"
                  onClick={handleLogin}
                  disabled={loading}
                >
                  <i className="fab fa-google me-2" />
                  {loading ? 'Autenticando...' : 'Entrar com Google'}
                </button>

                <div className="d-flex flex-wrap justify-content-between gap-2 small">
                  <Link to="/site/terms" style={{ color: '#94a3b8' }}>
                    Código de Conduta e Ética
                  </Link>
                  <Link to="/" className="text-danger fw-semibold">
                    Página Inicial
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
