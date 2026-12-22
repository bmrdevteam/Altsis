/**
 * Alter AI 답변 마크다운을 CommonMark/GFM이 기대하는 형태에 가깝게 보정한다.
 *
 * 모델이 자주 쓰는 `•` 불릿과 `3. 짧은 제목` + 목록 조합은
 * 파서가 한 listItem 안의 일반 텍스트로 합쳐 버려 구조·강조가 깨진다.
 */
import {
  preserveMarkdownCode,
  restoreMarkdownCode,
} from "components/markdown/preserveMarkdownCode";
import dropUniformTables from "./uniformTables";

/** 맨 주소가 끝나는 곳: 한글·낫표·꺾쇠, 빈칸. GFM 자동 링크는 공백까지 주소로 읽어 「…/66r)를」을 주소에 넣었다(#1967). */
const URL_STOP = /[\s<>\u3008-\u3011\u300C-\u300F\uAC00-\uD7A3\u3131-\u318E]/;
const BARE_URL = /https?:\/\/[^\s<>]+/g;

/** 맨 주소 하나의 끝을 정한다: 한글·낫표 앞에서 끊고, 짝 없는 닫는 괄호와 끝 문장부호를 뺀다. */
export const trimBareUrl = (raw: string): string => {
  const stop = raw.search(URL_STOP);
  let url = stop < 0 ? raw : raw.slice(0, stop);
  for (;;) {
    const before = url;
    url = url.replace(/[.,;:!?'"*_~]+$/, "");
    if (url.endsWith(")") && (url.match(/\(/g) || []).length < (url.match(/\)/g) || []).length) url = url.slice(0, -1);
    if (url === before) return url;
  }
};

/**
 * 글 속 맨 주소를 [주소](주소)로 바꿔 링크가 주소 끝에서 멈추게 한다. [글](주소)·<주소>·`코드` 안은 그대로.
 * <주소> 꼴은 답 화면이 HTML 꼬리표로 보고 글자로 바꿔 쓰지 않는다(escapeRawHtml).
 */
export const fenceBareUrls = (text: string): string =>
  text.replace(BARE_URL, (raw: string, at: number, all: string) => {
    if (all.slice(Math.max(0, at - 2), at) === "](" || all[at - 1] === "<" || all[at - 1] === "[") return raw;
    const url = trimBareUrl(raw);
    return url.length > 8 ? `[${url}](${url})${raw.slice(url.length)}` : raw;
  });

const normalizeAlterMarkdown = (content: string): string => {
  if (!content) return content;

  let text = content.replace(/\r\n/g, "\n");

  const { withPlaceholders, preserved } = preserveMarkdownCode(text);
  text = withPlaceholders;

  // 모든 칸이 같은 한 값(정보 없음·빈칸 등)뿐인 표는 표로 그리지 않는다. 화면·복사·파일이 모두 이 글을 쓴다.
  text = dropUniformTables(text);

  // 유니코드 불릿 → 마크다운 목록
  text = text.replace(/^(\s*)[•·▪◦]\s+/gm, "$1- ");

  // `3. 짧은 제목` 바로 아래 불릿 목록이 오면 제목으로 분리
  // (그렇지 않으면 ol 항목 lazy continuation으로 •/- 줄이 흡수됨).
  // 다음 줄이 번호 항목이면 번호 목록이 이어지는 것이라 제목으로 바꾸지 않는다
  // (#710: 보충 지도 계획 1·2·3 중 2번만 제목 크기로 튀어나옴).
  text = text.replace(
    /^(\d+)\.\s+([^\n]{1,60})\n(?=\s*[-*] )/gm,
    (match, num: string, title: string) => {
      const trimmed = title.trim();
      // 문장형(끝에 다/요/음 등, 마침표로 끝남)은 제목이 아닐 가능성이 높아 그대로 둔다
      if (/(?:[다요임죠네]|[.!?。])\s*$/.test(trimmed) || trimmed.length > 48) {
        return `${num}. ${trimmed}\n\n`;
      }
      return `### ${num}. ${trimmed}\n\n`;
    }
  );

  // 번호 항목 바로 뒤의 `### 2. …`은 모델이 목록 항목 하나만 제목으로 쓴 것이다. 목록 항목으로 되돌린다(#710).
  text = text.replace(/^([ \t]*\d+\.[ \t][^\n]*\n(?:[ \t]*\n)?)#{1,6}[ \t]+(\d+\.[ \t])/gm, "$1$2");

  // 목록이 아닌 줄 바로 아래 목록이 오면 빈 줄로 분리 (항목 사이는 건드리지 않음)
  text = text.replace(
    /^(?![ \t]*(?:[-*] |\d+\. ))([^\n]+)\n(?=[ \t]*(?:[-*] |\d+\. ))/gm,
    "$1\n\n"
  );

  // 문단 안의 한 줄 바꿈을 그대로 보인다. 마크다운은 한 줄 바꿈을 띄어쓰기로 합쳐
  // 3줄 문자·주소·서명 줄이 한 줄로 붙었다(2026-12-11 5차 측정). 표·제목·인용·목록 시작·수식 줄은 건드리지 않는다.
  text = text.replace(
    /^(?![ \t]*(?:\||#{1,6}\s|>|\$\$))([^\n]*\S)[ \t]*\n(?=[ \t]*(?![-*+] |\d+[.)] |\||#{1,6}\s|>|\$\$)\S)/gm,
    "$1  \n"
  );

  text = fenceBareUrls(text);

  // `** 텍스트 **`처럼 공백이 끼면 emphasis로 안 잡히는 경우 보정.
  // 코드는 이미 placeholder라 `` `</a>` ``가 <strong> 안에서 태그로 안 열림.
  text = text.replace(/\*\*\s*([^*]+?)\s*\*\*/g, (_, inner: string) => {
    return `<strong>${inner.trim()}</strong>`;
  });

  return restoreMarkdownCode(text, preserved);
};

export default normalizeAlterMarkdown;
