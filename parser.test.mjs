import test from "node:test";
import assert from "node:assert/strict";
import {
  extractCrashAddresses,
  formatHexLine,
  parseHexCommand,
  parseTelemetryLine,
  stripAnsi,
} from "./parser.js";
import { TRANSLATIONS, detectDefaultLang } from "./i18n.js";
import {
  activateAndSavePolarKey,
  loadSavedLicense,
  revalidateSavedPolarKey,
} from "./license.js";

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test("stripAnsi removes terminal color escapes", () => {
  assert.equal(stripAnsi("\x1b[32mOK\x1b[0m pitch:1.5"), "OK pitch:1.5");
});

test("parseTelemetryLine parses key:value and key=value pairs", () => {
  assert.deepEqual(parseTelemetryLine("pitch:12.4, roll=-3.10 amp:1.25"), {
    pitch: 12.4,
    roll: -3.1,
    amp: 1.25,
  });
});

test("parseTelemetryLine parses numeric CSV lines", () => {
  assert.deepEqual(parseTelemetryLine("10.5, -2.0, 3.14"), {
    ch1: 10.5,
    ch2: -2.0,
    ch3: 3.14,
  });
});

test("parseTelemetryLine returns null for non-numeric text", () => {
  assert.equal(parseTelemetryLine("WiFi connected to ESP32-S3-Car"), null);
});

test("parseHexCommand converts spaced hex strings to Uint8Array", () => {
  const bytes = parseHexCommand("AA 55 01 ff");
  assert.deepEqual([...bytes], [0xaa, 0x55, 0x01, 0xff]);
  assert.throws(() => parseHexCommand("AA 5"), /偶數/);
});

test("formatHexLine formats bytes into hex and printable ASCII", () => {
  const res = formatHexLine(new Uint8Array([0x4f, 0x4b, 0x0a]));
  assert.equal(res.hex, "4F 4B 0A");
  assert.equal(res.ascii, "OK.");
});

test("extractCrashAddresses builds deduplicated addr2line command", () => {
  const log = "Backtrace: 0x42008a1c:0x3fcb1200 0x42014f90:0x3fcb1220 0x42008a1c:0x3fcb1200";
  const res = extractCrashAddresses(log);
  assert.deepEqual(res.addresses, ["0x42008a1c", "0x42014f90"]);
  assert.match(res.addr2lineCommand, /addr2line -pfiaC -e firmware\.elf 0x42008a1c 0x42014f90$/);
});

test("i18n detects language and keeps EN / zh-TW keys aligned", () => {
  assert.equal(detectDefaultLang("zh-TW"), "zh-TW");
  assert.equal(detectDefaultLang("en-US"), "en");
  assert.deepEqual(Object.keys(TRANSLATIONS.en).sort(), Object.keys(TRANSLATIONS["zh-TW"]).sort());
});

test("activateAndSavePolarKey calls /activate and persists license", async () => {
  const store = createMemoryStorage();
  let calledUrl = "";
  const mockFetch = async (url) => {
    calledUrl = url;
    return {
      ok: true,
      json: async () => ({
        id: "act_123",
        license_key: { status: "granted", display_key: "SERI-****-9999", expires_at: null },
      }),
    };
  };

  const state = await activateAndSavePolarKey("SERI-TEST-9999", "org-uuid-1", {
    fetchFn: mockFetch,
    storage: store,
  });
  assert.equal(calledUrl, "https://api.polar.sh/v1/customer-portal/license-keys/activate");
  assert.equal(state.active, true);
  assert.equal(state.activationId, "act_123");
  assert.equal(loadSavedLicense(store).key, "SERI-****-9999");

  // Revalidate should revoke if Polar returns revoked status
  const revokedFetch = async () => ({
    ok: true,
    json: async () => ({ license_key: { status: "revoked" } }),
  });
  const afterRevoke = await revalidateSavedPolarKey("org-uuid-1", {
    fetchFn: revokedFetch,
    storage: store,
  });
  assert.equal(afterRevoke.active, false);
});
