/**
 * 미리 보기에 채우는 예시. 빈 템플릿은 무엇이 되는지 보이지 않으므로, 칸의 이름과 종류로 그럴듯한 답을 넣어 그린다.
 * 화면에만 쓴다: 저장하거나 적용하는 본문은 그대로다. 모르는 이름의 칸은 종류로 채우고, 그래도 모르면 비워 둔다.
 */
import { EN } from "./en";
import { KO } from "./ko";
import type { TExamples } from "./types";

/** 템플릿이 쓴 언어의 예시. 화면 언어가 아니라 템플릿의 글과 어울려야 한다 */
export const examplesOf = (locale?: string): TExamples => (locale === "en" ? EN : KO);

const optionText = (option: any) => String(typeof option === "string" ? option : (option?.label ?? option?.text ?? "")).trim();
export const optionsOf = (field: any): string[] => (Array.isArray(field?.options) ? field.options.map(optionText).filter(Boolean) : []);

const MANY = ["checkbox", "multiSelect"];
const DAYS = ["2027-03-18", "2027-03-19", "2027-03-22"];
/** 종류만으로 채우는 칸 */
const BY_TYPE: Record<string, readonly string[]> = {
  date: DAYS,
  multiDate: DAYS,
  time: ["14:30", "10:00", "15:10"],
  number: ["3", "5", "2"],
  link: ["example.com"],
};
const pick = (list: readonly string[] | undefined, at: number) => list?.[at % list.length];

/** 이름으로 찾은 예시. at은 몇 번째 사람(줄)인지 */
export const namedExample = ({ fields, patterns }: TExamples, name: string, at = 0): string | undefined => {
  // 생활기록부의 자료 이름은 「1학기/단위수[합산]」처럼 학기와 셈하는 법이 붙는다
  const bare = name.trim();
  const label = fields[bare] ? bare : bare.replace(/^\d[^/]*\//, "").replace(/\[[^\]]*\]$/, "");
  const known = pick(fields[label], at);
  if (known !== undefined) return known;
  for (const [head, tail, make] of patterns) {
    if (label.length < head.length + tail.length || !label.startsWith(head) || !label.endsWith(tail)) continue;
    const found = make(label.slice(head.length, label.length - tail.length));
    if (found !== undefined) return found;
  }
  return undefined;
};

/** 고른 선택지. 여럿 고르는 칸은 둘 */
export const chosenOf = (field: any, at = 0): string[] => {
  const options = optionsOf(field);
  if (!options.length) return [];
  const first = at % options.length;
  return MANY.includes(field?.type) && options.length > 2 ? [options[first], options[(first + 1) % options.length]] : [options[first]];
};

/** 활동의 칸 하나에 대한 답 */
export const answerOf = (examples: TExamples, field: any, at = 0): string => {
  const chosen = chosenOf(field, at);
  if (chosen.length) return chosen.join(", ");
  const named = namedExample(examples, String(field?.label || ""), at);
  if (named === undefined && field?.type === "userSelect") return pick(examples.people, at) ?? "";
  return named ?? pick(BY_TYPE[field?.type] ?? examples.byType[field?.type], at) ?? "";
};
