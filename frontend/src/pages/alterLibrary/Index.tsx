import i18n from "i18n";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "contexts/authContext";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { messageFromBody } from "hooks/_message";
import Button from "components/button/Button";
import Popup from "components/popup/Popup";
import { MarkdownEditor, MarkdownViewer } from "components/markdown";
import Svg from "assets/svg/Svg";
import UserTextTrans from "i18n/UserTextTrans";
import { UNTITLED_ITEM_TITLE } from "./libraryDefaults";
import {
  TAiLibraryItem,
  TAiLibraryKind,
  TAiLibraryVisibility,
  TAlterSkillId,
} from "types/schools";
import { canAccessAlterLibrary, isLibraryStaffAuth } from "./libraryAccess";
import { useLibraryItems } from "./useLibraryItems";
import {
  ALL_SKILLS_TONE,
  FILE_BADGE_TONE,
  LIBRARY_SKILL_LABELS,
  TLibraryChipTone,
  TLibraryListFilter,
  canEditLibraryItem,
  canPromoteLibraryItem,
  filterLibraryItems,
  INSTRUCTION_CHAR_HINT,
  kindLabel,
  libraryFilterCounts,
  skillLabel,
  skillTone,
  visibilityLabel,
} from "./libraryFilters";
import enroll from "style/pages/enrollment.module.scss";
import CollapsibleFilterBar, {
  FilterCollapseToggle,
} from "pages/boards/CollapsibleFilterBar";
import {
  FILTER_BAR_OPEN_KEYS,
  useFilterBarOpen,
} from "pages/boards/filterBarOpen";
import aStyle from "pages/boards/altBoard/altBoard.module.scss";
import bStyle from "pages/boards/boards.module.scss";
import mergeStyle from "components/mergeFilter/mergeFilter.module.scss";
import style from "./alterLibrary.module.scss";
import { composeIsEmpty, useComposeGuard } from "./composeGuard";

type Panel =
  | { kind: "list" }
  | { kind: "view"; itemId: string }
  | { kind: "compose"; itemId?: string };

const FILTERS: Array<{
  id: TLibraryListFilter;
  labelKey: `pages:alterLibrary.${"filter.all" | "kind.instruction" | "kind.learning" | "vis.personal" | "vis.shared" | "vis.school"}`;
  icon: string;
  tone: TLibraryChipTone;
}> = [
  { id: "all", labelKey: "pages:alterLibrary.filter.all", icon: "list", tone: "All" },
  { id: "instruction", labelKey: "pages:alterLibrary.kind.instruction", icon: "edit", tone: "Draft" },
  { id: "learning", labelKey: "pages:alterLibrary.kind.learning", icon: "file", tone: "Optional" },
  { id: "personal", labelKey: "pages:alterLibrary.vis.personal", icon: "settings", tone: "Direct" },
  { id: "shared", labelKey: "pages:alterLibrary.vis.shared", icon: "link", tone: "Scheduled" },
  { id: "school", labelKey: "pages:alterLibrary.vis.school", icon: "school", tone: "Submitted" },
];

const CHIP_TONE_CLASS: Record<TLibraryChipTone, string> = {
  All: bStyle.filterChipToneAll,
  Draft: bStyle.filterChipToneDraft,
  Optional: bStyle.filterChipToneOptional,
  Direct: bStyle.filterChipToneDirect,
  Scheduled: bStyle.filterChipToneScheduled,
  Submitted: bStyle.filterChipToneSubmitted,
  Pending: bStyle.filterChipTonePending,
  Closed: bStyle.filterChipToneClosed,
  Activity: style.chipToneActivity,
  Form: style.chipToneForm,
  Grade: style.chipToneGrade,
};

const BADGE_TONE_CLASS: Record<TLibraryChipTone, string> = {
  All: style.badgeAll,
  Draft: aStyle.badgeDraft,
  Optional: aStyle.badgeOptional,
  Direct: aStyle.badgeDirect,
  Scheduled: aStyle.badgeScheduled,
  Submitted: aStyle.badgeSubmitted,
  Pending: aStyle.badgePending,
  Closed: aStyle.badgeClosed,
  Activity: style.badgeActivity,
  Form: style.badgeForm,
  Grade: style.badgeGrade,
};

const ChipIcon = ({ type }: { type: string }) => (
  <span className={bStyle.filterChipIcon} aria-hidden>
    <Svg type={type} width="12px" height="12px" />
  </span>
);

const FilterChip = ({
  icon,
  tone,
  label,
  active,
  onClick,
}: {
  icon?: string;
  tone: TLibraryChipTone;
  label: string;
  active: boolean;
  onClick: () => void;
}) => (
  <button
    type="button"
    className={`${bStyle.filterChip} ${CHIP_TONE_CLASS[tone]} ${
      active ? bStyle.filterChipActive : ""
    }`}
    aria-pressed={active}
    onClick={onClick}
  >
    {icon ? <ChipIcon type={icon} /> : null}
    {label}
  </button>
);

const visibilityBadgeClass = (item: TAiLibraryItem) => {
  if (item.visibility === "personal") return aStyle.badgeDirect;
  if (item.visibility === "shared") return aStyle.badgeScheduled;
  return aStyle.badgeSubmitted;
};

const kindBadgeClass = (kind: TAiLibraryKind) =>
  kind === "instruction" ? aStyle.badgeDraft : aStyle.badgeOptional;

const AlterLibrary = () => {
  const {
    currentUser,
    currentSchool,
    currentSeason,
    currentRegistration,
  } = useAuth();
  const { AIAPI } = useAPIv2();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const listFileInputRef = useRef<HTMLInputElement>(null);

  const allowed = canAccessAlterLibrary({
    auth: currentUser?.auth,
    role: currentRegistration?.role,
    school: currentSchool,
    season: currentSeason,
    userId: currentUser?._id,
    user: currentUser,
  });
  const isStaff = isLibraryStaffAuth(
    currentUser?.auth,
    currentUser,
    currentSchool?._id
  );
  const schoolMongoId = currentSchool?._id || "";
  const seasonId = currentSeason?._id;

  const [items, setItems] = useState<TAiLibraryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [panel, setPanel] = useState<Panel>({ kind: "list" });
  const [keyword, setKeyword] = useState("");
  const { open: filterBarOpen, onToggle: toggleFilterBar } = useFilterBarOpen(
    FILTER_BAR_OPEN_KEYS.library
  );
  const [listFilter, setListFilter] = useState<TLibraryListFilter>("all");
  const [deleteItem, setDeleteItem] = useState<TAiLibraryItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [formKind, setFormKind] = useState<TAiLibraryKind>("learning");
  const [formVisibility, setFormVisibility] =
    useState<TAiLibraryVisibility>("personal");
  const [formTitle, setFormTitle] = useState("");
  const [formContent, setFormContent] = useState("");
  const [formSkillTags, setFormSkillTags] = useState<TAlterSkillId[]>([]);

  const queryBase = () => ({
    school: schoolMongoId,
    season: seasonId,
  });

  useLibraryItems(
    () => AIAPI.RAiLibrary({ query: { school: schoolMongoId, season: seasonId } }),
    setItems,
    setLoading,
    !!allowed && !!schoolMongoId,
    [allowed, schoolMongoId, seasonId]
  );

  const displayed = useMemo(
    () => filterLibraryItems(items, { keyword, filter: listFilter }),
    [items, keyword, listFilter]
  );
  const counts = useMemo(() => libraryFilterCounts(items), [items]);
  const hasListFilters = !!keyword.trim() || listFilter !== "all";

  const viewing = useMemo(() => {
    if (panel.kind !== "view") return null;
    return items.find((i) => i._id === panel.itemId) || null;
  }, [panel, items]);

  const guard = useComposeGuard(panel.kind === "compose", { kind: formKind, visibility: formVisibility, title: formTitle, content: formContent, skillTags: formSkillTags }); // 쓴 글 지키기(#2570)
  const openCompose = (item?: TAiLibraryItem) => {
    guard.open(item ? { kind: item.kind, visibility: item.visibility || "school", title: item.title || "", content: item.content || "", skillTags: (item.skillTags || []) as string[] } : { kind: "learning", visibility: isStaff ? "school" : "personal", title: "", content: "", skillTags: [] });
    if (item) {
      setFormKind(item.kind);
      setFormVisibility(item.visibility || "school");
      setFormTitle(item.title || "");
      setFormContent(item.content || "");
      setFormSkillTags((item.skillTags || []) as TAlterSkillId[]);
      setPanel({ kind: "compose", itemId: item._id });
      return;
    }
    setFormKind("learning");
    setFormVisibility(isStaff ? "school" : "personal");
    setFormTitle("");
    setFormContent("");
    setFormSkillTags([]);
    setPanel({ kind: "compose" });
  };

  const toggleSkill = (id: TAlterSkillId) => setFormSkillTags((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const handleSave = async () => {
    try {
      setSaving(true);
      const data = {
        kind: isStaff ? formKind : "learning",
        visibility:
          isStaff || formVisibility !== "school"
            ? formVisibility
            : "personal",
        title: formTitle.trim() || UNTITLED_ITEM_TITLE,
        content: formContent,
        skillTags: formSkillTags,
        ...queryBase(),
      };
      guard.open(null);
      if (panel.kind === "compose" && panel.itemId) {
        const { item } = await AIAPI.UAiLibraryItem({
          params: { itemId: panel.itemId },
          data,
        });
        setItems((prev) =>
          prev.map((it) => (it._id === item._id ? item : it))
        );
        setPanel({ kind: "view", itemId: item._id });
      } else {
        const { item } = await AIAPI.CAiLibraryItem({ data });
        setItems((prev) => [item, ...prev]);
        setPanel({ kind: "view", itemId: item._id });
      }
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setSaving(false);
    }
  };

  const handleUpload = async (
    file: File,
    options?: { visibility?: TAiLibraryVisibility; title?: string }
  ) => {
    try {
      setUploading(true);
      const form = new FormData();
      form.append("file", file);
      form.append("kind", "learning");
      form.append(
        "visibility",
        options?.visibility || formVisibility
      );
      form.append("title", options?.title || formTitle.trim() || file.name);
      if (formSkillTags.length && !options) {
        form.append("skillTags", formSkillTags.join(","));
      }
      if (seasonId) form.append("season", seasonId);
      form.append("school", schoolMongoId);
      const { item, extractWarning, extractNotice } = await AIAPI.CAiLibraryUpload({
        query: queryBase(),
        data: form,
      });
      setItems((prev) => [item, ...prev.filter((i) => i._id !== item._id)]); guard.open(null);
      setPanel({ kind: "view", itemId: item._id });
      if (extractWarning) alert(messageFromBody(extractNotice ?? { message: extractWarning }));
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
      if (listFileInputRef.current) listFileInputRef.current.value = "";
    }
  };

  const handleDelete = async () => {
    if (!deleteItem) return;
    try {
      await AIAPI.DAiLibraryItem({
        params: { itemId: deleteItem._id },
        query: queryBase(),
      });
      setItems((prev) => prev.filter((i) => i._id !== deleteItem._id));
      setDeleteItem(null);
      setPanel({ kind: "list" });
    } catch (err) { ALERT_ERROR(err); }
  };

  const handlePromote = async (item: TAiLibraryItem) => {
    if (!window.confirm(i18n.t("pages:alterLibrary.promoteConfirm", { title: item.title || i18n.t("pages:alterLibrary.untitled") }))) return;
    try {
      const { item: next } = await AIAPI.UAiLibraryItem({
        params: { itemId: item._id },
        data: { visibility: "school", ...queryBase() },
      });
      setItems((prev) => prev.map((it) => (it._id === next._id ? next : it)));
    } catch (err) { ALERT_ERROR(err); }
  };

  const handleDownload = async (item: TAiLibraryItem) => {
    try {
      const { url } = await AIAPI.RAiLibraryDownload({
        params: { itemId: item._id },
        query: queryBase(),
      });
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (err) { ALERT_ERROR(err); }
  };

  const openItem = (item: TAiLibraryItem) => {
    setPanel({ kind: "view", itemId: item._id });
  };

  const renderMetaBadges = (item: TAiLibraryItem) => (
    <div className={aStyle.formCardMeta}>
      <span
        className={`${aStyle.formCardBadge} ${kindBadgeClass(item.kind)}`}
      >
        {kindLabel(item.kind)}
      </span>
      <span
        className={`${aStyle.formCardBadge} ${visibilityBadgeClass(item)}`}
      >
        {visibilityLabel(item)}
      </span>
      {item.fileName ? (
        <span
          className={`${aStyle.formCardBadge} ${BADGE_TONE_CLASS[FILE_BADGE_TONE]}`}
        >
          {i18n.t("pages:alterLibrary.file")}
        </span>
      ) : null}
      {item.skillTags?.length ? (
        item.skillTags.map((id) => (
          <span
            key={id}
            className={`${aStyle.formCardBadge} ${BADGE_TONE_CLASS[skillTone(id)]}`}
          >
            {skillLabel(id)}
          </span>
        ))
      ) : (
        <span
          className={`${aStyle.formCardBadge} ${BADGE_TONE_CLASS[ALL_SKILLS_TONE]}`}
        >
          {i18n.t("pages:alterLibrary.allSkills")}
        </span>
      )}
      {item.ownerName || item.ownerId ? (
        <span>{item.ownerName || item.ownerId}</span>
      ) : null}
    </div>
  );

  if (!currentUser) return null;
  if (!allowed) {
    return <Navigate to="/" replace />;
  }

  const composeIsEdit = panel.kind === "compose" && !!panel.itemId;
  const showInstructionToggle = isStaff;
  const instructionMode = formKind === "instruction";

  const deletePopup = deleteItem ? (
    <Popup
      title={i18n.t("pages:alterLibrary.deleteTitle")}
      setState={(v: boolean) => {
        if (!v) setDeleteItem(null);
      }}
      closeBtn
      style={{ maxWidth: "420px", width: "100%" }}
      footer={
        <Button type="ghost" onClick={handleDelete}>
          {i18n.t("pages:alterLibrary.delete")}
        </Button>
      }
    >
      <p>
        <UserTextTrans i18n={i18n} ns="pages" i18nKey="alterLibrary.deleteConfirm" values={{ title: deleteItem.title || i18n.t("pages:alterLibrary.untitled") }} components={{ strong: <strong /> }} />
      </p>
    </Popup>
  ) : null;

  const pageWrap = (inner: ReactNode) => (
    <div className={`${enroll.section} ${bStyle.page}`}>
      {inner}
      {deletePopup}
    </div>
  );

  if (panel.kind === "view" && viewing) {
    const editable = canEditLibraryItem(viewing, {
      userId: currentUser._id,
      auth: currentUser.auth,
      user: currentUser,
      schoolId: currentSchool?._id,
    });
    return pageWrap(
      <div className={aStyle.builderContainer}>
        <div className={aStyle.builderHeader}>
          <div className={aStyle.builderHeaderLeft}>
            <button
              type="button"
              className={aStyle.backBtn}
              onClick={() => setPanel({ kind: "list" })}
              title={i18n.t("pages:alterLibrary.list")}
              aria-label={i18n.t("pages:alterLibrary.list")}
            >
              <Svg type="chevronLeft" width="20px" height="20px" />
            </button>
            <span className={aStyle.rendererHeaderTitle}>
              {viewing.title || i18n.t("pages:alterLibrary.untitledParen")}
            </span>
            <span
              className={`${aStyle.formCardBadge} ${kindBadgeClass(
                viewing.kind
              )}`}
            >
              {kindLabel(viewing.kind)}
            </span>
            <span
              className={`${aStyle.formCardBadge} ${visibilityBadgeClass(
                viewing
              )}`}
            >
              {visibilityLabel(viewing)}
            </span>
          </div>
          <div className={aStyle.builderHeaderActions}>
            {editable ? (
              <button
                type="button"
                className={aStyle.formCardIconBtn}
                onClick={() => openCompose(viewing)}
                title={i18n.t("pages:alterLibrary.edit")}
                aria-label={i18n.t("pages:alterLibrary.edit")}
              >
                <Svg type="edit" width="20px" height="20px" />
              </button>
            ) : null}
            {canPromoteLibraryItem(
              viewing,
              currentUser.auth,
              currentUser,
              currentSchool?._id
            ) ? (
              <button
                type="button"
                className={aStyle.formCardIconBtn}
                onClick={() => handlePromote(viewing)}
                title={i18n.t("pages:alterLibrary.promote")}
                aria-label={i18n.t("pages:alterLibrary.promote")}
              >
                <Svg type="school" width="20px" height="20px" />
              </button>
            ) : null}
            {viewing.fileKey ? (
              <button
                type="button"
                className={aStyle.formCardIconBtn}
                onClick={() => handleDownload(viewing)}
                title={i18n.t("pages:alterLibrary.download")}
                aria-label={i18n.t("pages:alterLibrary.download")}
              >
                <Svg type="download" width="20px" height="20px" />
              </button>
            ) : null}
            {editable ? (
              <button
                type="button"
                className={`${aStyle.formCardIconBtn} ${aStyle.formCardIconBtnDanger}`}
                onClick={() => setDeleteItem(viewing)}
                title={i18n.t("pages:alterLibrary.delete")}
                aria-label={i18n.t("pages:alterLibrary.delete")}
              >
                <Svg type="trash" width="20px" height="20px" />
              </button>
            ) : null}
          </div>
        </div>
        <div className={aStyle.builderBody}>
          <div className={aStyle.gfCard}>
            <div className={style.cardPad}>
              {renderMetaBadges(viewing)}
            </div>
          </div>
          <div className={`${aStyle.gfCard} ${aStyle.titleCard}`}>
            <div className={aStyle.titleCardBody}>
              {viewing.kind === "learning" ? (
                <div className={style.markdownWrap}>
                  <MarkdownViewer content={viewing.content || ""} />
                </div>
              ) : (
                <pre className={style.preview}>
                  {viewing.content?.trim() || i18n.t("pages:alterLibrary.noContent")}
                </pre>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (panel.kind === "compose") {
    return pageWrap(
      <div className={aStyle.builderContainer}>
        <div className={aStyle.builderHeader}>
          <div className={aStyle.builderHeaderLeft}>
            <button
              type="button"
              className={aStyle.backBtn}
              onClick={() => guard.confirmLeave() && setPanel({ kind: "list" })}
              title={i18n.t("pages:alterLibrary.cancel")}
              aria-label={i18n.t("pages:alterLibrary.cancel")}
            >
              <Svg type="chevronLeft" width="20px" height="20px" />
            </button>
            <span className={aStyle.rendererHeaderTitle}>
              {composeIsEdit ? i18n.t("pages:alterLibrary.editItem") : i18n.t("pages:alterLibrary.newItem")}
            </span>
          </div>
          <div className={aStyle.builderHeaderActions}>
            <button
              type="button"
              className={`${bStyle.textBtn} ${bStyle.textBtnActive} ${style.saveBtn}`}
              onClick={handleSave}
              disabled={saving || composeIsEmpty(formTitle, formContent)}
            >
              {composeIsEdit ? i18n.t("pages:alterLibrary.save") : i18n.t("pages:alterLibrary.create")}
            </button>
          </div>
        </div>
        <div className={aStyle.builderBody}>
          <div className={aStyle.gfCard}>
            <div className={style.cardPad}>
              {showInstructionToggle ? (
                <div className={style.fieldGroup}>
                  <span className={aStyle.titleCardEyebrow}>{i18n.t("pages:alterLibrary.type")}</span>
                  <div
                    className={bStyle.filterChipRow}
                    role="radiogroup"
                    aria-label={i18n.t("pages:alterLibrary.type")}
                  >
                    <FilterChip
                      icon="edit"
                      tone="Draft"
                      label={i18n.t("pages:alterLibrary.kind.instruction")}
                      active={formKind === "instruction"}
                      onClick={() => { if (formKind === "instruction") return; setFormKind("instruction"); setFormContent(guard.toInstruction(formContent)); }}
                    />
                    <FilterChip
                      icon="file"
                      tone="Optional"
                      label={i18n.t("pages:alterLibrary.kind.learning")}
                      active={formKind === "learning"}
                      onClick={() => { if (formKind === "learning") return; setFormKind("learning"); setFormContent(guard.toLearning(formContent)); }}
                    />
                  </div>
                </div>
              ) : (
                <p className={style.hint}>
                  {i18n.t("pages:alterLibrary.teacherOnlyLearning")}
                </p>
              )}
              <div className={style.fieldGroup}>
                <span className={aStyle.titleCardEyebrow}>{i18n.t("pages:alterLibrary.scope")}</span>
                <div
                  className={bStyle.filterChipRow}
                  role="radiogroup"
                  aria-label={i18n.t("pages:alterLibrary.scope")}
                >
                  {isStaff ? (
                    <FilterChip
                      icon="school"
                      tone="Submitted"
                      label={i18n.t("pages:alterLibrary.vis.official")}
                      active={formVisibility === "school"}
                      onClick={() => setFormVisibility("school")}
                    />
                  ) : null}
                  <FilterChip
                    icon="link"
                    tone="Scheduled"
                    label={i18n.t("pages:alterLibrary.vis.shared")}
                    active={formVisibility === "shared"}
                    onClick={() => setFormVisibility("shared")}
                  />
                  <FilterChip
                    icon="settings"
                    tone="Direct"
                    label={i18n.t("pages:alterLibrary.vis.personal")}
                    active={formVisibility === "personal"}
                    onClick={() => setFormVisibility("personal")}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className={`${aStyle.gfCard} ${aStyle.titleCard}`}>
            <div className={aStyle.titleCardBody}>
              <label className={aStyle.titleCardEyebrow} htmlFor="lib-title">
                {i18n.t("pages:alterLibrary.itemTitle")}
              </label>
              <input
                id="lib-title"
                className={aStyle.gfTitleInput}
                placeholder={i18n.t("pages:alterLibrary.itemTitle")}
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
              />
              <span className={aStyle.titleCardEyebrow}>{i18n.t("pages:alterLibrary.content")}</span>
              {instructionMode ? (
                <>
                  <textarea
                    className={style.textarea}
                    value={formContent}
                    onChange={(e) => setFormContent(e.target.value)}
                    maxLength={8000}
                    placeholder={i18n.t("pages:alterLibrary.instructionPlaceholder")}
                  />
                  <p className={style.hint}>
                    {i18n.t("pages:alterLibrary.charHint", { n: formContent.length.toLocaleString(), hint: INSTRUCTION_CHAR_HINT.toLocaleString() })}
                  </p>
                </>
              ) : (
                <MarkdownEditor
                  value={formContent}
                  onChange={setFormContent}
                  placeholder={i18n.t("pages:alterLibrary.learningPlaceholder")}
                  minHeight="360px"
                />
              )}
              {!instructionMode && !composeIsEdit ? (
                <div className={style.composeFileAction}>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.docx,.txt,.hwp"
                    style={{ display: "none" }}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file && formContent.trim() && !window.confirm(i18n.t("pages:alterLibrary.replaceWithFile"))) { e.target.value = ""; return; }
                      if (file) handleUpload(file);
                    }}
                  />
                  <button
                    type="button"
                    className={bStyle.textBtn}
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading}
                  >
                    <Svg type="upload" width="16px" height="16px" />
                    {uploading ? i18n.t("pages:alterLibrary.uploading") : i18n.t("pages:alterLibrary.addFile")}
                  </button>
                  <p className={style.hint}>
                    {i18n.t("pages:alterLibrary.fileHint")}
                  </p>
                </div>
              ) : null}
            </div>
          </div>

          <div className={aStyle.gfCard}>
            <div className={style.cardPad}>
              <div className={style.fieldGroup}>
                <span className={aStyle.titleCardEyebrow}>{i18n.t("pages:alterLibrary.skills")}</span>
                <p className={style.hint}>
                  {i18n.t("pages:alterLibrary.skillsHint")}
                </p>
                <div
                  className={bStyle.filterChipRow}
                  role="group"
                  aria-label={i18n.t("pages:alterLibrary.skills")}
                >
                  {LIBRARY_SKILL_LABELS.map((s) => {
                    const active = formSkillTags.includes(s.id);
                    return (
                    <FilterChip
                      key={s.id}
                      tone={s.tone}
                      label={i18n.t(s.labelKey)}
                      active={active}
                      onClick={() => toggleSkill(s.id)}
                    />
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return pageWrap(
    <>
      <div className={bStyle.header}>
        <div className={enroll.title} style={{ margin: 0 }}>
          {i18n.t("pages:alterLibrary.title")}
        </div>
      </div>
      <div style={{ paddingTop: 20 }}>
        <section className={aStyle.formSectionPanel}>
          <div className={aStyle.formSectionHeaderStatic}>
            <div className={aStyle.formSectionHeaderMain}>
              <h3 className={aStyle.formSectionTitle}>{i18n.t("pages:alterLibrary.items")}</h3>
              <span className={aStyle.formSectionCount}>
                {displayed.length}
              </span>
            </div>
            <div className={aStyle.formListToolbar}>
              <FilterCollapseToggle
                open={filterBarOpen}
                onToggle={toggleFilterBar}
              />
              <button
                type="button"
                className={bStyle.iconBtn}
                onClick={() => openCompose()}
                title={i18n.t("pages:alterLibrary.newItem")}
                aria-label={i18n.t("pages:alterLibrary.newItem")}
              >
                <Svg type="plus" width="18px" height="18px" />
              </button>
              <button
                type="button"
                className={bStyle.iconBtn}
                onClick={() => listFileInputRef.current?.click()}
                disabled={uploading}
                title={i18n.t("pages:alterLibrary.addFile")}
                aria-label={i18n.t("pages:alterLibrary.addFile")}
              >
                <Svg type="upload" width="18px" height="18px" />
              </button>
              <input
                ref={listFileInputRef}
                type="file"
                accept=".pdf,.docx,.txt,.hwp"
                style={{ display: "none" }}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    handleUpload(file, {
                      visibility: isStaff ? "school" : "personal",
                      title: file.name,
                    });
                  }
                }}
              />
            </div>
          </div>
          <div className={aStyle.formSectionBody}>
            <p className={style.sectionHint}>
              {i18n.t("pages:alterLibrary.sectionHint")}
            </p>
            <CollapsibleFilterBar open={filterBarOpen}>
              <div className={mergeStyle.mergeSearchBar}>
                <div className={mergeStyle.mergeSearchInputWrap}>
                  <span className={mergeStyle.mergeSearchIcon}>
                    <Svg type="search" width="18px" height="18px" />
                  </span>
                  <input
                    className={mergeStyle.mergeSearchInput}
                    type="search"
                    placeholder={i18n.t("pages:alterLibrary.searchPlaceholder")}
                    value={keyword}
                    onChange={(e) => setKeyword(e.target.value)}
                  />
                </div>
              </div>
              <div
                className={bStyle.filterChipRow}
                role="radiogroup"
                aria-label={i18n.t("pages:alterLibrary.filterLabel")}
              >
                {FILTERS.map((f) => {
                  const active =
                    f.id === "all"
                      ? listFilter === "all"
                      : listFilter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      className={`${bStyle.filterChip} ${
                        CHIP_TONE_CLASS[f.tone]
                      } ${active ? bStyle.filterChipActive : ""}`}
                      aria-pressed={active}
                      onClick={() => setListFilter(f.id)}
                    >
                      <ChipIcon type={f.icon} />
                      {i18n.t(f.labelKey)} {counts[f.id]}
                    </button>
                  );
                })}
                {hasListFilters ? (
                  <button
                    type="button"
                    className={bStyle.filterChipReset}
                    onClick={() => {
                      setKeyword("");
                      setListFilter("all");
                    }}
                  >
                    {i18n.t("pages:alterLibrary.reset")}
                  </button>
                ) : null}
              </div>
            </CollapsibleFilterBar>
            {loading ? (
              <div className={aStyle.emptyState}>{i18n.t("pages:alterLibrary.loading")}</div>
            ) : displayed.length === 0 ? (
              <div className={aStyle.emptyState}>
                {items.length === 0
                  ? i18n.t("pages:alterLibrary.emptyAll")
                  : i18n.t("pages:alterLibrary.emptyFiltered")}
              </div>
            ) : (
              <div className={aStyle.formCardList}>
                {displayed.map((item) => {
                  const editable = canEditLibraryItem(item, {
                    userId: currentUser._id,
                    auth: currentUser.auth,
                    user: currentUser,
                    schoolId: currentSchool?._id,
                  });
                  const instruction = item.kind === "instruction";
                  return (
                    <div
                      key={item._id}
                      className={`${aStyle.formCard} ${aStyle.formCardInteractive}`}
                      onClick={() => openItem(item)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          openItem(item);
                        }
                      }}
                    >
                      <div className={aStyle.formCardMain}>
                        <div
                          className={`${aStyle.formCardLeadIcon} ${
                            instruction
                              ? aStyle.formCardLeadIconDraft
                              : aStyle.formCardLeadIconInfo
                          }`}
                          aria-hidden
                        >
                          <Svg
                            type={instruction ? "edit" : "file"}
                            width="20px"
                            height="20px"
                          />
                        </div>
                        <div className={aStyle.formCardLeft}>
                          <div className={aStyle.formCardTitle}>
                            {item.title || i18n.t("pages:alterLibrary.untitledParen")}
                          </div>
                          {renderMetaBadges(item)}
                        </div>
                      </div>
                      <div className={aStyle.formCardRight}>
                        {editable ? (
                          <button
                            type="button"
                            className={aStyle.formCardIconBtn}
                            title={i18n.t("pages:alterLibrary.edit")}
                            aria-label={i18n.t("pages:alterLibrary.edit")}
                            onClick={(e) => {
                              e.stopPropagation();
                              openCompose(item);
                            }}
                          >
                            <Svg type="edit" width="16px" height="16px" />
                          </button>
                        ) : null}
                        {canPromoteLibraryItem(
                          item,
                          currentUser.auth,
                          currentUser,
                          currentSchool?._id
                        ) ? (
                          <button
                            type="button"
                            className={aStyle.formCardIconBtn}
                            title={i18n.t("pages:alterLibrary.promote")}
                            aria-label={i18n.t("pages:alterLibrary.promote")}
                            onClick={(e) => {
                              e.stopPropagation();
                              handlePromote(item);
                            }}
                          >
                            <Svg type="school" width="16px" height="16px" />
                          </button>
                        ) : null}
                        {item.fileKey ? (
                          <button
                            type="button"
                            className={aStyle.formCardIconBtn}
                            title={i18n.t("pages:alterLibrary.download")}
                            aria-label={i18n.t("pages:alterLibrary.download")}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDownload(item);
                            }}
                          >
                            <Svg type="download" width="16px" height="16px" />
                          </button>
                        ) : null}
                        {editable ? (
                          <button
                            type="button"
                            className={`${aStyle.formCardIconBtn} ${aStyle.formCardIconBtnDanger}`}
                            title={i18n.t("pages:alterLibrary.delete")}
                            aria-label={i18n.t("pages:alterLibrary.delete")}
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteItem(item);
                            }}
                          >
                            <Svg type="trash" width="16px" height="16px" />
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>
    </>
  );
};

export default AlterLibrary;
