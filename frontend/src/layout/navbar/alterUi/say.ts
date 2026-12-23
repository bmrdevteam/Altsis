/**
 * 서버가 한국어 글 옆에 덧붙인 「종류(키)와 값」을 화면 언어로 그린다(backend/src/alter/core/say.js).
 *
 * 서버 글은 Alter·저장·한국어 화면이 읽는 값이라 그대로 두고, 다른 언어 화면만 이 칸으로 그린다.
 * 키는 사전 `alter` 영역의 키다. 값에 도구 id(`tool`)가 있으면 그 언어의 도구 이름을 `title`로 끼운다.
 * 사전에 없는 키(옛 화면·새 서버)면 빈 글자를 돌려주고, 부르는 쪽이 다음 규칙으로 넘어간다.
 */
import i18n from "i18n";
import { DEFAULT_LOCALE } from "i18n/locale";
import { alterToolLabel } from "utils/alterToolLabel";

export type TSay = { key?: unknown; params?: unknown } | null | undefined;

const HANGUL = /[\uAC00-\uD7A3]/;
/** 한국어 화면인가. 한국어 화면은 서버 글을 그대로 쓴다(사전을 거치지 않는다). */
export const koreanScreen = () => i18n.language === DEFAULT_LOCALE;
/** 다른 언어 화면에 그대로 두면 한국어가 보이는 글인가. */
export const hasHangul = (text: unknown) => HANGUL.test(String(text ?? ""));

export const sayText = (say: TSay): string => {
  const key = typeof say?.key === "string" ? `alter:${say.key}` : "";
  if (!key || !i18n.exists(key)) return "";
  const params = (say?.params && typeof say.params === "object" ? say.params : {}) as Record<string, string | number>;
  const tool = typeof params.tool === "string" ? params.tool : "";
  return i18n.t(key as "alter:say.title.batch", { ...params, ...(tool ? { title: alterToolLabel(tool) } : {}) } as Record<string, never>);
};

/**
 * 시스템이 만든 고정 글 한 칸을 화면 언어로: 한국어 화면은 글 그대로, 다른 언어 화면은 덧붙인 종류의 글,
 * 없으면 한국어가 든 글은 fallback(일반 문구 또는 빈 글자 — 숨김)으로 바꾼다. 한국어가 아닌 글은 그대로.
 * 사용자 글이 올 수 있는 칸에는 쓰지 않는다.
 */
export const systemText = (text: unknown, say: TSay, fallback = ""): string => {
  const raw = String(text ?? "");
  if (koreanScreen()) return raw;
  return sayText(say) || (hasHangul(raw) ? fallback : raw);
};
