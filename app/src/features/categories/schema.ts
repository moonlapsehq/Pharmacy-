import { z } from 'zod';

const optional = (max: number) => z.string().trim().max(max, `Keep this under ${max} characters.`).transform((v) => v || null);
export const SubcategoryName = z.string().trim().min(1, 'Enter a name.').max(80, 'Keep the name under 80 characters.');

export const CategoryInput = z.object({
  name: SubcategoryName,
  nameNe: optional(80),
  description: optional(300),
  isActive: z.boolean(),
  sort: z.number().int().min(0, 'Order is 0 to 999.').max(999, 'Order is 0 to 999.'),
});
export type CategoryInput = z.input<typeof CategoryInput>;
