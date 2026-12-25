/**
 * @file 보드 문서·보드 템플릿(#2822)의 미리 보기: 본문에서 줄을 뽑고, 고르기 창의 미리 보기 자리에 그린다.
 *  - 보드: 담긴 활동과 문서의 이름 목록(카드에는 이름 몇 줄)
 *  - 보드 문서: 본문. 다른 학원이 만든 글일 수 있어 HTML 앱 블록은 실행하지 않는 보기로 그린다
 * 보드 화면(보드 만들기, 문서 탭)의 고르기 창이 함께 쓴다.
 */
import { Suspense, lazy } from "react";
import { useTranslation } from "react-i18next";
import i18n from "i18n";
import {
  TBoardPayload,
  TBoardPostPayload,
  TTemplateDetail,
  TTemplateKind,
  TTemplatePreviewRow,
} from "types/template";
import style from "./template.module.scss";

/** 글 보기는 무겁다. 문서 템플릿을 열 때에만 읽는다(보드 목록·보드 만들기 창이 함께 싣지 않게) */
const MarkdownViewer = lazy(() => import("components/markdown/MarkdownViewer"));

const BOARD_PARTS = ["activities", "posts"] as const;
type TBoardPart = (typeof BOARD_PARTS)[number];

const titlesOf = (payload: TBoardPayload | undefined, part: TBoardPart) =>
  (Array.isArray(payload?.[part]) ? payload![part]! : []).map((one) =>
    String(one?.title || "").trim(),
  );

/** 카드와 목록에 쓰는 줄: 보드는 담긴 활동·문서의 이름(줄 끝에 갈래), 보드 문서는 줄이 없다 */
export const boardTemplateRows = (
  payload: any,
  kind: TTemplateKind,
): TTemplatePreviewRow[] =>
  kind !== "board"
    ? []
    : BOARD_PARTS.flatMap((part) =>
        titlesOf(payload, part).map((title, index) => ({
          key: `${part}:${index}`,
          label: title,
          meta: i18n.t(`common:template.board.${part}`),
        })),
      );

const BoardContents = ({ payload }: { payload: TBoardPayload }) => {
  const { t } = useTranslation("common");
  return (
    <div className={style.packLists}>
      {BOARD_PARTS.map((part) => {
        const titles = titlesOf(payload, part);
        const label = t(`template.board.${part}`);
        return (
          <section key={part} className={style.packGroup} aria-label={label}>
            <div className={`${style.packGroupHead} ${style.packGroupStatic}`}>
              <span className={style.packGroupName}>{label}</span>
              <span className={style.rowMeta}>{titles.length}</span>
            </div>
            <ul className={style.packItems}>
              {titles.map((title, index) => (
                <li key={`${index}:${title}`} className={style.row}>
                  <span className={style.rowLabel}>{title}</span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
};

/** 고르기 창의 미리 보기 자리(TemplatePicker의 renderPreview). 보드 종류가 아니면 그리지 않는다 */
export const renderBoardTemplate = (detail: TTemplateDetail) => {
  if (detail.kind === "board")
    return <BoardContents payload={detail.payload as TBoardPayload} />;
  if (detail.kind === "boardPost")
    return (
      <div className={style.docPreview}>
        <Suspense fallback={null}>
          <MarkdownViewer
            content={String(
              (detail.payload as TBoardPostPayload)?.content || "",
            )}
          />
        </Suspense>
      </div>
    );
  return undefined;
};
