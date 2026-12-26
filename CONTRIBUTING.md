# Contributing

Kyrion is maintained by one student. Bug reports are welcome as issues. Before writing code, open an issue to agree on the change. Report vulnerabilities through [SECURITY.md](SECURITY.md) instead.

## Set up

Follow the [development guide](docs/pengembangan.md) for the web app and [services/ai/README.md](services/ai/README.md) for the assistant.

## Before a pull request

In `apps/web`:

```bash
npm run format
npm run lint
npx tsc --noEmit
npm test
```

In `services/ai`:

```bash
python -m ruff format .
python -m ruff check .
python -m pytest
```

CI repeats these checks and adds integration, browser, and database role tests. A pull request is merged only when all of them pass.

## Conventions

- **Language:** documents, comments, and domain names in the code are in Indonesian. The root `README.md`, this file, and `SECURITY.md` are in English.
- **Commits:** start with a type, such as `feat`, `fix`, `refactor`, `docs`, `test`, or `build`, and an optional scope: `fix(web): ...`.
- **Scope:** one topic per pull request. Bug fixes and new rules come with a test.
- **Data:** never commit secrets, real user data, or campus documents. Tests use synthetic data.
