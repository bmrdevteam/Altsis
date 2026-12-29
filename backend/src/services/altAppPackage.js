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
import { defaultName } from "../utils/defaultNames.js";

export const ALT_APP_AGENT_RULES = `ALTSIS 웹앱은 altsis-app.json과 index.html로 구성합니다.
화면은 하나의 HTML 문서이고 window.altsis SDK만 사용합니다.
데이터베이스 접속 정보, 비밀 값, 외부 스크립트 주소는 넣지 않습니다.
이미지는 저장소 파일 id로 출력합니다.
기록 묶음 이름은 소문자로 시작하고, 필드는 string, number, boolean, date, file, relation 중 하나입니다.
정책은 submission, shared, dashboard 중 하나입니다.
실시간 변경은 altsis.from(name).on(event, handler)로 받습니다.`;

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

export function validateManifest(manifest, locale) {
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
    title: String(manifest.title || defaultName("webApp", locale)).slice(0, 120),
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
  if (/<script[^>]+src\s*=/i.test(text)) {
    const error = new Error("외부 스크립트는 사용할 수 없습니다.");
    error.code = "VALIDATION";
    throw error;
  }
  // 모든 script 본문에서 외부 URL 흔적을 본다. 최종 차단은 iframe CSP다.
  const scripts = text.match(/<script\b[\s\S]*?<\/script>/gi) || [];
  for (const block of scripts) {
    if (/https?:\/\//i.test(block) || /['"`]\s*\/\/[a-z0-9.-]+/i.test(block)) {
      const error = new Error("외부 스크립트는 사용할 수 없습니다.");
      error.code = "VALIDATION";
      throw error;
    }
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
