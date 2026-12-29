---
'void-creator': patch
---

Keep every import of a module when a route file is written again. When a new validator needed `import * as z from 'zod'`, a handler that read the library through a namespace of another name (`import * as local from 'zod'`) lost its import, and one that imported `{ z }` got a second declaration of `z`.
