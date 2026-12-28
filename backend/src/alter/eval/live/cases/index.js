/** 측정 문제 묶음. 이름 → 묶음. 모두 qualityScore.checkCase 하나로 채점한다. */
import baseline from "./baseline.js";
import chain, { chainCheck } from "./chain.js";
import chat from "./chat.js";
import daybrief from "./daybrief.js";
import daybrief2 from "./daybrief2.js";
import forms from "./forms.js";
import haetsal from "./haetsal.js";
import newTools from "./newTools.js";
import office from "./office.js";
import regress from "./regress.js";
import skill, { viaAgent } from "./skill.js";
import teacher from "./teacher.js";
import web from "./web.js";

export const EVAL_CASE_SETS = { haetsal, baseline, newtools: newTools, regress, daybrief, daybrief2, chat, skill, "skill-agent": viaAgent(skill), office, teacher, forms, web, chain, "chain-check": chainCheck };
