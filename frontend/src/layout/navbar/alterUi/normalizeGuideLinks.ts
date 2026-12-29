import { koreanScreen, sayText, type TSay } from "./say";

export type TAlterGuideLink = {
  kind: "page" | "guide" | "web";
  title: string;
  path: string;
  /** 그 화면에서 이어 갈 원래 요청(#808). 누르면 그 화면 Alter 입력란에 채운다. */
  ask?: string;
  /** 이름의 종류와 값(서버 core/say.js openTitle). 서버 틀로 만든 이름(「○○ 열기」)을 다른 언어 화면이 그 언어로 그린다. */
  i18n?: TSay;
};

/** 칩에 보일 이름. 한국어 화면은 서버 글 그대로, 다른 언어 화면은 덧붙인 종류의 글(없으면 그대로 — 문서·화면 이름). */
export const guideLinkName = (link: Pick<TAlterGuideLink, "title" | "i18n">): string => (koreanScreen() ? link.title : sayText(link.i18n) || link.title);

const httpsSource = (path: string) =>
  /^https:\/\/\S+$/i.test(path) && path.length <= 500;

export const normalizeClientGuideLinks = (
  links?: TAlterGuideLink[] | null
): TAlterGuideLink[] => {
  if (!Array.isArray(links)) return [];
  const out: TAlterGuideLink[] = [];
  const seen = new Set<string>();
  let app = 0;
  let web = 0;
  for (const row of links) {
    const title = String(row?.title || "").trim();
    const path = String(row?.path || "").trim();
    if (row?.kind === "web") {
      if (!title || !httpsSource(path) || web >= 5) continue;
      const id = `web:${path}`;
      if (seen.has(id)) continue;
      seen.add(id);
      out.push({ kind: "web", title, path });
      web += 1;
      continue;
    }
    const kind = row?.kind === "page" || row?.kind === "guide" ? row.kind : null;
    if (!kind || !title || !path.startsWith("/") || path.startsWith("//")) {
      continue;
    }
    if (path.includes("://") || path.includes("\\") || app >= 4) continue;
    const id = `${kind}:${path}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const ask =
      kind === "page" && typeof row?.ask === "string"
        ? row.ask.trim().slice(0, 500)
        : "";
    const i18n = row?.i18n && typeof row.i18n === "object" ? { i18n: row.i18n } : {};
    out.push(ask ? { kind, title, path, ask, ...i18n } : { kind, title, path, ...i18n });
    app += 1;
  }
  return out;
};
