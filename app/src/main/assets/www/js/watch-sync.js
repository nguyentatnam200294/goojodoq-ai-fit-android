(function (global) {
  'use strict';

  const hasNative = () => Boolean(global.AndroidWatch && typeof global.AndroidWatch.isNative === 'function' && global.AndroidWatch.isNative());

  const state = {
    nativeMode: hasNative(),
    bleConnected: false,
    connecting: false,
    scanning: false,
    bleDeviceName: 'GOOJODOQ FB058',
    bleAddress: 'AF:57:10:EA:15:F3',
    mtu: 23,
    hasMoyoungService: false,
    battery: -1,
    heartRate: 0,
    dynamicHrActive: false,
    measuringHr: false,
    spo2: 0,
    measuringSpO2: false,
    bpSys: 0,
    bpDia: 0,
    measuringBp: false,
    steps: 0,
    distanceM: 0,
    calories: 0,
    autoHrInterval: 10,
    hrAlertMax: 170,
    forwardNotifications: true,
    notifAccessEnabled: false,
    musicTitle: '',
    musicArtist: '',
    musicPlaying: false,
    musicAutoPopup: true,
    mapsNavEnabled: true,
    mapsVibrateEnabled: true,
    navActive: false,
    navInstruction: '',
    navSubtext: '',
    navUpdatedAt: '',
    weatherCity: 'Hà Nội',
    weatherTemp: -999,
    weatherCondition: '',
    weatherHigh: -999,
    weatherLow: -999,
    weatherUpdatedAt: '',
    sleepTotalMin: 0,
    sleepDeepMin: 0,
    sleepLightMin: 0,
    sleepRemMin: 0,
    sleepUpdatedAt: '',
    findingPhone: false,
    goalSteps: 8000,
    waterIntervalMin: 0,
    alarms: [
      { id: 0, enabled: false, hour: 6, minute: 30, label: 'Dậy sớm' },
      { id: 1, enabled: false, hour: 18, minute: 0, label: 'Tập luyện' },
      { id: 2, enabled: false, hour: 23, minute: 0, label: 'Đi ngủ' }
    ],
    autoWalkEnabled: true,
    walkActive: false,
    walkType: 'walk',
    walkSteps: 0,
    walkDistanceM: 0,
    walkCalories: 0,
    walkDurationSec: 0,
    walkCadenceSpm: 0,
    walkAvgHr: 0,
    walkHistory: [],
    dndEnabled: true,
    dndStartHour: 23,
    dndEndHour: 6,
    notifFilterMode: 'smart',
    sedentaryEnabled: true,
    dailySummaryEnabled: true,
    powerSavingEnabled: false,
    rightHandMode: false,
    antiLostEnabled: false,
    gpsWalkEnabled: false,
    walkGpsDistanceM: 0,
    walkPaceText: '',
    walkRoute: [],
    pastHrSamples: [],
    yesterdaySteps: 0,
    quickViewEnabled: true,
    time24h: true,
    watchFaceSlot: 1,
    quickViewNightOff: true,
    stepLengthCm: 70,
    watchSports: [],
    stressLevel: 0,
    stressSamples: [],
    breathingLightEnabled: true,
    rssiDbm: 0,
    scannedDevices: [],
    listeners: new Set(),
    logListeners: new Set()
  };

  function emit() {
    const snap = getStatus();
    state.listeners.forEach((fn) => {
      try { fn(snap); } catch (e) { /* ignore */ }
    });
  }

  function log(level, message) {
    const entry = { level: level, message: message, timestamp: new Date().toISOString() };
    if (global.WorkoutStore) {
      global.WorkoutStore.addSyncLog(entry);
    }
    state.logListeners.forEach((fn) => {
      try { fn(entry); } catch (e) { /* ignore */ }
    });
  }

  function applyNativeState(rawJson) {
    try {
      const s = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
      if (!s) return;
      state.nativeMode = true;
      state.bleConnected = Boolean(s.connected);
      state.connecting = Boolean(s.connecting);
      state.scanning = Boolean(s.scanning);
      if (s.deviceName) state.bleDeviceName = s.deviceName;
      if (s.deviceAddress) state.bleAddress = s.deviceAddress;
      state.mtu = Number(s.mtu) || 23;
      state.hasMoyoungService = Boolean(s.hasMoyoungService);
      if (typeof s.battery === 'number') state.battery = s.battery;
      state.steps = Number(s.steps) || 0;
      state.distanceM = Number(s.distanceM) || 0;
      state.calories = Number(s.calories) || 0;
      state.heartRate = Number(s.heartRate) || 0;
      state.dynamicHrActive = Boolean(s.dynamicHrActive);
      state.measuringHr = Boolean(s.measuringHr);
      state.spo2 = Number(s.spo2) || 0;
      state.measuringSpO2 = Boolean(s.measuringSpO2);
      state.bpSys = Number(s.bpSys) || 0;
      state.bpDia = Number(s.bpDia) || 0;
      state.measuringBp = Boolean(s.measuringBp);
      state.autoHrInterval = typeof s.autoHrInterval === 'number' ? s.autoHrInterval : 10;
      state.hrAlertMax = Number(s.hrAlertMax) || 170;
      state.forwardNotifications = Boolean(s.forwardNotifications);
      state.notifAccessEnabled = Boolean(s.notifAccessEnabled);
      state.musicTitle = String(s.musicTitle || '');
      state.musicArtist = String(s.musicArtist || '');
      state.musicPlaying = Boolean(s.musicPlaying);
      state.musicAutoPopup = typeof s.musicAutoPopup === 'boolean' ? s.musicAutoPopup : true;
      state.mapsNavEnabled = typeof s.mapsNavEnabled === 'boolean' ? s.mapsNavEnabled : true;
      state.mapsVibrateEnabled = typeof s.mapsVibrateEnabled === 'boolean' ? s.mapsVibrateEnabled : true;
      state.navActive = Boolean(s.navActive);
      state.navInstruction = String(s.navInstruction || '');
      state.navSubtext = String(s.navSubtext || '');
      state.navUpdatedAt = String(s.navUpdatedAt || '');
      if (s.weatherCity) state.weatherCity = String(s.weatherCity);
      if (typeof s.weatherTemp === 'number') state.weatherTemp = s.weatherTemp;
      state.weatherCondition = String(s.weatherCondition || '');
      if (typeof s.weatherHigh === 'number') state.weatherHigh = s.weatherHigh;
      if (typeof s.weatherLow === 'number') state.weatherLow = s.weatherLow;
      state.weatherUpdatedAt = String(s.weatherUpdatedAt || '');
      state.sleepTotalMin = Number(s.sleepTotalMin) || 0;
      state.sleepDeepMin = Number(s.sleepDeepMin) || 0;
      state.sleepLightMin = Number(s.sleepLightMin) || 0;
      state.sleepRemMin = Number(s.sleepRemMin) || 0;
      state.sleepUpdatedAt = String(s.sleepUpdatedAt || '');
      state.findingPhone = Boolean(s.findingPhone);
      state.goalSteps = Number(s.goalSteps) || 8000;
      state.waterIntervalMin = Number(s.waterIntervalMin) || 0;
      if (s.alarmsJson) {
        try {
          const parsedAlarms = JSON.parse(s.alarmsJson);
          if (Array.isArray(parsedAlarms) && parsedAlarms.length) {
            state.alarms = parsedAlarms;
          }
        } catch (e) { /* ignore */ }
      }
      state.autoWalkEnabled = typeof s.autoWalkEnabled === 'boolean' ? s.autoWalkEnabled : true;
      state.walkActive = Boolean(s.walkActive);
      state.walkType = String(s.walkType || 'walk');
      state.walkSteps = Number(s.walkSteps) || 0;
      state.walkDistanceM = Number(s.walkDistanceM) || 0;
      state.walkCalories = Number(s.walkCalories) || 0;
      state.walkDurationSec = Number(s.walkDurationSec) || 0;
      state.walkCadenceSpm = Number(s.walkCadenceSpm) || 0;
      state.walkAvgHr = Number(s.walkAvgHr) || 0;
      if (s.walkHistoryJson) {
        try {
          const parsedWalk = JSON.parse(s.walkHistoryJson);
          if (Array.isArray(parsedWalk)) state.walkHistory = parsedWalk;
        } catch (e) { /* ignore */ }
      }
      state.dndEnabled = typeof s.dndEnabled === 'boolean' ? s.dndEnabled : true;
      state.dndStartHour = typeof s.dndStartHour === 'number' ? s.dndStartHour : 23;
      state.dndEndHour = typeof s.dndEndHour === 'number' ? s.dndEndHour : 6;
      state.notifFilterMode = s.notifFilterMode === 'all' ? 'all' : 'smart';
      state.sedentaryEnabled = typeof s.sedentaryEnabled === 'boolean' ? s.sedentaryEnabled : true;
      state.dailySummaryEnabled = typeof s.dailySummaryEnabled === 'boolean' ? s.dailySummaryEnabled : true;
      state.powerSavingEnabled = Boolean(s.powerSavingEnabled);
      state.rightHandMode = Boolean(s.rightHandMode);
      state.antiLostEnabled = Boolean(s.antiLostEnabled);
      state.gpsWalkEnabled = Boolean(s.gpsWalkEnabled);
      state.walkGpsDistanceM = Number(s.walkGpsDistanceM) || 0;
      state.walkPaceText = String(s.walkPaceText || '');
      if (s.walkRouteJson) {
        try {
          const parsedRoute = JSON.parse(s.walkRouteJson);
          if (Array.isArray(parsedRoute)) state.walkRoute = parsedRoute;
        } catch (e) { /* ignore */ }
      }
      if (s.pastHrSamplesJson) {
        try {
          const parsedHr = JSON.parse(s.pastHrSamplesJson);
          if (Array.isArray(parsedHr)) state.pastHrSamples = parsedHr;
        } catch (e) { /* ignore */ }
      }
      state.yesterdaySteps = Number(s.yesterdaySteps) || 0;
      state.quickViewEnabled = typeof s.quickViewEnabled === 'boolean' ? s.quickViewEnabled : true;
      state.time24h = typeof s.time24h === 'boolean' ? s.time24h : true;
      state.watchFaceSlot = Math.max(1, Math.min(5, Number(s.watchFaceSlot) || 1));
      state.quickViewNightOff = typeof s.quickViewNightOff === 'boolean' ? s.quickViewNightOff : true;
      state.stepLengthCm = Number(s.stepLengthCm) || 70;
      if (s.watchSportsJson) {
        try {
          const parsedSports = JSON.parse(s.watchSportsJson);
          if (Array.isArray(parsedSports)) state.watchSports = parsedSports;
        } catch (e) { /* ignore */ }
      }
      state.stressLevel = Number(s.stressLevel) || 0;
      if (s.stressSamplesJson) {
        try {
          const parsedStress = JSON.parse(s.stressSamplesJson);
          if (Array.isArray(parsedStress)) state.stressSamples = parsedStress;
        } catch (e) { /* ignore */ }
      }
      state.breathingLightEnabled = typeof s.breathingLightEnabled === 'boolean' ? s.breathingLightEnabled : true;
      state.rssiDbm = Number(s.rssiDbm) || 0;
      state.scannedDevices = Array.isArray(s.scannedDevices) ? s.scannedDevices : [];
      emit();
    } catch (e) {
      // ignore malformed bridge JSON
    }
  }

  // Receive live pushes from Kotlin MainActivity
  global.onNativeWatchState = applyNativeState;
  global.onNativeWatchLog = function (rawJson) {
    try {
      const item = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
      if (item && item.message) {
        log(item.level || 'info', item.message);
      }
    } catch (e) { /* ignore */ }
  };

  function getStatus() {
    return {
      nativeMode: hasNative(),
      bleConnected: state.bleConnected,
      connecting: state.connecting,
      scanning: state.scanning,
      bleDeviceName: state.bleDeviceName,
      bleAddress: state.bleAddress,
      mtu: state.mtu,
      hasMoyoungService: state.hasMoyoungService,
      hasWriteChar: state.nativeMode ? state.hasMoyoungService : false,
      battery: state.battery >= 0 ? state.battery : 0,
      batteryKnown: state.battery >= 0,
      heartRate: state.heartRate > 0 ? state.heartRate : null,
      dynamicHrActive: state.dynamicHrActive,
      measuringHr: state.measuringHr,
      spo2: state.spo2 > 0 ? state.spo2 : null,
      measuringSpO2: state.measuringSpO2,
      bpSys: state.bpSys > 0 ? state.bpSys : null,
      bpDia: state.bpDia > 0 ? state.bpDia : null,
      measuringBp: state.measuringBp,
      steps: state.steps,
      distanceM: state.distanceM,
      calories: state.calories,
      autoHrInterval: state.autoHrInterval,
      hrAlertMax: state.hrAlertMax,
      forwardNotifications: state.forwardNotifications,
      notifAccessEnabled: state.notifAccessEnabled,
      musicTitle: state.musicTitle,
      musicArtist: state.musicArtist,
      musicPlaying: state.musicPlaying,
      musicAutoPopup: state.musicAutoPopup,
      mapsNavEnabled: state.mapsNavEnabled,
      mapsVibrateEnabled: state.mapsVibrateEnabled,
      navActive: state.navActive,
      navInstruction: state.navInstruction,
      navSubtext: state.navSubtext,
      navUpdatedAt: state.navUpdatedAt,
      weatherCity: state.weatherCity,
      weatherTemp: state.weatherTemp,
      weatherCondition: state.weatherCondition,
      weatherHigh: state.weatherHigh,
      weatherLow: state.weatherLow,
      weatherUpdatedAt: state.weatherUpdatedAt,
      sleepTotalMin: state.sleepTotalMin,
      sleepDeepMin: state.sleepDeepMin,
      sleepLightMin: state.sleepLightMin,
      sleepRemMin: state.sleepRemMin,
      sleepUpdatedAt: state.sleepUpdatedAt,
      findingPhone: state.findingPhone,
      goalSteps: state.goalSteps,
      waterIntervalMin: state.waterIntervalMin,
      alarms: state.alarms,
      autoWalkEnabled: state.autoWalkEnabled,
      walkActive: state.walkActive,
      walkType: state.walkType,
      walkSteps: state.walkSteps,
      walkDistanceM: state.walkDistanceM,
      walkCalories: state.walkCalories,
      walkDurationSec: state.walkDurationSec,
      walkCadenceSpm: state.walkCadenceSpm,
      walkAvgHr: state.walkAvgHr,
      walkHistory: state.walkHistory,
      dndEnabled: state.dndEnabled,
      dndStartHour: state.dndStartHour,
      dndEndHour: state.dndEndHour,
      notifFilterMode: state.notifFilterMode,
      sedentaryEnabled: state.sedentaryEnabled,
      dailySummaryEnabled: state.dailySummaryEnabled,
      powerSavingEnabled: state.powerSavingEnabled,
      rightHandMode: state.rightHandMode,
      antiLostEnabled: state.antiLostEnabled,
      gpsWalkEnabled: state.gpsWalkEnabled,
      walkGpsDistanceM: state.walkGpsDistanceM,
      walkPaceText: state.walkPaceText,
      walkRoute: state.walkRoute,
      pastHrSamples: state.pastHrSamples,
      yesterdaySteps: state.yesterdaySteps,
      quickViewEnabled: state.quickViewEnabled,
      time24h: state.time24h,
      watchFaceSlot: state.watchFaceSlot,
      quickViewNightOff: state.quickViewNightOff,
      stepLengthCm: state.stepLengthCm,
      watchSports: state.watchSports,
      stressLevel: state.stressLevel,
      stressSamples: state.stressSamples,
      breathingLightEnabled: state.breathingLightEnabled,
      rssiDbm: state.rssiDbm,
      scannedDevices: state.scannedDevices,
      isSecure: true,
      supportsBle: hasNative(),
      supportsNotif: hasNative(),
      notifPermission: state.notifAccessEnabled ? 'granted' : 'default'
    };
  }

  function onStatus(fn) {
    state.listeners.add(fn);
    return () => state.listeners.delete(fn);
  }

  function onLog(fn) {
    state.logListeners.add(fn);
    return () => state.logListeners.delete(fn);
  }

  function updateWatchScreen(screenPatch) {
    if (!global.WorkoutStore) return;
    const st = global.WorkoutStore.getState();
    st.watchScreen = Object.assign({}, st.watchScreen, screenPatch, {
      updatedAt: new Date().toISOString()
    });
    global.WorkoutStore.saveState(st);
    emit();
  }

  function sanitizeForWatch(text, maxLen) {
    const cleaned = String(text || '').replace(/\s+/g, ' ').trim();
    if (cleaned.length <= (maxLen || 40)) return cleaned;
    return cleaned.slice(0, (maxLen || 40) - 1) + '…';
  }

  function sanitizeMultilineForWatch(text, maxLen) {
    const limit = maxLen || 220;
    const cleaned = String(text || '')
      .split(/\r?\n/)
      .map((line) => line.replace(/[ \t]+/g, ' ').trim())
      .filter(Boolean)
      .join('\n');
    if (cleaned.length <= limit) return cleaned;
    return cleaned.slice(0, limit - 1) + '…';
  }

  // ==================== NATIVE BRIDGE METHODS ====================
  function requestPermissions() {
    if (hasNative()) global.AndroidWatch.requestPermissions();
  }

  function openNotificationAccess() {
    if (hasNative()) global.AndroidWatch.openNotificationAccessSettings();
  }

  function setForwardNotifications(enabled) {
    if (hasNative()) global.AndroidWatch.setForwardNotifications(Boolean(enabled));
  }

  async function startScan(allDevices) {
    if (!hasNative()) {
      return { ok: false, message: 'Hãy cài file GOOJODOQ-AI-Fit.apk để dùng quét BLE nền.' };
    }
    global.AndroidWatch.startScan(Boolean(allDevices));
    return { ok: true, message: allDevices ? 'Đang quét tất cả thiết bị BLE...' : 'Đang tìm đồng hồ FB058 (0xFEEA)...' };
  }

  async function connectDevice(address) {
    if (!hasNative()) {
      return { ok: false, message: 'Chỉ hỗ trợ trong bản app Android APK.' };
    }
    global.AndroidWatch.connectDevice(address || state.bleAddress || 'AF:57:10:EA:15:F3');
    return { ok: true, message: 'Đang kết nối ' + (address || state.bleAddress) + '...' };
  }

  async function connectBLE(acceptAll) {
    if (hasNative()) {
      if (acceptAll) {
        return await startScan(true);
      }
      return await connectDevice(state.bleAddress || 'AF:57:10:EA:15:F3');
    }
    return { ok: false, message: 'Hãy mở bằng app Android APK GOOJODOQ AI Fit.' };
  }

  function disconnectBLE() {
    if (hasNative()) global.AndroidWatch.disconnect();
  }

  function startHeartRate() {
    if (!hasNative()) return { ok: false, message: 'Cần app Android APK.' };
    global.AndroidWatch.startHeartRate();
    return { ok: true, message: 'Đã kích hoạt cảm biến đo nhịp tim trên FB058!' };
  }

  function stopHeartRate() {
    if (hasNative()) global.AndroidWatch.stopHeartRate();
  }

  function setDynamicHr(enable) {
    if (hasNative()) global.AndroidWatch.setDynamicHr(Boolean(enable));
  }

  function startSpO2() {
    if (!hasNative()) return { ok: false, message: 'Cần app Android APK.' };
    global.AndroidWatch.startSpO2();
    return { ok: true, message: 'Đã bật đo SpO₂ — giữ cổ tay yên trong 15–25 giây!' };
  }

  function stopSpO2() {
    if (hasNative()) global.AndroidWatch.stopSpO2();
  }

  function startBloodPressure() {
    if (!hasNative()) return { ok: false, message: 'Cần app Android APK.' };
    global.AndroidWatch.startBloodPressure();
    return { ok: true, message: 'Đã bật đo Huyết áp trên FB058!' };
  }

  function readSteps() {
    if (hasNative()) global.AndroidWatch.readSteps();
  }

  function setAutoHrInterval(minutes) {
    if (hasNative()) global.AndroidWatch.setAutoHrInterval(Number(minutes) || 0);
  }

  function setGoalSteps(steps) {
    if (hasNative()) global.AndroidWatch.setGoalSteps(Number(steps) || 8000);
  }

  function sendRawHex(hex) {
    if (hasNative()) global.AndroidWatch.sendRawHex(String(hex || ''));
  }

  function mediaControl(op) {
    if (!hasNative()) return { ok: false, message: 'Cần app Android APK.' };
    global.AndroidWatch.mediaControl(String(op || 'play_pause'));
    return { ok: true };
  }

  function pushMusicToWatch(title, artist, playing) {
    if (!hasNative()) return { ok: false, message: 'Cần app Android APK.' };
    global.AndroidWatch.pushMusicToWatch(String(title || ''), String(artist || ''), Boolean(playing));
    return { ok: true, message: 'Đã đẩy tên bài hát lên đồng hồ FB058!' };
  }

  function refreshActiveMusic() {
    if (!hasNative()) return { ok: false, detected: false, message: 'Cần app Android APK.' };
    const detected = Boolean(global.AndroidWatch.refreshActiveMusic());
    return {
      ok: true,
      detected: detected,
      message: detected
        ? 'Đã đọc & đẩy bài đang phát lên màn Nhạc FB058!'
        : 'Chưa thấy app nhạc nào đang phát.'
    };
  }

  function setMusicAutoPopup(enabled) {
    if (hasNative()) global.AndroidWatch.setMusicAutoPopup(Boolean(enabled));
  }

  function setMapsNavEnabled(enabled) {
    if (hasNative()) global.AndroidWatch.setMapsNavEnabled(Boolean(enabled));
  }

  function setMapsVibrateEnabled(enabled) {
    if (hasNative()) global.AndroidWatch.setMapsVibrateEnabled(Boolean(enabled));
  }

  function setHrAlertMax(bpm) {
    if (hasNative()) global.AndroidWatch.setHrAlertMax(Number(bpm) || 170);
  }

  function queryPastHeartRate() {
    if (!hasNative()) return { ok: false, message: 'Cần app Android APK.' };
    global.AndroidWatch.queryPastHeartRate();
    return { ok: true, message: 'Đang đồng bộ lịch sử nhịp tim từ FB058...' };
  }

  function syncWeather(city) {
    if (!hasNative()) return { ok: false, message: 'Cần app Android APK.' };
    global.AndroidWatch.syncWeather(String(city || 'Hà Nội'));
    return { ok: true, message: 'Đang tải thời tiết ' + (city || 'Hà Nội') + ' & đẩy lên FB058...' };
  }

  function stopFindPhone() {
    if (!hasNative()) return;
    global.AndroidWatch.stopFindPhone();
  }

  function setWatchAlarm(id, enabled, hour, minute, label) {
    if (!hasNative()) return { ok: false, message: 'Cần app Android APK.' };
    global.AndroidWatch.setWatchAlarm(Number(id) || 0, Boolean(enabled), Number(hour) || 0, Number(minute) || 0, String(label || 'Báo thức'));
    return { ok: true };
  }

  function syncSleep() {
    if (!hasNative()) return { ok: false, message: 'Cần app Android APK.' };
    global.AndroidWatch.syncSleep();
    return { ok: true, message: 'Đang đồng bộ dữ liệu giấc ngủ từ FB058...' };
  }

  function setWaterReminder(minutes) {
    if (!hasNative()) return;
    global.AndroidWatch.setWaterReminder(Number(minutes) || 0);
  }

  function setAutoWalkEnabled(enabled) {
    if (!hasNative()) return;
    global.AndroidWatch.setAutoWalkEnabled(Boolean(enabled));
  }

  function startWalkSession() {
    if (!hasNative()) return { ok: false, message: 'Cần app Android APK.' };
    global.AndroidWatch.startWalkSession();
    return { ok: true, message: 'Đã bắt đầu ghi buổi đi bộ & bật đo nhịp tim!' };
  }

  function stopWalkSession() {
    if (!hasNative()) return { ok: false, message: 'Cần app Android APK.' };
    global.AndroidWatch.stopWalkSession();
    return { ok: true, message: 'Đã kết thúc & đẩy tổng kết lên FB058!' };
  }

  function setDndSettings(enabled, startHour, endHour) {
    if (hasNative()) global.AndroidWatch.setDndSettings(Boolean(enabled), Number(startHour) || 23, Number(endHour) || 6);
  }

  function setNotifFilterMode(mode) {
    if (hasNative()) global.AndroidWatch.setNotifFilterMode(mode === 'all' ? 'all' : 'smart');
  }

  function setSedentaryEnabled(enabled) {
    if (hasNative()) global.AndroidWatch.setSedentaryEnabled(Boolean(enabled));
  }

  function setDailySummaryEnabled(enabled) {
    if (hasNative()) global.AndroidWatch.setDailySummaryEnabled(Boolean(enabled));
  }

  function setWatchCameraMode(open) {
    if (hasNative()) global.AndroidWatch.setWatchCameraMode(Boolean(open));
  }

  function requestCameraPermission() {
    if (hasNative()) global.AndroidWatch.requestCameraPermission();
  }

  function syncUserInfoToWatch(heightCm, weightKg, age, female) {
    if (hasNative()) global.AndroidWatch.syncUserInfoToWatch(Number(heightCm) || 170, Number(weightKg) || 68, Number(age) || 25, Boolean(female));
  }

  function setDominantHand(rightHand) {
    if (hasNative()) global.AndroidWatch.setDominantHand(Boolean(rightHand));
  }

  function setPowerSaving(enabled) {
    if (hasNative()) global.AndroidWatch.setPowerSaving(Boolean(enabled));
  }

  function setAntiLostEnabled(enabled) {
    if (hasNative()) global.AndroidWatch.setAntiLostEnabled(Boolean(enabled));
  }

  function setGpsWalkEnabled(enabled) {
    if (hasNative()) global.AndroidWatch.setGpsWalkEnabled(Boolean(enabled));
  }

  function requestLocationPermission() {
    if (hasNative()) global.AndroidWatch.requestLocationPermission();
  }

  function syncAllWatch() {
    if (!hasNative()) return { ok: false, message: 'Cần app Android APK.' };
    global.AndroidWatch.syncAllWatch();
    return { ok: true, message: '⚡ Đang đồng bộ toàn bộ dữ liệu với FB058!' };
  }

  function startVoiceInput() {
    if (!hasNative()) return { ok: false, message: 'Cần app Android APK.' };
    global.AndroidWatch.startVoiceInput();
    return { ok: true };
  }

  function dialEmergency(phone) {
    const clean = String(phone || '115').replace(/[^\d+]/g, '') || '115';
    if (hasNative()) {
      global.AndroidWatch.dialEmergency(clean);
      return { ok: true, phone: clean };
    }
    try { global.location.href = 'tel:' + clean; } catch (e) { /* ignore */ }
    return { ok: true, phone: clean };
  }

  function setQuickViewEnabled(enabled) {
    if (hasNative()) global.AndroidWatch.setQuickViewEnabled(Boolean(enabled));
  }

  function setQuickViewNightOff(enabled) {
    if (hasNative()) global.AndroidWatch.setQuickViewNightOff(Boolean(enabled));
  }

  function setTime24h(is24h) {
    if (hasNative()) global.AndroidWatch.setTime24h(Boolean(is24h));
  }

  function setWatchFaceSlot(slot) {
    if (hasNative()) global.AndroidWatch.setWatchFaceSlot(Number(slot) || 1);
  }

  function queryWatchSports() {
    if (!hasNative()) return { ok: false, message: 'Cần app Android APK.' };
    global.AndroidWatch.queryWatchSports();
    return { ok: true, message: 'Đang kéo buổi thể thao từ đồng hồ FB058 (CMD 55)...' };
  }

  function syncStress() {
    if (!hasNative()) return { ok: false, message: 'Cần app Android APK.' };
    global.AndroidWatch.syncStress();
    return { ok: true, message: '🧠 Đang đọc mức căng thẳng (Stress) từ FB058...' };
  }

  function setBreathingLight(enabled) {
    if (hasNative()) global.AndroidWatch.setBreathingLight(Boolean(enabled));
  }

  function isBatteryOptimizationIgnored() {
    if (!hasNative()) return false;
    try { return Boolean(global.AndroidWatch.isBatteryOptimizationIgnored()); } catch (e) { return false; }
  }

  function openBatteryOptimizationSettings() {
    if (hasNative()) global.AndroidWatch.openBatteryOptimizationSettings();
  }

  function shareText(title, text) {
    const t = String(title || 'GOOJODOQ AI Fit');
    const body = String(text || '');
    if (hasNative()) {
      global.AndroidWatch.shareText(t, body);
      return true;
    }
    if (global.navigator && global.navigator.share) {
      global.navigator.share({ title: t, text: body }).catch(() => {});
      return true;
    }
    return false;
  }

  function setWorkoutKeyControl(enabled) {
    if (hasNative()) global.AndroidWatch.setWorkoutKeyControl(Boolean(enabled));
  }

  const volumeKeyListeners = new Set();
  global.onNativeVolumeKey = function (dir) {
    volumeKeyListeners.forEach((fn) => { try { fn(String(dir || '')); } catch (e) { /* ignore */ } });
  };
  function onVolumeKey(fn) {
    volumeKeyListeners.add(fn);
    return () => volumeKeyListeners.delete(fn);
  }

  function vibratePhone(ms) {
    const dur = Math.max(10, Math.min(400, Number(ms) || 30));
    if (hasNative()) {
      global.AndroidWatch.vibratePhone(dur);
    } else if (global.navigator && global.navigator.vibrate) {
      try { global.navigator.vibrate(dur); } catch (e) { /* ignore */ }
    }
  }

  const shortcutListeners = new Set();
  global.onNativeShortcut = function (action) {
    shortcutListeners.forEach((fn) => { try { fn(String(action || '')); } catch (e) { /* ignore */ } });
  };
  function onShortcut(fn) {
    shortcutListeners.add(fn);
    return () => shortcutListeners.delete(fn);
  }

  function setKeepScreenOn(enable) {
    if (hasNative()) global.AndroidWatch.setKeepScreenOn(Boolean(enable));
  }

  const voiceResultListeners = new Set();
  global.onNativeVoiceResult = function (text) {
    voiceResultListeners.forEach((fn) => { try { fn(String(text || '')); } catch (e) { /* ignore */ } });
  };
  function onVoiceResult(fn) {
    voiceResultListeners.add(fn);
    return () => voiceResultListeners.delete(fn);
  }

  const cameraShutterListeners = new Set();
  const cameraClosedListeners = new Set();
  global.onNativeWatchShutter = function () {
    cameraShutterListeners.forEach((fn) => { try { fn(); } catch (e) { /* ignore */ } });
  };
  global.onNativeWatchCameraClosed = function () {
    cameraClosedListeners.forEach((fn) => { try { fn(); } catch (e) { /* ignore */ } });
  };
  function onCameraShutter(fn) {
    cameraShutterListeners.add(fn);
    return () => cameraShutterListeners.delete(fn);
  }
  function onCameraClosed(fn) {
    cameraClosedListeners.add(fn);
    return () => cameraClosedListeners.delete(fn);
  }

  function openGoogleMapsNav(destination) {
    if (!hasNative()) return { ok: false, message: 'Cần app Android APK.' };
    global.AndroidWatch.openGoogleMapsNav(String(destination || ''));
    return { ok: true, message: 'Đang mở Google Maps dẫn đường...' };
  }

  function sendTestMapsDirection() {
    if (!hasNative()) return { ok: false, message: 'Cần app Android APK.' };
    global.AndroidWatch.sendTestMapsDirection();
    return { ok: true, message: 'Đã gửi thử Rẽ phải (2 nhịp rung) lên FB058!' };
  }

  function sendTestMapsTurn(direction) {
    if (!hasNative()) return { ok: false, message: 'Cần app Android APK.' };
    global.AndroidWatch.sendTestMapsTurn(String(direction || 'right'));
    const label = direction === 'left' ? 'Rẽ trái (1 nhịp rung)' : direction === 'arrive' ? 'Đến nơi (3 nhịp rung)' : 'Rẽ phải (2 nhịp rung)';
    return { ok: true, message: 'Đã gửi thử ' + label + ' lên FB058!' };
  }

  async function requestNotificationPermission() {
    if (hasNative()) {
      global.AndroidWatch.requestPermissions();
      global.AndroidWatch.openNotificationAccessSettings();
      return { ok: true, message: 'Bật "GOOJODOQ AI Fit (Thay Da Fit)" trong danh sách quyền thông báo nhé!' };
    }
    return { ok: false, message: 'Chỉ hỗ trợ trong bản app Android APK.' };
  }

  async function pushToWatch(payload) {
    const title = sanitizeForWatch(payload.title || 'GOOJODOQ AI Fit', 32);
    const body = sanitizeMultilineForWatch(payload.body || '', 220);
    const kind = payload.kind || 'workout';
    const bodyLines = body.split('\n').filter(Boolean);

    updateWatchScreen({
      header: payload.header || (kind === 'upgrade' ? 'AI ĐÃ NÂNG CẤP' : kind === 'rest' ? 'ĐANG NGHỈ' : 'BÀI TẬP HIỆN TẠI'),
      title: payload.screenTitle || title,
      line1: payload.line1 || (bodyLines[0] || '').slice(0, 32),
      line2: payload.line2 || (bodyLines[1] ? bodyLines[1].slice(0, 32) : 'FB058 • BLE trực tiếp'),
      badge: state.bleConnected ? 'BLE NATIVE' : 'FB058 SYNC',
      kind: kind
    });

    if (hasNative() && state.bleConnected) {
      global.AndroidWatch.sendNotification(title, body);
      return { ok: true, channel: 'ble', label: 'Đã đẩy trực tiếp qua BLE 0xFEE2!' };
    }
    return { ok: true, channel: 'preview', label: 'Chưa kết nối BLE — đã cập nhật màn hình xem trước.' };
  }

  async function syncTime() {
    if (hasNative() && state.bleConnected) {
      global.AndroidWatch.syncTime();
      return { ok: true, message: 'Đã gửi lệnh đồng bộ giờ chuẩn tới FB058!' };
    }
    return { ok: false, message: 'Hãy kết nối BLE với FB058 trước.' };
  }

  async function findWatch() {
    if (hasNative() && state.bleConnected) {
      global.AndroidWatch.findWatch();
      return { ok: true, message: 'Đã gửi lệnh rung tìm GOOJODOQ FB058!' };
    }
    return { ok: false, message: 'Hãy kết nối BLE với FB058 trước.' };
  }

  // In-app APK updater callbacks from Kotlin MainActivity
  const apkUpdateListeners = new Set();
  const apkProgressListeners = new Set();
  const apkStatusListeners = new Set();

  global.onNativeApkUpdate = function (rawJson) {
    try {
      const info = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
      apkUpdateListeners.forEach((fn) => { try { fn(info); } catch (e) { /* ignore */ } });
    } catch (e) { /* ignore */ }
  };
  global.onNativeApkProgress = function (pct) {
    apkProgressListeners.forEach((fn) => { try { fn(Number(pct) || 0); } catch (e) { /* ignore */ } });
  };
  global.onNativeApkInstallStatus = function (msg) {
    apkStatusListeners.forEach((fn) => { try { fn(String(msg || '')); } catch (e) { /* ignore */ } });
  };

  function getAppVersionName() {
    if (hasNative()) return global.AndroidWatch.getAppVersionName();
    return '5.0.2';
  }

  function openExternalUrl(url) {
    const clean = String(url || '').trim();
    if (!clean.startsWith('https://')) return false;
    if (hasNative() && typeof global.AndroidWatch.openExternalUrl === 'function') {
      global.AndroidWatch.openExternalUrl(clean);
      return true;
    }
    try {
      global.open(clean, '_blank', 'noopener');
      return true;
    } catch (e) {
      return false;
    }
  }

  function checkApkUpdate() {
    if (hasNative()) {
      global.AndroidWatch.checkApkUpdate();
      return { ok: true };
    }
    return { ok: false };
  }

  function installApkUpdate(downloadUrl) {
    if (hasNative() && downloadUrl) {
      global.AndroidWatch.installApkUpdate(String(downloadUrl));
      return { ok: true };
    }
    return { ok: false };
  }

  function reloadLiveUi() {
    if (hasNative()) {
      global.AndroidWatch.reloadLiveUi();
    } else {
      location.reload();
    }
  }

  function onApkUpdate(fn) {
    apkUpdateListeners.add(fn);
    return () => apkUpdateListeners.delete(fn);
  }
  function onApkProgress(fn) {
    apkProgressListeners.add(fn);
    return () => apkProgressListeners.delete(fn);
  }
  function onApkStatus(fn) {
    apkStatusListeners.add(fn);
    return () => apkStatusListeners.delete(fn);
  }

  // Hydrate initial native snapshot if available
  if (hasNative()) {
    try {
      applyNativeState(global.AndroidWatch.getStateJson());
    } catch (e) { /* ignore */ }
  }

  global.WatchSync = {
    getStatus: getStatus,
    onStatus: onStatus,
    onLog: onLog,
    requestPermissions: requestPermissions,
    openNotificationAccess: openNotificationAccess,
    setForwardNotifications: setForwardNotifications,
    startScan: startScan,
    connectDevice: connectDevice,
    connectBLE: connectBLE,
    disconnectBLE: disconnectBLE,
    startHeartRate: startHeartRate,
    stopHeartRate: stopHeartRate,
    setDynamicHr: setDynamicHr,
    startSpO2: startSpO2,
    stopSpO2: stopSpO2,
    startBloodPressure: startBloodPressure,
    readSteps: readSteps,
    setAutoHrInterval: setAutoHrInterval,
    setGoalSteps: setGoalSteps,
    sendRawHex: sendRawHex,
    mediaControl: mediaControl,
    pushMusicToWatch: pushMusicToWatch,
    refreshActiveMusic: refreshActiveMusic,
    setMusicAutoPopup: setMusicAutoPopup,
    setMapsNavEnabled: setMapsNavEnabled,
    setMapsVibrateEnabled: setMapsVibrateEnabled,
    setHrAlertMax: setHrAlertMax,
    queryPastHeartRate: queryPastHeartRate,
    syncWeather: syncWeather,
    stopFindPhone: stopFindPhone,
    setWatchAlarm: setWatchAlarm,
    syncSleep: syncSleep,
    setWaterReminder: setWaterReminder,
    setAutoWalkEnabled: setAutoWalkEnabled,
    startWalkSession: startWalkSession,
    stopWalkSession: stopWalkSession,
    setDndSettings: setDndSettings,
    setNotifFilterMode: setNotifFilterMode,
    setSedentaryEnabled: setSedentaryEnabled,
    setDailySummaryEnabled: setDailySummaryEnabled,
    setWatchCameraMode: setWatchCameraMode,
    requestCameraPermission: requestCameraPermission,
    syncUserInfoToWatch: syncUserInfoToWatch,
    setDominantHand: setDominantHand,
    setPowerSaving: setPowerSaving,
    setAntiLostEnabled: setAntiLostEnabled,
    setGpsWalkEnabled: setGpsWalkEnabled,
    requestLocationPermission: requestLocationPermission,
    syncAllWatch: syncAllWatch,
    startVoiceInput: startVoiceInput,
    dialEmergency: dialEmergency,
    setQuickViewEnabled: setQuickViewEnabled,
    setQuickViewNightOff: setQuickViewNightOff,
    setTime24h: setTime24h,
    setWatchFaceSlot: setWatchFaceSlot,
    queryWatchSports: queryWatchSports,
    syncStress: syncStress,
    setBreathingLight: setBreathingLight,
    isBatteryOptimizationIgnored: isBatteryOptimizationIgnored,
    openBatteryOptimizationSettings: openBatteryOptimizationSettings,
    shareText: shareText,
    setWorkoutKeyControl: setWorkoutKeyControl,
    onVolumeKey: onVolumeKey,
    vibratePhone: vibratePhone,
    onShortcut: onShortcut,
    setKeepScreenOn: setKeepScreenOn,
    onVoiceResult: onVoiceResult,
    onCameraShutter: onCameraShutter,
    onCameraClosed: onCameraClosed,
    openGoogleMapsNav: openGoogleMapsNav,
    openExternalUrl: openExternalUrl,
    sendTestMapsDirection: sendTestMapsDirection,
    sendTestMapsTurn: sendTestMapsTurn,
    requestNotificationPermission: requestNotificationPermission,
    pushToWatch: pushToWatch,
    syncTime: syncTime,
    findWatch: findWatch,
    getAppVersionName: getAppVersionName,
    checkApkUpdate: checkApkUpdate,
    installApkUpdate: installApkUpdate,
    reloadLiveUi: reloadLiveUi,
    onApkUpdate: onApkUpdate,
    onApkProgress: onApkProgress,
    onApkStatus: onApkStatus,
    updateWatchScreen: updateWatchScreen,
    supportsWebBluetooth: () => hasNative(),
    supportsNotifications: () => hasNative(),
    isSecureContextForWebAPIs: () => true
  };
})(window);
