import {
  extractCrashAddresses,
  formatHexLine,
  parseHexCommand,
  parseTelemetryLine,
  stripAnsi,
} from "./parser.js";
import {
  POLAR_CONFIG,
  activateAndSavePolarKey,
  clearSavedLicense,
  enableLocalPreviewPro,
  loadSavedLicense,
  revalidateSavedPolarKey,
} from "./license.js";
import { TRANSLATIONS, detectDefaultLang } from "./i18n.js";

const COLORS = ["#38bdf8", "#34d399", "#fbbf24", "#f472b6", "#a78bfa", "#fb7185", "#2dd4bf"];
const MAX_LOG_LINES = 1500;
const MAX_PLOT_POINTS = 240;
const FREE_CHANNEL_LIMIT = 3;
const FREE_MACRO_LIMIT = 4;

const state = {
  lang: localStorage.getItem("serialscope_lang") || detectDefaultLang(navigator.language),
  port: null,
  reader: null,
  writer: null,
  reading: false,
  demoTimer: null,
  rts: false,
  dtr: false,
  plotPaused: false,
  logs: [],
  channels: new Map(),
  telemetryHistory: [],
  macros: loadMacros(),
  license: loadSavedLicense(),
};

const el = {
  planBadge: document.getElementById("planBadge"),
  connStatus: document.getElementById("connStatus"),
  baudSelect: document.getElementById("baudSelect"),
  btnConnect: document.getElementById("btnConnect"),
  btnDemoStream: document.getElementById("btnDemoStream"),
  btnRts: document.getElementById("btnRts"),
  btnDtr: document.getElementById("btnDtr"),
  btnClear: document.getElementById("btnClear"),
  btnLang: document.getElementById("btnLang"),
  btnLicense: document.getElementById("btnLicense"),
  heroStrip: document.getElementById("heroStrip"),
  heroTitle: document.getElementById("heroTitle"),
  heroDesc: document.getElementById("heroDesc"),
  btnHeroDemo: document.getElementById("btnHeroDemo"),
  btnHeroUpgrade: document.getElementById("btnHeroUpgrade"),
  btnHeroDismiss: document.getElementById("btnHeroDismiss"),
  terminalTitle: document.getElementById("terminalTitle"),
  filterInput: document.getElementById("filterInput"),
  chkTimestamp: document.getElementById("chkTimestamp"),
  lblTimestamp: document.getElementById("lblTimestamp"),
  chkHexView: document.getElementById("chkHexView"),
  lblHexView: document.getElementById("lblHexView"),
  chkAutoScroll: document.getElementById("chkAutoScroll"),
  lblAutoScroll: document.getElementById("lblAutoScroll"),
  btnExportTxt: document.getElementById("btnExportTxt"),
  btnCrashScan: document.getElementById("btnCrashScan"),
  alertBanner: document.getElementById("alertBanner"),
  alertText: document.getElementById("alertText"),
  btnDismissAlert: document.getElementById("btnDismissAlert"),
  terminalBody: document.getElementById("terminalBody"),
  txInput: document.getElementById("txInput"),
  lineEnding: document.getElementById("lineEnding"),
  btnSend: document.getElementById("btnSend"),
  plotTitle: document.getElementById("plotTitle"),
  btnPausePlot: document.getElementById("btnPausePlot"),
  btnResetPlot: document.getElementById("btnResetPlot"),
  btnExportCsv: document.getElementById("btnExportCsv"),
  btnExportJsonl: document.getElementById("btnExportJsonl"),
  plotCanvas: document.getElementById("plotCanvas"),
  statsStrip: document.getElementById("statsStrip"),
  macrosTitle: document.getElementById("macrosTitle"),
  macroName: document.getElementById("macroName"),
  macroPayload: document.getElementById("macroPayload"),
  btnAddMacro: document.getElementById("btnAddMacro"),
  macroGrid: document.getElementById("macroGrid"),
  alertTitle: document.getElementById("alertTitle"),
  alertRegexInput: document.getElementById("alertRegexInput"),
  chkAlertEnable: document.getElementById("chkAlertEnable"),
  lblAlertEnable: document.getElementById("lblAlertEnable"),
  alertHint: document.getElementById("alertHint"),
  crashOutput: document.getElementById("crashOutput"),
  licenseModal: document.getElementById("licenseModal"),
  modalTitle: document.getElementById("modalTitle"),
  modalDesc: document.getElementById("modalDesc"),
  polarOrgInput: document.getElementById("polarOrgInput"),
  licenseKeyInput: document.getElementById("licenseKeyInput"),
  licenseMsg: document.getElementById("licenseMsg"),
  btnBuyPro: document.getElementById("btnBuyPro"),
  btnPreviewPro: document.getElementById("btnPreviewPro"),
  btnActivateKey: document.getElementById("btnActivateKey"),
  btnCloseModal: document.getElementById("btnCloseModal"),
};

function t(key) {
  return TRANSLATIONS[state.lang]?.[key] || TRANSLATIONS.en[key] || key;
}

function applyTranslations() {
  document.documentElement.lang = state.lang;
  el.btnConnect.textContent = state.port ? t("disconnect") : t("connect");
  el.btnDemoStream.textContent = state.demoTimer ? t("stopDemo") : t("demoStream");
  el.btnClear.textContent = t("clear");
  el.btnLicense.textContent = t("proLicense");
  el.heroTitle.textContent = t("heroTitle");
  el.heroDesc.textContent = t("heroDesc");
  el.btnHeroDemo.textContent = t("heroTryDemo");
  el.btnHeroUpgrade.textContent = t("heroUpgrade");
  el.terminalTitle.textContent = t("terminalTitle");
  el.filterInput.placeholder = t("filterPlaceholder");
  el.lblTimestamp.textContent = t("timestamp");
  el.lblHexView.textContent = t("hexView");
  el.lblAutoScroll.textContent = t("autoScroll");
  el.btnExportTxt.textContent = t("exportTxt");
  el.btnCrashScan.textContent = t("crashScan");
  el.txInput.placeholder = t("sendPlaceholder");
  el.btnSend.textContent = t("send");
  el.plotTitle.textContent = t("plotTitle");
  el.btnPausePlot.textContent = state.plotPaused ? t("resumePlot") : t("pausePlot");
  el.btnResetPlot.textContent = t("resetPlot");
  el.btnExportCsv.textContent = t("exportCsv");
  el.btnExportJsonl.textContent = t("exportJsonl");
  el.macrosTitle.textContent = t("macrosTitle");
  el.macroName.placeholder = t("macroName");
  el.macroPayload.placeholder = t("macroPayload");
  el.btnAddMacro.textContent = t("addMacro");
  el.alertTitle.textContent = t("alertTitle");
  el.lblAlertEnable.textContent = t("alertEnable");
  el.alertHint.textContent = t("alertHint");
  el.modalTitle.textContent = t("modalTitle");
  el.modalDesc.textContent = t("modalDesc");
  el.btnBuyPro.textContent = t("buyPro");
  el.btnPreviewPro.textContent = t("previewPro");
  el.btnActivateKey.textContent = t("activateKey");
  el.btnCloseModal.textContent = t("close");
  if (!state.port && !state.demoTimer) {
    el.connStatus.textContent = t("disconnected");
  }
  updateStatsStrip();
}

function isPro() {
  return Boolean(state.license?.active);
}

function requirePro(featureName) {
  if (isPro()) return true;
  el.licenseMsg.textContent = `${featureName} → ${t("modalDesc")}`;
  el.licenseModal.showModal();
  return false;
}

function updateLicenseUI() {
  if (isPro()) {
    el.planBadge.textContent = state.license.mode === "preview" ? "PRO (PREVIEW)" : "PRO";
    el.planBadge.classList.add("pro");
    el.heroStrip.classList.add("hidden");
  } else {
    el.planBadge.textContent = "FREE";
    el.planBadge.classList.remove("pro");
  }
}

function loadMacros() {
  try {
    const raw = localStorage.getItem("serialscope_macros_v1");
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore storage errors
  }
  return [
    { name: "HELP", payload: "HELP" },
    { name: "STATUS", payload: "STATUS" },
    { name: "LOG", payload: "LOG" },
  ];
}

function saveMacros() {
  localStorage.setItem("serialscope_macros_v1", JSON.stringify(state.macros));
}

function renderMacros() {
  el.macroGrid.innerHTML = "";
  state.macros.forEach((m, idx) => {
    const chip = document.createElement("div");
    chip.className = "macro-chip";

    const runBtn = document.createElement("button");
    runBtn.className = "run";
    runBtn.textContent = m.name;
    runBtn.title = m.payload;
    runBtn.onclick = () => sendRawText(m.payload);

    const delBtn = document.createElement("button");
    delBtn.className = "del";
    delBtn.textContent = "×";
    delBtn.onclick = () => {
      state.macros.splice(idx, 1);
      saveMacros();
      renderMacros();
    };

    chip.append(runBtn, delBtn);
    el.macroGrid.appendChild(chip);
  });
}

function formatNow() {
  const d = new Date();
  return d.toTimeString().slice(0, 8) + "." + String(d.getMilliseconds()).padStart(3, "0");
}

function checkAlertMatch(text) {
  if (!isPro() || !el.chkAlertEnable.checked) return false;
  const pattern = el.alertRegexInput.value.trim();
  if (!pattern) return false;
  try {
    return new RegExp(pattern, "i").test(text);
  } catch {
    return false;
  }
}

function appendLog(rawText, rawBytes = null) {
  const clean = stripAnsi(rawText);
  const ts = formatNow();
  const hit = checkAlertMatch(clean);

  let display = clean;
  if (el.chkHexView.checked && isPro() && rawBytes) {
    const { hex, ascii } = formatHexLine(rawBytes);
    display = `${hex}  |  ${ascii}`;
  }

  state.logs.push({ ts, text: display, raw: clean, hit });
  if (state.logs.length > MAX_LOG_LINES) state.logs.shift();

  if (hit) {
    el.alertText.textContent = `[${ts}] ${clean.slice(0, 96)}`;
    el.alertBanner.classList.add("active");
  }

  const telemetry = parseTelemetryLine(clean);
  if (telemetry) ingestTelemetry(ts, telemetry);

  renderTerminalLine({ ts, text: display, hit });
}

function matchesFilter(text) {
  const q = el.filterInput.value.trim();
  if (!q) return true;
  try {
    return new RegExp(q, "i").test(text);
  } catch {
    return text.toLowerCase().includes(q.toLowerCase());
  }
}

function renderTerminalLine(entry) {
  if (!matchesFilter(entry.text)) return;
  const row = document.createElement("div");
  row.className = "log-line" + (entry.hit ? " log-hit" : "");

  if (el.chkTimestamp.checked) {
    const tsSpan = document.createElement("span");
    tsSpan.className = "log-ts";
    tsSpan.textContent = `[${entry.ts}]`;
    row.appendChild(tsSpan);
  }

  const txtSpan = document.createElement("span");
  txtSpan.textContent = entry.text;
  row.appendChild(txtSpan);

  el.terminalBody.appendChild(row);
  while (el.terminalBody.childElementCount > MAX_LOG_LINES) {
    el.terminalBody.removeChild(el.terminalBody.firstChild);
  }
  if (el.chkAutoScroll.checked) {
    el.terminalBody.scrollTop = el.terminalBody.scrollHeight;
  }
}

function rerenderTerminal() {
  el.terminalBody.innerHTML = "";
  for (const entry of state.logs) renderTerminalLine(entry);
}

function ingestTelemetry(ts, values) {
  if (state.plotPaused) return;
  const limit = isPro() ? 32 : FREE_CHANNEL_LIMIT;

  for (const [k, v] of Object.entries(values)) {
    if (!state.channels.has(k)) {
      if (state.channels.size >= limit) continue;
      state.channels.set(k, []);
    }
    const arr = state.channels.get(k);
    arr.push(v);
    if (arr.length > MAX_PLOT_POINTS) arr.shift();
  }

  state.telemetryHistory.push({ ts, values });
  if (state.telemetryHistory.length > 5000) state.telemetryHistory.shift();

  drawPlot();
  updateStatsStrip();
}

function updateStatsStrip() {
  if (state.channels.size === 0) {
    el.statsStrip.textContent = t("statsEmpty");
    return;
  }
  const parts = [];
  let i = 0;
  for (const [name, arr] of state.channels.entries()) {
    const last = arr[arr.length - 1];
    const min = Math.min(...arr);
    const max = Math.max(...arr);
    const color = COLORS[i % COLORS.length];
    parts.push(`<span style="color:${color}">● ${name}=${last.toFixed(2)} (min:${min.toFixed(1)}, max:${max.toFixed(1)})</span>`);
    i++;
  }
  el.statsStrip.innerHTML = parts.join(" &nbsp;|&nbsp; ");
}

function drawPlot() {
  const canvas = el.plotCanvas;
  const rect = canvas.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return;

  const dpr = window.devicePixelRatio || 1;
  const targetW = Math.floor(rect.width * dpr);
  const targetH = Math.floor(rect.height * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const w = rect.width;
  const h = rect.height;

  ctx.clearRect(0, 0, w, h);
  ctx.strokeStyle = "#1b2436";
  ctx.lineWidth = 1;
  for (let g = 1; g < 5; g++) {
    const y = (h / 5) * g;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  const allValues = [];
  for (const arr of state.channels.values()) allValues.push(...arr);
  if (allValues.length === 0) return;

  let minV = Math.min(...allValues);
  let maxV = Math.max(...allValues);
  if (minV === maxV) {
    minV -= 1;
    maxV += 1;
  }
  const pad = (maxV - minV) * 0.1;
  minV -= pad;
  maxV += pad;

  let cIdx = 0;
  for (const [, arr] of state.channels.entries()) {
    if (arr.length < 2) {
      cIdx++;
      continue;
    }
    ctx.strokeStyle = COLORS[cIdx % COLORS.length];
    ctx.lineWidth = 2;
    ctx.beginPath();
    arr.forEach((val, idx) => {
      const x = (idx / (MAX_PLOT_POINTS - 1)) * w;
      const y = h - ((val - minV) / (maxV - minV)) * h;
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    cIdx++;
  }
}

async function connectSerial() {
  if (!("serial" in navigator)) {
    alert("WebSerial requires Desktop Chrome or Edge.");
    return;
  }
  if (state.port) {
    await disconnectSerial();
    return;
  }

  try {
    const port = await navigator.serial.requestPort();
    const baudRate = Number(el.baudSelect.value) || 115200;
    await port.open({ baudRate });
    state.port = port;
    state.reading = true;
    state.writer = port.writable.getWriter();

    el.btnConnect.textContent = t("disconnect");
    el.btnConnect.classList.replace("primary", "danger");
    el.btnRts.disabled = false;
    el.btnDtr.disabled = false;
    el.connStatus.textContent = `${t("connected")} (${baudRate} bps)`;
    el.heroStrip.classList.add("hidden");

    readSerialLoop();
  } catch (err) {
    appendLog(`[SYSTEM] Connect failed: ${err.message}`);
  }
}

async function disconnectSerial() {
  state.reading = false;
  try {
    if (state.reader) {
      await state.reader.cancel();
      state.reader.releaseLock();
      state.reader = null;
    }
    if (state.writer) {
      state.writer.releaseLock();
      state.writer = null;
    }
    if (state.port) {
      await state.port.close();
      state.port = null;
    }
  } catch {
    // ignore close error
  }
  el.btnConnect.textContent = t("connect");
  el.btnConnect.classList.replace("danger", "primary");
  el.btnRts.disabled = true;
  el.btnDtr.disabled = true;
  el.connStatus.textContent = t("disconnected");
}

async function readSerialLoop() {
  const decoder = new TextDecoder();
  let buffer = "";
  while (state.port && state.reading) {
    state.reader = state.port.readable.getReader();
    try {
      while (state.reading) {
        const { value, done } = await state.reader.read();
        if (done) break;
        if (value) {
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            if (line.length > 0) appendLog(line, value);
          }
        }
      }
    } catch (err) {
      appendLog(`[SYSTEM] Read error: ${err.message}`);
    } finally {
      state.reader?.releaseLock();
      state.reader = null;
    }
  }
}

async function sendRawText(customText = null) {
  const text = customText ?? el.txInput.value;
  if (!text) return;

  const mode = el.lineEnding.value;
  if (mode === "HEX" && !requirePro("Hex Bytes TX")) return;

  let bytes;
  try {
    if (mode === "HEX") {
      bytes = parseHexCommand(text);
    } else {
      const suffix = mode.replace("\\r", "\r").replace("\\n", "\n");
      bytes = new TextEncoder().encode(text + suffix);
    }
  } catch (err) {
    appendLog(`[TX ERR] ${err.message}`);
    return;
  }

  if (state.writer) await state.writer.write(bytes);
  appendLog(`[TX] ${text}`, bytes);
  if (customText === null) el.txInput.value = "";
}

function toggleDemoStream() {
  if (state.demoTimer) {
    clearInterval(state.demoTimer);
    state.demoTimer = null;
    el.btnDemoStream.textContent = t("demoStream");
    el.connStatus.textContent = state.port ? t("connected") : t("disconnected");
    return;
  }

  let tick = 0;
  el.btnDemoStream.textContent = t("stopDemo");
  el.connStatus.textContent = t("simulating");
  state.demoTimer = setInterval(() => {
    tick += 0.25;
    const pitch = Math.sin(tick) * 18 + (Math.random() - 0.5) * 2;
    const roll = Math.cos(tick * 0.7) * 10 + (Math.random() - 0.5) * 1.5;
    const amp = 1.2 + Math.abs(Math.sin(tick * 1.5)) * 0.9;
    const temp = 41.5 + Math.sin(tick * 0.2) * 1.8;
    const line = `pitch:${pitch.toFixed(2)},roll:${roll.toFixed(2)},amp:${amp.toFixed(2)},temp:${temp.toFixed(1)}`;
    appendLog(line, new TextEncoder().encode(line));

    if (Math.round(tick * 4) % 40 === 0) {
      appendLog("Guru Meditation Error: Core 1 panic'ed (LoadProhibited) Backtrace: 0x42008a1c:0x3fcb1200 0x42014f90:0x3fcb1220");
    }
  }, 200);
}

function downloadFile(filename, content, mime = "text/plain;charset=utf-8") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

el.btnConnect.onclick = connectSerial;
el.btnDemoStream.onclick = toggleDemoStream;
el.btnHeroDemo.onclick = () => {
  if (!state.demoTimer) toggleDemoStream();
};
el.btnHeroUpgrade.onclick = () => el.btnLicense.click();
el.btnHeroDismiss.onclick = () => el.heroStrip.classList.add("hidden");

el.btnLang.onclick = () => {
  state.lang = state.lang === "en" ? "zh-TW" : "en";
  localStorage.setItem("serialscope_lang", state.lang);
  applyTranslations();
};

el.btnSend.onclick = () => sendRawText(null);
el.txInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") sendRawText(null);
});

el.btnRts.onclick = async () => {
  if (!state.port) return;
  state.rts = !state.rts;
  await state.port.setSignals({ requestToSend: state.rts });
  el.btnRts.textContent = `RTS:${state.rts ? "1" : "0"}`;
};

el.btnDtr.onclick = async () => {
  if (!state.port) return;
  state.dtr = !state.dtr;
  await state.port.setSignals({ dataTerminalReady: state.dtr });
  el.btnDtr.textContent = `DTR:${state.dtr ? "1" : "0"}`;
};

el.btnClear.onclick = () => {
  state.logs = [];
  el.terminalBody.innerHTML = "";
  el.crashOutput.textContent = "";
};

el.filterInput.oninput = rerenderTerminal;
el.chkTimestamp.onchange = rerenderTerminal;
el.chkHexView.onchange = () => {
  if (el.chkHexView.checked && !requirePro("Hex + ASCII View")) {
    el.chkHexView.checked = false;
    return;
  }
  rerenderTerminal();
};

el.btnExportTxt.onclick = () => {
  const text = state.logs.map((l) => `[${l.ts}] ${l.raw}`).join("\n");
  downloadFile(`serial-log-${Date.now()}.txt`, text);
};

el.btnExportCsv.onclick = () => {
  if (!requirePro("CSV Telemetry Export")) return;
  const cols = [...state.channels.keys()];
  if (cols.length === 0) return;
  const rows = [
    ["timestamp", ...cols].join(","),
    ...state.telemetryHistory.map((item) =>
      [item.ts, ...cols.map((c) => item.values[c] ?? "")].join(",")
    ),
  ];
  downloadFile(`telemetry-${Date.now()}.csv`, rows.join("\n"), "text/csv;charset=utf-8");
};

el.btnExportJsonl.onclick = () => {
  if (!requirePro("JSONL Telemetry Export")) return;
  if (state.telemetryHistory.length === 0) return;
  const lines = state.telemetryHistory.map((item) => JSON.stringify(item)).join("\n");
  downloadFile(`telemetry-${Date.now()}.jsonl`, lines, "application/x-ndjson;charset=utf-8");
};

el.btnCrashScan.onclick = () => {
  if (!requirePro("ESP32 Backtrace Extractor")) return;
  const full = state.logs.map((l) => l.raw).join("\n");
  const res = extractCrashAddresses(full);
  el.crashOutput.textContent =
    res.addresses.length === 0
      ? "No 0x4xxxxxxx Backtrace addresses found."
      : `${res.addresses.length} addresses:\n${res.addr2lineCommand}`;
};

el.btnPausePlot.onclick = () => {
  state.plotPaused = !state.plotPaused;
  el.btnPausePlot.textContent = state.plotPaused ? t("resumePlot") : t("pausePlot");
};

el.btnResetPlot.onclick = () => {
  state.channels.clear();
  state.telemetryHistory = [];
  drawPlot();
  updateStatsStrip();
};

el.btnAddMacro.onclick = () => {
  if (state.macros.length >= FREE_MACRO_LIMIT && !requirePro("Unlimited Macros")) return;
  const name = el.macroName.value.trim();
  const payload = el.macroPayload.value.trim();
  if (!name || !payload) return;
  state.macros.push({ name, payload });
  saveMacros();
  renderMacros();
  el.macroName.value = "";
  el.macroPayload.value = "";
};

el.btnDismissAlert.onclick = () => el.alertBanner.classList.remove("active");

el.btnLicense.onclick = () => {
  el.polarOrgInput.value = POLAR_CONFIG.organizationId;
  el.licenseMsg.textContent = isPro()
    ? `${t("proStatus")} (${state.license.mode}: ${state.license.key})`
    : t("freeStatus");
  el.licenseModal.showModal();
};

el.btnCloseModal.onclick = () => el.licenseModal.close();
el.btnBuyPro.onclick = () => window.open(POLAR_CONFIG.checkoutUrl, "_blank", "noopener");

if (!POLAR_CONFIG.allowLocalPreviewTrial) {
  el.btnPreviewPro.style.display = "none";
}

el.btnPreviewPro.onclick = () => {
  try {
    state.license = enableLocalPreviewPro();
    updateLicenseUI();
    el.licenseMsg.textContent = "Preview Pro unlocked!";
  } catch (err) {
    el.licenseMsg.textContent = err.message;
  }
};

el.btnActivateKey.onclick = async () => {
  const orgId = el.polarOrgInput.value.trim() || POLAR_CONFIG.organizationId;
  const key = el.licenseKeyInput.value.trim();
  el.licenseMsg.textContent = t("verifying");
  try {
    state.license = await activateAndSavePolarKey(key, orgId);
    updateLicenseUI();
    el.licenseMsg.textContent = `${t("proStatus")}: ${state.license.key}`;
  } catch (err) {
    clearSavedLicense();
    state.license = { active: false, mode: "free" };
    updateLicenseUI();
    el.licenseMsg.textContent = err.message;
  }
};

window.addEventListener("resize", drawPlot);
applyTranslations();
updateLicenseUI();
renderMacros();
drawPlot();
revalidateSavedPolarKey().then((updated) => {
  state.license = updated;
  updateLicenseUI();
});

// 若買家剛從 Polar Checkout 付款返回，自動開啟授權輸入視窗
if (new URLSearchParams(window.location.search).has("checkout_id") && !isPro()) {
  el.polarOrgInput.value = POLAR_CONFIG.organizationId;
  el.licenseMsg.textContent =
    state.lang === "zh-TW"
      ? "感謝購買！請從訂單確認信或 Polar Customer Portal 複製 SERI- 開頭的金鑰貼於下方啟用。"
      : "Thank you for purchasing! Paste your SERI- license key from your order email or Polar Customer Portal below.";
  el.licenseModal.showModal();
}
