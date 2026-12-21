import { z } from "zod";

const label = z.string().trim().min(1).max(120);
const code = z
  .string()
  .trim()
  .regex(
    /^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/,
    "Enter up to 40 letters, numbers, hyphens or underscores.",
  )
  .transform((value) => value.toUpperCase());
export const academicId = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/);
const cohort = z.string().regex(/^[1-9][0-9]?$/);
const date = z.iso.date();
const dates = { startsOn: date, endsOn: date };
const name = { name: label };
const note = { note: z.string().trim().max(300) };
const scope = {
  courseId: academicId,
  academicPeriodId: academicId,
  sectionId: z.union([academicId, z.literal("")]),
};
const courseDetails = {
  ...name,
  credits: z.coerce.number<string>().int().min(1).max(60),
};

export const academic = {
  departments: {
    title: "Departments",
    item: "department",
    collection: "departments",
    create: z.strictObject({ code, ...name }),
    edit: z.strictObject(name),
    finish: "Archive",
  },
  courses: {
    title: "Courses",
    item: "course",
    collection: "courses",
    create: z.strictObject({
      code,
      ...courseDetails,
      departmentId: academicId,
      year: cohort,
      semester: cohort,
      sectionRequired: z.enum(["yes", "no"]),
    }),
    edit: z.strictObject(courseDetails),
    finish: "Archive",
  },
  "academic-years": {
    title: "Academic years",
    item: "academic year",
    collection: "academic_years",
    create: z.strictObject({ code, ...name, ...dates }),
    edit: z.strictObject({ ...name, ...dates }),
    finish: "Archive",
  },
  semesters: {
    title: "Semesters",
    item: "semester",
    collection: "semesters",
    create: z.strictObject({ code, ...name }),
    edit: z.strictObject(name),
    finish: "Archive",
  },
  "academic-periods": {
    title: "Academic calendar",
    item: "academic period",
    collection: "academic_periods",
    create: z.strictObject({
      ...name,
      ...dates,
      yearId: academicId,
      semesterId: academicId,
    }),
    edit: z.strictObject({ ...name, ...dates }),
    finish: "Archive",
  },
  sections: {
    title: "Sections",
    item: "section",
    collection: "course_sections",
    create: z.strictObject({
      code,
      ...name,
      courseId: academicId,
      academicPeriodId: academicId,
    }),
    edit: z.strictObject(name),
    finish: "Archive",
  },
  enrollment: {
    title: "Enrollment",
    item: "enrollment",
    collection: "student_course_enrollments",
    create: z.strictObject({ ...scope, studentUid: academicId, ...note }),
    edit: z.strictObject(note),
    finish: "Withdraw",
  },
  "teaching-assignments": {
    title: "Teaching assignments",
    item: "assignment",
    collection: "teacher_course_assignments",
    create: z.strictObject({ ...scope, teacherUid: academicId, ...note }),
    edit: z.strictObject(note),
    finish: "End",
  },
} as const;

export type AcademicKind = keyof typeof academic;
export const academicKind = z.enum(
  Object.keys(academic) as [AcademicKind, ...AcademicKind[]],
);
export const academicAction = z.strictObject({
  kind: academicKind,
  action: z.enum(["create", "edit", "finish", "activate", "close"]),
  id: academicId.optional(),
  fields: z.record(z.string(), z.string().max(300)),
});
export type AcademicRow = Record<string, string> & {
  id: string;
  status: string;
};
export type AcademicView = {
  rows: AcademicRow[];
  options: Record<string, AcademicRow[]>;
  next: string | null;
};
