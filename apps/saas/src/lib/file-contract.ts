import { z } from "zod";

export const HARD_FILE_BYTES = 10 * 1024 * 1024;
export const fileFolderSchema = z
  .string()
  .max(120)
  .refine(
    (value) => value === "" || /^[a-z0-9-]+(?:\/[a-z0-9-]+){0,3}$/.test(value),
    "Use up to four lowercase folder segments",
  );
export const filePageQuerySchema = z.strictObject({
  cursor: z.string().min(1).max(512).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export const filePositionSchema = z.object({
  createdAt: z.number().int().nonnegative().safe(),
  id: z.uuid(),
});
export type FilePosition = z.infer<typeof filePositionSchema>;
export const filePolicySchema = z.object({
  maxBytes: z.number().int().min(1).max(HARD_FILE_BYTES),
  extensions: z.array(z.string().regex(/^[a-z0-9]{1,16}$/)).max(32),
});
export type FilePolicy = z.infer<typeof filePolicySchema>;
export const filePageSchema = z.object({
  files: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      folder: fileFolderSchema,
      contentType: z.string(),
      sizeBytes: z.number().int().nonnegative(),
      createdAt: z.number().int(),
    }),
  ),
  nextCursor: z.string().nullable(),
  policy: filePolicySchema,
});
export type FilePage = z.infer<typeof filePageSchema>;
