var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res, err) => function __init() {
  if (err) throw err[0];
  try {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  } catch (e) {
    throw err = [e], e;
  }
};

// ../gooftoken-harness-core/src/constants.ts
function clientIdForHarness(harness) {
  const key = harness.trim();
  if (!key) return HARNESS_CLIENT_IDS.dsh;
  if (Object.prototype.hasOwnProperty.call(HARNESS_CLIENT_IDS, key)) {
    return HARNESS_CLIENT_IDS[key];
  }
  return `${key}-gooftoken-plugin`;
}
var GOOFTOKEN_ISSUER, GOOFTOKEN_GATEWAY, GOOFTOKEN_SEARCH_MODEL, GOOFTOKEN_API_KEY_NAME, HARNESS_CLIENT_IDS, DEVICE_AUTHORIZATION_PATH, TOKEN_PATH, REVOKE_PATH, USERINFO_PATH, PROVISION_PATH, DEFAULT_SCOPES, DEFAULT_INTERVAL_SECONDS, DEFAULT_EXPIRES_IN_SECONDS, DEFAULT_REQUEST_TIMEOUT_MS, USAGE_URL_TTL_MS, USAGE_SNAPSHOT_TTL_MS, MODELS_TTL_MS;
var init_constants = __esm({
  "../gooftoken-harness-core/src/constants.ts"() {
    "use strict";
    GOOFTOKEN_ISSUER = "https://www.gooftoken.cloud";
    GOOFTOKEN_GATEWAY = "https://code.gooftoken.cloud";
    GOOFTOKEN_SEARCH_MODEL = "gt-search";
    GOOFTOKEN_API_KEY_NAME = "dsh-gooftoken-plugin";
    HARNESS_CLIENT_IDS = {
      dsh: "dsh-gooftoken-plugin",
      opencode: "opencode-gooftoken-plugin",
      hermes: "hermes-gooftoken-plugin",
      openclaw: "openclaw-gooftoken-plugin",
      "openclaw-gooftoken-plugin": "openclaw-gooftoken-plugin",
      "vscode-copilot": "vscode-copilot-gooftoken-plugin",
      cursor: "cursor-gooftoken-plugin"
    };
    DEVICE_AUTHORIZATION_PATH = "/oidc/oauth2/device_authorization";
    TOKEN_PATH = "/oidc/oauth2/token";
    REVOKE_PATH = "/oidc/oauth2/revoke";
    USERINFO_PATH = "/oidc/oauth2/userinfo";
    PROVISION_PATH = "/api/v1/dsh/account/provision";
    DEFAULT_SCOPES = ["openid", "profile", "email", "offline_access"];
    DEFAULT_INTERVAL_SECONDS = 5;
    DEFAULT_EXPIRES_IN_SECONDS = 600;
    DEFAULT_REQUEST_TIMEOUT_MS = 15e3;
    USAGE_URL_TTL_MS = 5 * 6e4;
    USAGE_SNAPSHOT_TTL_MS = 3e4;
    MODELS_TTL_MS = 5 * 6e4;
  }
});

// ../gooftoken-harness-core/src/errors.ts
function messageOf(value) {
  return value instanceof Error ? value.message : String(value);
}
var GoofTokenError;
var init_errors = __esm({
  "../gooftoken-harness-core/src/errors.ts"() {
    "use strict";
    GoofTokenError = class extends Error {
      code;
      status;
      /** OAuth/OIDC protocol error code such as `authorization_pending` or `invalid_grant`. */
      oauthError;
      constructor(code, message, options = {}) {
        super(message, options.cause === void 0 ? void 0 : { cause: options.cause });
        this.name = "GoofTokenError";
        this.code = code;
        this.status = options.status;
        this.oauthError = options.oauthError;
      }
    };
  }
});

// ../gooftoken-harness-core/src/models.ts
function isDict5(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function readString5(value) {
  return typeof value === "string" && value.trim() ? value.trim() : void 0;
}
function readNumber2(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : void 0;
}
function readPositiveInt2(value) {
  const number = readNumber2(value);
  return number !== void 0 && Number.isInteger(number) && number > 0 ? number : void 0;
}
async function fetchGatewayModels(gatewayBaseUrl, apiKey, options = {}) {
  const fetchImpl = options.fetch ?? globalThis.fetch;
  const url = `${gatewayBaseUrl.replace(/\/+$/, "")}/v1/models`;
  const response = await fetchImpl(url, {
    headers: { authorization: `Bearer ${apiKey}`, accept: "application/json" },
    signal: AbortSignal.timeout(options.timeoutMs ?? 15e3)
  });
  if (response.status === 401 || response.status === 403) {
    throw new Error("AI API Key \u65E0\u6CD5\u8BFB\u53D6\u6A21\u578B\u76EE\u5F55\uFF0C\u8BF7\u68C0\u67E5 Key \u662F\u5426\u6709\u6548\u3001\u8D26\u53F7\u662F\u5426\u6709\u53EF\u7528\u8BA2\u9605\u3002");
  }
  if (!response.ok) throw new Error(`\u8BFB\u53D6 GoofToken \u6A21\u578B\u76EE\u5F55\u5931\u8D25\uFF08HTTP ${response.status}\uFF09\u3002`);
  const payload = await response.json();
  const rows = isDict5(payload) && Array.isArray(payload.data) ? payload.data : isDict5(payload) && Array.isArray(payload.models) ? payload.models : [];
  const out2 = [];
  const seen = /* @__PURE__ */ new Set();
  for (const row of rows) {
    if (!isDict5(row)) continue;
    const id = readString5(row.id) ?? readString5(row.slug);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const capabilities = isDict5(row.capabilities) ? row.capabilities : void 0;
    const modalities = isDict5(row.modalities) ? row.modalities : void 0;
    const rawModelType = readString5(row.model_type);
    out2.push({
      id,
      modelType: MODEL_TYPES.find((modelType) => modelType === rawModelType),
      baseModel: readString5(row.base_model) ?? readString5(row.baseModel) ?? id,
      grade: readNumber2(row.grade) ?? 0,
      gradeSuffix: readString5(row.grade_suffix) ?? readString5(row.gradeSuffix) ?? "",
      displayName: readString5(row.display_name) ?? readString5(row.displayName) ?? id,
      vendor: readString5(row.owned_by) ?? readString5(row.vendor) ?? "",
      capabilities,
      modalities,
      contextWindow: readPositiveInt2(row.context_window) ?? readPositiveInt2(row.context_length) ?? readPositiveInt2(row.max_input_tokens) ?? (capabilities ? readPositiveInt2(capabilities.context_window) ?? readPositiveInt2(capabilities.max_input_tokens) : void 0),
      maxOutputTokens: readPositiveInt2(row.max_output_tokens) ?? (capabilities ? readPositiveInt2(capabilities.max_output_tokens) : void 0)
    });
  }
  return out2;
}
function groupModels(models) {
  const groups = /* @__PURE__ */ new Map();
  for (const model of models) {
    let group = groups.get(model.baseModel);
    if (!group) {
      group = {
        baseModel: model.baseModel,
        displayName: model.displayName,
        vendor: model.vendor,
        grades: [],
        ids: /* @__PURE__ */ new Map(),
        suffixes: /* @__PURE__ */ new Map()
      };
      groups.set(model.baseModel, group);
    }
    if (!group.grades.includes(model.grade)) group.grades.push(model.grade);
    group.ids.set(model.grade, model.id);
    group.suffixes.set(model.grade, model.gradeSuffix);
  }
  for (const group of groups.values()) group.grades.sort((a, b) => a - b);
  return [...groups.values()];
}
function modelOptionLabel(group) {
  const name = group.displayName.trim();
  return name && name !== group.baseModel ? `${name} \xB7 ${group.baseModel}` : group.baseModel;
}
function modelScore(model) {
  const id = model.id.toLowerCase();
  let score = 0;
  if (id.includes("deepseek")) score += 40;
  if (model.grade === 2) score += 30;
  else if (model.grade === 3) score += 20;
  if (id.includes("flash")) score += 10;
  return score;
}
function pickDefaultModel(models, selectedIds, preferred = "") {
  const selected = new Set(selectedIds);
  if (preferred && selected.has(preferred)) return preferred;
  const candidates = models.filter((model) => selected.has(model.id));
  return [...candidates].sort((a, b) => modelScore(b) - modelScore(a) || a.id.localeCompare(b.id))[0]?.id;
}
function preferredGrade(group) {
  return group.grades.includes(2) ? 2 : group.grades.find((grade) => grade > 0) ?? 0;
}
function defaultModelSelection(models, preferred = "") {
  const groups = groupModels(models);
  const ids = groups.flatMap((group) => {
    const grade = preferredGrade(group);
    if (grade === 0) return group.ids.size > 0 ? [[...group.ids.values()][0]] : [];
    const id = group.ids.get(grade);
    return id ? [id] : [];
  });
  return { ids, defaultModel: pickDefaultModel(models, ids, preferred) ?? ids[0] ?? "" };
}
function selectionFromIds(models, ids, preferred = "") {
  const wanted = new Set(ids.filter((id) => typeof id === "string" && id.trim()).map((id) => id.trim()));
  if (wanted.size === 0) return null;
  const available = new Set(models.map((model) => model.id));
  if ([...wanted].some((id) => !available.has(id))) return null;
  const chosen = models.filter((model) => wanted.has(model.id)).map((model) => model.id);
  return { ids: chosen, defaultModel: pickDefaultModel(models, chosen, preferred) ?? chosen[0] };
}
function modelName(model) {
  const suffix = model.gradeSuffix;
  if (!suffix || model.displayName.toLowerCase().endsWith(suffix.toLowerCase())) return model.displayName;
  return `${model.displayName} ${suffix}`;
}
function stringList(value) {
  if (!Array.isArray(value)) return [];
  return value.filter((item) => typeof item === "string").map((item) => item.trim().toLowerCase()).filter(Boolean);
}
function modelInput(model) {
  if (isDict5(model.modalities)) {
    const declared = stringList(model.modalities.input);
    if (declared.length > 0) {
      const input = declared.filter((value) => value === "text" || value === "image");
      if (input.length > 0) return input;
    }
  }
  const capabilities = model.capabilities ?? {};
  const supported = [...stringList(capabilities.supported_modalities), ...stringList(capabilities.input_modalities)];
  if (supported.length > 0) return supported.includes("image") ? ["text", "image"] : ["text"];
  if (capabilities.supports_vision === true || capabilities.attachment === true) return ["text", "image"];
  if (capabilities.supports_vision === false || capabilities.attachment === false) return ["text"];
  return void 0;
}
function isImageBaseModel(base) {
  return base.startsWith("gpt-image-") || base.startsWith("grok-imagine-image") || base.endsWith("-image");
}
function modelFamily(baseModel) {
  const base = baseModel.trim().toLowerCase();
  return MODEL_FAMILIES.find((family) => family.prefixes.some((prefix) => base.startsWith(prefix)));
}
function modelReasoningEfforts(model) {
  if (isImageBaseModel(model.baseModel.trim().toLowerCase())) return false;
  const levels = modelFamily(model.baseModel)?.reasoning ?? FALLBACK_REASONING;
  const efforts = { off: null };
  for (const level of levels) efforts[level] = level;
  return efforts;
}
function modelProtocol(model) {
  return modelFamily(model.baseModel)?.protocol ?? "openai-completions";
}
function modelContextWindow(model) {
  return model.contextWindow ?? DEFAULT_CONTEXT_WINDOW;
}
function modelMaxOutputTokens(model) {
  return model.maxOutputTokens ?? DEFAULT_MAX_OUTPUT_TOKENS;
}
var MODEL_TYPES, MODEL_FAMILIES, FALLBACK_REASONING, DEFAULT_CONTEXT_WINDOW, DEFAULT_MAX_OUTPUT_TOKENS;
var init_models = __esm({
  "../gooftoken-harness-core/src/models.ts"() {
    "use strict";
    MODEL_TYPES = ["text", "image", "video", "decision", "embedding"];
    MODEL_FAMILIES = [
      { prefixes: ["claude"], reasoning: ["low", "medium", "high", "xhigh", "max"], protocol: "anthropic-messages" },
      { prefixes: ["deepseek"], reasoning: ["low", "high", "max"], protocol: "openai-completions" },
      { prefixes: ["gemini-4-hydrogen", "gemini-4-neon"], reasoning: ["low", "medium", "high", "xhigh"], protocol: "openai-responses" },
      { prefixes: ["gemini"], reasoning: ["low", "medium", "high"], protocol: "openai-responses" },
      { prefixes: ["gpt"], reasoning: ["minimal", "low", "medium", "high", "xhigh", "max"], protocol: "openai-responses" },
      { prefixes: ["kimi", "glm"], reasoning: ["low", "high", "max"], protocol: "openai-completions" },
      { prefixes: ["minimax", "step", "hy4", "mimo", "ling"], reasoning: ["low", "medium", "high", "xhigh", "max"], protocol: "openai-completions" },
      { prefixes: ["grok"], reasoning: ["low", "medium", "high", "xhigh"], protocol: "openai-completions" },
      { prefixes: ["muse"], reasoning: ["low", "medium", "high", "xhigh", "max"], protocol: "openai-responses" }
    ];
    FALLBACK_REASONING = ["low", "medium", "high", "xhigh", "max"];
    DEFAULT_CONTEXT_WINDOW = 2e5;
    DEFAULT_MAX_OUTPUT_TOKENS = 64e3;
  }
});

// ../gooftoken-harness-core/src/format.ts
function cny(value) {
  if (value === void 0 || !Number.isFinite(value)) return "\u2014";
  return `\xA5${value.toFixed(2)}`;
}
function usedPercent(used, limit) {
  if (!Number.isFinite(limit) || limit <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round(used / limit * 100)));
}
function countdown(seconds) {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor(seconds % 86400 / 3600);
  const minutes = Math.floor(seconds % 3600 / 60);
  if (days > 0) return `${days} \u5929 ${hours} \u5C0F\u65F6`;
  if (hours > 0) return `${hours} \u5C0F\u65F6 ${minutes} \u5206\u949F`;
  if (minutes > 0) return `${minutes} \u5206\u949F`;
  return "\u4E0D\u5230 1 \u5206\u949F";
}
function resetIn(end, now = Date.now()) {
  if (!end) return "";
  const endMs = Date.parse(end);
  if (!Number.isFinite(endMs)) return "";
  const seconds = Math.floor((endMs - now) / 1e3);
  return seconds > 0 ? `${countdown(seconds)}\u540E\u91CD\u7F6E` : "";
}
function expiryText(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime()) || date.getUTCFullYear() <= 1) return "";
  return `${date.getMonth() + 1}\u6708${date.getDate()}\u65E5 ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}
function formatAccount(account) {
  if (!account) return [];
  const lines = [];
  const name = account.name || account.email || (account.userId ? `\u7528\u6237 ${account.userId}` : "");
  if (name) lines.push(`\u8D26\u53F7\uFF1A${name}`);
  if (account.email) lines.push(`\u90AE\u7BB1\uFF1A${account.email}`);
  if (account.tierName || account.tierCode) lines.push(`\u6863\u4F4D\uFF1A${account.tierName || account.tierCode}`);
  if (account.keyName) lines.push(`Key\uFF1A${account.keyName}\uFF08${account.keySource === "manual" ? "\u624B\u52A8" : "\u81EA\u52A8\u7B7E\u53D1"}\uFF09`);
  return lines;
}
function formatUsage(usage, now = Date.now()) {
  const lines = [];
  const tier = usage.tier;
  const title = tier?.tierName || tier?.tierCode || usage.planName || usage.mode;
  lines.push(`GoofToken \u989D\u5EA6${title ? ` \xB7 ${title}` : ""}`);
  if (!usage.valid) lines.push("\u72B6\u6001\uFF1AKey \u5F53\u524D\u4E0D\u53EF\u7528");
  if (tier) {
    if (tier.weeklyEnabled) {
      const percent = usedPercent(tier.weeklyUsedCny, tier.quotaWeeklyCny);
      lines.push(`\u6BCF\u5468\u7A97\u53E3\uFF1A\u5DF2\u7528 ${percent}%\uFF08${cny(tier.weeklyUsedCny)} / ${cny(tier.quotaWeeklyCny)}\uFF09${resetIn(tier.weeklyWindowEnd, now) ? ` \xB7 ${resetIn(tier.weeklyWindowEnd, now)}` : ""}`);
    }
    if (tier.monthlyEnabled) {
      const percent = usedPercent(tier.monthlyUsedCny, tier.quotaMonthlyCny);
      lines.push(`\u6BCF\u6708\u7A97\u53E3\uFF1A\u5DF2\u7528 ${percent}%\uFF08${cny(tier.monthlyUsedCny)} / ${cny(tier.quotaMonthlyCny)}\uFF09${resetIn(tier.quotaWindowEnd, now) ? ` \xB7 ${resetIn(tier.quotaWindowEnd, now)}` : ""}`);
    }
    if (tier.fiveHourEnabled) lines.push(`5 \u5C0F\u65F6\u5269\u4F59\uFF1A${cny(tier.quota5hCny)}\uFF08\u6ED1\u52A8\u7A97\u53E3\uFF09`);
    if (tier.expiresAt) lines.push(`\u6863\u4F4D\u5230\u671F\uFF1A${expiryText(tier.expiresAt)}`);
  }
  if (usage.availableBalance !== void 0 || usage.balance !== void 0 || usage.rewardBalance !== void 0) {
    lines.push(`\u6309\u91CF\u4F59\u989D\uFF1A${cny(usage.availableBalance ?? (usage.balance ?? 0) + (usage.rewardBalance ?? 0))}\uFF08\u94B1\u5305 ${cny(usage.balance)} \xB7 \u8FD4\u5229 ${cny(usage.rewardBalance)}\uFF09`);
  }
  if (usage.keyQuota) lines.push(`Key \u989D\u5EA6\uFF1A${cny(usage.keyQuota.used)} / ${cny(usage.keyQuota.limit)}`);
  if (usage.todayCostCny !== void 0 || usage.totalCostCny !== void 0) {
    lines.push(`\u4ECA\u65E5\u6D88\u8D39\uFF1A${cny(usage.todayCostCny)} \xB7 \u7D2F\u8BA1\uFF1A${cny(usage.totalCostCny)}`);
  }
  return lines;
}
function formatStatus(status) {
  const lines = [];
  lines.push(status.loggedIn ? "GoofToken\uFF1A\u5DF2\u767B\u5F55" : "GoofToken\uFF1A\u672A\u767B\u5F55");
  lines.push(...formatAccount(status.account));
  if (status.credential) {
    lines.push(`\u7F51\u5173\uFF1A${status.credential.gatewayBaseUrl}`);
    if (!status.account?.keyName) {
      lines.push(`Key\uFF1A${status.credential.keyName || "\u5DF2\u4FDD\u5B58"}\uFF08${status.credential.source === "manual" ? "\u624B\u52A8" : "\u81EA\u52A8\u7B7E\u53D1"}\uFF09`);
    }
  }
  if (status.selection) {
    lines.push(`\u5DF2\u9009\u6A21\u578B\uFF1A${status.selection.ids.length} \u4E2A\uFF0C\u9ED8\u8BA4 ${status.selection.defaultModel}`);
  }
  if (status.loginPending) {
    lines.push(`\u767B\u5F55\u5F85\u786E\u8BA4\uFF0C\u8FC7\u671F\u65F6\u95F4\uFF1A${new Date(status.loginExpiresAt).toLocaleString()}`);
  }
  if (status.statePath) lines.push(`\u72B6\u6001\u6587\u4EF6\uFF1A${status.statePath}`);
  return lines;
}
function formatModelCatalog(models, selection) {
  const selected = new Set(selection?.ids ?? []);
  const lines = [];
  for (const group of groupModels(models)) {
    lines.push(modelOptionLabel(group));
    for (const grade of group.grades) {
      const id = group.ids.get(grade);
      if (!id) continue;
      const suffix = group.suffixes.get(grade) ?? "";
      const label = suffix ? `\u6863\u4F4D ${grade}\uFF08${suffix}\uFF09` : grade === 0 ? "\u9ED8\u8BA4" : `\u6863\u4F4D ${grade}`;
      lines.push(`  ${selected.has(id) ? "\u2713" : " "} ${label.padEnd(16)} ${id}`);
    }
  }
  return lines;
}
function formatSearchResults(response) {
  if (response.results.length === 0) return `\u672A\u627E\u5230\u300C${response.query}\u300D\u7684\u7F51\u9875\u7ED3\u679C\u3002`;
  const lines = [`GoofToken \u641C\u7D22\uFF1A${response.query}`];
  response.results.forEach((result, index) => {
    lines.push(`${index + 1}. ${result.title}`);
    lines.push(`   ${result.url}`);
    if (result.snippet) lines.push(`   ${result.snippet}`);
    if (result.pageAge) lines.push(`   ${result.pageAge}`);
  });
  lines.push(`\uFF08\u6A21\u578B\uFF1A${GOOFTOKEN_SEARCH_MODEL}\uFF09`);
  return lines.join("\n");
}
function compactStatusLine(usage, account) {
  if (!usage) {
    return account?.tierName ? `GoofToken ${account.tierName}` : "GoofToken";
  }
  const tier = usage.tier;
  const parts = [`GoofToken ${tier?.tierName || tier?.tierCode || usage.planName || ""}`.trim()];
  if (tier?.weeklyEnabled && tier.quotaWeeklyCny > 0) {
    parts.push(`\u5468 ${usedPercent(tier.weeklyUsedCny, tier.quotaWeeklyCny)}%`);
  }
  if (tier?.monthlyEnabled && tier.quotaMonthlyCny > 0) {
    parts.push(`\u6708 ${usedPercent(tier.monthlyUsedCny, tier.quotaMonthlyCny)}%`);
  }
  if (tier?.fiveHourEnabled) parts.push(`5h ${cny(tier.quota5hCny)}`);
  if (usage.availableBalance !== void 0) parts.push(`\u4F59\u989D ${cny(usage.availableBalance)}`);
  return parts.join(" \xB7 ");
}
var init_format = __esm({
  "../gooftoken-harness-core/src/format.ts"() {
    "use strict";
    init_constants();
    init_models();
  }
});

// ../gooftoken-harness-core/src/mcp.ts
var init_mcp = __esm({
  "../gooftoken-harness-core/src/mcp.ts"() {
    "use strict";
    init_errors();
    init_format();
  }
});

// src/index.ts
import { definePluginEntry } from "openclaw/plugin-sdk/plugin-entry";

// ../gooftoken-harness-core/src/index.ts
init_constants();
init_errors();

// ../gooftoken-harness-core/src/types.ts
var silentLogger = {
  debug: () => void 0,
  info: () => void 0,
  warn: () => void 0,
  error: () => void 0
};

// ../gooftoken-harness-core/src/config.ts
init_constants();
init_errors();
function nonEmpty(value) {
  const text2 = value?.trim();
  return text2 ? text2 : void 0;
}
function isLoopbackHostname(host) {
  const value = host.toLowerCase().replace(/^\[|\]$/g, "");
  return value === "localhost" || value === "::1" || value === "0:0:0:0:0:0:0:1" || /^127(?:\.\d{1,3}){3}$/.test(value);
}
function readUrl(raw, code) {
  const text2 = nonEmpty(raw);
  if (!text2) return code === "issuerUrl" ? GOOFTOKEN_ISSUER : GOOFTOKEN_GATEWAY;
  let url;
  try {
    url = new URL(text2);
  } catch {
    throw new GoofTokenError("CONFIG_INVALID", `${code} \u5FC5\u987B\u662F\u7EDD\u5BF9 URL`);
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new GoofTokenError("CONFIG_INVALID", `${code} \u5FC5\u987B\u4F7F\u7528 http \u6216 https`);
  }
  if (url.protocol === "http:" && !isLoopbackHostname(url.hostname)) {
    throw new GoofTokenError("CONFIG_INVALID", `${code} \u53EA\u6709 loopback \u53EF\u4EE5\u4F7F\u7528 http`);
  }
  return text2.replace(/\/+$/, "");
}
function resolveConfig(overrides = {}) {
  const issuerUrl = readUrl(
    overrides.issuerUrl ?? process.env.GOOFTOKEN_ISSUER,
    "issuerUrl"
  );
  const gatewayUrl = readUrl(
    overrides.gatewayUrl ?? process.env.GOOFTOKEN_GATEWAY,
    "gatewayUrl"
  );
  const clientId = nonEmpty(overrides.clientId) ?? nonEmpty(process.env.GOOFTOKEN_CLIENT_ID) ?? clientIdForHarness(nonEmpty(overrides.harness) ?? "dsh");
  const scopes = (overrides.scopes ?? DEFAULT_SCOPES).map((scope) => scope.trim()).filter(Boolean);
  if (scopes.length === 0) throw new GoofTokenError("CONFIG_INVALID", "scopes \u4E0D\u80FD\u4E3A\u7A7A");
  const requestTimeoutMs = overrides.requestTimeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
  if (!Number.isFinite(requestTimeoutMs) || requestTimeoutMs <= 0) {
    throw new GoofTokenError("CONFIG_INVALID", "requestTimeoutMs \u5FC5\u987B\u4E3A\u6B63\u6570");
  }
  return { issuerUrl, gatewayUrl, clientId, scopes: [...scopes], requestTimeoutMs };
}
function stateRoot() {
  const base = process.env.GOOFTOKEN_HOME?.trim();
  if (base) return base;
  const home = process.env.HOME?.trim() || process.env.USERPROFILE?.trim();
  return home ? `${home.replace(/[\\/]+$/, "")}/.gooftoken` : ".gooftoken";
}
function defaultStatePath(harness) {
  const explicit = process.env.GOOFTOKEN_STATE?.trim();
  if (explicit) return explicit;
  return `${stateRoot()}/${harness}/state.json`;
}

// ../gooftoken-harness-core/src/state.ts
init_errors();
import { chmod, mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
function isDict(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function readString(value, field) {
  if (typeof value !== "string") throw new GoofTokenError("STATE_CORRUPT", `\u72B6\u6001\u5B57\u6BB5 ${field} \u5FC5\u987B\u662F\u5B57\u7B26\u4E32`);
  return value;
}
function optionalString(value, field) {
  if (value === void 0 || value === null) return void 0;
  return readString(value, field);
}
function optionalNumber(value, field) {
  if (value === void 0 || value === null) return void 0;
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new GoofTokenError("STATE_CORRUPT", `\u72B6\u6001\u5B57\u6BB5 ${field} \u5FC5\u987B\u662F\u6709\u9650\u6570\u5B57`);
  }
  return value;
}
function parseGrant(value) {
  if (value === void 0 || value === null) return void 0;
  if (!isDict(value)) throw new GoofTokenError("STATE_CORRUPT", "grant \u5FC5\u987B\u662F\u5BF9\u8C61");
  return {
    issuer: readString(value.issuer, "grant.issuer"),
    clientId: readString(value.clientId, "grant.clientId"),
    accessToken: readString(value.accessToken, "grant.accessToken"),
    refreshToken: readString(value.refreshToken, "grant.refreshToken"),
    expiresAt: optionalNumber(value.expiresAt, "grant.expiresAt") ?? 0
  };
}
function parsePending(value) {
  if (value === void 0 || value === null) return void 0;
  if (!isDict(value)) throw new GoofTokenError("STATE_CORRUPT", "pendingLogin \u5FC5\u987B\u662F\u5BF9\u8C61");
  return {
    deviceCode: readString(value.deviceCode, "pendingLogin.deviceCode"),
    userCode: readString(value.userCode, "pendingLogin.userCode"),
    authorizationUrl: readString(value.authorizationUrl, "pendingLogin.authorizationUrl"),
    expiresAt: optionalNumber(value.expiresAt, "pendingLogin.expiresAt") ?? 0,
    intervalMs: optionalNumber(value.intervalMs, "pendingLogin.intervalMs") ?? 5e3,
    startedAt: optionalNumber(value.startedAt, "pendingLogin.startedAt") ?? Date.now()
  };
}
function parseAccount(value) {
  if (value === void 0 || value === null) return void 0;
  if (!isDict(value)) throw new GoofTokenError("STATE_CORRUPT", "account \u5FC5\u987B\u662F\u5BF9\u8C61");
  const source = optionalString(value.keySource, "account.keySource");
  if (source !== void 0 && source !== "auto" && source !== "manual") {
    throw new GoofTokenError("STATE_CORRUPT", "account.keySource \u5FC5\u987B\u662F auto \u6216 manual");
  }
  return {
    userId: optionalNumber(value.userId, "account.userId"),
    sub: optionalString(value.sub, "account.sub"),
    picture: optionalString(value.picture, "account.picture"),
    email: optionalString(value.email, "account.email"),
    name: optionalString(value.name, "account.name"),
    tierCode: optionalString(value.tierCode, "account.tierCode"),
    tierName: optionalString(value.tierName, "account.tierName"),
    keyId: optionalNumber(value.keyId, "account.keyId"),
    keyName: optionalString(value.keyName, "account.keyName"),
    keySource: source,
    gatewayBaseUrl: optionalString(value.gatewayBaseUrl, "account.gatewayBaseUrl"),
    configuredAt: optionalNumber(value.configuredAt, "account.configuredAt")
  };
}
function parseCredential(value) {
  if (value === void 0 || value === null) return void 0;
  if (!isDict(value)) throw new GoofTokenError("STATE_CORRUPT", "credential \u5FC5\u987B\u662F\u5BF9\u8C61");
  const source = optionalString(value.source, "credential.source");
  if (source !== "auto" && source !== "manual") {
    throw new GoofTokenError("STATE_CORRUPT", "credential.source \u5FC5\u987B\u662F auto \u6216 manual");
  }
  return {
    source,
    value: readString(value.value, "credential.value"),
    keyId: optionalNumber(value.keyId, "credential.keyId"),
    keyName: optionalString(value.keyName, "credential.keyName"),
    gatewayBaseUrl: readString(value.gatewayBaseUrl, "credential.gatewayBaseUrl"),
    configuredAt: optionalNumber(value.configuredAt, "credential.configuredAt") ?? Date.now()
  };
}
function parseSelection(value) {
  if (value === void 0 || value === null) return void 0;
  if (!isDict(value)) throw new GoofTokenError("STATE_CORRUPT", "selection \u5FC5\u987B\u662F\u5BF9\u8C61");
  const ids = Array.isArray(value.ids) ? value.ids.filter((id) => typeof id === "string" && id.trim().length > 0).map((id) => id.trim()) : [];
  if (ids.length === 0) return void 0;
  return {
    ids: [...new Set(ids)],
    defaultModel: optionalString(value.defaultModel, "selection.defaultModel") ?? ids[0],
    fallback: value.fallback === true
  };
}
function parseState(value) {
  if (value === void 0 || value === null) return { version: 1 };
  if (!isDict(value)) throw new GoofTokenError("STATE_CORRUPT", "\u72B6\u6001\u6587\u4EF6\u5FC5\u987B\u662F JSON \u5BF9\u8C61");
  return {
    version: 1,
    grant: parseGrant(value.grant),
    pendingLogin: parsePending(value.pendingLogin),
    account: parseAccount(value.account),
    credential: parseCredential(value.credential),
    selection: parseSelection(value.selection)
  };
}
function jsonValue(value) {
  if (Array.isArray(value)) return value.map(jsonValue);
  if (value !== null && typeof value === "object") {
    const out2 = {};
    for (const [key, nested] of Object.entries(value)) {
      if (nested !== void 0) out2[key] = jsonValue(nested);
    }
    return out2;
  }
  return value;
}
function createFileStore(path) {
  let writeChain = Promise.resolve();
  const readState = async () => {
    let text2;
    try {
      text2 = await readFile(path, "utf8");
    } catch (error) {
      if (error.code === "ENOENT") return { version: 1 };
      throw new GoofTokenError("STATE_IO", `\u8BFB\u53D6\u72B6\u6001\u6587\u4EF6\u5931\u8D25\uFF1A${path}`, { cause: error });
    }
    try {
      return parseState(text2.trim() ? JSON.parse(text2) : void 0);
    } catch (error) {
      if (error instanceof GoofTokenError) throw error;
      throw new GoofTokenError("STATE_CORRUPT", `\u72B6\u6001\u6587\u4EF6\u4E0D\u662F\u5408\u6CD5 JSON\uFF1A${path}`, { cause: error });
    }
  };
  const writeState = async (state) => {
    const dir = dirname(path);
    const temp = `${path}.${process.pid}.${Date.now()}.tmp`;
    try {
      const existed = await stat(dir).then(() => true).catch(() => false);
      await mkdir(dir, { recursive: true, mode: 448 });
      if (!existed) await chmod(dir, 448).catch(() => void 0);
      await writeFile(temp, `${JSON.stringify(jsonValue(state), null, 2)}
`, { mode: 384 });
      await rename(temp, path);
      await chmod(path, 384).catch(() => void 0);
    } catch (error) {
      await rm(temp, { force: true }).catch(() => void 0);
      throw new GoofTokenError("STATE_IO", `\u5199\u5165\u72B6\u6001\u6587\u4EF6\u5931\u8D25\uFF1A${path}`, { cause: error });
    }
  };
  return {
    path,
    read: readState,
    write(state) {
      const task = writeChain.then(() => writeState(state));
      writeChain = task.catch(() => void 0);
      return task;
    },
    async clear() {
      await rm(path, { force: true });
    }
  };
}

// ../gooftoken-harness-core/src/oidc.ts
init_constants();
init_errors();
function formPost(endpoint, form, fetchImpl, timeoutMs) {
  return (async () => {
    let response;
    try {
      response = await fetchImpl(endpoint, {
        method: "POST",
        headers: { accept: "application/json", "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams(form).toString(),
        signal: AbortSignal.timeout(timeoutMs)
      });
    } catch (error) {
      const code = error?.name === "TimeoutError" || error?.name === "AbortError" ? "OIDC_TIMEOUT" : "OIDC_NETWORK";
      throw new GoofTokenError(code, `OIDC \u8BF7\u6C42\u5931\u8D25\uFF1A${messageOf(error)}`, { cause: error });
    }
    let text2;
    try {
      text2 = await response.text();
    } catch (error) {
      const code = error?.name === "TimeoutError" || error?.name === "AbortError" ? "OIDC_TIMEOUT" : "OIDC_NETWORK";
      throw new GoofTokenError(code, `OIDC \u54CD\u5E94\u8BFB\u53D6\u5931\u8D25\uFF1A${messageOf(error)}`, { cause: error });
    }
    let payload;
    try {
      payload = text2 ? JSON.parse(text2) : void 0;
    } catch {
      payload = void 0;
    }
    return { response, payload };
  })();
}
function isDict2(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function readString2(value) {
  return typeof value === "string" && value.length > 0 ? value : void 0;
}
function readPositiveInt(value, fallback) {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback;
}
function oauthError(payload) {
  if (!isDict2(payload)) return {};
  return { error: readString2(payload.error), description: readString2(payload.error_description) };
}
function isTransientOidcFailure(error) {
  if (!(error instanceof GoofTokenError)) return false;
  if (error.code === "OIDC_NETWORK" || error.code === "OIDC_TIMEOUT") return true;
  if (error.code !== "OIDC_FAILED") return false;
  if (error.oauthError === "temporarily_unavailable") return true;
  return error.status === void 0 || error.status >= 500 || error.status === 429;
}
async function requestToken(options) {
  const { response, payload } = await formPost(options.endpoint, options.form, options.fetchImpl, options.timeoutMs);
  if (!response.ok) {
    const { error, description } = oauthError(payload);
    const detail = [error, description].filter(Boolean).join(": ");
    throw new GoofTokenError("OIDC_FAILED", `OIDC token \u7AEF\u70B9\u62D2\u7EDD\u8BF7\u6C42\uFF08HTTP ${response.status}${detail ? `\uFF0C${detail}` : ""}\uFF09`, {
      status: response.status,
      oauthError: error
    });
  }
  if (!isDict2(payload)) throw new GoofTokenError("OIDC_FAILED", "OIDC token \u7AEF\u70B9\u8FD4\u56DE\u4E86\u975E\u5BF9\u8C61");
  const accessToken = readString2(payload.access_token);
  if (!accessToken) throw new GoofTokenError("OIDC_FAILED", "OIDC token \u54CD\u5E94\u7F3A\u5C11 access_token");
  const tokenType = readString2(payload.token_type) ?? "Bearer";
  if (tokenType.toLowerCase() !== "bearer") {
    throw new GoofTokenError("OIDC_FAILED", `\u4E0D\u652F\u6301\u7684 OIDC token_type\uFF1A${tokenType}`);
  }
  return {
    accessToken,
    refreshToken: readString2(payload.refresh_token),
    expiresIn: readPositiveInt(payload.expires_in, 3600),
    tokenType
  };
}
function createOidcClient(deps) {
  const fetchImpl = deps.fetch ?? globalThis.fetch;
  const now = deps.now ?? Date.now;
  const base = deps.config.issuerUrl.replace(/\/+$/, "");
  const deviceEndpoint = `${base}${DEVICE_AUTHORIZATION_PATH}`;
  const tokenEndpoint = `${base}${TOKEN_PATH}`;
  const revokeEndpoint = `${base}${REVOKE_PATH}`;
  const timeoutMs = deps.config.requestTimeoutMs;
  const makeGrant = (tokens, previous) => ({
    issuer: deps.config.issuerUrl,
    clientId: deps.config.clientId,
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken ?? previous?.refreshToken ?? "",
    expiresAt: now() + tokens.expiresIn * 1e3
  });
  return {
    async start() {
      const { response, payload } = await formPost(deviceEndpoint, {
        client_id: deps.config.clientId,
        scope: deps.config.scopes.join(" ")
      }, fetchImpl, timeoutMs);
      if (!response.ok) {
        const { error, description } = oauthError(payload);
        const detail = [error, description].filter(Boolean).join(": ");
        throw new GoofTokenError("OIDC_FAILED", `OIDC \u8BBE\u5907\u6388\u6743\u5931\u8D25\uFF08HTTP ${response.status}${detail ? `\uFF0C${detail}` : ""}\uFF09`, {
          status: response.status,
          oauthError: error
        });
      }
      if (!isDict2(payload)) throw new GoofTokenError("OIDC_FAILED", "OIDC \u8BBE\u5907\u6388\u6743\u8FD4\u56DE\u4E86\u975E\u5BF9\u8C61", { status: response.status });
      const deviceCode = readString2(payload.device_code);
      const userCode = readString2(payload.user_code);
      const verificationUri = readString2(payload.verification_uri);
      if (!deviceCode || !userCode || !verificationUri) {
        throw new GoofTokenError("OIDC_FAILED", "OIDC \u8BBE\u5907\u6388\u6743\u7F3A\u5C11 device_code\u3001user_code \u6216 verification_uri", { status: response.status });
      }
      return {
        deviceCode,
        userCode,
        verificationUri,
        verificationUriComplete: readString2(payload.verification_uri_complete) ?? verificationUri,
        expiresIn: readPositiveInt(payload.expires_in, DEFAULT_EXPIRES_IN_SECONDS),
        interval: readPositiveInt(payload.interval, DEFAULT_INTERVAL_SECONDS)
      };
    },
    async poll(device, intervalMs) {
      void intervalMs;
      return requestToken({
        endpoint: tokenEndpoint,
        fetchImpl,
        timeoutMs,
        form: {
          grant_type: "urn:ietf:params:oauth:grant-type:device_code",
          device_code: device.deviceCode,
          client_id: deps.config.clientId
        }
      });
    },
    async refresh(grant) {
      if (!grant.refreshToken) return null;
      let tokens;
      try {
        tokens = await requestToken({
          endpoint: tokenEndpoint,
          fetchImpl,
          timeoutMs,
          form: {
            grant_type: "refresh_token",
            refresh_token: grant.refreshToken,
            client_id: deps.config.clientId
          }
        });
      } catch (error) {
        if (error instanceof GoofTokenError && error.code === "OIDC_FAILED") {
          if (isTransientOidcFailure(error)) throw error;
          if (error.oauthError === "invalid_grant" || error.oauthError === "invalid_client" || error.status === 400) return null;
          throw error;
        }
        throw error;
      }
      return makeGrant(tokens, grant);
    },
    async revoke(grant) {
      const token = grant.refreshToken || grant.accessToken;
      if (!token) return;
      try {
        await fetchImpl(revokeEndpoint, {
          method: "POST",
          headers: { accept: "application/json", "content-type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            token,
            token_type_hint: grant.refreshToken ? "refresh_token" : "access_token"
          }).toString(),
          signal: AbortSignal.timeout(timeoutMs)
        });
      } catch {
      }
    }
  };
}

// ../gooftoken-harness-core/src/account.ts
init_constants();
function isDict3(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function readString3(value) {
  return typeof value === "string" && value.trim() ? value.trim() : void 0;
}
async function fetchUserInfo(grant, options = {}) {
  const fetchImpl = options.fetch ?? globalThis.fetch;
  const response = await fetchImpl(`${grant.issuer.replace(/\/+$/, "")}${USERINFO_PATH}`, {
    headers: { authorization: `Bearer ${grant.accessToken}`, accept: "application/json" },
    signal: AbortSignal.timeout(options.timeoutMs ?? 1e4)
  });
  if (!response.ok) throw new Error(`GoofToken userinfo \u8FD4\u56DE HTTP ${response.status}`);
  const payload = await response.json();
  if (!isDict3(payload)) throw new Error("GoofToken userinfo \u8FD4\u56DE\u4E86\u65E0\u6CD5\u8BC6\u522B\u7684\u7ED3\u679C");
  return {
    sub: readString3(payload.sub),
    email: readString3(payload.email),
    name: readString3(payload.name),
    preferredUsername: readString3(payload.preferred_username),
    picture: readString3(payload.picture)
  };
}

// ../gooftoken-harness-core/src/provision.ts
init_constants();
init_errors();
function isDict4(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function readString4(value) {
  return typeof value === "string" && value.trim() ? value.trim() : void 0;
}
function readNumber(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : void 0;
}
function readBoolean(value) {
  return typeof value === "boolean" ? value : void 0;
}
function messageOfPayload(payload, fallback) {
  if (!isDict4(payload)) return fallback;
  return readString4(payload.message) ?? readString4(payload.error) ?? fallback;
}
function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
async function provisionAccount(grant, deps = {}) {
  const fetchImpl = deps.fetch ?? globalThis.fetch;
  const timeoutMs = deps.timeoutMs ?? 15e3;
  const wait = deps.sleep ?? sleep;
  const endpoint = `${grant.issuer.replace(/\/+$/, "")}${PROVISION_PATH}`;
  let response;
  let text2 = "";
  let lastError;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      response = await fetchImpl(endpoint, {
        method: "POST",
        headers: {
          authorization: `Bearer ${grant.accessToken}`,
          accept: "application/json",
          "content-type": "application/json"
        },
        body: "{}",
        signal: AbortSignal.timeout(timeoutMs)
      });
      text2 = await response.text();
      break;
    } catch (error) {
      lastError = error;
      if (attempt >= 2) break;
      await wait(attempt === 0 ? 300 : 1e3);
    }
  }
  if (!response) {
    throw new GoofTokenError("PROVISION_FAILED", `\u65E0\u6CD5\u8FDE\u63A5 GoofToken \u8D26\u53F7\u670D\u52A1\uFF1A${messageOf(lastError)}`, { cause: lastError });
  }
  let payload;
  try {
    payload = text2 ? JSON.parse(text2) : void 0;
  } catch {
    payload = void 0;
  }
  if (response.status === 404) {
    throw new GoofTokenError("PROVISION_UNAVAILABLE", "\u5F53\u524D GoofToken \u670D\u52A1\u7AEF\u672A\u542F\u7528\u4E00\u952E\u914D\u7F6E\u63A5\u53E3\uFF0C\u8BF7\u6539\u7528\u300C\u624B\u52A8 Key\u300D\u3002", { status: 404 });
  }
  if (response.status === 401) {
    throw new GoofTokenError("PROVISION_UNAUTHORIZED", "\u767B\u5F55\u5DF2\u5931\u6548\uFF0C\u8BF7\u91CD\u65B0\u767B\u5F55 GoofToken\u3002", { status: 401 });
  }
  if (response.status === 429) {
    throw new GoofTokenError("PROVISION_FAILED", "\u4E00\u952E\u914D\u7F6E\u8BF7\u6C42\u8FC7\u4E8E\u9891\u7E41\uFF0C\u8BF7\u7A0D\u540E\u518D\u8BD5\u3002", { status: 429 });
  }
  if (!response.ok) {
    throw new GoofTokenError("PROVISION_FAILED", messageOfPayload(payload, `GoofToken \u8D26\u53F7\u670D\u52A1\u8FD4\u56DE HTTP ${response.status}`), {
      status: response.status
    });
  }
  if (!isDict4(payload) || readNumber(payload.code) !== 0 || !isDict4(payload.data)) {
    throw new GoofTokenError("PROVISION_MALFORMED", messageOfPayload(payload, "GoofToken \u8D26\u53F7\u670D\u52A1\u8FD4\u56DE\u4E86\u65E0\u6CD5\u8BC6\u522B\u7684\u7ED3\u679C\u3002"));
  }
  const data = payload.data;
  const account = isDict4(data.account) ? data.account : {};
  const gateway = isDict4(data.gateway) ? data.gateway : {};
  const search = isDict4(data.search) ? data.search : {};
  const apiKey = isDict4(data.api_key) ? data.api_key : {};
  const value = readString4(apiKey.value);
  const gatewayBaseUrl = readString4(gateway.base_url);
  if (!value || !gatewayBaseUrl) {
    throw new GoofTokenError("PROVISION_MALFORMED", "GoofToken \u8D26\u53F7\u670D\u52A1\u6CA1\u6709\u8FD4\u56DE AI API Key \u6216\u7F51\u5173\u5730\u5740\u3002");
  }
  return {
    account: {
      userId: readNumber(account.user_id) ?? 0,
      email: readString4(account.email) ?? "",
      name: readString4(account.name) ?? "",
      tierCode: readString4(account.tier_code) ?? "",
      tierName: readString4(account.tier_name) ?? ""
    },
    gatewayBaseUrl: gatewayBaseUrl.replace(/\/+$/, ""),
    searchBaseUrl: (readString4(search.base_url) ?? `${gatewayBaseUrl.replace(/\/+$/, "")}/v1`).replace(/\/+$/, ""),
    apiKey: {
      id: readNumber(apiKey.id) ?? 0,
      name: readString4(apiKey.name) ?? (grant.clientId || GOOFTOKEN_API_KEY_NAME),
      value,
      reused: readBoolean(apiKey.reused) ?? false
    }
  };
}

// ../gooftoken-harness-core/src/index.ts
init_models();

// ../gooftoken-harness-core/src/usage.ts
function isDict6(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function readString6(value) {
  return typeof value === "string" && value.trim() ? value.trim() : void 0;
}
function readNumber3(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : void 0;
}
function readBoolean2(value) {
  return value === true;
}
function readCny(value) {
  return readNumber3(value) ?? 0;
}
function parseTier(value) {
  if (!isDict6(value)) return void 0;
  return {
    tierCode: readString6(value.tier_code) ?? "",
    tierName: readString6(value.tier_name) ?? "",
    tierRank: readNumber3(value.tier_rank) ?? 0,
    fiveHourEnabled: readBoolean2(value.five_hour_enabled),
    weeklyEnabled: readBoolean2(value.weekly_enabled),
    monthlyEnabled: readBoolean2(value.monthly_enabled),
    quota5hCny: readCny(value.quota_5h_cny),
    quotaWeeklyCny: readCny(value.quota_weekly_cny),
    weeklyUsedCny: readCny(value.weekly_used_cny),
    quotaMonthlyCny: readCny(value.quota_monthly_cny),
    monthlyUsedCny: readCny(value.monthly_used_cny),
    quotaRemainingCny: readCny(value.quota_remaining_cny),
    quotaWindowStart: readString6(value.quota_window_start) ?? "",
    quotaWindowEnd: readString6(value.quota_window_end) ?? "",
    weeklyWindowStart: readString6(value.weekly_window_start) ?? "",
    weeklyWindowEnd: readString6(value.weekly_window_end) ?? "",
    expiresAt: readString6(value.expires_at) ?? ""
  };
}
function parseKeyQuota(value) {
  if (!isDict6(value)) return void 0;
  return {
    limit: readCny(value.limit),
    used: readCny(value.used),
    remaining: readCny(value.remaining),
    unit: readString6(value.unit) ?? "CNY"
  };
}
function costOf(value) {
  if (!isDict6(value)) return void 0;
  return readNumber3(value.actual_cost_cny) ?? readNumber3(value.cost);
}
var GatewayUsageError = class extends Error {
  status;
  constructor(message, status) {
    super(message);
    this.name = "GatewayUsageError";
    this.status = status;
  }
};
async function fetchGatewayUsage(gatewayBaseUrl, apiKey, options = {}) {
  const fetchImpl = options.fetch ?? globalThis.fetch;
  const url = `${gatewayBaseUrl.replace(/\/+$/, "")}/v1/usage`;
  let response;
  try {
    response = await fetchImpl(url, {
      headers: { authorization: `Bearer ${apiKey}`, accept: "application/json" },
      signal: AbortSignal.timeout(options.timeoutMs ?? 1e4)
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new GatewayUsageError(`\u8BFB\u53D6 GoofToken \u989D\u5EA6\u5931\u8D25\uFF1A${message}`);
  }
  if (response.status === 401 || response.status === 403) {
    throw new GatewayUsageError("AI API Key \u65E0\u6CD5\u8BFB\u53D6\u989D\u5EA6\uFF0C\u8BF7\u91CD\u65B0\u767B\u5F55\u6216\u91CD\u65B0\u7B7E\u53D1 Key\u3002", response.status);
  }
  if (!response.ok) throw new GatewayUsageError(`\u8BFB\u53D6 GoofToken \u989D\u5EA6\u5931\u8D25\uFF08HTTP ${response.status}\uFF09\u3002`, response.status);
  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new GatewayUsageError("GoofToken \u989D\u5EA6\u63A5\u53E3\u8FD4\u56DE\u4E86\u65E0\u6CD5\u8BC6\u522B\u7684\u7ED3\u679C\u3002", response.status);
  }
  if (!isDict6(payload)) throw new GatewayUsageError("GoofToken \u989D\u5EA6\u63A5\u53E3\u8FD4\u56DE\u4E86\u65E0\u6CD5\u8BC6\u522B\u7684\u7ED3\u679C\u3002", response.status);
  const usage = isDict6(payload.usage) ? payload.usage : void 0;
  const today = usage ? costOf(usage.today) : void 0;
  const total = usage ? costOf(usage.total) : void 0;
  const balance = readNumber3(payload.balance);
  const available = readNumber3(payload.available_balance) ?? (balance !== void 0 || readNumber3(payload.reward_balance) !== void 0 ? (balance ?? 0) + (readNumber3(payload.reward_balance) ?? 0) : void 0);
  return {
    mode: readString6(payload.mode) ?? "unknown",
    valid: payload.isValid !== false,
    planName: readString6(payload.planName) ?? "",
    unit: readString6(payload.unit) ?? "CNY",
    remaining: readNumber3(payload.remaining),
    balance,
    rewardBalance: readNumber3(payload.reward_balance),
    availableBalance: available,
    tier: parseTier(payload.tier),
    keyQuota: parseKeyQuota(payload.quota),
    todayCostCny: today,
    totalCostCny: total,
    observedAt: Date.now()
  };
}

// ../gooftoken-harness-core/src/search.ts
init_constants();
init_errors();
function isDict7(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function readString7(value) {
  return typeof value === "string" && value.trim() ? value.trim() : void 0;
}
async function searchWeb(gatewayBaseUrl, apiKey, query, options = {}) {
  const text2 = query.trim();
  if (!text2) throw new GoofTokenError("SEARCH_FAILED", "\u641C\u7D22\u5173\u952E\u8BCD\u4E0D\u80FD\u4E3A\u7A7A\u3002");
  const limit = Math.min(Math.max(Math.trunc(options.limit ?? 5), 1), 20);
  const fetchImpl = options.fetch ?? globalThis.fetch;
  const url = `${gatewayBaseUrl.replace(/\/+$/, "")}/v1/messages`;
  let response;
  try {
    response = await fetchImpl(url, {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
        "anthropic-version": "2023-06-01",
        accept: "application/json"
      },
      body: JSON.stringify({
        model: GOOFTOKEN_SEARCH_MODEL,
        max_tokens: 4096,
        messages: [{
          role: "user",
          content: [{ type: "text", text: `Perform a web search for the query: ${text2}` }]
        }],
        tools: [{ type: "web_search_20250305", name: "web_search", max_uses: limit }],
        thinking: { type: "disabled" }
      }),
      signal: AbortSignal.timeout(options.timeoutMs ?? 3e4)
    });
  } catch (error) {
    throw new GoofTokenError("SEARCH_FAILED", `GoofToken \u7F51\u9875\u641C\u7D22\u5931\u8D25\uFF1A${messageOf(error)}`, { cause: error });
  }
  let payload;
  try {
    payload = await response.json();
  } catch {
    payload = void 0;
  }
  if (!response.ok) {
    const message = isDict7(payload) && isDict7(payload.error) ? readString7(payload.error.message) : void 0;
    throw new GoofTokenError("SEARCH_FAILED", message ?? `GoofToken \u7F51\u9875\u641C\u7D22\u5931\u8D25\uFF08HTTP ${response.status}\uFF09\u3002`, {
      status: response.status
    });
  }
  if (!isDict7(payload) || !Array.isArray(payload.content)) {
    throw new GoofTokenError("SEARCH_FAILED", "GoofToken \u7F51\u9875\u641C\u7D22\u8FD4\u56DE\u4E86\u65E0\u6CD5\u8BC6\u522B\u7684\u7ED3\u679C\u3002");
  }
  const results = [];
  for (const block of payload.content) {
    if (!isDict7(block) || block.type !== "web_search_tool_result") continue;
    const content = block.content;
    if (!Array.isArray(content)) continue;
    for (const item of content) {
      if (!isDict7(item) || item.type !== "web_search_result") continue;
      const url2 = readString7(item.url);
      const title = readString7(item.title);
      if (!url2 || !title) continue;
      results.push({
        title,
        url: url2,
        snippet: readString7(item.snippet) ?? "",
        pageAge: readString7(item.page_age)
      });
    }
  }
  return { query: text2, results, observedAt: Date.now() };
}

// ../gooftoken-harness-core/src/service.ts
init_errors();
init_models();
init_constants();
var LOGIN_REFRESH_MARGIN_MS = 6e4;
var MAX_TRANSIENT_LOGIN_FAILURES = 8;
function sleepDefault(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
function challengeOf(state) {
  if (!state.pendingLogin) return void 0;
  return {
    authorizationUrl: state.pendingLogin.authorizationUrl,
    userCode: state.pendingLogin.userCode,
    expiresAt: state.pendingLogin.expiresAt,
    intervalMs: state.pendingLogin.intervalMs
  };
}
function loginChallenge(state) {
  const challenge = challengeOf(state);
  if (!challenge) throw new GoofTokenError("LOGIN_PENDING", "\u5F53\u524D\u6CA1\u6709\u7B49\u5F85\u786E\u8BA4\u7684\u767B\u5F55\u3002");
  return challenge;
}
function oauthCodeOf(error) {
  return error?.oauthError;
}
function isTransient(error) {
  return isTransientOidcFailure(error);
}
function mergeAccount(current, incoming) {
  const next = { ...current };
  for (const [key, value] of Object.entries(incoming)) {
    if (value !== void 0 && value !== "") {
      ;
      next[key] = value;
    }
  }
  return next;
}
var GoofTokenService = class {
  harness;
  config;
  store;
  log;
  fetchImpl;
  now;
  sleep;
  oidc;
  modelsCache = null;
  usageCache = null;
  constructor(options) {
    this.harness = options.harness;
    this.config = resolveConfig({ ...options.config, harness: options.harness });
    this.store = options.store ?? createFileStore(options.statePath ?? defaultStatePath(options.harness));
    this.log = options.logger ?? silentLogger;
    this.fetchImpl = options.fetch ?? globalThis.fetch;
    this.now = options.now ?? Date.now;
    this.sleep = options.sleep ?? sleepDefault;
    this.oidc = createOidcClient({ config: this.config, fetch: this.fetchImpl, now: this.now });
  }
  get statePath() {
    return this.store.path;
  }
  async getState() {
    return this.store.read();
  }
  async status() {
    const state = await this.store.read();
    return {
      harness: this.harness,
      loggedIn: Boolean(state.grant),
      loginPending: Boolean(state.pendingLogin && state.pendingLogin.expiresAt > this.now()),
      loginExpiresAt: state.pendingLogin?.expiresAt ?? 0,
      account: state.account,
      credential: state.credential ? {
        source: state.credential.source,
        keyId: state.credential.keyId,
        keyName: state.credential.keyName,
        gatewayBaseUrl: state.credential.gatewayBaseUrl
      } : void 0,
      selection: state.selection,
      statePath: this.store.path
    };
  }
  async beginLogin() {
    const state = await this.store.read();
    if (state.pendingLogin && state.pendingLogin.expiresAt > this.now()) {
      return challengeOf(state);
    }
    const device = await this.startDeviceWithRetry();
    const pending = {
      deviceCode: device.deviceCode,
      userCode: device.userCode,
      authorizationUrl: device.verificationUriComplete,
      expiresAt: this.now() + device.expiresIn * 1e3,
      intervalMs: Math.max(device.interval, 1) * 1e3,
      startedAt: this.now()
    };
    await this.store.write({ ...state, pendingLogin: pending });
    this.log.info(`GoofToken \u8BBE\u5907\u6388\u6743\u9875\uFF1A${pending.authorizationUrl}\uFF08\u9A8C\u8BC1\u7801 ${pending.userCode}\uFF09`);
    return challengeOf({ version: 1, pendingLogin: pending });
  }
  /** One polling attempt; safe to call repeatedly from an agent or status loop. */
  async pollLogin() {
    const state = await this.store.read();
    const pending = state.pendingLogin;
    if (!pending) return { status: "error", code: "LOGIN_PENDING", message: "\u5F53\u524D\u6CA1\u6709\u7B49\u5F85\u786E\u8BA4\u7684\u767B\u5F55\u3002" };
    if (pending.expiresAt <= this.now()) {
      const next2 = { ...state };
      delete next2.pendingLogin;
      await this.store.write(next2);
      return { status: "expired", code: "LOGIN_EXPIRED", message: "\u8BBE\u5907\u6388\u6743\u5DF2\u8FC7\u671F\uFF0C\u8BF7\u91CD\u65B0\u767B\u5F55\u3002" };
    }
    let tokens;
    try {
      tokens = await this.oidc.poll(
        {
          deviceCode: pending.deviceCode,
          userCode: pending.userCode,
          verificationUri: pending.authorizationUrl,
          verificationUriComplete: pending.authorizationUrl,
          expiresIn: Math.max(Math.ceil((pending.expiresAt - this.now()) / 1e3), 1),
          interval: Math.max(Math.ceil(pending.intervalMs / 1e3), 1)
        },
        pending.intervalMs
      );
    } catch (error) {
      const oauth = oauthCodeOf(error);
      if (oauth === "authorization_pending") {
        return { status: "pending", challenge: loginChallenge(state) };
      }
      if (oauth === "slow_down") {
        const intervalMs = pending.intervalMs + 5e3;
        await this.store.write({ ...state, pendingLogin: { ...pending, intervalMs } });
        return { status: "pending", challenge: loginChallenge({ ...state, pendingLogin: { ...pending, intervalMs } }) };
      }
      if (oauth === "access_denied") {
        const next3 = { ...state };
        delete next3.pendingLogin;
        await this.store.write(next3);
        return { status: "denied", code: "LOGIN_DENIED", message: "GoofToken \u767B\u5F55\u88AB\u62D2\u7EDD\u3002" };
      }
      if (oauth === "expired_token") {
        const next3 = { ...state };
        delete next3.pendingLogin;
        await this.store.write(next3);
        return { status: "expired", code: "LOGIN_EXPIRED", message: "\u8BBE\u5907\u6388\u6743\u5DF2\u8FC7\u671F\uFF0C\u8BF7\u91CD\u65B0\u767B\u5F55\u3002" };
      }
      if (isTransient(error) && error instanceof GoofTokenError) {
        return { status: "error", code: error.code, message: messageOf(error), retryable: true };
      }
      const next2 = { ...state };
      delete next2.pendingLogin;
      await this.store.write(next2);
      return {
        status: "error",
        code: error instanceof GoofTokenError ? error.code : "OIDC_FAILED",
        message: messageOf(error),
        retryable: false
      };
    }
    const grant = {
      issuer: this.config.issuerUrl,
      clientId: this.config.clientId,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken ?? "",
      expiresAt: this.now() + tokens.expiresIn * 1e3
    };
    const next = { ...state, grant };
    delete next.pendingLogin;
    delete next.credential;
    delete next.selection;
    let account = state.account;
    try {
      const info = await fetchUserInfo(grant, { fetch: this.fetchImpl, timeoutMs: this.config.requestTimeoutMs });
      account = mergeAccount(account, {
        sub: info.sub,
        email: info.email,
        name: info.name ?? info.preferredUsername,
        picture: info.picture
      });
      next.account = account;
    } catch (error) {
      this.log.debug(`\u8BFB\u53D6 GoofToken \u8D26\u53F7\u4FE1\u606F\u5931\u8D25\uFF1A${messageOf(error)}`);
    }
    await this.store.write(next);
    this.log.info("GoofToken OIDC \u767B\u5F55\u6210\u529F");
    return { status: "authorized", grant, account };
  }
  /** Wait for device authorization; useful for CLI and interactive commands. */
  async waitForLogin(options = {}) {
    const state = await this.store.read();
    if (state.pendingLogin && state.pendingLogin.expiresAt > this.now()) {
      await options.onChallenge?.(challengeOf(state));
    } else if (!state.grant) {
      const challenge = await this.beginLogin();
      await options.onChallenge?.(challenge);
    } else {
      return state.grant;
    }
    const deadline = Math.min(
      (await this.store.read()).pendingLogin?.expiresAt ?? Infinity,
      this.now() + (options.timeoutMs ?? 10 * 6e4)
    );
    let failures = 0;
    while (this.now() < deadline) {
      const poll = await this.pollLogin();
      if (poll.status === "authorized") return poll.grant;
      if (poll.status === "pending") {
        failures = 0;
        const interval = Math.max(poll.challenge.intervalMs, 1e3);
        await this.sleep(Math.min(interval, Math.max(deadline - this.now(), 0)));
        continue;
      }
      if (poll.status === "error" && poll.retryable) {
        failures += 1;
        if (failures >= MAX_TRANSIENT_LOGIN_FAILURES) {
          throw new GoofTokenError("OIDC_NETWORK", poll.message);
        }
        await this.sleep(Math.min(1e3 * failures, 1e4));
        continue;
      }
      throw new GoofTokenError(
        poll.status === "expired" ? "LOGIN_EXPIRED" : poll.status === "denied" ? "LOGIN_DENIED" : "LOGIN_CANCELLED",
        poll.message
      );
    }
    throw new GoofTokenError("LOGIN_EXPIRED", "\u767B\u5F55\u8D85\u65F6\uFF1A\u77ED\u7801\u5DF2\u8FC7\u671F\u6216\u7F51\u7EDC\u4E2D\u65AD\uFF0C\u8BF7\u91CD\u65B0\u767B\u5F55\u3002");
  }
  /** Device-code request can be retried safely: no code has been issued yet. */
  async startDeviceWithRetry() {
    let lastError;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        return await this.oidc.start();
      } catch (error) {
        lastError = error;
        if (!isTransient(error) || attempt >= 2) break;
        await this.sleep(attempt === 0 ? 300 : 1e3);
      }
    }
    if (lastError instanceof GoofTokenError) throw lastError;
    throw new GoofTokenError("OIDC_FAILED", `\u7533\u8BF7\u8BBE\u5907\u6388\u6743\u5931\u8D25\uFF1A${messageOf(lastError)}`, { cause: lastError });
  }
  async cancelLogin() {
    const state = await this.store.read();
    if (!state.pendingLogin) return;
    const next = { ...state };
    delete next.pendingLogin;
    await this.store.write(next);
  }
  /** Resolve a usable grant, refreshing it shortly before expiry. */
  async ensureGrant() {
    const state = await this.store.read();
    const grant = state.grant;
    if (!grant) throw new GoofTokenError("LOGIN_REQUIRED", "\u9700\u8981\u5148\u767B\u5F55 GoofToken\u3002");
    if (grant.expiresAt - this.now() > LOGIN_REFRESH_MARGIN_MS) return grant;
    if (!grant.refreshToken) {
      throw new GoofTokenError("LOGIN_REQUIRED", "GoofToken \u767B\u5F55\u5DF2\u8FC7\u671F\uFF0C\u8BF7\u91CD\u65B0\u767B\u5F55\u3002");
    }
    let refreshed;
    try {
      refreshed = await this.oidc.refresh(grant);
    } catch (error) {
      throw new GoofTokenError(isTransient(error) ? "OIDC_NETWORK" : "OIDC_FAILED", `\u5237\u65B0 GoofToken \u767B\u5F55\u5931\u8D25\uFF1A${messageOf(error)}`, {
        cause: error
      });
    }
    if (!refreshed) {
      const next2 = { ...state };
      delete next2.grant;
      await this.store.write(next2);
      throw new GoofTokenError("LOGIN_REQUIRED", "GoofToken \u767B\u5F55\u5DF2\u5931\u6548\uFF0C\u8BF7\u91CD\u65B0\u767B\u5F55\u3002");
    }
    const next = {
      issuer: refreshed.issuer,
      clientId: refreshed.clientId,
      accessToken: refreshed.accessToken,
      refreshToken: refreshed.refreshToken,
      expiresAt: refreshed.expiresAt
    };
    await this.store.write({ ...state, grant: next });
    this.log.debug("GoofToken access token \u5DF2\u5237\u65B0");
    return next;
  }
  /** Force a refresh even when the access token has not reached the expiry margin. */
  async refreshGrantNow() {
    const state = await this.store.read();
    const grant = state.grant;
    if (!grant?.refreshToken) throw new GoofTokenError("LOGIN_REQUIRED", "GoofToken \u767B\u5F55\u5DF2\u5931\u6548\uFF0C\u8BF7\u91CD\u65B0\u767B\u5F55\u3002");
    const refreshed = await this.oidc.refresh(grant);
    if (!refreshed) {
      const next2 = { ...state };
      delete next2.grant;
      await this.store.write(next2);
      throw new GoofTokenError("LOGIN_REQUIRED", "GoofToken \u767B\u5F55\u5DF2\u5931\u6548\uFF0C\u8BF7\u91CD\u65B0\u767B\u5F55\u3002");
    }
    const next = {
      issuer: refreshed.issuer,
      clientId: refreshed.clientId,
      accessToken: refreshed.accessToken,
      refreshToken: refreshed.refreshToken,
      expiresAt: refreshed.expiresAt
    };
    await this.store.write({ ...state, grant: next });
    return next;
  }
  /** Manual key path used when the server does not expose provisioning. */
  async setManualCredential(apiKey, gatewayBaseUrl) {
    const key = apiKey.trim();
    if (!key) throw new GoofTokenError("SETUP_INVALID", "API Key \u4E0D\u80FD\u4E3A\u7A7A\u3002");
    if (!/^[\x21-\x7E]+$/.test(key)) throw new GoofTokenError("SETUP_INVALID", "API Key \u53EA\u80FD\u5305\u542B\u53EF\u6253\u5370 ASCII \u5B57\u7B26\u3002");
    const gateway = (gatewayBaseUrl?.trim() || this.config.gatewayUrl).replace(/\/+$/, "");
    const catalog = await fetchGatewayModels(gateway, key, { fetch: this.fetchImpl, timeoutMs: this.config.requestTimeoutMs });
    if (catalog.length === 0) throw new GoofTokenError("MODELS_FAILED", "GoofToken \u6A21\u578B\u76EE\u5F55\u4E3A\u7A7A\uFF0C\u65E0\u6CD5\u9A8C\u8BC1 Key\u3002");
    const state = await this.store.read();
    const configuredAt = this.now();
    const credential = { source: "manual", value: key, gatewayBaseUrl: gateway, configuredAt };
    await this.store.write({
      ...state,
      credential,
      account: mergeAccount(state.account, {
        keySource: "manual",
        gatewayBaseUrl: gateway,
        configuredAt
      })
    });
    this.invalidateCaches();
    return { key, gatewayBaseUrl: gateway, source: "manual", account: (await this.store.read()).account };
  }
  /**
   * Ensure a provisioned (or manual) key exists and return it.
   * Auto provisioning is idempotent on the server and reuses the user's key.
   */
  async ensureCredentials() {
    const state = await this.store.read();
    if (state.credential?.value) {
      return {
        key: state.credential.value,
        gatewayBaseUrl: state.credential.gatewayBaseUrl,
        source: state.credential.source,
        account: state.account
      };
    }
    const grant = await this.ensureGrant();
    let provisioned;
    try {
      provisioned = await provisionAccount(grant, { fetch: this.fetchImpl, timeoutMs: this.config.requestTimeoutMs, sleep: this.sleep });
    } catch (error) {
      if (error instanceof GoofTokenError && error.code === "PROVISION_UNAUTHORIZED" && grant.refreshToken) {
        const refreshed = await this.refreshGrantNow();
        provisioned = await provisionAccount(refreshed, {
          fetch: this.fetchImpl,
          timeoutMs: this.config.requestTimeoutMs,
          sleep: this.sleep
        });
      } else {
        throw error;
      }
    }
    const configuredAt = this.now();
    const credential = {
      source: "auto",
      value: provisioned.apiKey.value,
      keyId: provisioned.apiKey.id,
      keyName: provisioned.apiKey.name,
      gatewayBaseUrl: provisioned.gatewayBaseUrl,
      configuredAt
    };
    const account = mergeAccount(state.account, {
      userId: provisioned.account.userId || void 0,
      email: provisioned.account.email || void 0,
      name: provisioned.account.name || void 0,
      tierCode: provisioned.account.tierCode || void 0,
      tierName: provisioned.account.tierName || void 0,
      keyId: provisioned.apiKey.id || void 0,
      keyName: provisioned.apiKey.name,
      keySource: "auto",
      gatewayBaseUrl: provisioned.gatewayBaseUrl,
      configuredAt
    });
    const current = await this.store.read();
    await this.store.write({ ...current, credential, account });
    this.invalidateCaches();
    this.log.info(
      `\u5DF2\u83B7\u53D6 GoofToken AI API Key\uFF1A${provisioned.apiKey.name}\uFF08${provisioned.apiKey.reused ? "\u590D\u7528" : "\u65B0\u5EFA"}\uFF09`
    );
    return { key: credential.value, gatewayBaseUrl: credential.gatewayBaseUrl, source: "auto", account };
  }
  async refreshAccount() {
    const grant = await this.ensureGrant();
    const info = await fetchUserInfo(grant, { fetch: this.fetchImpl, timeoutMs: this.config.requestTimeoutMs });
    const state = await this.store.read();
    const account = mergeAccount(state.account, {
      sub: info.sub,
      email: info.email,
      name: info.name ?? info.preferredUsername,
      picture: info.picture
    });
    await this.store.write({ ...state, account });
    return account;
  }
  async models(options = {}) {
    if (!options.force && this.modelsCache && this.now() - this.modelsCache.at < MODELS_TTL_MS) {
      return this.modelsCache.models;
    }
    const credentials = await this.ensureCredentials();
    let models;
    try {
      models = await fetchGatewayModels(credentials.gatewayBaseUrl, credentials.key, {
        fetch: this.fetchImpl,
        timeoutMs: this.config.requestTimeoutMs
      });
    } catch (error) {
      throw new GoofTokenError("MODELS_FAILED", messageOf(error), { cause: error });
    }
    if (models.length === 0) throw new GoofTokenError("MODELS_FAILED", "GoofToken \u6A21\u578B\u76EE\u5F55\u4E3A\u7A7A\u3002");
    this.modelsCache = { models, at: this.now() };
    return models;
  }
  async usage(options = {}) {
    if (!options.force && this.usageCache && this.now() - this.usageCache.at < USAGE_SNAPSHOT_TTL_MS) {
      return this.usageCache.usage;
    }
    const credentials = await this.ensureCredentials();
    let usage;
    try {
      usage = await fetchGatewayUsage(credentials.gatewayBaseUrl, credentials.key, {
        fetch: this.fetchImpl,
        timeoutMs: this.config.requestTimeoutMs
      });
    } catch (error) {
      throw new GoofTokenError("USAGE_FAILED", messageOf(error), { cause: error });
    }
    this.usageCache = { usage, at: this.now() };
    return usage;
  }
  /** Catalog + a valid model selection, provisioning credentials when needed. */
  async setupSnapshot(ids, preferred = "") {
    const credentials = await this.ensureCredentials();
    const catalog = await this.models();
    let selection;
    if (ids && ids.length > 0) {
      const found = selectionFromIds(catalog, ids, preferred);
      if (!found) throw new GoofTokenError("SETUP_INVALID", "\u6A21\u578B\u76EE\u5F55\u5DF2\u53D8\u5316\uFF0C\u8BF7\u91CD\u65B0\u9009\u62E9\u3002");
      selection = found;
    } else {
      const state = await this.store.read();
      if (state.selection && selectionFromIds(catalog, state.selection.ids, preferred)) {
        selection = {
          ids: state.selection.ids,
          defaultModel: state.selection.defaultModel,
          fallback: state.selection.fallback
        };
      } else {
        const recommended = defaultModelSelection(catalog, preferred);
        selection = { ...recommended, fallback: true };
      }
    }
    await this.saveSelection(selection.ids, selection.defaultModel, selection.fallback);
    return { credentials, catalog, selection };
  }
  async saveSelection(ids, defaultModel, fallback = false) {
    const catalog = await this.models();
    const available = new Set(catalog.map((model) => model.id));
    const cleaned = [...new Set(ids.filter((id) => typeof id === "string" && id.trim()).map((id) => id.trim()))];
    if (cleaned.length === 0) throw new GoofTokenError("SETUP_INVALID", "\u81F3\u5C11\u9009\u62E9\u4E00\u4E2A\u6A21\u578B\u3002");
    const unknown = cleaned.filter((id) => !available.has(id));
    if (unknown.length > 0) throw new GoofTokenError("SETUP_INVALID", `\u6A21\u578B\u76EE\u5F55\u4E2D\u6CA1\u6709\u8FD9\u4E9B\u8C03\u7528 ID\uFF1A${unknown.join("\u3001")}`);
    const selected = catalog.filter((model) => cleaned.includes(model.id));
    const chosenDefault = defaultModel?.trim();
    const next = {
      ids: selected.map((model) => model.id),
      defaultModel: chosenDefault && cleaned.includes(chosenDefault) ? chosenDefault : selected[0].id,
      fallback
    };
    const state = await this.store.read();
    await this.store.write({ ...state, selection: next });
    return next;
  }
  async search(query, limit) {
    const credentials = await this.ensureCredentials();
    return searchWeb(credentials.gatewayBaseUrl, credentials.key, query, {
      limit,
      fetch: this.fetchImpl,
      timeoutMs: Math.max(this.config.requestTimeoutMs, 3e4)
    });
  }
  async logout() {
    const state = await this.store.read();
    if (state.grant) {
      try {
        await this.oidc.revoke(state.grant);
      } catch (error) {
        this.log.debug(`\u540A\u9500 GoofToken \u767B\u5F55\u5931\u8D25\uFF1A${messageOf(error)}`);
      }
    }
    await this.store.clear();
    this.invalidateCaches();
  }
  /** Drop process-local caches after login, logout or credential changes. */
  invalidateCaches() {
    this.modelsCache = null;
    this.usageCache = null;
  }
};

// ../gooftoken-harness-core/src/index.ts
init_format();

// ../gooftoken-harness-core/src/cli.ts
init_errors();
init_format();
init_models();

// ../gooftoken-harness-core/src/index.ts
init_mcp();

// src/constants.ts
var PLUGIN_ID = "gooftoken";
var PROVIDER_ID = "gooftoken";
var WEB_SEARCH_PROVIDER_ID = "gooftoken";
var HARNESS_ID = "openclaw-gooftoken-plugin";
var PLUGIN_VERSION = "0.1.4";
var DISPLAY_NAME = "GoofToken";
var API_KEY_ENV = "GOOFTOKEN_API_KEY";
var AUTH_PROFILE_ID = "gooftoken:default";

// src/plugin-config.ts
var DEFAULT_MAX_RESULTS = 5;
var DEFAULT_SEARCH_TIMEOUT_SECONDS = 30;
function isDict8(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function text(value) {
  return typeof value === "string" && value.trim() ? value.trim() : void 0;
}
function clampInt(value, min, max, fallback) {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(value)));
}
function parsePluginConfig(raw) {
  if (!isDict8(raw)) {
    return {
      search: true,
      webSearch: { maxResults: DEFAULT_MAX_RESULTS, timeoutSeconds: DEFAULT_SEARCH_TIMEOUT_SECONDS }
    };
  }
  const webSearchRaw = isDict8(raw.webSearch) ? raw.webSearch : {};
  const webSearch = {
    maxResults: clampInt(webSearchRaw.maxResults, 1, 10, DEFAULT_MAX_RESULTS),
    timeoutSeconds: clampInt(webSearchRaw.timeoutSeconds, 1, 120, DEFAULT_SEARCH_TIMEOUT_SECONDS)
  };
  const apiKey = text(webSearchRaw.apiKey);
  if (apiKey) webSearch.apiKey = apiKey;
  return {
    issuerUrl: text(raw.issuerUrl),
    gatewayUrl: text(raw.gatewayUrl),
    statePath: text(raw.statePath),
    search: raw.search !== false,
    webSearch
  };
}
function pluginConfigFromApi(api) {
  return parsePluginConfig(api.pluginConfig);
}
function normalizeGatewayBaseUrl(raw) {
  return raw.trim().replace(/\/+$/, "").replace(/\/v1$/i, "").replace(/\/+$/, "");
}
function resolveGatewayUrl(config, env = process.env, storedGateway) {
  const chosen = config.gatewayUrl ?? text(env.GOOFTOKEN_GATEWAY) ?? text(storedGateway) ?? GOOFTOKEN_GATEWAY;
  return normalizeGatewayBaseUrl(chosen);
}
function resolveIssuerUrl(config, env = process.env) {
  return config.issuerUrl ?? text(env.GOOFTOKEN_ISSUER);
}
function coreConfigOverrides(config, env = process.env) {
  const overrides = {};
  const issuerUrl = resolveIssuerUrl(config, env);
  const gatewayUrl = config.gatewayUrl ?? text(env.GOOFTOKEN_GATEWAY);
  if (issuerUrl) overrides.issuerUrl = issuerUrl;
  if (gatewayUrl) overrides.gatewayUrl = normalizeGatewayBaseUrl(gatewayUrl);
  return overrides;
}

// src/catalog.ts
function openClawModelRef(modelId) {
  return `${PROVIDER_ID}/${modelId}`;
}
function toOpenClawModel(model) {
  const efforts = modelReasoningEfforts(model);
  const input = modelInput(model) ?? ["text"];
  return {
    id: model.id,
    name: modelName(model),
    api: modelProtocol(model),
    reasoning: efforts !== false,
    input,
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    contextWindow: modelContextWindow(model),
    maxTokens: modelMaxOutputTokens(model)
  };
}
function buildProviderConfig(gatewayBaseUrl, models, apiKey) {
  return {
    baseUrl: `${normalizeGatewayBaseUrl(gatewayBaseUrl)}/v1`,
    api: "openai-completions",
    ...apiKey ? { apiKey } : {},
    models: models ? models.map(toOpenClawModel) : []
  };
}
function buildConfigPatch(input) {
  const provider = {
    baseUrl: `${normalizeGatewayBaseUrl(input.gatewayBaseUrl)}/v1`,
    api: "openai-completions",
    apiKey: AUTH_PROFILE_ID,
    ...input.catalog ? { models: input.catalog.map(toOpenClawModel) } : {}
  };
  const patch = {
    models: { providers: { [PROVIDER_ID]: provider } }
  };
  if (input.connectionOnly) return patch;
  const defaultModel = input.selection?.defaultModel?.trim();
  if (defaultModel) {
    patch.agents = { defaults: { model: { primary: openClawModelRef(defaultModel) } } };
  }
  if (input.search) {
    patch.tools = { web: { search: { provider: WEB_SEARCH_PROVIDER_ID } } };
  }
  return patch;
}
function mapUnifiedCatalogEntries(models) {
  return models.map((model) => ({
    kind: "text",
    provider: PROVIDER_ID,
    model: model.id,
    label: modelName(model),
    source: "live"
  }));
}
function combineAbortSignal(signal, existing) {
  if (!signal) return existing ?? void 0;
  if (!existing) return signal;
  return AbortSignal.any([existing, signal]);
}
function fetchWithSignal(signal, base) {
  const fetchImpl = base ?? globalThis.fetch;
  if (!signal) return fetchImpl;
  return ((input, init) => {
    return fetchImpl(input, { ...init, signal: combineAbortSignal(signal, init?.signal) });
  });
}
async function resolveCatalogAuth(config, service, options = {}) {
  const env = options.env ?? process.env;
  const state = options.state ?? await service.getState().catch(() => void 0);
  const key = options.hostApiKey?.trim() || env[API_KEY_ENV]?.trim() || state?.credential?.value;
  if (!key) return null;
  const gatewayBaseUrl = resolveGatewayUrl(config, env, state?.credential?.gatewayBaseUrl);
  return { key, gatewayBaseUrl, state };
}
async function loadProviderCatalog(ctx, config, service, deps = {}) {
  const resolved = await resolveCatalogAuth(config, service, {
    hostApiKey: ctx.resolveProviderApiKey(PROVIDER_ID)?.apiKey,
    env: ctx.env
  });
  if (!resolved) return null;
  try {
    const models = await fetchGatewayModels(resolved.gatewayBaseUrl, resolved.key, {
      fetch: fetchWithSignal(ctx.signal, deps.fetch),
      timeoutMs: deps.timeoutMs ?? 15e3
    });
    if (models.length === 0) return null;
    return { provider: buildProviderConfig(resolved.gatewayBaseUrl, models, resolved.key) };
  } catch (error) {
    deps.logger?.warn(`GoofToken \u6A21\u578B\u76EE\u5F55\u83B7\u53D6\u5931\u8D25\uFF1A${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
}
async function loadUnifiedCatalog(ctx, config, service, deps = {}) {
  const resolved = await resolveCatalogAuth(config, service, {
    hostApiKey: ctx.resolveProviderApiKey(PROVIDER_ID)?.apiKey,
    env: ctx.env
  });
  if (!resolved) return null;
  try {
    const models = await fetchGatewayModels(resolved.gatewayBaseUrl, resolved.key, {
      fetch: fetchWithSignal(ctx.signal, deps.fetch),
      timeoutMs: deps.timeoutMs ?? 15e3
    });
    return models.length > 0 ? mapUnifiedCatalogEntries(models) : null;
  } catch (error) {
    deps.logger?.warn(`GoofToken \u6A21\u578B\u76EE\u5F55\u83B7\u53D6\u5931\u8D25\uFF1A${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
}

// src/failure.ts
var MAX_DETAIL_CHARS = 300;
function boundedDetail(text2) {
  if (!text2) return void 0;
  const trimmed = text2.trim();
  if (!trimmed) return void 0;
  return trimmed.length > MAX_DETAIL_CHARS ? `${trimmed.slice(0, MAX_DETAIL_CHARS - 1)}\u2026` : trimmed;
}
var GoofTokenAuthFailure = class extends Error {
  name = "ProviderAuthFailure";
  reason;
  providerDetail;
  retryAfterMs;
  constructor(reason, options = {}) {
    super(options.providerDetail ?? reason);
    this.reason = reason;
    this.providerDetail = boundedDetail(options.providerDetail);
    this.retryAfterMs = options.retryAfterMs;
  }
};
function authFailureFromGoofTokenError(error, fallback = "provider_unavailable") {
  if (error instanceof GoofTokenError) {
    const detail = error.message;
    switch (error.code) {
      case "LOGIN_EXPIRED":
        return new GoofTokenAuthFailure("device_code_expired", { providerDetail: detail });
      case "LOGIN_DENIED":
        return new GoofTokenAuthFailure("device_code_denied", { providerDetail: detail });
      case "LOGIN_CANCELLED":
        return new GoofTokenAuthFailure("timed_out", { providerDetail: detail });
      case "LOGIN_REQUIRED":
        return new GoofTokenAuthFailure("grant_rejected", { providerDetail: detail });
      case "OIDC_NETWORK":
      case "OIDC_TIMEOUT":
        return new GoofTokenAuthFailure("network", { providerDetail: detail });
      case "PROVISION_UNAUTHORIZED":
        return new GoofTokenAuthFailure("grant_rejected", { providerDetail: detail });
      case "OIDC_FAILED":
      case "PROVISION_UNAVAILABLE":
      case "PROVISION_FAILED":
      case "PROVISION_MALFORMED":
        return new GoofTokenAuthFailure("provider_unavailable", { providerDetail: detail });
      default:
        return new GoofTokenAuthFailure(fallback, { providerDetail: detail });
    }
  }
  const message = error instanceof Error ? error.message : String(error);
  return new GoofTokenAuthFailure(fallback, { providerDetail: message });
}
function abortReason(signal) {
  const reason = signal?.reason;
  if (reason instanceof Error) return reason;
  const error = new Error("GoofToken device login cancelled.");
  error.name = "AbortError";
  return error;
}

// src/auth.ts
function abortableSleep(ms, signal) {
  if (signal?.aborted) return Promise.reject(abortReason(signal));
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(abortReason(signal));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}
function waitFor(ms, signal, sleep2) {
  if (signal?.aborted) return Promise.reject(abortReason(signal));
  if (ms <= 0) return Promise.resolve();
  if (!sleep2) return abortableSleep(ms, signal);
  return new Promise((resolve, reject) => {
    let settled = false;
    const onAbort = () => {
      if (settled) return;
      settled = true;
      reject(abortReason(signal));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
    Promise.resolve(sleep2(ms)).then(
      () => {
        if (settled) return;
        settled = true;
        signal?.removeEventListener("abort", onAbort);
        resolve();
      },
      (error) => {
        if (settled) return;
        settled = true;
        signal?.removeEventListener("abort", onAbort);
        reject(error);
      }
    );
  });
}
async function runDeviceFlow(service, ui) {
  const signal = ui.signal;
  const now = ui.now ?? Date.now;
  const maxTransientFailures = ui.maxTransientFailures ?? 8;
  try {
    if (signal?.aborted) throw abortReason(signal);
    const challenge = await service.beginLogin();
    await ui.showChallenge(challenge);
    if (ui.openUrl) {
      try {
        await ui.openUrl(challenge.authorizationUrl);
      } catch {
      }
    }
    let failures = 0;
    while (now() < challenge.expiresAt) {
      if (signal?.aborted) throw abortReason(signal);
      const poll = await service.pollLogin();
      if (poll.status === "authorized") return poll.grant;
      if (poll.status === "pending") {
        failures = 0;
        const remaining = Math.max(challenge.expiresAt - now(), 0);
        await waitFor(Math.min(Math.max(poll.challenge.intervalMs, 1e3), remaining), signal, ui.sleep);
        continue;
      }
      if (poll.status === "error" && poll.retryable) {
        failures += 1;
        if (failures >= maxTransientFailures) {
          throw new GoofTokenAuthFailure("network", { providerDetail: poll.message });
        }
        await waitFor(Math.min(1e3 * failures, 5e3), signal, ui.sleep);
        continue;
      }
      if (poll.status === "expired") {
        throw new GoofTokenAuthFailure("device_code_expired", { providerDetail: poll.message });
      }
      if (poll.status === "denied") {
        throw new GoofTokenAuthFailure("device_code_denied", { providerDetail: poll.message });
      }
      if (poll.status === "cancelled") {
        throw new GoofTokenAuthFailure("timed_out", { providerDetail: poll.message });
      }
      throw new GoofTokenAuthFailure("provider_unavailable", { providerDetail: poll.message });
    }
    await service.cancelLogin().catch(() => void 0);
    throw new GoofTokenAuthFailure("device_code_expired", { providerDetail: "GoofToken \u8BBE\u5907\u6388\u6743\u5DF2\u8FC7\u671F\uFF0C\u8BF7\u91CD\u65B0\u767B\u5F55\u3002" });
  } catch (error) {
    if (signal?.aborted) {
      await service.cancelLogin().catch(() => void 0);
      throw abortReason(signal);
    }
    if (error instanceof GoofTokenAuthFailure) throw error;
    throw authFailureFromGoofTokenError(error);
  }
}
function createProviderAuthUi(ctx) {
  return {
    signal: ctx.signal,
    async showChallenge(challenge) {
      await ctx.prompter.note(
        [
          `\u6253\u5F00\u6388\u6743\u9875\uFF1A${challenge.authorizationUrl}`,
          `\u786E\u8BA4\u4EE3\u7801\uFF1A${challenge.userCode}`,
          "\u5728\u6D4F\u89C8\u5668\u4E2D\u786E\u8BA4\u540E\uFF0C\u672C\u6B21\u767B\u5F55\u4F1A\u81EA\u52A8\u5B8C\u6210\u3002"
        ].join("\n"),
        "GoofToken \u8BBE\u5907\u767B\u5F55"
      );
    },
    async openUrl(url) {
      if (typeof ctx.openUrl === "function") await ctx.openUrl(url);
      else if (ctx.prompter.openUrl) await ctx.prompter.openUrl(url);
    }
  };
}
async function performProviderAuth(service, ctx, config, deps = {}) {
  const ui = createProviderAuthUi(ctx);
  ui.now = deps.now;
  ui.sleep = deps.sleep;
  await runDeviceFlow(service, ui);
  let credentials;
  try {
    credentials = await service.ensureCredentials();
  } catch (error) {
    throw authFailureFromGoofTokenError(error);
  }
  let catalog;
  let selection;
  try {
    const snapshot = await service.setupSnapshot();
    catalog = snapshot.catalog;
    selection = snapshot.selection;
  } catch (error) {
    deps.logger?.warn(`GoofToken \u6A21\u578B\u76EE\u5F55\u5C1A\u672A\u5C31\u7EEA\uFF1A${error instanceof Error ? error.message : String(error)}`);
  }
  const connectionOnly = ctx.credentialOnly === true || ctx.credentialsOnly === true;
  const gatewayBaseUrl = normalizeGatewayBaseUrl(credentials.gatewayBaseUrl);
  const configPatch = buildConfigPatch({
    gatewayBaseUrl,
    catalog,
    selection,
    search: config.search,
    connectionOnly
  });
  const account = credentials.account;
  const notes = [];
  const accountLabel = account?.email || account?.name;
  if (accountLabel) notes.push(`\u5DF2\u767B\u5F55 GoofToken \u8D26\u53F7\uFF1A${accountLabel}${account?.tierName ? `\uFF08${account.tierName}\uFF09` : ""}\u3002`);
  if (!catalog) {
    notes.push("\u6A21\u578B\u76EE\u5F55\u6682\u4E0D\u53EF\u7528\uFF0C\u5DF2\u4FDD\u5B58\u51ED\u636E\uFF1B\u6062\u590D\u7F51\u7EDC\u540E\u8FD0\u884C `openclaw gooftoken setup` \u66F4\u65B0\u6A21\u578B\u914D\u7F6E\u3002");
  } else if (connectionOnly) {
    notes.push("\u5DF2\u4FDD\u5B58 GoofToken \u51ED\u636E\uFF1B\u53EF\u5728 OpenClaw \u6A21\u578B\u9009\u62E9\u5668\u4E2D\u9009\u62E9 gooftoken \u6A21\u578B\u3002");
  } else if (selection?.defaultModel) {
    notes.push(`\u9ED8\u8BA4\u6A21\u578B\uFF1A${openClawModelRef(selection.defaultModel)}\uFF1B\u53EF\u7528 openclaw models \u5207\u6362\u3002`);
  }
  return {
    profiles: [
      {
        profileId: "gooftoken:default",
        credential: { type: "api_key", provider: PROVIDER_ID, key: credentials.key },
        secretStorage: { kind: "store", namePrefix: API_KEY_ENV }
      }
    ],
    configPatch,
    ...selection?.defaultModel && !connectionOnly ? { defaultModel: openClawModelRef(selection.defaultModel) } : {},
    ...notes.length > 0 ? { notes } : {}
  };
}
function createDeviceAuthMethod(service, config, deps = {}) {
  return {
    id: "device",
    label: "GoofToken \u8D26\u53F7\uFF08\u8BBE\u5907\u7801\u767B\u5F55\uFF09",
    hint: "\u6D4F\u89C8\u5668\u786E\u8BA4\u8BBE\u5907\u7801\uFF0C\u81EA\u52A8\u7B7E\u53D1 AI API Key",
    kind: "device_code",
    async run(ctx) {
      return await performProviderAuth(service, ctx, config, deps);
    }
  };
}

// src/cli.ts
import { chmod as chmod2, mkdir as mkdir2, readFile as readFile2, rm as rm2, writeFile as writeFile2 } from "node:fs/promises";
import { dirname as dirname2, join } from "node:path";

// src/config-patch.ts
function isPlainObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function cloneValue(value) {
  if (Array.isArray(value)) return value.map((item) => cloneValue(item));
  if (isPlainObject(value)) {
    const out2 = {};
    for (const [key, nested] of Object.entries(value)) out2[key] = cloneValue(nested);
    return out2;
  }
  return value;
}
function mergeInto(target, patch) {
  for (const [key, value] of Object.entries(patch)) {
    if (value === void 0) continue;
    const existing = target[key];
    if (isPlainObject(existing) && isPlainObject(value)) {
      mergeInto(existing, value);
    } else {
      target[key] = cloneValue(value);
    }
  }
}
function applyConfigPatch(draft, patch) {
  mergeInto(draft, patch);
  return draft;
}

// src/cli.ts
function asRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value : void 0;
}
function backupPath(service) {
  return service.statePath ? join(dirname2(service.statePath), "openclaw-setup-backup.json") : void 0;
}
async function writeBackup(service, backup) {
  const path = backupPath(service);
  if (!path) return;
  const dir = dirname2(path);
  await mkdir2(dir, { recursive: true, mode: 448 });
  await writeFile2(path, `${JSON.stringify(backup, null, 2)}
`, { mode: 384 });
  await chmod2(path, 384).catch(() => void 0);
}
async function readBackup(service) {
  const path = backupPath(service);
  if (!path) return void 0;
  try {
    const parsed = JSON.parse(await readFile2(path, "utf8"));
    const record = asRecord(parsed);
    if (!record || record.version !== 1) return void 0;
    return record;
  } catch {
    return void 0;
  }
}
function readSetupState(draft) {
  const model = asRecord(asRecord(asRecord(draft.agents)?.defaults)?.model);
  const search = asRecord(asRecord(asRecord(draft.tools)?.web)?.search);
  return {
    primary: typeof model?.primary === "string" ? model.primary : null,
    searchProvider: typeof search?.provider === "string" ? search.provider : null
  };
}
function out(text2) {
  process.stdout.write(text2.endsWith("\n") ? text2 : `${text2}
`);
}
function errorText(error) {
  return error instanceof Error ? error.message : String(error);
}
function parseBoolean(value, fallback) {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    if (value === "true" || value === "1" || value === "yes") return true;
    if (value === "false" || value === "0" || value === "no") return false;
  }
  return fallback;
}
function parseIdList(value) {
  if (typeof value !== "string") return [];
  return value.split(",").map((item) => item.trim()).filter(Boolean);
}
function withGuard(handler) {
  return async (...args) => {
    try {
      await handler(...args);
    } catch (error) {
      process.stderr.write(`\u9519\u8BEF\uFF1A${errorText(error)}
`);
      process.exitCode = 1;
    }
  };
}
async function writeOpenClawSetup(api, service, config, options = {}) {
  const snapshot = await service.setupSnapshot(options.ids, options.defaultModel ?? "");
  const search = options.search ?? config.search;
  const patch = buildConfigPatch({
    gatewayBaseUrl: snapshot.credentials.gatewayBaseUrl,
    catalog: snapshot.catalog,
    selection: snapshot.selection,
    search
  });
  let previous;
  let providerExisted = false;
  await api.runtime.config.mutateConfigFile({
    afterWrite: { mode: "auto" },
    mutate(draft) {
      previous = readSetupState(draft);
      providerExisted = Boolean(asRecord(asRecord(draft.models)?.providers)?.gooftoken);
      applyConfigPatch(draft, patch);
    }
  });
  if (previous && !await readBackup(service)) {
    await writeBackup(service, {
      version: 1,
      ...previous,
      providerExisted,
      createdAt: Date.now()
    });
  }
  return { snapshot, search, patch };
}
function registerGoofTokenCli(ctx, deps) {
  const { config, service, api } = deps;
  const root = ctx.program.command("gooftoken").description("GoofToken account, quota, models, search and setup");
  root.command("status").description("Show GoofToken login, account and model selection status").option("--json", "Output JSON").action(withGuard(async (options) => {
    const status = await service.status();
    if (options.json) out(JSON.stringify(status, null, 2));
    else out(formatStatus(status).join("\n"));
  }));
  root.command("usage").description("Show GoofToken quota and balance").option("--json", "Output JSON").option("--force", "Bypass the short usage cache").action(withGuard(async (options) => {
    const usage = await service.usage({ force: options.force === true });
    if (options.json) out(JSON.stringify(usage, null, 2));
    else out(formatUsage(usage).join("\n"));
  }));
  root.command("models").description("List GoofToken models and selection").option("--json", "Output JSON").option("--force", "Bypass the short catalog cache").option("--selected-only", "Only show selected models").action(withGuard(async (options) => {
    const [catalog, state] = await Promise.all([
      service.models({ force: options.force === true }),
      service.getState()
    ]);
    const selection = state.selection;
    const filtered = options.selectedOnly && selection ? catalog.filter((model) => selection.ids.includes(model.id)) : catalog;
    if (options.json) out(JSON.stringify({ models: filtered, selection: selection ?? null }, null, 2));
    else out(formatModelCatalog(filtered, selection).join("\n"));
  }));
  root.command("search <query...>").description("Run a GoofToken gt-search web search").option("--limit <n>", "Number of results (1-20)", "5").option("--json", "Output JSON").action(withGuard(async (query, options) => {
    const text2 = query.join(" ").trim();
    if (!text2) throw new Error("\u7528\u6CD5\uFF1Aopenclaw gooftoken search <\u5173\u952E\u8BCD>");
    const limit = Number(options.limit ?? 5);
    const response = await service.search(text2, Number.isFinite(limit) ? limit : 5);
    if (options.json) out(JSON.stringify(response, null, 2));
    else out(formatSearchResults(response));
  }));
  root.command("teardown").description("Restore the primary model and search provider saved before OpenClaw setup").option("--json", "Output JSON").action(withGuard(async (options) => {
    const backup = await readBackup(service);
    if (!backup) {
      out("\u6CA1\u6709\u627E\u5230 OpenClaw setup \u5907\u4EFD\uFF1B\u672A\u4FEE\u6539\u914D\u7F6E\u3002");
      return;
    }
    const restored = { primary: false, search: false, provider: false };
    await api.runtime.config.mutateConfigFile({
      afterWrite: { mode: "auto" },
      mutate(draft) {
        const model = asRecord(asRecord(asRecord(draft.agents)?.defaults)?.model);
        if (model && (model.primary === void 0 || String(model.primary).startsWith("gooftoken/"))) {
          if (backup.primary === null) delete model.primary;
          else model.primary = backup.primary;
          restored.primary = true;
        }
        const search = asRecord(asRecord(asRecord(draft.tools)?.web)?.search);
        if (search && (search.provider === void 0 || search.provider === "gooftoken")) {
          if (backup.searchProvider === null) delete search.provider;
          else search.provider = backup.searchProvider;
          restored.search = true;
        }
        const providers = asRecord(asRecord(draft.models)?.providers);
        if (!backup.providerExisted && providers) {
          delete providers.gooftoken;
          restored.provider = true;
        }
      }
    });
    const path = backupPath(service);
    if (path) await rm2(path, { force: true });
    if (options.json) out(JSON.stringify(restored, null, 2));
    else out("\u5DF2\u6062\u590D OpenClaw \u7684 primary model\u3001\u641C\u7D22 provider \u4E0E GoofToken provider \u914D\u7F6E\uFF08\u4EC5\u6062\u590D\u4ECD\u7531\u672C\u63D2\u4EF6\u8BBE\u7F6E\u7684\u503C\uFF09\u3002");
  }));
  root.command("setup").description("Write GoofToken model provider, default model and web search settings to OpenClaw config").option("--models <ids>", "Comma-separated model ids to enable").option("--default <id>", "Default model id").option("--search <boolean>", "Select GoofToken for tools.web.search.provider", String(config.search)).option("--json", "Output JSON").action(withGuard(async (options) => {
    const ids = parseIdList(options.models);
    const search = parseBoolean(options.search, config.search);
    const { snapshot, search: appliedSearch } = await writeOpenClawSetup(api, service, config, {
      ids,
      defaultModel: options.default,
      search
    });
    const defaultModel = snapshot.selection.defaultModel;
    if (options.json) {
      out(JSON.stringify({
        provider: "gooftoken",
        models: snapshot.selection.ids,
        defaultModel,
        defaultModelRef: defaultModel ? openClawModelRef(defaultModel) : null,
        search: appliedSearch,
        gatewayBaseUrl: snapshot.credentials.gatewayBaseUrl
      }, null, 2));
      return;
    }
    out(`\u5DF2\u66F4\u65B0 OpenClaw \u914D\u7F6E\uFF1A${snapshot.selection.ids.length} \u4E2A\u6A21\u578B\uFF0C\u9ED8\u8BA4 ${defaultModel ? openClawModelRef(defaultModel) : "\u672A\u8BBE\u7F6E"}\u3002`);
    out(appliedSearch ? "\u7F51\u9875\u641C\u7D22\uFF1AGoofToken\uFF08gooftoken\uFF09\u3002" : "\u7F51\u9875\u641C\u7D22\uFF1A\u672A\u9009\u62E9 GoofToken\uFF08\u4FDD\u7559\u73B0\u6709 provider\uFF09\u3002");
    out("API Key \u4FDD\u5B58\u5728 OpenClaw auth profile \u4E2D\uFF0C\u672A\u5199\u5165 openclaw.json\u3002");
  }));
}
function createCliRegistrar(deps) {
  return (ctx) => {
    registerGoofTokenCli(ctx, deps);
  };
}

// src/service.ts
function formatArgs(args) {
  return args.map((arg) => typeof arg === "string" ? arg : String(arg)).join(" ");
}
function toCoreLogger(logger) {
  if (!logger) return silentLogger;
  return {
    debug: logger.debug ? (...args) => logger.debug(formatArgs(args)) : () => void 0,
    info: (...args) => logger.info(formatArgs(args)),
    warn: (...args) => logger.warn(formatArgs(args)),
    error: (...args) => logger.error(formatArgs(args))
  };
}
function createGoofTokenService(config, deps = {}) {
  if (deps.service) return deps.service;
  return new GoofTokenService({
    harness: HARNESS_ID,
    statePath: config.statePath,
    config: { ...coreConfigOverrides(config), ...deps.configOverrides },
    logger: deps.coreLogger ?? toCoreLogger(deps.logger),
    fetch: deps.fetch,
    now: deps.now,
    sleep: deps.sleep
  });
}

// src/usage.ts
function resetAt(value) {
  if (!value) return void 0;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : void 0;
}
function mapUsageSnapshot(usage, meta = {}) {
  const tier = usage.tier;
  const windows = [];
  if (tier?.weeklyEnabled) {
    windows.push({
      label: "\u6BCF\u5468\u989D\u5EA6",
      usedPercent: usedPercent(tier.weeklyUsedCny, tier.quotaWeeklyCny),
      ...resetAt(tier.weeklyWindowEnd) ? { resetAt: resetAt(tier.weeklyWindowEnd) } : {}
    });
  }
  if (tier?.monthlyEnabled) {
    windows.push({
      label: "\u6BCF\u6708\u989D\u5EA6",
      usedPercent: usedPercent(tier.monthlyUsedCny, tier.quotaMonthlyCny),
      ...resetAt(tier.quotaWindowEnd) ? { resetAt: resetAt(tier.quotaWindowEnd) } : {}
    });
  }
  const billing = [];
  if (usage.availableBalance !== void 0) {
    billing.push({ type: "balance", label: "\u53EF\u7528\u4F59\u989D", amount: usage.availableBalance, unit: "CNY" });
  } else {
    if (usage.balance !== void 0) {
      billing.push({ type: "balance", label: "\u94B1\u5305\u4F59\u989D", amount: usage.balance, unit: "CNY" });
    }
    if (usage.rewardBalance !== void 0) {
      billing.push({ type: "balance", label: "\u8FD4\u5229\u4F59\u989D", amount: usage.rewardBalance, unit: "CNY" });
    }
  }
  if (usage.keyQuota && usage.keyQuota.limit > 0) {
    billing.push({
      type: "budget",
      label: "Key \u989D\u5EA6",
      used: usage.keyQuota.used,
      limit: usage.keyQuota.limit,
      unit: usage.keyQuota.unit || "CNY"
    });
  }
  if (usage.todayCostCny !== void 0) {
    billing.push({ type: "spend", label: "\u4ECA\u65E5\u6D88\u8D39", amount: usage.todayCostCny, unit: "CNY", period: "day" });
  }
  if (usage.totalCostCny !== void 0) {
    billing.push({ type: "spend", label: "\u7D2F\u8BA1\u6D88\u8D39", amount: usage.totalCostCny, unit: "CNY" });
  }
  const plan = tier?.tierName || tier?.tierCode || usage.planName || (usage.mode && usage.mode !== "unknown" ? usage.mode : "");
  const summary = compactStatusLine(usage);
  return {
    provider: PROVIDER_ID,
    displayName: DISPLAY_NAME,
    windows,
    ...billing.length > 0 ? { billing } : {},
    ...plan ? { plan } : {},
    ...summary ? { summary } : {},
    ...meta.accountEmail ? { accountEmail: meta.accountEmail } : {},
    ...meta.authProfileId ? { authProfileId: meta.authProfileId } : {},
    ...usage.valid ? {} : { error: "GoofToken API Key \u5F53\u524D\u4E0D\u53EF\u7528\u3002" }
  };
}
async function resolveUsageAuth(config, service, ctx) {
  void config;
  if (ctx.requiredAuthProfileId) return null;
  const env = ctx.env ?? process.env;
  const params = { providerIds: [PROVIDER_ID], envDirect: [env[API_KEY_ENV]] };
  let token;
  if (typeof ctx.resolveApiKeyCandidatesFromConfigAndStore === "function") {
    const candidates = await ctx.resolveApiKeyCandidatesFromConfigAndStore(params);
    token = candidates?.find((value) => typeof value === "string" && value.trim())?.trim();
  }
  if (!token && typeof ctx.resolveApiKeyFromConfigAndStore === "function") {
    token = ctx.resolveApiKeyFromConfigAndStore(params)?.trim();
  }
  if (token) return { token };
  const state = await service.getState().catch(() => void 0);
  const stored = state?.credential?.value?.trim();
  if (stored) return { token: stored, ...state?.account?.email ? { email: state.account.email } : {} };
  return null;
}
async function fetchGoofTokenUsageSnapshot(config, service, ctx) {
  const env = ctx.env ?? process.env;
  const needsState = !config.gatewayUrl && !env.GOOFTOKEN_GATEWAY;
  const state = needsState ? await service.getState().catch(() => void 0) : void 0;
  const gatewayBaseUrl = resolveGatewayUrl(config, env, state?.credential?.gatewayBaseUrl);
  const accountEmail = ctx.email ?? state?.account?.email;
  const authProfileId = ctx.authProfileId ?? ctx.requiredAuthProfileId;
  if (ctx.signal?.aborted) {
    return {
      provider: PROVIDER_ID,
      displayName: DISPLAY_NAME,
      windows: [],
      error: "GoofToken \u989D\u5EA6\u8BF7\u6C42\u5DF2\u53D6\u6D88\u3002",
      ...accountEmail ? { accountEmail } : {}
    };
  }
  try {
    const usage = await fetchGatewayUsage(gatewayBaseUrl, ctx.token, {
      fetch: ctx.fetchFn,
      timeoutMs: Number.isFinite(ctx.timeoutMs) && ctx.timeoutMs > 0 ? ctx.timeoutMs : 1e4
    });
    return mapUsageSnapshot(usage, { accountEmail, authProfileId });
  } catch (error) {
    return {
      provider: PROVIDER_ID,
      displayName: DISPLAY_NAME,
      windows: [],
      error: error instanceof Error ? error.message : "GoofToken \u989D\u5EA6\u8BFB\u53D6\u5931\u8D25\u3002",
      ...accountEmail ? { accountEmail } : {},
      ...authProfileId ? { authProfileId } : {}
    };
  }
}

// src/search.ts
var SEARCH_TOOL_DESCRIPTION = "Search the web through GoofToken (gt-search). Returns titles, URLs and snippets.";
var SEARCH_TOOL_PARAMETERS = {
  type: "object",
  properties: {
    query: { type: "string", description: "Search query string." },
    count: { type: "integer", minimum: 1, maximum: 10, description: "Number of results to return (1-10)." }
  },
  required: ["query"],
  additionalProperties: false
};
function siteNameOf(url) {
  try {
    const host = new URL(url).hostname.replace(/^www\./i, "");
    return host || void 0;
  } catch {
    return void 0;
  }
}
function mapSearchResponse(response, tookMs) {
  const results = response.results.map((result) => {
    const siteName = siteNameOf(result.url);
    return {
      title: result.title,
      url: result.url,
      snippet: result.snippet,
      ...result.pageAge ? { pageAge: result.pageAge } : {},
      ...siteName ? { siteName } : {}
    };
  });
  return {
    query: response.query,
    provider: WEB_SEARCH_PROVIDER_ID,
    count: results.length,
    tookMs,
    results,
    externalContent: { untrusted: true, source: "web_search", wrapped: true, provider: WEB_SEARCH_PROVIDER_ID }
  };
}
function envSecret(value, env) {
  if (typeof value !== "string") return void 0;
  const trimmed = value.trim();
  if (!trimmed) return void 0;
  const marker = /^\$\{([A-Za-z_][A-Za-z0-9_]*)\}$/.exec(trimmed);
  if (marker) return env[marker[1]]?.trim() || void 0;
  return trimmed;
}
function numberOption(value, min, max) {
  if (typeof value !== "number" || !Number.isFinite(value)) return void 0;
  return Math.min(max, Math.max(min, Math.trunc(value)));
}
function readSearchArgs(args, options) {
  const query = typeof args.query === "string" ? args.query.trim() : "";
  if (!query) throw new Error("query is required.");
  let count = options.maxResults;
  if (args.count !== void 0) {
    if (typeof args.count !== "number" || !Number.isInteger(args.count) || args.count < 1 || args.count > 10) {
      throw new Error("count must be an integer from 1 to 10.");
    }
    count = args.count;
  } else {
    count = numberOption(options.searchConfig?.maxResults, 1, 10) ?? count;
  }
  const timeoutSeconds = numberOption(options.searchConfig?.timeoutSeconds, 1, 120) ?? options.timeoutSeconds;
  return { query, count, timeoutMs: timeoutSeconds * 1e3 };
}
async function runGoofTokenSearch(options) {
  const env = options.env ?? process.env;
  const signal = options.signal;
  signal?.throwIfAborted();
  options.assertCurrent?.();
  const state = await options.service.getState().catch(() => void 0);
  const key = envSecret(options.config.webSearch.apiKey, env) ?? env[API_KEY_ENV]?.trim() ?? state?.credential?.value;
  if (!key) {
    throw new Error("GoofToken is not signed in. Run `openclaw models auth login --provider gooftoken --method device`.");
  }
  const gatewayBaseUrl = resolveGatewayUrl(options.config, env, state?.credential?.gatewayBaseUrl);
  const startedAt = (options.now ?? Date.now)();
  try {
    const response = await searchWeb(gatewayBaseUrl, key, options.query, {
      limit: options.count,
      fetch: fetchWithSignal(signal, options.fetch),
      timeoutMs: options.timeoutMs
    });
    signal?.throwIfAborted();
    options.assertCurrent?.();
    return mapSearchResponse(response, (options.now ?? Date.now)() - startedAt);
  } catch (error) {
    if (signal?.aborted) throw signal.reason instanceof Error ? signal.reason : error;
    throw error;
  }
}
function createGoofTokenSearchTool(config, service, deps = {}) {
  return {
    description: SEARCH_TOOL_DESCRIPTION,
    parameters: SEARCH_TOOL_PARAMETERS,
    async execute(args, context) {
      const parsed = readSearchArgs(args, {
        maxResults: config.webSearch.maxResults,
        timeoutSeconds: config.webSearch.timeoutSeconds,
        searchConfig: deps.searchConfig
      });
      return await runGoofTokenSearch({
        ...parsed,
        config,
        service,
        fetch: deps.fetch,
        env: deps.env,
        now: deps.now,
        signal: context?.signal,
        assertCurrent: context?.assertCurrent
      });
    }
  };
}

// src/web-search-provider.ts
function asRecord2(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value : void 0;
}
function createGoofTokenWebSearchProvider(config, service, deps = {}) {
  return {
    id: WEB_SEARCH_PROVIDER_ID,
    label: "GoofToken",
    hint: "GoofToken gt-search \xB7 uses your GoofToken account or GOOFTOKEN_API_KEY",
    requiresCredential: true,
    credentialLabel: "GoofToken API Key",
    envVars: [API_KEY_ENV],
    placeholder: "sk-...",
    signupUrl: "https://www.gooftoken.cloud",
    docsUrl: "https://www.gooftoken.cloud",
    autoDetectOrder: 60,
    authProviderId: PROVIDER_ID,
    credentialPath: "plugins.entries.gooftoken.config.webSearch.apiKey",
    configPath: ["webSearch"],
    onboardingScopes: ["text-inference"],
    getCredentialValue: (searchConfig) => {
      const record = asRecord2(searchConfig);
      if (!record) return void 0;
      if (record.apiKey !== void 0) return record.apiKey;
      return asRecord2(record[PROVIDER_ID])?.apiKey;
    },
    setCredentialValue: (target, value) => {
      target.apiKey = value;
    },
    getConfiguredCredentialValue: (openClawConfig) => {
      const entry = asRecord2(openClawConfig?.plugins);
      const entries = asRecord2(entry?.entries);
      const plugin = asRecord2(entries?.[PROVIDER_ID]);
      const pluginConfig = asRecord2(plugin?.config);
      const webSearch = asRecord2(pluginConfig?.webSearch);
      return webSearch?.apiKey;
    },
    setConfiguredCredentialValue: (configTarget, value) => {
      const plugins = asRecord2(configTarget.plugins) ?? (configTarget.plugins = {});
      const entries = asRecord2(plugins.entries) ?? (plugins.entries = {});
      const plugin = asRecord2(entries[PROVIDER_ID]) ?? (entries[PROVIDER_ID] = {});
      const pluginConfig = asRecord2(plugin.config) ?? (plugin.config = {});
      const webSearch = asRecord2(pluginConfig.webSearch) ?? (pluginConfig.webSearch = {});
      webSearch.apiKey = value;
    },
    createTool: (ctx) => createGoofTokenSearchTool(config, service, {
      ...deps,
      searchConfig: ctx.searchConfig
    })
  };
}

// src/plugin.ts
var PLUGIN_DESCRIPTION = "GoofToken account device login, API key provisioning, quota, live model catalog and gt-search web search.";
function registerGoofTokenPlugin(api, deps = {}) {
  const config = pluginConfigFromApi(api);
  const service = createGoofTokenService(config, deps);
  const logger = deps.logger ?? api.logger;
  api.registerProvider({
    id: PROVIDER_ID,
    label: DISPLAY_NAME,
    envVars: [API_KEY_ENV],
    auth: [
      createDeviceAuthMethod(service, config, {
        logger,
        now: deps.now,
        sleep: deps.sleep
      })
    ],
    catalog: {
      order: "simple",
      liveModelDiscovery: true,
      run: (ctx) => loadProviderCatalog(ctx, config, service, { fetch: deps.fetch, logger })
    },
    resolveUsageAuth: (ctx) => resolveUsageAuth(config, service, ctx),
    fetchUsageSnapshot: (ctx) => fetchGoofTokenUsageSnapshot(config, service, ctx)
  });
  api.registerModelCatalogProvider({
    provider: PROVIDER_ID,
    kinds: ["text"],
    liveCatalog: (ctx) => loadUnifiedCatalog(ctx, config, service, { fetch: deps.fetch, logger })
  });
  api.registerWebSearchProvider(
    createGoofTokenWebSearchProvider(config, service, { fetch: deps.fetch })
  );
  api.registerCli(createCliRegistrar({ config, service, api }), {
    commands: ["gooftoken"],
    descriptors: [
      {
        name: "gooftoken",
        description: "GoofToken account, quota, models, search and setup",
        hasSubcommands: true
      }
    ]
  });
}
function createPluginDefinition(deps = {}) {
  return {
    id: PLUGIN_ID,
    name: DISPLAY_NAME,
    description: PLUGIN_DESCRIPTION,
    version: PLUGIN_VERSION,
    register(api) {
      registerGoofTokenPlugin(api, deps);
    }
  };
}

// src/index.ts
var index_default = definePluginEntry(createPluginDefinition());
export {
  index_default as default
};
