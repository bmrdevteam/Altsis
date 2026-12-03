/**
 * 앱이 쓰는 화면 도구, 권한, 외부 자료를 적어두었는지 확인한다.
 * 게시 전에 적힌 것과 화면이 어긋나면 게시하지 않는다.
 */

const LIBS = [
  { id: "icons", label: "아이콘" },
  { id: "chart", label: "차트" },
  { id: "three", label: "입체" },
  { id: "confetti", label: "축하" },
  { id: "katex", label: "수식" },
  { id: "highlight", label: "코드" },
  { id: "leaflet", label: "지도" },
];

const PERMISSIONS = [
  { id: "camera", label: "카메라" },
  { id: "geolocation", label: "위치" },
];

const LIB_IDS = LIBS.map((item) => item.id);
const PERMISSION_IDS = PERMISSIONS.map((item) => item.id);

function htmlTag(html) {
  return String(html || "").match(/<html\b[^>]*>/i)?.[0] || "";
}

function readList(tag, name, known) {
  const match = tag.match(new RegExp(`\\s${name}="([^"]*)"`, "i"));
  const items = (match?.[1] || "")
    .split(/[\s,]+/)
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  const unique = [];
  for (const item of items) {
    if (unique.includes(item)) continue;
    if (known && !known.includes(item)) continue;
    if (!known && !/^[a-z0-9-]{2,32}$/.test(item)) continue;
    unique.push(item);
  }
  return unique;
}

export function parseAppPolicy(html) {
  const tag = htmlTag(html);
  return {
    libs: readList(tag, "data-libs", LIB_IDS),
    permissions: readList(tag, "data-permissions", PERMISSION_IDS),
    providers: readList(tag, "data-providers"),
  };
}

function onlyKnown(values, known) {
  const unique = [];
  for (const value of values || []) {
    const id = String(value || "").trim().toLowerCase();
    if (!known.includes(id) || unique.includes(id)) continue;
    unique.push(id);
  }
  return unique;
}

function onlyProviders(values) {
  const unique = [];
  for (const value of values || []) {
    const id = String(value || "").trim().toLowerCase();
    if (!/^[a-z0-9-]{2,32}$/.test(id) || unique.includes(id)) continue;
    unique.push(id);
  }
  return unique;
}

function writePolicy(html, policy) {
  const bits = [];
  if (policy.libs.length) bits.push(` data-libs="${policy.libs.join(" ")}"`);
  if (policy.permissions.length) bits.push(` data-permissions="${policy.permissions.join(" ")}"`);
  if (policy.providers.length) bits.push(` data-providers="${policy.providers.join(" ")}"`);
  if (/<html\b/i.test(html)) {
    return String(html).replace(/<html\b([^>]*)>/i, (_full, raw) => {
      const cleaned = String(raw)
        .replace(/\sdata-libs="[^"]*"/gi, "")
        .replace(/\sdata-permissions="[^"]*"/gi, "")
        .replace(/\sdata-providers="[^"]*"/gi, "");
      return `<html${cleaned}${bits.join("")}>`;
    });
  }
  return `<html lang="ko"${bits.join("")}>${html}</html>`;
}

/** 화면이 실제로 쓴 기능을 태그에 적는다. META를 기다리지 않는다. */
export function stampFromUsage(html) {
  return stampPolicyAttributes(html, usedCapabilities(html));
}

/** 모델이 META에 적은 기능을 화면 태그에 합친다. 모르는 이름은 버린다. */
export function stampPolicyAttributes(html, extra = {}) {
  const current = parseAppPolicy(html);
  return writePolicy(html, {
    libs: [...current.libs, ...onlyKnown(extra.libs, LIB_IDS).filter((id) => !current.libs.includes(id))],
    permissions: [...current.permissions, ...onlyKnown(extra.permissions, PERMISSION_IDS).filter((id) => !current.permissions.includes(id))],
    providers: [...current.providers, ...onlyProviders(extra.providers).filter((id) => !current.providers.includes(id))],
  });
}

export function usedCapabilities(html) {
  const text = String(html || "");
  const libs = [];
  const addLib = (id, pattern) => {
    if (pattern.test(text)) libs.push(id);
  };
  addLib("icons", /data-lucide\s*=|lucide\s*\.\s*createIcons/);
  addLib("chart", /\bnew\s+Chart\s*\(|\bChart\s*\.\s*register\s*\(/);
  addLib("three", /\bTHREE\s*\./);
  addLib("confetti", /\bconfetti\s*\(/);
  addLib("katex", /\bkatex\s*\./);
  addLib("highlight", /\bhljs\s*\./);
  addLib("leaflet", /\bL\s*\.\s*map\s*\(/);
  const permissions = [];
  if (/altsis\s*\.\s*camera\b|getUserMedia\s*\(/.test(text)) permissions.push("camera");
  if (/altsis\s*\.\s*geo\b|navigator\s*\.\s*geolocation\b/.test(text)) permissions.push("geolocation");
  const providers = [];
  const providerRe = /altsis\s*\.\s*api\s*\.\s*fetch\s*\(\s*["']([a-z0-9-]{2,32})["']/g;
  let match = providerRe.exec(text);
  while (match) {
    if (!providers.includes(match[1])) providers.push(match[1]);
    match = providerRe.exec(text);
  }
  return { libs, permissions, providers };
}

function labelOf(id) {
  return LIBS.find((item) => item.id === id)?.label
    || PERMISSIONS.find((item) => item.id === id)?.label
    || id;
}

export function declarationGaps(html) {
  const declared = parseAppPolicy(html);
  const used = usedCapabilities(html);
  const gaps = [];
  for (const id of used.libs) {
    if (!declared.libs.includes(id)) gaps.push(`${labelOf(id)} 사용이 적혀 있지 않습니다.`);
  }
  for (const id of used.permissions) {
    if (!declared.permissions.includes(id)) gaps.push(`${labelOf(id)} 사용이 적혀 있지 않습니다.`);
  }
  for (const id of used.providers) {
    if (!declared.providers.includes(id)) gaps.push(`${id} 자료 사용이 적혀 있지 않습니다.`);
  }
  return gaps;
}

export function assertAppDeclared(html) {
  const gaps = declarationGaps(html);
  if (!gaps.length) return;
  const error = new Error(`게시하기 전에 쓰는 기능을 적어 두어야 합니다. ${gaps.join(" ")}`);
  error.status = 400;
  error.code = "VALIDATION";
  throw error;
}
