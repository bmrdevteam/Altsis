/**
 * 사용자가 고른 모델(기본 모델·고급 모델)을 턴에 입힌다.
 *
 * 「고급 모델」을 고른 턴은 처음부터 끝까지 고급 모델이 처리한다. 어떤 작업에 쓸지 코드가 정하지 않는다
 * (2026-12-26 사용자: "사용처를 자꾸 정하지 말고 사용자가 선택하고 사용한 비용을 alt로 표시"). 쓴 양은 모델 배수로 센
 * Alt(constants/aiAltRates.js)로 사용자 하루 한도·아카데미 월 한도에 쌓이고, 그 한도로만 제한한다.
 *
 * 입히는 곳은 loadAcademyForAi 한 곳이다(aiCredentials.js). 바꾸는 것은 모델 이름뿐이고 공급자·키·저장된 설정은 그대로라
 * 학생 정보도 학원이 고른 공급자 밖으로 나가지 않는다. 실패해도 기본 모델로 몰래 바꾸지 않고 오류로 알린다.
 *
 * 켜는 길: 사용자가 고른 턴, 측정 회차(tier=upper).
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { NO_UPPER_MODEL, upperModelsFor } from "../constants/aiUpperModels.js";
import { aiRunOverride, providerOfModel } from "./aiRunOverride.js";

const picked = new AsyncLocalStorage();

/** 사용자가 고른 모델로 fn을 부른다. */
export const withPickedQuality = (quality, fn) => (quality === "upper" ? picked.run("upper", fn) : fn());

/** 이 턴에 고급 모델을 쓰는가: 사용자가 「고급 모델」을 골랐거나 측정 회차가 tier=upper로 정했을 때. */
export const upperTierOn = () => aiRunOverride()?.tier === "upper" || picked.getStore() === "upper";

/**
 * 이 학원이 쓸 고급 모델. 설정에서 고른 모델, 정하지 않았거나 고른 모델이 더는 후보가 아니면 첫 후보, 「쓰지 않음」이면 빈 글.
 * 측정 회차가 upper=<모델>로 후보를 정했으면 그것(같은 공급자일 때만).
 * @param {{ aiProvider?: string, aiModel?: string, aiUpperModel?: string }} academy
 */
export const upgradeFor = (academy, table) => {
  const provider = String(academy?.aiProvider || "");
  const model = String(academy?.aiModel || "");
  const trial = aiRunOverride()?.upper;
  if (trial) return providerOfModel(trial) === provider && trial !== model ? trial : "";
  if (academy?.aiUpperModel === NO_UPPER_MODEL) return "";
  const choices = upperModelsFor(provider, model, table);
  return choices.includes(academy?.aiUpperModel) ? academy.aiUpperModel : choices[0] || "";
};

/** 이 턴이 쓸 모델을 입힌 학원 정보. 고급 모델을 고르지 않았거나 고를 모델이 없으면 받은 그대로. */
export const withTurnModel = (academy, table) => {
  const upper = upperTierOn() ? upgradeFor(academy, table) : "";
  return upper ? { ...academy, aiModel: upper } : academy;
};
