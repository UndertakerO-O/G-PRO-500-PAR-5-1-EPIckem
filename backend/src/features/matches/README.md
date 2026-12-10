# Matches and results

Follow-up 2 scope: consult match schedules and enter/correct scores.

Planned files:

- `matches.module.ts`, `matches.controller.ts`, `matches.service.ts`
- `dto/record-result.dto.ts`
- `result-progression.service.ts` — move a winner into the next bracket slot
  within a database transaction.

Suggested routes: `GET /stages/:stageId/matches` and
`PATCH /matches/:matchId/result`. Record score changes in `AuditLog` and update
the bracket atomically.
