export const APP_LIB_LABELS: Record<string, string> = {
  icons: "아이콘",
  chart: "차트",
  three: "입체",
  confetti: "축하",
  katex: "수식",
  highlight: "코드",
  leaflet: "지도",
};

export const APP_PERMISSION_LABELS: Record<string, string> = {
  camera: "카메라",
  geolocation: "위치",
};

export const APP_PROVIDER_LABELS: Record<string, string> = {
  weather: "날씨",
  air: "대기질",
  holidays: "공휴일",
};

export type AppPolicy = {
  libs: string[];
  permissions: string[];
  providers: string[];
};

function readList(tag: string, name: string, known?: string[]) {
  const match = tag.match(new RegExp(`\\s${name}="([^"]*)"`, "i"));
  const items = (match?.[1] || "")
    .split(/[\s,]+/)
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  const unique: string[] = [];
  items.forEach((item) => {
    if (unique.includes(item)) return;
    if (known && !known.includes(item)) return;
    if (!known && !/^[a-z0-9-]{2,32}$/.test(item)) return;
    unique.push(item);
  });
  return unique;
}

export function parseAppPolicy(html: string): AppPolicy {
  const tag = String(html || "").match(/<html\b[^>]*>/i)?.[0] || "";
  return {
    libs: readList(tag, "data-libs", Object.keys(APP_LIB_LABELS)),
    permissions: readList(tag, "data-permissions", Object.keys(APP_PERMISSION_LABELS)),
    providers: readList(tag, "data-providers"),
  };
}

export function policyLabels(ids: string[], labels: Record<string, string>) {
  return ids.map((id) => labels[id] || id);
}
