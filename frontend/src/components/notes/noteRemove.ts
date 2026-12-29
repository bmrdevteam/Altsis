import i18n from "i18n";

/** 메모지를 지워도 되는지 묻는다. 붙인 파일이 있으면 어디로 가는지도 알린다. */
export const confirmRemove = (files: unknown[]): boolean => window.confirm(i18n.t(files.length ? "common:note.removeWithFiles" : "common:note.removeConfirm"));
