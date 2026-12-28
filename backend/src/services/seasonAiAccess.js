/**
 * Domain-facing path for alter/policy. This file only re-exports the check.
 * Other domain files still cannot import alter.
 */

export {
  loadGuidelinesTemplateContext,
  resolveAlterContext,
} from "../alter/policy/access.js";
export { isSchoolPlace, schoolPlace } from "../alter/core/place.js";
export { withoutSeason } from "../alter/core/withoutSeason.js";
