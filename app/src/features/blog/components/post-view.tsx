'use client';
import { EditorContent, useEditor } from '@tiptap/react';
import type { PostDoc } from '../schema';
import { postExtensions } from './editor-extensions';

/** The post body, read-only, in the blog's reading styles (for Preview). */
export function PostView({ body, supabaseUrl }: { body: PostDoc; supabaseUrl: string }) {
  const editor = useEditor({ extensions: postExtensions(supabaseUrl), content: body, editable: false, immediatelyRender: false, editorProps: { attributes: { class: 'post-body' } } });
  return <EditorContent editor={editor} />;
}
