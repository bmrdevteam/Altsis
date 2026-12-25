/**
 * @file 소유자의 「공개 템플릿」 관리(#2801, 앞 단계 #2798의 「시작 꾸러미」를 종류를 가리지 않게 넓혔다).
 *  - 「전체」: 모든 학원에 보이는 템플릿. 내리거나 지운다.
 *  - 「요청」: 학원이 공개 요청을 한 「우리 학교」 템플릿. 「전체」로 올리거나 거절한다.
 *  - 「학원 꾸러미」: 요청 없이도 올릴 수 있는 「우리 학교」 꾸러미(학원을 추가할 때의 시작 양식).
 * 올리기 전에 서버가 이름 검사를 한다: 본문에 사람 정보가 있으면 그 줄 아래에 보여 주고, 다시 누르면 그대로 올린다.
 * 목록은 서버가 정한다(만든 사람은 오지 않는다). 학원 목록 화면 아래에 놓인다.
 *
 * 소유자가 직접 추가(#2804): 제목 줄의 「올리기」(템플릿 파일 여럿을 「전체」로)와 「기본 템플릿」(저장소의 기본 템플릿 넣기).
 * 둘 다 이미 있는 이름은 건너뛰고, 결과를 제목 줄 아래에 보여 준다. 줄마다 「내려받기」로 파일을 받는다.
 * 소유자가 올린 템플릿은 돌아갈 학원이 없어 「내리기」가 없다.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import i18n from "i18n";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useTemplateAPI from "hooks/useTemplateAPI";
import { OWNER_ACADEMY_ID, TFileRow, TTemplate } from "types/template";
import NameCheckList, { useNameCheck } from "components/template/NameCheck";
import {
  FileResult,
  UploadButton,
  useTemplateUpload,
} from "components/template/TemplateUpload";
import DownloadButton from "components/template/DownloadButton";
import pickerStyle from "components/template/template.module.scss";
import aiStyle from "pages/owner/academies/tab/AISettings/Index.module.scss";

const LISTS = ["global", "requests", "packs"] as const;
type TList = (typeof LISTS)[number];

/** 어느 목록의 줄인지. 요청이 온 꾸러미는 「요청」에 보인다 */
const listOf = (template: TTemplate): TList =>
  template.scope === "global"
    ? "global"
    : template.publishRequestedAt
      ? "requests"
      : "packs";

const PublicTemplates = () => {
  const TemplateAPI = useTemplateAPI();
  /** null이면 불러오는 중 */
  const [templates, setTemplates] = useState<TTemplate[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  /** 지금 바꾸고 있는 템플릿 */
  const [busyId, setBusyId] = useState<string | null>(null);
  /** 삭제는 한 번 더 눌러야 한다 */
  const [armedId, setArmedId] = useState<string | null>(null);
  /** 이름 검사에 걸려 찾은 것을 보여 주고 있는 템플릿 */
  const [checkedId, setCheckedId] = useState<string | null>(null);
  const nameCheck = useNameCheck();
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
      const { templates: found } = await TemplateAPI.RTemplates({ query: {} });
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

  /** 바뀐 줄을 서버가 돌려준 것으로 바꾼다(요청 표시는 응답에 없으면 지워진 것이다). null이면 뺀다 */
  const put = (templateId: string, next: TTemplate | null) =>
    setTemplates((prev) =>
      (prev || []).flatMap((one) =>
        one._id !== templateId
          ? [one]
          : next
            ? [{ ...one, ...next, publishRequestedAt: next.publishRequestedAt }]
            : [],
      ),
    );

  const setScope = (template: TTemplate, scope: "global" | "school") =>
    run(template, async () => {
      // 다른 줄에서 보여 주던 이름 검사 결과는 이 줄의 것이 아니다
      if (checkedId !== template._id) nameCheck.reset();
      setCheckedId(template._id);
      const done = await nameCheck.send((acceptNameCheck) =>
        TemplateAPI.UTemplateScope({
          params: { _id: template._id },
          data: { scope, acceptNameCheck },
        }),
      );
      if (done && alive.current) put(template._id, done.template);
    });

  /** 공개 요청을 거절한다: 학원의 「우리 학교」 템플릿은 그대로 남고 이 목록에서만 빠진다(꾸러미는 「학원 꾸러미」로 간다) */
  const decline = (template: TTemplate) =>
    run(template, async () => {
      const { template: next } = await TemplateAPI.UTemplatePublishRequest({
        params: { _id: template._id },
        data: { requested: false },
      });
      if (alive.current) put(template._id, next.kind === "pack" ? next : null);
    });

  const remove = (template: TTemplate) => {
    if (armedId !== template._id) return setArmedId(template._id);
    return run(template, async () => {
      await TemplateAPI.DTemplate({ params: { _id: template._id } });
      if (alive.current) put(template._id, null);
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

  const actions = (list: TList, template: TTemplate) => {
    const file = (
      <DownloadButton templateId={template._id} disabled={!!busyId} />
    );
    if (list === "global")
      return (
        <>
          {file}
          {template.academyId !== OWNER_ACADEMY_ID &&
            textButton(i18n.t("owner:public.lower"), () =>
              setScope(template, "school"),
            )}
          {textButton(
            armedId === template._id
              ? i18n.t("common:template.removeConfirm")
              : i18n.t("common:template.remove"),
            () => remove(template),
            true,
          )}
        </>
      );
    const stopped = checkedId === template._id && !!nameCheck.found;
    return (
      <>
        {file}
        <button
          type="button"
          className={pickerStyle.outlineBtn}
          disabled={!!busyId}
          onClick={() => setScope(template, "global")}
        >
          {stopped
            ? i18n.t("common:template.nameCheck.proceed")
            : i18n.t("owner:public.raise")}
        </button>
        {list === "requests" &&
          textButton(i18n.t("owner:public.decline"), () => decline(template))}
      </>
    );
  };

  const renderList = (list: TList) => {
    const shown = (templates || []).filter((one) => listOf(one) === list);
    const title = i18n.t(`owner:public.${list}`);
    return (
      <div key={list} className={aiStyle.card}>
        <div className={pickerStyle.fieldLabel}>{title}</div>
        {shown.length === 0 ? (
          <div className={pickerStyle.empty}>
            {templates === null
              ? i18n.t("common:template.loading")
              : i18n.t("common:template.empty")}
          </div>
        ) : (
          <ul className={pickerStyle.rows} aria-label={title}>
            {shown.map((template) => (
              <li key={template._id}>
                <div className={pickerStyle.row}>
                  <span
                    className={`${pickerStyle.rowLabel} ${pickerStyle.rowGrow}`}
                  >
                    {template.title}
                  </span>
                  <span className={pickerStyle.rowMeta}>
                    {[
                      i18n.t(`common:template.kind.${template.kind}`),
                      template.academyId,
                      template.locale?.toUpperCase(),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                  <span className={pickerStyle.rowActions}>
                    {actions(list, template)}
                  </span>
                </div>
                {checkedId === template._id && nameCheck.found && (
                  <NameCheckList check={nameCheck.found} />
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  };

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
      <div className={pickerStyle.packLists}>{LISTS.map(renderList)}</div>
    </section>
  );
};

export default PublicTemplates;
