// Shared by server and client (labels only; the server decides access in dal.ts).
export const STAFF_ROLES = ['staff', 'pharmacist', 'owner'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export const ROLE_LABEL: Record<StaffRole, string> = {
  owner: 'Owner',
  pharmacist: 'Pharmacist',
  staff: 'Staff',
};

// Which roles may do what. Add a line here for every new dashboard area.
export const PERMISSIONS = {
  'dashboard.view': ['staff', 'pharmacist', 'owner'],
  'products.edit': ['staff', 'pharmacist', 'owner'],
  'products.import': ['pharmacist', 'owner'],
  'products.delete': ['owner'],
  'categories.manage': ['pharmacist', 'owner'],
  'staff.manage': ['owner'],
  'audit.view': ['owner'],
  'blog.write': ['staff', 'pharmacist', 'owner'],
  'blog.publish': ['pharmacist', 'owner'],
  'blog.delete': ['owner'],
  'banner.edit': ['pharmacist', 'owner'],
  'members.view': ['staff', 'pharmacist', 'owner'],
  'members.orders': ['staff', 'pharmacist', 'owner'],
  'members.manage': ['pharmacist', 'owner'],
  'prescriptions.review': ['pharmacist', 'owner'],
  'luckydraw.manage': ['owner'],
  'coupons.manage': ['owner'],
} as const satisfies Record<string, readonly StaffRole[]>;

export type Permission = keyof typeof PERMISSIONS;

export const isStaffRole = (role: unknown): role is StaffRole => STAFF_ROLES.includes(role as StaffRole);
export const can = (role: unknown, p: Permission) =>
  isStaffRole(role) && (PERMISSIONS[p] as readonly string[]).includes(role);
