# how open-forms works

## data flow

- form creation writes a form and its first schema in a single transaction. a deferred database constraint checks the active version at commit.
- a schema change creates a new version under a row lock. a stale edit returns 409. renaming a form preserves its schema version.
- `POST /v1/f/:publicId` accepts json, url-encoded or text-only multipart bodies up to 256 kib. valid submissions are stored with the exact schema version used for validation. invalid fields return 422.

## pagination and downloads

- `GET /api/dashboard` returns counts and the five most recent entries for active and paused forms. the browser supplies its time zone via `zone` for the daily count.
- `GET /api/forms` returns summaries. use `archived=true` for archived forms. `GET /api/forms/:id` includes the schema.
- `GET /api/submissions` combines active and paused forms. `GET /api/forms/:id/submissions` includes entries for a single owned form, including an archived form.
- lists return 25 items by default. pass `limit` from 1 to 100 and use `nextCursor` as the next request’s `cursor` until it is null. results are newest first, ordered by creation timestamp and id. search with `q` and use `unread=true` in an inbox. restart pagination when filters change. to check for newer entries, pass the first page’s `head` as `since` with the same filters.
- append `/export?format=csv` or `/export?format=json` to either submissions url. downloads apply the same search and unread filters across all pages. each download uses one read-only repeatable-read transaction with a postgresql cursor fetching 500 rows at a time. csv columns cover all schema versions. combined exports include the form id and name.


## form lifecycle

open a form and use **form actions** beside its title. only the owner can send `POST /api/forms/:id/:action` requests.

| action | result |
| --- | --- |
| `pause` | reject new submissions with 403 and `FORM_PAUSED`. allow schema edits and exact retries of saved submissions. |
| `resume` | accept submissions again at the same url. |
| `archive` | move an active or paused form to archived. return 404 on its public url. keep its schema, inbox and exports available. |
| `restore` | move an archived form to paused. resume explicitly when ready. |
| `regenerate` | replace an active or paused form’s public url. send the current `expectedPublicId` in the json body. update every integration after rotation. |

pause and resume are repeatable. invalid transitions and stale rotations return 409. the old url returns 404 immediately after rotation, including for previously accepted keys. the new url retains the form’s idempotency history. submissions hold a shared row lock through commit. lifecycle operations lock the same form for update so a transition waits for in-flight writes and subsequent submissions use the new state.

## permanent deletion

run `npm run db:migrate` before starting the updated api. the migration adds session-bound deletion checks and cascades account deletion through owned forms, schema versions and submissions.

- in **archived**, open the form and choose **delete form**. the owner must confirm the exact name. the api checks the archive timestamp under a row lock, so a restored or re-archived form needs fresh confirmation.
- **account → delete account** shows all forms and submissions. download the json export before continuing. for a complete final snapshot, pause active forms first and wait for the download to finish.
- verify with your password or the original google identity. google uses the existing callback uri with a separate state, pkce, nonce and verified subject check. it cannot create or link an account during this flow. google accounts require google to be enabled for deletion.
- type `DELETE` and confirm within five minutes. an authorization works once in its original session. deletion revokes every session, removes the sign-in identity and active recovery records and invalidates the endpoints. it leaves the external google account untouched. existing downloads and database backups follow their own retention policies.

## resource limits

- run `npm run db:migrate` before starting the api. the migration counts existing submissions for the current utc month.
- render allows one form and 50 new submissions per account per calendar month. archived and paused forms count. permanent deletion frees a slot without refunding usage. invalid data and idempotent replays do not spend monthly quota. the dashboard shows usage.
- form creation returns 409 with `FORM_LIMIT` at capacity. new submissions return 429 with `SUBMISSION_LIMIT` and seconds until the next utc month in `Retry-After`.
- render permits 250 outgoing mail attempts per installation in a rolling 24 hours. failed delivery attempts count. verification and password recovery each have a 60-second cooldown per address.
- self-hosted quotas default to zero (disabled). set `MAX_FORMS`, `MONTHLY_SUBMISSIONS` and `DAILY_EMAILS` in the api environment or compose root env. only submissions received while the monthly quota is enabled are metered after migration. request throttling stays active.

## submission limits and retries

- the api accepts up to 20 attempts per ip and form, 60 per ip across forms, and 120 per form across ips in a rolling 60-second window. an admitted attempt counts even if validation fails or a key is replayed. a blocked post returns 429 with `Retry-After` in seconds. wait at least that long before retrying.
- local limits use the socket address. https deployments use the reverse proxy’s x-real-ip header. postgresql stores rolling request times under keyed hashes. expired buckets are removed in batches on subsequent traffic. all instances must share the same database and auth secret.
- for each logical submission, generate a fresh random uuid and send it as `Idempotency-Key`. reuse it with identical fields after a timeout, lost response, 429 or transient server error. the header is optional. without it each valid post creates a row, including plain html form posts.
- keys are case-sensitive, 1–128 characters from `A-Z a-z 0-9 . _ : -`. invalid keys return 400. only successful submissions reserve a key. postgresql keeps the key unique within the form for the lifetime of the submission.
- a retry returns the original 201 receipt and `Idempotency-Replayed: true`, even after a schema edit. changed fields return 409. comparison uses parsed fields before schema conversion, ignoring object key order and retaining value types and array order.
