/**
 * 사용자가 적은 주소로 서버가 직접 요청할 때 쓰는 https POST.
 * - https만, 주소에 계정 정보 금지.
 * - 연결할 때 DNS로 받은 주소를 보고 사설·루프백·링크 로컬·예약 대역이면 연결하지 않는다
 *   (검사한 뒤 다른 주소로 바뀌는 일도 같은 lookup에서 막는다).
 * - 리다이렉트는 따라가지 않고, 응답 크기와 시간을 묶는다.
 */
import dns from "dns";
import https from "https";
import net from "net";

const MAX_URL = 500;

const v4Blocked = (ip) => {
  const [a, b] = ip.split(".").map(Number);
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 169 && b === 254) return true; // link-local, 클라우드 메타데이터
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 192 && b === 0) return true; // 192.0.0.0/24, 192.0.2.0/24
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a === 198 && b === 51) return true;
  if (a === 203 && b === 0) return true;
  if (a >= 224) return true; // 멀티캐스트, 예약, 브로드캐스트
  return false;
};

/** 공개 인터넷 주소인가. 모르는 모양은 막는다. */
export const isPublicAddress = (address) => {
  const ip = String(address || "").trim().toLowerCase();
  const family = net.isIP(ip);
  if (family === 4) return !v4Blocked(ip);
  if (family !== 6) return false;
  if (ip === "::" || ip === "::1") return false;
  // ::a.b.c.d(IPv4 호환), 6to4(2002::/16), Teredo(2001:0::/32)는 사설 IPv4를 감쌀 수 있어 막는다.
  if (/^::[0-9a-f]{0,4}(:[0-9a-f]{0,4})?$/.test(ip) || /^::\d+\.\d+\.\d+\.\d+$/.test(ip)) return false;
  if (ip.startsWith("2002:") || /^2001:0{0,4}:/.test(ip)) return false;
  const mapped = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return !v4Blocked(mapped[1]);
  if (/^::ffff:/.test(ip)) return false;
  const first = parseInt(ip.split(":")[0] || "0", 16);
  if ((first & 0xfe00) === 0xfc00) return false; // fc00::/7 고유 로컬
  if ((first & 0xffc0) === 0xfe80) return false; // fe80::/10 링크 로컬
  if ((first & 0xff00) === 0xff00) return false; // 멀티캐스트
  if (ip.startsWith("64:ff9b:") || ip.startsWith("2001:db8:") || ip.startsWith("100:")) return false;
  return true;
};

/** 저장 전에 보는 주소 모양. 통과하면 URL, 아니면 사용자에게 보일 이유(error)와 그 문장의 종류(code, messages/sentences/more.js). */
export const checkPublicHttpsUrl = (raw) => {
  const text = String(raw || "").trim();
  if (!text || text.length > MAX_URL) return { error: "주소가 비었거나 너무 깁니다.", code: "URL_EMPTY_OR_LONG" };
  let url;
  try {
    url = new URL(text);
  } catch {
    return { error: "주소 형식이 올바르지 않습니다.", code: "URL_MALFORMED" };
  }
  if (url.protocol !== "https:") return { error: "https 주소만 쓸 수 있습니다.", code: "URL_HTTPS_ONLY" };
  if (url.username || url.password) return { error: "주소에 계정 정보를 넣을 수 없습니다. 토큰 칸을 쓰세요.", code: "URL_NO_CREDENTIALS" };
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (net.isIP(host) && !isPublicAddress(host)) return { error: "내부망 주소에는 연결할 수 없습니다.", code: "URL_INTERNAL" };
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".internal") || host.endsWith(".local")) {
    return { error: "내부망 주소에는 연결할 수 없습니다.", code: "URL_INTERNAL" };
  }
  url.hash = "";
  return { url };
};

/** 연결 때 쓰는 lookup. 하나라도 공개 주소가 아니면 연결하지 않는다. */
export const publicLookup = (resolve = dns.lookup) => (hostname, options, callback) => {
  resolve(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err);
    const list = Array.isArray(addresses) ? addresses : [{ address: addresses, family: options?.family || 4 }];
    if (!list.length || list.some((row) => !isPublicAddress(row.address))) {
      const blocked = new Error("내부망 주소에는 연결할 수 없습니다.");
      blocked.code = "BLOCKED_ADDRESS";
      return callback(blocked);
    }
    if (options?.all) return callback(null, list);
    return callback(null, list[0].address, list[0].family);
  });
};

/**
 * https POST 한 번.
 * @returns {Promise<{ status: number, headers: object, body: string }>}
 */
export const safeHttpsPost = (rawUrl, { headers = {}, body = "", timeoutMs = 15000, maxBytes = 512 * 1024, resolve } = {}) =>
  new Promise((done, failed) => {
    const checked = checkPublicHttpsUrl(rawUrl);
    if (checked.error) {
      const err = new Error(checked.error);
      err.code = "BLOCKED_ADDRESS";
      failed(err);
      return;
    }
    const req = https.request(
      checked.url,
      {
        method: "POST",
        headers: { ...headers, "Content-Length": Buffer.byteLength(body) },
        lookup: publicLookup(resolve),
        // 다른 곳에서 연 연결을 다시 쓰지 않는다(그 연결은 이 lookup을 거치지 않았다).
        agent: false,
        timeout: timeoutMs,
      },
      (res) => {
        const chunks = [];
        let size = 0;
        res.on("data", (chunk) => {
          size += chunk.length;
          if (size > maxBytes) {
            const err = new Error("응답이 너무 큽니다.");
            err.code = "RESPONSE_TOO_LARGE";
            req.destroy(err);
            return;
          }
          chunks.push(chunk);
        });
        res.on("end", () =>
          done({ status: res.statusCode || 0, headers: res.headers, body: Buffer.concat(chunks).toString("utf8") })
        );
        res.on("error", failed);
      }
    );
    // 소켓이 가끔 한 바이트씩 보내도 전체 시간은 넘기지 않는다.
    const overall = setTimeout(() => {
      const err = new Error("응답 시간이 지났습니다.");
      err.code = "TIMEOUT";
      req.destroy(err);
    }, timeoutMs);
    req.on("close", () => clearTimeout(overall));
    req.on("timeout", () => {
      const err = new Error("응답 시간이 지났습니다.");
      err.code = "TIMEOUT";
      req.destroy(err);
    });
    req.on("error", failed);
    req.end(body);
  });
