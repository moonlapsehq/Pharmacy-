'use client';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ROLE_LABEL, STAFF_ROLES, type StaffRole } from '@/lib/roles';
import { addStaff, changeRole, resetAccess, setActive } from './actions';

type Member = {
  id: string;
  name: string;
  email: string;
  role: string;
  active: boolean;
  twoFactor: boolean;
  hasPassword: boolean;
  pendingInvite: boolean;
  lastSignIn: string | null;
};

const ROLE_HELP: Record<StaffRole, string> = {
  staff: 'Orders and products. Cannot open prescriptions.',
  pharmacist: 'Orders, products and prescriptions.',
  owner: 'Everything, including staff and settings.',
};

function status(m: Member) {
  if (!m.active) return <Badge variant="secondary">Deactivated</Badge>;
  if (!m.hasPassword) return <Badge variant="outline">{m.pendingInvite ? 'Link sent' : 'Link expired'}</Badge>;
  if (!m.twoFactor) return <Badge variant="outline">Needs authenticator</Badge>;
  return <Badge className="bg-emerald-600 hover:bg-emerald-600">Active</Badge>;
}

export function StaffManager({ staff, meId }: { staff: Member[]; meId: string }) {
  const [adding, setAdding] = useState(false);
  const [link, setLink] = useState<{ name: string; url: string } | null>(null);
  const [pending, start] = useTransition();

  function run(fn: () => Promise<{ ok: true; link?: string } | { ok: false; error: string }>, name: string, done: string) {
    start(async () => {
      const r = await fn();
      if (!r.ok) return void toast.error(r.error);
      if (r.link) setLink({ name, url: r.link });
      else toast.success(done);
    });
  }

  return (
    <>
      <div>
        <Button onClick={() => setAdding(true)}>Add staff</Button>
      </div>

      <div className="overflow-x-auto rounded-lg border bg-white">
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
                <TableCell>
                  <p className="font-medium">
                    {m.name} {m.id === meId && <span className="text-xs text-slate-500">(you)</span>}
                  </p>
                  <p className="text-xs text-slate-500">{m.email}</p>
                </TableCell>
                <TableCell>{ROLE_LABEL[m.role as StaffRole] ?? m.role}</TableCell>
                <TableCell>{status(m)}</TableCell>
                <TableCell className="text-sm text-slate-600">{m.lastSignIn ? new Date(m.lastSignIn).toLocaleString() : 'Never'}</TableCell>
                <TableCell>
                  {m.id !== meId && (
                    <DropdownMenu>
                      <DropdownMenuTrigger render={<Button variant="ghost" size="sm" disabled={pending} aria-label={`Actions for ${m.name}`} />}>
                        •••
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuGroup>
                        <DropdownMenuLabel>Change role</DropdownMenuLabel>
                        {STAFF_ROLES.filter((r) => r !== m.role).map((r) => (
                          <DropdownMenuItem key={r} onClick={() => run(() => changeRole({ userId: m.id, role: r }), m.name, `${m.name} is now ${ROLE_LABEL[r]}. They need to sign in again.`)}>
                            Make {ROLE_LABEL[r]}
                          </DropdownMenuItem>
                        ))}
                        </DropdownMenuGroup>
                        <DropdownMenuSeparator />
                        {m.active && (
                          <DropdownMenuItem onClick={() => run(() => resetAccess({ userId: m.id }), m.name, '')}>
                            New access link (forgot password / lost phone)
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem
                          className={m.active ? 'text-red-600 focus:text-red-600' : ''}
                          onClick={() => run(() => setActive({ userId: m.id, active: !m.active }), m.name, m.active ? `${m.name} is deactivated and signed out.` : `${m.name} can sign in again.`)}
                        >
                          {m.active ? 'Deactivate' : 'Reactivate'}
                        </DropdownMenuItem>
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

      <Dialog open={!!link} onOpenChange={(o) => !o && setLink(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Access link for {link?.name}</DialogTitle>
            <DialogDescription>
              Send this to {link?.name} privately (WhatsApp is fine). It works once and expires in 48 hours. It is shown only now; if it gets lost, make a new one.
            </DialogDescription>
          </DialogHeader>
          <Input readOnly value={link?.url ?? ''} onFocus={(e) => e.currentTarget.select()} aria-label="Access link" />
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={async () => {
                await navigator.clipboard.writeText(link?.url ?? '');
                toast.success('Link copied.');
              }}
            >
              Copy link
            </Button>
            <Button
              nativeButton={false}
              render={
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(`Your Jaimini Pharmacy dashboard access link (works once, 48 hours): ${link?.url ?? ''}`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                />
              }
            >
              Send on WhatsApp
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function AddStaffDialog({ open, onOpenChange, onAdded }: { open: boolean; onOpenChange: (o: boolean) => void; onAdded: (name: string, url: string) => void }) {
  const [role, setRole] = useState<StaffRole>('staff');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add staff</DialogTitle>
          <DialogDescription>You&apos;ll get a one-time link to send them.</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            const f = new FormData(e.currentTarget);
            const name = String(f.get('name'));
            start(async () => {
              const r = await addStaff({ name, email: String(f.get('email')), role });
              if (!r.ok) return setError(r.error);
              if (r.link) onAdded(name, r.link);
            });
          }}
        >
          <div className="grid gap-2">
            <Label htmlFor="staff-name">Full name</Label>
            <Input id="staff-name" name="name" required maxLength={120} autoComplete="off" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="staff-email">Email</Label>
            <Input id="staff-email" name="email" type="email" required maxLength={254} autoComplete="off" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="staff-role">Role</Label>
            <Select value={role} onValueChange={(v) => setRole(v as StaffRole)} items={STAFF_ROLES.map((r) => ({ value: r, label: ROLE_LABEL[r] }))}>
              <SelectTrigger id="staff-role">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STAFF_ROLES.map((r) => (
                  <SelectItem key={r} value={r}>
                    {ROLE_LABEL[r]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-slate-500">{ROLE_HELP[role]}</p>
          </div>
          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="submit" disabled={pending}>
              {pending ? 'Adding…' : 'Add and get link'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
