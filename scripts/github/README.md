# GitHub Issue Automation

This directory contains the automated GitHub issue, label, and milestone creation scripts for **Attendify** (`boldhab/university-attendance-App`), generated from [DEVELOPMENT_BACKLOG.md](../../docs/improvement/DEVELOPMENT_BACKLOG.md).

## Files

- `labels.json` — 19 required labels (priorities, modules, and categories).
- `milestones.json` — 7 development milestones (`M1` through `M7`).
- `issues.json` — All 30 consolidated issues (`ATT-01` through `ATT-30`) with descriptions, implementation checklists, acceptance criteria, dependencies, global requirements, and definition of done.
- `create-issues.sh` — Idempotent Bash script using `gh` CLI with repository verification, duplicate detection, safe retries, dry-run mode, and confirmation mode.

## Usage

### 1. Dry-Run Mode (Default, Safe)

Validates authentication, repository target, existing labels/milestones/issues, and prints what would be created without making any changes:

```bash
./scripts/github/create-issues.sh --dry-run
```

### 2. Publish to GitHub (Requires Explicit Confirmation)

Creates missing labels, missing milestones, and non-duplicate issues in `boldhab/university-attendance-App`:

```bash
./scripts/github/create-issues.sh --confirm
```
