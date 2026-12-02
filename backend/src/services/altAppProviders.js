/**
 * 앱이 부를 수 있는 외부 자료. 키는 서버에만 두고, 사용자 정보는 넘기지 않는다.
 * 추가 자료는 ALT_APP_EXTRA_PROVIDERS JSON으로 붙인다.
 * [{ "id": "example", "label": "예시", "url": "https://example.com/data?year={year}" }]
 */

const BANNED_QUERY = ["user", "userid", "user_id", "authorization", "cookie", "email", "token"];

function fail(status, message) {
  const error = new Error(message);
  error.status = status;
  error.code = "VALIDATION";
  return error;
}

function numberIn(value, min, max) {
  const number = Number(value);
  if (!Number.isFinite(number)) return null;
  if (number < min || number > max) return null;
  return Math.round(number * 10000) / 10000;
}

function weatherUrl(params) {
  const latitude = numberIn(params.latitude, -90, 90) ?? 37.5665;
  const longitude = numberIn(params.longitude, -180, 180) ?? 126.978;
  return `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,weather_code&timezone=Asia%2FSeoul`;
}

function airUrl(params) {
  const latitude = numberIn(params.latitude, -90, 90) ?? 37.5665;
  const longitude = numberIn(params.longitude, -180, 180) ?? 126.978;
  return `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${latitude}&longitude=${longitude}&current=pm2_5,pm10`;
}

function holidayUrl(params) {
  const year = numberIn(params.year, 2000, 2100) ?? new Date().getUTCFullYear();
  return `https://date.nager.at/api/v3/PublicHolidays/${Math.trunc(year)}/KR`;
}

const BUILTIN = [
  { id: "weather", label: "날씨", build: weatherUrl },
  { id: "air", label: "대기질", build: airUrl },
  { id: "holidays", label: "공휴일", build: holidayUrl },
];

function extraProviders() {
  const raw = process.env.ALT_APP_EXTRA_PROVIDERS || "";
  if (!raw.trim()) return [];
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const items = [];
  for (const item of parsed) {
    const id = String(item?.id || "").trim().toLowerCase();
    const url = String(item?.url || "");
    if (!/^[a-z0-9-]{2,32}$/.test(id)) continue;
    if (!url.startsWith("https://") || url.includes("@")) continue;
    if (BUILTIN.some((builtin) => builtin.id === id) || items.some((extra) => extra.id === id)) continue;
    items.push({
      id,
      label: String(item.label || id).slice(0, 40),
      build(params) {
        let next = url;
        const latitude = numberIn(params.latitude, -90, 90);
        const longitude = numberIn(params.longitude, -180, 180);
        const year = numberIn(params.year, 2000, 2100);
        const fill = { latitude, longitude, year };
        next = next.replace(/\{(latitude|longitude|year)\}/g, (_full, key) => {
          if (fill[key] == null) throw fail(400, "필요한 값이 없습니다.");
          return encodeURIComponent(String(fill[key]));
        });
        if (next.includes("{") || next.includes("}")) throw fail(400, "자료 주소가 올바르지 않습니다.");
        return next;
      },
    });
  }
  return items;
}

export function listProviders() {
  return [...BUILTIN, ...extraProviders()].map((item) => ({ id: item.id, label: item.label }));
}

export function buildProviderRequest(provider, params = {}) {
  const id = String(provider || "").trim().toLowerCase();
  const spec = [...BUILTIN, ...extraProviders()].find((item) => item.id === id);
  if (!spec) throw fail(400, "허용되지 않은 자료입니다.");
  const url = new URL(spec.build(params || {}));
  if (url.protocol !== "https:") throw fail(400, "허용되지 않은 자료입니다.");
  for (const key of url.searchParams.keys()) {
    if (BANNED_QUERY.includes(key.toLowerCase())) throw fail(400, "사용자 정보는 넘길 수 없습니다.");
  }
  return { id, label: spec.label, url: url.toString() };
}

export async function fetchProvider(provider, params, fetchImpl = fetch) {
  const request = buildProviderRequest(provider, params);
  const response = await fetchImpl(request.url, {
    method: "GET",
    headers: { accept: "application/json" },
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw fail(502, "자료를 가져오지 못했습니다.");
  const text = await response.text();
  if (text.length > 120000) throw fail(502, "자료가 너무 큽니다.");
  try {
    return { provider: request.id, label: request.label, data: JSON.parse(text) };
  } catch {
    throw fail(502, "자료를 읽지 못했습니다.");
  }
}
