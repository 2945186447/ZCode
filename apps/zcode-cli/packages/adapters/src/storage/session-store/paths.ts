import { homedir } from "node:os";
import { join } from "node:path";

export function getDefaultSessionDbPath(): string {
  return process.env.ZCODE_PRODUCT_DATA_DIR === ".yzcode"
    ? join(process.env.ZCODE_DATA_BASE_DIR?.trim() || homedir(), ".yzcode", "cli", "db", "db.sqlite")
    : join(homedir(), ".zcode", "cli", "db", "db.sqlite");
}
