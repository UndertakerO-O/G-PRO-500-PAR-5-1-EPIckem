# Registrations module

Follow-up 2 scope: add confirmed solo users or teams to an internal tournament
before stage generation.

Planned files:

- `registrations.module.ts`
- `registrations.controller.ts`
- `registrations.service.ts`
- `dto/create-registration.dto.ts`

Route: `POST /tournaments/:tournamentId/registrations`. The body contains
exactly one of `userId` or `teamId` and an optional positive `seed`. The
participant type must match the tournament, and registration is confirmed
immediately. Reject registration after the tournament closes or a stage exists.
