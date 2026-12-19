// The editor's building blocks. They must produce exactly what schema.ts allows: nothing pasted
// from Word, Google Docs or another site can sneak in a script, a foreign photo or an http: link.
import Image from '@tiptap/extension-image';
import { TableKit } from '@tiptap/extension-table';
import TextAlign from '@tiptap/extension-text-align';
import Youtube from '@tiptap/extension-youtube';
import { Placeholder } from '@tiptap/extensions';
import StarterKit from '@tiptap/starter-kit';
import { isAllowedHref, isBlogImageUrl } from '../schema';

export function postExtensions(supabaseUrl: string) {
  return [
    StarterKit.configure({
      heading: { levels: [2, 3, 4] },
      code: false,
      codeBlock: false,
      link: { openOnClick: false, autolink: true, defaultProtocol: 'https', isAllowedUri: (url) => isAllowedHref(url) },
    }),
    TextAlign.configure({ types: ['heading', 'paragraph'], alignments: ['left', 'center', 'right'] }),
    // Only our own processed photos: a pasted photo from elsewhere is dropped instead of blocking the save.
    Image.extend({
      parseHTML() {
        return [{ tag: 'img[src]', getAttrs: (el) => (isBlogImageUrl((el as HTMLElement).getAttribute('src') ?? '', supabaseUrl) ? {} : false) }];
      },
    }).configure({ allowBase64: false }),
    Youtube.configure({ nocookie: true, modestBranding: true, width: 640, height: 360 }),
    TableKit.configure({ table: { resizable: false } }),
    Placeholder.configure({ placeholder: 'Start writing the post…' }),
  ];
}
