import AdmZip from "adm-zip";
import { logger } from "../log/logger.js";
import { fileBucket, fileS3 } from "../_s3/fileBucket.js";
import { appMulter } from "../_s3/appMulter.js";
import {
  safeZipPath,
  validateHtml,
  validateManifest,
} from "../services/altAppPackage.js";
import { checkPostedHtml } from "../services/altAppCheck.js";
import { buildRulesPayload } from "../services/altAppRules.js";
import { LIMITS } from "../services/altAppPolicy.js";
import {
  applyAppTemplate,
  applyPackage,
  audit,
  createAppActivity,
  createRecord,
  exportPackage,
  getAppBundle,
  issuePublicLink,
  listAssets,
  loadAppContext,
  purgeAppByForm,
  queryRecords,
  removeAsset,
  removeCollection,
  removeRecord,
  resolvePublicLink,
  revokePublicLink,
  saveAsset,
  saveCollection,
  signedAssetUrl,
  applyStudioDraft,
  askApp,
  listAppMembers,
  listAppVersions,
  listSubmissions,
  presentApp,
  publishApp,
  restoreAppVersion,
  restoreDraftRevision,
  studentVisibleHtml,
  listMyApps,
  loadRunnerByShort,
  loadRunnerByToken,
  loadRunnerMeta,
  updateAppDefinition,
  updateRecord,
  recordPlanTurn,
  confirmAppPlan,
  deriveAppPlan,
  savePlanUnderstanding,
} from "../services/altApps.js";
import { Academy } from "../models/index.js";
import { runAppStudioTurn } from "../services/altAppStudio.js";
import { beginStudioTurn, renderPlanSpec, runPlanTurn } from "../services/altAppPlan.js";
import { appIconPng } from "../services/altAppIcon.js";
import {
  appPushStatus,
  notifyFromApp,
  proxyAppProvider,
  remindFromApp,
  saveAppPush,
} from "../services/altAppPlatform.js";
import { dropPublicSubscribers, publishAppChange } from "../services/altAppRealtime.js";

async function deleteUploadedObject(req) {
  const key = req.file?.key || req.appUpload?.key;
  if (!key || !fileBucket) return;
  try {
    await fileS3.deleteObject({ Bucket: fileBucket, Key: key }).promise();
  } catch (error) {
    logger.error(error?.message || "앱 업로드 정리 실패");
  }
}

function visitorFromRequest(req) {
  return req.get("x-alt-app-visitor") || req.body?.visitorKey || "";
}

function sendError(res, error) {
  const status = error.status || (error.code === "VALIDATION" || error.code === "APP_CHECK" ? 400 : 500);
  if (status >= 500) logger.error(error.message);
  const body = { message: error.message || "서버 오류가 발생했습니다.", code: error.code };
  if (error.check) body.check = error.check;
  return res.status(status).send(body);
}

function principalFromUser(user, context) {
  return { user, context, linkMode: null, publicSubject: "" };
}

function principalFromPublic(resolved) {
  return {
    user: null,
    context: resolved,
    linkMode: resolved.linkMode,
    publicSubject: resolved.publicSubject,
    role: null,
    isStaff: false,
  };
}

const uploadSingle = (req, res, next) => {
  appMulter.single("file")(req, res, (error) => {
    if (!error) return next();
    const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
    return res.status(status).send({ message: error.message || "파일을 올리지 못했습니다." });
  });
};

export const rules = (req, res) => {
  res.status(200).send(buildRulesPayload());
};

/** 화면을 저장하지 않고 검사 결과만 돌려준다. */
export const checkHtml = (req, res) => {
  try {
    const html = typeof req.body?.html === "string" ? req.body.html : "";
    const collections = Array.isArray(req.body?.collections) ? req.body.collections : null;
    return res.status(200).send(checkPostedHtml(html, collections));
  } catch (error) {
    return sendError(res, error);
  }
};

export const create = async (req, res) => {
  try {
    const created = await createAppActivity(req.user.academyId, req.user, req.body || {});
    return res.status(200).send({
      form: created.form,
      app: created.app,
    });
  } catch (error) {
    return sendError(res, error);
  }
};

export const detail = async (req, res) => {
  try {
    const bundle = await getAppBundle(req.user.academyId, req.params.formId, req.user);
    return res.status(200).send({
      form: bundle.form,
      app: presentApp(bundle.app, bundle.form, bundle.isStaff),
      boardName: bundle.board?.name || "",
      collections: bundle.collections,
      links: bundle.links.map((link) => ({
        _id: link._id,
        mode: link.mode,
        expiresAt: link.expiresAt,
        revokedAt: link.revokedAt,
        createdAt: link.createdAt,
      })),
      access: {
        isStaff: bundle.isStaff,
        role: bundle.role,
        writeOpen: bundle.app.status === "open",
        boardName: bundle.board?.name || "",
      },
      assetCount: bundle.assetCount || 0,
    });
  } catch (error) {
    return sendError(res, error);
  }
};

function sendBundle(res, bundle) {
  return res.status(200).send({
    form: bundle.form,
    app: presentApp(bundle.app, bundle.form, bundle.isStaff),
    boardName: bundle.board?.name || "",
    collections: bundle.collections,
    reply: bundle.reply || "",
  });
}

export const planTurn = async (req, res) => {
  try {
    const academy = await Academy.findOne({ academyId: req.user.academyId }, "+aiApiKey");
    const current = await getAppBundle(req.user.academyId, req.params.formId, req.user);
    if (!current.isStaff) return res.status(403).send({ message: "권한이 없습니다." });
    const stored = current.app?.plan?.understanding || null;
    const result = await runPlanTurn({
      academyId: req.user.academyId,
      user: req.user,
      academy,
      message: req.body?.message || "",
      understanding: req.body?.understanding || stored,
      askedCount: current.app?.plan?.askedCount || 0,
      model: req.body?.model || "",
    });
    const bundle = await recordPlanTurn(req.user.academyId, req.params.formId, req.user, {
      message: req.body?.message || "",
      result,
    });
    return res.status(200).send({
      reply: result.message || result.reply || "",
      message: result.message || result.reply || "",
      question: result.question || null,
      options: result.options || [],
      multi: !!result.multi,
      understanding: result.understanding || null,
      readyToBuild: !!result.readyToBuild,
      proposal: result.proposal || null,
      proposals: result.proposal ? [result.proposal] : [],
      form: bundle.form,
      app: presentApp(bundle.app, bundle.form, true),
      boardName: bundle.board?.name || "",
      collections: bundle.collections,
    });
  } catch (error) {
    return sendError(res, error);
  }
};

export const confirmPlan = async (req, res) => {
  try {
    const academy = await Academy.findOne({ academyId: req.user.academyId }, "+aiApiKey");
    const outcome = await confirmAppPlan(
      req.user.academyId,
      req.params.formId,
      req.user,
      req.body?.plan,
      { rebuild: !!req.body?.rebuild, academy, model: req.body?.model || "" }
    );
    if (outcome.keptPrevious) {
      const current = await getAppBundle(req.user.academyId, req.params.formId, req.user);
      return res.status(200).send({
        keptPrevious: true,
        reply: outcome.draft?.reply || "",
        check: outcome.draft?.check,
        proposals: [],
        form: current.form,
        app: presentApp(current.app, current.form, true),
        boardName: current.board?.name || "",
        collections: current.collections,
      });
    }
    return sendBundle(res, outcome.bundle);
  } catch (error) {
    return sendError(res, error);
  }
};

export const saveUnderstanding = async (req, res) => {
  try {
    const bundle = await savePlanUnderstanding(
      req.user.academyId,
      req.params.formId,
      req.user,
      req.body?.understanding
    );
    return res.status(200).send({
      understanding: bundle.app?.plan?.understanding || null,
      form: bundle.form,
      app: presentApp(bundle.app, bundle.form, true),
    });
  } catch (error) {
    return sendError(res, error);
  }
};

export const derivePlan = async (req, res) => {
  try {
    const bundle = await deriveAppPlan(req.user.academyId, req.params.formId, req.user);
    return res.status(200).send({
      reply: bundle.reply || "",
      proposals: bundle.proposals || bundle.app?.plan?.proposals || [],
      form: bundle.form,
      app: presentApp(bundle.app, bundle.form, true),
      boardName: bundle.board?.name || "",
      collections: bundle.collections,
    });
  } catch (error) {
    return sendError(res, error);
  }
};

export const studio = async (req, res) => {
  try {
    const academy = await Academy.findOne({ academyId: req.user.academyId }, "+aiApiKey");
    const current = await getAppBundle(req.user.academyId, req.params.formId, req.user);
    if (!current.isStaff) {
      return res.status(403).send({ message: "권한이 없습니다." });
    }
    const mode = req.body?.mode === "edit" ? "edit" : "draft";
    const decision = beginStudioTurn({
      mode,
      html: current.app.html || "",
      plan: current.app.plan,
      message: req.body?.message || "",
    });
    if (decision.needsPlanConfirm) {
      const bundle = await recordPlanTurn(req.user.academyId, req.params.formId, req.user, {
        message: req.body?.message || "",
        result: decision,
      });
      return res.status(200).send({
        needsPlanConfirm: true,
        reply: decision.reply,
        proposals: decision.proposals,
        form: bundle.form,
        app: presentApp(bundle.app, bundle.form, true),
        boardName: bundle.board?.name || "",
        collections: bundle.collections,
      });
    }
    const confirmed = current.app.plan?.status === "confirmed" ? current.app.plan.confirmed : null;
    const draft = await runAppStudioTurn({
      academyId: req.user.academyId,
      user: req.user,
      academy,
      message: req.body?.message || "",
      currentHtml: current.app.html || "",
      mode,
      model: req.body?.model || "",
      plan: confirmed,
      planText: confirmed ? renderPlanSpec(confirmed) : "",
    });
    if (draft.keptPrevious) {
      return res.status(200).send({
        keptPrevious: true,
        reply: draft.reply,
        check: draft.check,
        form: current.form,
        app: presentApp(current.app, current.form, true),
        boardName: current.board?.name || "",
        collections: current.collections,
      });
    }
    const bundle = await applyStudioDraft(req.user.academyId, req.params.formId, req.user, {
      ...draft,
      message: req.body?.message || "",
    });
    bundle.reply = draft.reply;
    return sendBundle(res, bundle);
  } catch (error) {
    return sendError(res, error);
  }
};

function runnerPayload(bundle) {
  const html = studentVisibleHtml(bundle.app, bundle.form);
  return {
    title: bundle.form.title,
    description: bundle.form.description || "",
    html,
    published: !!html,
    isStaff: !!bundle.isStaff,
    formId: String(bundle.form._id),
    boardId: String(bundle.board._id),
    boardName: bundle.board.name || "",
    schoolId: bundle.board.schoolId || "",
    runnerToken: bundle.app.runnerToken,
    shortCode: bundle.app.shortCode,
    hasDraft: !!bundle.isStaff && String(bundle.app.html || "") !== String(html || ""),
    unpublishedEdits: bundle.isStaff ? Number(bundle.app.unpublishedEdits || 0) : 0,
  };
}

export const mine = async (req, res) => {
  try {
    const apps = await listMyApps(req.user.academyId, req.user);
    return res.status(200).send({ apps });
  } catch (error) {
    return sendError(res, error);
  }
};

export const runDetail = async (req, res) => {
  try {
    const bundle = await loadRunnerByToken(req.user.academyId, req.params.token, req.user);
    return res.status(200).send(runnerPayload(bundle));
  } catch (error) {
    return sendError(res, error);
  }
};

export const shortDetail = async (req, res) => {
  try {
    const bundle = await loadRunnerByShort(req.user.academyId, req.params.code, req.user);
    return res.status(200).send(runnerPayload(bundle));
  } catch (error) {
    return sendError(res, error);
  }
};

export const runManifest = async (req, res) => {
  try {
    const academyId = String(req.query.academyId || req.user?.academyId || "");
    const meta = await loadRunnerMeta(academyId, req.params.token);
    const token = meta.app.runnerToken;
    const name = meta.form.title || "앱";
    res.setHeader("Content-Type", "application/manifest+json");
    return res.status(200).send({
      id: `/${academyId}/apps/${token}`,
      name,
      short_name: name.slice(0, 12),
      start_url: `/${academyId}/apps/${token}`,
      scope: `/${academyId}/apps/`,
      display: "standalone",
      background_color: "#f4f7fb",
      theme_color: "#1f6feb",
      icons: [
        { src: `/${academyId}/apps/${token}/icon.png`, sizes: "192x192", type: "image/png", purpose: "any" },
        { src: `/${academyId}/apps/${token}/icon-512.png`, sizes: "512x512", type: "image/png", purpose: "any" },
      ],
    });
  } catch (error) {
    return sendError(res, error);
  }
};

export const runIcon = async (req, res) => {
  try {
    const academyId = String(req.query.academyId || req.user?.academyId || "");
    const meta = await loadRunnerMeta(academyId, req.params.token);
    const size = req.params.size === "512" ? 512 : 192;
    const png = appIconPng(meta.form.title, size);
    res.setHeader("Content-Type", "image/png");
    res.setHeader("Cache-Control", "private, max-age=86400");
    return res.status(200).send(png);
  } catch (error) {
    return sendError(res, error);
  }
};

export const restoreDraft = async (req, res) => {
  try {
    const bundle = await restoreDraftRevision(
      req.user.academyId,
      req.params.formId,
      req.user,
      req.params.revision
    );
    return sendBundle(res, bundle);
  } catch (error) {
    return sendError(res, error);
  }
};

export const publish = async (req, res) => {
  try {
    const bundle = await publishApp(req.user.academyId, req.params.formId, req.user);
    return sendBundle(res, bundle);
  } catch (error) {
    return sendError(res, error);
  }
};

export const versions = async (req, res) => {
  try {
    const items = await listAppVersions(req.user.academyId, req.params.formId, req.user);
    return res.status(200).send({
      versions: items.map((item) => ({
        revision: item.revision,
        summary: item.summary,
        publishedAt: item.publishedAt,
      })),
    });
  } catch (error) {
    return sendError(res, error);
  }
};

export const restoreVersion = async (req, res) => {
  try {
    const bundle = await restoreAppVersion(
      req.user.academyId,
      req.params.formId,
      req.user,
      req.params.revision
    );
    return sendBundle(res, bundle);
  } catch (error) {
    return sendError(res, error);
  }
};

export const submissions = async (req, res) => {
  try {
    const result = await listSubmissions(req.user.academyId, req.params.formId, req.user);
    return res.status(200).send(result);
  } catch (error) {
    return sendError(res, error);
  }
};

export const members = async (req, res) => {
  try {
    const result = await listAppMembers(req.user.academyId, req.params.formId, req.user);
    return res.status(200).send(result);
  } catch (error) {
    return sendError(res, error);
  }
};

export const ask = async (req, res) => {
  try {
    const result = await askApp(
      req.user.academyId,
      req.params.formId,
      req.user,
      req.body?.prompt || req.body?.message || ""
    );
    return res.status(200).send(result);
  } catch (error) {
    return sendError(res, error);
  }
};

export const applyTemplate = async (req, res) => {
  try {
    const bundle = await applyAppTemplate(
      req.user.academyId,
      req.params.formId,
      req.user,
      req.body?.template
    );
    return res.status(200).send({
      form: bundle.form,
      app: bundle.app,
      collections: bundle.collections,
    });
  } catch (error) {
    return sendError(res, error);
  }
};

export const update = async (req, res) => {
  try {
    const context = await updateAppDefinition(
      req.user.academyId,
      req.params.formId,
      req.user,
      req.body || {}
    );
    return res.status(200).send({ form: context.form, app: context.app });
  } catch (error) {
    return sendError(res, error);
  }
};

export const remove = async (req, res) => {
  try {
    await loadAppContext(req.user.academyId, req.params.formId, req.user);
    await purgeAppByForm(req.user.academyId, req.params.formId);
    return res.status(200).send({ ok: true });
  } catch (error) {
    return sendError(res, error);
  }
};

export const upsertCollection = async (req, res) => {
  try {
    const collection = await saveCollection(
      req.user.academyId,
      req.params.formId,
      req.user,
      req.body || {}
    );
    return res.status(200).send({ collection });
  } catch (error) {
    return sendError(res, error);
  }
};

export const deleteCollection = async (req, res) => {
  try {
    await removeCollection(
      req.user.academyId,
      req.params.formId,
      req.user,
      req.params.name
    );
    return res.status(200).send({ ok: true });
  } catch (error) {
    return sendError(res, error);
  }
};

export const records = async (req, res) => {
  try {
    const context = await loadAppContext(req.user.academyId, req.params.formId, req.user);
    const result = await queryRecords(
      req.user.academyId,
      req.params.formId,
      principalFromUser(req.user, context),
      {
        collection: req.query.collection,
        filters: parseJson(req.query.filters, []),
        limit: req.query.limit,
        skip: req.query.skip,
        sort: req.query.sort,
        descending: req.query.descending !== "false",
      }
    );
    return res.status(200).send(result);
  } catch (error) {
    return sendError(res, error);
  }
};

export const createRow = async (req, res) => {
  try {
    const context = await loadAppContext(req.user.academyId, req.params.formId, req.user);
    const record = await createRecord(
      req.user.academyId,
      req.params.formId,
      principalFromUser(req.user, context),
      req.body || {}
    );
    publishAppChange(req.user.academyId, String(context.app._id), "insert", record);
    return res.status(200).send({ record });
  } catch (error) {
    return sendError(res, error);
  }
};

export const updateRow = async (req, res) => {
  try {
    const context = await loadAppContext(req.user.academyId, req.params.formId, req.user);
    const record = await updateRecord(
      req.user.academyId,
      req.params.formId,
      principalFromUser(req.user, context),
      req.params.recordId,
      req.body || {}
    );
    publishAppChange(req.user.academyId, String(context.app._id), "update", record);
    return res.status(200).send({ record });
  } catch (error) {
    return sendError(res, error);
  }
};

export const deleteRow = async (req, res) => {
  try {
    const context = await loadAppContext(req.user.academyId, req.params.formId, req.user);
    const record = await removeRecord(
      req.user.academyId,
      req.params.formId,
      principalFromUser(req.user, context),
      req.params.recordId
    );
    publishAppChange(req.user.academyId, String(context.app._id), "delete", record);
    return res.status(200).send({ record });
  } catch (error) {
    return sendError(res, error);
  }
};

export const assets = async (req, res) => {
  try {
    const rows = await listAssets(req.user.academyId, req.params.formId, req.user);
    return res.status(200).send({
      assets: rows.map((asset) => ({
        _id: asset._id,
        purpose: asset.purpose,
        originalName: asset.originalName,
        mimeType: asset.mimeType,
        size: asset.size,
        createdAt: asset.createdAt,
      })),
    });
  } catch (error) {
    return sendError(res, error);
  }
};

export const upload = [
  async (req, res, next) => {
    try {
      req.altAppContext = await loadAppContext(
        req.user.academyId,
        req.params.formId,
        req.user
      );
      return next();
    } catch (error) {
      return sendError(res, error);
    }
  },
  uploadSingle,
  async (req, res) => {
    try {
      if (!req.file) return res.status(400).send({ message: "파일이 없습니다." });
      req.file.key = req.file.key || req.appUpload?.key;
      const context = req.altAppContext;
      const asset = await saveAsset(
        req.user.academyId,
        req.params.formId,
        principalFromUser(req.user, context),
        req.file,
        req.body || {}
      );
      return res.status(200).send({ assetId: asset._id, purpose: asset.purpose, originalName: asset.originalName });
    } catch (error) {
      await deleteUploadedObject(req);
      return sendError(res, error);
    }
  },
];

export const assetUrl = async (req, res) => {
  try {
    const context = await loadAppContext(req.user.academyId, req.params.formId, req.user);
    const signed = await signedAssetUrl(
      req.user.academyId,
      req.params.formId,
      principalFromUser(req.user, context),
      req.params.assetId
    );
    return res.status(200).send({
      url: signed.preSignedUrl,
      expiresAt: signed.expiryDate,
    });
  } catch (error) {
    return sendError(res, error);
  }
};

export const deleteAsset = async (req, res) => {
  try {
    await removeAsset(req.user.academyId, req.params.formId, req.user, req.params.assetId);
    return res.status(200).send({ ok: true });
  } catch (error) {
    return sendError(res, error);
  }
};

export const createPublicLink = async (req, res) => {
  try {
    const issued = await issuePublicLink(
      req.user.academyId,
      req.params.formId,
      req.user,
      req.body || {},
      req.ip
    );
    return res.status(200).send({
      link: {
        _id: issued.link._id,
        mode: issued.link.mode,
        expiresAt: issued.link.expiresAt,
      },
      token: issued.token,
      urlPath: `/apps/p/${issued.token}`,
    });
  } catch (error) {
    return sendError(res, error);
  }
};

export const deletePublicLink = async (req, res) => {
  try {
    const revoked = await revokePublicLink(
      req.user.academyId,
      req.params.formId,
      req.user,
      req.params.linkId,
      req.ip
    );
    if (revoked.closePublic) dropPublicSubscribers(req.user.academyId, revoked.appId);
    return res.status(200).send({ ok: true });
  } catch (error) {
    return sendError(res, error);
  }
};

export const exportApp = async (req, res) => {
  try {
    const packed = await exportPackage(req.user.academyId, req.params.formId, req.user);
    return res.status(200).send(packed);
  } catch (error) {
    return sendError(res, error);
  }
};

export const importJson = async (req, res) => {
  try {
    const manifest = validateManifest(req.body?.manifest);
    const html = validateHtml(req.body?.html);
    const context = await applyPackage(req.user.academyId, req.params.formId, req.user, manifest, html);
    return res.status(200).send({ form: context.form, app: context.app, manifest });
  } catch (error) {
    return sendError(res, error);
  }
};

export const importZipBody = async (req, res) => {
  try {
    const buffer = req.body?.zipBase64
      ? Buffer.from(String(req.body.zipBase64), "base64")
      : null;
    if (!buffer || buffer.length > LIMITS.zipBytes) {
      return res.status(400).send({ message: "패키지가 올바르지 않습니다." });
    }
    const zip = new AdmZip(buffer);
    const entries = zip.getEntries();
    if (entries.length > LIMITS.zipFiles) {
      return res.status(400).send({ message: "패키지 파일이 너무 많습니다." });
    }
    let manifestText = "";
    let html = "";
    let uncompressedTotal = 0;
    for (const entry of entries) {
      if (entry.isDirectory) continue;
      const path = safeZipPath(entry.entryName);
      const declared =
        Number(entry.header?.size) ||
        Number(entry.header?.uncompressedSize) ||
        0;
      if (declared > LIMITS.fileBytes) {
        return res.status(400).send({ message: "패키지 파일이 너무 큽니다." });
      }
      uncompressedTotal += declared;
      if (uncompressedTotal > LIMITS.zipUncompressedBytes) {
        return res.status(400).send({ message: "패키지가 너무 큽니다." });
      }
      const data = entry.getData();
      if (data.length > LIMITS.fileBytes) {
        return res.status(400).send({ message: "패키지 파일이 너무 큽니다." });
      }
      if (path === "altsis-app.json") manifestText = data.toString("utf8");
      if (path === "index.html") html = data.toString("utf8");
    }
    const manifest = validateManifest(JSON.parse(manifestText));
    const safeHtml = validateHtml(html);
    const context = await applyPackage(
      req.user.academyId,
      req.params.formId,
      req.user,
      manifest,
      safeHtml
    );
    return res.status(200).send({ form: context.form, app: context.app, manifest });
  } catch (error) {
    return sendError(res, error);
  }
};

export const publicDetail = async (req, res) => {
  try {
    const resolved = await resolvePublicLink(req.params.token);
    return res.status(200).send({
      title: resolved.form.title,
      description: resolved.form.description,
      html: studentVisibleHtml(resolved.app, resolved.form),
      htmlRevision: resolved.app.htmlRevision,
      policyTemplate: resolved.app.policyTemplate,
      mode: resolved.linkMode,
      sdkVersion: resolved.app.sdkVersion,
      collections: resolved.collections.map((collection) => ({
        name: collection.name,
        label: collection.label,
        fields: collection.fields,
      })),
    });
  } catch (error) {
    return sendError(res, error);
  }
};

export const publicRecords = async (req, res) => {
  try {
    const resolved = await resolvePublicLink(req.params.token);
    const result = await queryRecords(resolved.academyId, resolved.form._id, principalFromPublic(resolved), {
      collection: req.query.collection,
      filters: parseJson(req.query.filters, []),
      limit: req.query.limit,
      skip: req.query.skip,
      sort: req.query.sort,
      descending: req.query.descending !== "false",
    });
    return res.status(200).send(result);
  } catch (error) {
    return sendError(res, error);
  }
};

export const publicCreateRow = async (req, res) => {
  try {
    const resolved = await resolvePublicLink(req.params.token, {
      visitorKey: visitorFromRequest(req),
      requireVisitor: true,
    });
    const record = await createRecord(
      resolved.academyId,
      resolved.form._id,
      principalFromPublic(resolved),
      req.body || {}
    );
    publishAppChange(resolved.academyId, String(resolved.app._id), "insert", record);
    await audit(resolved.academyId, {
      app: resolved.app._id,
      form: resolved.form._id,
      action: "public.record.create",
      actorId: resolved.publicSubject,
      ip: req.ip,
      meta: { collection: record.collection },
    });
    return res.status(200).send({ record });
  } catch (error) {
    return sendError(res, error);
  }
};

export const publicUpload = [
  async (req, res, next) => {
    try {
      const resolved = await resolvePublicLink(req.params.token, {
        visitorKey: visitorFromRequest(req),
        requireVisitor: true,
      });
      req.publicAcademyId = resolved.academyId;
      req.publicFormId = String(resolved.form._id);
      req.publicResolved = resolved;
      return next();
    } catch (error) {
      return sendError(res, error);
    }
  },
  uploadSingle,
  async (req, res) => {
    try {
      const resolved = req.publicResolved;
      if (!req.file) return res.status(400).send({ message: "파일이 없습니다." });
      req.file.key = req.file.key || req.appUpload?.key;
      const asset = await saveAsset(
        resolved.academyId,
        resolved.form._id,
        principalFromPublic(resolved),
        req.file,
        { purpose: "upload" }
      );
      return res.status(200).send({ assetId: asset._id });
    } catch (error) {
      await deleteUploadedObject(req);
      return sendError(res, error);
    }
  },
];

export const publicAssetUrl = async (req, res) => {
  try {
    const resolved = await resolvePublicLink(req.params.token, {
      visitorKey: visitorFromRequest(req),
      requireVisitor: true,
    });
    const signed = await signedAssetUrl(
      resolved.academyId,
      resolved.form._id,
      principalFromPublic(resolved),
      req.params.assetId
    );
    return res.status(200).send({ url: signed.preSignedUrl, expiresAt: signed.expiryDate });
  } catch (error) {
    return sendError(res, error);
  }
};

export const proxy = async (req, res) => {
  try {
    const params = req.method === "GET" ? req.query : (req.body || {});
    const result = await proxyAppProvider(
      req.user.academyId,
      req.params.token,
      req.user,
      req.params.provider,
      params
    );
    return res.status(200).send(result);
  } catch (error) {
    return sendError(res, error);
  }
};

export const notify = async (req, res) => {
  try {
    const result = await notifyFromApp(req.user.academyId, req.params.token, req.user, req.body || {});
    return res.status(200).send(result);
  } catch (error) {
    return sendError(res, error);
  }
};

export const remind = async (req, res) => {
  try {
    const result = await remindFromApp(req.user.academyId, req.params.token, req.user, req.body || {});
    return res.status(200).send(result);
  } catch (error) {
    return sendError(res, error);
  }
};

export const pushKey = async (req, res) => {
  return res.status(200).send(appPushStatus());
};

export const pushSubscribe = async (req, res) => {
  try {
    const result = await saveAppPush(req.user.academyId, req.params.token, req.user, req.body || {});
    return res.status(200).send(result);
  } catch (error) {
    return sendError(res, error);
  }
};

function parseJson(value, fallback) {
  if (value == null || value === "") return fallback;
  if (typeof value === "object") return value;
  return JSON.parse(String(value));
}
