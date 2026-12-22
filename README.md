# Safarix — GSRTC Bus Booking & Live Tracking

[![React](https://img.shields.io/badge/React-18%20%7C%2019-149eca?logo=react&logoColor=white)](https://react.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-ESM-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express-4-000000?logo=express&logoColor=white)](https://expressjs.com/)
[![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose-47A248?logo=mongodb&logoColor=white)](https://mongoosejs.com/)
[![Vite](https://img.shields.io/badge/Vite-5%20%7C%208-646CFF?logo=vite&logoColor=white)](https://vite.dev/)

Safarix is a multi-application bus travel platform for passenger bookings, conductor trip operations, live bus tracking, and administration. This repository combines the passenger/conductor web app, an admin portal, and an Express API backed by MongoDB.

## Project overview

The project brings intercity and local bus discovery, booking workflows, operational tools, and fleet administration into one system. The passenger and conductor experience is a React single-page app. A separate React admin portal manages operational records. Both communicate with a versioned backend API.

### Problem statement

Passengers need a way to find routes, book and manage journeys, and see trip information. Operators need tools to manage schedules and fleet data, while conductors need trip and passenger workflows. Safarix provides these connected interfaces and API services in one codebase.

### Objectives

- Provide passenger registration, route search, booking, payment, cancellation, and tracking flows.
- Support conductor trip and passenger workflows, including local ticketing tools.
- Provide administrators with screens for fleet, schedules, staff, bookings, payments, alerts, and reports.
- Keep API configuration, authentication, and optional integrations in the backend.

## Features

| Area | Included functionality |
| --- | --- |
| Passenger app | Route search, bus details, seat selection, booking and passenger details, booking history, cancellation, group requests, notifications, contact, and profile flows |
| Local travel | Local route, stop, and bus discovery with local ticket and conductor demo workflows |
| Live tracking | Map-based bus tracking and location freshness handling |
| Conductor app | Conductor authentication, dashboard, trip passenger lists, and trip operations |
| Admin portal | Dashboard and management screens for users, buses, routes, schedules, staff, bookings, payments, refunds, group reservations, crowd, SOS, maintenance, reports, and live tracking |
| Backend API | Express REST API under `/api/v1`, MongoDB persistence through Mongoose, JWT authentication, booking lifecycle, contact, notifications, tracking, and admin endpoints |
| Payments and email | Razorpay test-mode scaffold with explicit configuration gates; optional SMTP for password reset and notices |

Payment processing and email delivery require external credentials and configuration. Demo payment paths are not live payment processing.

## Technology stack

| Component | Technologies |
| --- | --- |
| Passenger and conductor frontend | React 18, React Router, Vite 5, Tailwind CSS, Leaflet |
| Admin frontend | React 19, React Router, CoreUI, Redux, Chart.js, Leaflet, Vite 8 |
| Backend | Node.js (ES modules), Express 4, Mongoose, MongoDB, JWT, bcryptjs, WebSocket (`ws`), Nodemailer |
| Tooling | npm, PostCSS, Autoprefixer |

## Screenshots

The gallery below uses the supplied application screenshots at their original **1600 × 900** resolution. Personal details, booking references, QR content, and the wallet balance are covered with opaque masks. The supplied originals remain unchanged; these gallery copies retain their original dimensions and PNG format. A conductor location-sharing capture was left out because it exposed precise GPS coordinates.

### Passenger and local travel

![Safarix local bus tracking](screenshots/local-bus-tracking.png)

![Safarix intercity search results](screenshots/search-results.png)

![Safarix seat selection](screenshots/seat-selection.png)

![Safarix passenger details with personal values redacted](screenshots/passenger-details-redacted.png)

![Safarix payment method](screenshots/payment-method.png)

![Safarix booking confirmation with ticket data redacted](screenshots/booking-confirmation-redacted.png)

### Administration and fleet operations

![Safarix admin dashboard](screenshots/admin-dashboard.png)

![Safarix user management with personal records redacted](screenshots/user-management-redacted.png)

![Safarix bus management](screenshots/bus-management.png)

![Safarix route management](screenshots/route-management.png)

![Safarix schedule management](screenshots/schedule-management.png)

![Safarix staff management with staff details redacted](screenshots/staff-management-redacted.png)

![Safarix booking management with booking details redacted](screenshots/booking-management-redacted.png)

![Safarix payment management with transaction details redacted](screenshots/payment-management-redacted.png)

### Conductor operations

![Safarix conductor dashboard with identity redacted](screenshots/conductor-dashboard-redacted.png)

![Safarix booked seats manifest with passenger details redacted](screenshots/conductor-booked-seats-redacted.png)

## Repository structure

```text
.
|-- gsrtc-backend/       Express API, Mongoose models, routes, services, and docs
|   `-- legacy-scripts/  Disabled legacy validation source archive
|-- gsrtc-tracker/       Passenger and conductor React/Vite app
|-- safarix admin site/  React/CoreUI administration portal
|-- screenshots/         Redacted genuine application captures for the gallery
|-- VERIFY.md            Payment sandbox verification guidance
`-- README.md
```

## Requirements

- Node.js compatible with the installed project dependencies (Node.js 20 LTS is a suitable baseline).
- npm.
- MongoDB Atlas for API-backed workflows. The backend has no local MongoDB fallback.

Install dependencies separately in each application directory:

```powershell
cd gsrtc-backend
npm ci

cd "..\gsrtc-tracker"
npm ci

cd "..\safarix admin site"
npm ci
```

## Configuration

### Backend

Copy `gsrtc-backend/.env.example` to `gsrtc-backend/.env`, then set `ATLAS_MONGODB_URI` and a unique `JWT_SECRET`. Keep the real connection string only in the ignored private `.env` file (or a deployment secret store). Safarix connects to MongoDB Atlas in every environment; it has no local MongoDB mode or localhost fallback.

Common settings include:

| Variable | Purpose |
| --- | --- |
| `PORT` | API listening port (example: `5000`) |
| `NODE_ENV` | Runtime mode |
| `ATLAS_MONGODB_URI` | Required private MongoDB Atlas connection string |
| `JWT_SECRET` | Long, unique secret for signing authentication tokens |
| `CORS_ALLOWED_ORIGINS` | Comma-separated allowed frontend origins |
| `FRONTEND_URL` | Frontend URL used in email links |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | Optional SMTP delivery settings |
| `RAZORPAY_MODE`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Optional Razorpay test-mode settings; see `VERIFY.md` before enabling |

Never commit `.env` files, credentials, or real payment keys. Keep test and production credentials separate. The backend startup checks intentionally fail closed for unsafe payment and database configurations.

### Frontend API URL

Both frontends default to `http://127.0.0.1:5000/api/v1`. Set `VITE_API_BASE_URL` in the relevant frontend app directory's build environment when the API is hosted elsewhere. Vite reads these values at build time.

## Run locally

Start the backend (it loads `gsrtc-backend/.env` and connects to Atlas automatically):

```powershell
cd gsrtc-backend
npm run dev
```

In separate terminals, start the frontends:

```powershell
cd gsrtc-tracker
npm run dev
```

```powershell
cd "safarix admin site"
npm run start
```

Vite prints the local URLs in each terminal. The API base path is `/api/v1`. Some features require database records, an initialized admin account, email configuration, or payment sandbox credentials.

## Database and modules

MongoDB is accessed through Mongoose models in `gsrtc-backend/src/models`. The backend organizes implementation by `config`, `routes`, `controllers`, `middleware`, `models`, `bookings`, `payments`, `tracking`, `utils`, and `scripts`. The exact document schemas are defined in those model files; this project does not ship a separate SQL schema.

The frontends separate screens into `pages`/`views`, shared `components`, `hooks`, `utils`, and static `assets`/`data`. The admin portal also has layouts, context, and SCSS styles.

## Verification

The following checks passed during repository preparation:

- `gsrtc-tracker`: `npm run build`
- `safarix admin site`: `npm run build` (Vite completed with a warning about a JavaScript chunk larger than 500 kB)
- `gsrtc-backend`: `npm run test:unit`

Database-backed integration suites were not run as part of these checks.

## Future improvements

- Add automated visual regression checks for passenger, conductor, and admin flows.
- Split the admin JavaScript bundle to reduce initial download size.
- Add a root-level development guide for starting the three applications together.
- Run database-backed integration tests against a separately provisioned disposable Atlas test database in CI. Never point write tests at the shared application database.

## Author

**Sahil Dabhi** · [GitHub profile](https://github.com/sahildabhi0999-dot)

## License

No root-level project license is provided. The existing license in `safarix admin site/LICENSE` is preserved for that template directory; it should not be interpreted as licensing the entire Safarix project.
