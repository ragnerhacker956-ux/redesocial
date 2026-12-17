import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { formatReadableError, LIMITS, SOLVEX_LOGO, USERNAME_PATTERN } from '../lib/validation';
import type { Gender } from '../types/solvex';

interface LoginPageProps {
  initialMode?: 'login' | 'register';
}

export const LoginPage: React.FC<LoginPageProps> = ({ initialMode = 'login' }) => {
  const navigate = useNavigate();
  const {
    signInWithGoogle,
    signInWithEmail,
    registerWithEmailAccount,
    resendConfirmationEmail,
    sendPasswordReset,
    completePasswordRecovery,
    googleAuthEnabled,
    isPasswordRecovery,
  } = useAuth();

  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingConfirmationEmail, setPendingConfirmationEmail] = useState<string | null>(null);

  // Login form state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Password recovery state
  const [recoveryPassword, setRecoveryPassword] = useState('');
  const [recoveryConfirm, setRecoveryConfirm] = useState('');

  // Register form state
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [username, setUsername] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [gender, setGender] = useState<Gender>('other');
  const [birthdate, setBirthdate] = useState('');
  const [bio, setBio] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);

  useEffect(() => {
    setMode(initialMode);
    setError(null);
    setNotice(null);
  }, [initialMode]);

  const switchMode = (nextMode: 'login' | 'register') => {
    setMode(nextMode);
    setError(null);
    setNotice(null);
    navigate(nextMode === 'register' ? '/register' : '/login', { replace: true });
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setNotice(null);
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!loginEmail.trim() || !loginPassword) {
      setError('Preencha seu e-mail e sua senha para entrar.');
      return;
    }

    setLoading(true);
    try {
      await signInWithEmail(loginEmail, loginPassword);
      navigate('/home', { replace: true });
    } catch (err) {
      const msg = formatReadableError(err);
      setError(msg);
      if (msg.toLowerCase().includes('confirmado')) {
        setPendingConfirmationEmail(loginEmail.trim());
      }
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    setError(null);
    setNotice(null);
    if (!loginEmail.trim()) {
      setError('Digite seu e-mail no campo abaixo para receber o link de redefinição de senha.');
      return;
    }
    setLoading(true);
    try {
      await sendPasswordReset(loginEmail);
      setNotice(
        `Enviamos um link de redefinição de senha para ${loginEmail.trim()}. Verifique sua caixa de entrada ou spam.`
      );
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleResendConfirmation = async () => {
    if (!pendingConfirmationEmail) return;
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      await resendConfirmationEmail(pendingConfirmationEmail);
      setNotice(
        `Reenviamos o e-mail de confirmação para ${pendingConfirmationEmail}. Confirme pelo link para acessar sua conta.`
      );
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleRecoverySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (recoveryPassword.length < 6) {
      setError('A nova senha deve ter no mínimo 6 caracteres.');
      return;
    }
    if (recoveryPassword !== recoveryConfirm) {
      setError('As senhas digitadas não conferem.');
      return;
    }
    setLoading(true);
    try {
      await completePasswordRecovery(recoveryPassword);
      setRecoveryPassword('');
      setRecoveryConfirm('');
      setNotice('Senha atualizada com sucesso! Você já pode entrar na sua conta.');
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const cleanUsername = username.trim();
    if (!USERNAME_PATTERN.test(cleanUsername)) {
      setError(
        'O usuário (@handle) deve ter entre 3 e 32 caracteres usando apenas letras, números, "_" ou "-".'
      );
      return;
    }
    if (regPassword.length < 6) {
      setError('A senha deve ter no mínimo 6 caracteres.');
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setError('As senhas digitadas não conferem.');
      return;
    }

    setLoading(true);
    try {
      const result = await registerWithEmailAccount({
        firstName,
        lastName,
        username: cleanUsername,
        specialty,
        gender,
        birthdate,
        bio,
        email: regEmail,
        password: regPassword,
      });
      if (!result.needsEmailConfirmation) {
        navigate('/home', { replace: true });
      } else {
        setPendingConfirmationEmail(result.email);
        setLoginEmail(result.email);
        setMode('login');
        setNotice(
          `Conta criada! Enviamos um link de confirmação para ${result.email}. Confirme seu e-mail para liberar o acesso.`
        );
      }
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setLoading(false);
    }
  };

  const isBusy = loading || googleLoading;

  return (
    <section className="sx-hero py-4 py-sm-5">
      <div className="container">
        <div className="row justify-content-center">
          <div className={mode === 'register' ? 'col-lg-7 col-md-10' : 'col-lg-5 col-md-8'}>
            <div className="sx-card">
              <div className="sx-card-body p-3 p-sm-4">
                <div className="text-center mb-4">
                  <img
                    src={SOLVEX_LOGO}
                    alt="Solvex Cybersecurity"
                    decoding="async"
                    fetchPriority="high"
                    style={{ maxWidth: 'min(220px, 68vw)', width: '100%', height: 'auto' }}
                    referrerPolicy="no-referrer"
                  />
                  <h2 className="h4 mt-3 mb-1">
                    {isPasswordRecovery
                      ? 'Definir Nova Senha'
                      : mode === 'login'
                      ? 'Entrar na Solvex'
                      : 'Criar Nova Conta'}
                  </h2>
                  <p className="small mb-0" style={{ color: '#94a3b8' }}>
                    {isPasswordRecovery
                      ? 'Escolha uma nova senha para sua conta'
                      : mode === 'login'
                      ? 'Acesse sua conta com e-mail e senha'
                      : 'Preencha o formulário abaixo para criar seu perfil de pesquisador'}
                  </p>
                </div>

                {!isPasswordRecovery && (
                  <div
                    className="d-grid gap-2 mb-4"
                    style={{ gridTemplateColumns: '1fr 1fr' }}
                    role="tablist"
                    aria-label="Modo de autenticação"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mode === 'login'}
                      className={`btn ${mode === 'login' ? 'btn-primary' : 'btn-secondary'} py-2 fw-semibold`}
                      onClick={() => switchMode('login')}
                      disabled={isBusy}
                    >
                      <i className="fa fa-right-to-bracket me-2" />
                      Entrar
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mode === 'register'}
                      className={`btn ${mode === 'register' ? 'btn-primary' : 'btn-secondary'} py-2 fw-semibold`}
                      onClick={() => switchMode('register')}
                      disabled={isBusy}
                    >
                      <i className="fa fa-user-plus me-2" />
                      Criar Conta
                    </button>
                  </div>
                )}

                {error && (
                  <div className="alert alert-danger py-2 small mb-3">
                    <i className="fa fa-triangle-exclamation me-2" />
                    {error}
                  </div>
                )}

                {notice && (
                  <div className="alert alert-success py-2 small mb-3">
                    <i className="fa fa-circle-check me-2" />
                    {notice}
                  </div>
                )}

                {pendingConfirmationEmail && (
                  <div className="d-flex justify-content-between align-items-center gap-2 mb-3 small">
                    <span style={{ color: '#94a3b8' }}>Não recebeu o e-mail?</span>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={handleResendConfirmation}
                      disabled={isBusy}
                    >
                      Reenviar confirmação
                    </button>
                  </div>
                )}

                {isPasswordRecovery ? (
                  <form onSubmit={handleRecoverySubmit}>
                    <div className="mb-3">
                      <label htmlFor="recovery-pass" className="form-label small text-secondary">
                        Nova senha (mín. 6 caracteres)
                      </label>
                      <input
                        id="recovery-pass"
                        type="password"
                        className="form-control"
                        minLength={6}
                        value={recoveryPassword}
                        onChange={(e) => setRecoveryPassword(e.target.value)}
                        required
                      />
                    </div>
                    <div className="mb-3">
                      <label htmlFor="recovery-confirm" className="form-label small text-secondary">
                        Confirmar nova senha
                      </label>
                      <input
                        id="recovery-confirm"
                        type="password"
                        className="form-control"
                        minLength={6}
                        value={recoveryConfirm}
                        onChange={(e) => setRecoveryConfirm(e.target.value)}
                        required
                      />
                    </div>
                    <button
                      type="submit"
                      className="btn btn-primary w-100 py-2 fw-semibold"
                      disabled={isBusy}
                    >
                      {loading ? 'Salvando...' : 'Atualizar Senha'}
                    </button>
                  </form>
                ) : mode === 'login' ? (
                  <form onSubmit={handleEmailLogin}>
                    <div className="mb-3">
                      <label htmlFor="login-email" className="form-label small text-secondary">
                        E-mail
                      </label>
                      <input
                        id="login-email"
                        type="email"
                        className="form-control"
                        placeholder="seu@email.com"
                        autoComplete="email"
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        required
                      />
                    </div>

                    <div className="mb-2">
                      <div className="d-flex justify-content-between align-items-center mb-1">
                        <label htmlFor="login-password" className="form-label small text-secondary mb-0">
                          Senha
                        </label>
                        <button
                          type="button"
                          className="btn btn-link btn-sm p-0 text-danger text-decoration-none"
                          onClick={handleForgotPassword}
                          disabled={isBusy}
                        >
                          Esqueci minha senha
                        </button>
                      </div>
                      <div className="input-group">
                        <input
                          id="login-password"
                          type={showLoginPassword ? 'text' : 'password'}
                          className="form-control"
                          placeholder="Digite sua senha"
                          autoComplete="current-password"
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          required
                        />
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={() => setShowLoginPassword((prev) => !prev)}
                          aria-label={showLoginPassword ? 'Ocultar senha' : 'Mostrar senha'}
                        >
                          <i className={`fa ${showLoginPassword ? 'fa-eye-slash' : 'fa-eye'}`} />
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      className="btn btn-primary w-100 py-2 mt-3 fw-semibold"
                      disabled={isBusy}
                    >
                      <i className="fa fa-right-to-bracket me-2" />
                      {loading ? 'Entrando...' : 'Entrar na Conta'}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleRegisterSubmit}>
                    <div className="row g-3 mb-3">
                      <div className="col-sm-6">
                        <label htmlFor="reg-first-name" className="form-label small text-secondary">
                          Nome *
                        </label>
                        <input
                          id="reg-first-name"
                          type="text"
                          className="form-control"
                          placeholder="Seu nome"
                          autoComplete="given-name"
                          maxLength={LIMITS.FIRST_NAME_MAX}
                          value={firstName}
                          onChange={(e) => setFirstName(e.target.value)}
                          required
                        />
                      </div>
                      <div className="col-sm-6">
                        <label htmlFor="reg-last-name" className="form-label small text-secondary">
                          Sobrenome *
                        </label>
                        <input
                          id="reg-last-name"
                          type="text"
                          className="form-control"
                          placeholder="Seu sobrenome"
                          autoComplete="family-name"
                          maxLength={LIMITS.LAST_NAME_MAX}
                          value={lastName}
                          onChange={(e) => setLastName(e.target.value)}
                          required
                        />
                      </div>
                    </div>

                    <div className="row g-3 mb-3">
                      <div className="col-sm-6">
                        <label htmlFor="reg-username" className="form-label small text-secondary">
                          Usuário (@handle único) *
                        </label>
                        <input
                          id="reg-username"
                          type="text"
                          className="form-control sx-mono"
                          placeholder="ex: cyber_hunter"
                          autoComplete="username"
                          minLength={3}
                          maxLength={32}
                          pattern="^[a-zA-Z0-9_\-]+$"
                          value={username}
                          onChange={(e) => setUsername(e.target.value.replace(/\s+/g, ''))}
                          required
                        />
                        <div className="form-text text-secondary" style={{ fontSize: 11 }}>
                          3 a 32 caracteres: letras, números, _ ou -
                        </div>
                      </div>
                      <div className="col-sm-6">
                        <label htmlFor="reg-specialty" className="form-label small text-secondary">
                          Especialidade
                        </label>
                        <input
                          id="reg-specialty"
                          type="text"
                          className="form-control"
                          placeholder="Ex: Pentester Web · AppSec"
                          maxLength={LIMITS.SPECIALTY_MAX}
                          value={specialty}
                          onChange={(e) => setSpecialty(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="mb-3">
                      <label htmlFor="reg-email" className="form-label small text-secondary">
                        E-mail *
                      </label>
                      <input
                        id="reg-email"
                        type="email"
                        className="form-control"
                        placeholder="pesquisador@dominio.com"
                        autoComplete="email"
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        required
                      />
                    </div>

                    <div className="row g-3 mb-3">
                      <div className="col-sm-6">
                        <label htmlFor="reg-password" className="form-label small text-secondary">
                          Senha (mín. 6 caracteres) *
                        </label>
                        <div className="input-group">
                          <input
                            id="reg-password"
                            type={showRegPassword ? 'text' : 'password'}
                            className="form-control"
                            placeholder="Crie uma senha forte"
                            autoComplete="new-password"
                            minLength={6}
                            value={regPassword}
                            onChange={(e) => setRegPassword(e.target.value)}
                            required
                          />
                          <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={() => setShowRegPassword((prev) => !prev)}
                            aria-label={showRegPassword ? 'Ocultar senha' : 'Mostrar senha'}
                          >
                            <i className={`fa ${showRegPassword ? 'fa-eye-slash' : 'fa-eye'}`} />
                          </button>
                        </div>
                      </div>
                      <div className="col-sm-6">
                        <label
                          htmlFor="reg-confirm-password"
                          className="form-label small text-secondary"
                        >
                          Confirmar Senha *
                        </label>
                        <input
                          id="reg-confirm-password"
                          type={showRegPassword ? 'text' : 'password'}
                          className="form-control"
                          placeholder="Repita a senha"
                          autoComplete="new-password"
                          minLength={6}
                          value={regConfirmPassword}
                          onChange={(e) => setRegConfirmPassword(e.target.value)}
                          required
                        />
                      </div>
                    </div>

                    <div className="row g-3 mb-3">
                      <div className="col-sm-6">
                        <label htmlFor="reg-birthdate" className="form-label small text-secondary">
                          Data de Nascimento
                        </label>
                        <input
                          id="reg-birthdate"
                          type="date"
                          className="form-control"
                          value={birthdate}
                          onChange={(e) => setBirthdate(e.target.value)}
                        />
                      </div>
                      <div className="col-sm-6">
                        <label htmlFor="reg-gender" className="form-label small text-secondary">
                          Gênero
                        </label>
                        <select
                          id="reg-gender"
                          className="form-select"
                          value={gender}
                          onChange={(e) => setGender(e.target.value as Gender)}
                        >
                          <option value="male">Masculino</option>
                          <option value="female">Feminino</option>
                          <option value="other">Outro</option>
                        </select>
                      </div>
                    </div>

                    <div className="mb-3">
                      <label htmlFor="reg-bio" className="form-label small text-secondary">
                        Biografia Técnica (opcional)
                      </label>
                      <textarea
                        id="reg-bio"
                        className="form-control"
                        rows={2}
                        maxLength={LIMITS.BIO_MAX}
                        placeholder="Áreas de pesquisa, linguagens, certificações ou CTFs..."
                        value={bio}
                        onChange={(e) => setBio(e.target.value)}
                      />
                    </div>

                    <p className="small mb-3" style={{ color: '#94a3b8' }}>
                      Ao criar sua conta, você concorda com o{' '}
                      <Link to="/site/terms" className="text-danger">
                        Código de Conduta e Ética
                      </Link>{' '}
                      e a{' '}
                      <Link to="/site/privacy" className="text-danger">
                        Política de Privacidade
                      </Link>
                      .
                    </p>

                    <button
                      type="submit"
                      className="btn btn-primary w-100 py-2 fw-semibold"
                      disabled={isBusy}
                    >
                      <i className="fa fa-user-plus me-2" />
                      {loading ? 'Criando conta...' : 'Criar Conta e Entrar'}
                    </button>
                  </form>
                )}

                {googleAuthEnabled && !isPasswordRecovery && (
                  <>
                    <div className="d-flex align-items-center my-3">
                      <div className="flex-grow-1 border-bottom border-secondary border-opacity-25" />
                      <span className="px-3 small text-secondary">ou</span>
                      <div className="flex-grow-1 border-bottom border-secondary border-opacity-25" />
                    </div>

                    <button
                      type="button"
                      className="btn btn-secondary w-100 py-2 mb-3"
                      onClick={handleGoogleSignIn}
                      disabled={isBusy}
                    >
                      <i className="fab fa-google me-2" />
                      {googleLoading
                        ? 'Conectando...'
                        : mode === 'login'
                        ? 'Entrar com Google'
                        : 'Cadastrar com Google'}
                    </button>
                  </>
                )}

                <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 small mt-3">
                  {mode === 'login' ? (
                    <button
                      type="button"
                      className="btn btn-link btn-sm p-0 text-light text-decoration-none"
                      onClick={() => switchMode('register')}
                    >
                      Não tem conta? <span className="text-danger fw-semibold">Criar agora</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-link btn-sm p-0 text-light text-decoration-none"
                      onClick={() => switchMode('login')}
                    >
                      Já possui conta? <span className="text-danger fw-semibold">Entrar</span>
                    </button>
                  )}
                  <Link to="/" className="text-secondary text-decoration-none">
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
