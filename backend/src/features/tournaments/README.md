# Tournaments module

Follow-up 2 scope: create and consult internal tournaments.

Planned files:

- `tournaments.module.ts` — imports registrations and stages modules.
- `tournaments.controller.ts` — create/list/get tournament endpoints.
- `tournaments.service.ts` — tournament rules and Prisma operations.
- `dto/create-tournament.dto.ts` — game, organizer, dates, visibility,
  registration mode, capacity, and description.
- `dto/update-tournament.dto.ts` — editable tournament properties.

Routes: `POST /tournaments`, `GET /tournaments`, `GET /tournaments/:id`, and
`PATCH /tournaments/:id`. Creation requires `gameId`, `createdById`, `name`,
`startsAt`, and `registrationType`; the slug is generated from the name unless
provided. Only internal tournaments are returned by these endpoints.
