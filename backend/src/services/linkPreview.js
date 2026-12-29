/**
 * 붙인 링크의 미리 보기: 그 페이지를 읽어 제목·설명·그림 주소를 뽑는다(Open Graph).
 *
 * 남의 서버가 무엇을 답하든 이 서버가 멈추거나 꺼지지 않아야 한다.
 *  - 응답 콜백은 응답을 넘기기만 하고 나머지는 async 함수에서 한다. 콜백 안에서 난 예외는 아무도 받지 못한다.
 *  - 옮겨 간 주소도 처음 주소와 같은 검사를 거친다.
 *  - 읽는 양과 전체 시간을 묶고, 뽑는 일은 페이지 길이에 비례하는 시간만 쓴다.
 */
import http from "http";
import https from "https";
import net from "net";
import { pipeline } from "stream";
import zlib from "zlib";
import { isPublicAddress, publicLookup } from "../utils/safeHttp.js";

const DEADLINE_MS = 8000;
/** 처음 주소까지 합쳐 여는 페이지 수 */
const MAX_PAGES = 3;
/** head 영역만 필요하므로 이만큼만 읽는다. */
const MAX_BYTES = 512 * 1024;
const REDIRECTS = [301, 302, 303, 307, 308];
const DECODERS = { gzip: zlib.createGunzip, deflate: zlib.createInflate };
const REQUEST_HEADERS = {
  "User-Agent": "Mozilla/5.0 (compatible; AltsisBot/1.0; +https://altsis.org)",
  Accept: "text/html",
  "Accept-Encoding": "gzip, deflate",
};

/** 이 서버가 열어도 되는 주소인가. 이름으로 적은 주소는 연결할 때 publicLookup이 다시 본다. */
const isOpenable = (url) => {
  const host = url.hostname.replace(/^\[|\]$/g, "");
  return ["http:", "https:"].includes(url.protocol) && (!net.isIP(host) || isPublicAddress(host));
};

const openPage = (url, signal) =>
  new Promise((resolve, reject) => {
    const client = url.protocol === "https:" ? https : http;
    client.get(url, { headers: REQUEST_HEADERS, lookup: publicLookup(), agent: false, signal }, resolve).on("error", reject);
  });

const readText = async (res) => {
  const decoder = DECODERS[res.headers["content-encoding"]];
  // 오류는 아래 for await가 받는다.
  const body = decoder ? pipeline(res, decoder(), () => {}) : res;
  const chunks = [];
  let size = 0;
  for await (const chunk of body) {
    chunks.push(chunk);
    size += chunk.length;
    if (size > MAX_BYTES) break;
  }
  return Buffer.concat(chunks).toString("utf8");
};

/** @param {{ canOpen?: (url: URL) => boolean }} [deps] 시험용 */
const fetchHtml = async (address, { canOpen = isOpenable } = {}) => {
  const signal = AbortSignal.timeout(DEADLINE_MS);
  let url = new URL(address);
  for (let page = 0; page < MAX_PAGES; page += 1) {
    if (!canOpen(url)) throw new Error("열 수 없는 주소입니다.");
    const res = await openPage(url, signal);
    try {
      if (res.statusCode === 200) return await readText(res);
      if (!REDIRECTS.includes(res.statusCode) || !res.headers.location) throw new Error(`HTTP ${res.statusCode}`);
      url = new URL(res.headers.location, url);
    } finally {
      res.destroy();
    }
  }
  throw new Error("Too many redirects");
};

const decodeEntities = (text) =>
  text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_all, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_all, dec) => String.fromCharCode(parseInt(dec, 10)));

/** 여는 태그마다 그 뒤의 글. 다음 같은 태그에서 끊으므로 어떤 글자도 두 번 훑지 않는다. */
const afterEach = (html, tag) => html.split(new RegExp(`<${tag}\\b`, "i")).slice(1);

const ATTRIBUTE = /(?<=^|[\s"'/])(property|name|content)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
const metaOf = (piece) => {
  // 따옴표 안의 ">"는 태그의 끝이 아니다.
  const [inside] = piece.match(/^(?:[^>"']+|"[^"]*"|'[^']*')*/);
  const meta = {};
  for (const [, name, double, single] of inside.matchAll(ATTRIBUTE)) meta[name.toLowerCase()] ??= double ?? single;
  return meta;
};

/**
 * @param {string} html
 * @param {string} baseUrl 그림 주소가 상대 주소일 때의 기준
 * @returns {{ ogTitle: string, ogDescription: string, ogImage: string }} 없는 것은 빈 글
 */
export const parseLinkPreview = (html, baseUrl) => {
  const metas = afterEach(html, "meta").map(metaOf);
  const contentOf = (key, value) => metas.find((meta) => meta[key]?.toLowerCase() === value && meta.content)?.content || "";
  const pageTitle = () => {
    for (const piece of afterEach(html, "title")) {
      const title = piece.match(/^[^>]*>([^<]*)<\/title>/i);
      if (title) return title[1];
    }
    return "";
  };
  const image = contentOf("property", "og:image");
  return {
    ogTitle: decodeEntities(contentOf("property", "og:title") || pageTitle()),
    ogDescription: decodeEntities(contentOf("property", "og:description") || contentOf("name", "description")),
    ogImage: image && URL.canParse(image, baseUrl) ? new URL(image, baseUrl).href : image,
  };
};

/**
 * @param {string} address 사용자가 붙인 주소
 * @returns {Promise<ReturnType<typeof parseLinkPreview>>}
 * @throws 열 수 없는 주소이거나 페이지를 읽지 못했을 때
 */
export const loadLinkPreview = async (address, deps) => parseLinkPreview(await fetchHtml(address, deps), address);
