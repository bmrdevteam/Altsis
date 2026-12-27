import i18n from "i18n";

/** 임시글을 저장한 지 얼마나 됐는지 */
const draftAgo = (savedAt: number): string => {
  const mins = Math.floor((Date.now() - savedAt) / 60000);
  if (mins < 1) return i18n.t("editor:ago.now");
  if (mins < 60) return i18n.t("editor:ago.min", { n: mins });
  const hours = Math.floor(mins / 60);
  if (hours < 24) return i18n.t("editor:ago.hour", { n: hours });
  return i18n.t("editor:ago.day", { n: Math.floor(hours / 24) });
};

export default draftAgo;
