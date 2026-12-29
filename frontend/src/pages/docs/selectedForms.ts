/** 「문서 관리」에서 추린 양식 목록. 이 기기에 학교마다 기억한다. */
const getStorageKey = (schoolId: string) => `docsSelectedForms_${schoolId}`;

export const getSelectedFormIds = (schoolId: string): string[] => {
  try {
    const stored = window.localStorage.getItem(getStorageKey(schoolId));
    if (stored) {
      return JSON.parse(stored);
    }
  } catch {
    return [];
  }
  return [];
};

export const saveSelectedFormIds = (schoolId: string, ids: string[]) => {
  window.localStorage.setItem(getStorageKey(schoolId), JSON.stringify(ids));
};
