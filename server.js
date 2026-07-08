const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const root = __dirname;
const isProduction = process.env.NODE_ENV === "production";
const port = Number(process.env.PORT || 4326);
const host = process.env.HOST || "127.0.0.1";
const modelRequestTimeoutMs = Number(process.env.MODEL_REQUEST_TIMEOUT_MS || 120000);
const requestTimeoutMs = Number(process.env.HTTP_REQUEST_TIMEOUT_MS || 180000);
const headersTimeoutMs = Number(process.env.HTTP_HEADERS_TIMEOUT_MS || 65000);
const keepAliveTimeoutMs = Number(process.env.HTTP_KEEP_ALIVE_TIMEOUT_MS || 5000);
const uploadDir = path.join(root, "uploads");
const caseUploadDir = path.join(uploadDir, "cases");
const localEnvPath = path.join(root, ".env.local");
const allowedSecretEnvNames = new Set(["BIGMODEL_API_KEY", "OPENAI_API_KEY", "DEEPSEEK_API_KEY", "DASHSCOPE_API_KEY", "ARK_API_KEY", "MOONSHOT_API_KEY"]);
const sessionCookieName = "lez_session";
const sessionSeconds = 7 * 24 * 60 * 60;

loadEnv(localEnvPath);

const adminUsername = process.env.ADMIN_USERNAME || "";
const adminPasswordHash = process.env.ADMIN_PASSWORD_HASH || "";
const authEnabled = Boolean(adminUsername && adminPasswordHash);
const publicOrigins = new Set(
  [process.env.PUBLIC_ORIGIN, `http://127.0.0.1:${port}`, `http://localhost:${port}`]
    .filter(Boolean)
    .map((origin) => origin.replace(/\/+$/, ""))
);
const localTestOrigin = String(process.env.PUBLIC_ORIGIN || "").replace(/\/+$/, "");
const localTestLoginEnabled = process.env.ENABLE_LOCAL_TEST_LOGIN === "true" && /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(localTestOrigin);
let pgPool = null;
let redisClient = null;
const memorySessions = new Map();

fs.mkdirSync(uploadDir, { recursive: true });
fs.mkdirSync(caseUploadDir, { recursive: true });

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml; charset=utf-8",
  ".gif": "image/gif",
  ".mp4": "video/mp4",
  ".mov": "video/quicktime",
};

const allowedUploadTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "video/mp4",
  "video/quicktime",
]);
const maxUploadBytes = 20 * 1024 * 1024;
const maxCasePhotoBytes = Math.round(1.2 * 1024 * 1024);
const maxCaseUploadBytes = 14 * 1024 * 1024;

const systemPrompt = `你是乐宅.Life的新媒体内容策划助手。
品牌定位：惠州本地设计型门窗服务商，真实、克制、有现场判断，不走低价促销。
必须遵守：
1. 不编造现场事实；不确定的信息写入“需确认项”。
2. 不使用“全网最低、厂家底价、闭眼入、绝对不会出问题、最后一天”等夸张促销话术。
3. 每条内容要有真实证据、专业判断、平台适配和低压力咨询入口。
4. 复刻优质内容时只学习结构，不复制原文、图片和品牌表达。
5. 输出必须是严格 JSON，不要 Markdown，不要代码块。`;

const server = http.createServer(async (req, res) => {
  const startedAt = Date.now();
  let requestUrl;
  res.on("finish", () => {
    logInfo("request", {
      method: req.method,
      path: requestUrl?.pathname || req.url,
      status: res.statusCode,
      durationMs: Date.now() - startedAt,
    });
  });
  try {
    requestUrl = new URL(req.url, `http://${req.headers.host || `127.0.0.1:${port}`}`);
    if (!isSafeLocalRequest(req)) {
      sendJson(res, 403, {
        error: "FORBIDDEN_ORIGIN",
        message: "请求来源不允许",
      });
      return;
    }

    if (req.method === "GET" && req.url === "/api/health") {
      const health = await getHealthStatus();
      sendJson(res, health.ok ? 200 : 503, health);
      return;
    }

    if (req.method === "POST" && req.url === "/api/login") {
      const payload = await readJson(req, 32 * 1024);
      const result = await handleLogin(payload, res);
      sendJson(res, 200, result);
      return;
    }

    if (req.method === "GET" && req.url === "/api/local-test-login") {
      sendJson(res, 200, { enabled: localTestLoginEnabled });
      return;
    }

    if (req.method === "POST" && req.url === "/api/local-test-login") {
      const result = await handleLocalTestLogin(res);
      sendJson(res, 200, result);
      return;
    }

    if (req.method === "POST" && req.url === "/api/logout") {
      await handleLogout(req, res);
      sendJson(res, 200, { ok: true });
      return;
    }

    if (req.method === "GET" && req.url === "/api/me") {
      const session = await getSession(req);
      sendJson(res, 200, { authenticated: !authEnabled || Boolean(session), username: session?.username || "" });
      return;
    }

    const session = await getSession(req);
    if (authEnabled && !session) {
      if (requestUrl.pathname.startsWith("/api/")) {
        sendJson(res, 401, { error: "UNAUTHORIZED", message: "请先登录" });
      } else if (["/login", "/login.html", "/styles.css"].includes(requestUrl.pathname)) {
        serveStatic(req, res);
      } else {
        res.writeHead(302, { Location: "/login" });
        res.end();
      }
      return;
    }

    if (authEnabled && session && ["/login", "/login.html"].includes(requestUrl.pathname)) {
      res.writeHead(302, { Location: "/" });
      res.end();
      return;
    }

    if (req.method === "GET" && req.url === "/api/state") {
      const state = await getPersistedState();
      sendJson(res, 200, { enabled: Boolean(pgPool), state });
      return;
    }

    if (req.method === "PUT" && req.url === "/api/state") {
      const payload = await readJson(req, 8 * 1024 * 1024);
      await savePersistedState(payload.state);
      sendJson(res, 200, { ok: true });
      return;
    }

    if (req.method === "POST" && req.url === "/api/generate") {
      const payload = await readJson(req);
      const result = await generateWithBigModel(payload);
      sendJson(res, 200, result);
      return;
    }

    if (req.method === "POST" && req.url === "/api/test-model") {
      const payload = await readJson(req);
      const result = await testModel(payload.settings || {});
      sendJson(res, 200, result);
      return;
    }

    if (req.method === "POST" && req.url === "/api/save-api-key") {
      const payload = await readJson(req, 32 * 1024);
      const result = saveApiKey(payload);
      sendJson(res, 200, result);
      return;
    }

    if (req.method === "POST" && req.url === "/api/upload") {
      const result = await handleUpload(req);
      sendJson(res, 200, result);
      return;
    }

    if (req.method === "POST" && req.url.startsWith("/api/upload-case-photos")) {
      const result = await handleCasePhotoUpload(req, requestUrl.searchParams.get("caseId"));
      sendJson(res, 200, result);
      return;
    }

    if (req.method === "POST" && req.url === "/api/analyze-image") {
      const payload = await readJson(req);
      const result = await analyzeImageWithBigModel(payload);
      sendJson(res, 200, result);
      return;
    }

    if (req.method === "POST" && req.url === "/api/analyze-case-photos") {
      const payload = await readJson(req);
      const result = await analyzeCasePhotosWithBigModel(payload);
      sendJson(res, 200, result);
      return;
    }

    if (req.method === "POST" && req.url === "/api/beautify-case-photos") {
      const payload = await readJson(req);
      const result = await beautifyCasePhotosWithBigModel(payload);
      sendJson(res, 200, result);
      return;
    }

    if (req.method === "POST" && req.url === "/api/generate-cover-layout") {
      const payload = await readJson(req);
      const result = await beautifyCasePhotosWithBigModel(payload);
      sendJson(res, 200, result);
      return;
    }

    if (req.method === "POST" && (req.url === "/api/compose-cover-image" || req.url === "/api/generate-beautified-photo")) {
      const payload = await readJson(req, 2 * 1024 * 1024);
      const result = await composeCoverImage(payload);
      sendJson(res, 200, result);
      return;
    }

    if (req.method === "POST" && req.url === "/api/collect-template") {
      const payload = await readJson(req);
      const result = await collectTemplateWithBigModel(payload);
      sendJson(res, 200, result);
      return;
    }

    if (req.method === "POST" && req.url === "/api/recognize-publish-link") {
      const payload = await readJson(req);
      const result = await recognizePublishLink(payload);
      sendJson(res, 200, result);
      return;
    }

    if (req.method === "POST" && req.url === "/api/clear-demo-data") {
      clearUploadFiles();
      sendJson(res, 200, { ok: true });
      return;
    }

    if (req.method === "POST" && req.url === "/api/delete-case-photo") {
      const payload = await readJson(req);
      deleteCasePhotoFiles(payload);
      sendJson(res, 200, { ok: true });
      return;
    }

    if (req.method === "DELETE" && req.url.startsWith("/api/uploads/")) {
      const filename = decodeURIComponent(req.url.replace("/api/uploads/", ""));
      deleteUploadFile(filename);
      sendJson(res, 200, { ok: true });
      return;
    }

    if (req.method === "DELETE" && req.url.startsWith("/api/case-photos/")) {
      const caseId = decodeURIComponent(req.url.replace("/api/case-photos/", ""));
      deleteCasePhotoDir(caseId);
      sendJson(res, 200, { ok: true });
      return;
    }

    serveStatic(req, res);
  } catch (error) {
    logError("request_error", {
      method: req.method,
      path: requestUrl?.pathname || req.url,
      status: error.statusCode || 500,
      code: error.code || "MODEL_PROXY_ERROR",
      message: error.message,
      stack: error.stack,
    });
    sendJson(res, error.statusCode || 500, {
      error: error.code || "MODEL_PROXY_ERROR",
      message: error.message || "模型代理调用失败",
    });
  }
});

server.requestTimeout = requestTimeoutMs;
server.headersTimeout = headersTimeoutMs;
server.keepAliveTimeout = keepAliveTimeoutMs;

initProductionServices()
  .then(() => {
    server.listen(port, host, () => {
      logInfo("server_started", { host, port });
    });
  })
  .catch((error) => {
    logError("startup_failed", { message: error.message, stack: error.stack });
    process.exit(1);
  });

process.on("uncaughtException", (error) => {
  logError("uncaught_exception", { message: error.message, stack: error.stack });
  shutdown(1);
});

process.on("unhandledRejection", (reason) => {
  const error = reason instanceof Error ? reason : new Error(String(reason));
  logError("unhandled_rejection", { message: error.message, stack: error.stack });
  shutdown(1);
});

process.on("SIGTERM", () => shutdown(0));
process.on("SIGINT", () => shutdown(0));

let shuttingDown = false;
async function shutdown(exitCode) {
  if (shuttingDown) return;
  shuttingDown = true;
  logInfo("shutdown_started", { exitCode });
  try {
    await new Promise((resolve) => server.close(resolve));
    if (pgPool) await pgPool.end();
    if (redisClient) await redisClient.quit();
  } catch (error) {
    logError("shutdown_error", { message: error.message, stack: error.stack });
    exitCode = exitCode || 1;
  } finally {
    process.exit(exitCode);
  }
}

function loadEnv(filePath) {
  if (!fs.existsSync(filePath)) return;
  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const index = trimmed.indexOf("=");
    if (index < 1) continue;
    const key = trimmed.slice(0, index).trim();
    const value = trimmed.slice(index + 1).trim();
    if (!process.env[key]) process.env[key] = value;
  }
}

function saveApiKey(payload) {
  if (isProduction) throw new Error("Production API keys must be configured with environment variables");
  const secretEnv = String(payload.secretEnv || "").trim();
  const apiKey = String(payload.apiKey || "").trim();
  if (!allowedSecretEnvNames.has(secretEnv)) throw new Error("密钥环境变量不在允许列表内");
  if (!apiKey || apiKey.length < 8) throw new Error("API Key 格式过短，请检查后再保存");
  if (/[\r\n]/.test(apiKey)) throw new Error("API Key 不能包含换行符");
  const existing = fs.existsSync(localEnvPath) ? fs.readFileSync(localEnvPath, "utf8").split(/\r?\n/) : [];
  let updated = false;
  const lines = existing.map((line) => {
    const index = line.indexOf("=");
    const key = index > 0 ? line.slice(0, index).trim() : "";
    if (key === secretEnv) {
      updated = true;
      return `${secretEnv}=${apiKey}`;
    }
    return line;
  });
  if (!updated) lines.push(`${secretEnv}=${apiKey}`);
  fs.writeFileSync(localEnvPath, lines.filter((line, index) => line || index < lines.length - 1).join("\n") + "\n", "utf8");
  process.env[secretEnv] = apiKey;
  return { ok: true, secretEnv };
}

function getApiKey(settings = {}) {
  const secretEnv = String(settings.secretEnv || "BIGMODEL_API_KEY").trim();
  if (!allowedSecretEnvNames.has(secretEnv)) throw new Error("当前密钥环境变量不在允许列表内");
  const apiKey = process.env[secretEnv];
  if (!apiKey) throw new Error(`缺少 ${secretEnv}，请在模型设置中填写 API Key`);
  return { apiKey, secretEnv };
}

async function getHealthStatus() {
  const checks = {
    app: "ok",
    db: pgPool ? "ok" : "disabled",
    redis: redisClient ? "ok" : "disabled",
  };
  try {
    if (pgPool) await pgPool.query("select 1");
  } catch (error) {
    checks.db = "error";
    logWarn("health_db_error", { message: error.message });
  }
  try {
    if (redisClient) await redisClient.ping();
  } catch (error) {
    checks.redis = "error";
    logWarn("health_redis_error", { message: error.message });
  }
  return {
    ok: checks.app === "ok" && checks.db !== "error" && checks.redis !== "error",
    service: "lezhai-content-factory",
    time: new Date().toISOString(),
    checks,
  };
}

async function fetchWithTimeout(url, options = {}, timeoutMs = modelRequestTimeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (error) {
    if (error.name === "AbortError") {
      const timeoutError = new Error(`Upstream request timed out after ${timeoutMs}ms`);
      timeoutError.statusCode = 504;
      timeoutError.code = "UPSTREAM_TIMEOUT";
      throw timeoutError;
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

function logInfo(event, fields = {}) {
  writeLog("info", event, fields);
}

function logWarn(event, fields = {}) {
  writeLog("warn", event, fields);
}

function logError(event, fields = {}) {
  writeLog("error", event, fields);
}

function writeLog(level, event, fields = {}) {
  const entry = {
    time: new Date().toISOString(),
    level,
    event,
    ...redactLogFields(fields),
  };
  const line = JSON.stringify(entry);
  if (level === "error") console.error(line);
  else console.log(line);
}

function redactLogFields(value) {
  if (typeof value === "string") return safeErrorText(value);
  if (Array.isArray(value)) return value.map(redactLogFields);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, redactLogFields(item)]));
}

async function initProductionServices() {
  if (isProduction) {
    if (!process.env.DATABASE_URL) throw new Error("Missing DATABASE_URL in production");
    if (!authEnabled) throw new Error("Missing ADMIN_USERNAME or ADMIN_PASSWORD_HASH in production");
    if (!process.env.REDIS_URL) throw new Error("Missing REDIS_URL in production");
  }
  if (process.env.DATABASE_URL) await initDatabase();
  if (process.env.REDIS_URL) await initRedis();
}

async function initDatabase() {
  const { Pool } = require("pg");
  pgPool = new Pool({ connectionString: process.env.DATABASE_URL });
  await pgPool.query(`
    create table if not exists app_state (
      id text primary key,
      data jsonb not null,
      updated_at timestamptz not null default now()
    )
  `);
}

async function initRedis() {
  const { createClient } = require("redis");
  redisClient = createClient({ url: process.env.REDIS_URL });
  redisClient.on("error", (error) => {
    console.error("Redis error:", error.message);
  });
  await redisClient.connect();
}

async function getPersistedState() {
  if (!pgPool) return null;
  const result = await pgPool.query("select data from app_state where id = $1", ["main"]);
  return result.rows[0]?.data || null;
}

async function savePersistedState(state) {
  if (!pgPool) throw new Error("DATABASE_URL is not configured");
  if (!state || typeof state !== "object" || Array.isArray(state)) throw new Error("State must be an object");
  await pgPool.query(
    `
      insert into app_state (id, data, updated_at)
      values ($1, $2, now())
      on conflict (id)
      do update set data = excluded.data, updated_at = now()
    `,
    ["main", state]
  );
}

async function handleLogin(payload, res) {
  if (!authEnabled) return { ok: true, username: "" };
  const username = String(payload.username || "").trim();
  const password = String(payload.password || "");
  if (username !== adminUsername || !verifyPassword(password, adminPasswordHash)) {
    const error = new Error("账号或密码不正确");
    error.statusCode = 401;
    error.code = "UNAUTHORIZED";
    throw error;
  }
  return createSession(username, res);
}

async function handleLocalTestLogin(res) {
  if (!localTestLoginEnabled) {
    const error = new Error("Local test login is disabled");
    error.statusCode = 403;
    error.code = "FORBIDDEN";
    throw error;
  }
  return createSession(adminUsername || "local-test", res);
}

async function createSession(username, res) {
  const id = crypto.randomBytes(32).toString("hex");
  const session = JSON.stringify({ username, createdAt: new Date().toISOString() });
  if (redisClient) {
    await redisClient.set(sessionKey(id), session, { EX: sessionSeconds });
  } else {
    memorySessions.set(id, { username, expiresAt: Date.now() + sessionSeconds * 1000 });
  }
  res.setHeader("Set-Cookie", makeSessionCookie(id));
  return { ok: true, username };
}

async function handleLogout(req, res) {
  const id = readCookie(req, sessionCookieName);
  if (id) {
    if (redisClient) await redisClient.del(sessionKey(id));
    else memorySessions.delete(id);
  }
  res.setHeader("Set-Cookie", `${sessionCookieName}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${isProduction ? "; Secure" : ""}`);
}

async function getSession(req) {
  if (!authEnabled) return { username: "" };
  const id = readCookie(req, sessionCookieName);
  if (!id) return null;
  if (redisClient) {
    const raw = await redisClient.get(sessionKey(id));
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }
  const session = memorySessions.get(id);
  if (!session || session.expiresAt < Date.now()) {
    memorySessions.delete(id);
    return null;
  }
  return { username: session.username };
}

function sessionKey(id) {
  return `session:${id}`;
}

function makeSessionCookie(id) {
  return `${sessionCookieName}=${id}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${sessionSeconds}${isProduction ? "; Secure" : ""}`;
}

function readCookie(req, name) {
  const header = req.headers.cookie || "";
  for (const item of header.split(";")) {
    const index = item.indexOf("=");
    if (index < 0) continue;
    const key = item.slice(0, index).trim();
    if (key === name) return decodeURIComponent(item.slice(index + 1).trim());
  }
  return "";
}

function verifyPassword(password, hash) {
  const parts = String(hash || "").split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2") return false;
  const iterations = Number(parts[1]);
  const salt = parts[2];
  const expected = Buffer.from(parts[3], "hex");
  if (!Number.isFinite(iterations) || iterations < 100000 || !salt || !expected.length) return false;
  const actual = crypto.pbkdf2Sync(password, salt, iterations, expected.length, "sha256");
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

function readBuffer(req, limit = maxUploadBytes + 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > limit) {
        req.destroy();
        reject(new Error("上传内容过大，请先压缩图片或视频"));
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

async function handleUpload(req) {
  const contentType = req.headers["content-type"] || "";
  const boundaryMatch = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/i);
  if (!boundaryMatch) throw new Error("上传请求缺少 multipart boundary");
  const boundary = boundaryMatch[1] || boundaryMatch[2];
  const buffer = await readBuffer(req);
  const files = parseMultipartFiles(buffer, boundary);
  if (!files.length) throw new Error("没有收到可上传的文件");
  return {
    files: files.map((file) => saveUploadFile(file)),
  };
}

async function handleCasePhotoUpload(req, caseId) {
  const safeId = safeCaseId(caseId);
  const contentType = req.headers["content-type"] || "";
  const boundaryMatch = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/i);
  if (!boundaryMatch) throw new Error("上传请求缺少 multipart boundary");
  const boundary = boundaryMatch[1] || boundaryMatch[2];
  const buffer = await readBuffer(req, maxCaseUploadBytes);
  const files = parseMultipartFiles(buffer, boundary);
  if (!files.length) throw new Error("没有收到可上传的图片");
  return {
    files: files.map((file) => saveCasePhotoFile(safeId, file)),
  };
}

function parseMultipartFiles(buffer, boundary) {
  const delimiter = Buffer.from(`--${boundary}`);
  const files = [];
  let start = buffer.indexOf(delimiter);
  while (start !== -1) {
    const next = buffer.indexOf(delimiter, start + delimiter.length);
    if (next === -1) break;
    const part = buffer.slice(start + delimiter.length + 2, next - 2);
    const separator = part.indexOf(Buffer.from("\r\n\r\n"));
    if (separator > -1) {
      const header = part.slice(0, separator).toString("utf8");
      const data = part.slice(separator + 4);
      const nameMatch = header.match(/name="([^"]+)"/i);
      const fileMatch = header.match(/filename="([^"]*)"/i);
      const typeMatch = header.match(/Content-Type:\s*([^\r\n]+)/i);
      if (nameMatch && fileMatch && fileMatch[1]) {
        files.push({
          fieldName: nameMatch[1],
          originalName: path.basename(fileMatch[1]),
          mimeType: (typeMatch?.[1] || "application/octet-stream").trim(),
          data,
        });
      }
    }
    start = next;
  }
  return files;
}

function saveCasePhotoFile(caseId, file) {
  if (!file.mimeType.startsWith("image/")) {
    throw new Error(`案例图片只支持图片格式：${file.mimeType}`);
  }
  if (!allowedUploadTypes.has(file.mimeType)) {
    throw new Error(`不支持的图片类型：${file.mimeType}`);
  }
  if (file.data.length > maxCasePhotoBytes) {
    throw new Error("单张案例图片不能超过 1.2MB，请先压缩后上传");
  }
  const ext = extensionForMime(file.mimeType) || path.extname(file.originalName).toLowerCase();
  const safeName = `${Date.now()}-${Math.random().toString(16).slice(2)}${ext}`;
  const caseDir = safeCaseDir(caseId);
  fs.mkdirSync(caseDir, { recursive: true });
  const filePath = path.resolve(caseDir, safeName);
  if (!filePath.startsWith(caseDir + path.sep)) throw new Error("非法文件路径");
  fs.writeFileSync(filePath, file.data);
  return {
    id: `${caseId}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
    filename: safeName,
    originalName: file.originalName,
    fileUrl: `/uploads/cases/${caseId}/${safeName}`,
    thumbnailUrl: `/uploads/cases/${caseId}/${safeName}`,
    fileType: file.mimeType,
    size: file.data.length,
    uploadedAt: new Date().toISOString(),
    analysisStatus: "未分析",
  };
}

function saveUploadFile(file) {
  if (!allowedUploadTypes.has(file.mimeType)) {
    throw new Error(`不支持的素材类型：${file.mimeType}`);
  }
  if (file.data.length > maxUploadBytes) {
    throw new Error("单个素材不能超过 20MB");
  }
  const ext = extensionForMime(file.mimeType) || path.extname(file.originalName).toLowerCase();
  const safeName = `${Date.now()}-${Math.random().toString(16).slice(2)}${ext}`;
  const filePath = safeUploadPath(safeName);
  fs.writeFileSync(filePath, file.data);
  return {
    filename: safeName,
    originalName: file.originalName,
    fileUrl: `/uploads/${safeName}`,
    thumbnailUrl: file.mimeType.startsWith("image/") ? `/uploads/${safeName}` : "",
    fileType: file.mimeType,
    size: file.data.length,
    uploadedAt: new Date().toISOString(),
  };
}

function extensionForMime(mimeType) {
  return {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/gif": ".gif",
    "video/mp4": ".mp4",
    "video/quicktime": ".mov",
  }[mimeType];
}

function safeCaseId(caseId) {
  const safeId = String(caseId || "").trim();
  if (!safeId || safeId.includes("..") || /[\\/]/.test(safeId) || !/^[a-zA-Z0-9_-]+$/.test(safeId)) {
    throw new Error("非法案例编号");
  }
  return safeId;
}

function safeCaseDir(caseId) {
  const safeId = safeCaseId(caseId);
  const dir = path.resolve(caseUploadDir, safeId);
  if (!dir.startsWith(caseUploadDir + path.sep)) {
    throw new Error("非法文件路径");
  }
  return dir;
}

function safeCasePhotoPath(caseId, filename) {
  const rawName = String(filename || "");
  const safeName = path.basename(rawName);
  if (!rawName || rawName !== safeName || rawName.includes("..") || /[\\/]/.test(rawName)) {
    throw new Error("非法文件路径");
  }
  const dir = safeCaseDir(caseId);
  const filePath = path.resolve(dir, safeName);
  if (!filePath.startsWith(dir + path.sep)) {
    throw new Error("非法文件路径");
  }
  return filePath;
}

function safeCaseRelativeFilePath(caseId, filename) {
  const rawName = String(filename || "").replace(/\\/g, "/");
  if (!rawName || rawName.includes("..") || rawName.startsWith("/") || rawName.split("/").some((part) => !part)) {
    throw new Error("非法文件路径");
  }
  const dir = safeCaseDir(caseId);
  const filePath = path.resolve(dir, rawName);
  if (!filePath.startsWith(dir + path.sep)) {
    throw new Error("非法文件路径");
  }
  return filePath;
}

function safeUploadPath(filename) {
  const rawName = String(filename || "");
  const safeName = path.basename(rawName);
  if (!rawName || rawName !== safeName || rawName.includes("..") || /[\\/]/.test(rawName)) {
    throw new Error("非法文件路径");
  }
  const filePath = path.resolve(uploadDir, safeName);
  if (!filePath.startsWith(uploadDir + path.sep)) {
    throw new Error("非法文件路径");
  }
  return filePath;
}

function deleteUploadFile(filename) {
  const filePath = safeUploadPath(filename);
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
}

function deleteCasePhotoDir(caseId) {
  const dir = safeCaseDir(caseId);
  if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
}

function deleteCasePhotoFiles(payload) {
  const caseId = safeCaseId(payload.caseId);
  const filenames = Array.isArray(payload.filenames) ? payload.filenames : [payload.filename];
  filenames.filter(Boolean).forEach((filename) => {
    const filePath = safeCaseRelativeFilePath(caseId, filename);
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) fs.unlinkSync(filePath);
  });
}

function readJson(req, limit = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > limit) {
        req.destroy();
        reject(new Error("请求内容过大"));
      }
    });
    req.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error("请求 JSON 格式不正确"));
      }
    });
    req.on("error", reject);
  });
}

function isSafeLocalRequest(req) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return true;
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const parsed = new URL(origin);
    const normalizedOrigin = `${parsed.protocol}//${parsed.host}`.replace(/\/+$/, "");
    return publicOrigins.has(normalizedOrigin);
  } catch {
    return false;
  }
}

async function generateWithBigModel(payload) {
  const settings = payload.settings || {};
  const { apiKey, secretEnv } = getApiKey(settings);
  const baseUrl = cleanBaseUrl(String(settings.baseUrl || "").trim() || "https://open.bigmodel.cn/api/paas/v4");
  const endpoint = String(settings.endpoint || "").trim() || "/chat/completions";
  const url = `${baseUrl}${endpoint.startsWith("/") ? endpoint : `/${endpoint}`}`;
  const model = String(settings.model || "").trim() || "glm-5.2";
  const temperature = Number(settings.temperature || 0.7);
  const maxTokens = Number(settings.maxTokens || 4096);

  const response = await fetchWithTimeout(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: buildUserPrompt(payload) },
      ],
      temperature,
      max_tokens: maxTokens,
      response_format: { type: "json_object" },
      stream: false,
    }),
  });

  const text = await response.text();
  if (!response.ok) {
    throw new Error(`${settings.provider || secretEnv} API 返回 ${response.status}：${safeErrorText(text)}`);
  }

  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("API 返回内容不是 JSON");
  }

  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error("API 没有返回内容");
  }

  return {
    ...parseModelContent(content),
    usage: normalizeUsage(data.usage),
  };
}

async function analyzeImageWithBigModel(payload) {
  const settings = payload.settings || {};
  const { apiKey, secretEnv } = getApiKey(settings);
  const filename = String(payload.filename || "").replace(/^\/?uploads\//, "");
  const filePath = safeUploadPath(filename);
  if (!fs.existsSync(filePath)) throw new Error("图片文件不存在");
  const mimeType = mimeTypes[path.extname(filePath).toLowerCase()] || "application/octet-stream";
  if (!mimeType.startsWith("image/")) throw new Error("当前只支持图片视觉分析");
  const dataUrl = `data:${mimeType};base64,${fs.readFileSync(filePath).toString("base64")}`;
  const baseUrl = cleanBaseUrl(String(settings.baseUrl || "").trim() || "https://open.bigmodel.cn/api/paas/v4");
  const endpoint = String(settings.endpoint || "").trim() || "/chat/completions";
  const url = `${baseUrl}${endpoint.startsWith("/") ? endpoint : `/${endpoint}`}`;
  const model = String(settings.imageModel || "").trim() || "glm-5v-turbo";

  const response = await fetchWithTimeout(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: buildImageAnalysisPrompt(payload) },
            { type: "image_url", image_url: { url: dataUrl } },
          ],
        },
      ],
      temperature: 0.4,
      max_tokens: 2400,
      response_format: { type: "json_object" },
      stream: false,
    }),
  });

  const text = await response.text();
  if (!response.ok) {
    throw new Error(`${settings.provider || secretEnv} 视觉 API 返回 ${response.status}：${safeErrorText(text)}`);
  }
  const data = JSON.parse(text);
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new Error("视觉模型没有返回内容");
  return {
    ...parseImageAnalysis(content),
    usage: normalizeUsage(data.usage),
  };
}

async function analyzeCasePhotosWithBigModel(payload) {
  getApiKey(payload.settings || {});
  const caseId = safeCaseId(payload.caseId);
  const photos = Array.isArray(payload.photos) ? payload.photos.filter((photo) => photo?.filename) : [];
  if (!photos.length) throw new Error("这个案例还没有可分析的图片");
  const settings = payload.settings || {};
  if (payload.mode === "single") {
    const data = await analyzeSingleCasePhoto(caseId, photos[0], settings, payload.caseInfo || {});
    return { ...data.result, tokenUsage: data.usage };
  }
  if (payload.mode === "summary") {
    return summarizeCasePhotoFindings(settings, payload.caseInfo || {}, payload.photoFindings || [], photos);
  }

  const photoFindings = [];
  let usage = null;
  for (const photo of photos.slice(0, 9)) {
    const data = await analyzeSingleCasePhoto(caseId, photo, settings, payload.caseInfo || {});
    photoFindings.push(data.result);
    usage = addUsage(usage, data.usage);
  }
  const summary = await summarizeCasePhotoFindings(settings, payload.caseInfo || {}, photoFindings, photos);
  return { ...summary, usage: addUsage(usage, summary.usage) };
}

async function analyzeSingleCasePhoto(caseId, photo, settings, caseInfo) {
  const filePath =
    photo.fileUrl && !String(photo.fileUrl).includes("/uploads/cases/")
      ? safeUploadPath(photo.filename)
      : safeCasePhotoPath(caseId, photo.filename);
  if (!fs.existsSync(filePath)) throw new Error(`图片文件不存在：${photo.originalName || photo.filename}`);
  const mimeType = mimeTypes[path.extname(filePath).toLowerCase()] || "application/octet-stream";
  if (!mimeType.startsWith("image/")) throw new Error("当前只支持图片视觉分析");
  const content = [
    { type: "text", text: buildSingleCasePhotoPrompt(photo, caseInfo) },
    { type: "image_url", image_url: { url: `data:${mimeType};base64,${fs.readFileSync(filePath).toString("base64")}` } },
  ];
  const data = await callVisionModel(settings, content, 3200);
  return { result: parseSingleCasePhotoAnalysis(data.content, photo), usage: data.usage };
}

async function summarizeCasePhotoFindings(settings, caseInfo, photoFindings, photos) {
  const prompt = buildCasePhotoSummaryPrompt(caseInfo, photoFindings, photos);
  const data = await callTextModel(settings, prompt, 1600);
  const summary = parseCasePhotoAnalysis(data.content, photos, photoFindings);
  return { ...summary, usage: data.usage };
}

async function beautifyCasePhotosWithBigModel(payload) {
  const settings = payload.settings || {};
  const prompt = JSON.stringify({
    task: "基于乐宅.Life案例图片组分析，输出小红书封面版式方案。只生成文字、标签、标注和叠加版式，不要重绘图片。",
    caseInfo: payload.caseInfo || {},
    photoAnalysis: payload.photoAnalysis || {},
    output_schema: {
      summary: "整体封面版式原则",
      photoInstructions: [
        {
          photoId: "图片ID",
          mainTitle: "10字以内主标题，第一眼看懂",
          subtitle: "18字以内补充说明，可为空",
          tags: ["2到4个短标签"],
          annotations: [{ text: "标注文字", x: 18, y: 38, targetX: 42, targetY: 45 }],
          titleSafeArea: "top/bottom/left/right 之一，避开五金、门缝、轨道、收口",
          subjectHighlight: { x: 8, y: 20, width: 84, height: 58, label: "主体框选说明" },
          layoutStyle: "clean-note / checklist / detail-callout",
          instruction: "合成说明：只叠加文字、标签、框线、箭头和半透明底条",
          doNotAlter: ["不能改变的真实交付细节"],
        },
      ],
      coverPlan: {
        xiaohongshu: "3:4封面裁剪、标题安全区、标签位置和标注方式",
        douyin: "9:16封面裁剪和标题安全区",
        channels: "9:16封面裁剪和标题安全区",
        wechatArticle: "16:9首图裁剪和标题安全区",
      },
      coverTitles: {
        xiaohongshu: ["标题1", "标题2"],
        douyin: ["标题1", "标题2"],
        channels: ["标题1", "标题2"],
        wechatArticle: ["标题1", "标题2"],
      },
    },
    rules: [
      "小红书封面要第一眼看懂：标题短、标签明确、主体突出、信息可收藏",
      "只允许建议叠加文字、标签、箭头、框线、半透明底条和轻量主体描边",
      "不要建议重绘、换背景、调材质、加不存在的软装、改变现场结构",
      "不改变门窗颜色、玻璃质感、缝隙、五金、轨道、收口和尺寸标记",
      "标题不能压住门缝、五金、轨道、收口和尺寸标记",
      "文字风格真实克制，避免夸张促销和大红大黄，陶土橙只做小面积重点",
    ],
  });
  const data = await callTextModel(settings, prompt, 2200);
  return { ...parseBeautyPlan(data.content), usage: data.usage };
}

async function composeCoverImage(payload) {
  const caseId = safeCaseId(payload.caseId);
  const photo = payload.photo || {};
  const filename = String(photo.filename || "");
  const sourcePath = safeCasePhotoPath(caseId, filename);
  if (!fs.existsSync(sourcePath)) throw new Error("原图文件不存在");
  const mimeType = mimeTypes[path.extname(sourcePath).toLowerCase()] || "application/octet-stream";
  if (!mimeType.startsWith("image/")) throw new Error("当前只支持图片合成封面图");
  const layout = normalizeCoverLayout(payload.layout || findPhotoCoverLayout(photo, payload.beautyPlan || {}), photo, payload.beautyPlan || {});
  const svg = buildCoverSvg({
    imageDataUrl: `data:${mimeType};base64,${fs.readFileSync(sourcePath).toString("base64")}`,
    layout,
    caseInfo: payload.caseInfo || {},
  });
  const caseDir = safeCaseDir(caseId);
  const beautifiedDir = path.resolve(caseDir, "beautified");
  if (!beautifiedDir.startsWith(caseDir + path.sep)) throw new Error("非法文件路径");
  fs.mkdirSync(beautifiedDir, { recursive: true });
  const safeName = `${Date.now()}-${Math.random().toString(16).slice(2)}.svg`;
  const outputPath = path.resolve(beautifiedDir, safeName);
  if (!outputPath.startsWith(beautifiedDir + path.sep)) throw new Error("非法文件路径");
  fs.writeFileSync(outputPath, svg, "utf8");
  return {
    filename: `beautified/${safeName}`,
    fileUrl: `/uploads/cases/${caseId}/beautified/${safeName}`,
    fileType: "image/svg+xml",
    size: Buffer.byteLength(svg),
    layout,
    generatedAt: new Date().toISOString(),
    usage: null,
  };
}

function findPhotoCoverLayout(photo, beautyPlan) {
  const photoId = photo?.id || photo?.filename;
  const instructions = Array.isArray(beautyPlan?.photoInstructions) ? beautyPlan.photoInstructions : [];
  return instructions.find((item) => item.photoId === photoId || item.photoId === photo?.filename) || null;
}

function normalizeCoverLayout(layout, photo, beautyPlan) {
  const titles = beautyPlan?.coverTitles?.xiaohongshu || [];
  const fallbackTitle = Array.isArray(titles) ? titles[0] : "";
  const mainTitle = String(layout?.mainTitle || layout?.title || fallbackTitle || photo?.usage || "真实案例细节").slice(0, 24);
  const subtitle = String(layout?.subtitle || layout?.instruction || beautyPlan?.summary || "").slice(0, 42);
  return {
    photoId: layout?.photoId || photo?.id || photo?.filename,
    mainTitle,
    subtitle,
    tags: asArray(layout?.tags).slice(0, 4).map((tag) => String(tag).replace(/^#/, "").slice(0, 10)).filter(Boolean),
    annotations: normalizeAnnotations(layout?.annotations),
    titleSafeArea: /top|bottom|left|right/.test(layout?.titleSafeArea || "") ? layout.titleSafeArea : "bottom",
    subjectHighlight: normalizeBox(layout?.subjectHighlight || layout?.highlightBox, { x: 8, y: 18, width: 84, height: 58, label: "重点看这里" }),
    layoutStyle: layout?.layoutStyle || "clean-note",
    doNotAlter: asArray(layout?.doNotAlter),
  };
}

function normalizeAnnotations(value) {
  const list = Array.isArray(value) ? value : [];
  return list
    .slice(0, 3)
    .map((item, index) => ({
      text: String(item?.text || item || "").slice(0, 16),
      x: clampPercent(item?.x ?? 16 + index * 12),
      y: clampPercent(item?.y ?? 34 + index * 14),
      targetX: clampPercent(item?.targetX ?? 48),
      targetY: clampPercent(item?.targetY ?? 46 + index * 8),
    }))
    .filter((item) => item.text);
}

function normalizeBox(value, fallback) {
  const source = value && typeof value === "object" ? value : fallback;
  return {
    x: clampPercent(source.x ?? fallback.x),
    y: clampPercent(source.y ?? fallback.y),
    width: Math.max(12, Math.min(92, Number(source.width ?? fallback.width))),
    height: Math.max(10, Math.min(82, Number(source.height ?? fallback.height))),
    label: String(source.label || fallback.label || "").slice(0, 14),
  };
}

function clampPercent(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 50;
  return Math.max(4, Math.min(96, number));
}

function buildCoverSvg({ imageDataUrl, layout, caseInfo }) {
  const width = 1080;
  const height = 1440;
  const safe = layout.titleSafeArea;
  const titleY = safe === "top" ? 94 : 1042;
  const subtitleY = titleY + 128;
  const tagY = safe === "top" ? 250 : 1230;
  const bandY = safe === "top" ? 44 : 970;
  const highlight = layout.subjectHighlight;
  const annotations = layout.annotations.length ? layout.annotations : defaultAnnotations(layout);
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <linearGradient id="titleShade" x1="0" x2="0" y1="0" y2="1">
      <stop offset="0" stop-color="#F7F3ED" stop-opacity="${safe === "top" ? "0.88" : "0"}"/>
      <stop offset="1" stop-color="#F7F3ED" stop-opacity="${safe === "top" ? "0" : "0.9"}"/>
    </linearGradient>
    <filter id="softShadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="8" stdDeviation="10" flood-color="#252A28" flood-opacity="0.18"/>
    </filter>
  </defs>
  <rect width="1080" height="1440" fill="#F7F3ED"/>
  <image href="${xmlEscape(imageDataUrl)}" x="0" y="0" width="1080" height="1440" preserveAspectRatio="xMidYMid slice"/>
  <rect x="0" y="${bandY}" width="1080" height="426" fill="url(#titleShade)"/>
  ${highlightSvg(highlight)}
  ${annotations.map(annotationSvg).join("\n  ")}
  <g filter="url(#softShadow)">
    <rect x="56" y="${titleY - 60}" width="968" height="${layout.subtitle ? 188 : 130}" rx="22" fill="#F7F3ED" fill-opacity="0.88"/>
    ${textLinesSvg(layout.mainTitle, 82, titleY, 48, 2, "#252A28", 800)}
    ${layout.subtitle ? textLinesSvg(layout.subtitle, 84, subtitleY, 26, 2, "#4E4D4D", 600) : ""}
  </g>
  <g>${tagsSvg(layout.tags.length ? layout.tags : fallbackTags(caseInfo), tagY)}</g>
  <text x="72" y="1378" fill="#252A28" font-family="Noto Sans SC, Microsoft YaHei, Arial" font-size="24" font-weight="700" opacity="0.82">乐宅.Life · 真实门窗案例</text>
</svg>`;
}

function defaultAnnotations(layout) {
  return asArray(layout.tags)
    .slice(0, 2)
    .map((tag, index) => ({ text: tag, x: index ? 66 : 12, y: index ? 42 : 34, targetX: index ? 58 : 42, targetY: index ? 52 : 46 }));
}

function highlightSvg(box) {
  const x = (box.x / 100) * 1080;
  const y = (box.y / 100) * 1440;
  const width = (box.width / 100) * 1080;
  const height = (box.height / 100) * 1440;
  return `<g>
    <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${width.toFixed(1)}" height="${height.toFixed(1)}" rx="24" fill="none" stroke="#C65D3B" stroke-width="8" stroke-opacity="0.84"/>
    ${box.label ? `<text x="${(x + 18).toFixed(1)}" y="${(y - 16).toFixed(1)}" fill="#C65D3B" font-family="Noto Sans SC, Microsoft YaHei, Arial" font-size="28" font-weight="800">${xmlEscape(box.label)}</text>` : ""}
  </g>`;
}

function annotationSvg(item) {
  const x = (item.x / 100) * 1080;
  const y = (item.y / 100) * 1440;
  const targetX = (item.targetX / 100) * 1080;
  const targetY = (item.targetY / 100) * 1440;
  const labelWidth = Math.max(148, Math.min(300, 30 + item.text.length * 28));
  return `<g>
    <line x1="${x.toFixed(1)}" y1="${y.toFixed(1)}" x2="${targetX.toFixed(1)}" y2="${targetY.toFixed(1)}" stroke="#C65D3B" stroke-width="5" stroke-linecap="round"/>
    <circle cx="${targetX.toFixed(1)}" cy="${targetY.toFixed(1)}" r="10" fill="#C65D3B"/>
    <rect x="${(x - 12).toFixed(1)}" y="${(y - 44).toFixed(1)}" width="${labelWidth}" height="56" rx="18" fill="#F7F3ED" fill-opacity="0.92" stroke="#C65D3B" stroke-width="3"/>
    <text x="${(x + 12).toFixed(1)}" y="${(y - 8).toFixed(1)}" fill="#252A28" font-family="Noto Sans SC, Microsoft YaHei, Arial" font-size="25" font-weight="800">${xmlEscape(item.text)}</text>
  </g>`;
}

function tagsSvg(tags, y) {
  let x = 72;
  return tags
    .slice(0, 4)
    .map((tag) => {
      const text = `#${String(tag).replace(/^#/, "")}`;
      const w = Math.max(118, Math.min(232, 34 + text.length * 24));
      const svg = `<g><rect x="${x}" y="${y}" width="${w}" height="54" rx="27" fill="#252A28" fill-opacity="0.86"/><text x="${x + 24}" y="${y + 36}" fill="#F7F3ED" font-family="Noto Sans SC, Microsoft YaHei, Arial" font-size="24" font-weight="700">${xmlEscape(text)}</text></g>`;
      x += w + 14;
      return svg;
    })
    .join("");
}

function fallbackTags(caseInfo) {
  return ["真实案例", caseInfo?.space || "门窗", caseInfo?.product || "细节"];
}

function textLinesSvg(text, x, y, fontSize, maxLines, color, weight) {
  const lines = wrapCjkText(String(text || ""), fontSize >= 40 ? 12 : 22).slice(0, maxLines);
  return lines
    .map((line, index) => `<text x="${x}" y="${y + index * fontSize * 1.18}" fill="${color}" font-family="Noto Sans SC, Microsoft YaHei, Arial" font-size="${fontSize}" font-weight="${weight}">${xmlEscape(line)}</text>`)
    .join("");
}

function wrapCjkText(text, maxChars) {
  const chars = Array.from(text.trim());
  const lines = [];
  for (let index = 0; index < chars.length; index += maxChars) {
    lines.push(chars.slice(index, index + maxChars).join(""));
  }
  return lines.length ? lines : [""];
}

function xmlEscape(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

async function extractEditedImage(data) {
  const candidates = [
    data?.data?.[0]?.b64_json,
    data?.data?.[0]?.base64,
    data?.image_base64,
    data?.b64_json,
    data?.output?.[0]?.content?.[0]?.image_base64,
    data?.choices?.[0]?.message?.images?.[0]?.image_url?.url,
  ].filter(Boolean);
  const urlCandidate = data?.data?.[0]?.url || data?.url || candidates.find((item) => /^https?:\/\//i.test(String(item)));
  const base64Candidate = candidates.find((item) => !/^https?:\/\//i.test(String(item)));
  if (base64Candidate) return decodeImageBase64(base64Candidate);
  if (urlCandidate) return fetchImageBuffer(urlCandidate);
  return null;
}

function decodeImageBase64(value) {
  const text = String(value || "");
  const match = text.match(/^data:([^;]+);base64,(.+)$/);
  const mimeType = match?.[1] || "image/jpeg";
  const raw = match?.[2] || text;
  return { buffer: Buffer.from(raw, "base64"), mimeType };
}

async function fetchImageBuffer(url) {
  const response = await fetchWithTimeout(url);
  if (!response.ok) throw new Error(`美化图下载失败：${response.status}`);
  const mimeType = response.headers.get("content-type") || "image/jpeg";
  if (!mimeType.startsWith("image/")) throw new Error("图片编辑 API 返回的 URL 不是图片");
  return { buffer: Buffer.from(await response.arrayBuffer()), mimeType };
}

async function collectTemplateWithBigModel(payload) {
  const settings = payload.settings || {};
  const url = String(payload.url || "").trim();
  const filename = String(payload.filename || "").replace(/^\/?uploads\//, "");
  let meta = {};
  let content;
  if (filename) {
    const filePath = safeUploadPath(filename);
    if (!fs.existsSync(filePath)) throw new Error("截图文件不存在");
    const mimeType = mimeTypes[path.extname(filePath).toLowerCase()] || "application/octet-stream";
    if (!mimeType.startsWith("image/")) throw new Error("截图采集只支持图片");
    content = [
      { type: "text", text: buildTemplateCollectPrompt({ mode: "screenshot", url: "", meta: {}, note: payload.note || "" }) },
      { type: "image_url", image_url: { url: `data:${mimeType};base64,${fs.readFileSync(filePath).toString("base64")}` } },
    ];
    const data = await callVisionModel(settings, content, 2200);
    return { ...parseTemplateCollect(data.content), usage: data.usage };
  }
  if (!/^https?:\/\//i.test(url)) throw new Error("请输入有效链接，或先上传截图");
  meta = await fetchPublicLinkMeta(url);
  const data = await callTextModel(settings, buildTemplateCollectPrompt({ mode: "link", url, meta, note: payload.note || "" }), 2200);
  return { ...parseTemplateCollect(data.content), usage: data.usage };
}

async function callVisionModel(settings, content, maxTokens = 2400) {
  const { apiKey, secretEnv } = getApiKey(settings);
  const baseUrl = cleanBaseUrl(settings.baseUrl || "https://open.bigmodel.cn/api/paas/v4");
  const endpoint = settings.endpoint || "/chat/completions";
  const url = `${baseUrl}${endpoint.startsWith("/") ? endpoint : `/${endpoint}`}`;
  const response = await fetchWithTimeout(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: String(settings.imageModel || "").trim() || "glm-5v-turbo",
      messages: [{ role: "user", content }],
      temperature: 0.35,
      max_tokens: maxTokens,
      response_format: { type: "json_object" },
      stream: false,
    }),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${settings.provider || secretEnv} 视觉 API 返回 ${response.status}：${safeErrorText(text)}`);
  const data = JSON.parse(text);
  const messageContent = data.choices?.[0]?.message?.content;
  if (!messageContent) {
    const choice = data.choices?.[0] || {};
    const finishReason = choice.finish_reason || "unknown";
    const usage = normalizeUsage(data.usage);
    const tokenHint = usage?.completionTokens >= maxTokens ? "，可能是输出长度不足，请重试或减少图片数量" : "";
    throw new Error(`视觉模型没有返回内容（finish_reason=${finishReason}${tokenHint}）`);
  }
  return { content: messageContent, usage: normalizeUsage(data.usage) };
}

async function callTextModel(settings, prompt, maxTokens = 1800) {
  const { apiKey, secretEnv } = getApiKey(settings);
  const baseUrl = cleanBaseUrl(String(settings.baseUrl || "").trim() || "https://open.bigmodel.cn/api/paas/v4");
  const endpoint = String(settings.endpoint || "").trim() || "/chat/completions";
  const url = `${baseUrl}${endpoint.startsWith("/") ? endpoint : `/${endpoint}`}`;
  const response = await fetchWithTimeout(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: String(settings.model || "").trim() || "glm-5.2",
      messages: [
        { role: "system", content: "你是乐宅.Life内容工厂助手，只输出严格 JSON，不复制原文，不编造事实。" },
        { role: "user", content: prompt },
      ],
      temperature: 0.35,
      max_tokens: maxTokens,
      response_format: { type: "json_object" },
      stream: false,
    }),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${settings.provider || secretEnv} API 返回 ${response.status}：${safeErrorText(text)}`);
  const data = JSON.parse(text);
  const messageContent = data.choices?.[0]?.message?.content;
  if (!messageContent) throw new Error("模型没有返回内容");
  return { content: messageContent, usage: normalizeUsage(data.usage) };
}

function buildSingleCasePhotoPrompt(photo, caseInfo) {
  return JSON.stringify({
    task: "只分析一张乐宅.Life门窗工地实拍图，输出精简 JSON",
    caseInfo: caseInfo || {},
    photo: {
      id: photo.id || photo.filename,
      originalName: photo.originalName || "",
      filename: photo.filename || "",
    },
    output_schema: {
      photoId: "图片ID",
      usage: "封面图/整体图/细节图/判断图/过程图/结尾图",
      publishRisk: "可公开/需打码/内部使用",
      privacyMasking: ["门牌/人物/车牌/小区名/客户信息等需打码位置"],
      evidence: ["照片里可见、可用于内容的真实证据"],
      beautyInstructions: ["封面叠加建议：可加的短标题/标签/标注点/主体框选，不改变原图"],
      doNotAlter: ["不能改变的门窗颜色、玻璃质感、缝隙、五金、轨道、收口等"],
    },
    rules: [
      "只描述照片可见内容，不编造价格、工期、配置和现场事实",
      "所有数组最多3项，每项尽量12字以内，避免长句",
      "只输出一个完整 JSON 对象，不要 Markdown，不要解释文字",
      "不确定的信息写入 evidence 或 privacyMasking 时注明需人工确认",
      "封面建议按小红书真实案例风格：第一眼看懂、标题短、标签明确、主体突出、可收藏",
      "只建议叠加文字、标签、箭头、框线和半透明底条，不建议调色、重绘、换背景或加不存在的装饰",
    ],
  });
}

function parseSingleCasePhotoAnalysis(content, photo) {
  const parsed = parseModelJson(content, "单图分析");
  return {
    photoId: parsed.photoId || photo.id || photo.filename,
    filename: photo.filename,
    originalName: photo.originalName || "",
    usage: parsed.usage || "待判断",
    publishRisk: parsed.publishRisk || "需人工确认",
    privacyMasking: asArray(parsed.privacyMasking),
    evidence: asArray(parsed.evidence),
    beautyInstructions: asArray(parsed.beautyInstructions),
    doNotAlter: asArray(parsed.doNotAlter),
  };
}

function buildCasePhotoSummaryPrompt(caseInfo, photoFindings, photos) {
  return JSON.stringify({
    task: "根据逐图分析结果，汇总同一工地图片组的内容生产方案",
    caseInfo: caseInfo || {},
    photos: (photos || []).map((photo) => ({
      id: photo.id || photo.filename,
      filename: photo.filename,
      originalName: photo.originalName || "",
    })),
    photoFindings: (photoFindings || []).map((item) => ({
      photoId: item.photoId,
      usage: item.usage,
      publishRisk: item.publishRisk,
      privacyMasking: asArray(item.privacyMasking),
      evidence: asArray(item.evidence),
      beautyInstructions: asArray(item.beautyInstructions),
      doNotAlter: asArray(item.doNotAlter),
    })),
    output_schema: {
      siteSummary: "工地整体判断",
      recommendedOrder: ["图片ID按主图、第二重要、整体、细节、过程/判断、结尾顺序排列"],
      photoPriorityLabels: { "图片ID": "主图/第二重要/整体/细节/过程/判断/结尾" },
      setHighlights: ["整套图最值得表达的亮点"],
      setFeatures: ["这个案例可见的现场特色"],
      contentEvidence: ["可用于内容生成的真实证据点"],
      contentAngles: ["可生成的选题角度"],
      missingInfo: ["需人工补充或确认的信息"],
      beautyPlan: {
        summary: "整套图片封面叠加原则",
        photoInstructions: [{ photoId: "图片ID", instruction: "文字/标签/标注/框选建议", doNotAlter: ["不能改变的真实交付细节"] }],
      },
      coverPlan: {
        xiaohongshu: "3:4封面裁剪、安全区和主图建议",
        douyin: "9:16封面裁剪、安全区和主图建议",
        channels: "9:16封面裁剪、安全区和主图建议",
        wechatArticle: "16:9首图裁剪、安全区和主图建议",
      },
      coverSuggestions: {
        xiaohongshu: ["封面标题1", "封面标题2"],
        douyin: ["封面标题1", "封面标题2"],
        channels: ["封面标题1", "封面标题2"],
        wechatArticle: ["封面标题1", "封面标题2"],
      },
    },
    rules: [
      "只能基于逐图分析里的可见证据汇总，不新增现场事实",
      "隐私、缺图、不确定配置都放入 missingInfo",
      "推荐顺序必须先主图，再第二重要，再整体图，再细节图，再过程/判断图，最后结尾图",
      "封面叠加建议必须符合小红书真实案例风格：第一眼看懂、标题短、标签明确、主体突出、可收藏",
      "封面叠加必须保留门窗颜色、玻璃质感、缝隙、五金、轨道、收口等真实交付细节，不能重绘或假豪宅化",
    ],
  });
}

function buildCasePhotoAnalysisPrompt(payload) {
  return JSON.stringify({
    task: "分析同一个乐宅.Life门窗工地的一整套图片，输出内容生产参考",
    caseInfo: payload.caseInfo || {},
    photos: (payload.photos || []).map((photo) => ({ id: photo.id, originalName: photo.originalName, filename: photo.filename })),
    output_schema: {
      siteSummary: "工地整体判断",
      photoFindings: [{ photoId: "图片ID", usage: "封面/整体图/细节图/判断图/过程图/结尾图", publishRisk: "可公开/需打码/内部使用", privacyMasking: ["需打码位置"], evidence: ["可用于内容的真实证据"] }],
      recommendedOrder: ["图片ID按发布顺序排列"],
      contentAngles: ["可生成的选题角度"],
      missingInfo: ["需人工补充或确认的信息"],
      coverSuggestions: { xiaohongshu: ["标题1", "标题2"], douyin: ["标题1", "标题2"], channels: ["标题1", "标题2"], wechatArticle: ["标题1", "标题2"] },
    },
    rules: [
      "不确定现场事实必须放入 missingInfo",
      "必须识别门牌、人物、车牌、小区、客户隐私等风险",
      "只描述照片可见证据，不编造价格、工期、配置",
    ],
  });
}

function parseCasePhotoAnalysis(content, photos, photoFindings = []) {
  const parsed = parseModelJson(content, "图片组汇总");
  const findings = mergePhotoPriority(Array.isArray(parsed.photoFindings) && parsed.photoFindings.length ? parsed.photoFindings : photoFindings, parsed.photoPriorityLabels);
  const recommendedOrder = normalizeRecommendedOrder(parsed.recommendedOrder, findings, photos);
  return {
    siteSummary: parsed.siteSummary || "需人工确认现场信息",
    photoFindings: findings,
    recommendedOrder,
    photoPriorityLabels: parsed.photoPriorityLabels || {},
    setHighlights: asArray(parsed.setHighlights),
    setFeatures: asArray(parsed.setFeatures),
    contentEvidence: asArray(parsed.contentEvidence),
    contentAngles: asArray(parsed.contentAngles),
    missingInfo: asArray(parsed.missingInfo),
    beautyPlan: parsed.beautyPlan || null,
    coverPlan: parsed.coverPlan || {},
    coverSuggestions: parsed.coverSuggestions || {},
    photoCount: photos.length,
    analyzedAt: new Date().toISOString(),
  };
}

function mergePhotoPriority(findings, labels = {}) {
  return (findings || []).map((item) => ({
    ...item,
    priorityLabel: item.priorityLabel || labels[item.photoId] || labels[item.filename] || "",
  }));
}

function normalizeRecommendedOrder(order, findings, photos) {
  const ids = asArray(order).filter(Boolean);
  if (ids.length) return ids;
  const rank = { 主图: 1, 第二重要: 2, 整体: 3, 整体图: 3, 细节: 4, 细节图: 4, 过程: 5, 过程图: 5, 判断: 5, 判断图: 5, 结尾: 6, 结尾图: 6 };
  return [...(findings || [])]
    .sort((a, b) => (rank[a.priorityLabel] || rank[a.usage] || 99) - (rank[b.priorityLabel] || rank[b.usage] || 99))
    .map((item) => item.photoId || item.filename)
    .filter(Boolean)
    .concat((photos || []).map((photo) => photo.id || photo.filename).filter((id) => id && !(findings || []).some((item) => item.photoId === id || item.filename === id)));
}

function parseBeautyPlan(content) {
  const parsed = parseModelJson(content, "封面版式");
  return {
    summary: parsed.summary || "原图为底，只叠加标题、标签、标注和主体提示，不改变交付细节。",
    photoInstructions: Array.isArray(parsed.photoInstructions) ? parsed.photoInstructions.map(normalizeParsedPhotoLayout) : [],
    coverPlan: parsed.coverPlan || {},
    coverTitles: parsed.coverTitles || {},
    generatedAt: new Date().toISOString(),
  };
}

function normalizeParsedPhotoLayout(item) {
  return {
    photoId: item?.photoId || "",
    mainTitle: item?.mainTitle || item?.title || "",
    subtitle: item?.subtitle || "",
    tags: asArray(item?.tags).slice(0, 4),
    annotations: normalizeAnnotations(item?.annotations),
    titleSafeArea: item?.titleSafeArea || "bottom",
    subjectHighlight: normalizeBox(item?.subjectHighlight || item?.highlightBox, { x: 8, y: 18, width: 84, height: 58, label: "重点看这里" }),
    layoutStyle: item?.layoutStyle || "clean-note",
    instruction: item?.instruction || "只叠加文字、标签、框线、箭头和半透明底条",
    doNotAlter: asArray(item?.doNotAlter),
  };
}

function buildTemplateCollectPrompt(input) {
  return JSON.stringify({
    task: "拆解优质内容为乐宅可复用爆款模板",
    mode: input.mode,
    url: input.url,
    public_page: input.meta,
    note: input.note,
    output_schema: {
      source: "来源平台",
      title: "原内容标题",
      link: "原链接或截图说明",
      pattern: "结构拆解",
      painPoint: "用户痛点/评论关注",
      usableFormat: "乐宅可复用模板",
      status: "可复用/需复核",
    },
    rules: [
      "只拆结构，不复制原文、图片和品牌表达",
      "转成乐宅真实案例、量尺、安装、收口、配置解释可用的表达",
      "不确定信息写入需复核",
    ],
  });
}

function parseTemplateCollect(content) {
  const parsed = parseModelJson(content, "爆款模板采集");
  return {
    source: parsed.source || "其他",
    title: parsed.title || "待补标题",
    link: parsed.link || "",
    pattern: parsed.pattern || "需人工复核结构",
    painPoint: parsed.painPoint || "需人工确认评论痛点",
    usableFormat: parsed.usableFormat || "需人工整理为乐宅模板",
    status: parsed.status || "需复核",
  };
}

function buildImageAnalysisPrompt(payload) {
  return JSON.stringify({
    task: "分析乐宅.Life门窗完工实拍图，输出图片美化和封面建议",
    brand_rules: [
      "小红书真实案例风格：自然采光、干净暖白、轻透、真实现场、克制专业",
      "只做轻微曝光、白平衡、色温、透视、锐度、对比度和杂物建议",
      "不做过曝、磨皮感、过度滤镜、假豪宅感、强促销色、夸张光效",
      "不得改变门窗颜色、玻璃质感、缝隙、五金、轨道、收口",
      "标题不能压住门缝、五金、轨道、收口、尺寸标记",
    ],
    context: payload.context || {},
    output_schema: {
      usage: "封面图/整体图/细节图/判断图/过程图/结尾图",
      publishRisk: "可公开/需打码/内部使用及原因",
      privacyMasking: ["需要打码的位置"],
      beautyInstructions: ["亮度、色温、透视、杂物、锐化、对比度等建议"],
      cropPlans: {
        xiaohongshu: "3:4 裁剪建议",
        douyin: "9:16 裁剪建议",
        channels: "9:16 裁剪建议",
        wechatArticle: "16:9 裁剪建议",
      },
      coverTitles: {
        xiaohongshu: ["标题1", "标题2"],
        douyin: ["标题1", "标题2"],
        channels: ["标题1", "标题2"],
        wechatArticle: ["标题1", "标题2"],
      },
      evidenceToPreserve: ["必须保留的真实交付证据"],
      doNotAlter: ["不能改变的内容"],
    },
  });
}

function parseImageAnalysis(content) {
  const parsed = parseModelJson(content, "图片分析");
  return {
    usage: parsed.usage || "待判断",
    publishRisk: parsed.publishRisk || "需人工确认",
    privacyMasking: asArray(parsed.privacyMasking),
    beautyInstructions: asArray(parsed.beautyInstructions),
    cropPlans: parsed.cropPlans || {},
    coverTitles: parsed.coverTitles || {},
    evidenceToPreserve: asArray(parsed.evidenceToPreserve),
    doNotAlter: asArray(parsed.doNotAlter),
  };
}

async function recognizePublishLink(payload) {
  const url = String(payload.url || "").trim();
  if (!/^https?:\/\//i.test(url)) throw new Error("请输入有效的 http/https 链接");
  const meta = await fetchPublicLinkMeta(url);
  const settings = payload.settings || {};
  const secretEnv = String(settings.secretEnv || "BIGMODEL_API_KEY").trim();
  if (!allowedSecretEnvNames.has(secretEnv)) throw new Error("当前密钥环境变量不在允许列表内");
  const apiKey = process.env[secretEnv];
  if (!apiKey) {
    return {
      ...recognitionFallback(url, meta),
      usage: null,
    };
  }

  const baseUrl = cleanBaseUrl(settings.baseUrl || "https://open.bigmodel.cn/api/paas/v4");
  const endpoint = settings.endpoint || "/chat/completions";
  const requestUrl = `${baseUrl}${endpoint.startsWith("/") ? endpoint : `/${endpoint}`}`;
  const response = await fetchWithTimeout(requestUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: settings.model || "glm-5.2",
      messages: [
        { role: "system", content: "你是乐宅.Life发布复盘助手，只输出严格 JSON。不可猜测公开页面不可见的数据。" },
        { role: "user", content: buildPublishRecognitionPrompt(url, meta) },
      ],
      temperature: 0.2,
      max_tokens: 1200,
      response_format: { type: "json_object" },
      stream: false,
    }),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${settings.provider || secretEnv} API 返回 ${response.status}：${safeErrorText(text)}`);
  const data = JSON.parse(text);
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new Error("模型没有返回识别内容");
  return {
    ...parsePublishRecognition(content, url, meta),
    usage: normalizeUsage(data.usage),
  };
}

async function fetchPublicLinkMeta(url) {
  try {
    const response = await fetchWithTimeout(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 LezhaiContentFactory/1.0",
        Accept: "text/html,application/xhtml+xml",
      },
      redirect: "follow",
    });
    const html = await response.text();
    return {
      finalUrl: response.url || url,
      title: extractMeta(html, /<title[^>]*>([\s\S]*?)<\/title>/i),
      description:
        extractMeta(html, /<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i) ||
        extractMeta(html, /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']*)["']/i),
      ogTitle: extractMeta(html, /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']*)["']/i),
      visibleMetrics: extractVisibleMetrics(html, url),
      text: stripHtml(html).slice(0, 2400),
    };
  } catch {
    return { finalUrl: url, title: "", description: "", ogTitle: "", visibleMetrics: {}, text: "" };
  }
}

function buildPublishRecognitionPrompt(url, meta) {
  return JSON.stringify({
    task: "识别发布复盘链接信息",
    url,
    public_page: meta,
    output_schema: {
      link: "原链接",
      platform: "小红书/抖音/视频号/公众号/其他",
      title: "标题",
      date: "YYYY-MM-DD 或空",
      views: "曝光，可见则填写，不可见则空",
      likes: "点赞，可见则填写，不可见则空",
      saves: "收藏，可见则填写，不可见则空",
      comments: "评论，可见则填写，不可见则空",
      messages: "私信，不可见则空",
      leads: "量尺咨询，不可见则空",
      note: "识别说明",
      missingFields: ["需要手动补充的字段"],
    },
    rules: [
      "只能填写公开页面或链接可判断的信息",
      "曝光、点赞、收藏、评论、私信、量尺咨询不可见时必须留空",
      "不要编造后台数据",
    ],
  });
}

function parsePublishRecognition(content, url, meta) {
  const parsed = parseModelJson(content, "发布复盘识别");
  const fallback = recognitionFallback(url, meta);
  const visible = meta.visibleMetrics || {};
  const missingFields = asArray(parsed.missingFields);
  const result = {
    link: url,
    platform: parsed.platform || fallback.platform,
    title: parsed.title || fallback.title,
    date: parsed.date || visible.date || "",
    views: parsed.views || visible.views || "",
    likes: parsed.likes || visible.likes || "",
    saves: parsed.saves || visible.saves || "",
    comments: parsed.comments || visible.comments || "",
    messages: parsed.messages || "",
    leads: parsed.leads || "",
    note: parsed.note || "公开链接识别，缺失数据需手动补充。",
    recognitionStatus: "已识别",
  };
  const computedMissing = ["views", "likes", "saves", "comments", "messages", "leads"]
    .filter((key) => !result[key])
    .map((key) => ({ views: "曝光", likes: "点赞", saves: "收藏", comments: "评论", messages: "私信", leads: "量尺咨询" })[key]);
  return {
    ...result,
    missingFields: missingFields.length ? missingFields.join("、") : computedMissing.join("、"),
  };
}

function recognitionFallback(url, meta) {
  const visible = meta.visibleMetrics || {};
  return {
    link: url,
    platform: platformFromUrl(url),
    title: meta.ogTitle || meta.title || "待补标题",
    date: visible.date || "",
    views: visible.views || "",
    likes: visible.likes || "",
    saves: visible.saves || "",
    comments: visible.comments || "",
    messages: "",
    leads: "",
    note: "链接已记录；公开数据不足，请手动补充后台指标。",
    recognitionStatus: visible.likes || visible.saves || visible.comments ? "已识别" : "待补充",
    missingFields: ["曝光", visible.likes ? "" : "点赞", visible.saves ? "" : "收藏", visible.comments ? "" : "评论", "私信", "量尺咨询"].filter(Boolean).join("、"),
  };
}

function platformFromUrl(url) {
  const host = new URL(url).hostname.toLowerCase();
  if (host.includes("xiaohongshu") || host.includes("xhslink")) return "小红书";
  if (host.includes("douyin")) return "抖音";
  if (host.includes("weixin") || host.includes("qq.com")) return "公众号";
  if (host.includes("channels") || host.includes("wechat")) return "视频号";
  return "其他";
}

function extractMeta(html, pattern) {
  const match = String(html || "").match(pattern);
  return match ? decodeHtml(match[1]).trim().slice(0, 200) : "";
}

function stripHtml(html) {
  return decodeHtml(String(html || "").replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
}

function extractVisibleMetrics(html, url) {
  const decoded = decodeHtml(String(html || ""));
  const text = stripHtml(decoded);
  const scriptText = extractScriptDataText(decoded);
  const source = `${scriptText} ${decoded.slice(0, 500000)} ${text}`;
  const metrics = {};
  const aliases = {
    views: ["曝光", "浏览", "播放", "观看", "阅读", "view", "views", "view_count", "read_count"],
    likes: ["点赞", "赞", "likes", "liked_count", "like_count", "likesCount", "likedCount", "likeCount", "liked"],
    saves: ["收藏", "收 藏", "favorite", "favorites", "fav_count", "collected_count", "collect_count", "收藏数", "collectCount", "collectedCount"],
    comments: ["评论", "comment", "comments", "comment_count", "commentsCount", "commentCount"],
  };
  Object.entries(aliases).forEach(([key, words]) => {
    for (const word of words) {
      const value = findMetricValue(source, word);
      if (value !== "") {
        metrics[key] = value;
        break;
      }
    }
  });
  metrics.date = extractVisiblePublishDate(source) || "";
  if (platformFromUrl(url) === "小红书") {
    metrics.platform = "小红书";
  }
  return metrics;
}

function extractVisiblePublishDate(source) {
  const patterns = [
    /(?:发布时间|发布于|publish(?:ed)?(?:_time|Time|At)?|create(?:_time|Time|At)?|date)["']?\s*[:：=]\s*["']?(\d{4}[-/.年]\d{1,2}[-/.月]\d{1,2}(?:日)?(?:\s+\d{1,2}:\d{2})?)/i,
    /(\d{4}[-/.年]\d{1,2}[-/.月]\d{1,2}(?:日)?(?:\s+\d{1,2}:\d{2})?)/,
  ];
  for (const pattern of patterns) {
    const match = String(source || "").match(pattern);
    if (match) return normalizePublishDateServer(match[1]);
  }
  return "";
}

function normalizePublishDateServer(value) {
  const raw = String(value || "").trim().replace(/年|月/g, "-").replace(/日/g, "").replace(/\//g, "-").replace(/\./g, "-");
  const match = raw.match(/(\d{4})-(\d{1,2})-(\d{1,2})(.*)?/);
  if (!match) return raw;
  return `${match[1]}-${match[2].padStart(2, "0")}-${match[3].padStart(2, "0")}${match[4] || ""}`.trim();
}

function extractScriptDataText(html) {
  const chunks = [];
  const scriptPattern = /<script[^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = scriptPattern.exec(html)) && chunks.join(" ").length < 400000) {
    const content = match[1] || "";
    if (/(liked|like|collect|comment|note|interact|engage|点赞|收藏|评论)/i.test(content)) {
      chunks.push(content.replace(/\\u([\dA-Fa-f]{4})/g, (_, code) => String.fromCharCode(parseInt(code, 16))));
    }
  }
  return chunks.join(" ");
}

function findMetricValue(source, label) {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const numberPattern = "([0-9][0-9,.]*\\s*(?:万|千|k|K|w|W)?)";
  const patterns = [
    new RegExp(`["']?${escaped}["']?\\s*[:：=]\\s*["']?${numberPattern}`, "i"),
    new RegExp(`["']?${escaped}["']?\\s*[:：=]\\s*["']([^"']*${numberPattern}[^"']*)["']`, "i"),
    new RegExp(`${escaped}.{0,18}?${numberPattern}`, "i"),
    new RegExp(`${numberPattern}.{0,8}?${escaped}`, "i"),
  ];
  for (const pattern of patterns) {
    const match = source.match(pattern);
    const parsed = parseMetricNumber(match?.[2] || match?.[1]);
    if (parsed !== "") return parsed;
  }
  return "";
}

function parseMetricNumber(value) {
  const raw = String(value || "").trim().replace(/,/g, "");
  if (!raw) return "";
  const number = Number(raw.replace(/[万千kKwW]/g, ""));
  if (!Number.isFinite(number)) return "";
  if (/[万wW]/.test(raw)) return String(Math.round(number * 10000));
  if (/[千kK]/.test(raw)) return String(Math.round(number * 1000));
  return String(Math.round(number));
}

function decodeHtml(text) {
  return String(text || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function clearUploadFiles() {
  const rootPath = path.resolve(uploadDir);
  for (const item of fs.readdirSync(rootPath, { withFileTypes: true })) {
    const filePath = path.resolve(rootPath, item.name);
    if (!filePath.startsWith(rootPath + path.sep)) throw new Error("非法文件路径");
    if (item.isDirectory()) fs.rmSync(filePath, { recursive: true, force: true });
    else if (item.isFile()) fs.unlinkSync(filePath);
  }
  fs.mkdirSync(caseUploadDir, { recursive: true });
}

function asArray(value) {
  if (Array.isArray(value)) return value.map(String);
  if (!value) return [];
  return [String(value)];
}

async function testModel(settings = {}) {
  const mergedSettings = {
    model: settings.model || "glm-5.2",
    baseUrl: settings.baseUrl || "https://open.bigmodel.cn/api/paas/v4",
    endpoint: settings.endpoint || "/chat/completions",
    secretEnv: settings.secretEnv || "BIGMODEL_API_KEY",
    provider: settings.provider || "智谱 BigModel",
    temperature: settings.temperature || "0.3",
    maxTokens: "4096",
  };
  const result = await generateWithBigModel({
    settings: mergedSettings,
    generation: {
      pipeline: "keyword",
      platform: "小红书",
      note: "只测试连接，输出一条简短内容。",
    },
    source: {
      keyword: "系统窗",
      question: "系统窗和普通窗差别在哪里？",
      column: "配置解释",
      contentType: "泛知识",
    },
  });
  return { ok: true, sampleTitle: result.drafts?.[0]?.title || "连接成功", usage: result.usage };
}

function normalizeUsage(usage) {
  if (!usage || typeof usage !== "object") return null;
  const input = Number(usage.prompt_tokens ?? usage.input_tokens ?? usage.promptTokens ?? 0);
  const output = Number(usage.completion_tokens ?? usage.output_tokens ?? usage.completionTokens ?? 0);
  const total = Number(usage.total_tokens ?? usage.totalTokens ?? input + output);
  if (!input && !output && !total) return null;
  return {
    promptTokens: input,
    completionTokens: output,
    totalTokens: total || input + output,
  };
}

function addUsage(current, next) {
  if (!current && !next) return null;
  return {
    promptTokens: Number(current?.promptTokens || 0) + Number(next?.promptTokens || 0),
    completionTokens: Number(current?.completionTokens || 0) + Number(next?.completionTokens || 0),
    totalTokens: Number(current?.totalTokens || 0) + Number(next?.totalTokens || 0),
  };
}

function buildUserPrompt(payload) {
  return JSON.stringify(
    {
      task: "为乐宅.Life内容工厂生成平台草稿",
      output_schema: {
        drafts: [
          {
            platform: "小红书/抖音/视频号/公众号",
            title: "标题",
            contentType: "真实案例或泛知识",
            source: "来源编号或关键词",
            score: "0-100数字",
            tags: "平台标签或话题",
            status: "待审核",
            auditStatus: "待审核/需修改/已确认",
            publishStatus: "不可发布/未发布/已发布",
            confirm: "需人工确认项",
            visualAdvice: "封面或修图建议",
            imagePlan: "带入图片分析后的用图和修图方案",
            coverPlan: "封面裁剪、安全区和标题建议",
            selectedAssetIds: ["使用到的素材 ID"],
            body: "正文或脚本",
          },
        ],
      },
      brand_rules: [
        "真实、克制、有现场判断",
        "重点看现场条件、安装收口、配置解释、可落地",
        "如果 source.imageAnalyses 存在，必须把图片用途、公开风险、打码建议、裁剪方案和美化边界写入 imagePlan/coverPlan",
        "图片美化不能改变门窗颜色、玻璃质感、缝隙、五金、轨道、收口等真实交付细节",
        "结尾使用低压力咨询入口：发户型图或现场图，先判断方案能不能落地",
      ],
      generation: payload.generation,
      source: payload.source,
      note: payload.generation?.note || "",
    },
    null,
    2
  );
}

function parseModelContent(content) {
  const trimmed = content.trim();
  try {
    const parsed = parseModelJson(trimmed, "内容生成");
    if (!Array.isArray(parsed.drafts)) throw new Error("缺少 drafts 数组");
    return {
      drafts: parsed.drafts.map((draft, index) => ({
        id: `draft-${Date.now()}-${index}`,
        platform: String(draft.platform || "小红书"),
        title: String(draft.title || "待补标题"),
        contentType: String(draft.contentType || "真实案例"),
        source: String(draft.source || "模型生成"),
        score: String(draft.score || "80"),
        tags: String(draft.tags || ""),
        status: String(draft.auditStatus || draft.status || "待审核"),
        auditStatus: String(draft.auditStatus || draft.status || "待审核"),
        publishStatus: String((draft.auditStatus || draft.status) === "已确认" ? draft.publishStatus || "未发布" : "不可发布"),
        confirm: String(draft.confirm || "现场细节需人工确认。"),
        visualAdvice: String(draft.visualAdvice || "使用真实完工图，标题避开门窗关键细节。"),
        imagePlan: String(draft.imagePlan || ""),
        coverPlan: String(draft.coverPlan || ""),
        selectedAssetIds: Array.isArray(draft.selectedAssetIds) ? draft.selectedAssetIds.map(String) : [],
        body: String(draft.body || ""),
      })),
    };
  } catch (error) {
    throw new Error(`模型输出格式不符合要求：${error.message}`);
  }
}

function extractJsonObject(content) {
  let jsonText = String(content)
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```$/i, "")
    .trim();
  if (!jsonText.startsWith("{")) {
    const start = jsonText.indexOf("{");
    const end = jsonText.lastIndexOf("}");
    if (start >= 0 && end > start) jsonText = jsonText.slice(start, end + 1);
  }
  return jsonText;
}

function parseModelJson(content, context = "模型输出") {
  const jsonText = extractJsonObject(content);
  try {
    return JSON.parse(jsonText);
  } catch (firstError) {
    const repaired = repairJsonObjectText(jsonText);
    try {
      return JSON.parse(repaired);
    } catch {
      throw new Error(`${context}不是完整 JSON：${firstError.message}`);
    }
  }
}

function repairJsonObjectText(value) {
  let text = String(value || "").trim();
  const start = text.indexOf("{");
  if (start > 0) text = text.slice(start);
  text = text.replace(/,\s*([}\]])/g, "$1");
  text = escapeControlCharactersInJsonStrings(text);
  text = closeOpenJsonString(text);
  text = closeJsonBrackets(text);
  return text;
}

function escapeControlCharactersInJsonStrings(text) {
  let output = "";
  let inString = false;
  let escaped = false;
  for (const char of String(text || "")) {
    if (escaped) {
      output += char;
      escaped = false;
      continue;
    }
    if (char === "\\") {
      output += char;
      escaped = true;
      continue;
    }
    if (char === '"') {
      inString = !inString;
      output += char;
      continue;
    }
    if (inString && char === "\n") {
      output += "\\n";
      continue;
    }
    if (inString && char === "\r") continue;
    if (inString && char === "\t") {
      output += "\\t";
      continue;
    }
    output += char;
  }
  return output;
}

function closeOpenJsonString(text) {
  let inString = false;
  let escaped = false;
  for (const char of text) {
    if (escaped) {
      escaped = false;
      continue;
    }
    if (char === "\\") {
      escaped = true;
      continue;
    }
    if (char === '"') inString = !inString;
  }
  return inString ? `${text}"` : text;
}

function closeJsonBrackets(text) {
  const stack = [];
  let inString = false;
  let escaped = false;
  for (const char of text) {
    if (escaped) {
      escaped = false;
      continue;
    }
    if (char === "\\") {
      escaped = true;
      continue;
    }
    if (char === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (char === "{") stack.push("}");
    else if (char === "[") stack.push("]");
    else if ((char === "}" || char === "]") && stack[stack.length - 1] === char) stack.pop();
  }
  return text + stack.reverse().join("");
}

function serveStatic(req, res) {
  const requestPath = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname);
  const relative = requestPath === "/" ? "index.html" : requestPath === "/login" ? "login.html" : requestPath.slice(1);
  const rootFiles = new Set(["index.html", "app.js", "login.html", "styles.css"]);
  let filePath;

  if (relative.startsWith("uploads/")) {
    const uploadRelative = relative.slice("uploads/".length);
    filePath = path.resolve(uploadDir, uploadRelative);
    if (!filePath.startsWith(uploadDir + path.sep)) {
      res.writeHead(403);
      res.end("Forbidden");
      return;
    }
  } else if (rootFiles.has(relative)) {
    filePath = path.resolve(root, relative);
  } else {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }
  fs.readFile(filePath, (error, data) => {
    if (error) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    res.writeHead(200, { "Content-Type": mimeTypes[path.extname(filePath)] || "application/octet-stream" });
    res.end(data);
  });
}

function sendJson(res, status, payload) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

function cleanBaseUrl(value) {
  return String(value).replace(/\/+$/, "");
}

function safeErrorText(text) {
  let output = String(text || "");
  for (const key of allowedSecretEnvNames) {
    const value = process.env[key];
    if (value) output = output.split(value).join("[redacted]");
  }
  return output.slice(0, 500);
}
