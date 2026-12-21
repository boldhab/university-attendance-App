import { notFound } from "next/navigation";
import { requirePageAdmin } from "@/lib/admin/session";
import { readTeacher } from "@/lib/admin/teachers";
import { AdminFailure } from "@/lib/admin/failure";
import { TeacherProfile } from "@/features/teachers/management";
import { PageHeader } from "@/components/common/page";
export default async function TeacherPage({
  params,
}: {
  params: Promise<{ teacherUid: string }>;
}) {
  const admin = await requirePageAdmin();
  const { teacherUid } = await params;
  const details = await readTeacher(admin, teacherUid).catch((error) => {
    if (error instanceof AdminFailure && error.status === 404) notFound();
    throw error;
  });
  return (
    <>
      <PageHeader
        title={details.teacher.name}
        description="Manage teacher identity, access and teaching assignments."
      />
      <TeacherProfile key={JSON.stringify(details.teacher)} {...details} />
    </>
  );
}
