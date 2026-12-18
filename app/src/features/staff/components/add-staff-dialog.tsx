'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ROLE_LABEL, STAFF_ROLES, type StaffRole } from '@/features/auth/roles';
import { useAction } from '@/hooks/use-action';
import { addStaff } from '../actions';

const ROLE_HELP: Record<StaffRole, string> = {
  staff: 'Products and prices. Cannot manage categories, staff or the activity log.',
  pharmacist: 'Products, categories and Excel import.',
  owner: 'Everything, including staff and the activity log.',
};

export function AddStaffDialog({ open, onOpenChange, onAdded }: { open: boolean; onOpenChange: (o: boolean) => void; onAdded: (name: string, url: string) => void }) {
  const [role, setRole] = useState<StaffRole>('staff');
  const [error, setError] = useState<string | null>(null);
  const { pending, run } = useAction();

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
            run(() => addStaff({ name, email: String(f.get('email')), role }), { onError: setError, onSuccess: (r) => r.link && onAdded(name, r.link) });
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
            <p className="text-xs text-muted-foreground">{ROLE_HELP[role]}</p>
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
