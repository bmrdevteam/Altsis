/**
 * 「적용」: 템플릿의 종류에 맞는 곳에 복사본을 만든다.
 *  - 활동·문서: 고른 보드들에(활동은 비공개, 문서는 초안)
 *  - 보드: 새 보드로 · 시간표·강의계획서·출력: 새 양식으로 · 양식 세트: 지금 학교에(들어갈 것을 먼저 보인다)
 * 끝나면 창을 닫지 않고 「열기」를 보여 준다.
 */
import { FormEvent, ReactNode, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { countKey } from "i18n/countKey";
import { useAuth } from "contexts/authContext";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { useAppNavigate } from "hooks/useAppNavigate";
import useTemplateAPI from "hooks/useTemplateAPI";
import base from "components/template/template.module.scss";
import usePackApply from "components/template/usePackApply";
import { formTabHashOfKind, formTemplateApplyData, isFormTemplateKind, TFormTemplateKind } from "pages/admin/forms/formTemplates";
import { docsComposeState } from "pages/boards/altBoard/useDocsViewHistory";
import { TTemplate, TTemplateDetail } from "types/template";
import { resolveBoardCoverColor } from "utils/boardCoverColor";
import { BOARD_TAB, boardTabPath } from "utils/boardTabs";
import { freeImportTitle } from "utils/formImport";
import useMyBoards from "./useMyBoards";
import TemplateDialog from "./TemplateDialog";
import useBoardApply from "./useBoardApply";
import style from "./page.module.scss";

type Props = {
  template: TTemplate;
  /** 고른 스타일을 입힌 문서의 글 */
  content?: string;
  /** 적용한 횟수만큼 */
  onUsed: (times: number) => void;
  onClose: () => void;
};

/** 이보다 많으면 보드 찾기 칸을 둔다 */
const SEARCH_FROM = 8;
const NAME_MAX = 120;

const ApplyButton = ({ busy, disabled, onClick }: { busy: boolean; disabled?: boolean; onClick?: () => void }) => {
  const { t } = useTranslation("common");
  return (
    <button type={onClick ? "button" : "submit"} className={base.primaryBtn} disabled={busy || disabled} onClick={onClick}>
      {t(busy ? "template.applying" : "template.apply")}
    </button>
  );
};

const OpenButton = ({ onClick }: { onClick: () => void }) => {
  const { t } = useTranslation(["boards", "common"]);
  return (
    <button type="button" className={base.primaryBtn} onClick={onClick}>
      {t("common:template.page.open")}
    </button>
  );
};

const BoardsApply = ({ template, content, onUsed, onClose }: Props) => {
  const { t } = useTranslation(["boards", "common"]);
  const { currentSeason } = useAuth();
  const navigate = useAppNavigate();
  const { picked, toggle, results, busy, apply } = useBoardApply(template, { season: currentSeason?._id, content, onUsed });
  const [text, setText] = useState("");
  const boards = useMyBoards(template.kind);
  const word = text.trim().toLowerCase();
  const shown = (boards ?? []).filter(({ _id, name }) => results[_id] || picked.includes(_id) || name.toLowerCase().includes(word));
  const ended = busy ? [] : Object.values(results);
  const failed = ended.filter(({ state }) => state === "failed").length;
  const done = ended.length - failed;

  const open = (board: string, made: string) =>
    template.kind === "boardPost"
      ? navigate(boardTabPath(board, BOARD_TAB.docs), { state: docsComposeState(made) })
      : navigate(boardTabPath(board, BOARD_TAB.activities, `?form=${made}&mode=edit`));

  const endOf = (board: string): ReactNode => {
    const result = results[board];
    if (result?.state === "busy") return <span className={base.rowMeta}>{t("common:template.applying")}</span>;
    if (result?.state !== "done") return null;
    return (
      <button type="button" className={base.outlineBtn} onClick={() => open(board, result.made)}>
        {t("common:template.page.open")}
      </button>
    );
  };
  const noteOf = (board: string) => {
    const result = results[board];
    if (result?.state === "failed") return <small className={style.failed}>{result.reason}</small>;
    if (result?.state === "done" && result.missing > 0) return <small>{t("boards:activity.templatePeopleMissing", { count: result.missing })}</small>;
    return null;
  };

  return (
    <TemplateDialog title={template.title} busy={busy} onClose={onClose} actions={<ApplyButton busy={busy} disabled={!picked.length} onClick={apply} />}>
      {ended.length > 0 && (
        <p className={`${style.summary} ${failed ? style.failed : ""}`} role={failed ? "alert" : "status"}>
          {failed ? t("common:template.page.someFailed", { total: ended.length, failed }) : t(countKey("common:template.page.applied", done), { n: done })}
        </p>
      )}
      <span className={base.fieldLabel} id="apply-template-boards">
        {t("common:template.page.pickBoards")}
      </span>
      {boards && boards.length > SEARCH_FROM && (
        <input
          type="search"
          className={base.search}
          value={text}
          placeholder={t("common:template.search")}
          aria-label={t("common:template.search")}
          onChange={(event) => setText(event.target.value)}
        />
      )}
      {!boards?.length ? (
        <p className={base.empty}>{t(boards ? "common:template.page.noBoards" : "common:template.loading")}</p>
      ) : (
        <ul className={style.picks} aria-labelledby="apply-template-boards">
          {shown.map(({ _id: id, name, coverColor }) => {
            const isDone = results[id]?.state === "done";
            return (
              <li key={id}>
                <label>
                  <input type="checkbox" checked={isDone || picked.includes(id)} disabled={busy || isDone} onChange={() => toggle(id)} />
                  <i aria-hidden style={{ background: resolveBoardCoverColor(coverColor, id) }} />
                  <span>
                    {name}
                    {noteOf(id)}
                  </span>
                </label>
                {endOf(id)}
              </li>
            );
          })}
        </ul>
      )}
    </TemplateDialog>
  );
};

/** 이름을 정해 하나를 새로 만드는 종류(보드, 시간표·강의계획서·출력) */
const NamedApply = ({
  template,
  initial,
  make,
  onUsed,
  onClose,
}: Pick<Props, "template" | "onUsed" | "onClose"> & {
  /** 처음 이름 */
  initial: string;
  /** 만들고, 여는 일을 돌려준다 */
  make: (name: string) => Promise<() => void>;
}) => {
  const { t } = useTranslation("common");
  const [name, setName] = useState(initial.slice(0, NAME_MAX));
  const [busy, setBusy] = useState(false);
  const [openMade, setOpenMade] = useState<(() => void) | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || openMade || !name.trim()) return;
    setBusy(true);
    try {
      const open = await make(name.trim());
      setOpenMade(() => open);
      onUsed(1);
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <TemplateDialog
      title={template.title}
      busy={busy}
      onClose={onClose}
      onSubmit={submit}
      actions={openMade ? <OpenButton onClick={openMade} /> : <ApplyButton busy={busy} disabled={!name.trim()} />}
    >
      <label className={base.fieldLabel} htmlFor="apply-template-name">
        {t("template.name")}
      </label>
      <input
        id="apply-template-name"
        className={base.search}
        value={name}
        maxLength={NAME_MAX}
        autoFocus
        disabled={busy || Boolean(openMade)}
        onChange={(event) => setName(event.target.value)}
      />
    </TemplateDialog>
  );
};

const BoardApply = (props: Props) => {
  const { currentSchool, currentSeason } = useAuth();
  const navigate = useAppNavigate();
  const { CApplyTemplate } = useTemplateAPI();
  const make = async (title: string) => {
    const { board } = await CApplyTemplate({
      params: { _id: props.template._id },
      data: { school: currentSchool?._id, title, ...(currentSeason ? { season: currentSeason._id } : {}) },
    });
    return () => navigate(`/boards/${board?._id ?? ""}`);
  };
  return <NamedApply {...props} initial={props.template.title} make={make} />;
};

const FormApply = ({ kind, ...props }: Props & { kind: TFormTemplateKind }) => {
  const { currentSchool } = useAuth();
  const navigate = useAppNavigate();
  const { FormAPI } = useAPIv2();
  const { CApplyTemplate } = useTemplateAPI();
  const make = async (name: string) => {
    // 같은 종류에 같은 이름이 있으면 서버가 거절한다. 양식 관리와 같은 규칙으로 겹치지 않는 이름을 붙인다.
    const { forms } = await FormAPI.RForms({ query: { type: kind } });
    const title = freeImportTitle(name, kind, forms || []);
    await CApplyTemplate({ params: { _id: props.template._id }, data: formTemplateApplyData(kind, title, currentSchool?._id) });
    return () => navigate(`/forms${formTabHashOfKind(kind)}`);
  };
  return <NamedApply {...props} initial={props.template.title} make={make} />;
};

const PackApply = ({ template, onUsed, onClose }: Props) => {
  const { t } = useTranslation("common");
  const { currentSchool, currentSeason } = useAuth();
  const { RTemplate } = useTemplateAPI();
  const pack = usePackApply(currentSchool?._id ?? "", currentSeason?._id);
  const { want } = pack;
  const [detail, setDetail] = useState<TTemplateDetail | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    want();
    RTemplate({ params: { _id: template._id } })
      .then((found) => live && setDetail(found.template))
      .catch((err) => {
        if (!live) return;
        ALERT_ERROR(err);
        onClose();
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 창을 열 때 한 번 읽는다
  }, []);

  const apply = async () => {
    setBusy(true);
    try {
      const { complete } = await pack.apply(template);
      if (complete !== false) onUsed(1);
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <TemplateDialog
      wide
      title={template.title}
      busy={busy}
      onClose={onClose}
      actions={<ApplyButton busy={busy} disabled={!detail || !pack.canApply} onClick={apply} />}
    >
      {detail ? pack.render(detail) : <p className={base.empty}>{t("template.loading")}</p>}
    </TemplateDialog>
  );
};

const ApplyDialog = (props: Props) => {
  const { kind } = props.template;
  if (kind === "pack") return <PackApply {...props} />;
  if (kind === "board") return <BoardApply {...props} />;
  if (isFormTemplateKind(kind)) return <FormApply {...props} kind={kind} />;
  return <BoardsApply {...props} />;
};

export default ApplyDialog;
