import { z } from "zod";

const email = z.string().trim().email().max(254);
const password = z.string().min(1).max(256);
export const loginSchema = z.strictObject({ email, password });
export const recoverSchema = z.strictObject({ email });
export const passwordSchema = z
  .strictObject({
    currentPassword: password,
    newPassword: z.string().min(12, "Use at least 12 characters.").max(128),
  })
  .refine((value) => value.currentPassword !== value.newPassword, {
    path: ["newPassword"],
    message: "Choose a different password.",
  });
export const profileSchema = z.strictObject({
  name: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .regex(/^[^\p{C}]+$/u, "Enter a valid name."),
});
export const settingsSchema = z.strictObject({
  name: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .regex(/^[^\p{C}]+$/u, "Enter a valid institution name."),
  contactEmail: email,
  timezone: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .refine((value) => {
      if (!/^(?:UTC|[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+)+)$/.test(value))
        return false;
      try {
        new Intl.DateTimeFormat("en", { timeZone: value });
        return true;
      } catch {
        return false;
      }
    }, "Enter an IANA time zone such as Africa/Addis_Ababa."),
});
export type InstitutionSettings = z.infer<typeof settingsSchema>;
