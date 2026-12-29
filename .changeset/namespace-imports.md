---
'void-creator': patch
---

Keep every import of a module that a handler uses when a route file is written again. When a new validator needed `import * as z from 'zod'`, a handler that read the library through a namespace of another name (`import * as local from 'zod'`) lost its import, and one that imported `{ z }` or a default `z` got a second declaration of `z`. An import that is only spread (`{ ...local }`) was dropped too.

A handler that gives the name of a generated import to something else of that module (`import { coerce as z } from 'zod'`) has both imports, which do not load together: rename yours. For a component (`import { OldPetSchema as PetSchema }`), the validator was checking against yours.
