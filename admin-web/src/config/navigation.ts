import {
  BookOpen,
  Building2,
  CalendarDays,
  CalendarRange,
  ClipboardCheck,
  ClipboardList,
  GraduationCap,
  LayoutDashboard,
  Layers3,
  Settings,
  UserPlus,
  UsersRound,
} from "lucide-react";

export const navigation = [
  {
    title: "Workspace",
    items: [
      {
        slug: "dashboard",
        label: "Dashboard",
        icon: LayoutDashboard,
        description: "Find your administration tools and workspace settings.",
      },
    ],
  },
  {
    title: "People",
    items: [
      {
        slug: "students",
        label: "Students",
        icon: GraduationCap,
        description: "Review student profiles and account requests.",
      },
      {
        slug: "teachers",
        label: "Teachers",
        icon: UsersRound,
        description: "Manage teacher profiles and assignments.",
      },
    ],
  },
  {
    title: "Academics",
    items: [
      {
        slug: "departments",
        label: "Departments",
        icon: Building2,
        description: "Organize the university’s departments.",
      },
      {
        slug: "courses",
        label: "Courses",
        icon: BookOpen,
        description:
          "Manage the course catalog and its department relationships.",
      },
      {
        slug: "academic-years",
        label: "Academic years",
        icon: CalendarRange,
        description: "Define the academic year and its dates.",
      },
      {
        slug: "semesters",
        label: "Semesters",
        icon: CalendarDays,
        description: "Maintain semester definitions.",
      },
      {
        slug: "academic-periods",
        label: "Academic periods",
        icon: CalendarRange,
        description: "Set up academic calendar periods.",
      },
      {
        slug: "sections",
        label: "Sections",
        icon: Layers3,
        description: "Organize course sections and cohorts.",
      },
      {
        slug: "enrollment",
        label: "Enrollment",
        icon: UserPlus,
        description: "Manage enrollment across courses and sections.",
      },
      {
        slug: "teaching-assignments",
        label: "Teaching assignments",
        icon: ClipboardList,
        description:
          "Assign teachers to courses and sections by academic period.",
      },
      {
        slug: "schedules",
        label: "Schedules",
        icon: CalendarDays,
        description: "Coordinate classes and teacher assignments.",
      },
    ],
  },
  {
    title: "Operations",
    items: [
      {
        slug: "attendance",
        label: "Attendance",
        icon: ClipboardCheck,
        description: "Review attendance sessions and records.",
      },
      {
        slug: "reports",
        label: "Reports",
        icon: ClipboardList,
        description: "Review attendance trends and reporting tools.",
      },
      {
        slug: "settings",
        label: "Settings",
        icon: Settings,
        description: "Manage administration preferences and account settings.",
      },
    ],
  },
] as const;

export const destinations = navigation.flatMap(
  (group) =>
    [...group.items] as readonly (typeof navigation)[number]["items"][number][],
);
