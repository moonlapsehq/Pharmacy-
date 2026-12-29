'use client';
import { ExternalLink, Link2, MessageCircle, Share2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

/**
 * Share a published article's website address. Only once the article is on the website: before
 * the next Publish changes the link would open "page not found".
 */
export function PostShare({ url, title, onSite }: { url: string; title: string; onSite: boolean }) {
  if (!onSite) return <span className="text-xs whitespace-nowrap text-muted-foreground">Publish changes first</span>;
  const open = (href: string) => window.open(href, '_blank', 'noopener');
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="sm" aria-label={`Share ${title}`} />}>
        <Share2 /> Share
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuItem
          onClick={() =>
            navigator.clipboard.writeText(url).then(
              () => toast.success('Link copied.'),
              () => toast.error("Couldn't copy. Open the article and copy its address.")
            )
          }
        >
          <Link2 /> Copy link
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => open(`https://wa.me/?text=${encodeURIComponent(`${title}\n${url}`)}`)}>
          <MessageCircle /> WhatsApp
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`)}>
          <Users /> Facebook
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => open(url)}>
          <ExternalLink /> Open on the website
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
