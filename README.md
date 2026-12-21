# Attendify

Attendify is a university attendance management system. The Android app supports administrator, teacher and student roles. Administrators manage accounts and academic data. Teachers manage schedules, display QR attendance sessions and review records. Students register, view schedules and scan attendance QR codes.

The Android project uses Kotlin, Compose, MVVM, coroutines, Room, Firebase Authentication and Firestore. The classroom projector pairs with one teacher-owned session and displays the current rotating attendance code. The target architecture adds a separate administrator web app and trusted backend operations while retaining the mobile administrator through feature parity.

| Directory | Responsibility |
|---|---|
| `Attendify/` | Android app and Gradle project |
| `admin-web/` | Administrator web roadmap |
| `functions/` | Trusted backend |
| `web-projector/` | [Session-scoped classroom projector](web-projector/README.md) |
| `scripts/` | Local database administration and GitHub backlog automation |
| `docs/` | Architecture, requirements, development and audit records |

Install JDK 21 and Android SDK 36, open `Attendify/` in Android Studio, and follow the [development guide](docs/development/DEVELOPMENT_GUIDE.md). Use the isolated demo environment for development and automated tests.

- [Architecture](docs/architecture/ARCHITECTURE.md)
- [Functional requirements](docs/requirements/FUNCTIONAL_REQUIREMENTS.md)
- [Non-functional requirements](docs/requirements/NON_FUNCTIONAL_REQUIREMENTS.md)
- [Contribution standards](CONTRIBUTING.md)
- [Backlog and milestone mapping](docs/improvement/DEVELOPMENT_BACKLOG.md)
- [GitHub issues](https://github.com/boldhab/university-attendance-App/issues)
- [GitHub milestones](https://github.com/boldhab/university-attendance-App/milestones)

## Screenshots

<p align="center">
  <img src="Attendify/app/src/main/assets/splash.jpg" width="22%" />
  <img src="Attendify/app/src/main/assets/onbording.jpg" width="22%" />
  <img src="Attendify/app/src/main/assets/onbording1.jpg" width="22%" />
  <img src="Attendify/app/src/main/assets/onbording2.jpg" width="22%" />
</p>
<p align="center">
  <img src="Attendify/app/src/main/assets/login.jpg" width="22%" />
  <img src="Attendify/app/src/main/assets/signup.jpg" width="22%" />
  <img src="Attendify/app/src/main/assets/studenthome .jpg" width="22%" />
  <img src="Attendify/app/src/main/assets/student course.jpg" width="22%" />
  <img src="Attendify/app/src/main/assets/student history.jpg" width="22%" />
  <img src="Attendify/app/src/main/assets/weeklyschedule.jpg" width="22%" />
  <img src="Attendify/app/src/main/assets/techer home.jpg" width="22%" />
  <img src="Attendify/app/src/main/assets/teacher schedule.jpg" width="22%" />
  <img src="Attendify/app/src/main/assets/teacherreport.jpg" width="22%" />
  <img src="Attendify/app/src/main/assets/session.jpg" width="22%" />
  <img src="Attendify/app/src/main/assets/webapp.png" width="22%" />
  <img src="Attendify/app/src/main/assets/admin home.jpg" width="22%" />
  <img src="Attendify/app/src/main/assets/adminusermanagment.jpg" width="22%" />
  <img src="Attendify/app/src/main/assets/profile.jpg" width="22%" />
  <img src="Attendify/app/src/main/assets/acadamic manage.jpg" width="22%" />
  <img src="Attendify/app/src/main/assets/admin report.jpg" width="22%" />
  <img src="Attendify/app/src/main/assets/notfication.jpg" width="22%" />
</p>

## Contributors

- Mieraf Abebe
- Melat Worku
- Bethel zewdu
- Lidiya Shenkut
- Tsedeniya Yeshibelay
- Bethelihem Mulugeta

This project is developed for educational purposes.
