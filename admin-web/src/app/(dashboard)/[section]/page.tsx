import { readSchedules } from "@/lib/admin/schedules";
import { readReports, defaultReportDates } from "@/lib/admin/reporting";
import {
  ScheduleManagement,
  ReportManagement,
} from "@/features/operations/management";
import { readTeachers } from "@/lib/admin/teachers";
import { TeacherManagement } from "@/features/teachers/management";
import { readStudents } from "@/lib/admin/students";
import { StudentManagement } from "@/features/students/management";
import { academic, academicKind } from "@/features/academic/contracts";
import { AcademicManagement } from "@/features/academic/management";
import { readAcademic } from "@/lib/admin/academic";
import { notFound } from "next/navigation";
import { requirePageAdmin } from "@/lib/admin/session";
import { destinations } from "@/config/navigation";
import { EmptyState, PageHeader } from "@/components/common/page";
import { Card } from "@/components/ui/card";

const sections = destinations.filter(
  (item) => item.slug !== "dashboard" && item.slug !== "settings",
);
type Props = {
  params: Promise<{ section: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export const dynamicParams = false;

export function generateStaticParams() {
  return sections.map((item) => ({ section: item.slug }));
}

export async function generateMetadata({ params }: Props) {
  const { section } = await params;
  return {
    title:
      sections.find((item) => item.slug === section)?.label ?? "Page not found",
  };
}

export default async function ManagementPage({ params, searchParams }: Props) {
  const admin = await requirePageAdmin();
  const { section } = await params;
  const item = sections.find((destination) => destination.slug === section);
  if (!item) notFound();
  if (section === "schedules" || section === "reports") {
    const query = Object.fromEntries(
      Object.entries(await searchParams).filter(
        (entry): entry is [string, string] =>
          typeof entry[1] === "string" && Boolean(entry[1]),
      ),
    );
    if (section === "schedules")
      return (
        <>
          <PageHeader
            title="Class schedules"
            description="Manage recurring classes and prevent conflicts."
          />
          <ScheduleManagement
            key={JSON.stringify(query)}
            {...await readSchedules(admin, query)}
            query={query}
          />
        </>
      );
    const reportQuery = { ...(await defaultReportDates(admin)), ...query };
    return (
      <>
        <PageHeader
          title="Attendance reports"
          description="Authoritative attendance with the shared provisional policy."
        />
        <ReportManagement
          report={await readReports(admin, reportQuery)}
          query={reportQuery}
        />
      </>
    );
  }
  if (section === "teachers") {
    const query = Object.fromEntries(
      Object.entries(await searchParams).filter(
        (entry): entry is [string, string] =>
          typeof entry[1] === "string" && Boolean(entry[1]),
      ),
    );
    const view = await readTeachers(admin, query);
    return (
      <>
        <PageHeader
          title="Teachers"
          description="Create teacher accounts and manage access."
        />
        <TeacherManagement
          key={JSON.stringify(query)}
          {...view}
          query={query}
        />
      </>
    );
  }
  if (section === "students") {
    const query = Object.fromEntries(
      Object.entries(await searchParams).filter(
        (entry): entry is [string, string] =>
          typeof entry[1] === "string" && Boolean(entry[1]),
      ),
    );
    const view = await readStudents(admin, query);
    return (
      <>
        <PageHeader
          title="Students"
          description="Review registrations and manage student accounts."
        />
        <StudentManagement
          key={JSON.stringify(query)}
          {...view}
          query={query}
        />
      </>
    );
  }
  const kind = academicKind.safeParse(section);
  if (kind.success) {
    const query = Object.fromEntries(
      Object.entries(await searchParams).filter(
        (entry): entry is [string, string] =>
          typeof entry[1] === "string" && Boolean(entry[1]),
      ),
    );
    const view = await readAcademic(admin, kind.data, query);
    return (
      <>
        <PageHeader
          title={academic[kind.data].title}
          description={item.description}
        />
        <AcademicManagement
          key={JSON.stringify(query)}
          kind={kind.data}
          view={view}
          query={query}
        />
      </>
    );
  }
  return (
    <>
      <PageHeader title={item.label} description={item.description} />
      <Card>
        <EmptyState
          title={`${item.label} management is coming`}
          description="This preview has no live records or management actions."
        />
      </Card>
    </>
  );
}
