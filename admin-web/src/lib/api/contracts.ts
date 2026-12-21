import { z } from "zod";

export const accountContextSchema = z.object({
  uid: z.string().min(1),
  role: z.enum(["admin", "teacher", "student"]),
  status: z.enum(["pending", "active", "inactive"]),
});
export const departmentCatalogSchema = z.object({
  departments: z.array(
    z.object({ id: z.string().min(1), name: z.string().min(1) }),
  ),
});

export const contractVersion = 1;
