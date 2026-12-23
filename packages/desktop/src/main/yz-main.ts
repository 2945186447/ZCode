import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

import { app } from "electron";
import { resolveDesktopProductIdentity } from "../../scripts/desktop-product-identity.mjs";

declare const __YZ_RUOYI_BASE_URL__: string;

// services/paths 在加载时缓存数据根；必须先装配，再加载独立业务 bundle。
const dataDirectory = ".yzcode";
const home =
  process.env.ZCODE_DESKTOP_HOME_DIR?.trim() ||
  process.env.HOME?.trim() ||
  process.env.USERPROFILE?.trim() ||
  homedir();
const explicitBaseDir = process.env.ZCODE_DATA_BASE_DIR?.trim();
let selectedBaseDir: string | undefined;
if (!explicitBaseDir) {
  try {
    // 首次 await 前确定存储路径，避免 Electron ready/外部文件事件先于业务入口。
    const settings = JSON.parse(readFileSync(join(home, dataDirectory, "v2", "setting.json"), "utf8"));
    selectedBaseDir = typeof settings.dataBaseDir === "string" ? settings.dataBaseDir.trim() : undefined;
  } catch {
    // 首次启动及损坏文件沿用默认根，设置服务负责正式诊断。
  }
}
const dataBaseDir = explicitBaseDir || selectedBaseDir || home;
process.env.ZCODE_PRODUCT_DATA_DIR = dataDirectory;
process.env.ZCODE_DATA_BASE_DIR = dataBaseDir;
process.env.ZCODE_RUOYI_BASE_URL = __YZ_RUOYI_BASE_URL__;
process.env.ZCODE_SESSION_DB_PATH = join(dataBaseDir, dataDirectory, "cli", "db", "db.sqlite");
delete process.env.ZCODE_SESSION_DB;
delete process.env.ZCODE_HOME;
delete process.env.ZCODE_STORAGE_DIR;
delete process.env.ZCODE_CREDENTIALS_FILE;
app.setName(resolveDesktopProductIdentity().productName);

const businessModule = "./business.js";
await import(businessModule);
