import type { ComponentChildren } from 'preact';
import { useMemo, useRef, useState } from 'preact/hooks';
import DOMPurify from 'dompurify';
import { marked } from 'marked';
import {
  contentMediaUrl,
  mediaUrl,
  uploadImage,
} from './api';
import type { GalleryImage } from './types';

export function Field({
  label,
  htmlFor,
  hint,
  required,
  wide,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  required?: boolean;
  wide?: boolean;
  children: ComponentChildren;
}) {
  return (
    <div class={['field', wide && 'field--wide'].filter(Boolean).join(' ')}>
      <label class="field__label" for={htmlFor}>
        {label}
        {required && <span class="field__required" aria-hidden="true"> *</span>}
      </label>
      {children}
      {hint && <p class="field__hint">{hint}</p>}
    </div>
  );
}

export function TextField({
  label,
  name,
  value,
  onChange,
  type = 'text',
  placeholder,
  hint,
  required,
  wide,
  autoComplete,
}: {
  label: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  type?: 'text' | 'url' | 'date' | 'email';
  placeholder?: string;
  hint?: string;
  required?: boolean;
  wide?: boolean;
  autoComplete?: string;
}) {
  const id = `admin-field-${name}`;
  return (
    <Field label={label} htmlFor={id} hint={hint} required={required} wide={wide}>
      <input
        id={id}
        class="input"
        type={type as any}
        value={value}
        placeholder={placeholder}
        required={required}
        autocomplete={autoComplete}
        onInput={(event) => onChange((event.currentTarget as HTMLInputElement).value)}
      />
    </Field>
  );
}

export function TextAreaField({
  label,
  name,
  value,
  onChange,
  placeholder,
  hint,
  required,
  wide,
  rows = 4,
}: {
  label: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  hint?: string;
  required?: boolean;
  wide?: boolean;
  rows?: number;
}) {
  const id = `admin-field-${name}`;
  return (
    <Field label={label} htmlFor={id} hint={hint} required={required} wide={wide}>
      <textarea
        id={id}
        class="input textarea"
        rows={rows}
        value={value}
        placeholder={placeholder}
        required={required}
        onInput={(event) => onChange((event.currentTarget as HTMLTextAreaElement).value)}
      />
    </Field>
  );
}

export function CheckboxField({
  label,
  checked,
  onChange,
  hint,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  hint?: string;
}) {
  return (
    <div class="field field--checkbox">
      <label class="checkbox">
        <input
          type="checkbox"
          checked={checked}
          onChange={(event) => onChange((event.currentTarget as HTMLInputElement).checked)}
        />
        <span>{label}</span>
      </label>
      {hint && <p class="field__hint">{hint}</p>}
    </div>
  );
}

export function MarkdownEditor({
  label,
  value,
  onChange,
  hint,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
}) {
  const html = useMemo(() => {
    try {
      const rendered = marked.parse(value || '', { async: false, gfm: true }) as string;
      return DOMPurify.sanitize(rendered);
    } catch {
      return '<p>预览生成失败</p>';
    }
  }, [value]);

  return (
    <div class="field field--wide">
      <label class="field__label">{label}</label>
      <div class="markdown-editor">
        <div class="markdown-editor__pane">
          <div class="markdown-editor__pane-label">Markdown</div>
          <textarea
            class="input textarea markdown-editor__textarea"
            aria-label={label}
            value={value}
            spellcheck={false}
            placeholder="在这里写正文，支持 Markdown。"
            onInput={(event) => onChange((event.currentTarget as HTMLTextAreaElement).value)}
          />
        </div>
        <div class="markdown-editor__pane">
          <div class="markdown-editor__pane-label">预览</div>
          <div class="markdown-preview" dangerouslySetInnerHTML={{ __html: html }} />
        </div>
      </div>
      {hint && <p class="field__hint">{hint}</p>}
    </div>
  );
}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_IMAGE_BYTES = 12 * 1024 * 1024;

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.readAsDataURL(file);
  });
}

export function ImageField({
  label,
  value,
  onChange,
  kind,
  slug,
  hint,
  square,
  compact,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  kind: 'blog' | 'work' | 'profile';
  slug?: string;
  hint?: string;
  square?: boolean;
  compact?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  const [previewFailed, setPreviewFailed] = useState(false);

  const isProfile = kind === 'profile';
  const slugOk = isProfile || SLUG_RE.test(slug ?? '');
  const url = isProfile
    ? mediaUrl('src/assets/profile-photo.webp', version)
    : value
      ? contentMediaUrl(kind, value, version)
      : '';

  async function onFile(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    setError('');
    if (file.size > MAX_IMAGE_BYTES) {
      setError('图片不能超过 12 MB');
      return;
    }
    setUploading(true);
    try {
      const dataUrl = await fileToDataUrl(file);
      const result = await uploadImage(kind, slug ?? '', dataUrl);
      if (!isProfile && result.path) onChange(result.path);
      setVersion(result.version ?? Date.now());
      setPreviewFailed(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : '上传失败');
    } finally {
      setUploading(false);
    }
  }

  return (
    <div class={['field', compact ? 'field--compact' : 'field--wide'].join(' ')}>
      <span class="field__label">{label}</span>
      <div class={['image-picker', square && 'image-picker--square'].filter(Boolean).join(' ')}>
        <div class={['image-picker__frame', previewFailed && 'image-picker__frame--failed'].filter(Boolean).join(' ')}>
          {url && !previewFailed ? (
            <img
              src={url}
              alt={`${label}预览`}
              onError={() => setPreviewFailed(true)}
            />
          ) : (
            <span>{isProfile ? '还没有照片' : '还没有图片'}</span>
          )}
          {uploading && <div class="image-picker__busy">上传中…</div>}
        </div>
        <div class="image-picker__side">
          <div class="image-picker__actions">
            <button
              type="button"
              class="btn btn--small"
              disabled={uploading || !slugOk}
              onClick={() => inputRef.current?.click()}
            >
              {uploading ? '上传中…' : isProfile ? '更换照片' : value ? '更换图片' : '上传图片'}
            </button>
            {!isProfile && value && (
              <button
                type="button"
                class="btn btn--small btn--ghost"
                disabled={uploading}
                onClick={() => {
                  onChange('');
                  setPreviewFailed(false);
                }}
              >
                移除
              </button>
            )}
          </div>
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
            hidden
            onChange={onFile}
          />
          {!slugOk && <p class="field__hint">先填写好 slug，再上传图片。</p>}
          {hint && <p class="field__hint">{hint}</p>}
          {isProfile && <p class="field__hint">会自动裁成 900×900 的方图。</p>}
          {error && <p class="field__error">{error}</p>}
        </div>
      </div>
    </div>
  );
}

export function GalleryField({
  label,
  value,
  onChange,
  kind,
  slug,
  hint,
}: {
  label: string;
  value: GalleryImage[];
  onChange: (value: GalleryImage[]) => void;
  kind: 'blog' | 'work';
  slug?: string;
  hint?: string;
}) {
  function update(index: number, patch: Partial<GalleryImage>) {
    onChange(value.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)));
  }

  return (
    <div class="field field--wide">
      <span class="field__label">{label}</span>
      {hint && <p class="field__hint">{hint}</p>}
      <div class="gallery-editor">
        {value.length === 0 && <p class="empty-inline">还没有截图。</p>}
        {value.map((item, index) => (
          <div class="gallery-editor__row" key={index}>
            <ImageField
              label={`截图 ${index + 1}`}
              value={item.src}
              onChange={(src) => update(index, { src })}
              kind={kind}
              slug={slug}
              compact
            />
            <div class="field gallery-editor__alt">
              <label class="field__label" for={`gallery-alt-${index}`}>截图 {index + 1} 的 alt</label>
              <input
                id={`gallery-alt-${index}`}
                class="input"
                type="text"
                value={item.alt}
                placeholder="描述截图里的内容"
                onInput={(event) => update(index, { alt: (event.currentTarget as HTMLInputElement).value })}
              />
            </div>
            <button
              type="button"
              class="btn btn--small btn--ghost gallery-editor__remove"
              onClick={() => onChange(value.filter((_, itemIndex) => itemIndex !== index))}
            >
              移除
            </button>
          </div>
        ))}
      </div>
      <button
        type="button"
        class="btn btn--small"
        disabled={value.length >= 12}
        onClick={() => onChange([...value, { src: '', alt: '' }])}
      >
        添加截图
      </button>
    </div>
  );
}
