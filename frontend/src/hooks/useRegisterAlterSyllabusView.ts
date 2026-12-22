import { useEffect, useRef } from "react";
import { useAlter } from "contexts/alterContext";
import { buildSyllabusViewChatSnapshot } from "utils/alterChatSnapshot";

type Params = {
  enabled?: boolean;
  course: any;
  formSyllabus?: any;
};

/**
 * 강의계획서 상세(읽기) 화면에서 Navbar Alter chat에 문맥을 등록한다.
 * draft/apply 스킬은 붙이지 않고 기본 chat만 사용한다.
 */
const useRegisterAlterSyllabusView = (params: Params) => {
  const { registerPageContext } = useAlter();
  const courseRef = useRef(params.course);
  courseRef.current = params.course;

  const classTitle = String(params.course?.classTitle || "");
  const subjectKey = Array.isArray(params.course?.subject)
    ? params.course.subject.join("/")
    : "";
  // 수업 객체 자체가 아니라 값으로 다시 등록한다: 화면이 그릴 때마다 새 객체를 넘기면(학생 수강 화면) 등록 → 문맥 바뀜 → 다시 그림이
  // 끝없이 되풀이됐다(#2478). 스냅샷은 courseRef로 늘 최신 객체를 읽는다.
  const courseKey = params.course ? String(params.course._id || "course") : "";

  useEffect(() => {
    if (params.enabled === false) return;
    if (!courseRef.current) return;

    const course = courseRef.current;
    const title = String(course.classTitle || "");
    const subject = Array.isArray(course.subject) ? course.subject : [];

    return registerPageContext({
      pageType: "syllabus",
      label: title ? `강의계획서 · ${title}` : "강의계획서",
      subject,
      classTitle: title,
      getChatSnapshot: (opts) =>
        buildSyllabusViewChatSnapshot(
          courseRef.current,
          params.formSyllabus,
          { dataExpand: opts?.dataExpand }
        ),
      suggestedSkills: ["chat"],
    });
  }, [
    params.enabled,
    params.formSyllabus,
    classTitle,
    subjectKey,
    courseKey,
    registerPageContext,
  ]);
};

export default useRegisterAlterSyllabusView;
