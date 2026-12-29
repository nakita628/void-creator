---
'void-creator': patch
---

Write an untouched `501 Not Implemented` handler again when the validators of its route change. One whose route lost its last parameter or its body still took `{ query }`, which did not type-check and threw when it was called. A file an earlier version left so is repaired by the next run.
