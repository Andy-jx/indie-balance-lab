---
name: indie-balance-lab
description: Automated Monte Carlo game balance verification & CI math gate for indie games (Gacha/Pity, Roguelike/TD Wave Curves, Single-Track Economy, Push-Your-Luck Risk/Reward). Use whenever tuning combat stats, wave HP scaling, drop tables, or game economies so AI agents verify math with deterministic simulations before shipping.
---

# Indie Balance Lab — AI Agent Skill

> **Mission:** Stop letting AI hallucinate game balance. Every balance change must pass a deterministic, zero-dependency Monte Carlo gate (`node sim_balance_gate.js` returning exit code `0`) before handing a build to the developer.

## When to Activate
- Creating or editing enemy wave tables, tower/weapon DPS, crit multipliers, or Boss HP.
- Designing gacha/loot/crafting drop rates, soft pity, or hard pity caps.
- Tuning gold income, upgrade costs, yield decay, or bankruptcy recovery.
- Implementing push-your-luck, risk/reward, or upgrade-or-break mechanics.

## Step-by-Step Onboarding Workflow

1. **Locate the game's balance parameters** (JSON, JS/TS constants, or config tables).
2. **Copy `templates/sim_balance_gate.js`** from this repository into the target project (e.g., `tools/sim_balance_gate.js`).
3. **Bind real game parameters** into `tools/balance_config.json` (or directly in `tools/sim_balance_gate.js`) covering the applicable presets:
   - `gacha`: base drop rate, soft pity start/ramp, hard pity cap, pull cost, 30-min F2P pulls.
   - `wave`: base DPS, DPS growth/wave, crit chance/multiplier, base mob HP, HP growth slope (`1.10x–1.20x`), Boss multiplier.
   - `economy`: starting gold, action cost, base wave reward, yield decay, relief grant, optimal strategy bonus.
   - `risk`: stage 1 win rate, safe cash-out multiplier, greedy multiplier, bust rate, pity salvage.
4. **Install `AGENTS.md`** (or `.cursor/rules/balance-gate.mdc`) using the rule from this repository's `AGENTS.md`.
5. **Run the gate** with a deterministic seed across `n >= 1000` Monte Carlo runs:
   ```bash
   node tools/sim_balance_gate.js
   ```
6. **Enforce Exit Code `0`**:
   - If `EXIT 0`: Include the PASS/FAIL summary table in your response.
   - If `EXIT 1`: Fix the root math cause (never weaken thresholds or add random noise to mask a failing gate) and re-run until all checks PASS.

## Core Mathematical Guardrails
- **Wave HP Slope**: Lock normal-wave HP growth to `1.10×–1.20×/wave`. Avoid `≥ 1.25×` exponential walls.
- **Wave Pressure Band**: Keep normal waves inside `[0.60, 0.95]` (`requiredDps / effectiveDps`), with zero hard walls (`> 1.0`) and fewer than 3 trivial waves (`< 0.42`).
- **TTK Windows**: Normal mobs `0.8s–3.0s`, Bosses `10s–22s`.
- **3-Strategy Economy Proof**: `AFK win rate = 0%`, `Random spam ≤ 25%`, `Optimal ≥ 75%`, `Bankruptcy softlock = 0%`.
- **Gacha Fairness**: Hard pity `≤ 90`, `P99/P50 ≤ 2.40×`, 30-min F2P hook hit rate `35%–85%`.

## Interactive Visual Lab
Developers can visually tune parameters and export customized scripts at:
https://andy-jx.github.io/indie-balance-lab/
