import { SUMMARY_MAX } from "./limits.js";
import { CUT, dropCutSentences } from "./cutSentence.js";

export const stripMarkdown = (text) =>
  String(text ?? "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`\n]*)`/g, "$1")
    .replace(/!\[[^\]]*]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_~]+/g, "")
    .replace(/^\s*[-*+]\s+/gm, "")
    .replace(/^\s*\d+\.\s+/gm, "");

export const truncateSummary = (text, max = SUMMARY_MAX) => {
  const value = stripMarkdown(text).replace(/\s+/g, " ").trim();
  if (value.length <= max) return value;
  return `${value.slice(0, max - 1)}…`;
};

/**
 * 사람이 읽는 미리보기용 자르기. 낱말 가운데서 끊지 않고, 끊었으면 "…"를 붙인다.
 * 앞쪽 절반 안에 띄어쓰기가 없으면(긴 한 낱말) 글자 수로 자른다.
 */
export const clipWords = (text, max) => {
  const value = String(text ?? "").replace(/\s+/g, " ").trim();
  if (value.length <= max) return value;
  const cut = value.slice(0, max);
  const space = cut.lastIndexOf(" ");
  const head = space >= max / 2 ? cut.slice(0, space) : cut.slice(0, max - 1);
  return `${head.replace(/[\s,.;:·]+$/u, "")}…`;
};

// 이름 안의 대괄호 한 겹(「[측정] 설문」)과 빈칸 든 주소(「action:활동 만들기」)도 링크로 읽는다. 저가 모델이 카드 단추를
// 흉내 내 쓴 [이름](action:…)이 그대로 남았다(2026-12-17 측정 rg-activity-required).
const MARKDOWN_LINK_RE = /!?\[((?:[^\[\]]|\[[^\]]*\])*)\]\(([^)\n]+)\)/g;
// 백틱은 주소에 넣지 않는다. 코드 칸 안의 주소를 지울 때 닫는 백틱까지 먹어 빈 코드(`)만 남았다(#968).
// 주소 글자는 RFC 3986의 ASCII 글자만 본다: 「**https://로**」의 「로**」까지 주소로 읽어 통째로 지웠다(#2443).
const BARE_URL_RE = /(?<!\()https?:\/\/[A-Za-z0-9\-._~:/?#@!$&+,;=%]+/gi;
/** 코드 칸 하나가 주소 하나뿐인 것(`https://…`). 주소를 지우면 칸도 함께 지운다. */
const CODE_URL_RE = /`(https?:\/\/[^\s`]+)`/gi;
const BULLET_RE = /^(\s*)(?:[-*•]|\d+[.)])\s+(.*)$/;
const POINTER_TAIL_RE =
  /\s*(?:자세한\s*내용은\s*)?(?:아래|다음|관련)\s*링크[^\n]{0,40}$/;

const decodePath = (value) => {
  let current = String(value || "");
  for (let i = 0; i < 2; i += 1) {
    try {
      const next = decodeURIComponent(current.replace(/\+/g, " "));
      if (next === current) break;
      current = next;
    } catch (_) {
      break;
    }
  }
  return current;
};

const linkPathsFrom = (links) =>
  (Array.isArray(links) ? links : [])
    .map((link) => String(link?.path || "").trim())
    .filter((path) => path.startsWith("/") && !path.startsWith("//"));

const appOrigin = () => {
  const raw = String(process.env.URL || "").trim();
  if (!raw) return "";
  try {
    return new URL(raw).origin;
  } catch (_) {
    return "";
  }
};

const comparablePath = (pathname, search) => {
  const path = `${pathname || ""}${search || ""}`;
  const hashless = path.split("#")[0];
  return decodePath(hashless);
};

const hrefMatchesLinkPath = (href, paths) => {
  const raw = String(href || "").trim();
  if (!raw || !paths.length) return false;
  const allowed = new Set(paths.map((path) => comparablePath(path, "")));
  if (raw.startsWith("/") && !raw.startsWith("//")) {
    return allowed.has(comparablePath(raw, ""));
  }
  if (!/^https?:\/\//i.test(raw)) return false;
  let url;
  try {
    url = new URL(raw);
  } catch (_) {
    return false;
  }
  const origin = appOrigin();
  if (!origin || url.origin !== origin) return false;
  return allowed.has(comparablePath(url.pathname, url.search));
};

const bulletBody = (line) => {
  const match = String(line || "").match(BULLET_RE);
  return match ? match[2] : null;
};

const residueAfterLabels = (body, labels) => {
  let rest = String(body || "").trim();
  const sorted = labels.filter(Boolean).sort((a, b) => b.length - a.length);
  for (const label of sorted) rest = rest.split(label).join(" ");
  return rest.replace(/[\s,·|/~\-–—:：.]+/g, "");
};

const stripPointerTail = (line) => {
  const text = String(line || "");
  if (bulletBody(text) != null) return null;
  const match = text.match(POINTER_TAIL_RE);
  if (!match) return null;
  if (!/확인|참고|[:：]/.test(match[0])) return null;
  return text.slice(0, match.index).replace(/[\s:：]+$/g, "").trim();
};

const cleanupStrippedLinkLines = (text, labels) => {
  const source = String(text || "").split("\n");
  const lines = source.map((line) => {
    const next = stripPointerTail(line);
    return next == null ? line : next;
  });
  const drop = new Set();
  let follow = false;
  for (let i = 0; i < lines.length; i += 1) {
    const edited = lines[i] !== source[i];
    const body = bulletBody(lines[i]);
    const content = (body == null ? lines[i] : body).trim();
    const labelOnly = !residueAfterLabels(content, labels);
    if (edited && !content) {
      drop.add(i);
      follow = true;
      continue;
    }
    if (edited) {
      follow = true;
      continue;
    }
    if (body != null && (!content || labelOnly)) {
      drop.add(i);
      continue;
    }
    if (!content) {
      if (follow) drop.add(i);
      follow = false;
      continue;
    }
    if (follow && body == null && labelOnly) {
      drop.add(i);
      continue;
    }
    follow = false;
  }
  return lines.filter((_, index) => !drop.has(index)).join("\n");
};

/**
 * Links the client can open are attached separately. Keep a markdown link or
 * bare URL only when it is an exact app path (or an absolute URL on
 * process.env.URL). Anything else keeps the label text, then empty bullets
 * and link lead-ins are removed.
 */
const FALSE_SOURCE_CLAIM_RE =
  /URL은\s*답변\s*하단[^\n。]*|출처는\s*답\s*아래에\s*있습니다\.?/g;

/**
 * 지운 자리에 남은 겹친 공백만 하나로 줄인다. 줄 앞 들여쓰기는 건드리지 않는다.
 * 들여쓰기를 줄이면 중첩 목록이 한 단계로 펴지고 코드 블록의 모양이 깨진다.
 */
const collapseInnerSpaces = (text) => String(text || "").replace(/(?<=\S)[ \t]{2,}/g, " ");

/** Drop a claim that URLs were attached. Add that note only when a web source link exists. */
export const finishSourceNote = (text, links) => {
  const cleaned = collapseInnerSpaces(String(text || "").replace(FALSE_SOURCE_CLAIM_RE, ""))
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  const hasWeb = (Array.isArray(links) ? links : []).some((link) => link?.kind === "web");
  if (!hasWeb) return cleaned;
  const note = "출처는 답 아래에 있습니다.";
  return cleaned ? `${cleaned}\n\n${note}` : note;
};

/**
 * 지울 만한 링크인가(#2443). 「https://」처럼 호스트가 없는 형식 안내와, 문서 예시용으로 남겨 둔 도메인
 * (RFC 2606 example.com·.org·.net, 경로 없이)은 누를 곳이 아니라 지우지 않는다. 지우면 「예를 들면 처럼」으로 문장이 깨졌다.
 */
const EXAMPLE_HOST_RE = /(^|\.)example\.(com|org|net)$/i;
const linkLike = (url) => {
  try {
    const { hostname, pathname, search } = new URL(url);
    // 예시 도메인은 「https://example.com」처럼 주소 꼴만 보일 때다. 경로가 붙으면 지어낸 링크로 본다.
    const formatExample = EXAMPLE_HOST_RE.test(hostname) && (pathname === "" || pathname === "/") && !search;
    return Boolean(hostname) && !formatExample;
  } catch (_) {
    return false;
  }
};

/** 주소 끝에 붙은 문장 부호. 「주소입니다.」의 마침표는 주소가 아니다. */
const trimUrlTail = (url) => String(url || "").replace(/[.,!?;:]+$/g, "");

/**
 * 사용자가 지금 보고 있는 화면 글에 그대로 있는 이 앱의 주소(#968: 공개 웹사이트 화면의 공개 주소).
 * 화면에 이미 보이는 앱 주소를 그대로 옮기는 것은 지어낸 링크가 아니다.
 * 다른 곳의 주소는 화면에 있어도 넣지 않는다. 화면 글에는 다른 사람이 쓴 글(보드 글 등)도 섞여,
 * 그 안의 바깥 링크를 Alter가 다시 내밀면 안 된다.
 */
export const screenAppUrls = (pageNote) => {
  const origin = appOrigin();
  if (!origin) return [];
  const out = new Set();
  for (const match of String(pageNote || "").matchAll(BARE_URL_RE)) {
    const url = trimUrlTail(match[0]);
    try {
      if (new URL(url).origin === origin) out.add(url);
    } catch (_) {
      // 주소 모양이 아니면 넣지 않는다.
    }
  }
  return [...out];
};

export const stripUnmatchedLinks = (text, links, sourceUrls = [], screenUrls = []) => {
  const paths = linkPathsFrom(links);
  const sources = new Set(
    (Array.isArray(sourceUrls) ? sourceUrls : [])
      .map((url) => String(url || "").trim())
      .filter((url) => /^https:\/\/[^\s]+$/i.test(url))
  );
  const origin = appOrigin();
  const onScreen = new Set(
    (Array.isArray(screenUrls) ? screenUrls : [])
      .map((url) => trimUrlTail(String(url || "").trim()))
      .filter((url) => {
        try {
          return Boolean(origin) && new URL(url).origin === origin;
        } catch (_) {
          return false;
        }
      })
  );
  const keepHref = (href) => {
    const raw = String(href || "").trim();
    // 끝 빗금만 다르게 적은 주소는 같은 주소다(#968: …/public 과 …/public/).
    const slashless = raw.replace(/\/+$/, "");
    const known = (set) => set.has(raw) || set.has(slashless) || set.has(`${slashless}/`);
    return hrefMatchesLinkPath(raw, paths) || known(sources) || known(onScreen);
  };
  const strippedLabels = [];
  let out = String(text || "").replace(MARKDOWN_LINK_RE, (full, label, href) => {
    if (keepHref(href)) return full;
    const kept = String(label || "").trim();
    strippedLabels.push(kept);
    return kept;
  });
  out = out.replace(CODE_URL_RE, (full, url) => (keepHref(trimUrlTail(url)) ? full : CUT));
  out = out.replace(BARE_URL_RE, (url) => {
    const core = trimUrlTail(url);
    const tail = url.slice(core.length);
    if (keepHref(core) || !linkLike(core)) return url;
    return CUT + tail;
  });
  out = cleanupStrippedLinkLines(dropCutSentences(out), strippedLabels);
  return collapseInnerSpaces(out)
    .replace(/[ \t]+([.,!?;:])/g, "$1")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
};

/**
 * 질문 글자로 답의 언어를 짐작해 한 줄로 알려 준다. 한글이 있으면 빈 문자열(기본 한국어).
 * 한국어 절차문·지침·도구 결과에 끌려 영어 질문에 한국어로 답하던 것을 막는다(100건 재테스트 M05).
 */
export const answerLanguageHint = (message) => {
  const text = String(message ?? "");
  if (/[가-힣]/.test(text)) return "";
  if (/[ぁ-んァ-ン]/.test(text)) return "이번 질문은 일본어입니다. 일본어로 답하세요.";
  const latin = (text.match(/[A-Za-z]/g) || []).length;
  return latin >= 8 ? "This question is in English. Answer in English." : "";
};

/**
 * 답 전체가 글로 쓴 도구 호출 한 줄뿐인가(「search_school_users(query=없는학생99)」, #1481 37R).
 * 모델이 도구를 부르지 않고 호출 모양을 글로 냈고, 도구 이름을 라벨로 바꾸는 손질 뒤 「학교 사용자(query=…)」만 답으로 나갔다.
 * 답이 아니라 형식 오류로 돌려보내 도구를 부르거나 문장으로 답하게 한다.
 */
const TOOL_CALL_TEXT_RE = /^`*\s*[a-z][a-z0-9]*(?:_[a-z0-9]+)+\s*\([^()\n]{0,300}\)\s*`*[.;]?$/;
export const isToolCallText = (text) => TOOL_CALL_TEXT_RE.test(String(text || "").trim());
