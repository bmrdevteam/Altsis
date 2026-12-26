import i18n from "i18n";
import { useState } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "contexts/authContext";
import useAPIv2 from "hooks/useAPIv2";
import { messageFromBody } from "hooks/_message";
import Button from "components/button/Button";
import Popup from "components/popup/Popup";
import UserTextTrans from "i18n/UserTextTrans";
import { TAiLibraryItem } from "types/schools";
import enroll from "style/pages/enrollment.module.scss";
import bStyle from "pages/boards/boards.module.scss";
import { canAccessAlterLibrary, isLibraryStaffAuth } from "./libraryAccess";
import { UNTITLED_ITEM_TITLE } from "./libraryDefaults";
import { canEditLibraryItem, canPromoteLibraryItem } from "./libraryFilters";
import { alertLibraryError, downloadAsMarkdown, downloadFromUrl, isPdfItem, withoutExtension } from "./libraryFiles";
import { TLibraryFields } from "./LibraryChips";
import LibraryCompose, { TLibraryDraft } from "./LibraryCompose";
import LibraryItemView from "./LibraryItemView";
import LibraryList from "./LibraryList";
import { TLibraryMenuItem } from "./LibraryMenu";
import LibraryReplaceInput, { useReplaceInput } from "./LibraryReplaceInput";
import LibraryUpload from "./LibraryUpload";
import { useLibraryItems } from "./useLibraryItems";
import { useLibraryPanel } from "./useLibraryPanel";
import style from "./alterLibrary.module.scss";

const AlterLibrary = () => {
  const { currentUser, currentSchool, currentSeason, currentRegistration } = useAuth();
  const { AIAPI } = useAPIv2();
  const [items, setItems] = useState<TAiLibraryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState<TAiLibraryItem | null>(null);
  const [uploading, setUploading] = useState(false);
  const { panel, go, leaveRef } = useLibraryPanel();
  const replaceInput = useReplaceInput();

  const allowed = canAccessAlterLibrary({
    auth: currentUser?.auth,
    role: currentRegistration?.role,
    school: currentSchool,
    season: currentSeason,
    userId: currentUser?._id,
    user: currentUser,
  });
  const isStaff = isLibraryStaffAuth(currentUser?.auth, currentUser, currentSchool?._id);
  const scope = { school: currentSchool?._id || "", season: currentSeason?._id };

  useLibraryItems(() => AIAPI.RAiLibrary({ query: scope }), setItems, setLoading, !!allowed && !!scope.school, [allowed, scope.school, scope.season]);

  if (!currentUser) return null;
  if (!allowed) return <Navigate to="/" replace />;

  const put = (item: TAiLibraryItem) => setItems((prev) => prev.map((it) => (it._id === item._id ? item : it)));
  const add = (added: TAiLibraryItem[]) => setItems((prev) => [...added, ...prev.filter((it) => !added.some((one) => one._id === it._id))]);
  const editable = (item: TAiLibraryItem) => canEditLibraryItem(item, { userId: currentUser._id, auth: currentUser.auth, user: currentUser, schoolId: currentSchool?._id });

  const formOf = (file: File, fields: Record<string, string> = {}) => {
    const form = new FormData();
    Object.entries(fields).forEach(([key, value]) => form.append(key, value));
    form.append("file", file);
    return form;
  };

  const readFile = (file: File, kind: TLibraryFields["kind"]) => AIAPI.CAiLibraryFileText({ query: scope, data: formOf(file, { kind }) });

  /** 학습정보는 원문을 함께 저장하고, 지침은 파일의 글이 항목의 글이 된다. */
  const uploadOne = async (file: File, { kind, visibility, skillTags }: TLibraryFields) => {
    const title = withoutExtension(file.name);
    if (kind === "learning") {
      return AIAPI.CAiLibraryUpload({ query: scope, data: formOf(file, { kind, visibility, title, skillTags: skillTags.join(",") }) });
    }
    const { content, extractNotice } = await readFile(file, kind);
    if (!content) throw new Error(messageFromBody(extractNotice));
    const { item } = await AIAPI.CAiLibraryItem({ data: { ...scope, kind, visibility, title, content, skillTags } });
    return { item, extractNotice };
  };

  const save = async (draft: TLibraryDraft, release: () => void) => {
    const data = { ...draft, title: draft.title.trim() || UNTITLED_ITEM_TITLE, ...scope };
    try {
      const { item } =
        panel.kind === "compose" && panel.itemId ? await AIAPI.UAiLibraryItem({ params: { itemId: panel.itemId }, data }) : await AIAPI.CAiLibraryItem({ data });
      release();
      add([item]);
      go({ kind: "view", itemId: item._id }, { replace: true });
    } catch (err) {
      alertLibraryError(err);
    }
  };

  const replaceFile = async (item: TAiLibraryItem, file: File) => {
    try {
      const { item: next, extractNotice } = await AIAPI.CAiLibraryFile({ params: { itemId: item._id }, query: scope, data: formOf(file) });
      put(next);
      if (extractNotice) alert(messageFromBody(extractNotice));
      return next;
    } catch (err) {
      alertLibraryError(err);
      return null;
    }
  };

  const reread = async (item: TAiLibraryItem) => {
    if (!window.confirm(i18n.t("pages:alterLibrary.rereadConfirm"))) return;
    try {
      const { item: next, extractNotice } = await AIAPI.CAiLibraryReread({ params: { itemId: item._id }, query: scope });
      put(next);
      alert(extractNotice ? messageFromBody(extractNotice) : i18n.t("pages:alterLibrary.rereadDone"));
    } catch (err) {
      alertLibraryError(err);
    }
  };

  const promote = async (item: TAiLibraryItem) => {
    if (!window.confirm(i18n.t("pages:alterLibrary.promoteConfirm", { title: item.title || i18n.t("pages:alterLibrary.untitled") }))) return;
    try {
      const { item: next } = await AIAPI.UAiLibraryItem({ params: { itemId: item._id }, data: { visibility: "school", ...scope } });
      put(next);
    } catch (err) {
      alertLibraryError(err);
    }
  };

  const remove = async () => {
    if (!deleting) return;
    try {
      await AIAPI.DAiLibraryItem({ params: { itemId: deleting._id }, query: scope });
      setItems((prev) => prev.filter((it) => it._id !== deleting._id));
      setDeleting(null);
      if (panel.kind !== "list") go({ kind: "list" }, { replace: true });
    } catch (err) {
      alertLibraryError(err);
    }
  };

  const urlOf = async (item: TAiLibraryItem, view = false) => (await AIAPI.RAiLibraryDownload({ params: { itemId: item._id }, query: { ...scope, view } })).url;

  const download = async (item: TAiLibraryItem) => {
    if (!item.fileKey) return downloadAsMarkdown(item);
    try {
      return downloadFromUrl(await urlOf(item));
    } catch (err) {
      return alertLibraryError(err);
    }
  };

  const open = (item: TAiLibraryItem) => go({ kind: "view", itemId: item._id });
  const edit = (item: TAiLibraryItem) => go({ kind: "compose", itemId: item._id });

  /** 보기 화면의 「⋯」 메뉴. */
  const moreOf = (item: TAiLibraryItem): TLibraryMenuItem[] => {
    const canEdit = editable(item);
    const menu: TLibraryMenuItem[] = [];
    if (canEdit && item.fileKey) {
      menu.push({ key: "replace", icon: "refresh", label: i18n.t("pages:alterLibrary.replaceFile"), onClick: () => replaceInput.pick((file) => replaceFile(item, file)) });
      menu.push({ key: "reread", icon: "article", label: i18n.t("pages:alterLibrary.reread"), onClick: () => reread(item) });
    }
    if (canPromoteLibraryItem(item, currentUser.auth, currentUser, currentSchool?._id)) {
      menu.push({ key: "promote", icon: "school", label: i18n.t("pages:alterLibrary.promote"), onClick: () => promote(item) });
    }
    if (canEdit) menu.push({ key: "delete", icon: "trash", label: i18n.t("pages:alterLibrary.delete"), danger: true, onClick: () => setDeleting(item) });
    return menu;
  };

  /** 목록 줄의 단추. */
  const actionsOf = (item: TAiLibraryItem): TLibraryMenuItem[] => [
    ...(isPdfItem(item) ? [{ key: "original", icon: "preview", label: i18n.t("pages:alterLibrary.original"), onClick: () => open(item) }] : []),
    ...(editable(item) ? [{ key: "edit", icon: "edit", label: i18n.t("pages:alterLibrary.edit"), onClick: () => edit(item) }] : []),
    { key: "download", icon: "download", label: i18n.t("pages:alterLibrary.download"), onClick: () => download(item) },
    ...moreOf(item).filter((action) => action.key === "promote" || action.key === "delete"),
  ];

  const itemId = panel.kind === "list" ? undefined : panel.itemId;
  const current = itemId ? items.find((it) => it._id === itemId) || null : null;

  const body = () => {
    // 주소로 바로 들어오면 목록을 읽은 뒤에 연다. 없거나 볼 수 없는 항목이면 목록을 보인다.
    if (itemId && loading) return <p className={style.empty}>{i18n.t("pages:alterLibrary.loading")}</p>;
    if (panel.kind === "view" && current) {
      return (
        <LibraryItemView
          key={current._id}
          item={current}
          editable={editable(current)}
          menu={moreOf(current)}
          loadOriginalUrl={() => urlOf(current, true)}
          onBack={() => go({ kind: "list" })}
          onEdit={() => edit(current)}
          onDownload={() => download(current)}
        />
      );
    }
    if (panel.kind === "compose" && (!panel.itemId || (current && editable(current)))) {
      return (
        <LibraryCompose
          key={panel.itemId || "new"}
          item={current}
          items={items}
          isStaff={isStaff}
          leaveRef={leaveRef}
          onBack={() => go(current ? { kind: "view", itemId: current._id } : { kind: "list" }, { replace: true })}
          onSave={save}
          readFile={readFile}
          replaceFile={replaceFile}
        />
      );
    }
    return <LibraryList items={items} loading={loading} actionsOf={actionsOf} onOpen={open} onNew={() => go({ kind: "compose" })} onUpload={() => setUploading(true)} />;
  };

  return (
    <div className={`${enroll.section} ${bStyle.page}`}>
      <div className={style.page}>{body()}</div>
      <LibraryReplaceInput control={replaceInput} />
      {uploading ? <LibraryUpload isStaff={isStaff} uploadOne={uploadOne} onUploaded={add} onClose={() => setUploading(false)} /> : null}
      {deleting ? (
        <Popup
          title={i18n.t("pages:alterLibrary.deleteTitle")}
          setState={() => setDeleting(null)}
          closeBtn
          style={{ maxWidth: "420px", width: "100%" }}
          footer={
            <Button type="ghost" onClick={remove}>
              {i18n.t("pages:alterLibrary.delete")}
            </Button>
          }
        >
          <p>
            <UserTextTrans i18n={i18n} ns="pages" i18nKey="alterLibrary.deleteConfirm" values={{ title: deleting.title || i18n.t("pages:alterLibrary.untitled") }} components={{ strong: <strong /> }} />
          </p>
        </Popup>
      ) : null}
    </div>
  );
};

export default AlterLibrary;
