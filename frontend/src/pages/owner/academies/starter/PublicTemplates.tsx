/**
 * @file 소유자의 「공개 템플릿」 관리(#2801, 규칙은 #2818): 모든 학원에 보이는 「전체」 템플릿을 보고 문제가 있으면 지운다.
 * 공개 요청·승인은 없어졌다 — 학원의 사람이 「전체」로 바로 올린다.
 * 고르기 창과 같은 묶음으로 나누어 접어 두고(TemplateGroupCard), 줄마다 작성자·학원 ID·사용 횟수가 보인다.
 * 이름으로 찾는 동안에는 찾은 묶음이 모두 펼쳐진다.
 * 목록은 서버가 정한다(소유자에게는 「전체」만 온다). 「공개 템플릿」 화면(pages/owner/templates)이 그린다.
 *
 * 이름을 누르면 템플릿 창(TemplatePage)이 열려 내용을 미리 보고, 사본을 만들어 고쳐 올린다.
 *
 * 소유자가 직접 추가(#2804): 제목 줄의 「올리기」(템플릿 파일 여럿을 「전체」로)와 「기본 템플릿」(저장소의 기본 템플릿과 맞추기, DefaultsDialog).
 * 결과를 목록 위에 보여 준다. 줄마다 「내려받기」로 파일을 받는다.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import i18n from "i18n";
import Svg from "assets/svg/Svg";
import { PanelButton } from "components/panel/Panel";
import { PageActions } from "components/sideMenu/PageHead";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useTemplateAPI from "hooks/useTemplateAPI";
import { TFileRow, TTemplate, TTemplateGroup } from "types/template";
import {
  FileResult,
  UploadButton,
  useTemplateUpload,
} from "components/template/TemplateUpload";
import DownloadButton from "components/template/DownloadButton";
import {
  groupTemplates,
  searchTemplates,
} from "components/template/templateGroups";
import pickerStyle from "components/template/template.module.scss";
import TemplatePage from "components/template/page/TemplatePage";
import { tabOf } from "components/template/page/shelf";
import DefaultsDialog from "./DefaultsDialog";
import TemplateGroupCard from "./TemplateGroupCard";
import style from "./publicTemplates.module.scss";

const PublicTemplates = () => {
  const TemplateAPI = useTemplateAPI();
  /** null이면 불러오는 중 */
  const [templates, setTemplates] = useState<TTemplate[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  /** 지금 바꾸고 있는 템플릿 */
  const [busyId, setBusyId] = useState<string | null>(null);
  /** 삭제는 한 번 더 눌러야 한다 */
  const [armedId, setArmedId] = useState<string | null>(null);
  /** 기본 템플릿을 맞춘 결과 */
  const [defaults, setDefaults] = useState<TFileRow[] | null>(null);
  /** 지금 열린 창: 기본 템플릿 맞추기 */
  const [matching, setMatching] = useState(false);
  /** 내용을 보고 있는 템플릿 */
  const [opened, setOpened] = useState<TTemplate | null>(null);
  const [keyword, setKeyword] = useState("");
  /** 펼친 묶음. 처음에는 모두 접혀 있다 */
  const [unfolded, setUnfolded] = useState<
    Partial<Record<TTemplateGroup, boolean>>
  >({});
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

  const searching = keyword.trim() !== "";
  const sections = useMemo(
    () => groupTemplates(searchTemplates(templates || [], keyword)),
    [templates, keyword],
  );
  const isOpen = (group: TTemplateGroup) =>
    searching || !!unfolded[group];

  const renderActions = (template: TTemplate) => {
    const armed = armedId === template._id;
    return (
      <>
        <DownloadButton templateId={template._id} disabled={!!busyId} icon />
        {template.can?.remove && (
          <button
            type="button"
            className={`${pickerStyle.textBtn} ${pickerStyle.dangerBtn} ${armed ? "" : pickerStyle.iconBtn}`}
            disabled={!!busyId}
            aria-label={armed ? undefined : i18n.t("common:template.remove")}
            title={armed ? undefined : i18n.t("common:template.remove")}
            onClick={() => remove(template)}
          >
            {armed ? (
              i18n.t("common:template.removeConfirm")
            ) : (
              <Svg type="trash" width="20px" height="20px" />
            )}
          </button>
        )}
      </>
    );
  };

  const emptyText =
    templates === null
      ? i18n.t("common:template.loading")
      : searching
        ? i18n.t("common:template.emptyFiltered")
        : i18n.t("common:template.empty");

  return (
    <section className={style.root}>
      <PageActions count={templates?.length || undefined}>
        <UploadButton
          busy={uploading.busy}
          onFiles={(files) => {
            setDefaults(null);
            uploading.upload(files);
          }}
        />
        <PanelButton disabled={uploading.busy} onClick={() => setMatching(true)}>
          {i18n.t("owner:public.defaults")}
        </PanelButton>
      </PageActions>
      {uploading.rows && (
        <FileResult
          rows={uploading.rows}
          busy={uploading.busy}
          onProceed={uploading.proceed}
          onClose={uploading.clear}
        />
      )}
      {defaults && (
        <FileResult rows={defaults} onClose={() => setDefaults(null)} />
      )}
      {loadFailed && (
        <div className={pickerStyle.empty} role="alert">
          {i18n.t("common:template.loadFailed")}
          <button type="button" className={pickerStyle.textBtn} onClick={load}>
            {i18n.t("common:template.retry")}
          </button>
        </div>
      )}
      {!!templates?.length && (
        <input
          type="search"
          className={pickerStyle.search}
          value={keyword}
          placeholder={i18n.t("common:template.search")}
          aria-label={i18n.t("common:template.search")}
          onChange={(e) => setKeyword(e.target.value)}
        />
      )}
      {sections.length > 0 ? (
        <ul className={style.groups}>
          {sections.map(({ group, items }) => (
            <TemplateGroupCard
              key={group}
              group={group}
              items={items}
              open={isOpen(group)}
              onToggle={() =>
                setUnfolded((prev) => ({ ...prev, [group]: !isOpen(group) }))
              }
              onOpen={setOpened}
              renderActions={renderActions}
            />
          ))}
        </ul>
      ) : (
        !loadFailed && <div className={pickerStyle.empty}>{emptyText}</div>
      )}
      {matching && (
        <DefaultsDialog
          onDone={(rows) => {
            clearUpload();
            setDefaults(rows);
            setMatching(false);
            load();
          }}
          onClose={() => setMatching(false)}
        />
      )}
      {opened && (
        <TemplatePage
          tab={tabOf(opened.kind)}
          templateId={opened._id}
          onClose={() => {
            setOpened(null);
            load();
          }}
        />
      )}
    </section>
  );
};

export default PublicTemplates;
