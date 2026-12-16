---
'void-creator': patch
---

Stop when two paths of the document are one route file, as `/pets` and `/pets/index` are both `routes/pets/index.ts`, and `/` and `/index` both `routes/index.ts`. They were written to that file one over the other, which could replace a handler. The error names both paths and the file, and nothing is written.
