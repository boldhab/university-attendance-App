# Attendify foundation implementation plan

Scope and order follow GitHub issues #1, #2, #3, #16, #17 and #4 and the [development backlog](../DEVELOPMENT_BACKLOG.md). The six issue bodies were retrieved through the read-only GitHub connector after the CLI failed to connect.

## Baseline

Branch `main` at `6e41f47`, tracking `origin/main`, with `upstream` pointing to the original repository. The index was clean. The working tree had modified `Attendify/app/google-services.json` and a wrapper executable bit change, plus untracked IDE metadata, audit docs, scripts and rules. Keep those files and edit existing script sources only where requested. The candidate security policy can live alongside the existing untracked policy to preserve it.

| Component | Findings |
|---|---|
| Android and navigation | Compose / MVVM, mobile admin plus teacher and student workflows. Firebase Authentication handles credentials. The manifest enables network and camera access and currently allows backup. |
| Remote and local data | Repositories use DTO/mapper pairs and directly call Firestore. Cache tables are partly filled and queried independently, so arbitrary foreign keys can reject legitimate partial sync. |
| Identity | Some student queries already match both UID and university ID. Scans write university IDs and report views disagree about which identifiers to match. Room v10 has unique attendance pairs and an obsolete password column and login DAO query. Historical version support requires Git evidence. |
| Security | Existing local rules allow broadly scoped teacher reads and writes and own-notification updates with unrestricted fields. Direct Android admin writes, teacher lifecycle and student scans require compatibility review. No evidence was gathered from live data or rules. |
| Scripts | Existing Admin initializer implicitly picks live Firebase and falls back to ADC. GitHub issue-creation automation is outside scope and stays untouched. |
| Projector | Static web component receives a QR value via URL. Treat the browser and QR input as untrusted. |
| Baseline tooling | JDK 21, SDK 36, AGP 8.11.2, Gradle 8.13, Kotlin 2.0.21, Room 2.6.1, Node 24, npm 11. Default wrapper run exited 1 because the sandbox prevented cache locks. A writable-cache retry reached Gradle but failed wildcard IP discovery. An offline run with the existing cache was started before changes. |

## Approach

1. ATT-01 adds repository boundaries, architecture and requirements docs, contributor conventions and GitHub templates. Preserve Android project paths.
2. ATT-02 adds the demo Firebase environment, isolated Android build type, local seed workflow, explicit script targets and redacted scanning.
3. ATT-03 establishes smoke tests, documents actual baseline results and adds local workflow files.
4. ATT-16 separates university identifiers from authentication UIDs, preserves legacy reads, audits relationship constraints and prepares indexes.
5. ATT-17 adds a versioned migration, exports schemas and tests local row preservation. Unknown schemas fail without destructive fallback.
6. ATT-04 adds a locally tested trusted Firebase backend and least-privilege candidate policy. Release requires compatibility with scoped queries and future attendance and academic operations.

Verify templates and links, Android compile/lint/unit tests, synthetic Room migration, database scripts and emulator policies in that order as tools permit. Inspect Git status and whitespace at the end. Keep authorization decisions server-side and preserve historical rows even when identities cannot be resolved uniquely.

## Connected follow-up

The planned connected validation was completed later on a physical device. The original scope and order remain the record of implementation. See the [connected verification report](CONNECTED_VERIFICATION_REPORT.md).
