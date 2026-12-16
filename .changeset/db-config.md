---
'void-creator': minor
---

Add a `db` block to the config, which writes Void's `db/schema.ts` from a Prisma schema with hekireki. `db.auth` leaves out the Better Auth tables Void owns and references them through `@auth-schema`; the tables come from `getAuthTables` of `better-auth/db`, for the options and plugins given in `db.auth.options`. The Prisma models of those tables are written into the Prisma schema with `generatePrismaSchema` of Better Auth's CLI, so the project's models relate to `User` without declaring it by hand. `db.er` and `db.docs` write the ER diagram and the docs of the Prisma schema with `erDiagram` and `schemaDocs` of hekireki 0.65.0. `input` is now optional: a config names an `input`, a `db` block, or both.
