# Games module

Follow-up 2 scope: manage the games used by internal tournaments and their
configuration.

Planned files:

- `games.module.ts` — NestJS module registration.
- `games.controller.ts` — HTTP routes (`POST /games`, `GET /games`).
- `games.service.ts` — Prisma-backed game operations.
- `dto/create-game.dto.ts` — validated game creation input.

Routes:

- `POST /games` with `{ "name": "...", "description": "..." }`.
- `GET /games`.

Names are unique; duplicate creation returns `409 Conflict`. Keep game CRUD
separate from tournament bracket logic.
