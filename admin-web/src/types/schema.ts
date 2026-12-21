import { type z } from "zod";
import type {
  accountContextSchema,
  departmentCatalogSchema,
} from "@/lib/api/contracts";

export type AccountContext = z.infer<typeof accountContextSchema>;
export type Role = AccountContext["role"];
export type AccountStatus = AccountContext["status"];
export type DepartmentSummary = z.infer<
  typeof departmentCatalogSchema
>["departments"][number];
