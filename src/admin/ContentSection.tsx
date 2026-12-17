import { useEffect, useMemo, useState } from 'preact/hooks';
import { ApiError, api } from './api';
import { contentConfig, formFromEntry, payloadFromForm, type FieldConfig } from './contentConfig';
import {
  CheckboxField,
  GalleryField,
  ImageField,
  MarkdownEditor,
  TextAreaField,
  TextField,
} from './fields';
import type { ContentKind, EntrySummary, GalleryImage } from './types';

interface ItemResponse {
  item: {
    slug: string;
    data: Record<string, unknown>;
    body: string;
  };
}

interface ListResponse {
  items: EntrySummary[];
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : '操作失败';
}

export default function ContentSection({ kind, store }: { kind: ContentKind; store: 'local' | 'github' }) {
  const config = contentConfig[kind];
  const [items, setItems] = useState<EntrySummary[]>([]);
  const [listState, setListState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [listError, setListError] = useState('');
  const [query, setQuery] = useState('');
  const [view, setView] = useState<'list' | 'editor'>('list');
  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const [form, setForm] = useState<Record<string, unknown>>({});
  const [entryLoading, setEntryLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  function doneText(text: string): string {
    return store === 'github' ? `${text}，已提交到 GitHub，等自动构建完成后前台更新` : text;
  }

  async function refreshList(force = false): Promise<void> {
    if (force) setRefreshing(true);
    else setListState('loading');
    setListError('');
    try {
      const data = await api<ListResponse>(`${config.resource}/${force ? '?refresh=1' : ''}`);
      setItems(data.items);
      setListState('ready');
    } catch (error) {
      setListError(errorText(error));
      if (!force) setListState('error');
    } finally {
      if (force) setRefreshing(false);
    }
  }

  useEffect(() => {
    void refreshList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind]);

  const visibleItems = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    if (!keyword) return items;
    return items.filter((item) => `${item.title} ${item.slug}`.toLowerCase().includes(keyword));
  }, [items, query]);

  function setField(name: string, value: unknown) {
    setForm((current) => ({ ...current, [name]: value }));
  }

  function startNew() {
    const defaults = config.defaults;
    const fresh: Record<string, unknown> = { ...defaults };
    if (Array.isArray(defaults.gallery)) fresh.gallery = [];
    setForm(fresh);
    setEditingSlug(null);
    setView('editor');
    setNotice(null);
  }

  async function startEdit(slug: string) {
    setView('editor');
    setEntryLoading(true);
    setNotice(null);
    setForm({});
    try {
      const data = await api<ItemResponse>(`${config.resource}/${slug}/`);
      const next = formFromEntry(kind, data.item.data);
      next.body = data.item.body;
      next.slug = data.item.slug;
      setForm(next);
      setEditingSlug(slug);
    } catch (error) {
      setNotice({ kind: 'error', text: errorText(error) });
      setView('list');
    } finally {
      setEntryLoading(false);
    }
  }

  async function save() {
    if (saving) return;
    setSaving(true);
    setNotice(null);
    const isNew = editingSlug === null;
    const slug = String(form.slug ?? '').trim();
    const payload = payloadFromForm(kind, form);
    try {
      if (isNew) {
        if (!slug) throw new ApiError('请填写 slug', 400);
        await api<ItemResponse>(`${config.resource}/`, { method: 'POST', body: { ...payload, slug } });
        setNotice({ kind: 'ok', text: doneText(`${config.singular}已创建，已回到列表`) });
        setView('list');
      } else {
        await api<ItemResponse>(`${config.resource}/${editingSlug}/`, { method: 'PUT', body: payload });
        setNotice({ kind: 'ok', text: doneText('已保存') });
        const data = await api<ItemResponse>(`${config.resource}/${editingSlug}/`);
        const next = formFromEntry(kind, data.item.data);
        next.body = data.item.body;
        next.slug = data.item.slug;
        setForm(next);
      }
      await refreshList();
    } catch (error) {
      setNotice({ kind: 'error', text: errorText(error) });
    } finally {
      setSaving(false);
    }
  }

  async function remove(item: EntrySummary) {
    if (!window.confirm(`确定删除「${item.title || item.slug}」吗？删除后不可恢复。`)) return;
    try {
      await api<{ ok: true }>(`${config.resource}/${item.slug}/`, { method: 'DELETE' });
      setNotice({ kind: 'ok', text: doneText('已删除') });
      await refreshList();
    } catch (error) {
      setNotice({ kind: 'error', text: errorText(error) });
    }
  }

  const uploadSlug = editingSlug ?? String(form.slug ?? '').trim();

  function renderField(field: FieldConfig) {
    const value = form[field.name];
    if (field.type === 'slug') {
      if (editingSlug !== null) {
        return (
          <div class="field field--wide" key={field.name}>
            <span class="field__label">Slug</span>
            <div class="slug-lock">
              <span>{String(value ?? editingSlug)}</span>
              <span class="field__hint">创建后不可修改</span>
            </div>
          </div>
        );
      }
      return (
        <TextField
          key={field.name}
          label={field.label}
          name={`${kind}-${field.name}`}
          value={String(value ?? '')}
          onChange={(next) => setField(field.name, next)}
          placeholder={field.placeholder}
          hint={field.hint}
          required={field.required}
        />
      );
    }
    if (field.type === 'markdown') {
      return (
        <MarkdownEditor
          key={field.name}
          label={field.label}
          value={String(value ?? '')}
          onChange={(next) => setField(field.name, next)}
          hint={field.hint}
        />
      );
    }
    if (field.type === 'gallery') {
      return (
        <GalleryField
          key={field.name}
          label={field.label}
          value={Array.isArray(value) ? (value as GalleryImage[]) : []}
          onChange={(next) => setField(field.name, next)}
          kind={kind}
          slug={uploadSlug}
          hint={field.hint}
        />
      );
    }
    if (field.type === 'image') {
      return (
        <ImageField
          key={field.name}
          label={field.label}
          value={String(value ?? '')}
          onChange={(next) => setField(field.name, next)}
          kind={kind}
          slug={uploadSlug}
          hint={field.hint}
        />
      );
    }
    if (field.type === 'checkbox') {
      return (
        <CheckboxField
          key={field.name}
          label={field.label}
          checked={Boolean(value)}
          onChange={(next) => setField(field.name, next)}
          hint={field.hint}
        />
      );
    }
    if (field.type === 'textarea') {
      return (
        <TextAreaField
          key={field.name}
          label={field.label}
          name={`${kind}-${field.name}`}
          value={String(value ?? '')}
          onChange={(next) => setField(field.name, next)}
          placeholder={field.placeholder}
          hint={field.hint}
          required={field.required}
          wide={field.wide}
          rows={field.rows}
        />
      );
    }
    return (
      <TextField
        key={field.name}
        label={field.label}
        name={`${kind}-${field.name}`}
        value={String(value ?? '')}
        onChange={(next) => setField(field.name, next)}
        type={field.type === 'url' ? 'url' : field.type === 'date' ? 'date' : 'text'}
        placeholder={field.placeholder}
        hint={field.hint}
        required={field.required}
        wide={field.wide}
      />
    );
  }

  if (view === 'editor') {
    return (
      <section class="admin-section" aria-label={`${config.singular}编辑`}>
        <div class="editor-head">
          <button type="button" class="btn btn--ghost" onClick={() => setView('list')}>
            ← 返回{config.singular}列表
          </button>
          <div>
            <h1>{editingSlug === null ? `新建${config.singular}` : `编辑${config.singular}`}</h1>
            <p class="admin-subtitle">{config.description}</p>
          </div>
        </div>

        {notice && <div class={`admin-notice admin-notice--${notice.kind}`}>{notice.text}</div>}

        {entryLoading ? (
          <div class="admin-loading">读取内容中…</div>
        ) : (
          <form
            class="editor-card"
            onSubmit={(event) => {
              event.preventDefault();
              void save();
            }}
          >
            <div class="form-grid">{config.fields.map(renderField)}</div>
            <div class="form-actions">
              <button type="button" class="btn btn--ghost" onClick={() => setView('list')}>
                取消
              </button>
              <button type="submit" class="btn btn--primary" disabled={saving}>
                {saving ? '保存中…' : editingSlug === null ? `创建${config.singular}` : '保存修改'}
              </button>
            </div>
          </form>
        )}
      </section>
    );
  }

  return (
    <section class="admin-section" aria-label={`${config.singular}列表`}>
      <div class="section-head">
        <div>
          <h1>{config.singular}</h1>
          <p class="admin-subtitle">{config.description}</p>
        </div>
        <button type="button" class="btn btn--primary" onClick={startNew}>
          ＋ {config.newLabel}
        </button>
      </div>

      {notice && <div class={`admin-notice admin-notice--${notice.kind}`}>{notice.text}</div>}

      <div class="list-toolbar">
        <input
          class="input list-search"
          type="search"
          value={query}
          placeholder={`搜索${config.singular}标题或 slug`}
          aria-label={`搜索${config.singular}`}
          onInput={(event) => setQuery((event.currentTarget as HTMLInputElement).value)}
        />
        <span class="list-count">
          {visibleItems.length} / {items.length} {kind === 'blog' ? '篇' : '个'}
        </span>
        <button
          type="button"
          class="btn btn--small btn--ghost list-refresh"
          disabled={refreshing}
          onClick={() => void refreshList(true)}
        >
          {refreshing ? '刷新中…' : '刷新'}
        </button>
      </div>

      {listState === 'loading' && <div class="admin-loading">读取列表中…</div>}
      {listState === 'error' && (
        <div class="admin-empty">
          <p>{listError}</p>
          <button type="button" class="btn btn--small" onClick={() => void refreshList()}>
            重试
          </button>
        </div>
      )}
      {listState === 'ready' && visibleItems.length === 0 && (
        <div class="admin-empty">
          <p>{query ? '没有匹配的内容。' : `还没有${config.singular}。`}</p>
        </div>
      )}
      {listState === 'ready' && visibleItems.length > 0 && (
        <div class="item-list">
          {visibleItems.map((item) => (
            <article class="item-row" key={item.slug}>
              <div class="item-row__main">
                <h3 class="item-row__title">{item.title || '（未命名）'}</h3>
                <p class="item-row__meta">
                  <span>{item.date || '未填写日期'}</span>
                  {kind === 'blog' && <span>{item.category || '未分类'}</span>}
                  {kind === 'work' && item.status && <span>{item.status}</span>}
                  <span class="item-row__slug">{item.slug}</span>
                </p>
                {item.tags.length > 0 && (
                  <p class="item-row__tags">{item.tags.map((tag) => `#${tag}`).join('  ')}</p>
                )}
              </div>
              <div class="item-row__actions">
                {item.draft && <span class="badge badge--draft">草稿</span>}
                <button type="button" class="btn btn--small" onClick={() => void startEdit(item.slug)}>
                  编辑
                </button>
                <button type="button" class="btn btn--small btn--danger-ghost" onClick={() => void remove(item)}>
                  删除
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
