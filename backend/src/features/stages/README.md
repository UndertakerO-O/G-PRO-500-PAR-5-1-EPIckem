# Stages and tournament formats

Follow-up 2 scope: generate one internal tournament stage using either single
elimination or round robin.

Planned files:

- `stages.module.ts`, `stages.controller.ts`, `stages.service.ts`
- `dto/create-stage.dto.ts`
- `formats/single-elimination.generator.ts` — rounds, match slots, byes, and
  deterministic seed placement.
- `formats/round-robin.generator.ts` — one meeting per pair in each pool.

Route: `POST /tournaments/:tournamentId/stages`. The body requires `name` and
`format` (`SINGLE_ELIMINATION` or `ROUND_ROBIN`); `poolCount` is optional for
round robin. Each format generator is independent so its pairing rules can be
tested separately.
