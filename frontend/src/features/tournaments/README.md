# Tournament UI feature

Follow-up 2 frontend work should be grouped by feature:

- `views/` — tournament list, tournament details, stage and match schedule.
- `components/` — registration form, bracket view, match result form, pool table.
- `api/` — typed calls to the NestJS tournament, stage, match, and standings
  endpoints.
- `types.ts` — API response types (keep aligned with the backend contract).

The bracket view must eventually have an equivalent list/table representation
for accessibility.
