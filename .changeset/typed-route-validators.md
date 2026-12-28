---
'void-creator': patch
---

Rewrite the validators of a route that has a type check around it. After `defineHandler.withValidator({...})(...) satisfies Handler` (or `as`, or parentheses), the validators stayed what they were when the document changed. They are now written from the document, and the type stays, a type annotation of the export (`export const GET: Handler = ...`) and the type arguments of the call included. Such a route is now also removed when the document no longer has its operation, as any other `defineHandler` is.
