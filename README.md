# EPIckem

Sports prediction application developed as part of the EPIckem project.

> The project specification PDF is not yet available in the repository. This
> README is a starting point and will be completed with the required features,
> business rules, and delivery criteria from the specification.

## Technology Stack

| Layer | Technology |
| --- | --- |
| Database | PostgreSQL |
| ORM | Prisma |
| Backend | NestJS |
| Frontend | Vue.js |

## Planned Architecture

```text
EPIckem/
├── frontend/       # Vue.js application
├── backend/        # NestJS REST API
└── README.md
```

The backend exposes the API consumed by the frontend. Prisma manages access to
the PostgreSQL database and database migrations.

## Prerequisites

- Node.js (version to be defined)
- npm or pnpm (to be defined)
- PostgreSQL

## Getting Started

### Start PostgreSQL

Copy `.env.example` to `.env` and set a local PostgreSQL password. Keep the
password in `POSTGRES_PASSWORD` and `DATABASE_URL` in sync.

```bash
docker compose up -d postgres
```

### Start the NestJS API

Copy `backend/.env.example` to `backend/.env` and set `DATABASE_URL` to the same
local database. Then run the initial migration and start the API:

```bash
cd backend
npm ci
npx prisma migrate deploy
npm run start:watch
```

The API listens on port `3000`. `GET /health` checks that the API can query
PostgreSQL. Open Prisma Studio with `npm run db:studio` from `backend/`.

### Start the Vue frontend

In a second terminal:

```bash
cd frontend
npm ci
npm run dev
```

## Features

To be completed from the project specification:

- [ ] Authentication and user management
- [ ] Competition, match, and prediction management
- [ ] Score and leaderboard calculation and display
- [ ] Prediction entry and browsing interface
- [ ] Roles and administration

## Environment Variables

The backend will use a `DATABASE_URL` variable for the PostgreSQL connection,
for example:

```env
DATABASE_URL="postgresql://user:password@localhost:5432/epickem?schema=public"
```

Never commit files that contain secrets (`.env`).

## Documentation to Add

- Data model and Prisma migrations
- API endpoints
- Point calculation rules
- Contribution guide and coding conventions
