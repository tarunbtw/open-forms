# open-forms

a self-hostable form backend for react and html. define the fields you accept, point your form at the generated url, and read replies in a private inbox.

[live demo](https://open-forms.pages.dev) · [docs](https://open-forms.pages.dev/docs) · [npm](https://www.npmjs.com/package/open-forms-react) · [self-hosting](docs/setup.md) · [mit](LICENSE)

## connect a form

create a waitlist in the dashboard. copy the url from the endpoint tab and use it as your form action.

```html
<form action="https://open-forms.pages.dev/v1/f/YOUR_FORM_ID" method="post">
  <input type="email" name="email" aria-label="email" required>
  <button>join the waitlist</button>
</form>
```

a valid post returns a json receipt with the submission id and schema version. invalid fields return `422`. the endpoint is public, so keep credentials out of the form.

for react, run `npm install open-forms-react` and copy the [react example](packages/react) or the generated jsx from the endpoint tab. the component handles pending state, validation errors and retries without navigating away.

## architecture

![hosted request paths from public forms and the owner dashboard through cloudflare pages, render and neon](docs/architecture.svg)

- each submission keeps the schema version that validated it. editing a form leaves earlier replies intact.
- a unique constraint on form id and idempotency key prevents duplicate writes. retrying with different data returns `409`.
- the inbox uses cursor pagination. csv and json exports stream from a consistent postgres snapshot.

[api behavior and limits](docs/behavior.md) · [hosted deployment](deploy/README.md)

## run locally

with docker compose and openssl installed, run these commands once from a fresh checkout.

```sh
(umask 077; set -C; printf 'POSTGRES_PASSWORD=%s\nBETTER_AUTH_SECRET=%s\n' "$(openssl rand -hex 32)" "$(openssl rand -hex 32)" > .env)
docker compose up --build -d --wait
```

[sign up locally](http://127.0.0.1:8080/signup) and open the verification link in [mailpit](http://127.0.0.1:8025). keep mailpit private. it also receives password reset links.

[development and tests](docs/setup.md#checks) · [security checklist](SECURITY.md)

## hosted demo

one form and 50 submissions per account per utc month. render can take time to wake up after inactivity.

in a [production smoke test](docs/benchmark.md), all 12 warm writes succeeded with a median of 226 ms. two concurrent requests with the same key produced one stored reply. the first health checks returned `502` before the service recovered.
