import type { ReportExportMetadata, ReportExportRow } from "./export";

function escapeHtml(value: unknown): string {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

/**
 * Builds a self-contained, print-ready HTML document for PDF export
 * (window.print() / Save as PDF) without introducing external PDF dependencies.
 */
export function buildAttendanceReportPrintableHtml(
    metadata: ReportExportMetadata,
    rows: ReportExportRow[]
): string {
    const bodyRows = rows
        .map(
            (r) => `<tr>
<td>${escapeHtml(r.date)}</td>
<td>${escapeHtml(r.courseName)}</td>
<td>${escapeHtml(r.sessionId)}</td>
<td>${escapeHtml(r.studentName ?? "")}</td>
<td>${escapeHtml(r.studentId ?? "")}</td>
<td>${escapeHtml(r.status)}</td>
</tr>`
        )
        .join("\n");

    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Attendify Attendance Report</title>
<style>
  body { font-family: system-ui, sans-serif; margin: 24px; color: #111; }
  h1 { font-size: 20px; margin-bottom: 4px; }
  .meta { font-size: 12px; color: #444; margin-bottom: 16px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th, td { border: 1px solid #ccc; padding: 6px 8px; text-align: left; }
  th { background: #f3f4f6; }
  @media print { body { margin: 12mm; } }
</style>
</head>
<body>
  <h1>Attendify — Attendance Report</h1>
  <div class="meta">
    <div><strong>Generated:</strong> ${escapeHtml(metadata.generatedAt)}</div>
    <div><strong>Academic Period:</strong> ${escapeHtml(metadata.academicPeriod)}</div>
    <div><strong>Filters:</strong> ${escapeHtml(metadata.filters)}</div>
    <div><strong>Totals:</strong> ${escapeHtml(metadata.totalsLabel)}</div>
  </div>
  <table>
    <thead>
      <tr>
        <th>Date</th>
        <th>Course</th>
        <th>Session ID</th>
        <th>Student</th>
        <th>Student ID</th>
        <th>Status</th>
      </tr>
    </thead>
    <tbody>
      ${bodyRows || '<tr><td colspan="6">No records matched the selected filters.</td></tr>'}
    </tbody>
  </table>
</body>
</html>`;
}
