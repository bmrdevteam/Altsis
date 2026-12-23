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

/** more: 이 종류의 글이 서버 글의 일부만 옮긴다(다시 읽은 값·까닭이 더 있다). check: 저장 뒤 확인되지 않은 결과. */
export type TSay = { key?: unknown; params?: unknown; more?: unknown; check?: unknown } | null | undefined;
/** 화면에 그릴 글과, 그 글이 서버 글을 다 옮기지 못했을 때 펼쳐 볼 원문(alterUi/OriginalText.tsx). */
export type TSystemParts = { text: string; original?: string };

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
 * 시스템이 만든 고정 글 한 칸을 화면 언어로: 한국어 화면은 글 그대로, 다른 언어 화면은 덧붙인 종류의 글.
 * 옮길 글이 없는 한국어 글은 **감추지 않는다** — 그 언어의 안내 글(fallback)을 보이고 원문을 펼쳐 볼 수 있게 돌려준다.
 * 종류의 글이 서버 글의 일부만 옮길 때(say.more)도 원문을 함께 돌려준다. 한국어가 아닌 글은 그대로.
 * 사용자 글이 올 수 있는 칸에는 쓰지 않는다.
 */
export const systemParts = (text: unknown, say: TSay, fallback: string): TSystemParts => {
  const raw = String(text ?? "");
  if (koreanScreen() || !raw) return { text: raw };
  const said = sayText(say);
  if (said) return say?.more === true ? { text: said, original: raw } : { text: said };
  return hasHangul(raw) ? { text: fallback, original: raw } : { text: raw };
};
