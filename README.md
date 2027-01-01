# Indie Balance Lab

> **Stop letting AI hallucinate your game balance.**
> Free, open-source, zero-dependency browser Monte Carlo simulator & automated CI balance gate generator for indie games.

[![Live Demo](https://img.shields.io/badge/Live_Demo-GitHub_Pages-10B981?style=for-the-badge)](https://andy-jx.github.io/indie-balance-lab/)
[![License: MIT](https://img.shields.io/badge/License-MIT-38BDF8?style=for-the-badge)](./LICENSE)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-0-818CF8?style=for-the-badge)](#)

![Indie Balance Lab Preview](./docs/preview.png)

## Why Indie Balance Lab?

AI coding agents (Cursor, Claude Code, Antigravity, Codex) are great at shipping gameplay prototypes—and **terrible at game math**. Left unchecked, they routinely ship:
- Exponential wave HP walls (`1.35×/wave`) that softlock players by Wave 6
- Broken double-track economies where AFK players win or gold inflates to infinity
- Gacha / crafting drop tables with brutal P99 unlucky tails
- Push-your-luck mechanics where "greedy" is mathematically a sucker's bet

**Indie Balance Lab** is a lightweight, free, open-source browser alternative to Machinations.io built for solo devs and AI-assisted workflows. Tune your curves visually in `< 20ms` across 1,000–10,000 deterministic Monte Carlo runs, then export a **zero-dependency Node.js CI gate** (`sim_balance_gate.js`) and `AGENTS.md` rule so your AI agent **cannot ship broken numbers**.

- **Live Online Lab (Zero Install)**: https://andy-jx.github.io/indie-balance-lab/
- **100% Client-Side & Offline-Ready**: Single static `index.html`, zero external CDNs, zero telemetry, `$0` API cost.
- **Deterministic Alea PRNG**: Editable seed for 100% reproducible simulations across browser and Node.js CI.
- **Bilingual UI**: English default with 1-click `EN / 中文` toggle.

---

## Let Your AI Agent Install This in 1 Sentence

Paste this single sentence into **Cursor**, **Claude Code**, **Antigravity**, or **Codex**:

> **"Read `https://github.com/Andy-jx/indie-balance-lab` (especially `SKILL.md` and `templates/sim_balance_gate.js`), set up a deterministic Monte Carlo balance gate for my game's combat/economy/drop config, wire `AGENTS.md` so you must pass `node sim_balance_gate.js` with exit code 0 after every balance edit, and run it now."**

Your agent will automatically read [`SKILL.md`](./SKILL.md), drop in [`templates/sim_balance_gate.js`](./templates/sim_balance_gate.js), bind your game's real numbers, and enforce automated `PASS / FAIL` math checks on every edit.

---

## 4 Built-in Industry Presets

1. **Gacha / Craft Pity Lab** — Base drop rate, soft pity start & ramp, hard pity cap, pull cost, and 30-minute F2P free pulls. Outputs PMF histogram, CDF curve, `P10 / P50 / P90 / P99` unlucky tail detection, and effective consolidated rate.
2. **Roguelike / TD Wave Curve** — Player DPS growth, crit chance/multiplier, monster HP exponential slope, and Boss multipliers. Plots **Player Effective DPS vs Wave Required DPS** and per-wave pressure against the `[0.60, 0.95]` golden band, auto-flagging hard walls and boring trivial waves.
3. **Single-Track Economy & Bankruptcy Gate** — Action cost, wave income, late-game yield decay, relief safety net, and **3-strategy Monte Carlo comparison (`AFK` vs `Random` vs `Optimal`)** to prove real strategic depth and `0%` softlock bankruptcy.
4. **Push-Your-Luck Risk/Reward** — Stage 1 win rate, safe cash-out multiplier, greedy double-down multiplier, bust rate, and pity salvage. Compares **Conservative vs Greedy** 1,000-run ROI trajectories and ruin rates.

Each preset includes a **1-click "AI Hallucination" toggle** so you can immediately watch the Automated Balance Gate catch broken numbers and flip to `EXIT 1`.

---

## AI Agent CI Gate Exporters

Directly from the browser lab, export:
- **`sim_balance_gate.js`** — Standalone Node.js (`>= 16`) zero-dependency Monte Carlo gate script containing your exact parameters and hard assertions (`process.exit(0)` on all PASS, `process.exit(1)` on any FAIL).
- **`AGENTS.md` / Cursor Rule** — Drop-in instruction snippet forcing coding agents to run `node sim_balance_gate.js` before delivering balance changes.
- **JSON Config & Markdown Audit Report** — Snapshot your parameters, percentiles, and gate scorecard for PRs or design docs.

---

## Quick Local CLI Usage

```bash
# Run the built-in universal template (all 4 presets verified in < 30ms)
node templates/sim_balance_gate.js

# Run a specific preset
node templates/sim_balance_gate.js --preset wave

# Validate your own JSON config
node templates/sim_balance_gate.js --config ./my_balance.json
```

---

## Repository Structure

```text
indie-balance-lab/
├── index.html                    # Standalone single-file Monte Carlo Balance Lab (EN / 中文)
├── templates/
│   └── sim_balance_gate.js       # Zero-dependency Node.js CLI gate template
├── SKILL.md                      # AI Agent skill for automatic project onboarding
├── AGENTS.md                     # Drop-in coding agent rule (Cursor / Claude Code / Codex / Antigravity)
├── docs/
│   └── preview.png               # Desktop screenshot
└── LICENSE                       # MIT License
```

---

Built by **Lanjun Studio (Andy-jx)** · [lanjunstudio.com](https://www.lanjunstudio.com) · [GitHub](https://github.com/Andy-jx) · [X (@WugeAI)](https://x.com/WugeAI)
