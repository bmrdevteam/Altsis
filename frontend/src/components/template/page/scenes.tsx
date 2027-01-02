/**
 * 템플릿 하나를 보는 자리들. 위쪽에서 고르면 아래에 그 모습이 그려진다.
 *  - 문서: 스타일마다 한 자리(고른 스타일로 적용한다) · 활동: 응답 화면, 모인 결과, 칸 목록
 *  - 보드: 보드의 첫 모습과 담긴 활동·문서 · 양식: 양식, 칸 목록 · 양식 세트: 담긴 양식들과 담긴 것
 */
import { lazy, ReactNode, Suspense } from "react";
import i18n from "i18n";
import { LOOK_IDS, LOOKS, TLookId } from "components/samples/looks";
import { artSvg } from "components/samples/render/art";
import { packGroups } from "components/template/packTemplates";
import { templateTraits, traitSettingName } from "components/template/templateTraits";
import FormTemplateLook from "pages/admin/forms/FormTemplateLook";
import { formTemplatePreviewRows, isFormTemplateKind } from "pages/admin/forms/formTemplates";
import { activityRows } from "pages/boards/altBoard/activityRows";
import { sampleAnswers } from "pages/boards/altBoard/output/sampleAnswers";
import ActivityTemplateLook from "pages/boards/altBoard/ActivityTemplateLook";
import { TTemplateDetail, TTemplatePreviewRow } from "types/template";
import BoardLook from "./BoardLook";
import { previewDoc, styledDoc, wornOf } from "./docTemplate";
import { examplesOf } from "components/samples/examples/examples";
import ResultLook from "./ResultLook";
import base from "../template.module.scss";
import style from "./page.module.scss";

/** 글 보기는 무겁다. 문서를 그릴 때 비로소 불러온다(양식·학교 화면이 함께 싣지 않게) */
const ActivityOutputView = lazy(() => import("pages/boards/altBoard/output/ActivityOutputView"));
const MarkdownWysiwygView = lazy(() => import("components/markdown/MarkdownWysiwygView"));

export type TScene = {
  key: string;
  label: string;
  /** 작은 그림. 없으면 body를 줄여 그린다 */
  art?: string;
  body: () => ReactNode;
  /** 이 자리를 고르고 적용할 때 바꿔 넣을 문서의 글 */
  content?: () => string;
};

/** 문서의 갈래에 어울리는 스타일. 창을 열면 이것이 먼저 보이고, 그대로 적용하면 이 스타일이 입혀진다 */
const SUGGESTED: Record<string, TLookId> = { 안내: "apricot", News: "apricot", 계획: "indigo", 기록: "porcelain", Meetings: "porcelain" };
const suggestedLook = (category: unknown): TLookId => SUGGESTED[String(category ?? "")] ?? "indigo";

/** 스타일의 작은 그림. 발표 표지와 같은 그림을 쓴다 */
const ART = Object.fromEntries(LOOK_IDS.map((id) => [id, artSvg(LOOKS[id])])) as Record<TLookId, string>;

const Rows = ({ rows }: { rows: TTemplatePreviewRow[] }) => (
  <ul className={base.rows}>
    {rows.map(({ key, label, meta }) => (
      <li key={key} className={base.row}>
        <span className={base.rowLabel}>{label}</span>
        {meta && <span className={base.rowMeta}>{meta}</span>}
      </li>
    ))}
  </ul>
);

/** 양식 세트에 담긴 것의 이름을 갈래마다 */
const PackRows = ({ payload }: { payload: any }) => (
  <>
    {packGroups(payload).map(({ part, names }) => (
      <section key={part} className={style.contentsPart}>
        <h4 className={base.fieldLabel}>{i18n.t(`common:template.pack.part.${part}`)}</h4>
        <Rows rows={names.map((label, i) => ({ key: `${i}:${label}`, label }))} />
      </section>
    ))}
  </>
);

/** 다른 학원이 만든 글일 수 있어 HTML 앱 블록은 실행하지 않는다 */
const Paper = ({ markdown }: { markdown: string }) => (
  <div className={style.paper}>
    <Suspense fallback={null}>
      <MarkdownWysiwygView content={markdown} runApps={false} />
    </Suspense>
  </div>
);

/** 그리는 데 쓰는 것만. 소개 페이지의 기본 템플릿에는 만든 사람이나 범위가 없다 */
type TShown = Pick<TTemplateDetail, "kind" | "title" | "locale" | "payload">;

/** @param school 문서에 적을 학교 이름. 없으면 지금 학교 */
export const scenesOf = ({ kind, title, locale, payload }: TShown, school?: string): TScene[] => {
  const examples = examplesOf(locale);
  const activity = (one: any) => () => <ActivityTemplateLook payload={one} examples={examples} />;
  /** 활동의 「출력」: 낸 응답이 되는 문서 */
  const document = (one: any): TScene => ({
    key: "document",
    label: i18n.t("forms:output.document"),
    body: () => (
      <Suspense fallback={null}>
        <ActivityOutputView output={one.output} fields={one.fields} school={school} {...sampleAnswers(one.fields, locale)} />
      </Suspense>
    ),
  });
  const form = (one: any) => () => <FormTemplateLook payload={one} examples={examples} />;
  const rowsScene = (rows: TTemplatePreviewRow[]): TScene => ({ key: "rows", label: i18n.t("common:template.view.rows"), body: () => <Rows rows={rows} /> });

  if (kind === "boardPost") {
    const text = String(payload?.content || "");
    const worn = wornOf(text);
    const looks = LOOK_IDS.map(
      (id): TScene => ({
        key: id,
        label: i18n.t(`boards:sample.look.${id}`),
        art: ART[id],
        body: () => <Paper markdown={previewDoc(text, title, id, examples)} />,
        ...(id === worn ? {} : { content: () => styledDoc(text, title, id) }),
      }),
    );
    if (worn) return looks.sort((a, b) => Number(b.key === worn) - Number(a.key === worn));
    const plain: TScene = { key: "plain", label: i18n.t("common:template.page.plain"), body: () => <Paper markdown={previewDoc(text, title, null, examples)} /> };
    const first = suggestedLook(payload?.category);
    return [...looks.sort((a, b) => Number(b.key === first) - Number(a.key === first)), plain];
  }
  if (kind === "boardActivity") {
    const settings = templateTraits(kind, payload).map((trait) => ({ key: trait.key, label: traitSettingName(trait), meta: trait.detail }));
    return [
      ...(payload?.output ? [document(payload)] : []),
      { key: "look", label: i18n.t("common:template.view.look"), body: activity(payload) },
      { key: "results", label: i18n.t("common:template.page.results"), body: () => <ResultLook payload={payload} examples={examples} /> },
      rowsScene([...activityRows(payload), ...settings]),
    ];
  }
  if (kind === "board") {
    const inside = (part: "activities" | "posts"): any[] => (Array.isArray(payload?.[part]) ? payload[part] : []);
    return [
      { key: "board", label: i18n.t("common:template.kind.board"), body: () => <BoardLook payload={payload} /> },
      ...inside("activities").map((one, i): TScene => ({ key: `activity:${i}`, label: one.title, body: activity(one) })),
      ...inside("posts").map((one, i): TScene => ({
        key: `post:${i}`,
        label: one.title,
        body: () => <Paper markdown={previewDoc(String(one.content || ""), one.title, null, examples, inside("activities"))} />,
      })),
    ];
  }
  if (isFormTemplateKind(kind)) return [{ key: "look", label: i18n.t("common:template.view.form"), body: form(payload) }, rowsScene(formTemplatePreviewRows(payload))];
  const forms: any[] = Array.isArray(payload?.forms) ? payload.forms : [];
  return [
    ...forms.map((one, i): TScene => ({ key: `form:${i}`, label: one.title, body: form(one) })),
    { key: "contents", label: i18n.t("common:template.page.contents"), body: () => <PackRows payload={payload} /> },
  ];
};
