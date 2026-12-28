---
'void-creator': patch
---

Read a query or path parameter whose schema is a `$ref` to an integer, a number or a boolean. The route checked the text of the request against the component, which is declared for a JSON value, so every request got a 400. The schema the `$ref` names is now written in its place, with the keywords beside it and the members of an `allOf` where these are one schema, and the component stays as it is.
