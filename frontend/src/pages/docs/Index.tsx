import i18n from "i18n";
import Svg from "assets/svg/Svg";
import Loading from "components/loading/Loading";
import Select from "components/select/Select";
import { useAuth } from "contexts/authContext";
import EditorParser from "editor/EditorParser";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import useDocIssueAPI from "hooks/useDocIssueAPI";
import useRegisterAlterDocsReview from "hooks/useRegisterAlterDocsReview";
import _ from "lodash";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import style from "style/pages/docs/docs.module.scss";
import { readIssueSettings } from "types/docIssues";
import { TRegistration } from "types/registrations";
import { gradeLabel } from "utils/gradeLabel";
import { isSchoolManager } from "utils/schoolManager";
import ApprovalList from "./ApprovalList";
import FormIssuePopup from "pages/admin/forms/FormIssuePopup";
import DocFormSelector from "./DocFormSelector";
import { docTabsFor, TDocTab } from "./docTabs";
import { Seg } from "./docUi";
import docStyle from "./docIssue.module.scss";
import IssueList from "./IssueList";
import RequestSheet from "./RequestSheet";
import StudentPicker from "./StudentPicker";

const getStorageKey = (schoolId: string) => `docsSelectedForms_${schoolId}`;

const getSelectedFormIds = (schoolId: string): string[] => {
  try {
    const stored = window.localStorage.getItem(getStorageKey(schoolId));
    if (stored) {
      return JSON.parse(stored);
    }
  } catch {
    return [];
  }
  return [];
};

const saveSelectedFormIds = (schoolId: string, ids: string[]) => {
  window.localStorage.setItem(getStorageKey(schoolId), JSON.stringify(ids));
};

function Docs() {
  const { FormAPI } = useAPIv2();
  const docApi = useDocIssueAPI();
  const { currentSchool, currentSeason, currentRegistration, currentUser } = useAuth();
  const location = useLocation();
  const isStudent = currentRegistration?.role === "student";
  // 학부모는 자녀의 문서를 보기만 한다(#2363). 자녀는 학기 등록 명단으로 온다(학부모에게는 자녀 등록만 내려온다).
  const isParent = currentRegistration?.role === "parent";
  const staff = !isStudent && !isParent;
  const manager = isSchoolManager(currentUser, currentSchool?.school);

  const [loading, setLoading] = useState<boolean>(true);
  const [formData, setFormData] = useState<any>();
  const [printForms, setPrintForms] = useState<any[]>([]);
  const [liveData, setLiveData] = useState<any>();
  const [liveLoading, setLiveLoading] = useState(false);
  /* not users but registrations */
  const [users, setUsers] = useState<TRegistration[]>([]);
  const [selectorPopupActive, setSelectorPopupActive] = useState<boolean>(false);
  const [selectedFormIds, setSelectedFormIds] = useState<string[]>([]);
  const [selectedStudentLabel, setSelectedStudentLabel] = useState<string>("");
  const [rid, setRid] = useState<string>(isStudent ? currentRegistration?._id || "" : "");
  const [tab, setTab] = useState<TDocTab>(() => {
    const wanted = (location.state as { docTab?: TDocTab } | null)?.docTab;
    if (wanted) return wanted;
    return staff ? "live" : "issued";
  });
  const [approvalCount, setApprovalCount] = useState(0);
  const [refreshKey, setRefreshKey] = useState(0);
  const [requestOpen, setRequestOpen] = useState(false);
  const [issueSetupOpen, setIssueSetupOpen] = useState(false);
  const filled = useRef<Record<string, string>>({});

  const settings = useMemo(() => readIssueSettings(formData?.issue), [formData]);
  const tabs = docTabsFor(staff, settings);
  const shownTab: TDocTab = tabs.includes(tab) ? tab : tabs[0];

  useRegisterAlterDocsReview({
    // 학생을 고르기 전에도 등록한다(학생이 없으면 훅이 '아직 고르지 않음'을 알린다).
    enabled: staff && !!formData && shownTab === "live",
    studentCount: users.length,
    label: formData?.title || "문서 점검",
    formTitle: formData?.title,
    studentLabel: selectedStudentLabel,
    getFormData: () => formData as any,
    getDbData: () => liveData as any,
  });

  useEffect(() => {
    // 학기 등록 목록의 학생(예전 화면과 같은 출처). 학기 등록 꼴이 TRegistration보다 짧아 그대로 넘긴다.
    const registrations: any[] = isStudent
      ? []
      : (currentSeason?.registrations || []).filter((reg: any) => reg.role === "student");
    setUsers(_.sortBy(registrations, ["grade", "userName"]) as TRegistration[]);
    if (isParent && registrations.length === 1) setRid(registrations[0]._id);

    FormAPI.RForms({ query: { type: "print", archived: false } })
      .then(async ({ forms }) => {
        setPrintForms(forms);
        const storedIds = getSelectedFormIds(currentSchool.schoolId);
        const validIds = storedIds.filter((id: string) => forms.some((f: any) => f._id === id));
        setSelectedFormIds(validIds);
        if (validIds.length !== storedIds.length) {
          saveSelectedFormIds(currentSchool.schoolId, validIds);
        }
        if (forms.length > 0) {
          const { form } = await FormAPI.RForm({ params: { _id: validIds[0] || forms[0]._id } });
          setFormData(form);
        }
      })
      .catch(ALERT_ERROR)
      .finally(() => setLoading(false));
    if (staff && currentSchool?.school) {
      docApi
        .RDocRequests({ view: "todo", school: currentSchool.school })
        .then((list) => setApprovalCount(list.length))
        .catch(() => setApprovalCount(0));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 실시간 자료: 서버가 보는 사람 권한으로 만든 자료(/docs/data)
  useEffect(() => {
    setLiveData(undefined);
    filled.current = {};
    if (shownTab !== "live" || !formData?._id || !rid) return;
    let cancelled = false;
    setLiveLoading(true);
    docApi
      .RDocData({ form: formData._id, registration: rid })
      .then((dbData) => !cancelled && setLiveData(dbData))
      .catch(ALERT_ERROR)
      .finally(() => !cancelled && setLiveLoading(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shownTab, formData?._id, rid, refreshKey]);

  const displayForms =
    selectedFormIds.length > 0 ? printForms.filter((f: any) => selectedFormIds.includes(f._id)) : printForms;

  const loadForm = (id: string) =>
    FormAPI.RForm({ params: { _id: id } })
      .then(({ form }) => setFormData(form))
      .catch(ALERT_ERROR);

  const handleSelectionChange = (ids: string[]) => {
    setSelectedFormIds(ids);
    saveSelectedFormIds(currentSchool.schoolId, ids);
    if (ids.length > 0 && formData?._id && !ids.includes(formData._id)) {
      const first = printForms.find((f: any) => ids.includes(f._id));
      if (first) loadForm(first._id);
    }
  };

  const issueNow = async () => {
    if (!formData?._id || !rid) return;
    if (!window.confirm(i18n.t("pages:docs.issueConfirm", { student: selectedStudentLabel || i18n.t("pages:docs.thisStudent"), title: formData.title }))) return;
    try {
      await docApi.CDocIssues({ form: formData._id, registrations: [rid], filled: { ...filled.current } });
      setTab("issued");
      setRefreshKey((k) => k + 1);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const tabNames: Record<TDocTab, string> = {
    issued: i18n.t("pages:docs.tab.issued"),
    live: i18n.t("pages:docs.tab.live"),
    appr: approvalCount ? i18n.t("pages:docs.tab.apprN", { n: approvalCount }) : i18n.t("pages:docs.tab.appr"),
  };
  const onPaper = shownTab !== "appr";
  const canRequest = settings.request && !!rid && onPaper && !isParent;
  const canIssue = staff && settings.direct && !!rid && shownTab === "live";
  // 학교 관리자는 이 화면에서 발급 설정을 켜고 끄고 고친다(켠 뒤에도 단추가 남아야 다시 바꿀 수 있다, #2370).
  const canSetUp = manager && !!formData?._id && onPaper;

  const body = () => {
    if (loading) return <Loading height={"calc(100vh - 55px)"} />;
    if (shownTab === "appr") {
      return <ApprovalList school={currentSchool.school} paperClassName={style.paper} onCount={setApprovalCount} />;
    }
    if (printForms.length === 0) return <div className={docStyle.empty}>{i18n.t("pages:docs.noDocs")}</div>;
    if (!rid) return <div className={docStyle.empty}>{i18n.t("pages:docs.pickStudent")}</div>;
    if (shownTab === "issued") {
      return formData?._id ? (
        <IssueList
          formId={formData._id}
          registration={rid}
          staff={staff}
          manager={manager}
          canReissue={manager || settings.direct}
          me={currentUser?.userId || ""}
          refreshKey={refreshKey}
          paperClassName={style.paper}
        />
      ) : null;
    }
    if (liveLoading) return <Loading height={"calc(100vh - 55px)"} />;
    return (
      <div className={style.paper}>
        <EditorParser
          auth={staff ? "edit" : "view"}
          data={formData}
          dbData={liveData}
          defaultValues={filled.current}
          onChange={(values) => {
            filled.current = { ...values };
          }}
          type="archive"
        />
      </div>
    );
  };

  // 발급본·결재는 왼쪽 목록·오른쪽 문서로 나눠 각자 스크롤한다. 그 밖에는 화면이 통째로 내려간다.
  const split = shownTab === "appr" || (shownTab === "issued" && !!rid && !!formData?._id && printForms.length > 0);

  return (
    <>
      <div className={style.page}>
        {/* 위: 고르기(학생·양식·보기)와 실행 단추. 문서를 내려 읽어도 제자리에 있다. */}
        <div className={style.top}>
          <div className={style.head}>
            {!onPaper && <b className={style.headTitle}>{i18n.t("pages:docs.toApprove", { n: approvalCount })}</b>}
            {(staff || isParent) && onPaper && (
              <div className={style.pick}>
                <span className={style.label}>{i18n.t("pages:docs.student")}</span>
                <StudentPicker
                  students={users}
                  schoolId={currentSchool.schoolId}
                  onSelect={({ rid: nextRid, uid }) => {
                    const student = users.find(
                      (u) => u._id === nextRid || u.user === uid,
                    );
                    setSelectedStudentLabel(
                      [
                        student?.userName,
                        gradeLabel(student?.grade),
                        student?.userId,
                      ]
                        .filter(Boolean)
                        .join(" · "),
                    );
                    setRid(nextRid);
                  }}
                />
              </div>
            )}
            {onPaper && (
              <div className={style.pick}>
                <span className={style.label}>{i18n.t("pages:docs.form")}</span>
                <div className={style.formPick}>
                  <Select
                    style={{ borderRadius: "4px" }}
                    selectedValue={formData?._id}
                    options={displayForms.map((val: any) => ({
                      text: val.title,
                      value: val._id,
                    }))}
                    onChange={(val: string) => loadForm(val)}
                  />
                </div>
              </div>
            )}
            {tabs.length > 1 && (
              <div className={style.viewTabs}>
                <Seg
                  label={i18n.t("pages:docs.view")}
                  value={shownTab}
                  options={tabs.map(
                    (t) => [t, tabNames[t]] as [TDocTab, string],
                  )}
                  onChange={setTab}
                />
              </div>
            )}
          </div>
          {onPaper && (
            <div className={style.actions}>
              <button
                type="button"
                className={style.actBtn}
                disabled={!rid}
                onClick={() => window.print()}
              >
                <Svg type={"print"} />
                <span>{i18n.t("pages:docs.print")}</span>
              </button>
              <button
                type="button"
                className={style.actBtn}
                onClick={() => setSelectorPopupActive(true)}
              >
                <Svg type={"settings"} />
                <span>{i18n.t("pages:docs.manage")}</span>
              </button>
              {canSetUp && (
                <button
                  type="button"
                  className={style.actBtn}
                  onClick={() => setIssueSetupOpen(true)}
                >
                  {i18n.t("pages:docs.issueSettings")}
                </button>
              )}
              <span className={style.barSpace} />
              {canRequest && (
                <button
                  type="button"
                  className={`${style.actBtn} ${canIssue ? "" : style.actPrimary}`}
                  onClick={() => setRequestOpen(true)}
                >
                  {i18n.t("pages:docs.request")}
                </button>
              )}
              {canIssue && (
                <button
                  type="button"
                  className={`${style.actBtn} ${style.actPrimary}`}
                  onClick={issueNow}
                >
                  {i18n.t("pages:docs.issue")}
                </button>
              )}
            </div>
          )}
        </div>

        <div className={`${style.section} ${split ? style.sectionSplit : ""}`}>
          {body()}
        </div>
      </div>

      {selectorPopupActive && (
        <DocFormSelector
          forms={printForms}
          selectedIds={selectedFormIds}
          onSelectionChange={handleSelectionChange}
          setState={setSelectorPopupActive}
        />
      )}

      {issueSetupOpen && formData && (
        <FormIssuePopup
          form={formData}
          setState={setIssueSetupOpen}
          onUpdate={() => loadForm(formData._id)}
        />
      )}

      {requestOpen && formData && (
        <RequestSheet
          form={formData}
          settings={settings}
          registration={rid}
          school={currentSchool.school}
          targetLabel={staff ? selectedStudentLabel : undefined}
          onClose={() => setRequestOpen(false)}
          onSent={() => {
            setRequestOpen(false);
            setTab("issued");
            setRefreshKey((k) => k + 1);
          }}
        />
      )}
    </>
  );
}

export default Docs;
