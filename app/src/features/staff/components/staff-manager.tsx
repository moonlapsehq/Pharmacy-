'use client';
import { MoreHorizontal, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { PageHeader } from '@/components/layout/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ROLE_LABEL, STAFF_ROLES, type StaffRole } from '@/features/auth/roles';
import { useAction } from '@/hooks/use-action';
import { formatDateTime } from '@/lib/format';
import { changeRole, resetAccess, setActive } from '../actions';
import { AccessLinkDialog } from './access-link-dialog';
import { AddStaffDialog } from './add-staff-dialog';

export type Member = {
  id: string;
  name: string;
  email: string;
  role: string;
  status: 'active' | 'link-sent' | 'link-expired' | 'deactivated';
  lastSignIn: string | null;
};

const STATUS: Record<Member['status'], React.ReactNode> = {
  active: <Badge variant="in">Active</Badge>,
  'link-sent': <Badge variant="outline">Link sent</Badge>,
  'link-expired': <Badge variant="outline">Link expired</Badge>,
  deactivated: <Badge variant="secondary">Deactivated</Badge>,
};

export function StaffManager({ staff, meId }: { staff: Member[]; meId: string }) {
  const [adding, setAdding] = useState(false);
  const [link, setLink] = useState<{ name: string; url: string } | null>(null);
  const [deactivating, setDeactivating] = useState<Member | null>(null);
  const { pending, run } = useAction();
  const showLink = (m: Member) => (r: { link?: string }) => r.link && setLink({ name: m.name, url: r.link });

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Staff"
        description="People who work at the pharmacy. Each one gets a one-time link to set their password."
        actions={
          <Button onClick={() => setAdding(true)}>
            <UserPlus /> Add staff
          </Button>
        }
      />

      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Last sign-in</TableHead>
              <TableHead className="w-12">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {staff.map((m) => (
              <TableRow key={m.id}>
                <TableCell fill>
                  <p className="truncate font-medium" title={m.name}>
                    {m.name} {m.id === meId && <span className="text-xs text-muted-foreground">(you)</span>}
                  </p>
                  <p className="truncate text-xs text-muted-foreground" title={m.email}>{m.email}</p>
                </TableCell>
                <TableCell>{ROLE_LABEL[m.role as StaffRole] ?? m.role}</TableCell>
                <TableCell>{STATUS[m.status]}</TableCell>
                <TableCell className="num text-sm text-ink-2">{m.lastSignIn ? formatDateTime(m.lastSignIn) : 'Never'}</TableCell>
                <TableCell>
                  {m.id !== meId && (
                    <DropdownMenu>
                      <DropdownMenuTrigger render={<Button variant="ghost" size="sm" disabled={pending} aria-label={`Actions for ${m.name}`} />}>
                        <MoreHorizontal />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuGroup>
                          <DropdownMenuLabel>Change role</DropdownMenuLabel>
                          {STAFF_ROLES.filter((r) => r !== m.role).map((r) => (
                            <DropdownMenuItem key={r} onClick={() => run(() => changeRole({ userId: m.id, role: r }), { success: `${m.name} is now ${ROLE_LABEL[r]}. They need to sign in again.` })}>
                              Make {ROLE_LABEL[r]}
                            </DropdownMenuItem>
                          ))}
                        </DropdownMenuGroup>
                        <DropdownMenuSeparator />
                        {m.status !== 'deactivated' && (
                          <DropdownMenuItem onClick={() => run(() => resetAccess({ userId: m.id }), { onSuccess: showLink(m) })}>New access link (forgot password / lost phone)</DropdownMenuItem>
                        )}
                        {m.status === 'deactivated' ? (
                          <DropdownMenuItem onClick={() => run(() => setActive({ userId: m.id, active: true }), { success: `${m.name} can sign in again.` })}>Reactivate</DropdownMenuItem>
                        ) : (
                          <DropdownMenuItem className="text-red-600 focus:text-red-600" onClick={() => setDeactivating(m)}>
                            Deactivate
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <AddStaffDialog
        open={adding}
        onOpenChange={setAdding}
        onAdded={(name, url) => {
          setAdding(false);
          setLink({ name, url });
        }}
      />
      <AccessLinkDialog link={link} onClose={() => setLink(null)} />
      <ConfirmDialog
        open={!!deactivating}
        onOpenChange={(o) => !o && setDeactivating(null)}
        title={`Deactivate ${deactivating?.name}?`}
        description="They are signed out everywhere and can't sign in until you reactivate them. Their past changes stay in the activity log."
        confirmLabel="Deactivate"
        destructive
        pending={pending}
        onConfirm={() =>
          deactivating &&
          run(() => setActive({ userId: deactivating.id, active: false }), { success: `${deactivating.name} is deactivated and signed out.`, onSuccess: () => setDeactivating(null) })
        }
      />
    </div>
  );
}
