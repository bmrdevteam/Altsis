/**
 * @file 보드 활동 템플릿의 「응답 화면」(#2813): 응답자가 보는 모양을 칸 이름과 빈 입력 칸으로 그린다.
 * 템플릿 고르기 창의 미리 보기에 들어간다. 눌러 쓰는 화면이 아니라 모양만 보여 주는 그림이다(입력 요소를 쓰지 않는다).
 * 칸 종류마다 입력 칸의 모양(한 줄 · 여러 줄 · 고르기 · 선택지 · 파일 · 결재 단계)만 다르다.
 */
import style from "components/template/showcase.module.scss";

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

/** 안내 글에 싣는 글자 수 */
const CONTENT_MAX = 280;

const TALL_TYPES = ["textarea", "docResponse", "aiChat"];
const DASHED_TYPES = ["file", "signature"];
const CHOICE_TYPES = ["radio", "checkbox", "multiSelect"];

const plainText = (value: unknown) =>
  typeof value === "string"
    ? value
        .replace(/<[^>]*>/g, " ")
        .replace(/&nbsp;/g, " ")
        .replace(/[ \t]+/g, " ")
        .trim()
    : "";

const optionText = (option: any) =>
  String(
    typeof option === "string" ? option : (option?.label ?? option?.text ?? ""),
  ).trim();

const FieldBox = ({ field }: { field: any }) => {
  const type = String(field?.type || "");
  if (type === "content") {
    const text = plainText(field.content);
    return text ? (
      <p className={style.lookText}>
        {text.length > CONTENT_MAX
          ? `${text.slice(0, CONTENT_MAX - 1)}…`
          : text}
      </p>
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
          </span>
        ))}
      </span>
    );
  }
  const options: string[] = Array.isArray(field?.options)
    ? field.options.map(optionText).filter(Boolean)
    : [];
  if (CHOICE_TYPES.includes(type) && options.length > 0)
    return (
      <span className={style.lookInput}>
        {options.map((option, index) => (
          <span key={index} className={style.lookOption}>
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
    />
  );
};

const ActivityTemplateLook = ({ payload }: { payload: any }) => (
  <div className={style.look}>
    {orderedTemplateFields(payload).map((field, index) => (
      <div key={String(field?._id ?? index)} className={style.lookField}>
        <span className={style.lookLabel}>
          {String(field?.label || "").trim()}
          {field?.required && (
            <span className={style.lookRequired} aria-hidden="true">
              *
            </span>
          )}
        </span>
        <FieldBox field={field} />
      </div>
    ))}
  </div>
);

export default ActivityTemplateLook;
