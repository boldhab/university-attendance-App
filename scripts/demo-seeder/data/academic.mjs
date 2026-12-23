export const departments = [
  { id: "dept-cs", name: "Computer Science", status: "active" },
  { id: "dept-ee", name: "Electrical Engineering", status: "active" },
  { id: "dept-ba", name: "Business Administration", status: "active" },
];

export const academicPeriods = [
  {
    id: "period-2026-fall",
    name: "Fall 2026",
    status: "active",
    startDate: "2026-09-01",
    endDate: "2026-12-20",
  },
];

export const courses = [
  {
    id: "course-cs101",
    code: "CS101",
    name: "Introduction to Computer Science",
    departmentId: "dept-cs",
    year: "1",
    semester: "1",
    status: "active",
  },
  {
    id: "course-cs204",
    code: "CS204",
    name: "Data Structures & Algorithms",
    departmentId: "dept-cs",
    year: "2",
    semester: "1",
    status: "active",
  },
  {
    id: "course-ee210",
    code: "EE210",
    name: "Digital Logic Design",
    departmentId: "dept-ee",
    year: "2",
    semester: "1",
    status: "active",
  },
];

export const courseSections = [
  {
    id: "sec-cs101-a",
    courseId: "course-cs101",
    periodId: "period-2026-fall",
    name: "Section A",
    status: "active",
  },
  {
    id: "sec-cs204-a",
    courseId: "course-cs204",
    periodId: "period-2026-fall",
    name: "Section A",
    status: "active",
  },
  {
    id: "sec-ee210-a",
    courseId: "course-ee210",
    periodId: "period-2026-fall",
    name: "Section A",
    status: "active",
  },
];
