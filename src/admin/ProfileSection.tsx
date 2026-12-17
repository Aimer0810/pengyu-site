import { useEffect, useState } from 'preact/hooks';
import { api, saveProfile } from './api';
import { ImageField, TextAreaField, TextField } from './fields';
import type { Experience, ProfileData } from './types';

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

  function patchPhoto(values: Partial<ProfileData['photo']>) {
    setProfile((current) => (current ? { ...current, photo: { ...current.photo, ...values } } : current));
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

  function updateExperience(index: number, values: Partial<Experience>) {
    setProfile((current) =>
      current
        ? {
            ...current,
            experiences: current.experiences.map((item, itemIndex) =>
              itemIndex === index ? { ...item, ...values } : item,
            ),
          }
        : current,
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
            hint="上传后会立即替换站点照片；alt 和照片说明改完记得保存。"
          />
          <TextField
            label="照片 alt"
            name="profile-photo-alt"
            value={profile.photo.alt}
            onChange={(alt) => patchPhoto({ alt })}
            required
          />
          <TextField
            label="照片说明（拍立得上的手写字）"
            name="profile-photo-caption"
            value={profile.photo.caption}
            onChange={(caption) => patchPhoto({ caption })}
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

        <h2 class="form-section-title">经历</h2>
        <div class="repeat-list">
          {profile.experiences.length === 0 && <p class="empty-inline">还没有经历。</p>}
          {profile.experiences.map((experience, index) => (
            <div class="repeat-row repeat-row--experience" key={index}>
              <div class="form-grid form-grid--nested">
                <TextField
                  label={`经历 ${index + 1} 的时间`}
                  name={`profile-exp-period-${index}`}
                  value={experience.period}
                  onChange={(period) => updateExperience(index, { period })}
                />
                <TextField
                  label={`经历 ${index + 1} 的标题`}
                  name={`profile-exp-title-${index}`}
                  value={experience.title}
                  onChange={(title) => updateExperience(index, { title })}
                />
                <TextAreaField
                  label={`经历 ${index + 1} 的描述`}
                  name={`profile-exp-desc-${index}`}
                  value={experience.description}
                  onChange={(description) => updateExperience(index, { description })}
                  wide
                  rows={2}
                />
              </div>
              <button
                type="button"
                class="btn btn--small btn--ghost repeat-row__remove"
                onClick={() => patch({ experiences: profile.experiences.filter((_, itemIndex) => itemIndex !== index) })}
              >
                移除
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          class="btn btn--small"
          disabled={profile.experiences.length >= 20}
          onClick={() => patch({ experiences: [...profile.experiences, { period: '', title: '', description: '' }] })}
        >
          添加经历
        </button>

        <h2 class="form-section-title">工具</h2>
        <div class="repeat-list">
          {profile.tools.length === 0 && <p class="empty-inline">还没有工具。</p>}
          {profile.tools.map((tool, index) => (
            <div class="repeat-row repeat-row--tool" key={index}>
              <TextField
                label={`工具 ${index + 1}`}
                name={`profile-tool-${index}`}
                value={tool}
                onChange={(value) => patch({ tools: profile.tools.map((item, itemIndex) => (itemIndex === index ? value : item)) })}
              />
              <button
                type="button"
                class="btn btn--small btn--ghost repeat-row__remove"
                onClick={() => patch({ tools: profile.tools.filter((_, itemIndex) => itemIndex !== index) })}
              >
                移除
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          class="btn btn--small"
          disabled={profile.tools.length >= 30}
          onClick={() => patch({ tools: [...profile.tools, ''] })}
        >
          添加工具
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
