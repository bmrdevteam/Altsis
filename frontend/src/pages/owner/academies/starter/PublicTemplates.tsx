/**
 * @file 소유자의 「공개 템플릿」 관리(#2801, 규칙은 #2818): 모든 학원에 보이는 「전체」 템플릿을 보고 문제가 있으면 지운다.
 * 공개 요청·승인은 없어졌다 — 학원의 사람이 「전체」로 바로 올린다. 줄마다 종류·작성자·학원 ID·언어가 보인다.
 * 목록은 서버가 정한다(소유자에게는 「전체」만 온다). 학원 목록 화면 아래에 놓인다.
 *
 * 소유자가 직접 추가(#2804): 제목 줄의 「올리기」(템플릿 파일 여럿을 「전체」로)와 「기본 템플릿」(저장소의 기본 템플릿 넣기).
 * 둘 다 이미 있는 이름은 건너뛰고, 결과를 제목 줄 아래에 보여 준다. 줄마다 「내려받기」로 파일을 받는다.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import i18n from "i18n";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useTemplateAPI from "hooks/useTemplateAPI";
import { TFileRow, TTemplate } from "types/template";
import {
  FileResult,
  UploadButton,
  useTemplateUpload,
} from "components/template/TemplateUpload";
import DownloadButton from "components/template/DownloadButton";
import pickerStyle from "components/template/template.module.scss";
import aiStyle from "pages/owner/academies/tab/AISettings/Index.module.scss";

const PublicTemplates = () => {
  const TemplateAPI = useTemplateAPI();
  /** null이면 불러오는 중 */
  const [templates, setTemplates] = useState<TTemplate[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  /** 지금 바꾸고 있는 템플릿 */
  const [busyId, setBusyId] = useState<string | null>(null);
  /** 삭제는 한 번 더 눌러야 한다 */
  const [armedId, setArmedId] = useState<string | null>(null);
  /** 기본 템플릿을 넣은 결과. 넣는 중이면 "busy" */
  const [defaults, setDefaults] = useState<TFileRow[] | "busy" | null>(null);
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
      const { templates: found } = await TemplateAPI.RTemplates({
        query: { scope: "global" },
      });
      if (alive.current) setTemplates(found);
    } catch (err) {
      if (!alive.current) return;
      setTemplates([]);
      setLoadFailed(true);
    }
  }, [TemplateAPI]);

  useEffect(() => {
    load();
  }, [load]);

  const uploading = useTemplateUpload({ onAdded: load });
  const clearUpload = uploading.clear;

  const addDefaults = async () => {
    if (defaults === "busy") return;
    setDefaults("busy");
    clearUpload();
    try {
      const { result } = await TemplateAPI.CDefaultTemplates();
      if (!alive.current) return;
      setDefaults(
        result.items.map((item) => ({
          key: item.file,
          name: item.title || item.file,
          status: item.status,
        })),
      );
      if (result.items.some((item) => item.status === "done")) load();
    } catch (err) {
      if (alive.current) setDefaults(null);
      ALERT_ERROR(err);
    }
  };

  const run = async (template: TTemplate, work: () => Promise<void>) => {
    if (busyId) return;
    setBusyId(template._id);
    setArmedId(null);
    try {
      await work();
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      if (alive.current) setBusyId(null);
    }
  };

  const remove = (template: TTemplate) => {
    if (armedId !== template._id) return setArmedId(template._id);
    return run(template, async () => {
      await TemplateAPI.DTemplate({ params: { _id: template._id } });
      if (alive.current)
        setTemplates((prev) =>
          (prev || []).filter((one) => one._id !== template._id),
        );
    });
  };

  const textButton = (label: string, onClick: () => void, danger = false) => (
    <button
      type="button"
      className={`${pickerStyle.textBtn} ${danger ? pickerStyle.dangerBtn : ""}`}
      disabled={!!busyId}
      onClick={onClick}
    >
      {label}
    </button>
  );

  const title = i18n.t("owner:public.global");
  const renderList = () => (
    <div className={aiStyle.card}>
      <div className={pickerStyle.fieldLabel}>{title}</div>
      {!templates || templates.length === 0 ? (
        <div className={pickerStyle.empty}>
          {templates === null
            ? i18n.t("common:template.loading")
            : i18n.t("common:template.empty")}
        </div>
      ) : (
        <ul className={pickerStyle.rows} aria-label={title}>
          {templates.map((template) => (
            <li key={template._id} className={pickerStyle.row}>
              <span
                className={`${pickerStyle.rowLabel} ${pickerStyle.rowGrow}`}
              >
                {template.title}
              </span>
              <span className={pickerStyle.rowMeta}>
                {[
                  i18n.t(`common:template.kind.${template.kind}`),
                  template.createdByName,
                  template.academyId,
                  template.locale?.toUpperCase(),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
              <span className={pickerStyle.rowActions}>
                <DownloadButton templateId={template._id} disabled={!!busyId} />
                {template.can?.remove &&
                  textButton(
                    armedId === template._id
                      ? i18n.t("common:template.removeConfirm")
                      : i18n.t("common:template.remove"),
                    () => remove(template),
                    true,
                  )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  return (
    <section>
      <div className={pickerStyle.sectionHead}>
        <h3 className={aiStyle.sectionTitle}>{i18n.t("owner:public.title")}</h3>
        <span className={pickerStyle.rowActions}>
          <UploadButton
            busy={uploading.busy}
            disabled={defaults === "busy"}
            onFiles={(files) => {
              setDefaults(null);
              uploading.upload(files);
            }}
          />
          <button
            type="button"
            className={pickerStyle.outlineBtn}
            disabled={defaults === "busy" || uploading.busy}
            onClick={addDefaults}
          >
            {i18n.t("owner:public.defaults")}
          </button>
        </span>
      </div>
      {uploading.rows && (
        <FileResult
          rows={uploading.rows}
          busy={uploading.busy}
          onProceed={uploading.proceed}
        />
      )}
      {Array.isArray(defaults) && <FileResult rows={defaults} hideDone />}
      {loadFailed && (
        <div className={pickerStyle.empty} role="alert">
          {i18n.t("common:template.loadFailed")}
          <button type="button" className={pickerStyle.textBtn} onClick={load}>
            {i18n.t("common:template.retry")}
          </button>
        </div>
      )}
      {renderList()}
    </section>
  );
};

export default PublicTemplates;
