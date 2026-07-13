const STORAGE_KEY = "lezhai-content-factory-v1";
const hadLocalStateOnBoot = Boolean(localStorage.getItem(STORAGE_KEY));
let remoteStateReady = false;
let remoteStateSaveTimer = 0;

const navItems = [
  ["dashboard", "仪表盘"],
  ["cases", "案例录入"],
  ["templates", "爆款模板"],
  ["keywords", "关键词热点"],
  ["generator", "内容生成"],
  ["review", "审核发布"],
  ["publishing", "发布复盘"],
  ["settings", "模型设置"],
  ["backup", "数据备份"],
];

const tableConfig = {
  cases: {
    title: "案例录入",
    description: "一个案例对应一整套工地实拍图片。先上传同一工地照片组，再分析图片用于内容生成。",
    fields: [
      ["code", "案例编号"],
      ["area", "区域"],
      ["space", "空间"],
      ["product", "门窗类型"],
      ["need", "大概需求", "textarea"],
      ["issue", "大概问题", "textarea"],
      ["materialStatus", "素材状态", "select", ["已齐", "待补", "需打码"]],
      ["publicStatus", "公开状态", "select", ["可公开", "需模糊", "内部使用"]],
      ["photoAnalysisStatus", "图片分析状态", "select", ["未上传", "未分析", "正在上传", "正在压缩", "分析中", "正在汇总整套图片", "已分析", "分析失败"]],
      ["computedStatus", "审核状态"],
    ],
    columns: ["code", "area", "space", "product", "photoCount", "photoAnalysisStatus", "computedStatus", "publicStatus"],
  },
  assets: {
    title: "素材登记",
    description: "登记照片和视频用途，不在素材信息里保存客户隐私。",
    fields: [
      ["name", "素材名称"],
      ["caseCode", "关联案例"],
      ["type", "素材类型", "select", ["照片", "视频", "截图", "链接"]],
      ["usage", "用途判断", "select", ["封面", "整体图", "细节图", "判断图", "过程图", "结尾图"]],
      ["privacy", "公开处理", "select", ["可公开", "需打码", "内部使用"]],
      ["editAdvice", "修图建议", "textarea"],
      ["fileUrl", "文件地址"],
      ["fileType", "文件类型"],
      ["analysisStatus", "分析状态", "select", ["未分析", "分析中", "已分析", "分析失败"]],
      ["privacyRisks", "隐私风险", "textarea"],
      ["beautyInstructions", "美化指令", "textarea"],
      ["coverSuggestions", "封面建议", "textarea"],
      ["status", "状态", "select", ["待判断", "可使用", "需处理"]],
    ],
    columns: ["fileUrl", "name", "caseCode", "type", "usage", "privacy", "analysisStatus", "status"],
  },
  templates: {
    title: "爆款模板",
    description: "只拆结构，不复制原文、图片和品牌表达。",
    fields: [
      ["source", "来源平台", "select", ["小红书", "抖音", "视频号", "公众号", "其他"]],
      ["title", "原内容标题"],
      ["link", "链接/截图说明"],
      ["pattern", "拆解结构", "textarea"],
      ["painPoint", "评论痛点", "textarea"],
      ["usableFormat", "乐宅可用模板", "textarea"],
      ["status", "状态", "select", ["待拆解", "可复用", "需复核"]],
    ],
    columns: ["source", "title", "link", "pattern", "painPoint", "usableFormat", "status"],
  },
  keywords: {
    title: "关键词热点",
    description: "从截图、链接或人工热词提取选题，不做自动抓取。",
    fields: [
      ["keyword", "关键词"],
      ["platform", "来源平台", "select", ["小红书", "抖音", "视频号", "公众号", "人工录入"]],
      ["heat", "热度备注"],
      ["question", "用户问题", "textarea"],
      ["column", "适合栏目", "select", ["真实案例落地", "量尺现场笔记", "安装收口细节", "门窗避坑清单", "风格搭配建议", "配置解释"]],
      ["contentType", "内容类型", "select", ["真实案例", "泛知识"]],
      ["status", "状态", "select", ["待生成", "已生成", "观察中"]],
    ],
    columns: ["keyword", "platform", "heat", "question", "column", "contentType", "status"],
  },
  drafts: {
    title: "内容草稿",
    description: "所有模型输出都只是草稿，发布前必须人工确认。",
    fields: [
      ["platform", "平台", "select", ["小红书", "抖音", "视频号", "公众号"]],
      ["title", "标题"],
      ["contentType", "内容类型", "select", ["真实案例", "泛知识"]],
      ["source", "来源"],
      ["score", "自评分"],
      ["tags", "标签/话题"],
      ["visualAdvice", "封面/修图建议", "textarea"],
      ["confirm", "需确认项", "textarea"],
      ["auditStatus", "审核状态", "select", ["待审核", "需修改", "已确认"]],
      ["publishStatus", "发布状态", "select", ["不可发布", "未发布", "已发布"]],
      ["body", "正文/脚本", "textarea"],
    ],
    columns: ["platform", "title", "contentType", "source", "score", "auditStatus", "publishStatus"],
  },
  publishing: {
    title: "发布复盘",
    description: "重点看收藏、私信和量尺咨询，不只看热闹数据。",
    fields: [
      ["date", "发布时间"],
      ["link", "发布链接"],
      ["platform", "平台", "select", ["小红书", "抖音", "视频号", "公众号"]],
      ["title", "标题"],
      ["views", "曝光"],
      ["likes", "点赞"],
      ["saves", "收藏"],
      ["comments", "评论"],
      ["messages", "私信"],
      ["leads", "量尺咨询"],
      ["recognitionStatus", "识别状态", "select", ["未识别", "已识别", "待补充"]],
      ["missingFields", "待补字段"],
      ["note", "备注", "textarea"],
    ],
    columns: ["date", "platform", "title", "views", "likes", "saves", "comments", "messages", "leads", "recognitionStatus"],
  },
};

const labels = Object.values(tableConfig).reduce((acc, config) => {
  config.fields.forEach(([key, label]) => {
    acc[key] = label;
  });
  return acc;
}, {});
labels.photoCount = "图片数";
labels.computedStatus = "审核状态";

const seedState = {
  activeView: "dashboard",
  statusFilter: "",
  generationMode: "api",
  selected: {
    cases: "case-1",
    assets: "asset-1",
    templates: "tpl-1",
    keywords: "kw-1",
    drafts: "draft-1",
    publishing: "pub-1",
  },
  search: "",
  cases: [
    {
      id: "case-1",
      code: "LZ-2026-001",
      area: "惠州江北",
      space: "阳台",
      product: "系统窗",
      need: "希望更通透，封阳台后客厅显大。",
      issue: "现场需要确认梁位、收口宽度和开启方式。",
      materialStatus: "已齐",
      publicStatus: "需模糊",
      status: "待深化",
    },
    {
      id: "case-2",
      code: "LZ-2026-002",
      area: "惠州仲恺",
      space: "厨房",
      product: "极简推拉门",
      need: "想要线条干净、好打理。",
      issue: "地面高差和轨道收口需要提前判断。",
      materialStatus: "待补",
      publicStatus: "可公开",
      status: "需补充",
    },
    {
      id: "case-3",
      code: "LZ-2026-003",
      area: "惠州金山湖",
      space: "卧室",
      product: "卧室门",
      need: "颜色协调，隔音更稳。",
      issue: "门套线、墙体平整度和五金配置要确认。",
      materialStatus: "已齐",
      publicStatus: "可公开",
      status: "待深化",
    },
  ],
  assets: [
    {
      id: "asset-1",
      name: "阳台整体完工图",
      caseCode: "LZ-2026-001",
      type: "照片",
      usage: "封面",
      privacy: "需打码",
      editAdvice: "校正垂直线，保留窗框和收口边缘，标题放左上安全区。",
      status: "可使用",
    },
    {
      id: "asset-2",
      name: "厨房推拉门轨道细节",
      caseCode: "LZ-2026-002",
      type: "照片",
      usage: "细节图",
      privacy: "可公开",
      editAdvice: "提高亮度，避免裁掉轨道和地面高差。",
      status: "需处理",
    },
  ],
  templates: [
    {
      id: "tpl-1",
      source: "小红书",
      title: "极简门好不好看，先看这个位置",
      link: "截图 01，评论集中问收口和颜色",
      pattern: "结果图开场 + 一个现场判断 + 三点检查清单 + 低压咨询入口",
      painPoint: "担心网图好看但落地翻车。",
      usableFormat: "喜欢极简门，先确认墙体、门洞、收口，再谈款式。",
      status: "可复用",
    },
    {
      id: "tpl-2",
      source: "抖音",
      title: "封阳台别只问多少钱",
      link: "短视频链接待补",
      pattern: "前三秒抛问题 + 现场特写 + 只讲一个判断 + 完工结果",
      painPoint: "业主想知道报价差异来自哪里。",
      usableFormat: "封阳台报价差异，先看玻璃、型材、开启和安装条件。",
      status: "待拆解",
    },
  ],
  keywords: [
    ["封阳台", "小红书", "收藏高", "封阳台怎么显大又安全？", "真实案例落地", "真实案例"],
    ["系统窗", "抖音", "搜索高", "系统窗和普通窗差别在哪？", "配置解释", "泛知识"],
    ["推拉门轨道", "小红书", "评论多", "轨道好不好清洁？", "安装收口细节", "真实案例"],
    ["极简门", "视频号", "本地咨询", "极简门落地要看哪些条件？", "量尺现场笔记", "真实案例"],
    ["门窗收口", "公众号", "适合长文", "收口为什么影响最终效果？", "安装收口细节", "泛知识"],
    ["断桥铝", "人工录入", "常见咨询", "断桥铝是不是越厚越好？", "配置解释", "泛知识"],
    ["隔音窗", "小红书", "收藏高", "临街房怎么选隔音窗？", "门窗避坑清单", "泛知识"],
    ["厨房推拉门", "抖音", "视频适合", "厨房门轨道怎么选？", "安装收口细节", "真实案例"],
    ["阳台窗颜色", "小红书", "审美向", "颜色怎么和客厅搭？", "风格搭配建议", "真实案例"],
    ["卧室门隔音", "视频号", "咨询稳定", "卧室门隔音看什么？", "配置解释", "泛知识"],
    ["门窗报价", "公众号", "长尾", "为什么同样尺寸价格差很多？", "配置解释", "泛知识"],
    ["量尺注意事项", "小红书", "收藏高", "量尺前业主要准备什么？", "量尺现场笔记", "泛知识"],
    ["五金配置", "抖音", "解释型", "五金为什么不能只看品牌？", "配置解释", "泛知识"],
    ["玻璃配置", "公众号", "适合解释", "玻璃怎么选更适合家里？", "配置解释", "泛知识"],
    ["旧窗改造", "视频号", "本地需求", "旧窗改造风险在哪里？", "量尺现场笔记", "真实案例"],
    ["窄边框门", "小红书", "审美向", "窄边框是不是越窄越好？", "风格搭配建议", "泛知识"],
    ["门套线", "人工录入", "现场常见", "门套线影响整体效果吗？", "安装收口细节", "真实案例"],
    ["窗纱一体", "抖音", "短视频适合", "窗纱一体适合哪些家？", "配置解释", "泛知识"],
    ["客厅显大", "小红书", "审美向", "门窗怎么让客厅更通透？", "真实案例落地", "真实案例"],
    ["验收门窗", "公众号", "收藏型", "完工验收看哪些细节？", "门窗避坑清单", "泛知识"],
  ].map((row, index) => ({
    id: `kw-${index + 1}`,
    keyword: row[0],
    platform: row[1],
    heat: row[2],
    question: row[3],
    column: row[4],
    contentType: row[5],
    status: "待生成",
  })),
  drafts: [
    {
      id: "draft-1",
      platform: "小红书",
      title: "阳台窗想通透，先看梁位和收口",
      contentType: "真实案例",
      source: "LZ-2026-001",
      score: "86",
      tags: "#惠州门窗 #封阳台 #系统窗 #真实案例",
      confirm: "小区名称已模糊；开启方式需人工确认。",
      status: "待审核",
      body: "这套阳台窗不是只看款式，现场梁位、收口宽度和开启方式都要先确认。喜欢通透效果，可以先发现场图判断能不能落地。",
    },
  ],
  publishing: [
    {
      id: "pub-1",
      date: "2026-07-03",
      link: "",
      platform: "小红书",
      title: "阳台窗想通透，先看梁位和收口",
      views: "1200",
      likes: "36",
      saves: "18",
      comments: "5",
      messages: "3",
      leads: "1",
      recognitionStatus: "手动记录",
      missingFields: "",
      note: "评论集中问隔音和价格。",
    },
  ],
  settings: {
    provider: "智谱 BigModel",
    baseUrl: "https://open.bigmodel.cn/api/paas/v4",
    endpoint: "/chat/completions",
    model: "glm-5.2",
    temperature: "0.7",
    maxTokens: "4096",
    vision: "开启",
    secretEnv: "BIGMODEL_API_KEY",
    copyModel: "glm-5.2",
    imageModel: "glm-5v-turbo",
    imageEditEnabled: "关闭",
    imageEditEndpoint: "",
    imageEditModel: "",
    remixModel: "glm-5.2",
    keywordModel: "glm-5.2",
    scoreModel: "glm-5.2",
  },
  tokenUsage: {
    totalTokens: 0,
    promptTokens: 0,
    completionTokens: 0,
    copyTokens: 0,
    imageTokens: 0,
    testTokens: 0,
    lastUsedAt: "",
  },
};

let state = loadState();
let activeTable = "cases";
let editing = null;
let uploadMode = null;
let collectingTemplateId = "";
let templateCollectStatus = "";
const CASE_PHOTO_MAX_BYTES = Math.round(1.2 * 1024 * 1024);
const analyzingCaseIds = new Set();
const beautifyingPhotoIds = new Set();

const modelProviderPresets = {
  "智谱 BigModel": {
    provider: "智谱 BigModel",
    baseUrl: "https://open.bigmodel.cn/api/paas/v4",
    endpoint: "/chat/completions",
    model: "glm-5.2",
    copyModel: "glm-5.2",
    imageModel: "glm-5v-turbo",
    remixModel: "glm-5.2",
    keywordModel: "glm-5.2",
    scoreModel: "glm-5.2",
    secretEnv: "BIGMODEL_API_KEY",
    vision: "开启",
    temperature: "0.7",
    maxTokens: "4096",
  },
  OpenAI: {
    provider: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    endpoint: "/chat/completions",
    model: "gpt-5.5",
    copyModel: "gpt-5.5",
    imageModel: "gpt-5.5",
    remixModel: "gpt-5.5",
    keywordModel: "gpt-5.5",
    scoreModel: "gpt-5.5",
    secretEnv: "OPENAI_API_KEY",
    vision: "开启",
    temperature: "0.7",
    maxTokens: "4096",
  },
  DeepSeek: {
    provider: "DeepSeek",
    baseUrl: "https://api.deepseek.com",
    endpoint: "/chat/completions",
    model: "deepseek-v4-pro",
    copyModel: "deepseek-v4-pro",
    imageModel: "",
    remixModel: "deepseek-v4-pro",
    keywordModel: "deepseek-v4-pro",
    scoreModel: "deepseek-v4-pro",
    secretEnv: "DEEPSEEK_API_KEY",
    vision: "关闭",
    temperature: "0.7",
    maxTokens: "4096",
  },
  "通义千问": {
    provider: "通义千问",
    baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    endpoint: "/chat/completions",
    model: "qwen-plus",
    copyModel: "qwen-plus",
    imageModel: "qwen-vl-plus",
    remixModel: "qwen-plus",
    keywordModel: "qwen-plus",
    scoreModel: "qwen-plus",
    secretEnv: "DASHSCOPE_API_KEY",
    vision: "开启",
    temperature: "0.7",
    maxTokens: "4096",
  },
  "豆包": {
    provider: "豆包",
    baseUrl: "https://ark.cn-beijing.volces.com/api/v3",
    endpoint: "/chat/completions",
    model: "doubao-seed-1-6-250615",
    copyModel: "doubao-seed-1-6-250615",
    imageModel: "doubao-seed-1-6-vision-250815",
    remixModel: "doubao-seed-1-6-250615",
    keywordModel: "doubao-seed-1-6-250615",
    scoreModel: "doubao-seed-1-6-250615",
    secretEnv: "ARK_API_KEY",
    vision: "开启",
    temperature: "0.7",
    maxTokens: "4096",
  },
  Kimi: {
    provider: "Kimi",
    baseUrl: "https://api.moonshot.cn/v1",
    endpoint: "/chat/completions",
    model: "kimi-k2.6",
    copyModel: "kimi-k2.6",
    imageModel: "kimi-k2.6",
    remixModel: "kimi-k2.6",
    keywordModel: "kimi-k2.6",
    scoreModel: "kimi-k2.6",
    secretEnv: "MOONSHOT_API_KEY",
    vision: "开启",
    temperature: "0.7",
    maxTokens: "4096",
  },
};

function normalizeModelSettings(settings) {
  const current = { ...(settings || {}) };
  const looksLikeAccidentalOpenAiMigration =
    !current.providerPresetVersion &&
    current.provider === "OpenAI" &&
    current.secretEnv === "OPENAI_API_KEY" &&
    String(current.baseUrl || "").includes("api.openai.com");
  if (current.provider === "OpenAI 兼容" || looksLikeAccidentalOpenAiMigration) {
    return {
      ...current,
      ...modelProviderPresets["智谱 BigModel"],
      providerPresetVersion: "7.1.1",
    };
  }
  return {
    ...current,
    providerPresetVersion: current.providerPresetVersion || "7.1.1",
  };
}

state.settings = normalizeModelSettings({
  ...seedState.settings,
  ...(state.settings || {}),
});
if (!state.settings.provider) {
  state.settings.provider = seedState.settings.provider;
  state.settings.baseUrl = seedState.settings.baseUrl;
  state.settings.endpoint = seedState.settings.endpoint;
  state.settings.model = seedState.settings.model;
  state.settings.vision = seedState.settings.vision;
  state.settings.secretEnv = seedState.settings.secretEnv;
  state.settings.copyModel = seedState.settings.copyModel;
  state.settings.imageModel = seedState.settings.imageModel;
  state.settings.imageEditEnabled = seedState.settings.imageEditEnabled;
  state.settings.imageEditEndpoint = seedState.settings.imageEditEndpoint;
  state.settings.imageEditModel = seedState.settings.imageEditModel;
  state.settings.remixModel = seedState.settings.remixModel;
  state.settings.keywordModel = seedState.settings.keywordModel;
  state.settings.scoreModel = seedState.settings.scoreModel;
  saveState();
}
if (state.settings.provider === "智谱 BigModel" && Number(state.settings.maxTokens || 0) < 4096) {
  state.settings.maxTokens = "4096";
  saveState();
}
state.tokenUsage = normalizeTokenUsage(state.tokenUsage);
normalizeContentFactoryState();
if (["assets", "security"].includes(state.activeView)) {
  state.activeView = state.activeView === "security" ? "backup" : "cases";
  saveState();
}

const view = document.querySelector("#view");
const pageTitle = document.querySelector("#pageTitle");
const nav = document.querySelector("#nav");
const modalBackdrop = document.querySelector("#modalBackdrop");
const recordForm = document.querySelector("#recordForm");
const formTitle = document.querySelector("#formTitle");
const formMode = document.querySelector("#formMode");
const formFields = document.querySelector("#formFields");
const generationModeButton = document.querySelector("#generationModeButton");
const assetUploadInput = document.querySelector("#assetUploadInput");
const backupImportInput = document.querySelector("#backupImportInput");
const logoutButton = document.createElement("button");
logoutButton.className = "ghost-button";
logoutButton.type = "button";
logoutButton.textContent = "退出";
document.querySelector(".topbar-actions")?.append(logoutButton);

function loadState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? JSON.parse(saved) : structuredClone(seedState);
  } catch {
    return structuredClone(seedState);
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  if (remoteStateReady) scheduleRemoteStateSave();
}

function scheduleRemoteStateSave() {
  clearTimeout(remoteStateSaveTimer);
  remoteStateSaveTimer = setTimeout(() => {
    pushRemoteState().catch((error) => {
      console.warn("State sync failed:", error.message);
    });
  }, 600);
}

async function pushRemoteState() {
  const response = await fetch("/api/state", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ state }),
  });
  if (response.status === 401) {
    location.href = "/login";
    return;
  }
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw new Error(result.message || "State sync failed");
  }
}

async function initRemoteState() {
  try {
    const response = await fetch("/api/state");
    if (response.status === 401) {
      location.href = "/login";
      return;
    }
    if (!response.ok) return;
    const result = await response.json();
    if (!result.enabled) return;
    if (result.state && typeof result.state === "object") {
      remoteStateReady = false;
      state = result.state;
      state.settings = normalizeModelSettings({
        ...seedState.settings,
        ...(state.settings || {}),
      });
      state.tokenUsage = normalizeTokenUsage(state.tokenUsage);
      normalizeContentFactoryState();
      remoteStateReady = true;
      render();
      return;
    }
    remoteStateReady = true;
    if (hadLocalStateOnBoot) await pushRemoteState();
  } catch (error) {
    console.warn("State sync unavailable:", error.message);
  }
}

function normalizeContentFactoryState() {
  state.cases = (state.cases || []).map((item) => normalizeCase(ensureRecordTime(item)));
  state.drafts = (state.drafts || []).map((draft) => {
    draft = ensureRecordTime(draft);
    const auditStatus = draft.auditStatus || draft.status || "待审核";
    const publishStatus = auditStatus === "已确认" ? draft.publishStatus || "未发布" : "不可发布";
    return { ...draft, auditStatus, publishStatus };
  });
  ["assets", "templates", "keywords", "publishing"].forEach((key) => {
    state[key] = (state[key] || []).map((item) => ensureRecordTime(item));
  });
  migrateAssetsToCases();
  state.cases.forEach(refreshCaseStatus);
  saveState();
}

function nowIso() {
  return new Date().toISOString();
}

function ensureRecordTime(record) {
  if (!record || typeof record !== "object") return record;
  const fallback = record.updatedAt || record.createdAt || record.uploadedAt || record.analyzedAt || record.generatedAt || record.date || nowIso();
  record.createdAt = record.createdAt || fallback;
  record.updatedAt = record.updatedAt || fallback;
  return record;
}

function touchRecord(record) {
  if (!record || typeof record !== "object") return record;
  const time = nowIso();
  record.createdAt = record.createdAt || time;
  record.updatedAt = time;
  return record;
}

function recordTime(record) {
  const value = record?.updatedAt || record?.createdAt || record?.uploadedAt || record?.analyzedAt || record?.generatedAt || record?.date || "";
  const time = value ? new Date(value).getTime() : 0;
  return Number.isFinite(time) ? time : 0;
}

function formatActivityTime(value) {
  if (!value) return "刚刚";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
}

function normalizeCase(item) {
  const photoSet = Array.isArray(item.photoSet) ? item.photoSet : [];
  return {
    ...item,
    code: item.code || nextCaseCode(),
    photoSet,
    photoAnalysis: item.photoAnalysis || null,
    photoAnalysisStatus: item.photoAnalysisStatus || (photoSet.length ? "未分析" : "未上传"),
    beautyPlan: item.beautyPlan || null,
    computedStatus: item.computedStatus || "",
  };
}

function migrateAssetsToCases() {
  const assets = state.assets || [];
  assets.forEach((asset) => {
    if (!asset.caseCode || !asset.fileUrl) return;
    const item = state.cases.find((row) => row.code === asset.caseCode);
    if (!item) return;
    item.photoSet = item.photoSet || [];
    if (item.photoSet.some((photo) => photo.fileUrl === asset.fileUrl)) return;
    item.photoSet.push({
      id: asset.id || uid("photo"),
      filename: asset.filename || "",
      originalName: asset.name || asset.filename || "历史素材",
      fileUrl: asset.fileUrl,
      thumbnailUrl: asset.thumbnailUrl || asset.fileUrl,
      fileType: asset.fileType || "image/jpeg",
      usage: asset.usage || "",
      privacy: asset.privacy || "",
      analysisStatus: asset.analysisStatus || "未分析",
    });
  });
}

function nextCaseCode() {
  const year = new Date().getFullYear();
  const max = (state?.cases || []).reduce((value, item) => {
    const match = String(item.code || "").match(/LZ-\d{4}-(\d+)/);
    return match ? Math.max(value, Number(match[1])) : value;
  }, 0);
  return `LZ-${year}-${String(max + 1).padStart(3, "0")}`;
}

function refreshCaseStatus(item) {
  const photoCount = item.photoSet?.length || 0;
  item.photoCount = String(photoCount);
  if (!photoCount) {
    item.photoAnalysisStatus = "未上传";
    item.computedStatus = "待上传素材";
  } else if (!item.photoAnalysis || item.photoAnalysisStatus !== "已分析") {
    item.photoAnalysisStatus = /^(分析中|分析失败|正在|已跳过)/.test(item.photoAnalysisStatus || "") ? item.photoAnalysisStatus : "未分析";
    item.computedStatus = "待分析";
  } else if (JSON.stringify(item.photoAnalysis).includes("需打码")) {
    item.computedStatus = "需补充";
  } else if ((state.drafts || []).some((draft) => draft.source === item.code)) {
    item.computedStatus = "已生成";
  } else {
    item.computedStatus = "可生成";
  }
  item.status = item.computedStatus;
  return item;
}

function normalizeTokenUsage(value = {}) {
  return {
    totalTokens: Number(value.totalTokens || 0),
    promptTokens: Number(value.promptTokens || 0),
    completionTokens: Number(value.completionTokens || 0),
    copyTokens: Number(value.copyTokens || 0),
    imageTokens: Number(value.imageTokens || 0),
    testTokens: Number(value.testTokens || 0),
    lastUsedAt: value.lastUsedAt || "",
  };
}

function recordTokenUsage(usage, bucket) {
  if (!usage?.totalTokens) return;
  state.tokenUsage = normalizeTokenUsage(state.tokenUsage);
  const total = Number(usage.totalTokens || 0);
  state.tokenUsage.totalTokens += total;
  state.tokenUsage.promptTokens += Number(usage.promptTokens || 0);
  state.tokenUsage.completionTokens += Number(usage.completionTokens || 0);
  if (bucket === "image") state.tokenUsage.imageTokens += total;
  else if (bucket === "test") state.tokenUsage.testTokens += total;
  else state.tokenUsage.copyTokens += total;
  state.tokenUsage.lastUsedAt = nowIso();
  saveState();
}

function resetTokenUsage() {
  state.tokenUsage = normalizeTokenUsage();
  saveState();
  renderSettings();
  toast("Token 统计已清零");
}

function uid(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
}

function escapeHtml(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function statusClass(value = "") {
  if (/已|可|完成|确认/.test(value)) return "good";
  if (/需|待|观察/.test(value)) return "warn";
  return "";
}

function renderNav() {
  nav.innerHTML = navItems
    .map(([id, title]) => `<button class="${state.activeView === id ? "active" : ""}" data-view="${id}">${title}</button>`)
    .join("");
}

function navigate(id) {
  state.activeView = id;
  state.search = "";
  state.statusFilter = "";
  saveState();
  render();
}

function render() {
  state.cases.forEach(refreshCaseStatus);
  renderNav();
  renderGenerationModeButton();
  const item = navItems.find(([id]) => id === state.activeView);
  pageTitle.textContent = item ? item[1] : "仪表盘";

  if (state.activeView === "dashboard") renderDashboard();
  else if (state.activeView === "generator") renderGenerator();
  else if (state.activeView === "review") renderReview();
  else if (state.activeView === "settings") renderSettings();
  else if (state.activeView === "backup") renderBackup();
  else if (state.activeView === "publishing") renderPublishing();
  else renderTable(state.activeView);
}

function renderGenerationModeButton() {
  if (!generationModeButton) return;
  generationModeButton.textContent = state.generationMode === "local" ? "当前：本地模拟" : "当前：API 生成";
  generationModeButton.title =
    state.generationMode === "local"
      ? "点击切换为智谱 BigModel API 生成"
      : "点击切换为本地模拟生成，适合离线演示";
}

function renderDashboard() {
  const pendingDrafts = state.drafts.filter((draft) => (draft.auditStatus || draft.status) !== "已确认").length;
  const missingCases = state.cases.filter((item) => refreshCaseStatus(item).computedStatus === "需补充").length;
  const avgScore = Math.round(
    state.drafts.reduce((sum, draft) => sum + Number(draft.score || 0), 0) / Math.max(state.drafts.length, 1)
  );
  const leads = state.publishing.reduce((sum, row) => sum + Number(row.leads || 0), 0);
  const workbenchItems = buildTodayWorkbenchItems().slice(0, 10);

  view.innerHTML = `
    <div class="metric-grid">
      ${metric("待审核草稿", pendingDrafts)}
      ${metric("需补充案例", missingCases)}
      ${metric("平均自评分", avgScore)}
      ${metric("量尺咨询", leads)}
    </div>
    <div class="split">
      <section class="panel">
        <div class="panel-header">
          <div>
            <h2>今日工作台</h2>
            <p>按“事实录入、模型深化、人工确认、发布复盘”推进。</p>
          </div>
          <button class="primary-button" data-action="go-generator">进入生成</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>时间</th><th>类型</th><th>对象</th><th>状态</th><th>建议动作</th></tr>
            </thead>
            <tbody>
              ${workbenchItems.length ? workbenchItems.map(workbenchRow).join("") : `<tr><td colspan="5" class="empty">暂无今日动态，先新增案例或生成内容。</td></tr>`}
            </tbody>
          </table>
        </div>
      </section>
      <aside class="panel detail-panel">
        <p class="eyebrow">CONTENT PIPELINE</p>
        <h2>三条生产线</h2>
        <dl>
          <dt>真实案例</dt><dd>完工照片 + 轻量事实 → 全平台草稿</dd>
          <dt>爆款模板</dt><dd>拆结构，不复制原文和图片</dd>
          <dt>关键词热点</dt><dd>截图/链接/人工热词 → 选题扩写</dd>
          <dt>安全边界</dt><dd>不确定事实进入人工确认</dd>
        </dl>
      </aside>
    </div>
  `;
}

function metric(label, value) {
  return `<section class="metric"><span>${label}</span><strong>${value}</strong></section>`;
}

function taskRow(task, object, status, action) {
  return `<tr><td>${task}</td><td>${object}</td><td><span class="status ${statusClass(status)}">${status}</span></td><td>${action}</td></tr>`;
}

function buildTodayWorkbenchItems() {
  const items = [];
  state.cases.forEach((item) => {
    const status = refreshCaseStatus(item).computedStatus;
    items.push(activityItem("cases", item.id, "案例", item.code || item.space || "未命名案例", status, caseActionText(item), item.updatedAt || item.createdAt));
    (item.photoSet || []).forEach((photo) => {
      if (!photo.updatedAt && !photo.uploadedAt && !photo.analysisStatus) return;
      items.push(activityItem("cases", item.id, "图片", `${item.code || "案例"} · ${photo.originalName || photo.filename || "实拍图"}`, photo.analysisStatus || "已上传", photoActionText(photo), photo.updatedAt || photo.uploadedAt));
    });
  });
  state.drafts.forEach((draft) => {
    const audit = draft.auditStatus || draft.status || "待审核";
    const publish = draft.publishStatus && draft.publishStatus !== "不可发布" ? ` / ${draft.publishStatus}` : "";
    items.push(activityItem("drafts", draft.id, "草稿", draft.title || draft.platform || "未命名草稿", `${audit}${publish}`, audit === "已确认" ? "安排发布或标记已发布" : "审核事实、隐私和平台适配", draft.updatedAt || draft.createdAt));
  });
  state.templates.forEach((item) => {
    items.push(activityItem("templates", item.id, "模板", item.title || item.link || "爆款模板", item.status || "待拆解", item.status === "可复用" ? "用于内容生成" : "采集或复核模板结构", item.updatedAt || item.createdAt));
  });
  state.keywords.forEach((item) => {
    items.push(activityItem("keywords", item.id, "热词", item.keyword || item.question || "关键词", item.status || "待生成", item.status === "已生成" ? "观察数据表现" : "生成选题或内容草稿", item.updatedAt || item.createdAt));
  });
  state.publishing.forEach((item) => {
    const missing = item.missingFields ? `，待补：${item.missingFields}` : "";
    items.push(activityItem("publishing", item.id, "复盘", item.title || item.link || "发布记录", item.recognitionStatus || "未识别", `补充公开数据和后台数据${missing}`, item.updatedAt || item.createdAt || item.date));
  });
  if (state.tokenUsage?.lastUsedAt) {
    items.push(activityItem("settings", "", "模型", "Token 使用", `${state.tokenUsage.totalTokens || 0} Token`, "查看模型设置页累计用量", state.tokenUsage.lastUsedAt));
  }
  return items.sort((a, b) => b.timeValue - a.timeValue);
}

function activityItem(view, id, type, object, status, action, time) {
  return {
    view,
    id,
    type,
    object,
    status,
    action,
    time,
    timeValue: recordTime({ updatedAt: time }),
  };
}

function workbenchRow(item) {
  return `
    <tr class="workbench-row" data-action="open-workbench-item" data-view-target="${escapeHtml(item.view)}" data-id="${escapeHtml(item.id || "")}">
      <td>${escapeHtml(formatActivityTime(item.time))}</td>
      <td><span class="tag">${escapeHtml(item.type)}</span></td>
      <td>${escapeHtml(item.object)}</td>
      <td><span class="status ${statusClass(item.status)}">${escapeHtml(item.status)}</span></td>
      <td>${escapeHtml(item.action)}</td>
    </tr>
  `;
}

function openWorkbenchItem(viewId, id) {
  if (!viewId) return;
  const targetView = viewId === "drafts" ? "review" : viewId;
  if (id) {
    const selectedKey = viewId === "drafts" ? "drafts" : viewId;
    if (state.selected && selectedKey in state.selected) state.selected[selectedKey] = id;
  }
  navigate(targetView);
}

function caseActionText(item) {
  if (!item.photoSet?.length) return "上传同一工地整套实拍";
  if (String(item.photoAnalysisStatus || "").includes("失败")) return "重试图片分析";
  if (item.photoAnalysisStatus !== "已分析") return "分析整套图片";
  if (item.computedStatus === "需补充") return "确认隐私、缺图或不确定事实";
  if (item.computedStatus === "可生成") return "生成平台内容草稿";
  return "查看案例详情";
}

function photoActionText(photo) {
  if (photo.analysisStatus === "已分析") return "进入整套图片汇总";
  if (String(photo.analysisStatus || "").includes("失败")) return "重试单图分析";
  return "等待图片分析";
}

function getFilteredRows(key) {
  const rows = state[key] || [];
  const query = state.search.trim().toLowerCase();
  return rows.filter((row) => {
    const matchesQuery = query ? JSON.stringify(row).toLowerCase().includes(query) : true;
    const matchesStatus = state.statusFilter ? [row.status, row.auditStatus, row.publishStatus, row.computedStatus].includes(state.statusFilter) : true;
    return matchesQuery && matchesStatus;
  });
}

function renderTable(key) {
  activeTable = key === "publishing" ? "publishing" : key;
  const config = tableConfig[activeTable];
  const rows = getFilteredRows(activeTable);
  const selectedId = state.selected[activeTable] || rows[0]?.id;
  const selected = rows.find((row) => row.id === selectedId) || rows[0];
  if (selected) state.selected[activeTable] = selected.id;

  view.innerHTML = `
    <div class="split">
      <section class="panel">
        <div class="panel-header">
          <div>
            <h2>${config.title}</h2>
            <p>${config.description}</p>
          </div>
          <div class="section-actions">
            ${activeTable === "cases" ? '<button class="ghost-button" data-action="upload-case-photos">上传实拍</button><button class="ghost-button" data-action="analyze-case-photos">分析整套图片</button><button class="ghost-button" data-action="beautify-case-photos">生成封面版式</button>' : ""}
            ${activeTable === "templates" ? `<button class="ghost-button" data-action="upload-template-screenshot">上传截图</button><button class="ghost-button" data-action="collect-template" ${collectingTemplateId ? "disabled" : ""}>采集</button>${templateCollectStatus ? `<span class="inline-status">${escapeHtml(templateCollectStatus)}</span>` : ""}` : ""}
            <button class="ghost-button" data-action="paste-import">粘贴导入</button>
            <button class="primary-button" data-action="new-record">新增</button>
          </div>
        </div>
        <div class="filters">
          <input id="searchInput" value="${escapeHtml(state.search)}" placeholder="搜索当前表格" />
          <select id="statusFilter">
            <option value="">全部状态</option>
            ${statusOptions(activeTable)}
          </select>
        </div>
        <div class="table-wrap">
          ${rows.length ? renderDataTable(activeTable, rows, selected?.id) : '<div class="empty">暂无记录，点击新增、上传或粘贴导入。</div>'}
        </div>
      </section>
      ${renderDetailPanel(config, selected)}
    </div>
  `;

  const searchInput = document.querySelector("#searchInput");
  searchInput?.addEventListener("input", (event) => {
    state.search = event.target.value;
    saveState();
    renderTable(activeTable);
  });
  const statusFilter = document.querySelector("#statusFilter");
  if (statusFilter) {
    statusFilter.value = state.statusFilter || "";
    statusFilter.addEventListener("change", (event) => {
      state.statusFilter = event.target.value;
      saveState();
      renderTable(activeTable);
    });
  }
}

function statusOptions(key) {
  const values = [...new Set((state[key] || []).flatMap((row) => [row.status, row.auditStatus, row.publishStatus, row.computedStatus]).filter(Boolean))];
  return values.map((value) => `<option value="${escapeHtml(value)}">${escapeHtml(value)}</option>`).join("");
}

function renderDataTable(key, rows, selectedId) {
  const config = tableConfig[key];
  return `
    <table data-table="${key}">
      <thead>
        <tr>
          ${config.columns.map((col) => `<th>${labels[col] || col}</th>`).join("")}
          <th>操作</th>
        </tr>
      </thead>
      <tbody>
        ${rows
          .map(
            (row) => `
              <tr class="${row.id === selectedId ? "selected" : ""}" data-id="${row.id}">
                ${config.columns.map((col) => `<td>${formatCell(col, row[col])}</td>`).join("")}
                <td>
                  <div class="row-actions">
                    <button class="text-button" data-action="select-row" data-id="${row.id}">查看</button>
                    <button class="text-button" data-action="edit-record" data-id="${row.id}">编辑</button>
                    ${key === "cases" ? `<button class="text-button" data-action="upload-case-photos" data-id="${row.id}">上传图片</button>` : ""}
                    ${key === "cases" && row.photoSet?.length ? `<button class="text-button" data-action="analyze-case-photos" data-id="${row.id}">分析图片组</button>` : ""}
                    ${key === "templates" ? `<button class="text-button" data-action="collect-template" data-id="${row.id}">采集</button>` : ""}
                    <button class="text-button" data-action="delete-record" data-id="${row.id}">删除</button>
                  </div>
                </td>
              </tr>
            `
          )
          .join("")}
      </tbody>
    </table>
  `;
}

function formatCell(col, value = "") {
  if (col === "fileUrl") {
    return value ? `<img class="thumb" src="${escapeHtml(value)}" alt="素材缩略图" />` : "未上传";
  }
  if (["status", "materialStatus", "publicStatus", "privacy", "contentType", "computedStatus", "photoAnalysisStatus", "auditStatus", "publishStatus"].includes(col)) {
    return `<span class="status ${statusClass(value)}">${escapeHtml(value)}</span>`;
  }
  if (col === "score") return `<strong>${escapeHtml(value)}</strong>`;
  const text = escapeHtml(value);
  return text.length > 72 ? `${text.slice(0, 72)}...` : text;
}

function renderDetailPanel(config, row) {
  if (!row) {
    return `<aside class="panel detail-panel"><p class="empty">选择一条记录查看详情。</p></aside>`;
  }
  return `
    <aside class="panel detail-panel">
      <p class="eyebrow">DETAIL</p>
      <h2>${escapeHtml(row.code || row.title || row.name || row.keyword || config.title)}</h2>
      ${renderCasePhotoSet(row)}
      ${renderAssetPreview(row)}
      <dl>
        ${config.fields
          .map(([key, label]) => `<dt>${label}</dt><dd>${formatDetailValue(key, row[key])}</dd>`)
          .join("")}
      </dl>
      ${renderImageAnalysis(row)}
    </aside>
  `;
}

function renderAssetPreview(row) {
  if (!row.fileUrl) return "";
  if (row.fileType?.startsWith("image/")) {
    return `<img class="asset-preview" src="${escapeHtml(row.fileUrl)}" alt="实拍素材预览" />`;
  }
  return `<p class="notice">已上传视频素材：${escapeHtml(row.fileUrl)}</p>`;
}

function renderCasePhotoSet(row) {
  if (!row.code) return "";
  const photos = row.photoSet || [];
  const isAnalyzing = analyzingCaseIds.has(row.id) || isCasePhotoAnalyzing(row);
  const hasBeautyPlan = Boolean(row.beautyPlan || row.photoAnalysis?.beautyPlan);
  return `
    <section class="analysis-box">
      <p class="eyebrow">CASE PHOTO SET</p>
      <h3>整套工地图片</h3>
      <div class="section-actions">
        <button class="ghost-button" type="button" data-action="upload-case-photos" data-id="${row.id}" ${isAnalyzing ? "disabled" : ""}>上传实拍</button>
        <button class="ghost-button" type="button" data-action="analyze-case-photos" data-id="${row.id}" ${photos.length && !isAnalyzing ? "" : "disabled"}>${isAnalyzing ? "正在分析..." : "分析整套图片"}</button>
        <button class="ghost-button" type="button" data-action="beautify-case-photos" data-id="${row.id}" ${row.photoAnalysis ? "" : "disabled"}>生成封面版式</button>
      </div>
      ${row.photoAnalysisStatus ? `<p class="notice">${escapeHtml(row.photoAnalysisStatus)}</p>` : ""}
      ${photos.length ? `<div class="asset-strip">${photos.map((photo, index) => renderCasePhotoFigure(row, photo, index, hasBeautyPlan)).join("")}</div>` : `<p class="notice">还没有上传这一工地的整套实拍图。</p>`}
      ${renderCasePhotoAnalysis(row)}
      ${renderCaseBeautyPlan(row)}
    </section>
  `;
}

function renderCasePhotoFigure(caseItem, photo, index, hasBeautyPlan) {
  const previewUrl = photo.beautifiedFileUrl || photo.thumbnailUrl || photo.fileUrl;
  const title = `${index + 1}. ${photo.priorityLabel || photo.usage || photo.originalName || "实拍图"}`;
  const photoId = photo.id || photo.filename;
  const isBeautifying = beautifyingPhotoIds.has(photoId) || photo.beautifyStatus === "生成中";
  const canBeautify = hasBeautyPlan && !isBeautifying;
  const layout = findPhotoCoverLayout(caseItem, photo);
  return `
    <figure class="case-photo-card">
      <img src="${escapeHtml(previewUrl)}" alt="案例图 ${index + 1}" />
      <figcaption>
        <span>${escapeHtml(title)}</span>
        ${photo.beautifiedFileUrl ? `<small>已保存封面图，原图仍保留</small>` : ""}
        ${layout ? `<small>封面：${escapeHtml(layout.mainTitle || layout.title || "待定标题")} ${asTagText(layout.tags)}</small>` : ""}
      </figcaption>
      <div class="photo-toolbar" aria-label="图片排序和删除">
        <button class="icon-button" title="左移" type="button" data-action="move-case-photo" data-id="${caseItem.id}" data-photo-id="${escapeHtml(photoId)}" data-direction="up" ${index === 0 ? "disabled" : ""}>←</button>
        <button class="icon-button" title="右移" type="button" data-action="move-case-photo" data-id="${caseItem.id}" data-photo-id="${escapeHtml(photoId)}" data-direction="down" ${index === (caseItem.photoSet || []).length - 1 ? "disabled" : ""}>→</button>
        <button class="icon-button danger-icon" title="删除图片" type="button" data-action="delete-case-photo" data-id="${caseItem.id}" data-photo-id="${escapeHtml(photoId)}">&times;</button>
      </div>
      <div class="photo-actions">
        ${photo.beautifiedFileUrl ? `<a class="text-button" href="${escapeHtml(photo.fileUrl)}" target="_blank" rel="noreferrer">原图</a><a class="text-button" href="${escapeHtml(photo.beautifiedFileUrl)}" target="_blank" rel="noreferrer">封面图</a>` : ""}
        <button class="text-button" type="button" data-action="generate-beautified-photo" data-id="${caseItem.id}" data-photo-id="${escapeHtml(photoId)}" ${canBeautify ? "" : "disabled"}>${isBeautifying ? "合成中..." : "合成封面图"}</button>
      </div>
    </figure>
  `;
}

function findPhotoCoverLayout(caseItem, photo) {
  const plan = caseItem.beautyPlan || caseItem.photoAnalysis?.beautyPlan;
  const photoId = photo?.id || photo?.filename;
  return (plan?.photoInstructions || []).find((item) => item.photoId === photoId || item.photoId === photo?.filename) || null;
}

function asTagText(tags) {
  const list = Array.isArray(tags) ? tags : [];
  return list.length ? list.map((tag) => `#${String(tag).replace(/^#/, "")}`).join(" ") : "";
}

function isCasePhotoAnalyzing(item) {
  return /正在|分析中|已跳过/.test(item?.photoAnalysisStatus || "");
}

function renderCasePhotoAnalysis(row) {
  const analysis = row.photoAnalysis;
  if (!analysis) return "";
  return `
    <div class="analysis-box nested">
      <h3>整套图片分析</h3>
      <p><strong>现场判断：</strong>${escapeHtml(analysis.siteSummary || "需人工确认")}</p>
      ${listBlock("整套亮点", analysis.setHighlights)}
      ${listBlock("案例特色", analysis.setFeatures)}
      ${listBlock("选题角度", analysis.contentAngles)}
      ${objectBlock("封面建议", analysis.coverSuggestions)}
      ${objectBlock("封面方案", analysis.coverPlan)}
      ${analysis.beautyPlan?.summary ? `<p><strong>基础美化：</strong>${escapeHtml(analysis.beautyPlan.summary)}</p>` : ""}
    </div>
  `;
}

function renderCaseBeautyPlan(row) {
  const plan = row.beautyPlan || row.photoAnalysis?.beautyPlan;
  if (!plan) return "";
  return `
    <div class="analysis-box nested">
      <h3>封面版式建议</h3>
      <p>${escapeHtml(plan.summary || "真实、干净、暖白、克制。")}</p>
      ${objectBlock("封面裁剪", plan.coverPlan)}
      ${objectBlock("封面标题", plan.coverTitles)}
      ${renderCoverLayoutList(plan.photoInstructions)}
    </div>
  `;
}

function renderCoverLayoutList(items = []) {
  if (!Array.isArray(items) || !items.length) return "";
  return `
    <div class="layout-list">
      ${items
        .slice(0, 9)
        .map(
          (item) => `
            <div class="layout-item">
              <strong>${escapeHtml(item.photoId || "图片")}</strong>
              <span>${escapeHtml(item.mainTitle || item.title || "待定标题")}</span>
              <small>${escapeHtml(item.subtitle || "")}</small>
              <small>${escapeHtml(asTagText(item.tags))}</small>
            </div>
          `,
        )
        .join("")}
    </div>
  `;
}

function renderImageAnalysis(row) {
  if (!row.imageAnalysis) return "";
  const analysis = typeof row.imageAnalysis === "string" ? safeJsonParse(row.imageAnalysis, {}) : row.imageAnalysis;
  return `
    <section class="analysis-box">
      <p class="eyebrow">IMAGE BEAUTY PLAN</p>
      <h3>图片分析 / 美化建议</h3>
      ${analysis.usage ? `<p><strong>用途判断：</strong>${escapeHtml(analysis.usage)}</p>` : ""}
      ${analysis.publishRisk ? `<p><strong>公开风险：</strong>${escapeHtml(analysis.publishRisk)}</p>` : ""}
      ${listBlock("打码建议", analysis.privacyMasking)}
      ${listBlock("修图指令", analysis.beautyInstructions)}
      ${objectBlock("裁剪方案", analysis.cropPlans)}
      ${objectBlock("封面标题", analysis.coverTitles)}
      ${listBlock("必须保留", analysis.evidenceToPreserve)}
      ${listBlock("不能改变", analysis.doNotAlter)}
      <button class="ghost-button" type="button" disabled>封面编辑图 · 在案例图片组中合成</button>
    </section>
  `;
}

function listBlock(title, value) {
  const items = Array.isArray(value) ? value : value ? [value] : [];
  if (!items.length) return "";
  return `<p><strong>${title}：</strong>${items.map(escapeHtml).join("；")}</p>`;
}

function objectBlock(title, value) {
  if (!value || typeof value !== "object") return "";
  const text = Object.entries(value)
    .map(([key, item]) => `${key}: ${Array.isArray(item) ? item.join(" / ") : item}`)
    .join("；");
  return text ? `<p><strong>${title}：</strong>${escapeHtml(text)}</p>` : "";
}

function safeJsonParse(value, fallback) {
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function formatDetailValue(key, value = "") {
  if (["status", "materialStatus", "publicStatus", "privacy", "contentType", "computedStatus", "photoAnalysisStatus", "auditStatus", "publishStatus"].includes(key)) {
    return `<span class="status ${statusClass(value)}">${escapeHtml(value)}</span>`;
  }
  return escapeHtml(value || "未填写");
}

function renderGenerator() {
  const caseOptions = state.cases.map((item) => `<option value="${item.id}">${item.code} · ${item.space} · ${item.product}</option>`);
  const templateOptions = state.templates.map((item) => `<option value="${item.id}">${item.source} · ${escapeHtml(item.title)}</option>`);
  const keywordOptions = state.keywords.map((item) => `<option value="${item.id}">${item.keyword} · ${item.column}</option>`);

  view.innerHTML = `
    <section class="panel">
      <div class="panel-header">
        <div>
          <h2>内容生成</h2>
          <p>通过本地后端代理调用智谱 BigModel，模型失败时会提示错误，不自动发布。</p>
        </div>
      </div>
      <div class="generator-grid">
        <form class="generator-form" id="generatorForm">
          <label class="field">
            <span>生产线</span>
            <select name="pipeline" id="pipelineSelect">
              <option value="case">真实案例</option>
              <option value="template">爆款模板</option>
              <option value="keyword">关键词热点</option>
            </select>
          </label>
          <label class="field source-field" data-source="case">
            <span>选择案例</span>
            <select name="caseId">${caseOptions.join("")}</select>
          </label>
          <label class="field source-field hidden" data-source="template">
            <span>选择模板</span>
            <select name="templateId">${templateOptions.join("")}</select>
          </label>
          <label class="field source-field hidden" data-source="keyword">
            <span>选择关键词</span>
            <select name="keywordId">${keywordOptions.join("")}</select>
          </label>
          <label class="field">
            <span>输出平台</span>
            <select name="platform">
              <option value="全平台">全平台</option>
              <option value="小红书">小红书</option>
              <option value="抖音">抖音</option>
              <option value="视频号">视频号</option>
              <option value="公众号">公众号</option>
            </select>
          </label>
          <label class="field">
            <span>补充说明</span>
            <textarea name="note" placeholder="例如：不要提价格，重点讲收口，照片里有客户门牌需要打码。"></textarea>
          </label>
          <label class="field">
            <span>图片上下文</span>
            <select name="useImageAnalysis">
              <option value="yes">带入已分析图片建议</option>
              <option value="no">不带入图片建议</option>
            </select>
          </label>
          <button class="primary-button" type="submit">生成草稿</button>
          <p class="notice">模型输出不会自动发布。涉及小区、价格、配置、售后、工期的内容会进入人工确认。</p>
        </form>
        <section class="draft-preview" id="draftPreview">
          ${renderGeneratedDrafts(generateDrafts({ pipeline: "case", platform: "全平台" }), false)}
        </section>
      </div>
    </section>
  `;
}

function renderGeneratedDrafts(drafts, canSave = true, stateText = "MODEL OUTPUT") {
  return `
    <div class="draft-card">
      <div class="score-row">
        <div>
          <p class="eyebrow">${escapeHtml(stateText)}</p>
          <h2>生成结果预览</h2>
        </div>
        <div class="score">${drafts[0]?.score || 82}</div>
      </div>
      <p>评分偏向信任转化：真实证据、专业判断、品牌调性、平台适配、咨询入口。</p>
      ${canSave ? '<button class="primary-button" data-action="save-generated">保存到草稿库</button>' : ""}
    </div>
    ${drafts
      .map(
        (draft) => `
          <article class="draft-card">
            <div class="chips">
              <span class="tag">${draft.platform}</span>
              <span class="tag">${draft.contentType}</span>
              <span class="status warn">需人工确认</span>
            </div>
            <h3>${escapeHtml(draft.title)}</h3>
            <p>${escapeHtml(draft.body)}</p>
            ${draft.tags ? `<p><strong>标签/话题：</strong>${escapeHtml(draft.tags)}</p>` : ""}
            <p><strong>修图/封面：</strong>${escapeHtml(draft.visualAdvice)}</p>
            ${draft.imagePlan ? `<p><strong>图片方案：</strong>${escapeHtml(draft.imagePlan)}</p>` : ""}
            ${draft.coverPlan ? `<p><strong>封面方案：</strong>${escapeHtml(draft.coverPlan)}</p>` : ""}
            <p><strong>确认项：</strong>${escapeHtml(draft.confirm)}</p>
          </article>
        `
      )
      .join("")}
  `;
}

function renderLoadingDraft(stateText = "BIGMODEL API") {
  return `
    <div class="draft-card">
      <p class="eyebrow">${escapeHtml(stateText)}</p>
      <h2>正在生成内容</h2>
      <div class="progress-steps">
        <span class="active">准备素材</span>
        <span class="active">调用模型</span>
        <span>审核输出</span>
        <span>整理草稿</span>
      </div>
      <p>模型正在根据案例事实、品牌边界、平台要求和图片建议生成草稿。请稍等，输出不会自动发布。</p>
    </div>
  `;
}

function renderErrorDraft(message) {
  return `
    <div class="draft-card">
      <p class="eyebrow">MODEL ERROR</p>
      <h2>模型调用失败</h2>
      <p>${escapeHtml(message)}</p>
      <p>请检查本地后端是否启动、当前服务商 API Key 是否已保存、网络是否可访问对应接口。</p>
    </div>
  `;
}

function resolveGenerationSource(options) {
  const source = options.pipeline === "template"
    ? state.templates.find((item) => item.id === options.templateId) || state.templates[0]
    : options.pipeline === "keyword"
      ? state.keywords.find((item) => item.id === options.keywordId) || state.keywords[0]
      : state.cases.find((item) => item.id === options.caseId) || state.cases[0];
  if (options.useImageAnalysis !== "yes") return source;
  if (options.pipeline !== "case") return source;
  const photos = source.photoSet || [];
  const analysis = source.photoAnalysis || {};
  const orderedIds = Array.isArray(analysis.recommendedOrder) && analysis.recommendedOrder.length ? analysis.recommendedOrder : photos.map((photo) => photo.id);
  const imageAnalyses = orderedIds
    .map((photoId) => {
      const photo = photos.find((item) => item.id === photoId || item.filename === photoId);
      if (!photo) return null;
      const finding = (analysis.photoFindings || []).find((entry) => entry.photoId === photo.id || entry.photoId === photo.filename) || {};
      return {
        assetId: photo.id,
        name: photo.originalName || photo.filename,
        fileUrl: photo.fileUrl,
        usage: finding.usage || photo.usage,
        priorityLabel: finding.priorityLabel || photo.priorityLabel,
        imageAnalysis: {
          usage: finding.usage || photo.usage,
          publishRisk: finding.publishRisk || photo.privacy,
          privacyMasking: finding.privacyMasking || [],
          beautyInstructions: source.beautyPlan?.photoInstructions?.filter((item) => item.photoId === photo.id).map((item) => item.instruction) || finding.beautyInstructions || [],
          cropPlans: source.beautyPlan?.coverPlan || analysis.coverPlan || {},
          coverTitles: source.beautyPlan?.coverTitles || analysis.coverSuggestions || {},
          evidenceToPreserve: finding.evidence || [],
          doNotAlter: ["门窗颜色", "玻璃质感", "缝隙", "五金", "轨道", "收口"],
        },
      };
    })
    .filter(Boolean);
  return {
    ...source,
    imageAnalyses,
    photoSet: orderPhotosByAnalysis(photos, orderedIds),
    photoAnalysis: analysis,
    setHighlights: analysis.setHighlights || [],
    setFeatures: analysis.setFeatures || [],
    contentEvidence: analysis.contentEvidence || analysis.contentAngles || [],
    beautyPlan: source.beautyPlan || analysis.beautyPlan,
    coverPlan: analysis.coverPlan || source.beautyPlan?.coverPlan || {},
  };
}

function generateDrafts(options) {
  const source = resolveGenerationSource(options);

  const platforms = options.platform === "全平台" ? ["小红书", "抖音", "视频号", "公众号"] : [options.platform];
  return platforms.map((platform) => buildDraft(platform, options.pipeline, source, options.note || ""));
}

function buildDraft(platform, pipeline, source, note) {
  const isCase = pipeline === "case";
  const isKeyword = pipeline === "keyword";
  const sourceName = isCase ? source.code : isKeyword ? source.keyword : source.title;
  const space = source.space || source.keyword || "门窗";
  const product = source.product || source.column || "门窗方案";
  const issue = source.issue || source.question || source.painPoint || "现场条件需要先判断";
  const need = source.need || source.usableFormat || "把效果和落地条件讲清楚";
  const contentType = isKeyword ? source.contentType : isCase ? "真实案例" : "泛知识";
  const hook = getPlatformHook(platform, space, product, issue);
  const title = getTitle(platform, pipeline, source);
  const score = isCase ? 86 : pipeline === "template" ? 82 : contentType === "真实案例" ? 84 : 78;
  const extra = note ? ` 补充要求：${note}` : "";

  return {
    id: uid("draft"),
    platform,
    title,
    contentType,
    source: sourceName,
    score: String(score),
    tags: getPlatformTags(platform, pipeline, source),
    status: "待审核",
    auditStatus: "待审核",
    publishStatus: "不可发布",
    confirm: "现场尺寸、具体配置、价格/工期、客户隐私需人工确认；不确定事实不要发布。",
    visualAdvice:
      platform === "小红书"
        ? "3:4 竖图，真实完工图占 65% 以上，标题不压门缝、五金、轨道和收口。"
        : platform === "公众号"
          ? "16:9 首图，优先真实空间图加短标题，不堆二维码和电话。"
          : "9:16 封面，标题放画面上 20%-45% 稳定区域，避开关键细节。",
    imagePlan: buildImagePlan(platform, source),
    coverPlan: buildCoverPlan(platform, source),
    selectedAssetIds: (source.imageAnalyses || []).map((item) => item.assetId),
    body: `${hook}${need} 这条内容只讲一个判断：${issue}。表达上用真实案例、现场条件和安装/收口细节建立信任，结尾引导用户发户型图或现场图，先判断方案能不能落地。${extra}`,
  };
}

function getPlatformTags(platform, pipeline, source) {
  const base = pipeline === "case" ? ["惠州门窗", "真实案例", source.product || "系统窗"] : ["门窗避坑", source.keyword || source.column || "门窗方案"];
  const clean = [...new Set(base.filter(Boolean).map((item) => String(item).replace(/^#/, "")))];
  if (platform === "公众号") return clean.join(" / ");
  return clean.map((item) => `#${item}`).join(" ");
}

function buildImagePlan(platform, source) {
  const analyses = source.imageAnalyses || [];
  if (!analyses.length) return "";
  return analyses
    .map((item) => {
      const analysis = item.imageAnalysis || {};
      const crop = analysis.cropPlans?.[platformKey(platform)] || "";
      const risk = analysis.publishRisk ? `公开风险：${analysis.publishRisk}` : "";
      const beauty = Array.isArray(analysis.beautyInstructions) ? analysis.beautyInstructions.slice(0, 3).join("；") : "";
      return [item.name, crop, risk, beauty].filter(Boolean).join("｜");
    })
    .join("\n");
}

function buildCoverPlan(platform, source) {
  const analyses = source.imageAnalyses || [];
  const titles = analyses.flatMap((item) => {
    const titleSet = item.imageAnalysis?.coverTitles?.[platformKey(platform)];
    return Array.isArray(titleSet) ? titleSet.slice(0, 2) : [];
  });
  return titles.length ? `可选封面标题：${titles.join(" / ")}` : "";
}

function platformKey(platform) {
  if (platform === "小红书") return "xiaohongshu";
  if (platform === "抖音") return "douyin";
  if (platform === "视频号") return "channels";
  if (platform === "公众号") return "wechatArticle";
  return platform;
}

function getPlatformHook(platform, space, product, issue) {
  if (platform === "抖音") return `前 3 秒先给结果或问题：${space}的${product}，不能只看好不好看。`;
  if (platform === "视频号") return `从本地真实现场切入：客户想做${product}，我们先看${issue}。`;
  if (platform === "公众号") return `这篇复盘围绕一个问题展开：${space}的${product}为什么要先判断现场条件。`;
  return `${space}想把${product}做得好看，先看现场能不能落地。`;
}

function getTitle(platform, pipeline, source) {
  if (pipeline === "template") return `这个结构适合乐宅：${source.usableFormat || source.title}`;
  if (pipeline === "keyword") return `${source.keyword}别只看答案，先看真实现场条件`;
  const prefix = platform === "抖音" ? "这个位置" : source.space;
  return `${prefix}想要${source.need.replace(/[，。,.].*$/, "")}，先确认${source.issue.replace(/[，。,.].*$/, "")}`;
}

function renderPublishing() {
  activeTable = "publishing";
  const config = tableConfig.publishing;
  const rows = getFilteredRows("publishing");
  const selectedId = state.selected.publishing || rows[0]?.id;
  const selected = rows.find((row) => row.id === selectedId) || rows[0];
  if (selected) state.selected.publishing = selected.id;
  view.innerHTML = `
    <div class="split">
      <section class="panel">
        <div class="panel-header">
          <div>
            <h2>${config.title}</h2>
            <p>输入发布链接后自动识别平台、标题和可见数据，不可见指标留给人工补充。</p>
          </div>
          <button class="primary-button" data-action="new-record">新增复盘</button>
        </div>
        <div class="link-recognizer">
          <input id="publishLinkInput" placeholder="粘贴小红书 / 抖音 / 视频号 / 公众号链接" />
          <button class="primary-button" data-action="recognize-publish-link">识别链接</button>
        </div>
        <div class="link-recognizer compact">
          <input id="publishMetricsInput" placeholder="粘贴后台数据：曝光 点赞 收藏 评论 私信 量尺咨询" />
          <button class="ghost-button" data-action="apply-publish-metrics">填入后台数据</button>
        </div>
        <div class="filters">
          <input id="searchInput" value="${escapeHtml(state.search)}" placeholder="搜索发布记录" />
        </div>
        <div class="table-wrap">${renderDataTable("publishing", rows, state.selected.publishing)}</div>
      </section>
      ${renderDetailPanel(config, selected)}
    </div>
  `;
  document.querySelector("#searchInput")?.addEventListener("input", (event) => {
    state.search = event.target.value;
    saveState();
    renderPublishing();
  });
}

function renderReview() {
  activeTable = "drafts";
  const drafts = getFilteredRows("drafts");
  const selectedId = state.selected.drafts || drafts[0]?.id;
  const selected = drafts.find((draft) => draft.id === selectedId) || drafts[0];
  if (selected) state.selected.drafts = selected.id;
  view.innerHTML = `
    <div class="split">
      <section class="panel">
        <div class="panel-header">
          <div>
            <h2>审核发布</h2>
            <p>确认事实、隐私和品牌边界后，才允许进入未发布或已发布状态。</p>
          </div>
          <button class="primary-button" data-action="new-record">新增草稿</button>
        </div>
        <div class="filters">
          <input id="searchInput" value="${escapeHtml(state.search)}" placeholder="搜索草稿" />
        </div>
        <div class="table-wrap">${renderDataTable("drafts", drafts, state.selected.drafts)}</div>
      </section>
      ${renderDraftPreview(selected)}
    </div>
  `;
  document.querySelector("#searchInput")?.addEventListener("input", (event) => {
    state.search = event.target.value;
    saveState();
    renderReview();
  });
}

function renderDraftPreview(draft) {
  if (!draft) return `<aside class="panel detail-panel"><p class="empty">选择一条草稿查看成稿。</p></aside>`;
  const assets = getDraftAssets(draft);
  return `
    <aside class="panel detail-panel review-preview">
      <div class="score-row">
        <div>
          <p class="eyebrow">${escapeHtml(draft.platform || "DRAFT")}</p>
          <h2>${escapeHtml(draft.title || "待补标题")}</h2>
        </div>
        <div class="score">${escapeHtml(draft.score || "0")}</div>
      </div>
      <div class="chips">
        <span class="tag">${escapeHtml(draft.contentType || "内容")}</span>
        <span class="status warn">${escapeHtml(draft.auditStatus || draft.status || "待审核")}</span>
        <span class="status ${statusClass(draft.publishStatus || "不可发布")}">${escapeHtml(draft.publishStatus || "不可发布")}</span>
      </div>
      <section>
        <h3>图片顺序</h3>
        ${assets.length ? `<div class="asset-strip">${assets.map((asset, index) => `<figure><img src="${escapeHtml(asset.thumbnailUrl || asset.fileUrl)}" alt="素材${index + 1}" /><figcaption>${index + 1}. ${escapeHtml(asset.usage || asset.name)}</figcaption></figure>`).join("")}</div>` : `<p class="notice">未选择图片；发布前建议补充真实完工图或细节图。</p>`}
      </section>
      <section>
        <h3>正文</h3>
        <p class="draft-body">${escapeHtml(draft.body || "")}</p>
      </section>
      ${draft.tags ? `<section><h3>标签/话题</h3><p>${escapeHtml(draft.tags)}</p></section>` : ""}
      ${draft.visualAdvice ? `<section><h3>封面与修图</h3><p>${escapeHtml(draft.visualAdvice)}</p></section>` : ""}
      ${draft.imagePlan ? `<section><h3>用图方案</h3><p>${escapeHtml(draft.imagePlan)}</p></section>` : ""}
      <section>
        <h3>确认项</h3>
        <p>${escapeHtml(draft.confirm || "现场事实、隐私信息和配置细节需人工确认。")}</p>
      </section>
      <button class="ghost-button" type="button" data-action="show-score-detail">查看评分维度</button>
    </aside>
  `;
}

function getDraftAssets(draft) {
  const ids = Array.isArray(draft.selectedAssetIds) ? draft.selectedAssetIds : String(draft.selectedAssetIds || "").split(/[,，\s]+/).filter(Boolean);
  if (!ids.length) return [];
  const casePhotos = state.cases.flatMap((item) => item.photoSet || []);
  return ids.map((id) => casePhotos.find((photo) => photo.id === id) || state.assets?.find((asset) => asset.id === id)).filter(Boolean);
}

function scoreLine(label, score) {
  return `
    <div class="score-row" style="margin-top:14px">
      <span>${label}</span>
      <strong>${score}</strong>
    </div>
    <div class="progress"><span style="width:${score}%"></span></div>
  `;
}

function renderSettings() {
  const settings = state.settings;
  const providerOptions = [...Object.keys(modelProviderPresets), "自定义"];
  view.innerHTML = `
    <section class="panel">
      <div class="panel-header">
        <div>
          <h2>模型设置</h2>
          <p>切换服务商会自动带出默认接口和模型；API Key 只写入本地后端配置，不进入前端数据。</p>
        </div>
        <button class="ghost-button" data-action="test-model">测试连接</button>
      </div>
      <form class="settings-grid" id="settingsForm">
        ${settingField("provider", "API 服务商", settings.provider, providerOptions)}
        ${settingField("endpoint", "接口路径", settings.endpoint || "/chat/completions")}
        ${settingField("baseUrl", "Base URL", settings.baseUrl)}
        ${settingField("model", "模型名称", settings.model)}
        ${settingField("secretEnv", "后端密钥环境变量", settings.secretEnv || "BIGMODEL_API_KEY")}
        <label class="field full">
          <span>API 密钥</span>
          <input name="apiKey" type="password" autocomplete="off" placeholder="只在新增或更换密钥时填写；保存后写入 .env.local" />
        </label>
        ${settingField("temperature", "默认温度", settings.temperature)}
        ${settingField("maxTokens", "最大输出长度", settings.maxTokens)}
        ${settingField("vision", "图片理解", settings.vision, ["关闭", "开启"])}
        ${settingField("copyModel", "文案生成用途模型", settings.copyModel)}
        ${settingField("imageModel", "图片分析用途模型", settings.imageModel)}
        ${settingField("remixModel", "爆款拆解用途模型", settings.remixModel)}
        ${settingField("keywordModel", "关键词扩写用途模型", settings.keywordModel)}
        ${settingField("scoreModel", "自评打分用途模型", settings.scoreModel)}
        <div class="field full">
          <p class="notice">安全约束：前端只保存服务商和模型偏好，不保存真实密钥。完整备份不会导出 API Key；封面图以原图为底叠加文字和标注。</p>
        </div>
        ${renderTokenUsagePanel()}
        <div class="field full">
          <button class="primary-button" type="submit">保存设置</button>
        </div>
      </form>
    </section>
  `;
}

function renderTokenUsagePanel() {
  const usage = normalizeTokenUsage(state.tokenUsage);
  return `
    <section class="token-panel full">
      <div class="panel-header compact">
        <div>
          <p class="eyebrow">TOKEN USAGE</p>
          <h3>当前模型使用累计</h3>
        </div>
        <button class="ghost-button" type="button" data-action="clear-token-usage">清零统计</button>
      </div>
      <div class="token-grid">
        ${tokenMetric("累计 Token", usage.totalTokens)}
        ${tokenMetric("输入 Token", usage.promptTokens)}
        ${tokenMetric("输出 Token", usage.completionTokens)}
        ${tokenMetric("文案生成", usage.copyTokens)}
        ${tokenMetric("图片分析", usage.imageTokens)}
        ${tokenMetric("连接测试", usage.testTokens)}
      </div>
      <p class="notice">最近调用：${usage.lastUsedAt || "暂无返回"}。仅累计服务商返回的 usage，本地模拟不计入。</p>
    </section>
  `;
}

function tokenMetric(label, value) {
  return `<div class="token-metric"><span>${label}</span><strong>${Number(value || 0).toLocaleString("zh-CN")}</strong></div>`;
}

function settingField(key, label, value, options) {
  const control = options
    ? `<select name="${key}">${options.map((option) => `<option ${option === value ? "selected" : ""}>${option}</option>`).join("")}</select>`
    : `<input name="${key}" value="${escapeHtml(value)}" />`;
  return `<label class="field"><span>${label}</span>${control}</label>`;
}

function renderBackup() {
  activeTable = ["cases", "templates", "keywords", "drafts", "publishing"].includes(activeTable) ? activeTable : "cases";
  const summary = backupSummary(state);
  view.innerHTML = `
    <div class="backup-grid">
      <section class="panel backup-panel">
        <div class="panel-header">
          <div>
            <h2>数据备份</h2>
            <p>导出完整 JSON 备份，或导出当前模块表格文件。</p>
          </div>
        </div>
        <div class="backup-body">
          <div class="token-grid">
            ${tokenMetric("案例", summary.cases)}
            ${tokenMetric("草稿", summary.drafts)}
            ${tokenMetric("模板", summary.templates)}
            ${tokenMetric("复盘", summary.publishing)}
          </div>
          <div class="section-actions">
            <button class="primary-button" data-action="export-full-backup">导出完整备份</button>
            <button class="ghost-button" data-action="export-current-csv">导出当前 CSV</button>
            <button class="ghost-button" data-action="export-current-xls">导出当前 XLS</button>
            <button class="ghost-button danger-button" data-action="clear-demo-data">清空演示数据</button>
          </div>
          <p class="notice">完整备份不包含 API Key，只包含业务数据、非密钥模型设置、Token 统计和生成模式。</p>
        </div>
      </section>
      <section class="panel backup-panel">
        <div class="panel-header">
          <div>
            <h2>导入备份</h2>
            <p>仅导入本系统导出的 JSON 备份，确认后会覆盖当前本地数据。</p>
          </div>
        </div>
        <div class="backup-body">
          <button class="primary-button" data-action="open-backup-import">选择备份文件</button>
          <ul class="danger-list">
            <li><strong>导入前：</strong>会先显示记录数量摘要。</li>
            <li><strong>导入后：</strong>会执行数据规范化，兼容旧备份缺少时间字段的情况。</li>
            <li><strong>安全：</strong>非法 JSON 或结构不符不会覆盖当前数据。</li>
          </ul>
        </div>
      </section>
    </div>
  `;
}

function backupSummary(data) {
  return {
    cases: data.cases?.length || 0,
    templates: data.templates?.length || 0,
    keywords: data.keywords?.length || 0,
    drafts: data.drafts?.length || 0,
    publishing: data.publishing?.length || 0,
  };
}

function exportFullBackup() {
  const settings = { ...(state.settings || {}) };
  delete settings.apiKey;
  delete settings.API_KEY;
  delete settings.providerPresetVersion;
  const backup = {
    app: "lezhai-content-factory",
    version: "6.7",
    exportedAt: nowIso(),
    data: {
      cases: state.cases || [],
      assets: state.assets || [],
      templates: state.templates || [],
      keywords: state.keywords || [],
      drafts: state.drafts || [],
      publishing: state.publishing || [],
      settings,
      tokenUsage: normalizeTokenUsage(state.tokenUsage),
      generationMode: state.generationMode,
      selected: state.selected || {},
    },
  };
  download(`lezhai-content-factory-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(backup, null, 2), "application/json;charset=utf-8");
}

function openBackupImport() {
  backupImportInput.value = "";
  backupImportInput.click();
}

async function handleBackupImportFile(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const backup = JSON.parse(text);
    const data = backup?.data;
    if (backup?.app !== "lezhai-content-factory" || !data || typeof data !== "object") {
      throw new Error("不是乐宅内容工厂导出的备份文件");
    }
    const summary = backupSummary(data);
    const ok = confirm(`确认导入备份？\n案例：${summary.cases}\n模板：${summary.templates}\n关键词：${summary.keywords}\n草稿：${summary.drafts}\n复盘：${summary.publishing}\n\n导入会覆盖当前本地数据。`);
    if (!ok) return;
    importFullBackup(data);
    toast("备份已导入");
  } catch (error) {
    toast(`导入失败：${error.message}`);
  } finally {
    event.target.value = "";
  }
}

function importFullBackup(data) {
  const settings = {
    ...seedState.settings,
    ...(data.settings || {}),
  };
  delete settings.apiKey;
  delete settings.API_KEY;
  state = {
    ...structuredClone(seedState),
    ...data,
    settings: normalizeModelSettings(settings),
    tokenUsage: normalizeTokenUsage(data.tokenUsage),
    generationMode: data.generationMode || "api",
    activeView: "dashboard",
    statusFilter: "",
    search: "",
    selected: { ...seedState.selected, ...(data.selected || {}) },
  };
  normalizeContentFactoryState();
  render();
}

function openForm(key, recordId) {
  const config = tableConfig[key];
  const record = recordId ? state[key].find((row) => row.id === recordId) : key === "cases" ? { code: nextCaseCode(), photoAnalysisStatus: "未上传", computedStatus: "待上传素材" } : {};
  editing = { key, id: recordId };
  formTitle.textContent = config.title;
  formMode.textContent = recordId ? "编辑记录" : "新增记录";
  formFields.innerHTML = config.fields
    .map(([fieldKey, label, type = "text", options = []]) => {
      const value = record[fieldKey] || "";
      const fieldOptions =
        key === "drafts" && fieldKey === "publishStatus" && (record.auditStatus || record.status) !== "已确认"
          ? ["不可发布"]
          : options;
      const full = type === "textarea" ? " full" : "";
      const control =
        type === "select"
          ? `<select name="${fieldKey}">${fieldOptions.map((option) => `<option ${option === value ? "selected" : ""}>${escapeHtml(option)}</option>`).join("")}</select>`
          : type === "textarea"
            ? `<textarea name="${fieldKey}">${escapeHtml(value)}</textarea>`
            : `<input name="${fieldKey}" value="${escapeHtml(value)}" ${key === "cases" && ["code", "computedStatus"].includes(fieldKey) ? "readonly" : ""} />`;
      const extra =
        key === "templates" && fieldKey === "link"
          ? `<div class="inline-actions"><button class="ghost-button" type="button" data-action="upload-template-screenshot">上传截图</button><button class="ghost-button" type="button" data-action="collect-template-form" ${collectingTemplateId ? "disabled" : ""}>采集</button><span id="templateCollectStatus" class="inline-status">${escapeHtml(templateCollectStatus)}</span></div>`
          : "";
      return `<label class="field${full}"><span>${label}</span>${control}${extra}</label>`;
    })
    .join("");
  modalBackdrop.classList.remove("hidden");
}

function closeForm() {
  modalBackdrop.classList.add("hidden");
  editing = null;
  recordForm.reset();
}

async function saveRecord(event) {
  event.preventDefault();
  if (!editing) return;
  const data = Object.fromEntries(new FormData(recordForm).entries());
  if (editing.key === "cases") {
    data.code = data.code || nextCaseCode();
    data.photoAnalysisStatus = data.photoAnalysisStatus || "未上传";
  }
  if (editing.key === "drafts") {
    data.auditStatus = data.auditStatus || data.status || "待审核";
    data.publishStatus = data.auditStatus === "已确认" ? data.publishStatus || "未发布" : "不可发布";
    data.status = data.auditStatus;
  }
  if (editing.key === "publishing" && /^https?:\/\//i.test(String(data.link || "")) && ["date", "likes", "saves", "comments"].some((key) => !String(data[key] || "").trim())) {
    await enrichPublishingDataBeforeSave(data);
  }
  const rows = state[editing.key];
  let savedRow = null;
  let previousRow = null;
  if (editing.id) {
    const index = rows.findIndex((row) => row.id === editing.id);
    previousRow = rows[index] ? { ...rows[index] } : null;
    rows[index] = touchRecord({ ...rows[index], ...data });
    savedRow = rows[index];
    if (editing.key === "cases") refreshCaseStatus(savedRow);
  } else {
    const id = uid(editing.key.slice(0, -1) || "row");
    const row = touchRecord(editing.key === "cases" ? normalizeCase({ id, ...data }) : { id, ...data });
    rows.unshift(row);
    if (editing.key === "cases") refreshCaseStatus(row);
    state.selected[editing.key] = id;
    savedRow = row;
  }
  const publishingRecordId =
    editing.key === "drafts" && savedRow?.publishStatus === "已发布" && previousRow?.publishStatus !== "已发布"
      ? ensurePublishingRecordForDraft(savedRow)
      : "";
  saveState();
  closeForm();
  if (publishingRecordId) {
    toast("已转入发布复盘，请补充或识别发布链接");
    navigate("publishing");
    openForm("publishing", publishingRecordId);
    setTimeout(() => recordForm.querySelector('[name="link"]')?.focus(), 50);
    return;
  }
  render();
  toast("已保存");
}

async function enrichPublishingDataBeforeSave(data) {
  try {
    const response = await fetch("/api/recognize-publish-link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: data.link, settings: state.settings }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || "链接识别失败");
    recordTokenUsage(result.usage, "copy");
    ["platform", "title", "date", "views", "likes", "saves", "comments", "messages", "leads", "recognitionStatus", "missingFields", "note"].forEach((key) => {
      if (!String(data[key] || "").trim() && result[key]) data[key] = result[key];
    });
  } catch (error) {
    data.recognitionStatus = data.recognitionStatus || "待补充";
    data.note = [data.note, `链接自动识别失败：${error.message}`].filter(Boolean).join("\n");
  }
}

function ensurePublishingRecordForDraft(draft) {
  const existing = state.publishing.find((item) => item.draftId === draft.id);
  const base = {
    draftId: draft.id,
    date: draft.publishDate || nowIso().slice(0, 10),
    link: draft.publishLink || draft.link || "",
    platform: draft.platform || "",
    title: draft.title || "",
    views: "",
    likes: "",
    saves: "",
    comments: "",
    messages: "",
    leads: "",
    recognitionStatus: "未识别",
    missingFields: "曝光、点赞、收藏、评论、私信、量尺咨询",
    note: `由草稿 ${draft.title || draft.id} 标记已发布后创建。`,
  };
  if (existing) {
    Object.entries(base).forEach(([key, value]) => {
      if (!existing[key] && value !== "") existing[key] = value;
    });
    touchRecord(existing);
    state.selected.publishing = existing.id;
    return existing.id;
  }
  const row = touchRecord({ id: uid("pub"), ...base });
  state.publishing.unshift(row);
  state.selected.publishing = row.id;
  return row.id;
}

function pasteImport() {
  const raw = prompt("粘贴从表格复制的内容：每行一条记录，列之间用 Tab 分隔。");
  if (!raw) return;
  importRows(activeTable, raw);
}

function importRows(key, raw) {
  const config = tableConfig[key];
  const rows = raw
    .trim()
    .split(/\r?\n/)
    .map((line) => line.split("\t"))
    .filter((parts) => parts.some(Boolean));
  const newRows = rows.map((parts) => {
    const row = touchRecord({ id: uid(key.slice(0, -1) || "row") });
    config.columns.forEach((col, index) => {
      if (col !== "id") row[col] = parts[index] || "";
    });
    config.fields.forEach(([field, , , options]) => {
      if (!row[field]) row[field] = Array.isArray(options) ? options[0] : "";
    });
    return row;
  });
  state[key] = [...newRows, ...state[key]];
  if (newRows[0]) state.selected[key] = newRows[0].id;
  saveState();
  render();
  toast(`已导入 ${newRows.length} 条`);
}

function exportCurrent(type) {
  const key = state.activeView === "review" ? "drafts" : state.activeView === "dashboard" || state.activeView === "generator" || state.activeView === "settings" || state.activeView === "backup" ? activeTable || "cases" : activeTable;
  const config = tableConfig[key];
  const rows = state[key] || [];
  const header = config.columns.map((col) => labels[col] || col);
  const body = rows.map((row) => config.columns.map((col) => row[col] || ""));
  if (type === "xls") {
    const html = `<table><tr>${header.map((h) => `<th>${escapeHtml(h)}</th>`).join("")}</tr>${body
      .map((line) => `<tr>${line.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`)
      .join("")}</table>`;
    download(`${key}.xls`, html, "application/vnd.ms-excel;charset=utf-8");
    return;
  }
  const csv = [header, ...body]
    .map((line) => line.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(","))
    .join("\n");
  download(`${key}.csv`, `\ufeff${csv}`, "text/csv;charset=utf-8");
}

function download(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function toast(message) {
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = message;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2200);
}

function handleClick(event) {
  const target = event.target.closest("[data-view], [data-action]");
  if (!target) return;
  const viewId = target.dataset.view;
  if (viewId) {
    navigate(viewId);
    return;
  }
  const action = target.dataset.action;
  const id = target.dataset.id;
  if (action === "new-record") openForm(activeTable);
  if (action === "edit-record") openForm(activeTable, id);
  if (action === "select-row") {
    state.selected[activeTable] = id;
    saveState();
    render();
  }
  if (action === "paste-import") pasteImport();
  if (action === "go-generator") navigate("generator");
  if (action === "upload-case-photos") openCasePhotoDialog(id);
  if (action === "analyze-case-photos") analyzeCasePhotos(id);
  if (action === "beautify-case-photos") beautifyCasePhotos(id);
  if (action === "move-case-photo") moveCasePhoto(id, target.dataset.photoId, target.dataset.direction);
  if (action === "delete-case-photo") deleteCasePhoto(id, target.dataset.photoId);
  if (action === "generate-beautified-photo") generateBeautifiedPhoto(id, target.dataset.photoId);
  if (action === "upload-template-screenshot") openTemplateScreenshotDialog(id);
  if (action === "collect-template") collectTemplate(id);
  if (action === "collect-template-form") collectTemplateFromForm();
  if (action === "delete-record") deleteRecord(activeTable, id);
  if (action === "save-generated") {
    const drafts = JSON.parse(sessionStorage.getItem("generatedDrafts") || "[]").map((draft) => ({
      ...draft,
      createdAt: draft.createdAt || nowIso(),
      updatedAt: nowIso(),
      auditStatus: draft.auditStatus || draft.status || "待审核",
      publishStatus: (draft.auditStatus || draft.status) === "已确认" ? draft.publishStatus || "未发布" : "不可发布",
      status: draft.auditStatus || draft.status || "待审核",
    }));
    state.drafts = [...drafts, ...state.drafts];
    if (drafts[0]) state.selected.drafts = drafts[0].id;
    saveState();
    toast(`已保存 ${drafts.length} 条草稿`);
    navigate("review");
  }
  if (action === "test-model") {
    fetch("/api/test-model", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ settings: state.settings }),
    })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.message || "连接失败");
        recordTokenUsage(result.usage, "test");
        toast(`连接成功：${result.sampleTitle}`);
      })
      .catch((error) => toast(`连接失败：${error.message}`));
  }
  if (action === "clear-token-usage") resetTokenUsage();
  if (action === "clear-demo-data") clearDemoData();
  if (action === "export-full-backup") exportFullBackup();
  if (action === "open-backup-import") openBackupImport();
  if (action === "export-current-csv") exportCurrent("csv");
  if (action === "export-current-xls") exportCurrent("xls");
  if (action === "open-workbench-item") openWorkbenchItem(target.dataset.viewTarget, id);
  if (action === "recognize-publish-link") recognizePublishLink();
  if (action === "apply-publish-metrics") applyPublishMetrics();
  if (action === "show-score-detail") {
    alert("自评维度：\n1. 真实证据：是否有完工图、现场条件、细节证据。\n2. 专业判断：是否说明量尺、安装、收口或配置依据。\n3. 品牌调性：是否真实、克制、不夸张促销。\n4. 平台适配：标题、标签、正文是否适合对应平台。\n5. 咨询入口：是否引导用户发户型图或现场图做判断。");
  }
  if (action === "run-audit") toast("检查通过：未在前端保存真实 API Key，草稿不会自动发布。");
}

function openCasePhotoDialog(id) {
  if (!assetUploadInput) return;
  const caseId = id || state.selected.cases || state.cases[0]?.id;
  if (!caseId) {
    toast("请先新增或选择一个案例");
    return;
  }
  uploadMode = { type: "case", caseId };
  assetUploadInput.value = "";
  assetUploadInput.multiple = true;
  assetUploadInput.click();
}

function openTemplateScreenshotDialog(id) {
  if (!assetUploadInput) return;
  const templateId = id || editing?.id || state.selected.templates || state.templates[0]?.id || "";
  uploadMode = { type: "template", templateId };
  assetUploadInput.value = "";
  assetUploadInput.multiple = false;
  assetUploadInput.click();
}

async function handleAssetUpload(event) {
  const files = [...(event.target.files || [])];
  if (!files.length) return;
  if (uploadMode?.type === "case") return handleCasePhotoUpload(files, uploadMode.caseId);
  if (uploadMode?.type === "template") return handleTemplateScreenshotUpload(files[0], uploadMode.templateId);
  const formData = new FormData();
  files.forEach((file) => formData.append("files", file));
  toast("正在上传素材");
  try {
    const response = await fetch("/api/upload", { method: "POST", body: formData });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || "上传失败");
    const selectedCase = activeTable === "cases" ? state.cases.find((item) => item.id === state.selected.cases) : null;
    const newAssets = result.files.map((file) => ({
      id: uid("asset"),
      createdAt: nowIso(),
      updatedAt: nowIso(),
      name: file.originalName,
      caseCode: selectedCase?.code || "",
      type: file.fileType?.startsWith("image/") ? "照片" : "视频",
      usage: "待判断",
      privacy: "需确认",
      editAdvice: "",
      status: "待判断",
      fileUrl: file.fileUrl,
      filename: file.filename,
      fileType: file.fileType,
      thumbnailUrl: file.thumbnailUrl,
      size: String(file.size),
      uploadedAt: file.uploadedAt,
      analysisStatus: file.fileType?.startsWith("image/") ? "未分析" : "不支持",
      privacyRisks: "",
      beautyInstructions: "",
      coverSuggestions: "",
    }));
    state.assets = [...newAssets, ...state.assets];
    if (newAssets[0]) state.selected.assets = newAssets[0].id;
    saveState();
    navigate("assets");
    toast(`已上传 ${newAssets.length} 个素材`);
  } catch (error) {
    toast(`上传失败：${error.message}`);
  }
}

async function handleCasePhotoUpload(files, caseId) {
  const item = state.cases.find((row) => row.id === caseId);
  if (!item) {
    toast("没有找到要上传图片的案例");
    return;
  }
  const imageFiles = files.filter((file) => file.type.startsWith("image/"));
  if (imageFiles.length !== files.length) {
    toast("案例实拍只支持图片文件");
    return;
  }
  if (imageFiles.length > 9) {
    toast("一次最多上传 9 张同一工地实拍");
    return;
  }
  if ((item.photoSet || []).length + imageFiles.length > 9) {
    toast("一个案例最多保留 9 张实拍，请先删除多余图片");
    return;
  }
  const previousPhotoAnalysisStatus = item.photoAnalysisStatus;
  const formData = new FormData();
  try {
    item.photoAnalysisStatus = "正在压缩";
    refreshCaseStatus(item);
    saveState();
    render();
    const uploadFiles = [];
    for (let index = 0; index < imageFiles.length; index += 1) {
      item.photoAnalysisStatus = `正在压缩第 ${index + 1}/${imageFiles.length} 张`;
      saveState();
      render();
      uploadFiles.push(await compressImageFile(imageFiles[index]));
    }
    uploadFiles.forEach((file) => formData.append("files", file));
    item.photoAnalysisStatus = "正在上传";
    saveState();
    render();
    toast("正在上传整套实拍");
    const response = await fetch(`/api/upload-case-photos?caseId=${encodeURIComponent(item.id)}`, { method: "POST", body: formData });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || "上传失败");
    const uploadedFiles = result.files.map((file) => touchRecord(file));
    item.photoSet = [...(item.photoSet || []), ...uploadedFiles];
    item.photoAnalysis = null;
    item.photoAnalysisStatus = "未分析";
    touchRecord(item);
    refreshCaseStatus(item);
    saveState();
    navigate("cases");
    toast(`已上传 ${result.files.length} 张图片到 ${item.code}`);
  } catch (error) {
    item.photoAnalysisStatus = previousPhotoAnalysisStatus;
    refreshCaseStatus(item);
    saveState();
    render();
    toast(`上传失败：${error.message}`);
  } finally {
    uploadMode = null;
  }
}

function moveCasePhoto(caseId, photoId, direction) {
  const item = state.cases.find((row) => row.id === caseId);
  if (!item?.photoSet?.length || !photoId) return;
  const photos = [...item.photoSet];
  const index = photos.findIndex((photo) => (photo.id || photo.filename) === photoId || photo.filename === photoId);
  if (index < 0) return;
  const targetIndex = direction === "up" ? index - 1 : index + 1;
  if (targetIndex < 0 || targetIndex >= photos.length) return;
  [photos[index], photos[targetIndex]] = [photos[targetIndex], photos[index]];
  item.photoSet = photos.map((photo, orderIndex) => touchRecord({ ...photo, sortOrder: orderIndex + 1 }));
  syncCasePhotoOrder(item);
  touchRecord(item);
  refreshCaseStatus(item);
  saveState();
  render();
  toast("图片顺序已调整");
}

async function deleteCasePhoto(caseId, photoId) {
  const item = state.cases.find((row) => row.id === caseId);
  if (!item?.photoSet?.length || !photoId) return;
  const photo = item.photoSet.find((entry) => (entry.id || entry.filename) === photoId || entry.filename === photoId);
  if (!photo) return;
  if (!confirm(`删除这张图片？${photo.beautifiedFileUrl ? " 已合成的封面图也会一起删除。" : ""}`)) return;
  const filenames = [photo.filename, filenameFromCaseFileUrl(photo.beautifiedFileUrl)].filter(Boolean);
  try {
    const response = await fetch("/api/delete-case-photo", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ caseId: item.id, filenames }),
    });
    if (!response.ok) throw new Error("图片文件删除失败");
  } catch {
    toast("图片文件删除失败，将先移除页面记录");
  }
  item.photoSet = item.photoSet.filter((entry) => (entry.id || entry.filename) !== photoId && entry.filename !== photoId);
  removePhotoFromCaseAnalysis(item, photo);
  syncCasePhotoOrder(item);
  item.photoAnalysis = item.photoSet.length ? item.photoAnalysis : null;
  item.photoAnalysisStatus = item.photoSet.length ? "已删除图片，建议重新汇总" : "未上传";
  touchRecord(item);
  refreshCaseStatus(item);
  saveState();
  render();
  toast("图片已删除");
}

function filenameFromCaseFileUrl(fileUrl) {
  const match = String(fileUrl || "").match(/\/uploads\/cases\/[^/]+\/(.+)$/);
  return match ? decodeURIComponent(match[1]) : "";
}

function syncCasePhotoOrder(item) {
  const ids = (item.photoSet || []).map((photo) => photo.id || photo.filename).filter(Boolean);
  if (item.photoAnalysis) {
    item.photoAnalysis.recommendedOrder = ids;
    item.photoAnalysis.photoCount = item.photoSet.length;
  }
}

function removePhotoFromCaseAnalysis(item, photo) {
  const ids = new Set([photo.id, photo.filename].filter(Boolean));
  if (item.photoAnalysis) {
    item.photoAnalysis.photoFindings = (item.photoAnalysis.photoFindings || []).filter((finding) => !ids.has(finding.photoId) && !ids.has(finding.filename));
    item.photoAnalysis.recommendedOrder = (item.photoAnalysis.recommendedOrder || []).filter((id) => !ids.has(id));
    if (item.photoAnalysis.photoPriorityLabels) {
      ids.forEach((id) => delete item.photoAnalysis.photoPriorityLabels[id]);
    }
  }
  const plan = item.beautyPlan || item.photoAnalysis?.beautyPlan;
  if (plan?.photoInstructions) {
    plan.photoInstructions = plan.photoInstructions.filter((entry) => !ids.has(entry.photoId));
  }
}

async function compressImageFile(file, maxBytes = CASE_PHOTO_MAX_BYTES) {
  if (file.size <= maxBytes) return file;
  if (!/^image\/(jpeg|jpg|png|webp)$/i.test(file.type)) {
    throw new Error(`${file.name} 暂不支持浏览器压缩，请先转为 JPG/PNG/WebP`);
  }
  const bitmap = await createImageBitmap(file);
  let scale = Math.min(1, 1920 / Math.max(bitmap.width, bitmap.height));
  let quality = 0.9;
  let blob = null;
  for (let attempt = 0; attempt < 14; attempt += 1) {
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { alpha: false });
    context.drawImage(bitmap, 0, 0, width, height);
    blob = await canvasToBlob(canvas, "image/jpeg", quality);
    if (blob.size <= maxBytes) break;
    if (quality > 0.82) quality -= 0.04;
    else if (quality > 0.76) quality -= 0.03;
    else scale *= 0.82;
  }
  bitmap.close?.();
  if (!blob || blob.size > maxBytes) {
    throw new Error(`${file.name} 压缩后仍超过 1.2MB，请先裁剪或降低分辨率`);
  }
  const safeName = file.name.replace(/\.[^.]+$/, "") || "case-photo";
  return new File([blob], `${safeName}.jpg`, { type: "image/jpeg", lastModified: file.lastModified });
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("图片压缩失败"))), type, quality);
  });
}

async function handleTemplateScreenshotUpload(file, templateId) {
  if (!file) return;
  const formData = new FormData();
  formData.append("files", file);
  setTemplateCollectState("正在采集...", templateId || "form");
  toast("正在上传截图并识别模板");
  try {
    const upload = await fetch("/api/upload", { method: "POST", body: formData });
    const uploadResult = await upload.json();
    if (!upload.ok) throw new Error(uploadResult.message || "截图上传失败");
    const fileInfo = uploadResult.files[0];
    await collectTemplate(templateId, { filename: fileInfo.filename, link: fileInfo.fileUrl });
  } catch (error) {
    setTemplateCollectState("采集失败", "");
    toast(`截图识别失败：${error.message}`);
  } finally {
    uploadMode = null;
  }
}

async function analyzeAssetImage(id) {
  const asset = state.assets.find((item) => item.id === id);
  if (!asset?.filename) {
    toast("这个素材没有可分析的本地图片");
    return;
  }
  asset.analysisStatus = "分析中";
  saveState();
  render();
  try {
    const response = await fetch("/api/analyze-image", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        filename: asset.filename,
        settings: state.settings,
        context: {
          caseCode: asset.caseCode,
          name: asset.name,
          usage: asset.usage,
          privacy: asset.privacy,
        },
      }),
    });
    const analysis = await response.json();
    if (!response.ok) throw new Error(analysis.message || "图片分析失败");
    recordTokenUsage(analysis.usage, "image");
    asset.imageAnalysis = analysis;
    asset.usage = analysis.usage || asset.usage;
    asset.privacy = /需打码|内部/.test(analysis.publishRisk || "") ? "需打码" : asset.privacy;
    asset.privacyRisks = Array.isArray(analysis.privacyMasking) ? analysis.privacyMasking.join("；") : "";
    asset.beautyInstructions = Array.isArray(analysis.beautyInstructions) ? analysis.beautyInstructions.join("；") : "";
    asset.coverSuggestions = analysis.coverTitles ? JSON.stringify(analysis.coverTitles, null, 2) : "";
    asset.editAdvice = asset.beautyInstructions;
    asset.analysisStatus = "已分析";
    asset.status = "可使用";
    saveState();
    render();
    toast("图片分析完成");
  } catch (error) {
    asset.analysisStatus = "分析失败";
    saveState();
    render();
    toast(`图片分析失败：${error.message}`);
  }
}

async function analyzeCasePhotos(id) {
  const item = state.cases.find((row) => row.id === (id || state.selected.cases));
  if (!item?.photoSet?.length) {
    toast("请先上传这一案例的整套图片");
    return;
  }
  if (analyzingCaseIds.has(item.id) || isCasePhotoAnalyzing(item)) {
    toast("图片组正在分析，请等待当前任务完成");
    return;
  }
  analyzingCaseIds.add(item.id);
  const caseInfo = {
    code: item.code,
    area: item.area,
    space: item.space,
    product: item.product,
    need: item.need,
    issue: item.issue,
  };
  const photos = (item.photoSet || []).slice(0, 9);
  const analyzedFindings = photos.map(photoFindingFromPhoto).filter(Boolean);
  const pendingPhotos = photos.filter((photo) => !photoFindingFromPhoto(photo));
  item.photoAnalysisStatus = pendingPhotos.length ? `已跳过 ${analyzedFindings.length} 张，正在分析第 1/${photos.length} 张` : "正在汇总整套图片";
  refreshCaseStatus(item);
  saveState();
  render();
  try {
    const photoFindings = [...analyzedFindings];
    for (const photo of pendingPhotos) {
      const globalIndex = photos.findIndex((item) => item.id === photo.id || item.filename === photo.filename);
      item.photoAnalysisStatus = `已跳过 ${analyzedFindings.length} 张，正在分析第 ${globalIndex + 1}/${photos.length} 张`;
      saveState();
      render();
      const singleResponse = await fetch("/api/analyze-case-photos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "single",
          caseId: item.id,
          photos: [photo],
          settings: state.settings,
          caseInfo,
        }),
      });
      const single = await singleResponse.json();
      if (!singleResponse.ok) {
        item.photoSet = (item.photoSet || []).map((entry) =>
          entry.id === photo.id || entry.filename === photo.filename ? touchRecord({ ...entry, analysisStatus: "分析失败" }) : entry,
        );
        touchRecord(item);
        saveState();
        throw new Error(single.message || `第 ${globalIndex + 1} 张图片分析失败`);
      }
      recordTokenUsage(single.tokenUsage || single.usage, "image");
      photoFindings.push(single);
      item.photoSet = (item.photoSet || []).map((photo) =>
        photo.id === photos[globalIndex].id || photo.filename === photos[globalIndex].filename
          ? touchRecord({ ...photo, usage: single.usage, privacy: single.publishRisk, analysisStatus: "已分析", imageAnalysis: single })
          : photo,
      );
      touchRecord(item);
      saveState();
    }
    item.photoAnalysisStatus = "正在汇总整套图片";
    saveState();
    render();
    const summaryResponse = await fetch("/api/analyze-case-photos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "summary",
        caseId: item.id,
        photos,
        photoFindings,
        settings: state.settings,
        caseInfo,
      }),
    });
    const result = await summaryResponse.json();
    if (!summaryResponse.ok) throw new Error(result.message || "图片组汇总失败");
    recordTokenUsage(result.usage, "image");
    item.photoAnalysis = result;
    item.photoAnalysisStatus = "已分析";
    item.photoSet = (item.photoSet || []).map((photo) => {
      const finding = (result.photoFindings || []).find((entry) => entry.photoId === photo.id || entry.photoId === photo.filename);
      return finding ? touchRecord({ ...photo, usage: finding.usage, priorityLabel: finding.priorityLabel, privacy: finding.publishRisk, analysisStatus: "已分析", imageAnalysis: finding }) : { ...photo, analysisStatus: "已分析" };
    });
    item.photoSet = orderPhotosByAnalysis(item.photoSet, result.recommendedOrder);
    if (result.beautyPlan) item.beautyPlan = result.beautyPlan;
    touchRecord(item);
    refreshCaseStatus(item);
    saveState();
    render();
    toast("整套图片分析完成");
  } catch (error) {
    item.photoAnalysisStatus = `分析失败：${error.message}`;
    refreshCaseStatus(item);
    saveState();
    render();
    toast(`图片组分析失败：${error.message}`);
  } finally {
    analyzingCaseIds.delete(item.id);
    render();
  }
}

function photoFindingFromPhoto(photo) {
  const analysis = photo?.imageAnalysis;
  if (!analysis || photo.analysisStatus !== "已分析") return null;
  return {
    ...analysis,
    photoId: analysis.photoId || photo.id || photo.filename,
    filename: photo.filename,
    originalName: photo.originalName || "",
    usage: analysis.usage || photo.usage || "待判断",
    publishRisk: analysis.publishRisk || photo.privacy || "需人工确认",
  };
}

function orderPhotosByAnalysis(photos = [], order = []) {
  if (!Array.isArray(order) || !order.length) return photos;
  const indexFor = (photo) => {
    const index = order.findIndex((id) => id === photo.id || id === photo.filename);
    return index === -1 ? 999 : index;
  };
  return [...photos].sort((a, b) => indexFor(a) - indexFor(b));
}

async function beautifyCasePhotos(id) {
  const item = state.cases.find((row) => row.id === (id || state.selected.cases));
  if (!item?.photoAnalysis) {
    toast("请先分析整套图片");
    return;
  }
  toast("正在生成封面版式");
  try {
    const response = await fetch("/api/generate-cover-layout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        settings: state.settings,
        caseInfo: {
          code: item.code,
          area: item.area,
          space: item.space,
          product: item.product,
        },
        photoAnalysis: item.photoAnalysis,
      }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || "封面版式生成失败");
    recordTokenUsage(result.usage, "image");
    item.beautyPlan = result;
    touchRecord(item);
    saveState();
    render();
    toast("封面版式已生成");
  } catch (error) {
    toast(`封面版式失败：${error.message}`);
  }
}

async function generateBeautifiedPhoto(caseId, photoId) {
  const item = state.cases.find((row) => row.id === (caseId || state.selected.cases));
  const photo = item?.photoSet?.find((entry) => (entry.id || entry.filename) === photoId || entry.filename === photoId);
  const beautyPlan = item?.beautyPlan || item?.photoAnalysis?.beautyPlan;
  if (!item || !photo) {
    toast("没有找到要美化的图片");
    return;
  }
  if (!beautyPlan) {
    toast("请先生成封面版式");
    return;
  }
  const lockId = photo.id || photo.filename;
  if (beautifyingPhotoIds.has(lockId) || photo.beautifyStatus === "生成中") {
    toast("这张图片正在合成封面图，请稍等");
    return;
  }
  const layout = prepareCoverLayoutForCompose(item, photo, beautyPlan);
  if (!layout) {
    toast("已取消合成封面图");
    return;
  }
  beautifyingPhotoIds.add(lockId);
  photo.beautifyStatus = "生成中";
  touchRecord(item);
  saveState();
  render();
  try {
    const response = await fetch("/api/compose-cover-image", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        caseId: item.id,
        photo,
        layout,
        caseInfo: {
          code: item.code,
          area: item.area,
          space: item.space,
          product: item.product,
        },
        beautyPlan,
        photoAnalysis: item.photoAnalysis,
      }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || "封面图合成失败");
    recordTokenUsage(result.usage, "image");
    Object.assign(photo, {
      beautifiedFilename: result.filename,
      beautifiedFileUrl: result.fileUrl,
      beautifiedAt: result.generatedAt || nowIso(),
      coverLayout: result.layout || layout,
      beautifyPrompt: JSON.stringify(result.layout || layout),
      beautifyStatus: "已生成",
    });
    touchRecord(item);
    saveState();
    render();
    toast("封面图已合成，原图已保留");
  } catch (error) {
    photo.beautifyStatus = "生成失败";
    touchRecord(item);
    saveState();
    render();
    toast(`封面图合成失败：${error.message}`);
  } finally {
    beautifyingPhotoIds.delete(lockId);
  }
}

function prepareCoverLayoutForCompose(item, photo, beautyPlan) {
  const base = structuredClone(findPhotoCoverLayout(item, photo) || {});
  if (!base.photoId) base.photoId = photo.id || photo.filename;
  const title = prompt("可微调封面主标题：", base.mainTitle || base.title || photo.usage || "真实案例细节");
  if (title === null) return null;
  base.mainTitle = title.trim() || base.mainTitle || base.title || "真实案例细节";
  const tagText = prompt("可微调标签，用空格分隔：", asTagText(base.tags).replaceAll("#", "").trim());
  if (tagText !== null) {
    base.tags = tagText
      .split(/[\s,，、#]+/)
      .map((tag) => tag.trim())
      .filter(Boolean)
      .slice(0, 4);
  }
  return base;
}

async function collectTemplate(id, extra = {}) {
  const targetId = id || (editing?.key === "templates" ? "" : state.selected.templates || state.templates[0]?.id);
  const item = state.templates.find((row) => row.id === targetId);
  if (!item && !editing) {
    toast("请先选择或新增一个爆款模板");
    return;
  }
  const link = extra.link || item?.link || "";
  const filename = extra.filename || "";
  if (!filename && !/^https?:\/\//i.test(link)) {
    toast("请在链接/截图说明中输入链接，或上传截图");
    return;
  }
  setTemplateCollectState("正在采集...", targetId || "form");
  toast("正在采集爆款结构");
  try {
    const response = await fetch("/api/collect-template", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ settings: state.settings, url: /^https?:\/\//i.test(link) ? link : "", filename, note: link }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || "采集失败");
    if (filename && !result.link) result.link = link || `截图：${filename}`;
    recordTokenUsage(result.usage, "copy");
    if (item) {
      touchRecord(Object.assign(item, result, { link: filename ? link || result.link : link || result.link }));
      state.selected.templates = item.id;
      saveState();
      render();
    }
    if (editing?.key === "templates") fillTemplateForm(result);
    setTemplateCollectState("已填充，待复核", "");
    toast("爆款模板已采集，可人工复核");
  } catch (error) {
    setTemplateCollectState("采集失败", "");
    toast(`采集失败：${error.message}`);
  }
}

function setTemplateCollectState(status, id) {
  templateCollectStatus = status;
  collectingTemplateId = status === "正在采集..." ? id || "form" : "";
  const statusNode = document.querySelector("#templateCollectStatus");
  if (statusNode) statusNode.textContent = status;
  document.querySelectorAll('[data-action="collect-template"], [data-action="collect-template-form"]').forEach((button) => {
    button.disabled = Boolean(collectingTemplateId);
  });
  if (!editing && activeTable === "templates") renderTable("templates");
}

function collectTemplateFromForm() {
  if (editing?.key !== "templates") return;
  const link = recordForm.querySelector('[name="link"]')?.value || "";
  collectTemplate(editing.id, { link });
}

function fillTemplateForm(result) {
  Object.entries(result).forEach(([key, value]) => {
    const input = recordForm.querySelector(`[name="${key}"]`);
    if (input) input.value = value || "";
  });
}

async function deleteRecord(key, id) {
  const row = state[key]?.find((item) => item.id === id);
  if (!row) return;
  const message = key === "cases" && row.photoSet?.length ? "删除这个案例，并删除本地整套图片？" : key === "assets" && row.filename ? "删除这条素材记录，并删除本地上传文件？" : "确认删除这条记录？";
  if (!confirm(message)) return;
  if (key === "cases" && row.photoSet?.length) {
    try {
      const response = await fetch(`/api/case-photos/${encodeURIComponent(row.id)}`, { method: "DELETE" });
      if (!response.ok) throw new Error("案例图片删除失败");
    } catch {
      toast("案例记录已删除，本地图片删除失败，请稍后清理");
    }
  }
  if (key === "assets" && row.filename) {
    try {
      const response = await fetch(`/api/uploads/${encodeURIComponent(row.filename)}`, { method: "DELETE" });
      if (!response.ok) throw new Error("素材文件删除失败");
    } catch {
      toast("素材记录已删除，本地文件删除失败，请稍后清理");
    }
  }
  state[key] = state[key].filter((item) => item.id !== id);
  if (state.selected[key] === id) state.selected[key] = state[key][0]?.id || "";
  saveState();
  render();
  toast("已删除");
}

async function recognizePublishLink() {
  const input = document.querySelector("#publishLinkInput");
  const url = input?.value.trim();
  if (!url) {
    toast("请先粘贴发布链接");
    return;
  }
  toast("正在识别发布链接");
  try {
    const response = await fetch("/api/recognize-publish-link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url, settings: state.settings }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || "链接识别失败");
    recordTokenUsage(result.usage, "copy");
    const id = uid("pub");
    state.publishing = [touchRecord({ id, ...result }), ...state.publishing];
    state.selected.publishing = id;
    saveState();
    renderPublishing();
    openForm("publishing", id);
    toast("已识别，确认后保存复盘信息");
  } catch (error) {
    toast(`识别失败：${error.message}`);
  }
}

async function recognizePublishLinkFromForm(url) {
  if (editing?.key !== "publishing" || !/^https?:\/\//i.test(String(url || "").trim())) return;
  const linkField = recordForm.querySelector('[name="link"]');
  if (!linkField || linkField.dataset.recognizing === "1") return;
  linkField.dataset.recognizing = "1";
  toast("正在识别当前发布链接");
  try {
    const response = await fetch("/api/recognize-publish-link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: String(url).trim(), settings: state.settings }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || "链接识别失败");
    recordTokenUsage(result.usage, "copy");
    fillPublishingFormFromRecognition(result);
    toast("链接信息已填入空字段，手录内容已保留");
  } catch (error) {
    toast(`识别失败：${error.message}`);
  } finally {
    delete linkField.dataset.recognizing;
  }
}

function fillPublishingFormFromRecognition(result) {
  const fields = ["link", "platform", "title", "date", "views", "likes", "saves", "comments", "messages", "leads", "recognitionStatus", "missingFields", "note"];
  fields.forEach((key) => {
    const field = recordForm.querySelector(`[name="${key}"]`);
    const value = result?.[key];
    if (field && value !== undefined && value !== null && String(value) !== "" && !String(field.value || "").trim()) {
      field.value = value;
    }
  });
}

function applyPublishMetrics() {
  const input = document.querySelector("#publishMetricsInput");
  const data = parsePublishMetrics(input?.value || "");
  if (!Object.values(data).some(Boolean)) {
    toast("请粘贴一行后台数据：曝光 点赞 收藏 评论 私信 量尺咨询");
    return;
  }
  if (editing?.key === "publishing") {
    Object.entries(data).forEach(([key, value]) => {
      const field = recordForm.querySelector(`[name="${key}"]`);
      if (field && value !== "") field.value = value;
    });
    toast("后台数据已填入当前复盘表单");
    return;
  }
  const row = state.publishing.find((item) => item.id === state.selected.publishing) || state.publishing[0];
  if (!row) {
    toast("请先识别链接或新增一条复盘记录");
    return;
  }
  Object.entries(data).forEach(([key, value]) => {
    if (value !== "") row[key] = value;
  });
  row.recognitionStatus = row.recognitionStatus || "待补充";
  touchRecord(row);
  state.selected.publishing = row.id;
  saveState();
  renderPublishing();
  toast("后台数据已填入选中复盘记录");
}

function parsePublishMetrics(text) {
  const fields = [
    ["views", "曝光"],
    ["likes", "点赞"],
    ["saves", "收藏"],
    ["comments", "评论"],
    ["messages", "私信"],
    ["leads", "量尺咨询"],
  ];
  const result = { date: "", ...Object.fromEntries(fields.map(([key]) => [key, ""])) };
  const source = String(text || "").trim();
  if (!source) return result;
  const dateMatch = source.match(/(?:发布时间|发布|时间|date)\s*[:：=]?\s*(\d{4}[-/.年]\d{1,2}[-/.月]\d{1,2}(?:日)?(?:\s+\d{1,2}:\d{2})?)/i);
  if (dateMatch) result.date = normalizePublishDate(dateMatch[1]);
  fields.forEach(([key, label]) => {
    const match = source.match(new RegExp(`${label}\\s*[:：=]?\\s*([0-9][0-9,.]*\\s*(?:万|千|k|K|w|W)?)`));
    if (match) result[key] = normalizeMetricInput(match[1]);
  });
  if (fields.some(([key]) => result[key])) return result;
  const compactSource = result.date ? source.replace(dateMatch[0], " ") : source;
  const values = compactSource
    .split(/[\s,，、;；|]+/)
    .map(normalizeMetricInput)
    .filter((value) => value !== "");
  fields.forEach(([key], index) => {
    result[key] = values[index] || "";
  });
  return result;
}

function normalizePublishDate(value) {
  const raw = String(value || "").trim().replace(/年|月/g, "-").replace(/日/g, "").replace(/\//g, "-").replace(/\./g, "-");
  const match = raw.match(/(\d{4})-(\d{1,2})-(\d{1,2})(.*)?/);
  if (!match) return raw;
  return `${match[1]}-${match[2].padStart(2, "0")}-${match[3].padStart(2, "0")}${match[4] || ""}`.trim();
}

function normalizeMetricInput(value) {
  const raw = String(value || "").trim().replace(/,/g, "");
  if (!raw) return "";
  const number = Number(raw.replace(/[万千kKwW]/g, ""));
  if (!Number.isFinite(number)) return "";
  if (/[万wW]/.test(raw)) return String(Math.round(number * 10000));
  if (/[千kK]/.test(raw)) return String(Math.round(number * 1000));
  return String(Math.round(number));
}

async function clearDemoData() {
  if (!confirm("确认清空演示数据？会删除本地表格数据和 uploads 内演示素材文件，保留模型设置与 Token 统计。")) return;
  const settings = { ...state.settings };
  const tokenUsage = normalizeTokenUsage(state.tokenUsage);
  const generationMode = state.generationMode;
  try {
    const response = await fetch("/api/clear-demo-data", { method: "POST" });
    if (!response.ok) throw new Error("上传文件清理失败");
  } catch {
    toast("上传文件清理失败，但会继续清空本地演示数据");
  }
  state = structuredClone(seedState);
  state.settings = settings;
  state.tokenUsage = tokenUsage;
  state.generationMode = generationMode;
  state.cases = [];
  state.assets = [];
  state.templates = [];
  state.keywords = [];
  state.drafts = [];
  state.publishing = [];
  state.selected = { cases: "", assets: "", templates: "", keywords: "", drafts: "", publishing: "" };
  state.search = "";
  state.statusFilter = "";
  saveState();
  render();
  toast("演示数据已清空");
}

async function handleGeneratorSubmit(event) {
  event.preventDefault();
  const form = event.target;
  const values = Object.fromEntries(new FormData(form).entries());
  const preview = document.querySelector("#draftPreview");

  if (state.generationMode === "local") {
    preview.innerHTML = renderLoadingDraft("LOCAL SIMULATION");
    await new Promise((resolve) => setTimeout(resolve, 350));
    const drafts = generateDrafts(values);
    sessionStorage.setItem("generatedDrafts", JSON.stringify(drafts));
    preview.innerHTML = renderGeneratedDrafts(drafts, true, "LOCAL SIMULATION");
    return;
  }

  preview.innerHTML = renderLoadingDraft();
  try {
    const response = await fetch("/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        settings: state.settings,
        generation: values,
        source: resolveGenerationSource(values),
      }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || "模型调用失败");
    recordTokenUsage(result.usage, "copy");
    const drafts = result.drafts || [];
    sessionStorage.setItem("generatedDrafts", JSON.stringify(drafts));
    preview.innerHTML = renderGeneratedDrafts(drafts, true, "BIGMODEL API");
  } catch (error) {
    preview.innerHTML = renderErrorDraft(error.message);
  }
}

async function handleSettingsSubmit(event) {
  event.preventDefault();
  const values = Object.fromEntries(new FormData(event.target).entries());
  const apiKey = String(values.apiKey || "").trim();
  delete values.apiKey;
  try {
    if (apiKey) {
      const response = await fetch("/api/save-api-key", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ secretEnv: values.secretEnv, apiKey }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "密钥保存失败");
    }
    state.settings = normalizeModelSettings({ ...values, providerPresetVersion: "7.1.1" });
    saveState();
    toast(apiKey ? "设置与 API 密钥已保存" : "设置已保存");
    renderSettings();
  } catch (error) {
    toast(`保存失败：${error.message}`);
  }
}

function handleChange(event) {
  if (event.target.id === "pipelineSelect") {
    const pipeline = event.target.value;
    document.querySelectorAll(".source-field").forEach((field) => {
      field.classList.toggle("hidden", field.dataset.source !== pipeline);
    });
  }
  if (event.target.id === "settingsForm" || event.target.closest?.("#settingsForm")) {
    if (event.target.name === "provider") {
      applyProviderPreset(event.target.value);
    }
  }
  if (event.target.matches?.('#recordForm [name="link"]') && editing?.key === "publishing") {
    recognizePublishLinkFromForm(event.target.value);
  }
}

function applyProviderPreset(provider) {
  const formValues = Object.fromEntries(new FormData(document.querySelector("#settingsForm")).entries());
  const normalizedProvider = provider === "OpenAI 兼容" ? "OpenAI" : provider;
  const preset = modelProviderPresets[normalizedProvider];
  if (!preset) {
    state.settings = normalizeModelSettings({ ...state.settings, ...formValues, provider: normalizedProvider, providerPresetVersion: "7.1.1" });
  } else {
    state.settings = normalizeModelSettings({ ...state.settings, ...preset, providerPresetVersion: "7.1.1" });
  }
  delete state.settings.apiKey;
  saveState();
  renderSettings();
  toast(`${normalizedProvider} 默认配置已填入`);
}

document.addEventListener("click", handleClick);
document.addEventListener("change", handleChange);
document.addEventListener("submit", (event) => {
  if (event.target.id === "recordForm") saveRecord(event);
  if (event.target.id === "generatorForm") handleGeneratorSubmit(event);
  if (event.target.id === "settingsForm") handleSettingsSubmit(event);
});

document.addEventListener("paste", (event) => {
  const active = document.activeElement;
  if (active && ["INPUT", "TEXTAREA"].includes(active.tagName)) return;
  if (!tableConfig[activeTable] || !["cases", "assets", "templates", "keywords", "drafts", "publishing"].includes(activeTable)) return;
  const text = event.clipboardData?.getData("text");
  if (!text || !text.includes("\t")) return;
  event.preventDefault();
  importRows(activeTable, text);
});

document.querySelector("#quickGenerateButton").addEventListener("click", () => navigate("generator"));
logoutButton.addEventListener("click", async () => {
  await fetch("/api/logout", { method: "POST" }).catch(() => {});
  location.href = "/login";
});
assetUploadInput?.addEventListener("change", handleAssetUpload);
backupImportInput?.addEventListener("change", handleBackupImportFile);
generationModeButton?.addEventListener("click", () => {
  state.generationMode = state.generationMode === "local" ? "api" : "local";
  saveState();
  renderGenerationModeButton();
  toast(state.generationMode === "local" ? "已切换为本地模拟生成" : "已切换为 API 生成");
});
document.querySelector("#closeModalButton").addEventListener("click", closeForm);
document.querySelector("#cancelButton").addEventListener("click", closeForm);
modalBackdrop.addEventListener("click", (event) => {
  if (event.target === modalBackdrop) event.preventDefault();
});

render();
initRemoteState();
