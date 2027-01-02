(function (global) {
  'use strict';

  // ==================== 3D BIOMECHANICAL EXERCISE VISUALIZER (v5.1.0) ====================
  // Pure offline 3D volumetric mannequin renderer on Canvas 2D — zero external deps, 60fps, 360° orbit.

  const GROUP_ACCENT = {
    upper: '#30d158',
    lower: '#bf5af2',
    core: '#ff9f0a',
    hiit: '#ff375f',
    fullbody: '#ff375f',
    recovery: '#5ac8fa'
  };

  const MUSCLE_INFO = {
    pushup_wall: { m: 'Ngực • Tay sau (Êm khớp)', p: 'wall', y: 0.9 },
    pushup_knee: { m: 'Ngực • Vai • Tay sau', p: null, y: 0.85 },
    pushup_std: { m: 'Ngực • Vai trước • Tay sau', p: null, y: 0.85 },
    pushup_wide: { m: 'Ngực ngoài • Vai', p: null, y: 0.72 },
    pushup_diamond: { m: 'Tay sau • Ngực trong', p: null, y: 0.75 },
    pushup_decline: { m: 'Ngực trên • Vai • Core', p: 'bench', y: 0.95 },
    pike_pushup: { m: 'Vai • Tay sau', p: null, y: 0.9 },
    tricep_dip: { m: 'Tay sau • Vai trước', p: 'bench', y: 0.85 },
    superman_pull: { m: 'Lưng giữa • Vai sau', p: null, y: 0.95 },
    wall_angel: { m: 'Mở vai • Lưng trên', p: 'wall', y: 0.35 },
    db_floor_press: { m: 'Ngực • Tay sau (Tạ)', p: 'dumbbell', y: 0.9 },
    db_row_bent: { m: 'Lưng xô • Tay trước (Tạ)', p: 'dumbbell', y: 0.95 },
    db_shoulder_press: { m: 'Vai • Tay sau (Tạ)', p: 'dumbbell', y: 0.35 },
    db_curl: { m: 'Tay trước (Tạ)', p: 'dumbbell', y: 0.45 },
    band_row: { m: 'Lưng giữa • Bả vai (Dây)', p: 'band', y: 0.85 },
    band_chest_press: { m: 'Ngực • Vai (Dây)', p: 'band', y: 0.65 },
    squat_body: { m: 'Đùi trước • Mông', p: null, y: 0.55 },
    squat_tempo: { m: 'Đùi trước • Mông (Chậm 3s)', p: null, y: 0.62 },
    lunge_alt: { m: 'Đùi • Mông • Cân bằng', p: null, y: 0.78 },
    squat_jump: { m: 'Đùi • Mông • Bùng nổ', p: null, y: 0.65 },
    bulgarian_split: { m: 'Đùi trước • Mông sâu', p: 'bench', y: 0.9 },
    glute_bridge: { m: 'Mông • Đùi sau • Core', p: null, y: 0.95 },
    glute_bridge_single: { m: 'Mông 1 chân • Cân bằng', p: null, y: 0.95 },
    wall_sit: { m: 'Đùi trước (Giữ tĩnh)', p: 'wall', y: 0.92 },
    calf_raise: { m: 'Bắp chân • Cổ chân', p: null, y: 0.55 },
    clamshell: { m: 'Mông ngoài • Khớp hông', p: null, y: 0.35 },
    db_goblet_squat: { m: 'Đùi • Mông • Lõi (Tạ)', p: 'dumbbell', y: 0.55 },
    db_rdl: { m: 'Đùi sau • Mông (Tạ)', p: 'dumbbell', y: 0.98 },
    band_squat: { m: 'Đùi • Mông ngoài (Dây)', p: 'band', y: 0.55 },
    plank_std: { m: 'Cơ bụng sâu • Lưng', p: null, y: 0.95 },
    shoulder_tap: { m: 'Core chống xoay • Vai', p: null, y: 0.68 },
    mountain_climber: { m: 'Bụng dưới • Cardio', p: null, y: 0.95 },
    dead_bug: { m: 'Bụng sâu • Bảo vệ lưng', p: null, y: 0.95 },
    bicycle_crunch: { m: 'Bụng chéo • Cơ lõi', p: null, y: 0.85 },
    leg_raise: { m: 'Bụng dưới', p: null, y: 0.95 },
    hollow_hold: { m: 'Toàn bộ Core', p: null, y: 0.95 },
    standing_knee_drive: { m: 'Bụng đứng • Hông', p: null, y: 0.45 },
    side_plank_knee: { m: 'Cơ liên sườn • Hông', p: null, y: 0.2 },
    march_fast: { m: 'Cardio • Đốt mỡ êm gối', p: null, y: 0.55 },
    jumping_jack: { m: 'Cardio toàn thân', p: null, y: 0.15 },
    high_knees: { m: 'Đốt mỡ • Đùi • Bụng', p: null, y: 0.65 },
    burpee_mod: { m: 'Toàn thân (Không nhảy)', p: null, y: 0.88 },
    burpee_full: { m: 'Toàn thân • HIIT tối đa', p: null, y: 0.88 },
    db_thruster: { m: 'Toàn thân • Vai • Đùi (Tạ)', p: 'dumbbell', y: 0.55 },
    shadow_boxing: { m: 'Vai • Core • Cardio', p: null, y: 0.45 },
    seated_punch_march: { m: 'Cardio nhẹ • Tay • Vai', p: null, y: 0.45 },
    cat_cow: { m: 'Cột sống • Linh hoạt', p: null, y: 0.98 },
    child_pose: { m: 'Giãn vai • Lưng dưới', p: null, y: 0.95 },
    hip_flexor_stretch: { m: 'Giãn gập hông • Đùi trước', p: null, y: 0.88 },
    hamstring_stretch: { m: 'Giãn đùi sau • Lưng', p: null, y: 0.92 },
    box_breathing: { m: 'Hồi phục • Hạ nhịp tim', p: 'aura', y: 0.2 }
  };

  function getExerciseMeta(exId, group) {
    const info = MUSCLE_INFO[exId] || { m: 'Toàn thân • Sức mạnh', p: null, y: 0.6 };
    const accent = GROUP_ACCENT[group] || '#30d158';
    return {
      muscles: info.m,
      accent: accent,
      prop: info.p,
      viewYaw: info.y
    };
  }

  function smooth01(t) {
    const c = Math.max(0, Math.min(1, t));
    return c * c * (3 - 2 * c);
  }

  function wave(p) {
    return 0.5 - 0.5 * Math.cos(p * Math.PI * 2);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function lerpPt(a, b, t) {
    return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  }

  // Standard 17-joint 3D rig (Y up, ground at y = 0, facing +Z)
  function makePose(p) {
    return p;
  }

  function standBase(dy, hipZ) {
    const y = dy || 0;
    const z = hipZ || 0;
    return {
      pelvis: [0, 0.96 + y, z],
      waist: [0, 1.18 + y, z],
      chest: [0, 1.42 + y, z],
      neck: [0, 1.54 + y, z],
      head: [0, 1.70 + y, z + 0.02],
      lSh: [-0.20, 1.43 + y, z],
      rSh: [0.20, 1.43 + y, z],
      lEl: [-0.26, 1.15 + y, z + 0.02],
      rEl: [0.26, 1.15 + y, z + 0.02],
      lWr: [-0.24, 0.89 + y, z + 0.08],
      rWr: [0.24, 0.89 + y, z + 0.08],
      lHip: [-0.11, 0.94 + y, z],
      rHip: [0.11, 0.94 + y, z],
      lKnee: [-0.12, 0.50, 0.02],
      rKnee: [0.12, 0.50, 0.02],
      lAnk: [-0.12, 0.07, 0],
      rAnk: [0.12, 0.07, 0],
      lToe: [-0.12, 0.03, 0.14],
      rToe: [0.12, 0.03, 0.14]
    };
  }

  function lerpPose(a, b, t) {
    const out = {};
    Object.keys(a).forEach((k) => {
      out[k] = lerpPt(a[k], b[k], t);
    });
    return out;
  }

  // Plank / pushup generator facing +X (body along X axis)
  function pushupPose(drop, opts) {
    const o = opts || {};
    const spread = o.wide ? 0.34 : (o.diamond ? 0.05 : 0.21);
    const knee = Boolean(o.knee);
    const decline = Boolean(o.decline);
    const elZ = o.diamond ? 0.14 : (o.wide ? 0.38 : 0.27);
    const shoulderY = lerp(0.56, 0.22, drop);
    const chestY = shoulderY - 0.03;
    const pelvisY = knee ? lerp(0.32, 0.16, drop) : (decline ? lerp(0.52, 0.44, drop) : lerp(0.35, 0.20, drop));
    const footY = decline ? 0.40 : 0.05;
    const footX = knee ? -0.34 : -0.78;
    const handX = 0.56;
    const elX = lerp(0.50, 0.42, drop);
    const elY = lerp(0.33, 0.26, drop);
    return makePose({
      pelvis: [knee ? -0.10 : -0.12, pelvisY, 0],
      waist: [0.18, lerp(pelvisY, chestY, 0.48), 0],
      chest: [0.46, chestY, 0],
      neck: [0.60, chestY + 0.04, 0],
      head: [0.76, chestY + 0.09, 0],
      lSh: [0.48, shoulderY, -0.19],
      rSh: [0.48, shoulderY, 0.19],
      lEl: [elX, elY, -elZ],
      rEl: [elX, elY, elZ],
      lWr: [handX, 0.04, -spread],
      rWr: [handX, 0.04, spread],
      lHip: [knee ? -0.12 : -0.14, pelvisY, -0.10],
      rHip: [knee ? -0.12 : -0.14, pelvisY, 0.10],
      lKnee: knee ? [-0.34, 0.06, -0.12] : [-0.46, lerp(0.20, 0.12, drop), -0.11],
      rKnee: knee ? [-0.34, 0.06, 0.12] : [-0.46, lerp(0.20, 0.12, drop), 0.11],
      lAnk: knee ? [-0.62, 0.10, -0.12] : [footX, footY, -0.11],
      rAnk: knee ? [-0.62, 0.10, 0.12] : [footX, footY, 0.11],
      lToe: knee ? [-0.66, 0.04, -0.12] : [footX - 0.03, footY - 0.02, -0.11],
      rToe: knee ? [-0.66, 0.04, 0.12] : [footX - 0.03, footY - 0.02, 0.11]
    });
  }

  function supineBase() {
    // Lying on back along X axis (head +X, feet -X)
    return {
      pelvis: [-0.08, 0.09, 0],
      waist: [0.16, 0.08, 0],
      chest: [0.40, 0.11, 0],
      neck: [0.54, 0.13, 0],
      head: [0.69, 0.16, 0],
      lSh: [0.40, 0.14, -0.19],
      rSh: [0.40, 0.14, 0.19],
      lEl: [0.36, 0.10, -0.34],
      rEl: [0.36, 0.10, 0.34],
      lWr: [0.16, 0.08, -0.32],
      rWr: [0.16, 0.08, 0.32],
      lHip: [-0.10, 0.09, -0.10],
      rHip: [-0.10, 0.09, 0.10],
      lKnee: [-0.42, 0.36, -0.11],
      rKnee: [-0.42, 0.36, 0.11],
      lAnk: [-0.62, 0.06, -0.11],
      rAnk: [-0.62, 0.06, 0.11],
      lToe: [-0.72, 0.04, -0.11],
      rToe: [-0.72, 0.04, 0.11]
    };
  }

  function samplePose(exId, group, phase) {
    const w = wave(phase);
    const s = Math.sin(phase * Math.PI * 2);
    const alt = Math.max(0, s);
    const altN = Math.max(0, -s);

    switch (exId) {
      // ===== PUSH-UP & UPPER =====
      case 'pushup_std': return pushupPose(w);
      case 'pushup_knee': return pushupPose(w, { knee: true });
      case 'pushup_wide': return pushupPose(w, { wide: true });
      case 'pushup_diamond': return pushupPose(w, { diamond: true });
      case 'pushup_decline': return pushupPose(w, { decline: true });
      case 'pushup_wall': {
        const lean = lerp(0.10, 0.32, w);
        return makePose({
          pelvis: [-0.18 + lean * 0.5, 0.96, 0],
          waist: [-0.08 + lean * 0.7, 1.18, 0],
          chest: [0.02 + lean, 1.40, 0],
          neck: [0.06 + lean, 1.52, 0],
          head: [0.10 + lean, 1.66, 0],
          lSh: [0.02 + lean, 1.40, -0.19],
          rSh: [0.02 + lean, 1.40, 0.19],
          lEl: [0.22 + lean * 0.4, 1.30, -0.27],
          rEl: [0.22 + lean * 0.4, 1.30, 0.27],
          lWr: [0.46, 1.36, -0.22],
          rWr: [0.46, 1.36, 0.22],
          lHip: [-0.18 + lean * 0.5, 0.94, -0.10],
          rHip: [-0.18 + lean * 0.5, 0.94, 0.10],
          lKnee: [-0.30 + lean * 0.25, 0.50, -0.10],
          rKnee: [-0.30 + lean * 0.25, 0.50, 0.10],
          lAnk: [-0.42, 0.06, -0.10],
          rAnk: [-0.42, 0.06, 0.10],
          lToe: [-0.34, 0.03, -0.10],
          rToe: [-0.34, 0.03, 0.10]
        });
      }
      case 'pike_pushup': {
        const d = w * 0.26;
        return makePose({
          pelvis: [-0.04, 0.92, 0],
          waist: [0.12, 0.78 - d * 0.3, 0],
          chest: [0.30, 0.62 - d, 0],
          neck: [0.40, 0.50 - d, 0],
          head: [0.50, 0.38 - d, 0],
          lSh: [0.30, 0.62 - d, -0.19],
          rSh: [0.30, 0.62 - d, 0.19],
          lEl: [0.36, 0.36 - d * 0.4, -0.28],
          rEl: [0.36, 0.36 - d * 0.4, 0.28],
          lWr: [0.48, 0.04, -0.22],
          rWr: [0.48, 0.04, 0.22],
          lHip: [-0.04, 0.90, -0.10],
          rHip: [-0.04, 0.90, 0.10],
          lKnee: [-0.30, 0.48, -0.11],
          rKnee: [-0.30, 0.48, 0.11],
          lAnk: [-0.56, 0.06, -0.11],
          rAnk: [-0.56, 0.06, 0.11],
          lToe: [-0.48, 0.03, -0.11],
          rToe: [-0.48, 0.03, 0.11]
        });
      }
      case 'tricep_dip': {
        const dip = w * 0.24;
        return makePose({
          pelvis: [0.06, 0.46 - dip, 0],
          waist: [-0.02, 0.66 - dip, 0],
          chest: [-0.08, 0.88 - dip, 0],
          neck: [-0.08, 1.00 - dip, 0],
          head: [-0.06, 1.15 - dip, 0],
          lSh: [-0.09, 0.88 - dip, -0.19],
          rSh: [-0.09, 0.88 - dip, 0.19],
          lEl: [-0.28, lerp(0.66, 0.62, w), -0.23],
          rEl: [-0.28, lerp(0.66, 0.62, w), 0.23],
          lWr: [-0.22, 0.42, -0.20],
          rWr: [-0.22, 0.42, 0.20],
          lHip: [0.08, 0.45 - dip, -0.10],
          rHip: [0.08, 0.45 - dip, 0.10],
          lKnee: [0.42, 0.40 - dip * 0.4, -0.11],
          rKnee: [0.42, 0.40 - dip * 0.4, 0.11],
          lAnk: [0.68, 0.06, -0.11],
          rAnk: [0.68, 0.06, 0.11],
          lToe: [0.78, 0.03, -0.11],
          rToe: [0.78, 0.03, 0.11]
        });
      }
      case 'superman_pull': {
        const lift = w * 0.22;
        return makePose({
          pelvis: [-0.06, 0.08, 0],
          waist: [0.16, 0.09 + lift * 0.3, 0],
          chest: [0.40, 0.14 + lift, 0],
          neck: [0.54, 0.18 + lift, 0],
          head: [0.68, 0.26 + lift, 0],
          lSh: [0.40, 0.16 + lift, -0.19],
          rSh: [0.40, 0.16 + lift, 0.19],
          lEl: [lerp(0.64, 0.28, w), 0.22 + lift, -0.34],
          rEl: [lerp(0.64, 0.28, w), 0.22 + lift, 0.34],
          lWr: [lerp(0.84, 0.44, w), 0.26 + lift, -0.26],
          rWr: [lerp(0.84, 0.44, w), 0.26 + lift, 0.26],
          lHip: [-0.08, 0.08, -0.10],
          rHip: [-0.08, 0.08, 0.10],
          lKnee: [-0.42, 0.10 + lift * 0.5, -0.11],
          rKnee: [-0.42, 0.10 + lift * 0.5, 0.11],
          lAnk: [-0.76, 0.14 + lift, -0.11],
          rAnk: [-0.76, 0.14 + lift, 0.11],
          lToe: [-0.84, 0.15 + lift, -0.11],
          rToe: [-0.84, 0.15 + lift, 0.11]
        });
      }
      case 'wall_angel': {
        const p = standBase(0, -0.06);
        const up = w;
        p.lEl = [-0.42, lerp(1.22, 1.56, up), -0.08];
        p.rEl = [0.42, lerp(1.22, 1.56, up), -0.08];
        p.lWr = [-0.40, lerp(1.48, 1.88, up), -0.08];
        p.rWr = [0.40, lerp(1.48, 1.88, up), -0.08];
        return p;
      }
      case 'db_floor_press': {
        const p = supineBase();
        const press = w * 0.34;
        p.lEl = [0.36, 0.16 + press * 0.55, -0.34];
        p.rEl = [0.36, 0.16 + press * 0.55, 0.34];
        p.lWr = [0.38, 0.32 + press, -0.20];
        p.rWr = [0.38, 0.32 + press, 0.20];
        return p;
      }
      case 'db_row_bent': {
        const pull = w * 0.26;
        return makePose({
          pelvis: [-0.14, 0.90, 0],
          waist: [0.06, 1.00, 0],
          chest: [0.28, 1.12, 0],
          neck: [0.40, 1.20, 0],
          head: [0.52, 1.28, 0],
          lSh: [0.28, 1.12, -0.20],
          rSh: [0.28, 1.12, 0.20],
          lEl: [0.22 - pull * 0.5, 0.84 + pull, -0.26],
          rEl: [0.22 - pull * 0.5, 0.84 + pull, 0.26],
          lWr: [0.26 - pull * 0.3, 0.56 + pull * 1.1, -0.24],
          rWr: [0.26 - pull * 0.3, 0.56 + pull * 1.1, 0.24],
          lHip: [-0.14, 0.88, -0.10],
          rHip: [-0.14, 0.88, 0.10],
          lKnee: [0.02, 0.48, -0.11],
          rKnee: [0.02, 0.48, 0.11],
          lAnk: [-0.08, 0.06, -0.11],
          rAnk: [-0.08, 0.06, 0.11],
          lToe: [0.04, 0.03, -0.11],
          rToe: [0.04, 0.03, 0.11]
        });
      }
      case 'db_shoulder_press': {
        const p = standBase(0, 0);
        p.lEl = [-0.40, lerp(1.42, 1.66, w), 0.04];
        p.rEl = [0.40, lerp(1.42, 1.66, w), 0.04];
        p.lWr = [-0.30, lerp(1.66, 2.02, w), 0.04];
        p.rWr = [0.30, lerp(1.66, 2.02, w), 0.04];
        return p;
      }
      case 'db_curl': {
        const p = standBase(0, 0);
        p.lEl = [-0.24, 1.12, 0.04];
        p.rEl = [0.24, 1.12, 0.04];
        p.lWr = [-0.22, lerp(0.86, 1.38, w), lerp(0.08, 0.22, w)];
        p.rWr = [0.22, lerp(0.86, 1.38, w), lerp(0.08, 0.22, w)];
        return p;
      }
      case 'band_row': {
        const pull = w * 0.28;
        return makePose({
          pelvis: [-0.20, 0.12, 0],
          waist: [-0.22, 0.36, 0],
          chest: [-0.22, 0.62, 0],
          neck: [-0.22, 0.74, 0],
          head: [-0.20, 0.89, 0],
          lSh: [-0.22, 0.62, -0.19],
          rSh: [-0.22, 0.62, 0.19],
          lEl: [lerp(0.08, -0.34, w), 0.56, -0.25],
          rEl: [lerp(0.08, -0.34, w), 0.56, 0.25],
          lWr: [lerp(0.32, -0.06, w), 0.52, -0.20],
          rWr: [lerp(0.32, -0.06, w), 0.52, 0.20],
          lHip: [-0.16, 0.12, -0.10],
          rHip: [-0.16, 0.12, 0.10],
          lKnee: [0.22, 0.20, -0.11],
          rKnee: [0.22, 0.20, 0.11],
          lAnk: [0.58, 0.08, -0.11],
          rAnk: [0.58, 0.08, 0.11],
          lToe: [0.64, 0.16, -0.11],
          rToe: [0.64, 0.16, 0.11]
        });
      }
      case 'band_chest_press': {
        const p = standBase(0, 0);
        const push = w;
        p.lEl = [-0.36, 1.32, lerp(-0.08, 0.14, push)];
        p.rEl = [0.36, 1.32, lerp(-0.08, 0.14, push)];
        p.lWr = [-0.22, 1.36, lerp(0.06, 0.44, push)];
        p.rWr = [0.22, 1.36, lerp(0.06, 0.44, push)];
        return p;
      }

      // ===== LOWER BODY =====
      case 'squat_body':
      case 'squat_tempo':
      case 'band_squat':
      case 'db_goblet_squat': {
        const d = exId === 'squat_tempo' ? smooth01(w) : w;
        const hipY = lerp(0.94, 0.52, d);
        const hipZ = lerp(0, -0.22, d);
        const lean = lerp(0, 0.16, d);
        const goblet = exId === 'db_goblet_squat';
        return makePose({
          pelvis: [0, hipY, hipZ],
          waist: [0, hipY + 0.22, hipZ + lean * 0.5],
          chest: [0, hipY + 0.45, hipZ + lean],
          neck: [0, hipY + 0.57, hipZ + lean + 0.02],
          head: [0, hipY + 0.72, hipZ + lean + 0.05],
          lSh: [-0.20, hipY + 0.45, hipZ + lean],
          rSh: [0.20, hipY + 0.45, hipZ + lean],
          lEl: goblet ? [-0.14, hipY + 0.30, hipZ + lean + 0.18] : [-0.22, lerp(1.16, hipY + 0.42, d), lerp(0.02, hipZ + lean + 0.24, d)],
          rEl: goblet ? [0.14, hipY + 0.30, hipZ + lean + 0.18] : [0.22, lerp(1.16, hipY + 0.42, d), lerp(0.02, hipZ + lean + 0.24, d)],
          lWr: goblet ? [-0.07, hipY + 0.36, hipZ + lean + 0.26] : [-0.18, lerp(0.90, hipY + 0.45, d), lerp(0.08, hipZ + lean + 0.44, d)],
          rWr: goblet ? [0.07, hipY + 0.36, hipZ + lean + 0.26] : [0.18, lerp(0.90, hipY + 0.45, d), lerp(0.08, hipZ + lean + 0.44, d)],
          lHip: [-0.12, hipY, hipZ],
          rHip: [0.12, hipY, hipZ],
          lKnee: [-0.18, lerp(0.50, 0.44, d), lerp(0.02, 0.20, d)],
          rKnee: [0.18, lerp(0.50, 0.44, d), lerp(0.02, 0.20, d)],
          lAnk: [-0.17, 0.07, 0],
          rAnk: [0.17, 0.07, 0],
          lToe: [-0.19, 0.03, 0.14],
          rToe: [0.19, 0.03, 0.14]
        });
      }
      case 'squat_jump': {
        const j = phase < 0.5 ? w * 2 : 2 - w * 2;
        const air = phase > 0.5 ? Math.sin((phase - 0.5) * Math.PI * 2) * 0.28 : 0;
        const dy = phase < 0.5 ? -0.34 * smooth01(j) : Math.max(0, air);
        const p = standBase(dy, phase < 0.5 ? -0.14 * smooth01(j) : 0);
        if (phase < 0.5) {
          p.lKnee = [-0.16, 0.42, 0.18];
          p.rKnee = [0.16, 0.42, 0.18];
          p.lWr = [-0.22, 1.02 + dy, 0.36];
          p.rWr = [0.22, 1.02 + dy, 0.36];
        } else {
          p.lAnk = [-0.12, 0.07 + Math.max(0, air), 0];
          p.rAnk = [0.12, 0.07 + Math.max(0, air), 0];
          p.lToe = [-0.12, 0.03 + Math.max(0, air), 0.12];
          p.rToe = [0.12, 0.03 + Math.max(0, air), 0.12];
          p.lEl = [-0.28, 1.56 + dy, 0.06];
          p.rEl = [0.28, 1.56 + dy, 0.06];
          p.lWr = [-0.26, 1.88 + dy, 0.04];
          p.rWr = [0.26, 1.88 + dy, 0.04];
        }
        return p;
      }
      case 'lunge_alt': {
        const d = w;
        const fz = lerp(0.06, 0.42, d);
        const bz = lerp(-0.06, -0.44, d);
        const dy = -0.30 * d;
        const p = standBase(dy, 0);
        p.lKnee = [-0.11, lerp(0.50, 0.42, d), fz];
        p.lAnk = [-0.11, 0.06, fz];
        p.lToe = [-0.11, 0.03, fz + 0.14];
        p.rKnee = [0.11, lerp(0.50, 0.12, d), bz * 0.45];
        p.rAnk = [0.11, lerp(0.06, 0.12, d), bz];
        p.rToe = [0.11, 0.03, bz - 0.06];
        return p;
      }
      case 'bulgarian_split': {
        const d = w * 0.30;
        const p = standBase(-d, 0.04);
        p.lKnee = [-0.12, 0.44 - d * 0.4, 0.24];
        p.lAnk = [-0.12, 0.06, 0.26];
        p.lToe = [-0.12, 0.03, 0.40];
        p.rKnee = [0.12, 0.26 - d * 0.6, -0.22];
        p.rAnk = [0.12, 0.42, -0.46];
        p.rToe = [0.12, 0.40, -0.56];
        return p;
      }
      case 'glute_bridge':
      case 'glute_bridge_single': {
        const p = supineBase();
        const lift = w * 0.30;
        p.pelvis = [-0.08, 0.10 + lift, 0];
        p.waist = [0.16, 0.09 + lift * 0.65, 0];
        p.lHip = [-0.10, 0.10 + lift, -0.10];
        p.rHip = [-0.10, 0.10 + lift, 0.10];
        if (exId === 'glute_bridge_single') {
          p.rKnee = [-0.46, 0.56 + lift * 0.5, 0.11];
          p.rAnk = [-0.74, 0.86 + lift * 0.4, 0.11];
          p.rToe = [-0.82, 0.90 + lift * 0.4, 0.11];
        }
        return p;
      }
      case 'wall_sit': {
        const sway = s * 0.01;
        return makePose({
          pelvis: [-0.24, 0.52 + sway, 0],
          waist: [-0.24, 0.76 + sway, 0],
          chest: [-0.24, 1.00 + sway, 0],
          neck: [-0.24, 1.12 + sway, 0],
          head: [-0.22, 1.26 + sway, 0],
          lSh: [-0.24, 1.00 + sway, -0.19],
          rSh: [-0.24, 1.00 + sway, 0.19],
          lEl: [0.02, 0.94, -0.22],
          rEl: [0.02, 0.94, 0.22],
          lWr: [0.22, 0.92, -0.10],
          rWr: [0.22, 0.92, 0.10],
          lHip: [-0.22, 0.50, -0.10],
          rHip: [-0.22, 0.50, 0.10],
          lKnee: [0.22, 0.48, -0.11],
          rKnee: [0.22, 0.48, 0.11],
          lAnk: [0.22, 0.06, -0.11],
          rAnk: [0.22, 0.06, 0.11],
          lToe: [0.34, 0.03, -0.11],
          rToe: [0.34, 0.03, 0.11]
        });
      }
      case 'calf_raise': {
        const p = standBase(w * 0.09, 0);
        p.lAnk = [-0.12, 0.07 + w * 0.08, 0];
        p.rAnk = [0.12, 0.07 + w * 0.08, 0];
        return p;
      }
      case 'clamshell': {
        const open = w * 0.26;
        return makePose({
          pelvis: [-0.06, 0.12, 0],
          waist: [-0.28, 0.14, 0],
          chest: [-0.50, 0.18, 0],
          neck: [-0.62, 0.20, 0],
          head: [-0.74, 0.26, 0.04],
          lSh: [-0.50, 0.14, -0.14],
          rSh: [-0.50, 0.28, 0.10],
          lEl: [-0.70, 0.12, 0.02],
          rEl: [-0.36, 0.16, 0.20],
          lWr: [-0.72, 0.24, 0.06],
          rWr: [-0.24, 0.08, 0.22],
          lHip: [-0.06, 0.10, -0.06],
          rHip: [-0.06, 0.24, 0.04],
          lKnee: [0.24, 0.08, 0.22],
          rKnee: [0.24, 0.20 + open, 0.20],
          lAnk: [0.02, 0.06, 0.42],
          rAnk: [0.02, 0.11, 0.42],
          lToe: [-0.04, 0.04, 0.48],
          rToe: [-0.04, 0.09, 0.48]
        });
      }
      case 'db_rdl': {
        const bend = w;
        return makePose({
          pelvis: [-0.22 * bend, lerp(0.94, 0.86, bend), 0],
          waist: [lerp(0, 0.06, bend), lerp(1.16, 0.90, bend), 0],
          chest: [lerp(0, 0.34, bend), lerp(1.40, 0.94, bend), 0],
          neck: [lerp(0, 0.48, bend), lerp(1.52, 0.97, bend), 0],
          head: [lerp(0, 0.62, bend), lerp(1.67, 1.02, bend), 0],
          lSh: [lerp(0, 0.34, bend), lerp(1.40, 0.94, bend), -0.19],
          rSh: [lerp(0, 0.34, bend), lerp(1.40, 0.94, bend), 0.19],
          lEl: [lerp(0.02, 0.28, bend), lerp(1.12, 0.64, bend), -0.19],
          rEl: [lerp(0.02, 0.28, bend), lerp(1.12, 0.64, bend), 0.19],
          lWr: [lerp(0.08, 0.24, bend), lerp(0.84, 0.36, bend), -0.14],
          rWr: [lerp(0.08, 0.24, bend), lerp(0.84, 0.36, bend), 0.14],
          lHip: [-0.22 * bend, lerp(0.92, 0.84, bend), -0.10],
          rHip: [-0.22 * bend, lerp(0.92, 0.84, bend), 0.10],
          lKnee: [-0.04 * bend, 0.48, -0.10],
          rKnee: [-0.04 * bend, 0.48, 0.10],
          lAnk: [0, 0.06, -0.10],
          rAnk: [0, 0.06, 0.10],
          lToe: [0.12, 0.03, -0.10],
          rToe: [0.12, 0.03, 0.10]
        });
      }

      // ===== CORE =====
      case 'plank_std': {
        const b = Math.sin(phase * Math.PI * 2) * 0.015;
        return makePose({
          pelvis: [-0.14, 0.32 + b, 0],
          waist: [0.14, 0.34 + b, 0],
          chest: [0.42, 0.36 + b, 0],
          neck: [0.56, 0.39 + b, 0],
          head: [0.72, 0.42 + b, 0],
          lSh: [0.44, 0.37 + b, -0.18],
          rSh: [0.44, 0.37 + b, 0.18],
          lEl: [0.48, 0.05, -0.20],
          rEl: [0.48, 0.05, 0.20],
          lWr: [0.72, 0.04, -0.14],
          rWr: [0.72, 0.04, 0.14],
          lHip: [-0.16, 0.31 + b, -0.10],
          rHip: [-0.16, 0.31 + b, 0.10],
          lKnee: [-0.48, 0.19, -0.11],
          rKnee: [-0.48, 0.19, 0.11],
          lAnk: [-0.80, 0.06, -0.11],
          rAnk: [-0.80, 0.06, 0.11],
          lToe: [-0.84, 0.03, -0.11],
          rToe: [-0.84, 0.03, 0.11]
        });
      }
      case 'shoulder_tap': {
        const p = pushupPose(0.0);
        if (s > 0.1) {
          p.rEl = [0.48, 0.38, 0.20];
          p.rWr = [0.48, 0.56, -0.14];
        } else if (s < -0.1) {
          p.lEl = [0.48, 0.38, -0.20];
          p.lWr = [0.48, 0.56, 0.14];
        }
        return p;
      }
      case 'mountain_climber': {
        const p = pushupPose(0.05);
        p.lKnee = [lerp(-0.46, 0.20, alt), lerp(0.18, 0.24, alt), -0.11];
        p.lAnk = [lerp(-0.78, -0.02, alt), lerp(0.06, 0.14, alt), -0.11];
        p.rKnee = [lerp(-0.46, 0.20, altN), lerp(0.18, 0.24, altN), 0.11];
        p.rAnk = [lerp(-0.78, -0.02, altN), lerp(0.06, 0.14, altN), 0.11];
        return p;
      }
      case 'dead_bug': {
        const p = supineBase();
        p.lEl = [lerp(0.42, 0.72, alt), lerp(0.40, 0.28, alt), -0.19];
        p.lWr = [lerp(0.42, 0.94, alt), lerp(0.64, 0.22, alt), -0.19];
        p.rEl = [lerp(0.42, 0.72, altN), lerp(0.40, 0.28, altN), 0.19];
        p.rWr = [lerp(0.42, 0.94, altN), lerp(0.64, 0.22, altN), 0.19];
        p.rKnee = [lerp(-0.18, -0.46, alt), lerp(0.42, 0.18, alt), 0.11];
        p.rAnk = [lerp(-0.48, -0.82, alt), lerp(0.42, 0.16, alt), 0.11];
        p.lKnee = [lerp(-0.18, -0.46, altN), lerp(0.42, 0.18, altN), -0.11];
        p.lAnk = [lerp(-0.48, -0.82, altN), lerp(0.42, 0.16, altN), -0.11];
        return p;
      }
      case 'bicycle_crunch': {
        const p = supineBase();
        p.chest = [0.38, 0.22, 0];
        p.neck = [0.46, 0.34, 0];
        p.head = [0.54, 0.44, s * 0.08];
        p.lEl = [0.42, 0.38, -0.22 + alt * 0.18];
        p.rEl = [0.42, 0.38, 0.22 - altN * 0.18];
        p.lWr = [0.52, 0.46, -0.12];
        p.rWr = [0.52, 0.46, 0.12];
        p.lKnee = [lerp(-0.44, -0.02, alt), lerp(0.24, 0.46, alt), -0.11];
        p.lAnk = [lerp(-0.78, -0.26, alt), lerp(0.22, 0.36, alt), -0.11];
        p.rKnee = [lerp(-0.44, -0.02, altN), lerp(0.24, 0.46, altN), 0.11];
        p.rAnk = [lerp(-0.78, -0.26, altN), lerp(0.22, 0.36, altN), 0.11];
        return p;
      }
      case 'leg_raise': {
        const p = supineBase();
        const ang = lerp(0.10, 1.38, w);
        const legLen = 0.72;
        const kx = -0.10 - Math.cos(ang) * 0.36;
        const ky = 0.10 + Math.sin(ang) * 0.36;
        const ax = -0.10 - Math.cos(ang) * legLen;
        const ay = 0.10 + Math.sin(ang) * legLen;
        p.lKnee = [kx, ky, -0.10];
        p.rKnee = [kx, ky, 0.10];
        p.lAnk = [ax, ay, -0.10];
        p.rAnk = [ax, ay, 0.10];
        p.lToe = [ax - 0.08, ay + 0.04, -0.10];
        p.rToe = [ax - 0.08, ay + 0.04, 0.10];
        return p;
      }
      case 'hollow_hold': {
        const p = supineBase();
        const rock = s * 0.03;
        p.chest = [0.38, 0.18 + rock, 0];
        p.neck = [0.50, 0.28 + rock, 0];
        p.head = [0.60, 0.38 + rock, 0];
        p.lEl = [0.68, 0.40 + rock, -0.18];
        p.rEl = [0.68, 0.40 + rock, 0.18];
        p.lWr = [0.90, 0.46 + rock, -0.14];
        p.rWr = [0.90, 0.46 + rock, 0.14];
        p.lKnee = [-0.46, 0.22 - rock, -0.09];
        p.rKnee = [-0.46, 0.22 - rock, 0.09];
        p.lAnk = [-0.80, 0.32 - rock, -0.09];
        p.rAnk = [-0.80, 0.32 - rock, 0.09];
        return p;
      }
      case 'standing_knee_drive': {
        const p = standBase(0, 0);
        p.lKnee = [-0.11, lerp(0.50, 0.96, alt), lerp(0.02, 0.28, alt)];
        p.lAnk = [-0.11, lerp(0.07, 0.62, alt), lerp(0, 0.22, alt)];
        p.rKnee = [0.11, lerp(0.50, 0.96, altN), lerp(0.02, 0.28, altN)];
        p.rAnk = [0.11, lerp(0.07, 0.62, altN), lerp(0, 0.22, altN)];
        p.rWr = [0.12 - alt * 0.16, lerp(1.40, 1.02, alt), 0.28];
        p.lWr = [-0.12 + altN * 0.16, lerp(1.40, 1.02, altN), 0.28];
        return p;
      }
      case 'side_plank_knee': {
        const lift = w * 0.06;
        return makePose({
          pelvis: [-0.08, 0.28 + lift, 0],
          waist: [0.16, 0.32 + lift, 0],
          chest: [0.40, 0.36 + lift, 0],
          neck: [0.54, 0.38 + lift, 0],
          head: [0.68, 0.42 + lift, 0],
          lSh: [0.40, 0.28 + lift, 0],
          rSh: [0.40, 0.50 + lift, 0],
          lEl: [0.44, 0.05, 0],
          rEl: [0.42, 0.72 + lift, 0],
          lWr: [0.44, 0.04, 0.24],
          rWr: [0.42, 0.94 + lift, 0],
          lHip: [-0.08, 0.22 + lift, 0],
          rHip: [-0.08, 0.36 + lift, 0],
          lKnee: [-0.42, 0.08, 0.16],
          rKnee: [-0.42, 0.22 + lift, 0.14],
          lAnk: [-0.62, 0.08, 0.32],
          rAnk: [-0.62, 0.22 + lift, 0.30],
          lToe: [-0.68, 0.05, 0.38],
          rToe: [-0.68, 0.20 + lift, 0.36]
        });
      }

      // ===== HIIT & FULL BODY =====
      case 'jumping_jack': {
        const o = w;
        const dy = Math.sin(phase * Math.PI * 2) * 0.06;
        const p = standBase(Math.abs(dy), 0);
        p.lEl = [lerp(-0.26, -0.52, o), lerp(1.16, 1.66, o), 0];
        p.rEl = [lerp(0.26, 0.52, o), lerp(1.16, 1.66, o), 0];
        p.lWr = [lerp(-0.24, -0.18, o), lerp(0.89, 2.02, o), 0];
        p.rWr = [lerp(0.24, 0.18, o), lerp(0.89, 2.02, o), 0];
        p.lKnee = [lerp(-0.12, -0.26, o), 0.50, 0];
        p.rKnee = [lerp(0.12, 0.26, o), 0.50, 0];
        p.lAnk = [lerp(-0.12, -0.34, o), 0.06, 0];
        p.rAnk = [lerp(0.12, 0.34, o), 0.06, 0];
        return p;
      }
      case 'march_fast':
      case 'high_knees':
      case 'seated_punch_march': {
        const high = exId === 'high_knees';
        const punch = exId === 'seated_punch_march';
        const dy = high ? Math.abs(s) * 0.08 : Math.abs(s) * 0.025;
        const p = standBase(dy, 0);
        const liftH = high ? 0.96 : 0.78;
        p.lKnee = [-0.11, lerp(0.50, liftH, alt), lerp(0.02, 0.30, alt)];
        p.lAnk = [-0.11, lerp(0.07, high ? 0.54 : 0.36, alt), lerp(0, 0.24, alt)];
        p.rKnee = [0.11, lerp(0.50, liftH, altN), lerp(0.02, 0.30, altN)];
        p.rAnk = [0.11, lerp(0.07, high ? 0.54 : 0.36, altN), lerp(0, 0.24, altN)];
        if (punch) {
          p.rEl = [0.24, 1.32, lerp(0.02, 0.28, alt)];
          p.rWr = [0.16, 1.36, lerp(0.18, 0.58, alt)];
          p.lEl = [-0.24, 1.32, lerp(0.02, 0.28, altN)];
          p.lWr = [-0.16, 1.36, lerp(0.18, 0.58, altN)];
        } else {
          p.rWr = [0.24, lerp(1.02, 1.44, alt), lerp(0.06, 0.28, alt)];
          p.lWr = [-0.24, lerp(1.02, 1.44, altN), lerp(0.06, 0.28, altN)];
        }
        return p;
      }
      case 'shadow_boxing': {
        const p = standBase(0.0, 0);
        p.lSh = [-0.20, 1.42, -0.06];
        p.rSh = [0.20, 1.42, 0.06];
        p.lEl = [-0.24, 1.30, lerp(0.08, 0.30, alt)];
        p.lWr = [-0.12, 1.38, lerp(0.24, 0.68, alt)];
        p.rEl = [0.24, 1.30, lerp(0.08, 0.30, altN)];
        p.rWr = [0.12, 1.38, lerp(0.24, 0.68, altN)];
        return p;
      }
      case 'burpee_mod':
      case 'burpee_full': {
        const st = standBase(0, 0);
        if (exId === 'burpee_full') {
          st.lWr = [-0.24, 1.98, 0];
          st.rWr = [0.24, 1.98, 0];
          st.lEl = [-0.30, 1.66, 0];
          st.rEl = [0.30, 1.66, 0];
        }
        const pl = pushupPose(exId === 'burpee_full' ? 0.5 : 0.0);
        if (phase < 0.35) return lerpPose(st, pl, smooth01(phase / 0.35));
        if (phase < 0.65) return pl;
        return lerpPose(pl, st, smooth01((phase - 0.65) / 0.35));
      }
      case 'db_thruster': {
        const d = w;
        const hipY = lerp(0.94, 0.52, d);
        const hipZ = lerp(0, -0.20, d);
        const p = makePose({
          pelvis: [0, hipY, hipZ],
          waist: [0, hipY + 0.22, hipZ + 0.06 * d],
          chest: [0, hipY + 0.45, hipZ + 0.12 * d],
          neck: [0, hipY + 0.57, hipZ + 0.14 * d],
          head: [0, hipY + 0.72, hipZ + 0.16 * d],
          lSh: [-0.20, hipY + 0.45, hipZ + 0.12 * d],
          rSh: [0.20, hipY + 0.45, hipZ + 0.12 * d],
          lEl: [-0.32, lerp(1.66, hipY + 0.34, d), lerp(0.02, hipZ + 0.22, d)],
          rEl: [0.32, lerp(1.66, hipY + 0.34, d), lerp(0.02, hipZ + 0.22, d)],
          lWr: [-0.28, lerp(2.02, hipY + 0.50, d), lerp(0.02, hipZ + 0.22, d)],
          rWr: [0.28, lerp(2.02, hipY + 0.50, d), lerp(0.02, hipZ + 0.22, d)],
          lHip: [-0.12, hipY, hipZ],
          rHip: [0.12, hipY, hipZ],
          lKnee: [-0.18, lerp(0.50, 0.42, d), lerp(0.02, 0.20, d)],
          rKnee: [0.18, lerp(0.50, 0.42, d), lerp(0.02, 0.20, d)],
          lAnk: [-0.17, 0.06, 0],
          rAnk: [0.17, 0.06, 0],
          lToe: [-0.18, 0.03, 0.14],
          rToe: [0.18, 0.03, 0.14]
        });
        return p;
      }

      // ===== RECOVERY =====
      case 'cat_cow': {
        const arch = s * 0.14;
        return makePose({
          pelvis: [-0.28, 0.52, 0],
          waist: [0.02, 0.54 + arch, 0],
          chest: [0.30, 0.52 + arch * 0.4, 0],
          neck: [0.44, 0.52 - arch * 0.6, 0],
          head: [0.58, 0.52 - arch * 1.1, 0],
          lSh: [0.30, 0.52 + arch * 0.4, -0.18],
          rSh: [0.30, 0.52 + arch * 0.4, 0.18],
          lEl: [0.32, 0.28, -0.18],
          rEl: [0.32, 0.28, 0.18],
          lWr: [0.34, 0.04, -0.18],
          rWr: [0.34, 0.04, 0.18],
          lHip: [-0.28, 0.50, -0.11],
          rHip: [-0.28, 0.50, 0.11],
          lKnee: [-0.28, 0.06, -0.12],
          rKnee: [-0.28, 0.06, 0.12],
          lAnk: [-0.58, 0.06, -0.12],
          rAnk: [-0.58, 0.06, 0.12],
          lToe: [-0.66, 0.04, -0.12],
          rToe: [-0.66, 0.04, 0.12]
        });
      }
      case 'child_pose': {
        const br = s * 0.025;
        return makePose({
          pelvis: [-0.36, 0.20, 0],
          waist: [-0.14, 0.22 + br, 0],
          chest: [0.10, 0.18 + br, 0],
          neck: [0.24, 0.14 + br, 0],
          head: [0.36, 0.12, 0],
          lSh: [0.10, 0.18 + br, -0.19],
          rSh: [0.10, 0.18 + br, 0.19],
          lEl: [0.40, 0.08, -0.18],
          rEl: [0.40, 0.08, 0.18],
          lWr: [0.72, 0.04, -0.16],
          rWr: [0.72, 0.04, 0.16],
          lHip: [-0.36, 0.18, -0.12],
          rHip: [-0.36, 0.18, 0.12],
          lKnee: [-0.12, 0.06, -0.16],
          rKnee: [-0.12, 0.06, 0.16],
          lAnk: [-0.50, 0.06, -0.10],
          rAnk: [-0.50, 0.06, 0.10],
          lToe: [-0.58, 0.04, -0.10],
          rToe: [-0.58, 0.04, 0.10]
        });
      }
      case 'hip_flexor_stretch': {
        const p = w * 0.08;
        return makePose({
          pelvis: [0.02 + p, 0.56, 0],
          waist: [0.0 + p, 0.78, 0],
          chest: [-0.02 + p, 1.00, 0],
          neck: [-0.02 + p, 1.12, 0],
          head: [0.0 + p, 1.26, 0],
          lSh: [-0.02 + p, 1.00, -0.19],
          rSh: [-0.02 + p, 1.00, 0.19],
          lEl: [0.08 + p, 1.22, -0.18],
          rEl: [0.08 + p, 1.22, 0.18],
          lWr: [0.10 + p, 1.54, -0.14],
          rWr: [0.10 + p, 1.54, 0.14],
          lHip: [0.04 + p, 0.54, -0.10],
          rHip: [0.0 + p, 0.54, 0.10],
          lKnee: [0.36 + p, 0.44, -0.11],
          lAnk: [0.38 + p, 0.06, -0.11],
          lToe: [0.50 + p, 0.03, -0.11],
          rKnee: [-0.26, 0.06, 0.11],
          rAnk: [-0.58, 0.06, 0.11],
          rToe: [-0.66, 0.04, 0.11]
        });
      }
      case 'hamstring_stretch': {
        const bend = w * 0.25;
        return makePose({
          pelvis: [-0.14, 0.12, 0],
          waist: [-0.04 + bend, 0.30 - bend * 0.3, 0],
          chest: [0.10 + bend * 1.2, 0.46 - bend * 0.6, 0],
          neck: [0.18 + bend * 1.2, 0.56 - bend * 0.7, 0],
          head: [0.28 + bend * 1.2, 0.64 - bend * 0.8, 0],
          lSh: [0.10 + bend * 1.2, 0.46 - bend * 0.6, -0.18],
          rSh: [0.10 + bend * 1.2, 0.46 - bend * 0.6, 0.18],
          lEl: [0.36 + bend * 0.8, 0.30 - bend * 0.3, -0.15],
          rEl: [0.36 + bend * 0.8, 0.30 - bend * 0.3, 0.15],
          lWr: [0.56 + bend * 0.6, 0.16, -0.12],
          rWr: [0.56 + bend * 0.6, 0.16, 0.12],
          lHip: [-0.12, 0.12, -0.10],
          rHip: [-0.12, 0.12, 0.10],
          lKnee: [0.26, 0.11, -0.10],
          rKnee: [0.26, 0.11, 0.10],
          lAnk: [0.64, 0.09, -0.10],
          rAnk: [0.64, 0.09, 0.10],
          lToe: [0.68, 0.20, -0.10],
          rToe: [0.68, 0.20, 0.10]
        });
      }
      case 'box_breathing': {
        const p = standBase(w * 0.02, 0);
        p.lEl = [-0.26, 1.18, 0.08];
        p.rEl = [0.26, 1.18, 0.08];
        p.lWr = [-0.10, lerp(1.16, 1.32, w), 0.22];
        p.rWr = [0.10, lerp(1.16, 1.32, w), 0.22];
        return p;
      }
      default: {
        // Group fallback for custom exercises
        if (group === 'core') return samplePose('plank_std', 'core', phase);
        if (group === 'lower') return samplePose('squat_body', 'lower', phase);
        if (group === 'hiit' || group === 'fullbody') return samplePose('jumping_jack', 'hiit', phase);
        if (group === 'recovery') return samplePose('box_breathing', 'recovery', phase);
        return samplePose('pushup_std', 'upper', phase);
      }
    }
  }

  // ==================== 3D RENDERER ====================
  function createProjector(w, h, yaw, pitch, zoom) {
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    const dist = 3.8 / (zoom || 1);
    const fov = Math.min(w, h) * 1.48;
    const cx = w * 0.5;
    const cyScreen = h * 0.62;
    const targetY = 0.72;

    return function proj(pt) {
      const x = pt[0];
      const y = pt[1] - targetY;
      const z = pt[2];
      // Rotate around Y then X
      const rx = x * cy - z * sy;
      const rz1 = x * sy + z * cy;
      const ry = y * cp - rz1 * sp;
      const rz = y * sp + rz1 * cp;
      const depth = dist + rz;
      const scale = fov / Math.max(0.45, depth);
      return {
        x: cx + rx * scale,
        y: cyScreen - ry * scale,
        z: rz,
        s: scale
      };
    };
  }

  function shadeColor(hex, factor) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.min(255, Math.max(0, Math.round(((n >> 16) & 255) * factor)));
    const g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 255) * factor)));
    const b = Math.min(255, Math.max(0, Math.round((n & 255) * factor)));
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  function drawCapsule3D(ctx, p1, p2, radius1, radius2, baseHex) {
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy);
    if (len < 0.001) return;
    const nx = -dy / len;
    const ny = dx / len;
    const r1 = Math.max(2, radius1 * p1.s);
    const r2 = Math.max(2, radius2 * p2.s);

    const mx = (p1.x + p2.x) * 0.5;
    const my = (p1.y + p2.y) * 0.5;
    const rAvg = (r1 + r2) * 0.5;
    const grad = ctx.createLinearGradient(mx - nx * rAvg, my - ny * rAvg, mx + nx * rAvg, my + ny * rAvg);
    grad.addColorStop(0, shadeColor(baseHex, 0.50));
    grad.addColorStop(0.35, shadeColor(baseHex, 1.15));
    grad.addColorStop(0.65, shadeColor(baseHex, 0.92));
    grad.addColorStop(1, shadeColor(baseHex, 0.36));

    ctx.beginPath();
    ctx.moveTo(p1.x + nx * r1, p1.y + ny * r1);
    ctx.lineTo(p2.x + nx * r2, p2.y + ny * r2);
    ctx.arc(p2.x, p2.y, r2, Math.atan2(ny, nx), Math.atan2(-ny, -nx));
    ctx.lineTo(p1.x - nx * r1, p1.y - ny * r1);
    ctx.arc(p1.x, p1.y, r1, Math.atan2(-ny, -nx), Math.atan2(ny, nx));
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
  }

  function drawSphere3D(ctx, p, radius, baseHex, highlight) {
    const r = Math.max(2.2, radius * p.s);
    const grad = ctx.createRadialGradient(p.x - r * 0.34, p.y - r * 0.34, r * 0.08, p.x, p.y, r);
    grad.addColorStop(0, highlight || shadeColor(baseHex, 1.45));
    grad.addColorStop(0.45, baseHex);
    grad.addColorStop(1, shadeColor(baseHex, 0.32));
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
  }

  function drawFloor(ctx, w, h, proj, accent, isMini) {
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = isMini ? 0.6 : 1;
    const gridN = isMini ? 2 : 4;
    const step = isMini ? 0.45 : 0.35;
    for (let i = -gridN; i <= gridN; i++) {
      const a = proj([i * step, 0, -gridN * step]);
      const b = proj([i * step, 0, gridN * step]);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      const c = proj([-gridN * step, 0, i * step]);
      const d = proj([gridN * step, 0, i * step]);
      ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.stroke();
    }
    // Glowing center ring
    ctx.beginPath();
    const segs = isMini ? 20 : 36;
    const rad = 0.72;
    for (let k = 0; k <= segs; k++) {
      const th = (k / segs) * Math.PI * 2;
      const gp = proj([Math.cos(th) * rad, 0.002, Math.sin(th) * rad]);
      if (k === 0) ctx.moveTo(gp.x, gp.y);
      else ctx.lineTo(gp.x, gp.y);
    }
    ctx.strokeStyle = accent + '44';
    ctx.lineWidth = isMini ? 1.2 : 1.8;
    ctx.stroke();
  }

  function drawProp(ctx, proj, prop, pose, accent, phase) {
    if (!prop) return;
    if (prop === 'wall') {
      const isBack = pose.pelvis[2] < -0.02;
      const corners = isBack
        ? [[-0.55, 0, -0.22], [0.55, 0, -0.22], [0.55, 1.95, -0.22], [-0.55, 1.95, -0.22]]
        : [[0.50, 0, -0.50], [0.50, 0, 0.50], [0.50, 1.95, 0.50], [0.50, 1.95, -0.50]];
      const pts = corners.map(proj);
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    } else if (prop === 'bench') {
      const bx1 = pose.lAnk[0] < -0.5 ? -0.98 : -0.56;
      const bx2 = pose.lAnk[0] < -0.5 ? -0.62 : -0.18;
      const top = 0.40;
      const quad = [[bx1, top, -0.24], [bx2, top, -0.24], [bx2, top, 0.24], [bx1, top, 0.24]].map(proj);
      ctx.beginPath();
      ctx.moveTo(quad[0].x, quad[0].y);
      for (let i = 1; i < 4; i++) ctx.lineTo(quad[i].x, quad[i].y);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1;
      ctx.stroke();
      [[bx1, -0.22], [bx2, -0.22], [bx2, 0.22], [bx1, 0.22]].forEach((pair) => {
        const p1 = proj([pair[0], top, pair[1]]);
        const p2 = proj([pair[0], 0, pair[1]]);
        drawCapsule3D(ctx, p1, p2, 0.024, 0.024, '#48484a');
      });
    } else if (prop === 'dumbbell') {
      [pose.lWr, pose.rWr].forEach((wr) => {
        const p = proj(wr);
        const r = Math.max(4, 0.068 * p.s);
        ctx.fillStyle = '#0a84ff';
        ctx.strokeStyle = '#ffffff88';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(p.x - r * 1.1, p.y - r * 0.55, r * 2.2, r * 1.1, r * 0.35);
        ctx.fill();
        ctx.stroke();
      });
    } else if (prop === 'band') {
      const a = proj(pose.lWr);
      const b = proj(pose.rWr);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    } else if (prop === 'aura') {
      const c = proj(pose.chest);
      const rad = (0.36 + wave(phase) * 0.22) * c.s;
      const g = ctx.createRadialGradient(c.x, c.y, rad * 0.1, c.x, c.y, rad);
      g.addColorStop(0, accent + '55');
      g.addColorStop(1, accent + '00');
      ctx.beginPath();
      ctx.arc(c.x, c.y, rad, 0, Math.PI * 2);
      ctx.fillStyle = g;
      ctx.fill();
    }
  }

  function renderFrame(ctx, w, h, exId, group, phase, yaw, pitch, isMini) {
    const meta = getExerciseMeta(exId, group);
    const accent = meta.accent;
    const pose = samplePose(exId, group, phase);

    // Determine dynamic zoom so both standing and floor poses frame tightly
    const isFloor = Math.max(pose.head[1], pose.pelvis[1], pose.lAnk[1]) < 1.12;
    const zoom = isMini ? (isFloor ? 1.18 : 1.04) : (isFloor ? 1.16 : 0.96);
    const proj = createProjector(w, h, yaw, pitch, zoom);

    ctx.clearRect(0, 0, w, h);

    // Studio radial backdrop
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.38, Math.min(w, h) * 0.08, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    bg.addColorStop(0, '#1e2430');
    bg.addColorStop(0.6, '#0b0d12');
    bg.addColorStop(1, '#040507');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    drawFloor(ctx, w, h, proj, accent, isMini);

    // Dynamic contact shadow
    const shCenter = proj([(pose.pelvis[0] + pose.chest[0]) * 0.5, 0.005, (pose.pelvis[2] + pose.chest[2]) * 0.5]);
    const airFactor = Math.max(0.5, 1.0 - Math.max(0, pose.lAnk[1] - 0.12) * 0.7);
    ctx.beginPath();
    ctx.ellipse(shCenter.x, shCenter.y, (isFloor ? 0.62 : 0.36) * shCenter.s * airFactor, (isFloor ? 0.22 : 0.14) * shCenter.s * airFactor, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.48)';
    ctx.fill();

    if (meta.prop === 'wall' || meta.prop === 'bench' || meta.prop === 'aura') {
      drawProp(ctx, proj, meta.prop, pose, accent, phase);
    }

    // Project joints
    const P = {};
    Object.keys(pose).forEach((k) => { P[k] = proj(pose[k]); });

    const bodyCol = '#d1d5db';
    const limbDark = '#9ca3af';
    const coreAccent = (group === 'core') ? accent : bodyCol;
    const upperAccent = (group === 'upper' || group === 'hiit' || group === 'fullbody') ? accent : bodyCol;
    const lowerAccent = (group === 'lower' || group === 'hiit' || group === 'fullbody') ? accent : limbDark;

    // Build depth-sorted drawables
    const items = [];
    const pushSeg = (a, b, r1, r2, col) => {
      items.push({ z: (a.z + b.z) * 0.5, fn: () => drawCapsule3D(ctx, a, b, r1, r2, col) });
    };
    const pushBall = (p, r, col, hi) => {
      items.push({ z: p.z, fn: () => drawSphere3D(ctx, p, r, col, hi) });
    };

    // Sculpted 3D torso panel (shoulders to hips)
    items.push({
      z: (P.chest.z + P.pelvis.z) * 0.5,
      fn: () => {
        const g = ctx.createLinearGradient(P.chest.x, P.chest.y, P.pelvis.x, P.pelvis.y);
        g.addColorStop(0, shadeColor(upperAccent, 1.1));
        g.addColorStop(0.55, shadeColor(coreAccent, 0.9));
        g.addColorStop(1, shadeColor(bodyCol, 0.55));
        ctx.beginPath();
        ctx.moveTo(P.lSh.x, P.lSh.y);
        ctx.lineTo(P.rSh.x, P.rSh.y);
        ctx.lineTo(P.rHip.x, P.rHip.y);
        ctx.lineTo(P.lHip.x, P.lHip.y);
        ctx.closePath();
        ctx.fillStyle = g;
        ctx.fill();
      }
    });

    // Spine & Neck
    pushSeg(P.pelvis, P.waist, 0.115, 0.105, coreAccent);
    pushSeg(P.waist, P.chest, 0.110, 0.130, upperAccent);
    pushSeg(P.chest, P.neck, 0.068, 0.055, bodyCol);

    // Arms
    pushSeg(P.lSh, P.lEl, 0.058, 0.046, upperAccent);
    pushSeg(P.lEl, P.lWr, 0.045, 0.036, bodyCol);
    pushSeg(P.rSh, P.rEl, 0.058, 0.046, upperAccent);
    pushSeg(P.rEl, P.rWr, 0.045, 0.036, bodyCol);

    // Legs
    pushSeg(P.lHip, P.lKnee, 0.082, 0.062, lowerAccent);
    pushSeg(P.lKnee, P.lAnk, 0.060, 0.042, limbDark);
    pushSeg(P.lAnk, P.lToe, 0.042, 0.032, '#e5e7eb');

    pushSeg(P.rHip, P.rKnee, 0.082, 0.062, lowerAccent);
    pushSeg(P.rKnee, P.rAnk, 0.060, 0.042, limbDark);
    pushSeg(P.rAnk, P.rToe, 0.042, 0.032, '#e5e7eb');

    // Joints
    pushBall(P.lSh, 0.062, upperAccent);
    pushBall(P.rSh, 0.062, upperAccent);
    pushBall(P.lEl, 0.044, '#e5e7eb');
    pushBall(P.rEl, 0.044, '#e5e7eb');
    pushBall(P.lWr, 0.036, accent);
    pushBall(P.rWr, 0.036, accent);
    pushBall(P.lKnee, 0.056, '#e5e7eb');
    pushBall(P.rKnee, 0.056, '#e5e7eb');

    // Head + Direction Visor
    pushBall(P.head, 0.122, '#f3f4f6', '#ffffff');
    items.push({
      z: P.head.z - 0.11,
      fn: () => {
        const vx = (pose.head[0] + Math.sin(0) * 0.09);
        const vp = proj([vx, pose.head[1] + 0.01, pose.head[2] + 0.095]);
        if (vp.z < P.head.z + 0.02) {
          ctx.beginPath();
          ctx.arc(vp.x, vp.y, Math.max(1.8, 0.032 * vp.s), 0, Math.PI * 2);
          ctx.fillStyle = accent;
          ctx.fill();
        }
      }
    });

    items.sort((a, b) => b.z - a.z);
    items.forEach((it) => it.fn());

    if (meta.prop === 'dumbbell' || meta.prop === 'band') {
      drawProp(ctx, proj, meta.prop, pose, accent, phase);
    }
  }

  function renderStaticPreview(canvas, exId, group) {
    if (!canvas) return;
    const w = canvas.width || 112;
    const h = canvas.height || 112;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const meta = getExerciseMeta(exId, group);
    renderFrame(ctx, w, h, exId, group, 0.36, meta.viewYaw, 0.24, true);
  }

  function createPlayer(canvas, opts) {
    const o = opts || {};
    const ctx = canvas ? canvas.getContext('2d') : null;
    let exId = o.exId || 'pushup_std';
    let group = o.group || 'upper';
    let yaw = getExerciseMeta(exId, group).viewYaw;
    let pitch = 0.24;
    let speed = 1.0;
    let paused = false;
    let running = false;
    let rafId = null;
    let phase = 0;
    let lastTs = 0;

    // Pointer drag for 360° smooth orbit
    let dragging = false;
    let lastX = 0;
    let lastY = 0;

    function resize() {
      if (!canvas) return { w: 300, h: 160 };
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const cssW = Math.max(120, Math.round(rect.width || canvas.clientWidth || 300));
      const cssH = Math.max(100, Math.round(rect.height || canvas.clientHeight || 160));
      const needW = Math.round(cssW * dpr);
      const needH = Math.round(cssH * dpr);
      if (canvas.width !== needW || canvas.height !== needH) {
        canvas.width = needW;
        canvas.height = needH;
      }
      if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { w: cssW, h: cssH };
    }

    function drawOnce() {
      if (!ctx) return;
      const sz = resize();
      renderFrame(ctx, sz.w, sz.h, exId, group, phase, yaw, pitch, false);
    }

    function loop(ts) {
      if (!running) return;
      if (!lastTs) lastTs = ts;
      const dt = Math.min(0.08, (ts - lastTs) / 1000);
      lastTs = ts;
      if (!paused && !document.hidden) {
        phase = (phase + dt * 0.42 * speed) % 1;
        if (!dragging) {
          yaw += dt * 0.14;
        }
      }
      drawOnce();
      rafId = requestAnimationFrame(loop);
    }

    if (canvas) {
      canvas.addEventListener('pointerdown', (e) => {
        dragging = true;
        lastX = e.clientX;
        lastY = e.clientY;
        if (canvas.setPointerCapture) {
          try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        }
        e.stopPropagation();
      });
      canvas.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        yaw += dx * 0.014;
        pitch = Math.max(-0.18, Math.min(0.72, pitch + dy * 0.008));
        drawOnce();
        e.stopPropagation();
      });
      const endDrag = (e) => {
        dragging = false;
        if (e) e.stopPropagation();
      };
      canvas.addEventListener('pointerup', endDrag);
      canvas.addEventListener('pointercancel', endDrag);
    }

    return {
      setExercise: (nextId, nextGroup) => {
        const changed = nextId !== exId || nextGroup !== group;
        exId = nextId || 'pushup_std';
        group = nextGroup || 'upper';
        if (changed) {
          yaw = getExerciseMeta(exId, group).viewYaw;
          pitch = 0.24;
          phase = 0;
        }
        drawOnce();
      },
      setPaused: (val) => {
        paused = Boolean(val);
      },
      setSpeed: (mult) => {
        speed = Math.max(0.25, Math.min(2.5, Number(mult) || 1.0));
      },
      resetAngle: () => {
        yaw = getExerciseMeta(exId, group).viewYaw;
        pitch = 0.24;
        drawOnce();
      },
      start: () => {
        if (running) {
          drawOnce();
          return;
        }
        running = true;
        lastTs = 0;
        drawOnce();
        rafId = requestAnimationFrame(loop);
      },
      stop: () => {
        running = false;
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
      }
    };
  }

  global.Exercise3D = {
    getExerciseMeta: getExerciseMeta,
    renderStaticPreview: renderStaticPreview,
    createPlayer: createPlayer
  };
})(window);
