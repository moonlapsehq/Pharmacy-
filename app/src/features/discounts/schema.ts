import { z } from 'zod';
import { percent } from '@/features/products/schema';

export const DiscountSettingsInput = z.object({
  standardPct: percent.refine((v) => v !== null, 'Enter the standard member discount (0 for none).'),
  onRx: z.boolean(),
});
export type DiscountSettingsInput = z.input<typeof DiscountSettingsInput>;
