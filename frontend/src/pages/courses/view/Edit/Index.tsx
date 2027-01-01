/**
 * @file Course Edit View
 * @page 개설/멘토링 수업 수정 뷰
 *
 * @author jessie129j <jessie129j@gmail.com>
 *
 * -------------------------------------------------------
 *
 * IN PRODUCTION
 *
 * -------------------------------------------------------
 *
 * IN MAINTENANCE
 *
 * -------------------------------------------------------
 *
 * IN DEVELOPMENT
 *
 * -------------------------------------------------------
 *
 * DEPRECATED
 *
 * -------------------------------------------------------
 *
 * NOTES
 *
 * @version 1.0
 *
 */
import i18n from "i18n";
import { useEffect, useRef, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { useAppNavigate } from "hooks/useAppNavigate";
import { useAuth } from "contexts/authContext";
import { isCourseMentor } from "utils/evaluationForm";
import { seasonStatus } from "utils/seasonStatus";
import style from "style/pages/courses/course.module.scss";

import _ from "lodash";
import Input from "components/input/Input";
import Button from "components/button/Button";
import EditorParser from "editor/EditorParser";
import { requiredCellsFilled } from "utils/syllabusRequired";
import Loading from "components/loading/Loading";
import Callout from "components/callout/Callout";
import MentoringTeacherPopup from "pages/courses/view/_components/MentoringTeacherPopup";
import UpdatedEvaluationPopup from "pages/courses/view/_components/UpdatedEvaluationPopup";
import ClassroomTimePopup from "pages/courses/view/_components/ClassroomTimePopup";
import SubjectSelect from "pages/courses/view/_components/SubjectSelect";
import CourseCoverImagePopup from "pages/courses/view/CourseCoverImagePopup";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import useRegisterAlterSyllabus from "hooks/useRegisterAlterSyllabus";
import { courseDraftAlterFields, courseDraftAlterLabel } from "pages/courses/courseAlterText";
import { COURSE_LIST_TAB, courseListPath } from "pages/courses/courseTabKeys";
import { Trans } from "react-i18next";

type Props = {};

const CoursePid = (props: Props) => {
  const { pid } = useParams<"pid">();
  const [searchParams] = useSearchParams();
  const byMentor = searchParams.get("byMentor") === "true";
  const strictMode = searchParams.get("strictMode") === "true";

  const { SyllabusAPI } = useAPIv2();

  const navigate = useAppNavigate();
  const { currentUser, currentSeason, currentSchool, currentRegistration } = useAuth();
  const seasonState = seasonStatus(currentRegistration, currentSeason);

  const [courseData, setCourseData] = useState<any>();

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const courseMoreInfoRef = useRef<any>({});
  const [infoRevision, setInfoRevision] = useState(0);

  const [courseSubject, setCourseSubject] = useState<string[]>([]);
  const [courseTitle, setCourseTitle] = useState<string>("");
  const [courseUserId, setCourseUserId] = useState<string>("");
  const [courseUserName, setCourseUserName] = useState<string>("");
  const [courseMentorList, setCourseMentorList] = useState<any[]>([]);

  const [coursePoint, setCoursePoint] = useState<string>("");
  const [courseTime, setCourseTime] = useState<
    { label: string; day: string; start: string; end: string }[]
  >([]);
  const [courseClassroom, setCourseClassroom] = useState<string>("");
  const [courseMoreInfo, setCourseMoreInfo] = useState<any>({});
  courseMoreInfoRef.current = courseMoreInfo;
  const [courseLimit, setCourseLimit] = useState<string>("");

  useRegisterAlterSyllabus({
    label: courseDraftAlterLabel("edit", courseTitle),
    subject: courseSubject,
    classTitle: courseTitle,
    getCurrentInfo: () => courseMoreInfoRef.current || {},
    onApplyInfo: (next) => {
      setCourseMoreInfo(next);
      setInfoRevision((n) => n + 1);
    },
    getBasics: () => courseDraftAlterFields({ title: courseTitle, point: coursePoint, classroom: courseClassroom, time: courseTime, limit: courseLimit }),
    formSyllabus: currentSeason?.formSyllabus,
  });

  const [timeSelectPopupActive, setTimeSelectPopupActive] =
    useState<boolean>(false);
  const [mentorSelectPopupActive, setMentorSelectPopupActive] =
    useState<boolean>(false);

  const [coverImageFile, setCoverImageFile] = useState<File | null>(null);
  const [coverImageUrl, setCoverImageUrl] = useState<string>("");
  const [coverColor, setCoverColor] = useState<string>("");
  const [coverImageRemoved, setCoverImageRemoved] = useState<boolean>(false);
  const [coverImagePopupActive, setCoverImagePopupActive] =
    useState<boolean>(false);

  const [changes, setChanges] = useState<any[]>([]);
  const [changesPoupActive, setChangesPopupActive] = useState<boolean>(false);

  async function update() {
    const res1 = await SyllabusAPI.USyllabus({
      params: { _id: courseData._id },
      data: {
        classTitle: courseTitle,
        point: Number(coursePoint),
        subject: courseSubject,
        teachers: courseMentorList,
        classroom: courseClassroom,
        time: courseTime,
        info: courseMoreInfo,
        limit: Number(courseLimit),
        ...(coverImageUrl && { coverImage: coverImageUrl }),
        ...(coverColor && { coverColor }),
        ...(coverImageRemoved && !coverImageUrl && !coverImageFile && { coverImage: "" }),
      },
    });
    const res2 = strictMode
      ? await SyllabusAPI.USyllabusSubject({
          params: { _id: courseData._id },
          data: {
            subject: courseSubject,
          },
        })
      : undefined;

    try {
      if (coverImageFile) {
        const formData = new FormData();
        formData.append("img", coverImageFile);
        await SyllabusAPI.USyllabusCoverImage({
          params: { _id: courseData._id },
          data: formData,
        });
      } else if (coverImageRemoved && courseData?.coverImage) {
        await SyllabusAPI.DSyllabusCoverImage({
          params: { _id: courseData._id },
        });
      }
    } catch (imgErr) {
      console.error("Cover image operation failed:", imgErr);
    }

    return { res1, res2 };
  }

  useEffect(() => {
    if (!isLoading || !currentUser || !pid || seasonState === "loading") return;
    // 고치기는 그 학기에 등록한 사람만 한다. 등록이 없으면 보는 화면으로 보낸다.
    if (seasonState === "none") return navigate(`/courses/mentoring/${pid}`, { replace: true });
    let cancelled = false;
    SyllabusAPI.RSyllabus({ params: { _id: pid } })
      .then(({ syllabus }) => {
        if (cancelled) return;
        const mine = syllabus.user === currentUser._id || isCourseMentor(currentUser, syllabus, currentSchool?._id);
        // 다른 학기의 수업을 지금 학기의 양식·강의실로 고치면 쓴 값이 빠진다
        if (!mine || syllabus.season !== currentSeason._id) {
          navigate(courseListPath(COURSE_LIST_TAB.created), { replace: true });
          return;
        }
        setCourseData(syllabus);
        setCourseSubject(syllabus.subject);
        setCourseTitle(syllabus.classTitle);
        setCourseUserId(syllabus.userId);
        setCourseUserName(syllabus.userName);
        setCourseMentorList(syllabus.teachers || []);
        setCoursePoint(syllabus.point.toString());
        setCourseTime(syllabus.time);
        setCourseClassroom(currentSeason.classrooms.includes(syllabus.classroom) ? syllabus.classroom : "");
        setCourseMoreInfo(syllabus.info || {});
        setCourseLimit(syllabus.limit.toString());
        setCoverColor(syllabus.coverColor || "");
        setCoverImageUrl(
          syllabus.coverImage &&
            !syllabus.coverImage.includes("/original/") &&
            !syllabus.coverImage.includes("/thumb/")
            ? syllabus.coverImage
            : ""
        );
        setIsLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        ALERT_ERROR(err);
        navigate("/courses");
      });
    return () => {
      cancelled = true;
    };
  }, [isLoading, pid, currentUser, seasonState]);

  // 학점은 사람이 시간을 고를 때만 시간 수로 채운다(#2553): 저장된 학점을 읽어 올 때도 덮어 학점이 바뀌었다.
  const pickTime: typeof setCourseTime = (next) => {
    setCourseTime(next);
    if (Array.isArray(next)) setCoursePoint(`${next.length}`);
  };

  return !isLoading ? (
    <>
      <div className={style.section}>
        <div className={style.design_form}>
          <div className={style.title}>{i18n.t("courses:draft.editTitle")}</div>
          {strictMode && (
            <Callout
              style={{ marginBottom: "24px" }}
              type={"warning"}
              title={i18n.t("courses:draft.warnTitle")}
              child={
                <ol>
                  <li>
                    <Trans i18n={i18n} ns="courses" i18nKey="draft.warnSubject" components={{ b: <b /> }} />
                  </li>
                  <li>
                    <Trans i18n={i18n} ns="courses" i18nKey="draft.warnTime" components={{ b: <b /> }} />
                  </li>
                  <li>
                    <Trans i18n={i18n} ns="courses" i18nKey="draft.warnLimit" components={{ b: <b /> }} />
                  </li>
                </ol>
              }
              showIcon
            />
          )}
          <div key="subject-select-wrapper">
            <SubjectSelect
              subjectLabelList={currentSeason?.subjects?.label ?? []}
              subjectDataList={currentSeason?.subjects?.data ?? []}
              defaultSubject={courseSubject}
              setSubject={setCourseSubject}
            />
          </div>
          <div style={{ display: "flex", gap: "24px", marginTop: "24px" }}>
            <Input
              appearence="flat"
              label={i18n.t("courses:meta.classTitle")}
              required={true}
              onChange={(e: any) => {
                setCourseTitle(e.target.value);
              }}
              defaultValue={courseTitle}
            />
          </div>
          <Button
            style={{ flex: "1 1 0 ", marginTop: "24px" }}
            type="ghost"
            onClick={() => setCoverImagePopupActive(true)}
          >
            {i18n.t("courses:cover.title")}
          </Button>
          <div
            style={{
              display: "flex",
              gap: "24px",
              marginTop: "24px",
              alignItems: "flex-end",
            }}
          >
            <Input
              appearence="flat"
              label={i18n.t("courses:draft.author")}
              required={true}
              disabled
              defaultValue={`${courseUserName}(${courseUserId})`}
            />

            <Input
              key={"mentor-" + JSON.stringify(courseMentorList)}
              appearence="flat"
              label={i18n.t("courses:meta.teacher")}
              required
              defaultValue={_.join(
                courseMentorList.map(
                  (teacher: any) => `${teacher.userName}(${teacher.userId})`
                ),
                ", "
              )}
              disabled
            />
            <Button
              type="ghost"
              onClick={() => {
                setMentorSelectPopupActive(true);
              }}
            >
              {i18n.t("courses:c.edit")}
            </Button>
          </div>
          <Button
            style={{ flex: "1 1 0 ", marginTop: "24px" }}
            type="ghost"
            onClick={() => {
              setTimeSelectPopupActive(true);
            }}
          >
            {i18n.t("courses:draft.pickRoomTime")}
          </Button>
          <div style={{ display: "flex", marginTop: "20px", gap: "24px" }}>
            <Input
              key={"classroom-" + courseClassroom}
              appearence="flat"
              label={i18n.t("courses:meta.classroom")}
              defaultValue={courseClassroom}
              disabled
            />
            <Input
              key={
                "time-" +
                _.join(
                  courseTime.map((timeBlock) => timeBlock.label),
                  ", "
                )
              }
              appearence="flat"
              label={i18n.t("courses:meta.time")}
              defaultValue={_.join(
                courseTime.map((timeBlock) => timeBlock.label),
                ", "
              )}
              required={true}
              disabled
            />
            <Input
              type="number"
              appearence="flat"
              label={i18n.t("courses:meta.point")}
              required={true}
              onChange={(e: any) => {
                setCoursePoint(e.target.value);
              }}
              value={`${coursePoint}`}
            />

            <Input
              type="number"
              appearence="flat"
              label={i18n.t("courses:meta.limit")}
              required={true}
              onChange={(e: any) => {
                setCourseLimit(e.target.value);
              }}
              defaultValue={`${courseLimit}`}
            />
          </div>

          <EditorParser
            key={`syllabus-info-${infoRevision}`}
            type="syllabus"
            auth="edit"
            onChange={(data) => {
              setCourseMoreInfo(data);
            }}
            defaultValues={courseMoreInfo}
            data={currentSeason?.formSyllabus}
          />

          <Button
            style={{ marginTop: "24px" }}
            type="ghost"
            onClick={() => {
              const isPositiveInteger = (str: string) => Number.isInteger(Number(str)) && Number(str) >= 0;
              if (!courseSubject || courseSubject.includes("")) {
                alert(i18n.t("courses:draft.needSubject"));
              } else if (!courseTitle || courseTitle === "") {
                alert(i18n.t("courses:draft.needTitle"));
              } else if (courseMentorList.length === 0) {
                alert(i18n.t("courses:draft.needTeacher"));
              } else if (Object.keys(courseTime).length === 0) {
                alert(i18n.t("courses:draft.needTime"));
              } else if (!isPositiveInteger(coursePoint)) {
                alert(i18n.t("courses:draft.badPoint"));
              } else if (!isPositiveInteger(courseLimit)) {
                alert(i18n.t("courses:draft.badLimit"));
              } else if (requiredCellsFilled()) // 강의계획서 필수 칸도 본다(#2559)
                update()
                  .then(({ res1, res2 }) => {
                    alert(i18n.t("courses:draft.updated"));
                    if (!byMentor)
                      navigate(`/courses/created/${pid}`, { replace: true });
                    if (byMentor) {
                      if (res2?.changes && res2.changes.length > 0) {
                        setChanges(res2.changes);
                        setChangesPopupActive(true);
                      } else {
                        navigate(`/courses/mentoring/${pid}`, {
                          replace: true,
                        });
                      }
                    }
                  })
                  .catch((err) => {
                    ALERT_ERROR(err);
                  });
            }}
          >
            {i18n.t("courses:c.edit")}
          </Button>

          <Button
            style={{ marginTop: "12px" }}
            type="ghost"
            onClick={() => {
              if (!byMentor)
                navigate(`/courses/created/${pid}`, { replace: true });
              if (byMentor)
                navigate(`/courses/mentoring/${pid}`, { replace: true });
            }}
          >
            {i18n.t("courses:c.cancel")}
          </Button>
        </div>
      </div>

      {coverImagePopupActive && (
        <CourseCoverImagePopup
          setPopupActive={setCoverImagePopupActive}
          initialCoverImage={!coverImageRemoved ? courseData?.coverImage : undefined}
          initialCoverColor={coverColor}
          onApply={({ file, url, color, removed }) => {
            setCoverImageFile(file);
            setCoverImageUrl(url);
            setCoverColor(color);
            setCoverImageRemoved(removed);
          }}
        />
      )}
      {timeSelectPopupActive && (
        <ClassroomTimePopup
          syllabus={pid}
          setPopupActive={setTimeSelectPopupActive}
          classroom={courseClassroom}
          setClassroom={setCourseClassroom}
          time={courseTime}
          setTime={pickTime}
          strictMode={strictMode}
        />
      )}
      {mentorSelectPopupActive && (
        <MentoringTeacherPopup
          setPopupActive={setMentorSelectPopupActive}
          selectedTeachers={courseMentorList}
          setCourseMentorList={setCourseMentorList}
        />
      )}
      {changesPoupActive && pid && (
        <UpdatedEvaluationPopup
          pid={pid}
          changes={changes}
          setPopupActive={setChangesPopupActive}
        />
      )}
    </>
  ) : (
    <Loading height={"calc(100vh - 55px)"} />
  );
};

export default CoursePid;
