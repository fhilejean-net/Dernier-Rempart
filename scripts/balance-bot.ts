/**
 * G7 — balance of the long game.
 *
 * Runs the real `Game` class headlessly under three deterministic profiles
 * (see `scripts/balance-profiles.ts`), writes `docs/BALANCE.md` and enforces
 * the release targets.
 *
 *   npx vite-node scripts/balance-bot.ts                 # 3 h x 3 profils
 *   npx vite-node scripts/balance-bot.ts --hours=12      # mesure longue
 *   npx vite-node scripts/balance-bot.ts --check         # sort 1 si une cible casse
 *   npx vite-node scripts/balance-bot.ts --json          # données brutes
 *
 * The CI wiring belongs to the parent agent: `npm run balance:check` should
 * map to `vite-node scripts/balance-bot.ts --check`.
 */
import { writeFileSync } from 'node:fs';
import { formatMinutes, PROFILES, runProfile, type ProfileResult } from './balance-profiles';
import { BALANCE, dungeonCost, dungeonWaveReq } from '../src/data/balance';
import { ENEMIES } from '../src/data/enemies';
import { generateWave } from '../src/game/waves';

interface Target {
  name: string;
  value: string;
  ok: boolean;
  detail: string;
}

function pct(part: number, total: number): string {
  return total > 0 ? `${((part / total) * 100).toFixed(1)} %` : '0 %';
}

function runTargets(results: ProfileResult[], pacing: ProfileResult | null): Target[] {
  const active = results.find((r) => r.profile === 'actif')!;
  const exploit = results.find((r) => r.profile === 'exploit')!;
  const targets: Target[] = [];

  // — Dungeon pacing. Tolerances are deliberately wide: this is a tycoon, not
  // a stopwatch. The target itself (2 at 5 min, 5 at 45 min, 10 at 8–10 h) is
  // the design contract; the harness fails outside the documented bands.
  const d2 = active.dungeonTimes[2];
  targets.push({
    name: 'Donjon 2 vers 5 min (2–8 min)',
    value: formatMinutes(d2),
    ok: d2 !== null && d2 >= 120 && d2 <= 480,
    detail: 'profil actif, mesure réelle',
  });
  const d5 = active.dungeonTimes[5];
  targets.push({
    name: 'Donjon 5 vers 45 min (20–70 min)',
    value: formatMinutes(d5),
    ok: d5 !== null && d5 >= 20 * 60 && d5 <= 70 * 60,
    detail: 'profil actif, mesure réelle',
  });
  const long = pacing ?? active;
  const d10 = long.dungeonTimes[10];
  targets.push({
    name: 'Donjon 10 vers 8–10 h (6–15 h)',
    value: d10 === null ? `non atteint en ${(long.simulatedSeconds / 3600).toFixed(1)} h` : formatMinutes(d10),
    ok: d10 !== null && d10 >= 6 * 3600 && d10 <= 15 * 3600,
    detail: pacing ? 'profil actif, fenêtre longue dédiée' : 'profil actif, fenêtre courte (mesure non concluante)',
  });

  // — Pit exploit: money earned by looping the pit must stay a minority of a
  // normal player's income. Attribution is documented in docs/BALANCE.md:
  // coins credited while the pit round is running (or while standing in the
  // arena during prep) count as pit income.
  const exploitShare = active.coinsEarned > 0 ? exploit.pitCoins / active.coinsEarned : 1;
  targets.push({
    name: 'fosse en boucle ≤ 35 % de l’argent actif',
    value: pct(exploit.pitCoins, active.coinsEarned),
    ok: active.coinsEarned > 0 && exploitShare <= 0.35,
    detail: `${exploit.pitCoins} pièces de fosse / ${active.coinsEarned} pièces actives`,
  });

  // — Training cap. The game caps permanent points; the harness checks the
  // cap was never exceeded and that it actually bounds the gains.
  targets.push({
    name: 'entraînement plafonné',
    value: `${active.training.points} / ${active.training.maxCap}`,
    ok: active.training.capHeld && active.training.points <= active.training.maxCap,
    detail: 'points permanents ≤ plafond à chaque pas',
  });

  // — No unwinnable wave for the normal profile. Three defeats in a row is
  // the design's signal for a help bonus; the game has no such mechanism today,
  // so the harness reports the exact gap instead of hiding it.
  const wall = pacing ?? active;
  targets.push({
    name: 'aucune vague infranchissable (actif long)',
    value: `${wall.defeats} défaite(s), série max ${wall.maxDefeatStreak} (vague ${wall.defeatStreakWave}), ${wall.wavesCleared} vagues`,
    ok: wall.maxDefeatStreak < 3,
    detail: wall.safetyNet.mechanismPresent
      ? 'filet de sécurité détecté'
      : 'aucun filet de sécurité dans le jeu (defeatStreak/helpBonus absents)',
  });

  return targets;
}

function powerTable(results: ProfileResult[]): string {
  const active = results.find((r) => r.profile === 'actif')!;
  if (!active.power.length) return 'Aucun relevé (fenêtre trop courte).';
  const rows = active.power.map(
    (p) =>
      `| ${p.minutes} min | ${p.dungeon} | ${p.heroLevel} | ${p.damage} | ${p.rate} | ${p.maxHp} | ${p.power} | ${p.score} |`,
  );
  return [
    '| temps | Donjon | héros | dégâts | cadence | PV | dégâts × cadence × PV | score |',
    '| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...rows,
  ].join('\n');
}

function dungeonTable(results: ProfileResult[], pacing: ProfileResult | null): string {
  const rows = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((level) => {
    const cells = results.map((r) => formatMinutes(r.dungeonTimes[level]));
    const long = pacing ? ` ${formatMinutes(pacing.dungeonTimes[level])} |` : '';
    return `| ${level} | ${cells.join(' | ')} |${long}`;
  });
  const head = pacing
    ? '| Donjon | actif 3 h | passif 3 h | exploit 3 h | actif long |'
    : '| Donjon | actif | passif | exploit |';
  const rule = pacing ? '| ---: | ---: | ---: | ---: | ---: |' : '| ---: | ---: | ---: | ---: |';
  return [head, rule, ...rows].join('\n');
}

function waveTable(results: ProfileResult[], pacing: ProfileResult | null): string {
  const active = pacing ?? results.find((r) => r.profile === 'actif');
  if (!active) return '';
  const rows: string[] = ['| vague | départs | défaites | taux |', '| ---: | ---: | ---: | ---: |'];
  const waves = new Set([...Object.keys(active.startsByWave), ...Object.keys(active.defeatByWave)].map(Number));
  for (const wave of [...waves].sort((a, b) => a - b)) {
    const starts = active.startsByWave[wave] ?? 0;
    const losses = active.defeatByWave[wave] ?? 0;
    rows.push(`| ${wave} | ${starts} | ${losses} | ${starts > 0 ? `${Math.round((losses / starts) * 100)} %` : '—'} |`);
  }
  if (rows.length === 2) rows.push('| — | — | 0 | 0 % |');
  return rows.join('\n');
}

function buildReport(results: ProfileResult[], targets: Target[], hours: number, pacing: ProfileResult | null): string {
  const active = results.find((r) => r.profile === 'actif')!;
  const exploit = results.find((r) => r.profile === 'exploit')!;
  const passif = results.find((r) => r.profile === 'passif') ?? active;
  const lines: string[] = [];
  lines.push('# Équilibrage long terme');
  lines.push('');
  lines.push('Mesure automatique du **vrai `Game`** (sans rendu), pas d’un modèle.');
  lines.push('');
  lines.push(`- Commande : \`npx vite-node scripts/balance-bot.ts --hours=${hours}\``);
  lines.push(`- Graines : actif \`${active.seed}\`, passif \`${passif.seed}\`, exploit \`${exploit.seed}\``);
  lines.push(`- Fenêtre : ${hours} h simulées par profil, pas de ${(0.05).toFixed(2)} s (20 Hz, comme la boucle de jeu)${pacing ? ` ; fenêtre longue dédiée de ${(pacing.simulatedSeconds / 3600).toFixed(1)} h pour les paliers` : ''}`);
  lines.push(`- Temps machine : actif ${(active.runtimeMs / 1000).toFixed(1)} s · passif ${(passif.runtimeMs / 1000).toFixed(1)} s · exploit ${(exploit.runtimeMs / 1000).toFixed(1)} s`);
  lines.push('');
  lines.push('## Résultats par profil');
  lines.push('');
  lines.push('| profil | vagues | Donjon | héros | pièces gagnées | fosse | entraînement | autres | défaites |');
  lines.push('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
  for (const r of results) {
    lines.push(
      `| ${r.profile} | ${r.wavesCleared} | ${r.dungeon} | ${r.heroLevel} | ${r.coinsEarned} | ${pct(r.pitCoins, r.coinsEarned)} | ${pct(r.trainingCoins, r.coinsEarned)} | ${pct(r.otherCoins, r.coinsEarned)} | ${r.defeats} |`,
    );
  }
  lines.push('');
  lines.push('La colonne « fosse » est la part des pièces créditées pendant une manche de fosse (ou en station debout dans l’arène en préparation) ; « entraînement » celle créditée pendant une séance. L’entraînement ne donne pas de pièces directement : son apport est en points permanents, pas en or.');
  lines.push('');
  lines.push('## Paliers du Donjon');
  lines.push('');
  lines.push(dungeonTable(results, pacing));
  lines.push('');
  if (pacing) {
    lines.push(`Mesure longue dédiée : profil actif simulé ${(pacing.simulatedSeconds / 3600).toFixed(1)} h, Donjon 10 à ${formatMinutes(pacing.dungeonTimes[10])} (${pacing.wavesCleared} vagues, ${pacing.defeats} défaites, série max ${pacing.maxDefeatStreak} à la vague ${pacing.defeatStreakWave}).`);
    lines.push('');
  }
  lines.push(`Coûts réels : ${Array.from({ length: 9 }, (_, i) => `${i + 2}: ${dungeonCost(i + 1)}`).join(' · ')} pièces.`);
  lines.push('');
  lines.push('## Courbe de puissance (profil actif)');
  lines.push('');
  lines.push(powerTable(results));
  lines.push('');
  lines.push('## Défaites par vague (profil actif)');
  lines.push('');
  lines.push(waveTable(results, pacing));
  lines.push('');
  lines.push('## Cibles');
  lines.push('');
  for (const target of targets) {
    lines.push(`- ${target.ok ? '**OK**' : '**ÉCHEC**'} — ${target.name} : ${target.value} (${target.detail})`);
  }
  lines.push('');
  lines.push('### Tolérances');
  lines.push('');
  lines.push('Donjon 2 : 5 min ± 3 min. Donjon 5 : 45 min ± 25 min. Donjon 10 : 9 h ± 3 h. Ces bandes absorbent la variance des choix du bot sans masquer une dérive de courbe.');
  lines.push('');
  lines.push('## Conclusions');
  lines.push('');
  const d2 = active.dungeonTimes[2];
  const d5 = active.dungeonTimes[5];
  const d10 = (pacing ?? active).dungeonTimes[10];
  lines.push(`1. **Rythme du Donjon.** 2 à ${formatMinutes(d2)}, 5 à ${formatMinutes(d5)}, 10 à ${formatMinutes(d10)}. ${d10 === null ? 'Le niveau 10 n’est pas atteint dans la fenêtre : la cible 8–10 h n’est pas démontrée, et le harnais le dit.' : ''}`);
  lines.push(`2. **Fosse.** Elle pèse ${pct(exploit.pitCoins, exploit.coinsEarned)} des revenus du profil exploit et ${pct(active.pitCoins, active.coinsEarned)} de ceux du profil actif. ${exploit.pitCoins <= active.coinsEarned * 0.35 ? 'Le plafond de 35 % tient.' : 'Le plafond de 35 % est dépassé.'}`);
  lines.push(`3. **Entraînement.** ${active.training.points} points pour un plafond de ${active.training.maxCap}, ${active.training.minutes} min de séance cumulées (${active.training.pointsPerHour} points/h). ${active.training.capHeld ? 'Le plafond n’a jamais été franchi.' : 'Le plafond a été franchi : régression.'}`);
  lines.push(`4. **Difficulté.** ${active.defeats} défaite(s) sur ${active.waveStarts} vagues lancées pour le profil actif ; série maximale ${active.maxDefeatStreak}, à la vague ${active.defeatStreakWave}. ${active.maxDefeatStreak >= 3 ? 'Trois défaites de suite devraient déclencher une aide : le jeu ne le fait pas.' : ''}`);
  if (pacing) {
    lines.push('');
    lines.push(`Fenêtre longue : ${pacing.wavesCleared} vagues en ${(pacing.simulatedSeconds / 3600).toFixed(1)} h, ${pacing.defeats} défaites, série maximale ${pacing.maxDefeatStreak} à la vague ${pacing.defeatStreakWave}.`);
  }
  if ((pacing ?? active).maxDefeatStreak >= 3 && (pacing ?? active).defeatStreakWave > 0) {
    const plan = generateWave((pacing ?? active).defeatStreakWave);
    const flyers = plan.groups
      .filter((group) => ENEMIES[group.enemyId]?.flying)
      .reduce((sum, group) => sum + group.count, 0);
    lines.push('');
    lines.push(`> **Mur mesuré, vague ${(pacing ?? active).defeatStreakWave}** : ${plan.total} ennemis, dont ${flyers} volants, ${plan.groups.length} groupes, chapitre ${plan.chapter}. Le héros et la base maxés n’en sortent pas, et aucune aide n’est proposée après trois défaites.`);
  }
  lines.push(`5. **Filet de sécurité.** ${active.safetyNet.mechanismPresent ? 'Présent dans le jeu.' : 'Absent du jeu : aucun `defeatStreak` ni bonus d’aide après trois défaites. Correctif recommandé ci-dessous.'}`);
  if (active.pooledPitLeak > 0 || exploit.pooledPitLeak > 0) {
    lines.push(`6. **Défaut trouvé par le harnais.** ${active.pooledPitLeak + exploit.pooledPitLeak} ennemi(s) de vague ont hérité du drapeau \`pit\` d’un combattant de fosse recyclé : ils restent aimantés dans une arène fermée et rendent la vague infinissable. Correctif exact : dans \`Game.spawnEnemy\`, ajouter \`pit: false\` à l’\`Object.assign\`. Le harnais neutralise ce drapeau pour continuer à mesurer et compte chaque occurrence.`);
  }
  lines.push('');
  if (!active.safetyNet.mechanismPresent) {
    lines.push('### Correctif recommandé (filet de sécurité)');
    lines.push('');
    lines.push('Dans `src/game/game.ts`, ajouter `defeatStreak = 0;` et, dans `defeat()`, incrémenter la série ; dans `enterPrep()`, si `defeatStreak >= 3`, accorder un bonus temporaire discret (par exemple +25 % de dégâts pendant la manche, ou 30 % des pièces perdues rendues) et remettre la série à zéro après une victoire. Le harnais ne peut pas l’ajouter lui-même : `game.ts` appartient à un autre lot.');
  }
  lines.push('');
  lines.push('## Porte CI');
  lines.push('');
  lines.push('```bash');
  lines.push('npx vite-node scripts/balance-bot.ts --hours=3 --check --long-hours=12');
  lines.push('```');
  lines.push('');
  lines.push('`--check` sort en code 1 si une cible échoue. Pour la brancher comme script npm (fichier `package.json`, lot d’un autre agent) : `"balance:check": "vite-node scripts/balance-bot.ts --hours=3 --check"`. Le job CI doit l’appeler tel quel ; le temps machine mesuré est d’environ 60 s.');
  lines.push('');
  lines.push(`## Limites`);
  lines.push('');
  lines.push(`- Le bot ne simule ni la visée manuelle ni les esquives parfaites : il surestime un peu la difficulté des vagues tardives et sous-estime la puissance d’un joueur habile.`);
  lines.push(`- La comparaison des profils porte sur ${hours} h ; les paliers lointains sont mesurés sur ${pacing ? (pacing.simulatedSeconds / 3600).toFixed(0) : hours} h. Un palier non atteint est rapporté comme non mesuré, jamais extrapolé.`);
  lines.push(`- Le coût en temps machine dépend de la machine ; la simulation reste déterministe à graine et version de code égales.`);
  lines.push('');
  return lines.join('\n');
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const hoursArg = args.find((a) => a.startsWith('--hours='));
  const hours = hoursArg ? Math.max(0.1, Number(hoursArg.split('=')[1])) : 3;
  const longArg = args.find((a) => a.startsWith('--long-hours='));
  const longHours = longArg ? Math.max(1, Number(longArg.split('=')[1])) : 12;
  const requested = args.find((a) => a.startsWith('--profiles='));
  const profiles = requested
    ? (requested.split('=')[1].split(',').filter((p) => PROFILES.includes(p as never)) as typeof PROFILES)
    : PROFILES;

  const results: ProfileResult[] = [];
  for (const profile of profiles) {
    process.stderr.write(`[balance] ${profile} · ${hours} h simulées…\n`);
    const result = await runProfile(profile, hours);
    results.push(result);
    process.stderr.write(
      `[balance] ${profile} · ${result.wavesCleared} vagues, Donjon ${result.dungeon}, ${result.coinsEarned} pièces, ${(result.runtimeMs / 1000).toFixed(1)} s machine\n`,
    );
  }

  // Dungeon 10 is gated by wave 44: a 3-hour window cannot measure it. A
  // dedicated long active run does, with the same seed and policy.
  let pacing: ProfileResult | null = null;
  if (profiles.length === 3 && !args.includes('--json')) {
    process.stderr.write(`[balance] actif · fenêtre longue ${longHours} h (paliers)…\n`);
    pacing = await runProfile('actif', longHours);
    process.stderr.write(
      `[balance] actif long · Donjon ${pacing.dungeon}, ${pacing.wavesCleared} vagues, ${(pacing.runtimeMs / 1000).toFixed(1)} s machine\n`,
    );
  }

  if (args.includes('--json')) {
    console.log(JSON.stringify({ results, pacing }, null, 2));
    return;
  }

  // A partial run cannot evaluate targets that need all three profiles.
  const complete = results.length === 3;
  const targets = complete ? runTargets(results, pacing) : [];
  for (const r of results) {
    console.log(`\n=== ${r.profile.toUpperCase()} · ${(r.simulatedSeconds / 3600).toFixed(2)} h · graine ${r.seed} ===`);
    console.log(`vagues ${r.wavesCleared}/50 · Donjon ${r.dungeon} · héros ${r.heroLevel} · pièces ${r.coinsEarned}`);
    console.log(`fosse ${r.pit.rounds} manches (${r.pit.minutes} min, record ${r.pit.bestStreak}) · entraînement ${r.training.points}/${r.training.maxCap} pts (${r.training.minutes} min)`);
    console.log(`défaites ${r.defeats} · série max ${r.maxDefeatStreak}`);
    console.log(
      `Donjon : ${[1, 2, 3, 5, 10].map((level) => `${level}=${formatMinutes(r.dungeonTimes[level])}`).join(' · ')}`,
    );
    console.log(`temps machine ${(r.runtimeMs / 1000).toFixed(1)} s · fuites de drapeau pit corrigées ${r.pooledPitLeak}`);
  }

  if (complete) {
    console.log('\nCibles');
    let failed = 0;
    for (const target of targets) {
      console.log(`  ${target.ok ? 'PASS' : 'FAIL'}  ${target.name.padEnd(48)} ${target.value} · ${target.detail}`);
      if (!target.ok) failed += 1;
    }
    writeFileSync('docs/BALANCE.md', buildReport(results, targets, hours, pacing));
    console.log(`\ndocs/BALANCE.md écrit · ${failed === 0 ? 'toutes les cibles passent' : `${failed} cible(s) en échec`}`);
    if (args.includes('--check')) process.exitCode = failed === 0 ? 0 : 1;
  }
  void BALANCE;
  void dungeonWaveReq;
}

await main();
