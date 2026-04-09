# Contributing to Lumina

Thanks for your interest in contributing. Here's how to get set up and what to expect.

## Development Setup

Follow the Quick Start in the README to get the full environment running.
All Rust code should compile with `anchor build` and all tests should pass
with `anchor test` before you open a PR.

## Branch Strategy

| Branch      | Purpose                                      |
|-------------|----------------------------------------------|
| `main`      | Stable — merged after each weekly milestone  |
| `develop`   | Active development — PRs target this branch  |
| `feat/*`    | Feature branches                             |
| `fix/*`     | Bug fix branches                             |
| `chore/*`   | Tooling, CI, dependency updates              |

## Commit Convention

Use [Conventional Commits](https://www.conventionalcommits.org/):

```
feat(vault): add harvest_fees instruction
fix(kyc-hook): handle expired passport edge case
chore(deps): bump anchor to 0.30.1
docs(readme): add deployment steps
test(vault): cover rebalance cooldown case
```

## Code Style

**Rust:** run `cargo fmt` and `cargo clippy` before committing.
`cargo clippy -- -D warnings` must pass with zero warnings.

**TypeScript:** run `npx eslint` before committing.

## Pull Request Checklist

- [ ] `anchor build` succeeds
- [ ] `anchor test` passes
- [ ] `cargo fmt --check` passes
- [ ] `cargo clippy -- -D warnings` passes
- [ ] New instructions have corresponding tests
- [ ] `.env.example` updated if new env vars added
- [ ] `docs/ARCHITECTURE.md` updated if architecture changed

## Security

If you discover a security vulnerability, **do not open a public issue**.
Email the team directly. Include a description of the issue and steps to
reproduce. We will respond within 48 hours.

## License

By contributing you agree that your contributions will be licensed under
the MIT License.
