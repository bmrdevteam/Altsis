/**
 * 화면 문맥을 등록하지 않은 화면을 Alter가 읽는 기본 길(#806 #812).
 *
 * 화면마다 등록 훅(useRegisterAlter…)을 달아야만 Alter가 화면을 읽었다. 아카데미 관리자(학교 상세)·
 * 강의실 현황처럼 훅이 없는 화면에서는 "현재 화면: 일반"으로 빈 값을 보내 "화면에 보이지 않는다"고 답했다.
 * 등록한 화면이 없으면 본문 영역에 지금 보이는 글자(표는 줄마다, 칸은 탭)와 입력 칸 값을 읽어 보낸다.
 * 메뉴·Alter 패널(data-alter-skip)과 숨긴 요소는 뺀다. 화면에 이미 보이는 것만 읽고 서버에서 새로 불러오지 않는다.
 */

import type { TAlterChatSnapshot } from "./alterChatSnapshot";

/** 서버 get_current_screen의 페이지 데이터 상한(12000자) 안에 들게 둔다. */
export const SCREEN_TEXT_CHARS = 9000;
const MAX_INPUTS = 40;

const SKIP =
  "nav, script, style, noscript, template, [aria-hidden='true'], [data-alter-skip]";

const tidy = (text: string) =>
  String(text || "")
    .replace(/ /g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

/** 보이는 글자. 브라우저는 innerText(숨긴 요소 빼고 표는 탭·줄), 없으면 textContent. */
const visibleText = (el: Element) => {
  const html = el as HTMLElement;
  const raw =
    typeof html.innerText === "string" && html.innerText
      ? html.innerText
      : el.textContent || "";
  return tidy(raw);
};

const labelOf = (el: Element) => {
  const input = el as HTMLInputElement;
  const aria = el.getAttribute("aria-label");
  if (aria) return aria.trim();
  const id = el.getAttribute("id");
  if (id) {
    const safe = typeof CSS !== "undefined" && CSS.escape ? CSS.escape(id) : id.replace(/"/g, "");
    const scope = el.getRootNode() as unknown as ParentNode;
    const label = scope?.querySelector?.(`label[for="${safe}"]`);
    if (label?.textContent?.trim()) return label.textContent.trim();
  }
  const wrap = el.closest("label");
  if (wrap?.textContent?.trim()) return wrap.textContent.trim();
  const prev = el.previousElementSibling || el.parentElement?.previousElementSibling;
  if (prev?.textContent?.trim()) return prev.textContent.trim().slice(0, 40);
  return (input.placeholder || input.name || "").trim();
};

/** 입력 칸 값(글자 칸·고르기·켜고 끄기). 화면 글자에는 입력한 값이 나오지 않아 따로 적는다. */
export const readScreenInputs = (root: Element): string[] => {
  const out: string[] = [];
  for (const el of Array.from(root.querySelectorAll("input, select, textarea"))) {
    if (out.length >= MAX_INPUTS) break;
    if (el.closest(SKIP)) continue;
    const input = el as HTMLInputElement;
    const type = String(input.type || "").toLowerCase();
    if (["hidden", "password", "file", "submit", "button"].includes(type)) continue;
    const label = labelOf(el).replace(/\s+/g, " ").slice(0, 40);
    let value = "";
    if (type === "checkbox" || type === "radio") value = input.checked ? "켜짐" : "꺼짐";
    else if (el.tagName === "SELECT") {
      const select = el as HTMLSelectElement;
      value = select.options[select.selectedIndex]?.text || select.value || "";
    } else value = String(input.value || "");
    value = value.replace(/\s+/g, " ").trim().slice(0, 80);
    if (!label && !value) continue;
    out.push(`${label || "(이름 없는 칸)"}: ${value || "(비어 있음)"}`);
  }
  return out;
};

/** 화면 제목: 본문의 첫 제목과 주소의 탭(#학기). */
export const screenHeading = (root: Element, hash = "") => {
  const head = Array.from(root.querySelectorAll("h1, h2, h3")).find(
    (el) => !el.closest(SKIP) && visibleText(el)
  );
  let tab = "";
  try {
    tab = decodeURIComponent(String(hash || "").replace(/^#/, "")).trim();
  } catch {
    tab = "";
  }
  return [head ? visibleText(head).slice(0, 40) : "", tab.slice(0, 20)]
    .filter(Boolean)
    .join(" · ");
};

/**
 * 등록한 화면 문맥이 없을 때 보낼 화면 스냅샷. 읽을 것이 없으면 null.
 * @param root 본문 영역(기본 #content)
 */
export const readScreenSnapshot = (
  root: Element | null = typeof document !== "undefined"
    ? document.getElementById("content")
    : null,
  hash: string = typeof window !== "undefined" ? window.location.hash : ""
): { label: string; snapshot: TAlterChatSnapshot } | null => {
  if (!root) return null;
  const parts: string[] = [];
  // 뺄 요소(메뉴·Alter 패널)를 품은 감싸개는 안으로 들어가 나머지 자식만 읽는다.
  const walk = (el: Element) => {
    for (const node of Array.from(el.childNodes)) {
      if (node.nodeType === 3) {
        const t = tidy(node.textContent || "");
        if (t) parts.push(t);
        continue;
      }
      if (node.nodeType !== 1) continue;
      const child = node as Element;
      if (child.matches(SKIP)) continue;
      if (child.querySelector("[data-alter-skip]")) {
        walk(child);
        continue;
      }
      const text = visibleText(child);
      if (text) parts.push(text);
    }
  };
  walk(root);
  const all = parts.join("\n\n");
  const inputs = readScreenInputs(root);
  if (!all && !inputs.length) return null;
  const text = all.slice(0, SCREEN_TEXT_CHARS);
  const label = screenHeading(root, hash);
  const fields: Record<string, string> = { "화면 글자": text };
  if (inputs.length) fields["입력 칸"] = inputs.join("\n");
  return {
    label,
    snapshot: {
      summary:
        "이 화면은 따로 정리한 데이터가 없어 지금 보이는 글자를 그대로 읽었습니다(표는 한 줄이 한 행, 칸은 탭으로 나뉨). 여기 있는 값으로 답하세요.",
      items: [{ title: label || "현재 화면", fields }],
      totalCount: 1,
      isPartial: all.length > SCREEN_TEXT_CHARS,
    },
  };
};
