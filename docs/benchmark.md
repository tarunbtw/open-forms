# submission tests and benchmarks

## hosted end-to-end test · 2026-12-29

the api on render reported revision [`27d811a`](https://github.com/tarunbtw/open-forms/commit/27d811a). both health and database readiness returned `200`. the test used a temporary account and the published [`open-forms-react@0.1.0`](https://www.npmjs.com/package/open-forms-react/v/0.1.0) in chromium.

- **submission** — the dashboard-generated react example posted across origins. an invalid email returned `422`. the client discarded a successful response to simulate a lost reply, then retried the same fields. both receipts matched, the retry carried `Idempotency-Replayed: true`, and postgres and the json export each contained one submission.
- **recovery** — brevo reported delivery of the verification email, reset email and password change notice. the verification and reset links worked. the old session returned `401`, the used reset link was rejected, and only the new password worked. delivery events do not distinguish inbox from spam.
- **cleanup** — deleting the test account through the dashboard removed the account and its submission.

## hosted smoke test · 2026-12-29

render initially returned 502. after the health check returned 200, a node client sent requests through the public cloudflare pages url to render and neon. the test used a temporary owner and a single-field waitlist. no existing accounts or forms were used.

| check | observed |
| --- | --- |
| homepage, docs and auth config | 200 |
| anonymous dashboard request / direct render api request | 401 / 403 |
| cross-origin preflight / invalid email | 204 / 422 |
| simultaneous posts with the same key | two 201 receipts with the same id, one replay |
| same key with changed fields | 409 |
| 12 sequential fresh writes | 12 accepted, 160–474 ms, median 225.5 ms |

the client waited 650 ms between fresh writes and timed each json post through reading the response body. timings in milliseconds, sorted, were `160 172 190 198 203 225 226 233 269 269 373 474`. the test verified 13 rows in postgres, then deleted the temporary account and confirmed zero remaining replies. this sample is too small to estimate production p95 or p99.

## local benchmark

run `TEST_DATABASE_URL=postgres://user:password@127.0.0.1:5432/open_forms_test npm run bench` against a [migrated disposable database](setup.md#checks). the script only targets a loopback http server. it deletes its temporary accounts and forms on exit. rate-limit buckets expire normally.

| measured writes | concurrency | p50 | p95 | p99 |
| ---: | ---: | ---: | ---: | ---: |
| 1,000 | 5 | 3.88 ms | 4.94 ms | 6.47 ms |

one local run on macos with node 26 and postgres 16 in colima. the client and api share a node process. the test excludes 50 warm-up writes, then times each post through receipt parsing and checks the stored row count. percentiles use nearest rank.

the workload uses 25 owners with one waitlist form each, 75 simulated client addresses, unique idempotency keys and a single email field. rate limits and hosted account quotas are active. the script fails on any unexpected response.

these numbers exclude the public network, cloudflare, render startup and remote database latency. they describe this workload only. use real request timings grouped by route and response status to evaluate the hosted service.
