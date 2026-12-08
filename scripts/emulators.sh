#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
export ATTENDIFY_ENV=emulator FIREBASE_PROJECT_ID=demo-attendify
export GCLOUD_PROJECT=demo-attendify GOOGLE_CLOUD_PROJECT=demo-attendify
export FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 FIRESTORE_EMULATOR_HOST=127.0.0.1:8080
export GCE_METADATA_HOST=127.0.0.1:1
unset GOOGLE_APPLICATION_CREDENTIALS FIREBASE_CONFIG FIREBASE_TOKEN ATTENDIFY_LIVE_READ
case "${1:-start}" in
  start) exec firebase emulators:start --project demo-attendify --only auth,firestore,functions ;;
  exec) [[ $# == 2 ]] && exec firebase emulators:exec --project demo-attendify --only auth,firestore,functions --ui "$2" ;;
  seed) shift; exec node scripts/seed-db.js "$@" ;;
  inspect) exec node scripts/inspect-db.js ;;
  validate) exec node scripts/inspect-db.js --validate ;;
  inventory) exec node scripts/inventory-attendance.js --dry-run ;;
  *) printf 'Usage: bash scripts/emulators.sh start|exec "command"|seed [--confirm]|inspect|validate|inventory\n' >&2; exit 2 ;;
esac
