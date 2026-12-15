/**
 * 양식 편집 화면의 블록을 Alter가 읽을 글로 옮긴다(#1230).
 * 예전엔 표를 「N행 × M열」 크기로만, 글은 80자로 잘라 보내 칸 이름·데이터 칸·입력칸·안내 문구를 묻는 말에
 * "정보 없음"이라 답했다. 화면에 보이는 그대로(병합으로 가려진 칸은 빼고) 행마다 칸 글을 적고,
 * 글자 상한을 넘으면 어디서 잘랐는지 함께 적는다.
 */
import type { CellData, EditorBlock } from "editor/types";

/** 모델에게 읽는 법을 알리는 한 줄(요약에 붙인다). */
export const FORM_BLOCKS_LEGEND =
  "표 칸 표기: {이름}=데이터에서 채우는 칸, [입력: 이름]=비워 두고 쓰는 칸, [체크]·[선택: …]·[시간] 칸, (빈칸)=글 없는 칸. 질문(답하는 칸)을 물으면 「질문」 칸을 그대로 쓰세요. 안내 글·표는 질문이 아닙니다.";

const plain = (value: unknown) =>
  String(value ?? "")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const dataLabel = (location: string) => {
  const parts = String(location || "").split("/");
  return parts[parts.length - 1] || location;
};

const named = (kind: string, cell: CellData) => {
  const name = plain(cell.name);
  const extra = [
    cell.placeholder ? `예: ${plain(cell.placeholder)}` : "",
    cell.required ? "필수" : "",
  ].filter(Boolean);
  return `[${kind}${name ? `: ${name}` : ""}${extra.length ? ` · ${extra.join(" · ")}` : ""}]`;
};

/** 칸 하나를 화면에 보이는 뜻대로 적는다. */
export const cellReadText = (cell: CellData | null | undefined): string => {
  if (!cell) return "(빈칸)";
  switch (cell.type) {
    case "data": {
      const text = (cell.dataText || [])
        .map((el) => {
          if (typeof el === "string") return el;
          if (el && el.tag === "DATA") return `{${dataLabel(el.location)}}`;
          return " ";
        })
        .join("");
      return plain(text) || "{데이터}";
    }
    case "input":
      return named("입력", cell);
    case "checkbox":
      return named(cell.checked ? "체크됨" : "체크", cell);
    case "select": {
      const opts = (cell.options || []).map((o) => plain(o.text || o.value)).filter(Boolean);
      const name = plain(cell.name);
      return `[선택${name ? `: ${name}` : ""}${opts.length ? ` (${opts.join("/")})` : ""}]`;
    }
    case "time":
      return named("시간", cell);
    case "timeRange": {
      const shown =
        plain(cell.timeRangeDisplayText) ||
        [cell.timeRangeStart, cell.timeRangeEnd].filter(Boolean).join("~");
      return `[시간 범위${shown ? `: ${shown}` : ""}]`;
    }
    default: {
      const text = plain(cell.data?.text);
      return text || "(빈칸)";
    }
  }
};

const spanOf = (value: unknown) => {
  const n = Math.abs(parseInt(String(value ?? ""), 10));
  return Number.isFinite(n) && n > 0 ? n : 1;
};

/** 표를 행마다 「칸 | 칸」으로. 병합으로 가려진 칸은 화면처럼 뺀다(ParsedTableBlock과 같은 규칙). */
export const tableReadLines = (table: CellData[][]): string[] => {
  const covered = new Set<string>();
  return table.map((row, r) => {
    const cells: string[] = [];
    (row || []).forEach((cell, c) => {
      if (covered.has(`${r}:${c}`)) return;
      const rs = spanOf(cell?.rowSpan);
      const cs = spanOf(cell?.colSpan);
      for (let i = r; i < r + rs; i += 1) {
        for (let j = c; j < c + cs; j += 1) if (i !== r || j !== c) covered.add(`${i}:${j}`);
      }
      const text = cellReadText(cell);
      cells.push(cell?.isHeader ? `${text}(머리)` : text);
    });
    return `   ${r + 1}행: ${cells.join(" | ")}`;
  });
};

const blockLines = (block: EditorBlock, index: number): string[] => {
  const data = (block.data || {}) as Record<string, any>;
  const head = `${index + 1}.`;
  switch (block.type) {
    case "table": {
      const table: CellData[][] = Array.isArray(data.table) ? data.table : [];
      const repeat = data.dataRepeat?.by ? ` · 데이터 「${data.dataRepeat.by}」마다 행 반복` : "";
      return [`${head} 표 ${table.length}행 × ${table[0]?.length || 0}열${repeat}`, ...tableReadLines(table)];
    }
    case "paragraph": {
      const text = plain(data.text);
      return [`${head} 글: ${text || "(빈 줄)"}`];
    }
    case "input": {
      const label = plain(data.label || data.name);
      return [`${head} 입력칸${label ? `: ${label}` : ""}${data.placeholder ? ` · 예: ${plain(data.placeholder)}` : ""}${data.required ? " · 필수" : ""}`];
    }
    case "dataTable": {
      const headers = (data.dataTableHeaders || []).map(plain).filter(Boolean);
      return [`${head} 데이터 표${data.dataTableFrom ? `(${data.dataTableFrom})` : ""}${headers.length ? `: ${headers.join(" | ")}` : ""}`];
    }
    case "image":
      return [`${head} 그림${plain(data.caption || data.alt) ? `: ${plain(data.caption || data.alt)}` : ""}`];
    case "divider":
      return [`${head} 구분선`];
    case "timetable":
      return [`${head} 시간표`];
    default: {
      // 그래프 블록(v20·시험 브랜치의 chart): 제목·종류·항목·값 칸을 읽는다. 다른 블록도 data의 제목이 있으면 적는다.
      const series = Array.isArray(data.series) ? data.series.map((v: any) => plain(v?.field)).filter(Boolean) : [];
      if (String(block.type) === "chart") {
        const name = [plain(data.chartType), plain(data.title)].filter(Boolean).join(" ");
        return [`${head} 그래프${name ? ` ${name}` : ""} (항목 ${plain(data.categoryField) || "-"} / 값 ${series.join(", ") || "-"})`];
      }
      const title = plain(data.title);
      return [`${head} ${block.type}${title ? `: ${title}` : ""}`];
    }
  }
};

const ANSWER_KIND: Record<string, string> = {
  input: "입력",
  checkbox: "체크",
  select: "선택",
  time: "시간",
  timeRange: "시간 범위",
};

/**
 * 답을 적는 칸(질문)을 화면 순서대로 모은다(#1271).
 * 블록 줄만 보내면 "질문을 나열해" 요청에 안내문·표를 질문으로 세었다. 표 안 입력 칸은 칸 이름, 없으면 같은 행 왼쪽 글, 그것도 없으면 첫 행 같은 열 글을 질문 문구로 쓴다.
 */
export const formAnswerFields = (blocks: EditorBlock[]): string[] => {
  const out: string[] = [];
  blocks.forEach((block) => {
    const data = (block.data || {}) as Record<string, any>;
    if (block.type === "input") {
      out.push(`${plain(data.label || data.name) || "(이름 없는 칸)"}(입력)`);
      return;
    }
    if (String(block.type) === "timetable") {
      out.push("시간표에서 고르기(시간표)");
      return;
    }
    if (block.type !== "table" || !Array.isArray(data.table)) return;
    const table: CellData[][] = data.table;
    table.forEach((row, r) => {
      (row || []).forEach((cell, c) => {
        const kind = cell ? ANSWER_KIND[String(cell.type)] : "";
        if (!kind) return;
        let label = plain(cell.name);
        for (let j = c - 1; !label && j >= 0; j -= 1) {
          const left = row[j];
          if (left && !ANSWER_KIND[String(left.type)]) label = plain(cellReadText(left)).replace("(빈칸)", "");
        }
        const top = r > 0 ? table[0]?.[c] : undefined;
        if (!label && top && !ANSWER_KIND[String(top.type)]) label = plain(cellReadText(top)).replace("(빈칸)", "");
        out.push(`${label || "(이름 없는 칸)"}(${kind})`);
      });
    });
  });
  return out;
};

/**
 * 블록 전체를 글로. budget(글자)을 넘으면 앞에서부터 들어간 블록까지만 싣고 잘린 블록 번호를 알린다.
 */
export const formBlocksReadText = (
  blocks: EditorBlock[],
  budget: number
): { text: string; shown: number; cut: string } => {
  const out: string[] = [];
  let used = 0;
  let shown = 0;
  for (let i = 0; i < blocks.length; i += 1) {
    const lines = blockLines(blocks[i], i);
    const size = lines.reduce((sum, line) => sum + line.length + 1, 0);
    if (used + size > budget && shown > 0) break;
    out.push(...lines);
    used += size;
    shown += 1;
  }
  const cut =
    shown < blocks.length
      ? `${shown + 1}~${blocks.length}번 블록은 길어서 싣지 못했습니다. 그 내용을 '없음'이라 하지 말고 못 읽었다고 하세요.`
      : "";
  return { text: out.join("\n"), shown, cut };
};
