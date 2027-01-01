/**
 * 강의계획서 교사(멘토) 목록을 요청 본문에서 저장할 형태로 만든다.
 *
 * 교사의 승인 상태(confirmed)와 캘린더 숨김(isHiddenFromCalendar)은 각 교사가
 * 직접 바꾸는 값이라(confirm·cancelConfirm·hideFromCalendar·showOnCalendar API),
 * 교사 목록을 고치는 요청이 이 값을 정하지 않는다. 서버는 요청에서 누가 교사인지
 * (_id, userId, userName)만 받고, 두 값은 저장된 목록에서 같은 교사의 값을 이어받는다.
 * 새로 추가된 교사는 승인 전(false)으로 시작한다.
 *
 * 담당 교사는 수강생 명부와 평가를 읽고 쓰는 자리다(services/duty.js). 그래서 새로 넣는 사람은
 * 그 학기에 교사로 등록된 사람(seasonTeachers)이어야 하고, 아이디와 이름도 등록에서 가져온다.
 * 이 확인이 화면의 교사 고르기에만 있으면, 수업을 개설할 수 있는 학생이 자기를 담당 교사로 적을 수 있다.
 *
 * 이렇게 하면
 * - 교사를 추가·삭제해도 남아 있는 교사의 승인이 풀리지 않고,
 * - 클라이언트가 confirmed: true를 보내도 다른 교사의 승인을 대신할 수 없다.
 * - 그 학기의 교사가 아닌 사람은 담당 교사로 들어올 수 없다.
 *
 * @memberof Models.Syllabus
 */
import { FIELD_INVALID, FIELD_REQUIRED } from "../messages/index.js";

/** 저장된 교사 문서에서 이어받는, 교사 본인만 바꾸는 값 */
const TEACHER_OWNED_FIELDS = ["confirmed", "isHiddenFromCalendar"];

const idKey = (id) => (id == null ? "" : String(id));

/**
 * @param {object[]|undefined|null} currentTeachers - 저장되어 있는 교사 목록 (새 강의계획서면 빈 배열)
 * @param {unknown} requestedTeachers - 요청 본문의 teachers
 * @param {{ user: unknown, userId: string, userName: string }[]} seasonTeachers - 그 학기의 교사 등록(요청에 든 사람만 있으면 된다)
 * @returns {{ ok: true, teachers: { _id: any, userId: string, userName: string, confirmed: boolean, isHiddenFromCalendar: boolean }[] }
 *   | { ok: false, message: "TEACHERS_REQUIRED" | "TEACHERS_INVALID" }}
 */
export function buildSyllabusTeachers(currentTeachers, requestedTeachers, seasonTeachers) {
  if (!Array.isArray(requestedTeachers) || requestedTeachers.length === 0) {
    return { ok: false, message: FIELD_REQUIRED("teachers") };
  }

  const currentById = new Map();
  for (const teacher of currentTeachers || []) {
    const key = idKey(teacher?._id);
    if (key) currentById.set(key, teacher);
  }

  const registeredById = new Map((seasonTeachers || []).map((row) => [idKey(row.user), row]));

  const seen = new Set();
  const teachers = [];
  for (const requested of requestedTeachers) {
    const key = idKey(requested?._id);
    const current = currentById.get(key);
    const registered = registeredById.get(key);
    if (!key || (!current && !registered)) {
      return { ok: false, message: FIELD_INVALID("teachers") };
    }
    if (seen.has(key)) continue;
    seen.add(key);

    const teacher = {
      // 저장된 교사는 원래 _id(ObjectId)를 그대로 쓴다. 이름은 등록에 적힌 것(바뀐 이름도 따라온다), 등록이 없으면 저장된 것.
      _id: current ? current._id : registered.user,
      userId: (registered || current).userId,
      userName: (registered || current).userName,
    };
    for (const field of TEACHER_OWNED_FIELDS) {
      teacher[field] = current ? current[field] === true : false;
    }
    teachers.push(teacher);
  }

  return { ok: true, teachers };
}
