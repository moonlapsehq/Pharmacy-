// Shared by server and browser: where product photos live and the upload rules.
export const PRODUCT_IMAGE_MAX_BYTES = 10 * 1024 * 1024;
export const PRODUCT_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const PRODUCT_IMAGE_SIZES = [600, 1200] as const;
export const MAX_IMAGES_PER_PRODUCT = 8;

export const productImageUrl = (supabaseUrl: string, path: string, size: 600 | 1200 = 600) =>
  `${supabaseUrl}/storage/v1/object/public/jaimini-products/${path}-${size}.webp`;

/** The stored files for one photo (one per size). */
export const photoFiles = (path: string) => PRODUCT_IMAGE_SIZES.map((s) => `${path}-${s}.webp`);
