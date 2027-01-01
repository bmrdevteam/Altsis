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

const cellText = (cell: Element) => visibleText(cell).replace(/\s+/g, " ").slice(0, 80);
const spanOf = (cell: Element, name: "rowspan" | "colspan") => {
  const n = parseInt(cell.getAttribute(name) || "1", 10);
  return Number.isFinite(n) && n > 1 ? Math.min(n, 50) : 1;
};

/**
 * 표를 칸 자리(행·열)대로 읽는다. 병합 칸(rowspan·colspan)은 덮는 자리마다 같은 값을 둔다.
 * 2026-12-13 #812: 강의실 시간표의 「구분」 칸이 두 줄을 묶은 행은 칸이 하나 적어, 글자 차례로 읽으면 뒤 요일이 한 칸씩 당겨졌다
 * (월 3교시 → 화). 첫 행을 머리글로 보고 「머리글: 값」으로 적어 값이 제 열에 붙게 한다.
 */
export const tableText = (table: Element): string => {
  // 편집 표의 새 항목 입력 행(「추가」 행, 글자 없는 행)은 데이터가 아니다: 링크 0개 표를 「링크 1개」로 읽었다(#2442).
  const own = Array.from(table.querySelectorAll("tr")).filter((tr) => tr.closest("table") === table);
  const rows = own.filter((tr) => !tr.hasAttribute("data-alter-add-row"));
  const cellsOf = (tr: Element) => Array.from(tr.children).filter((el) => /^(TD|TH)$/.test(el.tagName));
  const grid: string[][] = [];
  rows.forEach((tr, r) => {
    grid[r] = grid[r] || [];
    let c = 0;
    for (const cell of cellsOf(tr)) {
      while (grid[r][c] !== undefined) c += 1;
      const text = cellText(cell);
      const rs = spanOf(cell, "rowspan");
      const cs = spanOf(cell, "colspan");
      for (let dr = 0; dr < rs && r + dr < rows.length; dr += 1) {
        grid[r + dr] = grid[r + dr] || [];
        for (let dc = 0; dc < cs; dc += 1) grid[r + dr][c + dc] = text;
      }
      c += cs;
    }
  });
  const width = Math.max(0, ...grid.map((row) => row.length));
  const filled = grid.map((row) => Array.from({ length: width }, (_v, i) => row[i] ?? ""));
  const thAt = rows.findIndex((tr) => cellsOf(tr).length > 1 && cellsOf(tr).every((el) => el.tagName === "TH"));
  if ((filled.length < 2 && thAt < 0) || width < 2) return filled.map((row) => row.filter(Boolean).join("\t")).filter(Boolean).join("\n");
  // 머리글은 칸이 모두 th인 첫 행이다. 그 위의 검색·보기 설정 줄과 한 칸짜리 줄(「데이터 없음」)은 글자로만 적는다(#1025:
  // 0행 수강 현황에서 검색 줄을 머리글로 읽어 12열 중 취소·No를 놓쳤다).
  const headAt = Math.max(0, thAt);
  const single = (r: number) => cellsOf(rows[r]).length === 1;
  const notes = filled.map((row, r) => (r < headAt || (r > headAt && single(r)) ? row[0] : "")).filter(Boolean);
  const head = filled[headAt];
  const rowsBelow = filled.filter((_row, r) => r > headAt && !single(r));
  const body = rowsBelow.filter((row) => row.some(Boolean));
  if (own.length + rowsBelow.length > rows.length + body.length) notes.push(`(새 항목 입력 행 ${own.length + rowsBelow.length - rows.length - body.length}개는 행으로 세지 않음)`);
  if (body.length > COMPACT_ROWS) return [...notes, compactTable(head, body)].join("\n");
  return [
    ...notes,
    `(표 머리글: ${head.map((h, i) => h || `${i + 1}열`).join(" | ")})`,
    ...(body.length ? [] : ["(행 0개)"]),
    ...body
      .map((row) =>
        row
          .map((value, i) => (value ? `${head[i] || `${i + 1}열`}: ${value}` : ""))
          .filter(Boolean)
          .join(" · ")
      )
      .filter(Boolean),
  ].join("\n");
};

/** 행이 이보다 많은 표는 머리글을 한 번만 적고 값만 차례로 적는다. */
const COMPACT_ROWS = 12;

/**
 * 큰 표(사용자 50명 등)는 값마다 머리글을 붙이면 화면 글자 한도에 앞 행만 들어갔다(#967: 50행 중 일부만 읽고
 * 이름이 같은 계정 2개를 1개로 셌다). 머리글은 한 번, 행은 값을 「 | 」로 잇고, 모든 행이 빈 열은 뺀다.
 */
const compactTable = (head: string[], body: string[][]) => {
  const keep = head.map((_h, i) => i).filter((i) => body.some((row) => row[i]));
  return [
    `(표 머리글: ${keep.map((i) => head[i] || `${i + 1}열`).join(" | ")})`,
    `(행 ${body.length}개. 한 줄이 한 행이고 값은 머리글 차례, 빈 값은 -)`,
    ...body.map((row) => keep.map((i) => row[i] || "-").join(" | ")),
  ].join("\n");
};

/**
 * 그림으로 그린 차트(role="img"). 막대 위 값과 아래 날짜를 글자 차례로 읽으면 값이 앞 날짜에 붙었다(#903).
 * 막대마다 단 설명(title, aria-label)이 「날짜: 값」을 함께 담으니 그것을 줄마다 읽는다. 없으면 보이는 글자.
 */
export const chartText = (chart: Element): string => {
  const name = chart.getAttribute("aria-label") || "";
  const marks = Array.from(chart.querySelectorAll("[title], [aria-label]"))
    .map((el) => (el.getAttribute("title") || el.getAttribute("aria-label") || "").trim())
    .filter(Boolean);
  if (!marks.length) return [name, visibleText(chart)].filter(Boolean).join("\n");
  return [name ? `${name}(막대마다 날짜: 값)` : "", ...marks].filter(Boolean).join("\n");
};

const STRUCTURED = "table, [role='img']";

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

const GROUP =
  "[role='group'], [role='radiogroup'], [role='tablist'], [role='toolbar']";
const CHOSEN =
  "[aria-pressed='true'], [aria-selected='true'], [role='radio'][aria-checked='true'], [role='tab'][aria-checked='true']";

/**
 * 지금 눌린 필터·탭(aria-pressed·aria-selected). 화면 글자에는 「7일 14일 30일」처럼 고를 수 있는 값만 보여,
 * 어느 것이 눌렸는지 모른 채 첫 값이나 카드 제목(「아카데미 전체 · 최근 7일」)을 선택 상태로 읽었다(#963).
 * 「묶음 이름: 눌린 값」으로 적는다. 묶음 이름은 그 묶음의 aria-label, 없으면 바로 앞 글자.
 */
export const readScreenSelections = (root: Element): string[] => {
  const out: string[] = [];
  for (const el of Array.from(root.querySelectorAll(CHOSEN))) {
    if (el.closest(SKIP)) continue;
    const value = (el.getAttribute("aria-label") || visibleText(el)).replace(/\s+/g, " ").trim().slice(0, 40);
    if (!value) continue;
    const group = el.closest(GROUP);
    const prev = (group || el).previousElementSibling;
    const name = (
      group?.getAttribute("aria-label") ||
      (prev ? visibleText(prev) : "") ||
      ""
    )
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 80);
    const line = `${name || "선택"}: ${value}`;
    if (!out.includes(line)) out.push(line);
    if (out.length >= MAX_INPUTS) break;
  }
  return out;
};

/**
 * 화면 제목: 본문의 가장 높은 제목과 주소의 탭(#학기).
 * h3 같은 카드 제목은 「API 트래픽 아카데미 전체 · 최근 7일」처럼 그 카드의 범위·기간을 품어
 * 화면 이름으로 쓰면 낡은 선택 상태처럼 읽혔다(#963). h1·h2를 쓰고, h3는 탭 이름도 없을 때만 쓴다.
 */
export const screenHeading = (root: Element, hash = "") => {
  const shown = (selector: string) =>
    Array.from(root.querySelectorAll(selector)).find((el) => !el.closest(SKIP) && visibleText(el));
  let tab = "";
  try {
    tab = decodeURIComponent(String(hash || "").replace(/^#/, "")).trim();
  } catch {
    tab = "";
  }
  // 탭 이름이 있으면 카드 제목(h3)은 화면 이름으로 쓰지 않는다.
  const head = shown("h1") || shown("h2") || (tab ? null : shown("h3"));
  const title = head ? visibleText(head).slice(0, 40) : "";
  // 탭 이름이 곧 제목인 화면(학교 관리)은 한 번만 적는다
  return [title, title === tab ? "" : tab.slice(0, 20)].filter(Boolean).join(" · ");
};

/**
 * 등록한 화면 문맥이 없을 때 보낼 화면 스냅샷. 읽을 것이 없으면 null.
 * @param root 본문 영역(기본 #content)
 */
const cutNote = (length: number) =>
  `화면 글자 ${length.toLocaleString("ko-KR")}자 중 앞 ${SCREEN_TEXT_CHARS.toLocaleString("ko-KR")}자만 실었습니다. 표의 뒤쪽 행은 들어오지 않았을 수 있으니, 개수는 들어온 행만 세어 「읽은 행 기준」이라고 밝히고 들어오지 않은 행은 없다고 단정하지 마세요.`; // i18n-allow: ko-KR — Alter에 가는 글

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
      if (child.matches(SKIP)) {
        // 값이 있으면 뺀 까닭이다(utils/archiveKeptFromAi.ts). JSX의 값 없는 속성은 "true"가 된다.
        const why = child.getAttribute("data-alter-skip");
        if (why && why !== "true") parts.push(why);
        continue;
      }
      if (child.matches(STRUCTURED)) {
        const text = child.matches("table") ? tableText(child) : chartText(child);
        if (text) parts.push(text);
        continue;
      }
      // 뺄 요소나 표·차트를 품은 감싸개는 안으로 들어가 자리대로 읽는다.
      if (child.querySelector(`[data-alter-skip], ${STRUCTURED}`)) {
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
  const selections = readScreenSelections(root);
  if (!all && !inputs.length) return null;
  const text = all.slice(0, SCREEN_TEXT_CHARS);
  const label = screenHeading(root, hash);
  const fields: Record<string, string> = {};
  // 글자가 잘렸으면 맨 앞에 알린다. 들어오지 않은 행의 개수를 단정하지 않게(#967).
  if (all.length > SCREEN_TEXT_CHARS) fields["읽은 범위"] = cutNote(all.length);
  // 눌린 필터를 먼저 둔다. 화면 글자와 카드 제목보다 이것이 지금의 기간·범위다(#963).
  if (selections.length) fields["선택 상태"] = selections.join("\n");
  fields["화면 글자"] = text;
  if (inputs.length) fields["입력 칸"] = inputs.join("\n");
  return {
    label,
    snapshot: {
      summary:
        "이 화면은 따로 정리한 데이터가 없어 지금 보이는 글자를 그대로 읽었습니다. 표는 한 줄이 한 행이고 값마다 그 열의 머리글이 붙어 있습니다(「머리글: 값」, 큰 표는 머리글 한 번 뒤 값만 「 | 」로). 차트는 막대마다 「날짜: 값」입니다. 여기 있는 값으로 답하세요." +
        (selections.length
          ? " 「선택 상태」는 지금 눌린 필터·탭입니다. 기간·범위를 물으면 이 값으로 답하고, 카드 제목에 적힌 범위(예: 아카데미 전체)는 그 카드 숫자의 범위입니다."
          : ""),
      items: [{ title: label || "현재 화면", fields }],
      totalCount: 1,
      isPartial: all.length > SCREEN_TEXT_CHARS,
    },
  };
};

type TNavItem = { name?: string; path?: string; subLink?: TNavItem[] };

/**
 * 메뉴(사이드바)에서 지금 주소에 맞는 화면 이름. 화면 문맥을 등록하지 않은 화면의 배지가 「일반」으로 남았다(#806 #812).
 * 주소 앞의 /학원/학교 두 마디는 떼고, 가장 길게 맞는 메뉴 주소를 고른다. 「/」(일정)는 똑같을 때만.
 */
export const navScreenName = (pathname: string, items: TNavItem[] = []): string => {
  const flat: TNavItem[] = [];
  const add = (list: TNavItem[] = []) =>
    list.forEach((item) => {
      if (!item) return;
      flat.push(item);
      add(item.subLink);
    });
  add(items);
  const clean = (path: string) => `/${String(path || "").split(/[?#]/)[0].split("/").filter(Boolean).join("/")}`;
  const full = clean(pathname);
  const inner = `/${full.split("/").filter(Boolean).slice(2).join("/")}`;
  let best = "";
  let bestLength = -1;
  for (const item of flat) {
    if (!item.path || !item.name) continue;
    const path = clean(item.path);
    for (const here of [full, inner]) {
      const hit = path === "/" ? here === "/" : here === path || here.startsWith(`${path}/`);
      if (hit && path.length > bestLength) {
        best = item.name;
        bestLength = path.length;
      }
    }
  }
  return best;
};

/** 열린 팝업(components/popup) 중 맨 위 것. 없으면 null. */
export const openPopupRoot = (
  scope: ParentNode | null = typeof document !== "undefined" ? document : null
): Element | null => {
  if (!scope) return null;
  const open = Array.from(scope.querySelectorAll("[data-editor-popup]")).filter((el) => !el.closest(SKIP));
  return open[open.length - 1] || null;
};

/**
 * 열린 팝업의 글자(#965). 학기·사용자 「자세히」 팝업이 열려 있으면 사용자는 그 팝업을 보고 묻는다.
 * 화면 전체를 읽으면 팝업 뒤 목록과 섞이고, 등록한 화면 데이터만 보내면 팝업 값이 빠졌다.
 */
export const readOpenPopupSnapshot = (
  root: Element | null = openPopupRoot()
): { label: string; snapshot: TAlterChatSnapshot } | null => {
  if (!root) return null;
  const titleEl = root.querySelector("[data-popup-title]");
  const title = (titleEl ? visibleText(titleEl) : "").replace(/\s+/g, " ").trim().slice(0, 60);
  const read = readScreenSnapshot(root, "");
  if (!read) return null;
  const name = title || read.label || "팝업";
  const fields = read.snapshot.items?.[0]?.fields || {};
  return {
    label: name,
    snapshot: {
      ...read.snapshot,
      // 팝업 제목(「관리자피클(adminPickle)」)의 값을 "정보 없음"이라 하고, 다른 탭 값을 없다고 단정했다(#1025).
      summary: `지금 「${name}」 팝업이 열려 있어 그 안의 글자를 읽었습니다. 「팝업 제목」도 화면 값이니(괄호 안은 보통 아이디) 답에 쓰세요. 지금 탭에 없는 값은 없다고 하지 말고 다른 탭을 열면 보인다고 안내하세요. ${read.snapshot.summary}`,
      items: [{ title: `열린 팝업: ${name}`, fields: title ? { "팝업 제목": title, ...fields } : fields }],
    },
  };
};

/**
 * 등록한 화면 데이터가 0건이면 보이는 글자를 뒤에 붙인다(#1025). 수강 현황 0건 목록이 표 머리글을 보내지 않아
 * "컬럼 정보 없음"으로 답했다. 등록한 데이터가 없으면 화면 글자만.
 */
export const withScreenText = (
  snapshot: TAlterChatSnapshot | null,
  screen: { snapshot: TAlterChatSnapshot } | null
): TAlterChatSnapshot | null => {
  if (!screen) return snapshot;
  if (!snapshot) return screen.snapshot;
  if ((snapshot.items?.length ?? 0) > 0) return snapshot;
  return {
    ...snapshot,
    summary: `${snapshot.summary} 정리한 데이터에 항목이 없어 지금 보이는 화면 글자(표 머리글·탭 포함)를 함께 실었습니다. 머리글·탭 이름은 그 글자로 답하세요.`,
    items: [{ title: "지금 보이는 화면 글자", fields: screen.snapshot.items?.[0]?.fields || {} }],
    totalCount: snapshot.totalCount ?? 0,
    isPartial: Boolean(snapshot.isPartial || screen.snapshot.isPartial),
  };
};

/** 화면 데이터 앞에 열린 팝업 항목을 붙인다. 화면 데이터가 없으면 팝업만. */
export const withOpenPopup = (
  snapshot: TAlterChatSnapshot | null,
  popup: TAlterChatSnapshot | null
): TAlterChatSnapshot | null => {
  if (!popup) return snapshot;
  if (!snapshot) return popup;
  const items = [...(popup.items || []), ...(snapshot.items || [])];
  return {
    ...snapshot,
    summary: `열린 팝업이 첫 항목이고, 나머지는 팝업 뒤 화면입니다. ${snapshot.summary}`,
    items,
    totalCount: (snapshot.totalCount ?? snapshot.items?.length ?? 0) + 1,
    isPartial: Boolean(snapshot.isPartial || popup.isPartial),
  };
};
