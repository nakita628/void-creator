---
'void-creator': minor
---

Add a `db` block to the config, which writes Void's `db/schema.ts` from a Prisma schema with hekireki. `db.auth` leaves out the Better Auth tables Void owns and references them through `@auth-schema`; the tables come from `getAuthTables` of `better-auth/db`, for the options and plugins given in `db.auth.options`. `input` is now optional: a config names an `input`, a `db` block, or both.
