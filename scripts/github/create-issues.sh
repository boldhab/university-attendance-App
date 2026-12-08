#!/usr/bin/env bash
set -euo pipefail

REPO="boldhab/university-attendance-App"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LABELS_FILE="$SCRIPT_DIR/labels.json"
MILESTONES_FILE="$SCRIPT_DIR/milestones.json"
ISSUES_FILE="$SCRIPT_DIR/issues.json"

MODE="dry-run"
if [[ "${1:-}" == "--confirm" ]]; then
  MODE="confirm"
elif [[ "${1:-}" == "--dry-run" || -z "${1:-}" ]]; then
  MODE="dry-run"
else
  echo "Usage: $0 [--dry-run | --confirm]"
  exit 1
fi

for cmd in gh jq python3; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "Error: Required command '$cmd' is not installed." >&2
    exit 1
  fi
done

for f in "$LABELS_FILE" "$MILESTONES_FILE" "$ISSUES_FILE"; do
  if [[ ! -f "$f" ]]; then
    echo "Error: Required file '$f' not found." >&2
    exit 1
  fi
done

echo "============================================================"
echo "Attendify GitHub Issue Automation"
echo "Target Repository : $REPO"
echo "Execution Mode    : $MODE"
echo "============================================================"

# Verify GitHub CLI authentication and repository access
gh auth status >/dev/null
REPO_NAME=$(gh repo view "$REPO" --json nameWithOwner --jq '.nameWithOwner')
if [[ "$REPO_NAME" != "$REPO" ]]; then
  echo "Error: Repository verification failed. Expected '$REPO', got '$REPO_NAME'." >&2
  exit 1
fi
echo "[OK] Verified repository: $REPO_NAME"

retry_cmd() {
  local max_attempts=3
  local attempt=1
  while true; do
    if "$@"; then
      return 0
    fi
    if [[ $attempt -ge $max_attempts ]]; then
      echo "Error: Command failed after $max_attempts attempts: $*" >&2
      return 1
    fi
    echo "Warning: Attempt $attempt failed. Retrying in 2s..." >&2
    sleep 2
    attempt=$((attempt + 1))
  done
}

# Fetch existing state
EXISTING_LABELS=$(gh label list -R "$REPO" --limit 200 --json name --jq '.[].name')
EXISTING_MILESTONES=$(gh api "repos/$REPO/milestones?state=all&per_page=100" --jq '.[].title')
EXISTING_ISSUES=$(gh issue list -R "$REPO" --state all --limit 200 --json number,title)

echo ""
echo "--- 1. Labels ---"
LABELS_TO_CREATE=0
LABELS_REUSED=0
while IFS= read -r row; do
  name=$(echo "$row" | jq -r '.name')
  color=$(echo "$row" | jq -r '.color')
  desc=$(echo "$row" | jq -r '.description')
  if echo "$EXISTING_LABELS" | grep -Fxq "$name"; then
    echo "  [REUSE]  Label: $name"
    LABELS_REUSED=$((LABELS_REUSED + 1))
  else
    LABELS_TO_CREATE=$((LABELS_TO_CREATE + 1))
    if [[ "$MODE" == "confirm" ]]; then
      retry_cmd gh label create "$name" -R "$REPO" --color "$color" --description "$desc" >/dev/null
      echo "  [CREATED] Label: $name"
    else
      echo "  [CREATE] Label: $name (color: #$color)"
    fi
  fi
done < <(jq -c '.[]' "$LABELS_FILE")

echo ""
echo "--- 2. Milestones ---"
MILESTONES_TO_CREATE=0
MILESTONES_REUSED=0
while IFS= read -r row; do
  title=$(echo "$row" | jq -r '.title')
  desc=$(echo "$row" | jq -r '.description')
  if echo "$EXISTING_MILESTONES" | grep -Fxq "$title"; then
    echo "  [REUSE]  Milestone: $title"
    MILESTONES_REUSED=$((MILESTONES_REUSED + 1))
  else
    MILESTONES_TO_CREATE=$((MILESTONES_TO_CREATE + 1))
    if [[ "$MODE" == "confirm" ]]; then
      retry_cmd gh api "repos/$REPO/milestones" -X POST -f title="$title" -f description="$desc" >/dev/null
      echo "  [CREATED] Milestone: $title"
    else
      echo "  [CREATE] Milestone: $title"
    fi
  fi
done < <(jq -c '.[]' "$MILESTONES_FILE")

echo ""
echo "--- 3. Issues ---"
ISSUES_TO_CREATE=0
ISSUES_SKIPPED=0
CREATED_URLS=()

while IFS= read -r row; do
  id=$(echo "$row" | jq -r '.id')
  title=$(echo "$row" | jq -r '.title')
  milestone=$(echo "$row" | jq -r '.milestone')
  labels_csv=$(echo "$row" | jq -r '.labels | join(",")')
  body=$(echo "$row" | jq -r '.body')

  dup_num=$(echo "$EXISTING_ISSUES" | jq -r --arg t "$title" --arg p "[$id]" '.[] | select(.title == $t or (.title | startswith($p))) | .number' | head -n 1)
  if [[ -n "$dup_num" ]]; then
    echo "  [SKIP]   $title (already exists as #$dup_num)"
    ISSUES_SKIPPED=$((ISSUES_SKIPPED + 1))
  else
    ISSUES_TO_CREATE=$((ISSUES_TO_CREATE + 1))
    if [[ "$MODE" == "confirm" ]]; then
      tmp_body=$(mktemp)
      printf '%s' "$body" > "$tmp_body"
      url=$(retry_cmd gh issue create -R "$REPO" --title "$title" --body-file "$tmp_body" --label "$labels_csv" --milestone "$milestone")
      rm -f "$tmp_body"
      echo "  [CREATED] $title -> $url"
      CREATED_URLS+=("$title -> $url")
    else
      echo "  [CREATE] $title | Milestone: $milestone | Labels: $labels_csv"
    fi
  fi
done < <(jq -c '.[]' "$ISSUES_FILE")

echo ""
echo "============================================================"
echo "Summary ($MODE)"
echo "  Labels     : $LABELS_TO_CREATE to create, $LABELS_REUSED reused"
echo "  Milestones : $MILESTONES_TO_CREATE to create, $MILESTONES_REUSED reused"
echo "  Issues     : $ISSUES_TO_CREATE to create, $ISSUES_SKIPPED skipped (duplicates)"
echo "============================================================"
