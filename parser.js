/**
 * SerialScope Pro - 序列埠資料解析與異常偵測核心 (純函數模組，可在瀏覽器與 Node 測試共用)
 */

const ANSI_REGEX = /\x1b\[[0-9;]*[a-zA-Z]/g;
const BACKTRACE_ADDR_REGEX = /0x4[0-9a-fA-F]{7}/g;

/**
 * 移除 ANSI 控制碼
 */
export function stripAnsi(text) {
  return String(text).replace(ANSI_REGEX, "");
}

/**
 * 解析單行數值遙測資料。
 * 支援格式：
 *  1) key:value / key=value（逗號或空白分隔），如 "pitch:12.4, roll:-3.1"
 *  2) 純數字 CSV，如 "12.4, -3.1, 7.8" -> 自動命名 ch1, ch2, ch3
 * 回傳 Record<string, number> 或 null
 */
export function parseTelemetryLine(rawLine) {
  const line = stripAnsi(rawLine).trim();
  if (!line) return null;

  const kvMatches = [...line.matchAll(/([A-Za-z_][A-Za-z0-9_.\-]{0,31})\s*[:=]\s*(-?\d+(?:\.\d+)?)/g)];
  if (kvMatches.length > 0) {
    const out = {};
    for (const m of kvMatches) {
      const val = Number(m[2]);
      if (Number.isFinite(val)) {
        out[m[1]] = val;
      }
    }
    return Object.keys(out).length > 0 ? out : null;
  }

  // 純數字逗號或 Tab 分隔格式
  if (/^-?\d+(?:\.\d+)?(?:\s*[,\t]\s*-?\d+(?:\.\d+)?)+$/.test(line)) {
    const parts = line.split(/\s*[,\t]\s*/).map(Number);
    if (parts.every(Number.isFinite)) {
      const out = {};
      parts.forEach((v, idx) => {
        out[`ch${idx + 1}`] = v;
      });
      return out;
    }
  }

  return null;
}

/**
 * 解析使用者輸入的 Hex 字串（例如 "AA 55 01 FF"）為 Uint8Array
 */
export function parseHexCommand(hexInput) {
  const cleaned = hexInput.replace(/[^0-9a-fA-F]/g, "");
  if (cleaned.length === 0 || cleaned.length % 2 !== 0) {
    throw new Error("Hex 格式必須為偶數個 16 進位字元（例如：AA 55 01）");
  }
  const bytes = new Uint8Array(cleaned.length / 2);
  for (let i = 0; i < cleaned.length; i += 2) {
    bytes[i / 2] = parseInt(cleaned.slice(i, i + 2), 16);
  }
  return bytes;
}

/**
 * 將位元組陣列格式化為 Hex + ASCII 對照字串
 */
export function formatHexLine(bytes) {
  const hexParts = [];
  let ascii = "";
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    hexParts.push(b.toString(16).padStart(2, "0").toUpperCase());
    ascii += b >= 32 && b <= 126 ? String.fromCharCode(b) : ".";
  }
  return {
    hex: hexParts.join(" "),
    ascii,
  };
}

/**
 * 從 ESP32 / 嵌入式當機 log 擷取 Backtrace 位址並組出 addr2line 指令
 */
export function extractCrashAddresses(logText) {
  const matches = logText.match(BACKTRACE_ADDR_REGEX) || [];
  const unique = [...new Set(matches)];
  return {
    addresses: unique,
    addr2lineCommand:
      unique.length > 0
        ? `xtensa-esp32s3-elf-addr2line -pfiaC -e firmware.elf ${unique.join(" ")}`
        : null,
  };
}
