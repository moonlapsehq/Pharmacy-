import { Badge } from '@/components/ui/badge';

/** Where a product stands, as badges: archived / on the website / hidden, plus Rx and offer. */
export function ProductStatus({ archived, published, rx, offer, featured }: { archived: boolean; published: boolean; rx?: boolean; offer?: boolean; featured?: boolean }) {
  return (
    <span className="flex flex-wrap gap-1">
      {archived ? <Badge variant="secondary">Archived</Badge> : published ? <Badge variant="in">On website</Badge> : <Badge variant="due">Hidden</Badge>}
      {rx && <Badge>Rx</Badge>}
      {offer && <Badge variant="outline">Offer</Badge>}
      {featured && <Badge variant="outline">Featured</Badge>}
    </span>
  );
}
