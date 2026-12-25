/**
 * @file 템플릿 고르기 창(#2786, 화면은 #2813): 보드 활동 화면과 양식 관리 화면이 함께 쓰는 공용 창이다.
 * 종류들(kinds)을 인자로 받아 한 번에 읽고, 묶음(보드 활동은 분류, 그 밖은 종류)으로 나눠 보여 준다.
 *
 *  - 첫 화면(TemplateShowcase): 꾸러미 소개, 묶음마다 카드 줄과 「모두 보기」. 이름으로 찾으면 묶음 대신 찾은 카드들.
 *  - 미리 보기(TemplateDetail): 카드를 누르면 왼쪽에 같은 묶음의 목록, 오른쪽에 고른 템플릿과 위쪽의 「적용」.
 *    좁은 화면에서는 카드 목록 위로 미리 보기가 아래에서 올라온다.
 *
 * 카드의 작은 미리 보기와 특징 표시는 목록에 함께 온 본문 조각(peek)으로 그리고, 미리 보기는 본문을 읽어 그린다.
 * 줄(previewRows)과 「응답 화면」(renderLook)은 종류마다 본문 모양이 달라 부르는 쪽이 뽑아 준다.
 *
 * 공개 템플릿(#2801): 위쪽에서 범위(아카데미 · 전체)를 고른다. 「전체」는 지금 화면 언어로 만든 것만 보이고
 * 「전체 언어」로 다 볼 수 있다.
 * 작성자(#2818): 카드와 미리 보기에 작성자 이름이 보인다(「전체」에서도). 작성자에게는 미리 보기에 「수정」이 나오고(TemplateEditDialog),
 * 「삭제」는 지울 수 있는 사람(작성자, 작성자 학원의 학원 관리자)에게만 나온다 — 둘 다 서버가 준 값(can)대로다.
 * 묶음마다 색이 있다(data-group, 색은 style/variables.scss의 --template-tone-*).
 */
import { ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import Popup from "components/popup/Popup";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useTemplateAPI from "hooks/useTemplateAPI";
import {
  PICKER_TABS,
  TTemplate,
  TTemplateContent,
  TTemplateDetail,
  TTemplateGroup,
  TTemplateKind,
  TTemplatePreviewRow,
} from "types/template";
import TemplateActions, { useTemplateActions } from "./TemplateActions";
import TemplateCard from "./TemplateCard";
import TemplateDetail from "./TemplateDetail";
import TemplateEditDialog from "./TemplateEditDialog";
import TemplateShowcase from "./TemplateShowcase";
import { packPeekRows } from "./packTemplates";
import {
  groupOf,
  groupTemplates,
  revisionOf,
  searchTemplates,
} from "./templateGroups";
import { templateTraits } from "./templateTraits";
import useTemplateList from "./useTemplateList";
import style from "./showcase.module.scss";
import base from "./template.module.scss";

type Props = {
  /** 이 창이 보여 줄 종류들. 한 번에 읽어 묶음으로 나눈다 */
  kinds: readonly TTemplateKind[];
  /** 맨 앞에 놓을 묶음(#2813: 양식 관리에서 열려 있던 탭의 종류) */
  firstGroup?: TTemplateGroup;
  /** 본문(또는 본문 조각)에서 줄(칸 이름·종류 등)을 뽑는다. 꾸러미는 이 창이 담긴 것으로 뽑는다 */
  previewRows: (payload: any, kind: TTemplateKind) => TTemplatePreviewRow[];
  /** 「응답 화면」: 응답자가 보는 모양(#2813). 주지 않으면 「칸 목록」만 보인다 */
  renderLook?: (detail: TTemplateDetail) => ReactNode;
  /** 두 보기 대신 그릴 것(#2791: 꾸러미의 담긴 것·들어갈 것·건너뛸 것). 돌려주는 것이 없으면 두 보기를 쓴다 */
  renderPreview?: (detail: TTemplateDetail) => ReactNode;
  /** 「적용」을 눌렀을 때. 끝나면 부르는 쪽이 창을 닫는다. 실패는 던진다(창은 그대로 둔다) */
  onApply: (template: TTemplate) => Promise<void>;
  onClose: () => void;
  /** 템플릿을 골랐을 때(#2813: 꾸러미를 고르면 부르는 쪽이 학기를 읽는다) */
  onSelect?: (template: TTemplate) => void;
  /**
   * 「수정」의 「내용 바꾸기」에서 다시 담을 것을 고르는 자리(#2818): 지금의 활동·양식(같은 종류) 하나, 꾸러미는 담을 것들.
   * 주지 않으면 이름·설명·분류·범위만 고친다
   */
  editContent?: (
    template: TTemplate,
    onChange: (content: TTemplateContent | null) => void,
  ) => ReactNode;
  /** 위쪽 줄에 더 놓을 단추(#2791: 「꾸러미 만들기」) */
  toolbar?: ReactNode;
  /** false를 돌려주면 「적용」을 누를 수 없다(#2791: 적용할 것이 없을 때) */
  canApply?: (template: TTemplate) => boolean;
  /** 값이 바뀌면 목록을 다시 읽는다(#2791: 꾸러미를 만든 뒤) */
  reloadKey?: number;
};

const TemplatePicker = ({
  kinds,
  firstGroup,
  previewRows,
  renderLook,
  renderPreview,
  onApply,
  onClose,
  onSelect,
  editContent,
  toolbar,
  canApply,
  reloadKey = 0,
}: Props) => {
  const { t } = useTranslation("common");
  const TemplateAPI = useTemplateAPI();

  const {
    templates,
    loadFailed,
    load,
    replace,
    tab,
    setTab,
    allLocales,
    setAllLocales,
  } = useTemplateList(kinds, reloadKey);
  const [keyword, setKeyword] = useState("");
  const [openGroup, setOpenGroup] = useState<TTemplateGroup | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [details, setDetails] = useState<Record<string, TTemplateDetail>>({});
  /** 「수정」 창을 연 템플릿 */
  const [editing, setEditing] = useState<TTemplate | null>(null);
  const alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );
  // 목록을 다시 읽으면(범위·언어) 고른 것과 펼친 묶음을 푼다
  useEffect(() => {
    if (templates !== null) return;
    setSelectedId(null);
    setOpenGroup(null);
  }, [templates]);

  const all = useMemo(() => templates || [], [templates]);
  const sections = useMemo(
    () => groupTemplates(all, firstGroup),
    [all, firstGroup],
  );
  const results = useMemo(
    () => (keyword.trim() ? searchTemplates(all, keyword) : null),
    [all, keyword],
  );
  /** 크게 소개할 꾸러미: 가장 많이 쓴 것 */
  const hero = useMemo(
    () =>
      sections.find((section) => section.group === "pack")?.items[0] || null,
    [sections],
  );
  const selected = useMemo(
    () => all.find((one) => one._id === selectedId) || null,
    [all, selectedId],
  );
  /** 미리 보기 왼쪽의 목록: 고른 템플릿과 같은 묶음 */
  const siblings = useMemo(
    () =>
      selected
        ? sections.find((section) => section.group === groupOf(selected))
            ?.items || []
        : [],
    [sections, selected],
  );
  const detail = selectedId ? details[selectedId] : undefined;
  const actions = useTemplateActions({
    selected,
    onApply,
    onEdit: setEditing,
    replace,
    onRemoved: () => setSelectedId(null),
  });

  const rowsOf = (template: TTemplate, payload: any) =>
    template.kind === "pack"
      ? packPeekRows(payload)
      : previewRows(payload, template.kind);

  const select = async (template: TTemplate) => {
    setSelectedId(template._id);
    onSelect?.(template);
    if (details[template._id]) return;
    try {
      const { template: loaded } = await TemplateAPI.RTemplate({
        params: { _id: template._id },
      });
      if (alive.current)
        setDetails((prev) => ({ ...prev, [template._id]: loaded }));
    } catch (err) {
      if (!alive.current) return;
      setSelectedId((current) => (current === template._id ? null : current));
      ALERT_ERROR(err);
    }
  };

  /** 고친 뒤: 범위가 바뀌어 이 목록에 없을 것이면 빼고, 내용이 바뀌었으면 읽어 둔 본문을 버리고 목록을 다시 읽는다(카드의 조각이 달라졌다) */
  const afterEdit = (before: TTemplate, saved: TTemplate) => {
    setEditing(null);
    if ((saved.scope === "global") !== (tab === "global")) {
      replace(saved._id, null);
      setSelectedId(null);
      return;
    }
    replace(saved._id, saved);
    if (revisionOf(saved) === revisionOf(before)) return;
    setDetails(({ [saved._id]: _stale, ...rest }) => rest);
    load();
  };

  /** 작성자 · (여러 언어를 함께 볼 때) 언어 · (내용을 바꾼 적이 있으면) 버전 */
  const metaParts = (template: TTemplate) => [
    template.createdByName,
    template.scope === "global" && allLocales && template.locale?.toUpperCase(),
    revisionOf(template) > 1 &&
      t("template.revision", { n: revisionOf(template) }),
  ];
  /** 미리 보기에 적는 글: 공유 범위 · 작성자 · 언어 · 버전 */
  const metaOf = (template: TTemplate) =>
    [t(`template.scope.${template.scope}`), ...metaParts(template)]
      .filter(Boolean)
      .join(" · ");
  /** 카드에 적는 글. 「전체」 범위에서는 카드가 모두 「전체」라 범위를 적지 않는다 */
  const cardMetaOf = (template: TTemplate) =>
    tab === "global"
      ? metaParts(template).filter(Boolean).join(" · ")
      : metaOf(template);

  const renderCard = (template: TTemplate) => (
    <TemplateCard
      template={template}
      rows={rowsOf(template, template.peek)}
      traits={templateTraits(template.kind, template.peek)}
      meta={cardMetaOf(template)}
      selected={template._id === selectedId}
      onSelect={select}
    />
  );

  const renderBrowse = () => {
    if (templates === null)
      return <div className={base.empty}>{t("template.loading")}</div>;
    if (loadFailed)
      return (
        <div className={base.empty}>
          {t("template.loadFailed")}
          <button type="button" className={base.textBtn} onClick={load}>
            {t("template.retry")}
          </button>
        </div>
      );
    if (templates.length === 0)
      return <div className={base.empty}>{t("template.empty")}</div>;
    return (
      <TemplateShowcase
        sections={sections}
        hero={hero}
        openGroup={openGroup}
        onOpenGroup={setOpenGroup}
        results={results}
        onSelect={select}
        renderCard={renderCard}
      />
    );
  };

  const renderSelected = (template: TTemplate) => {
    const body = detail?.payload ?? template.peek;
    const custom = detail ? renderPreview?.(detail) : undefined;
    return (
      <>
        <div
          className={style.sheetShade}
          aria-hidden="true"
          onClick={() => setSelectedId(null)}
        />
        <div className={style.detailWrap}>
          <ul className={style.side} aria-label={t("template.title")}>
            {siblings.map((one) => (
              <li key={one._id}>
                <button
                  type="button"
                  className={`${base.item} ${one._id === selectedId ? base.itemSelected : ""}`}
                  aria-current={one._id === selectedId}
                  onClick={() => select(one)}
                >
                  <span className={base.itemTitle}>{one.title}</span>
                  <span className={`${base.itemMeta} ${style.sideDesc}`}>
                    {one.description || metaOf(one)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <TemplateDetail
            key={template._id}
            template={template}
            meta={metaOf(template)}
            loaded={!!detail}
            traits={templateTraits(template.kind, body)}
            rows={custom ? [] : rowsOf(template, body)}
            look={detail && !custom ? renderLook?.(detail) : undefined}
            custom={custom}
            actions={
              <TemplateActions
                template={template}
                actions={actions}
                canApply={!!detail && canApply?.(template) !== false}
              />
            }
            onBack={() => setSelectedId(null)}
          />
        </div>
      </>
    );
  };

  return (
    <>
      <Popup
        title={t("template.title")}
        setState={(open: boolean) => {
          if (!open && !actions.busy) onClose();
        }}
        closeBtn
        style={{ maxWidth: "1080px", width: "100%" }}
      >
        <div
          className={`${style.picker} ${selected ? style.pickerHasSelection : ""}`}
        >
          <div className={style.topBar}>
            <div
              className={style.scopeTabs}
              role="radiogroup"
              aria-label={t("template.share")}
            >
              {PICKER_TABS.map((one) => (
                <button
                  key={one}
                  type="button"
                  role="radio"
                  aria-checked={tab === one}
                  className={`${base.scopeBtn} ${tab === one ? base.scopeBtnOn : ""}`}
                  onClick={() => setTab(one)}
                >
                  {t(`template.scope.${one}`)}
                </button>
              ))}
            </div>
            {tab === "global" && (
              <label className={base.packChoice}>
                <input
                  type="checkbox"
                  checked={allLocales}
                  onChange={(e) => setAllLocales(e.target.checked)}
                />
                {t("template.allLocales")}
              </label>
            )}
            {toolbar}
            <input
              type="search"
              className={`${base.search} ${style.searchBox}`}
              value={keyword}
              placeholder={t("template.search")}
              aria-label={t("template.search")}
              onChange={(e) => {
                setKeyword(e.target.value);
                // 찾는 글을 바꾸면 찾은 카드들이 보이게 미리 보기를 닫는다
                setSelectedId(null);
              }}
            />
          </div>
          <div className={style.browse}>{renderBrowse()}</div>
          {selected && renderSelected(selected)}
        </div>
      </Popup>
      {editing && (
        <TemplateEditDialog
          template={editing}
          contentChoice={
            editContent && ((onChange) => editContent(editing, onChange))
          }
          onSaved={(saved) => afterEdit(editing, saved)}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
};

export default TemplatePicker;
