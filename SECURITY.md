# Security policy

Report vulnerabilities privately using the repository's GitHub private vulnerability reporting feature when enabled. Keep credentials, databases, personal data and tracking links out of public issues. Until a private reporting channel is configured, do not publish sensitive details in the issue tracker.

## Assumptions

- A trusted café administrator controls the host and private data directory.
- Public deployments use HTTPS and the production proxy/secure-cookie configuration.
- Staff, invitation and pickup access are separate capabilities; order numbers are not credentials.
- Payment and fiscal functions are outside this release; no card data is processed.
- Administrators can read database/backup contents. Keep backups private and on separate storage.

Passwords use Argon2id. Sessions and invitations use hashed secrets. Tracking capabilities are derived from an installation secret and indexed by hash. Browser access uses same-site HttpOnly cookies, explicit request protection, origin checks, role checks and rate limits. Request logs exclude cookies, bodies and tracking secrets.

Keep the application and dependencies current. Release candidates are for evaluation; this initial repository has no independent security audit or production-use claim.
