---
'void-creator': patch
---

Stop before writing anything when the components or the hooks would be written to a file of a route. With `-o src`, a `/components` path has the file of the default `src/components/index.ts`: each run replaced the handler written there with the components and a stub. The error names the file and the path.
