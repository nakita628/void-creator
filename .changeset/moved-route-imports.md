---
'void-creator': patch
---

Rewrite the relative imports of a route file that moves between `routes/health.ts` and `routes/health/index.ts`, which it does when its path gains or loses a path below it. They were kept as written, so `'../src/status.js'` named another file from the new directory, or none. `import`, `export … from`, `import()` of a string and `import('…')` types are rewritten; packages and aliases are left as they are.
