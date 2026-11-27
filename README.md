# SerialScope Pro

零安裝、零後端成本的瀏覽器序列埠除錯與即時波形儀表板（支援 WebSerial API）。

**線上版**：https://agong4213-byte.github.io/serialscope-pro/（Chrome / Edge）

## 為什麼這個產品有機會變現？
- **開發／營運成本 $0**：純靜態網頁（可免費部署於 GitHub Pages 或 Cloudflare Pages），所有序列埠讀寫與繪圖都在使用者瀏覽器本地執行。
- **明確痛點與付費動機**：Arduino IDE / PuTTY 缺乏多通道統計、Hex/ASCII 對照、Regex 異常警報、CSV 匯出與 ESP32 Backtrace 位址擷取；許多公司／學校電腦無法安裝桌機軟體，WebSerial 開啟即用。
- **Freemium 商業模式**：
  - **Free**：基本終端機、最多 3 通道即時波形、4 組巨集、TXT 匯出（用於 GitHub / Reddit / 社群免費導流）。
  - **Pro（$15 買斷或月訂）**：無限通道波形、CSV 遙測匯出、Hex 檢視與位元組傳送、Regex 異常觸發、無限巨集、ESP32 當機位址擷取。

## 本機執行與測試
```powershell
node --test parser.test.mjs
python -m http.server 8787
# 開啟 Chrome / Edge 前往 http://localhost:8787 ，可按「模擬訊號」直接測試無硬體波形與警報
```

## 收款設定（Polar.sh，已上線）
- Organization ID 與 Checkout 連結已寫在 `license.js` 的 `POLAR_CONFIG`，本機預覽解鎖已關閉。
- 授權一律以內建 Organization ID 驗證，介面不提供修改。
- Polar 商品須開啟 **License Keys** Benefit；若設定裝置上限，程式走 `/activate`，否則自動退回 `/validate`。
- Checkout 的 Success URL 建議設為 `https://agong4213-byte.github.io/serialscope-pro/?checkout_id={CHECKOUT_ID}`，買家付款後回站會自動跳出金鑰輸入視窗。
