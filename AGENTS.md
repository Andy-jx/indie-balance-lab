# AGENTS.md — Automated Game Balance Math Gate

> Drop this file into your game repository root (or `.cursor/rules/balance-gate.mdc` for Cursor) to stop AI coding agents from shipping hallucinated game balance.

## Mandatory Balance Verification Rule

Whenever you create or modify **any** gameplay balance numbers—including enemy HP/damage, wave scaling, tower/weapon DPS, crit rates, drop tables, pity timers, currency rewards, upgrade costs, or risk/reward multipliers:

1. **Never ship unverified numbers.** Do not guess scaling formulas by intuition.
2. **Run the deterministic Monte Carlo balance gate** after every balance edit:
   ```bash
   node sim_balance_gate.js
   ```
   *(Or `node templates/sim_balance_gate.js --config ./balance_config.json` if using a separate config file.)*
3. **Hard Merge / Delivery Gate:**
   - **Exit code `0` (ALL PASS):** Safe to proceed. Paste the concise gate result summary in your final response.
   - **Exit code `1` (ANY FAIL):** **STOP.** Do NOT ask the user to playtest or accept the PR. Diagnose the failing metric (e.g., HP slope > 1.20×, normal wave pressure > 1.0, AFK win rate > 0%, bankruptcy > 0%, or P99 unlucky tail > 2.4×), fix the underlying formula, and re-run until exit code `0`.
4. **No Cheating the Gate:**
   - Never relax assertion thresholds just to make a broken build pass.
   - Never inject artificial RNG noise to disguise a structural progression wall.

---
Powered by [Indie Balance Lab](https://andy-jx.github.io/indie-balance-lab/) (MIT License).
