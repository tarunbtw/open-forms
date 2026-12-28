# security and privacy for operators

## reporting a problem

for a problem with a specific installation, use its private operator contact on `/security`. for a code vulnerability, use the repository’s private vulnerability reporting option if enabled. otherwise, ask the maintainer for a private channel without posting the details. never post credentials, reset links, submission contents or personal information in an issue.

## what the defaults do

- public endpoints accept unauthenticated posts. knowing an endpoint does not grant access to its inbox. a valid schema does not establish who sent a reply.
- the dashboard checks the session and form owner. registration is open. duplicate signup and wrong-method errors can reveal that an address is registered.
- the api stores accepted values as readable json, with timestamps and schema versions. optional retry keys and request fingerprints persist with the entry. do not put personal data or secrets into retry keys.
- session records can contain ip addresses and browser details. the app uses cookies for authentication and local storage for the theme. the browser loads fonts locally.
- verification links expire after one hour. password reset links expire after 15 minutes. deletion requires a fresh check with the original sign-in method.
- the [local compose setup](docs/setup.md#run-locally-with-docker-compose) uses loopback http and mailpit. do not publish it through a tunnel or expose the mail viewer, smtp, database or node ports.

## before public deployment

1. **define access.** decide who can register. for a private dashboard, restrict the dashboard and management routes at the proxy. preserve the necessary public form routes and test authentication callbacks. never rely on hiding a sign-up button.
2. **secure the network.** use the [https deployment settings](docs/setup.md#https-deployments). terminate tls at a trusted proxy. replace client-supplied forwarding headers and set `X-Real-IP` from the trusted connection. keep the api on loopback. use verified tls for remote database connections.
3. **protect secrets.** use separate production credentials for the database, better auth, mail and google. keep them in a secret store or access-restricted server env file. never copy them into the frontend, logs, issue reports or images. rotate compromised credentials and revoke affected sessions.
4. **set up mail.** use brevo or resend over https, or authenticated smtp with tls. configure a verified sender and `REQUIRE_EMAIL_VERIFICATION=true`. test delivery, expired links and recovery before inviting users. keep google enabled for accounts created with it.
5. **restrict storage.** grant only required database access. separate migration privileges when possible. enable storage and backup encryption, limit access to exports and test a restore. treat exported values as untrusted input.
6. **monitor abuse.** instances must share postgres and the same auth secret for shared rate limits. rotating this secret resets rate buckets. add edge protection to limit database traffic. monitor request volume, errors, storage and outbound mail. avoid logging bodies, cookies, callback query strings, search terms or reset links.
7. **maintain the installation.** review dependency and image updates. back up before migrations. test upgrades on a copy. verify account isolation, downloads and deletion after deployment.

## personal data

- identify who decides why data is collected and who processes it. document providers, contracts, transfers, locations and applicable legal grounds. hosting a copy does not establish compliance or transfer a provider’s certifications.
- publish a monitored contact and a deployment-specific notice. tell respondents what is required, why, who receives it, how long it is kept and how to exercise applicable rights. review the [public notice settings](docs/setup.md#public-notices). adapt the default text with qualified advice where needed.
- avoid collecting credentials, payment card details, health records or other sensitive information. use sample data until the deployment has appropriate safeguards.
- set a deletion schedule for replies, logs, mail, downloaded exports and backups. the app has no automatic submission expiry or single-reply deletion control. document and test an operator process for individual access, correction and deletion requests. verify the requester before releasing data.
- pausing, rotating and archiving preserve existing replies. deleting a form or account affects the live database. independent copies can persist. ensure a restore does not silently reintroduce deleted data.
- prepare an incident plan. contain the issue, preserve necessary evidence with restricted access, assess affected records and notify the appropriate parties as required. document the response and verify the fix.

## references

- [european commission guidance on data protection obligations](https://commission.europa.eu/law/law-topic/data-protection/information-business-and-organisations/obligations_en)
- [owasp logging guidance](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html)
