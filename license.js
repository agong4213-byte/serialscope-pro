/**
 * Polar.sh License Key 驗證與啟用模組 (零後端公開端點)
 * 支援 /activate（裝置綁定）與 /validate（狀態檢查），並可注入 storage / fetch 以便自動化測試。
 */

export const POLAR_CONFIG = {
  // 已設定 ForgeKit Labs (forgekit-labs-tw) Organization ID
  organizationId: "addc6537-ce86-4cd0-955d-1468295a5fdf",
  // 正式 Polar.sh Checkout URL
  checkoutUrl: "https://buy.polar.sh/polar_cl_2nLCngHy5lREhQBSwYeuXCmSVEAmfRcLvaybK0odmF6",
  // 正式上線關閉本機預覽免費解鎖
  allowLocalPreviewTrial: false,
};

const STORAGE_KEY = "serialscope_pro_license_v1";

function getStorage(customStorage) {
  if (customStorage) return customStorage;
  if (typeof localStorage !== "undefined") return localStorage;
  return null;
}

const FREE_STATE = Object.freeze({ active: false, mode: "free", key: "", activationId: null, expiresAt: null });

function freeState() {
  return { ...FREE_STATE };
}

/**
 * 讀取本機保存授權；會拒絕：已停用的預覽模式、非 Polar 授權、已過期授權
 */
export function loadSavedLicense(customStorage = null, { now = Date.now() } = {}) {
  try {
    const store = getStorage(customStorage);
    const raw = store?.getItem(STORAGE_KEY);
    if (!raw) return freeState();
    const saved = JSON.parse(raw);
    if (!saved?.active) return freeState();
    if (saved.mode === "preview" && POLAR_CONFIG.allowLocalPreviewTrial) return saved;
    if (saved.mode !== "polar" || !saved.rawKey) {
      store?.removeItem(STORAGE_KEY);
      return freeState();
    }
    if (saved.expiresAt && Date.parse(saved.expiresAt) <= now) {
      store?.removeItem(STORAGE_KEY);
      return freeState();
    }
    return saved;
  } catch {
    return freeState();
  }
}

export function clearSavedLicense(customStorage = null) {
  getStorage(customStorage)?.removeItem(STORAGE_KEY);
}

function friendlyPolarError(status, body = "") {
  if (status === 404) return "金鑰無效、已撤銷或已過期，請確認後重新輸入 / Invalid, revoked or expired license key";
  if (status === 403 && /activations/i.test(body)) {
    return "此金鑰已達裝置啟用上限，請至 Polar Customer Portal 解除舊裝置 / Activation limit reached — deactivate an old device in the Polar Customer Portal";
  }
  if (status === 429) return "嘗試次數過多，請稍後再試 / Too many attempts, please try again later";
  return `授權伺服器錯誤 (${status})，請稍後再試 / License server error (${status}), please try again later`;
}

async function postPolarJson(endpoint, body, fetchFn = fetch) {
  const resp = await fetchFn(`https://api.polar.sh/v1/customer-portal/license-keys/${endpoint}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!resp.ok) {
    const errText = await resp.text().catch(() => "");
    const err = new Error(friendlyPolarError(resp.status, errText));
    err.status = resp.status;
    err.body = errText;
    throw err;
  }
  return resp.json();
}

/**
 * 啟用並驗證 Polar License Key（優先呼叫 /activate 綁定裝置，若未開啓裝置限制則自動退回 /validate）
 */
export async function activateAndSavePolarKey(
  licenseKey,
  orgId = POLAR_CONFIG.organizationId,
  { label = "SerialScope-Web", fetchFn = fetch, storage = null } = {}
) {
  const trimmedKey = String(licenseKey || "").trim();
  if (!trimmedKey) {
    throw new Error("請輸入授權金鑰 / Please enter a license key");
  }
  if (!orgId) {
    throw new Error("尚未設定 Polar Organization ID (Missing Polar Organization ID)");
  }

  let data;
  let activationId = null;

  try {
    data = await postPolarJson(
      "activate",
      { key: trimmedKey, organization_id: orgId, label },
      fetchFn
    );
    activationId = data?.id || null;
  } catch (err) {
    // 若該商品未開啟 Activation 裝置數限制，Polar 回傳 403「does not support activations」，改用 /validate 驗證
    // （注意：裝置數已滿同樣是 403，此時不可退回 /validate，否則會繞過裝置上限）
    const noActivationSupport = err.status === 403 && /not support activations/i.test(err.body || "");
    if (noActivationSupport || err.status === 400 || err.status === 422) {
      data = await postPolarJson(
        "validate",
        { key: trimmedKey, organization_id: orgId },
        fetchFn
      );
    } else {
      throw err;
    }
  }

  const lk = data?.license_key || data;
  const status = lk?.status;
  if (status && status !== "granted") {
    throw new Error(`金鑰狀態不可用 / Invalid license status: ${status}`);
  }

  const state = {
    active: true,
    mode: "polar",
    key: lk?.display_key || `${trimmedKey.slice(0, 6)}...`,
    rawKey: trimmedKey,
    activationId,
    expiresAt: lk?.expires_at || null,
    validatedAt: new Date().toISOString(),
  };
  getStorage(storage)?.setItem(STORAGE_KEY, JSON.stringify(state));
  return state;
}

/**
 * 啟動時背景重新校驗已保存之 Polar 授權
 */
export async function revalidateSavedPolarKey(
  orgId = POLAR_CONFIG.organizationId,
  { fetchFn = fetch, storage = null } = {}
) {
  const saved = loadSavedLicense(storage);
  if (!saved?.active || saved.mode !== "polar" || !saved.rawKey || !orgId) {
    return saved;
  }

  const payload = {
    key: saved.rawKey,
    organization_id: orgId,
    ...(saved.activationId ? { activation_id: saved.activationId } : {}),
  };

  try {
    const data = await postPolarJson("validate", payload, fetchFn);
    const lk = data?.license_key || data;
    if (lk?.status && lk.status !== "granted") {
      clearSavedLicense(storage);
      return freeState();
    }
    const updated = { ...saved, expiresAt: lk?.expires_at || saved.expiresAt, validatedAt: new Date().toISOString() };
    getStorage(storage)?.setItem(STORAGE_KEY, JSON.stringify(updated));
    return updated;
  } catch (err) {
    if (err.status === 404 || err.status === 400 || err.status === 422) {
      clearSavedLicense(storage);
      return freeState();
    }
    return saved; // 離線時保留本地快取授權
  }
}

export function enableLocalPreviewPro(customStorage = null) {
  if (!POLAR_CONFIG.allowLocalPreviewTrial) {
    throw new Error("本機試用模式已停用");
  }
  const state = {
    active: true,
    mode: "preview",
    key: "LOCAL-PREVIEW",
    activationId: null,
    expiresAt: null,
    validatedAt: new Date().toISOString(),
  };
  getStorage(customStorage)?.setItem(STORAGE_KEY, JSON.stringify(state));
  return state;
}
