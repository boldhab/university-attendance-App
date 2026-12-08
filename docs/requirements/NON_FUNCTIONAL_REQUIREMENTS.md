# Non-functional requirements

| ID | Requirement | Backlog |
|---|---|---|
| NFR-01 | Deny unauthenticated and unauthorized access. Protect credentials and minimize private data exposure. | ATT-02, ATT-04 |
| NFR-02 | Preserve valid data during schema upgrades and document recovery for unsupported versions. | ATT-16, ATT-17 |
| NFR-03 | Validate relationships and prevent duplicates where the authoritative store can enforce them. | ATT-06, ATT-16 |
| NFR-04 | Display authorized cached data and surface stale or unavailable state during disconnection. | ATT-18, ATT-27 |
| NFR-05 | Verify builds, tests and lint with synthetic fixtures and repeatable automated checks. | ATT-03, ATT-30 |
| NFR-06 | Keep persistence, business logic and presentation responsibilities explicit. | ATT-01, ATT-18 |
| NFR-07 | Support accessible text, contrast, focus and screen-reader labels for core workflows. | ATT-23 |
| NFR-08 | Define measurable latency and workload budgets. Proposed initial targets are a two-second p95 schedule load and three-second p95 online attendance response on a reference network, subject to measurement. | ATT-06, ATT-28 |
| NFR-09 | Bound query and cache growth independently of total history size. | ATT-18, ATT-27 |
