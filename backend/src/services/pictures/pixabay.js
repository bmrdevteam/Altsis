/**
 * Pixabay에서 그림 찾기. 조건은 https://pixabay.com/api/docs/ 에 있다.
 * - 같은 찾기는 24시간 동안 다시 묻지 않는다(그쪽 조건). 1분에 100번까지 물을 수 있다.
 * - 그림은 서버가 받아 파일에 담는다. 그쪽 주소를 글에 이어 두면 안 된다. 찾은 결과의 작은 그림만 그 주소로 보인다.
 * - 안전 검색은 늘 켜고, 그래도 오는 노출 있는 사진은 꼬리표로 뺀다(suitable.js).
 * 키(PIXABAY_API_KEY, 소유자의 「키 관리」가 먼저)가 없으면 그림 찾기 전체가 꺼진다.
 */
import { createHash } from "node:crypto";
import { sniffImageMime } from "../../utils/imageSniff.js";
import { serviceEnv } from "../serviceKeys/store.js";
import { pictureStore } from "./store.js";
import { hasPeople, isRevealing } from "./suitable.js";

const API = "https://pixabay.com/api/";
const HOSTS = new Set(["pixabay.com", "cdn.pixabay.com"]);
const KEEP_SECONDS = 24 * 60 * 60;
const TIMEOUT_MS = 10_000;
const MAX_BYTES = 8 * 1024 * 1024;
/** largeImageURL의 긴 변 */
const LONG_SIDE = 1280;
const PER_PAGE = 24;
const QUERY_MAX = 100;
const TYPES = { "image/png": "png", "image/jpeg": "jpeg" };
export const ORIENTATIONS = Object.freeze(["all", "horizontal", "vertical"]);

const key = () => String(serviceEnv().PIXABAY_API_KEY || "").trim();
export const picturesEnabled = () => !!key();

const pictureError = (code, status) => Object.assign(new Error(code), { code, status });

const allowed = (raw) => {
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && HOSTS.has(url.hostname) && !url.username ? url.href : null;
  } catch {
    return null;
  }
};

const readHit = (hit) => {
  const [preview, large, page] = [hit?.webformatURL, hit?.largeImageURL, hit?.pageURL].map(allowed);
  const [w, h] = [Number(hit?.imageWidth), Number(hit?.imageHeight)];
  if (!Number.isInteger(hit?.id) || !preview || !large || !(w > 0) || !(h > 0) || isRevealing(hit.tags)) return null;
  const scale = Math.min(1, LONG_SIDE / Math.max(w, h));
  return {
    id: String(hit.id),
    width: Math.round(w * scale),
    height: Math.round(h * scale),
    preview,
    large,
    page,
    user: String(hit.user || "").slice(0, 80),
    tags: String(hit.tags || "").slice(0, 120),
    people: hasPeople(hit.tags),
  };
};

const ask = async (params, fetchImpl) => {
  const query = new URLSearchParams({ key: key(), safesearch: "true", ...params });
  let response;
  try {
    response = await fetchImpl(`${API}?${query}`, { redirect: "error", signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    // 오류 글에 키가 든 주소가 실릴 수 있어 넘기지 않는다.
    throw pictureError("PICTURES_UNAVAILABLE", 502);
  }
  if (response.status === 429) throw pictureError("PICTURES_BUSY", 429);
  if (!response.ok) throw pictureError("PICTURES_UNAVAILABLE", 502);
  const body = await response.json().catch(() => null);
  return (Array.isArray(body?.hits) ? body.hits : []).map(readHit).filter(Boolean);
};

const hitKey = (id) => `pixabay:2:id:${id}`;

/**
 * 낱말로 찾기.
 * @returns {Promise<{ id: string, width: number, height: number, preview: string, large: string, page: string|null, user: string, tags: string }[]>}
 */
export const searchPictures = async (words, { orientation = "all" } = {}, { fetchImpl = fetch, store = pictureStore } = {}) => {
  const q = String(words || "").replace(/\s+/g, " ").trim().slice(0, QUERY_MAX);
  if (!picturesEnabled()) throw pictureError("PICTURES_OFF", 404);
  if (!q) return [];
  const turned = ORIENTATIONS.includes(orientation) ? orientation : "all";
  const cacheKey = `pixabay:2:q:${createHash("sha256").update(`${turned}\n${q.toLowerCase()}`).digest("hex")}`;
  const kept = await store.get(cacheKey);
  if (kept) return kept;
  const hits = await ask({ q, lang: /[가-힣]/.test(q) ? "ko" : "en", orientation: turned, per_page: String(PER_PAGE), order: "popular" }, fetchImpl);
  await store.set(cacheKey, hits, KEEP_SECONDS);
  await Promise.all(hits.map((hit) => store.set(hitKey(hit.id), hit, KEEP_SECONDS)));
  return hits;
};

const findHit = async (id, { fetchImpl, store }) => {
  const kept = await store.get(hitKey(id));
  if (kept) return kept;
  const [hit] = await ask({ id }, fetchImpl);
  if (!hit) throw pictureError("PICTURE_NOT_FOUND", 404);
  await store.set(hitKey(id), hit, KEEP_SECONDS);
  return hit;
};

const readBytes = async (response) => {
  const parts = [];
  let size = 0;
  for await (const part of response.body) {
    size += part.length;
    if (size > MAX_BYTES) throw pictureError("PICTURES_UNAVAILABLE", 502);
    parts.push(part);
  }
  return Buffer.concat(parts);
};

/** 그림 한 장을 받는다. 파일 내용이 PNG·JPEG일 때만 */
export const loadPicture = async (id, { fetchImpl = fetch, store = pictureStore } = {}) => {
  if (!picturesEnabled()) throw pictureError("PICTURES_OFF", 404);
  if (!/^\d{1,12}$/.test(String(id))) throw pictureError("PICTURE_NOT_FOUND", 404);
  const { large, width, height } = await findHit(String(id), { fetchImpl, store });
  const url = allowed(large);
  if (!url) throw pictureError("PICTURE_NOT_FOUND", 404);
  let bytes;
  try {
    const response = await fetchImpl(url, { redirect: "error", signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) throw pictureError("PICTURES_UNAVAILABLE", 502);
    bytes = await readBytes(response);
  } catch {
    throw pictureError("PICTURES_UNAVAILABLE", 502);
  }
  const mime = sniffImageMime(bytes);
  if (!TYPES[mime]) throw pictureError("PICTURES_UNAVAILABLE", 502);
  return { bytes, mime, width, height };
};
