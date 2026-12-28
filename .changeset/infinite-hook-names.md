---
'void-creator': patch
---

Stop before writing anything when an infinite hook of a paginated operation has the name of a hook of another operation. A paginated `GET /foo` beside a `GET /foo-infinite` wrote a module that exported `getGetFooInfiniteQueryKey` twice. The error names the export and both operations.
