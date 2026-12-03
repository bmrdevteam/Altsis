/**
 * 외부 에이전트와 Alter가 함께 쓰는 웹앱 패키지 규격.
 */
import {
  LIMITS,
  POLICY_TEMPLATES,
  SDK_VERSION,
  sanitizeCollectionName,
  sanitizeFields,
} from "./altAppPolicy.js";
import { ALT_APP_AGENT_RULES } from "./altAppRules.js";

export { ALT_APP_AGENT_RULES };

const SECRET_KEY_RE = /secret|password|apiKey|connectionString|mongodb/i;

export function assertNoSecrets(value, path = "manifest") {
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertNoSecrets(item, `${path}[${index}]`));
    return;
  }
  if (!value || typeof value !== "object") return;
  for (const [key, child] of Object.entries(value)) {
    if (SECRET_KEY_RE.test(key)) {
      const error = new Error("패키지에 비밀 값은 넣을 수 없습니다.");
      error.code = "VALIDATION";
      throw error;
    }
    assertNoSecrets(child, `${path}.${key}`);
  }
}

export function validateManifest(manifest) {
  assertNoSecrets(manifest);
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) {
    const error = new Error("매니페스트가 올바르지 않습니다.");
    error.code = "VALIDATION";
    throw error;
  }
  if (String(manifest.sdkVersion || "") !== SDK_VERSION) {
    const error = new Error("SDK 버전이 맞지 않습니다.");
    error.code = "VALIDATION";
    throw error;
  }
  const policyTemplate = manifest.policyTemplate || "submission";
  if (!POLICY_TEMPLATES.includes(policyTemplate)) {
    const error = new Error("정책 템플릿이 올바르지 않습니다.");
    error.code = "VALIDATION";
    throw error;
  }
  const collections = Array.isArray(manifest.collections) ? manifest.collections : [];
  if (collections.length > LIMITS.collections) {
    const error = new Error("컬렉션이 너무 많습니다.");
    error.code = "VALIDATION";
    throw error;
  }
  const normalized = collections.map((collection) => ({
    name: sanitizeCollectionName(collection?.name),
    label: String(collection?.label || collection?.name || "").slice(0, 80),
    fields: sanitizeFields(collection?.fields),
  }));
  const names = new Set(normalized.map((collection) => collection.name));
  if (names.size !== normalized.length) {
    const error = new Error("컬렉션 이름이 중복되었습니다.");
    error.code = "VALIDATION";
    throw error;
  }
  const assets = Array.isArray(manifest.assets) ? manifest.assets : [];
  const safeAssets = assets.map((asset) => {
    const assetPath = String(asset?.path || "");
    if (!assetPath.startsWith("assets/") || assetPath.includes("..") || assetPath.includes("\\")) {
      const error = new Error("파일 경로가 올바르지 않습니다.");
      error.code = "VALIDATION";
      throw error;
    }
    return { path: assetPath, purpose: "asset" };
  });
  return {
    sdkVersion: SDK_VERSION,
    title: String(manifest.title || "웹앱").slice(0, 120),
    description: String(manifest.description || "").slice(0, 2000),
    policyTemplate,
    collections: normalized,
    htmlFile: "index.html",
    assets: safeAssets,
  };
}

export function validateHtml(html) {
  const text = String(html || "");
  if (!text.trim()) {
    const error = new Error("HTML이 비어 있습니다.");
    error.code = "VALIDATION";
    throw error;
  }
  if (Buffer.byteLength(text) > LIMITS.htmlBytes) {
    const error = new Error("HTML이 너무 큽니다.");
    error.code = "VALIDATION";
    throw error;
  }
  return text;
}

export function safeZipPath(name) {
  const path = String(name || "").replace(/\\/g, "/");
  if (!path || path.startsWith("/") || path.split("/").some((part) => part === ".." || part === "")) {
    const error = new Error("패키지 경로가 올바르지 않습니다.");
    error.code = "VALIDATION";
    throw error;
  }
  return path;
}
