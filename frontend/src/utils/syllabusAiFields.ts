/** 강의계획서 AI 점검용 formSyllabus 필드 헬퍼 */

export type TSyllabusInputField = {
  id: string;
  name: string;
  required: boolean;
};

export const extractSyllabusInputFields = (
  formSyllabus: any
): TSyllabusInputField[] => {
  const fields: TSyllabusInputField[] = [];
  const seen = new Set<string>();
  if (!formSyllabus?.data) return fields;

  for (const block of formSyllabus.data) {
    if (block.type !== "table" || !block.data?.table) continue;
    for (const row of block.data.table) {
      for (const cell of row) {
        if (cell.type !== "input") continue;
        const id = cell.id || cell.name;
        const name = cell.name || cell.id;
        if (!id || seen.has(id)) continue;
        seen.add(id);
        fields.push({ id, name, required: !!cell.required });
      }
    }
  }
  return fields;
};

export const readSyllabusInfoValue = (
  info: any,
  field: TSyllabusInputField | string
): any => {
  if (!info || field == null) return undefined;
  if (typeof field === "string") return info[field];
  if (field.id != null && info[field.id] !== undefined) return info[field.id];
  if (field.name != null && info[field.name] !== undefined) {
    return info[field.name];
  }
  return undefined;
};

export const isSyllabusFieldFilled = (
  info: any,
  field: TSyllabusInputField | string
): boolean => {
  const value = readSyllabusInfoValue(info, field);
  return String(value ?? "").trim().length > 0;
};

export type TSyllabusChoiceField = {
  id: string;
  name: string;
  options: { value: string; text: string }[];
};

const cellText = (cell: any): string =>
  String(cell?.data?.text ?? cell?.text ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/**
 * 강의계획서의 고르는 칸(select). 값은 셀 id에 고른 option의 value로 저장된다.
 * 입력 칸만 읽어 가치분야·역량분야·수강대상·수준·등급기준이 Alter에게 보이지 않았고,
 * 배포용 문서를 만들면 화면에 고른 값이 "미입력"으로 나갔다(#728).
 * 칸 이름은 셀 name, 없으면 같은 행 왼쪽의 제목 칸 글을 쓴다.
 */
export const extractSyllabusChoiceFields = (
  formSyllabus: any
): TSyllabusChoiceField[] => {
  const fields: TSyllabusChoiceField[] = [];
  const seen = new Set<string>();
  for (const block of formSyllabus?.data || []) {
    if (block?.type !== "table" || !Array.isArray(block.data?.table)) continue;
    for (const row of block.data.table) {
      if (!Array.isArray(row)) continue;
      row.forEach((cell: any, col: number) => {
        if (cell?.type !== "select") return;
        const id = String(cell.id || cell.name || "");
        if (!id || seen.has(id)) return;
        seen.add(id);
        let name = String(cell.name || "").trim();
        for (let left = col - 1; !name && left >= 0; left -= 1) {
          const prev = row[left];
          if (prev && (!prev.type || prev.type === "paragraph")) name = cellText(prev);
        }
        fields.push({
          id,
          name: name || id,
          options: (Array.isArray(cell.options) ? cell.options : []).map((o: any) => ({
            value: String(o?.value ?? ""),
            text: String(o?.text ?? o?.value ?? ""),
          })),
        });
      });
    }
  }
  return fields;
};

/**
 * 고르는 칸에 저장된 값을 화면에 보이는 글(option text)로 바꾼다.
 * 저장된 값이 없으면 화면(select)은 첫 선택지를 보이지만 저장된 것은 없다. 화면과 다르게 "정보 없음"으로 읽던 것(#732 가치분야·역량분야)을
 * 첫 선택지 글에 그 사실을 붙여 돌려준다.
 */
export const readSyllabusChoiceText = (info: any, field: TSyllabusChoiceField): string => {
  const raw = info ? info[field.id] ?? (field.name ? info[field.name] : undefined) : undefined;
  if (raw == null || raw === "") {
    const first = field.options[0];
    return first?.text ? `${first.text} (고른 값이 저장되지 않아 화면에 첫 선택지로 보임)` : "";
  }
  const value = String(raw);
  return field.options.find((o) => o.value === value)?.text || value;
};
