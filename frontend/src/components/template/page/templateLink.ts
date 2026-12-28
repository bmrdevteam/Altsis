/** 템플릿 하나를 가리키는 주소. 보드 목록이 이 주소를 보고 템플릿 창을 연다. */
const KEY = "template";
export const templatePath = (id: string): string => `/boards?${KEY}=${encodeURIComponent(id)}`;
export const linkedTemplate = (search: string): string | null => new URLSearchParams(search).get(KEY);
