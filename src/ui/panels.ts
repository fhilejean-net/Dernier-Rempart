import type { Game } from '../game/game';
import { icon, iconFor } from './icons';
import type { BuildingType, SaveData, StatKey } from '../types';
import { BUILDINGS, BUILDING_ORDER, buildingStats, canUpgrade } from '../data/buildings';
import { BALANCE, dungeonCost, dungeonForTier, dungeonName, dungeonWaveReq, fmt, heroXpForLevel, relicSlotsForDungeon, tierCap } from '../data/balance';
import { CHAPTERS, chapterOf } from '../data/chapters';
import { EQUIP_DEFS, HEROES, SKILLS, STAT_DEFS, TALENTS, TALENT_BRANCHES, heroStatUpgradeCost } from '../data/heroes';
import { EQUIP_SLOTS, buildCostForDisplay, canUpgradeDungeon } from './helpers';
import { ACHIEVEMENTS, CROWN_UPGRADES, QUESTS, SKINS, achievementValue } from '../data/meta';
import { RARITY, RELICS, relicRankValue } from '../data/relics';
import { pick, t } from '../data/i18n';
import { BUILD_LABEL } from '../core/build-info';
import {
  achievementCount,
  availableTalentPoints,
  buildingAuras,
  crownUpgradeCost,
  dailyStatus,
  equipTierCost,
  prestigeValue,
  productionPerSecond,
} from '../game/progress';

export function esc(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);
}

function bar(value: number, max: number, color = 'gold'): string {
  const p = Math.max(0, Math.min(1, max > 0 ? value / max : 0));
  return `<div class="bar ${color}"><div style="width:${(p * 100).toFixed(1)}%"></div></div>`;
}

function coin(n: number): string {
  return `<span class="inline-coin">${icon('coin', 'ui-ico tiny')} ${fmt(n)}</span>`;
}

function crown(n: number): string {
  return `<span class="inline-crown">${icon('crown', 'ui-ico tiny')} ${fmt(n)}</span>`;
}

function spriteCanvas(type: BuildingType, tier: number, cls = 'b-sprite'): string {
  return `<canvas class="${cls}" data-building="${type}" data-tier="${tier}" width="96" height="96" aria-hidden="true"></canvas>`;
}

function heroCanvas(hero: string, skin = '', cls = 'h-sprite'): string {
  return `<canvas class="${cls}" data-hero="${hero}" data-skin="${skin}" width="80" height="94" aria-hidden="true"></canvas>`;
}

export function basePanel(g: Game, detail: BuildingType | null): string {
  const save = g.save;
  const dname = pick(dungeonName(save.dungeon));
  const check = canUpgradeDungeon(save);
  const prod = productionPerSecond(save) * 60;
  const slotsAvailable = g.slots.filter((s) => s.unlock <= save.dungeon);
  const used = g.slots.filter((s) => s.building).length;
  const auras = buildingAuras(save);
  const cost = dungeonCost(save.dungeon);
  let dungeonBtn = '';
  if (save.dungeon >= 10) {
    dungeonBtn = `<button class="btn ghost" disabled>${t('common.max')}</button>`;
  } else {
    const reason = check.ok
      ? ''
      : check.reason === 'wave'
        ? `${t('base.requiresWave', { n: check.waveReq })}`
        : `${coin(check.cost)}`;
    dungeonBtn = `<button class="btn gold big" data-action="dungeon-upgrade" ${check.ok ? '' : 'disabled'}>
      ${t('base.upgrade')}<span class="btn-sub">${check.ok ? coin(cost) : reason}</span>
    </button>`;
  }
  let detailHtml = '';
  if (detail) {
    detailHtml = buildingDetail(g, detail);
  }
  const built = g.slots
    .filter((s) => s.building)
    .map((s) => {
      const b = s.building as NonNullable<typeof s.building>;
      const def = BUILDINGS[b.type];
      const next = canUpgrade(b.type, b.tier, save.dungeon);
      return `<button class="built-row" data-action="building" data-arg="${b.type}">
        ${spriteCanvas(b.type, b.tier, 'mini-sprite')}
        <span class="built-name">${esc(pick({ fr: def.names.fr[Math.min(def.names.fr.length - 1, b.tier - 1)], en: def.names.en[Math.min(def.names.en.length - 1, b.tier - 1)] }))}</span>
        <span class="built-tier">${t('base.tier', { n: b.tier })}</span>
        ${b.hp <= 0 ? '<span class="badge bad">!</span>' : next ? `<span class="built-cost">${coin(Math.round((def.baseCost * Math.pow(1.5, b.tier)) * Math.pow(1.7, save.dungeon - 1)))}</span>` : `<span class="badge">${t('common.max')}</span>`}
      </button>`;
    })
    .join('');
  const codex = BUILDING_ORDER.map((type) => {
    const def = BUILDINGS[type];
    const unlocked = save.dungeon >= def.unlock;
    return `<button class="codex-card ${unlocked ? '' : 'locked'} ${detail === type ? 'active' : ''}" data-action="building" data-arg="${type}">
      ${spriteCanvas(type, Math.min(5, Math.max(1, tierCap(save.dungeon, def.maxTier))), 'codex-sprite')}
      <span class="codex-name">${esc(pick({ fr: def.names.fr[0], en: def.names.en[0] }))}</span>
      <span class="codex-sub">${unlocked ? t('base.tier', { n: tierCap(save.dungeon, def.maxTier) }) : t('base.unlockAt', { n: def.unlock })}</span>
    </button>`;
  }).join('');

  return `<div class="panel">
    <section class="card dungeon-card">
      <div class="dungeon-head">
        <div>
          <h3>${esc(t('base.dungeon', { name: dname }))}</h3>
          <p class="muted">${esc(t('base.level', { n: save.dungeon }))} · ${esc(t('base.upgradeDesc'))}</p>
        </div>
        <div class="dungeon-level">${save.dungeon}<span>/10</span></div>
      </div>
      <div class="summary-grid">
        <div><span>${t('base.production')}</span><strong>${t('base.perMin', { n: fmt(prod) })}</strong></div>
        <div><span>${t('base.slots')}</span><strong>${t('base.slotsUsed', { a: used, b: slotsAvailable.length })}</strong></div>
        <div><span>${t('base.dmg')}</span><strong>+${Math.round(auras.damage * 100)} %</strong></div>
        <div><span>${t('base.aura')}</span><strong>+${Math.round(auras.coin * 100)} % ◉</strong></div>
      </div>
      ${dungeonBtn}
      <div class="relic-note">${esc(t('base.dungeonBonus', { n: Math.round((save.dungeon - 1) * 14) }))}</div>
    </section>
    ${built ? `<section class="card"><h3>${t('base.built')}</h3><div class="built-list">${built}</div></section>` : ''}
    ${detailHtml}
    <section class="card">
      <h3>${t('base.codex')}</h3>
      <div class="codex-grid">${codex}</div>
    </section>
  </div>`;
}

function buildingDetail(g: Game, type: BuildingType): string {
  const def = BUILDINGS[type];
  const save = g.save;
  const unlocked = save.dungeon >= def.unlock;
  const cap = tierCap(save.dungeon, def.maxTier);
  const tiers = Array.from({ length: def.maxTier }, (_, i) => i + 1)
    .map((tier) => {
      const st = buildingStats(type, tier, 0);
      const locked = tier > cap;
      return `<div class="tier-preview ${locked ? 'locked' : ''}">
        ${spriteCanvas(type, tier, 'tier-sprite')}
        <div class="tier-name">${esc(pick({ fr: def.names.fr[tier - 1], en: def.names.en[tier - 1] }))}</div>
        <div class="tier-stats">
          ${st.damage > 0 ? `<span>${icon('swords', 'ui-ico tiny')} ${fmt(st.damage)}</span>` : ''}
          ${st.hp > 0 ? `<span>${icon('heart', 'ui-ico tiny')} ${fmt(st.hp)}</span>` : ''}
          ${st.production > 0 ? `<span>${icon('coin', 'ui-ico tiny')} ${fmt(st.production)}/min</span>` : ''}
          ${st.aura > 0 ? `<span>${icon('spark', 'ui-ico tiny')} +${Math.round(st.aura * 100)} %</span>` : ''}
          ${st.heal > 0 ? `<span>${icon('heal', 'ui-ico tiny')} ${(st.heal * 100).toFixed(1)} %/s</span>` : ''}
          ${st.soldiers > 0 ? `<span>${icon('swords', 'ui-ico tiny')} ${st.soldiers}</span>` : ''}
        </div>
        ${tier > cap ? `<span class="lock-hint">${esc(t('build.needDungeon', { n: dungeonForTier(tier) }))}</span>` : ''}
      </div>`;
    })
    .join('');
  const branches = def.branches
    ? `<div class="branch-preview"><h4>${t('base.branches')}</h4>${def.branches
        .map(
          (b) => `<div class="branch-chip"><span>${iconFor(b.icon)}</span><div><strong>${esc(pick(b.name))}</strong><small>${esc(pick(b.desc))}</small></div></div>`,
        )
        .join('')}</div>`
    : '';
  return `<section class="card detail-card">
    <div class="detail-head">
      <div>${spriteCanvas(type, Math.max(1, cap), 'detail-sprite')}</div>
      <div>
        <h3>${esc(pick({ fr: def.names.fr[0], en: def.names.en[0] }))}</h3>
        <p class="muted">${esc(pick(def.desc))}</p>
        <div class="detail-meta">${coin(buildCostForDisplay(type, save.dungeon))} · ${esc(t('base.tier', { n: cap }))}${unlocked ? '' : ` · ${esc(t('base.unlockAt', { n: def.unlock }))}`}</div>
      </div>
    </div>
    <div class="tier-row">${tiers}</div>
    ${branches}
  </section>`;
}

export function heroPanel(g: Game): string {
  const save = g.save;
  const hero = HEROES[save.hero.id];
  const stats = save.hero.stats;
  const points = availableTalentPoints(save);
  const skillRows = SKILLS.filter((s) => s.hero === save.hero.id)
    .map(
      (s) => `<div class="skill-row ${save.hero.level >= s.unlockLevel ? '' : 'locked'}">
        <span class="skill-icon">${iconFor(s.icon)}</span>
        <div><strong>${esc(pick(s.name))}</strong><small>${esc(pick(s.desc))}</small></div>
        <span class="skill-meta">${save.hero.level >= s.unlockLevel ? `${s.cooldown}s` : t('hero.skillUnlock', { n: s.unlockLevel })}</span>
      </div>`,
    )
    .join('');
  const heroCards = (Object.values(HEROES) as typeof HEROES[keyof typeof HEROES][])
    .map((h) => {
      const unlocked = save.hero.unlocked.includes(h.id);
      const active = save.hero.id === h.id;
      return `<div class="hero-card ${active ? 'active' : ''} ${unlocked ? '' : 'locked'}">
        <div class="hero-portrait-wrap">${heroCanvas(h.id, active ? save.prestige.activeSkin ?? '' : '')}</div>
        <div class="hero-card-info">
          <strong>${esc(pick(h.name))}</strong>
          <small>${esc(pick(h.title))}</small>
          <p>${esc(pick(h.desc))}</p>
        </div>
        ${active ? `<span class="badge good">${t('hero.active')}</span>` : unlocked ? `<button class="btn small" data-action="hero-switch" data-arg="${h.id}">${t('hero.select')}</button>` : `<span class="badge">${esc(t('hero.locked', { n: h.unlockWave }))}</span>`}
      </div>`;
    })
    .join('');

  const statRows = STAT_DEFS.map((s) => {
    const lvl = stats[s.key as StatKey] ?? 0;
    const cost = heroStatUpgradeCost(s.key, lvl);
    const can = lvl < BALANCE.maxStatLevel;
    return `<div class="stat-row">
      <span class="stat-icon">${iconFor(s.icon)}</span>
      <div class="stat-main">
        <div class="stat-label"><strong>${esc(pick(s.name))}</strong><span>${lvl} / ${BALANCE.maxStatLevel}</span></div>
        ${bar(lvl, BALANCE.maxStatLevel)}
        <small>${esc(pick(s.desc))}</small>
      </div>
      <button class="btn upgrade ${can && save.coins >= cost ? 'gold' : ''}" data-action="stat-buy" data-arg="${s.key}" ${can ? '' : 'disabled'}>
        <span>${can ? t('hero.buy') : t('common.max')}</span>${can ? `<span class="btn-sub">${coin(cost)}</span>` : ''}
      </button>
    </div>`;
  }).join('');

  const equipRows = EQUIP_DEFS.map((e) => {
    const tier = save.hero.equipment[e.slot] ?? 0;
    const cost = equipTierCost(e.slot, tier);
    const max = tier >= BALANCE.maxEquipTier;
    const name = tier > 0 ? pick({ fr: e.tiers.fr[tier - 1], en: e.tiers.en[tier - 1] }) : e.slot === 'mount' ? t('common.free') : '—';
    return `<div class="equip-row">
      <span class="equip-icon">${iconFor(e.icon)}</span>
      <div class="equip-main">
        <div class="stat-label"><strong>${esc(pick(e.name))}</strong><span>${esc(name)}</span></div>
        ${bar(tier, BALANCE.maxEquipTier)}
        <small>${esc(pick(e.bonus))}</small>
      </div>
      <button class="btn upgrade ${!max && save.coins >= cost ? 'gold' : ''}" data-action="equip-buy" data-arg="${e.slot}" ${max ? 'disabled' : ''}>
        <span>${max ? t('common.max') : t('hero.buy')}</span>${max ? '' : `<span class="btn-sub">${coin(cost)}</span>`}
      </button>
    </div>`;
  }).join('');

  const talentCols = TALENT_BRANCHES.map((branch) => {
    const nodes = TALENTS.filter((n) => n.branch === branch.id)
      .map((n) => {
        const rank = save.hero.talents[n.id] ?? 0;
        const can = points > 0 && rank < n.maxRank;
        return `<button class="talent-node ${rank > 0 ? 'ranked' : ''}" data-action="talent" data-arg="${n.id}" ${can ? '' : 'disabled'}>
          <span class="talent-icon">${iconFor(n.icon)}</span>
          <span class="talent-info"><strong>${esc(pick(n.name))}</strong><small>${esc(pick(n.desc))}</small></span>
          <span class="talent-rank">${rank}/${n.maxRank}</span>
        </button>`;
      })
      .join('');
    return `<div class="talent-col"><h4>${iconFor(branch.icon)} ${esc(pick(branch.name))}</h4>${nodes}</div>`;
  }).join('');

  return `<div class="panel">
    <section class="card hero-header">
      <div class="hero-big">${heroCanvas(save.hero.id, save.prestige.activeSkin ?? '', 'hero-big-sprite')}</div>
      <div class="hero-head-info">
        <h3>${esc(pick(hero.name))} <small>${esc(pick(hero.title))}</small></h3>
        <div class="xp-row"><span>${t('hero.level', { n: save.hero.level })}</span><span>${t('hero.xp', { a: fmt(save.hero.xp), b: fmt(heroXpForLevel(save.hero.level)) })}</span></div>
        ${bar(save.hero.xp, heroXpForLevel(save.hero.level), 'xp')}
        <p class="muted">${t('hero.points', { n: points })}</p>
      </div>
    </section>
    <div class="hero-cards">${heroCards}</div>
    <section class="card"><h3>${t('hero.stats')}</h3><div class="stat-list">${statRows}</div></section>
    <section class="card"><h3>${t('hero.equipment')}</h3><div class="stat-list">${equipRows}</div></section>
    <section class="card">
      <div class="section-head"><h3>${t('hero.talents')}</h3><button class="btn ghost small" data-action="respec">${t('hero.respec')}</button></div>
      <div class="talent-cols">${talentCols}</div>
    </section>
    <section class="card"><h3>${t('hero.skills')}</h3><div class="skill-list">${skillRows}</div></section>
  </div>`;
}

export function relicsPanel(g: Game): string {
  const save = g.save;
  const slots = relicSlotsForDungeon(save.dungeon);
  const equipped = save.hero.relics.slice(0, slots);
  const equippedHtml = Array.from({ length: slots })
    .map((_, i) => {
      const id = equipped[i];
      const relic = id ? RELICS.find((r) => r.id === id) : null;
      if (!relic) return `<button class="relic-slot empty" data-action="relic-unequip" data-arg="${i}"><span>+</span><small>${t('relics.slotEmpty')}</small></button>`;
      const rank = save.relics[relic.id] ?? 1;
      return `<button class="relic-slot filled" style="--rarity:${RARITY[relic.rarity].color}" data-action="relic-unequip" data-arg="${i}">
        <span class="relic-icon">${iconFor(relic.icon)}</span>
        <strong>${esc(pick(relic.name))}</strong>
        <small>${t('relics.rank', { n: rank })}</small>
      </button>`;
    })
    .join('');
  const owned = RELICS.filter((r) => (save.relics[r.id] ?? 0) > 0);
  const list = RELICS.map((r) => {
    const rank = save.relics[r.id] ?? 0;
    const isEquipped = save.hero.relics.includes(r.id);
    const value = relicRankValue(r, Math.max(1, rank));
    const color = RARITY[r.rarity].color;
    if (rank <= 0) {
      return `<div class="relic-card unknown" style="--rarity:${color}">
        <span class="relic-icon">?</span>
        <strong>???</strong>
        <small>${esc(pick(RARITY[r.rarity].label))}</small>
      </div>`;
    }
    return `<button class="relic-card" style="--rarity:${color}" data-action="${isEquipped ? 'relic-unequip-id' : 'relic-equip'}" data-arg="${r.id}">
      <span class="relic-icon">${iconFor(r.icon)}</span>
      <strong>${esc(pick(r.name))}</strong>
      <small>${esc(pick(r.desc))}</small>
      <span class="relic-rank">${t('relics.rank', { n: rank })}</span>
      ${isEquipped ? `<span class="badge good">${t('relics.unequip')}</span>` : ''}
    </button>`;
  }).join('');

  return `<div class="panel">
    <section class="card">
      <h3>${t('relics.equipped')}</h3>
      <div class="relic-slots">${equippedHtml}</div>
      <p class="muted">${esc(t('relics.slots', { a: equipped.filter(Boolean).length, b: slots, c: save.dungeon }))}</p>
      <p class="muted">${esc(t('relics.help'))}</p>
    </section>
    <section class="card">
      <h3>${t('relics.collection', { a: owned.length })}</h3>
      ${owned.length === 0 ? `<p class="empty-note">${esc(t('relics.empty'))}</p>` : ''}
      <div class="relic-grid">${list}</div>
    </section>
  </div>`;
}

export function campaignPanel(g: Game): string {
  const save = g.save;
  const chapters = CHAPTERS.map((ch) => {
    const waves = Array.from({ length: 10 }, (_, i) => (ch.index - 1) * 10 + i + 1)
      .map((wave) => {
        const locked = wave > save.maxWave;
        const boss = wave % 10 === 0;
        const current = wave === g.wave;
        return `<button class="wave-chip ${boss ? 'boss' : ''} ${locked ? 'locked' : ''} ${current ? 'current' : ''}" data-action="wave" data-arg="${wave}" ${locked ? 'disabled' : ''}>
          <span>${wave}</span>${boss ? '<small>' + icon('skull', 'ui-ico tiny') + '</small>' : locked ? '<small>' + icon('lock', 'ui-ico tiny') + '</small>' : ''}
        </button>`;
      })
      .join('');
    const unlocked = ch.index <= Math.ceil(save.maxWave / 10);
    return `<section class="card chapter-card ${unlocked ? '' : 'locked'}">
      <div class="chapter-head">
        <div><h3>${t('camp.chapter', { n: ch.index })} · ${esc(pick(ch.name))}</h3><p class="muted">${esc(pick(ch.subtitle))}</p></div>
        <span class="boss-badge" title="${esc(pick(CHAPTERS[ch.index - 1].name))}">${icon('skull')}</span>
      </div>
      <div class="wave-grid">${waves}</div>
      <small class="chapter-note">${esc(t('camp.bossDesc'))}</small>
    </section>`;
  }).join('');
  return `<div class="panel">
    <section class="card campaign-summary">
      <div><span>${t('camp.best', { n: save.stats.bestWave })}</span><strong>${t('camp.score', { n: save.stats.bestWave })}</strong></div>
      <div class="campaign-actions">
        <button class="btn gold" data-action="wave" data-arg="${Math.min(save.maxWave, g.wave)}">${t('camp.play')}</button>
        <button class="btn ghost" data-action="tab" data-arg="crowns">${icon('crown')} ${t('crown.title')}</button>
      </div>
    </section>
    ${chapters}
    <section class="card"><h3>${t('camp.endless')}</h3><p class="muted">${esc(t('camp.endlessDesc'))}</p></section>
  </div>`;
}

export function questsPanel(g: Game, today: string): string {
  const save = g.save;
  const items = save.quests.items
    .map((item) => {
      const def = QUESTS.find((q) => q.id === item.id);
      if (!def) return '';
      const done = item.progress >= item.goal;
      const text = pick(def.desc).replace('{n}', String(item.goal));
      return `<div class="quest-row ${item.claimed ? 'claimed' : ''}">
        <div class="quest-info"><strong>${esc(pick(def.name))}</strong><small>${esc(text)}</small>${bar(item.progress, item.goal)}</div>
        <div class="quest-reward">${coin(def.coins)}${def.crowns ? `<br>${crown(def.crowns)}` : ''}</div>
        <button class="btn small ${done && !item.claimed ? 'gold' : ''}" data-action="quest-claim" data-arg="${item.id}" ${done && !item.claimed ? '' : 'disabled'}>
          ${item.claimed ? t('quests.claimed') : t('quests.claim')}
        </button>
      </div>`;
    })
    .join('');
  const daily = dailyStatus(save, today);
  return `<div class="panel">
    <section class="card">
      <h3>${t('quests.login')}</h3>
      <p class="muted">${t('quests.streak', { n: Math.max(save.daily.streak, 1) })} · ${t('quests.day', { n: daily.streak })}</p>
      <button class="btn gold" data-action="daily-claim" ${daily.available ? '' : 'disabled'}>
        ${daily.available ? `${t('quests.claim')} · ${coin(daily.reward)}` : t('quests.claimed')}
      </button>
    </section>
    <section class="card"><h3>${t('quests.daily')}</h3>${items}<p class="muted">${esc(t('quests.resetInfo'))}</p></section>
    <section class="card">
      <h3>${t('ach.title')}</h3>
      <p class="muted">${t('quests.summary', { a: achievementCount(save), b: ACHIEVEMENTS.length })}</p>
      <button class="btn ghost" data-action="tab" data-arg="achievements">${t('tabs.achievements')}</button>
    </section>
  </div>`;
}

export function achievementsPanel(g: Game): string {
  const save = g.save;
  const cards = ACHIEVEMENTS.map((a) => {
    const done = !!save.achievements[a.id];
    const value = achievementValue(save, a.stat);
    const progress = Math.min(1, value / a.goal);
    return `<div class="ach-card ${done ? 'done' : ''}">
      <span class="ach-icon">${iconFor(a.icon)}</span>
      <div class="ach-info">
        <strong>${esc(pick(a.name))}</strong>
        <small>${esc(pick(a.desc))}</small>
        ${bar(value, a.goal, done ? 'good' : 'gold')}
        <span class="ach-meta">${done ? icon('check', 'ui-ico tiny') : t('ach.progress', { a: fmt(value), b: fmt(a.goal) })} · ${t('ach.reward', { n: fmt(a.reward) })}</span>
      </div>
    </div>`;
  }).join('');
  return `<div class="panel">
    <section class="card"><h3>${t('ach.title')} · ${t('ach.unlocked', { a: achievementCount(save), b: ACHIEVEMENTS.length })}</h3>
      <div class="ach-grid">${cards}</div>
    </section>
  </div>`;
}

export function crownPanel(g: Game): string {
  const save = g.save;
  const crowns = prestigeValue(save);
  const can = save.stats.bestWave >= BALANCE.prestigeMinWave;
  const upgrades = CROWN_UPGRADES.map((up) => {
    const lvl = save.prestige.bonuses[up.id] ?? 0;
    const max = lvl >= up.max;
    const cost = crownUpgradeCost(up.id, lvl);
    return `<div class="crown-upgrade">
      <span class="crown-icon">${iconFor(up.icon)}</span>
      <div class="crown-info"><strong>${esc(pick(up.name))}</strong><small>${esc(pick(up.desc))}</small>
      <div class="rank-pips">${Array.from({ length: up.max }, (_, i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('')}</div></div>
      <button class="btn upgrade ${!max && save.crowns >= cost ? 'gold' : ''}" data-action="crown-buy" data-arg="${up.id}" ${max ? 'disabled' : ''}>
        <span>${max ? t('common.max') : t('hero.buy')}</span>${max ? '' : `<span class="btn-sub">${crown(cost)}</span>`}
      </button>
    </div>`;
  }).join('');
  const skins = SKINS.map((skin) => {
    const owned = save.prestige.skins.includes(skin.id);
    const active = save.prestige.activeSkin === skin.id;
    return `<div class="skin-card ${active ? 'active' : ''}">
      ${heroCanvas('knight', skin.id, 'skin-sprite')}
      <strong>${esc(pick(skin.name))}</strong>
      <small>${esc(pick(skin.desc))}</small>
      ${active ? `<span class="badge good">${t('crown.wearing')}</span>` : owned ? `<button class="btn small" data-action="skin-wear" data-arg="${skin.id}">${t('crown.equipSkin')}</button>` : `<button class="btn small ${save.crowns >= skin.cost ? 'gold' : ''}" data-action="skin-buy" data-arg="${skin.id}" ${save.crowns >= skin.cost ? '' : 'disabled'}>${crown(skin.cost)}</button>`}
    </div>`;
  }).join('');
  return `<div class="panel">
    <section class="card crown-hero">
      <div class="crown-big">${icon('crown')}</div>
      <div>
        <h3>${t('crown.title')} · ${t('crown.count', { n: save.prestige.count })}</h3>
        <p class="muted">${esc(t('crown.desc'))}</p>
        <p class="muted">${esc(t('crown.keepHero'))}</p>
        <div class="crown-actions">
          <span class="inline-crown">${icon('crown', 'ui-ico tiny')} ${fmt(save.crowns)}</span>
          <button class="btn gold" data-action="prestige" ${can ? '' : 'disabled'}>
            ${t('crown.do')} · ${t('crown.available', { n: crowns })}
          </button>
        </div>
        ${can ? '' : `<p class="warn">${esc(t('crown.requires', { n: save.stats.bestWave }))}</p>`}
      </div>
    </section>
    <section class="card"><h3>${t('crown.shop')}</h3><div class="crown-list">${upgrades}</div></section>
    <section class="card"><h3>${t('crown.skins')}</h3><div class="skin-grid">${skins}</div></section>
  </div>`;
}

export function optionsPanel(g: Game, save: SaveData, today: string): string {
  void today;
  const s = save.settings;
  const stat = save.stats;
  const heroUnlock = Object.values(HEROES)
    .filter((h) => h.unlockWave > 0)
    .map((h) => `${esc(pick(h.name))}: ${save.hero.unlocked.includes(h.id) ? icon('check', 'ui-ico tiny') : `vague ${h.unlockWave}`}`)
    .join(' · ');
  return `<div class="panel">
    <section class="card">
      <h3>${t('common.options')}</h3>
      <label class="toggle-row"><span><strong>${t('opt.sound')}</strong><small>${esc(t('opt.soundDesc'))}</small></span><input type="checkbox" data-action="toggle-sound" ${s.sound ? 'checked' : ''}></label>
      <label class="toggle-row"><span><strong>${t('opt.fx')}</strong><small>${esc(t('opt.fxDesc'))}</small></span><input type="checkbox" data-action="toggle-fx" ${s.reducedFx ? 'checked' : ''}></label>
      <label class="toggle-row"><span><strong>${t('opt.vibration')}</strong><small>${esc(t('opt.vibrationDesc'))}</small></span><input type="checkbox" data-action="toggle-vibration" ${s.vibration ? 'checked' : ''}></label>
      <label class="toggle-row"><span><strong>${t('opt.confirmBuy')}</strong><small>${esc(t('opt.confirmBuyDesc'))}</small></span><input type="checkbox" data-action="toggle-confirm" ${s.confirmBuy ? 'checked' : ''}></label>
      <div class="seg-row"><span>${t('opt.lang')}</span>
        <div class="seg"><button class="${s.lang === 'fr' ? 'on' : ''}" data-action="lang" data-arg="fr">Français</button><button class="${s.lang === 'en' ? 'on' : ''}" data-action="lang" data-arg="en">English</button></div>
      </div>
      <div class="seg-row"><span>${t('opt.quality')}</span>
        <div class="seg">
          <button class="${s.quality === 'auto' ? 'on' : ''}" data-action="quality" data-arg="auto">${t('opt.qualityAuto')}</button>
          <button class="${s.quality === 'high' ? 'on' : ''}" data-action="quality" data-arg="high">${t('opt.qualityHigh')}</button>
          <button class="${s.quality === 'medium' ? 'on' : ''}" data-action="quality" data-arg="medium">${t('opt.qualityMedium')}</button>
          <button class="${s.quality === 'low' ? 'on' : ''}" data-action="quality" data-arg="low">${t('opt.qualityLow')}</button>
        </div>
      </div>
      <div class="seg-row"><span>${t('opt.musicStyle')}</span>
        <div class="seg">
          <button class="${s.musicStyle === 'menestrel' ? 'on' : ''}" data-action="music-style" data-arg="menestrel">${t('opt.musicMenestrel')}</button>
          <button class="${s.musicStyle === 'tambours' ? 'on' : ''}" data-action="music-style" data-arg="tambours">${t('opt.musicTambours')}</button>
          <button class="${s.musicStyle === 'solennel' ? 'on' : ''}" data-action="music-style" data-arg="solennel">${t('opt.musicSolennel')}</button>
        </div>
      </div>
      <p class="muted">${esc(t('opt.musicDesc'))}</p>
      <button class="btn ghost" data-action="fullscreen">${icon('expand')} ${t('opt.fullscreen')}</button>
      <p class="muted">${esc(t('opt.about'))}</p>
      <p class="muted">${esc(t('opt.privacy'))}</p>
    </section>
    ${g.debug ? `<section class="card debug">
      <h3>Debug · ?debug=1</h3>
      <div class="save-actions">
        <button class="btn small" data-action="debug-coins">+1 M pièces</button>
        <button class="btn small" data-action="debug-crowns">+100 couronnes</button>
        <button class="btn small" data-action="debug-skip">Sauter la vague</button>
        <button class="btn small" data-action="debug-heal">Soigner le héros</button>
      </div>
      <p class="muted">FPS et compteurs en haut de l'écran. La galerie de tous les skins se trouve dans l'onglet Base : chaque fiche de bâtiment affiche les 5 paliers.</p>
    </section>` : ''}
    <section class="card">
      <h3>${t('opt.statsTitle')}</h3>
      <div class="summary-grid">
        <div><span>${t('opt.kills')}</span><strong>${fmt(stat.kills)}</strong></div>
        <div><span>${t('opt.waves')}</span><strong>${fmt(stat.waves)}</strong></div>
        <div><span>${t('opt.bosses')}</span><strong>${fmt(stat.bosses)}</strong></div>
        <div><span>${t('opt.playtime')}</span><strong>${Math.floor(stat.playtime / 3600)} h ${Math.floor((stat.playtime % 3600) / 60)} min</strong></div>
      </div>
      <p class="muted">${heroUnlock}</p>
    </section>
    <section class="card">
      <h3>${t('opt.save')} · ${t('opt.storage')}</h3>
      <div class="save-actions">
        <button class="btn small" data-action="export">${t('opt.export')}</button>
        <button class="btn small" data-action="import">${t('opt.import')}</button>
        <button class="btn small danger" data-action="reset">${t('opt.reset')}</button>
      </div>
      <textarea id="save-code" class="save-code" rows="4" placeholder="${esc(t('opt.importHint'))}" spellcheck="false"></textarea>
      <div class="save-actions"><button class="btn small" data-action="copy">${t('opt.copy')}</button></div>
      <p class="muted">${t('opt.version', { n: BUILD_LABEL })}</p>
      <div class="credits">
        <h4>${t('opt.credits')}</h4>
        <p>Dernier Rempart — conception, code, graphismes procéduraux et audio synthétisé par Buffy (IA) pour fhilejean-net. Aucun asset externe.</p>
        <p>${t('opt.about')}</p>
      </div>
    </section>
  </div>`;
}

export function dailyToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function chapterIconFor(wave: number): string {
  return CHAPTERS[chapterOf(wave) - 1].name.fr;
}

export function shopStats(type: BuildingType): string {
  return Object.entries(buildingStats(type, 1, 0))
    .filter(([, v]) => v > 0)
    .map(([k, v]) => `${k}:${Math.round(v)}`)
    .join(' ');
}

export function tierNames(type: BuildingType): { fr: string[]; en: string[] } {
  return BUILDINGS[type].names;
}

export function relicSlotCount(dungeon: number): number {
  return relicSlotsForDungeon(dungeon);
}

export function questDef(id: string) {
  return QUESTS.find((q) => q.id === id);
}

export function heroEquipmentTiers(hero: string): number {
  void hero;
  return 3;
}

export function equipmentSlotList() {
  return EQUIP_SLOTS;
}

void dungeonWaveReq;
