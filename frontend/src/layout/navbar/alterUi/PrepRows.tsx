/** 설정 카드의 줄들: 형태, 바탕, 지침, 더 보기, 그리고 하나·여럿을 고르는 줄 */
import i18n from "i18n";
import type { ReactNode } from "react";
import AnswerIcon from "./answerIcons";
import GuidelinePicker from "./GuidelinePicker";
import PrepChoices, { type TPrepChoice } from "./PrepChoices";
import PrepSection, { pickedText } from "./PrepSection";
import { MUST_HAVE, shapesOf, type TShape } from "./shapes";
import { plainSetupWord } from "./setupWords";
import card from "./ToneCard.module.scss";
import type { TGuidelineItem } from "./types";
import type { PrepKind } from "./draftUi";
import type { TSetupPicks } from "./useSetupPicks";

export type TOption = { id: string; label: string };

/** 하나만 고르는 칩 묶음 */
export const oneOf = (name: string, options: TOption[], value: string, onChange: (id: string) => void) => (
  <PrepChoices name={name} items={options.map(({ id, label }) => ({ key: id, label, on: id === value, pick: () => onChange(id) }))} />
);

/** 하나만 고르는 줄 */
export const OneOf = ({ label, hint, name, options, value, onChange }: { label: string; hint?: string; name: string; options: TOption[]; value: string; onChange: (id: string) => void }) => (
  <PrepSection label={label} hint={hint} value={options.find((o) => o.id === value)?.label}>
    {oneOf(name, options, value, onChange)}
  </PrepSection>
);

type ManyProps = { label: string; hint?: string; items: TPrepChoice[]; emptyText: string; required?: boolean; /** 접힌 줄의 값 뒤에 붙일 말 */ also?: string; children?: ReactNode };

/** 여럿을 고르는 줄. 고를 것이 없으면 그 까닭을 적는다. */
export const ManyOf = ({ label, hint, items, emptyText, required, also, children }: ManyProps) => (
  <PrepSection label={label} hint={hint} required={required && items.length > 0} value={[pickedText(items.filter(({ on }) => on).map((item) => item.short || item.label)), also].filter(Boolean).join(" · ")}>
    {items.length ? <PrepChoices items={items} /> : <p className={card.pickNote}>{emptyText}</p>}
    {children}
  </PrepSection>
);

const inGroups = (shapes: readonly TShape[]) => {
  const names = Array.from(new Set(shapes.map(({ group }) => group || "")));
  return names.map((name) => ({ name, shapes: shapes.filter(({ group = "" }) => group === name) }));
};

/** 형태: 고르지 않으면 요청을 읽고 정한다. type은 열린 양식의 종류 */
export const ShapeRow = ({ kind, picks, type }: { kind: PrepKind; picks: TSetupPicks; type?: string }) => {
  const shapes = shapesOf(kind).filter((one) => !type || one.type === type);
  const chip = ({ id, name }: TShape): TPrepChoice => ({ key: id || "auto", label: id ? plainSetupWord(name) : name, on: id === (picks.shape?.id ?? ""), pick: () => picks.setShape(id) });
  const byRequest = { id: "", name: i18n.t("alter:prep.byRequest") };
  const groups = inGroups(shapes);
  return (
    <PrepSection strong label={i18n.t("alter:prep.shape")} value={picks.shape ? plainSetupWord(picks.shape.name) : byRequest.name}>
      {groups.length > 1 ? (
        <>
          <PrepChoices name="shape" items={[chip(byRequest)]} />
          {groups.map(({ name, shapes: some }) => (
            <div key={name} className={card.group} role="group" aria-label={plainSetupWord(name)}>
              <span aria-hidden>{plainSetupWord(name)}</span>
              <PrepChoices name="shape" items={some.map(chip)} />
            </div>
          ))}
        </>
      ) : (
        <PrepChoices name="shape" items={[byRequest, ...shapes].map(chip)} />
      )}
    </PrepSection>
  );
};

/** 붙인 파일과 붙이는 길. 입력창의 첨부와 같은 것이다. */
export type TBasisFiles = { list: { name: string; uploading?: boolean }[]; add: () => void; remove: (index: number) => void; disabled: boolean };

type BasisProps = {
  picks: TSetupPicks;
  files: TBasisFiles;
  hint?: string;
  /** 서버가 읽는 자료 밖의 것: 평가의 참고 칸, 지난 응답, 웹 그림 */
  more?: TPrepChoice[];
  /** 늘 읽어서 끌 수 없는 것 */
  always?: string[];
  /** children에서 고른 것의 이름 */
  named?: string[];
  children?: ReactNode;
};

const FILES_MAX = 3;

/** 바탕: 쓰기 전에 읽는 자료. 켜고 끄고, 파일을 더한다. */
export const BasisRow = ({ picks, files, hint, more = [], always = [], named = [], children }: BasisProps) => {
  const chips: TPrepChoice[] = [
    ...picks.sources.map(({ id, name, on, count }) => {
      const label = plainSetupWord(name);
      return { key: id, label: count > 1 ? `${label} ${count}` : label, on, pick: () => picks.toggleSource(id) };
    }),
    ...more,
  ];
  const reading = [...always, ...named, ...chips.filter(({ on }) => on).map(({ short, label }) => short || label), ...files.list.map(({ name }) => name)];
  return (
    <PrepSection strong label={i18n.t("alter:prep.basis")} hint={hint} value={reading.length > 5 ? pickedText(reading) : reading.join(", ")}>
      {children}
      <div className={card.chips}>
        {always.map((name) => (
          <span key={name} className={`${card.chip} ${card.fixed}`}>{name}</span>
        ))}
        {chips.length ? <PrepChoices items={chips} /> : null}
        {files.list.map(({ name, uploading }, index) => (
          <span key={`${name}-${index}`} className={`${card.chip} ${card.split} ${card.fixed}`}>
            <span className={card.fileName} title={name}>{uploading ? i18n.t("alter:attach.uploadingNamed", { name }) : name}</span>
            <button type="button" aria-label={i18n.t("alter:attach.remove", { name })} disabled={uploading} onClick={() => files.remove(index)}>
              <AnswerIcon name="close" size={16} />
            </button>
          </span>
        ))}
        {files.list.length < FILES_MAX ? (
          <button type="button" className={card.addFile} disabled={files.disabled} onClick={files.add}>
            <AnswerIcon name="plus" size={16} />
            {i18n.t("alter:prep.addFile")}
          </button>
        ) : null}
      </div>
    </PrepSection>
  );
};

export type TGuides = { items: TGuidelineItem[]; picked: string[]; toggle: (id: string) => void };
type GuidesProps = TGuides & { label?: string; prefix?: string; emptyText?: string; loading: boolean; opened: string | null; onOpen: (key: string) => void };

/** 지침과 학습정보를 고르는 칸 */
export const GuidePicker = ({ items, picked, toggle, prefix, emptyText = i18n.t("alter:prep.guideEmpty"), loading, opened, onOpen }: GuidesProps) => (
  <GuidelinePicker items={items} selectedIds={picked} expandedId={opened} loading={loading} expandKeyPrefix={prefix} emptyText={emptyText} onToggleChecked={toggle} onToggleExpanded={onOpen} />
);
export const guideNames = ({ items, picked }: Pick<TGuides, "items" | "picked">) => items.filter(({ _id }) => picked.includes(_id)).map(({ title }) => title);

export const GuidesRow = (guides: GuidesProps) => (
  <PrepSection label={i18n.t("alter:prep.guidelines")} hint={i18n.t("alter:prep.guideHint")} value={pickedText(guideNames(guides))}>
    <GuidePicker {...guides} />
  </PrepSection>
);

/** said: 처음 값에서 바꾼 것. 접힌 줄에 함께 보인다 */
export type TMore = { label: string; said?: string; body: ReactNode };

/** 더 보기: 덜 바꾸는 것들. 접힌 줄에 무엇이 들었는지 적는다. */
export const MoreRow = ({ items }: { items: (TMore | false | null)[] }) => {
  const shown = items.filter((one): one is TMore => !!one);
  if (!shown.length) return null;
  return (
    <PrepSection quiet label={i18n.t("alter:prep.more")} value={shown.map(({ label, said }) => (said ? `${label} ${said}` : label)).join(", ")}>
      {shown.map(({ label, body }) => (
        <div key={label} className={card.part} role="group" aria-label={label}>
          <span aria-hidden>{label}</span>
          {body}
        </div>
      ))}
    </PrepSection>
  );
};

/** 활동에 꼭 넣을 것 */
export const mustHaveMore = ({ must, toggleMust }: TSetupPicks): TMore => {
  const items = MUST_HAVE.map(({ id, name }) => ({ key: id, label: plainSetupWord(name), on: must.includes(id), pick: () => toggleMust(id) }));
  return { label: i18n.t("alter:prep.mustHave"), said: pickedText(items.filter(({ on }) => on).map(({ label }) => label)), body: <PrepChoices items={items} /> };
};
