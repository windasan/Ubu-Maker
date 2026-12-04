# Ubu Team development baseline

This snapshot derives from the official live Sites version 90 for ubu.team.
Sites source commit: `a41f0a42b94f30a7e2c4cf5da2b18779ed309164`.

This GitHub repository is for review and development. It does not publish the
website. Keep production publishing separate and under the site owner's control.

Use a branch for each change, open a pull request for review, and use local or
separate staging data for tests. See README.md for the framework and checks.
Local builds use the D1 and R2 binding names without a production project ID.
Do not connect local tests to production data, email, or Apps Script endpoints.

The baseline does not include a production database, runtime secrets, the
historical Sites Git commits, the production HR import allowlist, or bundled
demo account verifiers. Use synthetic fixtures for local testing. Demo accounts
need independent setup in the target environment before they can be used.
