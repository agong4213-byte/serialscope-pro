# SerialScope Pro 上線與變現執行包 (Launch Kit)

## 1. 上線步驟（✅ 已完成：GitHub Pages 與 Polar 收款皆已上線）
1. **GitHub 建庫與 Pages 部署**：
   - 建立公開 repo（例如 `serialscope-pro`），將 `serial_studio_pro/` 內檔案推送上去。
   - 開啟 **Settings → Pages → Deploy from branch (`main` / root)**，立即獲得免費 HTTPS 網址（WebSerial API 需要 HTTPS 才可運作，GitHub Pages 與 Cloudflare Pages 天生支援 HTTPS）。
2. **Polar.sh 收款設定**：
   - 建立 Product：`SerialScope Pro (Lifetime License)`，定價 `$15 USD`（另可建 `$5/mo` 訂閱方案）。
   - Add Benefit → **License Keys**（建議開啟 Activation limit = 3 台裝置）。
   - 把 Polar Dashboard 的 `Organization ID` 與 Checkout Link 填入 `license.js`，將 `allowLocalPreviewTrial` 改為 `false` 後重新 push。

---

## 2. 零廣告費導流貼文範本（英文全球市場）

### Show HN / Reddit (`r/esp32`, `r/embedded`, `r/arduino`)
**Title**: Show HN: Zero-install WebSerial Plotter + ESP32 Crash Address Extractor in the Browser

**Body**:
> I got tired of switching between Arduino Serial Monitor, PuTTY, and Python plotting scripts when debugging ESP32 / STM32 boards—especially on machines where installing desktop serial tools isn't allowed.
>
> So I built **SerialScope**: a pure client-side WebSerial terminal & live multi-channel waveform plotter that runs right in Chrome/Edge with zero backend:
> - Parses `key:val` or CSV streams at 60fps
> - Manual DTR/RTS toggles for ESP32 boards
> - 1-click live telemetry demo (try it without plugging in hardware)
> - Pro ($15 one-time) adds Hex/ASCII view & byte TX, CSV/JSONL export, regex anomaly alerts, and 1-click ESP32 `0x4xxxxxxx` backtrace -> `addr2line` extraction.
>
> Link: https://agong4213-byte.github.io/serialscope-pro/ — feedback and bug reports welcome!
