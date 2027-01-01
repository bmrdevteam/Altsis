/**
 * 따라 하기(documentation/learn)와 기능(documentation/features) 문서를 화면이 쓰는 조각으로 읽는다.
 * 문서는 GitHub와 안내 화면에서도 그대로 읽히는 마크다운이고, 화면에만 필요한 것은 주석(<!-- -->)에 적는다.
 *
 *   ## 제목 <!-- 이름 시연장면 -->
 *   한 줄 소개
 *   - **누가**: 교사                 이름표가 붙은 줄(label)
 *   1. 할 일 <!-- 화면 누를곳 -->     차례대로 할 일(steps)
 *   ![설명](/guide-images/1.webp)   그림(picture)
 *   **알아 두기**                    이름표 뒤의 목록(lists)
 */
const COMMENT = /\s*<!--\s*([\s\S]*?)\s*-->/;

export type TPicture = { src: string; caption: string };
export type TSection = {
  title: string;
  /** 제목 옆 주석의 낱말들. 첫 낱말이 그 조각의 이름이다 */
  marks: string[];
  intro: string;
  label: Record<string, string>;
  steps: { text: string; marks: string[] }[];
  lists: Record<string, string[]>;
  /** 줄 하나를 차지한 주석들 */
  notes: string[];
  picture: TPicture | null;
};
export type TGuideDoc = { title: string; intro: string; sections: TSection[] };

const words = (text: string | undefined) => (text ? text.split(/\s+/).filter(Boolean) : []);
const splitMark = (line: string): [string, string[]] => [line.replace(COMMENT, "").trim(), words(COMMENT.exec(line)?.[1])];

const readSection = (heading: string, lines: string[]): TSection => {
  const [title, marks] = splitMark(heading);
  const section: TSection = { title, marks, intro: "", label: {}, steps: [], lists: {}, notes: [], picture: null };
  let list = "";
  lines.forEach((raw) => {
    const line = raw.trim();
    if (!line) return;
    const note = /^<!--\s*([\s\S]*?)\s*-->$/.exec(line);
    const step = /^\d+\.\s+(.*)$/.exec(line);
    const labeled = /^(?:-\s+)?\*\*([^*]+)\*\*:\s*(.*)$/.exec(line);
    const heads = /^\*\*([^*]+)\*\*$/.exec(line);
    const item = /^-\s+(.*)$/.exec(line);
    const image = /^!\[([^\]]*)\]\((\/[^)\s]+)\)$/.exec(line);
    if (image) section.picture = { src: image[2], caption: image[1] };
    else if (note) section.notes.push(note[1]);
    else if (step) {
      const [text, stepMarks] = splitMark(step[1]);
      section.steps.push({ text, marks: stepMarks });
    } else if (labeled) [, , section.label[labeled[1]]] = labeled;
    else if (heads) {
      [, list] = heads;
      section.lists[list] = [];
    } else if (item && list) section.lists[list].push(item[1]);
    else if (!section.intro) section.intro = line;
    else {
      // 「따라 하기: [제목](주소), …」
      const links = /^([^:[\]]+):\s*(\[.*)$/.exec(line);
      if (links) [, , section.label[links[1]]] = links;
    }
  });
  return section;
};

export const readGuideDoc = (markdown: string): TGuideDoc => {
  const [head, ...rest] = String(markdown || "").replace(/\r\n?/g, "\n").split(/^## /m);
  const lines = head.split("\n").map((line) => line.trim()).filter(Boolean);
  return {
    title: (lines.find((line) => line.startsWith("# ")) || "").slice(2).trim(),
    intro: lines.find((line) => !line.startsWith("#")) || "",
    sections: rest.map((part) => {
      const [heading, ...body] = part.split("\n");
      return readSection(heading, body);
    }),
  };
};

export type TDocLink = { title: string; path: string; id: string };
/** 「[제목](../learn/class.md#syllabus), …」 */
export const readLinks = (text: string | undefined): TDocLink[] =>
  Array.from((text || "").matchAll(/\[([^\]]+)\]\(([^)#]+)(?:#([^)]*))?\)/g), ([, title, path, id = ""]) => ({ title, path, id }));
