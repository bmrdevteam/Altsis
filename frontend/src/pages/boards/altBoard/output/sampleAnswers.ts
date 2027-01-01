/** 「출력」의 「문서」 미리 보기와 템플릿 미리 보기에 채우는 예시 답. 템플릿 미리 보기와 같은 예시를 쓴다. */
import i18n from "i18n";
import { examplesOf, chosenOf, answerOf, namedExample } from "components/samples/examples/examples";
import type { TExamples } from "components/samples/examples/types";
import type { TOutputField } from "utils/activityOutput/fill";
import { outputWord } from "utils/activityOutput/locale";
import { isSupportedLocale, DEFAULT_LOCALE } from "i18n/locale";
import { todayKey } from "i18n/schoolTime";
import type { TAltFormField } from "types/altForm";
import { withCalculated } from "utils/activityCalc";

const ROWS = 3;
const cellsOf = (line: string) => (line.trim().startsWith("|") ? line.trim().slice(1, -1).split("|").map((cell) => cell.trim()) : null);

/** 빈 표가 든 「응답 문서」면 줄을 예시로 채운다. 남는 빈 줄은 뺀다 */
export const sampleDocument = (content: string, examples: TExamples): string => {
  let head: string[] | null = null;
  let filled = 0;
  return content
    .split("\n")
    .flatMap((line) => {
      const cells = cellsOf(line);
      if (!cells || !head) {
        head = cells;
        filled = 0;
        return [line];
      }
      if (cells.some(Boolean)) return [line];
      const at = filled++;
      return at < ROWS ? [`| ${head.map((name) => examples.columns[name]?.[at] ?? namedExample(examples, name, at) ?? "").join(" | ")} |`] : [];
    })
    .join("\n");
};

export const sampleAnswers = (fields: TOutputField[], locale: string = i18n.language) => {
  const examples = examplesOf(locale);
  const [submitter, ...approvers] = examples.people;
  const data: Record<string, any> = {};
  fields.forEach((field) => {
    const picked = chosenOf(field);
    if (field.type === "approval") {
      const steps = (field.approvalLine?.steps || []).map((step, at) => ({
        ...step,
        approver: { user: "", userId: "", userName: approvers[at % Math.max(1, approvers.length)] || "" },
        status: "approved" as const,
        actedAt: new Date().toISOString(),
      }));
      data[field._id] = { version: 2, currentStep: steps.length - 1, overallStatus: "approved", steps };
    } else if (field.type === "checkbox" || field.type === "multiSelect") data[field._id] = picked.length ? picked : true;
    else if (field.type === "signature") data[field._id] = outputWord(isSupportedLocale(locale) ? locale : DEFAULT_LOCALE, "signature");
    else if (field.type === "docResponse") {
      const content = field.content || "";
      // 표가 없는 글은 적을 차례만 있으니 예시 글로 바꾼다
      const document = content.split("\n").some(cellsOf) ? sampleDocument(content, examples) : namedExample(examples, field.label, 0) || content;
      data[field._id] = document.trim() ? document : answerOf(examples, field);
    } else if (field.type === "userSelect") data[field._id] = { userName: approvers[0], grade: "2", group: "1" };
    else if (field.type === "circulation") data[field._id] = [{ userName: approvers[1] }];
    else if (field.type === "multiDate") data[field._id] = [answerOf(examples, field) || todayKey()].flat();
    else data[field._id] = answerOf(examples, field);
  });
  return { data: withCalculated(fields as TAltFormField[], data), submitter, submitterClass: { grade: "2", group: "1" }, submittedAt: new Date().toISOString() };
};
