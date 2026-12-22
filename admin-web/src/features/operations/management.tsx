"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/common/data-table";
import { ConfirmationDialog } from "@/components/ui/dialog";
import { buildAttendanceReportCsv } from "@/lib/admin/export";
import { buildAttendanceReportPrintableHtml } from "@/lib/admin/export-pdf";
async function post(operation: string, data: object) {
  const response = await fetch(`/api/admin/${operation}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.message ?? "Operation failed.");
  return body;
}
type Row = { id: string; [key: string]: unknown };
export function ScheduleManagement({
  rows,
  next,
  query,
}: {
  rows: Row[];
  next: string | null;
  query: Record<string, string>;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<Row | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const params = new URLSearchParams(query);
  if (next) params.set("after", next);
  async function mutate(operation: string, fields?: object, row = selected) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      await post("schedule", {
        operation,
        ...(row ? { id: row.id, revision: row.revision ?? 0 } : {}),
        ...(fields ? { fields } : {}),
      });
      setMessage("Schedule saved.");
      setSelected(null);
      router.refresh();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Schedule update failed.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-6">
      <p>
        Recurring weekly classes use the institution time zone saved with each
        schedule. Overnight classes must be split. Adjacent classes are
        permitted. Changes apply to future sessions.
      </p>
      <form action="/schedules" className="grid gap-3 md:grid-cols-3">
        {["teacherUid", "courseId", "academicPeriodId"].map((key) => (
          <label key={key}>
            {
              (
                {
                  teacherUid: "Teacher UID",
                  courseId: "Course ID",
                  academicPeriodId: "Academic period ID",
                } as Record<string, string>
              )[key]
            }
            <Input name={key} defaultValue={query[key]} />
          </label>
        ))}
        <label>
          Status
          <Select name="status" defaultValue={query.status ?? ""}>
            <option value="">All</option>
            {["active", "cancelled", "archived"].map((value) => (
              <option key={value}>{value}</option>
            ))}
          </Select>
        </label>
        <Button>Filter schedules</Button>
      </form>
      <DataTable
        caption="Schedules"
        rows={rows}
        rowKey={(row) => row.id}
        columns={[
          {
            id: "course",
            header: "Course",
            cell: (row) => String(row.courseId),
          },
          {
            id: "teacher",
            header: "Teacher",
            cell: (row) => String(row.teacherUid),
          },
          {
            id: "group",
            header: "Group / section",
            cell: (row) =>
              `${row.departmentId} · ${row.year}/${row.semester} · ${row.sectionId ?? "All sections"}`,
          },
          {
            id: "time",
            header: "Class time",
            cell: (row) => `${row.dayOfWeek} ${row.startTime}–${row.endTime}`,
          },
          {
            id: "status",
            header: "Status",
            cell: (row) => String(row.status ?? "Legacy"),
          },
          {
            id: "actions",
            header: "Actions",
            cell: (row) => (
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setSelected(row)}>
                  Edit
                </Button>
                {["cancel", "archive"].map((action) => (
                  <ConfirmationDialog
                    key={action}
                    title={`${action} schedule`}
                    description={`${row.courseId} · ${row.dayOfWeek} ${row.startTime}. Historical sessions are retained.`}
                    confirmLabel="Confirm"
                    onConfirm={() => {
                      void mutate(action, undefined, row);
                    }}
                    trigger={
                      <Button disabled={busy} variant="outline">
                        {action}
                      </Button>
                    }
                  />
                ))}
              </div>
            ),
          },
        ]}
      />
      <nav className="flex gap-4">
        <Link href="/schedules">First page</Link>
        {next && <Link href={`/schedules?${params}`}>Next schedules</Link>}
      </nav>
      <h2 className="text-xl font-semibold">
        {selected ? "Edit schedule" : "Create schedule"}
      </h2>
      <form
        key={selected?.id ?? "new"}
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          const fields = Object.fromEntries(new FormData(event.currentTarget));
          void mutate(selected ? "edit" : "create", {
            ...fields,
            sectionId: fields.sectionId || null,
          });
        }}
      >
        {(
          ["teacherUid", "courseId", "academicPeriodId", "sectionId"] as const
        ).map((key) => (
          <label key={key}>
            {
              {
                teacherUid: "Teacher UID",
                courseId: "Course ID",
                academicPeriodId: "Academic period ID",
                sectionId: "Section ID (optional)",
              }[key]
            }
            <Input
              name={key}
              required={key !== "sectionId"}
              defaultValue={String(selected?.[key] ?? "")}
            />
          </label>
        ))}
        <label>
          Class day
          <Select
            name="dayOfWeek"
            defaultValue={String(selected?.dayOfWeek ?? "Monday")}
          >
            {[
              "Monday",
              "Tuesday",
              "Wednesday",
              "Thursday",
              "Friday",
              "Saturday",
              "Sunday",
            ].map((day) => (
              <option key={day}>{day}</option>
            ))}
          </Select>
        </label>
        {(["startTime", "endTime"] as const).map((key) => (
          <label key={key}>
            {key === "startTime" ? "Start time" : "End time"}
            <Input
              type="time"
              name={key}
              required
              defaultValue={String(selected?.[key] ?? "")}
            />
          </label>
        ))}
        <Button disabled={busy}>Save schedule</Button>
        {selected && (
          <Button
            type="button"
            variant="outline"
            onClick={() => setSelected(null)}
          >
            New schedule
          </Button>
        )}
      </form>
      <p role="status">{message}</p>
    </div>
  );
}
type Report = {
  totals: {
    presentCount: number;
    absentCount: number;
    permissionCount: number;
    attendancePercentage: number | null;
    incomplete: boolean;
  };
  rows: {
    studentUid: string;
    name: string;
    courseId: string | null;
    totals: { attendancePercentage: number | null };
  }[];
  sessions: {
    id: string;
    courseId: string | null;
    startedAt: number | null;
    totals: {
      presentCount: number;
      absentCount: number;
      permissionCount: number;
    };
  }[];
  trends: {
    date: string;
    present: number;
    absent: number;
    permission: number;
  }[];
  history: {
    id: string;
    studentUid: string | null;
    status: string;
    sessionId: string;
  }[];
  next: string | null;
  policy: string;
  scope: string;
};
export function ReportManagement({
  report,
  query,
}: {
  report: Report;
  query: Record<string, string>;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [requestId, setRequestId] = useState("");
  const params = new URLSearchParams(query);
  if (report.next) params.set("after", report.next);
  return (
    <div className="space-y-6">
      <form action="/reports" className="grid gap-3 md:grid-cols-3">
        {[
          "from",
          "to",
          "studentUid",
          "teacherUid",
          "courseId",
          "departmentId",
          "periodId",
          "semesterId",
        ].map((key) => (
          <label key={key}>
            {
              (
                {
                  from: "From date",
                  to: "Through date",
                  studentUid: "Student UID",
                  teacherUid: "Teacher UID",
                  courseId: "Course ID",
                  departmentId: "Department ID",
                  periodId: "Academic period ID",
                  semesterId: "Semester ID",
                } as Record<string, string>
              )[key]
            }
            <Input
              name={key}
              type={key === "from" || key === "to" ? "date" : "text"}
              defaultValue={query[key]}
              required={key === "from" || key === "to"}
            />
          </label>
        ))}
        <Button>Run report</Button>
      </form>
      <p>{report.policy} · Institutional approval pending.</p>
      <p>{report.scope}</p>
      {report.totals.incomplete && (
        <p role="status">
          Incomplete historical data. Unresolved eligibility is excluded from
          the percentage.
        </p>
      )}
      <p>
        Present {report.totals.presentCount} · Absent{" "}
        {report.totals.absentCount} · Permission {report.totals.permissionCount}{" "}
        · Attendance{" "}
        {report.totals.attendancePercentage === null
          ? "Undefined"
          : `${report.totals.attendancePercentage}%`}
      </p>
      <DataTable
        caption="Attendance by student and course"
        rows={report.rows}
        rowKey={(row) =>
          `${row.studentUid}:${row.courseId}:${report.rows.indexOf(row)}`
        }
        columns={[
          { id: "name", header: "Student", cell: (row) => row.name },
          {
            id: "course",
            header: "Course",
            cell: (row) => row.courseId ?? "Historical course",
          },
          {
            id: "rate",
            header: "Attendance",
            cell: (row) =>
              row.totals.attendancePercentage === null
                ? "Undefined"
                : `${row.totals.attendancePercentage}%`,
          },
        ]}
      />
      <h2 className="text-xl font-semibold">Daily trend</h2>
      <DataTable
        caption="Attendance trends for this page"
        rows={report.trends}
        rowKey={(row) => row.date}
        columns={[
          { id: "date", header: "Date", cell: (row) => row.date },
          { id: "present", header: "Present", cell: (row) => row.present },
          { id: "absent", header: "Absent", cell: (row) => row.absent },
          {
            id: "permission",
            header: "Permission",
            cell: (row) => row.permission,
          },
        ]}
      />
      <DataTable
        caption="Recorded attendance"
        rows={report.history}
        rowKey={(row) => row.id}
        columns={[
          {
            id: "record",
            header: "Record ID",
            cell: (row) => <code className="break-all">{row.id}</code>,
          },
          { id: "status", header: "Status", cell: (row) => row.status },
          { id: "session", header: "Session", cell: (row) => row.sessionId },
        ]}
      />
      {report.next && (
        <Link className="underline" href={`/reports?${params}`}>
          Next report page
        </Link>
      )}
      <h2 className="text-xl font-semibold">Correct recorded attendance</h2>
      <p>
        Only existing canonical records can be corrected. Record identity and
        original timestamp are preserved; a reason and immutable audit entry are
        required.
      </p>
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={async (event) => {
          event.preventDefault();
          if (busy) return;
          setBusy(true);
          setMessage("");
          const fields = Object.fromEntries(new FormData(event.currentTarget));
          const key = requestId || crypto.randomUUID();
          setRequestId(key);
          try {
            await post("correction", { ...fields, requestId: key });
            setMessage("Correction recorded.");
            setRequestId("");
            router.refresh();
          } catch (error) {
            setMessage(
              error instanceof Error
                ? error.message
                : "Correction failed. Retry with unchanged fields.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Record ID
          <Input name="recordId" required pattern="[a-f0-9]{64}" />
        </label>
        {["expectedStatus", "status"].map((key) => (
          <label key={key}>
            {key === "status" ? "New status" : "Current status"}
            <Select name={key}>
              {["Present", "Absent", "Permission"].map((status) => (
                <option key={status}>{status}</option>
              ))}
            </Select>
          </label>
        ))}
        <label>
          Correction reason
          <Input name="reason" required minLength={5} maxLength={500} />
        </label>
        <Button disabled={busy}>Record correction</Button>
      </form>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            const csv = buildAttendanceReportCsv(
              {
                generatedAt: new Date().toISOString(),
                academicPeriod: query.periodId || "All",
                filters: JSON.stringify(query),
                totalsLabel: `${report.sessions.length} session(s)`,
              },
              report.sessions.map((s) => ({
                sessionId: s.id,
                date: s.startedAt ? new Date(s.startedAt).toISOString() : "",
                courseName: s.courseId ?? "",
                status: `${s.totals.presentCount} present / ${s.totals.absentCount} absent`,
              })),
            );
            const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = "attendify-attendance-report.csv";
            a.click();
            URL.revokeObjectURL(url);
          }}
        >
          Export CSV
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            const html = buildAttendanceReportPrintableHtml(
              {
                generatedAt: new Date().toISOString(),
                academicPeriod: query.periodId || "All",
                filters: JSON.stringify(query),
                totalsLabel: `${report.sessions.length} session(s)`,
              },
              report.sessions.map((s) => ({
                sessionId: s.id,
                date: s.startedAt ? new Date(s.startedAt).toISOString() : "",
                courseName: s.courseId ?? "",
                status: `${s.totals.presentCount} present / ${s.totals.absentCount} absent`,
              })),
            );
            const win = window.open("", "_blank", "noopener,noreferrer");
            if (win) {
              win.document.write(html);
              win.document.close();
              win.print();
            }
          }}
        >
          Print / Export PDF
        </Button>
      </div>
      <form
        className="grid gap-3 md:grid-cols-4 border-t pt-4"
        onSubmit={async (event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          setBusy(true);
          try {
            const res = await post("correction-override", {
              requestId: String(data.get("overrideRequestId") ?? "").trim(),
              decision: String(data.get("overrideDecision") ?? "APPROVE"),
              overrideReason: String(data.get("overrideReason") ?? "").trim(),
              idempotencyKey: crypto.randomUUID(),
            });
            setMessage(
              `Override recorded (${res.newDecision}, rev ${res.revision}).`,
            );
            router.refresh();
          } catch (error) {
            setMessage(
              error instanceof Error ? error.message : "Override failed.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Correction Request ID
          <Input name="overrideRequestId" required />
        </label>
        <label>
          Override Decision
          <Select name="overrideDecision">
            <option value="APPROVE">APPROVE</option>
            <option value="REJECT">REJECT</option>
          </Select>
        </label>
        <label>
          Override Reason
          <Input name="overrideReason" required minLength={5} maxLength={500} />
        </label>
        <Button disabled={busy}>Override Decision</Button>
      </form>
      <p role="status">{message}</p>
    </div>
  );
}
