'use client';
// Description / Highlights box: the blog's editor with only bold, italic, lists, links and (in the
// Description) photos uploaded for this product. It saves the plain-text format in ../rich-text.ts;
// pasted headings and tables become plain text, pasted photos from elsewhere are dropped.
import Image from '@tiptap/extension-image';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Bold, ImagePlus, Italic, Link2, Link2Off, List, ListOrdered, Loader2, Redo2, Undo2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Btn, Sep } from '@/features/blog/components/editor-toolbar';
import { PromptDialog, type PromptField, type PromptValues } from '@/features/blog/components/prompt-dialog';
import { isAllowedHref } from '@/features/blog/schema';
import { cn } from '@/lib/utils';
import { finishDescPhotoUpload, startDescPhotoUpload } from '../photo-actions';
import { PRODUCT_IMAGE_MAX_BYTES, PRODUCT_IMAGE_TYPES } from '../photos';
import { docToText, isDescPhotoOf, textToDoc } from '../rich-text';

type Ask = { title: string; description?: string; fields: PromptField[]; submitLabel: string; onSubmit: (v: PromptValues) => string | null } | null;

function extensions(photosOf: string | null | undefined) {
  return [
    StarterKit.configure({
      heading: false, blockquote: false, code: false, codeBlock: false, horizontalRule: false, strike: false, underline: false,
      link: { openOnClick: false, autolink: true, defaultProtocol: 'https', isAllowedUri: (url) => isAllowedHref(url), HTMLAttributes: { target: '_blank', rel: 'noopener' } },
    }),
    // Only photos uploaded for this product's description; anything else pasted in is dropped.
    ...(photosOf
      ? [
          Image.extend({
            parseHTML() {
              return [{ tag: 'img[src]', getAttrs: (el) => (isDescPhotoOf((el as HTMLElement).getAttribute('src') ?? '', photosOf) ? {} : false) }];
            },
          }).configure({ allowBase64: false }),
        ]
      : []),
  ];
}

async function uploadDescPhoto(productId: string, file: File) {
  // Quick checks for a friendly message; the server checks the real file again.
  if (!(PRODUCT_IMAGE_TYPES as readonly string[]).includes(file.type)) throw new Error('Use a JPG, PNG or WebP photo.');
  if (file.size > PRODUCT_IMAGE_MAX_BYTES) throw new Error('The photo is bigger than 10 MB.');
  const start = await startDescPhotoUpload(productId, { size: file.size, type: file.type });
  if (!start.ok) throw new Error(start.error);
  const put = await fetch(start.url, { method: 'PUT', headers: { 'content-type': file.type, 'x-upsert': 'false' }, body: file }).catch(() => null);
  if (!put?.ok) throw new Error('Upload failed. Check your internet and try again.');
  const done = await finishDescPhotoUpload(productId, start.key);
  if (!done.ok) throw new Error(done.error);
  return done.src;
}

/**
 * `photos`: the product's id to allow photos, null when the product isn't saved yet (the button says so),
 * left out for no photo button at all. `startWithList`: an empty box starts as a dot list.
 */
export function RichTextBox({
  labelId,
  value,
  onChange,
  disabled,
  minRows = 6,
  photos,
  startWithList,
}: {
  labelId: string;
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  minRows?: number;
  photos?: string | null;
  startWithList?: boolean;
}) {
  // The text is read once; after that the editor owns it and reports every change.
  const [initial] = useState(() => {
    if (!value.trim() && startWithList) return { type: 'doc', content: [{ type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph' }] }] }] };
    const doc = textToDoc(value);
    return photos === undefined ? { ...doc, content: doc.content?.filter((n) => n.type !== 'image') } : doc; // a box without photos can't open one
  });
  const [ext] = useState(() => extensions(photos));
  const [ask, setAsk] = useState<Ask>(null);
  const [uploading, setUploading] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const editor = useEditor({
    extensions: ext,
    content: initial,
    editable: !disabled,
    immediatelyRender: false,
    editorProps: {
      attributes: { class: 'post-body px-3 py-2.5 text-[15px] outline-none [overflow-wrap:anywhere]!', style: `min-height:${minRows * 1.7}em`, role: 'textbox', 'aria-multiline': 'true', 'aria-labelledby': labelId },
    },
    onUpdate: ({ editor: e }) => onChange(docToText(e.getJSON())),
  });
  // Null until the editor's first change: the toolbar still shows, with nothing pressed.
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) =>
      e && { bold: e.isActive('bold'), italic: e.isActive('italic'), bullet: e.isActive('bulletList'), ordered: e.isActive('orderedList'), link: e.isActive('link'), undo: e.can().undo(), redo: e.can().redo() },
  });

  const askLink = () => {
    if (!editor) return;
    const current = (editor.getAttributes('link').href as string | undefined) ?? '';
    setAsk({
      title: current ? 'Edit link' : 'Add link',
      description: editor.state.selection.empty && !current ? 'Tip: select the words first to turn them into the link.' : undefined,
      fields: [{ name: 'href', label: 'Address', defaultValue: current, required: true, type: 'url', hint: 'For example a blog post: https://jaiminipharmacy.com/blog/…' }],
      submitLabel: 'Save link',
      onSubmit: (v) => {
        const href = String(v.href);
        if (!isAllowedHref(href)) return 'Use an address that starts with https://, mailto: or tel:.';
        const chain = () => editor.chain().focus();
        if (editor.state.selection.empty && !editor.isActive('link')) chain().insertContent({ type: 'text', text: href, marks: [{ type: 'link', attrs: { href } }] }).run();
        else chain().extendMarkRange('link').setLink({ href, target: '_blank' }).run();
        return null;
      },
    });
  };

  async function onPhoto(f: File | undefined) {
    if (!f || !photos || !editor) return;
    setUploading(true);
    try {
      const src = await uploadDescPhoto(photos, f);
      setAsk({
        title: 'Describe the photo',
        description: 'Read aloud to blind visitors and used by Google. For example: “Size chart, S to XXL”.',
        fields: [{ name: 'alt', label: 'What the photo shows', required: true, maxLength: 200 }],
        submitLabel: 'Add photo',
        onSubmit: (v) => {
          editor.chain().focus().setImage({ src, alt: String(v.alt) }).run();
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
    <div className={cn('rounded-lg border border-input bg-card transition focus-within:border-primary focus-within:ring-3 focus-within:ring-primary/15', disabled && 'bg-surface-raised opacity-60')}>
      {editor && !disabled && (
        // Stays under the dashboard's top bar (h-14 + border) while a long text scrolls past.
        <div role="toolbar" aria-label="Text style" className="sticky top-[57px] z-10 flex flex-wrap items-center gap-0.5 rounded-t-lg border-b border-border bg-card px-1.5 py-1">
          <Btn label="Bold" active={!!s?.bold} onClick={() => editor.chain().focus().toggleBold().run()}>
            <Bold className="size-4" />
          </Btn>
          <Btn label="Italic" active={!!s?.italic} onClick={() => editor.chain().focus().toggleItalic().run()}>
            <Italic className="size-4" />
          </Btn>
          <Sep />
          <Btn label="Dot list" active={!!s?.bullet} onClick={() => editor.chain().focus().toggleBulletList().run()}>
            <List className="size-4" />
          </Btn>
          <Btn label="Numbered list (1, 2, 3)" active={!!s?.ordered} onClick={() => editor.chain().focus().toggleOrderedList().run()}>
            <ListOrdered className="size-4" />
          </Btn>
          <Sep />
          <Btn label={s?.link ? 'Edit link' : 'Add link'} active={!!s?.link} onClick={askLink}>
            <Link2 className="size-4" />
          </Btn>
          <Btn label="Remove link" disabled={!s?.link} onClick={() => editor.chain().focus().extendMarkRange('link').unsetLink().run()}>
            <Link2Off className="size-4" />
          </Btn>
          {photos !== undefined && (
            <>
              <input ref={file} type="file" accept={PRODUCT_IMAGE_TYPES.join(',')} className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => onPhoto(e.target.files?.[0])} />
              <Btn label={photos ? (uploading ? 'Uploading photo…' : 'Add photo') : 'Save the product first to add photos'} disabled={!photos || uploading} onClick={() => file.current?.click()}>
                {uploading ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}
              </Btn>
            </>
          )}
          <Sep />
          <Btn label="Undo" disabled={!s?.undo} onClick={() => editor.chain().focus().undo().run()}>
            <Undo2 className="size-4" />
          </Btn>
          <Btn label="Redo" disabled={!s?.redo} onClick={() => editor.chain().focus().redo().run()}>
            <Redo2 className="size-4" />
          </Btn>
        </div>
      )}
      {/* The box grows with the text (no scrolling inside it). */}
      <EditorContent editor={editor} />
      {photos === null && !disabled && <p className="border-t border-border px-3 py-1.5 text-xs text-muted-foreground">Save the product once to add photos (for example a size chart).</p>}
      {ask && <PromptDialog open onOpenChange={(o) => !o && setAsk(null)} {...ask} />}
    </div>
  );
}
