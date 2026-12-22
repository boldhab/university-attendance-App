import assert from "node:assert/strict";
import test from "node:test";

// Inline pure test of CSV formula-injection sanitization & RFC 4180 formatting
const FORMULA_PREFIX = /^[=+\-@\t\r]/;
function sanitizeCsvCell(value) {
    const raw = value == null ? "" : String(value);
    const safe = FORMULA_PREFIX.test(raw) ? `'${raw}` : raw;
    if (/[",\n\r]/.test(safe)) {
        return `"${safe.replace(/"/g, '""')}"`;
    }
    return safe;
}

test("sanitizeCsvCell neutralizes formula injection prefixes", () => {
    assert.equal(sanitizeCsvCell("=CMD()"), "'=CMD()");
    assert.equal(sanitizeCsvCell("+1+1"), "'+1+1");
    assert.equal(sanitizeCsvCell("-1+1"), "'-1+1");
    assert.equal(sanitizeCsvCell("@SUM(A1)"), "'@SUM(A1)");
});

test("sanitizeCsvCell quotes commas and embedded quotes", () => {
    assert.equal(sanitizeCsvCell('CS101, "Intro"'), '"CS101, ""Intro"""');
    assert.equal(sanitizeCsvCell("Present"), "Present");
});
