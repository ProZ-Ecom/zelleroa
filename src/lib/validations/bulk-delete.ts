import { z } from "zod";

export const bulkDeleteSchema = z.object({
  ids: z
    .array(z.string().trim().min(1))
    .min(1, "Select at least one item")
    .max(100, "Maximum 100 items can be deleted at once"),
});

export type BulkDeleteInput = z.infer<typeof bulkDeleteSchema>;
