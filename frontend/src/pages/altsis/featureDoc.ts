/** 기능 설명: documentation/features의 키마다 문서 하나, 기능마다 조각 하나 */
import { KEYS, TKey } from "./guideKeys";
import { readGuideDoc, readLinks, TDocLink, TSection } from "./guideSections";

export type TFeature = {
  id: string;
  key: TKey;
  title: string;
  intro: string;
  who: string;
  path: string[];
  /** 시연 장면(components/screenDemo/scenes.ts)의 이름 */
  scene: string | null;
  does: string[];
  notes: string[];
  lessons: TDocLink[];
};
export type TFeatureGroup = { key: TKey; title: string; features: TFeature[] };

const readFeature = ({ title, marks, intro, label, lists }: TSection, key: TKey): TFeature => ({
  id: marks[0],
  key,
  title,
  intro,
  who: label["누가"] ?? label.Who ?? "",
  path: (label["가는 길"] ?? label.Where ?? "").split(/\s*›\s*/).filter(Boolean),
  scene: marks[1] ?? null,
  does: lists["하는 일"] ?? lists["What it does"] ?? [],
  notes: lists["알아 두기"] ?? lists["Good to know"] ?? [],
  lessons: readLinks(label["따라 하기"] ?? label.Lessons),
});

export const readFeatures = (docs: Record<string, string>): TFeatureGroup[] =>
  KEYS.map((key) => {
    const { title, sections } = readGuideDoc(docs[`features/${key}.md`]);
    return { key, title, features: sections.map((section) => readFeature(section, key)) };
  });

/** 찾는 말의 낱말이 모두 들어 있는 기능 */
export const matchFeature = ({ title, intro, who, path, does, notes }: TFeature, query: string): boolean => {
  const text = [title, intro, who, ...path, ...does, ...notes].join(" ").toLowerCase();
  return query.toLowerCase().split(/\s+/).every((word) => text.includes(word));
};
