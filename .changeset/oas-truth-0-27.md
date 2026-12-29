---
'void-creator': minor
---

Move to `oas-truth` `^0.27.2`, which writes some validators in other code. What changes for a project:

- A component with a required `readOnly` or `writeOnly` property is also declared as a request or a response reads it (`PetRequestSchema`, `PetResponseSchema`, with their types), and the `requestBodies` and the `responses` name these. The `body` of a route is still `PetSchema`.
- With ArkType, a query parameter that is an array with a `not` no longer refuses every value.
- More of a schema is checked: the keywords beside an `enum`, a `const`, a `oneOf`, an `anyOf` or an `allOf`, the objects of an array with `uniqueItems` by what they hold, a schema that is `false`, and, with ArkType, an object given as `const`.
- A parameter that is a `$ref` with a `not` or an `if` beside it is read as text, so one that is a number or a boolean no longer refuses every value.
