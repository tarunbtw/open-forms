# open-forms

a self-hostable form backend. define a schema, point an html form at the generated endpoint, and read submissions in a private inbox.

[live app](https://open-forms.pages.dev) · [api docs](https://open-forms.pages.dev/docs) · [self-hosting](docs/setup.md) · [mit license](LICENSE)

![public forms and the private dashboard reach the node api through a shared proxy. postgresql stores forms and submissions.](docs/architecture.svg)

- **writes** — validate fields against the form schema. postgresql coordinates rate limits and deduplicates retries with an idempotency key.
- **reads** — owners page through submissions by cursor and stream csv or json exports.
- **deployment** — cloudflare pages proxies requests to render with neon postgres. docker compose runs the same api behind caddy.

## run locally

from a fresh checkout with docker compose and openssl installed, generate local secrets once.

```sh
(umask 077; set -C; printf 'POSTGRES_PASSWORD=%s\nBETTER_AUTH_SECRET=%s\n' "$(openssl rand -hex 32)" "$(openssl rand -hex 32)" > .env)
docker compose up --build -d --wait
```

[create an account](http://127.0.0.1:8080/signup) and open [mailpit](http://127.0.0.1:8025) to verify it. keep mailpit private. it contains password reset links.

public endpoints accept writes from anyone. submissions stay in the database until the form or account is deleted. review the [security checklist](SECURITY.md) before collecting real data.

[development and tests](docs/setup.md#checks) · [limits and retries](docs/behavior.md) · [deployment guide](deploy/README.md)
