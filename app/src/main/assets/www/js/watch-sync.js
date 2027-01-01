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
    forwardNotifications: true,
    notifAccessEnabled: false,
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
      state.forwardNotifications = Boolean(s.forwardNotifications);
      state.notifAccessEnabled = Boolean(s.notifAccessEnabled);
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
      forwardNotifications: state.forwardNotifications,
      notifAccessEnabled: state.notifAccessEnabled,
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
    requestNotificationPermission: requestNotificationPermission,
    pushToWatch: pushToWatch,
    syncTime: syncTime,
    findWatch: findWatch,
    updateWatchScreen: updateWatchScreen,
    supportsWebBluetooth: () => hasNative(),
    supportsNotifications: () => hasNative(),
    isSecureContextForWebAPIs: () => true
  };
})(window);
