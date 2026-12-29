---
'void-creator': minor
---

Stop before writing anything when a request body has a form (`multipart/form-data` or `application/x-www-form-urlencoded`) beside JSON of another schema. Void checks both against one schema, and the route took the one of the JSON: a valid form was refused, or lost its fields. The error names the operation and the media types. Give them one schema, or a path each. A body with only a form still has no `body` validator.

A media type is read through its `$ref` wherever that leads, so JSON that shares a file of its own with another media type no longer loses its validator, and one left empty in YAML no longer fails the run.
