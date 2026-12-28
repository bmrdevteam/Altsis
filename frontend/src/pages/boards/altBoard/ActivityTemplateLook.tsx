/**
 * @file 보드 활동 템플릿의 「응답 화면」(#2813): 응답자가 보는 모양을 칸 이름과 빈 입력 칸으로 그린다.
 * 템플릿 창의 미리 보기에 들어간다. 눌러 쓰는 화면이 아니라 모양만 보여 주는 그림이다(입력 요소를 쓰지 않는다).
 * 칸마다 예시 답을 채워(components/template/page/examples) 다 쓴 모습을 보인다.
 * 칸 종류마다 입력 칸의 모양(한 줄 · 여러 줄 · 고르기 · 선택지 · 파일 · 결재 단계)만 다르다.
 */
import { lazy, Suspense } from "react";
import { answerOf, chosenOf } from "components/samples/examples/examples";
import type { TExamples } from "components/samples/examples/types";
import style from "components/template/look.module.scss";
import { isFieldVisible } from "./fieldVisible";

/** 본문의 칸을 순서대로. 순서가 같으면 적힌 순서를 지킨다 */
export const orderedTemplateFields = (payload: any): any[] => {
  const fields: any[] = Array.isArray(payload?.fields) ? payload.fields : [];
  return fields
    .map((field, index) => ({ field, index }))
    .sort(
      (a, b) =>
        (Number(a.field?.order) || 0) - (Number(b.field?.order) || 0) ||
        a.index - b.index,
    )
    .map(({ field }) => field);
};

/** 글 보기는 무겁다. 안내 글이 있을 때 비로소 불러온다. 다른 학원이 만든 글일 수 있어 HTML 앱 블록은 실행하지 않는다. */
const MarkdownWysiwygView = lazy(() => import("components/markdown/MarkdownWysiwygView"));

const TALL_TYPES = ["textarea", "docResponse", "aiChat"];
const DASHED_TYPES = ["file", "signature"];
const CHOICE_TYPES = ["radio", "checkbox", "multiSelect"];

const optionText = (option: any) =>
  String(
    typeof option === "string" ? option : (option?.label ?? option?.text ?? ""),
  ).trim();

const FieldBox = ({ field, examples }: { field: any; examples: TExamples }) => {
  const type = String(field?.type || "");
  if (type === "content") {
    const text = typeof field.content === "string" ? field.content.trim() : "";
    return text ? (
      <div className={style.lookText}>
        <Suspense fallback={null}>
          <MarkdownWysiwygView content={text} runApps={false} />
        </Suspense>
      </div>
    ) : null;
  }
  if (type === "approval") {
    const steps: any[] = Array.isArray(field.approvalLine?.steps)
      ? field.approvalLine.steps
      : [];
    return (
      <span className={style.lookInput}>
        {steps.map((step, index) => (
          <span key={index} className={style.lookStep}>
            {String(step?.label || index + 1)}
            <b>{examples.people[(index + 1) % examples.people.length]}</b>
          </span>
        ))}
      </span>
    );
  }
  const options: string[] = Array.isArray(field?.options)
    ? field.options.map(optionText).filter(Boolean)
    : [];
  const chosen = chosenOf(field);
  if (CHOICE_TYPES.includes(type) && options.length > 0)
    return (
      <span className={style.lookInput}>
        {options.map((option, index) => (
          <span
            key={index}
            className={`${style.lookOption} ${chosen.includes(option) ? style.lookChosen : ""}`}
          >
            {option}
          </span>
        ))}
      </span>
    );
  return (
    <span
      className={[
        style.lookInput,
        TALL_TYPES.includes(type) ? style.lookTall : "",
        DASHED_TYPES.includes(type) ? style.lookDashed : "",
        type === "select" ? style.lookSelect : "",
      ].join(" ")}
    >
      {type === "circulation"
        ? examples.people.slice(2).join(", ")
        : answerOf(examples, field)}
    </span>
  );
};

/** 예시 답을 골랐을 때 보이는 칸만. 고른 답에 따라 나오는 칸(조건부 표시)은 실제 응답 화면과 같이 숨는다 */
const shownFields = (payload: any, examples: TExamples): any[] => {
  const fields = orderedTemplateFields(payload);
  const answers = Object.fromEntries(
    fields.map((field) => [
      field?._id,
      chosenOf(field)[0] ?? answerOf(examples, field),
    ]),
  );
  return fields.filter((field) => isFieldVisible(field ?? {}, answers));
};

const ActivityTemplateLook = ({
  payload,
  examples,
}: {
  payload: any;
  examples: TExamples;
}) => (
  <div className={style.look}>
    {shownFields(payload, examples).map((field, index) => (
      <div key={String(field?._id ?? index)} className={style.lookField}>
        <span className={style.lookLabel}>
          {String(field?.label || "").trim()}
          {field?.required && (
            <span className={style.lookRequired} aria-hidden="true">
              *
            </span>
          )}
        </span>
        <FieldBox field={field} examples={examples} />
      </div>
    ))}
  </div>
);

export default ActivityTemplateLook;
