import { FLOWERS, GARDEN_CONFIG } from './config.js';
import { getFlowerGeometry } from './flowers.js';
import {
  formatCountdownToMidnight,
  getBloomedFlowers,
  getCurrentDayNumber,
  getNextAvailableUnbloomed,
  getNextLockedFlower,
  isFlowerAvailable,
  isFlowerBloomed,
  loadGardenState,
  resetGardenState,
  saveGardenState,
} from './garden.js';
import { AsciiCanvasRenderer, clamp, hash2, lerp } from './renderer.js';

// Meadow layout across the 9 flower spots (natural staggered garden depth)
const GARDEN_PLOTS = [
  { xFrac: 0.11, yFrac: 0.81, scale: 0.84, phase: 0.2 },
  { xFrac: 0.21, yFrac: 0.85, scale: 0.9, phase: 1.4 },
  { xFrac: 0.31, yFrac: 0.79, scale: 0.88, phase: 2.3 },
  { xFrac: 0.41, yFrac: 0.84, scale: 0.92, phase: 0.9 },
  { xFrac: 0.51, yFrac: 0.78, scale: 0.94, phase: 3.1 },
  { xFrac: 0.61, yFrac: 0.85, scale: 0.88, phase: 1.8 },
  { xFrac: 0.71, yFrac: 0.8, scale: 0.9, phase: 2.7 },
  { xFrac: 0.81, yFrac: 0.84, scale: 0.9, phase: 0.5 },
  { xFrac: 0.9, yFrac: 0.81, scale: 0.92, phase: 3.9 },
];

// Bouquet arrangement offsets when viewing all unlocked flowers together
const BOUQUET_OFFSETS = [
  { dx: 0, dy: 0, sc: 1.0, zOff: 2, phase: 0.0 },
  { dx: -16, dy: -2, sc: 0.88, zOff: 4, phase: 1.1 },
  { dx: 16, dy: -2, sc: 0.9, zOff: 3, phase: 2.2 },
  { dx: -24, dy: -6, sc: 0.86, zOff: 0, phase: 0.7 },
  { dx: 24, dy: -5, sc: 0.86, zOff: -1, phase: 1.9 },
  { dx: -9, dy: 3, sc: 0.84, zOff: 6, phase: 2.8 },
  { dx: 10, dy: 2, sc: 0.86, zOff: 5, phase: 3.4 },
  { dx: 0, dy: 6, sc: 0.82, zOff: 8, phase: 1.5 },
  { dx: -2, dy: -9, sc: 0.94, zOff: -3, phase: 2.5 },
];

const STAR_CHARS = ['.', '·', '+', '*'];

class ParticleSystem {
  constructor() {
    this.particles = [];
  }

  spawnBurst(col, row, kind = 'spark', count = 24) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 4 + Math.random() * 14;
      if (kind === 'rain') {
        this.particles.push({
          col: col + (Math.random() - 0.5) * 20,
          row: row - 18 - Math.random() * 14,
          vx: -1.5,
          vy: 18 + Math.random() * 10,
          life: 0,
          maxLife: 0.9 + Math.random() * 0.5,
          ch: Math.random() > 0.5 ? '|' : '/',
          r: 114,
          g: 239,
          b: 221,
          glow: 0.7,
        });
      } else if (kind === 'sun') {
        this.particles.push({
          col: col + (Math.random() - 0.5) * 16,
          row: row - 12 - Math.random() * 12,
          vx: (Math.random() - 0.5) * 6,
          vy: 4 + Math.random() * 8,
          life: 0,
          maxLife: 1.0 + Math.random() * 0.5,
          ch: Math.random() > 0.4 ? '*' : '✦',
          r: 255,
          g: 218,
          b: 92,
          glow: 0.95,
        });
      } else {
        this.particles.push({
          col,
          row: row - 6,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd * 0.65 - 4,
          life: 0,
          maxLife: 0.8 + Math.random() * 0.7,
          ch: Math.random() > 0.5 ? '✦' : '*',
          r: Math.random() > 0.4 ? 255 : 140,
          g: Math.random() > 0.4 ? 226 : 245,
          b: Math.random() > 0.4 ? 140 : 230,
          glow: 0.9,
        });
      }
    }
  }

  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.col += p.vx * dt;
      p.row += p.vy * dt;
    }
  }

  render(renderer) {
    for (const p of this.particles) {
      const fade = 1 - p.life / p.maxLife;
      renderer.plotCell(
        Math.round(p.col),
        Math.round(p.row),
        40,
        p.ch,
        p.r * fade,
        p.g * fade,
        p.b * fade,
        p.glow * fade
      );
    }
  }
}

class AsciiGardenApp {
  constructor() {
    this.state = loadGardenState();
    this.mode = 'garden'; // 'garden' | 'bouquet'
    this.activeFlowerId = null;
    this.growStep = 0; // 0: seed, 1: watered, 2: sunlit, 3: bloomed!
    this.studioDrawProgress = 1;
    this.studioDrawing = false;

    this.gardenDrawProgress = {}; // id -> 0..1 for newly bloomed animations in garden
    this.pointer = { x: 0.5, y: 0.5, active: false };
    this.time = 0;
    this.lastTs = performance.now();

    this.sceneParticles = new ParticleSystem();
    this.studioParticles = new ParticleSystem();

    this.stars = this.createStars(95);
    this.fireflies = this.createFireflies(18);
    this.sakuraPetals = this.createFallingPetals(22);

    this.bindDom();
    this.applyConfig();
    this.checkUrlParams();
    this.syncUI();

    this.sceneRenderer = new AsciiCanvasRenderer(this.el.sceneCanvas, {
      targetCols: 174,
      minCellW: 5.0,
      maxCellW: 8.2,
    });
    this.studioRenderer = new AsciiCanvasRenderer(this.el.studioCanvas, {
      targetCols: 148,
      minCellW: 4.4,
      maxCellW: 7.4,
    });

    window.addEventListener('resize', () => this.handleResize());
    this.handleResize();
    requestAnimationFrame((ts) => this.loop(ts));
  }

  createStars(n) {
    const arr = [];
    for (let i = 0; i < n; i++) {
      arr.push({
        xFrac: hash2(i, 11),
        yFrac: hash2(i, 23) * 0.62,
        phase: hash2(i, 37) * Math.PI * 2,
        speed: 0.8 + hash2(i, 41) * 1.8,
        ch: STAR_CHARS[i % STAR_CHARS.length],
      });
    }
    return arr;
  }

  createFireflies(n) {
    const arr = [];
    for (let i = 0; i < n; i++) {
      arr.push({
        xFrac: 0.08 + hash2(i, 53) * 0.84,
        yFrac: 0.25 + hash2(i, 61) * 0.55,
        phase: hash2(i, 71) * Math.PI * 2,
        speed: 0.35 + hash2(i, 83) * 0.45,
      });
    }
    return arr;
  }

  createFallingPetals(n) {
    const arr = [];
    for (let i = 0; i < n; i++) {
      arr.push({
        xFrac: hash2(i, 101),
        yFrac: hash2(i, 107),
        speedY: 0.03 + hash2(i, 113) * 0.04,
        phase: hash2(i, 127) * Math.PI * 2,
      });
    }
    return arr;
  }

  bindDom() {
    this.el = {
      sceneCanvas: document.getElementById('scene-canvas'),
      studioCanvas: document.getElementById('studio-canvas'),
      gardenOverlay: document.getElementById('garden-overlay'),
      hudGardenName: document.getElementById('hud-garden-name'),
      hudDay: document.getElementById('hud-day'),
      hudProgressBar: document.getElementById('hud-progress-bar'),
      hudDew: document.getElementById('hud-dew'),
      heroTitleWrap: document.getElementById('hero-title-wrap'),
      heroDedication: document.getElementById('hero-dedication'),
      heroTitle: document.getElementById('hero-title'),
      heroSubtitle: document.getElementById('hero-subtitle'),
      dailyBannerText: document.getElementById('daily-banner-text'),
      dailyBannerActions: document.getElementById('daily-banner-actions'),
      countdownPill: document.getElementById('countdown-pill'),
      btnModeGarden: document.getElementById('btn-mode-garden'),
      btnModeBouquet: document.getElementById('btn-mode-bouquet'),
      btnAlbum: document.getElementById('btn-album'),

      studioModal: document.getElementById('studio-modal'),
      studioStageBadge: document.getElementById('studio-stage-badge'),
      studioDayTag: document.getElementById('studio-day-tag'),
      studioName: document.getElementById('studio-name'),
      studioLatin: document.getElementById('studio-latin'),
      studioGrowBox: document.getElementById('studio-grow-box'),
      growPromptText: document.getElementById('grow-prompt-text'),
      growMeterBar: document.getElementById('grow-meter-bar'),
      growMeterLabel: document.getElementById('grow-meter-label'),
      btnNurture: document.getElementById('btn-nurture'),
      studioInfoBox: document.getElementById('studio-info-box'),
      studioMeaning: document.getElementById('studio-meaning'),
      studioNote: document.getElementById('studio-note'),
      btnRedraw: document.getElementById('btn-redraw'),
      btnSparkle: document.getElementById('btn-sparkle'),
      btnPrevFlower: document.getElementById('btn-prev-flower'),
      btnNextFlower: document.getElementById('btn-next-flower'),
      btnBackGarden: document.getElementById('btn-back-garden'),
      btnCloseStudio: document.getElementById('btn-close-studio'),

      albumModal: document.getElementById('album-modal'),
      albumGrid: document.getElementById('album-grid'),
      btnCloseAlbum: document.getElementById('btn-close-album'),

      previewBar: document.getElementById('preview-bar'),
      btnPreviewUnlockAll: document.getElementById('btn-preview-unlock-all'),
      btnPreviewNextDay: document.getElementById('btn-preview-next-day'),
      btnPreviewReset: document.getElementById('btn-preview-reset'),
      btnPreviewHide: document.getElementById('btn-preview-hide'),
    };

    this.el.btnModeGarden.addEventListener('click', () => this.setMode('garden'));
    this.el.btnModeBouquet.addEventListener('click', () => this.setMode('bouquet'));
    this.el.btnAlbum.addEventListener('click', () => this.openAlbum());
    this.el.btnCloseAlbum.addEventListener('click', () => this.closeAlbum());

    this.el.btnCloseStudio.addEventListener('click', () => this.closeStudio());
    this.el.btnBackGarden.addEventListener('click', () => this.closeStudio());
    this.el.btnNurture.addEventListener('click', () => this.advanceGrowth());
    this.el.btnRedraw.addEventListener('click', () => this.replayStudioDrawing());
    this.el.btnSparkle.addEventListener('click', () => this.sparkleInStudio());
    this.el.btnPrevFlower.addEventListener('click', () => this.stepStudioFlower(-1));
    this.el.btnNextFlower.addEventListener('click', () => this.stepStudioFlower(1));

    // Preview / Debug bar
    this.el.btnPreviewUnlockAll.addEventListener('click', () => {
      this.state.previewUnlockAll = true;
      for (const f of FLOWERS) {
        this.state.bloomed[f.id] = true;
        this.gardenDrawProgress[f.id] = 1;
      }
      saveGardenState(this.state);
      this.syncUI();
    });
    this.el.btnPreviewNextDay.addEventListener('click', () => {
      this.state.previewExtraDays = (this.state.previewExtraDays || 0) + 1;
      saveGardenState(this.state);
      this.syncUI();
    });
    this.el.btnPreviewReset.addEventListener('click', () => {
      this.state = resetGardenState();
      this.gardenDrawProgress = {};
      this.closeStudio();
      this.syncUI();
    });
    this.el.btnPreviewHide.addEventListener('click', () => {
      this.el.previewBar.classList.add('hidden');
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        this.closeStudio();
        this.closeAlbum();
      } else if (e.shiftKey && (e.key === 'P' || e.key === 'p' || e.key === 'З' || e.key === 'з')) {
        this.el.previewBar.classList.toggle('hidden');
      }
    });

    window.addEventListener('pointermove', (e) => {
      this.pointer.x = e.clientX / Math.max(1, window.innerWidth);
      this.pointer.y = e.clientY / Math.max(1, window.innerHeight);
      this.pointer.active = true;
    });
  }

  applyConfig() {
    this.el.hudGardenName.textContent = GARDEN_CONFIG.gardenBadge || 'ASCII_GARDEN';
    this.el.heroTitle.innerHTML = GARDEN_CONFIG.heroTitleHtml;
    this.el.heroSubtitle.textContent = GARDEN_CONFIG.heroSubtitle;
  }

  checkUrlParams() {
    const params = new URLSearchParams(window.location.search);
    const forName = params.get('for');
    const nameToUse = forName || GARDEN_CONFIG.recipientName;
    if (nameToUse) {
      this.el.heroDedication.textContent = `ДЛЯ ${nameToUse.toUpperCase()}`;
    } else {
      this.el.heroDedication.textContent = '';
    }

    if (params.get('preview') === '1' || params.get('unlock') === 'all') {
      this.el.previewBar.classList.remove('hidden');
    }
  }

  handleResize() {
    this.sceneRenderer.resize();
    if (!this.el.studioModal.classList.contains('hidden')) {
      this.studioRenderer.resize();
    }
    this.renderGardenHotspots();
  }

  setMode(mode) {
    this.mode = mode;
    this.el.btnModeGarden.classList.toggle('is-active', mode === 'garden');
    this.el.btnModeBouquet.classList.toggle('is-active', mode === 'bouquet');
    this.el.gardenOverlay.style.display = mode === 'garden' ? 'block' : 'none';
  }

  syncUI() {
    const dayNum = getCurrentDayNumber(this.state);
    const bloomed = getBloomedFlowers(this.state);
    const bloomedCount = bloomed.length;

    this.el.hudDay.textContent = `День ${dayNum} / ${FLOWERS.length}`;
    const bar = '●'.repeat(bloomedCount) + '○'.repeat(FLOWERS.length - bloomedCount);
    this.el.hudProgressBar.textContent = `${bar} ${bloomedCount}/${FLOWERS.length}`;
    this.el.hudDew.textContent = `~ ${this.state.dew || 0} росы`;

    const nextToPlant = getNextAvailableUnbloomed(this.state);
    const nextLocked = getNextLockedFlower(this.state);

    this.el.dailyBannerActions.innerHTML = '';

    if (nextToPlant) {
      this.el.dailyBannerText.innerHTML = `Сегодняшний цветок готов к посадке: <strong>День ${nextToPlant.day} — ${nextToPlant.name}</strong>`;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ascii-btn primary-btn';
      btn.textContent = `✿ Посадить: ${nextToPlant.name}`;
      btn.addEventListener('click', () => this.openStudio(nextToPlant.id));
      this.el.dailyBannerActions.appendChild(btn);
    } else if (bloomedCount < FLOWERS.length) {
      this.el.dailyBannerText.innerHTML = `Все доступные на сегодня цветы уже расцвели. Завтра раскроется <strong>${nextLocked ? nextLocked.name : 'новый цветок'}</strong>!`;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ascii-btn';
      btn.textContent = '❀ Смотреть букет';
      btn.addEventListener('click', () => this.setMode('bouquet'));
      this.el.dailyBannerActions.appendChild(btn);
    } else {
      this.el.dailyBannerText.innerHTML = `Весь сад расцвёл! Собрано <strong>${FLOWERS.length} из ${FLOWERS.length}</strong> цветов в твоей коллекции.`;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ascii-btn primary-btn';
      btn.textContent = '❀ Полный букет';
      btn.addEventListener('click', () => this.setMode('bouquet'));
      this.el.dailyBannerActions.appendChild(btn);
    }

    if (nextLocked) {
      this.el.countdownPill.textContent = `Следующий цветок (День ${nextLocked.day}: ${nextLocked.name}) откроется через ${formatCountdownToMidnight()}`;
    } else {
      this.el.countdownPill.textContent = 'Все дни сада открыты ✦';
    }

    this.renderGardenHotspots();
  }

  renderGardenHotspots() {
    const overlay = this.el.gardenOverlay;
    overlay.innerHTML = '';

    FLOWERS.forEach((flower, idx) => {
      const plot = GARDEN_PLOTS[idx];
      const available = isFlowerAvailable(flower, this.state);
      const bloomed = isFlowerBloomed(flower.id, this.state);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'plot-hotspot';
      btn.style.left = `${plot.xFrac * 100}%`;
      btn.style.top = `${plot.yFrac * 100}%`;

      if (bloomed) {
        btn.classList.add('is-bloomed');
        btn.innerHTML = `<span class="plot-badge" style="border-color:${flower.accent}66">✿ ${flower.name}</span>`;
        btn.addEventListener('click', () => this.openStudio(flower.id));
      } else if (available) {
        btn.classList.add('is-ready');
        btn.innerHTML = `<span class="plot-badge">✦ Посадить · День ${flower.day}</span>`;
        btn.addEventListener('click', () => this.openStudio(flower.id));
      } else {
        btn.classList.add('is-locked');
        btn.innerHTML = `<span class="plot-badge">День ${flower.day}</span>`;
        btn.title = `Откроется на День ${flower.day}: ${flower.name}`;
      }

      overlay.appendChild(btn);
    });
  }

  openStudio(flowerId) {
    const flower = FLOWERS.find((f) => f.id === flowerId);
    if (!flower) return;
    this.activeFlowerId = flowerId;

    this.el.studioModal.classList.remove('hidden');
    this.studioRenderer.resize();

    this.el.studioDayTag.textContent = `ДЕНЬ ${String(flower.day).padStart(2, '0')} / ${String(FLOWERS.length).padStart(2, '0')}`;
    this.el.studioName.textContent = flower.name;
    this.el.studioLatin.textContent = flower.latin;
    this.el.studioMeaning.textContent = flower.meaning;
    this.el.studioNote.textContent = `«${flower.note}»`;

    const bloomed = isFlowerBloomed(flower.id, this.state);
    if (bloomed) {
      this.growStep = 3;
      this.el.studioGrowBox.classList.add('hidden');
      this.el.studioInfoBox.classList.remove('hidden');
      this.el.btnRedraw.disabled = false;
      this.el.btnSparkle.disabled = false;
      this.replayStudioDrawing();
    } else {
      this.growStep = 0;
      this.studioDrawProgress = 0;
      this.studioDrawing = false;
      this.el.studioGrowBox.classList.remove('hidden');
      this.el.studioInfoBox.classList.add('hidden');
      this.el.btnRedraw.disabled = true;
      this.el.btnSparkle.disabled = true;
      this.updateGrowBoxUI();
    }

    this.updateStudioNavButtons();
  }

  closeStudio() {
    this.el.studioModal.classList.add('hidden');
    this.activeFlowerId = null;
    this.studioDrawing = false;
  }

  updateStudioNavButtons() {
    const idx = FLOWERS.findIndex((f) => f.id === this.activeFlowerId);
    const prev = idx > 0 ? FLOWERS[idx - 1] : null;
    const next = idx < FLOWERS.length - 1 ? FLOWERS[idx + 1] : null;
    this.el.btnPrevFlower.disabled = !prev || !isFlowerAvailable(prev, this.state);
    this.el.btnNextFlower.disabled = !next || !isFlowerAvailable(next, this.state);
  }

  stepStudioFlower(delta) {
    const idx = FLOWERS.findIndex((f) => f.id === this.activeFlowerId);
    const target = FLOWERS[idx + delta];
    if (target && isFlowerAvailable(target, this.state)) {
      this.openStudio(target.id);
    }
  }

  updateGrowBoxUI() {
    const stages = [
      {
        prompt: 'Семя ждёт первой капли утренней росы.',
        bar: '○○○○○○○○○○',
        pct: '0%',
        btn: '~ Полить росой',
        badge: 'Стадия: семя в земле',
      },
      {
        prompt: 'Показался нежный зелёный росток! Теперь ему нужен солнечный свет.',
        bar: '●●●○○○○○○○',
        pct: '33%',
        btn: '☀ Дать солнечного света',
        badge: 'Стадия: зелёный росток',
      },
      {
        prompt: 'Сформировался бутон! Нажми, чтобы цветок постепенно распустился.',
        bar: '●●●●●●●○○○',
        pct: '66%',
        btn: '✦ Расцвести ✦',
        badge: 'Стадия: бутон готов',
      },
    ];
    const st = stages[clamp(this.growStep, 0, 2)];
    this.el.growPromptText.textContent = st.prompt;
    this.el.growMeterBar.textContent = st.bar;
    this.el.growMeterLabel.textContent = st.pct;
    this.el.btnNurture.textContent = st.btn;
    this.el.studioStageBadge.textContent = st.badge;
  }

  advanceGrowth() {
    if (!this.activeFlowerId) return;
    const midCol = this.studioRenderer.cols * 0.5;
    const baseRow = this.studioRenderer.rows * 0.84;

    if (this.growStep === 0) {
      this.growStep = 1;
      this.studioParticles.spawnBurst(midCol, baseRow, 'rain', 34);
      this.updateGrowBoxUI();
      return;
    }

    if (this.growStep === 1) {
      this.growStep = 2;
      this.studioParticles.spawnBurst(midCol, baseRow, 'sun', 32);
      this.updateGrowBoxUI();
      return;
    }

    if (this.growStep === 2) {
      this.growStep = 3;
      this.state.bloomed[this.activeFlowerId] = true;
      this.state.dew = (this.state.dew || 0) + 3;
      this.gardenDrawProgress[this.activeFlowerId] = 0;
      saveGardenState(this.state);

      this.el.studioGrowBox.classList.add('hidden');
      this.el.studioInfoBox.classList.remove('hidden');
      this.el.btnRedraw.disabled = false;
      this.el.btnSparkle.disabled = false;

      this.studioParticles.spawnBurst(midCol, baseRow * 0.62, 'spark', 42);
      this.replayStudioDrawing();
      this.syncUI();
    }
  }

  replayStudioDrawing() {
    this.studioDrawProgress = 0.01;
    this.studioDrawing = true;
    this.el.studioStageBadge.textContent = 'Рисуется в ASCII...';
  }

  sparkleInStudio() {
    if (!this.activeFlowerId) return;
    this.state.dew = (this.state.dew || 0) + 1;
    saveGardenState(this.state);
    this.syncUI();
    this.studioParticles.spawnBurst(this.studioRenderer.cols * 0.5, this.studioRenderer.rows * 0.52, 'rain', 28);
    this.studioParticles.spawnBurst(this.studioRenderer.cols * 0.5, this.studioRenderer.rows * 0.48, 'spark', 20);
  }

  openAlbum() {
    this.el.albumGrid.innerHTML = '';
    const curDay = getCurrentDayNumber(this.state);

    for (const flower of FLOWERS) {
      const avail = isFlowerAvailable(flower, this.state);
      const bloomed = isFlowerBloomed(flower.id, this.state);
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'album-card';
      if (!avail) card.classList.add('is-locked');

      let statusText = '';
      if (bloomed) {
        statusText = `<span style="color:${flower.accent}">✿ Расцвёл в саду</span>`;
      } else if (avail) {
        statusText = '<span style="color:#ffd166">✦ Готов к посадке сегодня</span>';
      } else {
        const daysWait = flower.day - curDay;
        statusText = `<span>Откроется через ${daysWait} дн.</span>`;
      }

      card.innerHTML = `
        <div class="album-card-top">
          <span>ДЕНЬ ${String(flower.day).padStart(2, '0')}</span>
          <span>${bloomed ? '★' : avail ? '○' : '·'}</span>
        </div>
        <div class="album-card-name">${avail ? flower.name : '???'}</div>
        <div class="album-card-latin">${avail ? flower.latin : 'Нераскрытое семя'}</div>
        <div class="album-card-status">${statusText}</div>
      `;

      if (avail) {
        card.addEventListener('click', () => {
          this.closeAlbum();
          this.openStudio(flower.id);
        });
      }
      this.el.albumGrid.appendChild(card);
    }

    this.el.albumModal.classList.remove('hidden');
  }

  closeAlbum() {
    this.el.albumModal.classList.add('hidden');
  }

  // ---------- RENDERING SCENES ----------

  renderNightSky(renderer) {
    const { cols, rows } = renderer;

    // Twinkling stars
    for (const s of this.stars) {
      const col = Math.floor(s.xFrac * cols);
      const row = Math.floor(s.yFrac * rows);
      const tw = 0.22 + 0.78 * (0.5 + 0.5 * Math.sin(this.time * s.speed + s.phase));
      const v = Math.round(55 + 145 * tw);
      renderer.plotCell(col, row, -100, s.ch, v, v, Math.min(255, v + 35), tw * 0.25);
    }

    // Subtle ASCII crescent moon in upper-right sky
    const mx = Math.floor(cols * 0.88);
    const my = Math.floor(rows * 0.16);
    const moonArt = ['  _.._', ' .\'  /', ':   (', ' `._.\\'];
    for (let r = 0; r < moonArt.length; r++) {
      const line = moonArt[r];
      for (let c = 0; c < line.length; c++) {
        const ch = line[c];
        if (ch !== ' ') {
          renderer.plotCell(mx + c, my + r, -90, ch, 245, 232, 185, 0.55);
        }
      }
    }

    // Gentle fireflies attracted subtly to pointer
    for (const ff of this.fireflies) {
      const driftX = Math.sin(this.time * ff.speed + ff.phase) * 0.04;
      const driftY = Math.cos(this.time * ff.speed * 1.3 + ff.phase) * 0.03;
      let fx = ff.xFrac + driftX;
      let fy = ff.yFrac + driftY;

      if (this.pointer.active) {
        const dx = this.pointer.x - fx;
        const dy = this.pointer.y - fy;
        const dist = Math.hypot(dx, dy);
        if (dist < 0.28) {
          fx += dx * 0.14;
          fy += dy * 0.14;
        }
      }

      const col = Math.round(fx * cols);
      const row = Math.round(fy * rows);
      const pulse = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(this.time * 2.4 + ff.phase));
      renderer.plotCell(
        col,
        row,
        25,
        pulse > 0.72 ? '✦' : '*',
        255 * pulse,
        228 * pulse,
        118 * pulse,
        0.9 * pulse
      );
    }

    // Falling sakura petals once Sakura is bloomed
    if (isFlowerBloomed('sakura', this.state)) {
      for (const pt of this.sakuraPetals) {
        const y = (pt.yFrac + this.time * pt.speedY) % 0.9;
        const x = (pt.xFrac + Math.sin(this.time * 1.1 + pt.phase) * 0.035 + this.time * 0.012) % 1;
        const col = Math.round(x * cols);
        const row = Math.round(y * rows);
        renderer.plotCell(col, row, 22, '*', 255, 178, 206, 0.55);
      }
    }
  }

  renderGardenGround(renderer) {
    const { cols, rows } = renderer;
    const baseRow = Math.floor(rows * 0.82);

    for (let c = 0; c < cols; c++) {
      const hill = Math.round(Math.sin(c * 0.065) * 1.4 + Math.cos(c * 0.15) * 0.6);
      const groundTop = baseRow + hill;

      // Swaying grass blades along meadow ridge
      if (hash2(c, 3) > 0.36) {
        const sway = Math.sin(this.time * 1.7 + c * 0.22);
        const blade = sway > 0.3 ? '/' : sway < -0.3 ? '\\' : '|';
        const gCol = 72 + Math.round(hash2(c, 7) * 58);
        renderer.plotCell(c, groundTop - 1, -18, blade, 28, gCol, 42, 0.08);
      }

      for (let r = groundTop; r < rows; r++) {
        const depth = (r - groundTop) / Math.max(1, rows - groundTop);
        const h = hash2(c, r);
        let ch = '.';
        if (depth < 0.18) ch = h > 0.5 ? ',' : '~';
        else if (depth < 0.5) ch = h > 0.65 ? '-' : '.';
        else ch = h > 0.8 ? ':' : ' ';

        const fade = 1 - depth * 0.72;
        if (ch !== ' ') {
          renderer.plotCell(c, r, -20, ch, 26 * fade, 74 * fade, 40 * fade, 0.02);
        }
      }
    }
  }

  renderPlotMarker(renderer, col, row, stateKind, accentHex) {
    if (stateKind === 'locked') {
      const pulse = 0.25 + 0.25 * Math.sin(this.time * 1.8 + col * 0.1);
      renderer.plotCell(col, row - 1, 5, '·', 140 * pulse, 155 * pulse, 195 * pulse, 0.2);
      renderer.plotCell(col - 1, row, 5, '.', 110 * pulse, 120 * pulse, 160 * pulse, 0.1);
      renderer.plotCell(col + 1, row, 5, '.', 110 * pulse, 120 * pulse, 160 * pulse, 0.1);
      return;
    }

    if (stateKind === 'ready') {
      const pulse = 0.65 + 0.35 * Math.sin(this.time * 3.2 + col * 0.15);
      // Glowing little ASCII sprout inviting click
      renderer.plotCell(col, row, 8, 'o', 255 * pulse, 215 * pulse, 100 * pulse, 0.9);
      renderer.plotCell(col - 1, row, 8, '(', 180 * pulse, 240 * pulse, 200 * pulse, 0.5);
      renderer.plotCell(col + 1, row, 8, ')', 180 * pulse, 240 * pulse, 200 * pulse, 0.5);
      renderer.plotCell(col, row - 1, 8, '|', 110 * pulse, 220 * pulse, 125 * pulse, 0.6);
      renderer.plotCell(col - 1, row - 2, 8, '\\', 130 * pulse, 235 * pulse, 130 * pulse, 0.7);
      renderer.plotCell(col + 1, row - 2, 8, '/', 130 * pulse, 235 * pulse, 130 * pulse, 0.7);
      renderer.plotCell(col, row - 3, 10, '✦', 255 * pulse, 228 * pulse, 120 * pulse, 0.95);
      return;
    }
    void accentHex;
  }

  renderMainScene(dt) {
    const r = this.sceneRenderer;
    r.clearGrid();
    this.renderNightSky(r);

    const { cols, rows } = r;

    if (this.mode === 'garden') {
      this.renderGardenGround(r);
      const scaleFactor = clamp(cols / 165, 0.55, 1.1);

      FLOWERS.forEach((flower, idx) => {
        const plot = GARDEN_PLOTS[idx];
        const col = Math.round(plot.xFrac * cols);
        const row = Math.round(plot.yFrac * rows);
        const available = isFlowerAvailable(flower, this.state);
        const bloomed = isFlowerBloomed(flower.id, this.state);

        if (bloomed) {
          if (this.gardenDrawProgress[flower.id] === undefined) {
            this.gardenDrawProgress[flower.id] = 1;
          } else if (this.gardenDrawProgress[flower.id] < 1) {
            this.gardenDrawProgress[flower.id] = Math.min(1, this.gardenDrawProgress[flower.id] + dt * 0.25);
          }
          const pts = getFlowerGeometry(flower.id, 'garden');
          r.projectPoints(pts, {
            anchorCol: col,
            anchorRow: row,
            scale: plot.scale * scaleFactor,
            time: this.time,
            drawProgress: this.gardenDrawProgress[flower.id],
            windPhase: plot.phase,
            windAmp: 0.95,
          });
        } else if (available) {
          this.renderPlotMarker(r, col, row, 'ready', flower.accent);
        } else {
          this.renderPlotMarker(r, col, row, 'locked', flower.accent);
        }
      });
    } else {
      // Bouquet Mode: gather all bloomed flowers into one luminous central bouquet
      const bloomed = getBloomedFlowers(this.state);
      const list = bloomed.length > 0 ? bloomed : [FLOWERS[0]];
      const baseCol = Math.round(cols * 0.5);
      const baseRow = Math.round(rows * 0.86);
      const scaleFactor = clamp(Math.min(cols / 145, rows / 68), 0.62, 1.18);

      list.forEach((flower, idx) => {
        const cfg = BOUQUET_OFFSETS[idx % BOUQUET_OFFSETS.length];
        const pts = getFlowerGeometry(flower.id, 'studio');
        r.projectPoints(pts, {
          anchorCol: baseCol + cfg.dx * scaleFactor,
          anchorRow: baseRow + cfg.dy * scaleFactor * 0.55,
          scale: cfg.sc * scaleFactor,
          time: this.time,
          drawProgress: bloomed.length > 0 ? 1 : 0.45,
          windPhase: cfg.phase,
          windAmp: 0.75,
        });
      });
    }

    this.sceneParticles.update(dt);
    this.sceneParticles.render(r);
    r.flush();
  }

  renderStudioScene(dt) {
    if (!this.activeFlowerId || this.el.studioModal.classList.contains('hidden')) return;
    const r = this.studioRenderer;
    r.clearGrid();

    const { cols, rows } = r;
    const centerCol = Math.round(cols * 0.5);
    const baseRow = Math.round(rows * 0.88);

    // Subtle starry background inside studio
    for (let i = 0; i < 30; i++) {
      const sc = Math.floor(hash2(i, 201) * cols);
      const sr = Math.floor(hash2(i, 211) * rows * 0.8);
      const tw = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(this.time * 1.4 + i));
      r.plotCell(sc, sr, -80, '.', 120 * tw, 125 * tw, 160 * tw, 0.15 * tw);
    }

    // Soil line
    for (let dx = -16; dx <= 16; dx++) {
      const fade = 1 - Math.abs(dx) / 17;
      r.plotCell(centerCol + dx, baseRow + 1, -10, dx % 2 === 0 ? '~' : '-', 42 * fade, 95 * fade, 54 * fade, 0.08);
    }

    if (this.growStep < 3) {
      // Interactive seedling stages before blooming!
      if (this.growStep === 0) {
        const p = 0.75 + 0.25 * Math.sin(this.time * 3);
        r.plotCell(centerCol - 1, baseRow, 5, '(', 180 * p, 160 * p, 110 * p, 0.4);
        r.plotCell(centerCol, baseRow, 5, 'o', 255 * p, 218 * p, 110 * p, 0.9);
        r.plotCell(centerCol + 1, baseRow, 5, ')', 180 * p, 160 * p, 110 * p, 0.4);
      } else if (this.growStep === 1) {
        const stem = [
          [0, 0, '|'],
          [0, -1, '|'],
          [0, -2, '|'],
          [-1, -3, '\\'],
          [1, -3, '/'],
          [-2, -4, '~'],
          [2, -4, '~'],
        ];
        stem.forEach(([ox, oy, ch]) => {
          r.plotCell(centerCol + ox, baseRow + oy, 6, ch, 86, 205, 108, 0.55);
        });
      } else if (this.growStep === 2) {
        const bud = [
          [0, 0, '|'],
          [0, -1, '|'],
          [0, -2, '|'],
          [-1, -2, '\\'],
          [1, -2, '/'],
          [0, -3, '|'],
          [-2, -4, '~'],
          [2, -4, '~'],
          [0, -4, '#'],
          [-1, -5, '('],
          [0, -5, '@'],
          [1, -5, ')'],
          [0, -6, '*'],
        ];
        bud.forEach(([ox, oy, ch], idx) => {
          const isHead = idx >= 8;
          r.plotCell(
            centerCol + ox,
            baseRow + oy,
            7,
            ch,
            isHead ? 255 : 88,
            isHead ? 158 : 196,
            isHead ? 196 : 102,
            isHead ? 0.9 : 0.45
          );
        });
      }
    } else {
      if (this.studioDrawing) {
        // Gradual drawing from 0 -> 1 over ~4.8 seconds
        this.studioDrawProgress = Math.min(1, this.studioDrawProgress + dt * 0.21);
        const pct = Math.round(this.studioDrawProgress * 100);
        if (this.studioDrawProgress >= 1) {
          this.studioDrawing = false;
          this.el.studioStageBadge.textContent = '✿ Цветение завершено';
        } else {
          this.el.studioStageBadge.textContent = `Рисуется в ASCII... ${pct}%`;
        }
      }

      const pts = getFlowerGeometry(this.activeFlowerId, 'studio');
      const aspectY = r.cellW / r.cellH;
      const fitHeight = (rows * 0.8) / (56 * aspectY);
      const fitWidth = cols / 58;
      const scaleFactor = clamp(Math.min(fitHeight, fitWidth), 0.85, 2.05);
      r.projectPoints(pts, {
        anchorCol: centerCol,
        anchorRow: baseRow,
        scale: scaleFactor,
        time: this.time,
        drawProgress: this.studioDrawProgress,
        windPhase: 0.4,
        windAmp: 0.85,
      });
    }

    this.studioParticles.update(dt);
    this.studioParticles.render(r);
    r.flush();
  }

  loop(ts) {
    const dt = clamp((ts - this.lastTs) / 1000, 0.001, 0.06);
    this.lastTs = ts;
    this.time += dt;

    this.renderMainScene(dt);
    this.renderStudioScene(dt);

    requestAnimationFrame((nextTs) => this.loop(nextTs));
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new AsciiGardenApp();
});
