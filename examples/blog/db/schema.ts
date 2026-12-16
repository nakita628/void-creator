import {
  customType,
  foreignKey,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
} from 'void/schema-d1'
import { userTable } from '@auth-schema'
import { relations } from 'drizzle-orm'

const utcDateTime = customType<{ data: Date; driverData: string | number }>({
  dataType: () => 'datetime',
  toDriver: (value) => value.toISOString().replace('Z', '+00:00'),
  fromDriver: (value) => {
    if (typeof value === 'number' || /^-?\d+$/u.test(value)) return new Date(Number(value))
    const iso = value.replace(' ', 'T').replace(/ (?=[+-]\d\d:?\d\d$)/u, '')
    return new Date(/T[\d:.]+$/u.test(iso) ? `${iso}Z` : iso)
  },
})

const utcNow = (() => {
  let now: Date | undefined
  return () => {
    if (now === undefined) {
      now = new Date()
      queueMicrotask(() => {
        now = undefined
      })
    }
    return now
  }
})()

export const post = sqliteTable(
  'post',
  {
    id: text('id').notNull(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    published: integer('published', { mode: 'boolean' }).notNull().default(false),
    createdAt: utcDateTime('created_at').notNull().$defaultFn(utcNow),
    authorId: text('author_id').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.id] }),
    index('post_author_id_idx').on(table.authorId),
    foreignKey({
      name: 'post_author_id_fkey',
      columns: [table.authorId],
      foreignColumns: [userTable.id],
    })
      .onDelete('cascade')
      .onUpdate('cascade'),
  ],
)

export const comment = sqliteTable(
  'comment',
  { id: text('id').notNull(), body: text('body').notNull(), postId: text('post_id').notNull() },
  (table) => [
    primaryKey({ columns: [table.id] }),
    foreignKey({ name: 'comment_post_id_fkey', columns: [table.postId], foreignColumns: [post.id] })
      .onDelete('cascade')
      .onUpdate('cascade'),
  ],
)

export const postRelations = relations(post, ({ one, many }) => ({
  author: one(userTable, { fields: [post.authorId], references: [userTable.id] }),
  comments: many(comment),
}))

export const commentRelations = relations(comment, ({ one }) => ({
  post: one(post, { fields: [comment.postId], references: [post.id] }),
}))
