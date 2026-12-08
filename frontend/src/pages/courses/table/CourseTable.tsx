import Table, { TTableHeader } from "components/tableV2/Table";
import { ReactNode, useEffect, useMemo, useState } from "react";
import { useTheme } from "contexts/themeContext";
import { useAppNavigate } from "hooks/useAppNavigate";
import { useAuth } from "contexts/authContext";

import { defaultHeaderList } from "./defaultHeaderList";
import { structureCourseRows } from "./structureCourseRows";

import ViewPopup from "../view/ViewPopup";
import StatusPopup from "../view/StatusPopup";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import {
  courseTodosCacheKey,
  invalidateCourseTodosCache,
} from "../courseTodosCache";
import badgeStyle from "../courseTodoBadge.module.scss";
import { courseColorStyle } from "../view/CourseCoverImage";
import { isCourseFull } from "../courseListStats";
import modernStyle from "./courseTableModern.module.scss";

const SUCCESS_MESSAGE = "완료되었습니다.";

type Props = {
  defaultPageBy?: 0 | 10 | 50 | 100 | 200;
  data: any[];
  isMentor?: boolean;
  setIsLoading?: (val: boolean) => void;
  subjectLabels: string[];
  preHeaderList?: TTableHeader[];
  postHeaderList?: TTableHeader[];
  showStatus?: boolean;
  onClickDetail?: (e: any) => void;
  /** Hide Table built-in search while keeping pagination controls */
  hideSearch?: boolean;
  /** 외부 검색(부모 필터) — 테이블 헤더에 표시 */
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  /** Extra controls next to the table search (new design style) */
  controlExtra?: ReactNode;
  /** When set, only these data column keys are shown (preHeader always kept) */
  visibleKeys?: Set<string>;
  /** syllabusId → 「평가」 칩 라벨. 승인은 상태 열 담당 */
  evaluationBySyllabusId?: Record<string, "없음" | "대기" | "평가중" | "완료">;
};

/* ─── 새 디자인 스타일(베타)에서만 쓰는 칸 모양 ─── */

const BOOK_ICON = (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M3 5h6a3 3 0 0 1 3 3v12a2 2 0 0 0-2-2H3z" />
    <path d="M21 5h-6a3 3 0 0 0-3 3v12a2 2 0 0 1 2-2h7z" />
  </svg>
);

const renderClassTitle = (value: any, row: any) => (
  <span className={modernStyle.titleCell}>
    <span
      className={modernStyle.titleIcon}
      style={courseColorStyle(row?.coverColor, String(row?._id ?? value ?? ""))}
    >
      {BOOK_ICON}
    </span>
    <span className={modernStyle.titleText}>{value}</span>
  </span>
);

const renderSubjectBadge = (value: any) =>
  value ? <span className={modernStyle.subjectBadge}>{value}</span> : null;

const renderEnrollment = (_value: any, row: any) => {
  const count = Number(row?.count) || 0;
  const limit = Number(row?.limit) || 0;
  const full = isCourseFull(row);
  const ratio = limit > 0 ? Math.min(count / limit, 1) : 0;
  return (
    <span className={modernStyle.enrollCell}>
      {limit > 0 && (
        <span className={modernStyle.enrollBar} aria-hidden>
          <span
            className={`${modernStyle.enrollFill} ${
              full ? modernStyle.enrollFull : ""
            }`}
            style={{ width: `${Math.round(ratio * 100)}%` }}
          />
        </span>
      )}
      <span>
        <b>{count}</b>/{limit || "-"}
      </span>
      {full && <span className={modernStyle.fullBadge}>마감</span>}
    </span>
  );
};

const renderMentors = (value: any) =>
  value ? (
    <span className={modernStyle.mentorCell}>
      <span className={modernStyle.avatar} aria-hidden>
        {String(value).trim().charAt(0)}
      </span>
      {value}
    </span>
  ) : null;

const withModernRender = (header: TTableHeader): TTableHeader => {
  if (header.key === "count_limit") {
    return { ...header, width: "150px", render: renderEnrollment };
  }
  if (header.key === "mentorText") {
    return { ...header, width: "110px", render: renderMentors };
  }
  return header;
};

const CourseTable = (props: Props) => {
  const { SyllabusAPI } = useAPIv2();
  const { currentUser, currentSchool, currentRegistration, currentSeason } =
    useAuth();
  const [headerList, setHeaderList] = useState<TTableHeader[]>([]);
  const isModernStyle = useTheme().designStyle === "modern";
  const courseList = useMemo(
    () => structureCourseRows(props.data ?? [], props.subjectLabels ?? []),
    [props.data, props.subjectLabels]
  );

  const [courseId, setCourseId] = useState<string | undefined>(undefined);
  const [statusPopupActive, setStatusPopupActive] = useState<boolean>(false);
  const [viewPopupActive, setViewPopupActive] = useState<boolean>(false);
  const navigate = useAppNavigate();

  const invalidateTodos = () => {
    const seasonId =
      currentRegistration?.season || currentSeason?._id || undefined;
    if (currentSchool?._id) {
      invalidateCourseTodosCache(
        courseTodosCacheKey(currentSchool._id, seasonId)
      );
    }
  };

  useEffect(() => {
    /* set headerList */
    const subjectLabelHeaderList: TTableHeader[] = (
      props.subjectLabels ?? []
    ).map(
      (label: string, index: number) => {
        return {
          text: label,
          key: label,
          type: "text",
          textAlign: "center",
          wordBreak: "keep-all",
          width: "80px",
          // 새 디자인: 첫 교과 열은 색 뱃지로
          ...(isModernStyle && index === 0
            ? { render: renderSubjectBadge }
            : {}),
        } as TTableHeader;
      }
    );
    
    const postHeaderList = [...(props.postHeaderList ?? [])];
    if (props.showStatus) {
      postHeaderList.push({
        text: "상태",
        key: "confirmedStatus",
        width: "72px",
        textAlign: "center",
        type: "status",
        status: {
          notConfirmed: {
            text: "미승인",
            color: "red",
            onClick: (e) => {
              if (props.isMentor) {
                SyllabusAPI.UConfirmSyllabus({ params: { _id: e._id } })
                  .then(() => {
                    alert(SUCCESS_MESSAGE);
                    invalidateTodos();
                    if (props.setIsLoading) {
                      props.setIsLoading(true);
                    }
                  })
                  .catch((err) => {
                    ALERT_ERROR(err);
                  });
              }
            },
          },
          fullyConfirmed: {
            text: "승인됨",
            color: "green",
            onClick: (e) => {
              if (props.isMentor) {
                if (e.count !== 0)
                  alert("수강신청한 학생이 있으면 승인을 취소할 수 없습니다.");
                else {
                  SyllabusAPI.UCancleConfirmSyllabus({ params: { _id: e._id } })
                    .then(() => {
                      alert(SUCCESS_MESSAGE);
                      invalidateTodos();
                      if (props.setIsLoading) {
                        props.setIsLoading(true);
                      }
                    })
                    .catch((err) => {
                      ALERT_ERROR(err);
                    });
                }
              }
            },
          },
          semiConfirmed: {
            text: "승인중",
            color: "purple",
            onClick: (e: any) => {
              setCourseId(e._id);
              setStatusPopupActive(true);
            },
          },
        },
      });
    }
    /*postHeaderList.push({
      text: "자세히",
      key: "detail",
      type: "button",
      onClick: props.onClickDetail
        ? props.onClickDetail
        : (e: any) => {
            if(currentUser.auth === "manager"){
              navigate(`/courses/mentoring/${e._id}`);
            }else{
              setCourseId(e._id);
              setViewPopupActive(true);
            }
          },
      width: "72px",
      textAlign: "center",
      btnStyle: {
        border: true,
        color: "black",
        padding: "4px",
        round: true,
      },
    });*/

    const classTitleHeader: TTableHeader = {
      text: "수업명",
      key: "classTitle",
      type: "text",
      textAlign: "center",
      wordBreak: "keep-all",
      width: "320px",
      cursor: "pointer",
      onClick: props.onClickDetail
        ? props.onClickDetail
        : (e: any) => {
            navigate(`/courses/mentoring/${e._id}`);
          },
      ...(isModernStyle
        ? { textAlign: "left" as const, render: renderClassTitle }
        : {}),
    };

    const evalMap = props.evaluationBySyllabusId;
    const evaluationHeader: TTableHeader | null = evalMap
      ? {
          text: "평가",
          key: "evaluationTodo",
          type: "text",
          width: "72px",
          textAlign: "center",
          render: (_value: any, row: any) => {
            const syllabusKey = String(row.syllabus || row._id || "");
            const label = evalMap[syllabusKey];
            if (!label) return null;
            const toneClass =
              label === "평가중"
                ? badgeStyle.evalChipInProgress
                : label === "완료"
                  ? badgeStyle.evalChipDone
                  : label === "없음"
                    ? badgeStyle.evalChipNone
                    : badgeStyle.evalChipWaiting;
            return (
              <span
                className={`${badgeStyle.evalChip} ${toneClass}`}
                title={`평가 ${label}`}
                aria-label={`평가 ${label}`}
              >
                {label}
              </span>
            );
          },
        }
      : null;

    const alwaysVisibleKeys = new Set(["confirmedStatus", "evaluationTodo"]);
    const dataHeaders = [
      ...subjectLabelHeaderList,
      classTitleHeader,
      ...(isModernStyle
        ? defaultHeaderList.map(withModernRender)
        : defaultHeaderList),
      ...(evaluationHeader ? [evaluationHeader] : []),
      ...postHeaderList,
    ].filter((h) => {
      if (!props.visibleKeys || !h.key) return true;
      if (alwaysVisibleKeys.has(h.key)) return true;
      return props.visibleKeys.has(h.key);
    });

    setHeaderList([...(props.preHeaderList ?? []), ...dataHeaders]);

    return () => {};
  }, [
    props.subjectLabels,
    props.visibleKeys,
    props.preHeaderList,
    props.postHeaderList,
    props.evaluationBySyllabusId,
    props.showStatus,
    props.onClickDetail,
    props.isMentor,
    isModernStyle,
  ]);

  return (
    <>
      <Table
        control
        hideSearch={props.hideSearch && !props.onSearchChange}
        searchValue={props.searchValue}
        onSearchChange={props.onSearchChange}
        searchPlaceholder={props.searchPlaceholder}
        controlExtra={props.controlExtra}
        defaultPageBy={props.defaultPageBy}
        type="object-array"
        data={courseList}
        header={headerList}
      />
      {statusPopupActive && courseId && (
        <StatusPopup
          course={courseId}
          setPopupActive={setStatusPopupActive}
          isMentor={props.isMentor}
          setIsLoading={props.setIsLoading}
        />
      )}
      {viewPopupActive && courseId && (
        <ViewPopup course={courseId} setPopupActive={setViewPopupActive} />
      )}
    </>
  );
};

export default CourseTable;
