import { useEffect, useState } from 'preact/hooks';
import { api, getSession } from './api';
import ContentSection from './ContentSection';
import LoginPanel from './LoginPanel';
import ProfileSection from './ProfileSection';
import type { SessionInfo } from './types';

type SectionId = 'articles' | 'works' | 'profile';

const sections: { id: SectionId; label: string; lead: string }[] = [
  { id: 'articles', label: '文章', lead: '写作与发布' },
  { id: 'works', label: '作品', lead: '项目与截图' },
  { id: 'profile', label: '个人资料', lead: '资料与设置' },
];

function sectionFromHash(): SectionId {
  if (typeof window === 'undefined') return 'articles';
  const hash = window.location.hash.replace(/^#/, '');
  return hash === 'works' || hash === 'profile' ? hash : 'articles';
}

export default function AdminApp() {
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [checking, setChecking] = useState(true);
  const [section, setSection] = useState<SectionId>(sectionFromHash);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    const sync = () => setSection(sectionFromHash());
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);

  function chooseSection(id: SectionId) {
    setSection(id);
    history.replaceState(null, '', `#${id}`);
  }

  async function loadSession() {
    try {
      const next = await getSession();
      setSession(next);
    } catch {
      setSession({ authenticated: false, username: null, store: 'local', configured: true });
    } finally {
      setChecking(false);
    }
  }

  useEffect(() => {
    void loadSession();
  }, []);

  if (checking) {
    return (
      <main class="login-shell">
        <div class="admin-loading">连接后台中…</div>
      </main>
    );
  }

  if (!session) return null;

  if (!session.authenticated) {
    return (
      <LoginPanel
        configured={session.configured}
        onSuccess={async () => {
          setChecking(true);
          await loadSession();
        }}
      />
    );
  }

  async function logout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await api<{ ok: true }>('logout/', { method: 'POST' });
    } catch {
      // The local session state should still end even if the request fails.
    } finally {
      setLoggingOut(false);
      setSession({ ...session!, authenticated: false, username: null });
    }
  }

  return (
    <div class="admin-app">
      <aside class="admin-sidebar">
        <div class="admin-brand">
          <span class="admin-brand__mark" aria-hidden="true">彭</span>
          <div>
            <p class="admin-brand__kicker">工作台</p>
            <p class="admin-brand__name">内容后台</p>
          </div>
        </div>

        <nav class="admin-nav" aria-label="后台导航">
          {sections.map((item) => (
            <button
              key={item.id}
              type="button"
              class={['admin-nav__item', section === item.id && 'is-active'].filter(Boolean).join(' ')}
              aria-current={section === item.id ? 'page' : undefined}
              onClick={() => chooseSection(item.id)}
            >
              <span class="admin-nav__label">{item.label}</span>
              <span class="admin-nav__lead">{item.lead}</span>
            </button>
          ))}
        </nav>

        <div class="admin-sidebar__foot">
          <p class="admin-storage">
            <span class="admin-dot" aria-hidden="true"></span>
            {session.store === 'github' ? 'GitHub 线上模式' : '本地文件模式'}
          </p>
          <a class="admin-site-link" href="/" target="_blank" rel="noopener">
            查看网站 <span aria-hidden="true">↗</span>
          </a>
          <div class="admin-account">
            <span class="admin-account__name">{session.username}</span>
            <button type="button" class="btn btn--small btn--sidebar" disabled={loggingOut} onClick={() => void logout()}>
              {loggingOut ? '退出中…' : '退出登录'}
            </button>
          </div>
        </div>
      </aside>

      <main class="admin-main">
        <div class="admin-content">
          {section === 'profile' ? (
            <ProfileSection key="profile" store={session.store} />
          ) : (
            <ContentSection key={section} kind={section === 'articles' ? 'blog' : 'work'} store={session.store} />
          )}
        </div>
      </main>
    </div>
  );
}
