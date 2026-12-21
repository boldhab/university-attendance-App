import { notFound } from "next/navigation";
import { AdminFailure } from "@/lib/admin/failure";
import { requirePageAdmin } from "@/lib/admin/session";
import { readStudent } from "@/lib/admin/students";
import { StudentProfile } from "@/features/students/management";
import { PageHeader } from "@/components/common/page";

export default async function StudentPage({
  params,
}: {
  params: Promise<{ studentUid: string }>;
}) {
  const admin = await requirePageAdmin();
  const { studentUid } = await params;
  const details = await readStudent(admin, studentUid).catch((error) => {
    if (error instanceof AdminFailure && error.status === 404) notFound();
    throw error;
  });
  return (
    <>
      <PageHeader
        title={details.student.name || "Student profile"}
        description="Review identity, academic information and account access."
      />
      <StudentProfile key={JSON.stringify(details.student)} {...details} />
    </>
  );
}
