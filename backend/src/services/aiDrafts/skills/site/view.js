/** 화면이 보낸 열린 홈페이지를 모델이 읽을 글로. 구역은 1부터 센 번호로 가리킨다(화면의 frontend/src/components/sitePage/readSite.ts). */
import { SITE_LOOKS, findLook } from "../../kernel/index.js";
import { SITE_KINDS } from "./contract.js";

const LIMITS = Object.freeze({ sections: 40, lines: 60, line: 600, menu: 20, text: 14000 });
const list = (value) => (Array.isArray(value) ? value : []);
const line = (value, max = LIMITS.line) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/** 고칠 수 있는 홈페이지. 화면이 보내지 않았거나 구역이 없으면 null */
export const readSiteView = (raw) => {
  const sections = list(raw?.sections).slice(0, LIMITS.sections).map((section) => ({
    kind: Object.hasOwn(SITE_KINDS, section?.kind) ? section.kind : "그 밖",
    lines: list(section?.lines).slice(0, LIMITS.lines).map((one) => line(one)).filter(Boolean),
  }));
  if (!sections.length) return null;
  return { look: findLook(SITE_LOOKS, raw.look), name: line(raw.name, 120), menu: list(raw.menu).slice(0, LIMITS.menu).map((one) => line(one, 60)), foot: line(raw.foot), sections };
};

export const siteViewText = ({ look, name, menu, foot, sections }) => {
  const head = `스타일: ${look ? `${look.id} (${look.name})` : "기본 모양"}\n이름: ${name || "(없음)"}\n메뉴: ${menu.join(" · ") || "(없음)"}`;
  const body = sections.map(({ kind, lines }, at) => `### ${at + 1}번 ${kind}\n${lines.join("\n") || "(글 없음)"}`).join("\n");
  return `${head}\n${body}\n### 바닥글\n${foot || "(없음)"}`.slice(0, LIMITS.text);
};
