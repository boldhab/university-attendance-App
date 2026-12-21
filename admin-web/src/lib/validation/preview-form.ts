import { z } from "zod";

export const previewFormSchema = z.object({
  label: z
    .string({ error: "Enter a label." })
    .trim()
    .min(1, "Enter a label.")
    .max(60, "Use 60 characters or fewer."),
  category: z.enum(["draft", "review"], { error: "Choose a category." }),
  confirmed: z.literal("on", { error: "Confirm this is a preview entry." }),
});
