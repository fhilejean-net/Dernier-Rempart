import type { BuildingType, CardId, LevelCard, SaveData, SlotRuntime } from '../types';
import { icon, iconFor } from './icons';
import type { Game, GameHost, WaveResult } from '../game/game';
import type { Renderer } from '../render/renderer';
import { BALANCE, dungeonCost, dungeonForTier, dungeonHp, fmt, tierCap } from '../data/balance';
import { BUILDINGS, buildingStats, unlockedBuildings } from '../data/buildings';
import { CHAPTERS, chapterOf } from '../data/chapters';
import { ENEMIES } from '../data/enemies';
import { HEROES, SKILLS } from '../data/heroes';
import { pick, setLang, t } from '../data/i18n';
import { CARD_KIND_LABEL } from '../data/level-cards';
import { RELICS } from '../data/relics';
import { RAMPART_MAX, rampartDescription, rampartHpMult, rampartName } from '../data/rampart';
import { audio } from '../core/audio';
import { exportCode, importCode, persistSave, resetSaveData } from '../core/save';
import {
  buyCrownUpgrade,
  buyEquip,
  buySkin,
  buyStat,
  claimDaily,
  costForUpgrade,
  claimQuest,
  doPrestige,
  equipRelic,
  prestigeValue,
  respecTalents,
  setSkin,
  spendTalent,
  switchHero,
  unlockedSkills,
  upgradeDungeon,
} from '../game/progress';
import { buildingSprite, heroSprite } from '../render/sprites';
import { setTrainingDomain, type TrainingDomain } from '../game/field-zones';
import { achievementsPanel, basePanel, campaignPanel, crownPanel, esc, heroPanel, optionsPanel, questsPanel, relicsPanel, dailyToday } from './panels';

type Kind = 'none' | 'kingdom' | 'reward' | 'defeat' | 'pause' | 'offline' | 'build' | 'branch' | 'info' | 'training';

export class UI implements GameHost {
  game: Game | null = null;
  renderer: Renderer | null = null;
  save: SaveData;
  private root: HTMLElement;
  private modalRoot: HTMLElement;
  private coinsEl!: HTMLElement;
  private crownsEl!: HTMLElement;
  private chapterEl!: HTMLElement;
  private waveEl!: HTMLElement;
  private envChipEl!: HTMLElement;
  private envSeasonEl!: HTMLElement;
  private envPartEl!: HTMLElement;
  private envClockEl!: HTMLElement;
  private lastEnvKey = '';
  private objectiveEl!: HTMLElement;
  private baseStatusEl!: HTMLElement;
  private zoneHud!: HTMLElement;
  private zoneTitle!: HTMLElement;
  private zoneBar!: HTMLElement;
  private zoneValue!: HTMLElement;
  private objectiveLabel!: HTMLElement;
  private objectiveBar!: HTMLElement;
  private objectiveValue!: HTMLElement;
  private hpFill!: HTMLElement;
  private hpText!: HTMLElement;
  private donjonFill!: HTMLElement;
  private donjonText!: HTMLElement;
  private xpFill!: HTMLElement;
  private levelEl!: HTMLElement;
  private skillsEl!: HTMLElement;
  private launchBtn!: HTMLButtonElement;
  private launchTitle!: HTMLElement;
  private launchSub!: HTMLElement;
  private autoBtn!: HTMLButtonElement;
  private tutorialEl!: HTMLElement;
  private toastEl!: HTMLElement;
  private buildTip!: HTMLButtonElement;
  private portrait!: HTMLElement;
  private comboEl!: HTMLElement;
  private infoSlot: SlotRuntime | null = null;

  activeTab = 'base';
  modalKind: Kind = 'none';
  reward: WaveResult | null = null;
  defeatTip = '';
  offline: { seconds: number; coins: number } | null = null;
  detailBuilding: BuildingType | null = null;
  buildSlot: SlotRuntime | null = null;
  branchSlot: SlotRuntime | null = null;
  private toastTimer = 0;
  private autoTimer = 0;
  private hudTimer = 0;
  private skillSignature = 'init';
  private tutorialText = '';
  private lastPortraitKey = '';
  private lastHp = -1;
  private lastCoins = -1;
  private lastBaseKey = '';
  private lastCrowns = -1;
  private lastWave = -1;
  private lastObjective = '';
  private lastDonjonKey = '';
  private lastXpKey = '';
  private buildTipSig = '';
  private portraitCanvas: HTMLCanvasElement;
  private kindBeforeKingdom: Kind = 'none';

  constructor(root: HTMLElement, save: SaveData) {
    this.root = root;
    this.save = save;
    this.modalRoot = document.getElementById('modal-root') as HTMLElement;
    this.bindEls();
    this.portraitCanvas = document.createElement('canvas');
    this.portraitCanvas.width = 64;
    this.portraitCanvas.height = 76;
    this.portraitCanvas.className = 'portrait-canvas';
    this.portrait.appendChild(this.portraitCanvas);
    this.bindEvents();
    (document.getElementById('rotate-hint') as HTMLElement).textContent = t('rotate');
  }

  private bindEls(): void {
    const get = (id: string) => document.getElementById(id) as HTMLElement;
    this.coinsEl = get('coin-count');
    this.crownsEl = get('crown-count');
    this.chapterEl = get('chapter-name');
    this.waveEl = get('wave-label');
    this.envChipEl = get('env-chip');
    this.envSeasonEl = get('env-season');
    this.envPartEl = get('env-part');
    this.envClockEl = get('env-clock');
    this.objectiveEl = get('objective');
    this.baseStatusEl = get('base-status');
    this.zoneHud = get('zone-hud');
    this.zoneTitle = get('zone-title');
    this.zoneBar = get('zone-bar');
    this.zoneValue = get('zone-value');
    this.objectiveLabel = get('objective-label');
    this.objectiveBar = get('objective-bar');
    this.objectiveValue = get('objective-value');
    this.hpFill = get('hero-hp-fill');
    this.hpText = get('hero-hp-text');
    this.donjonFill = get('donjon-hp-fill');
    this.donjonText = get('donjon-hp-text');
    this.xpFill = get('hero-xp-fill');
    this.levelEl = get('hero-level');
    this.skillsEl = get('skills');
    this.launchBtn = get('btn-launch') as HTMLButtonElement;
    this.launchTitle = this.launchBtn.querySelector('.launch-title') as HTMLElement;
    this.launchSub = get('launch-sub');
    this.autoBtn = get('btn-auto') as HTMLButtonElement;
    this.tutorialEl = get('tutorial');
    this.toastEl = get('toast');
    this.buildTip = get('build-tip') as HTMLButtonElement;
    this.portrait = get('hero-portrait');
    this.comboEl = get('combo');
  }

  private bindEvents(): void {
    document.addEventListener('click', (e) => {
      const target = (e.target as HTMLElement).closest('[data-action]') as HTMLElement | null;
      if (!target) {
        const overlay = e.target as HTMLElement;
        if (overlay.dataset.overlay && ['kingdom', 'pause', 'build', 'branch', 'offline'].includes(this.modalKind)) this.closeModal();
        return;
      }
      this.handleAction(target.dataset.action ?? '', target.dataset.arg ?? '', target);
    });
    (document.getElementById('btn-launch') as HTMLButtonElement).addEventListener('click', () => {
      if (!this.game) return;
      audio.init();
      if (this.game.phase === 'prep') this.game.startWave();
    });
    (document.getElementById('btn-auto') as HTMLButtonElement).addEventListener('click', () => {
      if (!this.game) return;
      this.save.auto = !this.save.auto;
      persistSave(this.save);
      this.toast(this.save.auto ? t('hud.autoOn') : t('hud.autoOff'), 'info');
      this.syncHud();
    });
    (document.getElementById('btn-kingdom') as HTMLButtonElement).addEventListener('click', () => this.openKingdom('base'));
    (document.getElementById('btn-menu') as HTMLButtonElement).addEventListener('click', () => this.showPause());
    (document.getElementById('btn-pause') as HTMLButtonElement)?.addEventListener('click', () => this.showPause());
    (document.getElementById('btn-resources') as HTMLButtonElement).addEventListener('click', () => this.openKingdom('base'));
    (document.getElementById('btn-crowns') as HTMLButtonElement).addEventListener('click', () => this.openKingdom('crowns'));
    // Tapping the prompt only shows the card. Building happens by standing in
    // the circle, so a tap can never spend coins.
    this.buildTip.addEventListener('click', () => {
      if (!this.game) return;
      audio.init();
      this.game.activateActiveSlot();
    });
  }

  attach(game: Game, renderer: Renderer): void {
    this.game = game;
    this.renderer = renderer;
    this.save = game.save;
    setLang(this.save.settings.lang);
    this.syncHud(true);
    this.buildSkills();
    this.onTutorial(this.save.tutorial);
    this.rebuildI18n();
  }

  rebuildI18n(): void {
    setLang(this.save.settings.lang);
    this.game?.applySettings();
    this.syncHud(true);
    if (this.modalKind !== 'none') this.renderModal();
  }

  // ————— HUD —————
  syncHud(force = false): void {
    const g = this.game;
    if (!g) return;
    const save = this.save;
    if (force || save.coins !== this.lastCoins) {
      this.coinsEl.textContent = fmt(save.coins);
      this.lastCoins = save.coins;
    }
    if (force || save.crowns !== this.lastCrowns) {
      this.crownsEl.textContent = fmt(save.crowns);
      this.lastCrowns = save.crowns;
    }
    if (force || g.wave !== this.lastWave) {
      const ch = CHAPTERS[chapterOf(g.wave) - 1];
      this.chapterEl.textContent = pick(ch.name);
      this.waveEl.innerHTML = `${esc(t('hud.wave', { n: g.wave }))}${g.plan?.isBoss ? ` <span class="hud-boss">${icon('skull', 'ui-ico tiny')}</span>` : ''}`;
      this.lastWave = g.wave;
      (document.body.dataset.chapter = String(chapterOf(g.wave)));
    }
    const env = this.renderer?.environmentState();
    if (env) {
      const envKey = `${env.season}|${env.part}|${env.clock}`;
      if (force || envKey !== this.lastEnvKey) {
        this.lastEnvKey = envKey;
        const seasonLabel = {
          spring: t('env.season.spring'),
          summer: t('env.season.summer'),
          autumn: t('env.season.autumn'),
          winter: t('env.season.winter'),
        }[env.season];
        const partLabel = {
          dawn: t('env.part.dawn'),
          morning: t('env.part.morning'),
          noon: t('env.part.noon'),
          afternoon: t('env.part.afternoon'),
          dusk: t('env.part.dusk'),
          night: t('env.part.night'),
        }[env.part];
        this.envSeasonEl.textContent = seasonLabel;
        this.envPartEl.textContent = partLabel;
        this.envClockEl.textContent = env.clock;
        this.envChipEl.dataset.part = env.part;
        this.envChipEl.title = `${seasonLabel} · ${partLabel} · ${env.clock}`;
      }
    }
    const obj = g.getObjective();
    const objKey = `${obj.label}|${obj.current}|${obj.target}`;
    if (force || objKey !== this.lastObjective) {
      this.objectiveLabel.textContent = obj.label;
      this.objectiveValue.textContent = `${fmt(obj.current)} / ${fmt(obj.target)}`;
      this.objectiveBar.style.width = `${Math.max(2, Math.min(100, (obj.current / Math.max(1, obj.target)) * 100))}%`;
      this.objectiveBar.title = obj.label;
      this.lastObjective = objKey;
    }
    // The old banner sat at "50 / 50" for minutes and looked finished. Show
    // the next goal only during preparation and only until it is reached.
    const owned = g.slots.filter((slot) => slot.building);
    const intact = owned.filter((slot) => slot.building && slot.building.hp >= slot.building.maxHp * 0.75).length;
    const baseKey = `${owned.length}|${intact}`;
    if (force || baseKey !== this.lastBaseKey) {
      this.lastBaseKey = baseKey;
      this.baseStatusEl.innerHTML = owned.length
        ? `${icon('shield', 'ui-ico tiny')} Bâtiments : <b>${intact}/${owned.length}</b> intacts`
        : '';
      this.baseStatusEl.classList.toggle('warn', owned.length > 0 && intact < owned.length);
    }
    const objectiveReached = obj.kind === 'done' || obj.current >= obj.target;
    this.objectiveEl.classList.toggle('hide', objectiveReached || g.phase !== 'prep' || this.modalKind !== 'none');
    const pct = Math.max(0, Math.min(1, g.hero.hp / Math.max(1, g.hero.maxHp)));
    if (force || Math.abs(pct - this.lastHp) > 0.005) {
      this.hpFill.style.width = `${pct * 100}%`;
      this.hpFill.classList.toggle('low', pct < 0.3);
      this.hpText.textContent = `${Math.ceil(g.hero.hp)} / ${Math.ceil(g.hero.maxHp)}`;
      this.lastHp = pct;
    }
    const donjonPct = Math.max(0, Math.min(1, g.donjonHp / Math.max(1, g.donjonMax)));
    const donjonKey = `${donjonPct.toFixed(3)}|${Math.ceil(g.donjonHp)}|${Math.ceil(g.donjonMax)}`;
    if (force || donjonKey !== this.lastDonjonKey) {
      this.lastDonjonKey = donjonKey;
      this.donjonFill.style.width = `${donjonPct * 100}%`;
      this.donjonFill.classList.toggle('low', donjonPct < 0.3);
      this.donjonText.textContent = `${t('hud.donjon')} · ${Math.ceil(g.donjonHp)} / ${Math.ceil(g.donjonMax)}`;
    }
    const xpNeed = Math.max(1, 55 * Math.pow(this.save.hero.level, 1.45));
    const xpKey = `${Math.floor(save.hero.xp)}|${save.hero.level}`;
    if (force || xpKey !== this.lastXpKey) {
      this.lastXpKey = xpKey;
      this.xpFill.style.width = `${Math.min(100, (save.hero.xp / xpNeed) * 100)}%`;
      this.levelEl.textContent = t('hud.level', { n: save.hero.level });
    }

    if (g.phase === 'prep') {
      const bonus = Math.round(Math.max(0, g.prepLeft) * BALANCE.launchBonusPerSecond);
      // F2.3 — the first wave keeps its visible 30 s countdown and spells out
      // the shortcut; later preparations keep the plain full-length button.
      const firstWave = g.wave === 1 && g.firstBuildDone;
      this.launchTitle.textContent = firstWave ? t('hud.launchNow') : t('hud.launch');
      this.launchBtn.classList.toggle('first-wave', firstWave);
      this.launchSub.innerHTML = firstWave
        ? `${Math.ceil(g.prepLeft)} s · ${t('hud.launchNowHint')}`
        : `${Math.ceil(g.prepLeft)} s${bonus > 0 ? ` · +${fmt(bonus)} ${icon('coin', 'ui-ico tiny')}` : ''}`;
      this.launchBtn.disabled = false;
      this.launchBtn.classList.remove('disabled');
    } else if (g.phase === 'wave') {
      this.launchTitle.textContent = t('hud.wave', { n: g.wave });
      const remaining = g.enemies.length + Math.max(0, g.spawnQueue.length - g.spawnIndex);
      this.launchSub.innerHTML = `${remaining} ${icon('skull', 'ui-ico tiny')}`;
      this.launchBtn.disabled = true;
      this.launchBtn.classList.add('disabled');
    } else {
      this.launchTitle.textContent = t('hud.launch');
      this.launchSub.innerHTML = g.phase === 'reward' ? icon('check', 'ui-ico tiny') : '…';
      this.launchBtn.disabled = true;
      this.launchBtn.classList.add('disabled');
    }
    // E6/E7: only one zone can be active at a time; show its gauge, not a
    // permanent banner that would compete with the build HUD.
    const z = g.zones;
    if (z?.training.active) {
      this.zoneHud.hidden = false;
      this.zoneHud.classList.remove('pit');
      const stations = ['force', 'endurance', 'speed'] as const;
      const station = stations[z.training.station] ?? 'force';
      const stationPct = Math.max(0, Math.min(100, (z.training.stationTime / Math.max(0.1, BALANCE.trainingStationSeconds)) * 100));
      this.zoneTitle.textContent = `${t('zone.training')} · ${t(`zone.station.${station}`)} ${z.training.station + 1}/3`;
      this.zoneBar.style.width = `${stationPct}%`;
      this.zoneValue.textContent = `${t('zone.lapClock', { t: z.training.lapTime.toFixed(1), par: BALANCE.trainingLapParSeconds })} · ${t('zone.fatigue')} ${Math.round(z.training.fatigue)} %`;
    } else if (z?.pit.active) {
      this.zoneHud.hidden = false;
      this.zoneHud.classList.add('pit');
      const trialKey = z.pit.trial === 'champion' ? 'zone.trial.champion' : 'zone.trial.melee';
      this.zoneTitle.textContent = `${t('zone.pit')} · ${t(trialKey)} · ${t('zone.streak')} ${z.pit.streak}`;
      this.zoneBar.style.width = `${Math.max(0, Math.min(100, z.pit.ferveur))}%`;
      const combo = z.pit.combo >= 2 ? ` · ${t('zone.comboShort', { n: z.pit.combo })}` : '';
      this.zoneValue.textContent =
        z.pit.trapArmed > 0.02
          ? t('zone.pitArmed')
          : `${Math.round(z.pit.ferveur)} % · ${Math.ceil(Math.max(0, z.pit.roundTime))} s${combo}`;
    } else {
      this.zoneHud.hidden = true;
    }
    this.autoBtn.classList.toggle('on', save.auto);
    this.autoBtn.setAttribute('aria-pressed', String(save.auto));
    this.updateSkillCooldowns();
    this.drawPortrait();
    this.updateBuildTip();
    this.updateTutorialCard();
    this.tutorialEl.dataset.step = String(g.tutorialStep);
  }

  private drawPortrait(): void {
    const g = this.game;
    if (!g) return;
    const key = `${g.hero.id}|${Object.values(this.save.hero.equipment).join(',')}|${this.save.prestige.activeSkin}`;
    if (key === this.lastPortraitKey) return;
    this.lastPortraitKey = key;
    const ctx = this.portraitCanvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, 64, 76);
    const sprite = heroSprite(g.hero.id, this.save.hero.equipment, this.save.prestige.activeSkin, 0);
    ctx.drawImage(sprite, 8, 2, 80, 102, 0, 0, 64, 76);
  }

  private buildSkills(): void {
    if (!this.game) return;
    const skills = unlockedSkills(this.save);
    const sig = skills.map((s) => s.id).join(',');
    if (sig === this.skillSignature) return;
    this.skillSignature = sig;
    // The dodge lives in the same block as the skills so it is always in
    // reach of the thumb, even before the first skill unlocks.
    const dodge = `<button class="skill-btn dodge-btn" data-action="dodge" aria-label="${esc(t('hud.dodge'))}">
        <span class="skill-ico">${icon('dash')}</span><span class="dodge-label">${esc(t('hud.dodge'))}</span>
        <span class="skill-cd-mask"></span><span class="skill-cd"></span>
      </button>`;
    if (!skills.length) {
      this.skillsEl.innerHTML = `${dodge}<span class="skills-locked" title="${esc(t('hero.skillUnlock', { n: 2 }))}">${icon('spark', 'ui-ico tiny')} ${t('hud.level', { n: 2 })}</span>`;
      return;
    }
    this.skillsEl.innerHTML = dodge + skills
      .map(
        (s, i) => `<button class="skill-btn" data-action="skill" data-arg="${i}" aria-label="${esc(pick(s.name))}">
          <span class="skill-ico">${iconFor(s.icon)}</span>
          <span class="skill-cd-mask"></span>
          <span class="skill-cd"></span>
          <span class="skill-key">${i + 1}</span>
        </button>`,
      )
      .join('');
  }

  private updateSkillCooldowns(): void {
    const g = this.game;
    if (!g) return;
    const skills = unlockedSkills(this.save);
    this.buildSkills();
    const dodgeBtn = this.skillsEl.querySelector<HTMLButtonElement>('.dodge-btn');
    if (dodgeBtn) {
      const cd = g.dodgeCd;
      const mask = dodgeBtn.querySelector<HTMLElement>('.skill-cd-mask');
      const label = dodgeBtn.querySelector<HTMLElement>('.skill-cd');
      const ready = cd <= 0;
      dodgeBtn.classList.toggle('ready', ready);
      if (mask) mask.style.height = `${Math.min(100, (cd / 1.35) * 100)}%`;
      if (label) label.textContent = ready ? '' : String(Math.ceil(cd));
    }
    const buttons = this.skillsEl.querySelectorAll<HTMLButtonElement>('.skill-btn[data-action="skill"]');
    buttons.forEach((btn, i) => {
      const skill = skills[i];
      if (!skill) return;
      const cd = g.hero.skillCd[skill.id] ?? 0;
      const mask = btn.querySelector<HTMLElement>('.skill-cd-mask');
      const label = btn.querySelector<HTMLElement>('.skill-cd');
      const ready = cd <= 0;
      btn.classList.toggle('ready', ready);
      if (mask) mask.style.height = `${(cd / skill.cooldown) * 100}%`;
      if (label) label.textContent = ready ? '' : String(Math.ceil(cd));
    });
  }

  private updateBuildTip(): void {
    const g = this.game;
    if (!g) return;
    const slot = g.activeSlot;
    // Only show the build banner once the hero is actually in the ring: a
    // permanent "Bâtir : … 50/50" bar at spawn is noise.
    const inside = !!slot && Math.hypot(g.hero.x - slot.x, g.hero.y - slot.y) < 78;
    if (!slot || !inside || g.phase === 'reward' || g.phase === 'defeat' || this.modalKind !== 'none') {
      this.buildTip.classList.remove('show');
      this.buildTip.disabled = true;
      this.buildTipSig = '';
      return;
    }
    const offer = g.circleAction(slot);
    this.buildTip.disabled = false;
    this.buildTip.classList.toggle('poor', !!offer && this.save.coins < offer.cost);
    this.buildTip.classList.add('show');
    let title = '';
    let desc = '';
    // `action` is markup: plain values are escaped here, the coin icon is the
    // only trusted HTML. Escaping the whole action used to print the icon's
    // <span class="inline-coin"> markup whenever a tower offer was shown.
    let action = '';
    if (slot.task) {
      const def = BUILDINGS[slot.task.type];
      title = pick({ fr: def.names.fr[0], en: def.names.en[0] });
      desc = t('build.inProgress');
      action = esc(`${Math.round(slot.task.progress * 100)} %`);
    } else if (offer) {
      const def = BUILDINGS[offer.type];
      const tier = slot.building?.tier ?? 0;
      title = pick({
        fr: def.names.fr[Math.min(def.names.fr.length - 1, Math.max(0, tier - 1))],
        en: def.names.en[Math.min(def.names.en.length - 1, Math.max(0, tier - 1))],
      });
      desc = this.save.settings.confirmBuy ? t('build.confirmDesc') : t('build.stand');
      action = this.save.settings.confirmBuy ? esc(t('build.confirm')) : `${icon('coin', 'ui-ico tiny')} ${esc(fmt(offer.cost))}`;
    } else {
      const b = slot.building;
      title = b
        ? pick({ fr: BUILDINGS[b.type].names.fr[Math.min(BUILDINGS[b.type].names.fr.length - 1, b.tier - 1)], en: BUILDINGS[b.type].names.en[Math.min(BUILDINGS[b.type].names.en.length - 1, b.tier - 1)] })
        : t('build.maxed');
      desc = t('build.maxedDesc');
      action = esc(t('info.title'));
    }
    // updateBuildTip runs ten times a second: don't reparse the same markup.
    const sig = `${title}|${desc}|${action}|${this.save.settings.confirmBuy ? 1 : 0}`;
    if (sig !== this.buildTipSig) {
      this.buildTipSig = sig;
      this.buildTip.innerHTML = `<span class="build-tip-copy"><strong>${esc(title)}</strong><small>${esc(desc)}</small></span><span class="build-tip-action">${action}</span>`;
    }
    this.buildTip.disabled = false;
  }

  private updateTutorialCard(): void {
    const g = this.game;
    if (!g) return;
    const step = g.tutorialStep;
    if (step >= 5) {
      this.tutorialEl.classList.remove('show');
      return;
    }
    const key = `tut.${['move', 'launch', 'kill', 'coin', 'build'][Math.min(4, step)]}`;
    const text = t(key);
    if (text !== this.tutorialText) {
      this.tutorialEl.innerHTML = `<span class="tut-mark">${icon('spark')}</span><span>${esc(text)}</span>`;
      this.tutorialText = text;
    }
    this.tutorialEl.classList.add('show');
  }

  tick(dt: number): void {
    const g = this.game;
    if (!g) return;
    this.hudTimer += dt;
    if (this.hudTimer > 0.1) {
      this.hudTimer = 0;
      this.syncHud();
    }
    if (this.modalKind === 'reward' && this.save.auto) {
      this.autoTimer += dt;
      if (this.autoTimer > 3) {
        this.autoTimer = 0;
        g.nextWave();
        this.closeModal();
      }
    }
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastEl.classList.remove('show');
    }
    const combo = g.combo;
    if (combo >= 3 && g.phase === 'wave') {
      const bonus = combo >= 10 ? ` <i class="combo-bonus">+${Math.round(Math.min(0.5, (combo - 4) * 0.01) * 100)} % ${icon('coin', 'ui-ico tiny')}</i>` : '';
      const frenzy = g.frenzy > 0 ? ` <i class="combo-frenzy">${pick({ fr: 'FRÉNÉSIE', en: 'FRENZY' })} ${Math.ceil(g.frenzy)}s</i>` : '';
      this.comboEl.innerHTML = `×${combo}${bonus}${frenzy}`;
      this.comboEl.classList.add('show');
      this.comboEl.classList.toggle('frenzied', g.frenzy > 0);
      this.comboEl.style.setProperty('--combo-scale', String(Math.min(1.35, 1 + combo * 0.012)));
    } else {
      this.comboEl.classList.remove('show');
      this.comboEl.classList.remove('frenzied');
    }
  }

  showSlotInfo(slot: SlotRuntime): void {
    this.infoSlot = slot;
    this.openModal('info');
    this.renderModal();
  }

  private infoModal(): string {
    const slot = this.infoSlot;
    if (!slot) return '';
    if (slot.rampart) return this.rampartInfoModal(slot);
    const b = slot.building;
    const type = b?.type ?? (slot.kind === 'free' ? null : slot.kind);
    if (!type) return '';
    const def = BUILDINGS[type as BuildingType];
    const tier = b?.tier ?? 0;
    const stats = tier > 0 ? buildingStats(type as BuildingType, tier, b?.branch ?? 0) : null;
    const next = tier > 0 ? buildingStats(type as BuildingType, tier + 1, b?.branch ?? 0) : null;
    const name = pick({ fr: def.names.fr[Math.min(def.names.fr.length - 1, Math.max(0, tier - 1))], en: def.names.en[Math.min(def.names.en.length - 1, Math.max(0, tier - 1))] });
    const action = (this.game && this.game.circleAction(slot)) || null;
    const rows: string[] = [];
    if (stats) {
      if (stats.damage > 0) rows.push(`<div><span>${t('info.damage')}</span><strong>${fmt(stats.damage)}${next ? ` → ${fmt(next.damage)}` : ''}</strong></div>`);
      if (stats.production > 0) rows.push(`<div><span>${t('info.production')}</span><strong>${fmt(stats.production)}/min</strong></div>`);
      if (stats.hp > 0) rows.push(`<div><span>${t('info.hp')}</span><strong>${fmt(stats.hp)}</strong></div>`);
      if (stats.soldiers > 0) rows.push(`<div><span>${t('info.soldiers')}</span><strong>${stats.soldiers}</strong></div>`);
      if (stats.aura > 0) rows.push(`<div><span>${t('info.aura')}</span><strong>+${Math.round(stats.aura * 100)} %</strong></div>`);
    } else {
      rows.push(`<div><span>${t('info.newBuild')}</span><strong>${icon('coin', 'ui-ico tiny')} ${fmt(action?.cost ?? 0)}</strong></div>`);
    }
    if (next) rows.push(`<div><span>${t('info.upgradeTo', { n: tier + 1 })}</span><strong>${action ? `${icon('coin', 'ui-ico tiny')} ${fmt(action.cost)}` : t('common.max')}</strong></div>`);
    return `<div class="overlay" data-overlay="1"><div class="sheet small info-sheet" role="dialog" aria-modal="true">
      <div class="sheet-head"><div><h2>${iconFor(def.icon)} ${esc(name)}</h2><small>${t('common.tier', { n: Math.max(1, tier) })} · ${esc(t(def.cat === 'defense' ? 'build.role.defense' : def.cat === 'economy' ? 'build.role.economy' : def.cat === 'support' ? 'build.role.support' : 'build.role.deco'))}</small></div><button class="icon-btn close" data-action="close">${icon('close')}</button></div>
      <div class="sheet-body">
        <p class="muted">${esc(pick(def.desc))}</p>
        <div class="reward-rows">${rows.join('')}</div>
        <p class="info-hint">${esc(t('info.hint'))}</p>
        <button class="btn ghost" data-action="close">${t('common.close')}</button>
      </div>
    </div></div>`;
  }

  /** The builders' yard: wall level, solidity and the next price. */
  private rampartInfoModal(slot: SlotRuntime): string {
    const g = this.game;
    if (!g) return '';
    const level = g.save.rampart;
    const action = g.circleAction(slot);
    const max = level >= RAMPART_MAX;
    const rows = [
      `<div><span>${pick({ fr: 'Niveau des remparts', en: 'Rampart level' })}</span><strong>${level} / ${RAMPART_MAX}</strong></div>`,
      `<div><span>${pick({ fr: 'Solidité du Donjon', en: 'Dungeon toughness' })}</span><strong>+${Math.round((rampartHpMult(level) - 1) * 100)} %</strong></div>`,
      `<div><span>${pick({ fr: 'Muraille', en: 'Wall' })}</span><strong>${esc(pick(rampartName(level)))}</strong></div>`,
      `<div><span>${max ? pick({ fr: 'Niveau', en: 'Level' }) : pick({ fr: 'Amélioration', en: 'Upgrade' })}</span><strong>${max ? t('common.max') : `${icon('coin', 'ui-ico tiny')} ${fmt(action?.cost ?? 0)}`}</strong></div>`,
    ];
    return `<div class="overlay" data-overlay="1"><div class="sheet small info-sheet" role="dialog" aria-modal="true">
      <div class="sheet-head"><div><h2>🧱 ${pick({ fr: 'Chantier des remparts', en: 'Rampart Yard' })}</h2><small>${pick(rampartName(level))} · ${pick({ fr: 'défense', en: 'defence' })}</small></div><button class="icon-btn close" data-action="close">${icon('close')}</button></div>
      <div class="sheet-body">
        <p class="muted">${esc(pick(rampartDescription(level)))}</p>
        <div class="reward-rows">${rows.join('')}</div>
        <p class="info-hint">${esc(pick({ fr: 'Approche-toi du chantier et reste immobile pour payer l’amélioration.', en: 'Stand still in the yard to pay for the upgrade.' }))}</p>
        <button class="btn ghost" data-action="close">${t('common.close')}</button>
      </div>
    </div></div>`;
  }

  // ————— Modal shell —————
  private openModal(kind: Kind): void {
    this.modalKind = kind;
    if (this.game && (this.game.phase === 'prep' || this.game.phase === 'wave')) this.game.pauseGame();
    if (this.game) audio.play('click');
  }

  openKingdom(tab = 'base'): void {
    if (!this.game) return;
    if (this.modalKind === 'reward' || this.modalKind === 'defeat') this.kindBeforeKingdom = this.modalKind;
    this.activeTab = tab;
    this.detailBuilding = null;
    this.openModal('kingdom');
    this.renderModal();
  }

  /** E6: the hero has reached the training ring; pick the domain once. */
  showTrainingChoice(domain: TrainingDomain): void {
    if (!this.game || this.modalKind !== 'none') return;
    void domain;
    this.openModal('training');
    this.renderModal();
  }

  showPause(): void {
    if (!this.game) return;
    if (this.modalKind === 'reward' || this.modalKind === 'defeat') return;
    this.openModal('pause');
    this.renderModal();
  }

  closeModal(): void {
    const g = this.game;
    if (this.kindBeforeKingdom === 'reward' || this.kindBeforeKingdom === 'defeat') {
      this.modalKind = this.kindBeforeKingdom;
      this.kindBeforeKingdom = 'none';
      this.renderModal();
      return;
    }
    this.modalRoot.innerHTML = '';
    this.modalKind = 'none';
    this.buildSlot = null;
    this.branchSlot = null;
    if (g) {
      g.radialSlot = null;
      // E5: closing a menu never drops the player straight back into a wave;
      // a 3-second countdown runs first.
      if (g.phase === 'prep' || g.phase === 'wave') g.resumeGame();
    }
    this.syncHud(true);
  }

  private tabsBar(): string {
    const tabs: [string, string][] = [
      ['base', t('tabs.base')],
      ['hero', t('tabs.hero')],
      ['relics', t('tabs.relics')],
      ['campaign', t('tabs.campaign')],
      ['quests', t('tabs.quests')],
      ['achievements', t('tabs.achievements')],
      ['crowns', t('tabs.crowns')],
      ['options', t('tabs.options')],
    ];
    return `<nav class="tabs">${tabs
      .map(
        ([id, label]) =>
          `<button class="tab ${this.activeTab === id ? 'active' : ''}" data-action="tab" data-arg="${id}">${label}</button>`,
      )
      .join('')}</nav>`;
  }

  renderModal(): void {
    if (this.modalKind === 'none' || !this.game) return;
    const g = this.game;
    const scroll = this.modalRoot.querySelector<HTMLElement>('.sheet-body')?.scrollTop ?? 0;
    let html = '';
    if (this.modalKind === 'kingdom') {
      let body = '';
      switch (this.activeTab) {
        case 'base':
          body = basePanel(g, this.detailBuilding);
          break;
        case 'hero':
          body = heroPanel(g);
          break;
        case 'relics':
          body = relicsPanel(g);
          break;
        case 'campaign':
          body = campaignPanel(g);
          break;
        case 'quests':
          body = questsPanel(g, dailyToday());
          break;
        case 'achievements':
          body = achievementsPanel(g);
          break;
        case 'crowns':
          body = crownPanel(g);
          break;
        case 'options':
          body = optionsPanel(g, this.save, dailyToday());
          break;
        default:
          body = basePanel(g, null);
      }
      html = `<div class="overlay" data-overlay="1"><div class="sheet" role="dialog" aria-modal="true" aria-label="${t('menu.title')}">
        <div class="sheet-head"><div><h2>${t('menu.title')}</h2><small>${pick(CHAPTERS[chapterOf(g.wave) - 1].name)} · ${t('hud.wave', { n: g.wave })}</small></div>
        <div class="sheet-currencies">${this.currencyPills()}</div>
        <button class="icon-btn close" data-action="close" aria-label="${t('common.close')}">${icon('close')}</button></div>
        ${this.tabsBar()}
        <div class="sheet-body">${body}</div>
      </div></div>`;
    } else if (this.modalKind === 'pause') {
      const pause = `<div class="overlay" data-overlay="1"><div class="sheet small" role="dialog" aria-modal="true">
        <div class="sheet-head"><h2>${t('common.pause')}</h2><button class="icon-btn close" data-action="close">${icon('close')}</button></div>
        <div class="sheet-body pause-body">
          <p class="muted">${t('common.pauseDesc')}</p>
          <button class="btn gold" data-action="resume">${t('common.resume')}</button>
          <button class="btn" data-action="options">${icon('gear')} ${t('common.options')}</button>
          <button class="btn ghost" data-action="retry">${icon('refresh')} ${t('common.retryWave')}</button>
          <button class="btn ghost" data-action="quit">${t('common.quitMenu')}</button>
          <details class="pause-help"><summary>${t('common.help')}</summary><p class="muted">${t('common.helpText')}</p></details>
        </div>
      </div></div>`;
      html = pause;
    } else if (this.modalKind === 'training') {
      html = `<div class="overlay" data-overlay="1"><div class="sheet small" role="dialog" aria-modal="true">
        <div class="sheet-head"><h2>${t('zone.chooseDomain')}</h2></div>
        <div class="sheet-body pause-body">
          <p class="muted">${esc(t('zone.circuitHelp', { n: BALANCE.trainingLapParSeconds }))}</p>
          <button class="btn ${g.zones.training.domain === 'force' ? 'gold' : ''}" data-action="domain" data-arg="force">${esc(t('zone.forceBonus'))}</button>
          <button class="btn ${g.zones.training.domain === 'endurance' ? 'gold' : ''}" data-action="domain" data-arg="endurance">${esc(t('zone.enduranceBonus'))}</button>
          <button class="btn ${g.zones.training.domain === 'speed' ? 'gold' : ''}" data-action="domain" data-arg="speed">${esc(t('zone.speedBonus'))}</button>
        </div>
      </div></div>`;
    } else if (this.modalKind === 'reward') {
      html = this.rewardModal();
    } else if (this.modalKind === 'defeat') {
      html = this.defeatModal();
    } else if (this.modalKind === 'offline') {
      html = this.offlineModal();
    } else if (this.modalKind === 'build') {
      html = this.buildModal();
    } else if (this.modalKind === 'branch') {
      html = this.branchModal();
    } else if (this.modalKind === 'info') {
      html = this.infoModal();
    }
    this.modalRoot.innerHTML = html;
    this.paintPreviews(this.modalRoot);
    const body = this.modalRoot.querySelector<HTMLElement>('.sheet-body');
    if (body) body.scrollTop = scroll;
  }

  private currencyPills(): string {
    return `<span class="pill"><span class="coin-ico">${icon('coin')}</span>${fmt(this.save.coins)}</span><span class="pill crowns"><span class="crown-ico">${icon('crown')}</span>${fmt(this.save.crowns)}</span>`;
  }

  private rewardModal(): string {
    const r = this.reward;
    if (!r) return '';
    const relic = r.relic ? RELICS.find((x) => x.id === r.relic) : null;
    const rank = r.relic ? this.save.relics[r.relic] ?? 1 : 0;
    return `<div class="overlay reward" data-overlay="1"><div class="sheet small reward-sheet" role="dialog" aria-modal="true">
      <div class="reward-burst">${icon('spark')}</div>
      <h2>${t('reward.title', { n: r.wave })}</h2>
      ${r.firstClear ? `<p class="reward-first">${t('reward.first')}</p>` : ''}
      <div class="reward-rows">
        <div><span>${t('reward.loot')}</span><strong>+${fmt(r.reward)} ${icon('coin', 'ui-ico tiny')}</strong></div>
        <div><span>${t('reward.collected')}</span><strong>+${fmt(r.coinsCollected)} ${icon('coin', 'ui-ico tiny')}</strong></div>
        ${r.boss ? `<div><span>${icon('skull', 'ui-ico tiny')} ${t('camp.boss')}</span><strong>+${r.crowns} ${icon('crown', 'ui-ico tiny')}</strong></div>` : ''}
        ${r.chest ? `<div class="reward-chest"><span>${icon('gift', 'ui-ico tiny')} ${t('reward.chest')}</span><strong>${relic ? `${iconFor(relic.icon, 'ui-ico tiny')} ${esc(pick(relic.name))}` : t('toast.noRelic')}</strong></div>` : ''}
        ${relic ? `<div><span>${t('relics.rank', { n: rank })}</span><strong>${esc(pick(relic.desc))}</strong></div>` : ''}
      </div>
      <div class="reward-actions">
        <button class="btn gold big" data-action="next-wave">${t('reward.next')} →</button>
        <button class="btn ghost" data-action="kingdom">${t('reward.kingdom')}</button>
      </div>
      ${this.save.auto ? `<p class="muted center">${t('reward.autoNext')}</p>` : ''}
    </div></div>`;
  }

  private defeatModal(): string {
    return `<div class="overlay defeat" data-overlay="1"><div class="sheet small defeat-sheet" role="dialog" aria-modal="true">
      <div class="defeat-icon">${icon('skull')}</div>
      <h2>${t('defeat.title')}</h2>
      <p class="muted">${t('defeat.keep')} ${t('defeat.repaired')}</p>
      <div class="tip-card"><strong>${t('defeat.tipTitle')}</strong><p>${esc(this.defeatTip)}</p></div>
      <div class="reward-actions">
        <button class="btn gold big" data-action="retry">${t('defeat.retry')} ${icon('refresh')}</button>
        <button class="btn ghost" data-action="kingdom">${t('defeat.kingdom')}</button>
      </div>
    </div></div>`;
  }

  private offlineModal(): string {
    const off = this.offline;
    if (!off) return '';
    const hours = Math.floor(off.seconds / 3600);
    const minutes = Math.floor((off.seconds % 3600) / 60);
    return `<div class="overlay" data-overlay="1"><div class="sheet small" role="dialog" aria-modal="true">
      <div class="offline-icon">${icon('hourglass')}</div>
      <h2>${t('offline.title')}</h2>
      <p>${t('offline.desc', { n: `<strong>${fmt(off.coins)}</strong>`, t: `${hours} h ${minutes} min` })}</p>
      <p class="muted">${t('offline.cap')}</p>
      <button class="btn gold" data-action="offline-claim">${t('offline.claim')}</button>
    </div></div>`;
  }

  private buildModal(): string {
    const g = this.game;
    if (!g) return '';
    const slot = this.buildSlot;
    if (!slot) return '';
    const options = unlockedBuildings(this.save.dungeon)
      .map((type) => {
        const def = BUILDINGS[type];
        const cost = Math.round(def.baseCost * Math.pow(1.7, this.save.dungeon - 1));
        const can = this.save.coins >= cost;
        return `<button class="build-option ${can ? '' : 'poor'}" data-action="build" data-arg="${type}">
          <span class="build-icon">${iconFor(def.icon)}</span>
          <span class="build-name">${esc(pick({ fr: def.names.fr[0], en: def.names.en[0] }))}</span>
          <span class="build-role">${esc(def.cat === 'defense' ? t('build.role.defense') : def.cat === 'economy' ? t('build.role.economy') : def.cat === 'support' ? t('build.role.support') : t('build.role.deco'))}</span>
          <span class="build-desc">${esc(pick(def.desc))}</span>
          <span class="build-cost">${icon('coin', 'ui-ico tiny')} ${fmt(cost)}</span>
        </button>`;
      })
      .join('');
    return `<div class="overlay build" data-overlay="1"><div class="sheet radial-sheet" role="dialog" aria-modal="true">
      <div class="sheet-head"><h2>${t('radial.title')}</h2><button class="icon-btn close" data-action="close">${icon('close')}</button></div>
      <p class="muted">${t('radial.upgrade')}</p>
      <div class="build-grid">${options}</div>
    </div></div>`;
  }

  private branchModal(): string {
    const g = this.game;
    const slot = this.branchSlot;
    if (!g || !slot?.building) return '';
    const def = BUILDINGS[slot.building.type];
    const cost = Math.round(def.baseCost * Math.pow(1.5, slot.building.tier) * Math.pow(1.7, this.save.dungeon - 1));
    const branches = (def.branches ?? [])
      .map(
        (b, i) => `<button class="branch-option" data-action="branch" data-arg="${i}">
          <span class="branch-icon">${iconFor(b.icon)}</span>
          <strong>${esc(pick(b.name))}</strong>
          <small>${esc(pick(b.desc))}</small>
        </button>`,
      )
      .join('');
    return `<div class="overlay branch" data-overlay="1"><div class="sheet small" role="dialog" aria-modal="true">
      <h2>${t('branch.title')}</h2>
      <p class="muted">${t('branch.desc')} · ${t('branch.cost', { n: fmt(cost) })}</p>
      <div class="branch-options">${branches}</div>
      <button class="btn ghost" data-action="close">${t('common.cancel')}</button>
    </div></div>`;
  }

  private paintPreviews(root: HTMLElement): void {
    root.querySelectorAll<HTMLCanvasElement>('canvas[data-building]').forEach((canvas) => {
      const type = canvas.dataset.building as BuildingType;
      const tier = Number(canvas.dataset.tier ?? 1);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const sprite = buildingSprite(type, tier, 0);
      const s = canvas.width;
      ctx.drawImage(sprite, 0, 0, 200, 200, s * 0.04, -s * 0.05, s * 0.92, s * 0.92);
    });
    root.querySelectorAll<HTMLCanvasElement>('canvas[data-hero]').forEach((canvas) => {
      const hero = (canvas.dataset.hero ?? 'knight') as keyof typeof HEROES;
      const skin = canvas.dataset.skin || null;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const eq = { ...this.save.hero.equipment };
      const sprite = heroSprite(hero, eq, skin, 0);
      ctx.drawImage(sprite, 0, 0, 96, 112, canvas.width * 0.06, canvas.height * 0.02, canvas.width * 0.88, canvas.height * 0.96);
    });
  }

  // ————— Actions —————
  private handleAction(action: string, arg: string, el: HTMLElement): void {
    const g = this.game;
    if (!g) return;
    const changeTab = (tab: string) => {
      this.activeTab = tab;
      this.detailBuilding = null;
      this.renderModal();
    };
    switch (action) {
      case 'tab':
        changeTab(arg);
        return;
      case 'close':
      case 'dismiss':
        this.closeModal();
        return;
      case 'resume':
        this.closeModal();
        return;
      case 'pause':
        this.showPause();
        return;
      case 'kingdom':
        this.openKingdom('base');
        return;
      case 'options':
        this.modalKind = 'kingdom';
        this.activeTab = 'options';
        this.renderModal();
        return;
      case 'next-wave':
        this.closeModal();
        if (this.modalKind === 'none') g.nextWave();
        return;
      case 'retry':
        this.closeModal();
        g.retryWave();
        return;
      case 'quit':
        this.closeModal();
        g.setWave(1);
        g.saveNow();
        this.toast(t('toast.saved'), 'info');
        return;
      case 'domain':
        setTrainingDomain(g, (arg === 'endurance' || arg === 'speed' ? arg : 'force') as TrainingDomain);
        this.modalKind = 'none';
        this.modalRoot.innerHTML = '';
        g.resumeGame();
        return;
      case 'wave':
        this.closeModal();
        g.setWave(Number(arg));
        return;
      case 'skill':
        g.useSkill(Number(arg));
        return;
      case 'dodge':
        g.tryDodge();
        return;
      case 'tutorial-skip':
        this.save.tutorial = 5;
        g.tutorialStep = 5;
        persistSave(this.save);
        this.updateTutorialCard();
        return;
      case 'dungeon-upgrade':
        if (upgradeDungeon(this.save)) {
          audio.play('upgrade');
          // G2 — the modal used to cover the camera immediately. Close it for
          // the 3 s survey, then reopen it when the shot ends or is skipped.
          this.closeModal();
          this.renderer?.playDonjonCinematic(() => {
            this.renderModal();
            this.syncHud(true);
          });
          g.afterDungeonUpgrade();
          this.syncHud(true);
        }
        return;
      case 'stat-buy':
        if (buyStat(this.save, arg as never)) {
          audio.play('click');
          g.refreshDerived();
          g.saveNow();
          this.syncHud(true);
          this.renderModal();
        }
        return;
      case 'equip-buy':
        if (buyEquip(this.save, arg as never)) {
          audio.play('upgrade');
          g.refreshDerived();
          g.saveNow();
          this.syncHud(true);
          this.renderModal();
        }
        return;
      case 'talent':
        if (spendTalent(this.save, arg)) {
          audio.play('click');
          g.refreshDerived();
          g.saveNow();
          this.renderModal();
        }
        return;
      case 'respec': {
        const refunded = respecTalents(this.save);
        if (refunded > 0) {
          g.refreshDerived();
          g.saveNow();
          this.toast(t('hero.respecDone', { n: refunded }), 'info');
          this.renderModal();
        }
        return;
      }
      case 'hero-switch':
        if (switchHero(this.save, arg as never)) {
          const previous = g.hero;
          g.refreshDerived();
          const next = g.makeHero();
          // Swapping the class rebuilds stats and the 3D model, never the
          // position: the hero must not jump back to the keep when the player
          // picks the archer or the mage.
          next.x = previous.x;
          next.y = previous.y;
          next.facing = previous.facing;
          g.hero = next;
          g.saveNow();
          audio.play('click');
          this.syncHud(true);
          this.renderModal();
        }
        return;
      case 'relic-equip': {
        const slots = Math.min(6, Math.max(3, 3 + Math.floor((this.save.dungeon - 1) / 3)));
        let index = this.save.hero.relics.findIndex((r, i) => i < slots && !r);
        if (index < 0) index = 0;
        if (equipRelic(this.save, arg, index)) {
          audio.play('coinBig');
          g.refreshDerived();
          g.saveNow();
          this.renderModal();
          this.syncHud(true);
        }
        return;
      }
      case 'relic-unequip':
        this.save.hero.relics[Number(arg)] = null;
        this.saveNowSafe();
        g.refreshDerived();
        this.renderModal();
        this.syncHud(true);
        return;
      case 'relic-unequip-id': {
        const idx = this.save.hero.relics.indexOf(arg);
        if (idx >= 0) this.save.hero.relics[idx] = null;
        this.saveNowSafe();
        g.refreshDerived();
        this.renderModal();
        this.syncHud(true);
        return;
      }
      case 'quest-claim': {
        const res = claimQuest(this.save, arg);
        if (res.coins || res.crowns) {
          audio.play('coinBig');
          this.toast(`+${fmt(res.coins)} ${icon('coin', 'ui-ico tiny')}${res.crowns ? ` · +${res.crowns} ${icon('crown', 'ui-ico tiny')}` : ''}`, 'gold');
        }
        this.saveNowSafe();
        this.renderModal();
        this.syncHud(true);
        return;
      }
      case 'daily-claim': {
        const reward = claimDaily(this.save, dailyToday());
        if (reward > 0) {
          audio.play('chest');
          this.toast(`+${fmt(reward)} ${icon('coin', 'ui-ico tiny')}`, 'gold');
        }
        this.saveNowSafe();
        this.renderModal();
        this.syncHud(true);
        return;
      }
      case 'crown-buy':
        if (buyCrownUpgrade(this.save, arg)) {
          audio.play('upgrade');
          g.refreshDerived();
          this.saveNowSafe();
          this.renderModal();
          this.syncHud(true);
        }
        return;
      case 'skin-buy':
        if (buySkin(this.save, arg)) {
          audio.play('chest');
          setSkin(this.save, arg);
          this.saveNowSafe();
          this.renderModal();
          this.syncHud(true);
        }
        return;
      case 'skin-wear':
        setSkin(this.save, this.save.prestige.activeSkin === arg ? null : arg);
        this.saveNowSafe();
        this.renderModal();
        this.syncHud(true);
        return;
      case 'prestige': {
        if (this.save.stats.bestWave < BALANCE.prestigeMinWave) return;
        if (!window.confirm(t('crown.confirm'))) return;
        const crowns = doPrestige(this.save);
        audio.play('victory');
        g.afterPrestige();
        this.toast(t('toast.prestige', { n: crowns }), 'gold');
        this.closeModal();
        this.syncHud(true);
        return;
      }
      case 'building':
        this.detailBuilding = this.detailBuilding === (arg as BuildingType) ? null : (arg as BuildingType);
        this.renderModal();
        return;
      case 'build':
        g.chooseBuild(arg as BuildingType);
        this.closeModal();
        return;
      case 'branch':
        if (this.branchSlot) g.chooseBranch(this.branchSlot.id, Number(arg));
        this.closeModal();
        return;
      case 'toggle-sound':
        this.save.settings.sound = (el as HTMLInputElement).checked;
        audio.setMuted(!this.save.settings.sound);
        if (this.save.settings.sound) {
          audio.init();
          audio.play('click');
        }
        this.saveNowSafe();
        return;
      case 'toggle-fx':
        this.save.settings.reducedFx = (el as HTMLInputElement).checked;
        g.applySettings();
        this.saveNowSafe();
        return;
      case 'toggle-vibration':
        this.save.settings.vibration = (el as HTMLInputElement).checked;
        this.saveNowSafe();
        return;
      case 'toggle-confirm':
        this.save.settings.confirmBuy = (el as HTMLInputElement).checked;
        this.saveNowSafe();
        return;
      case 'lang':
        this.save.settings.lang = arg === 'en' ? 'en' : 'fr';
        setLang(this.save.settings.lang);
        g.applySettings();
        this.saveNowSafe();
        this.rebuildI18n();
        return;
      case 'music-style':
        this.save.settings.musicStyle = arg === 'tambours' ? 'tambours' : arg === 'solennel' ? 'solennel' : 'menestrel';
        audio.setMusicStyle(this.save.settings.musicStyle);
        this.saveNowSafe();
        this.renderModal();
        return;
      case 'quality':
        this.save.settings.quality = arg === 'high' ? 'high' : arg === 'medium' ? 'medium' : arg === 'low' ? 'low' : 'auto';
        g.applySettings();
        this.saveNowSafe();
        this.renderModal();
        return;
      case 'fullscreen':
        this.toggleFullscreen();
        return;
      case 'export': {
        const code = exportCode(this.save);
        const area = document.getElementById('save-code') as HTMLTextAreaElement | null;
        if (area) {
          area.value = code;
          area.focus();
          area.select();
        }
        return;
      }
      case 'copy': {
        const area = document.getElementById('save-code') as HTMLTextAreaElement | null;
        if (area?.value) {
          void navigator.clipboard?.writeText(area.value).catch(() => undefined);
          this.toast(t('opt.copied'), 'good');
        }
        return;
      }
      case 'import': {
        const area = document.getElementById('save-code') as HTMLTextAreaElement | null;
        if (!area?.value) return;
        const imported = importCode(area.value);
        if (!imported) {
          this.toast(t('toast.importError'), 'bad');
          audio.play('error');
          return;
        }
        persistSave(imported);
        this.toast(t('toast.imported'), 'good');
        setTimeout(() => location.reload(), 500);
        return;
      }
      case 'reset':
        if (window.confirm(t('opt.resetConfirm'))) {
          resetSaveData();
          location.reload();
        }
        return;
      case 'offline-claim':
        this.offline = null;
        this.closeModal();
        this.syncHud(true);
        return;
      case 'debug-coins':
        this.save.coins += 1_000_000;
        this.save.stats.coinsEarned += 1_000_000;
        g.saveNow();
        this.syncHud(true);
        this.renderModal();
        return;
      case 'debug-crowns':
        this.save.crowns += 100;
        g.saveNow();
        this.renderModal();
        return;
      case 'debug-heal':
        g.hero.hp = g.hero.maxHp;
        g.donjonHp = g.donjonMax;
        g.saveNow();
        this.syncHud(true);
        return;
      case 'debug-skip':
        this.modalRoot.innerHTML = '';
        this.modalKind = 'none';
        g.paused = false;
        if (g.phase === 'prep') g.startWave();
        if (g.phase === 'wave') {
          g.enemies.length = 0;
          g.spawnQueue = [];
          g.spawnIndex = 0;
          g.completeWave();
        }
        return;
      default:
        return;
    }
  }

  private saveNowSafe(): void {
    if (this.game) this.game.saveNow();
    else persistSave(this.save);
  }

  private toggleFullscreen(): void {
    try {
      if (!document.fullscreenElement) {
        void document.documentElement.requestFullscreen?.();
        (screen.orientation as unknown as { lock?: (o: string) => Promise<void> })?.lock?.('portrait').catch(() => undefined);
      } else {
        void document.exitFullscreen?.();
      }
    } catch {
      /* ignore */
    }
  }

  // ————— GameHost implementation —————
  toast(message: string, kind: 'info' | 'good' | 'bad' | 'gold' = 'info'): void {
    this.toastEl.innerHTML = message;
    this.toastEl.className = `toast show ${kind}`;
    this.toastTimer = 2.8;
  }

  showReward(result: WaveResult): void {
    this.reward = result;
    this.autoTimer = 0;
    this.openModal('reward');
    this.renderModal();
  }

  /**
   * Level-up cards. They live above the canvas rather than in the sheet
   * system: the wave is frozen, and one tap resumes it with the power-up
   * already applied.
   */
  showCards(cards: LevelCard[], choose: (id: CardId) => void): void {
    const overlay = document.createElement('div');
    overlay.className = 'overlay cards-overlay';
    overlay.setAttribute('data-overlay', '1');
    const buttons = cards
      .map(
        (card, i) => `<button class="level-card" data-card="${card.id}" style="--i:${i}">
          <span class="level-card-ico">${icon(card.icon as never, 'ui-ico')}</span>
          <span class="level-card-kind" data-kind="${card.kind}">${esc(pick(CARD_KIND_LABEL[card.kind]) as string)}</span>
          <span class="level-card-name">${esc(pick(card.name) as string)}</span>
          <span class="level-card-desc">${esc(pick(card.desc) as string)}</span>
          <span class="level-card-key">${i + 1}</span>
        </button>`,
      )
      .join('');
    overlay.innerHTML = `<div class="card-row" role="dialog" aria-modal="true" aria-label="${esc(t('hero.level', { n: this.save.hero.level }))}">${buttons}</div>`;
    for (const btn of overlay.querySelectorAll<HTMLButtonElement>('[data-card]')) {
      btn.addEventListener('click', () => {
        overlay.remove();
        choose(btn.dataset.card as CardId);
      });
    }
    this.modalRoot.appendChild(overlay);
    audio.play('levelup');
  }

  /** Three-second wave report, no click required. */
  showWaveSummary(result: WaveResult): void {
    const el = document.createElement('div');
    el.className = 'wave-summary';
    el.innerHTML = `<div class="ws-title">VAGUE ${result.wave} REPOUSSÉE</div>
      <div class="ws-row"><span>${icon('skull', 'ui-ico tiny')} ${result.kills} tués</span><span>${icon('coin', 'ui-ico tiny')} +${fmt(result.reward + result.coinsCollected)}</span>${result.record ? '<span class="ws-record">RECORD</span>' : ''}</div>`;
    document.getElementById('app')?.appendChild(el);
    window.setTimeout(() => el.remove(), 2900);
  }

  showDefeat(tip: string): void {
    this.defeatTip = tip;
    this.openModal('defeat');
    this.renderModal();
  }

  showLevelUp(levels: number): void {
    const hero = pick(HEROES[this.save.hero.id].name);
    this.toast(`${icon('star', 'ui-ico tiny')} ${hero} · ${t('hero.level', { n: this.save.hero.level })}${levels > 1 ? ` (+${levels})` : ''} · ${t('hero.points', { n: this.save.hero.level })}`, 'gold');
    document.body.classList.remove('level-flash');
    void document.body.offsetWidth;
    document.body.classList.add('level-flash');
  }

  showRelic(id: string): void {
    const relic = RELICS.find((r) => r.id === id);
    if (!relic) return;
    const rank = this.save.relics[id] ?? 1;
    this.toast(rank > 1 ? t('toast.relicRank', { name: pick(relic.name), n: rank }) : t('toast.relic', { name: pick(relic.name) }), 'gold');
    audio.play('chest');
  }

  showBuildMenu(slot: SlotRuntime | null): void {
    if (!slot) {
      if (this.modalKind === 'build') this.closeModal();
      return;
    }
    this.buildSlot = slot;
    this.openModal('build');
    this.renderModal();
  }

  showBranchMenu(slot: SlotRuntime | null): void {
    if (!slot) {
      if (this.modalKind === 'branch') this.closeModal();
      return;
    }
    this.branchSlot = slot;
    this.openModal('branch');
    this.renderModal();
  }

  onTutorial(_step: number): void {
    this.updateTutorialCard();
  }

  refreshAll(): void {
    if (this.modalKind === 'kingdom') this.renderModal();
    this.skillSignature = '';
    this.syncHud(true);
  }

  showOffline(seconds: number, coins: number): void {
    if (coins <= 0) return;
    this.offline = { seconds, coins };
    this.openModal('offline');
    this.renderModal();
  }

  pushRewardAuto(): void {
    this.autoTimer = 0;
  }

  setWaveInfo(): void {
    this.syncHud(true);
  }

  get currentSkillCount(): number {
    return SKILLS.filter((s) => s.hero === this.save.hero.id && this.save.hero.level >= s.unlockLevel).length;
  }
}
