import Link from "next/link";
import {
  GraduationCap,
  UsersRound,
  Building2,
  CalendarCheck2,
  Clock3,
} from "lucide-react";
import { PageHeader, EmptyState } from "@/components/common/page";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/select";
import type { DashboardFilters, readDashboard } from "@/lib/admin/dashboard";

const date = new Intl.DateTimeFormat("en", {
  timeZone: "UTC",
  month: "short",
  day: "numeric",
  year: "numeric",
});
const dayLabel = new Intl.DateTimeFormat("en", {
  timeZone: "UTC",
  month: "short",
  day: "numeric",
});
const statuses = [
  { name: "Present", color: "bg-primary", badge: "success" },
  { name: "Absent", color: "bg-destructive", badge: "error" },
  { name: "Permission", color: "bg-warning", badge: "warning" },
] as const;
const accountMetrics = [
  "Total students",
  "Active students",
  "Pending student accounts",
  "Total teachers",
  "Active teachers",
  "Departments",
  "Courses",
];

export function Dashboard({
  data,
  filters,
}: {
  data: Awaited<ReturnType<typeof readDashboard>>;
  filters: DashboardFilters;
}) {
  const trendMaximum = Math.max(
    1,
    ...data.trend.map(
      (bucket) => bucket.Present + bucket.Absent + bucket.Permission,
    ),
  );
  const recorded = Object.values(data.distribution ?? {}).reduce(
    (a, b) => a + b,
    0,
  );
  return (
    <>
      <PageHeader
        title="Dashboard"
        description="University administration and attendance activity."
      />
      <section
        className="rounded-xl bg-primary p-5 text-primary-foreground sm:p-7"
        aria-labelledby="overview-title"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 id="overview-title" className="text-2xl font-semibold">
              Administration overview
            </h2>
            <p className="mt-2">
              Account totals and recent attendance from the demo database.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link href="/students">Students</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/attendance">Attendance</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/settings">Settings</Link>
            </Button>
          </div>
        </div>
      </section>
      <section
        aria-label="Account and catalog counts"
        className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4"
      >
        {accountMetrics.map((label, index) => {
          const Icon =
            index < 3 ? GraduationCap : index < 5 ? UsersRound : Building2;
          return (
            <Card key={label} className="p-4">
              <Icon aria-hidden="true" className="mb-2 size-4 text-primary" />
              <p className="text-sm text-muted-foreground">{label}</p>
              <p
                className="mt-1 text-2xl font-semibold tabular-nums"
                data-testid={`metric-${index}`}
              >
                {data.totals[index]?.toLocaleString("en")}
              </p>
            </Card>
          );
        })}
      </section>

      <section className="mt-7" aria-labelledby="attendance-title">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 id="attendance-title" className="text-xl font-semibold">
            Attendance overview
          </h2>
          <Badge variant="warning">Provisional</Badge>
        </div>
        <p className="mb-4 text-sm text-muted-foreground">
          Eligible outcomes from finalized sessions, grouped by session start in
          UTC. Permission is excluded from the provisional rate.
        </p>
        <Card className="mb-4 p-4">
          <form className="flex flex-wrap items-end gap-3" action="/dashboard">
            <label className="grid gap-1 text-sm font-medium">
              Date range
              <Select name="days" defaultValue={String(filters.days)}>
                <option value="7">Last 7 days</option>
                <option value="30">Last 30 days</option>
              </Select>
            </label>
            {(["department", "course", "period", "section"] as const).map(
              (key) => (
                <label key={key} className="grid gap-1 text-sm font-medium">
                  {
                    {
                      department: "Department",
                      course: "Course",
                      period: "Academic period",
                      section: "Section",
                    }[key]
                  }
                  <Select
                    name={key}
                    defaultValue={filters[key]}
                    className="max-w-56"
                  >
                    <option value="">
                      {data.groups[key].length ? "All" : "Unavailable"}
                    </option>
                    {data.groups[key].map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.name}
                      </option>
                    ))}
                    {filters[key] &&
                      !data.groups[key].some(
                        (option) => option.id === filters[key],
                      ) && <option value={filters[key]}>Selected ID</option>}
                  </Select>
                </label>
              ),
            )}
            <Button type="submit">Apply filters</Button>
            <Button asChild variant="ghost">
              <Link href="/dashboard">Clear filters</Link>
            </Button>
          </form>
        </Card>
        {data.attendance && (
          <div className="mb-4 space-y-1 text-sm">
            <p data-testid="attendance-rate">
              Attendance rate:{" "}
              {data.attendance.attendancePercentage === null
                ? "N/A"
                : `${data.attendance.attendancePercentage.toFixed(1)}%`}
              {" · "}
              {data.attendance.eligibleSessionCount} resolved opportunities
            </p>
            {data.attendance.incomplete && (
              <p role="status">
                Some historical eligibility or records could not be verified.
                The rate uses resolved opportunities.
              </p>
            )}
          </div>
        )}
        {data.scopeUnavailable ? (
          <Card>
            <EmptyState
              title="This filtered range is too broad"
              description="Choose the shorter date range to view a complete set of attendance records."
            />
          </Card>
        ) : (
          <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
            <Card>
              <CardHeader>
                <h3 className="text-lg font-semibold">Attendance trend</h3>
              </CardHeader>
              <CardContent>
                {recorded === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No resolved attendance outcomes match these filters.
                  </p>
                ) : (
                  <>
                    <div
                      className="mb-4 flex flex-wrap gap-3 text-sm"
                      aria-hidden="true"
                    >
                      {statuses.map((item) => (
                        <span
                          className="flex items-center gap-1.5"
                          key={item.name}
                        >
                          <i
                            className={`size-2.5 rounded-full ${item.color}`}
                          />
                          {item.name}
                        </span>
                      ))}
                    </div>
                    <div
                      className="flex h-32 items-end gap-2 border-b border-border px-2"
                      aria-hidden="true"
                    >
                      {data.trend.map((bucket) => (
                        <div
                          key={bucket.date}
                          className="flex h-full flex-1 flex-col-reverse gap-px"
                        >
                          {statuses.map((item) => (
                            <span
                              key={item.name}
                              className={item.color}
                              style={{
                                height: `${(bucket[item.name] / trendMaximum) * 100}%`,
                              }}
                            />
                          ))}
                        </div>
                      ))}
                    </div>
                    <div
                      className="mb-4 flex justify-around text-xs text-muted-foreground"
                      aria-hidden="true"
                    >
                      {data.trend.map((bucket) => (
                        <span key={bucket.date}>
                          {dayLabel.format(bucket.date)}
                        </span>
                      ))}
                    </div>
                    <details className="text-sm">
                      <summary className="cursor-pointer font-medium">
                        View trend values
                      </summary>
                      <div className="overflow-x-auto">
                        <table className="mt-3 w-full min-w-max text-left">
                          <caption className="sr-only">
                            Eligible attendance by session start in UTC
                          </caption>
                          <thead>
                            <tr>
                              <th scope="col" className="pr-3">
                                Period start
                              </th>
                              {statuses.map((item) => (
                                <th
                                  key={item.name}
                                  scope="col"
                                  className="pr-3"
                                >
                                  {item.name}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {data.trend.map((bucket) => (
                              <tr key={bucket.date}>
                                <th scope="row" className="pr-3 font-medium">
                                  {date.format(bucket.date)}
                                </th>
                                {statuses.map((item) => (
                                  <td key={item.name}>{bucket[item.name]}</td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </details>
                  </>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <h3 className="text-lg font-semibold">Status distribution</h3>
              </CardHeader>
              <CardContent>
                <dl className="grid gap-3">
                  {statuses.map((item) => (
                    <div
                      key={item.name}
                      className="flex items-center justify-between border-b border-border pb-3 last:border-0"
                    >
                      <dt>
                        <Badge variant={item.badge}>{item.name}</Badge>
                      </dt>
                      <dd
                        className="font-semibold tabular-nums"
                        data-testid={`status-${item.name.toLowerCase()}`}
                      >
                        {data.distribution?.[item.name]}
                      </dd>
                    </div>
                  ))}
                </dl>
              </CardContent>
            </Card>
          </div>
        )}
      </section>

      <div className="mt-5 grid gap-4 lg:grid-cols-[2fr_1fr]">
        <Card>
          <CardHeader>
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <CalendarCheck2
                aria-hidden="true"
                className="size-5 text-primary"
              />
              Recent sessions
            </h2>
          </CardHeader>
          <CardContent>
            {data.recent.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <caption className="sr-only">
                    Recent attendance sessions in UTC
                  </caption>
                  <thead>
                    <tr className="border-b border-border">
                      <th scope="col" className="py-2">
                        Course or schedule
                      </th>
                      <th scope="col" className="py-2">
                        Date (UTC)
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recent.map((session) => (
                      <tr
                        key={session.id}
                        className="border-b border-border last:border-0"
                      >
                        <td className="py-2 pr-3">{session.label}</td>
                        <td className="py-2">
                          {session.date === null
                            ? "Unavailable"
                            : date.format(session.date)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                {data.scopeUnavailable
                  ? "Narrow the date range to view sessions."
                  : "No sessions match these filters."}
              </p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <Clock3 aria-hidden="true" className="size-5 text-primary" />
              Recent activity
            </h2>
          </CardHeader>
          <CardContent>
            {data.activityAt ? (
              <p className="text-sm">
                Institution settings updated on {date.format(data.activityAt)}{" "}
                (UTC).
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">
                No institution update is available. Broader administrative
                activity is tracked in ATT-25.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
