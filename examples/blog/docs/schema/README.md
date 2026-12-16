# Schema docs

![ER diagram](er.svg)

<details>
<summary>The whole schema as SQL</summary>

```sql
CREATE TABLE "user" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "image" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

CREATE TABLE "post" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "author_id" TEXT NOT NULL,
    CONSTRAINT "post_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "user" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "comment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "body" TEXT NOT NULL,
    "post_id" TEXT NOT NULL,
    CONSTRAINT "comment_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "post" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "session" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "expiresAt" DATETIME NOT NULL,
    "token" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "userId" TEXT NOT NULL,
    CONSTRAINT "session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "account" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "accountId" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "accessToken" TEXT,
    "refreshToken" TEXT,
    "idToken" TEXT,
    "accessTokenExpiresAt" DATETIME,
    "refreshTokenExpiresAt" DATETIME,
    "scope" TEXT,
    "password" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "account_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "verification" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "identifier" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "expiresAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

CREATE UNIQUE INDEX "user_email_key" ON "user"("email");

CREATE INDEX "post_author_id_idx" ON "post"("author_id");

CREATE INDEX "session_userId_idx" ON "session"("userId");

CREATE UNIQUE INDEX "session_token_key" ON "session"("token");

CREATE INDEX "account_userId_idx" ON "account"("userId");

CREATE INDEX "verification_identifier_idx" ON "verification"("identifier");
```

</details>

## Contents

| Model                               | Table          | Description |
| ----------------------------------- | -------------- | ----------- |
| [User](#model-User)                 | `user`         |             |
| [Post](#model-Post)                 | `post`         |             |
| [Comment](#model-Comment)           | `comment`      |             |
| [Session](#model-Session)           | `session`      |             |
| [Account](#model-Account)           | `account`      |             |
| [Verification](#model-Verification) | `verification` |             |

## Models

<a id="model-User"></a>

### User

Table `user`.

![User and the models it relates to](tables/User.svg)

| Field           | Type       | Constraints     | Default      | Description |
| --------------- | ---------- | --------------- | ------------ | ----------- |
| `id`            | `String`   | PK NOT NULL     |              |             |
| `email`         | `String`   | UNIQUE NOT NULL |              |             |
| `name`          | `String`   | NOT NULL        |              |             |
| `emailVerified` | `Boolean`  | NOT NULL        | `false`      |             |
| `image`         | `String`   | NULL            |              |             |
| `createdAt`     | `DateTime` | NOT NULL        | `now()`      |             |
| `updatedAt`     | `DateTime` | NOT NULL        | `@updatedAt` |             |

#### Referenced by

- `id` ← [Post.authorId](#model-Post) (one-to-many, on delete Cascade)
- `id` ← [Session.userId](#model-Session) (one-to-many, on delete Cascade)
- `id` ← [Account.userId](#model-Account) (one-to-many, on delete Cascade)

#### Definition

```sql
CREATE TABLE "user" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "image" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

CREATE UNIQUE INDEX "user_email_key" ON "user"("email");
```

<details>
<summary>Queries and their SQL</summary>

**select**: Every row

```ts
await db.select().from(user);
```

```sql
select
  "id",
  "email",
  "name",
  "emailVerified",
  "image",
  "createdAt",
  "updatedAt"
from
  "user"
```

**count**: How many rows there are

```ts
await db.select({ count: count() }).from(user);
```

```sql
select
  count(*)
from
  "user"
```

**findMany**: Every row with its relations

```ts
await db.query.user.findMany({ with: { posts: true, sessions: true, accounts: true } });
```

```sql
select
  "d0"."id" as "id",
  "d0"."email" as "email",
  "d0"."name" as "name",
  "d0"."emailVerified" as "emailVerified",
  "d0"."image" as "image",
  "d0"."createdAt" as "createdAt",
  "d0"."updatedAt" as "updatedAt",
  (
    select
      json_group_array(
        json_object(
          'id',
          "id",
          'title',
          "title",
          'body',
          "body",
          'published',
          "published",
          'createdAt',
          "createdAt",
          'authorId',
          "authorId"
        )
      ) as "r"
    from
      (
        select
          "d1"."id" as "id",
          "d1"."title" as "title",
          "d1"."body" as "body",
          "d1"."published" as "published",
          "d1"."created_at" as "createdAt",
          "d1"."author_id" as "authorId"
        from
          "post" as "d1"
        where
          "d0"."id" = "d1"."author_id"
      ) as "t"
  ) as "posts",
  (
    select
      json_group_array(
        json_object(
          'id',
          "id",
          'expiresAt',
          "expiresAt",
          'token',
          "token",
          'createdAt',
          "createdAt",
          'updatedAt',
          "updatedAt",
          'ipAddress',
          "ipAddress",
          'userAgent',
          "userAgent",
          'userId',
          "userId"
        )
      ) as "r"
    from
      (
        select
          "d1"."id" as "id",
          "d1"."expiresAt" as "expiresAt",
          "d1"."token" as "token",
          "d1"."createdAt" as "createdAt",
          "d1"."updatedAt" as "updatedAt",
          "d1"."ipAddress" as "ipAddress",
          "d1"."userAgent" as "userAgent",
          "d1"."userId" as "userId"
        from
          "session" as "d1"
        where
          "d0"."id" = "d1"."userId"
      ) as "t"
  ) as "sessions",
  (
    select
      json_group_array(
        json_object(
          'id',
          "id",
          'accountId',
          "accountId",
          'providerId',
          "providerId",
          'userId',
          "userId",
          'accessToken',
          "accessToken",
          'refreshToken',
          "refreshToken",
          'idToken',
          "idToken",
          'accessTokenExpiresAt',
          "accessTokenExpiresAt",
          'refreshTokenExpiresAt',
          "refreshTokenExpiresAt",
          'scope',
          "scope",
          'password',
          "password",
          'createdAt',
          "createdAt",
          'updatedAt',
          "updatedAt"
        )
      ) as "r"
    from
      (
        select
          "d1"."id" as "id",
          "d1"."accountId" as "accountId",
          "d1"."providerId" as "providerId",
          "d1"."userId" as "userId",
          "d1"."accessToken" as "accessToken",
          "d1"."refreshToken" as "refreshToken",
          "d1"."idToken" as "idToken",
          "d1"."accessTokenExpiresAt" as "accessTokenExpiresAt",
          "d1"."refreshTokenExpiresAt" as "refreshTokenExpiresAt",
          "d1"."scope" as "scope",
          "d1"."password" as "password",
          "d1"."createdAt" as "createdAt",
          "d1"."updatedAt" as "updatedAt"
        from
          "account" as "d1"
        where
          "d0"."id" = "d1"."userId"
      ) as "t"
  ) as "accounts"
from
  "user" as "d0"
```

**findFirst**: One row by what is unique to it

```ts
await db.query.user.findFirst({ where: { id: "example" } });
```

```sql
select
  "d0"."id" as "id",
  "d0"."email" as "email",
  "d0"."name" as "name",
  "d0"."emailVerified" as "emailVerified",
  "d0"."image" as "image",
  "d0"."createdAt" as "createdAt",
  "d0"."updatedAt" as "updatedAt"
from
  "user" as "d0"
where
  "d0"."id" = ?
limit
  ?
-- params: ["example",1]
```

**insert**: Create a row

```ts
await db.insert(user).values({ id: "example", email: "example", name: "example" });
```

```sql
insert into
  "user" (
    "id",
    "email",
    "name",
    "emailVerified",
    "image",
    "createdAt",
    "updatedAt"
  )
values
  (?, ?, ?, ?, null, ?, ?)
-- params: ["example","example","example",0,"2026-01-01T00:00:00.000+00:00","2026-01-01T00:00:00.000+00:00"]
```

**update**: Update a row

```ts
await db.update(user).set({ email: "example" }).where(eq(user.id, "example"));
```

```sql
update "user"
set
  "email" = ?,
  "updatedAt" = ?
where
  "user"."id" = ?
-- params: ["example","2026-01-01T00:00:00.000+00:00","example"]
```

**delete**: Delete a row

```ts
await db.delete(user).where(eq(user.id, "example"));
```

```sql
delete from "user"
where
  "user"."id" = ?
-- params: ["example"]
```

</details>

<a id="model-Post"></a>

### Post

Table `post`.

![Post and the models it relates to](tables/Post.svg)

| Field                      | Type       | Constraints                       | Default | Description |
| -------------------------- | ---------- | --------------------------------- | ------- | ----------- |
| `id`                       | `String`   | PK NOT NULL                       |         |             |
| `title`                    | `String`   | NOT NULL                          |         |             |
| `body`                     | `String`   | NOT NULL                          |         |             |
| `published`                | `Boolean`  | NOT NULL                          | `false` |             |
| `createdAt` (`created_at`) | `DateTime` | NOT NULL                          | `now()` |             |
| `authorId` (`author_id`)   | `String`   | NOT NULL → [User.id](#model-User) |         |             |

#### Indexes

- `@@index([authorId])`

#### References

- `authorId` → [User.id](#model-User) (many-to-one, on delete Cascade)

#### Referenced by

- `id` ← [Comment.postId](#model-Comment) (one-to-many, on delete Cascade)

#### Definition

```sql
CREATE TABLE "post" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "author_id" TEXT NOT NULL,
    CONSTRAINT "post_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "user" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "post_author_id_idx" ON "post"("author_id");
```

<details>
<summary>Queries and their SQL</summary>

**select**: Every row

```ts
await db.select().from(post);
```

```sql
select
  "id",
  "title",
  "body",
  "published",
  "created_at",
  "author_id"
from
  "post"
```

**count**: How many rows there are

```ts
await db.select({ count: count() }).from(post);
```

```sql
select
  count(*)
from
  "post"
```

**findMany**: Every row with its relations

```ts
await db.query.post.findMany({ with: { author: true, comments: true } });
```

```sql
select
  "d0"."id" as "id",
  "d0"."title" as "title",
  "d0"."body" as "body",
  "d0"."published" as "published",
  "d0"."created_at" as "createdAt",
  "d0"."author_id" as "authorId",
  (
    select
      json_object(
        'id',
        "id",
        'email',
        "email",
        'name',
        "name",
        'emailVerified',
        "emailVerified",
        'image',
        "image",
        'createdAt',
        "createdAt",
        'updatedAt',
        "updatedAt"
      ) as "r"
    from
      (
        select
          "d1"."id" as "id",
          "d1"."email" as "email",
          "d1"."name" as "name",
          "d1"."emailVerified" as "emailVerified",
          "d1"."image" as "image",
          "d1"."createdAt" as "createdAt",
          "d1"."updatedAt" as "updatedAt"
        from
          "user" as "d1"
        where
          "d0"."author_id" = "d1"."id"
        limit
          ?
      ) as "t"
  ) as "author",
  (
    select
      json_group_array(
        json_object('id', "id", 'body', "body", 'postId', "postId")
      ) as "r"
    from
      (
        select
          "d1"."id" as "id",
          "d1"."body" as "body",
          "d1"."post_id" as "postId"
        from
          "comment" as "d1"
        where
          "d0"."id" = "d1"."post_id"
      ) as "t"
  ) as "comments"
from
  "post" as "d0"
-- params: [1]
```

**findFirst**: One row by what is unique to it

```ts
await db.query.post.findFirst({ where: { id: "example" } });
```

```sql
select
  "d0"."id" as "id",
  "d0"."title" as "title",
  "d0"."body" as "body",
  "d0"."published" as "published",
  "d0"."created_at" as "createdAt",
  "d0"."author_id" as "authorId"
from
  "post" as "d0"
where
  "d0"."id" = ?
limit
  ?
-- params: ["example",1]
```

**insert**: Create a row

```ts
await db
  .insert(post)
  .values({ id: "example", title: "example", body: "example", authorId: "example" });
```

```sql
insert into
  "post" (
    "id",
    "title",
    "body",
    "published",
    "created_at",
    "author_id"
  )
values
  (?, ?, ?, ?, ?, ?)
-- params: ["example","example","example",0,"2026-01-01T00:00:00.000+00:00","example"]
```

**update**: Update a row

```ts
await db.update(post).set({ title: "example" }).where(eq(post.id, "example"));
```

```sql
update "post"
set
  "title" = ?
where
  "post"."id" = ?
-- params: ["example","example"]
```

**delete**: Delete a row

```ts
await db.delete(post).where(eq(post.id, "example"));
```

```sql
delete from "post"
where
  "post"."id" = ?
-- params: ["example"]
```

</details>

<a id="model-Comment"></a>

### Comment

Table `comment`.

![Comment and the models it relates to](tables/Comment.svg)

| Field                | Type     | Constraints                       | Default | Description |
| -------------------- | -------- | --------------------------------- | ------- | ----------- |
| `id`                 | `String` | PK NOT NULL                       |         |             |
| `body`               | `String` | NOT NULL                          |         |             |
| `postId` (`post_id`) | `String` | NOT NULL → [Post.id](#model-Post) |         |             |

#### References

- `postId` → [Post.id](#model-Post) (many-to-one, on delete Cascade)

#### Definition

```sql
CREATE TABLE "comment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "body" TEXT NOT NULL,
    "post_id" TEXT NOT NULL,
    CONSTRAINT "comment_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "post" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
```

<details>
<summary>Queries and their SQL</summary>

**select**: Every row

```ts
await db.select().from(comment);
```

```sql
select
  "id",
  "body",
  "post_id"
from
  "comment"
```

**count**: How many rows there are

```ts
await db.select({ count: count() }).from(comment);
```

```sql
select
  count(*)
from
  "comment"
```

**findMany**: Every row with its relations

```ts
await db.query.comment.findMany({ with: { post: true } });
```

```sql
select
  "d0"."id" as "id",
  "d0"."body" as "body",
  "d0"."post_id" as "postId",
  (
    select
      json_object(
        'id',
        "id",
        'title',
        "title",
        'body',
        "body",
        'published',
        "published",
        'createdAt',
        "createdAt",
        'authorId',
        "authorId"
      ) as "r"
    from
      (
        select
          "d1"."id" as "id",
          "d1"."title" as "title",
          "d1"."body" as "body",
          "d1"."published" as "published",
          "d1"."created_at" as "createdAt",
          "d1"."author_id" as "authorId"
        from
          "post" as "d1"
        where
          "d0"."post_id" = "d1"."id"
        limit
          ?
      ) as "t"
  ) as "post"
from
  "comment" as "d0"
-- params: [1]
```

**findFirst**: One row by what is unique to it

```ts
await db.query.comment.findFirst({ where: { id: "example" } });
```

```sql
select
  "d0"."id" as "id",
  "d0"."body" as "body",
  "d0"."post_id" as "postId"
from
  "comment" as "d0"
where
  "d0"."id" = ?
limit
  ?
-- params: ["example",1]
```

**insert**: Create a row

```ts
await db.insert(comment).values({ id: "example", body: "example", postId: "example" });
```

```sql
insert into
  "comment" ("id", "body", "post_id")
values
  (?, ?, ?)
-- params: ["example","example","example"]
```

**update**: Update a row

```ts
await db.update(comment).set({ body: "example" }).where(eq(comment.id, "example"));
```

```sql
update "comment"
set
  "body" = ?
where
  "comment"."id" = ?
-- params: ["example","example"]
```

**delete**: Delete a row

```ts
await db.delete(comment).where(eq(comment.id, "example"));
```

```sql
delete from "comment"
where
  "comment"."id" = ?
-- params: ["example"]
```

</details>

<a id="model-Session"></a>

### Session

Table `session`.

![Session and the models it relates to](tables/Session.svg)

| Field       | Type       | Constraints                       | Default      | Description |
| ----------- | ---------- | --------------------------------- | ------------ | ----------- |
| `id`        | `String`   | PK NOT NULL                       |              |             |
| `expiresAt` | `DateTime` | NOT NULL                          |              |             |
| `token`     | `String`   | UNIQUE NOT NULL                   |              |             |
| `createdAt` | `DateTime` | NOT NULL                          | `now()`      |             |
| `updatedAt` | `DateTime` | NOT NULL                          | `@updatedAt` |             |
| `ipAddress` | `String`   | NULL                              |              |             |
| `userAgent` | `String`   | NULL                              |              |             |
| `userId`    | `String`   | NOT NULL → [User.id](#model-User) |              |             |

#### Indexes

- `@@index([userId])`
- `@@unique([token])`

#### References

- `userId` → [User.id](#model-User) (many-to-one, on delete Cascade)

#### Definition

```sql
CREATE TABLE "session" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "expiresAt" DATETIME NOT NULL,
    "token" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "userId" TEXT NOT NULL,
    CONSTRAINT "session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "session_userId_idx" ON "session"("userId");

CREATE UNIQUE INDEX "session_token_key" ON "session"("token");
```

<details>
<summary>Queries and their SQL</summary>

**select**: Every row

```ts
await db.select().from(session);
```

```sql
select
  "id",
  "expiresAt",
  "token",
  "createdAt",
  "updatedAt",
  "ipAddress",
  "userAgent",
  "userId"
from
  "session"
```

**count**: How many rows there are

```ts
await db.select({ count: count() }).from(session);
```

```sql
select
  count(*)
from
  "session"
```

**findMany**: Every row with its relations

```ts
await db.query.session.findMany({ with: { user: true } });
```

```sql
select
  "d0"."id" as "id",
  "d0"."expiresAt" as "expiresAt",
  "d0"."token" as "token",
  "d0"."createdAt" as "createdAt",
  "d0"."updatedAt" as "updatedAt",
  "d0"."ipAddress" as "ipAddress",
  "d0"."userAgent" as "userAgent",
  "d0"."userId" as "userId",
  (
    select
      json_object(
        'id',
        "id",
        'email',
        "email",
        'name',
        "name",
        'emailVerified',
        "emailVerified",
        'image',
        "image",
        'createdAt',
        "createdAt",
        'updatedAt',
        "updatedAt"
      ) as "r"
    from
      (
        select
          "d1"."id" as "id",
          "d1"."email" as "email",
          "d1"."name" as "name",
          "d1"."emailVerified" as "emailVerified",
          "d1"."image" as "image",
          "d1"."createdAt" as "createdAt",
          "d1"."updatedAt" as "updatedAt"
        from
          "user" as "d1"
        where
          "d0"."userId" = "d1"."id"
        limit
          ?
      ) as "t"
  ) as "user"
from
  "session" as "d0"
-- params: [1]
```

**findFirst**: One row by what is unique to it

```ts
await db.query.session.findFirst({ where: { id: "example" } });
```

```sql
select
  "d0"."id" as "id",
  "d0"."expiresAt" as "expiresAt",
  "d0"."token" as "token",
  "d0"."createdAt" as "createdAt",
  "d0"."updatedAt" as "updatedAt",
  "d0"."ipAddress" as "ipAddress",
  "d0"."userAgent" as "userAgent",
  "d0"."userId" as "userId"
from
  "session" as "d0"
where
  "d0"."id" = ?
limit
  ?
-- params: ["example",1]
```

**insert**: Create a row

```ts
await db
  .insert(session)
  .values({
    id: "example",
    expiresAt: new Date("2026-01-01T00:00:00.000Z"),
    token: "example",
    userId: "example",
  });
```

```sql
insert into
  "session" (
    "id",
    "expiresAt",
    "token",
    "createdAt",
    "updatedAt",
    "ipAddress",
    "userAgent",
    "userId"
  )
values
  (?, ?, ?, ?, ?, null, null, ?)
-- params: ["example","2026-01-01T00:00:00.000+00:00","example","2026-01-01T00:00:00.000+00:00","2026-01-01T00:00:00.000+00:00","example"]
```

**update**: Update a row

```ts
await db
  .update(session)
  .set({ expiresAt: new Date("2026-01-01T00:00:00.000Z") })
  .where(eq(session.id, "example"));
```

```sql
update "session"
set
  "expiresAt" = ?,
  "updatedAt" = ?
where
  "session"."id" = ?
-- params: ["2026-01-01T00:00:00.000+00:00","2026-01-01T00:00:00.000+00:00","example"]
```

**delete**: Delete a row

```ts
await db.delete(session).where(eq(session.id, "example"));
```

```sql
delete from "session"
where
  "session"."id" = ?
-- params: ["example"]
```

</details>

<a id="model-Account"></a>

### Account

Table `account`.

![Account and the models it relates to](tables/Account.svg)

| Field                   | Type       | Constraints                       | Default      | Description |
| ----------------------- | ---------- | --------------------------------- | ------------ | ----------- |
| `id`                    | `String`   | PK NOT NULL                       |              |             |
| `accountId`             | `String`   | NOT NULL                          |              |             |
| `providerId`            | `String`   | NOT NULL                          |              |             |
| `userId`                | `String`   | NOT NULL → [User.id](#model-User) |              |             |
| `accessToken`           | `String`   | NULL                              |              |             |
| `refreshToken`          | `String`   | NULL                              |              |             |
| `idToken`               | `String`   | NULL                              |              |             |
| `accessTokenExpiresAt`  | `DateTime` | NULL                              |              |             |
| `refreshTokenExpiresAt` | `DateTime` | NULL                              |              |             |
| `scope`                 | `String`   | NULL                              |              |             |
| `password`              | `String`   | NULL                              |              |             |
| `createdAt`             | `DateTime` | NOT NULL                          | `now()`      |             |
| `updatedAt`             | `DateTime` | NOT NULL                          | `@updatedAt` |             |

#### Indexes

- `@@index([userId])`

#### References

- `userId` → [User.id](#model-User) (many-to-one, on delete Cascade)

#### Definition

```sql
CREATE TABLE "account" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "accountId" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "accessToken" TEXT,
    "refreshToken" TEXT,
    "idToken" TEXT,
    "accessTokenExpiresAt" DATETIME,
    "refreshTokenExpiresAt" DATETIME,
    "scope" TEXT,
    "password" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "account_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "account_userId_idx" ON "account"("userId");
```

<details>
<summary>Queries and their SQL</summary>

**select**: Every row

```ts
await db.select().from(account);
```

```sql
select
  "id",
  "accountId",
  "providerId",
  "userId",
  "accessToken",
  "refreshToken",
  "idToken",
  "accessTokenExpiresAt",
  "refreshTokenExpiresAt",
  "scope",
  "password",
  "createdAt",
  "updatedAt"
from
  "account"
```

**count**: How many rows there are

```ts
await db.select({ count: count() }).from(account);
```

```sql
select
  count(*)
from
  "account"
```

**findMany**: Every row with its relations

```ts
await db.query.account.findMany({ with: { user: true } });
```

```sql
select
  "d0"."id" as "id",
  "d0"."accountId" as "accountId",
  "d0"."providerId" as "providerId",
  "d0"."userId" as "userId",
  "d0"."accessToken" as "accessToken",
  "d0"."refreshToken" as "refreshToken",
  "d0"."idToken" as "idToken",
  "d0"."accessTokenExpiresAt" as "accessTokenExpiresAt",
  "d0"."refreshTokenExpiresAt" as "refreshTokenExpiresAt",
  "d0"."scope" as "scope",
  "d0"."password" as "password",
  "d0"."createdAt" as "createdAt",
  "d0"."updatedAt" as "updatedAt",
  (
    select
      json_object(
        'id',
        "id",
        'email',
        "email",
        'name',
        "name",
        'emailVerified',
        "emailVerified",
        'image',
        "image",
        'createdAt',
        "createdAt",
        'updatedAt',
        "updatedAt"
      ) as "r"
    from
      (
        select
          "d1"."id" as "id",
          "d1"."email" as "email",
          "d1"."name" as "name",
          "d1"."emailVerified" as "emailVerified",
          "d1"."image" as "image",
          "d1"."createdAt" as "createdAt",
          "d1"."updatedAt" as "updatedAt"
        from
          "user" as "d1"
        where
          "d0"."userId" = "d1"."id"
        limit
          ?
      ) as "t"
  ) as "user"
from
  "account" as "d0"
-- params: [1]
```

**findFirst**: One row by what is unique to it

```ts
await db.query.account.findFirst({ where: { id: "example" } });
```

```sql
select
  "d0"."id" as "id",
  "d0"."accountId" as "accountId",
  "d0"."providerId" as "providerId",
  "d0"."userId" as "userId",
  "d0"."accessToken" as "accessToken",
  "d0"."refreshToken" as "refreshToken",
  "d0"."idToken" as "idToken",
  "d0"."accessTokenExpiresAt" as "accessTokenExpiresAt",
  "d0"."refreshTokenExpiresAt" as "refreshTokenExpiresAt",
  "d0"."scope" as "scope",
  "d0"."password" as "password",
  "d0"."createdAt" as "createdAt",
  "d0"."updatedAt" as "updatedAt"
from
  "account" as "d0"
where
  "d0"."id" = ?
limit
  ?
-- params: ["example",1]
```

**insert**: Create a row

```ts
await db
  .insert(account)
  .values({ id: "example", accountId: "example", providerId: "example", userId: "example" });
```

```sql
insert into
  "account" (
    "id",
    "accountId",
    "providerId",
    "userId",
    "accessToken",
    "refreshToken",
    "idToken",
    "accessTokenExpiresAt",
    "refreshTokenExpiresAt",
    "scope",
    "password",
    "createdAt",
    "updatedAt"
  )
values
  (
    ?,
    ?,
    ?,
    ?,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    ?,
    ?
  )
-- params: ["example","example","example","example","2026-01-01T00:00:00.000+00:00","2026-01-01T00:00:00.000+00:00"]
```

**update**: Update a row

```ts
await db.update(account).set({ accountId: "example" }).where(eq(account.id, "example"));
```

```sql
update "account"
set
  "accountId" = ?,
  "updatedAt" = ?
where
  "account"."id" = ?
-- params: ["example","2026-01-01T00:00:00.000+00:00","example"]
```

**delete**: Delete a row

```ts
await db.delete(account).where(eq(account.id, "example"));
```

```sql
delete from "account"
where
  "account"."id" = ?
-- params: ["example"]
```

</details>

<a id="model-Verification"></a>

### Verification

Table `verification`.

| Field        | Type       | Constraints | Default      | Description |
| ------------ | ---------- | ----------- | ------------ | ----------- |
| `id`         | `String`   | PK NOT NULL |              |             |
| `identifier` | `String`   | NOT NULL    |              |             |
| `value`      | `String`   | NOT NULL    |              |             |
| `expiresAt`  | `DateTime` | NOT NULL    |              |             |
| `createdAt`  | `DateTime` | NOT NULL    | `now()`      |             |
| `updatedAt`  | `DateTime` | NOT NULL    | `@updatedAt` |             |

#### Indexes

- `@@index([identifier])`

#### Definition

```sql
CREATE TABLE "verification" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "identifier" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "expiresAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

CREATE INDEX "verification_identifier_idx" ON "verification"("identifier");
```

<details>
<summary>Queries and their SQL</summary>

**select**: Every row

```ts
await db.select().from(verification);
```

```sql
select
  "id",
  "identifier",
  "value",
  "expiresAt",
  "createdAt",
  "updatedAt"
from
  "verification"
```

**count**: How many rows there are

```ts
await db.select({ count: count() }).from(verification);
```

```sql
select
  count(*)
from
  "verification"
```

**findFirst**: One row by what is unique to it

```ts
await db.query.verification.findFirst({ where: { id: "example" } });
```

```sql
select
  "d0"."id" as "id",
  "d0"."identifier" as "identifier",
  "d0"."value" as "value",
  "d0"."expiresAt" as "expiresAt",
  "d0"."createdAt" as "createdAt",
  "d0"."updatedAt" as "updatedAt"
from
  "verification" as "d0"
where
  "d0"."id" = ?
limit
  ?
-- params: ["example",1]
```

**insert**: Create a row

```ts
await db
  .insert(verification)
  .values({
    id: "example",
    identifier: "example",
    value: "example",
    expiresAt: new Date("2026-01-01T00:00:00.000Z"),
  });
```

```sql
insert into
  "verification" (
    "id",
    "identifier",
    "value",
    "expiresAt",
    "createdAt",
    "updatedAt"
  )
values
  (?, ?, ?, ?, ?, ?)
-- params: ["example","example","example","2026-01-01T00:00:00.000+00:00","2026-01-01T00:00:00.000+00:00","2026-01-01T00:00:00.000+00:00"]
```

**update**: Update a row

```ts
await db.update(verification).set({ identifier: "example" }).where(eq(verification.id, "example"));
```

```sql
update "verification"
set
  "identifier" = ?,
  "updatedAt" = ?
where
  "verification"."id" = ?
-- params: ["example","2026-01-01T00:00:00.000+00:00","example"]
```

**delete**: Delete a row

```ts
await db.delete(verification).where(eq(verification.id, "example"));
```

```sql
delete from "verification"
where
  "verification"."id" = ?
-- params: ["example"]
```

</details>
