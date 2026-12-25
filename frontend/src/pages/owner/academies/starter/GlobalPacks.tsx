/**
 * @file 소유자의 「전체」 꾸러미 관리(#2798): 「전체」 꾸러미 목록에서 내리거나 지우고, 학원의 「우리 학교」 꾸러미를 「전체」로 올린다.
 * 「전체」 꾸러미는 모든 학원의 학교 관리자에게 보이고, 학원을 추가할 때 시작 양식으로 고를 수 있다. 학원 목록 화면 아래에 놓인다.
 * 목록은 서버가 정한다(소유자에게는 「전체」 꾸러미와 학원들의 「우리 학교」 꾸러미만 온다. 만든 사람은 오지 않는다).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import i18n from "i18n";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useTemplateAPI from "hooks/useTemplateAPI";
import { TTemplate } from "types/template";
import pickerStyle from "components/template/template.module.scss";
import aiStyle from "pages/owner/academies/tab/AISettings/Index.module.scss";

const GlobalPacks = () => {
  const TemplateAPI = useTemplateAPI();
  /** null이면 불러오는 중 */
  const [packs, setPacks] = useState<TTemplate[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  /** 지금 바꾸고 있는 꾸러미 */
  const [busyId, setBusyId] = useState<string | null>(null);
  /** 삭제는 한 번 더 눌러야 한다 */
  const [armedId, setArmedId] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );

  const load = useCallback(async () => {
    setLoadFailed(false);
    try {
      const { templates } = await TemplateAPI.RTemplates({
        query: { kind: "pack" },
      });
      if (alive.current) setPacks(templates);
    } catch (err) {
      if (!alive.current) return;
      setPacks([]);
      setLoadFailed(true);
    }
  }, [TemplateAPI]);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (pack: TTemplate, work: () => Promise<void>) => {
    if (busyId) return;
    setBusyId(pack._id);
    setArmedId(null);
    try {
      await work();
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      if (alive.current) setBusyId(null);
    }
  };

  const setScope = (pack: TTemplate, scope: "global" | "school") =>
    run(pack, async () => {
      const { template } = await TemplateAPI.UTemplateScope({
        params: { _id: pack._id },
        data: { scope },
      });
      if (!alive.current) return;
      setPacks((prev) =>
        (prev || []).map((one) =>
          one._id === pack._id ? { ...one, scope: template.scope } : one,
        ),
      );
    });

  const remove = (pack: TTemplate) => {
    if (armedId !== pack._id) return setArmedId(pack._id);
    return run(pack, async () => {
      await TemplateAPI.DTemplate({ params: { _id: pack._id } });
      if (!alive.current) return;
      setPacks((prev) => (prev || []).filter((one) => one._id !== pack._id));
    });
  };

  const list = (scope: "global" | "school") => {
    const shown = (packs || []).filter((pack) => pack.scope === scope);
    const title = i18n.t(`owner:packs.${scope}`);
    return (
      <div className={aiStyle.card}>
        <div className={pickerStyle.fieldLabel}>{title}</div>
        {shown.length === 0 ? (
          <div className={pickerStyle.empty}>
            {packs === null
              ? i18n.t("common:template.loading")
              : i18n.t("owner:packs.empty")}
          </div>
        ) : (
          <ul className={pickerStyle.rows} aria-label={title}>
            {shown.map((pack) => (
              <li key={pack._id} className={pickerStyle.row}>
                <span
                  className={`${pickerStyle.rowLabel} ${pickerStyle.rowGrow}`}
                >
                  {pack.title}
                </span>
                <span className={pickerStyle.rowMeta}>{pack.academyId}</span>
                <span className={pickerStyle.rowActions}>
                  {scope === "global" ? (
                    <>
                      <button
                        type="button"
                        className={pickerStyle.textBtn}
                        disabled={!!busyId}
                        onClick={() => setScope(pack, "school")}
                      >
                        {i18n.t("owner:packs.lower")}
                      </button>
                      <button
                        type="button"
                        className={`${pickerStyle.textBtn} ${pickerStyle.dangerBtn}`}
                        disabled={!!busyId}
                        onClick={() => remove(pack)}
                      >
                        {armedId === pack._id
                          ? i18n.t("common:template.removeConfirm")
                          : i18n.t("common:template.remove")}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className={pickerStyle.outlineBtn}
                      disabled={!!busyId}
                      onClick={() => setScope(pack, "global")}
                    >
                      {i18n.t("owner:packs.raise")}
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  };

  return (
    <section>
      <h3 className={aiStyle.sectionTitle}>{i18n.t("owner:packs.title")}</h3>
      {loadFailed && (
        <div className={pickerStyle.empty} role="alert">
          {i18n.t("common:template.loadFailed")}
          <button type="button" className={pickerStyle.textBtn} onClick={load}>
            {i18n.t("common:template.retry")}
          </button>
        </div>
      )}
      <div className={pickerStyle.packLists}>
        {list("global")}
        {list("school")}
      </div>
    </section>
  );
};

export default GlobalPacks;
