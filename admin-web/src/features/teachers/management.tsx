"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { DataTable } from "@/components/common/data-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { ConfirmationDialog } from "@/components/ui/dialog";

type Teacher = {
  uid: string;
  name: string;
  email: string;
  status: string;
  teacherId: string;
  departmentId: string;
  specialization: string;
  revision: number;
};
async function post(operation: string, data: object) {
  const response = await fetch(`/api/admin/${operation}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const body = await response.json();
  if (!response.ok)
    throw new Error(body.message ?? "Could not complete this operation.");
  return body;
}
const labels = {
  name: "Full name",
  teacherId: "University staff ID",
  departmentId: "Department ID",
  specialization: "Specialization",
};
function Fields({ teacher }: { teacher?: Teacher }) {
  return (
    <>
      {(Object.keys(labels) as (keyof typeof labels)[]).map((key) => (
        <label key={key}>
          {labels[key]}
          <Input
            name={key}
            defaultValue={teacher?.[key]}
            required={key !== "specialization"}
            maxLength={
              key === "specialization" ? 200 : key === "name" ? 120 : 40
            }
          />
        </label>
      ))}
    </>
  );
}
export function TeacherManagement({
  rows,
  next,
  query,
}: {
  rows: Teacher[];
  next: string | null;
  query: Record<string, string>;
}) {
  const router = useRouter();
  const [requestId, setRequestId] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const params = new URLSearchParams(query);
  if (next) params.set("after", next);
  return (
    <div className="space-y-6">
      <form action="/teachers" className="grid gap-3 md:grid-cols-4">
        <label>
          Search field
          <Select name="field" defaultValue={query.field ?? "name"}>
            <option value="name">Full name</option>
            <option value="email">Email</option>
            <option value="teacherId">Staff ID</option>
          </Select>
        </label>
        <label>
          Exact search
          <Input name="search" defaultValue={query.search} />
        </label>
        <label>
          Status
          <Select name="status" defaultValue={query.status ?? ""}>
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </Select>
        </label>
        <label>
          Department ID
          <Input name="department" defaultValue={query.department} />
        </label>
        <Button>Search teachers</Button>
      </form>
      <p>
        Search matches complete values including case. Department filtering
        checks each bounded page; continue with Next results even if a page is
        empty. Sorting applies within the page.
      </p>
      <DataTable
        caption="Teachers"
        rows={rows}
        rowKey={(row) => row.uid}
        pageSize={25}
        columns={[
          {
            id: "name",
            header: "Name",
            cell: (row) => (
              <Link className="underline" href={`/teachers/${row.uid}`}>
                {row.name}
              </Link>
            ),
            sortValue: (row) => row.name,
          },
          { id: "staff", header: "Staff ID", cell: (row) => row.teacherId },
          { id: "email", header: "Email", cell: (row) => row.email },
          {
            id: "department",
            header: "Department",
            cell: (row) => row.departmentId,
          },
          { id: "status", header: "Status", cell: (row) => row.status },
        ]}
      />
      <nav aria-label="Teacher result pages" className="flex gap-4">
        <Link href="/teachers">First page</Link>
        {next && <Link href={`/teachers?${params}`}>Next results</Link>}
      </nav>
      <h2 className="text-xl font-semibold">Create teacher</h2>
      <p>
        Use a stable request ID to resume an interrupted provisioning request.
        Keep the same information when retrying. No password is created or
        displayed.
      </p>
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={async (event) => {
          event.preventDefault();
          if (busy) return;
          setBusy(true);
          setMessage("");
          const values = Object.fromEntries(new FormData(event.currentTarget));
          const key = requestId || crypto.randomUUID();
          setRequestId(key);
          try {
            const result = await post("provision-teacher", {
              ...values,
              requestId: key,
            });
            setMessage(
              `Teacher created. Open the profile to send password setup. Request ${key}`,
            );
            router.push(`/teachers/${result.uid}`);
          } catch (error) {
            setMessage(
              error instanceof Error
                ? error.message
                : "Provisioning failed; retry with the same request ID.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <Fields />
        <label>
          Email
          <Input name="email" type="email" required maxLength={254} />
        </label>
        <label>
          Provisioning request ID
          <Input
            value={requestId}
            onChange={(event) => setRequestId(event.target.value)}
            placeholder="Generated on first submission"
            disabled={busy}
          />
        </label>
        <Button disabled={busy}>Create teacher</Button>
      </form>
      <p role="status">{message}</p>
    </div>
  );
}
export function TeacherProfile({
  teacher,
  assignments,
  more,
}: {
  teacher: Teacher;
  assignments: {
    id: string;
    courseId: string;
    period: string;
    section: string;
    status: string;
  }[];
  more: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function mutate(operation: string, fields?: object) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      await post("teacher", {
        operation,
        teacherUid: teacher.uid,
        ...(fields ? { fields } : {}),
      });
      setMessage(
        operation === "invite"
          ? "Password setup requested. Check the teacher's email."
          : "Teacher updated.",
      );
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Operation failed.");
    } finally {
      setBusy(false);
    }
  }
  const action = teacher.status === "active" ? "deactivate" : "activate";
  return (
    <div className="space-y-6">
      <p>
        {teacher.email} · {teacher.status}. Email is read-only.
      </p>
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          void mutate("profile", {
            ...Object.fromEntries(new FormData(event.currentTarget)),
            revision: teacher.revision,
          });
        }}
      >
        <Fields teacher={teacher} />
        <Button disabled={busy}>Save teacher profile</Button>
      </form>
      <p role="status">{message}</p>
      <ConfirmationDialog
        title={`${action} teacher`}
        description={`${teacher.name} · ${teacher.teacherId} · Currently ${teacher.status}. Confirm ${action}.`}
        confirmLabel="Confirm"
        onConfirm={() => {
          void mutate(action);
        }}
        trigger={
          <Button disabled={busy} variant="outline">
            {action === "activate" ? "Activate" : "Deactivate"}
          </Button>
        }
      />
      <Button
        disabled={busy || teacher.status !== "active"}
        onClick={() => {
          void mutate("invite");
        }}
      >
        Send password setup
      </Button>
      <h2 className="text-xl font-semibold">Teaching assignments</h2>
      <Link
        className="underline"
        href={`/teaching-assignments?field=teacherUid&value=${teacher.uid}`}
      >
        Manage course, period and section assignments
      </Link>
      <DataTable
        caption="Teaching assignments"
        rows={assignments}
        rowKey={(row) => row.id}
        columns={[
          { id: "course", header: "Course", cell: (row) => row.courseId },
          { id: "period", header: "Period", cell: (row) => row.period },
          { id: "section", header: "Section", cell: (row) => row.section },
          { id: "status", header: "Status", cell: (row) => row.status },
        ]}
      />
      {more && (
        <p>Showing first100 assignments. Continue in assignment management.</p>
      )}
    </div>
  );
}
