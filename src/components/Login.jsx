import { useState } from 'react';
import { useAuth } from '../hooks/useAuth';

const ERROR_MESSAGES = {
  'auth/invalid-credential': 'E-mail ou senha incorretos.',
  'auth/invalid-email': 'E-mail inválido.',
  'auth/user-not-found': 'Não existe usuário com esse e-mail. Crie o usuário no console do Firebase.',
  'auth/wrong-password': 'Senha incorreta.',
  'auth/too-many-requests': 'Muitas tentativas. Aguarde um pouco e tente de novo.',
};

export default function Login() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await login(email.trim(), password);
    } catch (err) {
      setError(ERROR_MESSAGES[err.code] || 'Não foi possível entrar. Tente de novo.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-screen">
      <div className="login-box">
        <div className="login-title">Meu Financeiro</div>
        <div className="login-sub">Entre com o e-mail e senha cadastrados</div>
        <form onSubmit={handleSubmit}>
          <div className="form-row" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
            <div className="field">
              <label>E-mail</label>
              <input
                type="email" required autoFocus autoComplete="username"
                value={email} onChange={e => setEmail(e.target.value)}
              />
            </div>
            <div className="field">
              <label>Senha</label>
              <input
                type="password" required autoComplete="current-password"
                value={password} onChange={e => setPassword(e.target.value)}
              />
            </div>
            <button className="btn" type="submit" disabled={busy} style={{ marginTop: 4 }}>
              {busy ? 'Entrando…' : 'Entrar'}
            </button>
          </div>
        </form>
        <div className="login-error">{error}</div>
      </div>
    </div>
  );
}
