/**
 * @file Course Design View
 * @page 수업 개설 뷰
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
import useLeaveGuard from "hooks/useLeaveGuard";
import { useAppNavigate } from "hooks/useAppNavigate";
import { useAuth } from "contexts/authContext";
import style from "style/pages/courses/courseDesign.module.scss";

// components
import Button from "components/button/Button";
import Input from "components/input/Input";

import EditorParser from "editor/EditorParser";
import { emptyRequiredMessage, flagEmptyRequiredCells } from "utils/syllabusRequired";

import _ from "lodash";
import Loading from "components/loading/Loading";
import Svg from "assets/svg/Svg";

import PastePopup from "pages/courses/view/_components/PastePopup";
import MentoringTeacherPopup from "pages/courses/view/_components/MentoringTeacherPopup";
import ClassroomTimePopup from "pages/courses/view/_components/ClassroomTimePopup";
import SubjectSelect from "pages/courses/view/_components/SubjectSelect";
import CourseCoverImagePopup from "pages/courses/view/CourseCoverImagePopup";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import useRegisterAlterSyllabus from "hooks/useRegisterAlterSyllabus";
import { courseDraftAlterFields, courseDraftAlterLabel } from "pages/courses/courseAlterText";
import { applyCourseBasics } from "utils/courseBasicsDraft";

type Props = {};

const CourseAdd = (props: Props) => {
  const { currentUser, currentSeason, currentRegistration } = useAuth();
  const navigate = useAppNavigate();
  const { SyllabusAPI } = useAPIv2();

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [infoRevision, setInfoRevision] = useState(0);

  const [courseSubject, setCourseSubject] = useState<string[]>([]);
  const [courseTitle, setCourseTitle] = useState<string>("");
  const [courseMentorList, setCourseMentorList] = useState<
    { _id: string; userId: string; userName: string }[]
  >([]);

  const [coursePoint, setCoursePoint] = useState<string>("");
  const [courseTime, setCourseTime] = useState<
    { label: string; day: string; start: string; end: string }[]
  >([]);
  const [courseClassroom, setCourseClassroom] = useState<string>("");
  const [courseLimit, setCourseLimit] = useState<string>("");
  const courseMoreInfo = useRef<any>({});

  const [timeSelectPopupActive, setTimeSelectPopupActive] =
    useState<boolean>(false);
  const [mentorSelectPopupActive, setMentorSelectPopupActive] =
    useState<boolean>(false);

  const [coverImageFile, setCoverImageFile] = useState<File | null>(null);
  const [coverImageUrl, setCoverImageUrl] = useState<string>("");
  const [coverColor, setCoverColor] = useState<string>("");
  const [coverImagePopupActive, setCoverImagePopupActive] =
    useState<boolean>(false);

  const [pastePopupActive, setPastePopupActive] = useState<boolean>(false);
  useRegisterAlterSyllabus({
    label: courseDraftAlterLabel("add", courseTitle),
    subject: courseSubject,
    classTitle: courseTitle,
    getCurrentInfo: () => courseMoreInfo.current || {},
    onApplyInfo: (next) => {
      courseMoreInfo.current = next;
      setInfoRevision((n) => n + 1);
    },
    getBasics: () => courseDraftAlterFields({ title: courseTitle, point: coursePoint, classroom: courseClassroom, time: courseTime, limit: courseLimit }),
    formSyllabus: currentSeason?.formSyllabus,
    getNewCourse: () => ({ 수업명: courseTitle, 교과: courseSubject.filter(Boolean).join(" > "), 시간: courseTime.map((t) => t.label).join(", "), 강의실: courseClassroom, 수강정원: courseLimit }),
    onApplyBasics: (b, time) => { const done = applyCourseBasics(b, { subjects: currentSeason?.subjects?.data, setTitle: setCourseTitle, setSubject: setCourseSubject, setLimit: setCourseLimit, setTime: pickTime, setClassroom: setCourseClassroom }, time); setInfoRevision((n) => n + 1); return done; }, // 칸들은 defaultValue라 key를 바꿔 새 값으로 다시 그린다(#907)
  });

  // 쓴 내용이 있으면 떠나거나 불러오기로 덮기 전에 묻는다(#2558)
  const isDirty = () => !createdRef.current && (!!courseTitle || !!courseLimit || courseTime.length > 0 || Object.values(courseMoreInfo.current || {}).some((v) => !!v));
  const createdRef = useRef(false);
  useLeaveGuard(isDirty);
  const pasteSyllabus = (syllabus: string) => {
    if (isDirty() && !window.confirm(i18n.t("courses:draft.confirmPaste"))) return;
    SyllabusAPI.RSyllabus({ params: { _id: syllabus } })
      .then(({ syllabus }) => {
        setIsLoading(true);
        if (_.find(currentSeason?.subjects?.data ?? [], (rawData) => _.isEqual(rawData, syllabus.subject))) setCourseSubject(syllabus.subject);

        setCourseTitle(syllabus.classTitle);
        courseMoreInfo.current = syllabus.info;
      })
      .then(() => setTimeout(() => setIsLoading(false), 300));
  };

  // 학점은 사람이 시간을 고를 때만 시간 수로 채운다(#2553): 저장된 학점을 읽어 올 때도 덮어 학점이 바뀌었다.
  const pickTime: typeof setCourseTime = (next) => { setCourseTime(next); if (Array.isArray(next)) setCoursePoint(`${next.length}`); };

  async function submit() {
    const missing = flagEmptyRequiredCells(); // 빈 필수 칸을 표시하고 그 칸으로(#2559)
    if (!missing) {
      try {
        const { syllabus } = await SyllabusAPI.CSyllabus({
          data: {
            season: currentSeason._id,
            classTitle: courseTitle,
            point: Number(coursePoint),
            subject: courseSubject,
            teachers: courseMentorList,
            classroom: courseClassroom,
            time: courseTime,
            info: courseMoreInfo.current,
            limit: Number(courseLimit),
            ...(coverImageUrl && { coverImage: coverImageUrl }),
            ...(coverColor && { coverColor }),
          },
        });

        if (coverImageFile) {
          const formData = new FormData();
          formData.append("img", coverImageFile);
          try {
            await SyllabusAPI.USyllabusCoverImage({
              params: { _id: syllabus._id },
              data: formData,
            });
          } catch (imgErr) {
            console.warn("Cover image upload failed:", imgErr);
          }
        }

        alert(SUCCESS_MESSAGE);
        createdRef.current = true;
        navigate(`/courses/created/${syllabus._id}`, {
          replace: true,
        });
      } catch (err: any) {
        ALERT_ERROR(err);
        if (err.response.data?.message === "CLASSROOM_IN_USE") {
          setCourseClassroom("");
          setCourseTime([]);
        }
      }
    } else return alert(emptyRequiredMessage(missing));
  }

  useEffect(() => {
    if (currentRegistration?.role === "teacher") {
      setCourseMentorList([
        {
          _id: currentRegistration.user,
          userId: currentRegistration.userId,
          userName: currentRegistration.userName,
        },
      ]);
    }
  }, [currentRegistration]);

  return !isLoading ? (
    <>
      <div className={style.section}>
        <div className={style.design_form}>
          <div className={style.title}>{i18n.t("courses:draft.addTitle")}</div>
          <div
            style={{
              flex: "auto",
              marginRight: "12px",
              display: "flex",
              justifyContent: "flex-end",
              gap: "12px",
            }}
          >
            <div
              className={style.icon}
              onClick={() => {
                setPastePopupActive(true);
              }}
              title={i18n.t("courses:draft.load")}
              style={{ display: "flex", gap: "4px", cursor: "pointer" }}
            >
              <Svg type="paste" width="20px" height="20px" />
            </div>
          </div>
          <div key={`subject-select-wrapper-${infoRevision}`}>
            <SubjectSelect
              subjectLabelList={currentSeason?.subjects?.label ?? []}
              subjectDataList={currentSeason?.subjects?.data ?? []}
              setSubject={setCourseSubject} defaultSubject={courseSubject}
            />
          </div>
          <div style={{ display: "flex", gap: "24px", marginTop: "24px" }}>
            <Input
              key={`title-${infoRevision}`} appearence="flat"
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
              defaultValue={`${currentUser?.userName}(${currentUser?.userId})`}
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
          <div>
            <div style={{ display: "flex", marginTop: "20px", gap: "24px" }}>
              <Input
                key={"classroom-" + courseClassroom}
                appearence="flat"
                label={i18n.t("courses:meta.classroom")}
                defaultValue={courseClassroom}
                required={true}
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
                key={`limit-${infoRevision}`} defaultValue={courseLimit || "0"}
              />
            </div>
          </div>
          <div style={{ display: "flex", marginTop: "24px" }}></div>
          <EditorParser
            key={`syllabus-info-${infoRevision}`}
            type={"syllabus"}
            auth="edit"
            onChange={(data) => {
              courseMoreInfo.current = data;
            }}
            defaultValues={courseMoreInfo.current}
            data={currentSeason?.formSyllabus}
          />

          <Button
            style={{ marginTop: "24px" }}
            type="ghost"
            onClick={() => {
              function isPositiveInteger(str: string) {
                const num = Number(str);
                return Number.isInteger(num) && num >= 0;
              }
              if (!courseSubject || courseSubject.includes("")) {
                alert(i18n.t("courses:draft.needSubject"));
              } else if (!courseTitle || courseTitle === "") {
                alert(i18n.t("courses:draft.needTitle"));
              } else if (courseMentorList.length === 0) {
                alert(i18n.t("courses:draft.needTeacher"));
              } else if (courseTime.length === 0) {
                alert(i18n.t("courses:draft.needTime"));
              } else if (!isPositiveInteger(coursePoint)) {
                alert(i18n.t("courses:draft.badPoint"));
              } else if (!isPositiveInteger(courseLimit)) {
                alert(i18n.t("courses:draft.badLimit"));
              } else submit();
            }}
          >
            {i18n.t("courses:draft.create")}
          </Button>

          <Button
            style={{ marginTop: "24px" }}
            type="ghost"
            onClick={() => navigate("/courses")}
          >
            {i18n.t("courses:c.cancel")}
          </Button>
        </div>
      </div>

      {coverImagePopupActive && (
        <CourseCoverImagePopup
          setPopupActive={setCoverImagePopupActive}
          initialCoverColor={coverColor}
          onApply={({ file, url, color }) => {
            setCoverImageFile(file);
            setCoverImageUrl(url);
            setCoverColor(color);
          }}
        />
      )}
      {timeSelectPopupActive && (
        <ClassroomTimePopup
          setPopupActive={setTimeSelectPopupActive}
          classroom={courseClassroom}
          setClassroom={setCourseClassroom}
          time={courseTime}
          setTime={pickTime}
        />
      )}
      {mentorSelectPopupActive && (
        <MentoringTeacherPopup
          setPopupActive={setMentorSelectPopupActive}
          selectedTeachers={courseMentorList}
          setCourseMentorList={setCourseMentorList}
        />
      )}
      {pastePopupActive && (
        <PastePopup
          setPopupActive={setPastePopupActive}
          pasteFunc={pasteSyllabus}
        />
      )}
    </>
  ) : (
    <Loading height={"calc(100vh - 55px)"} />
  );
};

export default CourseAdd;
