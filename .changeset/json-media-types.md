---
'void-creator': patch
---

Stop before writing anything when the JSON media types of a request body have different schemas. Void checks a JSON body against one schema, whatever its Content-Type, and the route took the one of the first media type: a request of the other was checked against the wrong schema, and lost the fields that schema does not have. The error names the operation and the media types.
