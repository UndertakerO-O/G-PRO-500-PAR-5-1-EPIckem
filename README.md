# EPIckem

Sports prediction application developed as part of the EPIckem project.

This repository contains the public mirror used for development. The project
specification and follow-up requirements define the complete feature scope.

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

- Node.js 22
- npm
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
Load the sample tournaments locally with `npx prisma db seed` from `backend/`.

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

## CI and Deployment

GitHub Actions runs the frontend and backend tests and builds on pull requests
and pushes to `main`. A successful `main` build deploys the frontend to GitHub
Pages. The backend deployment is defined in `render.yaml`; Render deploys it
after the repository checks pass. The API container applies Prisma migrations
and seeds two demo tournaments when it starts for the first time.

The live frontend is available at
[https://undertakero-o.github.io/EPIckem/](https://undertakero-o.github.io/EPIckem/).

To configure the backend deployment:

1. Create a PostgreSQL project with a managed provider such as Neon and choose
   the Frankfurt region. Copy its direct PostgreSQL connection string; keep it
   private.
2. In Render, create a Blueprint from this repository and select `render.yaml`.
   When prompted, provide the database connection string as `DATABASE_URL` and
   `https://undertakero-o.github.io` as `FRONTEND_ORIGIN`. Render stores the
   database URL as a service secret; it is not committed to GitHub.
3. In the GitHub repository settings, add the Actions variable `API_BASE_URL`
   with the deployed Render API URL, such as `https://epickem-api.onrender.com`.
   The frontend deployment will then build with the correct API address.
4. After the first deployment, check the API's `/health` endpoint. It should
   return `{"status":"ok","database":"connected"}`.

The frontend includes a local preview with sample tournament data if the API
is not configured yet. Free hosting plans can sleep or impose storage and usage
limits; check the provider's current plan details before using the deployment
for a long-lived demonstration.

## Documentation to Add

- Data model and Prisma migrations
- API endpoints
- Point calculation rules
- Contribution guide and coding conventions
