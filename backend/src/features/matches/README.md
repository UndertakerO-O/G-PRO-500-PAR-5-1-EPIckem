# Matches and results

Follow-up 2 scope: consult match schedules and enter/correct scores.

Planned files:

- `matches.module.ts`, `matches.controller.ts`, `matches.service.ts`
- `dto/record-result.dto.ts`
- `result-progression.service.ts` — move a winner into the next bracket slot
  within a database transaction.

Routes: `GET /stages/:stageId/matches` and `PATCH /matches/:matchId/result`.
The result body contains two `{ "slot": 1, "score": 2 }` entries in `scores`
and an optional `actorId`. Score changes are recorded in `AuditLog`, and
single-elimination progression is atomic.
