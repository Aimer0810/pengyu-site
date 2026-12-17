import { useState } from 'preact/hooks';
import { api } from './api';

export default function LoginPanel({
  configured,
  onSuccess,
}: {
  configured: boolean;
  onSuccess: () => void | Promise<void>;
}) {
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: Event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await api<{ ok: true }>('login/', { method: 'POST', body: { username, password } });
      await onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : '登录失败');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main class="login-shell">
      <section class="login-card" aria-labelledby="login-title">
        <div class="login-brand">
          <span class="login-brand__mark" aria-hidden="true">彭</span>
          <div>
            <p class="login-brand__kicker">工作台</p>
            <p class="login-brand__name">内容后台</p>
          </div>
        </div>
        <h1 id="login-title">登录后台</h1>
        <p class="login-lead">文章、作品和个人资料都在这里改。本地默认使用文件模式，部署后可以切到 GitHub 模式。</p>
        {!configured && (
          <p class="login-warning">
            后台账号还没有配置：请先在 <code>.env</code> 或环境变量里设置 <code>ADMIN_PASSWORD</code> 和{' '}
            <code>ADMIN_SESSION_SECRET</code>。
          </p>
        )}
        <form onSubmit={submit}>
          <div class="field">
            <label class="field__label" for="login-username">用户名</label>
            <input
              id="login-username"
              class="input"
              type="text"
              name="username"
              autocomplete="username"
              value={username}
              required
              onInput={(event) => setUsername((event.currentTarget as HTMLInputElement).value)}
            />
          </div>
          <div class="field">
            <label class="field__label" for="login-password">密码</label>
            <input
              id="login-password"
              class="input"
              type="password"
              name="password"
              autocomplete="current-password"
              value={password}
              required
              onInput={(event) => setPassword((event.currentTarget as HTMLInputElement).value)}
            />
          </div>
          {error && <p class="login-error" role="alert">{error}</p>}
          <button type="submit" class="btn btn--primary login-submit" disabled={busy}>
            {busy ? '登录中…' : '进入后台'}
          </button>
        </form>
        <p class="login-hint">
          账号由 <code>ADMIN_USERNAME</code> 和 <code>ADMIN_PASSWORD</code> 决定；本地的值在项目根目录的 <code>.env</code> 里。
        </p>
      </section>
    </main>
  );
}
