import { useState } from 'preact/hooks';

interface Props {
  messages: string[];
}

export default function StickyNote({ messages }: Props) {
  const list = messages.length > 0 ? messages : ['站点施工中，欢迎提前围观~'];
  const [index, setIndex] = useState(0);
  const message = list[index] ?? list[0];

  function next() {
    setIndex((current) => (current + 1) % list.length);
  }

  return (
    <button
      type="button"
      class="sticky-paper"
      onClick={next}
      title="点一下，换一句便签"
    >
      <span class="sticky-paper__text" aria-live="polite">
        <span class="sticky-paper__message" key={index}>
          {message}
        </span>
      </span>
      <span class="sticky-paper__hint" aria-hidden="true">
        ↻ 换一句
      </span>
    </button>
  );
}
