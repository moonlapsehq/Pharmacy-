'use client';
// Description / How to use box: the blog's editor with only bold, italic and lists. It saves the
// plain-text format in ../rich-text.ts; pasted headings, links, photos and tables become plain text.
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Bold, Italic, List, ListOrdered, Redo2, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { Btn, Sep } from '@/features/blog/components/editor-toolbar';
import { cn } from '@/lib/utils';
import { docToText, textToDoc } from '../rich-text';

const extensions = [
  StarterKit.configure({ heading: false, blockquote: false, code: false, codeBlock: false, horizontalRule: false, strike: false, underline: false, link: false }),
];

export function RichTextBox({ labelId, value, onChange, disabled, minRows = 6 }: { labelId: string; value: string; onChange: (v: string) => void; disabled?: boolean; minRows?: number }) {
  // The text is read once; after that the editor owns it and reports every change.
  const [initial] = useState(() => textToDoc(value));
  const editor = useEditor({
    extensions,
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
      e && { bold: e.isActive('bold'), italic: e.isActive('italic'), bullet: e.isActive('bulletList'), ordered: e.isActive('orderedList'), undo: e.can().undo(), redo: e.can().redo() },
  });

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
    </div>
  );
}
