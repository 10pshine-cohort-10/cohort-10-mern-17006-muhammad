# cohort-10-mern-17006-muhammad
Cohort 10 — MERN (NodeJS+ReactJS) assignment for Muhammad Sufyan Siddiqui 

## Backend notes API

Imports are limited to 500 notes per request, and exports stream results rather
than loading every note into memory. Import `batchId` values are idempotent for
90 days; MongoDB removes expired replay records asynchronously. Authentication
routes retain rate limiting to help protect login and registration.

Before deploying the notes API over a database that has the legacy unique note
import-batch index, take a database backup. Startup replaces that index with a
non-unique lookup index; rolling back to code that expects the old index may
require restoring the backup.
