---
'void-creator': patch
---

Leave a route file to its own path when a new path would take it as the file it moved from. With `/search` at `routes/search/index.ts`, adding `/search/index` beside `/search/index/status` read that file as an earlier `routes/search/index/index.ts`, moved its handlers into the new route, and removed it. The new path now gets a stub and `/search` keeps what was written.
