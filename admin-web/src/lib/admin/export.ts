export interface ReportExportRow {
    sessionId: string;
    date: string;
    courseName: string;
    studentName?: string;
    studentId?: string;
    status: string;
}

export interface ReportExportMetadata {
    generatedAt: string;
    academicPeriod: string;
    filters: string;
    totalsLabel: string;
}

const FORMULA_PREFIX = /^[=+\-@\t\r]/;

export function sanitizeCsvCell(value: unknown): string {
    const raw = value == null ? "" : String(value);
    const safe = FORMULA_PREFIX.test(raw) ? `'${raw}` : raw;
    if (/[",\n\r]/.test(safe)) {
        return `"${safe.replace(/"/g, '""')}"`;
    }
    return safe;
}

export function buildAttendanceReportCsv(
    metadata: ReportExportMetadata,
    rows: ReportExportRow[]
): string {
    const lines: string[] = [
        ["Attendify Attendance Report"].map(sanitizeCsvCell).join(","),
        ["Generated At", metadata.generatedAt].map(sanitizeCsvCell).join(","),
        ["Academic Period", metadata.academicPeriod].map(sanitizeCsvCell).join(","),
        ["Filters", metadata.filters].map(sanitizeCsvCell).join(","),
        ["Totals", metadata.totalsLabel].map(sanitizeCsvCell).join(","),
        "",
        ["Date", "Course", "Session ID", "Student", "Student ID", "Status"]
            .map(sanitizeCsvCell)
            .join(","),
    ];

    for (const row of rows) {
        lines.push(
            [
                row.date,
                row.courseName,
                row.sessionId,
                row.studentName ?? "",
                row.studentId ?? "",
                row.status,
            ]
                .map(sanitizeCsvCell)
                .join(",")
        );
    }

    // UTF-8 BOM for Excel compatibility
    return `\uFEFF${lines.join("\r\n")}`;
}
