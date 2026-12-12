# Pool standings

Follow-up 2 scope: recalculate and return standings for round-robin pools.

Planned files:

- `standings.module.ts`, `standings.controller.ts`, `standings.service.ts`
- `tiebreakers/` — later rules for head-to-head and other tie resolution.

Route: `GET /stages/:stageId/standings`. Standings use configured win, draw,
and loss points, then wins, score difference, participant name, and registration
ID for deterministic ordering.
