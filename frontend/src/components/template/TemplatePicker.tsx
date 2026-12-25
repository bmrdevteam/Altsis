/**
 * @file 템플릿 고르기 창(#2786): 보이는 템플릿 목록, 이름으로 찾기, 미리 보기, 적용, 삭제.
 * 종류(kind)를 인자로 받아 보드 활동 화면과 학원 양식 화면이 함께 쓴다.
 * 미리 보기 줄은 종류마다 본문 모양이 달라 부르는 쪽이 previewRows로 뽑아 준다.
 * 좁은 화면에서는 목록과 미리 보기를 한 번에 하나씩 보여 준다.
 */
import {
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import Popup from "components/popup/Popup";
import Svg from "assets/svg/Svg";
import { useAuth } from "contexts/authContext";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useTemplateAPI from "hooks/useTemplateAPI";
import {
  TTemplate,
  TTemplateDetail,
  TTemplateKind,
  TTemplatePreviewRow,
} from "types/template";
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

type TBusy = "apply" | "remove" | null;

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

  /** null이면 불러오는 중 */
  const [templates, setTemplates] = useState<TTemplate[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [keyword, setKeyword] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [details, setDetails] = useState<Record<string, TTemplateDetail>>({});
  const [busy, setBusy] = useState<TBusy>(null);
  /** 삭제는 한 번 더 눌러야 한다 */
  const [removeArmed, setRemoveArmed] = useState(false);
  const alive = useRef(true);
  const loadTurn = useRef(0);
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );

  const load = useCallback(async () => {
    setLoadFailed(false);
    setTemplates(null);
    setSelectedId(null);
    // 종류를 바꾼 뒤에 늦게 온 앞 종류의 답은 버린다
    const turn = ++loadTurn.current;
    const current = () => alive.current && turn === loadTurn.current;
    try {
      const { templates: found } = await TemplateAPI.RTemplates({
        query: { kind },
      });
      if (current()) setTemplates(found);
    } catch (err) {
      if (!current()) return;
      setTemplates([]);
      setLoadFailed(true);
    }
  }, [TemplateAPI, kind]);

  useEffect(() => {
    load();
  }, [load, reloadKey]);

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

  /** 「전체」 꾸러미(#2798)는 소유자만 지운다(소유자 화면). 여기서는 지울 수 없다 */
  const canRemove = (template: TTemplate) =>
    !!currentUser &&
    template.scope !== "global" &&
    (String(template.createdBy) === String(currentUser._id) ||
      (currentUser.auth === "admin" && template.scope === "school"));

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
      setTemplates((prev) =>
        (prev || []).filter((one) => one._id !== selected._id),
      );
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

  const metaOf = (template: TTemplate) =>
    [t(`template.scope.${template.scope}`), template.createdByName]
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
