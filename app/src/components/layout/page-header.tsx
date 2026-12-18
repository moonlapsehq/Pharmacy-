import { BackLink } from './back-link';

/** The top of every dashboard page: optional back link, title, one line of context, and the page's main actions. */
export function PageHeader({
  title,
  description,
  back,
  badges,
  actions,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  back?: { href: string; label: string };
  badges?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <header className="grid gap-3">
      {back && <BackLink href={back.href}>{back.label}</BackLink>}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="display min-w-0 text-[26px] break-words sm:text-[30px]">{title}</h1>
            {badges}
          </div>
          {description && <p className="mt-1.5 text-sm text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
      </div>
    </header>
  );
}
