'use client';
import type { Editor } from '@tiptap/react';
import { useEditorState } from '@tiptap/react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  ImagePlus,
  Italic,
  Link2,
  Link2Off,
  List,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  RemoveFormatting,
  Strikethrough,
  Table2,
  Underline,
  Undo2,
  SquarePlay as YoutubeIcon,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { fieldCls } from '@/lib/ui';
import { isAllowedHref, youtubeId } from '../schema';
import { PromptDialog, type PromptField, type PromptValues } from './prompt-dialog';
import { uploadBlogPhoto } from './upload-photo';

type Ask = { title: string; description?: string; fields: PromptField[]; submitLabel: string; onSubmit: (v: PromptValues) => string | null } | null;

export function Btn({ label, active, disabled, onClick, children }: { label: string; active?: boolean; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()} // keep the text selection
      onClick={onClick}
      className={cn('grid size-8 place-items-center rounded-md text-ink-2 hover:bg-surface-raised hover:text-foreground disabled:opacity-40', active && 'bg-brand-surface text-brand-text')}
    >
      {children}
    </button>
  );
}
export const Sep = () => <span aria-hidden className="mx-1 h-5 w-px bg-border" />;

export function EditorToolbar({ editor, postId }: { editor: Editor; postId: string }) {
  const [ask, setAsk] = useState<Ask>(null);
  const [uploading, setUploading] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      block: e.isActive('heading', { level: 2 }) ? 'h2' : e.isActive('heading', { level: 3 }) ? 'h3' : e.isActive('heading', { level: 4 }) ? 'h4' : 'p',
      bold: e.isActive('bold'),
      italic: e.isActive('italic'),
      underline: e.isActive('underline'),
      strike: e.isActive('strike'),
      bullet: e.isActive('bulletList'),
      ordered: e.isActive('orderedList'),
      quote: e.isActive('blockquote'),
      link: e.isActive('link'),
      table: e.isActive('table'),
      left: e.isActive({ textAlign: 'left' }),
      center: e.isActive({ textAlign: 'center' }),
      right: e.isActive({ textAlign: 'right' }),
      undo: e.can().undo(),
      redo: e.can().redo(),
      editable: e.isEditable,
    }),
  });
  if (!s.editable) return null;
  const chain = () => editor.chain().focus();

  const askLink = () => {
    const current = (editor.getAttributes('link').href as string | undefined) ?? '';
    setAsk({
      title: current ? 'Edit link' : 'Add link',
      fields: [
        { name: 'href', label: 'Address', defaultValue: current, required: true, type: 'url', hint: 'Starts with https://, mailto: or tel:' },
        { name: 'newTab', label: 'Open in a new tab', type: 'checkbox', defaultValue: String(editor.getAttributes('link').target === '_blank' || !current) },
      ],
      submitLabel: 'Save link',
      onSubmit: (v) => {
        const href = String(v.href);
        if (!isAllowedHref(href)) return 'Use an address that starts with https://, mailto: or tel:.';
        if (editor.state.selection.empty && !s.link) chain().insertContent({ type: 'text', text: href, marks: [{ type: 'link', attrs: { href } }] }).run();
        chain().extendMarkRange('link').setLink({ href, target: v.newTab ? '_blank' : null }).run();
        return null;
      },
    });
  };

  const askVideo = () =>
    setAsk({
      title: 'Add a YouTube video',
      description: 'It plays from YouTube’s privacy-friendly player.',
      fields: [{ name: 'src', label: 'YouTube address', required: true, type: 'url', hint: 'For example the address from YouTube’s Share button.' }],
      submitLabel: 'Add video',
      onSubmit: (v) => {
        const src = String(v.src);
        if (!youtubeId(src)) return 'That is not a YouTube video address.';
        chain().setYoutubeVideo({ src }).run();
        return null;
      },
    });

  async function onPhoto(f: File | undefined) {
    if (!f) return;
    setUploading(true);
    try {
      const photo = await uploadBlogPhoto(postId, f);
      setAsk({
        title: 'Describe the photo',
        description: 'The description is read aloud to blind readers and helps Google understand the photo.',
        fields: [
          { name: 'alt', label: 'What the photo shows', required: true, maxLength: 200 },
          { name: 'caption', label: 'Caption (optional)', maxLength: 200, hint: 'Shown under the photo on the website.' },
        ],
        submitLabel: 'Add photo',
        onSubmit: (v) => {
          chain()
            .setImage({ src: photo.src1200, alt: String(v.alt), title: String(v.caption) || undefined })
            .run();
          return null;
        },
      });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Upload failed.');
    } finally {
      setUploading(false);
      if (file.current) file.current.value = '';
    }
  }

  return (
    <div role="toolbar" aria-label="Formatting" className="sticky top-[57px] z-10 flex flex-wrap items-center gap-0.5 rounded-t-xl border-b border-border bg-card/95 p-1.5 backdrop-blur">
      <select
        aria-label="Text style"
        value={s.block}
        onChange={(e) => {
          const v = e.target.value;
          if (v === 'p') chain().setParagraph().run();
          else chain().setHeading({ level: Number(v.slice(1)) as 2 | 3 | 4 }).run();
        }}
        className={`${fieldCls} mr-1 h-8 w-32`}
      >
        <option value="p">Paragraph</option>
        <option value="h2">Heading</option>
        <option value="h3">Subheading</option>
        <option value="h4">Small heading</option>
      </select>
      <Btn label="Bold" active={s.bold} onClick={() => chain().toggleBold().run()}>
        <Bold size={16} />
      </Btn>
      <Btn label="Italic" active={s.italic} onClick={() => chain().toggleItalic().run()}>
        <Italic size={16} />
      </Btn>
      <Btn label="Underline" active={s.underline} onClick={() => chain().toggleUnderline().run()}>
        <Underline size={16} />
      </Btn>
      <Btn label="Strikethrough" active={s.strike} onClick={() => chain().toggleStrike().run()}>
        <Strikethrough size={16} />
      </Btn>
      <Sep />
      <Btn label="Bulleted list" active={s.bullet} onClick={() => chain().toggleBulletList().run()}>
        <List size={16} />
      </Btn>
      <Btn label="Numbered list" active={s.ordered} onClick={() => chain().toggleOrderedList().run()}>
        <ListOrdered size={16} />
      </Btn>
      <Btn label="Quote" active={s.quote} onClick={() => chain().toggleBlockquote().run()}>
        <Quote size={16} />
      </Btn>
      <Sep />
      <Btn label="Align left" active={s.left} onClick={() => chain().setTextAlign('left').run()}>
        <AlignLeft size={16} />
      </Btn>
      <Btn label="Align centre" active={s.center} onClick={() => chain().setTextAlign('center').run()}>
        <AlignCenter size={16} />
      </Btn>
      <Btn label="Align right" active={s.right} onClick={() => chain().setTextAlign('right').run()}>
        <AlignRight size={16} />
      </Btn>
      <Sep />
      <Btn label={s.link ? 'Edit link' : 'Add link'} active={s.link} onClick={askLink}>
        <Link2 size={16} />
      </Btn>
      <Btn label="Remove link" disabled={!s.link} onClick={() => chain().extendMarkRange('link').unsetLink().run()}>
        <Link2Off size={16} />
      </Btn>
      <Btn label={uploading ? 'Uploading photo…' : 'Add photo'} disabled={uploading} onClick={() => file.current?.click()}>
        <ImagePlus size={16} />
      </Btn>
      <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" hidden data-testid="body-photo-input" onChange={(e) => onPhoto(e.target.files?.[0])} />
      <Btn label="Add YouTube video" onClick={askVideo}>
        <YoutubeIcon size={16} />
      </Btn>
      <Btn label="Add table" onClick={() => chain().insertTable({ rows: 3, cols: 2, withHeaderRow: true }).run()}>
        <Table2 size={16} />
      </Btn>
      <Btn label="Horizontal line" onClick={() => chain().setHorizontalRule().run()}>
        <Minus size={16} />
      </Btn>
      <Sep />
      <Btn label="Clear formatting" onClick={() => chain().unsetAllMarks().clearNodes().run()}>
        <RemoveFormatting size={16} />
      </Btn>
      <Btn label="Undo" disabled={!s.undo} onClick={() => chain().undo().run()}>
        <Undo2 size={16} />
      </Btn>
      <Btn label="Redo" disabled={!s.redo} onClick={() => chain().redo().run()}>
        <Redo2 size={16} />
      </Btn>
      {s.table && (
        <span className="ml-1 flex flex-wrap items-center gap-1 border-l border-border pl-2 text-xs">
          {(
            [
              ['Row above', () => chain().addRowBefore().run()],
              ['Row below', () => chain().addRowAfter().run()],
              ['Column', () => chain().addColumnAfter().run()],
              ['Delete row', () => chain().deleteRow().run()],
              ['Delete column', () => chain().deleteColumn().run()],
              ['Delete table', () => chain().deleteTable().run()],
            ] as const
          ).map(([label, fn]) => (
            <button key={label} type="button" onMouseDown={(e) => e.preventDefault()} onClick={fn} className="rounded-md border border-border px-2 py-1 text-ink-2 hover:bg-surface-raised">
              {label}
            </button>
          ))}
        </span>
      )}
      {ask && <PromptDialog open onOpenChange={(o) => !o && setAsk(null)} {...ask} />}
    </div>
  );
}
