---
'void-creator': patch
---

Stop before writing anything when the components, the hooks or the `db` schema would be written to a file of a route. With `-o src`, a `/components` path has the file of the default `src/components/index.ts`: each run replaced the handler written there with the components and a stub. The error names the file and the path. The routes are also checked before the `db` schema is written, so a run that stops there leaves every file as it was.
