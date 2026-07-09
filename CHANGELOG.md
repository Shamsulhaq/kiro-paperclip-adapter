# Changelog

All notable changes to this project are documented here. This project adheres to
[Semantic Versioning](https://semver.org/).

## [0.1.0] - 2026-07-10

### Added
- Initial release of the `kiro_local` external Paperclip adapter for the Kiro CLI
  (`kiro-cli chat`).
- Headless execution via `kiro-cli chat --no-interactive --agent <name> --trust-all-tools`.
- Model selection through a generated Kiro custom-agent config at
  `~/.kiro/agents/<name>.json` (honoring `KIRO_HOME`).
- Host `kiro-cli login` authentication, with optional `KIRO_API_KEY` headless auth.
- Per-directory session resume via `--resume`.
- Live model discovery via `kiro-cli chat --list-models --format json`.
- Environment diagnostics (`testEnvironment`): CLI detection, auth check, model availability.
- Self-contained UI transcript parser (`ui-parser.js`).

### Known limitations
- Kiro headless mode emits plain text (no JSON stream), so token usage and cost are not
  reported; budget tracking for Kiro agents is limited.
