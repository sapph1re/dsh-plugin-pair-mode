# dsh-plugin-pair-mode

Peer **Driver ↔ Navigator** dual-model supervision for **DeepSeek Harness** (`dsh`).

Let two equal open models oversee each other on any autonomous task (coding, web browsing, APIs, research, or ops): the **Driver** executes tools while the **Navigator** watches silently via zero-token loop/error/cadence triggers, delivers visible Goal-safe steering directly into Chat, and can **Swap** live into the Driver seat at any time.

- **Zero dependencies & zero build step** — pure ESM JavaScript, installs directly from GitHub.
- **Self-contained & cross-platform** — runs 100% in-process inside DeepSeek Harness on **macOS, Windows, and Linux** (no external Sidecar required). Persists state per session in `$DSH_HOME/dsh-pair-mode/`.
- **Zero telemetry** — calls only your configured LLM provider (Venice, OpenRouter, DeepSeek, OpenAI-compatible, or local Ollama) using your existing DeepSeek Harness credentials.

## Features

- **Minimalist Header Pill (`⇄ driver ↔ nav`) & Popover**:
  - 1-click Pair Mode ON/OFF toggle (also available on fresh empty sessions).
  - Live **Driver** and **Navigator** model pickers with atomic **Swap** (verifies the live session model switch before committing the swap).
  - Manual **Ask Navigator** button, read-only **Charter Checklist** (`✓` / `○`), and **Recent Verdicts** with local machine timezone timestamps, `Show more (+10)` pagination, and **click-to-jump** directly to the steering message in Chat.
- **Transparent Goal-Safe Steering**:
  - Navigator verdicts (`steer`, `interrupt_and_redirect`, `swap_roles`) are delivered directly into Chat via `mode: 'steer'` (styled cleanly as Navigator cards) — reaches the Driver immediately even inside an active **Goal** round without pausing or disarming the Goal.
- **Hardened for Reasoning & Open Models**:
  - Generous `4096`→`8192` token budget with automatic retry on reasoning-only empty content, `response_format` 400 fallback, `<think>` stripping, and truncated-JSON recovery.
- **3 Native Agent Tools**: `dsh_pair_charter`, `dsh_pair_pre_action_gate`, `dsh_pair_pre_exit_gate`.

## Install

```bash
# DeepSeek Harness Desktop:
dsh plugin --profile desktop add github:sapph1re/dsh-plugin-pair-mode

# Or DeepSeek Harness Web:
dsh plugin --profile web add github:sapph1re/dsh-plugin-pair-mode
```

Restart DeepSeek Harness after installing. Configure any OpenAI-compatible provider (Venice, OpenRouter, DeepSeek, OpenAI, or Ollama) in **Settings → Models** (or set `NAVIGATOR_BASE_URL` / `NAVIGATOR_API_KEY` / `NAVIGATOR_MODEL`).

## Uninstall

```bash
dsh plugin --profile desktop remove dsh-plugin-pair-mode
```

## License

MIT
