/**
 * @file 견본 고르기 창: 왼쪽에서 내용을, 위에서 스타일을 고르면 오른쪽에 그대로 그려진다.
 * 「이 견본으로 시작」을 누르면 새 문서로 연다(저장은 사용자가 한다). 내용과 스타일은 따로 고른다.
 */
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import Button from "components/button/Button";
import { EDITOR_MODES, TEditorMode } from "components/editorModes/editorModes";
import SourceView from "components/editorModes/SourceView";
import { docIcon } from "components/editorModes/sources";
import MarkdownWysiwygView from "components/markdown/MarkdownWysiwygView";
import Popup from "components/popup/Popup";
import Svg from "assets/svg/Svg";
import { ALERT_ERROR } from "hooks/useAPIv2";
import type { TDocStart } from "pages/boards/postMode/docStart";
import { drawSample, sampleStart, TDrawnSample } from "./drawSample";
import { LOOK_IDS, LOOKS, TLookId } from "./looks";
import { artSvg } from "./render/art";
import { sampleContext } from "./sampleContext";
import { SAMPLES } from "./samples";
import type { TSample, TSampleGroup } from "./types";
import style from "./samples.module.scss";

type Props = {
  /** 견본에 적을 학교 이름 */
  school?: string;
  onStart: (start: TDocStart) => void;
  onClose: () => void;
};

const ofMode = (mode: TEditorMode) => SAMPLES.filter((sample) => sample.mode === mode);

const groupsOf = (samples: TSample[]) => {
  const groups = new Map<TSampleGroup, TSample[]>();
  samples.forEach((sample) => groups.set(sample.group, [...(groups.get(sample.group) ?? []), sample]));
  return Array.from(groups);
};

const Preview = ({ drawn }: { drawn: TDrawnSample }) =>
  drawn.mode === "document" ? (
    <div className={style.paper}>
      <MarkdownWysiwygView content={drawn.content} />
    </div>
  ) : (
    <SourceView mode={drawn.mode} content={drawn.content} />
  );

const SamplePicker = ({ school, onStart, onClose }: Props) => {
  const { t } = useTranslation("boards");
  const [sample, setSample] = useState<TSample>(SAMPLES[0]);
  const [lookId, setLookId] = useState<TLookId>(LOOK_IDS[0]);
  const [drawn, setDrawn] = useState<{ key: string; made: TDrawnSample } | null>(null);
  const [failed, setFailed] = useState(false);
  const [starting, setStarting] = useState(false);
  const context = useMemo(() => sampleContext(school), [school]);
  const art = useMemo(() => LOOK_IDS.map((id) => [id, artSvg(LOOKS[id])] as const), []);
  const key = `${sample.id}/${lookId}`;
  const ready = drawn?.key === key;

  useEffect(() => {
    let alive = true;
    setFailed(false);
    drawSample(sample, LOOKS[lookId], context)
      .then((made) => alive && setDrawn({ key: `${sample.id}/${lookId}`, made }))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [sample, lookId, context]);

  const start = async () => {
    if (!drawn || !ready) return;
    setStarting(true);
    try {
      onStart(await sampleStart(drawn.made));
    } catch (err) {
      ALERT_ERROR(err);
      setStarting(false);
    }
  };

  return (
    <Popup title={t("sample.title")} setState={onClose} closeBtn style={{ maxWidth: "1240px", width: "100%" }}>
      <div className={style.picker}>
        <div className={style.contents}>
          <div className={style.modes} role="group" aria-label={t("sample.modeLabel")}>
            {EDITOR_MODES.map((mode) => (
              <button key={mode} type="button" aria-pressed={sample.mode === mode} onClick={() => sample.mode !== mode && setSample(ofMode(mode)[0])}>
                <Svg type={docIcon(mode)} width="18px" height="18px" />
                {t(`sample.mode.${mode}`)}
              </button>
            ))}
          </div>
          <div className={style.list}>
            {groupsOf(ofMode(sample.mode)).map(([group, items]) => (
              <section key={group}>
                <h4>{t(`sample.group.${group}`)}</h4>
                {items.map((item) => (
                  <button key={item.id} type="button" aria-pressed={item.id === sample.id} onClick={() => setSample(item)}>
                    <strong>{t(`sample.name.${item.id}`)}</strong>
                    <span>{t(`sample.hint.${item.id}`)}</span>
                  </button>
                ))}
              </section>
            ))}
          </div>
        </div>
        <div className={style.stage}>
          <div className={style.top}>
            <div className={style.looks} role="group" aria-label={t("sample.lookLabel")}>
              {art.map(([id, svg]) => (
                <button key={id} type="button" aria-pressed={id === lookId} title={t(`sample.lookHint.${id}`)} onClick={() => setLookId(id)}>
                  {/* 앱이 가진 그림이다(사용자가 쓴 글이 섞이지 않는다) */}
                  <i aria-hidden style={{ background: LOOKS[id].cover }} dangerouslySetInnerHTML={{ __html: svg }} />
                  {t(`sample.look.${id}`)}
                </button>
              ))}
            </div>
            <Button type="ghost" className={style.start} onClick={start} disabled={!ready || starting}>
              {t("sample.start")}
            </Button>
          </div>
          <p className={style.hint}>{t(`sample.lookHint.${lookId}`)}</p>
          <div className={style.preview} data-mode={sample.mode} aria-busy={!ready && !failed} role="region" aria-label={t("sample.preview")} tabIndex={0}>
            {failed ? <p role="alert">{t("sample.failed")}</p> : drawn && drawn.made.mode === sample.mode && <Preview key={drawn.key} drawn={drawn.made} />}
          </div>
        </div>
      </div>
    </Popup>
  );
};

export default SamplePicker;
