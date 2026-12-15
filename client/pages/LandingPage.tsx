import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useFirebase } from '../context/FirebaseContext';
import { formatReadableError, SOLVEX_LOGO } from '../lib/validation';

export const LandingPage: React.FC = () => {
  const { signInWithGoogle } = useFirebase();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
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
    <section className="sx-hero py-4 py-lg-5">
      <div className="container-xl">
        <div className="row align-items-center g-4 g-lg-5">
          <div className="col-lg-6">
            <div className="mb-3 mb-sm-4">
              <img
                src={SOLVEX_LOGO}
                alt="Solvex Cybersecurity - Protect Detect Prevent"
                style={{ maxWidth: 'min(340px, 78vw)', width: '100%', height: 'auto' }}
                referrerPolicy="no-referrer"
              />
            </div>

            <h1 className="sx-hero-headline mb-3">
              Comunidade técnica para hackers éticos, pentesters e programadores.
            </h1>

            <p className="mb-4" style={{ color: '#cbd5e1', maxWidth: '54ch' }}>
              Publique provas de conceito responsáveis, compartilhe trechos de código seguro,
              discuta metodologias de teste de intrusão e conecte-se com especialistas em
              cibersegurança em língua portuguesa.
            </p>

            <div className="sx-meta-line mb-4" style={{ color: '#94a3b8' }}>
              <span>Pentest Web & API</span>
              <span aria-hidden="true">·</span>
              <span>AppSec & Código Seguro</span>
              <span aria-hidden="true">·</span>
              <span>Red & Blue Team</span>
              <span aria-hidden="true">·</span>
              <span>Write-ups de CTF</span>
            </div>

            <div className="d-flex flex-wrap align-items-center gap-3">
              <button
                type="button"
                className="btn btn-primary px-4 py-2 text-nowrap"
                onClick={handleGoogleSignIn}
                disabled={loading}
              >
                <i className="fab fa-google me-2" />
                {loading ? 'Autenticando...' : 'Entrar com Google'}
              </button>
              <Link to="/site/terms" className="btn btn-secondary px-4 py-2 text-nowrap">
                Código de Ética
              </Link>
            </div>
          </div>

          <div className="col-lg-5 offset-lg-1">
            <div className="sx-card">
              <div className="sx-card-header d-flex flex-wrap justify-content-between align-items-center gap-2">
                <span>Acesso em Produção · Solvex</span>
                <span className="small fw-normal" style={{ color: '#94a3b8' }}>
                  Autenticação Verificada
                </span>
              </div>
              <div className="sx-card-body">
                {error && <div className="alert alert-danger py-2 small mb-3">{error}</div>}

                <p className="small mb-3" style={{ color: '#cbd5e1' }}>
                  Entre com sua conta Google verificada para criar seu perfil de pesquisador,
                  publicar análises técnicas, participar de comunidades e trocar mensagens diretas
                  em tempo real.
                </p>

                <ul className="list-unstyled small mb-4" style={{ color: '#94a3b8' }}>
                  <li className="mb-2">
                    <i className="fa fa-check text-danger me-2" />
                    Identidade verificada e controle de privacidade por publicação
                  </li>
                  <li className="mb-2">
                    <i className="fa fa-check text-danger me-2" />
                    Publicações com blocos de código, categorias e anexos reais
                  </li>
                  <li>
                    <i className="fa fa-check text-danger me-2" />
                    Mensagens diretas e notificações sincronizadas em produção
                  </li>
                </ul>

                <p className="small mb-3" style={{ color: '#94a3b8' }}>
                  Ao acessar, você concorda com o nosso{' '}
                  <Link to="/site/terms" className="text-danger">
                    Código de Conduta e Ética
                  </Link>{' '}
                  e nossa{' '}
                  <Link to="/site/privacy" className="text-danger">
                    Política de Privacidade
                  </Link>
                  .
                </p>

                <button
                  type="button"
                  className="btn btn-primary w-100 py-2"
                  onClick={handleGoogleSignIn}
                  disabled={loading}
                >
                  <i className="fab fa-google me-2" />
                  {loading ? 'Conectando...' : 'Continuar com Conta Google'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
