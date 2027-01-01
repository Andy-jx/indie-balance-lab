#!/usr/bin/env node
/**
 * Indie Balance Lab — Zero-Dependency Universal Monte Carlo Balance Gate
 * ============================================================================
 * Stop letting AI hallucinate your game balance.
 *
 * Usage:
 *   node templates/sim_balance_gate.js                       # Run all 4 built-in presets
 *   node templates/sim_balance_gate.js --preset wave         # Run one preset (gacha|wave|economy|risk)
 *   node templates/sim_balance_gate.js --config ./game.json  # Validate custom JSON config
 *   node templates/sim_balance_gate.js --seed 42 --runs 5000 # Override PRNG seed & run count
 *
 * Exit Codes:
 *   0 = All automated balance gates PASS
 *   1 = One or more balance gates FAIL (blocks CI / AI agent delivery)
 *
 * License: MIT — Built by Lanjun Studio (Andy-jx)
 * Live Lab: https://andy-jx.github.io/indie-balance-lab/
 * ============================================================================
 */
'use strict';

const fs = require('fs');

/* ---------------------------------------------------------------------------
 * 1. Deterministic Alea PRNG (Johannes Baagøe, MIT — 0 external deps)
 * -------------------------------------------------------------------------*/
const FRAC = 2.3283064365386963e-10;
class AleaRNG {
  constructor(seed = 20270101) {
    let s = Number(seed);
    if (!Number.isFinite(s) || s === 0) s = 20270101;
    if (s < 0) s = -s;
    if (s < 1) s = 1 / s;
    this._s0 = (s >>> 0) * FRAC;
    s = (Math.imul(s, 69069) + 1) >>> 0;
    this._s1 = s * FRAC;
    s = (Math.imul(s, 69069) + 1) >>> 0;
    this._s2 = s * FRAC;
    this._c = 1;
  }
  next() {
    const t = 2091639 * this._s0 + this._c * FRAC;
    this._s0 = this._s1;
    this._s1 = this._s2;
    this._c = t | 0;
    this._s2 = t - this._c;
    return this._s2;
  }
  normal(mean = 0, std = 1) {
    let u, v, r;
    do {
      u = 2 * this.next() - 1;
      v = 2 * this.next() - 1;
      r = u * u + v * v;
    } while (r >= 1 || r === 0);
    return mean + std * u * Math.sqrt(-2 * Math.log(r) / r);
  }
}

function quantile(sorted, q) {
  if (!sorted.length) return 0;
  const idx = (sorted.length - 1) * q;
  const lo = Math.floor(idx), hi = Math.ceil(idx);
  return lo === hi ? sorted[lo] : sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

/* ---------------------------------------------------------------------------
 * 2. Default Balanced Baselines for All 4 Presets
 * -------------------------------------------------------------------------*/
const DEFAULTS = {
  gacha: {
    baseRate: 1.6,
    softPityStart: 50,
    softPityStep: 4.5,
    hardPity: 75,
    pullCost: 160,
    f2pPulls30m: 35
  },
  wave: {
    baseDps: 85,
    dpsGrowth: 1.19,
    critChance: 18,
    critMult: 2.0,
    baseMobHp: 160,
    hpSlope: 1.14,
    bossMult: 12.0
  },
  economy: {
    startGold: 120,
    actionCost: 80,
    baseReward: 95,
    yieldDecay: 2.5,
    reliefGold: 60,
    skillBonus: 1.55
  },
  risk: {
    stage1Win: 66,
    safeMult: 1.65,
    greedyMult: 3.1,
    bustRate: 46,
    pityRebate: 20,
    rounds: 30
  }
};

/* ---------------------------------------------------------------------------
 * 3. Monte Carlo Simulators & Hard Gate Assertions
 * -------------------------------------------------------------------------*/
const SIMULATORS = {
  gacha(p, runs, rng) {
    const base = p.baseRate / 100;
    const ramp = p.softPityStep / 100;
    const softStart = Math.min(p.softPityStart, p.hardPity);
    const hard = p.hardPity;
    const pulls = new Int32Array(runs);
    let sum = 0, hitF2p = 0, hitHard = 0;

    for (let i = 0; i < runs; i++) {
      let n = 0;
      while (n < hard) {
        n++;
        let prob = base;
        if (n >= hard) prob = 1;
        else if (n >= softStart) prob = Math.min(1, base + (n - softStart + 1) * ramp);
        if (rng.next() < prob) break;
      }
      pulls[i] = n;
      sum += n;
      if (n <= p.f2pPulls30m) hitF2p++;
      if (n >= hard) hitHard++;
    }

    const sorted = Array.from(pulls).sort((a, b) => a - b);
    const mean = sum / runs;
    const p50 = quantile(sorted, 0.50);
    const p99 = quantile(sorted, 0.99);
    const effRate = (1 / mean) * 100;
    const f2pHitRate = (hitF2p / runs) * 100;
    const hardPityRate = (hitHard / runs) * 100;
    const tailRatio = p99 / Math.max(1, p50);
    const expectedCost = mean * p.pullCost;

    return [
      { id: 'G1', name: 'Hard Pity Ceiling', target: '<= 90 pulls', measured: `${hard} pulls`, status: hard <= 90 ? 'pass' : 'fail' },
      { id: 'G2', name: 'Soft Pity Cushion Window', target: 'soft<hard & ramp>=2%', measured: `#${softStart} (+${p.softPityStep}%)`, status: (p.softPityStart < hard && p.softPityStep >= 2) ? 'pass' : 'fail' },
      { id: 'G3', name: '30-Min F2P Hook Hit Rate', target: '35% - 85%', measured: `${f2pHitRate.toFixed(1)}%`, status: (f2pHitRate >= 35 && f2pHitRate <= 85) ? 'pass' : 'fail' },
      { id: 'G4', name: 'P99 Unlucky Tail Ratio', target: '<= 2.40x', measured: `${tailRatio.toFixed(2)}x (P99=${Math.round(p99)})`, status: tailRatio <= 2.4 ? 'pass' : 'fail' },
      { id: 'G5', name: 'Effective Consolidated Rate', target: '>= 1.50%', measured: `${effRate.toFixed(2)}%`, status: effRate >= 1.5 ? 'pass' : 'fail' },
      { id: 'G6', name: 'Hard-Pity Brick Rate', target: '<= 15%', measured: `${hardPityRate.toFixed(1)}%`, status: hardPityRate <= 15 ? 'pass' : 'fail' },
      { id: 'G7', name: 'Mean Pulls vs Hard Pity', target: '<= 75% hard', measured: `${mean.toFixed(1)}/${hard}`, status: mean <= hard * 0.75 ? 'pass' : 'fail' },
      { id: 'G8', name: 'Expected Target Cost', target: '<= 12,000 gems', measured: `${Math.round(expectedCost)} gems`, status: expectedCost <= 12000 ? 'pass' : 'fail' }
    ];
  },

  wave(p, runs, rng) {
    const WAVES = 12, waveDuration = 28;
    const critExpected = 1 + (p.critChance / 100) * (p.critMult - 1);
    const waveStats = [];
    for (let w = 1; w <= WAVES; w++) {
      const isBoss = (w === 6 || w === 12);
      const isElite = (w === 9);
      const isBreather = (w === 4 || w === 8);
      const mobCount = isBoss ? 1 : (isElite ? 4 : Math.round((8 + w * 1.4) * (isBreather ? 0.8 : 1)));
      const unitHp = p.baseMobHp * Math.pow(p.hpSlope, w - 1) * (isBoss ? p.bossMult : isElite ? 3.2 : 1);
      const playerDps = p.baseDps * Math.pow(p.dpsGrowth, w - 1) * critExpected;
      const reqDps = (unitHp * mobCount) / waveDuration;
      waveStats.push({ w, isBoss, isElite, pressure: reqDps / Math.max(1, playerDps), ttk: unitHp / Math.max(1, playerDps) });
    }

    let clears = 0, oneshotDeaths = 0;
    for (let r = 0; r < runs; r++) {
      let alive = true, wallHp = 100;
      for (let i = 0; i < WAVES; i++) {
        const luck = Math.max(0.60, 1 + rng.normal(0, 0.14));
        const effP = waveStats[i].pressure / luck;
        if (effP > 0.80) {
          const leak = (effP - 0.78) * 155;
          if (leak >= 85 && i < 3) oneshotDeaths++;
          wallHp -= leak;
          if (wallHp <= 0) { alive = false; break; }
        } else {
          wallHp = Math.min(100, wallHp + 2);
        }
      }
      if (alive) clears++;
    }

    const clearRate = (clears / runs) * 100;
    const normalWaves = waveStats.filter(x => !x.isBoss && !x.isElite);
    const maxNormalP = Math.max(...normalWaves.map(x => x.pressure));
    const hardWalls = normalWaves.filter(x => x.pressure > 1.0).length;
    const boring = normalWaves.filter(x => x.pressure < 0.42).length;
    const avgMobTtk = normalWaves.reduce((a, b) => a + b.ttk, 0) / normalWaves.length;
    const bossTtk = waveStats.filter(x => x.isBoss).reduce((a, b) => a + b.ttk, 0) / 2;
    const earlyOneshot = (oneshotDeaths / runs) * 100;

    return [
      { id: 'W1', name: 'HP Growth Slope Cap', target: '1.10x - 1.20x/w', measured: `${p.hpSlope.toFixed(2)}x/w`, status: (p.hpSlope >= 1.10 && p.hpSlope <= 1.20) ? 'pass' : 'fail' },
      { id: 'W2', name: 'Zero Normal-Wave Hard Walls', target: '0 waves > 1.00', measured: `${hardWalls} (peak ${maxNormalP.toFixed(2)})`, status: hardWalls === 0 ? 'pass' : 'fail' },
      { id: 'W3', name: 'No Trivial / Boring Streak', target: '< 3 waves < 0.42', measured: `${boring} trivial`, status: boring < 3 ? 'pass' : 'fail' },
      { id: 'W4', name: 'Normal Mob TTK Window', target: '0.8s - 3.0s', measured: `${avgMobTtk.toFixed(2)}s`, status: (avgMobTtk >= 0.8 && avgMobTtk <= 3.0) ? 'pass' : 'fail' },
      { id: 'W5', name: 'Boss TTK Spectacle Window', target: '10.0s - 22.0s', measured: `${bossTtk.toFixed(1)}s`, status: (bossTtk >= 10 && bossTtk <= 22) ? 'pass' : 'fail' },
      { id: 'W6', name: 'Anti-Oneshot Early Shield', target: '0.0% early', measured: `${earlyOneshot.toFixed(1)}%`, status: earlyOneshot === 0 ? 'pass' : 'fail' },
      { id: 'W7', name: 'Optimal Player Clear Rate', target: '65% - 96%', measured: `${clearRate.toFixed(1)}%`, status: (clearRate >= 65 && clearRate <= 96) ? 'pass' : 'fail' },
      { id: 'W8', name: 'DPS vs HP Growth Parity', target: '|dSlope| <= 0.05', measured: `${(p.dpsGrowth - p.hpSlope).toFixed(2)}x`, status: Math.abs(p.dpsGrowth - p.hpSlope) <= 0.0501 ? 'pass' : 'fail' }
    ];
  },

  economy(p, runs, rng) {
    const TURNS = 15;
    const results = {};
    for (const strat of ['afk', 'random', 'optimal']) {
      let wins = 0, bankruptcies = 0, finalGoldSum = 0, scoreSum = 0;
      for (let r = 0; r < runs; r++) {
        let gold = p.startGold, power = 10, bankrupted = false, survived = true;
        for (let t = 0; t < TURNS; t++) {
          const threat = 12 * Math.pow(1.17, t);
          const decay = Math.max(0.45, 1 - (p.yieldDecay / 100) * t);
          if (strat === 'afk') {
            if (gold < p.actionCost && p.reliefGold > 0) gold += p.reliefGold * 0.4;
          } else if (strat === 'random') {
            if (gold >= p.actionCost && rng.next() < 0.65) {
              gold -= p.actionCost;
              power += 4.2 * (0.75 + rng.next() * 0.4);
            }
          } else {
            while (gold >= p.actionCost && (power < threat * 1.15 || gold > p.actionCost * 2.2)) {
              gold -= p.actionCost;
              power += 6.2 * p.skillBonus * (0.92 + rng.next() * 0.16);
            }
          }
          const eff = power * (0.88 + rng.next() * 0.24);
          const ratio = Math.min(1.2, eff / threat);
          if (ratio < 0.68 && ((strat === 'afk' && t >= 2) || ratio < 0.52)) survived = false;
          gold += p.baseReward * decay * Math.min(1.15, ratio) * (strat === 'optimal' ? 1.05 : strat === 'afk' ? 0.35 : 0.85);
          if (gold < p.actionCost) {
            if (p.reliefGold > 0) gold += p.reliefGold;
            else bankrupted = true;
          }
        }
        if (survived) wins++;
        if (bankrupted) bankruptcies++;
        finalGoldSum += gold;
        scoreSum += power + gold * 0.15;
      }
      results[strat] = {
        winRate: (wins / runs) * 100,
        bankruptRate: (bankruptcies / runs) * 100,
        avgFinalGold: finalGoldSum / runs,
        avgScore: scoreSum / runs
      };
    }

    const opt = results.optimal, rnd = results.random, afk = results.afk;
    const expRatio = opt.avgScore / Math.max(1, afk.avgScore);
    const skillGap = opt.winRate - rnd.winRate;
    const inflRatio = opt.avgFinalGold / Math.max(1, p.actionCost);

    return [
      { id: 'E1', name: 'AFK Win Rate = 0%', target: '<= 1.0%', measured: `${afk.winRate.toFixed(1)}%`, status: afk.winRate <= 1.0 ? 'pass' : 'fail' },
      { id: 'E2', name: 'Random Spam Cannot Cruise', target: '<= 25%', measured: `${rnd.winRate.toFixed(1)}%`, status: rnd.winRate <= 25 ? 'pass' : 'fail' },
      { id: 'E3', name: 'Optimal Strategy Clear Rate', target: '>= 75%', measured: `${opt.winRate.toFixed(1)}%`, status: opt.winRate >= 75 ? 'pass' : 'fail' },
      { id: 'E4', name: 'Zero Softlock / Bankruptcy', target: '0.0%', measured: `${opt.bankruptRate.toFixed(1)}% / ${rnd.bankruptRate.toFixed(1)}%`, status: (opt.bankruptRate === 0 && rnd.bankruptRate === 0) ? 'pass' : 'fail' },
      { id: 'E5', name: 'True Strategy Depth (Opt-Rnd)', target: '>= +45%', measured: `+${skillGap.toFixed(1)}%`, status: skillGap >= 45 ? 'pass' : 'fail' },
      { id: 'E6', name: 'Exploratory Score Ratio', target: '> 1.80x', measured: `${expRatio.toFixed(2)}x`, status: expRatio > 1.8 ? 'pass' : 'fail' },
      { id: 'E7', name: 'No Runaway Gold Inflation', target: '<= 4.0x cost', measured: `${inflRatio.toFixed(2)}x`, status: inflRatio <= 4.0 ? 'pass' : 'fail' },
      { id: 'E8', name: 'Safety Net Relief Active', target: '>= 50% cost', measured: `${p.reliefGold}g`, status: p.reliefGold >= p.actionCost * 0.5 ? 'pass' : 'fail' }
    ];
  },

  risk(p, runs, rng) {
    const p1 = p.stage1Win / 100;
    const p2Survive = 1 - p.bustRate / 100;
    const rebate = p.pityRebate / 100;
    const stake = 100, ROUNDS = p.rounds;
    const evSafe = (p1 * p.safeMult + (1 - p1) * rebate) - 1;
    const evGreedy = (p1 * p2Survive * p.greedyMult + (1 - p1 * p2Survive) * rebate) - 1;

    let safeRuin = 0, greedyRuin = 0, greedyBeats = 0;
    for (let r = 0; r < runs; r++) {
      let bS = 1000, bG = 1000;
      for (let t = 0; t < ROUNDS; t++) {
        if (bS >= stake) { bS -= stake; bS += (rng.next() < p1) ? stake * p.safeMult : stake * rebate; }
        if (bG >= stake) { bG -= stake; bG += (rng.next() < p1 && rng.next() < p2Survive) ? stake * p.greedyMult : stake * rebate; }
      }
      if (bS < stake) safeRuin++;
      if (bG < stake) greedyRuin++;
      if (bG > bS) greedyBeats++;
    }

    const safeRuinPct = (safeRuin / runs) * 100;
    const greedyRuinPct = (greedyRuin / runs) * 100;
    const beatPct = (greedyBeats / runs) * 100;
    const evDelta = (evGreedy - evSafe) * 100;

    return [
      { id: 'R1', name: 'Positive Safe-Line EV', target: '+5% to +35%', measured: `${(evSafe * 100).toFixed(1)}%`, status: (evSafe >= 0.05 && evSafe <= 0.35) ? 'pass' : 'fail' },
      { id: 'R2', name: 'Risk Premium Exists', target: 'dEV [+2%, +25%]', measured: `+${evDelta.toFixed(1)}%`, status: (evDelta >= 2 && evDelta <= 25) ? 'pass' : 'fail' },
      { id: 'R3', name: 'Safe Strategy Zero Ruin', target: '<= 1.0%', measured: `${safeRuinPct.toFixed(1)}%`, status: safeRuinPct <= 1.0 ? 'pass' : 'fail' },
      { id: 'R4', name: 'Greedy Ruin Controlled', target: '<= 15.0%', measured: `${greedyRuinPct.toFixed(1)}%`, status: greedyRuinPct <= 15 ? 'pass' : 'fail' },
      { id: 'R5', name: 'Meaningful Dilemma (Beat %)', target: '35% - 70%', measured: `${beatPct.toFixed(1)}%`, status: (beatPct >= 35 && beatPct <= 70) ? 'pass' : 'fail' },
      { id: 'R6', name: 'Pity Salvage Cushion', target: '>= 10%', measured: `${p.pityRebate}%`, status: p.pityRebate >= 10 ? 'pass' : 'fail' },
      { id: 'R7', name: 'Stage 1 Hook Win Rate', target: '55% - 78%', measured: `${p.stage1Win}%`, status: (p.stage1Win >= 55 && p.stage1Win <= 78) ? 'pass' : 'fail' },
      { id: 'R8', name: 'No Infinite Printing Exploit', target: 'Greedy EV <= +45%', measured: `+${(evGreedy * 100).toFixed(1)}%`, status: evGreedy <= 0.45 ? 'pass' : 'fail' }
    ];
  }
};

/* ---------------------------------------------------------------------------
 * 4. CLI Runner
 * -------------------------------------------------------------------------*/
function parseArgs(argv) {
  const opts = { preset: 'all', seed: 20270101, runs: 1000, config: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--preset' && argv[i + 1]) opts.preset = argv[++i];
    else if (argv[i] === '--seed' && argv[i + 1]) opts.seed = Number(argv[++i]);
    else if (argv[i] === '--runs' && argv[i + 1]) opts.runs = Number(argv[++i]);
    else if (argv[i] === '--config' && argv[i + 1]) opts.config = argv[++i];
  }
  return opts;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  let custom = null;
  if (opts.config) {
    custom = JSON.parse(fs.readFileSync(opts.config, 'utf8'));
    if (custom.preset) opts.preset = custom.preset;
    if (custom.seed) opts.seed = custom.seed;
    if (custom.runs) opts.runs = custom.runs;
  }

  const targets = opts.preset === 'all' ? Object.keys(SIMULATORS) : [opts.preset];
  let totalFail = 0, totalGates = 0;
  const t0 = Date.now();

  console.log('\n======================================================================');
  console.log('  Indie Balance Lab · Deterministic Monte Carlo Balance Gate');
  console.log(`  Seed: ${opts.seed} | Runs: ${opts.runs} | Presets: ${targets.join(', ')}`);
  console.log('======================================================================');

  for (const name of targets) {
    if (!SIMULATORS[name]) {
      console.error(`Unknown preset: ${name}. Use gacha|wave|economy|risk|all`);
      process.exit(1);
    }
    const params = Object.assign({}, DEFAULTS[name], custom && custom.params ? custom.params : {});
    const rng = new AleaRNG(opts.seed);
    const gates = SIMULATORS[name](params, opts.runs, rng);
    const fails = gates.filter(g => g.status === 'fail').length;
    totalFail += fails;
    totalGates += gates.length;

    console.log(`\n[Preset: ${name.toUpperCase()}] (${gates.length - fails}/${gates.length} PASS)`);
    for (const g of gates) {
      const tag = g.status === 'pass' ? '[PASS]' : '[FAIL]';
      console.log(`  ${tag} ${g.id} ${g.name.padEnd(32)} | target: ${g.target.padEnd(18)} | got: ${g.measured}`);
    }
  }

  const elapsed = Date.now() - t0;
  console.log('\n----------------------------------------------------------------------');
  console.log(`  Summary: ${totalGates - totalFail}/${totalGates} PASS in ${elapsed}ms -> EXIT ${totalFail === 0 ? 0 : 1}`);
  console.log('----------------------------------------------------------------------\n');
  process.exit(totalFail === 0 ? 0 : 1);
}

main();
