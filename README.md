# SlotSync — Smart Appointment Booking System

**Make time for what matters.**

SlotSync is a full-stack appointment booking and scheduling platform built using the MERN stack. It connects customers with service providers through a centralized platform for managing appointments, service availability and administrative operations.

## Project Overview

SlotSync addresses common challenges in traditional appointment scheduling, including manual coordination, overlapping bookings, scheduling conflicts and inefficient appointment management.

The platform provides three dedicated workspaces:

- Customer Dashboard
- Service Provider Dashboard
- Admin Dashboard

## Key Features

### Customer

- Account registration and authentication.
- Browse available service providers and services.
- View service duration and pricing.
- Discover available appointment slots.
- Book, cancel and reschedule appointments.
- Track upcoming appointments and appointment history.
- View appointment status.

### Service Provider

- Manage business profile.
- Create, edit and deactivate services.
- Configure service duration, pricing and currency.
- Configure weekly working hours.
- Support multiple working intervals per day.
- Manage holidays and date-specific availability.
- View upcoming appointments.
- Confirm or cancel appointments.

### Administrator

- Monitor platform statistics.
- View registered customers and providers.
- Search and filter users.
- Manage provider access.
- Monitor appointments and their statuses.
- View active and inactive providers.

### Scheduling and Security

- Dynamic appointment slot generation.
- Timezone-aware scheduling.
- Concurrent booking conflict protection.
- Overlapping appointment validation.
- Appointment cancellation and slot release.
- JWT-based authentication.
- Role-based access control.
- Password hashing using bcrypt.
- Request validation using Zod.
- API rate limiting.
- HTTP security headers using Helmet.

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React.js, Vite, JavaScript, CSS |
| Backend | Node.js, Express.js |
| Database | MongoDB, Mongoose |
| Authentication | JWT, bcryptjs |
| API Communication | Axios |
| Routing | React Router |
| Validation | Zod |
| Security | Helmet, CORS, Express Rate Limit |
| Icons | Lucide React |
| Testing | Node.js Test Runner, Supertest |
| Integration Testing | Docker, MongoDB Replica Set |
| Development | VS Code, CodeZero, Git |

## System Architecture

SlotSync follows a modular client-server architecture.

```text
React Frontend
      |
      | REST API / Axios
      v
Express.js Backend
      |
      | Authentication and Validation
      v
Business Logic and Service Modules
      |
      | Mongoose
      v
MongoDB Database
```

The backend separates routing, controllers, services and database models to improve maintainability and scalability.

## Project Structure

```text
SlotSync/
├── client/
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   ├── context/
│   │   ├── hooks/
│   │   ├── layouts/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── styles/
│   │   └── utils/
│   ├── .env.example
│   └── package.json
├── server/
│   ├── src/
│   │   ├── config/
│   │   ├── errors/
│   │   ├── middleware/
│   │   ├── modules/
│   │   │   ├── admin/
│   │   │   ├── appointments/
│   │   │   ├── auth/
│   │   │   ├── availability/
│   │   │   ├── providers/
│   │   │   ├── services/
│   │   │   └── users/
│   │   ├── scripts/
│   │   ├── app.js
│   │   └── server.js
│   ├── test/
│   └── package.json
├── docs/
│   ├── CODEZERO_LOG.md
│   └── DEV_BOOTSTRAP.md
├── .gitignore
└── README.md
```

## Getting Started

### Prerequisites

- Node.js 22.13+ or a compatible newer version
- npm
- MongoDB configured with replica-set support for transaction-backed booking operations
- Git
- Docker for the dedicated integration testing environment

### Install Dependencies

From the project root:

```bash
npm --prefix server install
npm --prefix client install
```

### Backend Environment Configuration

Create a `server/.env` file with the following variables:

```env
PORT=5000
MONGO_URI=your_mongodb_replica_set_connection_uri
JWT_SECRET=your_secure_random_secret
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173
```

Replace the placeholder values with your own configuration. Never commit real credentials or environment files.

### Frontend Environment Configuration

Create `client/.env`:

```env
VITE_API_URL=http://localhost:5000/api
```

Ensure that the API port matches the configured backend port.

### Start the Backend

```bash
npm --prefix server run dev
```

### Start the Frontend

Open a separate terminal:

```bash
npm --prefix client run dev
```

Open the application:

http://localhost:5173

### Development Accounts

SlotSync includes a development account bootstrap script.

Refer to `docs/DEV_BOOTSTRAP.md` for the required configuration and safe account creation instructions.

## API Modules

The backend provides REST API modules for:

| Module | Responsibility |
|---|---|
| Authentication | Account registration and authentication |
| Providers | Service provider management |
| Services | Service creation and management |
| Availability | Weekly schedules and date exceptions |
| Appointments | Booking and appointment lifecycle |
| Administration | Platform monitoring and provider access |

## Appointment Lifecycle

```text
Booking Request
      |
      v
    Pending
      |
      +------> Confirmed
      |            |
      |            +------> Completed
      |            |
      |            +------> No Show
      |            |
      +------------+------> Cancelled
```

Appointment actions are restricted according to user roles and supported status transitions.

## Testing

### Backend Tests

```bash
npm --prefix server test
```

### Live MongoDB Integration Tests

The live integration tests require a dedicated local MongoDB replica-set database, separate from the application database.

For Windows PowerShell, configure the dedicated test URI:

```powershell
$env:SLOTSYNC_TEST_MONGODB_URI = "mongodb://127.0.0.1:27018/slotsync_integration_test?replicaSet=rs0&directConnection=true"
```

Ensure the dedicated MongoDB replica set is running and has a writable primary before executing:

```powershell
npm --prefix server test
```

### Frontend Lint

```bash
npm --prefix client run lint
```

### Production Build

```bash
npm --prefix client run build
```

## Verification Results

Verified on December 23, 2026.

| Verification | Result |
|---|---|
| Total backend tests | 113 |
| Passed tests | 113 |
| Failed tests | 0 |
| Skipped tests | 0 |
| Live MongoDB integration test | Passed |
| Frontend ESLint | Passed |
| Production build | Passed |
| Vite build time | 545 ms |
| Modules transformed | 1,658 |

Integration testing covers concurrent booking contention, appointment overlap validation and appointment lifecycle scenarios.

These results demonstrate successful execution of the current test suite and do not constitute a comprehensive production security or performance audit.

## Development with CodeZero

CodeZero was used during development for implementation assistance, debugging, frontend improvements and test coverage.

Development activities and verification details are documented in:

- `docs/CODEZERO_LOG.md`
- `docs/DEV_BOOTSTRAP.md`

## Future Enhancements

- Email and SMS appointment notifications.
- Calendar integration.
- Online payment integration.
- Advanced provider analytics.
- Customer ratings and reviews.
- Automated appointment reminders.
- Appointment waiting lists.
- Cloud deployment and monitoring.

## Application Screenshots

### Landing Page

![SlotSync Landing Page](screenshots/01-landing-page.png)

### Customer Dashboard

![Customer Dashboard](screenshots/03-customer-dashboard.png)

### Appointment Booking

![Appointment Booking](screenshots/04-appointment-booking.png)

### Provider Dashboard

![Provider Dashboard](screenshots/05-provider-dashboard.png)

### Admin Dashboard

![Admin Dashboard](screenshots/08-admin-dashboard.png)

## Project Status

Core application development and local technical verification are complete.

SlotSync is designed as a full-stack portfolio project demonstrating practical scheduling logic, modular backend architecture, role-based authentication, database integration and automated testing.
