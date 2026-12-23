(() => {
  'use strict';

  const EDITIONS =
    window.GAME_EDITIONS && typeof window.GAME_EDITIONS === 'object'
      ? window.GAME_EDITIONS
      : {
          natal: {
            id: 'natal',
            name: 'Especial Natal',
            shortName: 'Especial Natal',
            subtitle: 'Especial Natal · 20 Sons Misteriosos',
            description:
              'Reúna a família junto à lareira, ouça cada som misterioso, desvende até 3 dicas progressivas antes de o temporizador terminar e revele a resposta e a sua história.',
            summaryBadge: 'Feliz Natal',
            summaryDesc:
              'Percorreu todas as 20 rondas sonoras deste Especial de Natal. Clique em qualquer ronda abaixo para rever a explicação ou voltar a ouvir o som.',
            audioDir: './audio',
            theme: 'natal',
            showSnow: true,
            rounds: Array.isArray(window.NATAL_ROUNDS) ? window.NATAL_ROUNDS : []
          }
        };

  const EMBEDDED_AUDIO_BY_EDITION =
    window.EMBEDDED_AUDIO_BY_EDITION && typeof window.EMBEDDED_AUDIO_BY_EDITION === 'object'
      ? window.EMBEDDED_AUDIO_BY_EDITION
      : window.EMBEDDED_AUDIO && typeof window.EMBEDDED_AUDIO === 'object'
        ? { natal: window.EMBEDDED_AUDIO }
        : {};

  function resolveInitialEditionId() {
    try {
      const param = new URLSearchParams(window.location.search).get('edicao');
      if (param && EDITIONS[param]) return param;
    } catch (_) {
      // Ignorar se URLSearchParams não estiver disponível
    }
    if (EDITIONS['dia-a-dia']) return 'dia-a-dia';
    return Object.keys(EDITIONS)[0];
  }

  const RING_CIRCUMFERENCE = 2 * Math.PI * 52;
  const PROBE_TIMEOUT_MS = 3000;
  const VIZ_BAR_COUNT = 20;

  // Preferência de movimento reduzido
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  // Estado central da aplicação
  const state = {
    editionId: resolveInitialEditionId(),
    view: 'start', // 'start' | 'game' | 'summary'
    order: [], // índices em currentRounds()
    currentPos: 0, // posição em `order`
    step: 1, // 1 = ouvir + dicas | 2 = revelar + explicação

    // Configurações escolhidas no início
    timerDuration: 30, // segundos; 0 = sem limite
    orderMode: 'sequential', // 'sequential' | 'shuffle'
    hintMode: 'manual', // 'manual' | 'auto'

    // Progresso por edição -> Map(roundId -> progresso)
    progressByEdition: new Map(),

    // Estado dos áudios por edição -> Map(roundId -> info)
    audioStatusByEdition: new Map(),
    probeRunId: 0,

    // Temporizador drift-free
    timerRemaining: 30,
    timerRunning: false,
    timerLastTs: 0,
    timerRafId: null,
    timerLastWholeSec: 30,
    timerFinishedOnce: false,

    // Visualizador acústico seguro para file://
    vizRafId: null,
    vizBars: [],
    vizPhase: 0,

    // Efeitos sonoros opcionais (Web Audio)
    sfxEnabled: true,
    sfxCtx: null,

    // Neve animada (apenas nas edições com showSnow: true)
    snowEnabled: !reducedMotionQuery.matches,
    snowRafId: null,
    snowFlakes: [],

    // Anúncio debounce
    announceTimer: null
  };

  function currentEdition() {
    return EDITIONS[state.editionId] || EDITIONS[Object.keys(EDITIONS)[0]];
  }

  function currentRounds() {
    const ed = currentEdition();
    return ed && Array.isArray(ed.rounds) ? ed.rounds : [];
  }

  function totalRounds() {
    return currentRounds().length;
  }

  function currentAudioDir() {
    return currentEdition().audioDir || './audio';
  }

  function currentEmbeddedAudio() {
    return EMBEDDED_AUDIO_BY_EDITION[state.editionId] || null;
  }

  function getAudioMap(editionId = state.editionId) {
    if (!state.audioStatusByEdition.has(editionId)) {
      state.audioStatusByEdition.set(editionId, new Map());
    }
    return state.audioStatusByEdition.get(editionId);
  }

  function getProgressMap(editionId = state.editionId) {
    if (!state.progressByEdition.has(editionId)) {
      state.progressByEdition.set(editionId, new Map());
    }
    return state.progressByEdition.get(editionId);
  }

  state.order = currentRounds().map((_, i) => i);

  // Referências DOM
  const el = {
    snowCanvas: document.getElementById('snow-canvas'),
    quizAudio: document.getElementById('quiz-audio'),
    liveAnnouncer: document.getElementById('live-announcer'),

    // Topbar
    btnHome: document.getElementById('btn-home'),
    brandSub: document.getElementById('brand-sub'),
    btnTopbarProgress: document.getElementById('btn-topbar-progress'),
    topbarRoundText: document.getElementById('topbar-round-text'),
    topbarStepText: document.getElementById('topbar-step-text'),
    topbarProgressFill: document.getElementById('topbar-progress-fill'),
    btnAudioStatus: document.getElementById('btn-audio-status'),
    topbarAudioDot: document.getElementById('topbar-audio-dot'),
    topbarAudioText: document.getElementById('topbar-audio-text'),
    btnSnowToggle: document.getElementById('btn-snow-toggle'),
    snowToggleLabel: document.getElementById('snow-toggle-label'),
    btnSfxToggle: document.getElementById('btn-sfx-toggle'),
    sfxToggleLabel: document.getElementById('sfx-toggle-label'),
    btnShortcuts: document.getElementById('btn-shortcuts'),
    btnFullscreen: document.getElementById('btn-fullscreen'),
    fullscreenIcon: document.getElementById('fullscreen-icon'),
    fullscreenLabel: document.getElementById('fullscreen-label'),

    // Vistas
    viewStart: document.getElementById('view-start'),
    startHeading: document.getElementById('start-heading'),
    heroSubtitle: document.getElementById('hero-subtitle'),
    heroDesc: document.getElementById('hero-desc'),
    viewGame: document.getElementById('view-game'),
    viewSummary: document.getElementById('view-summary'),
    summaryBadge: document.getElementById('summary-badge'),
    summaryHeading: document.getElementById('summary-heading'),
    summaryDesc: document.getElementById('summary-desc'),

    // Início
    startAudioDot: document.getElementById('start-audio-dot'),
    startAudioMeta: document.getElementById('start-audio-meta'),
    startAudioMeterFill: document.getElementById('start-audio-meter-fill'),
    btnOpenAudioDetails: document.getElementById('btn-open-audio-details'),
    btnUploadMp3sStart: document.getElementById('btn-upload-mp3s-start'),
    btnStartGame: document.getElementById('btn-start-game'),
    btnPickRound: document.getElementById('btn-pick-round'),

    // Cabeçalho da ronda
    stepIndicator: document.getElementById('step-indicator'),
    roundCategory: document.getElementById('round-category'),
    roundDifficulty: document.getElementById('round-difficulty'),
    roundTitle: document.getElementById('round-title'),
    roundFileStatus: document.getElementById('round-file-status'),
    roundFileDot: document.getElementById('round-file-dot'),
    roundFileName: document.getElementById('round-file-name'),
    roundFileState: document.getElementById('round-file-state'),

    // Passo 1
    stepListen: document.getElementById('step-listen'),
    btnPlayPause: document.getElementById('btn-play-pause'),
    playPauseIcon: document.getElementById('play-pause-icon'),
    playerStateText: document.getElementById('player-state-text'),
    playerTime: document.getElementById('player-time'),
    visualizer: document.getElementById('visualizer'),
    audioMissingPanel: document.getElementById('audio-missing-panel'),
    missingFilePath: document.getElementById('missing-file-path'),
    btnRetryCurrentAudio: document.getElementById('btn-retry-current-audio'),
    btnUploadSingleAudio: document.getElementById('btn-upload-single-audio'),
    audioSeek: document.getElementById('audio-seek'),
    btnReplay: document.getElementById('btn-replay'),
    btnMute: document.getElementById('btn-mute'),
    muteIcon: document.getElementById('mute-icon'),
    muteLabel: document.getElementById('mute-label'),
    audioVolume: document.getElementById('audio-volume'),

    // Temporizador
    timerCard: document.getElementById('timer-card'),
    timerProgressCircle: document.getElementById('timer-progress-circle'),
    timerValue: document.getElementById('timer-value'),
    timerCaption: document.getElementById('timer-caption'),
    btnTimerToggle: document.getElementById('btn-timer-toggle'),
    btnTimerReset: document.getElementById('btn-timer-reset'),
    btnTimerPlus10: document.getElementById('btn-timer-plus10'),

    // Dicas
    hintsCounter: document.getElementById('hints-counter'),
    btnNextHint: document.getElementById('btn-next-hint'),
    hintsGrid: document.getElementById('hints-grid'),

    // Navegação Passo 1
    btnPrevRound: document.getElementById('btn-prev-round'),
    btnSkipRound: document.getElementById('btn-skip-round'),
    btnReveal: document.getElementById('btn-reveal'),

    // Passo 2
    stepReveal: document.getElementById('step-reveal'),
    revealBadge: document.getElementById('reveal-badge'),
    revealAnswer: document.getElementById('reveal-answer'),
    revealExplanation: document.getElementById('reveal-explanation'),
    btnRevealPlay: document.getElementById('btn-reveal-play'),
    btnRevealReplay: document.getElementById('btn-reveal-replay'),
    revealAudioNote: document.getElementById('reveal-audio-note'),
    btnMarkHit: document.getElementById('btn-mark-hit'),
    btnMarkMiss: document.getElementById('btn-mark-miss'),
    revealHintsList: document.getElementById('reveal-hints-list'),
    btnBackToHints: document.getElementById('btn-back-to-hints'),
    btnNextRound: document.getElementById('btn-next-round'),

    // Resumo
    summaryRevealedCount: document.getElementById('summary-revealed-count'),
    summaryHitsCount: document.getElementById('summary-hits-count'),
    summaryAudioCount: document.getElementById('summary-audio-count'),
    summaryList: document.getElementById('summary-list'),
    btnPlayAgain: document.getElementById('btn-play-again'),
    btnSummaryHome: document.getElementById('btn-summary-home'),

    // Modais e inputs
    dialogAudio: document.getElementById('dialog-audio'),
    dialogAudioSubtitle: document.getElementById('dialog-audio-subtitle'),
    audioDialogCounts: document.getElementById('audio-dialog-counts'),
    audioStatusList: document.getElementById('audio-status-list'),
    btnRescanAudio: document.getElementById('btn-rescan-audio'),
    btnUploadMp3sDialog: document.getElementById('btn-upload-mp3s-dialog'),

    dialogShortcuts: document.getElementById('dialog-shortcuts'),
    dialogRounds: document.getElementById('dialog-rounds'),
    roundsPickerGrid: document.getElementById('rounds-picker-grid'),

    inputMp3Bulk: document.getElementById('input-mp3-bulk'),
    inputMp3Single: document.getElementById('input-mp3-single')
  };

  // =========================================================================
  // Utilitários
  // =========================================================================

  function getRoundProgress(roundId) {
    const progMap = getProgressMap();
    if (!progMap.has(roundId)) {
      progMap.set(roundId, {
        revealedHints: [false, false, false],
        stepReached: 1,
        outcome: null // 'hit' | 'miss' | null
      });
    }
    return progMap.get(roundId);
  }

  function currentRound() {
    const rounds = currentRounds();
    const idx = state.order[state.currentPos];
    return rounds[idx] || rounds[0];
  }

  function formatTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '00:00';
    const total = Math.floor(sec);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function isAvailable(info) {
    return info && (info.status === 'ready' || info.status === 'embedded' || info.status === 'loaded');
  }

  function statusLabel(status) {
    switch (status) {
      case 'embedded':
        return 'Embutido';
      case 'loaded':
        return 'Carregado';
      case 'ready':
        return 'Pronto';
      case 'checking':
        return 'A verificar…';
      default:
        return 'Em falta';
    }
  }

  function announce(msg) {
    clearTimeout(state.announceTimer);
    state.announceTimer = setTimeout(() => {
      el.liveAnnouncer.textContent = '';
      // Pequeno atraso para leitores de ecrã re-anunciarem texto igual
      requestAnimationFrame(() => {
        el.liveAnnouncer.textContent = msg;
      });
    }, 60);
  }

  // Fallback para `closedby="any"` em browsers sem suporte (ex.: Safari)
  function initDialogLightDismissFallback() {
    if ('closedBy' in HTMLDialogElement.prototype) return;
    const isOutside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (e) => {
        pressedOutside = isOutside(e, dialog);
      });
      dialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && isOutside(e, dialog)) dialog.close();
      });
    }
  }

  // =========================================================================
  // Efeitos Sonoros Subtis (Web Audio API — opcional)
  // =========================================================================

  function ensureSfxContext() {
    if (!state.sfxEnabled) return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!state.sfxCtx) {
      state.sfxCtx = new AudioCtx();
    }
    if (state.sfxCtx.state === 'suspended') {
      state.sfxCtx.resume().catch(() => {});
    }
    return state.sfxCtx;
  }

  function playTone(freq, duration, volume, type, delay = 0) {
    const ctx = ensureSfxContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  function playSfx(kind) {
    if (!state.sfxEnabled) return;
    if (kind === 'hint') {
      playTone(659.25, 0.14, 0.045, 'sine', 0);
      playTone(880, 0.18, 0.035, 'sine', 0.06);
    } else if (kind === 'tick') {
      playTone(520, 0.06, 0.03, 'triangle', 0);
    } else if (kind === 'timeout') {
      playTone(440, 0.28, 0.055, 'triangle', 0);
      playTone(349.23, 0.42, 0.055, 'triangle', 0.18);
    } else if (kind === 'reveal') {
      // Acorde natalício suave (Dó maior com 9ª)
      playTone(523.25, 0.42, 0.045, 'sine', 0);
      playTone(659.25, 0.45, 0.04, 'sine', 0.07);
      playTone(783.99, 0.5, 0.04, 'sine', 0.14);
      playTone(1046.5, 0.58, 0.03, 'sine', 0.21);
    } else if (kind === 'summary') {
      playTone(523.25, 0.22, 0.045, 'sine', 0);
      playTone(659.25, 0.22, 0.045, 'sine', 0.12);
      playTone(783.99, 0.26, 0.045, 'sine', 0.24);
      playTone(1046.5, 0.65, 0.05, 'sine', 0.36);
    }
  }

  function updateSfxButton() {
    el.btnSfxToggle.dataset.active = String(state.sfxEnabled);
    el.sfxToggleLabel.textContent = state.sfxEnabled ? 'Efeitos: On' : 'Efeitos: Off';
    el.btnSfxToggle.setAttribute(
      'aria-label',
      state.sfxEnabled ? 'Desligar efeitos sonoros de interface' : 'Ligar efeitos sonoros de interface'
    );
  }

  // =========================================================================
  // Neve Atmosférica Subtil (Canvas + pausa WCAG 2.2.2)
  // =========================================================================

  function initSnow() {
    const canvas = el.snowCanvas;
    if (!canvas) return;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
    };
    resize();
    window.addEventListener('resize', resize);

    const count = Math.min(48, Math.max(24, Math.floor(window.innerWidth / 34)));
    state.snowFlakes = Array.from({ length: count }, () => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      r: 1 + Math.random() * 2.2,
      speedY: 14 + Math.random() * 22,
      drift: (Math.random() - 0.5) * 14,
      alpha: 0.12 + Math.random() * 0.28,
      wobble: Math.random() * Math.PI * 2
    }));

    updateSnowButton();
    if (state.snowEnabled) {
      startSnowLoop();
    } else {
      drawSnowFrame(0, false);
    }

    reducedMotionQuery.addEventListener('change', (e) => {
      if (e.matches) {
        setSnowEnabled(false);
      }
    });
  }

  function updateSnowButton() {
    el.snowToggleLabel.textContent = state.snowEnabled ? 'Pausar neve' : 'Retomar neve';
    el.btnSnowToggle.dataset.active = String(state.snowEnabled);
    el.btnSnowToggle.setAttribute(
      'aria-label',
      state.snowEnabled ? 'Pausar neve animada' : 'Retomar neve animada'
    );
  }

  function drawSnowFrame(dt, advance) {
    const canvas = el.snowCanvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    for (const f of state.snowFlakes) {
      if (advance) {
        f.wobble += dt * 0.8;
        f.y += f.speedY * dt;
        f.x += (f.drift + Math.sin(f.wobble) * 10) * dt;
        if (f.y > h + 6) {
          f.y = -6;
          f.x = Math.random() * w;
        }
        if (f.x > w + 6) f.x = -6;
        if (f.x < -6) f.x = w + 6;
      }
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(248, 240, 222, ${f.alpha})`;
      ctx.fill();
    }
  }

  function startSnowLoop() {
    if (state.snowRafId) return;
    let last = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      drawSnowFrame(dt, true);
      state.snowRafId = requestAnimationFrame(tick);
    };
    state.snowRafId = requestAnimationFrame(tick);
  }

  function stopSnowLoop() {
    if (state.snowRafId) {
      cancelAnimationFrame(state.snowRafId);
      state.snowRafId = null;
    }
  }

  function setSnowEnabled(enabled) {
    state.snowEnabled = enabled;
    updateSnowButton();
    if (enabled) {
      startSnowLoop();
    } else {
      stopSnowLoop();
      drawSnowFrame(0, false);
    }
  }

  // =========================================================================
  // Visualizador Acústico (seguro em file://, sem createMediaElementSource)
  // =========================================================================

  function initVisualizer() {
    el.visualizer.innerHTML = '';
    state.vizBars = [];
    for (let i = 0; i < VIZ_BAR_COUNT; i++) {
      const bar = document.createElement('span');
      bar.className = 'viz-bar';
      const base = 18 + Math.sin((i / (VIZ_BAR_COUNT - 1)) * Math.PI) * 16;
      bar.style.height = `${Math.round(base)}%`;
      el.visualizer.appendChild(bar);
      state.vizBars.push(bar);
    }
  }

  function startVisualizer() {
    el.visualizer.dataset.playing = 'true';
    if (reducedMotionQuery.matches) {
      state.vizBars.forEach((bar, i) => {
        const pct = 38 + Math.sin((i / (VIZ_BAR_COUNT - 1)) * Math.PI) * 42;
        bar.style.height = `${Math.round(pct)}%`;
      });
      return;
    }
    if (state.vizRafId) return;
    let last = performance.now();
    const animate = (now) => {
      const dt = (now - last) / 1000;
      last = now;
      state.vizPhase += dt * 7.5;
      for (let i = 0; i < state.vizBars.length; i++) {
        const envelope = Math.sin((i / (state.vizBars.length - 1)) * Math.PI);
        const wave =
          0.5 +
          0.3 * Math.sin(state.vizPhase + i * 0.55) +
          0.2 * Math.sin(state.vizPhase * 1.65 - i * 0.9);
        const pct = 16 + Math.max(0, wave) * (24 + envelope * 58);
        state.vizBars[i].style.height = `${Math.min(98, Math.round(pct))}%`;
      }
      state.vizRafId = requestAnimationFrame(animate);
    };
    state.vizRafId = requestAnimationFrame(animate);
  }

  function stopVisualizer() {
    el.visualizer.dataset.playing = 'false';
    if (state.vizRafId) {
      cancelAnimationFrame(state.vizRafId);
      state.vizRafId = null;
    }
    state.vizBars.forEach((bar, i) => {
      const base = 18 + Math.sin((i / (VIZ_BAR_COUNT - 1)) * Math.PI) * 16;
      bar.style.height = `${Math.round(base)}%`;
    });
  }

  // =========================================================================
  // Sondagem e Fallback de Áudio (compatível com file://, HTTP e build.py)
  // =========================================================================

  function initAudioStatusMap(editionId = state.editionId) {
    const ed = EDITIONS[editionId];
    if (!ed) return;
    const map = getAudioMap(editionId);
    const embedded = EMBEDDED_AUDIO_BY_EDITION[editionId] || null;
    for (const round of ed.rounds) {
      if (map.has(round.id)) continue;
      const embeddedData = embedded && embedded[round.id];
      if (typeof embeddedData === 'string' && embeddedData.startsWith('data:audio/')) {
        map.set(round.id, {
          status: 'embedded',
          src: embeddedData,
          duration: 0,
          objectUrl: null,
          customName: null
        });
      } else {
        map.set(round.id, {
          status: 'checking',
          src: `${ed.audioDir}/${round.file}`,
          duration: 0,
          objectUrl: null,
          customName: null
        });
      }
    }
  }

  function probeSingleFile(round, editionId = state.editionId) {
    return new Promise((resolve) => {
      const map = getAudioMap(editionId);
      const ed = EDITIONS[editionId] || currentEdition();
      const current = map.get(round.id);
      if (current && (current.status === 'loaded' || current.status === 'embedded')) {
        resolve({ status: current.status, src: current.src, duration: current.duration });
        return;
      }

      const src = `${ed.audioDir}/${round.file}`;
      const probe = new Audio();
      probe.preload = 'metadata';
      let settled = false;

      const finish = (status, duration = 0) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        probe.removeEventListener('loadedmetadata', onReady);
        probe.removeEventListener('canplay', onReady);
        probe.removeEventListener('error', onError);
        try {
          probe.src = '';
          probe.load();
        } catch (_) {
          // Ignorar erros de limpeza
        }
        resolve({ status, src, duration });
      };

      const onReady = () => finish('ready', Number.isFinite(probe.duration) ? probe.duration : 0);
      const onError = () => finish('missing', 0);

      const timer = setTimeout(() => finish('missing', 0), PROBE_TIMEOUT_MS);
      probe.addEventListener('loadedmetadata', onReady);
      probe.addEventListener('canplay', onReady);
      probe.addEventListener('error', onError);
      probe.src = src;
    });
  }

  async function probeAllAudio(forceResetMissingOnly = false) {
    const editionId = state.editionId;
    const rounds = currentRounds();
    const map = getAudioMap(editionId);
    const runId = ++state.probeRunId;

    for (const round of rounds) {
      const info = map.get(round.id);
      if (info && info.status !== 'loaded' && info.status !== 'embedded') {
        if (!forceResetMissingOnly || info.status === 'missing') {
          info.status = 'checking';
        }
      }
    }
    renderAudioSummaryUI();

    const batchSize = 5;
    for (let i = 0; i < rounds.length; i += batchSize) {
      if (runId !== state.probeRunId || state.editionId !== editionId) return;
      const slice = rounds.slice(i, i + batchSize);
      const results = await Promise.all(slice.map((r) => probeSingleFile(r, editionId)));
      if (runId !== state.probeRunId || state.editionId !== editionId) return;

      slice.forEach((round, idx) => {
        const res = results[idx];
        const info = map.get(round.id);
        if (!info || info.status === 'loaded' || info.status === 'embedded') return;
        info.status = res.status;
        info.src = res.src;
        info.duration = res.duration;
      });
      renderAudioSummaryUI();
      if (state.view === 'game') {
        const active = currentRound();
        if (slice.some((r) => r.id === active.id)) {
          loadCurrentRoundAudio(false);
        }
      }
    }
  }

  function getAudioCounts() {
    let ready = 0;
    let embedded = 0;
    let loaded = 0;
    let missing = 0;
    let checking = 0;
    for (const info of getAudioMap().values()) {
      if (info.status === 'ready') ready++;
      else if (info.status === 'embedded') embedded++;
      else if (info.status === 'loaded') loaded++;
      else if (info.status === 'checking') checking++;
      else missing++;
    }
    return { ready, embedded, loaded, missing, checking, available: ready + embedded + loaded };
  }

  function renderAudioSummaryUI() {
    const total = totalRounds();
    const audioDir = currentAudioDir();
    const rounds = currentRounds();
    const map = getAudioMap();
    const counts = getAudioCounts();
    const overallState =
      counts.checking > 0
        ? 'partial'
        : counts.available === total
          ? 'ok'
          : counts.available > 0
            ? 'partial'
            : 'missing';

    // Topbar
    el.topbarAudioDot.dataset.state = overallState;
    if (counts.checking > 0) {
      el.topbarAudioText.textContent = `A sondar… (${counts.available}/${total})`;
    } else {
      el.topbarAudioText.textContent = `${counts.available}/${total} sons`;
    }

    // Ecrã inicial
    el.startAudioDot.dataset.state = overallState;
    const pct = total ? (counts.available / total) * 100 : 0;
    el.startAudioMeterFill.style.width = `${pct}%`;
    el.startAudioMeterFill.dataset.state = overallState;

    if (counts.checking > 0) {
      el.startAudioMeta.textContent = `A verificar ${audioDir}/01.mp3 a 20.mp3… (${counts.available} encontrados até agora)`;
    } else if (counts.available === total) {
      const modeDesc =
        counts.embedded === total
          ? `Todos os ${total} sons desta edição estão embutidos neste ficheiro portátil.`
          : counts.loaded > 0
            ? `Todos os ${total} sons estão prontos (${counts.loaded} carregados manualmente).`
            : `Todos os ${total} sons foram encontrados em ${audioDir}/.`;
      el.startAudioMeta.textContent = modeDesc;
    } else if (counts.available === 0) {
      el.startAudioMeta.textContent =
        `0 de ${total} ficheiros encontrados em ${audioDir}/. Pode jogar na mesma com as 3 dicas ou carregar os MP3s manualmente.`;
    } else {
      el.startAudioMeta.textContent = `${counts.available} de ${total} sons prontos (${counts.missing} em falta em ${audioDir}/). O jogo faz fallback gracioso nas rondas sem ficheiro.`;
    }

    // Dialog de áudios
    el.audioDialogCounts.innerHTML = '';
    const chips = [
      { text: `${counts.available}/${total} disponíveis`, cls: counts.available === total ? 'is-ok' : 'is-warn' }
    ];
    if (counts.embedded > 0) chips.push({ text: `${counts.embedded} ${counts.embedded === 1 ? 'embutido' : 'embutidos'}`, cls: 'is-ok' });
    if (counts.ready > 0) chips.push({ text: `${counts.ready} em ${audioDir}/`, cls: 'is-ok' });
    if (counts.loaded > 0) chips.push({ text: `${counts.loaded} ${counts.loaded === 1 ? 'manual' : 'manuais'}`, cls: 'is-ok' });
    if (counts.missing > 0) chips.push({ text: `${counts.missing} em falta`, cls: 'is-warn' });
    if (counts.checking > 0) chips.push({ text: `${counts.checking} a verificar`, cls: '' });

    for (const c of chips) {
      const span = document.createElement('span');
      span.className = `count-chip ${c.cls}`.trim();
      span.textContent = c.text;
      el.audioDialogCounts.appendChild(span);
    }

    el.audioStatusList.innerHTML = '';
    for (const round of rounds) {
      const info = map.get(round.id);
      const st = info ? info.status : 'missing';
      const li = document.createElement('li');
      li.className = 'audio-status-item';
      li.dataset.state = st;

      const left = document.createElement('span');
      left.className = 'audio-status-file';
      const dot = document.createElement('span');
      dot.className = 'status-dot';
      dot.dataset.state = isAvailable(info) ? 'ok' : 'missing';
      dot.setAttribute('aria-hidden', 'true');
      const name = document.createElement('span');
      name.textContent = round.file;
      left.append(dot, name);

      const badge = document.createElement('span');
      badge.className = 'audio-status-badge';
      badge.textContent = statusLabel(st);

      li.append(left, badge);
      el.audioStatusList.appendChild(li);
    }

    // Atualizar badge da ronda atual se estiver visível
    if (state.view === 'game') {
      updateRoundFileBadge(currentRound());
    }
  }

  function updateRoundFileBadge(round) {
    const info = getAudioMap().get(round.id);
    const st = info ? info.status : 'missing';
    el.roundFileStatus.dataset.state = st;
    el.roundFileDot.dataset.state = isAvailable(info) ? 'ok' : 'missing';
    el.roundFileName.textContent = round.file;
    el.roundFileState.textContent = statusLabel(st);
  }

  function assignLocalFileToRound(roundId, file) {
    const map = getAudioMap();
    const prev = map.get(roundId);
    if (prev && prev.objectUrl) {
      URL.revokeObjectURL(prev.objectUrl);
    }
    const url = URL.createObjectURL(file);
    map.set(roundId, {
      status: 'loaded',
      src: url,
      duration: 0,
      objectUrl: url,
      customName: file.name
    });
  }

  function handleBulkFiles(fileList) {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    const rounds = currentRounds();
    let matched = 0;
    const unmatched = [];
    for (const file of files) {
      const m = file.name.match(/(?:^|\D)(0?[1-9]|1[0-9]|20)(?:\D|$)/);
      if (m) {
        const id = String(Number(m[1])).padStart(2, '0');
        if (rounds.some((r) => r.id === id)) {
          assignLocalFileToRound(id, file);
          matched++;
          continue;
        }
      }
      unmatched.push(file.name);
    }

    renderAudioSummaryUI();
    if (state.view === 'game') {
      loadCurrentRoundAudio(false);
    }

    if (matched > 0) {
      announce(`${matched} ficheiro(s) de áudio associado(s) com sucesso.`);
    } else if (unmatched.length > 0) {
      announce('Nenhum ficheiro correspondeu aos números 01 a 20.');
    }
  }

  // =========================================================================
  // Controlo do Leitor de Áudio
  // =========================================================================

  function setPlayIcons(isPlaying) {
    const playSvg = '<path d="M8 5v14l11-7z"></path>';
    const pauseSvg = '<path d="M6 5h4v14H6zM14 5h4v14h-4z"></path>';
    el.playPauseIcon.innerHTML = isPlaying ? pauseSvg : playSvg;
    el.btnPlayPause.setAttribute(
      'aria-label',
      isPlaying ? 'Pausar som (Espaço)' : 'Reproduzir som (Espaço)'
    );
    el.btnRevealPlay.textContent = isPlaying ? 'Pausar som' : 'Reouvir o som';
  }

  function updateMuteUI() {
    const muted = el.quizAudio.muted || el.quizAudio.volume === 0;
    el.muteLabel.textContent = muted ? 'Sem som' : 'Som';
    el.muteIcon.innerHTML = muted
      ? '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line>'
      : '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>';
  }

  function stopAudio() {
    el.quizAudio.pause();
    try {
      el.quizAudio.currentTime = 0;
    } catch (_) {
      // Ignorar se metadata ainda não carregou
    }
    stopVisualizer();
    setPlayIcons(false);
    el.audioSeek.value = '0';
  }

  function loadCurrentRoundAudio(stopFirst = true) {
    const round = currentRound();
    const info = getAudioMap().get(round.id);
    updateRoundFileBadge(round);

    if (stopFirst) {
      stopAudio();
    }

    const usable = isAvailable(info);
    if (!usable && info && info.status === 'checking') {
      el.btnPlayPause.disabled = true;
      el.btnReplay.disabled = true;
      el.audioSeek.disabled = true;
      el.btnRevealPlay.disabled = true;
      el.btnRevealReplay.disabled = true;
      el.audioMissingPanel.hidden = true;
      el.revealAudioNote.hidden = true;
      el.playerStateText.textContent = 'A verificar ficheiro de áudio…';
      el.playerTime.textContent = '00:00 / 00:00';
      return;
    }

    if (!usable) {
      el.quizAudio.removeAttribute('src');
      el.btnPlayPause.disabled = true;
      el.btnReplay.disabled = true;
      el.audioSeek.disabled = true;
      el.btnRevealPlay.disabled = true;
      el.btnRevealReplay.disabled = true;
      el.audioMissingPanel.hidden = false;
      el.missingFilePath.textContent = `${currentAudioDir()}/${round.file}`;
      el.revealAudioNote.hidden = false;
      el.playerStateText.textContent = 'Som indisponível (fallback ativo)';
      el.playerTime.textContent = '--:-- / --:--';
      stopVisualizer();
      setPlayIcons(false);
      return;
    }

    // Ficheiro disponível (pronto, embutido ou carregado manualmente)
    el.btnPlayPause.disabled = false;
    el.btnReplay.disabled = false;
    el.audioSeek.disabled = false;
    el.btnRevealPlay.disabled = false;
    el.btnRevealReplay.disabled = false;
    el.audioMissingPanel.hidden = true;
    el.revealAudioNote.hidden = true;

    const targetSrc = info.src;
    if (el.quizAudio.dataset.loadedSrc !== targetSrc) {
      el.quizAudio.dataset.loadedSrc = targetSrc;
      el.quizAudio.src = targetSrc;
      el.quizAudio.load();
    }
    el.playerStateText.textContent =
      info.status === 'embedded'
        ? 'Som embutido pronto a reproduzir'
        : info.status === 'loaded'
          ? `Som carregado: ${info.customName || round.file}`
          : 'Pronto para reproduzir';
    el.playerTime.textContent = `${formatTime(el.quizAudio.currentTime)} / ${formatTime(info.duration || el.quizAudio.duration)}`;
  }

  function togglePlayPause() {
    const round = currentRound();
    const info = getAudioMap().get(round.id);
    if (!isAvailable(info)) {
      announce(`O ficheiro ${round.file} não está disponível.`);
      return;
    }

    if (el.quizAudio.paused) {
      if (el.quizAudio.ended) {
        el.quizAudio.currentTime = 0;
      }
      el.quizAudio.play().catch(() => {
        markCurrentAudioMissing('Não foi possível reproduzir este ficheiro.');
      });
    } else {
      el.quizAudio.pause();
    }
  }

  function replayAudio() {
    const round = currentRound();
    const info = getAudioMap().get(round.id);
    if (!isAvailable(info)) return;
    try {
      el.quizAudio.currentTime = 0;
    } catch (_) {
      // Ignorar
    }
    el.quizAudio.play().catch(() => {
      markCurrentAudioMissing('Não foi possível reproduzir este ficheiro.');
    });
  }

  function markCurrentAudioMissing(reason) {
    const round = currentRound();
    const info = getAudioMap().get(round.id);
    if (info) {
      info.status = 'missing';
      info.duration = 0;
    }
    el.quizAudio.dataset.loadedSrc = '';
    renderAudioSummaryUI();
    loadCurrentRoundAudio(true);
    announce(reason || `Áudio em falta: ${round.file}. Pode continuar com as 3 dicas.`);
  }

  function bindAudioEvents() {
    el.quizAudio.volume = Number(el.audioVolume.value);
    updateMuteUI();

    el.quizAudio.addEventListener('play', () => {
      setPlayIcons(true);
      startVisualizer();
      el.playerStateText.textContent = 'A reproduzir…';
    });

    el.quizAudio.addEventListener('pause', () => {
      setPlayIcons(false);
      stopVisualizer();
      if (el.quizAudio.ended) {
        el.playerStateText.textContent = 'Terminado — clique para repetir';
      } else {
        const info = getAudioMap().get(currentRound().id);
        if (isAvailable(info)) {
          el.playerStateText.textContent = 'Em pausa';
        }
      }
    });

    el.quizAudio.addEventListener('ended', () => {
      setPlayIcons(false);
      stopVisualizer();
      el.playerStateText.textContent = 'Terminado — clique para repetir';
    });

    el.quizAudio.addEventListener('loadedmetadata', () => {
      const round = currentRound();
      const info = getAudioMap().get(round.id);
      if (info && Number.isFinite(el.quizAudio.duration)) {
        info.duration = el.quizAudio.duration;
      }
      el.playerTime.textContent = `${formatTime(el.quizAudio.currentTime)} / ${formatTime(el.quizAudio.duration)}`;
    });

    el.quizAudio.addEventListener('timeupdate', () => {
      const dur = el.quizAudio.duration;
      if (Number.isFinite(dur) && dur > 0) {
        el.audioSeek.value = String((el.quizAudio.currentTime / dur) * 100);
      }
      el.playerTime.textContent = `${formatTime(el.quizAudio.currentTime)} / ${formatTime(dur)}`;
    });

    el.quizAudio.addEventListener('error', () => {
      if (state.view === 'game' && el.quizAudio.getAttribute('src')) {
        markCurrentAudioMissing(`Erro ao ler ${currentRound().file}. Fallback ativado.`);
      }
    });

    el.audioSeek.addEventListener('input', () => {
      const dur = el.quizAudio.duration;
      if (Number.isFinite(dur) && dur > 0) {
        el.quizAudio.currentTime = (Number(el.audioSeek.value) / 100) * dur;
      }
    });

    el.audioVolume.addEventListener('input', () => {
      el.quizAudio.volume = Number(el.audioVolume.value);
      if (el.quizAudio.volume > 0 && el.quizAudio.muted) {
        el.quizAudio.muted = false;
      }
      updateMuteUI();
    });
  }

  // =========================================================================
  // Temporizador Drift-Free
  // =========================================================================

  function initTimerRing() {
    el.timerProgressCircle.style.strokeDasharray = `${RING_CIRCUMFERENCE}`;
    el.timerProgressCircle.style.strokeDashoffset = '0';
  }

  function resetTimer() {
    stopTimer();
    state.timerRemaining = state.timerDuration;
    state.timerLastWholeSec = Math.ceil(state.timerRemaining);
    state.timerFinishedOnce = false;
    el.btnReveal.classList.remove('is-pulse-ready');
    renderTimer();
  }

  function stopTimer() {
    state.timerRunning = false;
    if (state.timerRafId) {
      cancelAnimationFrame(state.timerRafId);
      state.timerRafId = null;
    }
    renderTimer();
  }

  function startTimer() {
    if (state.timerDuration === 0) return;
    if (state.timerRemaining <= 0) {
      state.timerRemaining = state.timerDuration;
      state.timerLastWholeSec = Math.ceil(state.timerRemaining);
      state.timerFinishedOnce = false;
    }
    state.timerRunning = true;
    state.timerLastTs = performance.now();
    renderTimer();

    const step = (now) => {
      if (!state.timerRunning) return;
      const dt = (now - state.timerLastTs) / 1000;
      state.timerLastTs = now;
      state.timerRemaining = Math.max(0, state.timerRemaining - dt);

      const whole = Math.ceil(state.timerRemaining);
      if (whole !== state.timerLastWholeSec) {
        state.timerLastWholeSec = whole;
        if (whole > 0 && whole <= 5) {
          playSfx('tick');
        }
      }

      // Dicas progressivas automáticas quando configurado
      if (state.hintMode === 'auto' && state.timerDuration > 0 && state.step === 1) {
        const elapsedRatio = 1 - state.timerRemaining / state.timerDuration;
        if (elapsedRatio >= 0.25) revealHint(0, true);
        if (elapsedRatio >= 0.55) revealHint(1, true);
        if (elapsedRatio >= 0.8) revealHint(2, true);
      }

      if (state.timerRemaining <= 0) {
        state.timerRunning = false;
        state.timerRafId = null;
        if (!state.timerFinishedOnce) {
          state.timerFinishedOnce = true;
          playSfx('timeout');
          el.btnReveal.classList.add('is-pulse-ready');
          announce('Tempo esgotado! Pronto para revelar a resposta.');
        }
        renderTimer();
        return;
      }

      renderTimer();
      state.timerRafId = requestAnimationFrame(step);
    };

    state.timerRafId = requestAnimationFrame(step);
  }

  function toggleTimer() {
    if (state.timerDuration === 0) {
      announce('O temporizador está definido como sem limite.');
      return;
    }
    if (state.timerRunning) stopTimer();
    else startTimer();
  }

  function addTimerSeconds(delta) {
    if (state.timerDuration === 0) return;
    state.timerRemaining = Math.min(300, state.timerRemaining + delta);
    state.timerFinishedOnce = false;
    el.btnReveal.classList.remove('is-pulse-ready');
    renderTimer();
    announce(`Adicionados ${delta} segundos.`);
  }

  function renderTimer() {
    if (state.timerDuration === 0) {
      el.timerValue.textContent = '∞';
      el.timerCaption.textContent = 'Sem limite';
      el.timerProgressCircle.style.strokeDashoffset = '0';
      el.timerCard.classList.remove('is-urgent', 'is-done');
      el.btnTimerToggle.disabled = true;
      el.btnTimerReset.disabled = true;
      el.btnTimerPlus10.disabled = true;
      el.btnTimerToggle.innerHTML = 'Sem limite';
      return;
    }

    el.btnTimerToggle.disabled = false;
    el.btnTimerReset.disabled = false;
    el.btnTimerPlus10.disabled = false;

    const secs = Math.ceil(state.timerRemaining);
    el.timerValue.textContent = formatTime(secs);

    const maxBase = Math.max(state.timerDuration, secs);
    const ratio = maxBase > 0 ? Math.max(0, Math.min(1, state.timerRemaining / state.timerDuration)) : 0;
    const offset = RING_CIRCUMFERENCE * (1 - ratio);
    el.timerProgressCircle.style.strokeDashoffset = String(offset);

    const isDone = state.timerRemaining <= 0;
    const isUrgent = !isDone && secs <= 5;
    el.timerCard.classList.toggle('is-urgent', isUrgent);
    el.timerCard.classList.toggle('is-done', isDone);

    el.timerCaption.textContent = isDone
      ? 'Tempo esgotado'
      : state.timerRunning
        ? 'A contar'
        : isUrgent
          ? 'Últimos segundos'
          : 'Em pausa';

    el.btnTimerToggle.innerHTML = state.timerRunning
      ? 'Pausar <kbd>T</kbd>'
      : isDone
        ? 'Repetir <kbd>T</kbd>'
        : 'Iniciar <kbd>T</kbd>';
  }

  // =========================================================================
  // Dicas Progressivas
  // =========================================================================

  function renderHints() {
    const round = currentRound();
    const prog = getRoundProgress(round.id);
    const revealedCount = prog.revealedHints.filter(Boolean).length;

    el.hintsCounter.textContent = `${revealedCount} de 3 reveladas`;
    el.btnNextHint.disabled = revealedCount === 3;
    el.btnNextHint.innerHTML =
      revealedCount === 3 ? 'Todas reveladas' : 'Revelar próxima dica <kbd>D</kbd>';

    const cards = el.hintsGrid.querySelectorAll('.hint-card');
    cards.forEach((card, i) => {
      const shown = prog.revealedHints[i];
      card.dataset.revealed = String(shown);
      const trigger = card.querySelector('.hint-trigger');
      const body = card.querySelector('.hint-body');
      const text = card.querySelector('[data-hint-text]');
      text.textContent = round.hints[i] || '';
      trigger.hidden = shown;
      body.hidden = !shown;
    });
  }

  function revealHint(index, silentAuto = false) {
    if (index < 0 || index > 2) return;
    const round = currentRound();
    const prog = getRoundProgress(round.id);
    if (prog.revealedHints[index]) return;
    prog.revealedHints[index] = true;
    renderHints();
    playSfx('hint');
    if (!silentAuto) {
      announce(`Dica ${index + 1}: ${round.hints[index]}`);
    } else {
      announce(`Dica automática ${index + 1} revelada.`);
    }
  }

  function revealNextHint() {
    const prog = getRoundProgress(currentRound().id);
    const nextIdx = prog.revealedHints.findIndex((shown) => !shown);
    if (nextIdx !== -1) {
      revealHint(nextIdx, false);
    }
  }

  // =========================================================================
  // Navegação entre Vistas e Passos (1 e 2)
  // =========================================================================

  function applyEditionChrome() {
    const ed = currentEdition();
    document.documentElement.dataset.theme = ed.theme || 'natal';
    if (el.brandSub) el.brandSub.textContent = ed.shortName;
    if (el.heroSubtitle) el.heroSubtitle.textContent = ed.subtitle;
    if (el.heroDesc) el.heroDesc.textContent = ed.description;
    if (el.summaryBadge) el.summaryBadge.textContent = ed.summaryBadge;
    if (el.summaryDesc) el.summaryDesc.textContent = ed.summaryDesc;
    if (el.dialogAudioSubtitle) {
      el.dialogAudioSubtitle.textContent = `O jogo funciona em fallback gracioso mesmo se faltar algum ficheiro na pasta ${ed.audioDir}/.`;
    }
    if (el.btnRescanAudio) {
      el.btnRescanAudio.textContent = `Reverificar ${ed.audioDir}/`;
    }
    if (el.btnSnowToggle) {
      el.btnSnowToggle.hidden = !ed.showSnow;
    }
    if (ed.showSnow && state.snowEnabled && !reducedMotionQuery.matches) {
      startSnowLoop();
    } else {
      stopSnowLoop();
    }
    const radio = document.querySelector(`input[name="game-edition"][value="${ed.id}"]`);
    if (radio) radio.checked = true;
  }

  function selectEdition(editionId, announceChange = false) {
    if (!EDITIONS[editionId]) return;
    stopAudio();
    stopTimer();
    el.quizAudio.dataset.loadedSrc = '';
    state.editionId = editionId;
    state.order = currentRounds().map((_, i) => i);
    state.currentPos = 0;
    state.step = 1;
    initAudioStatusMap(editionId);
    applyEditionChrome();
    renderAudioSummaryUI();
    if (state.view === 'start') {
      document.title = `O Barulho é Este? — ${currentEdition().name}`;
    } else if (state.view === 'summary') {
      renderSummary();
    }
    const map = getAudioMap(editionId);
    const needsProbe = currentRounds().some((r) => {
      const info = map.get(r.id);
      return info && info.status === 'checking';
    });
    if (needsProbe) {
      probeAllAudio(false);
    }
    if (announceChange) {
      announce(`Edição selecionada: ${currentEdition().name}.`);
    }
  }

  function showView(viewName) {
    state.view = viewName;
    el.viewStart.hidden = viewName !== 'start';
    el.viewGame.hidden = viewName !== 'game';
    el.viewSummary.hidden = viewName !== 'summary';
    el.btnTopbarProgress.hidden = viewName !== 'game';
    window.scrollTo({ top: 0, behavior: 'auto' });

    const ed = currentEdition();
    if (viewName === 'start') {
      stopAudio();
      stopTimer();
      document.title = `O Barulho é Este? — ${ed.name}`;
      el.startHeading.focus({ preventScroll: true });
    } else if (viewName === 'summary') {
      stopAudio();
      stopTimer();
      renderSummary();
      document.title = `Resumo Final | O Barulho é Este? — ${ed.name}`;
      playSfx('summary');
      el.summaryHeading.focus({ preventScroll: true });
    }
  }

  function readSetupOptions() {
    const timerVal = document.querySelector('input[name="timer-seconds"]:checked');
    state.timerDuration = timerVal ? Number(timerVal.value) : 30;
    const orderVal = document.querySelector('input[name="round-order"]:checked');
    state.orderMode = orderVal ? orderVal.value : 'sequential';
    const hintVal = document.querySelector('input[name="hint-mode"]:checked');
    state.hintMode = hintVal ? hintVal.value : 'manual';
  }

  function buildOrder() {
    const indices = currentRounds().map((_, i) => i);
    if (state.orderMode === 'shuffle') {
      for (let i = indices.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [indices[i], indices[j]] = [indices[j], indices[i]];
      }
    }
    state.order = indices;
  }

  function startNewGame() {
    readSetupOptions();
    buildOrder();
    getProgressMap().clear();
    state.currentPos = 0;
    state.step = 1;
    showView('game');
    renderRound(true);
    announce(`Jogo iniciado (${currentEdition().name}). Ronda 1, passo 1.`);
  }

  function goToRoundPos(pos, preferredStep = 1) {
    if (pos < 0) return;
    if (pos >= totalRounds()) {
      showView('summary');
      return;
    }
    state.currentPos = pos;
    state.step = preferredStep;
    showView('game');
    renderRound(true);
  }

  function renderRound(resetClock = false) {
    const total = totalRounds();
    const round = currentRound();
    const prog = getRoundProgress(round.id);
    const numDisplay = String(state.currentPos + 1).padStart(2, '0');

    // Topbar progress
    el.topbarRoundText.textContent = `Ronda ${numDisplay} / ${total}`;
    el.topbarStepText.textContent = state.step === 1 ? 'Passo 1' : 'Passo 2';
    const pct = ((state.currentPos + (state.step === 2 ? 1 : 0.5)) / total) * 100;
    el.topbarProgressFill.style.width = `${pct}%`;

    // Cabeçalho da ronda
    el.roundCategory.textContent = round.category;
    el.roundDifficulty.textContent = round.difficulty;
    el.roundTitle.textContent = `Ronda ${numDisplay} de ${total} · Som #${round.id}`;
    el.stepIndicator.dataset.step = String(state.step);
    el.stepIndicator.textContent =
      state.step === 1 ? 'Passo 1 · Ouvir e Adivinhar' : 'Passo 2 · Resposta e Explicação';

    // Título da página
    document.title = `Ronda ${numDisplay} | O Barulho é Este? — ${currentEdition().name}`;

    // Passos
    el.stepListen.hidden = state.step !== 1;
    el.stepReveal.hidden = state.step !== 2;

    if (resetClock) {
      resetTimer();
    }

    renderHints();
    loadCurrentRoundAudio(resetClock);

    // Navegação Passo 1
    el.btnPrevRound.disabled = state.currentPos === 0;
    el.btnSkipRound.textContent =
      state.currentPos === total - 1 ? 'Resumo →' : 'Saltar →';

    // Conteúdo Passo 2
    el.revealBadge.textContent = `Resposta · Som #${round.id} · ${round.category}`;
    el.revealAnswer.textContent = round.answer;
    el.revealExplanation.textContent = round.explanation;

    el.revealHintsList.innerHTML = '';
    round.hints.forEach((h) => {
      const li = document.createElement('li');
      li.textContent = h;
      el.revealHintsList.appendChild(li);
    });

    el.btnMarkHit.setAttribute('aria-pressed', String(prog.outcome === 'hit'));
    el.btnMarkMiss.setAttribute('aria-pressed', String(prog.outcome === 'miss'));
    el.btnNextRound.textContent =
      state.currentPos === total - 1 ? 'Ver Resumo Final →' : 'Próxima Ronda →';

    if (state.step === 2) {
      el.revealAnswer.focus({ preventScroll: true });
    } else if (resetClock) {
      el.roundTitle.focus({ preventScroll: true });
    }
  }

  function revealAnswerStep() {
    const round = currentRound();
    const prog = getRoundProgress(round.id);
    prog.stepReached = 2;
    state.step = 2;
    stopTimer();
    el.btnReveal.classList.remove('is-pulse-ready');
    renderRound(false);
    playSfx('reveal');
    announce(`Resposta revelada: ${round.answer}.`);
  }

  function backToListenStep() {
    state.step = 1;
    renderRound(false);
    announce('De volta às dicas do Passo 1.');
  }

  function setRoundOutcome(outcome) {
    const round = currentRound();
    const prog = getRoundProgress(round.id);
    prog.outcome = prog.outcome === outcome ? null : outcome;
    el.btnMarkHit.setAttribute('aria-pressed', String(prog.outcome === 'hit'));
    el.btnMarkMiss.setAttribute('aria-pressed', String(prog.outcome === 'miss'));
  }

  function renderSummary() {
    const rounds = currentRounds();
    const total = totalRounds();
    let revealedCount = 0;
    let hitsCount = 0;
    el.summaryList.innerHTML = '';

    state.order.forEach((roundIdx, pos) => {
      const round = rounds[roundIdx];
      const prog = getRoundProgress(round.id);
      if (prog.stepReached === 2) revealedCount++;
      if (prog.outcome === 'hit') hitsCount++;

      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'summary-item-btn';
      btn.addEventListener('click', () => goToRoundPos(pos, 2));

      const left = document.createElement('span');
      left.className = 'summary-item-left';
      const num = document.createElement('span');
      num.className = 'summary-item-num';
      num.textContent = `Ronda ${String(pos + 1).padStart(2, '0')} · #${round.id}`;
      const ans = document.createElement('span');
      ans.className = 'summary-item-answer';
      ans.textContent = round.answer;
      left.append(num, ans);

      const tag = document.createElement('span');
      tag.className = 'summary-item-tag';
      if (prog.outcome === 'hit') {
        tag.dataset.outcome = 'hit';
        tag.textContent = 'Acerto';
      } else if (prog.outcome === 'miss') {
        tag.dataset.outcome = 'miss';
        tag.textContent = 'Falhou';
      } else if (prog.stepReached === 2) {
        tag.textContent = 'Vista';
      } else {
        tag.textContent = 'Por jogar';
      }

      btn.append(left, tag);
      li.appendChild(btn);
      el.summaryList.appendChild(li);
    });

    const counts = getAudioCounts();
    el.summaryRevealedCount.textContent = `${revealedCount} / ${total}`;
    el.summaryHitsCount.textContent = String(hitsCount);
    el.summaryAudioCount.textContent = `${counts.available} / ${total}`;
  }

  function openRoundPicker() {
    const rounds = currentRounds();
    const map = getAudioMap();
    el.roundsPickerGrid.innerHTML = '';
    state.order.forEach((roundIdx, pos) => {
      const round = rounds[roundIdx];
      const prog = getRoundProgress(round.id);
      const info = map.get(round.id);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'round-pick-btn';
      if (state.view === 'game' && pos === state.currentPos) {
        btn.setAttribute('aria-current', 'true');
      }

      const top = document.createElement('span');
      top.className = 'round-pick-top';
      const label = document.createElement('span');
      label.textContent = `#${round.id}`;
      const dot = document.createElement('span');
      dot.className = 'status-dot';
      dot.dataset.state = isAvailable(info) ? 'ok' : 'missing';
      dot.setAttribute('aria-hidden', 'true');
      top.append(label, dot);

      const meta = document.createElement('span');
      meta.className = 'round-pick-meta';
      if (prog.outcome === 'hit') meta.textContent = 'Acertada';
      else if (prog.outcome === 'miss') meta.textContent = 'Não acertada';
      else if (prog.stepReached === 2) meta.textContent = 'Revelada';
      else meta.textContent = round.difficulty;

      btn.append(top, meta);
      btn.addEventListener('click', () => {
        el.dialogRounds.close();
        if (state.view === 'start') {
          readSetupOptions();
        }
        goToRoundPos(pos, 1);
      });
      el.roundsPickerGrid.appendChild(btn);
    });

    el.dialogRounds.showModal();
  }

  // =========================================================================
  // Ecrã Inteiro
  // =========================================================================

  function isFullscreen() {
    return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  }

  function updateFullscreenUI() {
    const active = isFullscreen();
    el.fullscreenLabel.textContent = active ? 'Sair' : 'Ecrã inteiro';
    el.btnFullscreen.setAttribute(
      'aria-label',
      active ? 'Sair do modo ecrã inteiro (F)' : 'Entrar em modo ecrã inteiro (F)'
    );
    el.fullscreenIcon.innerHTML = active
      ? '<path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3"></path>'
      : '<path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"></path>';
  }

  function toggleFullscreen() {
    const root = document.documentElement;
    if (!isFullscreen()) {
      const req = root.requestFullscreen || root.webkitRequestFullscreen;
      if (req) {
        Promise.resolve(req.call(root)).catch(() => {
          announce('O browser não permitiu entrar em ecrã inteiro.');
        });
      }
    } else {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      if (exit) {
        Promise.resolve(exit.call(document)).catch(() => {});
      }
    }
  }

  // =========================================================================
  // Atalhos de Teclado
  // =========================================================================

  function isDialogOpen() {
    return Boolean(document.querySelector('dialog[open]'));
  }

  function handleGlobalKeydown(e) {
    // Deixar o browser gerir tudo dentro de modais ou campos de texto
    if (isDialogOpen()) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    const tag = e.target && e.target.tagName ? e.target.tagName.toUpperCase() : '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    const key = e.key;
    const lower = key.toLowerCase();
    const isInteractiveTarget = Boolean(e.target && e.target.closest && e.target.closest('button, a, summary'));

    // Atalhos globais
    if (lower === 'f') {
      e.preventDefault();
      toggleFullscreen();
      return;
    }
    if (key === '?' || lower === 'h') {
      e.preventDefault();
      el.dialogShortcuts.showModal();
      return;
    }
    if (lower === 'a') {
      e.preventDefault();
      el.dialogAudio.showModal();
      return;
    }

    // Ecrã inicial
    if (state.view === 'start') {
      if (key === 'Enter' && !isInteractiveTarget) {
        e.preventDefault();
        startNewGame();
      }
      return;
    }

    // Ecrã final
    if (state.view === 'summary') {
      if (key === 'Enter' && !isInteractiveTarget) {
        e.preventDefault();
        startNewGame();
      }
      return;
    }

    // Vista de jogo
    if (key === ' ') {
      if (!isInteractiveTarget) {
        e.preventDefault();
        togglePlayPause();
      }
      return;
    }
    if (lower === 'p') {
      e.preventDefault();
      togglePlayPause();
      return;
    }
    if (lower === 'r') {
      e.preventDefault();
      replayAudio();
      return;
    }
    if (lower === 'm') {
      e.preventDefault();
      el.quizAudio.muted = !el.quizAudio.muted;
      updateMuteUI();
      announce(el.quizAudio.muted ? 'Som silenciado.' : 'Som reposto.');
      return;
    }
    if (key === 'ArrowRight') {
      e.preventDefault();
      goToRoundPos(state.currentPos + 1, 1);
      return;
    }
    if (key === 'ArrowLeft') {
      e.preventDefault();
      if (state.currentPos > 0) goToRoundPos(state.currentPos - 1, 1);
      return;
    }

    if (state.step === 1) {
      if (lower === 'd') {
        e.preventDefault();
        revealNextHint();
      } else if (key === '1' || key === '2' || key === '3') {
        e.preventDefault();
        revealHint(Number(key) - 1, false);
      } else if (lower === 't') {
        e.preventDefault();
        toggleTimer();
      } else if (key === '0') {
        e.preventDefault();
        resetTimer();
        announce('Temporizador reiniciado.');
      } else if (lower === 'v') {
        e.preventDefault();
        revealAnswerStep();
      } else if (key === 'Enter' && !isInteractiveTarget) {
        e.preventDefault();
        revealAnswerStep();
      }
    } else if (state.step === 2) {
      if (lower === 'b' || key === 'Backspace') {
        e.preventDefault();
        backToListenStep();
      } else if (key === 'Enter' && !isInteractiveTarget) {
        e.preventDefault();
        goToRoundPos(state.currentPos + 1, 1);
      }
    }
  }

  // =========================================================================
  // Ligação de Eventos e Arranque
  // =========================================================================

  function bindEvents() {
    // Topbar
    el.btnHome.addEventListener('click', () => showView('start'));
    el.btnTopbarProgress.addEventListener('click', openRoundPicker);
    el.btnAudioStatus.addEventListener('click', () => el.dialogAudio.showModal());
    el.btnSnowToggle.addEventListener('click', () => setSnowEnabled(!state.snowEnabled));
    el.btnSfxToggle.addEventListener('click', () => {
      state.sfxEnabled = !state.sfxEnabled;
      updateSfxButton();
      if (state.sfxEnabled) playSfx('hint');
    });
    el.btnShortcuts.addEventListener('click', () => el.dialogShortcuts.showModal());
    el.btnFullscreen.addEventListener('click', toggleFullscreen);
    document.addEventListener('fullscreenchange', updateFullscreenUI);
    document.addEventListener('webkitfullscreenchange', updateFullscreenUI);

    // Ecrã inicial — seletor de edição
    for (const radio of document.querySelectorAll('input[name="game-edition"]')) {
      radio.addEventListener('change', (e) => {
        if (e.target.checked) {
          selectEdition(e.target.value, true);
        }
      });
    }

    el.btnOpenAudioDetails.addEventListener('click', () => el.dialogAudio.showModal());
    el.btnUploadMp3sStart.addEventListener('click', () => el.inputMp3Bulk.click());
    el.btnStartGame.addEventListener('click', startNewGame);
    el.btnPickRound.addEventListener('click', () => {
      readSetupOptions();
      buildOrder();
      openRoundPicker();
    });

    // Leitor
    el.btnPlayPause.addEventListener('click', togglePlayPause);
    el.btnReplay.addEventListener('click', replayAudio);
    el.btnMute.addEventListener('click', () => {
      el.quizAudio.muted = !el.quizAudio.muted;
      updateMuteUI();
    });
    el.btnRetryCurrentAudio.addEventListener('click', async () => {
      const round = currentRound();
      const map = getAudioMap();
      const info = map.get(round.id);
      if (info && info.status !== 'loaded' && info.status !== 'embedded') {
        info.status = 'checking';
      }
      renderAudioSummaryUI();
      loadCurrentRoundAudio(false);
      const res = await probeSingleFile(round);
      const updated = map.get(round.id);
      if (updated && updated.status !== 'loaded' && updated.status !== 'embedded') {
        updated.status = res.status;
        updated.duration = res.duration;
      }
      renderAudioSummaryUI();
      loadCurrentRoundAudio(false);
      announce(
        isAvailable(map.get(round.id))
          ? `${round.file} encontrado e pronto.`
          : `${round.file} continua em falta em ${currentAudioDir()}/.`
      );
    });
    el.btnUploadSingleAudio.addEventListener('click', () => el.inputMp3Single.click());

    // Temporizador
    el.btnTimerToggle.addEventListener('click', toggleTimer);
    el.btnTimerReset.addEventListener('click', resetTimer);
    el.btnTimerPlus10.addEventListener('click', () => addTimerSeconds(10));

    // Dicas
    el.btnNextHint.addEventListener('click', revealNextHint);
    el.hintsGrid.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-hint-btn]');
      if (!btn) return;
      revealHint(Number(btn.dataset.hintBtn), false);
    });

    // Navegação Passo 1
    el.btnPrevRound.addEventListener('click', () => {
      if (state.currentPos > 0) goToRoundPos(state.currentPos - 1, 1);
    });
    el.btnSkipRound.addEventListener('click', () => goToRoundPos(state.currentPos + 1, 1));
    el.btnReveal.addEventListener('click', revealAnswerStep);

    // Passo 2
    el.btnRevealPlay.addEventListener('click', togglePlayPause);
    el.btnRevealReplay.addEventListener('click', replayAudio);
    el.btnMarkHit.addEventListener('click', () => setRoundOutcome('hit'));
    el.btnMarkMiss.addEventListener('click', () => setRoundOutcome('miss'));
    el.btnBackToHints.addEventListener('click', backToListenStep);
    el.btnNextRound.addEventListener('click', () => goToRoundPos(state.currentPos + 1, 1));

    // Resumo
    el.btnPlayAgain.addEventListener('click', startNewGame);
    el.btnSummaryHome.addEventListener('click', () => showView('start'));

    // Dialog de áudios
    el.btnRescanAudio.addEventListener('click', () => {
      probeAllAudio(false);
      announce(`A reverificar ficheiros em ${currentAudioDir()}/.`);
    });
    el.btnUploadMp3sDialog.addEventListener('click', () => el.inputMp3Bulk.click());

    // Inputs de ficheiro
    el.inputMp3Bulk.addEventListener('change', (e) => {
      handleBulkFiles(e.target.files);
      e.target.value = '';
    });
    el.inputMp3Single.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) {
        const round = currentRound();
        assignLocalFileToRound(round.id, file);
        renderAudioSummaryUI();
        loadCurrentRoundAudio(true);
        announce(`Ficheiro ${file.name} carregado para a ronda ${round.id}.`);
      }
      e.target.value = '';
    });

    // Teclado
    document.addEventListener('keydown', handleGlobalKeydown);
  }

  function init() {
    initDialogLightDismissFallback();
    initVisualizer();
    initTimerRing();
    initSnow();
    updateSfxButton();
    updateFullscreenUI();
    bindAudioEvents();
    bindEvents();
    selectEdition(state.editionId, false);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
