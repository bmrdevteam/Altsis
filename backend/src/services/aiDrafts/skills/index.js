/**
 * 따로 파일로 둔 초안 스킬 목록(#874).
 * 새 스킬은 이 폴더에 파일(나눠야 하면 폴더) 하나를 만들어 registerDraftSkill로 등록하고, 여기에 import 한 줄을 더한다.
 * 스킬 파일은 ../kernel과 ../registry.js만 부르고 다른 스킬 파일은 부르지 않는다.
 *
 * 기존 9개 실행기는 아직 aiSkills.js 안에 있고 그 파일 끝에서 등록한다.
 */
import "./deck/index.js";
import "./sheet/index.js";
import "./site/index.js";
