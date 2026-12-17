import { useEffect, useState } from 'preact/hooks';
import { api, saveProfile } from './api';
import { ImageField, TextAreaField, TextField } from './fields';
import type { ProfileData } from './types';

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : '操作失败';
}

export default function ProfileSection({ store }: { store: 'local' | 'github' }) {
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await api<{ profile: ProfileData }>('profile/');
        if (!cancelled) setProfile(data.profile);
      } catch (error) {
        if (!cancelled) setNotice({ kind: 'error', text: errorText(error) });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  function patch(values: Partial<ProfileData>) {
    setProfile((current) => (current ? { ...current, ...values } : current));
  }

  function patchIntro(values: Partial<ProfileData['intro']>) {
    setProfile((current) => (current ? { ...current, intro: { ...current.intro, ...values } } : current));
  }

  async function save() {
    if (!profile || saving) return;
    setSaving(true);
    setNotice(null);
    try {
      const data = await saveProfile(profile);
      setProfile(data.profile);
      setNotice({
        kind: 'ok',
        text:
          store === 'github'
            ? '个人资料已保存，已提交到 GitHub，等自动构建完成后前台更新'
            : '个人资料已保存',
      });
    } catch (error) {
      setNotice({ kind: 'error', text: errorText(error) });
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <div class="admin-loading">读取个人资料中…</div>;
  if (!profile) {
    return (
      <section class="admin-section">
        <div class="admin-empty">
          <p>{notice?.text ?? '个人资料读取失败'}</p>
        </div>
      </section>
    );
  }

  return (
    <section class="admin-section" aria-label="个人资料">
      <div class="section-head">
        <div>
          <h1>个人资料</h1>
          <p class="admin-subtitle">首页、关于页和阅读页共用的名字、简介、照片、便签与联系方式。</p>
        </div>
        <button type="button" class="btn btn--primary" disabled={saving} onClick={() => void save()}>
          {saving ? '保存中…' : '保存个人资料'}
        </button>
      </div>

      {notice && <div class={`admin-notice admin-notice--${notice.kind}`}>{notice.text}</div>}

      <form
        class="editor-card"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <h2 class="form-section-title">基本信息</h2>
        <div class="form-grid">
          <TextField label="名字" name="profile-name" value={profile.name} onChange={(name) => patch({ name })} required />
          <TextField label="职业" name="profile-role" value={profile.role} onChange={(role) => patch({ role })} />
          <TextField label="一句话简介" name="profile-tagline" value={profile.tagline} onChange={(tagline) => patch({ tagline })} />
          <TextField label="城市" name="profile-city" value={profile.city} onChange={(city) => patch({ city })} />
          <TextField label="邮箱" name="profile-email" type="email" value={profile.email} onChange={(email) => patch({ email })} required />
          <TextField label="GitHub 链接" name="profile-github" type="url" value={profile.github} onChange={(github) => patch({ github })} />
          <TextAreaField
            label="站点描述"
            name="profile-description"
            value={profile.description}
            onChange={(description) => patch({ description })}
            wide
            rows={2}
            hint="用于页面 meta description 和 RSS 描述。"
          />
        </div>

        <h2 class="form-section-title">照片</h2>
        <div class="form-grid">
          <ImageField
            label="个人照片"
            value=""
            onChange={() => {}}
            kind="profile"
            square
            hint="上传后会立即替换站点照片。"
          />
        </div>

        <h2 class="form-section-title">首页介绍</h2>
        <div class="form-grid">
          <TextField label="介绍前半句" name="profile-intro-before" value={profile.intro.before} onChange={(before) => patchIntro({ before })} />
          <TextField
            label="荧光笔高亮文字"
            name="profile-intro-highlight"
            value={profile.intro.highlight}
            onChange={(highlight) => patchIntro({ highlight })}
            required
          />
          <TextField
            label="介绍后半句"
            name="profile-intro-after"
            value={profile.intro.after}
            onChange={(after) => patchIntro({ after })}
            wide
          />
          <TextAreaField
            label="关于我简介"
            name="profile-about-lead"
            value={profile.aboutLead}
            onChange={(aboutLead) => patch({ aboutLead })}
            wide
            rows={3}
          />
        </div>

        <h2 class="form-section-title">便签</h2>
        <p class="form-section-hint">首页便签点击时轮流显示；一条便签里的换行会保留。</p>
        <div class="repeat-list">
          {profile.stickyNotes.length === 0 && <p class="empty-inline">还没有便签。</p>}
          {profile.stickyNotes.map((note, index) => (
            <div class="repeat-row" key={index}>
              <TextAreaField
                label={`便签 ${index + 1}`}
                name={`profile-note-${index}`}
                value={note}
                onChange={(value) =>
                  patch({ stickyNotes: profile.stickyNotes.map((item, itemIndex) => (itemIndex === index ? value : item)) })
                }
                rows={2}
                wide
              />
              <button
                type="button"
                class="btn btn--small btn--ghost repeat-row__remove"
                onClick={() => patch({ stickyNotes: profile.stickyNotes.filter((_, itemIndex) => itemIndex !== index) })}
              >
                移除
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          class="btn btn--small"
          disabled={profile.stickyNotes.length >= 8}
          onClick={() => patch({ stickyNotes: [...profile.stickyNotes, ''] })}
        >
          添加便签
        </button>

        <div class="form-actions">
          <button type="submit" class="btn btn--primary" disabled={saving}>
            {saving ? '保存中…' : '保存个人资料'}
          </button>
        </div>
      </form>
    </section>
  );
}
