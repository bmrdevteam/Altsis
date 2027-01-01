/**
 * 학교 대시보드 수치(학교 관리 「대시보드」 탭). 화면 컨트롤러(controllers/schools.js dashboard)와 Alter 읽기 도구(get_school_dashboard)가 같이 쓴다.
 * 등록·수업 수는 학교(또는 아카데미) 범위, 접속·저장 공간·AI 사용량은 아카데미 전체 수치다(RequestStat·AIUsageLog에 학교 칸이 없음).
 * 저장 공간은 S3 목록을 다 훑어 느리므로 withStorage가 false면 건너뛴다(빈 배열).
 */
import { logger } from "../log/logger.js";
import { AIUsageLog, Registration, RequestStat, Season, Syllabus } from "../models/index.js";
import { dayKey, startOfDayUtc } from "../utils/schoolTime.js";
import { sumAcademyStorageBytes } from "./academyStorage.js";
import { loadSchoolTimeZone } from "./academyTimeZone.js";
import { LOGGED_ALT_TOKENS, loggedAltTokens, TOKENS_PER_ALT } from "../constants/aiAltRates.js";
import {
  aggregateAiDaily,
  aggregateAiPeriodDetails,
  aggregateTraffic,
  buildFieldDeltas,
  getDateKeys,
  getPreviousDateKeys,
} from "./schoolDashboard.js";

/**
 * @param {string} academyId
 * @param {string} schoolId
 * @param {{ period: 7|14|30, scope: "school"|"academy", withStorage?: boolean }} options
 * @returns {Promise<object>} 화면이 받는 dashboard 객체와 같은 꼴
 */
export const buildSchoolDashboard = async (academyId, schoolId, { period, scope, withStorage = true }) => {
  // ── 1. Season / registration / course stats ──
  const seasonFilter =
    scope === "academy" ? {} : { school: schoolId };
  const seasons = await Season(academyId)
    .find(seasonFilter)
    .sort({ year: -1, term: 1 })
    .lean();

  const activeSeasons = seasons.filter((s) => s.isActivated);
  const activeSeasonIds = activeSeasons.map((s) => s._id);
  const allSeasonIds = seasons.map((s) => s._id);

  const registrations = await Registration(academyId)
    .find({ season: { $in: allSeasonIds } })
    .select("season role grade")
    .lean();

  const seasonStats = seasons.map((season) => {
    const regs = registrations.filter(
      (r) => r.season.toString() === season._id.toString()
    );
    return {
      _id: season._id,
      year: season.year,
      term: season.term,
      isActivated: season.isActivated,
      studentCount: regs.filter((r) => r.role === "student").length,
      teacherCount: regs.filter((r) => r.role === "teacher").length,
    };
  });

  const activeRegs = registrations.filter((r) =>
    activeSeasonIds.some((id) => id.toString() === r.season.toString())
  );
  const summary = {
    totalStudents: activeRegs.filter((r) => r.role === "student").length,
    totalTeachers: activeRegs.filter((r) => r.role === "teacher").length,
    totalCourses: 0,
    totalEnrollments: 0,
  };

  // 활성 학기 학생의 학년별 인원. 학년을 적지 않은 학생은 grade가 빈 글자다.
  const byGrade = new Map();
  for (const { role, grade } of activeRegs) {
    if (role !== "student") continue;
    // 「1」과 「1학년」을 섞어 적은 학교에서 한 학년이 두 줄로 나왔다(2026-12-26 of-school-stats-real).
    const key = String(grade || "").trim().replace(/^(\d+)\D*$/, "$1");
    byGrade.set(key, (byGrade.get(key) || 0) + 1);
  }
  summary.studentsByGrade = [...byGrade]
    .map(([grade, count]) => ({ grade, count }))
    .sort((a, b) => !a.grade - !b.grade || a.grade.localeCompare(b.grade, "ko", { numeric: true }));

  const syllabuses = await Syllabus(academyId)
    .find({ season: { $in: activeSeasonIds } })
    .select("count")
    .lean();

  summary.totalCourses = syllabuses.length;
  summary.totalEnrollments = syllabuses.reduce(
    (s, syl) => s + (syl.count || 0),
    0
  );

  // Previous season comparison (seasons sorted year desc — next entry is older)
  let previousSummary = null;
  const comparisonBase = activeSeasons[0] || seasons[0] || null;
  if (comparisonBase) {
    const baseIdx = seasons.findIndex(
      (s) => s._id.toString() === comparisonBase._id.toString()
    );
    const prevSeason =
      baseIdx >= 0 && baseIdx < seasons.length - 1
        ? seasons[baseIdx + 1]
        : null;

    if (prevSeason) {
      const prevRegs = registrations.filter(
        (r) => r.season.toString() === prevSeason._id.toString()
      );
      const prevSyllabuses = await Syllabus(academyId)
        .find({ season: prevSeason._id })
        .select("count")
        .lean();
      previousSummary = {
        totalStudents: prevRegs.filter((r) => r.role === "student").length,
        totalTeachers: prevRegs.filter((r) => r.role === "teacher").length,
        totalCourses: prevSyllabuses.length,
        totalEnrollments: prevSyllabuses.reduce(
          (s, syl) => s + (syl.count || 0),
          0
        ),
      };
    }
  }

  // ── 2. Traffic Stats (academy-wide; RequestStat has no school field) ──
  // 접속은 UTC 하루의 합계로만 쌓여 있어(usage/meter.js usageDay) 학교의 하루로 다시 가를 수 없다.
  const currentDates = getDateKeys(period, "UTC");
  const previousDates = getPreviousDateKeys(period, "UTC");
  let trafficStats = [];
  let previousTrafficAgg = null;
  try {
    const allDates = [...new Set([...currentDates, ...previousDates])];
    const stats = await RequestStat(academyId)
      .find({ date: { $in: allDates } })
      .lean();

    const toTrafficRow = (date) => {
      const stat = stats.find((s) => s.date === date);
      return {
        date,
        requests: stat?.requests || 0,
        avgResponseTime:
          stat?.requests > 0
            ? Math.round(stat.totalResponseTime / stat.requests)
            : 0,
        dataIn: stat?.dataIn || 0,
        dataOut: stat?.dataOut || 0,
        uniqueUsers: stat?.uniqueUsers?.length || 0,
      };
    };

    trafficStats = currentDates.map(toTrafficRow);
    previousTrafficAgg = aggregateTraffic(previousDates.map(toTrafficRow));
  } catch (err) {
    logger.warn(`dashboard traffic stats unavailable: ${err.message}`);
  }

  // ── 3. S3 Storage Stats (academy-wide) ──
  let storageStats = [];
  if (withStorage) try {
    // 관리 > 플랜의 저장 용량과 같은 분류·합계를 쓴다(#2572: 대시보드만 분류 여섯 개로 따로 세어 합계가 달랐다).
    const { categories } = await sumAcademyStorageBytes(academyId);
    storageStats = categories.map((c) => ({ key: c.key, name: c.name, count: c.count, totalSize: c.totalBytes }));
  } catch (err) {
    logger.warn(`dashboard storage stats unavailable: ${err.message}`);
  }

  // ── 4. AI Token Usage (academy-wide; AIUsageLog has no school field) ──
  let aiUsage = {
    daily: [],
    total: {
      requests: 0,
      totalTokens: 0,
      altTokens: 0,
      promptTokens: 0,
      candidatesTokens: 0,
      thoughtsTokens: 0,
    },
    totalAlts: 0,
    tokensPerAlt: TOKENS_PER_ALT,
    topUsers: [],
    byFeature: [],
  };
  let previousAiAgg = null;
  try {
    // 기록마다 시각이 있으므로 학교의 하루로 묶는다(플랜 화면의 「오늘」과 같다).
    const zone = await loadSchoolTimeZone(academyId);
    const aiDates = getDateKeys(period, zone);
    const previousAiDates = getPreviousDateKeys(period, zone);

    const recentLogs = await AIUsageLog(academyId)
      .find({ createdAt: { $gte: startOfDayUtc(previousAiDates[0], zone) } })
      .select(
        "user userId userName feature model provider totalTokens altTokens promptTokens candidatesTokens thoughtsTokens createdAt"
      )
      .lean();

    const currentDailyMap = {};
    for (const key of aiDates) {
      currentDailyMap[key] = { date: key, requests: 0, totalTokens: 0, altTokens: 0 };
    }
    const previousDailyMap = {};
    for (const key of previousAiDates) {
      previousDailyMap[key] = { date: key, requests: 0, totalTokens: 0, altTokens: 0 };
    }

    const periodLogs = [];
    for (const log of recentLogs) {
      const key = dayKey(log.createdAt, zone);
      if (currentDailyMap[key]) {
        currentDailyMap[key].requests++;
        currentDailyMap[key].totalTokens += log.totalTokens || 0;
        currentDailyMap[key].altTokens += loggedAltTokens(log);
        periodLogs.push(log);
      } else if (previousDailyMap[key]) {
        previousDailyMap[key].requests++;
        previousDailyMap[key].totalTokens += log.totalTokens || 0;
        previousDailyMap[key].altTokens += loggedAltTokens(log);
      }
    }

    aiUsage.daily = aiDates.map((d) => currentDailyMap[d]);
    previousAiAgg = aggregateAiDaily(
      previousAiDates.map((d) => previousDailyMap[d])
    );

    const details = aggregateAiPeriodDetails(periodLogs, 10);
    aiUsage.totalAlts = details.totalAlts;
    aiUsage.tokensPerAlt = details.tokensPerAlt;
    aiUsage.topUsers = details.topUsers;
    aiUsage.byFeature = details.byFeature;

    const totalCount = await AIUsageLog(academyId).countDocuments();
    const totalAgg = await AIUsageLog(academyId).aggregate([
      {
        $group: {
          _id: null,
          totalTokens: { $sum: "$totalTokens" },
          altTokens: { $sum: LOGGED_ALT_TOKENS },
          promptTokens: { $sum: "$promptTokens" },
          candidatesTokens: { $sum: "$candidatesTokens" },
          thoughtsTokens: { $sum: "$thoughtsTokens" },
        },
      },
    ]);

    aiUsage.total = {
      requests: totalCount,
      totalTokens: totalAgg[0]?.totalTokens || 0,
      altTokens: totalAgg[0]?.altTokens || 0,
      promptTokens: totalAgg[0]?.promptTokens || 0,
      candidatesTokens: totalAgg[0]?.candidatesTokens || 0,
      thoughtsTokens: totalAgg[0]?.thoughtsTokens || 0,
    };
  } catch (err) {
    logger.warn(`dashboard AI usage unavailable: ${err.message}`);
  }

  const trafficCurrent = aggregateTraffic(trafficStats);
  const aiPeriodCurrent = aggregateAiDaily(aiUsage.daily);

  const deltas = {
    summary: buildFieldDeltas(summary, previousSummary),
    traffic: buildFieldDeltas(trafficCurrent, previousTrafficAgg),
    ai: buildFieldDeltas(aiPeriodCurrent, previousAiAgg),
  };


  return {
    summary,
    seasonStats,
    trafficStats,
    storageStats,
    aiUsage,
    deltas,
    meta: {
      period,
      scope,
      academyOnlyMetrics: ["traffic", "storage", "ai"],
      comparedTo: previousSummary ? "previousSeason" : null,
      trafficComparedTo: "previousPeriod",
      ...(withStorage ? {} : { storageSkipped: true }),
    },
  };
};
