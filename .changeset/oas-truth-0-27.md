---
'void-creator': minor
---

Move to `oas-truth` `^0.27.2`, which writes some validators in other code. What changes for a project:

- A component with a required `readOnly` or `writeOnly` property is also declared as a request or a response reads it (`PetRequestSchema`, `PetResponseSchema`, with their types), and the `requestBodies` and the `responses` name these. The `body` of a route is still `PetSchema`.
- With ArkType, a query parameter that is an array with a `not` no longer refuses every value.
- A parameter that is a `$ref` with a `not` or an `if` beside it is read as text, so one that is a number or a boolean no longer refuses every value.
- More of a schema is checked: the keywords beside an `enum` or a `const`, the ones beside a `oneOf`, an `anyOf` or an `allOf` of a body or a component, the objects of a list with `uniqueItems` by what they hold, a schema that is `false`, and, with ArkType, an object given as `const`.
- With Zod and Valibot, an object with a `not`, or with its `type` beside a `oneOf` or an `anyOf`, hands on the properties the document does not declare. They were left out before.
- With Zod and Valibot, the input type of a list of objects with `uniqueItems` is `unknown`, so the hooks and Void's `fetch` take any value there.
- With ArkType, a component that no value can match, such as a `type: string` beside an `anyOf` of an integer and a boolean, throws when its module is loaded. The routes that import that module fail with it.
