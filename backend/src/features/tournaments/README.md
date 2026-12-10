# Tournaments module

Follow-up 2 scope: create and consult internal tournaments.

Planned files:

- `tournaments.module.ts` — imports registrations and stages modules.
- `tournaments.controller.ts` — create/list/get tournament endpoints.
- `tournaments.service.ts` — tournament rules and Prisma operations.
- `dto/create-tournament.dto.ts` — game, organizer, dates, visibility,
  registration mode, capacity, and description.
- `dto/update-tournament.dto.ts` — editable tournament properties.

Suggested routes: `POST /tournaments`, `GET /tournaments`, and
`GET /tournaments/:id`.
