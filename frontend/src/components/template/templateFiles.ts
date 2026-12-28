/**
 * @file 템플릿 파일(#2804)을 브라우저에서 읽고 쓰는 일과, 파일마다의 결과를 세는 일.
 * 본문을 검사하고 바꾸는 일은 서버가 한다(services/templateConverter/templateFile.js). 여기서는 JSON으로 읽고 저장할 뿐이다.
 */
import i18n from "i18n";
import {
  DEFAULTS_ACTIONS,
  TDefaultsAction,
  TFileRow,
  TFileStatus,
  TTemplateFile,
} from "types/template";

/** 파일 이름에 쓸 수 없는 글자를 뺀 이름. 비면 template */
export const templateFileName = (title: string) =>
  `${
    (title || "")
      .replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 80) || "template"
  }.template.json`;

/** 템플릿 파일을 내려받게 한다 */
export const saveTemplateFile = (file: TTemplateFile) => {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(file, null, 2)], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = templateFileName(file.title);
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

/** 고른 파일을 JSON으로 읽는다. 읽지 못하면 던진다 */
export const readJsonFile = (file: File): Promise<unknown> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => {
      try {
        resolve(JSON.parse(String(reader.result)));
      } catch (err) {
        reject(err);
      }
    };
    reader.readAsText(file);
  });

/** 서버가 「같은 이름이 이미 있다」로 거절했는지(409 TITLE_IN_USE) */
export const isTitleInUse = (err: any) =>
  err?.response?.status === 409 &&
  err.response.data?.message === "TITLE_IN_USE";

/** 기본 템플릿을 맞춘 결과의 요약: 「넣은 것 28 · 뺀 것 30」. 한 일이 없는 갈래는 적지 않는다 */
const defaultsSummary = (rows: Pick<TFileRow, "status" | "action">[]): string => {
  const done = DEFAULTS_ACTIONS.map((action) => ({
    action,
    n: rows.filter((row) => row.action === action && row.status === "done")
      .length,
  })).filter(({ n }) => n > 0);
  const failed = rows.filter((row) => row.status === "failed").length;
  return (
    [
      ...done.map(({ action, n }) =>
        i18n.t(`common:template.defaults.sum.${action}`, { n }),
      ),
      ...(failed > 0
        ? [i18n.t("common:template.pack.sum.failed", { n: failed })]
        : []),
    ].join(" · ") || i18n.t("common:template.defaults.none")
  );
};

/** 한 줄 요약: 「들어간 것 3 · 건너뛴 것 1」에 실패가 있으면 「실패 1」이 붙는다. 이름 검사에 멈춘 것은 세지 않는다 */
export const fileSummary = (
  rows: Pick<TFileRow, "status" | "action">[],
): string => {
  if (rows.some((row) => row.action)) return defaultsSummary(rows);
  const count = (status: TFileStatus) =>
    rows.filter((row) => row.status === status).length;
  const say = (status: Exclude<TFileStatus, "check">) =>
    i18n.t(`common:template.pack.sum.${status}`, { n: count(status) });
  return [
    say("done"),
    say("skipped"),
    ...(count("failed") > 0 ? [say("failed")] : []),
  ].join(" · ");
};

/** 줄 끝에 붙는 글: 「넣음」 「건너뜀 · 이미 있음」 「실패」 「이름 검사」 */
export const fileRowNote = (
  status: TFileStatus,
  action?: TDefaultsAction,
): string => {
  if (action && status === "done")
    return i18n.t(`common:template.defaults.state.${action}`);
  if (status === "check") return i18n.t("common:template.nameCheck.title");
  const state = i18n.t(`common:template.pack.state.${status}`);
  return status === "skipped"
    ? `${state} · ${i18n.t("common:template.pack.reason.exists")}`
    : state;
};
