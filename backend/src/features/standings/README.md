# Pool standings

Follow-up 2 scope: recalculate and return standings for round-robin pools.

Planned files:

- `standings.module.ts`, `standings.controller.ts`, `standings.service.ts`
- `tiebreakers/` — later rules for head-to-head and other tie resolution.

Suggested route: `GET /stages/:stageId/standings`. Start with configured win,
draw, and loss points and keep ordering deterministic.
