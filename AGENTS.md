# AGENTS.md

Guidance for coding agents working in this repository.

- **Printability first.** Every part prints in its ideal orientation without supports — see
  [Design considerations](docs/development.md#design-considerations).
- **Drive everything through Make.** `make` lists the targets. Add a `## name: description` target
  rather than running a long ad-hoc command.
- **Coverage ships with the change.** Never change geometry or behaviour without a test that pins
  it in the same change, and never leave `make test` red. A new option defaults to today's
  behaviour. See [Tests](docs/development.md#tests) for which layer takes what.
- **Regenerate goldens only for an intended change** (`make test-update`), and say what moved.
- **A new model ships with its preview** (`make render MODEL=<name>`), referenced from the docs.
- **Reuse the project's vocabulary.** One name per thing, the name the project already uses — see
  [Conventions](docs/development.md#conventions). The project is *Rigframe* in prose.
- **Name the parameter, don't restate its value** in comments and docs.
- **Terse, plain prose**, British spelling.
- **Scratch files go in `./tmp/`** (git-ignored).
- **Do not stage or commit**: that is the user's to do.
