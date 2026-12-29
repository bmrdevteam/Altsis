/**
 * 붙여넣거나 입력한 날짜 글을 저장 모양(YYYY-MM-DD)으로. 없는 날짜나 모르는 모양이면 null.
 * 받는 모양: 2026-10-05, 2026.10.5, 2026/10/5, 2026. 10. 05. (월), 20261005
 */
export const formatSheetDateText = (text: string): string | null => {
  const m =
    /^(\d{4})\s*[-./]\s*(\d{1,2})\s*[-./]\s*(\d{1,2})\.?(?:\s*\([^)]*\))?$/.exec(text.trim()) ??
    /^(\d{4})(\d{2})(\d{2})$/.exec(text.trim());
  if (!m) return null;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (month < 1 || month > 12 || day < 1 || day > lastDay) return null;
  return `${m[1]}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
};
