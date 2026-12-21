import { app } from "electron";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

declare const __YZ_BRAND_BUILD__: boolean;
declare const __YZ_RUOYI_BASE_URL__: string;

// 必须先于业务模块的静态导入执行，services/paths 在模块加载时缓存数据根。
// 此入口独立打包，business.js 保持外部动态导入，避免拆包把业务副作用提前。
if (__YZ_BRAND_BUILD__) {
  process.env.ZCODE_IS_YZ_PRODUCT = "1";
  process.env.ZCODE_PRODUCT_DATA_DIR = ".yzcode";
  process.env.ZCODE_ENV = "production";
  process.env.ZCODE_RUOYI_BASE_URL = __YZ_RUOYI_BASE_URL__;
  const bootstrapHome =
    process.env.ZCODE_DESKTOP_HOME_DIR?.trim() ||
    process.env.HOME?.trim() ||
    process.env.USERPROFILE?.trim() ||
    homedir();
  let selectedBaseDir: string | undefined;
  try {
    const settings = JSON.parse(
      readFileSync(
        join(bootstrapHome, ".yzcode", "v2", "setting.json"),
        "utf8",
      ),
    );
    selectedBaseDir =
      typeof settings.dataBaseDir === "string"
        ? settings.dataBaseDir.trim()
        : undefined;
  } catch {
    // 首次启动或设置损坏沿用默认根，设置服务负责后续诊断与隔离损坏文件。
  }
  process.env.ZCODE_DATA_BASE_DIR =
    process.env.ZCODE_DATA_BASE_DIR?.trim() || selectedBaseDir || homedir();
  delete process.env.ZCODE_SESSION_DB;
  process.env.ZCODE_SESSION_DB_PATH = join(process.env.ZCODE_DATA_BASE_DIR, ".yzcode", "cli", "db", "db.sqlite");
  delete process.env.ZCODE_HOME;
  delete process.env.ZCODE_STORAGE_DIR;
  delete process.env.ZCODE_CREDENTIALS_FILE;
  if (app.isPackaged) {
    app.setName("YZCode");
    app.setPath("userData", join(app.getPath("appData"), "YZCode"));
  }
} else {
  // 产品身份只取编译期标志，外部 shell 不能把普通包切成 YZ。
  delete process.env.ZCODE_IS_YZ_PRODUCT;
  delete process.env.ZCODE_PRODUCT_DATA_DIR;
}

const businessModule = "./business.js";
await import(businessModule);
