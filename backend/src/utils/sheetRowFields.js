/**
 * 시트 응답 목록(GET /alt-sheet-rows)에서 받을 칸 고르기.
 *
 * 표 보기는 화면에 보이는 칸만 쓰는데, 응답 전부를 본문(기안문 등)까지 받으면
 * 응답이 많은 양식에서 몇 MB를 내려받게 된다. `fields=a,b`를 주면 양식 칸 중
 * 그 칸만 남기고 나머지 칸 값은 DB에서 꺼내지 않는다.
 * 행 정보(_respondent, _submittedAt 등)와 양식 칸이 아닌 data 키(_quiz_score 등)는 그대로 받는다.
 */

/**
 * @param {object[]} fields - 양식 칸
 * @param {unknown} rawFields - 쿼리 `fields` 값 (없으면 전체)
 * @returns {Record<string, 0> | undefined} 몽고 제외 투영, 전체면 undefined
 */
export function sheetRowFieldsProjection(fields = [], rawFields) {
  if (typeof rawFields !== "string") return undefined;
  const keep = new Set(
    rawFields
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean)
  );
  const dropped = fields
    .map((f) => String(f?._id ?? ""))
    .filter((id) => id && !keep.has(id));
  if (dropped.length === 0) return undefined;
  return Object.fromEntries(dropped.map((id) => [`data.${id}`, 0]));
}
