/**
 * 앱 HTML 정적 검사. DB에 의존하지 않는다.
 * 정규식은 실수를 잡는 도구이고, 난독화 방어는 sandbox와 CSP가 맡는다.
 */
import { capabilitiesFromHtml } from "./altAppCanned.js";
import { stampFromUsage } from "./altAppCapabilities.js";
import { LIMITS } from "./altAppPolicy.js";
import { ruleById, RULES_VERSION } from "./altAppRules.js";
import { FROM_METHODS, SDK_TREE } from "./altAppSdkSpec.js";

const CALL_ROOTS = new Set(Object.keys(SDK_TREE));

function lineAt(text, index) {
  let line = 1;
  const end = Math.min(index, text.length);
  for (let i = 0; i < end; i += 1) {
    if (text.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

function blankChar(ch) {
  return ch === "\n" ? "\n" : " ";
}

/**
 * 문자열과 주석을 공백으로 바꾼다. 줄 위치는 유지한다.
 * 닫히지 않았으면 unclosed 를 돌려준다.
 */
export function stripJs(source) {
  const text = String(source || "");
  const n = text.length;
  let out = "";
  let i = 0;
  const stack = [{ type: "code" }];

  const blank = (ch) => {
    out += blankChar(ch);
  };

  while (i < n) {
    const frame = stack[stack.length - 1];
    const c = text[i];
    const next = i + 1 < n ? text[i + 1] : "";

    if (frame.type === "line") {
      if (c === "\n") {
        out += "\n";
        stack.pop();
      } else blank(c);
      i += 1;
      continue;
    }
    if (frame.type === "block") {
      if (c === "*" && next === "/") {
        blank(c);
        blank(next);
        i += 2;
        stack.pop();
      } else {
        blank(c);
        i += 1;
      }
      continue;
    }
    if (frame.type === "sq" || frame.type === "dq" || frame.type === "tpl") {
      if (c === "\\") {
        blank(c);
        if (next) {
          blank(next);
          i += 2;
        } else i += 1;
        continue;
      }
      if (frame.type === "tpl" && c === "$" && next === "{") {
        blank(c);
        blank(next);
        i += 2;
        stack.push({ type: "code", expr: true, depth: 0 });
        continue;
      }
      const quote = frame.type === "sq" ? "'" : frame.type === "dq" ? "\"" : "`";
      if (c === quote) {
        blank(c);
        i += 1;
        stack.pop();
        continue;
      }
      blank(c);
      i += 1;
      continue;
    }
    if (c === "/" && next === "/") {
      blank(c);
      blank(next);
      i += 2;
      stack.push({ type: "line" });
      continue;
    }
    if (c === "/" && next === "*") {
      blank(c);
      blank(next);
      i += 2;
      stack.push({ type: "block" });
      continue;
    }
    if (c === "'") {
      blank(c);
      i += 1;
      stack.push({ type: "sq" });
      continue;
    }
    if (c === "\"") {
      blank(c);
      i += 1;
      stack.push({ type: "dq" });
      continue;
    }
    if (c === "`") {
      blank(c);
      i += 1;
      stack.push({ type: "tpl" });
      continue;
    }
    if (frame.expr && c === "{") frame.depth += 1;
    else if (frame.expr && c === "}") {
      if (frame.depth === 0) {
        blank(c);
        i += 1;
        stack.pop();
        continue;
      }
      frame.depth -= 1;
    }
    out += c;
    i += 1;
  }
  const unclosed = stack.length !== 1 || !!stack[0].expr;
  return { code: out, unclosed, consumed: i };
}

function wasBlanked(original, stripped, index) {
  if (!stripped || index < 0 || index >= stripped.length) return false;
  return original[index] !== stripped[index];
}

function scriptSpans(html) {
  const spans = [];
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let match = re.exec(html);
  while (match) {
    const open = `<script${match[1]}>`;
    spans.push({
      attrs: match[1] || "",
      body: match[2] || "",
      bodyStart: match.index + open.length,
      fullStart: match.index,
    });
    match = re.exec(html);
  }
  return spans;
}

function inlineHandlerSpans(html) {
  const spans = [];
  const re = /\son[a-z]+\s*=\s*(["'])([\s\S]*?)\1/gi;
  let match = re.exec(html);
  while (match) {
    const value = match[2] || "";
    const valueStart = match.index + match[0].length - value.length - 1;
    spans.push({ body: value, bodyStart: valueStart, attrs: "" });
    match = re.exec(html);
  }
  return spans;
}

function allowListed(html, index) {
  const line = lineAt(html, index);
  const rows = html.split("\n");
  const current = rows[line - 1] || "";
  const previous = rows[line - 2] || "";
  return /altsis-allow\s*:/.test(current) || /altsis-allow\s*:/.test(previous);
}

function makeFinding(html, id, index, detail) {
  const rule = ruleById(id);
  const ko = detail?.messageKo || rule?.messageKo || id;
  const en = detail?.messageEn || rule?.messageEn || ko;
  return {
    rule: id,
    line: index == null ? 0 : lineAt(html, index),
    index: index == null ? 0 : index,
    message: ko,
    fix: rule?.fixKo || "",
    messageEn: en,
    fixEn: rule?.fixEn || "",
    blocking: rule?.level === "E",
  };
}

export function autoFixAppHtml(html) {
  const original = String(html || "");
  const stamped = stampFromUsage(original);
  const autofixed = [];
  if (stamped !== original) {
    const rule = ruleById("capability-undeclared");
    autofixed.push({ rule: "capability-undeclared", message: rule.messageKo });
  }
  const flags = capabilitiesFromHtml(stamped);
  const bracket = /altsis\s*\[\s*["'](?:members|ai)["']/.test(stamped);
  if (bracket && (flags.needsMembers || flags.needsAi)) {
    const rule = ruleById("capability-members-ai");
    autofixed.push({ rule: "capability-members-ai", message: rule.messageKo });
  }
  return {
    html: stamped,
    autofixed,
    needsMembers: flags.needsMembers,
    needsAi: flags.needsAi,
  };
}

function collectionMap(collections) {
  if (collections == null) return null;
  const map = new Map();
  for (const item of collections) {
    if (typeof item === "string") {
      map.set(item, null);
      continue;
    }
    if (!item?.name) continue;
    const fields = Array.isArray(item.fields)
      ? item.fields.map((field) => String(field?.key || field || "")).filter(Boolean)
      : null;
    map.set(String(item.name), fields);
  }
  return map;
}

function splitArgs(source, parenIndex) {
  let i = parenIndex;
  if (source[i] !== "(") return [];
  let depth = 0;
  let quote = "";
  let argStart = parenIndex + 1;
  const args = [];
  for (; i < source.length; i += 1) {
    const c = source[i];
    if (quote) {
      if (c === "\\") {
        i += 1;
        continue;
      }
      if (c === quote) quote = "";
      continue;
    }
    if (c === "'" || c === "\"" || c === "`") {
      quote = c;
      continue;
    }
    if (c === "(") {
      if (depth === 0) {
        depth = 1;
        argStart = i + 1;
        continue;
      }
      depth += 1;
      continue;
    }
    if (c === ")" && depth > 0) {
      depth -= 1;
      if (depth === 0) {
        args.push(source.slice(argStart, i));
        return args;
      }
      continue;
    }
    if (c === "," && depth === 1) {
      args.push(source.slice(argStart, i));
      argStart = i + 1;
    }
  }
  return args;
}

function objectKeys(literal) {
  const text = String(literal || "").trim();
  if (!text.startsWith("{")) return null;
  const keys = [];
  let depth = 0;
  let quote = "";
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quote) {
      if (c === "\\") {
        i += 1;
        continue;
      }
      if (c === quote) quote = "";
      continue;
    }
    if (c === "'" || c === "\"" || c === "`") {
      quote = c;
      continue;
    }
    if (c === "{") {
      depth += 1;
      continue;
    }
    if (c === "}") {
      depth -= 1;
      if (depth === 0) break;
      continue;
    }
    if (depth === 1 && /[A-Za-z_$]/.test(c)) {
      const match = /^[A-Za-z_$][\w$]*\s*:/.exec(text.slice(i));
      if (match) {
        keys.push(match[0].replace(/\s*:$/, ""));
        i += match[0].length - 1;
      }
    }
  }
  return keys;
}

function pushFinding(bag, finding) {
  const key = `${finding.rule}:${finding.line}:${finding.message}`;
  if (bag.seen.has(key)) return;
  const count = bag.counts[finding.rule] || 0;
  if (count >= 20) return;
  bag.seen.add(key);
  bag.counts[finding.rule] = count + 1;
  if (finding.blocking) bag.errors.push(finding);
  else bag.warnings.push(finding);
}

function scanPattern(bag, html, code, base, id, pattern, detail, skip) {
  const flags = pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`;
  const re = new RegExp(pattern.source, flags);
  let match = re.exec(code);
  while (match) {
    if (!(skip && skip(match.index))) {
      const index = base + match.index;
      const rule = ruleById(id);
      if (rule?.level === "E" || !allowListed(html, index)) {
        pushFinding(bag, makeFinding(html, id, index, detail));
      }
    }
    if (match[0] === "") re.lastIndex += 1;
    match = re.exec(code);
  }
}

function incompleteDetail(reasons) {
  return {
    messageKo: `화면 출력이 끝까지 나오지 않았습니다. ${reasons.join(" ")}`,
    messageEn: `The HTML output is incomplete. ${reasons.join(" ")}`,
  };
}

function checkScripts(html, bag, collections) {
  const spans = [...scriptSpans(html), ...inlineHandlerSpans(html)];
  const known = collectionMap(collections);
  for (const span of spans) {
    const stripped = stripJs(span.body);
    if (stripped.unclosed) {
      pushFinding(bag, makeFinding(html, "html-incomplete", span.bodyStart, incompleteDetail([
        "script의 따옴표나 주석이 닫히지 않았습니다.",
      ])));
    }
    const code = stripped.code;
    const hidden = (index) => wasBlanked(span.body, code, index);
    scanPattern(bag, html, code, span.bodyStart, "net-call", /\bfetch\s*\(|\bXMLHttpRequest\b|\bWebSocket\b|\bEventSource\b|\bsendBeacon\s*\(|\bimport\s*\(/);
    scanPattern(bag, html, code, span.bodyStart, "browser-storage", /\blocalStorage\b|\bsessionStorage\b|\bdocument\s*\.\s*cookie\b|\bindexedDB\b|\bcaches\b|\bnavigator\s*\.\s*serviceWorker\b/);
    scanPattern(bag, html, code, span.bodyStart, "nav-escape", /(?:^|[^\w$])location\s*(?:=|\.\s*href\b|\.\s*(?:assign|replace)\s*\()|window\s*\.\s*open\s*\(/);
    scanPattern(bag, html, span.body, span.bodyStart, "ext-resource", /createElement\s*\(\s*["']script["']\s*\)|\.src\s*=\s*["']\s*(?:https?:)?\/\/|@import\s+(?:url\s*\(|["'])|\bimport\s+[^;]{0,80}?\bfrom\s*["']https?:/, null, hidden);
    scanPattern(bag, html, span.body, span.bodyStart, "secret-literal", /\bsk-[A-Za-z0-9_-]{16,}\b|\bAKIA[0-9A-Z]{16}\b|mongodb(?:\+srv)?:\/\/|(?:api[_-]?key|password|passwd|secret)\s*[:=]\s*["'][^"']{6,}["']/i, null, hidden);
    scanSdk(bag, html, code, span.body, span.bodyStart, hidden);
    if (known) scanData(bag, html, span.body, span.bodyStart, known, hidden);
  }
}

function scanSdk(bag, html, code, raw, base, skip) {
  const callRe = /altsis\s*\.\s*([A-Za-z_$][\w$]*)(?:\s*\.\s*([A-Za-z_$][\w$]*))?/g;
  let match = callRe.exec(code);
  while (match) {
    const root = match[1];
    const child = match[2] || "";
    const allowed = SDK_TREE[root];
    const unknown = !CALL_ROOTS.has(root)
      || (child && !allowed.includes(child))
      || (!child && allowed.length > 0);
    if (unknown) {
      pushFinding(bag, makeFinding(html, "sdk-unknown", base + match.index, {
        messageKo: `altsis.${child ? `${root}.${child}` : root} 는 SDK에 없습니다.`,
        messageEn: `altsis.${child ? `${root}.${child}` : root} is not in the SDK.`,
      }));
    }
    match = callRe.exec(code);
  }
  const chainRe = /altsis\s*\.\s*from\s*\([\s\S]{0,160}?\)\s*\.\s*([A-Za-z_$][\w$]*)/g;
  match = chainRe.exec(code);
  while (match) {
    if (!FROM_METHODS.includes(match[1])) {
      pushFinding(bag, makeFinding(html, "sdk-unknown", base + match.index, {
        messageKo: `altsis.from(...).${match[1]} 는 SDK에 없습니다.`,
        messageEn: `altsis.from(...).${match[1]} is not in the SDK.`,
      }));
    }
    match = chainRe.exec(code);
  }
  const bracketRe = /altsis\s*\[\s*(["'])([A-Za-z_$][\w$]*)\1\s*\](?:\s*\[\s*(["'])([A-Za-z_$][\w$]*)\3\s*\])?/g;
  match = bracketRe.exec(raw);
  while (match) {
    if (!(skip && skip(match.index))) {
      const root = match[2];
      const child = match[4] || "";
      const allowed = SDK_TREE[root];
      const unknown = !allowed || (child && !allowed.includes(child)) || (!child && allowed.length > 0);
      if (unknown) {
        pushFinding(bag, makeFinding(html, "sdk-unknown", base + match.index, {
          messageKo: `altsis["${root}"]${child ? `["${child}"]` : ""} 는 SDK에 없습니다.`,
          messageEn: `altsis["${root}"]${child ? `["${child}"]` : ""} is not in the SDK.`,
        }));
      } else {
        pushFinding(bag, makeFinding(html, "sdk-bracket", base + match.index));
      }
    }
    match = bracketRe.exec(raw);
  }
}

function scanData(bag, html, source, base, known, skip) {
  const fromRe = /altsis\s*\.\s*from\s*\(\s*(["'])([A-Za-z_][\w]*)\1\s*\)\s*\.\s*(select|insert|update|delete|on)\s*\(/g;
  let match = fromRe.exec(source);
  while (match) {
    if (!(skip && skip(match.index))) {
      noteCollection(bag, html, known, match[2], base + match.index, source, match.index + match[0].length - 1, match[3]);
    }
    match = fromRe.exec(source);
  }
  const dataRe = /altsis\s*\.\s*data\s*\.\s*(select|insert|update|delete|subscribe)\s*\(/g;
  match = dataRe.exec(source);
  while (match) {
    const paren = match.index + match[0].length - 1;
    const args = splitArgs(source, paren);
    const nameMatch = /^\s*(["'])([A-Za-z_][\w]*)\1/.exec(args[0] || "");
    if (nameMatch && !(skip && skip(match.index))) {
      const method = match[1] === "subscribe" ? "on" : match[1];
      noteCollection(bag, html, known, nameMatch[2], base + match.index, source, paren, method);
    }
    match = dataRe.exec(source);
  }
}

function objectAfter(source, start) {
  let quote = "";
  for (let i = start; i < source.length; i += 1) {
    const c = source[i];
    if (quote) {
      if (c === "\\") {
        i += 1;
        continue;
      }
      if (c === quote) quote = "";
      continue;
    }
    if (c === "'" || c === "\"" || c === "`") {
      quote = c;
      continue;
    }
    if (c === "{") {
      let depth = 0;
      let inner = "";
      for (let j = i; j < source.length; j += 1) {
        const ch = source[j];
        if (inner) {
          if (ch === "\\") {
            j += 1;
            continue;
          }
          if (ch === inner) inner = "";
          continue;
        }
        if (ch === "'" || ch === "\"" || ch === "`") {
          inner = ch;
          continue;
        }
        if (ch === "{") depth += 1;
        if (ch === "}") {
          depth -= 1;
          if (depth === 0) return source.slice(i, j + 1);
        }
      }
      return source.slice(i);
    }
    if (c === ")" || c === ";") return "";
  }
  return "";
}

function noteCollection(bag, html, known, name, index, source, parenIndex, method) {
  if (!known.has(name)) {
    pushFinding(bag, makeFinding(html, "collection-undeclared", index, {
      messageKo: `기록 칸 "${name}"이 dataNeeds에 없습니다. 적지 않으면 저장되지 않습니다.`,
      messageEn: `Collection "${name}" is not in dataNeeds, so its records are not saved.`,
    }));
    return;
  }
  if (method !== "insert" && method !== "update") return;
  const fields = known.get(name);
  if (!fields) return;
  const literal = objectAfter(source, parenIndex);
  const keys = objectKeys(literal);
  if (!keys) return;
  for (const key of keys) {
    if (fields.includes(key)) continue;
    pushFinding(bag, makeFinding(html, "field-undeclared", index, {
      messageKo: `기록 칸 "${name}"에 없는 필드 "${key}"를 저장하려고 합니다. 적지 않은 필드는 저장되지 않습니다.`,
      messageEn: `Field "${key}" is not declared on collection "${name}" and will be dropped.`,
    }));
  }
}

function checkMarkup(html, bag) {
  scanPattern(bag, html, html, 0, "ext-resource", /<script\b[^>]*\ssrc\s*=/i);
  scanPattern(bag, html, html, 0, "ext-resource", /<link\b[^>]*\shref\s*=\s*["']\s*(?:https?:)?\/\//i);
  scanPattern(bag, html, html, 0, "ext-resource", /<(?:img|video|audio|source|embed|object)\b[^>]*\ssrc\s*=\s*["']\s*(?:https?:)?\/\//i);
  scanPattern(bag, html, html, 0, "ext-resource", /url\s*\(\s*["']?\s*(?:https?:)?\/\//i);
  scanPattern(bag, html, html, 0, "ext-resource", /@import\s+(?:url\s*\(|["'])/i);
  scanPattern(bag, html, html, 0, "nav-escape", /<iframe\b|<base\b|<form\b[^>]*\baction\s*=|<meta\b[^>]*http-equiv\s*=\s*["']?\s*refresh/i);
  scanPattern(bag, html, html, 0, "secret-literal", /\bsk-[A-Za-z0-9_-]{16,}\b|\bAKIA[0-9A-Z]{16}\b|mongodb(?:\+srv)?:\/\//i);
}

function structuralProblems(html, options) {
  const reasons = [];
  if (options.truncated) reasons.push("끝 표시(<<<END>>>) 또는 META가 없습니다.");
  if (!/<\/html>/i.test(html)) reasons.push("</html>로 끝나지 않습니다.");
  const openScripts = html.match(/<script\b/gi)?.length || 0;
  const closeScripts = html.match(/<\/script>/gi)?.length || 0;
  if (openScripts !== closeScripts) reasons.push("script 태그가 닫히지 않았습니다.");
  if (!String(html || "").trim()) reasons.push("HTML이 비어 있습니다.");
  return reasons;
}

function slim(item) {
  return {
    rule: item.rule,
    line: item.line || 0,
    message: String(item.message || "").slice(0, 300),
    fix: String(item.fix || "").slice(0, 300),
  };
}

/** 저장하지 않는 검사 응답. HTML과 비밀 값은 돌려주지 않는다. */
export function presentCheck(reviewed) {
  return {
    rulesVersion: reviewed?.rulesVersion || RULES_VERSION,
    errors: (reviewed?.errors || []).map(slim),
    warnings: (reviewed?.warnings || []).map(slim),
    stats: reviewed?.stats || { bytes: 0, scripts: 0 },
  };
}

export function checkPostedHtml(html, collections) {
  const text = typeof html === "string" ? html : "";
  const bytes = Buffer.byteLength(text);
  if (bytes > LIMITS.htmlBytes) {
    return presentCheck({
      rulesVersion: RULES_VERSION,
      errors: [makeFinding(text, "size-hard", 0)],
      warnings: [],
      stats: { bytes, scripts: 0 },
    });
  }
  return presentCheck(checkAppHtml(text, {
    collections: Array.isArray(collections) ? collections : null,
    autofix: false,
  }));
}

export function toStoredCheck(reviewed) {
  return {
    at: new Date(),
    rulesVersion: reviewed.rulesVersion,
    errors: (reviewed.errors || []).map(slim),
    warnings: (reviewed.warnings || []).map(slim),
  };
}

export function renderRepairHint(errors) {
  return (errors || []).slice(0, 12).map((item) => (
    `[${item.rule}] ${item.messageEn || item.message} -> ${item.fixEn || item.fix || ""}`
  )).join("\n");
}

export function renderTeacherReply(errors) {
  const lines = (errors || []).slice(0, 8).map((item) => `[${item.rule}] ${item.message}`);
  return ["이 요청대로는 화면을 저장할 수 없어 이전 화면을 그대로 두었습니다.", ...lines].join("\n");
}

export function renderBlockingMessage(errors, action = "저장") {
  const lines = (errors || []).slice(0, 8).map((item) => `[${item.rule}] ${item.message}`);
  return [`이 화면은 규칙에 맞지 않아 ${action}하지 않았습니다.`, ...lines].join("\n");
}

/**
 * @returns {{ html, errors, warnings, autofixed, stats, rulesVersion, needsMembers, needsAi }}
 */
export function checkAppHtml(html, options = {}) {
  const original = String(html || "");
  const fixed = options.autofix === false
    ? { html: original, autofixed: [], ...capabilitiesFromHtml(original) }
    : autoFixAppHtml(original);
  const text = fixed.html;
  const bag = { errors: [], warnings: [], seen: new Set(), counts: {} };
  const reasons = structuralProblems(original, options);
  if (reasons.length) {
    pushFinding(bag, makeFinding(original, "html-incomplete", 0, incompleteDetail(reasons)));
  }
  if (Buffer.byteLength(text) > LIMITS.htmlBytes) {
    pushFinding(bag, makeFinding(text, "size-hard", 0));
  }
  checkMarkup(text, bag);
  checkScripts(text, bag, options.collections);
  const errors = bag.errors.map(slimFinding);
  const warnings = bag.warnings.map(slimFinding);
  return {
    html: text,
    errors,
    warnings,
    autofixed: fixed.autofixed,
    stats: {
      bytes: Buffer.byteLength(text),
      scripts: scriptSpans(text).length,
    },
    rulesVersion: RULES_VERSION,
    needsMembers: !!fixed.needsMembers,
    needsAi: !!fixed.needsAi,
  };
}

function slimFinding(item) {
  return {
    rule: item.rule,
    line: item.line || 0,
    message: item.message,
    fix: item.fix,
    messageEn: item.messageEn,
    fixEn: item.fixEn,
    blocking: item.blocking,
  };
}

export function assertAppHtml(html, options = {}) {
  const reviewed = checkAppHtml(html, options);
  if (reviewed.errors.length) {
    const error = new Error(renderBlockingMessage(reviewed.errors, options.action || "저장"));
    error.status = 400;
    error.code = "APP_CHECK";
    error.check = toStoredCheck(reviewed);
    throw error;
  }
  return reviewed;
}
