/**
 * 「JSON 파일로 양식 올리기」로 받은 파일을 검사한다(#740).
 * 예전에는 아무 파일이나 그대로 보냈고, 저장이 끝나기 전에 성공 알림을 띄웠으며,
 * 같은 이름이 있어 거절돼도 알리지 않았다. 제목 뒤에는 늘 「의 사본」을 붙였다.
 */
export type ImportedFormType = "timetable" | "syllabus" | "print";
export type ImportedForm = { title: string; type: ImportedFormType; data: object[] };

const FORM_TYPES: readonly string[] = ["timetable", "syllabus", "print"];
const isFormType = (value: string): value is ImportedFormType => FORM_TYPES.includes(value);

const hasId = (value: unknown): value is { id: unknown; type?: unknown } =>
  !!value && typeof value === "object" && "id" in (value as object);

/** 파일 내용을 양식으로 읽는다. 양식이 아니면 이유를 돌려준다. */
export const readImportedForm = (
  raw: unknown
): { form: ImportedForm; error?: undefined } | { form?: undefined; error: string } => {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { error: "양식 파일이 아닙니다. 양식 목록의 「다운로드」로 받은 JSON 파일을 올려 주세요." };
  }
  const obj = raw as Record<string, unknown>;
  const type = String(obj.type || "");
  if (!isFormType(type)) {
    return { error: "양식 종류(시간표·강의계획서·출력)를 알 수 없는 파일입니다. 양식 목록의 「다운로드」로 받은 파일인지 확인해 주세요." };
  }
  const data: object[] = Array.isArray(obj.data) ? obj.data.filter(hasId) : [];
  if (!data.length) {
    return { error: "파일에 양식 내용(블록)이 없습니다. 빈 양식은 만들지 않았습니다." };
  }
  const title = String(obj.title || "").trim() || "가져온 양식";
  return { form: { title, type, data } };
};

/** 같은 종류에 같은 이름이 있으면 겹치지 않는 이름을 고른다: 「이름 (가져옴)」, 「이름 (가져옴 2)」… */
export const freeImportTitle = (title: string, type: string, forms: { title?: string; type?: string }[]) => {
  const taken = new Set(forms.filter((f) => f.type === type).map((f) => String(f.title || "")));
  if (!taken.has(title)) return title;
  for (let n = 1; n < 100; n += 1) {
    const candidate = `${title} (가져옴${n > 1 ? ` ${n}` : ""})`;
    if (!taken.has(candidate)) return candidate;
  }
  return `${title} (가져옴 ${Date.now()})`;
};
