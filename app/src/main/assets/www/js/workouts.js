(function (global) {
  'use strict';

  const STORAGE_KEY = 'goojodoq_ai_fit_v1';

  const GROUP_META = {
    upper: { label: 'Thân trên', icon: '💪', color: '#38bdf8' },
    lower: { label: 'Chân & Mông', icon: '🦵', color: '#a78bfa' },
    core: { label: 'Bụng & Core', icon: '🔥', color: '#f97316' },
    hiit: { label: 'HIIT Đốt mỡ', icon: '⚡', color: '#facc15' },
    fullbody: { label: 'Toàn thân', icon: '🏋️', color: '#2dd4bf' },
    recovery: { label: 'Giãn cơ', icon: '🧘', color: '#4ade80' }
  };

  const EQUIPMENT_META = {
    none: 'Không dụng cụ',
    dumbbell: 'Tạ tay',
    band: 'Dây kháng lực'
  };

  const EXERCISE_LIBRARY = [
    // ===== UPPER BODY (BODYWEIGHT) =====
    {
      id: 'pushup_wall',
      name: 'Chống đẩy tường',
      group: 'upper',
      equipment: 'none',
      impact: 'low',
      difficulty: 1,
      type: 'reps',
      baseSets: 3,
      baseRepsOrSec: 12,
      restSec: 40,
      kcalPerMin: 4.5,
      tip: 'Giữ thân thẳng từ đầu đến gót, hạ ngực gần chạm tường.',
      progressionId: 'pushup_knee',
      regressionId: null
    },
    {
      id: 'pushup_knee',
      name: 'Chống đẩy quỳ gối',
      group: 'upper',
      equipment: 'none',
      impact: 'low',
      difficulty: 2,
      type: 'reps',
      baseSets: 3,
      baseRepsOrSec: 10,
      restSec: 45,
      kcalPerMin: 5.8,
      tip: 'Siết bụng, khép khuỷu góc 45°, không võng lưng dưới.',
      progressionId: 'pushup_std',
      regressionId: 'pushup_wall'
    },
    {
      id: 'pushup_std',
      name: 'Hít đất cơ bản',
      group: 'upper',
      equipment: 'none',
      impact: 'low',
      difficulty: 3,
      type: 'reps',
      baseSets: 3,
      baseRepsOrSec: 12,
      restSec: 45,
      kcalPerMin: 7.2,
      tip: 'Hạ chậm 2 giây, đẩy mạnh lên, mắt nhìn hơi chếch trước.',
      progressionId: 'pushup_wide',
      regressionId: 'pushup_knee'
    },
    {
      id: 'pushup_wide',
      name: 'Hít đất tay rộng',
      group: 'upper',
      equipment: 'none',
      impact: 'low',
      difficulty: 4,
      type: 'reps',
      baseSets: 4,
      baseRepsOrSec: 12,
      restSec: 45,
      kcalPerMin: 7.8,
      tip: 'Đặt tay rộng hơn vai 10–15cm để ăn sâu vào cơ ngực ngoài.',
      progressionId: 'pushup_diamond',
      regressionId: 'pushup_std'
    },
    {
      id: 'pushup_diamond',
      name: 'Hít đất kim cương',
      group: 'upper',
      equipment: 'none',
      impact: 'low',
      difficulty: 5,
      type: 'reps',
      baseSets: 4,
      baseRepsOrSec: 10,
      restSec: 50,
      kcalPerMin: 8.5,
      tip: 'Hai bàn tay tạo hình tam giác dưới ngực, tập trung tay sau.',
      progressionId: 'pushup_decline',
      regressionId: 'pushup_wide'
    },
    {
      id: 'pushup_decline',
      name: 'Hít đất kê cao chân',
      group: 'upper',
      equipment: 'none',
      impact: 'low',
      difficulty: 5,
      type: 'reps',
      baseSets: 4,
      baseRepsOrSec: 10,
      restSec: 55,
      kcalPerMin: 9.0,
      tip: 'Gác mũi chân lên ghế chắc chắn, gồng chặt cơ core khi hạ.',
      progressionId: null,
      regressionId: 'pushup_diamond'
    },
    {
      id: 'tricep_dip',
      name: 'Nhún tay sau trên ghế',
      group: 'upper',
      equipment: 'none',
      impact: 'low',
      difficulty: 2,
      type: 'reps',
      baseSets: 3,
      baseRepsOrSec: 12,
      restSec: 45,
      kcalPerMin: 6.0,
      tip: 'Giữ lưng sát mép ghế, hạ khuỷu tay khoảng 90° rồi đẩy lên.',
      progressionId: 'pike_pushup',
      regressionId: null
    },
    {
      id: 'pike_pushup',
      name: 'Hít đất chữ V (vai)',
      group: 'upper',
      equipment: 'none',
      impact: 'low',
      difficulty: 4,
      type: 'reps',
      baseSets: 3,
      baseRepsOrSec: 10,
      restSec: 50,
      kcalPerMin: 7.5,
      tip: 'Đẩy hông cao tạo chữ V ngược, hạ đỉnh đầu hướng về phía trước tay.',
      progressionId: null,
      regressionId: 'tricep_dip'
    },
    {
      id: 'superman_pull',
      name: 'Siêu nhân kéo lưng',
      group: 'upper',
      equipment: 'none',
      impact: 'low',
      difficulty: 2,
      type: 'reps',
      baseSets: 3,
      baseRepsOrSec: 14,
      restSec: 40,
      kcalPerMin: 5.5,
      tip: 'Nằm sấp nâng ngực nhẹ, kéo khuỷu tay về sườn và siết bả vai 2 giây.',
      progressionId: null,
      regressionId: null
    },
    // Upper with Dumbbell
    {
      id: 'db_floor_press',
      name: 'Đẩy ngực tạ tay nằm sàn',
      group: 'upper',
      equipment: 'dumbbell',
      impact: 'low',
      difficulty: 3,
      type: 'reps',
      baseSets: 4,
      baseRepsOrSec: 12,
      restSec: 50,
      kcalPerMin: 6.8,
      tip: 'Hạ bắp tay chạm nhẹ sàn, đẩy thẳng lên nhưng không khóa khớp khuỷu.',
      progressionId: 'db_row_bent',
      regressionId: 'pushup_std'
    },
    {
      id: 'db_row_bent',
      name: 'Chèo tạ tay gập người',
      group: 'upper',
      equipment: 'dumbbell',
      impact: 'low',
      difficulty: 3,
      type: 'reps',
      baseSets: 4,
      baseRepsOrSec: 12,
      restSec: 50,
      kcalPerMin: 7.4,
      tip: 'Giữ lưng thẳng, gập hông 45°, kéo tạ về hông và siết cơ lưng.',
      progressionId: 'db_shoulder_press',
      regressionId: 'superman_pull'
    },
    {
      id: 'db_shoulder_press',
      name: 'Đẩy vai tạ tay đứng',
      group: 'upper',
      equipment: 'dumbbell',
      impact: 'low',
      difficulty: 3,
      type: 'reps',
      baseSets: 3,
      baseRepsOrSec: 12,
      restSec: 50,
      kcalPerMin: 7.2,
      tip: 'Siết mông và bụng để tránh ưỡn lưng khi đẩy tạ qua đầu.',
      progressionId: null,
      regressionId: 'pike_pushup'
    },
    {
      id: 'db_curl',
      name: 'Cuốn tạ tay trước',
      group: 'upper',
      equipment: 'dumbbell',
      impact: 'low',
      difficulty: 2,
      type: 'reps',
      baseSets: 3,
      baseRepsOrSec: 12,
      restSec: 40,
      kcalPerMin: 5.5,
      tip: 'Cố định khuỷu tay sát sườn, hạ tạ chậm có kiểm soát.',
      progressionId: null,
      regressionId: null
    },
    // Upper with Band
    {
      id: 'band_row',
      name: 'Kéo lưng dây kháng lực',
      group: 'upper',
      equipment: 'band',
      impact: 'low',
      difficulty: 2,
      type: 'reps',
      baseSets: 3,
      baseRepsOrSec: 15,
      restSec: 40,
      kcalPerMin: 5.8,
      tip: 'Ngồi móc dây vào bàn chân, kéo khuỷu ra sau và ép chặt hai bả vai.',
      progressionId: 'band_chest_press',
      regressionId: 'superman_pull'
    },
    {
      id: 'band_chest_press',
      name: 'Ép ngực dây kháng lực',
      group: 'upper',
      equipment: 'band',
      impact: 'low',
      difficulty: 3,
      type: 'reps',
      baseSets: 3,
      baseRepsOrSec: 14,
      restSec: 45,
      kcalPerMin: 6.2,
      tip: 'Vòng dây qua lưng, đẩy thẳng tay ra trước và giữ đỉnh 1 giây.',
      progressionId: null,
      regressionId: 'band_row'
    },

    // ===== LOWER BODY =====
    {
      id: 'squat_body',
      name: 'Squat đứng lên ngồi xuống',
      group: 'lower',
      equipment: 'none',
      impact: 'low',
      difficulty: 1,
      type: 'reps',
      baseSets: 3,
      baseRepsOrSec: 15,
      restSec: 45,
      kcalPerMin: 7.0,
      tip: 'Đẩy hông ra sau như ngồi ghế, đầu gối mở theo hướng mũi chân.',
      progressionId: 'squat_tempo',
      regressionId: null
    },
    {
      id: 'squat_tempo',
      name: 'Squat hạ chậm 3 giây',
      group: 'lower',
      equipment: 'none',
      impact: 'low',
      difficulty: 2,
      type: 'reps',
      baseSets: 4,
      baseRepsOrSec: 12,
      restSec: 45,
      kcalPerMin: 7.6,
      tip: 'Đếm 3-1-1: hạ chậm 3 giây, dừng đáy 1 giây, đứng nhanh lên.',
      progressionId: 'lunge_alt',
      regressionId: 'squat_body'
    },
    {
      id: 'lunge_alt',
      name: 'Chùng chân luân phiên (Lunge)',
      group: 'lower',
      equipment: 'none',
      impact: 'low',
      difficulty: 3,
      type: 'reps',
      baseSets: 3,
      baseRepsOrSec: 16,
      restSec: 50,
      kcalPerMin: 8.2,
      tip: 'Bước dài vừa đủ để hai đầu gối vuông 90°, thân trên giữ thẳng.',
      progressionId: 'squat_jump',
      regressionId: 'squat_tempo'
    },
    {
      id: 'squat_jump',
      name: 'Squat bật nhảy',
      group: 'lower',
      equipment: 'none',
      impact: 'high',
      difficulty: 4,
      type: 'reps',
      baseSets: 3,
      baseRepsOrSec: 12,
      restSec: 55,
      kcalPerMin: 10.5,
      tip: 'Tiếp đất êm bằng mũi chân rồi lăn về gót, giảm chấn cho gối.',
      progressionId: 'bulgarian_split',
      regressionId: 'squat_tempo'
    },
    {
      id: 'bulgarian_split',
      name: 'Squat 1 chân kê ghế',
      group: 'lower',
      equipment: 'none',
      impact: 'low',
      difficulty: 5,
      type: 'reps',
      baseSets: 3,
      baseRepsOrSec: 10,
      restSec: 60,
      kcalPerMin: 9.2,
      tip: 'Thực hiện mỗi chân 10 lần, trọng tâm dồn vào gót chân trước.',
      progressionId: null,
      regressionId: 'lunge_alt'
    },
    {
      id: 'glute_bridge',
      name: 'Nâng hông (Glute Bridge)',
      group: 'lower',
      equipment: 'none',
      impact: 'low',
      difficulty: 1,
      type: 'reps',
      baseSets: 3,
      baseRepsOrSec: 15,
      restSec: 35,
      kcalPerMin: 5.5,
      tip: 'Nâng hông siết chặt mông 2 giây trên đỉnh, không ưỡn quá lưng.',
      progressionId: 'glute_bridge_single',
      regressionId: null
    },
    {
      id: 'glute_bridge_single',
      name: 'Nâng hông 1 chân',
      group: 'lower',
      equipment: 'none',
      impact: 'low',
      difficulty: 3,
      type: 'reps',
      baseSets: 3,
      baseRepsOrSec: 12,
      restSec: 45,
      kcalPerMin: 6.5,
      tip: 'Giữ hông cân bằng không nghiêng, đổi chân sau mỗi hiệp.',
      progressionId: null,
      regressionId: 'glute_bridge'
    },
    {
      id: 'wall_sit',
      name: 'Ngồi tựa tường giữ tĩnh',
      group: 'lower',
      equipment: 'none',
      impact: 'low',
      difficulty: 2,
      type: 'time',
      baseSets: 3,
      baseRepsOrSec: 40,
      restSec: 45,
      kcalPerMin: 6.2,
      tip: 'Đùi song song với sàn, lưng áp sát tường, thở đều.',
      progressionId: null,
      regressionId: 'squat_body'
    },
    {
      id: 'calf_raise',
      name: 'Nhón bắp chân đứng',
      group: 'lower',
      equipment: 'none',
      impact: 'low',
      difficulty: 1,
      type: 'reps',
      baseSets: 3,
      baseRepsOrSec: 20,
      restSec: 30,
      kcalPerMin: 4.5,
      tip: 'Nhón cao hết cỡ, giữ đỉnh 1 giây rồi hạ chậm.',
      progressionId: null,
      regressionId: null
    },
    {
      id: 'db_goblet_squat',
      name: 'Goblet Squat ôm tạ',
      group: 'lower',
      equipment: 'dumbbell',
      impact: 'low',
      difficulty: 3,
      type: 'reps',
      baseSets: 4,
      baseRepsOrSec: 12,
      restSec: 55,
      kcalPerMin: 8.6,
      tip: 'Ôm tạ sát ngực, giữ lưng thẳng đứng và xuống sâu hết mức thoải mái.',
      progressionId: 'db_rdl',
      regressionId: 'squat_tempo'
    },
    {
      id: 'db_rdl',
      name: 'Deadlift kiểu Romania (RDL)',
      group: 'lower',
      equipment: 'dumbbell',
      impact: 'low',
      difficulty: 3,
      type: 'reps',
      baseSets: 4,
      baseRepsOrSec: 12,
      restSec: 55,
      kcalPerMin: 8.4,
      tip: 'Đẩy hông ra sau, lưng thẳng, cảm nhận đùi sau căng rồi kéo lên.',
      progressionId: null,
      regressionId: 'glute_bridge_single'
    },
    {
      id: 'band_squat',
      name: 'Squat dây kháng lực',
      group: 'lower',
      equipment: 'band',
      impact: 'low',
      difficulty: 2,
      type: 'reps',
      baseSets: 4,
      baseRepsOrSec: 14,
      restSec: 45,
      kcalPerMin: 7.4,
      tip: 'Mở nhẹ đầu gối chống lại lực dây để kích hoạt tối đa cơ mông.',
      progressionId: null,
      regressionId: 'squat_body'
    },

    // ===== CORE & ABS =====
    {
      id: 'plank_std',
      name: 'Plank cơ bản',
      group: 'core',
      equipment: 'none',
      impact: 'low',
      difficulty: 2,
      type: 'time',
      baseSets: 3,
      baseRepsOrSec: 35,
      restSec: 35,
      kcalPerMin: 5.5,
      tip: 'Siết bụng và mông, vai thẳng hàng khuỷu tay, không võng lưng.',
      progressionId: 'shoulder_tap',
      regressionId: null
    },
    {
      id: 'shoulder_tap',
      name: 'Plank chạm vai luân phiên',
      group: 'core',
      equipment: 'none',
      impact: 'low',
      difficulty: 3,
      type: 'time',
      baseSets: 3,
      baseRepsOrSec: 40,
      restSec: 40,
      kcalPerMin: 7.0,
      tip: 'Mở chân rộng bằng hông để giữ thân người không lắc khi chạm vai.',
      progressionId: 'mountain_climber',
      regressionId: 'plank_std'
    },
    {
      id: 'mountain_climber',
      name: 'Leo núi (Mountain Climber)',
      group: 'core',
      equipment: 'none',
      impact: 'low',
      difficulty: 3,
      type: 'time',
      baseSets: 3,
      baseRepsOrSec: 35,
      restSec: 40,
      kcalPerMin: 10.2,
      tip: 'Kéo gối về gần ngực theo nhịp đều, giữ hông thấp và ổn định.',
      progressionId: 'burpee_mod',
      regressionId: 'shoulder_tap'
    },
    {
      id: 'dead_bug',
      name: 'Con bọ chết (Dead Bug)',
      group: 'core',
      equipment: 'none',
      impact: 'low',
      difficulty: 2,
      type: 'reps',
      baseSets: 3,
      baseRepsOrSec: 12,
      restSec: 35,
      kcalPerMin: 5.0,
      tip: 'Ép chặt lưng dưới xuống sàn suốt động tác, duỗi tay chân đối diện.',
      progressionId: 'bicycle_crunch',
      regressionId: null
    },
    {
      id: 'bicycle_crunch',
      name: 'Gập bụng đạp xe',
      group: 'core',
      equipment: 'none',
      impact: 'low',
      difficulty: 3,
      type: 'reps',
      baseSets: 3,
      baseRepsOrSec: 20,
      restSec: 40,
      kcalPerMin: 7.4,
      tip: 'Xoay vai chạm khuỷu hướng về gối đối diện, không giật cổ.',
      progressionId: 'leg_raise',
      regressionId: 'dead_bug'
    },
    {
      id: 'leg_raise',
      name: 'Nâng chân nằm (Bụng dưới)',
      group: 'core',
      equipment: 'none',
      impact: 'low',
      difficulty: 3,
      type: 'reps',
      baseSets: 3,
      baseRepsOrSec: 12,
      restSec: 40,
      kcalPerMin: 6.5,
      tip: 'Hạ chân chậm không chạm sàn, lưng dưới luôn dán sát mặt thảm.',
      progressionId: 'hollow_hold',
      regressionId: 'dead_bug'
    },
    {
      id: 'hollow_hold',
      name: 'Giữ thân rỗng (Hollow Hold)',
      group: 'core',
      equipment: 'none',
      impact: 'low',
      difficulty: 4,
      type: 'time',
      baseSets: 3,
      baseRepsOrSec: 30,
      restSec: 45,
      kcalPerMin: 7.2,
      tip: 'Nâng nhẹ vai và gót chân khỏi sàn, ép chặt rốn xuống thảm.',
      progressionId: null,
      regressionId: 'leg_raise'
    },

    // ===== HIIT & FULL BODY =====
    {
      id: 'march_fast',
      name: 'Nâng gối bước nhanh tại chỗ',
      group: 'hiit',
      equipment: 'none',
      impact: 'low',
      difficulty: 1,
      type: 'time',
      baseSets: 3,
      baseRepsOrSec: 40,
      restSec: 25,
      kcalPerMin: 7.5,
      tip: 'Đánh tay mạnh và nâng gối cao ngang hông, êm gối.',
      progressionId: 'jumping_jack',
      regressionId: null
    },
    {
      id: 'jumping_jack',
      name: 'Bật nhảy vỗ tay (Jumping Jack)',
      group: 'hiit',
      equipment: 'none',
      impact: 'high',
      difficulty: 2,
      type: 'time',
      baseSets: 3,
      baseRepsOrSec: 40,
      restSec: 30,
      kcalPerMin: 9.8,
      tip: 'Giữ nhịp thở đều, đáp đất nhẹ nhàng bằng mũi chân.',
      progressionId: 'high_knees',
      regressionId: 'march_fast'
    },
    {
      id: 'high_knees',
      name: 'Chạy nâng cao đùi',
      group: 'hiit',
      equipment: 'none',
      impact: 'high',
      difficulty: 4,
      type: 'time',
      baseSets: 3,
      baseRepsOrSec: 35,
      restSec: 35,
      kcalPerMin: 11.5,
      tip: 'Nâng đùi song song sàn, gồng bụng giữ lưng thẳng.',
      progressionId: 'burpee_full',
      regressionId: 'march_fast'
    },
    {
      id: 'burpee_mod',
      name: 'Burpee bước chân (không nhảy)',
      group: 'fullbody',
      equipment: 'none',
      impact: 'low',
      difficulty: 3,
      type: 'reps',
      baseSets: 3,
      baseRepsOrSec: 10,
      restSec: 50,
      kcalPerMin: 9.5,
      tip: 'Chống tay, bước từng chân ra sau thành plank rồi thu về đứng dậy.',
      progressionId: 'burpee_full',
      regressionId: 'march_fast'
    },
    {
      id: 'burpee_full',
      name: 'Burpee bật nhảy toàn thân',
      group: 'fullbody',
      equipment: 'none',
      impact: 'high',
      difficulty: 5,
      type: 'reps',
      baseSets: 3,
      baseRepsOrSec: 10,
      restSec: 55,
      kcalPerMin: 13.0,
      tip: 'Nhịp liên tục: hạ người, hít đất nhẹ, bật chân lên và nhảy vỗ tay.',
      progressionId: null,
      regressionId: 'burpee_mod'
    },
    {
      id: 'db_thruster',
      name: 'Thruster tạ tay toàn thân',
      group: 'fullbody',
      equipment: 'dumbbell',
      impact: 'low',
      difficulty: 4,
      type: 'reps',
      baseSets: 3,
      baseRepsOrSec: 10,
      restSec: 55,
      kcalPerMin: 11.0,
      tip: 'Kết hợp squat rồi tận dụng đà đứng đẩy thẳng tạ qua đầu.',
      progressionId: null,
      regressionId: 'burpee_mod'
    },

    // ===== INJURY-SAFE & MOBILITY EXERCISES (v4.3.0) =====
    {
      id: 'wall_angel',
      name: 'Trượt tay sát tường mở vai (Wall Angel)',
      group: 'upper',
      equipment: 'none',
      impact: 'low',
      difficulty: 1,
      type: 'reps',
      baseSets: 3,
      baseRepsOrSec: 12,
      restSec: 30,
      kcalPerMin: 3.5,
      tip: 'Áp lưng và cánh tay sát tường, trượt chậm lên xuống để mở vai, giảm đau mỏi.',
      progressionId: null,
      regressionId: null
    },
    {
      id: 'shadow_boxing',
      name: 'Đấm gió Cardio tại chỗ (Shadow Boxing)',
      group: 'hiit',
      equipment: 'none',
      impact: 'low',
      difficulty: 2,
      type: 'time',
      baseSets: 3,
      baseRepsOrSec: 40,
      restSec: 25,
      kcalPerMin: 8.8,
      tip: 'Đứng vững hoặc ngồi thẳng, đấm luân phiên nhanh giúp đốt mỡ mạnh mà không tác động gối.',
      progressionId: null,
      regressionId: null
    },
    {
      id: 'seated_punch_march',
      name: 'Đánh tay mạnh + Nâng gối nhẹ',
      group: 'hiit',
      equipment: 'none',
      impact: 'low',
      difficulty: 1,
      type: 'time',
      baseSets: 3,
      baseRepsOrSec: 40,
      restSec: 25,
      kcalPerMin: 7.2,
      tip: 'Bước nhẹ tại chỗ kết hợp đánh tay đều nhịp, êm khớp lưng và gối.',
      progressionId: null,
      regressionId: null
    },
    {
      id: 'clamshell',
      name: 'Mở hông vỏ sò nằm nghiêng (Clamshell)',
      group: 'lower',
      equipment: 'none',
      impact: 'low',
      difficulty: 1,
      type: 'reps',
      baseSets: 3,
      baseRepsOrSec: 15,
      restSec: 30,
      kcalPerMin: 4.8,
      tip: 'Nằm nghiêng co gối, mở gối trên siết mông ngoài — an toàn tuyệt đối cho gối, lưng và tay.',
      progressionId: null,
      regressionId: null
    },
    {
      id: 'standing_knee_drive',
      name: 'Kéo gối đứng siết bụng (Standing Core)',
      group: 'core',
      equipment: 'none',
      impact: 'low',
      difficulty: 2,
      type: 'reps',
      baseSets: 3,
      baseRepsOrSec: 20,
      restSec: 30,
      kcalPerMin: 7.0,
      tip: 'Đứng thẳng nâng gối chéo bụng siết cơ core, không cần chống tay hay nằm gập lưng.',
      progressionId: null,
      regressionId: null
    },
    {
      id: 'side_plank_knee',
      name: 'Plank nghiêng quỳ gối',
      group: 'core',
      equipment: 'none',
      impact: 'low',
      difficulty: 2,
      type: 'time',
      baseSets: 3,
      baseRepsOrSec: 30,
      restSec: 30,
      kcalPerMin: 5.4,
      tip: 'Tựa cẳng tay và gối nâng hông thẳng hàng, bảo vệ cột sống thắt lưng.',
      progressionId: null,
      regressionId: null
    },

    // ===== RECOVERY & MOBILITY =====
    {
      id: 'cat_cow',
      name: 'Giãn cột sống Mèo – Bò',
      group: 'recovery',
      equipment: 'none',
      impact: 'low',
      difficulty: 1,
      type: 'time',
      baseSets: 2,
      baseRepsOrSec: 45,
      restSec: 15,
      kcalPerMin: 2.5,
      tip: 'Hít vào võng lưng mở ngực, thở ra cuộn tròn lưng lên cao.',
      progressionId: null,
      regressionId: null
    },
    {
      id: 'child_pose',
      name: 'Tư thế em bé thả lỏng vai',
      group: 'recovery',
      equipment: 'none',
      impact: 'low',
      difficulty: 1,
      type: 'time',
      baseSets: 2,
      baseRepsOrSec: 45,
      restSec: 15,
      kcalPerMin: 2.0,
      tip: 'Ngồi lùi về gót chân, vươn dài hai tay và hít thở sâu bằng bụng.',
      progressionId: null,
      regressionId: null
    },
    {
      id: 'hip_flexor_stretch',
      name: 'Giãn cơ gập hông & đùi trước',
      group: 'recovery',
      equipment: 'none',
      impact: 'low',
      difficulty: 1,
      type: 'time',
      baseSets: 2,
      baseRepsOrSec: 40,
      restSec: 15,
      kcalPerMin: 2.3,
      tip: 'Bước 1 chân trước, đẩy nhẹ hông tới cho đến khi thấy căng dễ chịu.',
      progressionId: null,
      regressionId: null
    },
    {
      id: 'hamstring_stretch',
      name: 'Giãn cơ đùi sau & lưng dưới',
      group: 'recovery',
      equipment: 'none',
      impact: 'low',
      difficulty: 1,
      type: 'time',
      baseSets: 2,
      baseRepsOrSec: 40,
      restSec: 15,
      kcalPerMin: 2.3,
      tip: 'Giữ lưng thẳng, gập nhẹ từ hông, không gù lưng cố chạm mũi chân.',
      progressionId: null,
      regressionId: null
    },
    {
      id: 'box_breathing',
      name: 'Hít thở hồi phục 4-4-4-4',
      group: 'recovery',
      equipment: 'none',
      impact: 'low',
      difficulty: 1,
      type: 'time',
      baseSets: 2,
      baseRepsOrSec: 60,
      restSec: 10,
      kcalPerMin: 1.8,
      tip: 'Hít 4s, giữ 4s, thở 4s, nghỉ 4s giúp hạ nhịp tim nhanh.',
      progressionId: null,
      regressionId: null
    }
  ];

  const EXERCISE_MAP = {};
  EXERCISE_LIBRARY.forEach((ex) => { EXERCISE_MAP[ex.id] = ex; });

  function buildItem(exId, overrides) {
    const ex = EXERCISE_MAP[exId];
    if (!ex) return null;
    return Object.assign({
      uid: exId + '_' + Math.random().toString(36).slice(2, 7),
      exerciseId: ex.id,
      name: ex.name,
      group: ex.group,
      type: ex.type,
      sets: ex.baseSets,
      target: ex.baseRepsOrSec,
      restSec: ex.restSec,
      tip: ex.tip
    }, overrides || {});
  }

  function createDefaultWeekPlan() {
    return [
      {
        dayIndex: 0,
        shortLabel: 'T2',
        title: 'Thân trên & Bụng',
        focus: 'upper',
        isRest: false,
        exercises: [
          buildItem('pushup_std', { sets: 3, target: 10, restSec: 45 }),
          buildItem('tricep_dip', { sets: 3, target: 10, restSec: 45 }),
          buildItem('superman_pull', { sets: 3, target: 12, restSec: 40 }),
          buildItem('plank_std', { sets: 3, target: 35, restSec: 35 }),
          buildItem('dead_bug', { sets: 3, target: 12, restSec: 35 })
        ].filter(Boolean)
      },
      {
        dayIndex: 1,
        shortLabel: 'T3',
        title: 'Chân & Đốt mỡ HIIT',
        focus: 'lower',
        isRest: false,
        exercises: [
          buildItem('squat_body', { sets: 4, target: 15, restSec: 45 }),
          buildItem('lunge_alt', { sets: 3, target: 14, restSec: 45 }),
          buildItem('glute_bridge', { sets: 3, target: 15, restSec: 35 }),
          buildItem('jumping_jack', { sets: 3, target: 35, restSec: 30 }),
          buildItem('calf_raise', { sets: 3, target: 20, restSec: 30 })
        ].filter(Boolean)
      },
      {
        dayIndex: 2,
        shortLabel: 'T4',
        title: 'Nghỉ chủ động & Giãn cơ',
        focus: 'recovery',
        isRest: true,
        exercises: [
          buildItem('cat_cow', { sets: 2, target: 45, restSec: 15 }),
          buildItem('hip_flexor_stretch', { sets: 2, target: 40, restSec: 15 }),
          buildItem('child_pose', { sets: 2, target: 45, restSec: 15 }),
          buildItem('box_breathing', { sets: 2, target: 60, restSec: 10 })
        ].filter(Boolean)
      },
      {
        dayIndex: 3,
        shortLabel: 'T5',
        title: 'Toàn thân Sức mạnh',
        focus: 'fullbody',
        isRest: false,
        exercises: [
          buildItem('squat_tempo', { sets: 3, target: 12, restSec: 45 }),
          buildItem('pushup_knee', { sets: 3, target: 12, restSec: 40 }),
          buildItem('shoulder_tap', { sets: 3, target: 35, restSec: 40 }),
          buildItem('wall_sit', { sets: 3, target: 40, restSec: 45 }),
          buildItem('burpee_mod', { sets: 3, target: 8, restSec: 50 })
        ].filter(Boolean)
      },
      {
        dayIndex: 4,
        shortLabel: 'T6',
        title: 'Bụng & Cardio Đốt mỡ sâu',
        focus: 'core',
        isRest: false,
        exercises: [
          buildItem('march_fast', { sets: 3, target: 40, restSec: 25 }),
          buildItem('mountain_climber', { sets: 3, target: 30, restSec: 35 }),
          buildItem('bicycle_crunch', { sets: 3, target: 18, restSec: 35 }),
          buildItem('leg_raise', { sets: 3, target: 12, restSec: 40 }),
          buildItem('plank_std', { sets: 3, target: 40, restSec: 35 })
        ].filter(Boolean)
      },
      {
        dayIndex: 5,
        shortLabel: 'T7',
        title: 'Tổng lực Giảm mỡ – Tăng cơ',
        focus: 'fullbody',
        isRest: false,
        exercises: [
          buildItem('jumping_jack', { sets: 3, target: 40, restSec: 30 }),
          buildItem('pushup_std', { sets: 3, target: 12, restSec: 45 }),
          buildItem('lunge_alt', { sets: 3, target: 16, restSec: 45 }),
          buildItem('superman_pull', { sets: 3, target: 14, restSec: 40 }),
          buildItem('mountain_climber', { sets: 3, target: 35, restSec: 35 })
        ].filter(Boolean)
      },
      {
        dayIndex: 6,
        shortLabel: 'CN',
        title: 'Phục hồi & Linh hoạt',
        focus: 'recovery',
        isRest: true,
        exercises: [
          buildItem('cat_cow', { sets: 2, target: 45, restSec: 15 }),
          buildItem('hamstring_stretch', { sets: 2, target: 40, restSec: 15 }),
          buildItem('hip_flexor_stretch', { sets: 2, target: 40, restSec: 15 }),
          buildItem('child_pose', { sets: 2, target: 45, restSec: 15 })
        ].filter(Boolean)
      }
    ];
  }

  const DEFAULT_PROFILE = {
    goal: 'recomp',
    location: 'home',
    equipment: 'none',
    durationMin: 25,
    level: 2,
    kneeSafe: false,
    weightKg: 70,
    heightCm: 170,
    targetWeightKg: 65,
    age: 25,
    gender: 'male',
    pushupMax: 12,
    injuries: [],
    daysPerWeek: 5,
    curriculumBuiltAt: null,
    autoPushWatch: true,
    voiceEnabled: true,
    soundEnabled: true,
    syncMode: 'parallel',
    watchName: 'GOOJODOQ FB058',
    watchMac: 'AF:57:10:EA:15:F3',
    reminderTime: '18:00',
    reminderEnabled: false,
    geminiApiKey: '',
    geminiModel: 'gemini-2.5-flash',
    aiPersona: 'balanced'
  };

  const GOAL_META = {
    fat_loss: { label: 'Giảm mỡ tối đa', heroTitle: 'Giảm cân & Đốt mỡ sâu', icon: '🔥', restDelta: -10 },
    recomp: { label: 'Giảm mỡ – Tăng cơ', heroTitle: 'Giảm mỡ & Tăng cơ', icon: '⚡', restDelta: 0 },
    muscle: { label: 'Tăng cơ săn chắc', heroTitle: 'Tăng cơ & Sức mạnh', icon: '💪', restDelta: 10 },
    maintain: { label: 'Giữ dáng & Dẻo dai', heroTitle: 'Giữ dáng & Thể lực', icon: '🧘', restDelta: 0 }
  };

  const INJURY_META = {
    leg: { label: 'Đau chân / gối', icon: '🦵' },
    arm: { label: 'Đau tay / vai', icon: '💪' },
    back: { label: 'Đau lưng dưới', icon: '🦴' },
    neck: { label: 'Đau cổ / vai gáy', icon: '😣' }
  };

  const INJURY_AVOID_IDS = {
    leg: ['squat_jump', 'jumping_jack', 'high_knees', 'burpee_full', 'burpee_mod', 'lunge_alt', 'bulgarian_split', 'squat_tempo', 'wall_sit', 'db_goblet_squat', 'band_squat', 'db_thruster', 'calf_raise', 'march_fast', 'seated_punch_march', 'standing_knee_drive'],
    arm: ['pushup_wall', 'pushup_knee', 'pushup_std', 'pushup_wide', 'pushup_diamond', 'pushup_decline', 'tricep_dip', 'pike_pushup', 'db_floor_press', 'db_row_bent', 'db_shoulder_press', 'db_curl', 'band_row', 'band_chest_press', 'plank_std', 'shoulder_tap', 'mountain_climber', 'side_plank_knee', 'burpee_mod', 'burpee_full', 'db_thruster', 'shadow_boxing', 'cat_cow'],
    back: ['burpee_full', 'burpee_mod', 'squat_jump', 'high_knees', 'db_rdl', 'db_row_bent', 'db_thruster', 'db_shoulder_press', 'superman_pull', 'leg_raise', 'hollow_hold', 'bicycle_crunch', 'mountain_climber'],
    neck: ['pike_pushup', 'db_shoulder_press', 'db_thruster', 'bicycle_crunch', 'hollow_hold', 'tricep_dip', 'burpee_full']
  };

  function clampNum(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  function analyzeAssessment(input) {
    const src = input || {};
    const weightKg = clampNum(src.weightKg, 30, 200, 70);
    const heightCm = clampNum(src.heightCm, 120, 220, 170);
    const targetWeightKg = clampNum(src.targetWeightKg, 30, 200, 65);
    const age = Math.round(clampNum(src.age, 14, 85, 25));
    const gender = src.gender === 'female' ? 'female' : 'male';
    const pushupMax = Math.round(clampNum(src.pushupMax, 0, 100, 12));
    const validInj = ['leg', 'arm', 'back', 'neck'];
    const rawInj = Array.isArray(src.injuries) ? src.injuries : [];
    const injuries = Array.from(new Set(rawInj.filter((k) => validInj.indexOf(k) >= 0)));
    const goal = GOAL_META[src.goal] ? src.goal : 'recomp';
    const daysPerWeek = Math.round(clampNum(src.daysPerWeek, 3, 6, 5));
    const durationMin = Math.round(clampNum(src.durationMin, 15, 40, 25));
    const equipment = EQUIPMENT_META[src.equipment] ? src.equipment : 'none';

    const hm = heightCm / 100;
    const bmi = weightKg / (hm * hm);
    const bmiLabel = bmi < 18.5 ? 'Gầy' : bmi < 23 ? 'Chuẩn' : bmi < 25 ? 'Hơi dư' : 'Thừa cân';
    const kgDiff = Number((weightKg - targetWeightKg).toFixed(1));
    const weeksEta = Math.abs(kgDiff) < 0.3
      ? 0
      : Math.max(1, Math.ceil(Math.abs(kgDiff) / (kgDiff > 0 ? 0.5 : 0.3)));

    const actFactor = daysPerWeek === 3 ? 1.35 : daysPerWeek === 4 ? 1.42 : daysPerWeek === 5 ? 1.50 : 1.58;
    const bmr = 10 * weightKg + 6.25 * heightCm - 5 * age + (gender === 'female' ? -161 : 5);
    const tdee = bmr * actFactor;
    const kcalDelta = goal === 'fat_loss' ? -450 : goal === 'recomp' ? -300 : goal === 'muscle' ? 250 : 0;
    const dailyKcal = Math.max(1250, Math.round(tdee + kcalDelta));
    const proteinG = Math.round(weightKg * (goal === 'muscle' ? 2.0 : 1.8));
    const waterL = Number((weightKg * 0.035).toFixed(1));

    let pushupTier = 'Khởi đầu';
    let recommendedLevel = 1;
    if (pushupMax <= 4) { pushupTier = 'Khởi đầu (0–4)'; recommendedLevel = 1; }
    else if (pushupMax <= 11) { pushupTier = 'Cơ bản (5–11)'; recommendedLevel = 2; }
    else if (pushupMax <= 22) { pushupTier = 'Khá (12–22)'; recommendedLevel = 3; }
    else if (pushupMax <= 35) { pushupTier = 'Khỏe (23–35)'; recommendedLevel = 4; }
    else { pushupTier = 'Cao cấp (36+)'; recommendedLevel = 5; }

    if (bmi >= 28 && recommendedLevel > 3) recommendedLevel = 3;
    if (injuries.length >= 2 && recommendedLevel > 2) recommendedLevel = 2;

    const kneeSafe = injuries.indexOf('leg') >= 0 || bmi >= 27;

    return {
      weightKg: weightKg,
      heightCm: heightCm,
      targetWeightKg: targetWeightKg,
      age: age,
      gender: gender,
      pushupMax: pushupMax,
      pushupTier: pushupTier,
      injuries: injuries,
      goal: goal,
      goalMeta: GOAL_META[goal],
      daysPerWeek: daysPerWeek,
      durationMin: durationMin,
      equipment: equipment,
      bmi: Number(bmi.toFixed(1)),
      bmiLabel: bmiLabel,
      kgDiff: kgDiff,
      weeksEta: weeksEta,
      dailyKcal: dailyKcal,
      proteinG: proteinG,
      waterL: waterL,
      recommendedLevel: recommendedLevel,
      kneeSafe: kneeSafe
    };
  }

  function generateSmartCurriculum(input, currentVersion) {
    const a = analyzeAssessment(input);
    const avoidSet = new Set();
    a.injuries.forEach((inj) => {
      (INJURY_AVOID_IDS[inj] || []).forEach((id) => avoidSet.add(id));
    });
    if (a.kneeSafe) {
      EXERCISE_LIBRARY.forEach((ex) => {
        if (ex.impact === 'high') avoidSet.add(ex.id);
      });
    }

    const isSafe = (id) => {
      const ex = EXERCISE_MAP[id];
      if (!ex) return false;
      if (avoidSet.has(id)) return false;
      if (ex.equipment !== 'none' && ex.equipment !== a.equipment) return false;
      return true;
    };

    const hasLeg = a.injuries.indexOf('leg') >= 0;
    const hasArm = a.injuries.indexOf('arm') >= 0;
    const hasBack = a.injuries.indexOf('back') >= 0;
    const hasNeck = a.injuries.indexOf('neck') >= 0;

    const pushupProgression = a.recommendedLevel >= 5
      ? ['pushup_decline', 'pushup_diamond', 'pushup_wide', 'pushup_std', 'pushup_knee', 'pushup_wall']
      : a.recommendedLevel === 4
      ? ['pushup_wide', 'pushup_diamond', 'pushup_std', 'pushup_knee', 'pushup_wall']
      : a.recommendedLevel === 3
      ? ['pushup_std', 'pushup_wide', 'pushup_knee', 'pushup_wall']
      : a.recommendedLevel === 2
      ? ['pushup_knee', 'pushup_std', 'pushup_wall']
      : ['pushup_wall', 'pushup_knee'];

    const eqUpper = a.equipment === 'dumbbell'
      ? ['db_floor_press', 'db_row_bent', 'db_shoulder_press', 'db_curl']
      : a.equipment === 'band'
      ? ['band_chest_press', 'band_row']
      : [];
    const eqLower = a.equipment === 'dumbbell'
      ? ['db_goblet_squat', 'db_rdl']
      : a.equipment === 'band'
      ? ['band_squat']
      : [];
    const eqFull = a.equipment === 'dumbbell' ? ['db_thruster'] : [];

    const POOLS = {
      upper: eqUpper.concat(pushupProgression, ['tricep_dip', 'pike_pushup', 'superman_pull', 'wall_angel']),
      lower: eqLower.concat(
        a.recommendedLevel >= 4 ? ['bulgarian_split', 'squat_jump', 'lunge_alt', 'glute_bridge_single'] : [],
        ['squat_tempo', 'squat_body', 'lunge_alt', 'glute_bridge', 'glute_bridge_single', 'wall_sit', 'clamshell', 'calf_raise']
      ),
      core: ['plank_std', 'shoulder_tap', 'dead_bug', 'standing_knee_drive', 'side_plank_knee', 'bicycle_crunch', 'leg_raise', 'mountain_climber', 'hollow_hold'],
      hiit: ['shadow_boxing', 'march_fast', 'seated_punch_march', 'mountain_climber', 'jumping_jack', 'high_knees', 'burpee_mod', 'burpee_full'],
      fullbody: eqFull.concat(['burpee_mod', 'squat_tempo', 'march_fast', 'shadow_boxing', 'standing_knee_drive', 'glute_bridge', 'clamshell', 'dead_bug', 'wall_angel']),
      recovery: ['hip_flexor_stretch', 'hamstring_stretch', 'child_pose', 'wall_angel', 'cat_cow', 'box_breathing', 'clamshell']
    };
    const UNIVERSAL_FALLBACK = ['glute_bridge', 'clamshell', 'dead_bug', 'wall_angel', 'hip_flexor_stretch', 'hamstring_stretch', 'child_pose', 'box_breathing', 'side_plank_knee', 'standing_knee_drive'];

    const activeDayMap = {
      3: [0, 2, 4],
      4: [0, 1, 3, 4],
      5: [0, 1, 3, 4, 5],
      6: [0, 1, 2, 3, 4, 5]
    };
    const activeIndices = activeDayMap[a.daysPerWeek] || activeDayMap[5];
    const dayLabels = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

    const targetCount = a.durationMin <= 15 ? 4 : a.durationMin <= 25 ? 5 : 6;
    const baseTag = hasLeg && hasArm
      ? ' (An toàn khớp)'
      : hasLeg
      ? ' (Êm chân/gối)'
      : hasArm
      ? ' (Bảo vệ tay/vai)'
      : hasBack
      ? ' (An toàn lưng)'
      : hasNeck
      ? ' (Êm cổ/gáy)'
      : '';

    let activeTemplates;
    if (hasLeg && hasArm) {
      activeTemplates = [
        { title: 'Core & Phục hồi an toàn' + baseTag, focus: 'core', order: ['core', 'lower', 'recovery'] },
        { title: 'Mông – Hông êm khớp' + baseTag, focus: 'lower', order: ['lower', 'core', 'recovery'] },
        { title: 'Mở vai & Hô hấp đốt mỡ' + baseTag, focus: 'recovery', order: ['recovery', 'core', 'lower'] },
        { title: 'Ổn định bụng – Hông' + baseTag, focus: 'core', order: ['core', 'recovery', 'lower'] },
        { title: 'Linh hoạt & Siết lõi nhẹ' + baseTag, focus: 'recovery', order: ['lower', 'core', 'recovery'] },
        { title: 'Phục hồi chủ động' + baseTag, focus: 'recovery', order: ['recovery', 'lower', 'core'] }
      ];
    } else if (hasLeg) {
      activeTemplates = [
        { title: 'Thân trên & Ngực – Vai' + baseTag, focus: 'upper', order: ['upper', 'core', 'hiit'] },
        { title: 'Cardio Đấm gió & Bụng' + baseTag, focus: 'hiit', order: ['hiit', 'core', 'upper'] },
        { title: 'Tay – Lưng & Siết lõi' + baseTag, focus: 'upper', order: ['upper', 'core', 'lower'] },
        { title: 'Core sâu & Mông nằm' + baseTag, focus: 'core', order: ['core', 'lower', 'upper'] },
        { title: 'Đốt mỡ Thân trên' + baseTag, focus: 'hiit', order: ['hiit', 'upper', 'core'] },
        { title: 'Phục hồi vai & Core' + baseTag, focus: 'core', order: ['core', 'upper', 'recovery'] }
      ];
    } else if (hasArm) {
      activeTemplates = [
        { title: 'Chân & Mông săn chắc' + baseTag, focus: 'lower', order: ['lower', 'core', 'hiit'] },
        { title: 'Cardio không chống tay' + baseTag, focus: 'hiit', order: ['hiit', 'lower', 'core'] },
        { title: 'Thân dưới & Bụng đứng' + baseTag, focus: 'lower', order: ['lower', 'core', 'recovery'] },
        { title: 'Đốt mỡ Chân – Bụng' + baseTag, focus: 'hiit', order: ['hiit', 'core', 'lower'] },
        { title: 'Tổng lực Thân dưới' + baseTag, focus: 'lower', order: ['lower', 'hiit', 'core'] },
        { title: 'Bụng đứng & Giãn cơ' + baseTag, focus: 'core', order: ['core', 'lower', 'recovery'] }
      ];
    } else if (a.goal === 'fat_loss') {
      activeTemplates = [
        { title: 'HIIT Đốt mỡ & Bụng' + baseTag, focus: 'hiit', order: ['hiit', 'core', 'fullbody'] },
        { title: 'Chân & Cardio sâu' + baseTag, focus: 'lower', order: ['lower', 'hiit', 'core'] },
        { title: 'Thân trên & Đốt calo' + baseTag, focus: 'upper', order: ['upper', 'hiit', 'core'] },
        { title: 'Toàn thân Siết mỡ' + baseTag, focus: 'fullbody', order: ['fullbody', 'hiit', 'core'] },
        { title: 'Bụng & Đốt mỡ eo' + baseTag, focus: 'core', order: ['core', 'hiit', 'lower'] },
        { title: 'Tổng lực Đốt mỡ' + baseTag, focus: 'hiit', order: ['hiit', 'fullbody', 'upper'] }
      ];
    } else if (a.goal === 'muscle') {
      activeTemplates = [
        { title: 'Ngực – Vai – Tay (Tăng cơ)' + baseTag, focus: 'upper', order: ['upper', 'core'] },
        { title: 'Chân – Mông Sức mạnh' + baseTag, focus: 'lower', order: ['lower', 'core'] },
        { title: 'Thân trên Chiều sâu' + baseTag, focus: 'upper', order: ['upper', 'fullbody', 'core'] },
        { title: 'Toàn thân & Core' + baseTag, focus: 'fullbody', order: ['fullbody', 'upper', 'lower', 'core'] },
        { title: 'Chân – Lõi Săn chắc' + baseTag, focus: 'lower', order: ['lower', 'core', 'hiit'] },
        { title: 'Bổ trợ Vai – Bụng' + baseTag, focus: 'upper', order: ['upper', 'core', 'recovery'] }
      ];
    } else {
      activeTemplates = [
        { title: 'Thân trên & Bụng' + baseTag, focus: 'upper', order: ['upper', 'core', 'hiit'] },
        { title: 'Chân & Đốt mỡ' + baseTag, focus: 'lower', order: ['lower', 'hiit', 'core'] },
        { title: 'Toàn thân Sức mạnh' + baseTag, focus: 'fullbody', order: ['fullbody', 'upper', 'lower', 'core'] },
        { title: 'Bụng & Cardio sâu' + baseTag, focus: 'core', order: ['core', 'hiit', 'lower'] },
        { title: 'Tổng lực Giảm mỡ – Tăng cơ' + baseTag, focus: 'fullbody', order: ['hiit', 'upper', 'lower', 'core'] },
        { title: 'Ổn định & Thể lực' + baseTag, focus: 'core', order: ['core', 'lower', 'upper', 'recovery'] }
      ];
    }

    const tuneItem = (exId, isRestDay) => {
      const ex = EXERCISE_MAP[exId];
      if (!ex) return null;
      if (isRestDay) {
        return buildItem(exId, { sets: 2, target: ex.type === 'time' ? 45 : 12, restSec: 15 });
      }
      let sets = ex.baseSets;
      if (a.goal === 'muscle' || a.durationMin >= 30) sets = Math.min(4, sets + 1);
      if (a.durationMin <= 15) sets = Math.min(3, sets);
      let target = ex.baseRepsOrSec;
      if (['pushup_std', 'pushup_wide', 'pushup_diamond', 'pushup_decline'].indexOf(exId) >= 0) {
        target = Math.max(5, Math.min(25, Math.round(a.pushupMax * 0.7)));
      } else if (exId === 'pushup_knee' && a.pushupMax <= 8) {
        target = Math.max(6, Math.min(14, a.pushupMax + 4));
      } else if (ex.type === 'time') {
        target = Math.max(25, Math.min(60, ex.baseRepsOrSec + (a.recommendedLevel - 2) * 5));
      } else {
        target = Math.max(8, Math.min(25, ex.baseRepsOrSec + (a.recommendedLevel - 2) * 2));
      }
      const restSec = Math.max(20, Math.min(65, ex.restSec + (a.goalMeta.restDelta || 0)));
      return buildItem(exId, { sets: sets, target: target, restSec: restSec });
    };

    const pickExercises = (poolOrder, count, isRestDay) => {
      const chosen = [];
      const seen = new Set();
      const tryAdd = (id) => {
        if (chosen.length >= count || seen.has(id)) return;
        if (!isSafe(id)) return;
        const item = tuneItem(id, isRestDay);
        if (item) {
          seen.add(id);
          chosen.push(item);
        }
      };
      poolOrder.forEach((groupKey) => {
        (POOLS[groupKey] || []).forEach(tryAdd);
      });
      UNIVERSAL_FALLBACK.forEach(tryAdd);
      if (!chosen.length) {
        ['box_breathing', 'child_pose', 'clamshell', 'glute_bridge'].forEach((id) => {
          const item = tuneItem(id, true);
          if (item && !seen.has(id)) {
            seen.add(id);
            chosen.push(item);
          }
        });
      }
      return chosen;
    };

    let activeSlot = 0;
    const newPlan = dayLabels.map((label, dayIdx) => {
      const isActive = activeIndices.indexOf(dayIdx) >= 0;
      if (isActive) {
        const tpl = activeTemplates[activeSlot % activeTemplates.length];
        activeSlot++;
        return {
          dayIndex: dayIdx,
          shortLabel: label,
          title: tpl.title,
          focus: tpl.focus,
          isRest: false,
          exercises: pickExercises(tpl.order, targetCount, false)
        };
      }
      return {
        dayIndex: dayIdx,
        shortLabel: label,
        title: 'Nghỉ chủ động & Giãn cơ' + baseTag,
        focus: 'recovery',
        isRest: true,
        exercises: pickExercises(['recovery', 'lower'], 4, true)
      };
    });

    const changes = [
      'Cơ thể: ' + a.weightKg + 'kg / ' + a.heightCm + 'cm (BMI ' + a.bmi + ' — ' + a.bmiLabel + ') → mục tiêu ' + a.targetWeightKg + 'kg' + (a.weeksEta ? (' (~' + a.weeksEta + ' tuần)') : ''),
      'Chống đẩy ' + a.pushupMax + ' cái/hiệp → xếp Cấp ' + a.recommendedLevel + ' (' + a.pushupTier + ')',
      a.injuries.length
        ? ('Đã loại bỏ toàn bộ bài gây đau: ' + a.injuries.map((k) => INJURY_META[k].label).join(', '))
        : 'Thể trạng bình thường — tối ưu đốt mỡ & tăng cơ toàn thân',
      'Lịch ' + a.daysPerWeek + ' buổi/tuần • ~' + a.durationMin + ' phút/buổi • ' + (EQUIPMENT_META[a.equipment] || 'Không dụng cụ'),
      'Dinh dưỡng chuẩn: ' + a.dailyKcal.toLocaleString('vi-VN') + ' kcal • ' + a.proteinG + 'g đạm • ' + a.waterL + 'L nước/ngày'
    ];

    const newVersion = (Number(currentVersion) || 1) + 1;
    const summary = 'Lập giáo trình chuẩn ' + a.goalMeta.label + ' (Cấp ' + a.recommendedLevel + ', ' + a.daysPerWeek + ' buổi/tuần' + (a.injuries.length ? ', bảo vệ ' + a.injuries.map((k) => INJURY_META[k].label).join('/') : '') + ').';

    return {
      analysis: a,
      newPlan: newPlan,
      newVersion: newVersion,
      newLevel: a.recommendedLevel,
      summary: summary,
      changes: changes,
      nextProfilePatch: {
        goal: a.goal,
        equipment: a.equipment,
        durationMin: a.durationMin,
        level: a.recommendedLevel,
        kneeSafe: a.kneeSafe,
        weightKg: a.weightKg,
        heightCm: a.heightCm,
        targetWeightKg: a.targetWeightKg,
        age: a.age,
        gender: a.gender,
        pushupMax: a.pushupMax,
        injuries: a.injuries,
        daysPerWeek: a.daysPerWeek,
        curriculumBuiltAt: new Date().toISOString()
      }
    };
  }

  function getTodayDayIndex() {
    const jsDay = new Date().getDay(); // 0=Sun..6=Sat
    return jsDay === 0 ? 6 : jsDay - 1; // 0=T2..6=CN
  }

  function createDefaultState() {
    return {
      profile: Object.assign({}, DEFAULT_PROFILE),
      planVersion: 1,
      weekPlan: createDefaultWeekPlan(),
      selectedDayIndex: getTodayDayIndex(),
      upgradeHistory: [
        {
          id: 'init_v1',
          version: 1,
          timestamp: new Date().toISOString(),
          source: 'system',
          summary: 'Khởi tạo giáo án riêng Giảm mỡ – Tăng cơ tại nhà (7 ngày gọn nhẹ, thay thế 120+ bài rối mắt).',
          changes: [
            'Lọc còn 6 nhóm chính tập trung vào đốt mỡ & tăng cơ tại nhà',
            'Xếp lịch xen kẽ 5 buổi tập + 2 buổi giãn cơ phục hồi'
          ],
          watchSynced: false
        }
      ],
      workoutLogs: [],
      syncLogs: [],
      chatMessages: [
        {
          role: 'assistant',
          timestamp: new Date().toISOString(),
          text: 'Chào bạn! Mình đã gom gọn hơn 120 môn rối mắt của Da Fit thành lộ trình **Giảm mỡ – Tăng cơ tại nhà (AI v1)** gồm 7 ngày rõ ràng.\n\nBạn cứ nhắn cho mình khi muốn đổi giáo án (ví dụ: *"Nâng độ khó"*, *"Đau gối, bỏ bài nhảy"*, *"Rút gọn còn 15 phút"*, *"Thêm tạ tay"*), mình sẽ tự cập nhật và đẩy thẳng lên đồng hồ **GOOJODOQ FB058**!',
          changes: null,
          pendingUpgrade: null
        }
      ],
      watchScreen: {
        header: 'AI v1 • SẴN SÀNG',
        title: 'Giảm mỡ – Tăng cơ',
        line1: 'Tập tại nhà • Cấp 2',
        line2: 'Bấm Bắt đầu để tập',
        badge: 'FB058 SYNC',
        updatedAt: new Date().toISOString(),
        kind: 'idle'
      }
    };
  }

  let cachedState = null;

  function loadState() {
    if (cachedState) return cachedState;
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const base = createDefaultState();
        cachedState = Object.assign({}, base, parsed, {
          profile: Object.assign({}, DEFAULT_PROFILE, parsed.profile || {}),
          watchScreen: Object.assign({}, base.watchScreen, parsed.watchScreen || {})
        });
        if (!Array.isArray(cachedState.weekPlan) || cachedState.weekPlan.length !== 7) {
          cachedState.weekPlan = createDefaultWeekPlan();
        }
        return cachedState;
      }
    } catch (e) {
      // Ignore storage errors (private mode / quota)
    }
    cachedState = createDefaultState();
    saveState(cachedState);
    return cachedState;
  }

  function saveState(nextState) {
    cachedState = nextState;
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(cachedState));
    } catch (e) {
      // Ignore storage errors
    }
    return cachedState;
  }

  function estimateExerciseSec(item) {
    const workPerSet = item.type === 'time' ? item.target : Math.max(25, Math.round(item.target * 2.8));
    return item.sets * workPerSet + Math.max(0, item.sets - 1) * item.restSec + 20;
  }

  function estimateDayStats(day) {
    if (!day || !Array.isArray(day.exercises)) {
      return { totalMin: 0, totalKcal: 0, totalSets: 0 };
    }
    let totalSec = 0;
    let totalKcal = 0;
    let totalSets = 0;
    day.exercises.forEach((item) => {
      const ex = EXERCISE_MAP[item.exerciseId];
      const kcalPerMin = ex ? ex.kcalPerMin : 7.0;
      const workSec = item.sets * (item.type === 'time' ? item.target : Math.max(25, item.target * 2.8));
      const sec = estimateExerciseSec(item);
      totalSec += sec;
      totalKcal += (workSec / 60) * kcalPerMin;
      totalSets += item.sets;
    });
    return {
      totalMin: Math.max(1, Math.round(totalSec / 60)),
      totalKcal: Math.round(totalKcal),
      totalSets: totalSets
    };
  }

  function formatTarget(item) {
    if (item.type === 'time') return item.target + ' giây';
    return item.target + ' lần';
  }

  function clonePlan(plan) {
    return JSON.parse(JSON.stringify(plan));
  }

  function getExerciseById(id) {
    return EXERCISE_MAP[id] || null;
  }

  function getState() {
    return loadState();
  }

  function updateProfile(partial) {
    const st = loadState();
    st.profile = Object.assign({}, st.profile, partial);
    return saveState(st);
  }

  function updateDayExercises(dayIndex, exercises) {
    const st = loadState();
    if (st.weekPlan[dayIndex]) {
      st.weekPlan[dayIndex].exercises = exercises;
    }
    return saveState(st);
  }

  function addUpgradeEntry(entry) {
    const st = loadState();
    st.upgradeHistory.unshift(entry);
    if (st.upgradeHistory.length > 30) {
      st.upgradeHistory = st.upgradeHistory.slice(0, 30);
    }
    return saveState(st);
  }

  function addSyncLog(entry) {
    const st = loadState();
    st.syncLogs.unshift(Object.assign({
      timestamp: new Date().toISOString()
    }, entry));
    if (st.syncLogs.length > 40) {
      st.syncLogs = st.syncLogs.slice(0, 40);
    }
    return saveState(st);
  }

  function recordSession(log) {
    const st = loadState();
    st.workoutLogs.unshift(Object.assign({
      id: 'log_' + Date.now(),
      timestamp: new Date().toISOString()
    }, log));
    if (st.workoutLogs.length > 60) {
      st.workoutLogs = st.workoutLogs.slice(0, 60);
    }
    return saveState(st);
  }

  function resetPlan() {
    const fresh = createDefaultState();
    fresh.profile.geminiApiKey = loadState().profile.geminiApiKey || '';
    fresh.profile.syncMode = loadState().profile.syncMode || 'parallel';
    return saveState(fresh);
  }

  function getStreakDays(logs) {
    if (!logs || !logs.length) return 0;
    const dayKeys = new Set();
    logs.forEach((l) => {
      const d = new Date(l.timestamp);
      dayKeys.add(d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate());
    });
    let streak = 0;
    const cursor = new Date();
    while (true) {
      const k = cursor.getFullYear() + '-' + (cursor.getMonth() + 1) + '-' + cursor.getDate();
      if (dayKeys.has(k)) {
        streak++;
        cursor.setDate(cursor.getDate() - 1);
      } else if (streak === 0) {
        cursor.setDate(cursor.getDate() - 1);
        const yk = cursor.getFullYear() + '-' + (cursor.getMonth() + 1) + '-' + cursor.getDate();
        if (dayKeys.has(yk)) {
          streak++;
          cursor.setDate(cursor.getDate() - 1);
        } else {
          break;
        }
      } else {
        break;
      }
    }
    return streak;
  }

  global.WorkoutStore = {
    GROUP_META: GROUP_META,
    EQUIPMENT_META: EQUIPMENT_META,
    GOAL_META: GOAL_META,
    INJURY_META: INJURY_META,
    EXERCISE_LIBRARY: EXERCISE_LIBRARY,
    DEFAULT_PROFILE: DEFAULT_PROFILE,
    analyzeAssessment: analyzeAssessment,
    generateSmartCurriculum: generateSmartCurriculum,
    getTodayDayIndex: getTodayDayIndex,
    buildItem: buildItem,
    getExerciseById: getExerciseById,
    clonePlan: clonePlan,
    estimateDayStats: estimateDayStats,
    formatTarget: formatTarget,
    getStreakDays: getStreakDays,
    getState: getState,
    saveState: saveState,
    updateProfile: updateProfile,
    updateDayExercises: updateDayExercises,
    addUpgradeEntry: addUpgradeEntry,
    addSyncLog: addSyncLog,
    recordSession: recordSession,
    resetPlan: resetPlan
  };
})(window);
