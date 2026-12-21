"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { DataTable } from "@/components/common/data-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { ConfirmationDialog } from "@/components/ui/dialog";
import { submitAdmin } from "@/lib/admin/web-client";

export type StudentRow = {
  uid: string;
  name: string;
  email: string;
  status: string;
  studentId: string;
  departmentId: string;
  year: string;
  semester: string;
  revision: number;
  registeredAt: number | null;
  approvedAt: number | null;
  lastAction: string | null;
};

export function StudentManagement({
  rows,
  next,
  query,
}: {
  rows: StudentRow[];
  next: string | null;
  query: Record<string, string>;
}) {
  const params = new URLSearchParams(query);
  const firstParams = new URLSearchParams(query);
  firstParams.delete("after");
  if (next) params.set("after", next);
  return (
    <div className="space-y-6">
      <form className="grid gap-3 md:grid-cols-4" action="/students">
        <label>
          Search field
          <Select name="field" defaultValue={query.field ?? "name"}>
            <option value="name">Full name</option>
            <option value="email">Email</option>
            <option value="studentId">Student ID</option>
          </Select>
        </label>
        <label>
          Exact search
          <Input name="search" defaultValue={query.search} maxLength={120} />
        </label>
        <label>
          Account status
          <Select name="status" defaultValue={query.status ?? ""}>
            <option value="">All statuses</option>
            <option value="pending">Pending review</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </Select>
        </label>
        <label>
          Department ID
          <Input
            name="department"
            defaultValue={query.department}
            maxLength={128}
          />
        </label>
        <label>
          Year of study
          <Input name="year" defaultValue={query.year} pattern="[1-9][0-9]?" />
        </label>
        <label>
          Cohort semester
          <Input
            name="semester"
            defaultValue={query.semester}
            pattern="[1-9][0-9]?"
          />
        </label>
        <Button type="submit" className="self-end">
          Search students
        </Button>
      </form>
      <p className="text-sm text-muted-foreground">
        Search matches the complete name, email or student ID exactly, including
        case. Column sorting applies to the current page. Each result page
        checks up to 25 matching accounts; academic filters may leave a page
        empty. Continue with Next results while it is available.
      </p>
      <Link href="/students?status=pending" className="underline">
        Review pending registrations
      </Link>
      <DataTable
        caption="Students"
        rows={rows}
        rowKey={(row) => row.uid}
        pageSize={25}
        columns={[
          {
            id: "name",
            header: "Name",
            cell: (row) => (
              <Link className="underline" href={`/students/${row.uid}`}>
                {row.name || "Incomplete name"}
              </Link>
            ),
            sortValue: (row) => row.name,
          },
          {
            id: "studentId",
            header: "Student ID",
            cell: (row) => row.studentId || "Missing",
            sortValue: (row) => row.studentId,
          },
          {
            id: "department",
            header: "Department",
            cell: (row) => row.departmentId || "Missing",
          },
          { id: "email", header: "Email", cell: (row) => row.email },
          {
            id: "status",
            header: "Status",
            cell: (row) =>
              row.lastAction === "reject" ? "Rejected · inactive" : row.status,
          },
          {
            id: "year",
            header: "Year / semester",
            cell: (row) =>
              `${row.year || "Missing"} / ${row.semester || "Missing"}`,
          },
          {
            id: "registeredAt",
            header: "Registered",
            cell: (row) =>
              row.registeredAt
                ? new Date(row.registeredAt).toLocaleDateString()
                : "Unavailable",
            sortValue: (row) => row.registeredAt ?? 0,
          },
        ]}
      />
      <nav aria-label="Student result pages" className="flex gap-4">
        {query.after && (
          <Link href={`/students?${firstParams}`} className="underline">
            First page
          </Link>
        )}
        {next && (
          <Link href={`/students?${params}`} className="underline">
            Next results
          </Link>
        )}
      </nav>
    </div>
  );
}

export function StudentProfile({
  student,
  enrollments,
  moreEnrollments,
  departments,
  attendance,
  lifecycle,
}: {
  student: StudentRow;
  enrollments: {
    id: string;
    courseId: string;
    academicPeriodId: string;
    sectionId: string | null;
    status: string;
  }[];
  moreEnrollments: boolean;
  lifecycle: { event: string; at: number }[];
  departments: { id: string; name: string }[];
  attendance: {
    presentCount: number;
    absentCount: number;
    permissionCount: number;
    attendancePercentage: number | null;
    incomplete: boolean;
  } | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function mutate(operation: string, fields?: object) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      await submitAdmin("student", {
        operation,
        studentUid: student.uid,
        ...(fields ? { fields } : {}),
      });
      setMessage("Student account updated.");
      router.refresh();
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Could not update this student.",
      );
    } finally {
      setBusy(false);
    }
  }
  const actions =
    student.status === "pending"
      ? ["approve", "reject"]
      : student.status === "active"
        ? ["deactivate"]
        : student.lastAction === "deactivate"
          ? ["activate"]
          : [];
  return (
    <div className="space-y-6">
      <p>
        {student.email} · {student.status}
        {student.lastAction === "reject" ? " · Registration rejected" : ""}
      </p>
      <p className="text-sm text-muted-foreground">
        Email is read-only and must match the sign-in account. Missing academic
        information must be corrected before approval.
      </p>
      <dl className="grid gap-2 sm:grid-cols-2">
        {lifecycle.map((item) => (
          <div key={item.event}>
            <dt>
              {
                (
                  {
                    createdAt: "Registered",
                    approvedAt: "Approved",
                    rejectedAt: "Rejected",
                    activatedAt: "Activated",
                    deactivatedAt: "Deactivated",
                    updatedAt: "Updated",
                  } as Record<string, string>
                )[item.event]
              }
            </dt>
            <dd>{new Date(item.at).toLocaleString()}</dd>
          </div>
        ))}
      </dl>
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          const fields = Object.fromEntries(new FormData(event.currentTarget));
          void mutate("profile", { ...fields, revision: student.revision });
        }}
      >
        {(
          ["name", "studentId", "departmentId", "year", "semester"] as const
        ).map((field) => (
          <label key={field}>
            {
              {
                name: "Full name",
                studentId: "University student ID",
                departmentId: "Department ID",
                year: "Year of study",
                semester: "Cohort semester",
              }[field]
            }
            {field === "departmentId" ? (
              <Select
                name={field}
                defaultValue={student.departmentId}
                disabled={busy}
                required
              >
                <option value="">Choose department</option>
                {!departments.some(
                  (dept) => dept.id === student.departmentId,
                ) &&
                  student.departmentId && (
                    <option value={student.departmentId}>
                      Unavailable department: {student.departmentId}
                    </option>
                  )}
                {departments.map((dept) => (
                  <option key={dept.id} value={dept.id}>
                    {dept.name}
                  </option>
                ))}
              </Select>
            ) : (
              <Input
                name={field}
                defaultValue={student[field]}
                required
                disabled={busy}
                maxLength={field === "name" ? 100 : 40}
                pattern={
                  field === "year" || field === "semester"
                    ? "[1-9][0-9]?"
                    : undefined
                }
              />
            )}
          </label>
        ))}
        <Button type="submit" disabled={busy} className="self-end">
          Save profile
        </Button>
      </form>
      <p role="status">{message}</p>
      <div className="flex flex-wrap gap-3">
        {actions.map((action) => (
          <ConfirmationDialog
            key={action}
            title={`${action[0]!.toUpperCase() + action.slice(1)} student`}
            description={`${student.name} · ${student.studentId} · Currently ${student.status}. Confirm this account action.`}
            confirmLabel="Confirm"
            onConfirm={() => {
              void mutate(action);
            }}
            trigger={
              <Button variant="outline" disabled={busy}>
                {action[0]!.toUpperCase() + action.slice(1)}
              </Button>
            }
          />
        ))}
      </div>
      <h2 className="text-xl font-semibold">Attendance summary</h2>
      <p>
        {attendance
          ? `${attendance.incomplete ? "Incomplete historical coverage · " : ""}Present: ${attendance.presentCount} · Absent: ${attendance.absentCount} · Permission: ${attendance.permissionCount} · Attendance: ${attendance.attendancePercentage === null ? "No eligible sessions" : `${attendance.attendancePercentage}%`}`
          : "Attendance summary exceeds the supported scope. Use attendance reports."}
      </p>
      <h2 className="text-xl font-semibold">Academic enrollment</h2>
      <p>
        Calendar periods and course sections are assigned through course
        enrollment. Year of study and cohort semester are profile attributes.
      </p>
      <Link
        className="underline"
        href={`/enrollment?field=studentUid&value=${student.uid}`}
      >
        Manage course enrollment and sections
      </Link>
      <DataTable
        caption="Course enrollments"
        rows={enrollments}
        rowKey={(row) => row.id}
        columns={[
          { id: "course", header: "Course", cell: (row) => row.courseId },
          {
            id: "period",
            header: "Academic period",
            cell: (row) => row.academicPeriodId,
          },
          {
            id: "section",
            header: "Section",
            cell: (row) => row.sectionId ?? "No section",
          },
          { id: "status", header: "Status", cell: (row) => row.status },
        ]}
      />
      {moreEnrollments && (
        <p>
          Showing the first 100 enrollments. Open enrollment management to
          continue.
        </p>
      )}
    </div>
  );
}
