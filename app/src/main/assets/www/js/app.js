(function () {
  'use strict';

  const Store = window.WorkoutStore;
  const AI = window.AIEngine;
  const Watch = window.WatchSync;

  // ==================== RUNTIME STATE ====================
  let editingUid = null;
  let activeLibraryFilter = 'all';
  let historyExpanded = false;
  let logsExpanded = false;
  let toastTimer = null;
  let toastHideTimer = null;
  let autoSyncTimer = null;
  let autoNutrTimer = null;
  let lastAutoSyncLabel = '';
  let wasBleConnected = false;
  let lastFgWatchSyncAt = 0;
  let player3dCtrl = null;
  let modal3dCtrl = null;
  let modal3dSlow = false;
  let currentModal3dTip = '';
  let lastReminderKey = '';
  let simulatedHr = null;
  let currentMainTab = 'tab-plan';
  const TAB_ORDER = ['tab-plan', 'tab-workout', 'tab-ai', 'tab-watch'];

  // Live Workout Player State
  const player = {
    dayIndex: Store.getTodayDayIndex(),
    exIndex: 0,
    setIndex: 1,
    phase: 'idle', // idle | work | rest
    remainingSec: 0,
    totalPhaseSec: 1,
    paused: false,
    startedAt: null,
    elapsedSec: 0,
    timerId: null,
    elapsedId: null
  };

  // ==================== DOM HELPERS ====================
  function $(id) {
    return document.getElementById(id);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatSimpleMarkdown(str) {
    return escapeHtml(str).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>');
  }

  function formatClock(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
  }

  function formatShortTime(iso) {
    try {
      const d = new Date(iso);
      return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) + ' ' +
        d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
    } catch (e) {
      return '';
    }
  }

  function updateAutoSyncBadge(statusText) {
    if (statusText) lastAutoSyncLabel = statusText;
    const text = lastAutoSyncLabel || (Store.getState().profile.autoPushWatch ? '⚡ Tự động: Bật' : 'Tự động: Tắt');
    if ($('autoPushBadge')) $('autoPushBadge').textContent = text;
    if ($('autoPilotLastSync')) $('autoPilotLastSync').textContent = text;
  }

  function scheduleAutoDayPush(reason, delayMs) {
    const st = Store.getState();
    if (!st.profile.autoPushWatch) return;
    const ws = Watch.getStatus();
    if (!ws.bleConnected && ws.notifPermission !== 'granted') return;
    clearTimeout(autoSyncTimer);
    updateAutoSyncBadge('🔄 Đang đồng bộ...');
    autoSyncTimer = setTimeout(async () => {
      try {
        const cur = Store.getState();
        const day = cur.weekPlan[cur.selectedDayIndex] || cur.weekPlan[0];
        if (!day) return;
        const stats = Store.estimateDayStats(day);
        const first = day.exercises[0];
        await Watch.pushToWatch({
          title: day.shortLabel + ': ' + day.title,
          body: formatDayWatchList(day),
          header: 'TỰ ĐỘNG • ' + day.shortLabel,
          screenTitle: day.title,
          line1: day.exercises.length + ' bài • ~' + stats.totalMin + ' phút',
          line2: first ? ('1. ' + shortenExName(first.name)) : 'Sẵn sàng tập',
          kind: 'workout'
        });
        const hm = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
        updateAutoSyncBadge('✓ Đã đồng bộ ' + hm);
      } catch (e) {
        updateAutoSyncBadge('⚡ Tự động: Bật');
      }
    }, delayMs || 1800);
  }

  function scheduleAutoNutritionPush() {
    const st = Store.getState();
    if (!st.profile.autoPushWatch) return;
    const ws = Watch.getStatus();
    if (!ws.bleConnected && ws.notifPermission !== 'granted') return;
    clearTimeout(autoNutrTimer);
    autoNutrTimer = setTimeout(() => {
      try {
        const meals = getTodayMeals();
        const targets = getMacroTargets();
        const kcal = meals.reduce((s, x) => s + (Number(x.kcal) || 0), 0);
        const pro = meals.reduce((s, x) => s + (Number(x.protein) || 0), 0);
        Watch.pushToWatch({
          title: '🍽 Dinh dưỡng hôm nay',
          body: kcal + '/' + targets.kcal + ' kcal • Đạm ' + pro + '/' + targets.protein + 'g',
          header: 'DINH DƯỠNG',
          kind: 'workout'
        });
        const hm = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
        updateAutoSyncBadge('✓ Đã đồng bộ ' + hm);
      } catch (e) { /* ignore */ }
    }, 2200);
  }

  function iosHaptic(ms) {
    try {
      if (Watch && Watch.vibratePhone) Watch.vibratePhone(ms || 12);
    } catch (e) {
      // ignore haptic restrictions
    }
  }

  function triggerPaneMotion(el) {
    if (!el) return;
    el.classList.remove('ios-pane-enter');
    void el.offsetWidth;
    el.classList.add('ios-pane-enter');
  }

  function syncIosSegmentedBar(barSelector, btnSelector, instant) {
    const bar = typeof barSelector === 'string' ? document.querySelector(barSelector) : barSelector;
    if (!bar) return;
    const activeBtn = bar.querySelector(btnSelector + '.active');
    let pill = bar.querySelector(':scope > .ios-seg-indicator');
    if (!activeBtn || activeBtn.offsetWidth === 0 || activeBtn.offsetHeight === 0) {
      if (pill) pill.style.opacity = '0';
      return;
    }
    if (!pill) {
      pill = document.createElement('span');
      pill.className = 'ios-seg-indicator';
      pill.setAttribute('aria-hidden', 'true');
      bar.insertBefore(pill, bar.firstChild);
    }
    bar.classList.add('has-ios-indicator');
    const prevTransition = pill.style.transition;
    if (instant) pill.style.transition = 'none';
    const x = activeBtn.offsetLeft;
    const y = activeBtn.offsetTop;
    pill.style.width = activeBtn.offsetWidth + 'px';
    pill.style.height = activeBtn.offsetHeight + 'px';
    pill.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)';
    pill.style.opacity = '1';
    if (instant) {
      void pill.offsetWidth;
      pill.style.transition = prevTransition;
    }
  }

  function syncAllIosIndicators(instant) {
    syncIosSegmentedBar('.bottom-nav', '.nav-btn', instant);
    syncIosSegmentedBar('#planSubTabs', '.subtab-pill', instant);
    syncIosSegmentedBar('#workoutModeSwitch', '.subtab-pill', instant);
  }

  function showToast(msg, durationMs) {
    const el = $('toast');
    if (!el) return;
    clearTimeout(toastTimer);
    clearTimeout(toastHideTimer);
    el.textContent = msg;
    el.classList.remove('hidden', 'toast-out', 'toast-in');
    void el.offsetWidth;
    el.classList.add('toast-in');
    toastTimer = setTimeout(() => {
      el.classList.remove('toast-in');
      el.classList.add('toast-out');
      toastHideTimer = setTimeout(() => {
        if (el.classList.contains('toast-out')) {
          el.classList.add('hidden');
          el.classList.remove('toast-out');
        }
      }, 220);
    }, durationMs || 3000);
  }

  function openModal(id) {
    const el = $(id);
    if (!el) return;
    el.classList.remove('closing', 'hidden');
    iosHaptic(12);
  }

  function closeModal(id) {
    const el = $(id);
    if (!el) return;
    if (id === 'remoteCameraModal' && typeof stopRemoteCameraStream === 'function') {
      stopRemoteCameraStream(true);
    }
    if (id === 'breathingModal' && typeof stopBreathingSession === 'function') {
      stopBreathingSession();
    }
    if (id === 'warmupModal' && typeof stopWarmupRunner === 'function') {
      stopWarmupRunner();
    }
    if (id === 'exercise3dModal' && modal3dCtrl) {
      modal3dCtrl.stop();
    }
    if (el.classList.contains('hidden')) return;
    el.classList.add('closing');
    setTimeout(() => {
      if (el.classList.contains('closing')) {
        el.classList.add('hidden');
        el.classList.remove('closing');
      }
    }, 210);
  }

  // ==================== AUDIO & VOICE COACH ====================
  function playBeep(freq, durMs) {
    const st = Store.getState();
    if (!st.profile.soundEnabled) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq || 720;
      gain.gain.value = 0.08;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      setTimeout(() => {
        osc.stop();
        ctx.close().catch(() => {});
      }, durMs || 140);
    } catch (e) {
      // ignore audio restrictions
    }
  }

  function speakVi(text) {
    const st = Store.getState();
    if (!st.profile.voiceEnabled || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'vi-VN';
      utter.rate = 1.05;
      window.speechSynthesis.speak(utter);
    } catch (e) {
      // ignore speech errors
    }
  }

  // ==================== TAB SWITCHING ====================
  function switchTab(tabId) {
    const prevIdx = TAB_ORDER.indexOf(currentMainTab);
    const nextIdx = TAB_ORDER.indexOf(tabId);
    const slideClass = (prevIdx >= 0 && nextIdx >= 0 && prevIdx !== nextIdx)
      ? (nextIdx > prevIdx ? 'slide-from-right' : 'slide-from-left')
      : '';

    document.querySelectorAll('.tab-panel').forEach((p) => {
      const isTarget = p.id === tabId;
      p.classList.remove('slide-from-right', 'slide-from-left');
      p.classList.toggle('active', isTarget);
      if (isTarget && slideClass) {
        void p.offsetWidth;
        p.classList.add(slideClass);
      }
    });
    document.querySelectorAll('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tabId));

    if (tabId !== currentMainTab) {
      iosHaptic(12);
      currentMainTab = tabId;
    }

    if (tabId === 'tab-workout') {
      syncPlayerToDayIfIdle();
      renderWorkoutTab();
    } else {
      if (player3dCtrl) player3dCtrl.stop();
      if (tabId === 'tab-watch') {
        renderWatchTab();
      } else if (tabId === 'tab-ai') {
        renderChat();
      }
    }
    if (tabId !== 'tab-ai') {
      window.scrollTo(0, 0);
    }
    requestAnimationFrame(() => syncAllIosIndicators(false));
  }

  // ==================== RENDERING ====================
  function renderHeader() {
    const st = Store.getState();
    const ws = Watch.getStatus();
    $('planVersionBadge').textContent = 'AI v' + (st.planVersion || 1);

    const dot = $('headerStatusDot');
    const txt = $('headerStatusText');
    dot.className = 'dot';

    if (ws.bleConnected) {
      dot.classList.add('ble');
      txt.textContent = 'BLE Đã kết nối';
    } else if (st.profile.syncMode === 'ble') {
      dot.classList.add('warn');
      txt.textContent = 'BLE chưa kết nối';
    } else if (ws.notifPermission === 'granted') {
      txt.textContent = 'Song song Da Fit • Sẵn sàng';
    } else {
      txt.textContent = 'Song song Da Fit';
    }
  }

  function renderWatchMirrors() {
    const st = Store.getState();
    const scr = st.watchScreen;
    const ws = Watch.getStatus();
    const nowTime = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    const hrVal = ws.heartRate || simulatedHr;

    // Tab 2 mini preview
    $('mwBadge').textContent = (ws.bleConnected ? 'BLE' : 'DA FIT');
    $('mwClock').textContent = nowTime;
    $('mwTitle').textContent = scr.title || 'Sẵn sàng';
    $('mwSub').textContent = scr.line1 || 'Bấm Bắt đầu để tập';
    $('mwHr').textContent = hrVal ? String(hrVal) : '--';

    // Tab 4 full preview
    $('wsBadge').textContent = scr.badge || 'FB058 SYNC';
    $('wsTime').textContent = nowTime;
    $('wsHeader').textContent = scr.header || ('AI v' + st.planVersion);
    $('wsTitle').textContent = scr.title || 'Giảm mỡ – Tăng cơ';
    $('wsLine1').textContent = scr.line1 || '';
    $('wsLine2').textContent = scr.line2 || '';

    // Modal preview
    $('mwsBadge').textContent = scr.badge || 'FB058 SYNC';
    $('mwsTime').textContent = nowTime;
    $('mwsHeader').textContent = scr.header || ('AI v' + st.planVersion);
    $('mwsTitle').textContent = scr.title || 'Giảm mỡ – Tăng cơ';
    $('mwsLine1').textContent = scr.line1 || '';
    $('mwsLine2').textContent = scr.line2 || '';
    $('mwsTimestamp').textContent = 'Cập nhật gần nhất: ' + formatShortTime(scr.updatedAt);
  }

  function renderPlanTab() {
    const st = Store.getState();
    const profile = st.profile;
    const todayIdx = Store.getTodayDayIndex();
    const selectedDay = st.weekPlan[st.selectedDayIndex] || st.weekPlan[0];
    const dayStats = Store.estimateDayStats(selectedDay);

    $('profileLevelVal').textContent = String(profile.level || 2);
    $('equipmentSelect').value = profile.equipment || 'none';
    $('durationSelect').value = String(profile.durationMin || 25);

    const kneeBtn = $('kneeSafeToggle');
    kneeBtn.classList.toggle('active', Boolean(profile.kneeSafe));
    $('kneeSafeState').textContent = profile.kneeSafe ? 'Bật' : 'Tắt';

    $('statStreak').textContent = String(Store.getStreakDays(st.workoutLogs));
    $('statSessions').textContent = String(st.workoutLogs.length);
    $('statTodayKcal').textContent = '~' + dayStats.totalKcal;
    $('autoPushBadge').textContent = lastAutoSyncLabel || ('⚡ Tự đồng bộ: ' + (profile.autoPushWatch ? 'Bật' : 'Tắt'));
    if ($('autoPilotLastSync')) {
      $('autoPilotLastSync').textContent = lastAutoSyncLabel || (profile.autoPushWatch ? 'Tự động' : 'Tắt');
    }

    // Completed day keys this week
    const doneDays = new Set();
    st.workoutLogs.forEach((l) => {
      if (typeof l.dayIndex === 'number') {
        const diffDays = (Date.now() - new Date(l.timestamp).getTime()) / (1000 * 60 * 60 * 24);
        if (diffDays < 7) doneDays.add(l.dayIndex);
      }
    });

    // Day strip
    const strip = $('dayStrip');
    const streakBar = $('weekStreakBar');
    if (streakBar) {
      streakBar.innerHTML = st.weekPlan.map((d) => {
        const cls = ['streak-pill'];
        if (doneDays.has(d.dayIndex)) cls.push('done');
        if (d.dayIndex === todayIdx) cls.push('today');
        return '<div class="' + cls.join(' ') + '">' + escapeHtml(d.shortLabel) + (doneDays.has(d.dayIndex) ? ' ✓' : '') + '</div>';
      }).join('');
    }
    if (typeof renderBodyMetrics === 'function') renderBodyMetrics();
    if (typeof renderCurriculumCard === 'function') renderCurriculumCard();
    if (typeof renderDailyMeals === 'function') renderDailyMeals();
    if (typeof renderDailyWater === 'function') renderDailyWater();
    if (typeof renderWeeklyAnalytics === 'function') renderWeeklyAnalytics();
    if (typeof renderAchievementBadges === 'function') renderAchievementBadges();
    if (typeof renderPrWall === 'function') renderPrWall();
    if (typeof renderReadinessCard === 'function') renderReadinessCard();
    if (typeof renderCheckinBar === 'function') renderCheckinBar();
    if (typeof renderDailyHabits === 'function') renderDailyHabits();
    strip.innerHTML = st.weekPlan.map((d) => {
      const classes = ['day-pill'];
      if (d.dayIndex === st.selectedDayIndex) classes.push('active');
      if (d.dayIndex === todayIdx) classes.push('today');
      if (d.isRest) classes.push('rest');
      if (doneDays.has(d.dayIndex)) classes.push('done');
      return (
        '<button type="button" class="' + classes.join(' ') + '" data-day="' + d.dayIndex + '">' +
        '<span class="dp-label">' + escapeHtml(d.shortLabel) + '</span>' +
        '<span class="dp-dot"></span>' +
        '</button>'
      );
    }).join('');

    strip.querySelectorAll('.day-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cur = Store.getState();
        cur.selectedDayIndex = parseInt(btn.dataset.day, 10);
        Store.saveState(cur);
        renderPlanTab();
      });
    });

    // Day summary
    $('selectedDayKicker').textContent = selectedDay.dayIndex === todayIdx
      ? 'Hôm nay • ' + selectedDay.shortLabel
      : 'Lịch ngày ' + selectedDay.shortLabel;
    $('selectedDayTitle').textContent = selectedDay.title;
    $('selectedDayMeta').textContent =
      selectedDay.exercises.length + ' bài • ~' + dayStats.totalMin + ' phút • ~' + dayStats.totalKcal + ' kcal';

    // Exercise list
    const listEl = $('exerciseList');
    if (!selectedDay.exercises.length) {
      listEl.innerHTML = '<div class="card"><p class="muted-note">Chưa có bài tập nào cho ngày này. Bấm "+ Thêm bài" để tạo danh sách riêng.</p></div>';
    } else {
      listEl.innerHTML = selectedDay.exercises.map((item, idx) => {
        const meta = Store.GROUP_META[item.group] || { icon: '💪', label: 'Bài tập' };
        const targetText = Store.formatTarget(item);
        return (
          '<div class="ex-card">' +
            '<button type="button" class="ex-3d-thumb" data-demo-id="' + escapeHtml(item.exerciseId || '') + '" data-demo-group="' + escapeHtml(item.group || 'upper') + '" data-demo-name="' + escapeHtml(item.name || '') + '" data-demo-tip="' + escapeHtml(item.tip || '') + '" title="Xem mô phỏng 3D">' +
              '<canvas class="ex-3d-mini" width="112" height="112"></canvas>' +
              '<span class="ex-3d-badge">3D</span>' +
            '</button>' +
            '<div class="ex-body" data-edit-uid="' + escapeHtml(item.uid) + '">' +
              '<div class="ex-name">' + escapeHtml(item.name) + '</div>' +
              '<div class="ex-meta">' + item.sets + ' hiệp × ' + targetText + ' • Nghỉ ' + item.restSec + 's' + (item.weightKg > 0 ? (' <span class="ex-wt-tag">🏋 ' + item.weightKg + 'kg</span>') : '') + '</div>' +
              '<div class="ex-tip">' + escapeHtml(item.tip || '') + '</div>' +
            '</div>' +
            '<div class="ex-actions">' +
              '<button type="button" class="ex-move-btn ex-swap-btn" data-swap-idx="' + idx + '" title="Đổi bài tương đương">⇄</button>' +
              '<button type="button" class="ex-move-btn" data-move="up" data-idx="' + idx + '"' + (idx === 0 ? ' disabled' : '') + ' title="Đưa lên">▲</button>' +
              '<button type="button" class="ex-move-btn" data-move="down" data-idx="' + idx + '"' + (idx === selectedDay.exercises.length - 1 ? ' disabled' : '') + ' title="Đưa xuống">▼</button>' +
            '</div>' +
          '</div>'
        );
      }).join('');

      listEl.querySelectorAll('.ex-3d-thumb').forEach((btn) => {
        const cv = btn.querySelector('.ex-3d-mini');
        if (window.Exercise3D && cv) {
          window.Exercise3D.renderStaticPreview(cv, btn.dataset.demoId, btn.dataset.demoGroup);
        }
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          openExercise3dModal(btn.dataset.demoId, btn.dataset.demoGroup, btn.dataset.demoName, btn.dataset.demoTip);
        });
      });
      listEl.querySelectorAll('[data-edit-uid]').forEach((el) => {
        el.addEventListener('click', () => openEditExerciseModal(el.dataset.editUid));
      });
      listEl.querySelectorAll('.ex-swap-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          swapExerciseAt(st.selectedDayIndex, parseInt(btn.dataset.swapIdx, 10));
        });
      });
      listEl.querySelectorAll('.ex-move-btn[data-move]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = parseInt(btn.dataset.idx, 10);
          const dir = btn.dataset.move === 'up' ? -1 : 1;
          moveExercise(st.selectedDayIndex, idx, idx + dir);
        });
      });
    }

    // Upgrade history
    $('historyCountLabel').textContent = st.upgradeHistory.length + ' phiên bản đã lưu';
    const histEl = $('upgradeHistoryList');
    histEl.innerHTML = st.upgradeHistory.slice(0, 12).map((h) => {
      const changesHtml = Array.isArray(h.changes) && h.changes.length
        ? '<ul class="history-changes">' + h.changes.map((c) => '<li>' + escapeHtml(c) + '</li>').join('') + '</ul>'
        : '';
      return (
        '<div class="history-item">' +
          '<div class="history-item-head">' +
            '<span class="history-item-ver">AI v' + h.version + (h.watchSynced ? ' • ✓ Đã đẩy FB058' : '') + '</span>' +
            '<span class="history-item-time">' + formatShortTime(h.timestamp) + '</span>' +
          '</div>' +
          '<div class="history-item-sum">' + escapeHtml(h.summary) + '</div>' +
          changesHtml +
        '</div>'
      );
    }).join('');
  }

  function moveExercise(dayIdx, fromIdx, toIdx) {
    const st = Store.getState();
    const list = st.weekPlan[dayIdx].exercises;
    if (toIdx < 0 || toIdx >= list.length) return;
    const [moved] = list.splice(fromIdx, 1);
    list.splice(toIdx, 0, moved);
    Store.saveState(st);
    renderPlanTab();
  }

  // ==================== WATCH TEXT & 240x296 WATCH FACE GENERATOR ====================
  function shortenExName(name) {
    return String(name || '')
      .replace(/\s*\([^)]*\)\s*/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function formatDayWatchList(day) {
    if (!day || !Array.isArray(day.exercises) || !day.exercises.length) {
      return 'Chưa có bài tập nào.';
    }
    if (AI && AI.formatDayWatchBody) {
      return AI.formatDayWatchBody(day);
    }
    return day.exercises.slice(0, 6).map((ex, idx) => {
      const unit = ex.type === 'time' ? (ex.target + 's') : String(ex.target);
      return (idx + 1) + '. ' + shortenExName(ex.name) + ' ' + ex.sets + 'x' + unit;
    }).join('\n');
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function truncateCanvasText(ctx, text, maxWidth) {
    let s = String(text || '');
    if (ctx.measureText(s).width <= maxWidth) return s;
    while (s.length > 3 && ctx.measureText(s + '…').width > maxWidth) {
      s = s.slice(0, -1);
    }
    return s + '…';
  }

  function renderWatchFaceCanvas() {
    const canvas = $('watchFaceCanvas');
    if (!canvas || !canvas.getContext) return;
    const ctx = canvas.getContext('2d');
    const W = canvas.width;  // 480 (2x 240)
    const H = canvas.height; // 592 (2x 296)

    const st = Store.getState();
    const day = st.weekPlan[st.selectedDayIndex] || st.weekPlan[0];
    const contentMode = ($('wfContentSelect') && $('wfContentSelect').value) || 'week';
    const clockPos = ($('wfClockPosSelect') && $('wfClockPosSelect').value) || 'top';
    const themeKey = ($('wfThemeSelect') && $('wfThemeSelect').value) || 'oled';

    const themes = {
      oled: { bg1: '#04070b', bg2: '#09121a', card: 'rgba(255,255,255,0.08)', accent: '#2dd4bf', accent2: '#a3e635', title: '#ffffff', text: '#e2e8f0', muted: '#94a3b8' },
      navy: { bg1: '#071524', bg2: '#0c2338', card: 'rgba(56,189,248,0.13)', accent: '#38bdf8', accent2: '#2dd4bf', title: '#f8fafc', text: '#e0f2fe', muted: '#7dd3fc' },
      sport: { bg1: '#120a21', bg2: '#1d0f35', card: 'rgba(192,132,252,0.14)', accent: '#c084fc', accent2: '#facc15', title: '#faf5ff', text: '#f3e8ff', muted: '#c4b5fd' }
    };
    const th = themes[themeKey] || themes.oled;

    // Pure full-bleed background gradient (no watermark, no outer stroke)
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, th.bg1);
    bg.addColorStop(1, th.bg2);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle corner ambient glow
    const glowY = clockPos === 'bottom' ? H * 0.16 : H * 0.18;
    const glow = ctx.createRadialGradient(W * 0.82, glowY, 16, W * 0.82, glowY, 220);
    glow.addColorStop(0, themeKey === 'sport' ? 'rgba(192,132,252,0.16)' : 'rgba(45,212,191,0.14)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // Exact calibrated safe zones for GOOJODOQ FB058 Da Fit clock overlay
    let startY = 48;
    let endY = 544;
    if (clockPos === 'top') {
      // Top 250px reserved cleanly for ♥ BPM + 09:28 + SUN 0928
      startY = 250;
      endY = 552;
    } else if (clockPos === 'bottom') {
      // Bottom 246px reserved cleanly for Da Fit clock
      startY = 44;
      endY = 346;
    }

    const basePadX = 34;
    const baseInnerW = W - basePadX * 2;
    const availH = endY - startY;

    // Compact single-line header
    const headerH = 34;
    const pillText = contentMode === 'week'
      ? ('C' + (st.profile.level || 2) + ' • TẠI NHÀ')
      : ('v' + (st.planVersion || 1) + ' • C' + (st.profile.level || 2));
    ctx.font = '700 16px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    const pillW = ctx.measureText(pillText).width + 22;
    const pillX = basePadX + baseInnerW - pillW;
    drawRoundedRect(ctx, pillX, startY + 2, pillW, 30, 15);
    ctx.fillStyle = themeKey === 'sport' ? 'rgba(192,132,252,0.22)' : 'rgba(45,212,191,0.18)';
    ctx.fill();
    ctx.fillStyle = th.accent;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillText(pillText, pillX + pillW / 2, startY + 17);

    ctx.textAlign = 'left';
    ctx.fillStyle = th.title;
    ctx.font = '800 22px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    const cleanTitle = contentMode === 'week'
      ? 'LỊCH TẬP CẢ TUẦN'
      : (day.shortLabel + ' • ' + day.title);
    ctx.fillText(truncateCanvasText(ctx, cleanTitle, baseInnerW - pillW - 12), basePadX, startY + 17);

    // Subtle divider line under header
    const divY = startY + headerH + 4;
    ctx.fillStyle = themeKey === 'sport' ? 'rgba(192,132,252,0.28)' : 'rgba(45,212,191,0.25)';
    ctx.fillRect(basePadX, divY, baseInnerW, 2);

    const listTop = divY + 8;
    const listAvail = Math.max(120, endY - listTop);

    if (contentMode === 'week') {
      // 7-day weekly overview — set watch face once, use every day!
      const days = st.weekPlan || [];
      const rowGap = 5;
      const rowH = Math.min(44, Math.floor((listAvail - rowGap * Math.max(0, days.length - 1)) / Math.max(1, days.length)));

      for (let i = 0; i < days.length; i++) {
        const d = days[i];
        const ry = listTop + i * (rowH + rowGap);
        const nearCurve = (ry + rowH > H - 96) || (ry < 82);
        const padX = nearCurve ? 46 : 32;
        const innerW = W - padX * 2;

        drawRoundedRect(ctx, padX, ry, innerW, rowH, 10);
        ctx.fillStyle = th.card;
        ctx.fill();

        // Day short label badge on left (T2..CN)
        const dayBadgeW = 48;
        const dayBadgeH = Math.max(20, rowH - 8);
        drawRoundedRect(ctx, padX + 5, ry + Math.round((rowH - dayBadgeH) / 2), dayBadgeW, dayBadgeH, 7);
        ctx.fillStyle = d.isRest
          ? 'rgba(74,222,128,0.2)'
          : (themeKey === 'sport' ? 'rgba(192,132,252,0.24)' : 'rgba(45,212,191,0.22)');
        ctx.fill();

        ctx.fillStyle = d.isRest ? '#4ade80' : th.accent;
        ctx.font = '800 15px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(d.shortLabel || ('N' + (i + 1)), padX + 5 + dayBadgeW / 2, ry + rowH / 2);

        // Duration / rest pill on right
        const rightStr = d.isRest ? 'Nhẹ' : ('~' + Store.estimateDayStats(d).totalMin + 'p');
        ctx.font = '700 14px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        const rightW = Math.max(46, ctx.measureText(rightStr).width + 12);
        ctx.fillStyle = d.isRest ? '#86efac' : th.accent2;
        ctx.textAlign = 'right';
        ctx.fillText(rightStr, padX + innerW - 10, ry + rowH / 2);

        // Day title in middle
        ctx.textAlign = 'left';
        ctx.fillStyle = d.isRest ? '#cbd5e1' : th.text;
        ctx.font = '700 ' + (rowH >= 36 ? '17' : '15') + 'px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        const maxTitleW = innerW - dayBadgeW - rightW - 28;
        ctx.fillText(truncateCanvasText(ctx, d.title || '', maxTitleW), padX + dayBadgeW + 14, ry + rowH / 2);
      }
      return;
    }

    // Single-day corner-safe exercise rows
    const maxItems = Math.min(day.exercises.length, clockPos === 'none' ? 6 : 5);
    const rowGap = 7;
    const rowH = Math.min(52, Math.floor((listAvail - rowGap * Math.max(0, maxItems - 1)) / Math.max(1, maxItems)));

    for (let i = 0; i < maxItems; i++) {
      const ex = day.exercises[i];
      const ry = listTop + i * (rowH + rowGap);
      // Extra horizontal inset on rows near the FB058 strongly rounded corners
      const nearBottomCurve = (ry + rowH > H - 96);
      const nearTopCurve = (ry < 82);
      const padX = (nearBottomCurve || nearTopCurve) ? 44 : basePadX;
      const innerW = W - padX * 2;

      drawRoundedRect(ctx, padX, ry, innerW, rowH, 13);
      ctx.fillStyle = th.card;
      ctx.fill();

      // Right-aligned sets x target badge
      const badgeStr = ex.sets + '×' + ex.target + (ex.type === 'time' ? 's' : '');
      const badgeFontSize = rowH >= 44 ? 19 : 17;
      ctx.font = '800 ' + badgeFontSize + 'px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      const badgeW = Math.max(72, ctx.measureText(badgeStr).width + 18);
      const badgeH = Math.min(30, rowH - 10);
      const bx = padX + innerW - badgeW - 7;
      const by = ry + Math.round((rowH - badgeH) / 2);
      drawRoundedRect(ctx, bx, by, badgeW, badgeH, 9);
      ctx.fillStyle = themeKey === 'sport' ? 'rgba(250,204,21,0.2)' : 'rgba(163,230,53,0.18)';
      ctx.fill();

      ctx.fillStyle = th.accent2;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      ctx.fillText(badgeStr, bx + badgeW / 2, by + badgeH / 2);

      // Left-aligned exercise name
      ctx.textAlign = 'left';
      ctx.fillStyle = th.text;
      const nameFontSize = rowH >= 46 ? 20 : 18;
      ctx.font = '700 ' + nameFontSize + 'px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      const maxNameW = innerW - badgeW - 28;
      const label = (i + 1) + '. ' + shortenExName(ex.name);
      ctx.fillText(truncateCanvasText(ctx, label, maxNameW), padX + 12, ry + rowH / 2);
    }

    if (day.exercises.length > maxItems && availH >= 280) {
      ctx.fillStyle = th.muted;
      ctx.font = '600 15px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText('+ ' + (day.exercises.length - maxItems) + ' bài nữa trong app', W / 2, Math.min(H - 18, endY + 18));
      ctx.textAlign = 'left';
    }
  }

  function openWatchFaceModal() {
    renderWatchFaceCanvas();
    openModal('watchFaceModal');
  }

  function getWatchFaceFilename() {
    const st = Store.getState();
    const contentMode = ($('wfContentSelect') && $('wfContentSelect').value) || 'week';
    if (contentMode === 'week') {
      return 'FB058-lich-ca-tuan-v' + (st.planVersion || 1) + '.png';
    }
    const day = st.weekPlan[st.selectedDayIndex] || st.weekPlan[0];
    return 'FB058-lich-tap-' + (day.shortLabel || 'hom-nay') + '-v' + (st.planVersion || 1) + '.png';
  }

  function downloadWatchFacePng() {
    const canvas = $('watchFaceCanvas');
    if (!canvas) return;
    const filename = getWatchFaceFilename();
    const triggerDownload = (url, revoke) => {
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      if (revoke) setTimeout(() => URL.revokeObjectURL(url), 2000);
      showToast('⬇ Đã tải ảnh ' + filename + ' — vào Da Fit để đặt làm mặt đồng hồ!', 3800);
    };
    if (canvas.toBlob) {
      canvas.toBlob((blob) => {
        if (blob) triggerDownload(URL.createObjectURL(blob), true);
        else triggerDownload(canvas.toDataURL('image/png'), false);
      }, 'image/png');
    } else {
      triggerDownload(canvas.toDataURL('image/png'), false);
    }
  }

  function shareWatchFacePng() {
    const canvas = $('watchFaceCanvas');
    if (!canvas) return;
    const filename = getWatchFaceFilename();
    if (!canvas.toBlob || !navigator.share) {
      downloadWatchFacePng();
      return;
    }
    canvas.toBlob(async (blob) => {
      if (!blob) {
        downloadWatchFacePng();
        return;
      }
      try {
        const file = new File([blob], filename, { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: 'Mặt đồng hồ GOOJODOQ FB058',
            text: 'Ảnh lịch tập chuẩn 240×296 cho GOOJODOQ FB058'
          });
          return;
        }
      } catch (e) {
        if (e && e.name === 'AbortError') return;
      }
      downloadWatchFacePng();
    }, 'image/png');
  }

  // ==================== 3D EXERCISE DEMO HELPERS (v5.1.0) ====================
  function openExercise3dModal(exId, group, name, tip) {
    if (!window.Exercise3D) return;
    const meta = window.Exercise3D.getExerciseMeta(exId, group);
    currentModal3dTip = tip || '';
    modal3dSlow = false;
    if ($('ex3dModalTitle')) $('ex3dModalTitle').textContent = name || 'Mô phỏng 3D';
    if ($('ex3dModalMuscles')) $('ex3dModalMuscles').textContent = 'Nhóm cơ: ' + meta.muscles;
    if ($('ex3dModalTip')) $('ex3dModalTip').textContent = tip || 'Xoay 360° để quan sát tư thế chuẩn từ mọi góc nhìn.';
    if ($('ex3dSpeedBtn')) $('ex3dSpeedBtn').textContent = '🐢 0.5× Chậm';
    openModal('exercise3dModal');
    requestAnimationFrame(() => {
      const cv = $('modal3dCanvas');
      if (!cv) return;
      if (!modal3dCtrl) {
        modal3dCtrl = window.Exercise3D.createPlayer(cv, { exId: exId, group: group });
      }
      modal3dCtrl.setSpeed(1.0);
      modal3dCtrl.setPaused(false);
      modal3dCtrl.setExercise(exId, group);
      modal3dCtrl.start();
    });
  }

  function syncPlayer3dStage(ex, isRest, isPaused) {
    if (!window.Exercise3D || !ex) return;
    const cv = $('player3dCanvas');
    if (!cv) return;
    const tabWorkout = $('tab-workout');
    const active = tabWorkout && tabWorkout.classList.contains('active');
    const exId = isRest ? 'box_breathing' : (ex.exerciseId || 'pushup_std');
    const group = isRest ? 'recovery' : (ex.group || 'upper');
    const meta = window.Exercise3D.getExerciseMeta(exId, group);
    if ($('player3dMuscleTag')) {
      $('player3dMuscleTag').textContent = (isRest ? 'Nghỉ • ' : '3D • ') + meta.muscles;
    }
    if (!active) {
      if (player3dCtrl) player3dCtrl.stop();
      return;
    }
    if (!player3dCtrl) {
      player3dCtrl = window.Exercise3D.createPlayer(cv, { exId: exId, group: group });
    }
    player3dCtrl.setExercise(exId, group);
    player3dCtrl.setPaused(Boolean(isPaused));
    player3dCtrl.start();
  }

  // ==================== APPLY UPGRADE & AUTO PUSH ====================
  async function applyPlanUpgrade(upgrade, sourceLabel) {
    const st = Store.getState();
    st.weekPlan = upgrade.newPlan;
    st.planVersion = upgrade.newVersion;
    if (upgrade.nextProfilePatch) {
      st.profile = Object.assign({}, st.profile, upgrade.nextProfilePatch);
    }

    const activeDay = st.weekPlan[st.selectedDayIndex] || st.weekPlan[0];
    let pushResult = null;
    if (st.profile.autoPushWatch) {
      pushResult = await Watch.pushToWatch({
        title: activeDay.shortLabel + ': ' + activeDay.title + ' (v' + upgrade.newVersion + ')',
        body: formatDayWatchList(activeDay),
        header: 'AI ĐÃ NÂNG CẤP v' + upgrade.newVersion,
        screenTitle: 'Cấp ' + upgrade.newLevel + ' • ' + (activeDay.title || ''),
        line1: upgrade.changes[0] ? upgrade.changes[0].slice(0, 32) : 'Đã tối ưu lộ trình',
        line2: activeDay.exercises.length + ' bài • Tự đẩy FB058',
        kind: 'upgrade'
      });
    }

    st.upgradeHistory.unshift({
      id: 'up_' + Date.now(),
      version: upgrade.newVersion,
      timestamp: new Date().toISOString(),
      source: sourceLabel || 'ai',
      summary: upgrade.summary,
      changes: upgrade.changes,
      watchSynced: Boolean(pushResult && pushResult.ok)
    });
    if (st.upgradeHistory.length > 30) st.upgradeHistory = st.upgradeHistory.slice(0, 30);

    Store.saveState(st);
    renderHeader();
    renderPlanTab();
    renderWatchMirrors();
    renderWatchTab();

    if (pushResult) {
      showToast('✨ Đã nâng cấp AI v' + upgrade.newVersion + ' — ' + pushResult.label, 3800);
    } else {
      showToast('✨ Đã nâng cấp giáo án lên AI v' + upgrade.newVersion + '!', 3000);
    }
    return pushResult;
  }

  async function pushDaySummaryToWatch(dayIndex) {
    const st = Store.getState();
    const day = st.weekPlan[dayIndex] || st.weekPlan[0];
    const stats = Store.estimateDayStats(day);
    const first = day.exercises[0];
    const res = await Watch.pushToWatch({
      title: day.shortLabel + ': ' + day.title,
      body: formatDayWatchList(day),
      header: 'AI v' + st.planVersion + ' • ' + day.shortLabel,
      screenTitle: day.title,
      line1: day.exercises.length + ' bài • ~' + stats.totalMin + ' phút',
      line2: first ? ('1. ' + shortenExName(first.name)) : 'Sẵn sàng tập',
      kind: 'workout'
    });
    renderWatchMirrors();
    showToast('📡 ' + res.label);
  }

  // ==================== EDIT / ADD MODALS ====================
  function openEditExerciseModal(uid) {
    const st = Store.getState();
    const day = st.weekPlan[st.selectedDayIndex];
    const item = day.exercises.find((x) => x.uid === uid);
    if (!item) return;
    editingUid = uid;
    $('editExModalTitle').textContent = item.name;
    $('editSetsInput').value = item.sets;
    $('editTargetLabel').textContent = item.type === 'time' ? 'Thời gian (giây)' : 'Số lần (reps)';
    $('editTargetInput').value = item.target;
    $('editRestInput').value = item.restSec;
    if ($('editWeightKgInput')) $('editWeightKgInput').value = item.weightKg || 0;
    $('editExTip').textContent = 'Gợi ý: ' + (item.tip || '');
    openModal('editExerciseModal');
  }

  function saveEditedExercise() {
    if (!editingUid) return;
    const st = Store.getState();
    const day = st.weekPlan[st.selectedDayIndex];
    const item = day.exercises.find((x) => x.uid === editingUid);
    if (item) {
      item.sets = Math.max(1, Math.min(8, parseInt($('editSetsInput').value, 10) || item.sets));
      item.target = Math.max(5, Math.min(180, parseInt($('editTargetInput').value, 10) || item.target));
      item.restSec = Math.max(10, Math.min(180, parseInt($('editRestInput').value, 10) || item.restSec));
      if ($('editWeightKgInput')) {
        item.weightKg = Math.max(0, Math.min(100, parseFloat($('editWeightKgInput').value) || 0));
      }
      Store.saveState(st);
      showToast('Đã lưu chỉnh sửa cho ' + item.name);
    }
    closeModal('editExerciseModal');
    renderPlanTab();
  }

  function deleteEditedExercise() {
    if (!editingUid) return;
    const st = Store.getState();
    const day = st.weekPlan[st.selectedDayIndex];
    day.exercises = day.exercises.filter((x) => x.uid !== editingUid);
    Store.saveState(st);
    closeModal('editExerciseModal');
    renderPlanTab();
    showToast('Đã xóa bài tập khỏi ngày ' + day.shortLabel);
  }

  function renderLibraryPicker() {
    const filterRow = $('libraryFilterRow');
    const groups = [{ key: 'all', label: 'Tất cả' }].concat(
      Object.keys(Store.GROUP_META).map((k) => ({ key: k, label: Store.GROUP_META[k].icon + ' ' + Store.GROUP_META[k].label }))
    );
    filterRow.innerHTML = groups.map((g) => (
      '<button type="button" class="prompt-chip' + (activeLibraryFilter === g.key ? ' active-chip' : '') + '" data-grp="' + g.key + '"' +
      (activeLibraryFilter === g.key ? ' style="border-color:#2dd4bf;color:#2dd4bf"' : '') + '>' + g.label + '</button>'
    )).join('');

    filterRow.querySelectorAll('[data-grp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeLibraryFilter = btn.dataset.grp;
        renderLibraryPicker();
      });
    });

    const searchRaw = $('exerciseSearchInput') ? $('exerciseSearchInput').value.trim() : '';
    const normVi = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
    const qNorm = normVi(searchRaw);
    const filtered = Store.EXERCISE_LIBRARY.filter((ex) => {
      if (activeLibraryFilter !== 'all' && ex.group !== activeLibraryFilter) return false;
      if (!qNorm) return true;
      return normVi(ex.name).includes(qNorm) || normVi(ex.tip || '').includes(qNorm);
    });
    const listEl = $('libraryPickerList');
    listEl.innerHTML = filtered.map((ex) => {
      const gm = Store.GROUP_META[ex.group];
      return (
        '<div class="picker-item">' +
          '<div>' +
            '<div class="picker-item-title">' + gm.icon + ' ' + escapeHtml(ex.name) + '</div>' +
            '<div class="picker-item-sub">' + Store.EQUIPMENT_META[ex.equipment] + ' • ' + ex.baseSets + '×' + ex.baseRepsOrSec + (ex.type === 'time' ? 's' : ' lần') + (ex.impact === 'high' ? ' • Có bật nhảy' : '') + '</div>' +
          '</div>' +
          '<button type="button" class="btn btn-primary btn-xs" data-add-id="' + ex.id + '">+ Thêm</button>' +
        '</div>'
      );
    }).join('');

    listEl.querySelectorAll('[data-add-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const st = Store.getState();
        const item = Store.buildItem(btn.dataset.addId);
        if (item) {
          st.weekPlan[st.selectedDayIndex].exercises.push(item);
          Store.saveState(st);
          renderPlanTab();
          scheduleAutoDayPush('add_ex');
          showToast('Đã thêm "' + item.name + '" vào ' + st.weekPlan[st.selectedDayIndex].shortLabel);
        }
        closeModal('addExerciseModal');
      });
    });
  }

  // ==================== WORKOUT PLAYER ====================
  function clearPlayerTimers() {
    clearInterval(player.timerId);
    clearInterval(player.elapsedId);
    player.timerId = null;
    player.elapsedId = null;
  }

  function syncPlayerToDayIfIdle() {
    if (player.phase === 'idle') {
      const st = Store.getState();
      player.dayIndex = st.selectedDayIndex;
      player.exIndex = 0;
      player.setIndex = 1;
      player.elapsedSec = 0;
    }
  }

  function getActiveDay() {
    const st = Store.getState();
    return st.weekPlan[player.dayIndex] || st.weekPlan[0];
  }

  function getCurrentExercise() {
    const day = getActiveDay();
    return day.exercises[player.exIndex] || null;
  }

  function setRingProgress(fraction) {
    const ring = $('timerRingFg');
    if (!ring) return;
    const circumference = 490;
    const clamped = Math.max(0, Math.min(1, fraction));
    ring.style.strokeDashoffset = String(circumference * (1 - clamped));
  }

  function renderWorkoutTab() {
    const st = Store.getState();
    const day = getActiveDay();
    const ex = getCurrentExercise();

    $('toggleSoundBtn').classList.toggle('active', Boolean(st.profile.soundEnabled));
    $('toggleVoiceBtn').classList.toggle('active', Boolean(st.profile.voiceEnabled));
    if ($('toggleTempoBtn')) $('toggleTempoBtn').classList.toggle('active', Boolean(tempoEnabled));
    if ($('prepCountdownBtn')) $('prepCountdownBtn').classList.toggle('active', Boolean(prepCountdownEnabled));

    $('workoutDayLabel').textContent = 'NGÀY ' + day.shortLabel + ' • AI v' + st.planVersion;
    $('workoutTitle').textContent = day.title;
    $('workoutElapsedLabel').textContent = formatClock(player.elapsedSec);

    if (!ex) {
      $('playerExName').textContent = 'Ngày này chưa có bài tập';
      $('playerTip').textContent = 'Quay lại tab Giáo Án để thêm bài tập trước khi bắt đầu.';
      return;
    }

    const totalSetsAll = day.exercises.reduce((sum, x) => sum + x.sets, 0) || 1;
    let doneSets = 0;
    for (let i = 0; i < player.exIndex; i++) doneSets += day.exercises[i].sets;
    doneSets += (player.setIndex - 1);
    const pct = Math.min(100, Math.round((doneSets / totalSetsAll) * 100));

    $('workoutStepLabel').textContent = 'Bài ' + (player.exIndex + 1) + ' / ' + day.exercises.length;
    $('workoutProgressFill').style.width = pct + '%';

    const card = $('playerCard');
    const isRest = player.phase === 'rest';
    card.classList.toggle('rest-mode', isRest);
    syncPlayer3dStage(ex, isRest, player.paused);

    const nextEx = day.exercises[player.exIndex + 1];
    if (isRest) {
      if ($('timerRingWrap')) $('timerRingWrap').classList.remove('rep-tap');
      $('playerPhaseBadge').textContent = 'NGHỈ NGƠI';
      $('playerExName').textContent = 'Hít thở sâu & thả lỏng';
      $('playerSetBadge').textContent = 'Chuẩn bị: ' + (player.setIndex < ex.sets ? ('Hiệp ' + (player.setIndex + 1) + ' — ' + ex.name) : (nextEx ? nextEx.name : 'Hoàn thành!'));
      $('timerMainVal').textContent = String(player.remainingSec);
      $('timerUnit').textContent = 'giây nghỉ';
      $('playerTip').textContent = 'Uống 1 ngụm nước nhỏ, thả lỏng vai và theo dõi nhịp tim trên GOOJODOQ FB058.';
      setRingProgress(player.remainingSec / Math.max(1, player.totalPhaseSec));
      $('primaryActionBtn').textContent = '⏭ Vào hiệp ngay';
      $('pauseResumeBtn').classList.remove('hidden');
      $('pauseResumeBtn').textContent = player.paused ? '▶ Tiếp tục' : '⏸ Tạm dừng';
      if ($('restMinusBtn')) $('restMinusBtn').classList.remove('hidden');
      if ($('restPlusBtn')) $('restPlusBtn').classList.remove('hidden');
    } else {
      if ($('restMinusBtn')) $('restMinusBtn').classList.add('hidden');
      if ($('restPlusBtn')) $('restPlusBtn').classList.add('hidden');
      $('playerPhaseBadge').textContent = player.phase === 'idle' ? 'SẴN SÀNG' : 'ĐANG TẬP';
      $('playerExName').textContent = ex.name;
      $('playerSetBadge').textContent = 'Hiệp ' + player.setIndex + ' / ' + ex.sets + (ex.weightKg > 0 ? (' • 🏋 ' + ex.weightKg + 'kg') : '');
      if (ex.type === 'time') {
        const displaySec = player.phase === 'work' ? player.remainingSec : ex.target;
        $('timerMainVal').textContent = String(displaySec);
        $('timerUnit').textContent = 'giây';
        setRingProgress(player.phase === 'work' ? (displaySec / Math.max(1, ex.target)) : 1);
        if ($('timerRingWrap')) $('timerRingWrap').classList.remove('rep-tap');
      } else if (player.phase === 'work') {
        const left = activeRepsLeft > 0 ? activeRepsLeft : ex.target;
        $('timerMainVal').textContent = String(left);
        $('timerUnit').textContent = 'còn lại (chạm để đếm)';
        setRingProgress(left / Math.max(1, ex.target));
        if ($('timerRingWrap')) $('timerRingWrap').classList.add('rep-tap');
      } else {
        $('timerMainVal').textContent = String(ex.target);
        $('timerUnit').textContent = 'lần';
        setRingProgress(1);
        if ($('timerRingWrap')) $('timerRingWrap').classList.remove('rep-tap');
      }
      $('playerTip').textContent = ex.tip || '';
      if (player.phase === 'idle') {
        $('primaryActionBtn').textContent = '▶ Bắt đầu';
        $('pauseResumeBtn').classList.add('hidden');
      } else if (ex.type === 'time') {
        $('primaryActionBtn').textContent = '✓ Xong hiệp';
        $('pauseResumeBtn').classList.remove('hidden');
        $('pauseResumeBtn').textContent = player.paused ? '▶ Tiếp tục' : '⏸ Tạm dừng';
      } else {
        $('primaryActionBtn').textContent = '✓ Hoàn thành hiệp';
        $('pauseResumeBtn').classList.add('hidden');
      }
    }

    $('playerNextPreview').textContent = nextEx
      ? ('Bài tiếp theo: ' + nextEx.name + ' (' + nextEx.sets + '×' + Store.formatTarget(nextEx) + ')')
      : 'Đây là bài cuối cùng của buổi hôm nay!';
    if ($('workoutLiveKcalLabel')) {
      $('workoutLiveKcalLabel').textContent = '🔥 ~' + Math.round(liveBurnedKcal) + ' kcal';
    }

    renderWatchMirrors();
  }

  let liveBurnedKcal = 0;

  function startElapsedClock() {
    clearInterval(player.elapsedId);
    player.elapsedId = setInterval(() => {
      if (!player.paused && player.phase !== 'idle') {
        player.elapsedSec += 1;
        $('workoutElapsedLabel').textContent = formatClock(player.elapsedSec);
        const ex = getCurrentExercise();
        const libEx = ex ? Store.getExerciseById(ex.exerciseId) : null;
        const baseKpm = player.phase === 'rest' ? 1.5 : ((libEx && libEx.kcalPerMin) || 6.5);
        const bm = loadBodyMetrics();
        const wtFactor = (bm.weight || 68) / 68;
        const hrNow = Watch.getStatus().heartRate || simulatedHr || 0;
        const hrFactor = hrNow > 130 ? 1.15 : 1.0;
        liveBurnedKcal += (baseKpm * wtFactor * hrFactor) / 60;
        if ($('workoutLiveKcalLabel')) {
          $('workoutLiveKcalLabel').textContent = '🔥 ~' + Math.round(liveBurnedKcal) + ' kcal';
        }
      }
    }, 1000);
  }

  async function pushCurrentStepToWatch() {
    const ex = getCurrentExercise();
    if (!ex) return;
    const day = getActiveDay();
    const nextEx = day.exercises[player.exIndex + 1];
    if (player.phase === 'rest') {
      const nextLabel = player.setIndex < ex.sets
        ? (shortenExName(ex.name) + ' (H' + (player.setIndex + 1) + ')')
        : (nextEx ? shortenExName(nextEx.name) : 'Hoàn thành buổi tập!');
      await Watch.pushToWatch({
        title: 'Nghỉ ' + player.remainingSec + 's',
        body: 'Sắp tới: ' + nextLabel,
        header: 'ĐANG NGHỈ',
        screenTitle: 'Nghỉ ' + ex.restSec + ' giây',
        line1: 'Hít thở sâu thả lỏng',
        line2: 'Tiếp: ' + nextLabel,
        kind: 'rest'
      });
    } else {
      await Watch.pushToWatch({
        title: 'Hiệp ' + player.setIndex + '/' + ex.sets + ' • ' + shortenExName(ex.name),
        body: Store.formatTarget(ex) + ' | Nghỉ ' + ex.restSec + 's\n' + (ex.tip || 'Giữ form chuẩn'),
        header: 'HIỆP ' + player.setIndex + '/' + ex.sets,
        screenTitle: shortenExName(ex.name),
        line1: Store.formatTarget(ex) + ' • Nghỉ ' + ex.restSec + 's',
        line2: ex.tip ? ex.tip.slice(0, 32) : 'Giữ form chuẩn',
        kind: 'workout'
      });
    }
    $('wwPushStatus').textContent = 'Đã đẩy lúc ' + new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }

  let activeRepsLeft = 0;

  function startWorkPhase() {
    clearInterval(player.timerId);
    const ex = getCurrentExercise();
    if (!ex) {
      openWorkoutCompleteModal();
      return;
    }
    player.phase = 'work';
    player.paused = false;
    activeRepsLeft = ex.type === 'time' ? 0 : (Number(ex.target) || 10);
    if (!player.startedAt) {
      player.startedAt = Date.now();
      liveBurnedKcal = 0;
      startElapsedClock();
      if (Watch.getStatus().bleConnected && Watch.setDynamicHr) {
        Watch.setDynamicHr(true);
      }
    }

    playBeep(820, 140);
    if (Watch.vibratePhone) Watch.vibratePhone(65);
    speakVi(ex.name + ', hiệp ' + player.setIndex + ', ' + (ex.type === 'time' ? ex.target + ' giây' : ex.target + ' lần'));
    pushCurrentStepToWatch();
    if (tempoEnabled) startTempoPacer();
    updateScreenWakeLock();

    if (ex.type === 'time') {
      player.totalPhaseSec = ex.target;
      player.remainingSec = ex.target;
      player.timerId = setInterval(() => {
        if (player.paused) return;
        player.remainingSec -= 1;
        if (player.remainingSec <= 3 && player.remainingSec > 0) playBeep(540, 80);
        if (player.remainingSec <= 0) {
          clearInterval(player.timerId);
          advanceAfterSet();
          return;
        }
        renderWorkoutTab();
      }, 1000);
    }
    renderWorkoutTab();
  }

  function startRestPhase(restSec) {
    clearInterval(player.timerId);
    stopTempoPacer();
    updateScreenWakeLock();
    const wsRest = Watch.getStatus();
    let adjustedRest = restSec;
    if (wsRest.heartRate && wsRest.heartRate > 165) {
      adjustedRest = restSec + 15;
      showToast('❤️ Nhịp tim cao (' + wsRest.heartRate + ' BPM) — AI tự thêm +15s nghỉ!', 3200);
    }
    player.phase = 'rest';
    player.paused = false;
    player.totalPhaseSec = adjustedRest;
    player.remainingSec = adjustedRest;
    playBeep(500, 160);
    if (Watch.vibratePhone) Watch.vibratePhone(65);
    speakVi('Nghỉ ' + adjustedRest + ' giây');
    pushCurrentStepToWatch();

    player.timerId = setInterval(() => {
      if (player.paused) return;
      player.remainingSec -= 1;
      if (player.remainingSec <= 3 && player.remainingSec > 0) playBeep(620, 80);
      if (player.remainingSec <= 0) {
        clearInterval(player.timerId);
        moveToNextWorkStep();
        return;
      }
      renderWorkoutTab();
    }, 1000);
    renderWorkoutTab();
  }

  function moveToNextWorkStep() {
    const day = getActiveDay();
    const ex = getCurrentExercise();
    if (!ex) {
      openWorkoutCompleteModal();
      return;
    }
    if (player.setIndex < ex.sets) {
      player.setIndex += 1;
      startWorkPhase();
    } else if (player.exIndex < day.exercises.length - 1) {
      player.exIndex += 1;
      player.setIndex = 1;
      startWorkPhase();
    } else {
      openWorkoutCompleteModal();
    }
  }

  function advanceAfterSet() {
    const day = getActiveDay();
    const ex = getCurrentExercise();
    if (!ex) return;
    const isLast = (player.exIndex >= day.exercises.length - 1) && (player.setIndex >= ex.sets);
    if (isLast) {
      openWorkoutCompleteModal();
    } else {
      startRestPhase(ex.restSec || 35);
    }
  }

  function openWorkoutCompleteModal() {
    clearPlayerTimers();
    stopTempoPacer();
    stopPrepCountdown();
    updateScreenWakeLock();
    const day = getActiveDay();
    const stats = Store.estimateDayStats(day);
    const minDone = Math.max(1, Math.round(player.elapsedSec / 60) || stats.totalMin);
    const kcalEst = Math.max(
      Math.round(liveBurnedKcal),
      Math.round(stats.totalKcal * Math.min(1.2, Math.max(0.4, minDone / Math.max(1, stats.totalMin))))
    );
    liveBurnedKcal = 0;
    playBeep(980, 220);
    if (Watch.vibratePhone) Watch.vibratePhone(150);
    speakVi('Chúc mừng bạn đã hoàn thành buổi tập hôm nay!');
    $('rpeSummaryStats').innerHTML =
      '<strong>' + escapeHtml(day.title) + '</strong><br/>' +
      'Thời gian: <strong>' + minDone + ' phút</strong> • Ước tính: <strong>~' + kcalEst + ' kcal</strong>';
    lastCompletedSummary = {
      title: day.title,
      minDone: minDone,
      kcalEst: kcalEst,
      hr: Watch.getStatus().heartRate || simulatedHr || 0,
      streak: Store.getStreakDays(Store.getState().workoutLogs) + 1
    };
    openModal('rpeModal');

    player.phase = 'idle';
    player.startedAt = null;
    player.exIndex = 0;
    player.setIndex = 1;
    if (Watch.getStatus().bleConnected && Watch.setDynamicHr) {
      Watch.setDynamicHr(false);
    }
    renderWorkoutTab();
  }

  async function submitWorkoutRpe(rpeReason) {
    const st = Store.getState();
    const day = st.weekPlan[player.dayIndex] || st.weekPlan[0];
    const stats = Store.estimateDayStats(day);
    const ws = Watch.getStatus();

    Store.recordSession({
      dayIndex: day.dayIndex,
      dayTitle: day.title,
      durationMin: Math.max(1, Math.round(player.elapsedSec / 60) || stats.totalMin),
      kcal: stats.totalKcal,
      avgHr: ws.heartRate || simulatedHr || null,
      rpe: rpeReason
    });

    closeModal('rpeModal');

    const up = AI.upgradePlanLocal(Store.getState(), { reason: rpeReason });
    await applyPlanUpgrade(up, 'rpe');
    switchTab('tab-plan');
  }

  // ==================== AI CHAT & GEMINI PRO / VISION (v4.4.0) ====================
  let pendingChatImage = null;

  function buildCurrentHealthCtx() {
    const ws = Watch.getStatus();
    const bm = loadBodyMetrics();
    const meals = getTodayMeals();
    const targets = getMacroTargets();
    const fCtx = loadFastingState();
    return {
      steps: ws.steps || 0,
      heartRate: ws.heartRate || 0,
      spo2: ws.spo2 || 0,
      sleepTotalMin: ws.sleepTotalMin || 0,
      kcalEaten: meals.reduce((s, x) => s + (Number(x.kcal) || 0), 0),
      kcalTarget: targets.kcal,
      proteinEaten: meals.reduce((s, x) => s + (Number(x.protein) || 0), 0),
      proteinTarget: targets.protein,
      waterMl: getTodayWaterMl(),
      waterTargetMl: getWaterTargetMl(),
      weight: bm.weight || Store.getState().profile.weightKg || 0,
      readinessScore: computeReadinessScore(),
      energyMood: getTodayMood(),
      fastingActive: fCtx.active,
      fastingElapsedHrs: fCtx.active ? Math.max(0, (Date.now() - fCtx.startTime) / 3600000) : 0,
      fastingTargetHrs: fCtx.targetHours,
      maxStepsPr: loadPrRecords().maxSteps
    };
  }

  function clearPendingChatImage() {
    pendingChatImage = null;
    const bar = $('chatPhotoPreviewBar');
    if (bar) bar.classList.add('hidden');
    if ($('chatPhotoThumb')) $('chatPhotoThumb').src = '';
    if ($('chatPhotoInput')) $('chatPhotoInput').value = '';
  }

  function resizeImageFileForGemini(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Không đọc được ảnh'));
      reader.onload = (ev) => {
        const img = new Image();
        img.onerror = () => reject(new Error('Định dạng ảnh không hợp lệ'));
        img.onload = () => {
          const drawScaled = (maxDim, quality) => {
            const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
            const w = Math.max(1, Math.round((img.width || 1) * scale));
            const h = Math.max(1, Math.round((img.height || 1) * scale));
            const cv = document.createElement('canvas');
            cv.width = w;
            cv.height = h;
            const ctx = cv.getContext('2d');
            ctx.drawImage(img, 0, 0, w, h);
            return cv.toDataURL('image/jpeg', quality);
          };
          const fullUrl = drawScaled(900, 0.78);
          const thumbUrl = drawScaled(160, 0.65);
          const base64 = fullUrl.split(',')[1] || '';
          resolve({ mimeType: 'image/jpeg', base64: base64, thumbDataUrl: thumbUrl });
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function copyPlainTextSafe(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(() => fallbackCopyText(text));
    }
    return fallbackCopyText(text);
  }

  function fallbackCopyText(text) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    } catch (e) { /* ignore */ }
  }

  function launchGeminiProApp(customQuestion) {
    if (!AI.buildGeminiProPrompt) return;
    const promptText = AI.buildGeminiProPrompt(customQuestion, Store.getState(), buildCurrentHealthCtx());
    copyPlainTextSafe(promptText);
    iosHaptic(18);
    showToast('📋 Đã copy toàn bộ hồ sơ + dữ liệu FB058 — mở Gemini Pro và dán hỏi nhé!', 3800);
    setTimeout(() => {
      if (Watch.openExternalUrl) Watch.openExternalUrl('https://gemini.google.com/app');
      else window.open('https://gemini.google.com/app', '_blank', 'noopener');
    }, 350);
  }

  function openGeminiSetupModal() {
    const p = Store.getState().profile || {};
    if ($('aiModalKeyInput')) $('aiModalKeyInput').value = p.geminiApiKey || '';
    if ($('aiModalModelSelect')) $('aiModalModelSelect').value = (p.geminiModel && AI.GEMINI_MODELS && AI.GEMINI_MODELS[p.geminiModel]) ? p.geminiModel : 'gemini-2.5-flash';
    if ($('aiModalPersonaSelect')) $('aiModalPersonaSelect').value = (p.aiPersona && AI.AI_PERSONAS && AI.AI_PERSONAS[p.aiPersona]) ? p.aiPersona : 'balanced';
    const stEl = $('geminiTestStatus');
    if (stEl) {
      stEl.className = 'gemini-status-line';
      stEl.textContent = (p.geminiApiKey || '').trim() ? 'Đã lưu key — bấm Kiểm tra kết nối để test' : 'Chưa gắn API Key';
    }
    openModal('geminiSetupModal');
  }

  function renderChat() {
    const st = Store.getState();
    const hasKey = Boolean((st.profile.geminiApiKey || '').trim());
    const modelName = (AI.GEMINI_MODELS && AI.GEMINI_MODELS[st.profile.geminiModel]) || 'Gemini 2.5 Flash';
    $('aiEngineModeLabel').textContent = hasKey
      ? ('✨ ' + modelName + ' • Tự động đẩy FB058')
      : 'AI nội bộ • Bấm ⚙ Gemini để gắn key / mở Pro';

    const box = $('chatMessages');
    box.innerHTML = st.chatMessages.map((m, idx) => {
      const thumbHtml = m.imageThumb
        ? '<img class="chat-user-thumb" src="' + m.imageThumb + '" alt="Ảnh đã gửi" />'
        : '';
      let extra = '';
      if (m.pendingUpgrade && Array.isArray(m.pendingUpgrade.changes) && m.pendingUpgrade.changes.length) {
        const applied = m.applied;
        extra +=
          '<div class="chat-change-card">' +
            '<div class="chat-change-head">Thay đổi đề xuất (AI v' + m.pendingUpgrade.newVersion + '):</div>' +
            '<ul>' + m.pendingUpgrade.changes.map((c) => '<li>' + escapeHtml(c) + '</li>').join('') + '</ul>' +
            (applied
              ? '<div class="muted-note" style="color:#4ade80;font-weight:700">✓ Đã áp dụng & đồng bộ lên GOOJODOQ FB058</div>'
              : '<button type="button" class="btn btn-primary btn-xs" data-apply-msg="' + idx + '">Áp dụng & Đẩy lên đồng hồ</button>') +
          '</div>';
      }
      if (m.detectedMeal && m.detectedMeal.name && m.detectedMeal.kcal > 0) {
        extra +=
          '<div class="chat-meal-card">' +
            '<div><strong>🍽 ' + escapeHtml(m.detectedMeal.name) + '</strong> • ~' + m.detectedMeal.kcal + ' kcal • ~' + (m.detectedMeal.protein || 0) + 'g đạm</div>' +
            (m.mealLogged
              ? '<span style="color:#4ade80;font-weight:700;font-size:0.72rem;">✓ Đã lưu vào Nhật ký bữa ăn hôm nay</span>'
              : '<button type="button" class="btn btn-primary btn-xs" data-log-meal="' + idx + '">+ Lưu vào Nhật ký bữa ăn</button>') +
          '</div>';
      }
      const badgeHtml = m.modelUsed ? '<div class="chat-model-badge">✨ ' + escapeHtml(m.modelUsed) + '</div>' : '';
      return '<div class="chat-msg ' + (m.role === 'user' ? 'user' : 'assistant') + '">' + thumbHtml + formatSimpleMarkdown(m.text) + extra + badgeHtml + '</div>';
    }).join('');

    box.querySelectorAll('[data-apply-msg]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const idx = parseInt(btn.dataset.applyMsg, 10);
        const cur = Store.getState();
        const msg = cur.chatMessages[idx];
        if (!msg || !msg.pendingUpgrade || msg.applied) return;
        msg.applied = true;
        Store.saveState(cur);
        await applyPlanUpgrade(msg.pendingUpgrade, 'chat');
        renderChat();
      });
    });

    box.querySelectorAll('[data-log-meal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.dataset.logMeal, 10);
        const cur = Store.getState();
        const msg = cur.chatMessages[idx];
        if (!msg || !msg.detectedMeal || msg.mealLogged) return;
        const meals = getTodayMeals();
        meals.push({
          name: msg.detectedMeal.name,
          kcal: Number(msg.detectedMeal.kcal) || 0,
          protein: Number(msg.detectedMeal.protein) || 0,
          time: new Date().toISOString()
        });
        saveTodayMeals(meals);
        msg.mealLogged = true;
        Store.saveState(cur);
        renderDailyMeals();
        renderDailyHabits();
        scheduleAutoNutritionPush();
        renderChat();
        iosHaptic(18);
        showToast('🍽 Đã lưu "' + msg.detectedMeal.name + '" vào Nhật ký bữa ăn!');
      });
    });

    requestAnimationFrame(() => {
      box.scrollTop = box.scrollHeight;
      const aiPanel = $('tab-ai');
      if (aiPanel && aiPanel.classList.contains('active')) {
        window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'auto' });
      }
    });
  }

  async function sendChatPrompt(text) {
    const clean = (text || '').trim();
    const img = pendingChatImage;
    if (!clean && !img) return;
    clearPendingChatImage();

    const promptToSend = clean || 'Phân tích ảnh này giúp tôi (nếu là món ăn hãy ước tính calo & đạm).';
    const st = Store.getState();
    st.chatMessages.push({
      role: 'user',
      timestamp: new Date().toISOString(),
      text: promptToSend,
      imageThumb: img ? img.thumbDataUrl : null
    });
    // Prune older image thumbnails to keep localStorage lightweight
    let thumbCount = 0;
    for (let i = st.chatMessages.length - 1; i >= 0; i--) {
      if (st.chatMessages[i].imageThumb) {
        thumbCount++;
        if (thumbCount > 5) st.chatMessages[i].imageThumb = null;
      }
    }
    Store.saveState(st);
    $('chatInput').value = '';
    renderChat();

    const btn = $('chatSendBtn');
    btn.disabled = true;
    btn.textContent = '...';

    try {
      const healthCtx = buildCurrentHealthCtx();
      const result = await AI.callGeminiCoach(promptToSend, Store.getState(), healthCtx, img);
      const cur = Store.getState();
      const autoApply = Boolean(result.upgrade && cur.profile.autoPushWatch);
      cur.chatMessages.push({
        role: 'assistant',
        timestamp: new Date().toISOString(),
        text: result.reply,
        pendingUpgrade: result.upgrade || null,
        applied: autoApply,
        detectedMeal: result.detectedMeal || null,
        mealLogged: false,
        modelUsed: result.modelUsed || null
      });
      Store.saveState(cur);

      if (autoApply && result.upgrade) {
        await applyPlanUpgrade(result.upgrade, result.usedRemote ? 'gemini' : 'chat');
      }
      renderChat();
      if (aiSpeakReplies && result.reply) {
        const plain = String(result.reply).replace(/[*_#`•]/g, '').replace(/\n+/g, '. ').slice(0, 220);
        speakVi(plain);
      }
    } finally {
      btn.disabled = false;
      btn.textContent = 'Gửi';
    }
  }

  // ==================== READINESS SCORE, HEATMAP, VOICE AI & QUICK TIMER (v2.8.0) ====================
  let aiSpeakReplies = false;

  function computeReadinessScore() {
    const ws = Watch.getStatus();
    const st = Store.getState();
    let score = 62;
    if (ws.sleepTotalMin >= 450) score += 18;
    else if (ws.sleepTotalMin >= 360) score += 10;
    else if (ws.sleepTotalMin > 0) score -= 12;

    if (ws.spo2 >= 97) score += 8;
    else if (ws.spo2 > 0 && ws.spo2 < 94) score -= 15;

    if (ws.heartRate > 0 && ws.heartRate <= 78) score += 6;
    else if (ws.heartRate > 95) score -= 8;

    const waterPct = getTodayWaterMl() / Math.max(1, getWaterTargetMl());
    if (waterPct >= 0.7) score += 6;

    const streak = Store.getStreakDays(st.workoutLogs || []);
    if (streak >= 3) score += 4;
    if (streak >= 7) score -= 4; // gentle recovery nudge

    const mood = typeof getTodayMood === 'function' ? getTodayMood() : '';
    if (mood === 'great') score += 8;
    else if (mood === 'tired') score -= 12;
    else if (mood === 'sore') score -= 15;

    if (ws.stressLevel > 70) score -= 10;
    else if (ws.stressLevel > 0 && ws.stressLevel <= 35) score += 5;

    return Math.max(20, Math.min(100, Math.round(score)));
  }

  function renderReadinessCard() {
    const badge = $('readinessScoreBadge');
    const txt = $('readinessAdviceText');
    if (!badge || !txt) return;
    const score = computeReadinessScore();
    badge.textContent = String(score);
    badge.className = 'readiness-score ' + (score >= 80 ? 'high' : score >= 58 ? 'mid' : 'low');
    if (score >= 80) {
      txt.textContent = score + '/100 • Thể trạng sung sức! Hợp tập nặng / HIIT đốt mỡ tối đa.';
    } else if (score >= 58) {
      txt.textContent = score + '/100 • Hồi phục ổn — giữ nhịp giáo án bình thường hôm nay.';
    } else {
      txt.textContent = score + '/100 • Nên tập nhẹ, giãn cơ & ngủ sớm hồi phục nhé!';
    }
  }

  function renderActivityHeatmap() {
    const grid = $('activityHeatmap');
    if (!grid) return;
    const st = Store.getState();
    const dayMap = {};
    (st.workoutLogs || []).forEach((l) => {
      const d = new Date(l.timestamp);
      const k = d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate();
      dayMap[k] = (dayMap[k] || 0) + (Number(l.kcal) || 120);
    });
    const cells = [];
    const now = new Date();
    for (let i = 27; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const k = d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate();
      const val = dayMap[k] || 0;
      const cls = val >= 280 ? 'hm-cell l3' : val >= 150 ? 'hm-cell l2' : val > 0 ? 'hm-cell l1' : 'hm-cell';
      cells.push('<div class="' + cls + '" title="' + d.getDate() + '/' + (d.getMonth() + 1) + ': ' + val + ' kcal"></div>');
    }
    grid.innerHTML = cells.join('');
  }

  const qtState = { running: false, totalSec: 180, remainSec: 180, timerId: null };

  function renderQuickTimer() {
    if ($('quickTimerDisplay')) $('quickTimerDisplay').textContent = formatClock(qtState.remainSec);
    if ($('quickTimerStatus')) $('quickTimerStatus').textContent = qtState.running ? 'Đang đếm...' : 'Sẵn sàng';
    if ($('quickTimerStartBtn')) $('quickTimerStartBtn').textContent = qtState.running ? '⏸ Tạm dừng' : '▶ Chạy hẹn giờ';
  }

  function startQuickTimer() {
    if (qtState.running) return;
    if (qtState.remainSec <= 0) qtState.remainSec = qtState.totalSec;
    qtState.running = true;
    qtState.timerId = setInterval(() => {
      qtState.remainSec -= 1;
      if (qtState.remainSec <= 0) {
        clearInterval(qtState.timerId);
        qtState.timerId = null;
        qtState.running = false;
        qtState.remainSec = qtState.totalSec;
        playBeep(960, 220);
        speakVi('Hết giờ hẹn rồi!');
        Watch.pushToWatch({ title: '⏱ Hết giờ hẹn!', body: Math.round(qtState.totalSec / 60) + ' phút đã xong!', header: 'HẸN GIỜ', kind: 'alert' });
        if (Watch.getStatus().bleConnected && Watch.findWatch) Watch.findWatch();
        showToast('⏱ Hết giờ hẹn! Đã rung báo trên FB058!');
      }
      renderQuickTimer();
    }, 1000);
    renderQuickTimer();
  }

  function pauseQuickTimer() {
    qtState.running = false;
    clearInterval(qtState.timerId);
    qtState.timerId = null;
    renderQuickTimer();
  }

  // ==================== v3.0.0: THEME, SOS, FILTER, SCENES & TEMPO 2-1 ====================
  const APP_THEME_KEY = 'goojodoq_app_theme_v1';
  const SOS_PHONE_KEY = 'goojodoq_sos_phone_v1';

  function loadAppTheme() {
    try {
      const t = localStorage.getItem(APP_THEME_KEY);
      if (t === 'violet' || t === 'amber') return t;
    } catch (e) { /* ignore */ }
    return 'teal';
  }

  function applyAppTheme(theme) {
    const clean = (theme === 'violet' || theme === 'amber') ? theme : 'teal';
    if (clean === 'teal') {
      document.body.removeAttribute('data-theme');
    } else {
      document.body.dataset.theme = clean;
    }
    try { localStorage.setItem(APP_THEME_KEY, clean); } catch (e) { /* ignore */ }
    if ($('appThemeSelect')) $('appThemeSelect').value = clean;
  }

  function loadSosPhone() {
    try {
      const raw = localStorage.getItem(SOS_PHONE_KEY) || '';
      const clean = raw.replace(/[^\d+]/g, '');
      if (clean) return clean;
    } catch (e) { /* ignore */ }
    return '115';
  }

  function applyWatchFilter(cat, silent) {
    const clean = (cat === 'health' || cat === 'tools' || cat === 'connect') ? cat : 'all';
    const bar = $('watchFilterBar');
    let activeBtn = null;
    if (bar) {
      bar.querySelectorAll('[data-wfilter]').forEach((btn) => {
        const isActive = btn.dataset.wfilter === clean;
        btn.classList.toggle('active', isActive);
        if (isActive) activeBtn = btn;
      });
      if (!silent && activeBtn && typeof activeBtn.scrollIntoView === 'function') {
        activeBtn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
    }
    document.querySelectorAll('#tab-watch > .card[data-wcat]').forEach((card) => {
      const show = clean === 'all' || card.dataset.wcat === clean;
      card.classList.toggle('hidden', !show);
      if (show && !silent) triggerPaneMotion(card);
    });
    if (!silent) iosHaptic(12);
  }

  function applyPlanSubTab(cat, silent) {
    const clean = (cat === 'nutrition' || cat === 'progress') ? cat : 'today';
    const bar = $('planSubTabs');
    if (bar) {
      bar.querySelectorAll('[data-pfilter]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.pfilter === clean);
      });
    }
    const todayPane = $('planTodayPane');
    const nutritionPane = $('planNutritionPane');
    const progressPane = $('planProgressPane');
    if (todayPane) todayPane.classList.toggle('hidden', clean !== 'today');
    if (nutritionPane) nutritionPane.classList.toggle('hidden', clean !== 'nutrition');
    if (progressPane) progressPane.classList.toggle('hidden', clean !== 'progress');
    if (!silent) {
      const targetPane = clean === 'nutrition' ? nutritionPane : (clean === 'progress' ? progressPane : todayPane);
      triggerPaneMotion(targetPane);
      iosHaptic(12);
    }
    requestAnimationFrame(() => syncIosSegmentedBar('#planSubTabs', '.subtab-pill', Boolean(silent)));
  }

  function applyWorkoutMode(mode, silent) {
    const clean = mode === 'hiit' ? 'hiit' : 'plan';
    const bar = $('workoutModeSwitch');
    if (bar) {
      bar.querySelectorAll('[data-wmode]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.wmode === clean);
      });
    }
    const mainPane = $('workoutMainPane');
    const hiitPane = $('workoutHiitPane');
    if (mainPane) mainPane.classList.toggle('hidden', clean !== 'plan');
    if (hiitPane) hiitPane.classList.toggle('hidden', clean !== 'hiit');
    if (!silent) {
      triggerPaneMotion(clean === 'hiit' ? hiitPane : mainPane);
      iosHaptic(12);
    }
    requestAnimationFrame(() => syncIosSegmentedBar('#workoutModeSwitch', '.subtab-pill', Boolean(silent)));
  }

  let tempoEnabled = false;
  let tempoTimerId = null;
  let tempoBeat = 0;

  function stopTempoPacer() {
    if (tempoTimerId) {
      clearInterval(tempoTimerId);
      tempoTimerId = null;
    }
    tempoBeat = 0;
  }

  function startTempoPacer() {
    stopTempoPacer();
    if (!tempoEnabled) return;
    tempoTimerId = setInterval(() => {
      if (!tempoEnabled || player.paused || player.phase === 'rest') return;
      const step = tempoBeat % 3;
      tempoBeat += 1;
      if (step === 0) playBeep(460, 75);
      else if (step === 1) playBeep(520, 75);
      else playBeep(880, 120);
    }, 1000);
  }

  // ==================== v3.1.0: WAKE LOCK & WARM-UP / COOL-DOWN RUNNER ====================
  const WARMUP_DRILLS = [
    { name: 'Xoay khớp cổ tay & vai', sec: 30, tip: 'Xoay chậm đều cả hai chiều, thả lỏng vai.' },
    { name: 'Xoay hông & mở khớp háng', sec: 30, tip: 'Vẽ vòng tròn rộng bằng hông, giữ lưng thẳng.' },
    { name: 'Gập gối nâng cao tại chỗ', sec: 30, tip: 'Đánh tay nhẹ nhàng để tăng nhiệt cơ thể.' },
    { name: 'Chạm mũi chân xen kẽ', sec: 30, tip: 'Siết nhẹ bụng, xoay thân trên chạm mũi chân.' },
    { name: 'Jumping Jack nhẹ nhàng', sec: 30, tip: 'Nhịp vừa phải, tiếp đất êm bằng mũi chân.' }
  ];

  const COOLDOWN_DRILLS = [
    { name: 'Giãn cơ vai & tay sau', sec: 30, tip: 'Kéo nhẹ khuỷu tay qua ngực, hít thở sâu.' },
    { name: 'Giãn cơ ngực & mở lồng ngực', sec: 30, tip: 'Đan tay sau lưng, đẩy nhẹ ngực về phía trước.' },
    { name: 'Giãn cơ đùi trước', sec: 30, tip: 'Đứng 1 chân, kéo gót về gần mông (mỗi bên 15s).' },
    { name: 'Giãn cơ đùi sau & lưng dưới', sec: 30, tip: 'Gập người thả lỏng, để trọng lực kéo giãn nhẹ.' },
    { name: 'Thở sâu phục hồi nhịp tim', sec: 30, tip: 'Hít sâu mũi 4s, thở ra miệng chậm 6s.' }
  ];

  const warmupState = { mode: 'warmup', idx: 0, remainSec: 30, running: false, timerId: null };

  function updateScreenWakeLock() {
    if (!Watch.setKeepScreenOn) return;
    const active = Boolean(
      (player && player.phase !== 'idle' && !player.paused) ||
      (typeof hiitState !== 'undefined' && hiitState.running) ||
      (typeof breathState !== 'undefined' && breathState.running) ||
      warmupState.running
    );
    Watch.setKeepScreenOn(active);
    if (Watch.setWorkoutKeyControl) {
      Watch.setWorkoutKeyControl(Boolean(player && player.phase !== 'idle'));
    }
  }

  function getWarmupList() {
    return warmupState.mode === 'cooldown' ? COOLDOWN_DRILLS : WARMUP_DRILLS;
  }

  function renderWarmupModal() {
    const list = getWarmupList();
    const cur = list[warmupState.idx] || list[0];
    if ($('warmupModeBtn')) $('warmupModeBtn').classList.toggle('active', warmupState.mode === 'warmup');
    if ($('cooldownModeBtn')) $('cooldownModeBtn').classList.toggle('active', warmupState.mode === 'cooldown');
    if ($('warmupStepProgress')) $('warmupStepProgress').textContent = 'Động tác ' + (warmupState.idx + 1) + ' / ' + list.length;
    if ($('warmupTimerVal')) $('warmupTimerVal').textContent = formatClock(warmupState.remainSec);
    if ($('warmupStepTitle')) $('warmupStepTitle').textContent = cur.name;
    if ($('warmupStepTip')) $('warmupStepTip').textContent = cur.tip;
    if ($('warmupStartBtn')) $('warmupStartBtn').textContent = warmupState.running ? '⏸ Tạm dừng' : '▶ Bắt đầu';
    if ($('warmupStepsList')) {
      $('warmupStepsList').innerHTML = list.map((d, i) => (
        '<div class="warmup-item' + (i === warmupState.idx ? ' active' : '') + '">' +
          '<span>' + (i + 1) + '. ' + escapeHtml(d.name) + '</span>' +
          '<span>' + d.sec + 's</span>' +
        '</div>'
      )).join('');
    }
  }

  function stopWarmupRunner() {
    warmupState.running = false;
    if (warmupState.timerId) {
      clearInterval(warmupState.timerId);
      warmupState.timerId = null;
    }
    updateScreenWakeLock();
    renderWarmupModal();
  }

  function announceWarmupStep() {
    const list = getWarmupList();
    const cur = list[warmupState.idx] || list[0];
    playBeep(760, 100);
    speakVi(cur.name);
    Watch.pushToWatch({
      title: (warmupState.mode === 'cooldown' ? '🧘 Giãn cơ' : '🤸 Khởi động') + ' ' + (warmupState.idx + 1) + '/' + list.length,
      body: cur.name + ' (' + cur.sec + 's)\n' + cur.tip,
      header: warmupState.mode === 'cooldown' ? 'GIÃN CƠ' : 'KHỞI ĐỘNG',
      screenTitle: cur.name,
      kind: 'workout'
    });
  }

  function advanceWarmupStep() {
    const list = getWarmupList();
    if (warmupState.idx < list.length - 1) {
      warmupState.idx += 1;
      warmupState.remainSec = list[warmupState.idx].sec;
      announceWarmupStep();
      renderWarmupModal();
    } else {
      stopWarmupRunner();
      warmupState.idx = 0;
      warmupState.remainSec = list[0].sec;
      playBeep(980, 220);
      const msg = warmupState.mode === 'cooldown'
        ? 'Hoàn thành giãn cơ phục hồi!'
        : 'Khởi động xong — sẵn sàng vào buổi tập!';
      speakVi(msg);
      showToast('🎉 ' + msg);
      renderWarmupModal();
    }
  }

  function startWarmupRunner() {
    if (warmupState.running) return;
    warmupState.running = true;
    announceWarmupStep();
    updateScreenWakeLock();
    warmupState.timerId = setInterval(() => {
      if (!warmupState.running) return;
      warmupState.remainSec -= 1;
      if (warmupState.remainSec <= 3 && warmupState.remainSec > 0) playBeep(540, 70);
      if (warmupState.remainSec <= 0) {
        advanceWarmupStep();
        return;
      }
      renderWarmupModal();
    }, 1000);
    renderWarmupModal();
  }

  function openWarmupModal(mode) {
    stopWarmupRunner();
    if (mode === 'cooldown' || mode === 'warmup') warmupState.mode = mode;
    warmupState.idx = 0;
    warmupState.remainSec = getWarmupList()[0].sec;
    renderWarmupModal();
    openModal('warmupModal');
  }

  // ==================== v3.2.0: FASTING TIMER, PR WALL & SHARE POSTER ====================
  const FASTING_STATE_KEY = 'goojodoq_fasting_v1';
  const PR_RECORDS_KEY = 'goojodoq_pr_records_v1';
  let lastCompletedSummary = null;

  function loadFastingState() {
    try {
      const s = JSON.parse(localStorage.getItem(FASTING_STATE_KEY) || '{}') || {};
      return {
        active: Boolean(s.active),
        startTime: Number(s.startTime) || 0,
        targetHours: Math.max(12, Math.min(24, Number(s.targetHours) || 16)),
        notifiedGoal: Boolean(s.notifiedGoal)
      };
    } catch (e) {
      return { active: false, startTime: 0, targetHours: 16, notifiedGoal: false };
    }
  }

  function saveFastingState(obj) {
    try { localStorage.setItem(FASTING_STATE_KEY, JSON.stringify(obj)); } catch (e) { /* ignore */ }
  }

  function formatHms(totalSec) {
    const s = Math.max(0, Math.floor(totalSec));
    const hh = String(Math.floor(s / 3600)).padStart(2, '0');
    const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    return hh + ':' + mm + ':' + ss;
  }

  function getFastingPhaseLabel(elapsedHours) {
    if (elapsedHours < 4) return '🍽 Tiêu hóa';
    if (elapsedHours < 12) return '📉 Hạ đường huyết';
    if (elapsedHours < 16) return '🔥 Đốt mỡ thừa';
    return '⚡ Tự thực tế bào';
  }

  function renderFastingCard() {
    const f = loadFastingState();
    const sel = $('fastingPresetSelect');
    if (sel && !f.active) sel.value = String(f.targetHours);
    if (!f.active || !f.startTime) {
      if ($('fastingTimerText')) $('fastingTimerText').textContent = '00:00:00';
      if ($('fastingPhaseBadge')) $('fastingPhaseBadge').textContent = 'Chưa bật';
      if ($('fastingSubText')) $('fastingSubText').textContent = 'Chọn khung ' + f.targetHours + ':' + (24 - f.targetHours) + ' rồi bấm Bắt đầu để đếm pha đốt mỡ.';
      if ($('fastingBarFill')) $('fastingBarFill').style.width = '0%';
      if ($('fastingToggleBtn')) $('fastingToggleBtn').textContent = '▶ Bắt đầu nhịn';
      return;
    }
    const elapsedSec = Math.max(0, Math.floor((Date.now() - f.startTime) / 1000));
    const targetSec = f.targetHours * 3600;
    const elapsedHrs = elapsedSec / 3600;
    const pct = Math.min(100, Math.round((elapsedSec / targetSec) * 100));
    const remainSec = Math.max(0, targetSec - elapsedSec);
    if ($('fastingTimerText')) $('fastingTimerText').textContent = formatHms(elapsedSec);
    if ($('fastingPhaseBadge')) $('fastingPhaseBadge').textContent = getFastingPhaseLabel(elapsedHrs);
    if ($('fastingBarFill')) $('fastingBarFill').style.width = pct + '%';
    if ($('fastingToggleBtn')) $('fastingToggleBtn').textContent = '⏹ Kết thúc nhịn';
    if ($('fastingSubText')) {
      $('fastingSubText').textContent = remainSec > 0
        ? ('Mục tiêu ' + f.targetHours + 'h (' + pct + '%) • Còn lại ' + formatHms(remainSec))
        : ('🎉 Đã đạt mục tiêu ' + f.targetHours + ' giờ nhịn ăn đốt mỡ!');
    }
    if (elapsedSec >= targetSec && !f.notifiedGoal) {
      f.notifiedGoal = true;
      saveFastingState(f);
      Watch.pushToWatch({
        title: '🎉 Hoàn thành nhịn ăn ' + f.targetHours + 'h!',
        body: 'Bạn đã đạt khung đốt mỡ mục tiêu! Uống nước & ăn bữa giàu đạm nhé.',
        header: 'NHỊN ĂN GIÁN ĐOẠN',
        kind: 'upgrade'
      });
      showToast('🎉 Chúc mừng! Bạn đã đạt mục tiêu nhịn ăn ' + f.targetHours + ' giờ!');
    }
  }

  function loadPrRecords() {
    try {
      const r = JSON.parse(localStorage.getItem(PR_RECORDS_KEY) || '{}') || {};
      return { maxSteps: Number(r.maxSteps) || 0, bestStreak: Number(r.bestStreak) || 0 };
    } catch (e) {
      return { maxSteps: 0, bestStreak: 0 };
    }
  }

  function savePrRecords(rec) {
    try { localStorage.setItem(PR_RECORDS_KEY, JSON.stringify(rec)); } catch (e) { /* ignore */ }
  }

  // ==================== v3.3.0: DAILY CHECK-IN & INSTANT SWAP ====================
  const DAILY_CHECKIN_KEY = 'goojodoq_daily_checkin_v1';
  const STEPS_HIST_KEY = 'goojodoq_daily_steps_hist_v1';
  const WEEKLY_GOAL_KEY = 'goojodoq_weekly_goal_v1';

  function loadWeeklyGoal() {
    try {
      const n = parseInt(localStorage.getItem(WEEKLY_GOAL_KEY) || '4', 10);
      if (n >= 3 && n <= 6) return n;
    } catch (e) { /* ignore */ }
    return 4;
  }

  function saveWeeklyGoal(n) {
    const clean = Math.max(3, Math.min(6, Number(n) || 4));
    try { localStorage.setItem(WEEKLY_GOAL_KEY, String(clean)); } catch (e) { /* ignore */ }
  }

  function loadDailyStepsHist() {
    try { return JSON.parse(localStorage.getItem(STEPS_HIST_KEY) || '{}') || {}; } catch (e) { return {}; }
  }

  function saveDailyStepsHist(obj) {
    try { localStorage.setItem(STEPS_HIST_KEY, JSON.stringify(obj)); } catch (e) { /* ignore */ }
  }

  function dateIsoLocal(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function recordTodayAndYesterdaySteps(ws) {
    const hist = loadDailyStepsHist();
    let dirty = false;
    const today = new Date();
    const tKey = dateIsoLocal(today);
    if ((Number(ws.steps) || 0) > (Number(hist[tKey]) || 0)) {
      hist[tKey] = Number(ws.steps) || 0;
      dirty = true;
    }
    if ((Number(ws.yesterdaySteps) || 0) > 0) {
      const yDay = new Date(today);
      yDay.setDate(yDay.getDate() - 1);
      const yKey = dateIsoLocal(yDay);
      if ((Number(ws.yesterdaySteps) || 0) > (Number(hist[yKey]) || 0)) {
        hist[yKey] = Number(ws.yesterdaySteps) || 0;
        dirty = true;
      }
    }
    if (dirty) saveDailyStepsHist(hist);
  }

  function renderSteps7DayChart() {
    const svg = $('steps7DaySvg');
    if (!svg) return;
    const hist = loadDailyStepsHist();
    const ws = Watch.getStatus();
    const goal = Number(ws.goalSteps) || 8000;
    const labels = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    const days = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const k = dateIsoLocal(d);
      days.push({ label: labels[d.getDay()], steps: Number(hist[k]) || 0 });
    }
    const maxS = Math.max(goal, ...days.map((x) => x.steps), 1000);
    svg.innerHTML = days.map((b, i) => {
      const x = 10 + i * 28;
      const h = Math.max(3, Math.round((b.steps / maxS) * 34));
      const y = 40 - h;
      const fill = b.steps >= goal ? '#a3e635' : b.steps > 0 ? '#38bdf8' : 'rgba(148,163,184,0.2)';
      return '<rect x="' + x + '" y="' + y + '" width="18" height="' + h + '" rx="4" fill="' + fill + '" />' +
        '<text x="' + (x + 9) + '" y="52" text-anchor="middle" fill="#94a3b8" font-size="8" font-weight="700">' + b.label + '</text>';
    }).join('');
    const activeDays = days.filter((x) => x.steps > 0);
    if ($('steps7DaySummary')) {
      if (activeDays.length) {
        const avg = Math.round(activeDays.reduce((s, x) => s + x.steps, 0) / activeDays.length);
        $('steps7DaySummary').textContent = 'TB ' + avg.toLocaleString('vi-VN') + ' b/ngày';
      } else {
        $('steps7DaySummary').textContent = 'Chưa có dữ liệu';
      }
    }
  }

  function loadAllCheckins() {
    try { return JSON.parse(localStorage.getItem(DAILY_CHECKIN_KEY) || '{}') || {}; } catch (e) { return {}; }
  }

  function getTodayDateKey() {
    const d = new Date();
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }

  function getTodayMood() {
    const all = loadAllCheckins();
    return all[getTodayDateKey()] || '';
  }

  function setTodayMood(mood) {
    const all = loadAllCheckins();
    all[getTodayDateKey()] = mood;
    try { localStorage.setItem(DAILY_CHECKIN_KEY, JSON.stringify(all)); } catch (e) { /* ignore */ }
  }

  // ==================== v4.0.0 ULTRA: 4-HABIT AUTO TRACKER & 3-2-1 PREP ====================
  const PREP_3S_KEY = 'goojodoq_prep_3s_v1';
  const PERFECT_DAY_KEY = 'goojodoq_perfect_day_v1';
  let prepCountdownEnabled = true;
  try {
    const savedPrep = localStorage.getItem(PREP_3S_KEY);
    if (savedPrep === '0') prepCountdownEnabled = false;
  } catch (e) { /* ignore */ }
  let prepTimerId = null;
  let prepCountdownRunning = false;

  function stopPrepCountdown() {
    if (prepTimerId) {
      clearInterval(prepTimerId);
      prepTimerId = null;
    }
    prepCountdownRunning = false;
  }

  function runPrepCountdownThenStart() {
    if (prepCountdownRunning) return;
    prepCountdownRunning = true;
    let left = 3;
    const renderPrep = () => {
      if ($('playerPhaseBadge')) $('playerPhaseBadge').textContent = 'CHUẨN BỊ';
      if ($('timerMainVal')) $('timerMainVal').textContent = String(left);
      if ($('timerUnit')) $('timerUnit').textContent = 'vào tư thế!';
      setRingProgress(left / 3);
    };
    renderPrep();
    playBeep(600, 80);
    if (Watch.vibratePhone) Watch.vibratePhone(35);
    prepTimerId = setInterval(() => {
      left -= 1;
      if (left <= 0) {
        stopPrepCountdown();
        startWorkPhase();
        return;
      }
      renderPrep();
      playBeep(600, 80);
    }, 1000);
  }

  function renderDailyHabits() {
    if (!$('dailyHabitsBar')) return;
    const st = Store.getState();
    const ws = Watch.getStatus();
    const todayIso = dateIsoLocal(new Date());
    const doneWorkout = (st.workoutLogs || []).some((l) => dateIsoLocal(new Date(l.timestamp)) === todayIso);
    const doneSteps = (Number(ws.steps) || 0) >= (Number(ws.goalSteps) || 8000);
    const doneWater = getTodayWaterMl() >= getWaterTargetMl();
    const meals = getTodayMeals();
    const proNow = meals.reduce((s, x) => s + (Number(x.protein) || 0), 0);
    const proGoal = Math.round(getMacroTargets().protein * 0.85);
    const doneProtein = proNow >= proGoal;

    const setPill = (id, label, ok) => {
      const el = $(id);
      if (!el) return;
      el.classList.toggle('done', ok);
      el.textContent = (ok ? '✓ ' : '') + label;
    };
    setPill('habitWorkoutPill', '🏋 Tập', doneWorkout);
    setPill('habitStepsPill', '👟 Bước', doneSteps);
    setPill('habitWaterPill', '💧 Nước', doneWater);
    setPill('habitProteinPill', '🍗 Đạm', doneProtein);

    if (doneWorkout && doneSteps && doneWater && doneProtein) {
      try {
        if (localStorage.getItem(PERFECT_DAY_KEY) !== todayIso) {
          localStorage.setItem(PERFECT_DAY_KEY, todayIso);
          Watch.pushToWatch({
            title: '🏆 HOÀN HẢO 4/4 HÔM NAY!',
            body: 'Đủ Tập • Bước • Nước • Đạm! Quá xuất sắc!',
            header: 'PERFECT DAY',
            kind: 'upgrade'
          });
          if (Watch.vibratePhone) Watch.vibratePhone(150);
          showToast('🏆 Chúc mừng! Bạn đã đạt Hoàn hảo 4/4 mục tiêu hôm nay!');
        }
      } catch (e) { /* ignore */ }
    }
  }

  function renderCheckinBar() {
    const bar = $('checkinBar');
    if (!bar) return;
    const mood = getTodayMood();
    bar.querySelectorAll('[data-mood]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mood === mood);
    });
  }

  function swapExerciseAt(dayIdx, exIdx) {
    const st = Store.getState();
    const day = st.weekPlan[dayIdx];
    if (!day || !day.exercises[exIdx]) return;
    const cur = day.exercises[exIdx];
    const usedIds = new Set(day.exercises.map((x) => x.exerciseId));
    const lib = Store.EXERCISE_LIBRARY || [];
    let pool = lib.filter((e) =>
      e.group === cur.group &&
      e.id !== cur.exerciseId &&
      !usedIds.has(e.id) &&
      (!st.profile.kneeSafe || e.impact === 'low')
    );
    if (!pool.length) {
      pool = lib.filter((e) =>
        e.group !== 'recovery' &&
        e.id !== cur.exerciseId &&
        !usedIds.has(e.id) &&
        (!st.profile.kneeSafe || e.impact === 'low')
      );
    }
    if (!pool.length) {
      showToast('Chưa có bài thay thế phù hợp trong thư viện.');
      return;
    }
    const pick = pool[Math.floor(Math.random() * pool.length)];
    const nextItem = Store.buildItem(pick.id, { sets: cur.sets, restSec: cur.restSec });
    if (!nextItem) return;
    day.exercises[exIdx] = nextItem;
    Store.saveState(st);
    renderPlanTab();
    showToast('⇄ Đã đổi sang "' + nextItem.name + '"!');
  }

  function renderPrWall() {
    const grid = $('prWallGrid');
    if (!grid) return;
    const st = Store.getState();
    const ws = Watch.getStatus();
    const logs = Array.isArray(st.workoutLogs) ? st.workoutLogs : [];
    const maxKcal = logs.reduce((m, l) => Math.max(m, Number(l.kcal) || 0), 0);
    const maxMin = logs.reduce((m, l) => Math.max(m, Number(l.durationMin) || 0), 0);
    const curStreak = Store.getStreakDays(logs);
    const rec = loadPrRecords();
    let changed = false;
    if ((Number(ws.steps) || 0) > rec.maxSteps) {
      rec.maxSteps = Number(ws.steps) || 0;
      changed = true;
    }
    if (curStreak > rec.bestStreak) {
      rec.bestStreak = curStreak;
      changed = true;
    }
    if (changed) savePrRecords(rec);
    grid.innerHTML =
      '<div class="pr-tile"><strong>~' + maxKcal + ' kcal</strong><span>🔥 Kcal kỷ lục/buổi</span></div>' +
      '<div class="pr-tile"><strong>' + maxMin + ' phút</strong><span>⏱ Buổi dài nhất</span></div>' +
      '<div class="pr-tile"><strong>' + rec.maxSteps.toLocaleString('vi-VN') + '</strong><span>👟 Bước kỷ lục/ngày</span></div>' +
      '<div class="pr-tile"><strong>' + rec.bestStreak + ' ngày</strong><span>🏆 Chuỗi dài nhất</span></div>';
  }

  function shareWorkoutAchievementPoster() {
    const info = lastCompletedSummary || {
      title: getActiveDay() ? getActiveDay().title : 'Giảm mỡ – Tăng cơ',
      minDone: 20,
      kcalEst: 150,
      hr: Watch.getStatus().heartRate || 0,
      streak: Store.getStreakDays(Store.getState().workoutLogs)
    };
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1080;
    const ctx = canvas.getContext('2d');
    const style = getComputedStyle(document.body);
    const accent = style.getPropertyValue('--teal-bright').trim() || '#2dd4bf';
    const grad = ctx.createLinearGradient(0, 0, 1080, 1080);
    grad.addColorStop(0, '#0b1117');
    grad.addColorStop(1, '#111d29');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1080, 1080);

    ctx.strokeStyle = accent;
    ctx.lineWidth = 8;
    ctx.strokeRect(48, 48, 984, 984);

    ctx.fillStyle = accent;
    ctx.font = 'bold 42px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GOOJODOQ AI FIT • FB058', 540, 170);

    ctx.fillStyle = '#f1f5f9';
    ctx.font = 'bold 64px sans-serif';
    ctx.fillText('HOÀN THÀNH BUỔI TẬP!', 540, 290);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '44px sans-serif';
    ctx.fillText(String(info.title).slice(0, 28), 540, 365);

    const tiles = [
      { label: 'THỜI GIAN', val: info.minDone + ' phút', x: 290, y: 560 },
      { label: 'NĂNG LƯỢNG', val: '~' + info.kcalEst + ' kcal', x: 790, y: 560 },
      { label: 'NHỊP TIM', val: info.hr ? (info.hr + ' BPM') : 'Đã ghi nhận', x: 290, y: 780 },
      { label: 'CHUỖI TẬP', val: info.streak + ' ngày', x: 790, y: 780 }
    ];
    tiles.forEach((t) => {
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(t.x - 200, t.y - 95, 400, 175);
      ctx.strokeStyle = 'rgba(148,163,184,0.28)';
      ctx.lineWidth = 3;
      ctx.strokeRect(t.x - 200, t.y - 95, 400, 175);
      ctx.fillStyle = accent;
      ctx.font = 'bold 54px sans-serif';
      ctx.fillText(t.val, t.x, t.y);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '28px sans-serif';
      ctx.fillText(t.label, t.x, t.y + 52);
    });

    ctx.fillStyle = '#64748b';
    ctx.font = '32px sans-serif';
    ctx.fillText(new Date().toLocaleDateString('vi-VN') + '  •  Tập tại nhà mỗi ngày', 540, 965);

    const fileName = 'GOOJODOQ-Workout-' + new Date().toISOString().slice(0, 10) + '.png';
    const downloadFallback = (dataUrl) => {
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      showToast('📤 Đã tải ảnh thành tích buổi tập (1080×1080)!');
    };
    if (canvas.toBlob && navigator.canShare) {
      canvas.toBlob(async (blob) => {
        if (!blob) { downloadFallback(canvas.toDataURL('image/png')); return; }
        const file = new File([blob], fileName, { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) {
          try {
            await navigator.share({ files: [file], title: 'Thành tích GOOJODOQ AI Fit' });
            return;
          } catch (e) { /* user cancelled or unsupported */ }
        }
        downloadFallback(canvas.toDataURL('image/png'));
      }, 'image/png');
    } else {
      downloadFallback(canvas.toDataURL('image/png'));
    }
  }

  // ==================== DAILY WATER & ACHIEVEMENT BADGES (v2.7.0) ====================
  const WATER_LOG_KEY = 'goojodoq_daily_water_v1';
  const BADGES_UNLOCKED_KEY = 'goojodoq_badges_v1';

  function loadAllWater() {
    try { return JSON.parse(localStorage.getItem(WATER_LOG_KEY) || '{}') || {}; } catch (e) { return {}; }
  }

  function getTodayWaterMl() {
    const all = loadAllWater();
    return Number(all[getTodayDateKey()]) || 0;
  }

  function getWaterTargetMl() {
    const m = loadBodyMetrics();
    return m.weight ? Math.round(m.weight * 35) : 2500;
  }

  function renderDailyWater() {
    const cur = getTodayWaterMl();
    const target = getWaterTargetMl();
    if ($('waterProgressText')) $('waterProgressText').textContent = cur + ' / ' + target + ' ml';
    if ($('waterBarFill')) $('waterBarFill').style.width = Math.min(100, Math.round((cur / Math.max(1, target)) * 100)) + '%';
    if (typeof renderDailyHabits === 'function') renderDailyHabits();
  }

  function addWaterMl(delta) {
    const all = loadAllWater();
    const key = getTodayDateKey();
    const prev = Number(all[key]) || 0;
    const next = Math.max(0, Math.min(6000, prev + delta));
    all[key] = next;
    try { localStorage.setItem(WATER_LOG_KEY, JSON.stringify(all)); } catch (e) { /* ignore */ }
    renderDailyWater();
    const target = getWaterTargetMl();
    if (prev < target && next >= target) {
      Watch.pushToWatch({ title: '💧 Đủ nước hôm nay!', body: next + ' / ' + target + ' ml — Tuyệt vời!', header: 'MỤC TIÊU NƯỚC', kind: 'upgrade' });
      showToast('🎉 Chúc mừng! Bạn đã uống đủ ' + target + ' ml nước hôm nay!');
    } else if (delta > 0) {
      showToast('💧 +' + delta + 'ml • Tổng hôm nay: ' + next + 'ml');
    }
    renderAchievementBadges();
    renderReadinessCard();
  }

  function renderAchievementBadges() {
    const shelf = $('badgesShelf');
    if (!shelf) return;
    const st = Store.getState();
    const ws = Watch.getStatus();
    const streak = Store.getStreakDays(st.workoutLogs || []);
    const sessions = (st.workoutLogs || []).length;
    const walks = Array.isArray(ws.walkHistory) ? ws.walkHistory.length : 0;
    const maxKcal = Math.max(0, ...(st.workoutLogs || []).map((l) => Number(l.kcal) || 0));
    const waterHit = getTodayWaterMl() >= getWaterTargetMl();

    const defs = [
      { id: 'first', icon: '🔥', label: 'Khởi động', ok: sessions >= 1 },
      { id: 'streak3', icon: '⚡', label: 'Chuỗi 3 ngày', ok: streak >= 3 },
      { id: 'streak7', icon: '👑', label: '7 ngày liên tiếp', ok: streak >= 7 },
      { id: 'steps10k', icon: '👟', label: '10.000 bước', ok: (ws.steps || 0) >= 10000 },
      { id: 'water', icon: '💧', label: 'Đủ nước', ok: waterHit },
      { id: 'walk1', icon: '🏃', label: 'Đi bộ đầu tiên', ok: walks >= 1 },
      { id: 'ten', icon: '💪', label: '10 buổi tập', ok: sessions >= 10 },
      { id: 'kcal250', icon: '🏅', label: '250+ kcal/buổi', ok: maxKcal >= 250 }
    ];

    let unlocked = [];
    try { unlocked = JSON.parse(localStorage.getItem(BADGES_UNLOCKED_KEY) || '[]'); } catch (e) { unlocked = []; }
    if (!Array.isArray(unlocked)) unlocked = [];
    let changed = false;
    defs.forEach((b) => {
      if (b.ok && unlocked.indexOf(b.id) === -1) {
        unlocked.push(b.id);
        changed = true;
        if (Watch.getStatus().bleConnected) {
          Watch.pushToWatch({ title: '🏆 Mở khóa huy hiệu!', body: b.icon + ' ' + b.label, header: 'THÀNH TÍCH', kind: 'upgrade' });
        }
      }
    });
    if (changed) {
      try { localStorage.setItem(BADGES_UNLOCKED_KEY, JSON.stringify(unlocked)); } catch (e) { /* ignore */ }
    }

    shelf.innerHTML = defs.map((b) => (
      '<span class="badge-chip' + (b.ok ? ' unlocked' : '') + '">' + b.icon + ' ' + escapeHtml(b.label) + '</span>'
    )).join('');
  }

  // ==================== MEAL LOGGER, WEEKLY ANALYTICS & TABATA/HIIT (v2.6.0) ====================
  const MEAL_LOG_KEY = 'goojodoq_daily_meals_v1';

  function getTodayDateKey() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function loadAllMeals() {
    try { return JSON.parse(localStorage.getItem(MEAL_LOG_KEY) || '{}') || {}; } catch (e) { return {}; }
  }

  function getTodayMeals() {
    const all = loadAllMeals();
    const list = all[getTodayDateKey()];
    return Array.isArray(list) ? list : [];
  }

  function saveTodayMeals(list) {
    const all = loadAllMeals();
    all[getTodayDateKey()] = list;
    try { localStorage.setItem(MEAL_LOG_KEY, JSON.stringify(all)); } catch (e) { /* ignore */ }
  }

  function getMacroTargets() {
    const m = loadBodyMetrics();
    if (m.weight && m.height) {
      const age = Number(m.age) || 25;
      const isFemale = m.gender === 'female';
      const bmr = 10 * m.weight + 6.25 * m.height - 5 * age + (isFemale ? -161 : 5);
      const tdee = bmr * 1.375;
      return {
        kcal: Math.max(1300, Math.round(tdee - 400)),
        protein: Math.round(m.weight * 1.8)
      };
    }
    return { kcal: 1800, protein: 120 };
  }

  function renderDailyMeals() {
    const meals = getTodayMeals();
    const targets = getMacroTargets();
    const sumKcal = meals.reduce((s, x) => s + (Number(x.kcal) || 0), 0);
    const sumPro = meals.reduce((s, x) => s + (Number(x.protein) || 0), 0);
    if ($('mealKcalProgressText')) $('mealKcalProgressText').textContent = sumKcal + ' / ' + targets.kcal + ' kcal';
    if ($('mealProteinProgressText')) $('mealProteinProgressText').textContent = sumPro + ' / ' + targets.protein + 'g';
    const defBadge = $('deficitBadge');
    if (defBadge) {
      const diff = targets.kcal - sumKcal;
      if (diff >= 0) {
        defBadge.textContent = 'Còn +' + diff + ' kcal';
        defBadge.classList.remove('over');
      } else {
        defBadge.textContent = 'Vượt +' + Math.abs(diff) + ' kcal';
        defBadge.classList.add('over');
      }
    }
    if ($('mealKcalFill')) $('mealKcalFill').style.width = Math.min(100, Math.round((sumKcal / Math.max(1, targets.kcal)) * 100)) + '%';
    if ($('mealProteinFill')) $('mealProteinFill').style.width = Math.min(100, Math.round((sumPro / Math.max(1, targets.protein)) * 100)) + '%';
    const listEl = $('mealLogList');
    if (listEl) {
      listEl.innerHTML = meals.length
        ? meals.map((m, idx) => (
          '<div class="meal-log-item">' +
            '<span><strong>' + escapeHtml(m.name) + '</strong> • ' + m.kcal + ' kcal • ' + m.protein + 'g đạm</span>' +
            '<button type="button" data-del-meal="' + idx + '" aria-label="Xóa món">×</button>' +
          '</div>'
        )).join('')
        : '<div class="setting-sub">Chưa ghi món nào hôm nay — bấm chọn nhanh ở trên nhé!</div>';
    }
    if (typeof renderDailyHabits === 'function') renderDailyHabits();
  }

  function addMealEntry(name, kcal, protein) {
    const list = getTodayMeals();
    list.push({ name: name, kcal: Math.max(0, Number(kcal) || 0), protein: Math.max(0, Number(protein) || 0), t: Date.now() });
    saveTodayMeals(list);
    renderDailyMeals();
    scheduleAutoNutritionPush();
    showToast('🍽 Đã thêm ' + name + ' (+' + kcal + ' kcal / +' + protein + 'g đạm)!');
  }

  function renderWeeklyAnalytics() {
    const st = Store.getState();
    const ws = Watch.getStatus();
    const labels = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    const buckets = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      buckets.push({ key: d.toDateString(), label: labels[d.getDay()], kcal: 0, sessions: 0, min: 0 });
    }
    const map = {};
    buckets.forEach((b) => { map[b.key] = b; });
    (st.workoutLogs || []).forEach((l) => {
      const d = new Date(l.timestamp);
      d.setHours(0, 0, 0, 0);
      const b = map[d.toDateString()];
      if (b) {
        b.sessions += 1;
        b.kcal += Number(l.kcal) || 0;
        b.min += Number(l.durationMin) || 0;
      }
    });
    const totalSessions = buckets.reduce((s, b) => s + b.sessions, 0);
    const weeklyGoal = typeof loadWeeklyGoal === 'function' ? loadWeeklyGoal() : 4;
    if ($('weeklyGoalSelect')) $('weeklyGoalSelect').value = String(weeklyGoal);
    if ($('weeklyGoalBadge')) $('weeklyGoalBadge').textContent = '🎯 ' + totalSessions + ' / ' + weeklyGoal + ' buổi tuần này';
    if ($('weeklyGoalBarFill')) $('weeklyGoalBarFill').style.width = Math.min(100, Math.round((totalSessions / Math.max(1, weeklyGoal)) * 100)) + '%';
    const totalKcal = buckets.reduce((s, b) => s + b.kcal, 0);
    const totalMin = buckets.reduce((s, b) => s + b.min, 0);
    const walksCount = Array.isArray(ws.walkHistory) ? ws.walkHistory.length : 0;
    const maxK = Math.max(150, ...buckets.map((b) => b.kcal));

    const svg = $('weeklyBarsSvg');
    if (svg) {
      svg.innerHTML = buckets.map((b, i) => {
        const x = 10 + i * 28;
        const h = Math.max(4, Math.round((b.kcal / maxK) * 40));
        const y = 48 - h;
        const fill = b.kcal > 0 ? '#2dd4bf' : 'rgba(148,163,184,0.22)';
        return '<rect x="' + x + '" y="' + y + '" width="18" height="' + h + '" rx="4" fill="' + fill + '" />' +
          '<text x="' + (x + 9) + '" y="62" text-anchor="middle" fill="#94a3b8" font-size="8.5" font-weight="700">' + b.label + '</text>';
      }).join('');
    }
    if ($('weeklyStatsText')) {
      $('weeklyStatsText').textContent = totalSessions + ' buổi tập • ' + totalMin + ' phút • ~' + totalKcal + ' kcal' + (walksCount ? (' • ' + walksCount + ' buổi đi bộ') : '');
    }
    if ($('weeklyVerdictText')) {
      if (totalSessions >= 5) $('weeklyVerdictText').textContent = '🔥 Đánh giá AI: Xuất sắc! Tuần này đốt mỡ cực đều — giữ phong độ nhé!';
      else if (totalSessions >= 3) $('weeklyVerdictText').textContent = '💪 Đánh giá AI: Tiến độ tốt! Thêm 1–2 buổi nữa là tối ưu giảm mỡ.';
      else if (totalSessions >= 1) $('weeklyVerdictText').textContent = '🌱 Đánh giá AI: Khởi đầu tốt! Cố gắng duy trì ít nhất 4 buổi/tuần nhé.';
      else $('weeklyVerdictText').textContent = 'Hoàn thành buổi tập đầu tiên để AI đánh giá tiến độ tuần nhé!';
    }
    const histListEl = $('workoutHistoryList');
    if (histListEl) {
      const logsAll = Array.isArray(st.workoutLogs) ? st.workoutLogs : [];
      histListEl.innerHTML = logsAll.length
        ? logsAll.slice(0, 8).map((l, idx) => {
          const dt = new Date(l.timestamp).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
          const hrPart = l.avgHr ? (' • ♥' + l.avgHr) : '';
          return (
            '<div class="wk-hist-item">' +
              '<span><strong>' + escapeHtml(l.dayTitle || 'Buổi tập') + '</strong> • ' + (l.durationMin || 1) + 'p • ~' + (l.kcal || 0) + ' kcal' + hrPart + ' (' + dt + ')</span>' +
              '<button type="button" data-del-wlog="' + idx + '" aria-label="Xóa buổi tập">×</button>' +
            '</div>'
          );
        }).join('')
        : '<div class="setting-sub">Chưa có buổi tập nào được lưu.</div>';
    }
    renderMuscleBalance();
    renderActivityHeatmap();
  }

  function renderMuscleBalance() {
    const box = $('muscleBalanceBox');
    if (!box) return;
    const st = Store.getState();
    const counts = { upper: 0, lower: 0, core: 0, full: 0 };
    (st.weekPlan || []).forEach((d) => {
      (d.exercises || []).forEach((ex) => {
        if (ex.group === 'upper') counts.upper += 1;
        else if (ex.group === 'lower') counts.lower += 1;
        else if (ex.group === 'core') counts.core += 1;
        else if (ex.group === 'hiit' || ex.group === 'fullbody') counts.full += 1;
      });
    });
    const maxC = Math.max(4, counts.upper, counts.lower, counts.core, counts.full);
    const rows = [
      { label: '💪 Thân trên', val: counts.upper, color: '#38bdf8' },
      { label: '🦵 Chân & Mông', val: counts.lower, color: '#a78bfa' },
      { label: '🔥 Bụng & Core', val: counts.core, color: '#fb923c' },
      { label: '⚡ HIIT/Toàn thân', val: counts.full, color: '#2dd4bf' }
    ];
    box.innerHTML = rows.map((r) => (
      '<div class="mb-row">' +
        '<span>' + r.label + '</span>' +
        '<div class="mb-track"><div class="mb-fill" style="width:' + Math.round((r.val / maxC) * 100) + '%;background:' + r.color + ';"></div></div>' +
        '<strong style="text-align:right;color:var(--text);">' + r.val + '</strong>' +
      '</div>'
    )).join('');
  }

  const hiitState = { running: false, phase: 'work', round: 1, totalRounds: 8, workSec: 20, restSec: 10, remainSec: 20, timerId: null };

  function parseHiitPreset() {
    const raw = ($('hiitPresetSelect') && $('hiitPresetSelect').value) || '20/10/8';
    const parts = raw.split('/').map((x) => parseInt(x, 10));
    return {
      work: Number.isFinite(parts[0]) && parts[0] > 0 ? parts[0] : 20,
      rest: Number.isFinite(parts[1]) && parts[1] >= 0 ? parts[1] : 10,
      rounds: Number.isFinite(parts[2]) && parts[2] > 0 ? parts[2] : 8
    };
  }

  function renderHiit() {
    if ($('hiitTimerDisplay')) $('hiitTimerDisplay').textContent = formatClock(hiitState.remainSec);
    if ($('hiitPhaseBadge')) {
      $('hiitPhaseBadge').textContent = !hiitState.running
        ? 'Sẵn sàng'
        : (hiitState.phase === 'work' ? '🔥 BÙNG NỔ' : '💨 NGHỈ');
    }
    if ($('hiitRoundText')) {
      $('hiitRoundText').textContent = 'Vòng ' + hiitState.round + ' / ' + hiitState.totalRounds + (hiitState.running ? (hiitState.phase === 'work' ? ' • Tập hết sức!' : ' • Hít thở sâu!') : ' • Sẵn sàng bùng nổ!');
    }
    if ($('hiitStartBtn')) $('hiitStartBtn').textContent = hiitState.running ? '⏸ Tạm dừng' : '▶ Bắt đầu';
  }

  function startHiit() {
    if (hiitState.running) return;
    hiitState.running = true;
    updateScreenWakeLock();
    if (Watch.getStatus().bleConnected && Watch.setDynamicHr) Watch.setDynamicHr(true);
    playBeep(880, 160);
    speakVi('Bắt đầu HIIT, bùng nổ!');
    Watch.pushToWatch({ title: '⚡ Bắt đầu HIIT!', body: hiitState.totalRounds + ' vòng • Tự đo nhịp tim!', header: 'TABATA / HIIT', kind: 'workout' });
    hiitState.timerId = setInterval(() => {
      hiitState.remainSec -= 1;
      if (hiitState.remainSec <= 3 && hiitState.remainSec > 0) playBeep(580, 80);
      if (hiitState.remainSec <= 0) {
        if (hiitState.phase === 'work') {
          if (hiitState.round >= hiitState.totalRounds) {
            clearInterval(hiitState.timerId);
            hiitState.timerId = null;
            hiitState.running = false;
            if (Watch.getStatus().bleConnected && Watch.setDynamicHr) Watch.setDynamicHr(false);
            const totalMin = Math.max(1, Math.round(((hiitState.workSec + hiitState.restSec) * hiitState.totalRounds) / 60));
            const estKcal = Math.round(totalMin * 11);
            Store.recordSession({ dayIndex: Store.getTodayDayIndex(), dayTitle: 'Tabata / HIIT', durationMin: totalMin, kcal: estKcal, avgHr: Watch.getStatus().heartRate || null, rpe: 'rpe_ok' });
            playBeep(1040, 240);
            speakVi('Xuất sắc! Hoàn thành bài HIIT!');
            Watch.pushToWatch({ title: '🔥 Xong HIIT!', body: totalMin + ' phút • ~' + estKcal + ' kcal', header: 'HOÀN THÀNH', kind: 'upgrade' });
            showToast('🔥 Hoàn thành HIIT (' + totalMin + 'p, ~' + estKcal + ' kcal)!');
            resetHiit();
            renderPlanTab();
            return;
          }
          if (hiitState.restSec <= 0) {
            hiitState.phase = 'work';
            hiitState.round += 1;
            hiitState.remainSec = hiitState.workSec;
            playBeep(880, 150);
            if (Watch.vibratePhone) Watch.vibratePhone(80);
            speakVi('Phút ' + hiitState.round + ', bắt đầu!');
            Watch.pushToWatch({
              title: '⏱ EMOM Phút ' + hiitState.round + '/' + hiitState.totalRounds,
              body: hiitState.workSec + ' giây • Giữ nhịp đều!',
              header: 'EMOM',
              kind: 'workout'
            });
          } else {
            hiitState.phase = 'rest';
            hiitState.remainSec = hiitState.restSec;
            playBeep(500, 140);
            speakVi('Nghỉ!');
          }
        } else {
          hiitState.phase = 'work';
          hiitState.round += 1;
          hiitState.remainSec = hiitState.workSec;
          playBeep(880, 140);
          if (Watch.vibratePhone) Watch.vibratePhone(65);
          speakVi('Vòng ' + hiitState.round + ', bùng nổ!');
          Watch.pushToWatch({
            title: '⚡ Vòng ' + hiitState.round + '/' + hiitState.totalRounds,
            body: hiitState.workSec + 's tập hết sức!',
            header: 'TABATA / HIIT',
            kind: 'workout'
          });
        }
      }
      renderHiit();
    }, 1000);
    renderHiit();
  }

  function pauseHiit() {
    hiitState.running = false;
    clearInterval(hiitState.timerId);
    hiitState.timerId = null;
    updateScreenWakeLock();
    renderHiit();
  }

  function resetHiit() {
    pauseHiit();
    const p = parseHiitPreset();
    hiitState.phase = 'work';
    hiitState.round = 1;
    hiitState.workSec = p.work;
    hiitState.restSec = p.rest;
    hiitState.totalRounds = p.rounds;
    hiitState.remainSec = p.work;
    renderHiit();
  }

  // ==================== BODY METRICS & MACROS (v2.4.0) ====================
  const BODY_METRICS_KEY = 'goojodoq_body_metrics_v1';
  const WEIGHT_HIST_KEY = 'goojodoq_weight_history_v1';

  function loadBodyMetrics() {
    try {
      return JSON.parse(localStorage.getItem(BODY_METRICS_KEY) || '{}') || {};
    } catch (e) {
      return {};
    }
  }

  function renderBodyMetrics() {
    const m = loadBodyMetrics();
    if ($('bodyWeightInput') && !$('bodyWeightInput').matches(':focus') && m.weight) $('bodyWeightInput').value = m.weight;
    if ($('bodyHeightInput') && !$('bodyHeightInput').matches(':focus') && m.height) $('bodyHeightInput').value = m.height;
    if ($('bodyWaistInput') && !$('bodyWaistInput').matches(':focus') && m.waist) $('bodyWaistInput').value = m.waist;
    if ($('bodyAgeInput') && !$('bodyAgeInput').matches(':focus') && m.age) $('bodyAgeInput').value = m.age;
    if ($('bodyGenderSelect') && m.gender) $('bodyGenderSelect').value = m.gender;
    if ($('bodyTargetWeightInput') && !$('bodyTargetWeightInput').matches(':focus') && m.targetWeight) {
      $('bodyTargetWeightInput').value = m.targetWeight;
    }

    if (m.weight && m.height) {
      const hm = m.height / 100;
      const bmi = m.weight / (hm * hm);
      const bmiLabel = bmi < 18.5 ? 'Gầy' : bmi < 23 ? 'Chuẩn' : bmi < 25 ? 'Hơi dư' : 'Cần giảm';
      if ($('bmiBadge')) $('bmiBadge').textContent = 'BMI ' + bmi.toFixed(1) + ' (' + bmiLabel + ')';
      const age = Number(m.age) || 25;
      const isFemale = m.gender === 'female';
      const bmr = 10 * m.weight + 6.25 * m.height - 5 * age + (isFemale ? -161 : 5);
      const tdee = bmr * 1.375;
      const cutKcal = Math.max(1300, Math.round(tdee - 400));
      const proteinG = Math.round(m.weight * 1.8);
      const waterL = (m.weight * 0.035).toFixed(1);
      if ($('macroKcalVal')) $('macroKcalVal').textContent = cutKcal.toLocaleString('vi-VN');
      if ($('macroProteinVal')) $('macroProteinVal').textContent = proteinG + 'g';
      if ($('macroWaterVal')) $('macroWaterVal').textContent = waterL + 'L';
      const bf = Math.max(5, Math.min(55, (1.20 * bmi) + (0.23 * age) - (isFemale ? 5.4 : 16.2)));
      if ($('bodyFatVal')) $('bodyFatVal').textContent = bf.toFixed(1) + '%';
      if (m.waist > 0) {
        const whtr = m.waist / m.height;
        const wTxt = whtr < 0.50 ? 'Eo/Cao lý tưởng' : whtr < 0.55 ? 'Cần siết mỡ bụng' : 'Cảnh báo mỡ nội tạng';
        if ($('whtrVal')) $('whtrVal').textContent = whtr.toFixed(2);
        if ($('whtrStatusText')) $('whtrStatusText').textContent = wTxt;
      } else {
        if ($('whtrVal')) $('whtrVal').textContent = '--';
        if ($('whtrStatusText')) $('whtrStatusText').textContent = 'Nhập vòng eo để tính';
      }
      const fcEl = $('goalForecastText');
      if (fcEl) {
        const tw = Number(m.targetWeight) || 0;
        if (tw > 0) {
          const diff = m.weight - tw;
          if (Math.abs(diff) < 0.3) {
            fcEl.textContent = '🎉 Tuyệt vời! Bạn đã đạt cân nặng mục tiêu ' + tw + ' kg!';
          } else {
            const weeks = Math.max(1, Math.ceil(Math.abs(diff) / 0.5));
            const eta = new Date(Date.now() + weeks * 7 * 86400000);
            const etaStr = eta.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
            fcEl.textContent = '🎯 ' + (diff > 0 ? 'Giảm ' : 'Tăng ') + Math.abs(diff).toFixed(1) + ' kg • ~' + weeks + ' tuần (dự kiến ' + etaStr + ')';
          }
        } else {
          fcEl.textContent = 'Nhập cân nặng mục tiêu để AI dự báo ngày đạt form!';
        }
      }
    }

    const wh = loadMetricHistory(WEIGHT_HIST_KEY);
    renderSparklineSvg($('weightHistoryChart'), wh, '#a3e635', 45, 95);
    if ($('weightDeltaText')) {
      if (wh.length >= 2) {
        const diff = Number(wh[wh.length - 1].v) - Number(wh[0].v);
        $('weightDeltaText').textContent = (diff > 0 ? '+' : '') + diff.toFixed(1) + ' kg (' + wh.length + ' lần cân)';
      } else if (wh.length === 1) {
        $('weightDeltaText').textContent = wh[0].v + ' kg (lần đầu)';
      } else {
        $('weightDeltaText').textContent = 'Chưa có lịch sử';
      }
    }
  }

  // ==================== SMART PERSONALIZED CURRICULUM (v4.3.0) ====================
  function getCurriculumSeedInput() {
    const p = Store.getState().profile || {};
    const m = loadBodyMetrics();
    return {
      weightKg: Number(m.weight || p.weightKg || 70),
      heightCm: Number(m.height || p.heightCm || 170),
      targetWeightKg: Number(m.targetWeight || p.targetWeightKg || 65),
      age: Number(m.age || p.age || 25),
      gender: (m.gender || p.gender || 'male') === 'female' ? 'female' : 'male',
      pushupMax: (typeof p.pushupMax === 'number' && Number.isFinite(p.pushupMax)) ? p.pushupMax : 12,
      injuries: Array.isArray(p.injuries) ? p.injuries.slice() : [],
      goal: (p.goal && Store.GOAL_META && Store.GOAL_META[p.goal]) ? p.goal : 'recomp',
      daysPerWeek: Number(p.daysPerWeek || 5),
      durationMin: Number(p.durationMin || 25),
      equipment: p.equipment || 'none'
    };
  }

  function renderCurriculumCard() {
    if (!Store.analyzeAssessment) return;
    const a = Store.analyzeAssessment(getCurriculumSeedInput());
    if ($('heroGoalTitle')) $('heroGoalTitle').textContent = a.goalMeta.heroTitle;
    if ($('curriculumGoalBadge')) {
      $('curriculumGoalBadge').textContent = a.goalMeta.icon + ' ' + a.goalMeta.label + ' • Cấp ' + a.recommendedLevel;
    }
    const row = $('curriculumChipsRow');
    if (!row) return;
    const injChip = a.injuries.length
      ? '<span class="curr-chip warn">🛡 Bảo vệ: ' + a.injuries.map((k) => escapeHtml(Store.INJURY_META[k] ? Store.INJURY_META[k].label : k)).join(', ') + '</span>'
      : '<span class="curr-chip good">✅ Thể trạng tốt</span>';
    row.innerHTML =
      '<span class="curr-chip">⚖ ' + a.weightKg + 'kg → ' + a.targetWeightKg + 'kg • BMI ' + a.bmi + '</span>' +
      '<span class="curr-chip">💪 Chống đẩy: ' + a.pushupMax + '</span>' +
      '<span class="curr-chip">📅 ' + a.daysPerWeek + ' buổi/tuần</span>' +
      '<span class="curr-chip">🔥 ' + a.dailyKcal.toLocaleString('vi-VN') + ' kcal</span>' +
      injChip;
  }

  function readCurriculumForm() {
    const goalBtn = document.querySelector('#currGoalGroup .curr-pill.active');
    const injKeys = [];
    document.querySelectorAll('#currInjuryGroup .curr-pill.injury-active').forEach((btn) => {
      const k = btn.dataset.cinjury;
      if (k && k !== 'none') injKeys.push(k);
    });
    return {
      weightKg: Number($('currWeightInput') && $('currWeightInput').value) || 70,
      heightCm: Number($('currHeightInput') && $('currHeightInput').value) || 170,
      targetWeightKg: Number($('currTargetWeightInput') && $('currTargetWeightInput').value) || 65,
      age: Number($('currAgeInput') && $('currAgeInput').value) || 25,
      gender: ($('currGenderSelect') && $('currGenderSelect').value) === 'female' ? 'female' : 'male',
      pushupMax: $('currPushupInput') && $('currPushupInput').value !== '' ? Number($('currPushupInput').value) : 12,
      injuries: injKeys,
      goal: (goalBtn && goalBtn.dataset.cgoal) || 'recomp',
      daysPerWeek: Number($('currDaysSelect') && $('currDaysSelect').value) || 5,
      durationMin: Number($('currDurationSelect') && $('currDurationSelect').value) || 25,
      equipment: ($('currEquipmentSelect') && $('currEquipmentSelect').value) || 'none'
    };
  }

  function updateCurriculumPreview() {
    if (!Store.analyzeAssessment) return;
    const a = Store.analyzeAssessment(readCurriculumForm());
    if ($('currPushupLevelTag')) {
      $('currPushupLevelTag').textContent = 'Cấp ' + a.recommendedLevel + ' • ' + a.pushupTier;
    }
    const box = $('currLivePreview');
    if (!box) return;
    const goalLine = a.weeksEta === 0
      ? 'Đã sát cân nặng mục tiêu <strong>' + a.targetWeightKg + ' kg</strong>'
      : ((a.kgDiff > 0 ? 'Giảm ' : 'Tăng ') + Math.abs(a.kgDiff).toFixed(1) + ' kg trong khoảng <strong>~' + a.weeksEta + ' tuần</strong>');
    const safeLine = a.injuries.length
      ? ('🛡 Tự động loại bài gây đau: <strong>' + a.injuries.map((k) => escapeHtml(Store.INJURY_META[k] ? Store.INJURY_META[k].label : k)).join(', ') + '</strong>')
      : '✅ Đầy đủ bài tập tăng cơ &amp; đốt mỡ toàn thân';
    box.innerHTML =
      '<div><strong>📊 Phân tích tự động:</strong> BMI <strong>' + a.bmi + '</strong> (' + escapeHtml(a.bmiLabel) + ') • ' + goalLine + '</div>' +
      '<div><strong>🔥 Dinh dưỡng:</strong> ' + a.dailyKcal.toLocaleString('vi-VN') + ' kcal • <strong>' + a.proteinG + 'g đạm</strong> • ' + a.waterL + 'L nước/ngày</div>' +
      '<div><strong>📅 Giáo trình:</strong> Cấp ' + a.recommendedLevel + ' • ' + a.daysPerWeek + ' buổi/tuần (~' + a.durationMin + 'p) • ' + escapeHtml(Store.EQUIPMENT_META[a.equipment] || 'Tay không') + '</div>' +
      '<div>' + safeLine + '</div>';
  }

  function openCurriculumModal() {
    const seed = getCurriculumSeedInput();
    if ($('currWeightInput')) $('currWeightInput').value = seed.weightKg;
    if ($('currHeightInput')) $('currHeightInput').value = seed.heightCm;
    if ($('currTargetWeightInput')) $('currTargetWeightInput').value = seed.targetWeightKg;
    if ($('currAgeInput')) $('currAgeInput').value = seed.age;
    if ($('currGenderSelect')) $('currGenderSelect').value = seed.gender;
    if ($('currPushupInput')) $('currPushupInput').value = seed.pushupMax;
    if ($('currDaysSelect')) $('currDaysSelect').value = String(seed.daysPerWeek);
    if ($('currDurationSelect')) $('currDurationSelect').value = String(seed.durationMin);
    if ($('currEquipmentSelect')) $('currEquipmentSelect').value = seed.equipment;

    document.querySelectorAll('#currGoalGroup .curr-pill').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.cgoal === seed.goal);
    });
    const hasInj = seed.injuries.length > 0;
    document.querySelectorAll('#currInjuryGroup .curr-pill').forEach((btn) => {
      const k = btn.dataset.cinjury;
      if (k === 'none') {
        btn.classList.toggle('active', !hasInj);
        btn.classList.remove('injury-active');
      } else {
        const picked = seed.injuries.indexOf(k) >= 0;
        btn.classList.toggle('injury-active', picked);
        btn.classList.remove('active');
      }
    });
    updateCurriculumPreview();
    openModal('curriculumModal');
  }

  async function submitCurriculumBuilder() {
    if (!Store.generateSmartCurriculum) return;
    const form = readCurriculumForm();
    if (!Number.isFinite(form.weightKg) || form.weightKg < 30 || form.weightKg > 200) {
      showToast('Vui lòng nhập cân nặng hợp lệ (30–200 kg).');
      return;
    }
    if (!Number.isFinite(form.heightCm) || form.heightCm < 120 || form.heightCm > 220) {
      showToast('Vui lòng nhập chiều cao hợp lệ (120–220 cm).');
      return;
    }
    const st = Store.getState();
    const res = Store.generateSmartCurriculum(form, st.planVersion);

    // Sync body metrics & weight history seamlessly
    const prevBm = loadBodyMetrics();
    const nextBm = Object.assign({}, prevBm, {
      weight: res.analysis.weightKg,
      height: res.analysis.heightCm,
      targetWeight: res.analysis.targetWeightKg,
      age: res.analysis.age,
      gender: res.analysis.gender
    });
    try {
      localStorage.setItem(BODY_METRICS_KEY, JSON.stringify(nextBm));
    } catch (e) { /* ignore quota */ }
    pushMetricSample(WEIGHT_HIST_KEY, res.analysis.weightKg);

    if (Watch.syncUserInfoToWatch) {
      Watch.syncUserInfoToWatch(
        Math.round(res.analysis.heightCm),
        Math.round(res.analysis.weightKg),
        res.analysis.age,
        res.analysis.gender === 'female'
      );
    }

    await applyPlanUpgrade(res, 'curriculum');
    renderBodyMetrics();
    renderCurriculumCard();
    closeModal('curriculumModal');
    iosHaptic(24);
  }

  // ==================== POMODORO FOCUS TIMER (v2.4.0) ====================
  const pomoState = { running: false, phase: 'work', remainSec: 25 * 60, timerId: null };

  function getPomoDurations() {
    const mode = ($('pomoModeSelect') && $('pomoModeSelect').value) || '25/5';
    return mode === '50/10' ? { work: 50 * 60, rest: 10 * 60 } : { work: 25 * 60, rest: 5 * 60 };
  }

  function renderPomodoro() {
    if ($('pomoTimerDisplay')) $('pomoTimerDisplay').textContent = formatClock(pomoState.remainSec);
    if ($('pomoPhaseBadge')) {
      $('pomoPhaseBadge').textContent = !pomoState.running
        ? 'Sẵn sàng'
        : (pomoState.phase === 'work' ? '🔥 Đang tập trung' : '☕ Đang nghỉ');
    }
    if ($('pomoStartBtn')) {
      $('pomoStartBtn').textContent = pomoState.running ? '⏸ Tạm dừng' : '▶ Bắt đầu';
    }
  }

  function startPomodoro() {
    if (pomoState.running) return;
    pomoState.running = true;
    Watch.pushToWatch({
      title: pomoState.phase === 'work' ? '🍅 Bắt đầu tập trung' : '☕ Giờ nghỉ giải lao',
      body: Math.round(pomoState.remainSec / 60) + ' phút — Cố gắng nhé!',
      header: 'POMODORO',
      kind: 'workout'
    });
    pomoState.timerId = setInterval(() => {
      pomoState.remainSec -= 1;
      if (pomoState.remainSec <= 0) {
        const d = getPomoDurations();
        playBeep(900, 220);
        if (pomoState.phase === 'work') {
          pomoState.phase = 'rest';
          pomoState.remainSec = d.rest;
          Watch.pushToWatch({ title: '☕ Nghỉ Pomodoro!', body: 'Uống nước & thả lỏng ' + Math.round(d.rest / 60) + ' phút!', header: 'NGHỈ NGƠI', kind: 'rest' });
          showToast('☕ Hết phiên tập trung — nghỉ ' + Math.round(d.rest / 60) + ' phút!');
        } else {
          pomoState.phase = 'work';
          pomoState.remainSec = d.work;
          Watch.pushToWatch({ title: '🍅 Quay lại làm việc!', body: 'Bắt đầu phiên ' + Math.round(d.work / 60) + ' phút mới.', header: 'POMODORO', kind: 'workout' });
          showToast('🍅 Hết giờ nghỉ — bắt đầu phiên mới!');
        }
      }
      renderPomodoro();
    }, 1000);
    renderPomodoro();
  }

  function pausePomodoro() {
    pomoState.running = false;
    clearInterval(pomoState.timerId);
    pomoState.timerId = null;
    renderPomodoro();
  }

  function resetPomodoro() {
    pausePomodoro();
    pomoState.phase = 'work';
    pomoState.remainSec = getPomoDurations().work;
    renderPomodoro();
  }

  // ==================== REMOTE CAMERA VIA FB058 (v2.4.0) ====================
  let remoteCamStream = null;
  let camFacingMode = 'environment';
  let lastCamDataUrl = '';

  function openRemoteCamera() {
    if (Watch.requestCameraPermission) Watch.requestCameraPermission();
    openModal('remoteCameraModal');
    if (Watch.setWatchCameraMode) Watch.setWatchCameraMode(true);
    setTimeout(startRemoteCameraStream, 300);
  }

  async function startRemoteCameraStream() {
    stopRemoteCameraStream(false);
    const statusEl = $('camRemoteStatus');
    const video = $('remoteCamVideo');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      if (statusEl) statusEl.textContent = 'Trình duyệt/WebView chưa hỗ trợ mở camera trực tiếp.';
      return;
    }
    try {
      remoteCamStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: camFacingMode },
        audio: false
      });
      if (video) video.srcObject = remoteCamStream;
      if (statusEl) statusEl.textContent = 'Sẵn sàng! Lắc cổ tay hoặc chạm nút Chụp trên FB058 📸';
    } catch (e) {
      if (statusEl) statusEl.textContent = 'Hãy cấp quyền Camera cho app rồi bấm Đổi cam để mở lại.';
    }
  }

  function stopRemoteCameraStream(notifyWatch) {
    if (remoteCamStream) {
      remoteCamStream.getTracks().forEach((t) => { try { t.stop(); } catch (e) { /* ignore */ } });
      remoteCamStream = null;
    }
    const video = $('remoteCamVideo');
    if (video) video.srcObject = null;
    if (notifyWatch && Watch.setWatchCameraMode) Watch.setWatchCameraMode(false);
  }

  function captureRemotePhoto() {
    const video = $('remoteCamVideo');
    const canvas = $('remoteCamCanvas');
    if (!video || !canvas || !video.videoWidth) {
      showToast('Camera chưa sẵn sàng.');
      return;
    }
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    lastCamDataUrl = canvas.toDataURL('image/jpeg', 0.9);
    const img = $('camPreviewImg');
    if (img) {
      img.src = lastCamDataUrl;
      img.classList.remove('hidden');
    }
    if ($('downloadCamPhotoBtn')) $('downloadCamPhotoBtn').classList.remove('hidden');
    const flash = $('camFlashOverlay');
    if (flash) {
      flash.classList.remove('hidden');
      setTimeout(() => flash.classList.add('hidden'), 140);
    }
    playBeep(980, 90);
    showToast('📸 Đã chụp ảnh từ xa qua FB058!');
  }

  // ==================== GUIDED BREATHING WITH LIVE HR (v2.5.0) ====================
  const breathState = { running: false, timerId: null, stepIdx: 0, secLeft: 0 };

  function getBreathSteps() {
    const p = ($('breathPatternSelect') && $('breathPatternSelect').value) || '478';
    return p === 'box'
      ? [{ label: 'Hít vào', sec: 4, cls: 'inhale' }, { label: 'Giữ hơi', sec: 4, cls: 'hold' }, { label: 'Thở ra', sec: 4, cls: 'exhale' }, { label: 'Giữ hơi', sec: 4, cls: 'hold' }]
      : [{ label: 'Hít vào', sec: 4, cls: 'inhale' }, { label: 'Giữ hơi', sec: 7, cls: 'hold' }, { label: 'Thở ra', sec: 8, cls: 'exhale' }];
  }

  function updateBreathHrLabel() {
    const ws = Watch.getStatus();
    if ($('breathHrText')) {
      $('breathHrText').textContent = ws.heartRate ? ('♥ Nhịp tim FB058: ' + ws.heartRate + ' BPM') : '♥ Nhịp tim FB058: đang đo...';
    }
  }

  function openBreathingModal() {
    openModal('breathingModal');
    updateBreathHrLabel();
  }

  function startBreathingSession() {
    stopBreathingSession();
    breathState.running = true;
    updateScreenWakeLock();
    breathState.stepIdx = 0;
    const steps = getBreathSteps();
    breathState.secLeft = steps[0].sec;
    if (Watch.getStatus().bleConnected && Watch.setDynamicHr) Watch.setDynamicHr(true);

    const renderStep = () => {
      const cur = getBreathSteps()[breathState.stepIdx % getBreathSteps().length];
      if ($('breathPhaseText')) $('breathPhaseText').textContent = cur.label;
      if ($('breathSecText')) $('breathSecText').textContent = String(breathState.secLeft);
      if ($('breathCircle')) $('breathCircle').className = 'breath-circle ' + cur.cls;
      if ($('breathToggleBtn')) $('breathToggleBtn').textContent = '⏹ Dừng lại';
      updateBreathHrLabel();
    };
    renderStep();
    breathState.timerId = setInterval(() => {
      breathState.secLeft -= 1;
      if (breathState.secLeft <= 0) {
        const list = getBreathSteps();
        breathState.stepIdx = (breathState.stepIdx + 1) % list.length;
        breathState.secLeft = list[breathState.stepIdx].sec;
        playBeep(breathState.stepIdx === 0 ? 640 : 480, 90);
      }
      renderStep();
    }, 1000);
  }

  function stopBreathingSession() {
    if (breathState.running && Watch.getStatus().bleConnected && Watch.setDynamicHr) {
      Watch.setDynamicHr(false);
    }
    breathState.running = false;
    clearInterval(breathState.timerId);
    breathState.timerId = null;
    updateScreenWakeLock();
    if ($('breathCircle')) $('breathCircle').className = 'breath-circle';
    if ($('breathPhaseText')) $('breathPhaseText').textContent = 'Sẵn sàng';
    if ($('breathSecText')) $('breathSecText').textContent = '--';
    if ($('breathToggleBtn')) $('breathToggleBtn').textContent = '▶ Bắt đầu thở';
  }

  function renderWalkRouteSvg(svgEl, pts) {
    if (!svgEl) return;
    if (!Array.isArray(pts) || pts.length < 2) {
      svgEl.classList.add('hidden');
      svgEl.innerHTML = '';
      return;
    }
    svgEl.classList.remove('hidden');
    let minLat = pts[0][0], maxLat = pts[0][0], minLon = pts[0][1], maxLon = pts[0][1];
    pts.forEach((p) => {
      if (p[0] < minLat) minLat = p[0];
      if (p[0] > maxLat) maxLat = p[0];
      if (p[1] < minLon) minLon = p[1];
      if (p[1] > maxLon) maxLon = p[1];
    });
    const spanLat = Math.max(0.0001, maxLat - minLat);
    const spanLon = Math.max(0.0001, maxLon - minLon);
    const poly = pts.map((p) => {
      const x = 10 + ((p[1] - minLon) / spanLon) * 180;
      const y = 54 - ((p[0] - minLat) / spanLat) * 44;
      return x.toFixed(1) + ',' + y.toFixed(1);
    }).join(' ');
    const last = poly.split(' ').pop().split(',');
    svgEl.innerHTML =
      '<polyline fill="none" stroke="#34d399" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" points="' + poly + '" />' +
      '<circle cx="' + last[0] + '" cy="' + last[1] + '" r="3.5" fill="#a3e635" />';
  }

  // ==================== HR / SPO2 HISTORY CHARTS ====================
  const HR_HIST_KEY = 'goojodoq_hr_history_v1';
  const SPO2_HIST_KEY = 'goojodoq_spo2_history_v1';
  let lastRecordedHr = 0;
  let lastRecordedSpo2 = 0;
  let lastPastHrSig = '';

  function loadMetricHistory(key) {
    try {
      const arr = JSON.parse(localStorage.getItem(key) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      return [];
    }
  }

  function pushMetricSample(key, val) {
    const arr = loadMetricHistory(key);
    arr.push({ v: val, t: Date.now() });
    const trimmed = arr.slice(-24);
    try { localStorage.setItem(key, JSON.stringify(trimmed)); } catch (e) { /* ignore */ }
    return trimmed;
  }

  function renderSparklineSvg(svgEl, samples, colorHex, minFloor, maxCeil) {
    if (!svgEl) return;
    if (!samples.length) {
      svgEl.innerHTML = '<line x1="0" y1="22" x2="200" y2="22" stroke="rgba(148,163,184,0.28)" stroke-dasharray="4 4" stroke-width="1.5" />';
      return;
    }
    const vals = samples.map((s) => Number(s.v));
    const minV = Math.min(minFloor, ...vals);
    const maxV = Math.max(maxCeil, ...vals);
    const span = Math.max(1, maxV - minV);
    const stepX = vals.length > 1 ? (196 / (vals.length - 1)) : 0;
    const pts = vals.map((v, idx) => {
      const x = vals.length > 1 ? (2 + idx * stepX) : 100;
      const y = 40 - ((v - minV) / span) * 34;
      return x.toFixed(1) + ',' + y.toFixed(1);
    });
    const lastPt = pts[pts.length - 1].split(',');
    svgEl.innerHTML =
      (vals.length > 1
        ? '<polyline fill="none" stroke="' + colorHex + '" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" points="' + pts.join(' ') + '" />'
        : '') +
      '<circle cx="' + lastPt[0] + '" cy="' + lastPt[1] + '" r="3.4" fill="' + colorHex + '" />';
  }

  function updateMetricChartsFromStatus(ws) {
    if (Array.isArray(ws.pastHrSamples) && ws.pastHrSamples.length) {
      const sig = ws.pastHrSamples.join(',');
      if (sig !== lastPastHrSig) {
        lastPastHrSig = sig;
        const merged = ws.pastHrSamples.slice(-24).map((bpm, idx) => ({
          v: Number(bpm),
          t: Date.now() - (ws.pastHrSamples.length - idx) * 300000
        }));
        try { localStorage.setItem(HR_HIST_KEY, JSON.stringify(merged)); } catch (e) { /* ignore */ }
      }
    }
    if (ws.heartRate && ws.heartRate !== lastRecordedHr) {
      lastRecordedHr = ws.heartRate;
      pushMetricSample(HR_HIST_KEY, ws.heartRate);
    }
    if (ws.spo2 && ws.spo2 !== lastRecordedSpo2) {
      lastRecordedSpo2 = ws.spo2;
      pushMetricSample(SPO2_HIST_KEY, ws.spo2);
    }

    const hrArr = loadMetricHistory(HR_HIST_KEY);
    renderSparklineSvg($('hrHistoryChart'), hrArr, '#fb7185', 55, 130);
    if ($('hrStatsText')) {
      if (hrArr.length) {
        const hv = hrArr.map((x) => Number(x.v));
        const avg = Math.round(hv.reduce((a, b) => a + b, 0) / hv.length);
        $('hrStatsText').textContent = Math.min(...hv) + '–' + Math.max(...hv) + ' (TB ' + avg + ')';
      } else {
        $('hrStatsText').textContent = 'Chưa có số liệu';
      }
    }

    const spArr = loadMetricHistory(SPO2_HIST_KEY);
    renderSparklineSvg($('spo2HistoryChart'), spArr, '#38bdf8', 92, 100);
    if ($('spo2StatsText')) {
      if (spArr.length) {
        const sv = spArr.map((x) => Number(x.v));
        const avg = Math.round(sv.reduce((a, b) => a + b, 0) / sv.length);
        $('spo2StatsText').textContent = Math.min(...sv) + '%–' + Math.max(...sv) + '% (TB ' + avg + '%)';
      } else {
        $('spo2StatsText').textContent = 'Chưa có số liệu';
      }
    }
  }

  // ==================== WATCH TAB ====================
  function renderWatchTab() {
    const st = Store.getState();
    const ws = Watch.getStatus();

    const isBleMode = st.profile.syncMode === 'ble';
    $('modeParallelBtn').classList.toggle('active', !isBleMode);
    $('modeBleBtn').classList.toggle('active', isBleMode);

    const cardDot = $('watchCardDot');
    cardDot.className = 'dot';
    if (ws.bleConnected) {
      cardDot.classList.add('ble');
      $('watchCardStatus').textContent = 'Đã kết nối BLE: ' + ws.bleDeviceName;
    } else if (isBleMode) {
      cardDot.classList.add('warn');
      $('watchCardStatus').textContent = 'Chế độ BLE (chưa ghép nối)';
    } else {
      $('watchCardStatus').textContent = ws.notifPermission === 'granted'
        ? 'Song song Da Fit • Đã bật thông báo'
        : 'Song song Da Fit (0% ảnh hưởng app cũ)';
    }

    $('disconnectBleBtn').classList.toggle('hidden', !ws.bleConnected);
    $('watchBatteryFill').style.width = ws.battery + '%';
    $('watchBatteryText').textContent = ws.batteryKnown === false ? '--%' : (ws.battery + '%');
    $('watchHrText').textContent = ws.heartRate
      ? (ws.heartRate + ' BPM (BLE trực tiếp)')
      : (simulatedHr ? (simulatedHr + ' BPM (mô phỏng)') : 'Chưa đo (mở BLE)');

    // Native Live Sensors UI
    if ($('sensorConnTag')) {
      $('sensorConnTag').textContent = ws.bleConnected ? 'Đang kết nối' : (ws.connecting ? 'Đang ghép...' : 'Chưa nối BLE');
    }
    if ($('sensorHrVal')) {
      $('sensorHrVal').innerHTML = (ws.heartRate || '--') + ' <small>BPM</small>';
    }
    if ($('measureHrBtn')) {
      $('measureHrBtn').textContent = ws.measuringHr ? 'Đang đo...' : 'Đo tim';
    }
    if ($('sensorSpo2Val')) {
      $('sensorSpo2Val').innerHTML = (ws.spo2 || '--') + ' <small>%</small>';
    }
    if ($('measureSpo2Btn')) {
      $('measureSpo2Btn').textContent = ws.measuringSpO2 ? 'Đang đo...' : 'Đo SpO₂';
    }
    if ($('sensorBpVal')) {
      $('sensorBpVal').textContent = (ws.bpSys && ws.bpDia) ? (ws.bpSys + '/' + ws.bpDia) : '--/--';
    }
    if ($('measureBpBtn')) {
      $('measureBpBtn').textContent = ws.measuringBp ? 'Đang đo...' : 'Đo HA';
    }
    if ($('sensorStepsVal')) {
      $('sensorStepsVal').textContent = Number(ws.steps || 0).toLocaleString('vi-VN');
    }
    if ($('sensorStepsSub')) {
      const yday = ws.yesterdaySteps > 0 ? (' • Hôm qua: ' + Number(ws.yesterdaySteps).toLocaleString('vi-VN')) : '';
      $('sensorStepsSub').textContent = (ws.distanceM || 0) + 'm • ' + (ws.calories || 0) + ' kcal' + yday;
    }
    renderAchievementBadges();
    renderReadinessCard();
    if ($('toggleDynamicHrBtn')) {
      $('toggleDynamicHrBtn').textContent = ws.dynamicHrActive ? '⏹ Dừng đo liên tục' : 'Đo tim liên tục';
    }
    if ($('autoHrSelect')) {
      $('autoHrSelect').value = String(typeof ws.autoHrInterval === 'number' ? ws.autoHrInterval : 10);
    }
    if ($('forwardNotifToggle')) {
      $('forwardNotifToggle').checked = Boolean(ws.forwardNotifications);
    }
    if ($('notifAccessStatus')) {
      $('notifAccessStatus').textContent = ws.notifAccessEnabled
        ? '✓ Đã cấp quyền đọc thông báo (Zalo / SMS / Cuộc gọi)'
        : 'Chưa bật quyền — bấm nút xanh "Bật chuyển tiếp..." ở trên';
    }

    // BLE Scanned Device List
    const scanEl = $('scannedDevicesList');
    if (scanEl) {
      const devs = ws.scannedDevices || [];
      if (devs.length) {
        scanEl.classList.remove('hidden');
        scanEl.innerHTML = devs.map((d) => (
          '<button type="button" class="scanned-item" data-connect-addr="' + escapeHtml(d.address) + '">' +
            '<div><strong>' + escapeHtml(d.name || 'Thiết bị BLE') + '</strong><span>' + escapeHtml(d.address) + '</span></div>' +
            '<span class="inline-tag">' + d.rssi + ' dBm</span>' +
          '</button>'
        )).join('');
        scanEl.querySelectorAll('[data-connect-addr]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const res = await Watch.connectDevice(btn.dataset.connectAddr);
            showToast(res.message);
          });
        });
      } else {
        scanEl.classList.add('hidden');
        scanEl.innerHTML = '';
      }
    }

    // HR History & Alert controls
    if ($('notifFilterSelect')) $('notifFilterSelect').value = ws.notifFilterMode === 'all' ? 'all' : 'smart';
    if ($('dndToggle')) $('dndToggle').checked = ws.dndEnabled !== false;
    if ($('sedentaryToggle')) $('sedentaryToggle').checked = ws.sedentaryEnabled !== false;
    if ($('dailySummaryToggle')) $('dailySummaryToggle').checked = ws.dailySummaryEnabled !== false;
    updateMetricChartsFromStatus(ws);
    if ($('hrAlertMaxSelect')) {
      $('hrAlertMaxSelect').value = String(ws.hrAlertMax || 170);
    }

    // 2-Way Music UI (Watch tab + Workout mini bar)
    const trackTitle = ws.musicTitle || 'Chưa có bài hát đang phát';
    const trackArtist = ws.musicArtist || 'Mở Spotify / YouTube Music / Zing MP3 để tự đồng bộ tên bài lên FB058';
    if ($('musicTitleText')) $('musicTitleText').textContent = trackTitle;
    if ($('musicArtistText')) $('musicArtistText').textContent = trackArtist;
    if ($('musicStateBadge')) $('musicStateBadge').textContent = ws.musicTitle ? (ws.musicPlaying ? 'Đang phát' : 'Tạm dừng') : 'Sẵn sàng';
    if ($('wkMusicLabel')) {
      $('wkMusicLabel').textContent = ws.musicTitle ? ('🎵 ' + ws.musicTitle) : '🎵 Điều khiển nhạc';
    }
    if ($('musicAutoPopupToggle')) $('musicAutoPopupToggle').checked = ws.musicAutoPopup !== false;
    if ($('musicHintText')) {
      $('musicHintText').textContent = !ws.notifAccessEnabled
        ? '⚠ Cần bật quyền Đọc thông báo (mục Kết nối bên dưới) để tự đọc tên bài từ Spotify / YouTube / Zing MP3.'
        : 'Mở mục Nhạc (🎵) trên đồng hồ FB058 để xem tên bài & bấm chuyển bài 2 chiều.';
    }

    // Google Maps Turn-by-Turn UI
    if ($('mapsNavToggle')) $('mapsNavToggle').checked = ws.mapsNavEnabled !== false;
    if ($('mapsVibrateToggle')) $('mapsVibrateToggle').checked = ws.mapsVibrateEnabled !== false;
    if ($('mapsLiveInstruction')) {
      $('mapsLiveInstruction').textContent = ws.navInstruction || '🧭 Chưa có dẫn đường nào đang chạy';
    }
    if ($('mapsLiveSubtext')) {
      $('mapsLiveSubtext').textContent = ws.navSubtext
        ? (ws.navSubtext + (ws.navUpdatedAt ? ' • ' + ws.navUpdatedAt : ''))
        : 'Bật Google Maps dẫn đường — mỗi lần sắp rẽ, đồng hồ sẽ rung báo ngay.';
    }

    // Find My Phone incoming banner
    if ($('findPhoneBanner')) {
      $('findPhoneBanner').classList.toggle('hidden', !ws.findingPhone);
    }

    // Live Weather Card
    if ($('weatherTempBadge')) {
      $('weatherTempBadge').textContent = (typeof ws.weatherTemp === 'number' && ws.weatherTemp > -100)
        ? (ws.weatherTemp + '°C')
        : '--°C';
    }
    if ($('weatherSummaryText')) {
      $('weatherSummaryText').textContent = (typeof ws.weatherTemp === 'number' && ws.weatherTemp > -100)
        ? (ws.weatherCity + ' • ' + (ws.weatherCondition || 'Thời tiết'))
        : 'Chưa tải thời tiết (' + (ws.weatherCity || 'Hà Nội') + ')';
    }
    if ($('weatherSubText')) {
      if (typeof ws.weatherHigh === 'number' && ws.weatherHigh > -100 && typeof ws.weatherLow === 'number' && ws.weatherLow > -100) {
        $('weatherSubText').textContent = 'Cao ' + ws.weatherHigh + '°C / Thấp ' + ws.weatherLow + '°C' + (ws.weatherUpdatedAt ? ' • Cập nhật ' + ws.weatherUpdatedAt : '');
      } else {
        $('weatherSubText').textContent = 'Tự đồng bộ dự báo 7 ngày & giờ mặt trời mọc/lặn lên FB058.';
      }
    }
    if ($('weatherCityInput') && !$('weatherCityInput').matches(':focus')) {
      $('weatherCityInput').value = ws.weatherCity || 'Hà Nội';
    }

    // Sleep Sync & AI Recovery Card
    if ($('sleepTotalText')) {
      if (ws.sleepTotalMin > 0) {
        const sh = Math.floor(ws.sleepTotalMin / 60);
        const sm = ws.sleepTotalMin % 60;
        $('sleepTotalText').textContent = sh + ' giờ ' + sm + ' phút' + (ws.sleepUpdatedAt ? ' (' + ws.sleepUpdatedAt + ')' : '');
      } else {
        $('sleepTotalText').textContent = 'Chưa có dữ liệu giấc ngủ';
      }
    }
    if ($('sleepBreakdownText')) {
      $('sleepBreakdownText').textContent = ws.sleepTotalMin > 0
        ? ('Ngủ sâu: ' + ws.sleepDeepMin + 'p • Ngủ nhẹ: ' + ws.sleepLightMin + 'p • REM: ' + ws.sleepRemMin + 'p')
        : 'Đeo FB058 khi ngủ rồi bấm Đồng bộ để xem ngủ sâu / ngủ nhẹ / REM.';
    }
    if ($('sleepAiTipText')) {
      if (ws.sleepTotalMin <= 0) {
        $('sleepAiTipText').textContent = 'AI sẽ tự gợi ý cường độ tập hôm nay dựa trên chất lượng giấc ngủ của bạn.';
      } else if (ws.sleepTotalMin < 360) {
        $('sleepAiTipText').textContent = '💡 AI khuyên: Hôm nay ngủ hơi ít (< 6 tiếng) — nên tập nhẹ, kéo giãn và tăng thời gian nghỉ giữa hiệp.';
      } else if (ws.sleepTotalMin < 450) {
        $('sleepAiTipText').textContent = '💡 AI khuyên: Ngủ ở mức khá (6–7.5 tiếng) — phù hợp tập giáo án giảm mỡ bình thường hôm nay.';
      } else {
        $('sleepAiTipText').textContent = '💡 AI khuyên: Hồi phục tuyệt vời (≥ 7.5 tiếng)! Hôm nay đủ năng lượng để nâng độ khó đốt mỡ mạnh hơn.';
      }
    }

    // 3 Hardware Wrist Alarms
    const alarmsEl = $('watchAlarmsList');
    if (alarmsEl) {
      const alarms = Array.isArray(ws.alarms) ? ws.alarms : [];
      alarmsEl.innerHTML = alarms.map((a) => {
        const hh = String(a.hour || 0).padStart(2, '0');
        const mm = String(a.minute || 0).padStart(2, '0');
        return (
          '<div class="alarm-row" data-alarm-id="' + Number(a.id) + '" data-alarm-label="' + escapeHtml(a.label || 'Báo thức') + '">' +
            '<span class="alarm-label">' + escapeHtml(a.label || ('Báo thức ' + (Number(a.id) + 1))) + '</span>' +
            '<div class="alarm-controls">' +
              '<input type="time" class="time-input alarm-time-input" value="' + hh + ':' + mm + '" />' +
              '<label class="switch">' +
                '<input type="checkbox" class="alarm-enable-toggle"' + (a.enabled ? ' checked' : '') + ' />' +
                '<span class="slider"></span>' +
              '</label>' +
            '</div>' +
          '</div>'
        );
      }).join('');
    }
    if ($('goalStepsSelect')) {
      $('goalStepsSelect').value = String(ws.goalSteps || 8000);
    }
    if ($('waterReminderSelect')) {
      $('waterReminderSelect').value = String(ws.waterIntervalMin || 0);
    }

    // Auto-Detect Walking / Running UI
    if ($('autoWalkToggle')) {
      $('autoWalkToggle').checked = ws.autoWalkEnabled !== false;
    }
    if ($('walkStatusBox')) {
      $('walkStatusBox').classList.toggle('active', Boolean(ws.walkActive));
    }
    if ($('walkLiveTitle')) {
      if (ws.walkActive) {
        const icon = ws.walkType === 'run' ? '🏃 Đang chạy bộ' : '🚶 Đang đi bộ';
        $('walkLiveTitle').textContent = icon + ' • ' + formatClock(ws.walkDurationSec || 0);
      } else {
        $('walkLiveTitle').textContent = ws.autoWalkEnabled !== false ? 'Sẵn sàng tự nhận diện đi bộ / chạy bộ' : 'Đang tắt tự nhận diện';
      }
    }
    if ($('walkLiveStats')) {
      if (ws.walkActive) {
        const hrPart = ws.walkAvgHr ? (' • ♥ TB ' + ws.walkAvgHr + ' BPM') : '';
        const spmPart = ws.walkCadenceSpm ? (' • ' + ws.walkCadenceSpm + ' bước/p') : '';
        const gpsPart = ws.walkGpsDistanceM > 0 ? (' • GPS ' + ws.walkGpsDistanceM + 'm') : '';
        const pacePart = ws.walkPaceText ? (' • ' + ws.walkPaceText) : '';
        $('walkLiveStats').textContent = Number(ws.walkSteps || 0).toLocaleString('vi-VN') + ' bước • ' + (ws.walkDistanceM || 0) + 'm • ~' + (ws.walkCalories || 0) + ' kcal' + spmPart + gpsPart + pacePart + hrPart;
      } else {
        $('walkLiveStats').textContent = 'Đi bộ liên tục ~90s (≥45 bước/phút) app sẽ tự ghi buổi tập & tự đo tim.';
      }
    }
    if ($('gpsWalkToggle')) {
      $('gpsWalkToggle').checked = Boolean(ws.gpsWalkEnabled);
    }
    renderWalkRouteSvg($('walkRouteSvg'), ws.walkRoute || []);
    if ($('sensorStressVal')) {
      $('sensorStressVal').textContent = ws.stressLevel > 0 ? (ws.stressLevel + '/100') : '--';
    }
    if ($('sensorStressSub')) {
      if (ws.stressLevel > 65) $('sensorStressSub').textContent = 'Căng thẳng cao — nên mở Hít thở 4-7-8';
      else if (ws.stressLevel >= 40) $('sensorStressSub').textContent = 'Mức căng thẳng bình thường';
      else if (ws.stressLevel > 0) $('sensorStressSub').textContent = 'Thư giãn tốt • Hồi phục tối ưu';
      else $('sensorStressSub').textContent = 'Bấm Đọc Stress để kéo dữ liệu từ chip FB058';
    }
    if ($('antiLostToggle')) $('antiLostToggle').checked = Boolean(ws.antiLostEnabled);
    if ($('watchRssiText')) {
      if (ws.bleConnected && ws.rssiDbm < 0) {
        const quality = ws.rssiDbm >= -62 ? 'Rất mạnh' : ws.rssiDbm >= -78 ? 'Ổn định' : 'Yếu';
        $('watchRssiText').textContent = ws.rssiDbm + ' dBm (' + quality + ')';
      } else {
        $('watchRssiText').textContent = 'Chưa kết nối';
      }
    }
    if ($('batteryOptStatusText')) {
      const ignored = Watch.isBatteryOptimizationIgnored ? Watch.isBatteryOptimizationIgnored() : false;
      $('batteryOptStatusText').textContent = ignored
        ? '✓ Đã tắt tối ưu pin — BLE giữ kết nối nền 24/7'
        : '⚠ Nên đặt "Không hạn chế" để Xiaomi không tắt BLE nền';
    }
    if ($('breathingLightToggle')) $('breathingLightToggle').checked = Boolean(ws.breathingLightEnabled);
    recordTodayAndYesterdaySteps(ws);
    renderSteps7DayChart();
    if ($('powerSavingToggle')) $('powerSavingToggle').checked = Boolean(ws.powerSavingEnabled);
    if ($('dominantHandSelect')) $('dominantHandSelect').value = ws.rightHandMode ? 'right' : 'left';
    if ($('quickViewToggle')) $('quickViewToggle').checked = Boolean(ws.quickViewEnabled);
    if ($('quickViewNightOffToggle')) $('quickViewNightOffToggle').checked = Boolean(ws.quickViewNightOff);
    if ($('time24hSelect')) $('time24hSelect').value = ws.time24h ? '24' : '12';
    if ($('watchFaceSlotsRow')) {
      const activeSlot = Number(ws.watchFaceSlot) || 1;
      $('watchFaceSlotsRow').querySelectorAll('[data-face-slot]').forEach((btn) => {
        btn.classList.toggle('active', Number(btn.dataset.faceSlot) === activeSlot);
      });
    }
    updateBreathHrLabel();
    if ($('startStopWalkBtn')) {
      $('startStopWalkBtn').textContent = ws.walkActive ? '⏹ Kết thúc & Tổng kết lên FB058' : '▶ Ghi đi bộ ngay';
      $('startStopWalkBtn').classList.toggle('btn-danger', Boolean(ws.walkActive));
      $('startStopWalkBtn').classList.toggle('btn-primary', !ws.walkActive);
    }
    const walkHistEl = $('walkHistoryList');
    if (walkHistEl) {
      const list = Array.isArray(ws.walkHistory) ? ws.walkHistory.slice(0, 5) : [];
      walkHistEl.innerHTML = list.map((w) => {
        const label = w.type === 'run' ? '🏃 Chạy bộ' : '🚶 Đi bộ';
        const hrTxt = w.avgHr ? (' • ♥' + w.avgHr) : '';
        return (
          '<div class="walk-hist-item">' +
            '<span><strong>' + label + ' ' + (w.durationMin || 1) + 'p</strong> • ' + escapeHtml(w.time || '') + '</span>' +
            '<span>' + Number(w.steps || 0).toLocaleString('vi-VN') + 'b • ' + (w.calories || 0) + 'kcal' + hrTxt + '</span>' +
          '</div>'
        );
      }).join('');
    }
    if ($('watchSportsList')) {
      const sports = Array.isArray(ws.watchSports) ? ws.watchSports.slice(0, 6) : [];
      $('watchSportsList').innerHTML = sports.length
        ? sports.map((sp) => {
          const min = Math.max(1, Math.round((Number(sp.durationSec) || 0) / 60));
          const hrPart = sp.avgHr ? (' • ♥' + sp.avgHr) : '';
          return (
            '<div class="walk-hist-item">' +
              '<span><strong>🏃 ' + escapeHtml(sp.typeName || 'Thể thao') + ' ' + min + 'p</strong></span>' +
              '<span>' + (sp.steps || 0) + 'b • ' + (sp.calories || 0) + 'kcal' + hrPart + '</span>' +
            '</div>'
          );
        }).join('')
        : '<div class="setting-sub">Chưa kéo buổi thể thao nào từ chip FB058.</div>';
    }

    // Live Fat-Burn Zone Bar on Workout tab
    const zoneBar = $('fatBurnZoneBar');
    const zoneTxt = $('fatBurnZoneText');
    if (zoneBar && zoneTxt) {
      zoneBar.className = 'zone-bar';
      const bpm = ws.heartRate || simulatedHr;
      if (!bpm) {
        zoneTxt.textContent = ws.bleConnected
          ? 'Đang chờ cảm biến nhịp tim FB058...'
          : 'Kết nối FB058 để tự đo nhịp tim & AI điều chỉnh giờ nghỉ!';
      } else if (bpm > 165) {
        zoneBar.classList.add('high');
        zoneTxt.textContent = '♥ ' + bpm + ' BPM • QUÁ CAO — AI sẽ tự thêm +15s nghỉ!';
      } else if (bpm >= 115) {
        zoneBar.classList.add('fatburn');
        zoneTxt.textContent = '♥ ' + bpm + ' BPM • VÙNG ĐỐT MỠ LÝ TƯỞNG! Giữ nhịp này nhé';
      } else {
        zoneTxt.textContent = '♥ ' + bpm + ' BPM • Nhịp nhẹ — tăng tốc chút để vào vùng đốt mỡ';
      }
    }

    $('autoPushToggle').checked = Boolean(st.profile.autoPushWatch);
    $('reminderTimeInput').value = st.profile.reminderTime || '18:00';
    $('reminderEnabledToggle').checked = Boolean(st.profile.reminderEnabled);
    $('geminiKeyInput').value = st.profile.geminiApiKey || '';
    if ($('appThemeSelect')) $('appThemeSelect').value = loadAppTheme();
    if ($('sosPhoneInput')) $('sosPhoneInput').value = loadSosPhone();

    // Logs
    const logs = st.syncLogs || [];
    $('syncLogCount').textContent = logs.length + ' sự kiện';
    $('syncLogsList').innerHTML = logs.length
      ? logs.slice(0, 25).map((l) => (
        '<div class="log-line ' + escapeHtml(l.level || 'info') + '">[' +
        new Date(l.timestamp).toLocaleTimeString('vi-VN') + '] ' + escapeHtml(l.message) + '</div>'
      )).join('')
      : '<div class="log-line info">Chưa có sự kiện đồng bộ nào.</div>';

    renderWatchMirrors();
  }

  // ==================== ENV NOTICE & REMINDER LOOP ====================
  function checkEnvironmentNotice() {
    if (Watch.getStatus().nativeMode) {
      $('envNoticeBanner').classList.add('hidden');
      return;
    }
    const isFile = location.protocol === 'file:';
    const banner = $('envNoticeBanner');
    const txt = $('envNoticeText');
    if (isFile) {
      txt.textContent = 'Đang mở trực tiếp từ file:// — Giao diện, AI & đồng hồ ảo chạy tốt. Để bật Bluetooth BLE và thông báo đẩy sang Da Fit trên điện thoại, hãy chạy file start-server.ps1 hoặc mở qua HTTPS.';
      banner.classList.remove('hidden');
    } else if (!Watch.supportsWebBluetooth()) {
      txt.textContent = 'Trình duyệt này không hỗ trợ Web Bluetooth, nhưng chế độ Song song Da Fit (Thông báo) vẫn hoạt động tốt.';
      banner.classList.remove('hidden');
    }
  }

  function startReminderLoop() {
    setInterval(() => {
      const st = Store.getState();
      if (!st.profile.reminderEnabled || !st.profile.reminderTime) return;
      const now = new Date();
      const hhmm = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
      const dayKey = now.toISOString().slice(0, 10) + '_' + hhmm;
      if (hhmm === st.profile.reminderTime && lastReminderKey !== dayKey) {
        lastReminderKey = dayKey;
        const day = st.weekPlan[Store.getTodayDayIndex()];
        Watch.pushToWatch({
          title: 'Đến giờ tập ' + day.shortLabel + '!',
          body: day.title + ' (' + day.exercises.length + ' bài) — Sẵn sàng đốt mỡ!',
          header: 'NHẮC LỊCH TẬP',
          screenTitle: 'Đến giờ tập rồi!',
          line1: day.title,
          line2: 'Mở app để bắt đầu',
          kind: 'alert'
        });
      }
    }, 25000);
  }

  // ==================== OTA AUTO-UPDATE & WATCH PUSH ====================
  const APP_VER_KEY = 'goojodoq_ai_fit_app_ver';
  const PENDING_OTA_KEY = 'goojodoq_ai_fit_pending_ota';

  async function consumePendingOtaNotice() {
    try {
      const raw = localStorage.getItem(PENDING_OTA_KEY);
      if (!raw) return;
      localStorage.removeItem(PENDING_OTA_KEY);
      const info = JSON.parse(raw);
      const ver = info.appVersion || '';
      if ($('appVersionLabel') && ver) $('appVersionLabel').textContent = 'v' + ver;
      if ($('otaStatusText')) {
        $('otaStatusText').textContent = 'Đã tự cập nhật bản v' + ver + (info.title ? ' — ' + info.title : '') + '!';
      }
      showToast('🚀 Đã tự cập nhật bản v' + ver + '!', 4000);
      await Watch.pushToWatch({
        title: 'App mới v' + ver,
        body: (info.title ? info.title + ': ' : '') + (info.notes || 'Đã cập nhật tính năng mới'),
        header: 'APP ĐÃ CẬP NHẬT v' + ver,
        screenTitle: info.title || ('Phiên bản v' + ver),
        line1: (info.notes || 'Tính năng mới sẵn sàng').slice(0, 32),
        line2: 'Tự đồng bộ từ máy tính',
        kind: 'upgrade'
      });
      renderWatchMirrors();
    } catch (e) {
      // Ignore storage/parse errors
    }
  }

  async function checkAppUpdate(manual) {
    if (Watch.getStatus().nativeMode) {
      const curVer = Watch.getAppVersionName ? Watch.getAppVersionName() : '2.2.0';
      if ($('appVersionLabel')) $('appVersionLabel').textContent = 'v' + curVer;
      if ($('otaStatusText')) {
        $('otaStatusText').textContent = 'Giao diện tự cập nhật trực tuyến • Bản APK: v' + curVer;
      }
      if (Watch.checkApkUpdate) Watch.checkApkUpdate();
      if (manual) showToast('Đang kiểm tra bản cập nhật APK & giao diện mới...');
      return;
    }
    if (location.protocol === 'file:') {
      if ($('otaStatusText')) {
        $('otaStatusText').textContent = 'Đang mở qua file:// — đưa lên HTTPS (hoặc deploy.ps1) để bật tự động cập nhật OTA.';
      }
      if (manual) showToast('Cần mở app qua HTTPS hoặc localhost để kiểm tra cập nhật tự động.');
      return;
    }

    try {
      const res = await fetch('./version.json?t=' + Date.now(), { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const remote = await res.json();
      if (!remote || !remote.appVersion) return;

      if ($('appVersionLabel')) $('appVersionLabel').textContent = 'v' + remote.appVersion;

      const prev = localStorage.getItem(APP_VER_KEY);
      if (!prev) {
        localStorage.setItem(APP_VER_KEY, remote.appVersion);
        if ($('otaStatusText')) {
          $('otaStatusText').textContent = 'Đang dùng bản mới nhất v' + remote.appVersion + (remote.title ? ' • ' + remote.title : '');
        }
        if (manual) showToast('Bạn đang dùng bản mới nhất (v' + remote.appVersion + ')!');
        return;
      }

      if (remote.appVersion !== prev) {
        localStorage.setItem(APP_VER_KEY, remote.appVersion);
        localStorage.setItem(PENDING_OTA_KEY, JSON.stringify(remote));
        if ($('otaStatusText')) {
          $('otaStatusText').textContent = 'Phát hiện bản mới v' + remote.appVersion + ' — đang tải lại...';
        }
        showToast('Phát hiện bản mới v' + remote.appVersion + ' — đang tự cập nhật...', 3000);

        if ('caches' in window) {
          try {
            const keys = await caches.keys();
            await Promise.all(keys.map((k) => caches.delete(k)));
          } catch (e) { /* ignore */ }
        }
        if ('serviceWorker' in navigator) {
          try {
            const reg = await navigator.serviceWorker.getRegistration();
            if (reg) {
              await reg.update();
              if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
            }
          } catch (e) { /* ignore */ }
        }

        setTimeout(() => { location.reload(); }, 600);
      } else {
        if ($('otaStatusText')) {
          $('otaStatusText').textContent = 'Đang dùng bản mới nhất v' + remote.appVersion + ' • Kiểm tra lúc ' + new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
        }
        if (manual) showToast('Bạn đang dùng bản mới nhất (v' + remote.appVersion + ')!');
      }
    } catch (e) {
      if (manual) showToast('Không kiểm tra được cập nhật: ' + e.message);
    }
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator && Watch.isSecureContextForWebAPIs()) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  // ==================== EVENT BINDING ====================
  function bindEvents() {
    // Nav tabs
    document.querySelectorAll('.nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    $('headerStatusBtn').addEventListener('click', () => switchTab('tab-watch'));
    $('openWatchPreviewBtn').addEventListener('click', () => {
      renderWatchMirrors();
      openModal('watchPreviewModal');
    });
    $('envNoticeCloseBtn').addEventListener('click', () => $('envNoticeBanner').classList.add('hidden'));

    // Modal close buttons
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
    });
    document.querySelectorAll('.modal-backdrop').forEach((bd) => {
      bd.addEventListener('click', (e) => {
        if (e.target === bd) {
          closeModal(bd.id);
        }
      });
    });

    // Profile controls on Plan tab
    $('equipmentSelect').addEventListener('change', async (e) => {
      const up = AI.upgradePlanLocal(Store.getState(), { reason: 'goal_change', equipment: e.target.value });
      await applyPlanUpgrade(up, 'equipment');
    });
    $('durationSelect').addEventListener('change', async (e) => {
      const up = AI.upgradePlanLocal(Store.getState(), { reason: 'goal_change', durationMin: parseInt(e.target.value, 10) });
      await applyPlanUpgrade(up, 'duration');
    });
    $('kneeSafeToggle').addEventListener('click', async () => {
      const cur = Store.getState();
      const next = !cur.profile.kneeSafe;
      const up = AI.upgradePlanLocal(cur, { reason: 'goal_change', kneeSafe: next });
      await applyPlanUpgrade(up, 'knee');
    });

    // Primary Plan CTAs
    $('aiUpgradeBtn').addEventListener('click', async () => {
      const btn = $('aiUpgradeBtn');
      btn.disabled = true;
      try {
        const up = AI.upgradePlanLocal(Store.getState(), { reason: 'manual' });
        await applyPlanUpgrade(up, 'manual');
      } finally {
        btn.disabled = false;
      }
    });

    $('startTodayBtn').addEventListener('click', () => {
      const st = Store.getState();
      player.dayIndex = st.selectedDayIndex;
      player.exIndex = 0;
      player.setIndex = 1;
      player.phase = 'idle';
      player.elapsedSec = 0;
      switchTab('tab-workout');
      startWorkPhase();
    });

    $('pushDayToWatchBtn').addEventListener('click', () => pushDaySummaryToWatch(Store.getState().selectedDayIndex));
    $('openWatchFaceBtn').addEventListener('click', openWatchFaceModal);
    $('watchTabFaceBtn').addEventListener('click', openWatchFaceModal);
    $('wfContentSelect').addEventListener('change', renderWatchFaceCanvas);
    $('wfClockPosSelect').addEventListener('change', renderWatchFaceCanvas);
    $('wfThemeSelect').addEventListener('change', renderWatchFaceCanvas);
    $('downloadWatchFaceBtn').addEventListener('click', downloadWatchFacePng);
    $('shareWatchFaceBtn').addEventListener('click', shareWatchFacePng);
    $('openAddExerciseBtn').addEventListener('click', () => {
      renderLibraryPicker();
      openModal('addExerciseModal');
    });

    // Edit modal
    $('saveExBtn').addEventListener('click', saveEditedExercise);
    $('deleteExBtn').addEventListener('click', deleteEditedExercise);

    // History toggle
    $('toggleHistoryBtn').addEventListener('click', () => {
      historyExpanded = !historyExpanded;
      $('upgradeHistoryList').classList.toggle('hidden', !historyExpanded);
      $('historyChevron').style.transform = historyExpanded ? 'rotate(180deg)' : 'rotate(0deg)';
      $('toggleHistoryBtn').setAttribute('aria-expanded', String(historyExpanded));
    });

    // Workout tab controls
    $('toggleSoundBtn').addEventListener('click', () => {
      const cur = Store.getState();
      Store.updateProfile({ soundEnabled: !cur.profile.soundEnabled });
      renderWorkoutTab();
    });
    $('toggleVoiceBtn').addEventListener('click', () => {
      const cur = Store.getState();
      Store.updateProfile({ voiceEnabled: !cur.profile.voiceEnabled });
      renderWorkoutTab();
    });
    if ($('toggleTempoBtn')) {
      $('toggleTempoBtn').addEventListener('click', () => {
        tempoEnabled = !tempoEnabled;
        if (tempoEnabled) {
          const cur = Store.getState();
          if (!cur.profile.soundEnabled) {
            Store.updateProfile({ soundEnabled: true });
          }
          if (player.phase !== 'rest') startTempoPacer();
          showToast('🥁 Bật Tempo 2-1: Hạ chậm 2s (tít-tít) – Đẩy mạnh 1s (TÍT)!');
        } else {
          stopTempoPacer();
          showToast('🥁 Đã tắt nhịp đếm Tempo 2-1');
        }
        renderWorkoutTab();
      });
    }
    $('repushCurrentBtn').addEventListener('click', async () => {
      await pushCurrentStepToWatch();
      showToast('Đã đẩy lại bài tập hiện tại lên FB058!');
    });
    $('simHrBtn').addEventListener('click', () => {
      const ws = Watch.getStatus();
      if (ws.heartRate) {
        showToast('Đang đọc nhịp tim thật từ BLE: ' + ws.heartRate + ' BPM');
      } else {
        simulatedHr = 118 + Math.floor(Math.random() * 28);
        renderWatchMirrors();
        showToast('Nhịp tim ước lượng lúc tập: ' + simulatedHr + ' BPM (kết nối BLE để đọc trực tiếp)');
      }
    });

    $('primaryActionBtn').addEventListener('click', () => {
      if (prepCountdownRunning) return;
      if (player.phase === 'idle') {
        if (prepCountdownEnabled) runPrepCountdownThenStart();
        else startWorkPhase();
      } else if (player.phase === 'rest') {
        clearInterval(player.timerId);
        moveToNextWorkStep();
      } else {
        advanceAfterSet();
      }
    });

    $('pauseResumeBtn').addEventListener('click', () => {
      player.paused = !player.paused;
      updateScreenWakeLock();
      renderWorkoutTab();
    });
    if ($('restMinusBtn')) {
      $('restMinusBtn').addEventListener('click', () => {
        if (player.phase !== 'rest') return;
        player.remainingSec -= 15;
        if (player.remainingSec <= 0) {
          clearInterval(player.timerId);
          moveToNextWorkStep();
        } else {
          renderWorkoutTab();
          showToast('⏩ Đã giảm 15s nghỉ!');
        }
      });
    }
    if ($('restPlusBtn')) {
      $('restPlusBtn').addEventListener('click', () => {
        if (player.phase !== 'rest') return;
        player.remainingSec += 15;
        player.totalPhaseSec = Math.max(player.totalPhaseSec, player.remainingSec);
        renderWorkoutTab();
        showToast('⏳ Đã thêm +15s nghỉ!');
      });
    }

    $('prevStepBtn').addEventListener('click', () => {
      clearInterval(player.timerId);
      if (player.setIndex > 1) {
        player.setIndex -= 1;
      } else if (player.exIndex > 0) {
        player.exIndex -= 1;
        player.setIndex = 1;
      }
      startWorkPhase();
    });

    $('nextStepBtn').addEventListener('click', () => {
      clearInterval(player.timerId);
      const day = getActiveDay();
      if (player.exIndex < day.exercises.length - 1) {
        player.exIndex += 1;
        player.setIndex = 1;
        startWorkPhase();
      } else {
        openWorkoutCompleteModal();
      }
    });

    $('finishWorkoutBtn').addEventListener('click', openWorkoutCompleteModal);

    // RPE modal
    document.querySelectorAll('[data-rpe]').forEach((btn) => {
      btn.addEventListener('click', () => submitWorkoutRpe(btn.dataset.rpe));
    });

    // AI chat
    document.querySelectorAll('[data-prompt]').forEach((chip) => {
      chip.addEventListener('click', () => sendChatPrompt(chip.dataset.prompt));
    });
    $('chatForm').addEventListener('submit', (e) => {
      e.preventDefault();
      sendChatPrompt($('chatInput').value);
    });
    if ($('openGeminiSetupBtn')) {
      $('openGeminiSetupBtn').addEventListener('click', openGeminiSetupModal);
    }
    if ($('openAiStudioBtn')) {
      $('openAiStudioBtn').addEventListener('click', () => {
        if (Watch.openExternalUrl) Watch.openExternalUrl('https://aistudio.google.com/apikey');
        else window.open('https://aistudio.google.com/apikey', '_blank', 'noopener');
      });
    }
    if ($('testGeminiKeyBtn')) {
      $('testGeminiKeyBtn').addEventListener('click', async () => {
        const key = $('aiModalKeyInput') ? $('aiModalKeyInput').value.trim() : '';
        const model = $('aiModalModelSelect') ? $('aiModalModelSelect').value : 'gemini-2.5-flash';
        const stEl = $('geminiTestStatus');
        if (stEl) {
          stEl.className = 'gemini-status-line';
          stEl.textContent = 'Đang kiểm tra kết nối...';
        }
        const res = await AI.testGeminiConnection(key, model);
        if (stEl) {
          if (res.ok) {
            stEl.className = 'gemini-status-line ok';
            stEl.textContent = '✓ OK! ' + res.model + ' (' + res.latencyMs + 'ms)';
            iosHaptic(16);
          } else {
            stEl.className = 'gemini-status-line err';
            stEl.textContent = '✕ ' + res.error;
          }
        }
      });
    }
    if ($('saveGeminiModalBtn')) {
      $('saveGeminiModalBtn').addEventListener('click', () => {
        const key = $('aiModalKeyInput') ? $('aiModalKeyInput').value.trim() : '';
        const model = $('aiModalModelSelect') ? $('aiModalModelSelect').value : 'gemini-2.5-flash';
        const persona = $('aiModalPersonaSelect') ? $('aiModalPersonaSelect').value : 'balanced';
        Store.updateProfile({ geminiApiKey: key, geminiModel: model, aiPersona: persona });
        if ($('geminiKeyInput')) $('geminiKeyInput').value = key;
        renderChat();
        closeModal('geminiSetupModal');
        iosHaptic(20);
        showToast(key ? ('✨ Đã kích hoạt ' + ((AI.GEMINI_MODELS && AI.GEMINI_MODELS[model]) || model) + '!') : 'Đã lưu (đang dùng AI nội bộ).');
      });
    }
    if ($('askGeminiProAppBtn')) {
      $('askGeminiProAppBtn').addEventListener('click', () => {
        launchGeminiProApp($('chatInput') ? $('chatInput').value : '');
      });
    }
    if ($('launchGeminiProFromModalBtn')) {
      $('launchGeminiProFromModalBtn').addEventListener('click', () => {
        closeModal('geminiSetupModal');
        launchGeminiProApp('');
      });
    }
    if ($('chatPhotoBtn')) {
      $('chatPhotoBtn').addEventListener('click', () => {
        if ($('chatPhotoInput')) $('chatPhotoInput').click();
      });
    }
    if ($('quickScanMealBtn')) {
      $('quickScanMealBtn').addEventListener('click', () => {
        if ($('chatInput') && !$('chatInput').value.trim()) {
          $('chatInput').value = 'Phân tích ảnh món ăn này, ước tính Calo và Đạm giúp tôi!';
        }
        if ($('chatPhotoInput')) $('chatPhotoInput').click();
      });
    }
    if ($('clearChatPhotoBtn')) {
      $('clearChatPhotoBtn').addEventListener('click', clearPendingChatImage);
    }
    if ($('chatPhotoInput')) {
      $('chatPhotoInput').addEventListener('change', async (e) => {
        const file = e.target && e.target.files && e.target.files[0];
        if (!file) return;
        try {
          const scaled = await resizeImageFileForGemini(file);
          pendingChatImage = scaled;
          if ($('chatPhotoThumb')) $('chatPhotoThumb').src = scaled.thumbDataUrl;
          if ($('chatPhotoLabel')) $('chatPhotoLabel').textContent = (file.name || 'Ảnh đính kèm') + ' • Sẵn sàng gửi';
          if ($('chatPhotoPreviewBar')) $('chatPhotoPreviewBar').classList.remove('hidden');
          iosHaptic(12);
        } catch (err) {
          showToast('Không thể đọc ảnh: ' + (err && err.message ? err.message : 'lỗi'));
        }
      });
    }

    // Watch tab
    $('modeParallelBtn').addEventListener('click', () => {
      Store.updateProfile({ syncMode: 'parallel' });
      renderHeader();
      renderWatchTab();
      showToast('Đã chọn Song song Da Fit — 0% ảnh hưởng app gốc!');
    });
    $('modeBleBtn').addEventListener('click', () => {
      Store.updateProfile({ syncMode: 'ble' });
      renderHeader();
      renderWatchTab();
      showToast('Đã chọn Bluetooth BLE trực tiếp (bấm Kết nối BLE bên dưới).');
    });
    $('enableNotifBtn').addEventListener('click', async () => {
      const res = await Watch.requestNotificationPermission();
      renderHeader();
      renderWatchTab();
      showToast(res.message, 3800);
    });
    $('testPushBtn').addEventListener('click', () => pushDaySummaryToWatch(Store.getState().selectedDayIndex));
    $('modalPushTestBtn').addEventListener('click', () => pushDaySummaryToWatch(Store.getState().selectedDayIndex));
    $('connectBleBtn').addEventListener('click', async () => {
      const res = await Watch.connectBLE(false);
      renderHeader();
      renderWatchTab();
      showToast(res.message, 3800);
    });
    $('connectBleAllBtn').addEventListener('click', async () => {
      const res = await Watch.connectBLE(true);
      renderHeader();
      renderWatchTab();
      showToast(res.message, 3800);
    });
    $('disconnectBleBtn').addEventListener('click', () => {
      Watch.disconnectBLE();
      renderHeader();
      renderWatchTab();
      showToast('Đã ngắt kết nối BLE.');
    });
    $('findWatchBtn').addEventListener('click', async () => {
      const res = await Watch.findWatch();
      renderWatchMirrors();
      showToast(res.message || res.label);
    });
    $('syncTimeBtn').addEventListener('click', async () => {
      const res = await Watch.syncTime();
      renderWatchMirrors();
      showToast(res.message);
    });

    $('autoPushToggle').addEventListener('change', (e) => {
      Store.updateProfile({ autoPushWatch: e.target.checked });
      renderPlanTab();
      showToast(e.target.checked ? 'Đã bật tự đẩy lên đồng hồ khi AI nâng cấp!' : 'Đã tắt tự đẩy đồng hồ.');
    });
    $('reminderTimeInput').addEventListener('change', (e) => {
      Store.updateProfile({ reminderTime: e.target.value });
      showToast('Đã lưu giờ nhắc tập: ' + e.target.value);
    });
    $('reminderEnabledToggle').addEventListener('change', (e) => {
      Store.updateProfile({ reminderEnabled: e.target.checked });
      showToast(e.target.checked ? 'Đã bật nhắc lịch tập hàng ngày!' : 'Đã tắt nhắc lịch tập.');
    });
    $('saveGeminiKeyBtn').addEventListener('click', () => {
      Store.updateProfile({ geminiApiKey: $('geminiKeyInput').value.trim() });
      renderChat();
      showToast($('geminiKeyInput').value.trim() ? 'Đã lưu Gemini API Key!' : 'Đã xóa key, quay về AI nội bộ.');
    });
    $('resetAllBtn').addEventListener('click', () => {
      Store.resetPlan();
      renderHeader();
      renderPlanTab();
      renderChat();
      renderWatchTab();
      showToast('Đã khôi phục giáo án mặc định AI v1!');
    });

    $('checkUpdateBtn').addEventListener('click', () => checkAppUpdate(true));
    $('reloadLiveUiBtn').addEventListener('click', () => {
      showToast('⚡ Đang tải giao diện mới nhất từ GitHub Pages...');
      if (Watch.reloadLiveUi) Watch.reloadLiveUi();
      else location.reload();
    });

    // In-App 1-Tap APK Self-Updater events
    let pendingApkDownloadUrl = '';
    $('installApkBannerBtn').addEventListener('click', () => {
      if (!pendingApkDownloadUrl) return;
      $('apkProgressWrap').classList.remove('hidden');
      $('installApkBannerBtn').disabled = true;
      $('installApkBannerBtn').textContent = 'Đang tải...';
      Watch.installApkUpdate(pendingApkDownloadUrl);
    });
    if (Watch.onApkUpdate) {
      Watch.onApkUpdate((info) => {
        if (!info) return;
        if (info.currentVersion && $('appVersionLabel')) {
          $('appVersionLabel').textContent = 'v' + info.currentVersion;
        }
        if (info.hasUpdate && info.downloadUrl) {
          pendingApkDownloadUrl = info.downloadUrl;
          $('apkUpdateTitle').textContent = '🚀 Có bản APK mới v' + info.latestVersion + '!';
          $('apkUpdateSub').textContent = 'Cập nhật 1 chạm ngay trong app (giữ nguyên dữ liệu).';
          $('installApkBannerBtn').disabled = false;
          $('installApkBannerBtn').textContent = 'Cập nhật';
          $('apkUpdateBanner').classList.remove('hidden');
          if ($('otaStatusText')) {
            $('otaStatusText').textContent = 'Phát hiện bản APK mới v' + info.latestVersion + ' — bấm Cập nhật ở đầu trang!';
          }
          showToast('🚀 Có bản mới v' + info.latestVersion + '! Bấm Cập nhật ở đầu trang.', 4000);
        } else if ($('otaStatusText') && !info.error) {
          $('otaStatusText').textContent = 'Đang dùng bản mới nhất v' + (info.currentVersion || '2.2.0') + ' (Tự cập nhật Bật)';
        }
      });
    }
    if (Watch.onApkProgress) {
      Watch.onApkProgress((pct) => {
        $('apkProgressWrap').classList.remove('hidden');
        $('apkDownloadProgress').style.width = pct + '%';
        $('installApkBannerBtn').textContent = pct + '%';
      });
    }
    if (Watch.onApkStatus) {
      Watch.onApkStatus((msg) => {
        if (msg) {
          $('apkUpdateSub').textContent = msg;
          showToast(msg, 3500);
        }
        if (msg && msg.indexOf('Lỗi') === 0) {
          $('installApkBannerBtn').disabled = false;
          $('installApkBannerBtn').textContent = 'Thử lại';
        }
      });
    }

    // Native Live Sensor controls
    $('measureHrBtn').addEventListener('click', () => {
      const ws = Watch.getStatus();
      if (ws.measuringHr) {
        Watch.stopHeartRate();
        showToast('Đã dừng đo nhịp tim.');
      } else {
        const res = Watch.startHeartRate();
        showToast(res.message, 3500);
      }
    });
    $('measureSpo2Btn').addEventListener('click', () => {
      const ws = Watch.getStatus();
      if (ws.measuringSpO2) {
        Watch.stopSpO2();
        showToast('Đã dừng đo SpO₂.');
      } else {
        const res = Watch.startSpO2();
        showToast(res.message, 3500);
      }
    });
    $('measureBpBtn').addEventListener('click', () => {
      const res = Watch.startBloodPressure();
      showToast(res.message, 3500);
    });
    $('readStepsBtn').addEventListener('click', () => {
      Watch.readSteps();
      showToast('Đang đọc số bước chân & % pin từ FB058...');
    });
    $('toggleDynamicHrBtn').addEventListener('click', () => {
      const next = !Watch.getStatus().dynamicHrActive;
      Watch.setDynamicHr(next);
      showToast(next ? 'Đã bật đo nhịp tim liên tục khi tập!' : 'Đã tắt đo nhịp tim liên tục.');
    });
    $('autoHrSelect').addEventListener('change', (e) => {
      const min = parseInt(e.target.value, 10) || 0;
      Watch.setAutoHrInterval(min);
      showToast(min === 0 ? 'Đã tắt tự động đo nhịp tim.' : ('Đã cài đồng hồ tự đo nhịp tim mỗi ' + min + ' phút!'));
    });
    $('forwardNotifToggle').addEventListener('change', (e) => {
      Watch.setForwardNotifications(e.target.checked);
      showToast(e.target.checked ? 'Đã bật chuyển tiếp Zalo / SMS / Cuộc gọi!' : 'Đã tạm tắt chuyển tiếp thông báo.');
    });

    // HR History & Alert controls
    $('queryPastHrBtn').addEventListener('click', () => {
      const res = Watch.queryPastHeartRate();
      showToast(res.message);
    });
    $('hrAlertMaxSelect').addEventListener('change', (e) => {
      const bpm = parseInt(e.target.value, 10) || 170;
      Watch.setHrAlertMax(bpm);
      showToast('Đã đặt cảnh báo khi nhịp tim > ' + bpm + ' BPM!');
    });

    // 2-Way Music Controls (Watch tab + Workout mini bar)
    const runMedia = (op, label) => {
      const res = Watch.mediaControl(op);
      if (res && res.ok === false) showToast(res.message);
      else if (label) showToast('🎵 ' + label, 1600);
    };
    $('musicPrevBtn').addEventListener('click', () => runMedia('prev', 'Bài trước'));
    $('musicPlayPauseBtn').addEventListener('click', () => runMedia('play_pause', 'Phát / Tạm dừng'));
    $('musicNextBtn').addEventListener('click', () => runMedia('next', 'Bài tiếp theo'));
    $('musicVolDownBtn').addEventListener('click', () => runMedia('vol_down', 'Giảm âm lượng'));
    $('musicVolUpBtn').addEventListener('click', () => runMedia('vol_up', 'Tăng âm lượng'));
    $('wkPrevTrackBtn').addEventListener('click', () => runMedia('prev', 'Bài trước'));
    $('wkPlayPauseBtn').addEventListener('click', () => runMedia('play_pause', 'Phát / Tạm dừng'));
    $('wkNextTrackBtn').addEventListener('click', () => runMedia('next', 'Bài tiếp theo'));
    $('musicAutoPopupToggle').addEventListener('change', (e) => {
      Watch.setMusicAutoPopup(e.target.checked);
      showToast(e.target.checked ? 'Đã bật tự hiện tên bài trên màn FB058 khi phát nhạc!' : 'Đã tắt tự hiện pop-up bài hát.');
    });
    $('pushMusicBtn').addEventListener('click', () => {
      const ws = Watch.getStatus();
      const res = Watch.refreshActiveMusic ? Watch.refreshActiveMusic() : { detected: false };
      if (res && res.detected) {
        showToast('📡 Đã đọc & đẩy bài đang phát lên màn Nhạc FB058!', 3000);
      } else if (!ws.notifAccessEnabled) {
        showToast('⚠ Hãy bật quyền Đọc thông báo trước!', 3500);
      } else {
        const t = ws.musicTitle || 'Đang phát nhạc';
        const a = ws.musicArtist || 'GOOJODOQ AI Fit';
        Watch.pushMusicToWatch(t, a, ws.musicPlaying);
        showToast('Đã đẩy tên mẫu lên màn Nhạc FB058 — hãy mở Spotify / YouTube Music / Zing MP3 để tự đọc tên bài thật.', 3500);
      }
    });
    $('pushMusicNotifBtn').addEventListener('click', async () => {
      if (Watch.refreshActiveMusic) Watch.refreshActiveMusic();
      const ws = Watch.getStatus();
      const res = await Watch.pushToWatch({
        title: '🎵 ' + (ws.musicTitle || 'Đang phát nhạc'),
        body: ws.musicArtist || 'GOOJODOQ AI Fit • Điều khiển nhạc',
        header: 'ĐANG PHÁT NHẠC',
        kind: 'alert'
      });
      renderWatchMirrors();
      showToast('💬 ' + (res && res.label ? res.label : 'Đã đẩy thông báo bài hát lên FB058!'));
    });

    // Google Maps Turn-by-Turn controls
    $('mapsNavToggle').addEventListener('change', (e) => {
      Watch.setMapsNavEnabled(e.target.checked);
      showToast(e.target.checked ? 'Đã bật tự đẩy chỉ đường Google Maps lên FB058!' : 'Đã tắt chuyển tiếp Google Maps.');
    });
    $('mapsVibrateToggle').addEventListener('change', (e) => {
      Watch.setMapsVibrateEnabled(e.target.checked);
      showToast(e.target.checked ? 'Đã bật rung mạnh phân biệt Trái/Phải trên FB058!' : 'Đã tắt rung khi dẫn đường.');
    });
    $('openMapsBtn').addEventListener('click', () => {
      const dest = ($('mapsDestInput').value || '').trim() || 'Phòng gym gần đây';
      const res = Watch.openGoogleMapsNav(dest);
      showToast(res.message);
    });
    document.querySelectorAll('[data-maps-dest]').forEach((chip) => {
      chip.addEventListener('click', () => {
        $('mapsDestInput').value = chip.dataset.mapsDest;
        const res = Watch.openGoogleMapsNav(chip.dataset.mapsDest);
        showToast(res.message);
      });
    });
    $('testMapsLeftBtn').addEventListener('click', () => {
      const res = Watch.sendTestMapsTurn('left');
      showToast(res.message);
    });
    $('testMapsBtn').addEventListener('click', () => {
      const res = Watch.sendTestMapsTurn('right');
      showToast(res.message);
    });

    // Find My Phone Stop Button
    $('stopFindPhoneBtn').addEventListener('click', () => {
      Watch.stopFindPhone();
      showToast('🔇 Đã tắt chuông tìm điện thoại.');
    });

    // Weather Sync controls
    $('syncWeatherBtn').addEventListener('click', () => {
      const city = ($('weatherCityInput').value || '').trim() || 'Hà Nội';
      const res = Watch.syncWeather(city);
      showToast(res.message);
    });
    document.querySelectorAll('[data-weather-city]').forEach((chip) => {
      chip.addEventListener('click', () => {
        const city = chip.dataset.weatherCity;
        $('weatherCityInput').value = city;
        const res = Watch.syncWeather(city);
        showToast(res.message);
      });
    });

    // Sleep Sync control
    $('syncSleepBtn').addEventListener('click', () => {
      const res = Watch.syncSleep();
      showToast(res.message);
    });

    // Delegated Wrist Alarms change handler
    $('watchAlarmsList').addEventListener('change', (e) => {
      const row = e.target.closest('.alarm-row');
      if (!row) return;
      const id = Number(row.dataset.alarmId) || 0;
      const label = row.dataset.alarmLabel || 'Báo thức';
      const timeVal = (row.querySelector('.alarm-time-input').value || '07:00').split(':');
      const hour = parseInt(timeVal[0], 10) || 0;
      const minute = parseInt(timeVal[1], 10) || 0;
      const enabled = Boolean(row.querySelector('.alarm-enable-toggle').checked);
      Watch.setWatchAlarm(id, enabled, hour, minute, label);
      showToast('⏰ Đã ' + (enabled ? 'bật' : 'tắt') + ' báo thức ' + label + ' (' + String(hour).padStart(2, '0') + ':' + String(minute).padStart(2, '0') + ') trên FB058!');
    });

    // Daily Step Goal & Hydration Reminder controls
    $('goalStepsSelect').addEventListener('change', (e) => {
      const steps = parseInt(e.target.value, 10) || 8000;
      Watch.setGoalSteps(steps);
      showToast('👟 Đã đặt mục tiêu ' + steps.toLocaleString('vi-VN') + ' bước/ngày lên FB058!');
    });
    $('waterReminderSelect').addEventListener('change', (e) => {
      const min = parseInt(e.target.value, 10) || 0;
      Watch.setWaterReminder(min);
      showToast(min > 0 ? ('💧 Đã bật nhắc uống nước mỗi ' + min + ' phút (7h–21h)!') : 'Đã tắt nhắc uống nước.');
    });

    // Auto-Detect Walking / Running controls
    $('autoWalkToggle').addEventListener('change', (e) => {
      Watch.setAutoWalkEnabled(e.target.checked);
      showToast(e.target.checked ? '🚶 Đã bật tự phát hiện đi bộ / chạy bộ!' : 'Đã tắt tự phát hiện đi bộ.');
    });
    $('startStopWalkBtn').addEventListener('click', () => {
      const ws = Watch.getStatus();
      const res = ws.walkActive ? Watch.stopWalkSession() : Watch.startWalkSession();
      showToast(res.message);
    });

    // Smart Filter, Night DND, Sedentary & Daily Summary controls
    $('notifFilterSelect').addEventListener('change', (e) => {
      const mode = e.target.value === 'all' ? 'all' : 'smart';
      Watch.setNotifFilterMode(mode);
      showToast(mode === 'smart' ? '🛡 Đã bật lọc thông minh (chỉ Zalo / SMS / Ngân hàng).' : 'Đã chuyển sang nhận thông báo tất cả app.');
    });
    $('dndToggle').addEventListener('change', (e) => {
      Watch.setDndSettings(e.target.checked, 23, 6);
      showToast(e.target.checked ? '🌙 Đã bật Không làm phiền ban đêm (23h–6h).' : 'Đã tắt Không làm phiền ban đêm.');
    });
    $('sedentaryToggle').addEventListener('change', (e) => {
      Watch.setSedentaryEnabled(e.target.checked);
      showToast(e.target.checked ? '🪑 Đã bật nhắc chống ngồi lâu mỗi 60 phút!' : 'Đã tắt nhắc chống ngồi lâu.');
    });
    $('dailySummaryToggle').addEventListener('change', (e) => {
      Watch.setDailySummaryEnabled(e.target.checked);
      showToast(e.target.checked ? '🏆 Đã bật tổng kết cuối ngày lúc 21:30 lên FB058!' : 'Đã tắt tổng kết cuối ngày.');
    });

    // Hardware settings, Anti-Lost, GPS Walk, Guided Breathing & Backup (v2.5.0)
    $('antiLostToggle').addEventListener('change', (e) => {
      Watch.setAntiLostEnabled(e.target.checked);
      showToast(e.target.checked ? '📡 Đã bật cảnh báo chống quên máy (Anti-Lost)!' : 'Đã tắt cảnh báo chống quên máy.');
    });
    $('powerSavingToggle').addEventListener('change', (e) => {
      Watch.setPowerSaving(e.target.checked);
      showToast(e.target.checked ? '⚡ Đã bật Tiết kiệm pin phần cứng trên FB058!' : 'Đã tắt Tiết kiệm pin trên FB058.');
    });
    $('dominantHandSelect').addEventListener('change', (e) => {
      const right = e.target.value === 'right';
      Watch.setDominantHand(right);
      showToast('⌚ Đã đặt tay đeo đồng hồ: ' + (right ? 'Tay phải' : 'Tay trái') + '!');
    });
    $('gpsWalkToggle').addEventListener('change', (e) => {
      if (e.target.checked && Watch.requestLocationPermission) Watch.requestLocationPermission();
      Watch.setGpsWalkEnabled(e.target.checked);
      showToast(e.target.checked ? '🗺 Đã bật ghi bản đồ GPS & Pace khi đi bộ/chạy!' : 'Đã tắt ghi GPS.');
    });
    $('openBreathingBtn').addEventListener('click', openBreathingModal);
    $('breathToggleBtn').addEventListener('click', () => {
      if (breathState.running) stopBreathingSession();
      else startBreathingSession();
    });
    $('breathPatternSelect').addEventListener('change', () => {
      if (breathState.running) startBreathingSession();
    });
    $('exportBackupBtn').addEventListener('click', () => {
      try {
        const bundle = {
          app: 'GOOJODOQ AI Fit',
          version: '4.1.0',
          exportedAt: new Date().toISOString(),
          workoutState: Store.getState(),
          hrHistory: loadMetricHistory(HR_HIST_KEY),
          spo2History: loadMetricHistory(SPO2_HIST_KEY),
          bodyMetrics: loadBodyMetrics(),
          weightHistory: loadMetricHistory(WEIGHT_HIST_KEY),
          dailyMeals: loadAllMeals(),
          dailyWater: loadAllWater(),
          sosPhone: loadSosPhone(),
          appTheme: loadAppTheme(),
          fastingState: loadFastingState(),
          prRecords: loadPrRecords(),
          dailyCheckins: loadAllCheckins(),
          dailyStepsHist: loadDailyStepsHist(),
          weeklyGoal: loadWeeklyGoal()
        };
        const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'goojodoq-backup-' + new Date().toISOString().slice(0, 10) + '.json';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        showToast('💾 Đã xuất file sao lưu toàn bộ dữ liệu!');
      } catch (e) {
        showToast('Lỗi xuất file sao lưu: ' + e.message);
      }
    });
    $('importBackupBtn').addEventListener('click', () => $('importBackupInput').click());
    $('importBackupInput').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const data = JSON.parse(String(reader.result || '{}'));
          if (data.workoutState) Store.saveState(data.workoutState);
          if (Array.isArray(data.hrHistory)) localStorage.setItem(HR_HIST_KEY, JSON.stringify(data.hrHistory));
          if (Array.isArray(data.spo2History)) localStorage.setItem(SPO2_HIST_KEY, JSON.stringify(data.spo2History));
          if (data.bodyMetrics && typeof data.bodyMetrics === 'object') localStorage.setItem(BODY_METRICS_KEY, JSON.stringify(data.bodyMetrics));
          if (Array.isArray(data.weightHistory)) localStorage.setItem(WEIGHT_HIST_KEY, JSON.stringify(data.weightHistory));
          if (data.dailyMeals && typeof data.dailyMeals === 'object') localStorage.setItem(MEAL_LOG_KEY, JSON.stringify(data.dailyMeals));
          if (data.dailyWater && typeof data.dailyWater === 'object') localStorage.setItem(WATER_LOG_KEY, JSON.stringify(data.dailyWater));
          if (typeof data.sosPhone === 'string' && data.sosPhone.trim()) localStorage.setItem(SOS_PHONE_KEY, data.sosPhone.replace(/[^\d+]/g, '') || '115');
          if (typeof data.appTheme === 'string') applyAppTheme(data.appTheme);
          if (data.fastingState && typeof data.fastingState === 'object') saveFastingState(data.fastingState);
          if (data.prRecords && typeof data.prRecords === 'object') savePrRecords(data.prRecords);
          if (data.dailyCheckins && typeof data.dailyCheckins === 'object') localStorage.setItem(DAILY_CHECKIN_KEY, JSON.stringify(data.dailyCheckins));
          if (data.dailyStepsHist && typeof data.dailyStepsHist === 'object') saveDailyStepsHist(data.dailyStepsHist);
          if (data.weeklyGoal) saveWeeklyGoal(data.weeklyGoal);
          renderHeader();
          renderPlanTab();
          renderChat();
          renderWatchTab();
          showToast('📥 Đã khôi phục toàn bộ dữ liệu thành công!');
        } catch (err) {
          showToast('File sao lưu không hợp lệ: ' + err.message);
        } finally {
          e.target.value = '';
        }
      };
      reader.readAsText(file);
    });

    // Meal Logger, Weekly Report & Tabata/HIIT bindings (v2.6.0)
    document.querySelectorAll('[data-meal-name]').forEach((chip) => {
      chip.addEventListener('click', () => {
        addMealEntry(chip.dataset.mealName, chip.dataset.mealKcal, chip.dataset.mealPro);
      });
    });
    $('addMealBtn').addEventListener('click', () => {
      const name = ($('mealNameInput').value || '').trim();
      const kcal = parseInt($('mealKcalInput').value, 10) || 0;
      const pro = parseInt($('mealProInput').value, 10) || 0;
      if (!name || kcal <= 0) {
        showToast('Nhập tên món ăn & số kcal nhé!');
        return;
      }
      addMealEntry(name, kcal, pro);
      $('mealNameInput').value = '';
      $('mealKcalInput').value = '';
      $('mealProInput').value = '';
    });
    $('mealLogList').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-del-meal]');
      if (!btn) return;
      const idx = parseInt(btn.dataset.delMeal, 10);
      const list = getTodayMeals();
      list.splice(idx, 1);
      saveTodayMeals(list);
      renderDailyMeals();
    });
    $('clearMealsBtn').addEventListener('click', () => {
      saveTodayMeals([]);
      renderDailyMeals();
      showToast('🗑 Đã xóa nhật ký ăn uống hôm nay.');
    });
    $('pushMealSummaryBtn').addEventListener('click', async () => {
      const meals = getTodayMeals();
      const targets = getMacroTargets();
      const kcal = meals.reduce((s, x) => s + (Number(x.kcal) || 0), 0);
      const pro = meals.reduce((s, x) => s + (Number(x.protein) || 0), 0);
      const res = await Watch.pushToWatch({
        title: '🍽 Dinh dưỡng hôm nay',
        body: kcal + '/' + targets.kcal + ' kcal • Đạm ' + pro + '/' + targets.protein + 'g',
        header: 'DINH DƯỠNG',
        kind: 'workout'
      });
      showToast('📡 ' + (res && res.label ? res.label : 'Đã đẩy lên FB058!'));
    });
    $('pushWeeklyReportBtn').addEventListener('click', async () => {
      renderWeeklyAnalytics();
      const summary = ($('weeklyStatsText') && $('weeklyStatsText').textContent) || 'Báo cáo tuần';
      const res = await Watch.pushToWatch({
        title: '📊 Báo cáo 7 ngày',
        body: summary,
        header: 'BÁO CÁO TUẦN',
        kind: 'upgrade'
      });
      showToast('📡 ' + (res && res.label ? res.label : 'Đã đẩy báo cáo tuần lên FB058!'));
    });
    $('hiitPresetSelect').addEventListener('change', () => {
      if (!hiitState.running) resetHiit();
    });
    $('hiitStartBtn').addEventListener('click', () => {
      if (hiitState.running) pauseHiit();
      else startHiit();
    });
    $('hiitResetBtn').addEventListener('click', resetHiit);

    // Daily Water Tracker & 1-Tap Sync All (v2.7.0)
    $('addWater250Btn').addEventListener('click', () => addWaterMl(250));
    $('addWater500Btn').addEventListener('click', () => addWaterMl(500));
    $('subWater250Btn').addEventListener('click', () => addWaterMl(-250));
    $('syncAllWatchBtn').addEventListener('click', () => {
      const res = Watch.syncAllWatch();
      showToast(res.message);
    });

    // Readiness Multi-Metric Digest Push, Check-in, Voice AI & Quick Countdown Timer
    if ($('checkinBar')) {
      $('checkinBar').querySelectorAll('[data-mood]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const mood = btn.dataset.mood;
          setTodayMood(mood);
          renderCheckinBar();
          renderReadinessCard();
          if (mood === 'tired' || mood === 'sore') {
            showToast('😮‍💨 Đã ghi nhận thể trạng — Điểm Sẵn Sàng đã tự điều chỉnh, bạn có thể nhờ HLV AI hạ nhẹ!');
          } else {
            showToast('🔥 Đã ghi nhận thể trạng hôm nay!');
          }
        });
      });
    }
    $('pushReadinessBtn').addEventListener('click', async () => {
      const score = computeReadinessScore();
      const ws = Watch.getStatus();
      const meals = getTodayMeals();
      const kcalSum = meals.reduce((s, x) => s + (Number(x.kcal) || 0), 0);
      const proSum = meals.reduce((s, x) => s + (Number(x.protein) || 0), 0);
      const waterMl = getTodayWaterMl();
      const f = loadFastingState();
      const lines = [
        'Bước: ' + Number(ws.steps || 0).toLocaleString('vi-VN') + ' • Tim: ' + (ws.heartRate || '--') + ' | SpO2: ' + (ws.spo2 || '--') + '%',
        'Ăn: ' + kcalSum + ' kcal (' + proSum + 'g đạm) • Nước: ' + waterMl + 'ml'
      ];
      if (f.active) {
        const hrs = Math.max(0, (Date.now() - f.startTime) / 3600000).toFixed(1);
        lines.push('Nhịn ăn: ' + hrs + '/' + f.targetHours + 'h');
      }
      const res = await Watch.pushToWatch({
        title: '📊 Tổng hợp • Sẵn sàng ' + score + '/100',
        body: lines.join('\n'),
        header: 'BẢN TIN NGÀY',
        kind: 'upgrade'
      });
      showToast('📡 ' + (res && res.label ? res.label : 'Đã đẩy bản tin đa chỉ số lên FB058!'));
    });
    $('aiSpeakToggleBtn').addEventListener('click', () => {
      aiSpeakReplies = !aiSpeakReplies;
      $('aiSpeakToggleBtn').textContent = aiSpeakReplies ? '🔊' : '🔇';
      $('aiSpeakToggleBtn').classList.toggle('active', aiSpeakReplies);
      showToast(aiSpeakReplies ? '🔊 Đã bật AI đọc to câu trả lời tiếng Việt!' : 'Đã tắt đọc to câu trả lời AI.');
    });
    $('voiceChatBtn').addEventListener('click', () => {
      if (Watch.startVoiceInput) {
        const res = Watch.startVoiceInput();
        if (res && res.ok === false) showToast(res.message);
      }
    });
    if (Watch.onVoiceResult) {
      Watch.onVoiceResult((spoken) => {
        if (!spoken) return;
        $('chatInput').value = spoken;
        sendChatPrompt(spoken);
      });
    }
    document.querySelectorAll('[data-qt-min]').forEach((chip) => {
      chip.addEventListener('click', () => {
        pauseQuickTimer();
        const mins = parseInt(chip.dataset.qtMin, 10) || 3;
        qtState.totalSec = mins * 60;
        qtState.remainSec = mins * 60;
        renderQuickTimer();
        showToast('⏱ Đã chọn hẹn giờ ' + mins + ' phút!');
      });
    });
    $('quickTimerStartBtn').addEventListener('click', () => {
      if (qtState.running) pauseQuickTimer();
      else startQuickTimer();
    });
    $('quickTimerResetBtn').addEventListener('click', () => {
      pauseQuickTimer();
      qtState.remainSec = qtState.totalSec;
      renderQuickTimer();
    });

    // v3.0.0 — Theme Switcher, SOS Dialer, Tab 4 Quick-Filter & 3 Automation Scenes
    if ($('appThemeSelect')) {
      $('appThemeSelect').addEventListener('change', (e) => {
        const theme = e.target.value;
        applyAppTheme(theme);
        const label = theme === 'violet' ? 'Tím Thể Thao' : theme === 'amber' ? 'Hổ Phách' : 'Xanh Ngọc';
        showToast('🎨 Đã đổi giao diện: ' + label);
      });
    }
    if ($('saveSosBtn')) {
      $('saveSosBtn').addEventListener('click', () => {
        const raw = $('sosPhoneInput') ? $('sosPhoneInput').value : '115';
        const clean = String(raw || '').replace(/[^\d+]/g, '') || '115';
        try { localStorage.setItem(SOS_PHONE_KEY, clean); } catch (e) { /* ignore */ }
        if ($('sosPhoneInput')) $('sosPhoneInput').value = clean;
        showToast('🆘 Đã lưu số SOS khẩn cấp: ' + clean);
      });
    }
    if ($('sosTriggerBtn')) {
      $('sosTriggerBtn').addEventListener('click', () => {
        const raw = ($('sosPhoneInput') && $('sosPhoneInput').value) ? $('sosPhoneInput').value : loadSosPhone();
        const phone = String(raw || '').replace(/[^\d+]/g, '') || '115';
        Watch.pushToWatch({
          title: '🆘 SOS KHẨN CẤP',
          body: 'Đang gọi số khẩn cấp: ' + phone,
          header: 'SOS KHẨN CẤP',
          screenTitle: 'Gọi ' + phone,
          kind: 'upgrade'
        });
        if (Watch.vibratePhone) Watch.vibratePhone(120);
        if (Watch.dialEmergency) Watch.dialEmergency(phone);
        showToast('🆘 Đã báo SOS lên FB058 & mở quay số ' + phone + '!');
      });
    }
    if ($('watchFilterBar')) {
      $('watchFilterBar').querySelectorAll('[data-wfilter]').forEach((btn) => {
        btn.addEventListener('click', () => applyWatchFilter(btn.dataset.wfilter));
      });
    }
    if ($('planSubTabs')) {
      $('planSubTabs').querySelectorAll('[data-pfilter]').forEach((btn) => {
        btn.addEventListener('click', () => applyPlanSubTab(btn.dataset.pfilter));
      });
    }
    if ($('workoutModeSwitch')) {
      $('workoutModeSwitch').querySelectorAll('[data-wmode]').forEach((btn) => {
        btn.addEventListener('click', () => applyWorkoutMode(btn.dataset.wmode));
      });
    }
    if ($('openCurriculumModalBtn')) {
      $('openCurriculumModalBtn').addEventListener('click', openCurriculumModal);
    }
    if ($('currGoalGroup')) {
      $('currGoalGroup').querySelectorAll('[data-cgoal]').forEach((btn) => {
        btn.addEventListener('click', () => {
          $('currGoalGroup').querySelectorAll('.curr-pill').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          iosHaptic(12);
          updateCurriculumPreview();
        });
      });
    }
    if ($('currInjuryGroup')) {
      $('currInjuryGroup').querySelectorAll('[data-cinjury]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const k = btn.dataset.cinjury;
          const allBtns = $('currInjuryGroup').querySelectorAll('.curr-pill');
          const noneBtn = $('currInjuryGroup').querySelector('[data-cinjury="none"]');
          if (k === 'none') {
            allBtns.forEach((b) => b.classList.remove('injury-active'));
            btn.classList.add('active');
          } else {
            if (noneBtn) noneBtn.classList.remove('active');
            btn.classList.toggle('injury-active');
            const anyPicked = Boolean($('currInjuryGroup').querySelector('.curr-pill.injury-active'));
            if (!anyPicked && noneBtn) noneBtn.classList.add('active');
          }
          iosHaptic(12);
          updateCurriculumPreview();
        });
      });
    }
    document.querySelectorAll('[data-cpushup]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if ($('currPushupInput')) $('currPushupInput').value = btn.dataset.cpushup;
        iosHaptic(10);
        updateCurriculumPreview();
      });
    });
    ['currWeightInput', 'currHeightInput', 'currTargetWeightInput', 'currAgeInput', 'currGenderSelect', 'currPushupInput', 'currDaysSelect', 'currDurationSelect', 'currEquipmentSelect'].forEach((id) => {
      const el = $(id);
      if (el) {
        el.addEventListener('input', updateCurriculumPreview);
        el.addEventListener('change', updateCurriculumPreview);
      }
    });
    if ($('applyCurriculumBtn')) {
      $('applyCurriculumBtn').addEventListener('click', submitCurriculumBuilder);
    }
    if ($('toggleMoreDayActionsBtn') && $('moreDayActionsRow')) {
      $('toggleMoreDayActionsBtn').addEventListener('click', () => {
        const isNowHidden = $('moreDayActionsRow').classList.toggle('hidden');
        $('toggleMoreDayActionsBtn').textContent = isNowHidden ? '⋯ Thêm' : '✕ Thu gọn';
      });
    }
    if ($('sceneMorningBtn')) {
      $('sceneMorningBtn').addEventListener('click', () => {
        if (Watch.setPowerSaving) Watch.setPowerSaving(false);
        if (Watch.syncAllWatch) Watch.syncAllWatch();
        const score = computeReadinessScore();
        const day = getActiveDay();
        Watch.pushToWatch({
          title: '☀ Chào buổi sáng',
          body: 'Sẵn sàng: ' + score + '/100\nLịch hôm nay: ' + (day ? day.title : 'Nghỉ phục hồi'),
          header: 'BUỔI SÁNG',
          screenTitle: 'Sẵn sàng ' + score + '/100',
          kind: 'workout'
        });
        showToast('☀ Đã chạy Chế độ Sáng: Tắt tiết kiệm pin & đồng bộ toàn bộ FB058!');
      });
    }
    if ($('sceneWorkoutBtn')) {
      $('sceneWorkoutBtn').addEventListener('click', () => {
        if (Watch.setDynamicHr) Watch.setDynamicHr(true);
        if (Watch.refreshActiveMusic) Watch.refreshActiveMusic();
        switchTab('tab-workout');
        showToast('🔥 Đã bật Chế độ Tập: Đo tim liên tục & đồng bộ nhạc!');
      });
    }
    if ($('sceneSleepBtn')) {
      $('sceneSleepBtn').addEventListener('click', () => {
        if (Watch.setDndSettings) Watch.setDndSettings(true, 23, 6);
        if (Watch.setDynamicHr) Watch.setDynamicHr(false);
        if (Watch.setPowerSaving) Watch.setPowerSaving(true);
        if ($('breathPatternSelect')) $('breathPatternSelect').value = '478';
        openBreathingModal();
        showToast('🌙 Đã bật Chế độ Đi ngủ: DND 23h-6h, tiết kiệm pin & hít thở 4-7-8!');
      });
    }

    // v3.1.0 — FB058 Hardware Controls & 3-Minute Warm-Up / Cool-Down Modal
    if ($('quickViewToggle')) {
      $('quickViewToggle').addEventListener('change', (e) => {
        if (Watch.setQuickViewEnabled) Watch.setQuickViewEnabled(e.target.checked);
        showToast(e.target.checked ? '✋ Đã bật lắc cổ tay sáng màn trên FB058!' : '✋ Đã tắt lắc cổ tay sáng màn!');
      });
    }
    if ($('quickViewNightOffToggle')) {
      $('quickViewNightOffToggle').addEventListener('change', (e) => {
        if (Watch.setQuickViewNightOff) Watch.setQuickViewNightOff(e.target.checked);
        showToast(e.target.checked ? '🌙 Tắt lắc tay sáng màn ban đêm (22h–07h)!' : '☀ Lắc tay sáng màn hoạt động cả ngày!');
      });
    }
    if ($('breathingLightToggle')) {
      $('breathingLightToggle').addEventListener('change', (e) => {
        if (Watch.setBreathingLight) Watch.setBreathingLight(e.target.checked);
        showToast(e.target.checked ? '✨ Đã bật đèn thở cảnh báo trên FB058!' : '✨ Đã tắt đèn thở cảnh báo trên FB058!');
      });
    }

    // v3.7.0 — Weekly Goal, Clone Day Plan, Battery Whitelist & Quick Wrist Note
    if ($('weeklyGoalSelect')) {
      $('weeklyGoalSelect').addEventListener('change', (e) => {
        saveWeeklyGoal(parseInt(e.target.value, 10) || 4);
        renderWeeklyAnalytics();
        showToast('🎯 Đã cập nhật mục tiêu tuần: ' + loadWeeklyGoal() + ' buổi/tuần!');
      });
    }
    if ($('cloneDaySelect')) {
      $('cloneDaySelect').addEventListener('change', (e) => {
        const val = e.target.value;
        if (val === '') return;
        const targetIdx = parseInt(val, 10);
        const st = Store.getState();
        const src = st.weekPlan[st.selectedDayIndex];
        const dst = st.weekPlan[targetIdx];
        if (src && dst && targetIdx !== st.selectedDayIndex) {
          dst.exercises = src.exercises.map((item) => Object.assign({}, item, {
            uid: item.exerciseId + '_' + Math.random().toString(36).slice(2, 8)
          }));
          dst.isRest = false;
          Store.saveState(st);
          renderPlanTab();
          scheduleAutoDayPush('clone_day');
          if (Watch.vibratePhone) Watch.vibratePhone(30);
          showToast('📑 Đã chép giáo án sang ' + dst.shortLabel + '!');
        }
        e.target.value = '';
      });
    }
    if ($('openBatteryOptBtn')) {
      $('openBatteryOptBtn').addEventListener('click', () => {
        if (Watch.openBatteryOptimizationSettings) Watch.openBatteryOptimizationSettings();
        showToast('🔋 Chọn "Không hạn chế" cho GOOJODOQ AI Fit để giữ BLE nền 24/7!');
      });
    }
    if ($('sendQuickNoteBtn')) {
      $('sendQuickNoteBtn').addEventListener('click', async () => {
        const input = $('quickNoteInput');
        const text = input ? input.value.trim() : '';
        if (!text) {
          showToast('Hãy nhập nội dung ghi chú trước khi gửi nhé!');
          return;
        }
        await Watch.pushToWatch({
          title: '💬 Ghi chú nhanh',
          body: text,
          header: 'GHI CHÚ',
          screenTitle: text.slice(0, 24),
          kind: 'upgrade'
        });
        if (input) input.value = '';
        if (Watch.vibratePhone) Watch.vibratePhone(35);
        showToast('💬 Đã đẩy ghi chú lên màn hình FB058!');
      });
    }

    // v3.8.0 — Rest-Day Toggle, Weekly Share, Clear AI Chat & 5-Step Diagnostics
    if ($('setRestDayBtn')) {
      $('setRestDayBtn').addEventListener('click', () => {
        const st = Store.getState();
        const day = st.weekPlan[st.selectedDayIndex];
        if (!day) return;
        if (day.isRest) {
          day.isRest = false;
          day.title = 'Đốt mỡ Toàn thân';
          const ids = st.profile.kneeSafe
            ? ['pushup_knee', 'squat_body', 'mountain_climber', 'plank_basic']
            : ['pushup_std', 'squat_body', 'mountain_climber', 'plank_basic'];
          day.exercises = ids.map((id) => Store.buildItem(id)).filter(Boolean);
          Store.saveState(st);
          renderPlanTab();
          scheduleAutoDayPush('rest_off');
          if (Watch.vibratePhone) Watch.vibratePhone(30);
          showToast('🔥 Đã bật lại ngày tập cho ' + day.shortLabel + '!');
        } else {
          day.isRest = true;
          day.title = 'Nghỉ phục hồi & Giãn cơ';
          day.exercises = ['cat_cow', 'hamstring_stretch', 'hip_flexor_stretch', 'child_pose']
            .map((id) => Store.buildItem(id))
            .filter(Boolean);
          Store.saveState(st);
          renderPlanTab();
          Watch.pushToWatch({
            title: '🧘 Hôm nay nghỉ phục hồi',
            body: day.shortLabel + ': Giãn cơ nhẹ 10p & ngủ đủ giấc nhé!',
            header: 'PHỤC HỒI',
            kind: 'workout'
          });
          if (Watch.vibratePhone) Watch.vibratePhone(30);
          showToast('🧘 Đã chuyển ' + day.shortLabel + ' sang ngày nghỉ phục hồi!');
        }
      });
    }
    if ($('shareWeeklySummaryBtn')) {
      $('shareWeeklySummaryBtn').addEventListener('click', () => {
        const st = Store.getState();
        const logs = Array.isArray(st.workoutLogs) ? st.workoutLogs : [];
        const weekAgo = Date.now() - 7 * 86400000;
        const recent = logs.filter((l) => new Date(l.timestamp).getTime() >= weekAgo);
        const totalMin = recent.reduce((s, l) => s + (Number(l.durationMin) || 0), 0);
        const totalKcal = recent.reduce((s, l) => s + (Number(l.kcal) || 0), 0);
        const streak = Store.getStreakDays(logs);
        const goal = loadWeeklyGoal();
        const score = computeReadinessScore();
        const text =
          '📊 BÁO CÁO TUẦN — GOOJODOQ AI FIT (FB058)\n' +
          '• Hoàn thành: ' + recent.length + ' / ' + goal + ' buổi\n' +
          '• Tổng thời gian: ' + totalMin + ' phút\n' +
          '• Năng lượng đốt: ~' + totalKcal + ' kcal\n' +
          '• Chuỗi ngày tập: ' + streak + ' ngày\n' +
          '• Điểm Sẵn Sàng hôm nay: ' + score + '/100\n' +
          '• Kỷ lục bước/ngày: ' + loadPrRecords().maxSteps.toLocaleString('vi-VN') + ' bước';
        if (Watch.shareText) Watch.shareText('Báo cáo tuần GOOJODOQ AI Fit', text);
        if (Watch.vibratePhone) Watch.vibratePhone(30);
        showToast('📤 Đang mở chia sẻ báo cáo tuần!');
      });
    }
    if ($('clearChatBtn')) {
      $('clearChatBtn').addEventListener('click', () => {
        const st = Store.getState();
        st.chatMessages = [{
          role: 'assistant',
          timestamp: new Date().toISOString(),
          text: 'Chào bạn! Đã làm mới cuộc trò chuyện. Bạn muốn nâng cấp giáo án, đánh giá chỉ số FB058 hay tư vấn thực đơn hôm nay?'
        }];
        Store.saveState(st);
        renderChat();
        showToast('🗑 Đã làm mới cuộc trò chuyện với HLV AI!');
      });
    }
    if ($('runDiagnosticsBtn')) {
      $('runDiagnosticsBtn').addEventListener('click', () => {
        const box = $('diagnosticsResultBox');
        if (!box) return;
        const ws = Watch.getStatus();
        const batOptOk = Watch.isBatteryOptimizationIgnored ? Watch.isBatteryOptimizationIgnored() : false;
        const checks = [
          { ok: Boolean(ws.bleConnected && ws.hasMoyoungService), txt: '1. Kết nối BLE & kênh MoYoung 0xFEEA (MTU ' + (ws.mtu || 23) + ')' },
          { ok: Boolean(ws.bleConnected && ws.rssiDbm < 0 && ws.rssiDbm >= -80), txt: '2. Sóng Bluetooth: ' + (ws.rssiDbm < 0 ? (ws.rssiDbm + ' dBm') : 'Chưa đo') },
          { ok: Boolean(ws.notifAccessEnabled), txt: '3. Quyền đọc thông báo Android (Zalo/SMS/Nhạc/Maps)' },
          { ok: batOptOk, txt: '4. Tắt tối ưu pin Xiaomi (Giữ kết nối nền 24/7)' },
          { ok: Boolean(ws.battery >= 20 && ws.autoHrInterval > 0), txt: '5. Pin FB058 (' + (ws.battery >= 0 ? ws.battery + '%' : '--') + ') & Tự đo tim (' + (ws.autoHrInterval || 0) + 'p)' }
        ];
        box.innerHTML = checks.map((c) => '<div class="diag-line">' + (c.ok ? '✅ ' : '⚠️ ') + escapeHtml(c.txt) + '</div>').join('');
        box.classList.remove('hidden');
        if (Watch.vibratePhone) Watch.vibratePhone(35);
        showToast('🩺 Hoàn tất chẩn đoán kết nối FB058!');
      });
    }

    // v4.0.0 Ultra — 3s Prep Toggle, Speak Tip, What's New Modal & Volume-Key Controls
    if ($('prepCountdownBtn')) {
      $('prepCountdownBtn').addEventListener('click', () => {
        prepCountdownEnabled = !prepCountdownEnabled;
        try { localStorage.setItem(PREP_3S_KEY, prepCountdownEnabled ? '1' : '0'); } catch (e) { /* ignore */ }
        renderWorkoutTab();
        showToast(prepCountdownEnabled ? '⏱ Bật đếm ngược 3-2-1 vào tư thế!' : '⏱ Tắt đếm ngược 3-2-1');
      });
    }
    if ($('speakTipBtn')) {
      $('speakTipBtn').addEventListener('click', () => {
        const ex = getCurrentExercise();
        if (!ex || !ex.tip) return;
        const st = Store.getState();
        if (!st.profile.voiceEnabled) {
          Store.updateProfile({ voiceEnabled: true });
          renderWorkoutTab();
        }
        speakVi(ex.name + '. ' + ex.tip);
        showToast('🔊 Đang đọc kỹ thuật động tác!');
      });
    }
    if ($('appVersionLabel')) {
      $('appVersionLabel').addEventListener('click', () => {
        const infoBox = $('whatsNewDeviceInfo');
        if (infoBox) {
          const ws = Watch.getStatus();
          const ver = Watch.getAppVersionName ? Watch.getAppVersionName() : '4.0.0';
          infoBox.innerHTML =
            '<div class="diag-line"><strong>Phiên bản:</strong> v' + escapeHtml(ver) + ' Ultra</div>' +
            '<div class="diag-line"><strong>Đồng hồ:</strong> ' + escapeHtml(ws.bleDeviceName || 'GOOJODOQ FB058') + ' (' + escapeHtml(ws.bleAddress || '') + ')</div>' +
            '<div class="diag-line"><strong>Trạng thái BLE:</strong> ' + (ws.bleConnected ? ('Đã kết nối • MTU ' + ws.mtu) : 'Đang chờ kết nối') + '</div>';
        }
        openModal('whatsNewModal');
      });
    }
    if (Watch.onVolumeKey) {
      Watch.onVolumeKey((dir) => {
        if (player.phase === 'idle') return;
        if (dir === 'up') {
          if (player.phase === 'rest') {
            clearInterval(player.timerId);
            moveToNextWorkStep();
            if (Watch.vibratePhone) Watch.vibratePhone(35);
          } else {
            const ex = getCurrentExercise();
            if (!ex) return;
            if (ex.type === 'time') {
              advanceAfterSet();
            } else {
              if (activeRepsLeft <= 0) activeRepsLeft = Number(ex.target) || 1;
              activeRepsLeft -= 1;
              playBeep(680, 55);
              if (Watch.vibratePhone) Watch.vibratePhone(25);
              if (activeRepsLeft <= 0) advanceAfterSet();
              else renderWorkoutTab();
            }
          }
        } else if (dir === 'down') {
          player.paused = !player.paused;
          updateScreenWakeLock();
          renderWorkoutTab();
          if (Watch.vibratePhone) Watch.vibratePhone(40);
          showToast(player.paused ? '⏸ Đã tạm dừng (Phím giảm âm lượng)' : '▶ Tiếp tục tập!');
        }
      });
    }
    if ($('exportCsvBtn')) {
      $('exportCsvBtn').addEventListener('click', () => {
        try {
          const st = Store.getState();
          const lines = ['\uFEFFNHAT KY TAP LUYEN'];
          lines.push('Ngay,Buoi tap,Phut,Kcal,Nhip tim (BPM)');
          (st.workoutLogs || []).forEach((l) => {
            const dt = new Date(l.timestamp).toLocaleDateString('vi-VN');
            const title = '"' + String(l.dayTitle || '').replace(/"/g, '""') + '"';
            lines.push([dt, title, l.durationMin || 0, l.kcal || 0, l.avgHr || ''].join(','));
          });
          lines.push('');
          lines.push('BUOC CHAN THEO NGAY');
          lines.push('Ngay,So buoc');
          const sh = loadDailyStepsHist();
          Object.keys(sh).sort().forEach((k) => lines.push(k + ',' + sh[k]));
          const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'goojodoq-health-' + new Date().toISOString().slice(0, 10) + '.csv';
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          showToast('📊 Đã xuất file CSV mở được bằng Excel / Google Sheets!');
        } catch (e) {
          showToast('Lỗi xuất CSV: ' + e.message);
        }
      });
    }
    if ($('time24hSelect')) {
      $('time24hSelect').addEventListener('change', (e) => {
        const is24 = e.target.value === '24';
        if (Watch.setTime24h) Watch.setTime24h(is24);
        showToast(is24 ? '🕒 Đã chuyển đồng hồ FB058 sang 24 giờ!' : '🕒 Đã chuyển đồng hồ FB058 sang 12 giờ (AM/PM)!');
      });
    }
    if ($('watchFaceSlotsRow')) {
      $('watchFaceSlotsRow').querySelectorAll('[data-face-slot]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const slot = Number(btn.dataset.faceSlot) || 1;
          if (Watch.setWatchFaceSlot) Watch.setWatchFaceSlot(slot);
          $('watchFaceSlotsRow').querySelectorAll('[data-face-slot]').forEach((b) => {
            b.classList.toggle('active', Number(b.dataset.faceSlot) === slot);
          });
          showToast('⌚ Đã chuyển sang Mặt đồng hồ số ' + slot + ' trên FB058!');
        });
      });
    }
    if ($('openWarmupBtn')) {
      $('openWarmupBtn').addEventListener('click', () => openWarmupModal('warmup'));
    }
    if ($('warmupModeBtn')) {
      $('warmupModeBtn').addEventListener('click', () => openWarmupModal('warmup'));
    }
    if ($('cooldownModeBtn')) {
      $('cooldownModeBtn').addEventListener('click', () => openWarmupModal('cooldown'));
    }
    if ($('warmupStartBtn')) {
      $('warmupStartBtn').addEventListener('click', () => {
        if (warmupState.running) stopWarmupRunner();
        else startWarmupRunner();
      });
    }
    if ($('warmupNextBtn')) {
      $('warmupNextBtn').addEventListener('click', () => advanceWarmupStep());
    }
    if ($('warmupResetBtn')) {
      $('warmupResetBtn').addEventListener('click', () => {
        stopWarmupRunner();
        warmupState.idx = 0;
        warmupState.remainSec = getWarmupList()[0].sec;
        renderWarmupModal();
      });
    }

    // v3.2.0 — Intermittent Fasting, Custom Exercise Creator & Share Poster
    if ($('fastingPresetSelect')) {
      $('fastingPresetSelect').addEventListener('change', (e) => {
        const f = loadFastingState();
        f.targetHours = Math.max(12, Math.min(24, Number(e.target.value) || 16));
        saveFastingState(f);
        renderFastingCard();
      });
    }
    if ($('fastingToggleBtn')) {
      $('fastingToggleBtn').addEventListener('click', () => {
        const f = loadFastingState();
        if (f.active) {
          const hrs = ((Date.now() - f.startTime) / 3600000).toFixed(1);
          f.active = false;
          f.startTime = 0;
          f.notifiedGoal = false;
          saveFastingState(f);
          showToast('⏹ Đã kết thúc phiên nhịn ăn (' + hrs + ' giờ).');
        } else {
          const target = $('fastingPresetSelect') ? (Number($('fastingPresetSelect').value) || 16) : 16;
          saveFastingState({ active: true, startTime: Date.now(), targetHours: target, notifiedGoal: false });
          Watch.pushToWatch({
            title: '⏳ Bắt đầu nhịn ăn ' + target + 'h',
            body: 'Khung ' + target + ':' + (24 - target) + ' • Nhớ uống đủ nước nhé!',
            header: 'NHỊN ĂN ĐỐT MỠ',
            kind: 'workout'
          });
          showToast('⏳ Đã bắt đầu đếm giờ nhịn ăn ' + target + ':' + (24 - target) + '!');
        }
        renderFastingCard();
      });
    }
    if ($('fastingPushWatchBtn')) {
      $('fastingPushWatchBtn').addEventListener('click', () => {
        const f = loadFastingState();
        if (!f.active) {
          showToast('Hãy bấm Bắt đầu nhịn ăn trước nhé!');
          return;
        }
        const elapsedSec = Math.max(0, Math.floor((Date.now() - f.startTime) / 1000));
        Watch.pushToWatch({
          title: '⏳ Nhịn ăn: ' + formatHms(elapsedSec),
          body: getFastingPhaseLabel(elapsedSec / 3600) + ' • Mục tiêu ' + f.targetHours + 'h',
          header: 'NHỊN ĂN ĐỐT MỠ',
          kind: 'workout'
        });
        showToast('📡 Đã đẩy trạng thái nhịn ăn lên FB058!');
      });
    }
    if ($('createCustomExBtn')) {
      $('createCustomExBtn').addEventListener('click', () => {
        const nameEl = $('customExNameInput');
        const name = nameEl ? nameEl.value.trim() : '';
        if (!name) {
          showToast('Hãy nhập tên bài tập tự tạo nhé!');
          return;
        }
        const type = ($('customExTypeSelect') && $('customExTypeSelect').value === 'time') ? 'time' : 'reps';
        const sets = Math.max(1, Math.min(10, parseInt($('customExSetsInput') ? $('customExSetsInput').value : '3', 10) || 3));
        const target = Math.max(5, Math.min(180, parseInt($('customExTargetInput') ? $('customExTargetInput').value : '12', 10) || 12));
        const item = {
          uid: 'custom_' + Date.now(),
          exerciseId: 'custom',
          name: name,
          group: 'fullbody',
          type: type,
          sets: sets,
          target: target,
          restSec: 40,
          tip: 'Bài tập tự tạo — giữ form chuẩn và kiểm soát hơi thở.'
        };
        const st = Store.getState();
        st.weekPlan[st.selectedDayIndex].exercises.push(item);
        Store.saveState(st);
        if (nameEl) nameEl.value = '';
        renderPlanTab();
        closeModal('addExerciseModal');
        showToast('➕ Đã thêm bài tập riêng "' + name + '"!');
      });
    }
    if ($('shareWorkoutCardBtn')) {
      $('shareWorkoutCardBtn').addEventListener('click', shareWorkoutAchievementPoster);
    }

    // v3.4.0 — Tap-to-Rep, Delete Workout Log, Watch Sports Sync & Android Shortcuts
    if ($('timerRingWrap')) {
      $('timerRingWrap').addEventListener('click', () => {
        if (player.phase !== 'work') return;
        const ex = getCurrentExercise();
        if (!ex || ex.type === 'time') return;
        if (activeRepsLeft <= 0) activeRepsLeft = Number(ex.target) || 1;
        activeRepsLeft -= 1;
        playBeep(680, 55);
        if (Watch.vibratePhone) Watch.vibratePhone(25);
        if (activeRepsLeft <= 0) {
          advanceAfterSet();
        } else {
          renderWorkoutTab();
        }
      });
    }
    if ($('workoutHistoryList')) {
      $('workoutHistoryList').addEventListener('click', (e) => {
        const btn = e.target.closest('[data-del-wlog]');
        if (!btn) return;
        const idx = parseInt(btn.dataset.delWlog, 10);
        const st = Store.getState();
        if (Array.isArray(st.workoutLogs) && idx >= 0 && idx < st.workoutLogs.length) {
          st.workoutLogs.splice(idx, 1);
          Store.saveState(st);
          renderPlanTab();
          showToast('🗑 Đã xóa buổi tập khỏi nhật ký!');
        }
      });
    }
    if ($('queryWatchSportsBtn')) {
      $('queryWatchSportsBtn').addEventListener('click', () => {
        const res = Watch.queryWatchSports();
        showToast(res.message);
      });
    }

    // v3.5.0 — Stress Sync, Instant Exercise Search, Smart Meal Presets & Speak/Copy Plan
    if ($('syncStressBtn')) {
      $('syncStressBtn').addEventListener('click', () => {
        const res = Watch.syncStress ? Watch.syncStress() : { message: 'Cần app Android APK.' };
        showToast(res.message);
      });
    }
    if ($('exerciseSearchInput')) {
      $('exerciseSearchInput').addEventListener('input', renderLibraryPicker);
    }
    const applyMealDayPreset = (kind) => {
      const presets = {
        cut: {
          label: 'Siết mỡ',
          items: [
            { name: 'Sáng: 2 trứng + yến mạch', kcal: 380, protein: 24 },
            { name: 'Trưa: Cơm gạo lứt + 180g ức gà + rau', kcal: 620, protein: 52 },
            { name: 'Tối: Cá hấp + rau luộc + 1 hộp sữa chua', kcal: 550, protein: 49 }
          ]
        },
        recomp: {
          label: 'Tăng cơ',
          items: [
            { name: 'Sáng: Phở bò ít béo + 1 trứng', kcal: 560, protein: 34 },
            { name: 'Trưa: Cơm + 200g bò/gà + rau', kcal: 780, protein: 58 },
            { name: 'Tối: Cá/ức gà + khoai lang + Whey', kcal: 610, protein: 53 }
          ]
        },
        light: {
          label: 'Ăn nhẹ',
          items: [
            { name: 'Sáng: Sữa chua Hy Lạp + chuối', kcal: 280, protein: 18 },
            { name: 'Trưa: Salad ức gà 150g + bún gạo lứt', kcal: 520, protein: 42 },
            { name: 'Tối: Đậu phụ + 2 trứng + rau luộc', kcal: 550, protein: 40 }
          ]
        }
      };
      const p = presets[kind];
      if (!p) return;
      const list = getTodayMeals();
      const now = Date.now();
      p.items.forEach((it) => list.push({ name: it.name, kcal: it.kcal, protein: it.protein, t: now }));
      saveTodayMeals(list);
      renderDailyMeals();
      renderReadinessCard();
      if (Watch.vibratePhone) Watch.vibratePhone(35);
      showToast('🥗 Đã thêm mẫu thực đơn ' + p.label + ' (3 bữa)!');
    };
    if ($('mealPresetCutBtn')) $('mealPresetCutBtn').addEventListener('click', () => applyMealDayPreset('cut'));
    if ($('mealPresetRecompBtn')) $('mealPresetRecompBtn').addEventListener('click', () => applyMealDayPreset('recomp'));
    if ($('mealPresetLightBtn')) $('mealPresetLightBtn').addEventListener('click', () => applyMealDayPreset('light'));
    if ($('speakDayPlanBtn')) {
      $('speakDayPlanBtn').addEventListener('click', () => {
        const st = Store.getState();
        const day = st.weekPlan[st.selectedDayIndex] || st.weekPlan[0];
        if (!day) return;
        const names = day.exercises.slice(0, 6).map((x) => x.name).join(', ');
        const msg = 'Hôm nay ' + day.shortLabel + ', ' + day.title + ', gồm ' + day.exercises.length + ' bài: ' + names;
        if (!st.profile.voiceEnabled) {
          Store.updateProfile({ voiceEnabled: true });
          renderWorkoutTab();
        }
        speakVi(msg);
        showToast('🔊 Đang đọc lịch tập ' + day.shortLabel + '!');
      });
    }
    if ($('copyDayPlanBtn')) {
      $('copyDayPlanBtn').addEventListener('click', async () => {
        const st = Store.getState();
        const day = st.weekPlan[st.selectedDayIndex] || st.weekPlan[0];
        if (!day) return;
        const lines = ['📅 GOOJODOQ AI Fit — ' + day.shortLabel + ': ' + day.title];
        day.exercises.forEach((x, i) => {
          lines.push((i + 1) + '. ' + x.name + ' (' + x.sets + '×' + Store.formatTarget(x) + ' • nghỉ ' + x.restSec + 's)');
        });
        const text = lines.join('\n');
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(text);
          } else {
            const ta = document.createElement('textarea');
            ta.value = text;
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            ta.remove();
          }
          if (Watch.vibratePhone) Watch.vibratePhone(30);
          showToast('📋 Đã sao chép giáo án ' + day.shortLabel + '!');
        } catch (e) {
          showToast('Không thể sao chép tự động.');
        }
      });
    }
    if (Watch.onShortcut) {
      Watch.onShortcut((action) => {
        if (action === 'workout') {
          switchTab('tab-workout');
          showToast('⚡ Sẵn sàng buổi tập hôm nay!');
        } else if (action === 'hr') {
          switchTab('tab-watch');
          showToast('♥ Đang kích hoạt đo nhịp tim trên FB058!');
        } else if (action === 'ai') {
          switchTab('tab-ai');
          showToast('✨ HLV AI sẵn sàng hỗ trợ!');
        }
      });
    }

    // Body Metrics & Fat-Loss Macro Tracker
    $('saveBodyMetricsBtn').addEventListener('click', () => {
      const w = parseFloat($('bodyWeightInput').value);
      const h = parseFloat($('bodyHeightInput').value);
      const waist = parseFloat($('bodyWaistInput').value) || 0;
      const age = Math.max(12, Math.min(90, parseInt($('bodyAgeInput').value, 10) || 25));
      const gender = $('bodyGenderSelect').value === 'female' ? 'female' : 'male';
      const targetWeight = $('bodyTargetWeightInput') ? (parseFloat($('bodyTargetWeightInput').value) || 0) : 0;
      if (!w || w < 30 || w > 200 || !h || h < 120 || h > 220) {
        showToast('Hãy nhập cân nặng (30–200kg) và chiều cao (120–220cm) hợp lệ nhé!');
        return;
      }
      const metrics = { weight: w, height: h, waist: waist, age: age, gender: gender, targetWeight: targetWeight, updatedAt: Date.now() };
      try { localStorage.setItem(BODY_METRICS_KEY, JSON.stringify(metrics)); } catch (e) { /* ignore */ }
      pushMetricSample(WEIGHT_HIST_KEY, w);
      renderBodyMetrics();
      if (Watch.syncUserInfoToWatch) {
        Watch.syncUserInfoToWatch(Math.round(h), Math.round(w), age, gender === 'female');
      }
      showToast('💾 Đã lưu ' + w + 'kg & đồng bộ thông số vào chip FB058!');
    });
    $('askAiBodyBtn').addEventListener('click', () => {
      const m = loadBodyMetrics();
      const prompt = m.weight
        ? ('Tôi đang nặng ' + m.weight + 'kg, cao ' + m.height + 'cm' + (m.waist ? (', vòng eo ' + m.waist + 'cm') : '') + '. Hãy tối ưu giáo án tập tại nhà và thực đơn giảm mỡ giữ cơ cho tôi!')
        : 'Hãy tư vấn cách tính calo thâm hụt và sắp xếp lịch tập tại nhà giảm mỡ tăng cơ cho tôi!';
      switchTab('tab-ai');
      sendChatPrompt(prompt);
    });

    // Pomodoro Focus Timer controls
    $('pomoModeSelect').addEventListener('change', () => {
      if (!pomoState.running) {
        resetPomodoro();
      }
    });
    $('pomoStartBtn').addEventListener('click', () => {
      if (pomoState.running) pausePomodoro();
      else startPomodoro();
    });
    $('pomoResetBtn').addEventListener('click', resetPomodoro);

    // Remote Camera Shutter via FB058
    $('openRemoteCameraBtn').addEventListener('click', openRemoteCamera);
    $('flipCamBtn').addEventListener('click', () => {
      camFacingMode = camFacingMode === 'environment' ? 'user' : 'environment';
      startRemoteCameraStream();
    });
    $('snapCamBtn').addEventListener('click', captureRemotePhoto);
    $('downloadCamPhotoBtn').addEventListener('click', () => {
      if (!lastCamDataUrl) return;
      const a = document.createElement('a');
      a.href = lastCamDataUrl;
      a.download = 'GOOJODOQ-FB058-' + Date.now() + '.jpg';
      document.body.appendChild(a);
      a.click();
      a.remove();
      showToast('⬇ Đã tải ảnh về máy!');
    });
    if (Watch.onCameraShutter) {
      Watch.onCameraShutter(() => {
        const modal = $('remoteCameraModal');
        if (modal && !modal.classList.contains('hidden')) {
          captureRemotePhoto();
        }
      });
    }
    if (Watch.onCameraClosed) {
      Watch.onCameraClosed(() => {
        const modal = $('remoteCameraModal');
        if (modal && !modal.classList.contains('hidden')) {
          closeModal('remoteCameraModal');
        }
      });
    }

    $('toggleLogsBtn').addEventListener('click', () => {
      logsExpanded = !logsExpanded;
      $('syncLogsList').classList.toggle('hidden', !logsExpanded);
      $('logsChevron').style.transform = logsExpanded ? 'rotate(180deg)' : 'rotate(0deg)';
      $('toggleLogsBtn').setAttribute('aria-expanded', String(logsExpanded));
    });

    // Zero-tap convenience gestures replacing hidden manual push buttons
    if ($('workoutWatchPreview')) {
      $('workoutWatchPreview').addEventListener('click', () => {
        if ($('repushCurrentBtn')) $('repushCurrentBtn').click();
      });
    }
    if ($('playerTip')) {
      $('playerTip').addEventListener('click', () => {
        if ($('speakTipBtn')) $('speakTipBtn').click();
      });
    }
    const sleepSummaryBox = document.querySelector('.sleep-summary-box');
    if (sleepSummaryBox) {
      sleepSummaryBox.addEventListener('click', () => {
        if (Watch.syncSleep) {
          Watch.syncSleep();
          iosHaptic(12);
          showToast('↻ Đang kéo dữ liệu giấc ngủ từ FB058...');
        }
      });
    }

    if ($('ex3dSpeedBtn')) {
      $('ex3dSpeedBtn').addEventListener('click', () => {
        modal3dSlow = !modal3dSlow;
        if (modal3dCtrl) modal3dCtrl.setSpeed(modal3dSlow ? 0.5 : 1.0);
        $('ex3dSpeedBtn').textContent = modal3dSlow ? '⚡ 1× Chuẩn' : '🐢 0.5× Chậm';
        iosHaptic(10);
      });
    }
    if ($('ex3dSpeakBtn')) {
      $('ex3dSpeakBtn').addEventListener('click', () => {
        if (currentModal3dTip) speakVi(currentModal3dTip);
        iosHaptic(10);
      });
    }
    // Live WatchSync subscriptions
    Watch.onStatus(() => {
      const ws = Watch.getStatus();
      const nowConnected = Boolean(ws.bleConnected);
      if (nowConnected && !wasBleConnected) {
        const bm = loadBodyMetrics();
        const p = Store.getState().profile || {};
        if (Watch.syncUserInfoToWatch && (bm.height || p.heightCm) && (bm.weight || p.weightKg)) {
          Watch.syncUserInfoToWatch(
            Math.round(Number(bm.height || p.heightCm || 170)),
            Math.round(Number(bm.weight || p.weightKg || 70)),
            Number(bm.age || p.age || 25),
            (bm.gender || p.gender) === 'female'
          );
        }
        const hm = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
        updateAutoSyncBadge('✓ Kết nối & đồng bộ ' + hm);
        scheduleAutoDayPush('ble_connect', 2800);
      }
      wasBleConnected = nowConnected;
      renderHeader();
      renderWatchMirrors();
      renderWatchTab();
      renderPrWall();
      renderDailyHabits();
    });
    Watch.onLog(() => {
      if (logsExpanded) renderWatchTab();
      else {
        const st = Store.getState();
        $('syncLogCount').textContent = (st.syncLogs || []).length + ' sự kiện';
      }
    });
  }

  // ==================== INIT ====================
  document.addEventListener('DOMContentLoaded', () => {
    applyAppTheme(loadAppTheme());
    bindEvents();
    checkEnvironmentNotice();
    registerServiceWorker();
    renderHeader();
    renderPlanTab();
    renderCheckinBar();
    renderFastingCard();
    renderPrWall();
    renderWorkoutTab();
    renderChat();
    renderWatchTab();
    applyPlanSubTab('today', true);
    applyWorkoutMode('plan', true);
    applyWatchFilter('health', true);
    syncAllIosIndicators(true);
    setTimeout(() => syncAllIosIndicators(true), 150);
    window.addEventListener('resize', () => syncAllIosIndicators(true));

    // iOS-style delegated micro-haptics for switches & accordions
    document.addEventListener('change', (e) => {
      if (e.target && e.target.matches('.switch input[type="checkbox"]')) {
        iosHaptic(14);
      }
    });
    document.addEventListener('click', (e) => {
      if (e.target && e.target.closest('.clean-details > summary')) {
        iosHaptic(10);
      }
    });

    // iOS horizontal swipe between main tabs
    const swipeSurface = document.querySelector('.app-main');
    if (swipeSurface) {
      let swX = 0;
      let swY = 0;
      let swT = 0;
      let swBlocked = false;
      swipeSurface.addEventListener('touchstart', (e) => {
        if (!e.touches || e.touches.length !== 1) {
          swBlocked = true;
          return;
        }
        const t = e.target;
        swBlocked = Boolean(
          document.querySelector('.modal-backdrop:not(.hidden)') ||
          (t && t.closest('input, select, textarea, svg, .chip-scroll, .watch-filter-bar, .day-strip, .modal-backdrop, .player-3d-stage, .modal-3d-stage'))
        );
        swX = e.touches[0].clientX;
        swY = e.touches[0].clientY;
        swT = Date.now();
      }, { passive: true });
      swipeSurface.addEventListener('touchend', (e) => {
        if (swBlocked || !e.changedTouches || !e.changedTouches.length) return;
        const dx = e.changedTouches[0].clientX - swX;
        const dy = e.changedTouches[0].clientY - swY;
        const dt = Date.now() - swT;
        if (Math.abs(dx) > 72 && Math.abs(dx) > Math.abs(dy) * 1.8 && dt < 450) {
          const curIdx = TAB_ORDER.indexOf(currentMainTab);
          const nextIdx = dx < 0 ? curIdx + 1 : curIdx - 1;
          if (nextIdx >= 0 && nextIdx < TAB_ORDER.length) {
            switchTab(TAB_ORDER[nextIdx]);
          }
        }
      }, { passive: true });
    }
    startReminderLoop();
    setInterval(() => {
      if (loadFastingState().active) renderFastingCard();
    }, 1000);

    // Update watch preview clocks every 30s
    setInterval(renderWatchMirrors, 30000);

    // Daily auto-push on a new calendar day (no manual taps needed!)
    const LAST_DAY_PUSH_KEY = 'goojodoq_ai_fit_last_day_push';
    function autoPushTodayIfNewDay() {
      const st = Store.getState();
      if (!st.profile.autoPushWatch) return;
      const ws = Watch.getStatus();
      if (ws.notifPermission !== 'granted' && !ws.bleConnected) return;
      const now = new Date();
      const todayKey = now.getFullYear() + '-' + (now.getMonth() + 1) + '-' + now.getDate();
      if (localStorage.getItem(LAST_DAY_PUSH_KEY) === todayKey) return;
      localStorage.setItem(LAST_DAY_PUSH_KEY, todayKey);
      const day = st.weekPlan[Store.getTodayDayIndex()];
      if (!day) return;
      Watch.pushToWatch({
        title: 'Hôm nay ' + day.shortLabel + ': ' + day.title,
        body: formatDayWatchList(day),
        header: 'LỊCH TẬP ' + day.shortLabel,
        screenTitle: day.title,
        line1: day.exercises.length + ' bài • Tự gửi ngày mới',
        line2: day.exercises[0] ? ('1. ' + shortenExName(day.exercises[0].name)) : 'Sẵn sàng tập',
        kind: 'workout'
      });
    }

    // OTA Auto-Update: notify watch after reload, check now, on tab focus, and every 45s
    consumePendingOtaNotice();
    checkAppUpdate(false);
    autoPushTodayIfNewDay();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        checkAppUpdate(false);
        autoPushTodayIfNewDay();
        const ws = Watch.getStatus();
        if (ws.bleConnected && Date.now() - lastFgWatchSyncAt > 10 * 60 * 1000 && Watch.syncAll) {
          lastFgWatchSyncAt = Date.now();
          Watch.syncAll();
          const hm = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
          updateAutoSyncBadge('✓ Tự đồng bộ ' + hm);
        }
      }
    });
    setInterval(() => checkAppUpdate(false), 45000);
  });
})();
