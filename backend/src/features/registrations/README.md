# Registrations module

Follow-up 2 scope: add confirmed solo users or teams to an internal tournament
before stage generation.

Planned files:

- `registrations.module.ts`
- `registrations.controller.ts`
- `registrations.service.ts`
- `dto/create-registration.dto.ts`

Suggested route: `POST /tournaments/:tournamentId/registrations`. Enforce that
exactly one of `userId` or `teamId` is supplied and reject registration after
the tournament closes.
