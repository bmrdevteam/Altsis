import i18n from "i18n";
import { useAuth } from "contexts/authContext";
import { skipForAlter } from "utils/archiveKeptFromAi";
import { isSchoolManager } from "utils/schoolManager";
import _ from "lodash";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useParams } from "react-router-dom";
import { useAppNavigate } from "hooks/useAppNavigate";
import style from "style/pages/archive.module.scss";
import Table from "components/tableV2/Table";
import Popup from "components/popup/Popup";
import { PanelButton } from "components/panel/Panel";
import EnrollFilterBar from "pages/courses/EnrollFilterBar";
import Svg from "assets/svg/Svg";

import ArrayView from "./tab/ArrayView";
import ObjectView from "./tab/ObjectView";
import Loading from "components/loading/Loading";
import { TSeasonRegistration } from "types/seasons";
import { teacherArchiveAccess } from "types/schools";
import { useArchiveListFilter } from "./useArchiveListFilter";
import matchesStudentKeyword from "./matchesStudentKeyword";
import { archiveAccess, ArchiveGoneNotice } from "./archiveAccess";
import {
  linkedRegistrationIds,
  loadSelectedRegistrationIds,
  saveSelectedRegistrationIds,
} from "./selectedRegistrationsStorage";

const ArchiveField = () => {
  const { pid: _pid } = useParams(); // archive label ex) 인적 사항
  const { currentUser, currentSchool, currentRegistration, currentSeason } =
    useAuth();
  const navigate = useAppNavigate();
  const { search } = useLocation();

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [gone, setGone] = useState("");
  const [pid, setPid] = useState<string>();

  const [registrationList, setRegistrationList] = useState<any[]>([]);
  const [selectedRegistrationList, setSelectedRegistrationList] = useState<
    any[]
  >([]);
  const registrationListRef = useRef<any>([]);

  const [selectPopupAtcive, setSelectPopupActive] = useState<boolean>(false);
  const [toolbarSlot, setToolbarSlot] = useState<HTMLElement | null>(null);
  const [popupKeyword, setPopupKeyword] = useState("");
  const [selectedGrades, setSelectedGrades] = useState<Set<string>>(
    () => new Set()
  );

  function formArchive() {
    return (
      currentSchool.formArchive?.filter((val: any) => {
        return val.label === _pid;
      })[0] ?? { authTeacher: "undefined", fields: [], dataType: "array" }
    );
  }

  const archiveForm = formArchive();
  const isManager = isSchoolManager(currentUser, currentSchool?._id);
  // 교사 권한은 범위(모든 학생/담당 학생)로 본다. 「보기만」 권한도 같은 범위의 학생을 보여 준다.
  const teacherScope = teacherArchiveAccess(archiveForm.authTeacher).scope;
  const seesAllStudents = (isManager && archiveForm.authManager === "viewAndEdit") || teacherScope === "all";
  const keptFromAi = currentSchool.formArchive?.some((item) => item.label === _pid && item.keepFromAi === true) ?? false;
  const {
    keyword,
    setKeyword,
    fieldLabels,
    columnOptions,
    effectiveVisibleColumns,
    handleColumnToggle,
    handleShowAll,
    handleFilterReset,
  } = useArchiveListFilter({
    storageKey: `archive.${_pid ?? ""}`,
    fields: archiveForm.fields,
  });

  useEffect(() => {
    if (!isLoading && currentRegistration?.role && currentSeason?._id && _pid) {
      setIsLoading(true);
    }
  }, [currentRegistration, currentSeason, _pid, search]);

  useEffect(() => {
    if (isLoading) {
      const isTeacher = currentRegistration?.role === "teacher";
      const access = archiveAccess({ school: currentSchool, label: _pid, isManager, isTeacher });
      setGone(access.kind === "trashed" ? access.message : "");
      // 휴지통 양식은 화면에 머물며 알림(#1379), 그 밖에 못 여는 양식만 경고 뒤 나감
      if (access.kind === "trashed") return setIsLoading(false);
      if (access.kind !== "ok") {
        alert(access.message);
        return navigate("/", { replace: true });
      }

      let newRegistrationList: (TSeasonRegistration & {
        tableRowChecked?: boolean;
      })[] = [];
      let newSelectedRegistrationList: TSeasonRegistration[] = [];

      if (seesAllStudents) {
        /* 1. 관리자 권한이 있거나 모든 학생 권한이 있는 양식인 경우 */
        newRegistrationList = currentSeason.registrations.filter(
          (reg) => reg.role === "student"
        );
      } else if (teacherScope === "mine") {
        /* 2. 선생님이 담당 학생만 볼 수 있는 양식인 경우 */
        newRegistrationList = currentSeason.registrations.filter(
          (reg) =>
            reg.role === "student" &&
            (reg?.teacher === currentUser._id ||
              reg?.subTeacher === currentUser._id)
        );
      } else {
        alert(i18n.t("pages:archive.badForm"));
        return navigate("/", { replace: true });
      }

      const seasonId = String(currentSeason?._id ?? "");
      const persistedIds = loadSelectedRegistrationIds(seasonId);
      const idsToRestore = new Set<string>([
        ...persistedIds,
        ...linkedRegistrationIds(search),
        ...selectedRegistrationList.map((r) => String(r._id)),
      ]);

      for (let reg of newRegistrationList) {
        if (idsToRestore.has(String(reg._id))) {
          reg.tableRowChecked = true;
          newSelectedRegistrationList.push(reg);
        }
      }

      setPid(_pid);
      setRegistrationList(newRegistrationList);
      registrationListRef.current = newRegistrationList;
      setSelectedRegistrationList(newSelectedRegistrationList);
      saveSelectedRegistrationIds(
        seasonId,
        newSelectedRegistrationList.map((r) => String(r._id))
      );
      setIsLoading(false);
    }
  }, [isLoading]);

  const gradeOptions = useMemo(() => {
    const grades = _.uniq(
      registrationList.map((reg) => reg.grade).filter((g) => !!g)
    ) as string[];
    return grades.map((grade) => ({ key: grade, text: grade }));
  }, [registrationList]);

  const allGradeKeys = useMemo(
    () => gradeOptions.map((c) => c.key),
    [gradeOptions]
  );

  const effectiveSelectedGrades = useMemo(() => {
    if (allGradeKeys.length === 0) return new Set<string>();
    if (selectedGrades.size === 0) return new Set(allGradeKeys);
    const next = new Set(
      Array.from(selectedGrades).filter((k) => allGradeKeys.includes(k))
    );
    return next.size > 0 ? next : new Set(allGradeKeys);
  }, [selectedGrades, allGradeKeys]);

  const filteredRegistrations = useMemo(() => {
    const q = popupKeyword.trim().toLowerCase();
    const allGradesSelected =
      allGradeKeys.length > 0 &&
      allGradeKeys.every((k) => effectiveSelectedGrades.has(k));

    return registrationListRef.current.filter((reg: any) => {
      if (!allGradesSelected && !effectiveSelectedGrades.has(reg.grade)) {
        return false;
      }
      return matchesStudentKeyword(reg, q);
    });
  }, [
    popupKeyword,
    effectiveSelectedGrades,
    allGradeKeys,
    registrationList,
    selectPopupAtcive,
  ]);

  const emptyPickTitle = i18n.t(
    registrationList.length > 0 ? "pages:docs.noResults" : seesAllStudents ? "pages:archive.noStudents" : "pages:archive.noMyStudents"
  );

  const openSelectPopup = () => {
    setPopupKeyword("");
    setSelectedGrades(new Set());
    setSelectPopupActive(true);
  };

  const handleGradeToggle = (key: string) => {
    setSelectedGrades((prev) => {
      const base =
        prev.size === 0 ? new Set(allGradeKeys) : new Set(prev);
      if (base.has(key)) base.delete(key);
      else base.add(key);
      return base.size === 0 ? new Set(allGradeKeys) : base;
    });
  };

  const handleShowAllGrades = () => {
    setSelectedGrades(new Set(allGradeKeys));
  };

  const handlePopupFilterReset = () => {
    setPopupKeyword("");
    setSelectedGrades(new Set(allGradeKeys));
  };

  const syncChecksFromFiltered = (filteredRows: any[]) => {
    const checkedById = new Map(
      filteredRows.map((row) => [row._id, !!row.tableRowChecked])
    );
    registrationListRef.current = registrationListRef.current.map(
      (reg: any) => {
        if (!checkedById.has(reg._id)) return reg;
        return { ...reg, tableRowChecked: checkedById.get(reg._id) };
      }
    );
  };

  const commitSelectedRegistrationList = (next: any[]) => {
    setSelectedRegistrationList(next);
    const seasonId = String(currentSeason?._id ?? "");
    saveSelectedRegistrationIds(
      seasonId,
      next.map((r) => String(r._id))
    );
  };

  const removeSelectedStudent = (idx: number) => {
    const registration = selectedRegistrationList[idx];
    if (!registration) return;
    const next = selectedRegistrationList.filter((_, i) => i !== idx);
    commitSelectedRegistrationList(next);
    const reg = _.find(registrationListRef.current, {
      _id: registration._id,
    });
    if (reg) reg.tableRowChecked = false;
  };

  const selectedStudents = () => {
    if (selectedRegistrationList.length === 0) {
      return (
        <button
          type="button"
          className={style.student_select_cta}
          onClick={openSelectPopup}
        >
          <Svg type="userPlus" width="16px" height="16px" />
          {i18n.t("pages:archive.pickStudents")}
        </button>
      );
    }
    return (
      <>
        <button
          type="button"
          className={style.student_summary_chip}
          onClick={openSelectPopup}
        >
          {i18n.t(selectedRegistrationList.length === 1 ? "pages:archive.studentsChangeOne" : "pages:archive.studentsChangeMany", { n: selectedRegistrationList.length })}
        </button>
        {selectedRegistrationList.map((registration: any, idx: number) => (
          <span className={style.student_name_chip} key={registration._id}>
            {registration.userName}
            <button
              type="button"
              className={style.student_name_chip_remove}
              aria-label={i18n.t("pages:archive.removeOf", { name: registration.userName })}
              onClick={() => removeSelectedStudent(idx)}
            >
              <Svg type="x" width="12px" height="12px" />
            </button>
          </span>
        ))}
      </>
    );
  };

  const isObjectType = archiveForm.dataType === "object";
  if (gone && !isLoading) return <ArchiveGoneNotice title={_pid} message={gone} />;

  return !isLoading ? (
    <>
      <div className={style.section} {...skipForAlter(keptFromAi)}>
        <div className={style.title_row}>
          <div className={style.title}>{pid}</div>
          <div className={style.title_slot} ref={setToolbarSlot} />
        </div>

        <EnrollFilterBar
          keyword={keyword}
          columns={columnOptions}
          visibleKeys={effectiveVisibleColumns}
          onToggleColumn={handleColumnToggle}
          onShowAll={handleShowAll}
          onReset={handleFilterReset}
          totalCount={selectedRegistrationList.length}
          ariaLabel={i18n.t("pages:archive.listViewSettings")}
        />

        {isObjectType && (
          <div className={style.search_wrap}>
            <span className={style.search_icon} aria-hidden>
              <Svg type="search" width="16px" height="16px" />
            </span>
            <input
              className={style.search_external}
              type="search"
              placeholder={i18n.t("pages:archive.searchNameField")}
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              aria-label={i18n.t("pages:archive.search")}
            />
          </div>
        )}

        <div className={style.student_select_container}>
          <div className={style.student_select_row}>{selectedStudents()}</div>
        </div>

        {!isLoading &&
          pid &&
          (isObjectType ? (
            <ObjectView
              pid={pid}
              registrationList={selectedRegistrationList}
              keyword={keyword}
              visibleKeys={effectiveVisibleColumns}
              fieldLabels={fieldLabels}
              toolbarSlot={toolbarSlot}
            />
          ) : (
            <ArrayView
              pid={pid}
              registrationList={selectedRegistrationList}
              keyword={keyword}
              onSearchChange={setKeyword}
              visibleKeys={effectiveVisibleColumns}
              fieldLabels={fieldLabels}
              toolbarSlot={toolbarSlot}
            />
          ))}
      </div>
      {selectPopupAtcive && (
        <Popup
          setState={setSelectPopupActive}
          title={i18n.t("pages:archive.pickStudents")}
          closeBtn
          contentScroll
          headActions={
            <PanelButton
              kind="primary"
              disabled={registrationList.length === 0}
              onClick={() => {
                commitSelectedRegistrationList(
                  _.filter(registrationListRef.current, {
                    tableRowChecked: true,
                  })
                );
                setSelectPopupActive(false);
              }}
            >
              {i18n.t("pages:archive.select")}
            </PanelButton>
          }
        >
          <EnrollFilterBar
            keyword={popupKeyword}
            columns={gradeOptions}
            visibleKeys={effectiveSelectedGrades}
            onToggleColumn={handleGradeToggle}
            onShowAll={handleShowAllGrades}
            onReset={handlePopupFilterReset}
            totalCount={registrationList.length}
            ariaLabel={i18n.t("pages:archive.gradeFilter")}
          />
          <Table
            data={filteredRegistrations}
            type="object-array"
            control
            defaultPageBy={50}
            searchValue={popupKeyword}
            onSearchChange={setPopupKeyword}
            searchPlaceholder={i18n.t("pages:archive.searchStudent")}
            emptyState={{ title: emptyPickTitle, noResultTitle: () => emptyPickTitle }}
            onChange={(value: any[]) => {
              syncChecksFromFiltered(value);
            }}
            header={[
              {
                text: "checkbox",
                key: "",
                type: "checkbox",
                width: "48px",
              },
              {
                text: i18n.t("pages:archive.col.grade"),
                key: "grade",
                type: "text",
                textAlign: "center",
                whiteSpace: "pre",
              },
              {
                text: i18n.t("pages:archive.col.name"),
                key: "userName",
                type: "text",
                textAlign: "center",
                whiteSpace: "pre",
              },
              {
                text: "ID",
                key: "userId",
                type: "text",
                textAlign: "center",
                whiteSpace: "pre",
              },

              {
                text: i18n.t("pages:archive.col.group"),
                key: "group",
                type: "text",
                textAlign: "center",
              },
              {
                text: i18n.t("pages:archive.col.teacher"),
                key: "teacherName",
                type: "text",
                textAlign: "center",
              },
              {
                text: i18n.t("pages:archive.col.subTeacher"),
                key: "subTeacherName",
                type: "text",
                textAlign: "center",
              },
            ]}
          />
        </Popup>
      )}
    </>
  ) : (
    <Loading height={"calc(100vh - 55px)"} />
  );
};

export default ArchiveField;
