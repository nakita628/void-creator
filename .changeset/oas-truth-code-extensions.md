---
'void-creator': patch
---

Write the code extensions of a schema into the generated schemas: `x-transform`, `x-pipe` and `x-check` for valibot, `x-refine`, `x-transform`, `x-pipe`, `x-codec` and `x-preprocess` for zod, and `x-narrow`, `x-morph` and `x-pipe` for arktype. oas-truth below 0.19 read none of them, so they were left out. void-creator now depends on `oas-truth` `^0.19.0`.
