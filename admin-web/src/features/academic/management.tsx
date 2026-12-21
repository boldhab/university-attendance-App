"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  ConfirmationDialog,
  DialogContent,
  DialogDescription,
  DialogRoot,
  DialogTitle,
} from "@/components/ui/dialog";
import { DataTable } from "@/components/common/data-table";
import { FormField, ValidatedForm } from "@/components/common/validated-form";
import { submitAdmin } from "@/lib/admin/web-client";
import {
  academic,
  type AcademicKind,
  type AcademicRow,
  type AcademicView,
} from "./contracts";

const labels: Record<string, string> = {
  id: "Record ID",
  code: "Code",
  name: "Name",
  status: "Status",
  departmentId: "Department",
  courseId: "Course",
  year: "Cohort year",
  semester: "Cohort semester",
  yearId: "Academic year",
  semesterId: "Semester",
  sectionId: "Section",
  academicPeriodId: "Academic period",
  studentUid: "Student",
  teacherUid: "Teacher",
  sectionRequired: "Section required",
  startsOn: "Start date (UTC)",
  endsOn: "End date (UTC, exclusive)",
  credits: "Credits",
  note: "Note",
  createdByUid: "Created by",
  updatedByUid: "Updated by",
};
const tableFields: Record<AcademicKind, string[]> = {
  departments: ["code", "name"],
  courses: ["code", "name", "departmentId", "credits"],
  "academic-years": ["code", "name", "startsOn", "endsOn"],
  semesters: ["code", "name"],
  "academic-periods": ["name", "yearId", "semesterId", "startsOn", "endsOn"],
  sections: ["code", "name", "departmentId", "courseId", "academicPeriodId"],
  enrollment: ["studentUid", "courseId", "academicPeriodId", "sectionId"],
  "teaching-assignments": [
    "teacherUid",
    "courseId",
    "academicPeriodId",
    "sectionId",
  ],
};

type Action = "create" | "edit" | "finish" | "activate" | "close";
type Editor = { action: "create" | "edit" | "details"; row?: AcademicRow };

export function AcademicManagement({
  kind,
  view,
  query,
}: {
  kind: AcademicKind;
  view: AcademicView;
  query: Record<string, string>;
}) {
  const config = academic[kind];
  const router = useRouter();
  const [editor, setEditor] = useState<Editor>();
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    message: string;
    error: boolean;
  }>();
  const [field, setField] = useState(query.field ?? "");
  const formSchema = editor?.action === "edit" ? config.edit : config.create;

  function display(key: string, value?: string) {
    if (!value) return "—";
    return view.options[key]?.find((item) => item.id === value)?.name ?? value;
  }

  async function save(
    action: Action,
    row?: AcademicRow,
    fields: Record<string, unknown> = {},
  ) {
    setFeedback(undefined);
    setBusy(true);
    try {
      await submitAdmin("academic", {
        kind,
        action,
        id: row?.id,
        fields: Object.fromEntries(
          Object.entries(fields).map(([key, value]) => [key, String(value)]),
        ),
      });
      setEditor(undefined);
      setFeedback({ message: "Academic record updated.", error: false });
      router.refresh();
    } catch (error) {
      if (action === "create" || action === "edit") throw error;
      setFeedback({
        message:
          error instanceof Error
            ? error.message
            : "Could not update the record.",
        error: true,
      });
    } finally {
      setBusy(false);
    }
  }

  function confirmation(
    row: AcademicRow,
    action: "finish" | "activate" | "close",
    label: string,
  ) {
    return (
      <ConfirmationDialog
        title={`${label} ${config.item}?`}
        description={`Apply this change to ${row.name ?? row.code ?? config.item}. Historical records will be retained.`}
        confirmLabel={label}
        trigger={
          <Button size="sm" variant="ghost" disabled={busy}>
            {label}
          </Button>
        }
        onConfirm={() => void save(action, row)}
      />
    );
  }

  const filters = Object.keys(view.options);
  const statuses =
    kind === "academic-periods"
      ? ["draft", "active", "closed", "archived"]
      : kind === "enrollment"
        ? ["active", "withdrawn"]
        : kind === "teaching-assignments"
          ? ["active", "ended"]
          : ["active", "archived", "legacy"];
  const pageHref = (after?: string) => {
    const params = new URLSearchParams(query);
    if (after) params.set("after", after);
    else params.delete("after");
    return `/${kind}?${params}`;
  };

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap justify-between gap-3">
        <form action={`/${kind}`} className="flex flex-wrap items-end gap-2">
          <FormField id="status-filter" label="Status">
            <Select
              id="status-filter"
              name="status"
              defaultValue={query.status ?? ""}
            >
              <option value="">All statuses</option>
              {statuses.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </Select>
          </FormField>
          {filters.length > 0 && (
            <>
              <FormField id="relation-filter" label="Filter by">
                <Select
                  id="relation-filter"
                  name="field"
                  value={field}
                  onChange={(event) => setField(event.target.value)}
                >
                  <option value="">All relationships</option>
                  {filters.map((key) => (
                    <option key={key} value={key}>
                      {labels[key]}
                    </option>
                  ))}
                </Select>
              </FormField>
              {field && (
                <FormField
                  id="relation-value"
                  label={labels[field] ?? "Relationship"}
                >
                  <Select
                    key={field}
                    id="relation-value"
                    name="value"
                    defaultValue={field === query.field ? query.value : ""}
                  >
                    <option value="">All</option>
                    {view.options[field]?.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name ?? item.id}
                      </option>
                    ))}
                  </Select>
                </FormField>
              )}
            </>
          )}
          <Button variant="outline" type="submit">
            Apply filters
          </Button>
        </form>
        <Button onClick={() => setEditor({ action: "create" })}>
          Create {config.item}
        </Button>
      </div>
      {feedback && (
        <p
          role={feedback.error ? "alert" : "status"}
          className={feedback.error ? "text-destructive" : "text-success"}
        >
          {feedback.message}
        </p>
      )}
      <DataTable<AcademicRow>
        caption={config.title}
        rows={view.rows}
        rowKey={(row) => row.id}
        searchText={(row) =>
          Object.entries(row)
            .map(([key, value]) => display(key, value))
            .join(" ")
        }
        columns={[...tableFields[kind], "status"].map((key) => ({
          id: key,
          header: labels[key] ?? key,
          cell: (row) => display(key, row[key]),
          sortValue: (row) => display(key, row[key]),
        }))}
        actions={(row) => (
          <>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setEditor({ action: "details", row })}
            >
              Details
            </Button>
            {(kind === "academic-periods"
              ? row.status === "draft"
              : ["active", "legacy"].includes(row.status)) && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setEditor({ action: "edit", row })}
              >
                Edit
              </Button>
            )}
            {kind === "academic-periods" &&
              row.status === "draft" &&
              confirmation(row, "activate", "Activate")}
            {kind === "academic-periods" &&
              row.status === "active" &&
              confirmation(row, "close", "Close")}
            {(kind === "academic-periods"
              ? ["draft", "closed"].includes(row.status)
              : ["active", "legacy"].includes(row.status)) &&
              confirmation(row, "finish", config.finish)}
          </>
        )}
      />
      {(view.next || query.after) && (
        <nav aria-label="Server result pages" className="flex gap-4 text-sm">
          <span>Search applies to the current result page.</span>
          {query.after && (
            <Link className="underline" href={pageHref()}>
              First results
            </Link>
          )}
          {view.next && (
            <Link className="underline" href={pageHref(view.next)}>
              More results
            </Link>
          )}
        </nav>
      )}
      <DialogRoot
        open={!!editor}
        onOpenChange={(open) => {
          if (!open && !busy) setEditor(undefined);
        }}
      >
        {editor && (
          <DialogContent className="max-h-[90dvh] overflow-y-auto">
            <DialogTitle className="text-xl font-semibold">
              {editor.action === "details"
                ? `${config.title} details`
                : `${editor.action === "create" ? "Create" : "Edit"} ${config.item}`}
            </DialogTitle>
            <DialogDescription className="mb-4 mt-1 text-sm text-muted-foreground">
              {editor.action === "details"
                ? (editor.row?.name ?? editor.row?.id)
                : "Complete the academic record fields."}
            </DialogDescription>
            {editor.action === "details" && editor.row ? (
              <dl className="grid grid-cols-2 gap-3 text-sm">
                {Object.entries(editor.row).map(([key, value]) => (
                  <div key={key}>
                    <dt className="font-semibold">{labels[key] ?? key}</dt>
                    <dd className="break-all">{display(key, value)}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <ValidatedForm<Record<string, unknown>>
                schema={formSchema}
                onSubmit={(values) =>
                  save(
                    editor.action === "edit" ? "edit" : "create",
                    editor.row,
                    values,
                  )
                }
                successMessage="Academic record updated."
              >
                {({ errors, submitting }) => (
                  <>
                    {Object.keys(formSchema.shape).map((key) => {
                      const optional = key === "sectionId" || key === "note";
                      const options = view.options[key];
                      const id = `academic-${key}`;
                      const attributes = {
                        id,
                        name: key,
                        defaultValue: editor.row?.[key] ?? "",
                        required: !optional,
                        "aria-invalid": !!errors[key],
                        "aria-describedby": errors[key]
                          ? `${id}-error`
                          : undefined,
                      };
                      return (
                        <FormField
                          key={key}
                          id={id}
                          label={labels[key] ?? key}
                          error={errors[key]}
                          required={!optional}
                        >
                          {options || key === "sectionRequired" ? (
                            <Select {...attributes}>
                              <option value="">
                                {optional ? "None" : "Select"}
                              </option>
                              {key === "sectionRequired" && (
                                <>
                                  <option value="yes">Yes</option>
                                  <option value="no">No</option>
                                </>
                              )}
                              {options
                                ?.filter(
                                  (item) =>
                                    ["active", "legacy"].includes(
                                      item.status,
                                    ) ||
                                    (key === "academicPeriodId" &&
                                      item.status === "draft"),
                                )
                                .map((item) => (
                                  <option key={item.id} value={item.id}>
                                    {item.name ?? item.id}
                                    {item.code ? ` (${item.code})` : ""}
                                  </option>
                                ))}
                            </Select>
                          ) : (
                            <Input
                              {...attributes}
                              type={
                                ["startsOn", "endsOn"].includes(key)
                                  ? "date"
                                  : ["credits", "year", "semester"].includes(
                                        key,
                                      )
                                    ? "number"
                                    : "text"
                              }
                            />
                          )}
                        </FormField>
                      );
                    })}
                    <Button type="submit" disabled={submitting}>
                      {submitting ? "Saving…" : "Save"}
                    </Button>
                  </>
                )}
              </ValidatedForm>
            )}
          </DialogContent>
        )}
      </DialogRoot>
    </div>
  );
}
