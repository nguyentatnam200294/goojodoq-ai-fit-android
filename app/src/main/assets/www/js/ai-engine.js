(function (global) {
  'use strict';

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function stripVietnamese(str) {
    return (str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D');
  }

  function normalizeText(str) {
    return stripVietnamese(str).toLowerCase().trim();
  }

  function formatDayWatchBody(day) {
    if (!day || !Array.isArray(day.exercises) || !day.exercises.length) {
      return 'Chưa có bài tập nào.';
    }
    return day.exercises.slice(0, 6).map((ex, idx) => {
      const cleanName = String(ex.name || '').replace(/\s*\([^)]*\)\s*/g, '').trim();
      const shortUnit = ex.type === 'time' ? (ex.target + 's') : String(ex.target);
      return (idx + 1) + '. ' + cleanName + ' ' + ex.sets + 'x' + shortUnit;
    }).join('\n');
  }

  function buildWatchDigest(version, level, dayTitle, firstEx, count, dayObj) {
    if (dayObj && Array.isArray(dayObj.exercises) && dayObj.exercises.length) {
      return formatDayWatchBody(dayObj);
    }
    const cleanTitle = (dayTitle || 'Tap hom nay').slice(0, 22);
    const firstPart = firstEx ? firstEx.name + ' ' + firstEx.sets + 'x' + firstEx.target : '';
    return cleanTitle + ' • ' + count + ' bai' + (firstPart ? '\n1. ' + firstPart : '');
  }

  function applyDurationTarget(day, durationMin, store) {
    if (day.isRest) return;
    let stats = store.estimateDayStats(day);
    // Trim exercises if way over target duration
    while (stats.totalMin > durationMin + 6 && day.exercises.length > 3) {
      day.exercises.pop();
      stats = store.estimateDayStats(day);
    }
    // Lower sets if still over
    if (stats.totalMin > durationMin + 4) {
      day.exercises.forEach((item) => {
        if (item.sets > 2) item.sets = Math.max(2, item.sets - 1);
      });
      stats = store.estimateDayStats(day);
    }
    // Add sets or rest tightening if way under
    if (stats.totalMin < durationMin - 8) {
      day.exercises.forEach((item) => {
        if (item.sets < 4) item.sets += 1;
      });
      stats = store.estimateDayStats(day);
    }
  }

  function replaceKneeUnsafe(plan, changes, store) {
    let swapped = 0;
    plan.forEach((day) => {
      day.exercises = day.exercises.map((item) => {
        const meta = store.getExerciseById(item.exerciseId);
        if (meta && meta.impact === 'high') {
          const fallbackId = meta.regressionId && store.getExerciseById(meta.regressionId) && store.getExerciseById(meta.regressionId).impact === 'low'
            ? meta.regressionId
            : (meta.group === 'hiit' ? 'march_fast' : meta.group === 'lower' ? 'squat_tempo' : 'burpee_mod');
          const fallback = store.getExerciseById(fallbackId);
          if (fallback) {
            swapped++;
            changes.push('Đổi "' + item.name + '" → "' + fallback.name + '" (êm gối)');
            return store.buildItem(fallback.id, {
              sets: item.sets,
              target: fallback.type === 'time' ? Math.max(30, fallback.baseRepsOrSec) : Math.max(8, fallback.baseRepsOrSec),
              restSec: item.restSec
            });
          }
        }
        return item;
      });
    });
    return swapped;
  }

  function adaptEquipment(plan, equipment, changes, store) {
    let count = 0;
    if (equipment === 'dumbbell') {
      const swaps = {
        pushup_std: 'db_floor_press',
        pushup_wide: 'db_floor_press',
        superman_pull: 'db_row_bent',
        pike_pushup: 'db_shoulder_press',
        squat_body: 'db_goblet_squat',
        squat_tempo: 'db_goblet_squat',
        glute_bridge: 'db_rdl',
        burpee_mod: 'db_thruster'
      };
      plan.forEach((day) => {
        if (day.isRest) return;
        day.exercises = day.exercises.map((item) => {
          const nextId = swaps[item.exerciseId];
          if (nextId && !day.exercises.some((x) => x.exerciseId === nextId)) {
            const nextMeta = store.getExerciseById(nextId);
            if (nextMeta) {
              count++;
              if (count <= 5) changes.push('Thêm tạ tay: "' + item.name + '" → "' + nextMeta.name + '"');
              return store.buildItem(nextId, { sets: item.sets, target: nextMeta.baseRepsOrSec, restSec: nextMeta.restSec });
            }
          }
          return item;
        });
      });
    } else if (equipment === 'band') {
      const swaps = {
        superman_pull: 'band_row',
        pushup_knee: 'band_chest_press',
        squat_body: 'band_squat'
      };
      plan.forEach((day) => {
        if (day.isRest) return;
        day.exercises = day.exercises.map((item) => {
          const nextId = swaps[item.exerciseId];
          if (nextId && !day.exercises.some((x) => x.exerciseId === nextId)) {
            const nextMeta = store.getExerciseById(nextId);
            if (nextMeta) {
              count++;
              changes.push('Thêm dây kháng lực: "' + item.name + '" → "' + nextMeta.name + '"');
              return store.buildItem(nextId, { sets: item.sets, target: nextMeta.baseRepsOrSec, restSec: nextMeta.restSec });
            }
          }
          return item;
        });
      });
    } else {
      // Bodyweight only: swap back dumbbell/band exercises
      plan.forEach((day) => {
        day.exercises = day.exercises.map((item) => {
          const meta = store.getExerciseById(item.exerciseId);
          if (meta && meta.equipment !== 'none') {
            const fbId = meta.regressionId || (meta.group === 'upper' ? 'pushup_std' : meta.group === 'lower' ? 'squat_tempo' : 'burpee_mod');
            const fb = store.getExerciseById(fbId);
            if (fb) {
              count++;
              changes.push('Chuyển về không dụng cụ: "' + item.name + '" → "' + fb.name + '"');
              return store.buildItem(fb.id, { sets: item.sets, target: fb.baseRepsOrSec, restSec: fb.restSec });
            }
          }
          return item;
        });
      });
    }
    return count;
  }

  function upgradePlanLocal(state, options) {
    const store = global.WorkoutStore;
    const opts = options || {};
    const reason = opts.reason || 'manual';
    const profile = state.profile;
    const newPlan = store.clonePlan(state.weekPlan);
    const changes = [];

    let newLevel = profile.level || 2;
    let direction = 'up';

    if (reason === 'rpe_hard') {
      direction = 'down';
      newLevel = clamp(newLevel - 1, 1, 10);
    } else if (reason === 'rpe_easy') {
      direction = 'up';
      newLevel = clamp(newLevel + 1, 1, 10);
    } else if (reason === 'rpe_ok') {
      direction = 'maintain_plus';
      newLevel = clamp(newLevel + (state.workoutLogs.length % 2 === 0 ? 1 : 0), 1, 10);
    } else if (reason === 'manual') {
      direction = 'up';
      newLevel = clamp(newLevel + 1, 1, 10);
    }

    const equip = opts.equipment || profile.equipment;
    const kneeSafe = typeof opts.kneeSafe === 'boolean' ? opts.kneeSafe : profile.kneeSafe;
    const durationMin = opts.durationMin || profile.durationMin;

    // 1. Respect knee safety
    if (kneeSafe) {
      replaceKneeUnsafe(newPlan, changes, store);
    }

    // 2. Adapt equipment if changed
    if (opts.equipment && opts.equipment !== profile.equipment) {
      adaptEquipment(newPlan, equip, changes, store);
    }

    // 3. Progress or regress exercises
    let progressedCount = 0;
    let repAdjustCount = 0;
    const maxProgPerUpgrade = direction === 'up' ? 3 : 1;

    newPlan.forEach((day) => {
      if (day.isRest) return;
      day.exercises = day.exercises.map((item) => {
        const meta = store.getExerciseById(item.exerciseId);
        if (!meta) return item;

        if (direction === 'up' || direction === 'maintain_plus') {
          const canProgress = meta.progressionId && progressedCount < maxProgPerUpgrade;
          const nextMeta = canProgress ? store.getExerciseById(meta.progressionId) : null;
          const equipOk = nextMeta && (nextMeta.equipment === 'none' || nextMeta.equipment === equip);
          const impactOk = nextMeta && (!kneeSafe || nextMeta.impact === 'low');
          const notDup = nextMeta && !day.exercises.some((x) => x.exerciseId === nextMeta.id);

          if (canProgress && nextMeta && equipOk && impactOk && notDup && (direction === 'up' || day.dayIndex === state.selectedDayIndex)) {
            progressedCount++;
            changes.push(day.shortLabel + ': Nâng "' + item.name + '" → "' + nextMeta.name + '"');
            return store.buildItem(nextMeta.id, {
              sets: clamp(item.sets, 3, 4),
              target: nextMeta.type === 'time' ? clamp(nextMeta.baseRepsOrSec, 25, 60) : clamp(nextMeta.baseRepsOrSec, 8, 22),
              restSec: clamp(nextMeta.restSec - (newLevel >= 6 ? 5 : 0), 25, 65)
            });
          }

          // Otherwise bump reps/time or sets slightly
          const nextItem = Object.assign({}, item);
          if (item.type === 'time') {
            if (item.target < 60) {
              nextItem.target += 5;
              repAdjustCount++;
            } else if (item.sets < 4) {
              nextItem.sets += 1;
              repAdjustCount++;
            }
          } else {
            if (item.target < 20) {
              nextItem.target += 2;
              repAdjustCount++;
            } else if (item.sets < 4) {
              nextItem.sets += 1;
              repAdjustCount++;
            }
          }
          if (nextItem.restSec > 30 && direction === 'up') {
            nextItem.restSec -= 5;
          }
          return nextItem;
        } else if (direction === 'down') {
          const prevMeta = meta.regressionId ? store.getExerciseById(meta.regressionId) : null;
          if (prevMeta && progressedCount < 2 && !day.exercises.some((x) => x.exerciseId === prevMeta.id)) {
            progressedCount++;
            changes.push(day.shortLabel + ': Hạ nhẹ "' + item.name + '" → "' + prevMeta.name + '"');
            return store.buildItem(prevMeta.id, {
              sets: clamp(item.sets - 0, 2, 3),
              target: prevMeta.baseRepsOrSec,
              restSec: clamp(prevMeta.restSec + 10, 35, 65)
            });
          }
          const nextItem = Object.assign({}, item);
          if (item.type === 'time') {
            nextItem.target = Math.max(20, item.target - 5);
          } else {
            nextItem.target = Math.max(6, item.target - 2);
          }
          nextItem.restSec = clamp(item.restSec + 5, 30, 70);
          repAdjustCount++;
          return nextItem;
        }
        return item;
      });

      applyDurationTarget(day, durationMin, store);
    });

    if (repAdjustCount > 0) {
      if (direction === 'up') {
        changes.push('Tăng thêm +2 lần (hoặc +5 giây) & rút ngắn 5s nghỉ ở ' + repAdjustCount + ' bài');
      } else if (direction === 'maintain_plus') {
        changes.push('Tinh chỉnh tăng nhẹ khối lượng ở ' + repAdjustCount + ' bài để cơ thích nghi tốt hơn');
      } else if (direction === 'down') {
        changes.push('Giảm nhẹ khối lượng & tăng +5s nghỉ ở ' + repAdjustCount + ' bài để tránh quá sức');
      }
    }

    if (changes.length === 0) {
      changes.push('Tối ưu lại thứ tự bài tập & thời lượng ~' + durationMin + ' phút/buổi');
    }

    const nextVersion = (state.planVersion || 1) + 1;
    const todayDay = newPlan[state.selectedDayIndex] || newPlan[0];
    const summaryMap = {
      manual: 'AI đã nâng cấp giáo án lên Cấp ' + newLevel + ' (AI v' + nextVersion + ') để tăng tốc đốt mỡ & phát triển cơ.',
      rpe_easy: 'Buổi trước khá nhẹ với bạn! AI tự tăng lên Cấp ' + newLevel + ' (AI v' + nextVersion + ') để kích thích cơ tốt hơn.',
      rpe_ok: 'Bạn đang theo đúng nhịp! AI tinh chỉnh nhẹ sang AI v' + nextVersion + ' (Cấp ' + newLevel + ') giúp tiến bộ bền vững.',
      rpe_hard: 'Buổi trước khá nặng. AI đã hạ nhịp hợp lý về Cấp ' + newLevel + ' (AI v' + nextVersion + ') để giữ form chuẩn và hồi phục.',
      goal_change: 'Đã cập nhật giáo án theo thiết lập mới của bạn (AI v' + nextVersion + ', ~' + durationMin + ' phút/buổi).'
    };

    const watchDigest = buildWatchDigest(
      nextVersion,
      newLevel,
      todayDay.title,
      todayDay.exercises[0],
      todayDay.exercises.length,
      todayDay
    );

    return {
      newPlan: newPlan,
      newLevel: newLevel,
      newVersion: nextVersion,
      summary: summaryMap[reason] || summaryMap.manual,
      changes: changes,
      watchDigest: watchDigest,
      nextProfilePatch: {
        level: newLevel,
        equipment: equip,
        kneeSafe: kneeSafe,
        durationMin: durationMin
      }
    };
  }

  function handleChatLocal(prompt, state, healthCtx) {
    const store = global.WorkoutStore;
    const text = normalizeText(prompt);
    const hc = healthCtx || null;

    if (hc && /(suc khoe|danh gia|hom nay the nao|chi so|nhip tim|giac ngu|spo2)/.test(text)) {
      const hrStr = hc.heartRate ? (hc.heartRate + ' BPM') : 'chưa đo';
      const spStr = hc.spo2 ? (hc.spo2 + '%') : 'chưa đo';
      const sleepStr = hc.sleepTotalMin > 0
        ? (Math.floor(hc.sleepTotalMin / 60) + 'g' + (hc.sleepTotalMin % 60) + 'p')
        : 'chưa đồng bộ';
      const kcalStr = (hc.kcalEaten || 0) + '/' + (hc.kcalTarget || 1800) + ' kcal';
      const proStr = (hc.proteinEaten || 0) + '/' + (hc.proteinTarget || 120) + 'g đạm';
      const waterStr = (hc.waterMl || 0) + '/' + (hc.waterTargetMl || 2500) + ' ml';
      const moodMap = { great: '🔥 Sung sức', ok: '🙂 Bình thường', tired: '😮‍💨 Hơi mệt', sore: '🤕 Đau mỏi' };
      const moodStr = hc.energyMood ? (moodMap[hc.energyMood] || '🙂 Bình thường') : 'chưa check-in';
      const readyStr = (typeof hc.readinessScore === 'number' && hc.readinessScore > 0) ? (hc.readinessScore + '/100') : '--';
      const fastStr = hc.fastingActive
        ? (Number(hc.fastingElapsedHrs || 0).toFixed(1) + '/' + (hc.fastingTargetHrs || 16) + 'h')
        : 'chưa bật';
      let tip = 'Giữ nhịp vận động đều và ngủ trước 23:00 để đốt mỡ tối ưu!';
      if (hc.energyMood === 'tired' || hc.energyMood === 'sore') {
        tip = 'Hôm nay cơ thể đang mệt/đau mỏi — ưu tiên giảm tải, tập giãn cơ 15 phút và ngủ sớm nhé!';
      } else if (hc.sleepTotalMin > 0 && hc.sleepTotalMin < 360) {
        tip = 'Hôm nay ngủ ít — ưu tiên tập nhẹ, giãn cơ và uống đủ nước nhé!';
      } else if (hc.steps >= 8000) {
        tip = 'Quá đỉnh! Bạn đã đạt mục tiêu bước chân hôm nay — tối nay nghỉ ngơi thật tốt.';
      } else if (hc.waterMl < (hc.waterTargetMl || 2500) * 0.5) {
        tip = 'Bạn mới uống hơi ít nước — nhớ bù thêm 1–2 ly ngay nhé!';
      }
      return {
        reply: '**🩺 Đánh giá nhanh sức khỏe hôm nay (từ FB058):**\n' +
          '• Điểm Sẵn Sàng: **' + readyStr + '** • Thể trạng: **' + moodStr + '**\n' +
          '• Bước chân: **' + Number(hc.steps || 0).toLocaleString('vi-VN') + ' bước**\n' +
          '• Nhịp tim: **' + hrStr + '** • SpO₂: **' + spStr + '**\n' +
          '• Giấc ngủ đêm qua: **' + sleepStr + '**\n' +
          '• Dinh dưỡng: **' + kcalStr + '** • **' + proStr + '**\n' +
          '• Nước uống: **' + waterStr + '** • Nhịn ăn: **' + fastStr + '**\n\n' +
          '💡 *Lời khuyên:* ' + tip,
        upgrade: null,
        usedRemote: false
      };
    }

    if (hc && /(bua toi|an gi|thuc don|dinh duong|goi y bua|protein|dam)/.test(text)) {
      const remKcal = Math.max(0, (hc.kcalTarget || 1800) - (hc.kcalEaten || 0));
      const remPro = Math.max(0, (hc.proteinTarget || 120) - (hc.proteinEaten || 0));
      const suggestion = remPro >= 30
        ? '• **180g ức gà áp chảo / cá hấp** (~300 kcal, 45g đạm)\n• **1 bát rau luộc + dưa leo** (~60 kcal)\n• **½ chén cơm gạo lứt** (~110 kcal) nếu còn dư calo'
        : '• **2 quả trứng luộc + salad cá ngừ** (~280 kcal, 28g đạm)\n• **1 hộp sữa chua Hy Lạp ít đường** (~120 kcal, 10g đạm)';
      return {
        reply: '**🍽 Gợi ý bữa tối giảm mỡ giữ cơ:**\n' +
          'Hôm nay bạn còn lại khoảng **' + remKcal + ' kcal** và **' + remPro + 'g đạm**.\n\n' +
          suggestion + '\n\n💧 *Uống thêm 1 ly nước ấm trước khi ăn 20 phút giúp no lâu hơn!*',
        upgrade: null,
        usedRemote: false
      };
    }

    if (/(nhin an|16:8|14:10|18:6|fasting|nhin doi)/.test(text)) {
      const fStatus = (hc && hc.fastingActive)
        ? ('Bạn đang nhịn ăn được **' + Number(hc.fastingElapsedHrs || 0).toFixed(1) + ' / ' + (hc.fastingTargetHrs || 16) + ' giờ**.')
        : 'Hiện bạn chưa bật đồng hồ nhịn ăn — có thể bật ở **Tab Giáo Án → Dinh dưỡng → ⏳ Nhịn ăn gián đoạn**.';
      return {
        reply: '**⏳ Chiến lược tập tại nhà khi nhịn ăn gián đoạn (16:8):**\n' +
          fStatus + '\n\n' +
          '• **Giờ 12–16 (đốt mỡ tối ưu):** Rất hợp đi bộ nhanh hoặc cardio nhẹ nhàng (nhịp tim 115–135 BPM trên FB058).\n' +
          '• **Sát giờ ăn (giờ 15–16):** Tập bài tăng cơ chính (hít đất, squat, bụng) rồi ăn ngay bữa đầu tiên **giàu đạm (30–45g protein)** để giữ cơ tối đa.\n' +
          '• **Lưu ý:** Uống đủ nước lọc + chút điện giải / muối hồng, dừng ngay nếu thấy chóng mặt.',
        upgrade: null,
        usedRemote: false
      };
    }
    const changes = [];
    let newPlan = store.clonePlan(state.weekPlan);
    let newLevel = state.profile.level || 2;
    let equipment = state.profile.equipment;
    let kneeSafe = state.profile.kneeSafe;
    let durationMin = state.profile.durationMin;
    let handled = false;
    let reply = '';

    // Smart injury / curriculum builder via chat (v4.3.0)
    if (/(dau tay|dau vai|co tay|dau lung|dau co|vai gay|lap giao trinh|tao giao trinh)/.test(text) && store.generateSmartCurriculum) {
      const p = state.profile || {};
      const nextInj = Array.isArray(p.injuries) ? p.injuries.slice() : [];
      const addInj = (k) => { if (nextInj.indexOf(k) < 0) nextInj.push(k); };
      if (/(dau tay|dau vai|co tay)/.test(text)) addInj('arm');
      if (/(dau lung)/.test(text)) addInj('back');
      if (/(dau co|vai gay)/.test(text)) addInj('neck');
      if (/(dau goi|dau chan|goi)/.test(text)) addInj('leg');
      const curRes = store.generateSmartCurriculum({
        weightKg: p.weightKg || 70,
        heightCm: p.heightCm || 170,
        targetWeightKg: p.targetWeightKg || 65,
        age: p.age || 25,
        gender: p.gender || 'male',
        pushupMax: p.pushupMax || 12,
        injuries: nextInj,
        goal: p.goal || 'recomp',
        daysPerWeek: p.daysPerWeek || 5,
        durationMin: p.durationMin || 25,
        equipment: p.equipment || 'none'
      }, state.planVersion);
      return {
        reply: '**🧬 Đã lập lại Giáo Trình Chuẩn cá nhân (AI v' + curRes.newVersion + '):**\n' +
          curRes.changes.map((c) => '• ' + c).join('\n') +
          '\n\nBấm nút **Áp dụng & Đẩy lên đồng hồ** bên dưới để lưu và đồng bộ lên FB058!',
        upgrade: curRes,
        usedRemote: false
      };
    }

    // Parse minutes request (e.g., "15 phut", "20p", "35 phut")
    const minMatch = text.match(/(\d{1,2})\s*(phut|p\b|min)/);
    if (minMatch) {
      const requestedMin = clamp(parseInt(minMatch[1], 10), 10, 60);
      durationMin = requestedMin;
      newPlan.forEach((day) => applyDurationTarget(day, requestedMin, store));
      changes.push('Điều chỉnh thời lượng các buổi tập về khoảng ' + requestedMin + ' phút');
      reply = 'Mình đã sắp xếp lại giáo án gọn trong khoảng **' + requestedMin + ' phút/buổi** để bạn tập đều mà vẫn đủ đốt mỡ, giữ cơ.';
      handled = true;
    }

    // Knee safe / low impact
    if (/(dau goi|goi|khong nhay|nhay|em goi|it tac dong)/.test(text)) {
      kneeSafe = true;
      const swapped = replaceKneeUnsafe(newPlan, changes, store);
      if (!swapped) changes.push('Đã bật chế độ bảo vệ khớp gối (toàn bộ bài không bật nhảy)');
      reply = 'Mình đã bật chế độ **Bảo vệ khớp gối** và loại bỏ các bài bật nhảy mạnh, thay bằng bài cường độ tương đương nhưng êm khớp hơn.';
      handled = true;
    }

    // Equipment switch
    if (/(ta tay|co ta|dumbbell|dung cu)/.test(text)) {
      equipment = 'dumbbell';
      adaptEquipment(newPlan, 'dumbbell', changes, store);
      reply = 'Đã chuyển giáo án sang chế độ **Tập tại nhà với Tạ tay** giúp tăng cơ ngực, lưng, vai và đùi nhanh hơn.';
      handled = true;
    } else if (/(day khang luc|day chun|band)/.test(text)) {
      equipment = 'band';
      adaptEquipment(newPlan, 'band', changes, store);
      reply = 'Đã cập nhật các bài tập kết hợp **Dây kháng lực** tại nhà để tăng độ siết cơ.';
      handled = true;
    } else if (/(khong dung cu|tay khong|chi bodyweight)/.test(text)) {
      equipment = 'none';
      adaptEquipment(newPlan, 'none', changes, store);
      reply = 'Đã đưa giáo án về chế độ **Không dụng cụ (Bodyweight)** gọn nhẹ tại nhà.';
      handled = true;
    }

    // Focus muscles
    const todayDay = newPlan[state.selectedDayIndex] || newPlan[0];
    if (/(bung|core|eo|mo bung)/.test(text)) {
      const candidates = ['mountain_climber', 'bicycle_crunch', 'leg_raise', 'hollow_hold'];
      let added = 0;
      candidates.forEach((id) => {
        if (added < 2 && !todayDay.exercises.some((x) => x.exerciseId === id)) {
          const item = store.buildItem(id);
          if (item) {
            todayDay.exercises.push(item);
            changes.push('Thêm bài vào ' + todayDay.shortLabel + ': "' + item.name + '"');
            added++;
          }
        }
      });
      reply = 'Mình đã bổ sung thêm các bài **siết bụng & đốt mỡ eo sâu** vào lịch **' + todayDay.shortLabel + ' (' + todayDay.title + ')**.';
      handled = true;
    } else if (/(nguc|tay|vai|than tren)/.test(text)) {
      const candidateId = equipment === 'dumbbell' ? 'db_floor_press' : 'pushup_wide';
      if (!todayDay.exercises.some((x) => x.exerciseId === candidateId)) {
        const item = store.buildItem(candidateId);
        if (item) {
          todayDay.exercises.unshift(item);
          changes.push('Ưu tiên bài vào ' + todayDay.shortLabel + ': "' + item.name + '"');
        }
      }
      reply = 'Đã đẩy bài **ngực – tay – vai** lên đầu buổi **' + todayDay.shortLabel + '** để ưu tiên tăng cơ khi bạn còn sung sức nhất.';
      handled = true;
    } else if (/(chan|mong|dui)/.test(text)) {
      const candidateId = equipment === 'dumbbell' ? 'db_goblet_squat' : (kneeSafe ? 'glute_bridge_single' : 'squat_jump');
      if (!todayDay.exercises.some((x) => x.exerciseId === candidateId)) {
        const item = store.buildItem(candidateId);
        if (item) {
          todayDay.exercises.unshift(item);
          changes.push('Ưu tiên bài vào ' + todayDay.shortLabel + ': "' + item.name + '"');
        }
      }
      reply = 'Đã thêm điểm nhấn **chân & mông** vào buổi **' + todayDay.shortLabel + '** — nhóm cơ lớn nhất giúp đốt calo mạnh!';
      handled = true;
    }

    // Difficulty up / down
    if (/(nang|kho hon|tang cap|tang do kho|manh hon|dot mo hon|cardio|hiit)/.test(text)) {
      const up = upgradePlanLocal(
        Object.assign({}, state, {
          weekPlan: newPlan,
          profile: Object.assign({}, state.profile, { level: newLevel, equipment: equipment, kneeSafe: kneeSafe, durationMin: durationMin })
        }),
        { reason: 'manual', equipment: equipment, kneeSafe: kneeSafe, durationMin: durationMin }
      );
      return {
        reply: (reply ? reply + '\n\n' : '') + up.summary,
        upgrade: up,
        usedRemote: false
      };
    }

    if (/(nhe hon|giam|met|dau moi|de hon|moi tap)/.test(text)) {
      const down = upgradePlanLocal(
        Object.assign({}, state, {
          weekPlan: newPlan,
          profile: Object.assign({}, state.profile, { level: newLevel, equipment: equipment, kneeSafe: kneeSafe, durationMin: durationMin })
        }),
        { reason: 'rpe_hard', equipment: equipment, kneeSafe: kneeSafe, durationMin: durationMin }
      );
      return {
        reply: (reply ? reply + '\n\n' : '') + down.summary,
        upgrade: down,
        usedRemote: false
      };
    }

    if (/(tao lai|tuan moi|reset)/.test(text)) {
      const fresh = store.clonePlan(state.weekPlan);
      const up = upgradePlanLocal(Object.assign({}, state, { weekPlan: fresh }), { reason: 'rpe_ok' });
      return {
        reply: 'Mình đã làm mới và tối ưu lại lộ trình tuần này lên **AI v' + up.newVersion + '** để đỡ nhàm chán!',
        upgrade: up,
        usedRemote: false
      };
    }

    if (handled) {
      const nextVersion = (state.planVersion || 1) + 1;
      const watchDigest = buildWatchDigest(nextVersion, newLevel, todayDay.title, todayDay.exercises[0], todayDay.exercises.length);
      return {
        reply: reply,
        upgrade: {
          newPlan: newPlan,
          newLevel: newLevel,
          newVersion: nextVersion,
          summary: reply.replace(/\*\*/g, ''),
          changes: changes,
          watchDigest: watchDigest,
          nextProfilePatch: { level: newLevel, equipment: equipment, kneeSafe: kneeSafe, durationMin: durationMin }
        },
        usedRemote: false
      };
    }

    return {
      reply: 'Mình đã ghi nhận yêu cầu của bạn! Hiện bạn có thể thử các lệnh nhanh như:\n• *"Nâng độ khó +1 cấp"*\n• *"Đau gối, đổi bài không nhảy"*\n• *"Rút gọn còn 15 phút"*\n• *"Tăng bài bụng & ngực"*\n• *"Chuyển sang tập có tạ tay"*\n\nHoặc dán Gemini API Key trong tab **Đồng Hồ** để trò chuyện AI tự do không giới hạn.',
      upgrade: null,
      usedRemote: false
    };
  }

  const GEMINI_MODELS = {
    'gemini-2.5-flash': 'Gemini 2.5 Flash',
    'gemini-2.5-pro': 'Gemini 2.5 Pro',
    'gemini-2.5-flash-lite': 'Gemini 2.5 Flash-Lite'
  };

  const AI_PERSONAS = {
    balanced: 'Phong cách chuyên gia thực tế: ngắn gọn, rõ ràng, sát thực tế tập tại nhà.',
    strict: 'Phong cách HLV kỷ luật cao: thẳng thắn, thúc đẩy mạnh mẽ, không viện cớ.',
    gentle: 'Phong cách nhẹ nhàng động viên: ân cần, phù hợp người mới hoặc đang phục hồi.'
  };

  function stripJsonFences(text) {
    return String(text || '')
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
  }

  function buildGeminiProPrompt(userQuestion, state, healthCtx) {
    const p = (state && state.profile) || {};
    const hc = healthCtx || {};
    const w = Number(hc.weight || p.weightKg || 70);
    const h = Number(p.heightCm || 170);
    const tw = Number(p.targetWeightKg || 65);
    const hm = h / 100;
    const bmi = hm > 0 ? (w / (hm * hm)).toFixed(1) : '--';
    const injList = Array.isArray(p.injuries) && p.injuries.length ? p.injuries.join(', ') : 'Không đau (bình thường)';
    const todayDay = state && state.weekPlan ? (state.weekPlan[state.selectedDayIndex] || state.weekPlan[0]) : null;
    const weekLines = (state && Array.isArray(state.weekPlan))
      ? state.weekPlan.map((d) => '- ' + d.shortLabel + ': ' + d.title + ' (' + (d.exercises || []).length + ' bài)').join('\n')
      : '';
    const todayEx = todayDay && Array.isArray(todayDay.exercises)
      ? todayDay.exercises.map((x) => '  • ' + x.name + ' (' + x.sets + 'x' + x.target + (x.type === 'time' ? 's' : '') + ')').join('\n')
      : '';
    const q = (userQuestion || '').trim() || 'Hãy phân tích toàn diện thể trạng, dữ liệu đồng hồ FB058, dinh dưỡng và tối ưu lịch tập + thực đơn hôm nay giúp tôi giảm mỡ giữ cơ an toàn.';

    return [
      'Hãy đóng vai HLV thể hình & dinh dưỡng cá nhân tại nhà cho tôi (tôi đang dùng đồng hồ GOOJODOQ FB058).',
      '',
      '📋 HỒ SƠ CÁ NHÂN:',
      '- Cân nặng: ' + w + ' kg | Chiều cao: ' + h + ' cm | BMI: ' + bmi + ' | Mục tiêu: ' + tw + ' kg',
      '- Mục tiêu tập: ' + (p.goal || 'recomp') + ' | Cấp độ: ' + (p.level || 2) + ' | Chống đẩy tối đa: ' + (p.pushupMax || 12) + ' cái/hiệp',
      '- Tình trạng / vùng đau: ' + injList + ' | Dụng cụ: ' + (p.equipment || 'none') + ' | Thời lượng: ' + (p.durationMin || 25) + ' phút/buổi',
      '',
      '⌚ DỮ LIỆU ĐỒNG HỒ FB058 & DINH DƯỠNG HÔM NAY:',
      '- Nhịp tim: ' + (hc.heartRate || '--') + ' BPM | SpO₂: ' + (hc.spo2 || '--') + '% | Bước chân: ' + (hc.steps || 0),
      '- Giấc ngủ: ' + (hc.sleepTotalMin ? (Math.round(hc.sleepTotalMin / 60 * 10) / 10 + ' giờ') : '--') + ' | Điểm sẵn sàng: ' + (hc.readinessScore || '--') + '/100',
      '- Calo đã ăn: ' + (hc.kcalEaten || 0) + '/' + (hc.kcalTarget || 0) + ' kcal | Đạm: ' + (hc.proteinEaten || 0) + '/' + (hc.proteinTarget || 0) + 'g | Nước: ' + (hc.waterMl || 0) + '/' + (hc.waterTargetMl || 0) + ' ml',
      '',
      '📅 GIÁO ÁN HÔM NAY (' + (todayDay ? (todayDay.shortLabel + ' - ' + todayDay.title) : '') + '):',
      todayEx,
      '',
      '🗓 LỊCH TUẦN:',
      weekLines,
      '',
      '❓ CÂU HỎI CỦA TÔI:',
      q
    ].join('\n');
  }

  async function testGeminiConnection(apiKey, modelId) {
    const key = String(apiKey || '').trim();
    if (!key) return { ok: false, status: 0, error: 'Vui lòng dán API Key (AIza...) trước khi kiểm tra.' };
    const model = GEMINI_MODELS[modelId] ? modelId : 'gemini-2.5-flash';
    const t0 = Date.now();
    try {
      const resp = await fetch(
        'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(key),
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: 'Trả lời đúng 1 chữ: OK' }] }],
            generationConfig: { maxOutputTokens: 16 }
          })
        }
      );
      const latencyMs = Date.now() - t0;
      if (!resp.ok) {
        let msg = 'HTTP ' + resp.status;
        if (resp.status === 400 || resp.status === 401 || resp.status === 403) {
          msg = 'API Key không hợp lệ hoặc chưa bật quyền Gemini API (HTTP ' + resp.status + ').';
        } else if (resp.status === 429) {
          msg = 'Model đang chạm giới hạn tạm thời (HTTP 429). Hãy thử lại sau hoặc chọn Gemini 2.5 Flash.';
        } else if (resp.status === 404) {
          msg = 'Không tìm thấy model ' + model + ' trên key này (HTTP 404). Hãy chọn Gemini 2.5 Flash.';
        }
        return { ok: false, status: resp.status, error: msg };
      }
      return { ok: true, latencyMs: latencyMs, model: GEMINI_MODELS[model] || model };
    } catch (err) {
      return { ok: false, status: 0, error: 'Lỗi mạng: ' + (err && err.message ? err.message : 'không thể kết nối') };
    }
  }

  async function callGeminiCoach(prompt, state, healthCtx, imageAttachment) {
    const store = global.WorkoutStore;
    const apiKey = (state.profile.geminiApiKey || '').trim();
    const hasImage = Boolean(imageAttachment && imageAttachment.base64);
    if (!apiKey) {
      if (hasImage) {
        return {
          reply: '📷 Để **quét ảnh món ăn / ước tính Calo & Đạm** trực tiếp bằng Gemini Vision, bạn bấm nút **⚙ Gemini** ở góc trên và dán API Key miễn phí từ Google AI Studio nhé (mất ~30 giây, dùng chính tài khoản Google Pro của bạn)!',
          upgrade: null,
          detectedMeal: null,
          usedRemote: false,
          modelUsed: null
        };
      }
      return handleChatLocal(prompt, state, healthCtx);
    }

    const allowedList = store.EXERCISE_LIBRARY.map((e) => ({
      id: e.id,
      name: e.name,
      group: e.group,
      equipment: e.equipment,
      impact: e.impact,
      type: e.type
    }));

    const currentCompact = state.weekPlan.map((d) => ({
      dayIndex: d.dayIndex,
      shortLabel: d.shortLabel,
      title: d.title,
      isRest: d.isRest,
      exercises: d.exercises.map((x) => ({
        exerciseId: x.exerciseId,
        sets: x.sets,
        target: x.target,
        restSec: x.restSec
      }))
    }));

    const personaText = AI_PERSONAS[state.profile.aiPersona] || AI_PERSONAS.balanced;
    const sysPrompt =
      'Bạn là HLV AI cá nhân cho đồng hồ GOOJODOQ FB058 (màn hình 240x296). ' +
      personaText + ' ' +
      'Mục tiêu người dùng: Giảm mỡ, tăng cơ tại nhà. ' +
      'Trả về DUY NHẤT JSON hợp lệ (không markdown) theo schema: ' +
      '{"reply":"Chuỗi tiếng Việt ngắn gọn thân thiện","shouldUpdate":false,"newLevel":3,"changes":[],"updatedDays":[{"dayIndex":0,"title":"...","exercises":[{"exerciseId":"id trong danh sách","sets":3,"target":12,"restSec":45}]}],"detectedMeal":null}. ' +
      'Nếu người dùng gửi ảnh bữa ăn hoặc hỏi ước tính calo 1 món ăn cụ thể, đặt "detectedMeal":{"name":"Tên món ngắn gọn","kcal":450,"protein":35} (còn lại để null). ' +
      'Chỉ đặt "shouldUpdate":true và điền "updatedDays" khi người dùng thực sự muốn sửa lịch tập. ' +
      'Chỉ dùng exerciseId có trong danh sách sau: ' + JSON.stringify(allowedList) + '. ' +
      'Giáo án hiện tại: ' + JSON.stringify(currentCompact) + '. ' +
      'Hồ sơ: ' + JSON.stringify({
        level: state.profile.level,
        goal: state.profile.goal,
        weightKg: state.profile.weightKg,
        heightCm: state.profile.heightCm,
        targetWeightKg: state.profile.targetWeightKg,
        pushupMax: state.profile.pushupMax,
        injuries: state.profile.injuries || [],
        daysPerWeek: state.profile.daysPerWeek,
        equipment: state.profile.equipment,
        durationMin: state.profile.durationMin,
        kneeSafe: state.profile.kneeSafe
      }) + (healthCtx ? ('. Dữ liệu sức khỏe thực tế từ đồng hồ FB058: ' + JSON.stringify(healthCtx)) : '');

    // Build multi-turn memory (last 8 messages excluding the just-appended current user prompt)
    const contents = [];
    const historySrc = Array.isArray(state.chatMessages) ? state.chatMessages.slice() : [];
    if (historySrc.length && historySrc[historySrc.length - 1].role === 'user') {
      const lastTxt = String(historySrc[historySrc.length - 1].text || '').trim();
      if (lastTxt === String(prompt || '').trim() || (hasImage && historySrc[historySrc.length - 1].imageThumb)) {
        historySrc.pop();
      }
    }
    historySrc.slice(-8).forEach((m) => {
      const t = String(m.text || '').trim().slice(0, 600);
      if (!t) return;
      contents.push({
        role: m.role === 'user' ? 'user' : 'model',
        parts: [{ text: t }]
      });
    });

    const userParts = [{ text: (prompt || '').trim() || 'Hãy phân tích ảnh này giúp tôi (nếu là món ăn hãy ước tính calo & đạm).' }];
    if (hasImage) {
      userParts.push({
        inline_data: {
          mime_type: imageAttachment.mimeType || 'image/jpeg',
          data: imageAttachment.base64
        }
      });
    }
    contents.push({ role: 'user', parts: userParts });

    const requestedModel = GEMINI_MODELS[state.profile.geminiModel] ? state.profile.geminiModel : 'gemini-2.5-flash';
    const requestBody = JSON.stringify({
      system_instruction: { parts: [{ text: sysPrompt }] },
      contents: contents,
      generationConfig: {
        temperature: 0.45,
        responseMimeType: 'application/json'
      }
    });

    const doFetch = async (modelId) => {
      return fetch(
        'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(modelId) + ':generateContent?key=' + encodeURIComponent(apiKey),
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: requestBody
        }
      );
    };

    try {
      let activeModel = requestedModel;
      let resp = await doFetch(activeModel);
      if (!resp.ok && activeModel !== 'gemini-2.5-flash' && (resp.status === 429 || resp.status === 404 || resp.status === 503)) {
        activeModel = 'gemini-2.5-flash';
        resp = await doFetch(activeModel);
      }

      if (!resp.ok) {
        throw new Error('HTTP ' + resp.status);
      }

      const data = await resp.json();
      const rawText = data && data.candidates && data.candidates[0] && data.candidates[0].content &&
        data.candidates[0].content.parts && data.candidates[0].content.parts[0] && data.candidates[0].content.parts[0].text;
      if (!rawText) throw new Error('Empty AI response');

      const parsed = JSON.parse(stripJsonFences(rawText));
      const detectedMeal = (parsed.detectedMeal && parsed.detectedMeal.name && Number(parsed.detectedMeal.kcal) > 0)
        ? {
            name: String(parsed.detectedMeal.name).slice(0, 60),
            kcal: Math.round(clamp(Number(parsed.detectedMeal.kcal), 10, 4000)),
            protein: Math.round(clamp(Number(parsed.detectedMeal.protein) || 0, 0, 300))
          }
        : null;
      const modelLabel = GEMINI_MODELS[activeModel] || activeModel;

      if (!parsed.shouldUpdate || !Array.isArray(parsed.updatedDays) || !parsed.updatedDays.length) {
        return {
          reply: parsed.reply || 'Mình đã nhận câu hỏi của bạn.',
          upgrade: null,
          detectedMeal: detectedMeal,
          usedRemote: true,
          modelUsed: modelLabel
        };
      }

      const newPlan = store.clonePlan(state.weekPlan);
      parsed.updatedDays.forEach((ud) => {
        const idx = clamp(Number(ud.dayIndex), 0, 6);
        if (!newPlan[idx] || !Array.isArray(ud.exercises)) return;
        const rebuilt = ud.exercises
          .filter((x) => store.getExerciseById(x.exerciseId))
          .map((x) => store.buildItem(x.exerciseId, {
            sets: clamp(Number(x.sets) || 3, 1, 6),
            target: clamp(Number(x.target) || 12, 5, 90),
            restSec: clamp(Number(x.restSec) || 40, 10, 120)
          }))
          .filter(Boolean);
        if (rebuilt.length) {
          newPlan[idx].exercises = rebuilt;
          if (ud.title) newPlan[idx].title = String(ud.title).slice(0, 40);
        }
      });

      const newLevel = clamp(Number(parsed.newLevel) || state.profile.level, 1, 10);
      const nextVersion = (state.planVersion || 1) + 1;
      const todayDay = newPlan[state.selectedDayIndex] || newPlan[0];
      const changes = Array.isArray(parsed.changes) && parsed.changes.length
        ? parsed.changes.slice(0, 8)
        : ['Cập nhật giáo án theo yêu cầu trực tiếp từ ' + modelLabel];

      return {
        reply: parsed.reply || (modelLabel + ' đã cập nhật giáo án riêng cho bạn!'),
        upgrade: {
          newPlan: newPlan,
          newLevel: newLevel,
          newVersion: nextVersion,
          summary: parsed.reply || (modelLabel + ' nâng cấp lên AI v' + nextVersion),
          changes: changes,
          watchDigest: buildWatchDigest(nextVersion, newLevel, todayDay.title, todayDay.exercises[0], todayDay.exercises.length),
          nextProfilePatch: { level: newLevel }
        },
        detectedMeal: detectedMeal,
        usedRemote: true,
        modelUsed: modelLabel
      };
    } catch (err) {
      const local = handleChatLocal(prompt, state, healthCtx);
      local.reply = local.reply + '\n\n_(Không gọi được Gemini API: ' + err.message + ' — tạm dùng AI nội bộ)_';
      local.usedRemote = false;
      local.detectedMeal = null;
      local.modelUsed = null;
      return local;
    }
  }

  global.AIEngine = {
    GEMINI_MODELS: GEMINI_MODELS,
    AI_PERSONAS: AI_PERSONAS,
    upgradePlanLocal: upgradePlanLocal,
    handleChatLocal: handleChatLocal,
    callGeminiCoach: callGeminiCoach,
    testGeminiConnection: testGeminiConnection,
    buildGeminiProPrompt: buildGeminiProPrompt,
    buildWatchDigest: buildWatchDigest,
    formatDayWatchBody: formatDayWatchBody
  };
})(window);
