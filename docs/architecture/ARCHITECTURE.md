# Attendify architecture

## Existing application

```mermaid
flowchart LR
    U[Compose screens and navigation] --> V[ViewModels and StateFlow]
    V --> R[Domain repository interfaces]
    R --> D[Android data repositories and mappers]
    D --> A[Firebase Authentication]
    D --> F[Cloud Firestore]
    D --> C[(Room cache)]
    T[Teacher QR screen] -->|One-time pairing code| P[Classroom projector]
```

Android supports sign-in, pending student registration, mobile administration, teacher scheduling and attendance, and student schedules and attendance. Repositories coordinate Firebase and local data. Coverage varies by feature. The classroom projector pairs with one teacher-owned session and reads the rotating code and authoritative deadlines through its local server.

## Target

```mermaid
flowchart LR
    M[Student and teacher Android] --> A[Firebase Authentication]
    W[Administrator web] --> A
    M --> B[Trusted backend]
    W --> B
    A --> B
    B --> F[(Firestore)]
    M --> C[(Authorized Room cache)]
    M --> P[Projector]
```

Firebase Authentication identifies callers. A trusted backend validates the ID token and resolves account status and role from a server-governed profile. Direct Firestore access uses scoped rules. Clients submit sensitive commands to the backend. The administrator web app starts under ATT-09, and the mobile administrator remains available through ATT-15. See [Security](SECURITY.md), [Database](DATABASE.md), [Business rules](BUSINESS_RULES.md) and [Sync](SYNC.md).

The local trusted implementation consists of HTTPS Firebase Functions with Admin SDK authentication and Firestore transactions. The emulator Android variant uses it for registration, student approval and the registration catalog. The other trusted operations remain tracked in the [contract document](../../functions/API_CONTRACTS.md).

## Administrator web foundation

`admin-web/` is an independent Next.js App Router package. Its route groups separate the login foundation, dashboard shell and management placeholders. The public component library uses synthetic fixtures under `/preview/components`. Navigation and page layout are reusable while feature modules own domain-specific presentation. The table and form components handle UI state. Firebase configuration, runtime contract validation, and typed API shapes sit outside presentation.

ATT-10 will add a verified administrator session and enforce authorization server-side for layouts, data reads and actions. The current shell serves preview content and does not initialize Firebase. Emulator-only adapters keep the Firebase browser and Admin SDKs separate. The Android administrator remains available until ATT-15. [Admin web setup](../../admin-web/README.md)
