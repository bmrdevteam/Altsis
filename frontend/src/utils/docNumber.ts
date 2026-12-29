/** 문서번호 규칙의 글자(`제{year}-{no}호`)를 화면에서 고치기 쉬운 조각으로 나누고 되돌린다. 번호를 매기는 것은 서버다. */
import { TDocNoRule } from "types/docSettings";

export const DOC_NO_TOKENS = ["year", "no", "form"] as const;
export type TDocNoToken = (typeof DOC_NO_TOKENS)[number];

/** 자리와 그 뒤의 글자. 맨 앞 글자는 lead에 둔다. */
export type TDocNoParts = { lead: string; items: { token: TDocNoToken; after: string }[] };

export const splitFormat = (format: string): TDocNoParts => {
  const [lead = "", ...rest] = format.split(/\{(year|no|form)\}/);
  const items: TDocNoParts["items"] = [];
  for (let i = 0; i < rest.length; i += 2) items.push({ token: rest[i] as TDocNoToken, after: rest[i + 1] || "" });
  return { lead, items };
};

export const joinFormat = ({ lead, items }: TDocNoParts) => lead + items.map(({ token, after }) => `{${token}}${after}`).join("");

/** 미리 보기 글자. 서버 formatDocNo와 같은 셈이다. */
export const previewDocNo = (rule: TDocNoRule, value: { year: number; seq: number; form: string }) =>
  rule.format.replace(/\{(year|no|form)\}/g, (_, token) =>
    token === "year" ? String(value.year) : token === "no" ? String(value.seq).padStart(rule.digits, "0") : value.form
  );
