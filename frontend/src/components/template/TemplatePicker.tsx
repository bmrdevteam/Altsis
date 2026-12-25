/**
 * @file 템플릿 고르기 창(#2786): 보이는 템플릿 목록, 이름으로 찾기, 미리 보기, 적용, 삭제.
 * 종류(kind)를 인자로 받아 보드 활동 화면과 학원 양식 화면이 함께 쓴다.
 * 미리 보기 줄은 종류마다 본문 모양이 달라 부르는 쪽이 previewRows로 뽑아 준다.
 * 좁은 화면에서는 목록과 미리 보기를 한 번에 하나씩 보여 준다.
 *
 * 공개 템플릿(#2801): 목록 위에서 범위(우리 학교 · 전체)를 고른다. 「전체」는 지금 화면 언어로 만든 것만 보이고
 * 「전체 언어」로 다 볼 수 있다. 「전체」 템플릿에는 만든 사람과 「삭제」가 없다.
 * 내 「우리 학교」 템플릿은 여기서 「공개 요청」을 하고 거둔다(요청 전에 이름 검사 결과가 보인다).
 */
import { ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import Popup from "components/popup/Popup";
import Svg from "assets/svg/Svg";
import { useAuth } from "contexts/authContext";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useTemplateAPI from "hooks/useTemplateAPI";
import {
  PICKER_TABS,
  TTemplate,
  TTemplateDetail,
  TTemplateKind,
  TTemplatePreviewRow,
} from "types/template";
import DownloadButton from "./DownloadButton";
import NameCheckList, { useNameCheck } from "./NameCheck";
import useTemplateList from "./useTemplateList";
import style from "./template.module.scss";

type Props = {
  kind: TTemplateKind;
  /** 본문에서 미리 보기 줄(칸 이름·종류 등)을 뽑는다 */
  previewRows: (payload: any) => TTemplatePreviewRow[];
  /** 「적용」을 눌렀을 때. 끝나면 부르는 쪽이 창을 닫는다. 실패는 던진다(창은 그대로 둔다) */
  onApply: (template: TTemplate) => Promise<void>;
  onClose: () => void;
  /** 목록 위에 놓을 것(#2787: 학원 양식 화면의 종류 고르기). kind가 바뀌면 목록을 다시 읽는다 */
  toolbar?: ReactNode;
  /** 미리 보기 줄 대신 그릴 것(#2791: 꾸러미의 담긴 것·들어갈 것·건너뛸 것). 주면 previewRows를 쓰지 않는다 */
  renderPreview?: (detail: TTemplateDetail) => ReactNode;
  /** false면 「적용」을 누를 수 없다(#2791: 적용할 것이 없을 때) */
  canApply?: boolean;
  /** 값이 바뀌면 목록을 다시 읽는다(#2791: 꾸러미를 만든 뒤) */
  reloadKey?: number;
};

type TBusy = "apply" | "remove" | "request" | null;

const TemplatePicker = ({
  kind,
  previewRows,
  onApply,
  onClose,
  toolbar,
  renderPreview,
  canApply = true,
  reloadKey = 0,
}: Props) => {
  const { t } = useTranslation("common");
  const { currentUser } = useAuth();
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
  } = useTemplateList(kind, reloadKey);
  const [keyword, setKeyword] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [details, setDetails] = useState<Record<string, TTemplateDetail>>({});
  const [busy, setBusy] = useState<TBusy>(null);
  /** 삭제는 한 번 더 눌러야 한다 */
  const [removeArmed, setRemoveArmed] = useState(false);
  const nameCheck = useNameCheck();
  const resetNameCheck = nameCheck.reset;
  const alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );
  // 목록을 다시 읽으면(종류·범위·언어) 고른 것을 푼다
  useEffect(() => {
    if (templates === null) setSelectedId(null);
  }, [templates]);
  useEffect(() => resetNameCheck(), [selectedId, resetNameCheck]);

  const shown = useMemo(() => {
    const word = keyword.trim().toLowerCase();
    const all = templates || [];
    return word
      ? all.filter((one) => (one.title || "").toLowerCase().includes(word))
      : all;
  }, [templates, keyword]);

  const selected = useMemo(
    () => (templates || []).find((one) => one._id === selectedId) || null,
    [templates, selectedId],
  );
  const detail = selectedId ? details[selectedId] : undefined;
  const rows = useMemo(
    () => (detail && !renderPreview ? previewRows(detail.payload) : []),
    [detail, previewRows, renderPreview],
  );

  const select = async (template: TTemplate) => {
    setSelectedId(template._id);
    setRemoveArmed(false);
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

  /** 「전체」 템플릿(#2798·#2801)은 소유자만 지운다(소유자 화면). 여기서는 지울 수 없다 */
  const canRemove = (template: TTemplate) =>
    !!currentUser &&
    template.scope !== "global" &&
    (String(template.createdBy) === String(currentUser._id) ||
      (currentUser.auth === "admin" && template.scope === "school"));
  /** 공개 요청은 「우리 학교」 템플릿을 지울 수 있는 사람이 한다(서버 services/templates.js canRequestPublish) */
  const canRequest = (template: TTemplate) =>
    template.scope === "school" && canRemove(template);

  const togglePublishRequest = async () => {
    if (!selected || busy) return;
    setBusy("request");
    try {
      const done = await nameCheck.send((acceptNameCheck) =>
        TemplateAPI.UTemplatePublishRequest({
          params: { _id: selected._id },
          data: { requested: !selected.publishRequestedAt, acceptNameCheck },
        }),
      );
      // 요청을 거두면 서버 응답에 그 칸이 없다: 칸을 비워 덮어쓴다
      if (done && alive.current)
        replace(selected._id, {
          ...done.template,
          publishRequestedAt: done.template.publishRequestedAt,
        });
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      if (alive.current) setBusy(null);
    }
  };

  const apply = async () => {
    if (!selected || busy) return;
    setBusy("apply");
    try {
      await onApply(selected);
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      if (alive.current) setBusy(null);
    }
  };

  const remove = async () => {
    if (!selected || busy) return;
    if (!removeArmed) {
      setRemoveArmed(true);
      return;
    }
    setBusy("remove");
    try {
      await TemplateAPI.DTemplate({ params: { _id: selected._id } });
      if (!alive.current) return;
      replace(selected._id, null);
      setSelectedId(null);
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      if (alive.current) {
        setBusy(null);
        setRemoveArmed(false);
      }
    }
  };

  /** 「전체」 템플릿에는 만든 사람을 적지 않는다. 여러 언어를 함께 볼 때는 언어를 적는다 */
  const metaOf = (template: TTemplate) =>
    [
      t(`template.scope.${template.scope}`),
      template.scope === "global"
        ? allLocales && template.locale?.toUpperCase()
        : template.createdByName,
      template.publishRequestedAt && t("template.requested"),
    ]
      .filter(Boolean)
      .join(" · ");

  const renderList = () => {
    if (templates === null)
      return <div className={style.empty}>{t("template.loading")}</div>;
    if (loadFailed) {
      return (
        <div className={style.empty}>
          {t("template.loadFailed")}
          <button type="button" className={style.textBtn} onClick={load}>
            {t("template.retry")}
          </button>
        </div>
      );
    }
    if (shown.length === 0)
      return (
        <div className={style.empty}>
          {templates.length === 0
            ? t("template.empty")
            : t("template.emptyFiltered")}
        </div>
      );
    return (
      <ul className={style.list} aria-label={t("template.title")}>
        {shown.map((template) => (
          <li key={template._id}>
            <button
              type="button"
              className={`${style.item} ${template._id === selectedId ? style.itemSelected : ""}`}
              aria-current={template._id === selectedId}
              onClick={() => select(template)}
            >
              <span className={style.itemTitle}>{template.title}</span>
              <span className={style.itemMeta}>{metaOf(template)}</span>
            </button>
          </li>
        ))}
      </ul>
    );
  };

  return (
    <Popup
      title={t("template.title")}
      setState={(open: boolean) => {
        if (!open && !busy) onClose();
      }}
      closeBtn
      style={{ maxWidth: "860px", width: "100%" }}
    >
      <div
        className={`${style.picker} ${selected ? style.pickerHasSelection : ""}`}
      >
        <div className={style.listPane}>
          {toolbar}
          <div className={style.tabBar}>
            <div
              className={style.scopeGroup}
              role="radiogroup"
              aria-label={t("template.share")}
            >
              {PICKER_TABS.map((one) => (
                <button
                  key={one}
                  type="button"
                  role="radio"
                  aria-checked={tab === one}
                  className={`${style.scopeBtn} ${tab === one ? style.scopeBtnOn : ""}`}
                  onClick={() => setTab(one)}
                >
                  {t(`template.scope.${one}`)}
                </button>
              ))}
            </div>
            {tab === "global" && (
              <label className={style.packChoice}>
                <input
                  type="checkbox"
                  checked={allLocales}
                  onChange={(e) => setAllLocales(e.target.checked)}
                />
                {t("template.allLocales")}
              </label>
            )}
          </div>
          <input
            type="search"
            className={style.search}
            value={keyword}
            placeholder={t("template.search")}
            aria-label={t("template.search")}
            onChange={(e) => setKeyword(e.target.value)}
          />
          {renderList()}
        </div>
        {selected && (
          <section className={style.previewPane} aria-label={selected.title}>
            <div className={style.previewBar}>
              <button
                type="button"
                className={`${style.textBtn} ${style.backBtn}`}
                onClick={() => setSelectedId(null)}
              >
                <Svg type="chevronLeft" width="16px" height="16px" />
                {t("template.back")}
              </button>
              <div className={style.previewActions}>
                {canRequest(selected) && (
                  <button
                    type="button"
                    className={style.outlineBtn}
                    disabled={!!busy}
                    onClick={togglePublishRequest}
                  >
                    {nameCheck.found
                      ? t("template.nameCheck.proceed")
                      : selected.publishRequestedAt
                        ? t("template.requestCancel")
                        : t("template.request")}
                  </button>
                )}
                <DownloadButton templateId={selected._id} disabled={!!busy} />
                {canRemove(selected) && (
                  <button
                    type="button"
                    className={`${style.textBtn} ${style.dangerBtn}`}
                    disabled={!!busy}
                    onClick={remove}
                  >
                    {busy === "remove"
                      ? t("template.removing")
                      : removeArmed
                        ? t("template.removeConfirm")
                        : t("template.remove")}
                  </button>
                )}
                <button
                  type="button"
                  className={style.primaryBtn}
                  disabled={!!busy || !detail || !canApply}
                  onClick={apply}
                >
                  {busy === "apply"
                    ? t("template.applying")
                    : t("template.apply")}
                </button>
              </div>
            </div>
            <h4 className={style.previewTitle}>{selected.title}</h4>
            <div className={style.itemMeta}>{metaOf(selected)}</div>
            {nameCheck.found && <NameCheckList check={nameCheck.found} />}
            {!detail ? (
              <div className={style.empty}>{t("template.loading")}</div>
            ) : renderPreview ? (
              renderPreview(detail)
            ) : rows.length === 0 ? (
              <div className={style.empty}>{t("template.previewEmpty")}</div>
            ) : (
              <ol className={style.rows}>
                {rows.map((row) => (
                  <li key={row.key} className={style.row}>
                    <span className={style.rowLabel}>{row.label}</span>
                    {row.meta && (
                      <span className={style.rowMeta}>{row.meta}</span>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </section>
        )}
      </div>
    </Popup>
  );
};

export default TemplatePicker;
