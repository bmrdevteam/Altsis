import { ReactNode, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import Ribbon, { TRibbonTab } from "components/editorRibbon/Ribbon";
import RibbonButton from "components/editorRibbon/RibbonButton";
import { useRibbonHost } from "components/editorRibbon/ribbonHost";
import useRibbonTab from "components/editorRibbon/useRibbonTab";
import { useKeepInView } from "components/markdown/hooks/useKeepInView";
import ribbon from "components/editorRibbon/ribbon.module.scss";
import { SITE_BLOCKS, SITE_ELEMENTS, siteBlock, siteElement, siteWords, TSiteBlock, TSiteElement } from "./sitePage";
import { EMBED_KINDS, TEmbedKind } from "./siteEmbed";
import type { TSiteEngine } from "./siteEngine";
import SitePickTools from "./SitePickTools";
import type { TSiteState } from "./siteState";
import { SITE_COLORS } from "./siteStyle";
import style from "./sitePage.module.scss";

const ICONS: Record<TSiteBlock | TSiteElement, string> = {
  cover: "article",
  text: "text",
  cards: "dashboard",
  photo: "image",
  table: "table",
  button: "border",
  heading: "heading",
  paragraph: "text",
  list: "listBullet",
  line: "horizontalRule",
};

const EMBED_ICONS: Record<TEmbedKind, string> = { video: "youtube", map: "place" };

type TToggle = { on: boolean; run: () => void };

type Props = {
  /** 고치는 중인 문서. 코드나 실행 화면이면 null */
  state: TSiteState | null;
  engine: () => TSiteEngine | null;
  onImage: () => void;
  onEmbed: (kind: TEmbedKind) => void;
  onLink: () => void;
  onCrop: () => void;
  onFind: () => void;
  onPage: () => void;
  /** 쪽을 더할 수 있는 문서인가 */
  canPage: boolean;
  panel: TToggle;
  /** 「스타일」 단추 */
  looks?: ReactNode;
  /** 스크립트를 돌려 보기. 돌릴 것이 없으면 null */
  running: TToggle | null;
  phone: TToggle;
  code: TToggle;
};

/** 홈페이지를 고치는 도구 줄 */
const SiteRibbon = ({ state, engine, onImage, onEmbed, onLink, onCrop, onFind, onPage, canPage, panel, looks, running, phone, code }: Props) => {
  const { t } = useTranslation("editor");
  const host = useRibbonHost();
  const [tab, setTab] = useRibbonTab();
  const [coloring, setColoring] = useState(false);
  const palette = useRef<HTMLSpanElement>(null);
  useKeepInView(palette, coloring);
  const now = state?.color || SITE_COLORS[0];

  const color = (
    <span className={ribbon.popup} onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && setColoring(false)}>
      <RibbonButton icon={<i className={ribbon.swatch} style={{ background: now }} />} label={t("site.color")} expanded={coloring} onClick={() => setColoring(!coloring)} />
      {coloring && (
        <span ref={palette} className={ribbon.palette} role="group" aria-label={t("site.color")} data-editor-popup>
          {SITE_COLORS.map((item) => (
            <button
              key={item}
              type="button"
              aria-label={item}
              aria-pressed={item === now}
              onClick={() => {
                setColoring(false);
                engine()?.setColor(item);
              }}
            >
              <i className={ribbon.swatch} style={{ background: item }} />
            </button>
          ))}
        </span>
      )}
    </span>
  );
  const run = running && <RibbonButton icon="play" label={t("site.run")} on={running.on} onClick={running.run} />;

  const writing: TRibbonTab[] = [
    {
      id: "home",
      label: t("ribbon.home"),
      tools: <SitePickTools pick={state?.pick ?? null} engine={engine} onLink={onLink} onImage={onImage} onCrop={onCrop} onFind={onFind} panel={panel.on} onPanel={panel.run} />,
    },
    {
      id: "insert",
      label: t("ribbon.insert"),
      tools: (
        <>
          {canPage && (
            <>
              <RibbonButton icon="file" label={t("site.newPage")} onClick={onPage} />
              <span className={ribbon.line} />
            </>
          )}
          <span className={ribbon.note}>{t("site.sections")}</span>
          {SITE_BLOCKS.map((kind) => (
            <RibbonButton key={kind} icon={ICONS[kind]} label={t(`site.blocks.${kind}`)} onClick={() => engine()?.addSection(siteBlock(kind, siteWords()))} />
          ))}
          <span className={ribbon.line} />
          <span className={ribbon.note}>{t("site.elements")}</span>
          {SITE_ELEMENTS.map((kind) => (
            <RibbonButton
              key={kind}
              icon={ICONS[kind]}
              label={t(`site.blocks.${kind}`)}
              onClick={() => engine()?.add(siteElement(kind, siteWords()), kind === "heading" || kind === "paragraph")}
            />
          ))}
          <RibbonButton icon="image" label={t("site.image")} onClick={onImage} />
          {EMBED_KINDS.map((kind) => (
            <RibbonButton key={kind} icon={EMBED_ICONS[kind]} label={t(`site.embed.${kind}`)} onClick={() => onEmbed(kind)} />
          ))}
        </>
      ),
    },
    {
      id: "design",
      label: t("ribbon.design"),
      tools: (
        <>
          {looks}
          {color}
        </>
      ),
    },
  ];
  const tabs: TRibbonTab[] = [
    ...(state ? writing : []),
    {
      id: "view",
      label: t("ribbon.view"),
      tools: (
        <>
          {run}
          {!code.on && (
            <span className={style.wideOnly}>
              <RibbonButton icon="phone" label={t("site.phone")} on={phone.on} onClick={phone.run} />
            </span>
          )}
          <RibbonButton icon="code" label={t("site.code")} on={code.on} off={!!running?.on} onClick={code.run} />
        </>
      ),
    },
    ...(host.file ? [{ id: "file", label: t("ribbon.file"), tools: host.file }] : []),
  ];

  return (
    <Ribbon
      tabs={tabs}
      tab={tab}
      onTab={setTab}
      undo={{ can: !!state?.canUndo, run: () => engine()?.undo() }}
      redo={{ can: !!state?.canRedo, run: () => engine()?.redo() }}
      trail={run}
    />
  );
};

export default SiteRibbon;
