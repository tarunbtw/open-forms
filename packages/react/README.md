# open-forms-react

an unstyled form for react 18.2+ and 19. use the full public endpoint from any open-forms installation. no provider or api key required.

## install

```sh
npm install open-forms-react
```

## usage

pass the endpoint from your [open-forms dashboard](https://open-forms.pages.dev/dashboard) or self-hosted instance. input names must match your form schema.

```jsx
import { OpenForm } from "open-forms-react";

export function Waitlist({ endpoint }) {
  return (
    <OpenForm endpoint={endpoint}>
      {({ status, error }) => status === "success" ? (
        <p role="status">you're on the list</p>
      ) : (
        <>
          <label>email <input name="email" type="email" required /></label>
          <button disabled={status === "pending"}>join</button>
          {error && <p role="alert">{error.fields.email?.[0] ?? error.message}</p>}
        </>
      )}
    </OpenForm>
  );
}
```

## behavior

- use a client component when passing a render function. ordinary children work too. native form attributes, validation and styling are preserved.
- state is `idle`, `pending`, `success` or `error`. success includes `receipt.id` and `receipt.version`. errors include `message`, `fields`, http `status` (0 for local or network failures) and `retryAfter` in seconds when supplied.
- submit named text controls over https or localhost. files are unsupported. never include credentials in the endpoint or fields.
- simultaneous submits are ignored. retry manually after a timeout or lost response. unchanged fields reuse the same idempotency key until success, reset or unmount. respect `retryAfter` on 429. a reload loses the key.
