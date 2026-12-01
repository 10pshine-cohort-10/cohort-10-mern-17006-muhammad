# cohort-10-mern-17006-muhammad
Cohort 10 — MERN (NodeJS+ReactJS) assignment for Muhammad Sufyan Siddiqui 

## Backend note limits

The notes API limits each account to 1,000 notes and 5 MiB of note content. It
also enforces shared database ceilings of 10,000 notes and 90 MiB across all
accounts. These shared ceilings are a simple safety limit for this small
deployment: one account can use capacity needed by another account.

Import and export share three concurrent slots per backend process. A busy
process rejects additional heavy operations with HTTP 429 rather than queueing
them. The limiter allows at most one heavy operation per account at a time.

An import `batchId` is idempotent for 90 days. MongoDB's TTL monitor removes
expired replay records asynchronously, so retries after that period may import
the notes again.

Before deploying the notes API over a database that has the legacy unique note
import-batch index, take a database backup. Startup replaces that index with a
non-unique lookup index; rolling back to code that expects the old index may
require restoring the backup.
