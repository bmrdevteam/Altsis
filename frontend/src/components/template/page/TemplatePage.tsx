/**
 * 템플릿 창: 왼쪽에서 종류와 템플릿을 고르면 오른쪽에 완성된 모습이 바로 그려진다(샘플 고르기 창과 같은 짜임).
 * 일을 시작하는 여섯 곳(학교 · 양식 · 보드 · 활동 · 문서 · 드라이브)이 같은 창을 열고, 저마다의 종류가 먼저 보인다.
 * 「적용」은 여는 곳이 맡은 종류(here)면 그 자리에 바로 만들고, 다른 종류면 넣을 곳을 묻는다(ApplyDialog).
 * 고치고 지울 수 있는지는 서버가 준 값(can)대로다. 고칠 수 없는 것도 「사본 만들기」로 고쳐서 새로 올린다.
 * 소유자는 학교가 없어 적용과 공유가 없고, 「전체」 템플릿만 본다(「공개 템플릿」 관리에서 연다).
 */
import { ReactNode, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import i18n from "i18n";
import Svg from "assets/svg/Svg";
import DriveMenu from "components/drive/DriveMenu";
import Popup from "components/popup/Popup";
import { useAuth } from "contexts/authContext";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useTemplateAPI from "hooks/useTemplateAPI";
import { TTemplate, TTemplateContent, TTemplateDetail, TTemplateGroup, TTemplateKind } from "types/template";
import { hasAnySchoolManagerRole } from "utils/schoolManager";
import { saveTemplateFile } from "../templateFiles";
import { groupLabel, groupTemplates, revisionOf, searchTemplates, useCountLabel as countLabel } from "../templateGroups";
import TemplateEditDialog from "../TemplateEditDialog";
import base from "../template.module.scss";
import CopyEditor from "../copy/CopyEditor";
import { copyTitle } from "../copy/copyDraft";
import ApplyDialog from "./ApplyDialog";
import { scenesOf } from "./scenes";
import SceneStrip from "./SceneStrip";
import ShareDialog from "./ShareDialog";
import { onShelf, shelfOf, SHELVES, summaryOf, TAB_ICON, tabOf, tabsFor, TShelf, TTemplateTab } from "./shelf";
import useShelf from "./useShelf";
import style from "./page.module.scss";

/** 여는 곳이 바로 만들 수 있는 종류와 그 일. 실패는 던진다 */
type THere = {
  kinds: readonly TTemplateKind[];
  /** @param content 고른 스타일을 입힌 문서의 글. 스타일을 고르지 않았으면 없다 */
  apply: (template: TTemplate, content?: string) => Promise<void>;
  /** 작성자가 이 종류의 내용을 바꿀 때 다시 담을 것을 고르는 자리 */
  editContent?: (template: TTemplate, onChange: TContentChange) => ReactNode;
};
type TContentChange = (content: TTemplateContent | null) => void;

type Props = {
  tab: TTemplateTab;
  /** 목록 맨 앞에 놓을 묶음(양식 관리에서 열려 있던 탭의 종류) */
  firstGroup?: TTemplateGroup;
  /** 처음 고를 템플릿(공유 주소로 열었을 때) */
  templateId?: string;
  here?: THere;
  /** 양식 세트의 내용을 바꿀 때 담을 것들을 다시 고르는 자리 */
  packContent?: (onChange: TContentChange) => ReactNode;
  /** 다른 창으로 적용했을 때. 여는 곳이 목록을 다시 읽는다 */
  onApplied?: (template: TTemplate) => void;
  /** 이 종류를 볼 때 목록 위에 더 놓을 것(양식 세트 만들기) */
  extra?: { tab: TTemplateTab; node: ReactNode };
  /** 바뀌면 목록을 다시 읽는다 */
  reloadKey?: number;
  onClose: () => void;
};

/** 휴대폰에서는 이보다 적으면 찾기 칸을 두지 않는다 */
const SEARCH_FROM = 8;

type TAsk = "apply" | "share" | "edit" | null;

const TemplatePage = ({ tab: firstTab, firstGroup, templateId, here, packContent, onApplied, extra, reloadKey = 0, onClose }: Props) => {
  const { t } = useTranslation("common");
  const { currentUser } = useAuth();
  const { RTemplate, RTemplateFile, DTemplate } = useTemplateAPI();
  const { templates, failed, load, patch } = useShelf(reloadKey);
  const [tab, setTab] = useState(firstTab);
  /** null이면 아직 고르지 않아, 든 것이 있는 첫 칸을 보인다 */
  const [shelfPick, setShelf] = useState<TShelf | null>(null);
  const [text, setText] = useState("");
  const isOwner = currentUser?.auth === "owner";
  const [allLocales, setAllLocales] = useState(isOwner);
  const [picked, setPicked] = useState<string | null>(templateId ?? null);
  const [sceneKey, setSceneKey] = useState("");
  const [details, setDetails] = useState<Record<string, TTemplateDetail>>({});
  const [lost, setLost] = useState<string | null>(null);
  const [ask, setAsk] = useState<TAsk>(null);
  const [busy, setBusy] = useState(false);
  /** 사본을 고치고 있는 템플릿 */
  const [copying, setCopying] = useState<TTemplateDetail | null>(null);
  const tabs = tabsFor(isOwner || hasAnySchoolManagerRole(currentUser));

  // 공유 주소로 온 템플릿이 있는 종류와 칸을 연다
  const linked = templateId && templates?.find(({ _id }) => _id === templateId);
  useEffect(() => {
    if (!linked) return;
    setTab(tabOf(linked.kind));
    setShelf(shelfOf(linked));
    setAllLocales(isOwner || (Boolean(linked.locale) && linked.locale !== i18n.language));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 찾았을 때 한 번
  }, [Boolean(linked)]);

  const inTab = useMemo(() => (templates ?? []).filter(({ kind }) => tabOf(kind) === tab), [templates, tab]);
  const inShelf = (one: TShelf, all = allLocales) => inTab.filter((template) => onShelf(template, one, all ? undefined : i18n.language));
  const shelf = shelfPick ?? SHELVES.find((one) => inShelf(one).length > 0) ?? "browse";
  const shown = searchTemplates(inShelf(shelf), text);
  const sections = groupTemplates(shown, firstGroup);
  const listed = sections.flatMap(({ items }) => items);
  const missing = Boolean(templateId && picked === templateId && templates && !linked);
  const selected = missing ? null : (listed.find(({ _id }) => _id === picked) ?? listed[0] ?? null);
  const hasOtherLocale = shelf === "browse" && inShelf("browse", true).length > inShelf("browse", false).length;

  const detailKey = selected ? `${selected._id}@${revisionOf(selected)}` : "";
  const detail = details[detailKey];
  const selectedId = selected?._id;
  useEffect(() => {
    if (!selectedId || details[detailKey]) return undefined;
    let live = true;
    setLost(null);
    RTemplate({ params: { _id: selectedId } })
      .then(({ template }) => live && setDetails((prev) => ({ ...prev, [detailKey]: template })))
      .catch(() => live && setLost(detailKey));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 고른 것이 바뀔 때만 읽는다
  }, [RTemplate, detailKey]);

  // 이름은 고치면 목록에 바로 바뀌므로 목록의 것을 쓴다
  const title = selected?.title ?? "";
  const scenes = useMemo(() => (detail ? scenesOf({ ...detail, title }) : []), [detail, title]);
  const scene = scenes.find(({ key }) => key === sceneKey) ?? scenes[0];
  const body = useMemo(() => scene?.body(), [scene]);
  const isHere = Boolean(selected && here?.kinds.includes(selected.kind));

  const apply = async () => {
    if (!selected || busy) return;
    if (!isHere || !here) {
      setAsk("apply");
      return;
    }
    setBusy(true);
    try {
      await here.apply(selected, scene?.content?.());
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setBusy(false);
    }
  };
  const remove = async (template: TTemplate) => {
    if (!window.confirm(t("template.page.removeAsk", { name: template.title }))) return;
    try {
      await DTemplate({ params: { _id: template._id } });
      patch(template._id, null);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };
  const download = (template: TTemplate) =>
    RTemplateFile({ params: { _id: template._id } })
      .then(({ file }) => saveTemplateFile(file))
      .catch(ALERT_ERROR);
  const menuOf = (template: TTemplate) => [
    ...(isHere && ["boardActivity", "boardPost"].includes(template.kind)
      ? [{ key: "boards", icon: "dashboard", label: t("template.page.toBoards"), run: () => setAsk("apply") }]
      : []),
    ...(!isOwner && detail ? [{ key: "copy", icon: "copy", label: t("template.copy.make"), run: () => setCopying(detail) }] : []),
    ...(template.can?.edit ? [{ key: "edit", icon: "write", label: t("template.edit"), run: () => setAsk("edit") }] : []),
    { key: "download", icon: "download", label: t("template.download"), run: () => download(template) },
    ...(template.can?.remove ? [{ key: "remove", icon: "trash", label: t("template.remove"), run: () => remove(template), danger: true, starts: true }] : []),
  ];

  const saved = (template: TTemplate) => {
    if (selected && revisionOf(template) !== revisionOf(selected)) load();
    patch(template._id, template);
    // 범위를 바꾸면 있던 칸에서 빠진다. 옮겨 간 칸을 따라가 고른 것을 잃지 않게 한다
    if (shelf !== "mine") setShelf(shelfOf(template));
    setPicked(template._id);
  };

  const editHere = isHere ? here?.editContent : undefined;
  const contentChoice = selected && (selected.kind === "pack" ? packContent : editHere && ((onChange: TContentChange) => editHere(selected, onChange)));

  const list = () => {
    if (failed) {
      return (
        <p className={base.empty}>
          {t("template.loadFailed")}
          <button type="button" className={base.textBtn} onClick={load}>
            {t("template.retry")}
          </button>
        </p>
      );
    }
    if (!templates) return <p className={base.empty}>{t("template.loading")}</p>;
    if (!listed.length) return <p className={base.empty}>{t(text.trim() ? "template.emptyFiltered" : "template.empty")}</p>;
    return sections.map(({ group, items }) => (
      <section key={group}>
        {sections.length > 1 && <h4>{groupLabel(group)}</h4>}
        {items.map((one) => (
          <button key={one._id} type="button" aria-pressed={one._id === selectedId} onClick={() => setPicked(one._id)}>
            <strong>{one.title}</strong>
            <span>{summaryOf(one)}</span>
          </button>
        ))}
      </section>
    ));
  };

  const stage = () => {
    if (missing || (lost && lost === detailKey)) {
      return (
        <div className={style.lost} role="alert">
          <strong>{t("template.page.noAccess")}</strong>
          <span>{t("template.page.noAccessDesc")}</span>
        </div>
      );
    }
    if (!selected) return null;
    const facts = [selected.createdByName, countLabel(selected), revisionOf(selected) > 1 && t("template.revision", { n: revisionOf(selected) })];
    return (
      <>
        <div className={style.top}>
          <SceneStrip scenes={scenes} current={scene?.key} onPick={setSceneKey} />
          <div className={style.actions}>
            <DriveMenu entries={menuOf(selected)} className={style.more} label={t("template.page.menu", { name: selected.title })} head={<strong>{selected.title}</strong>}>
              <Svg type="horizontalDots" width="20px" height="20px" />
            </DriveMenu>
            {isOwner ? (
              <button type="button" className={base.primaryBtn} disabled={!detail} onClick={() => detail && setCopying(detail)}>
                {t("template.copy.make")}
              </button>
            ) : (
              <>
                <button type="button" className={base.outlineBtn} onClick={() => setAsk("share")}>
                  {t("template.share")}
                </button>
                <button type="button" className={base.primaryBtn} disabled={busy || !detail} onClick={apply}>
                  {t(busy ? "template.applying" : "template.apply")}
                </button>
              </>
            )}
          </div>
        </div>
        <p className={style.hint}>
          <span>{facts.filter(Boolean).join(" · ")}</span>
          <span>{t("template.page.example")}</span>
        </p>
        <div className={style.preview} role="region" aria-label={t("template.page.preview")} aria-busy={!detail} tabIndex={0}>
          {scene ? <div className={style.page}>{body}</div> : <p className={base.empty}>{t("template.loading")}</p>}
        </div>
      </>
    );
  };

  if (copying) {
    return (
      <CopyEditor
        source={{ ...copying, title }}
        title={copyTitle(title, (templates ?? []).filter(({ kind }) => kind === copying.kind).map((one) => one.title))}
        isOwner={isOwner}
        onSaved={(template) => {
          setCopying(null);
          setText("");
          setShelf(isOwner ? "browse" : "mine");
          setPicked(template._id);
          load();
        }}
        onClose={() => setCopying(null)}
      />
    );
  }

  return (
    <>
      <Popup
        title={t("template.title")}
        closeBtn
        setState={(open: boolean) => {
          if (!open && !busy) onClose();
        }}
        style={{ maxWidth: "1240px", width: "100%" }}
      >
        <div className={style.picker}>
          <div className={style.contents}>
            <div className={style.modes} role="group" aria-label={t("template.page.kinds")}>
              {tabs.map((one) => (
                <button
                  key={one}
                  type="button"
                  aria-pressed={one === tab}
                  onClick={() => {
                    setTab(one);
                    setShelf(null);
                    setPicked(null);
                  }}
                >
                  <Svg type={TAB_ICON[one]} width="18px" height="18px" />
                  {t(`template.page.tab.${one}`)}
                </button>
              ))}
            </div>
            {!isOwner && (
              <div className={style.shelves} role="group" aria-label={t("template.share")}>
                {SHELVES.map((one) => (
                  <button key={one} type="button" aria-pressed={one === shelf} onClick={() => setShelf(one)}>
                    {one === "academy" ? t("template.scope.school") : t(`template.page.shelf.${one}`)}
                  </button>
                ))}
              </div>
            )}
            <div className={style.tools} data-few={inShelf(shelf).length < SEARCH_FROM}>
              <input
                type="search"
                className={base.search}
                value={text}
                placeholder={t("template.search")}
                aria-label={t("template.search")}
                onChange={(event) => setText(event.target.value)}
              />
              {!isOwner && (hasOtherLocale || allLocales) && shelf === "browse" && (
                <label className={style.locales}>
                  <input type="checkbox" checked={allLocales} onChange={(event) => setAllLocales(event.target.checked)} />
                  {t("template.allLocales")}
                </label>
              )}
              {extra?.tab === tab && extra.node}
            </div>
            <div className={style.list}>{list()}</div>
          </div>
          <div className={style.stage}>{stage()}</div>
        </div>
      </Popup>
      {selected && ask === "apply" && (
        <ApplyDialog
          template={selected}
          content={scene?.content?.()}
          onUsed={(times) => {
            patch(selected._id, { useCount: (selected.useCount ?? 0) + times });
            onApplied?.(selected);
          }}
          onClose={() => setAsk(null)}
        />
      )}
      {selected && ask === "share" && <ShareDialog key={selected.scope} template={selected} onSaved={saved} onClose={() => setAsk(null)} />}
      {selected && ask === "edit" && (
        <TemplateEditDialog
          template={selected}
          contentChoice={contentChoice || undefined}
          onSaved={(template) => {
            saved(template);
            setAsk(null);
          }}
          onClose={() => setAsk(null)}
        />
      )}
    </>
  );
};

export default TemplatePage;
