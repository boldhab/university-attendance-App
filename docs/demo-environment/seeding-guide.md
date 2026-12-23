# Attendify Demo Environment Guide (`attendify-e8b91`)

## Prerequisites
- Application Default Credentials (ADC) configured (`gcloud auth application-default login` or `GOOGLE_APPLICATION_CREDENTIALS`).
- Emulator environment variables (`FUNCTIONS_EMULATOR`, `FIREBASE_AUTH_EMULATOR_HOST`, `FIRESTORE_EMULATOR_HOST`) **unset**.
- `GCLOUD_PROJECT=attendify-e8b91` set.

## Seeded Accounts
| Role | Name | Email | Status |
| :--- | :--- | :--- | :--- |
| `admin` | Dr. Sarah Jenkins | `sarah.jenkins@university.edu` | `active` |
| `teacher` | Prof. David Chen | `david.chen@university.edu` | `active` |
| `teacher` | Dr. Amira Hassan | `amira.hassan@university.edu` | `active` |
| `student` | Liam O'Connor | `liam.oconnor@student.university.edu` | `active` |
| `student` | Maya Patel | `maya.patel@student.university.edu` | `active` |
| `student` | Noah Al-Mansoor | `noah.almansoor@student.university.edu` | `pending` |
| `student` | Elena Rostova | `elena.rostova@student.university.edu` | `inactive` |

*(Set `DEMO_SEED_USER_PASSWORD` in your local environment before seeding new Auth accounts; never commit or print credentials.)*

## Commands

### 1. Dry-Run Seed
```bash
GCLOUD_PROJECT=attendify-e8b91 node scripts/demo-seeder/cli/seed.mjs --dry-run
```

### 2. Seed `attendify-e8b91`
```bash
GCLOUD_PROJECT=attendify-e8b91 node scripts/demo-seeder/cli/seed.mjs
```

### 3. Safe Reset (Removes Only Seeded Records)
```bash
GCLOUD_PROJECT=attendify-e8b91 node scripts/demo-seeder/reset/reset.mjs --dry-run
GCLOUD_PROJECT=attendify-e8b91 node scripts/demo-seeder/reset/reset.mjs
```

### 4. Local Projector
```bash
# Terminal 1
GCLOUD_PROJECT=attendify-e8b91 node functions/local-projector-adapter.cjs

# Terminal 2
ATTENDIFY_DATA_MODE=online ATTENDIFY_PROJECTOR_UPSTREAM=http://127.0.0.1:8080 node web-projector/server.mjs
```
