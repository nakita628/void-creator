---
'void-creator': patch
---

Read the lists of `dependentRequired` in any order when the JSON media types of a request body are compared. Two schemas that required the same properties in another order were reported as different, and nothing was written.
