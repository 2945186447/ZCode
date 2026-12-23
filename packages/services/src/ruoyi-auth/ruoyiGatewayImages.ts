import { constants } from "node:fs";
import { lstat, open, realpath, unlink } from "node:fs/promises";
import { extname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { randomUUID } from "node:crypto";
import { z } from "zod";

const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
const MAX_BASE64_LENGTH = Math.ceil(MAX_IMAGE_BYTES / 3) * 4;
const MAX_RESPONSE_BYTES = MAX_BASE64_LENGTH + 64 * 1024;
const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const imageMime = new Map<string, string>([
  [".png", "image/png"],
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".webp", "image/webp"],
]);

export interface RuoyiGatewayImageInput {
  readonly workspacePath: string;
  readonly sessionId: string;
  readonly prompt: string;
  readonly modelId?: string;
  readonly size?: "auto" | "1024x1024" | "1536x1024" | "1024x1536";
  readonly quality?: "auto" | "low" | "medium" | "high";
  readonly style?: "vivid" | "natural";
  readonly n?: number;
  readonly response_format?: "url" | "b64_json";
  readonly imagePath?: string;
  readonly assertOwner: () => void;
}

export class RuoyiGatewayImageError extends Error {
  override readonly name = "RuoyiGatewayImageError";
}

function assertContained(root: string, candidate: string): string {
  const resolved = resolve(candidate);
  const child = relative(root, resolved);
  if (!child || child === ".." || child.startsWith(`..${sep}`) || isAbsolute(child))
    throw new RuoyiGatewayImageError("Image path must be inside the active workspace");
  return resolved;
}

function imageExtension(bytes: Buffer): ".png" | ".jpg" | ".webp" | undefined {
  if (bytes.subarray(0, 8).equals(pngSignature)) return ".png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return ".jpg";
  if (bytes.toString("latin1", 0, 4) === "RIFF" && bytes.toString("latin1", 8, 12) === "WEBP")
    return ".webp";
  return undefined;
}

async function readWorkspaceImage(
  root: string,
  rawPath: string,
): Promise<{
  bytes: Uint8Array<ArrayBuffer>;
  filename: string;
  contentType: string;
}> {
  const segments = rawPath.split(/[\\/]/u);
  if (
    rawPath.includes(":") ||
    rawPath.includes("\0") ||
    segments.some((part) => !part || part === "." || part === ".." || /[. ]$/u.test(part))
  )
    throw new RuoyiGatewayImageError("Edit input must be a workspace-relative image path");
  const requested = assertContained(root, join(root, ...segments));
  const child = relative(root, requested);
  let current = root;
  for (const segment of child.split(sep)) {
    current = join(current, segment);
    const entry = await lstat(current);
    if (entry.isSymbolicLink()) throw new RuoyiGatewayImageError("Symbolic links are not accepted");
  }
  const before = await lstat(current);
  const contentType = imageMime.get(extname(current).toLowerCase());
  if (!before.isFile() || !contentType || before.size > MAX_IMAGE_BYTES)
    throw new RuoyiGatewayImageError("Edit input must be a PNG, JPEG, or WebP file up to 20 MB");
  if ((await realpath(current)) !== current)
    throw new RuoyiGatewayImageError("Edit input must resolve inside the active workspace");
  const handle = await open(
    current,
    constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0),
  );
  try {
    const opened = await handle.stat();
    if (
      !opened.isFile() ||
      opened.dev !== before.dev ||
      opened.ino !== before.ino ||
      (await realpath(current)) !== current
    )
      throw new RuoyiGatewayImageError("Edit input changed while opening");
    const bytes = new Uint8Array(Math.min(opened.size + 1, MAX_IMAGE_BYTES + 1));
    let used = 0;
    while (used < bytes.length) {
      const { bytesRead } = await handle.read(bytes, used, bytes.length - used, used);
      if (!bytesRead) break;
      used += bytesRead;
    }
    if (used !== opened.size || used > MAX_IMAGE_BYTES)
      throw new RuoyiGatewayImageError("Edit input changed or exceeds 20 MB");
    const data = bytes.subarray(0, used);
    const extension = imageExtension(Buffer.from(data.buffer, data.byteOffset, data.byteLength));
    if (!extension || imageMime.get(extension) !== contentType)
      throw new RuoyiGatewayImageError("Edit input does not match its declared image type");
    return { bytes: data, filename: `input${extension}`, contentType };
  } finally {
    await handle.close();
  }
}

async function saveNewImage(
  root: string,
  bytes: Buffer,
  extension: string,
  assertCurrent: () => void,
): Promise<string> {
  const leaf = `generated-image-${randomUUID()}${extension}`;
  const absolute = assertContained(root, join(root, leaf));
  if ((await realpath(root)) !== root) throw new RuoyiGatewayImageError("Image workspace changed");
  assertCurrent();
  const handle = await open(
    absolute,
    constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | (constants.O_NOFOLLOW ?? 0),
    0o600,
  );
  const created = await handle.stat().catch(() => undefined);
  try {
    if (!created || (await realpath(absolute)) !== absolute)
      throw new RuoyiGatewayImageError("Image output escaped the workspace");
    assertCurrent();
    await handle.writeFile(bytes);
    await handle.close();
    const current = await lstat(absolute);
    if (
      current.dev !== created.dev ||
      current.ino !== created.ino ||
      (await realpath(absolute)) !== absolute
    )
      throw new RuoyiGatewayImageError("Image output changed while writing");
    assertCurrent();
    return leaf;
  } catch (error) {
    await handle.close().catch(() => {});
    const current = await lstat(absolute).catch(() => undefined);
    if (
      created &&
      current?.dev === created.dev &&
      current.ino === created.ino &&
      (await realpath(absolute).catch(() => undefined)) === absolute
    ) {
      await unlink(absolute).catch(() => {});
    }
    throw error;
  }
}

const MAX_ERROR_RESPONSE_BYTES = 16 * 1024;
const gatewayErrorSummaries = new Map<string, string>([
  ["model_not_found", "Model not found"],
  ["invalid_request_error", "Invalid request"],
  ["invalid_api_key", "Gateway authentication failed"],
  ["insufficient_quota", "Insufficient gateway quota"],
  ["rate_limit_exceeded", "Gateway rate limit exceeded"],
]);
const gatewayErrorSchema = z.object({
  code: z.string().optional(),
  error: z.object({ code: z.string().optional() }).optional().catch(undefined),
});
const imageResponseSchema = z.object({
  data: z.tuple([
    z
      .object({
        b64_json: z.string().min(1).max(MAX_BASE64_LENGTH).optional(),
        url: z.string().url().optional(),
      })
      .refine(
        (value) => Boolean(value.b64_json || value.url),
        "Image result must include b64_json or url",
      ),
  ]),
});

async function readGatewayError(response: Response): Promise<string | undefined> {
  if (!response.body) return undefined;
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_ERROR_RESPONSE_BYTES) return undefined;
      chunks.push(value);
    }
    // 网关可能回显凭据或提示词；只输出本地定义的文案，不透传任何上游字符串。
    const parsed = gatewayErrorSchema.safeParse(
      JSON.parse(Buffer.concat(chunks, total).toString("utf8")),
    );
    if (!parsed.success) return undefined;
    return (
      gatewayErrorSummaries.get(parsed.data.error?.code ?? "") ??
      gatewayErrorSummaries.get(parsed.data.code ?? "")
    );
  } catch {
    return undefined;
  } finally {
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

async function readGatewayImage(
  response: Response,
  gatewayOrigin: string,
  fetchImpl: (input: string | URL, init?: RequestInit) => Promise<Response>,
  signal: AbortSignal,
): Promise<Buffer> {
  if (!response.body) throw new RuoyiGatewayImageError("Image gateway returned no response body");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_RESPONSE_BYTES)
        throw new RuoyiGatewayImageError("Image gateway response exceeds the size limit");
      chunks.push(value);
    }
  } finally {
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  let payload: unknown;
  try {
    payload = JSON.parse(Buffer.concat(chunks, total).toString("utf8"));
  } catch {
    // #region agent log
    void fetch("http://127.0.0.1:7420/ingest/e743d2b8-b568-422a-af9e-f0fd422a586c", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Debug-Session-Id": "da1077" },
      body: JSON.stringify({
        sessionId: "da1077",
        runId: "image-response",
        hypothesisId: "H1",
        location: "ruoyiGatewayImages.ts:235",
        message: "image response JSON parse failed",
        data: {
          contentType: response.headers.get("content-type"),
          contentLength: response.headers.get("content-length"),
          bytes: total,
        },
        timestamp: Date.now(),
      }),
    }).catch(() => {});
    // #endregion
    throw new RuoyiGatewayImageError("Image gateway returned invalid JSON");
  }
  const parsedPayload =
    payload && typeof payload === "object" && !Array.isArray(payload)
      ? (payload as Record<string, unknown>)
      : undefined;
  const payloadData = Array.isArray(parsedPayload?.data) ? parsedPayload.data : undefined;
  // #region agent log
  void fetch("http://127.0.0.1:7420/ingest/e743d2b8-b568-422a-af9e-f0fd422a586c", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Debug-Session-Id": "da1077" },
    body: JSON.stringify({
      sessionId: "da1077",
      runId: "image-response",
      hypothesisId: "H2",
      location: "ruoyiGatewayImages.ts:244",
      message: "image response parsed",
      data: {
        contentType: response.headers.get("content-type"),
        contentLength: response.headers.get("content-length"),
        bytes: total,
        topLevel: Object.keys(parsedPayload ?? {}),
        dataType: payloadData ? "array" : typeof parsedPayload?.data,
        firstKeys:
          payloadData?.[0] && typeof payloadData[0] === "object" ? Object.keys(payloadData[0]) : [],
      },
      timestamp: Date.now(),
    }),
  }).catch(() => {});
  // #endregion
  const parsed = imageResponseSchema.safeParse(payload);
  if (!parsed.success)
    throw new RuoyiGatewayImageError(
      "Image gateway must return one base64 image or a same-gateway image URL",
    );
  const result = parsed.data.data[0];
  let bytes: Buffer;
  if (result.b64_json) {
    bytes = Buffer.from(result.b64_json, "base64");
    if (
      !bytes.length ||
      bytes.length > MAX_IMAGE_BYTES ||
      bytes.toString("base64") !== result.b64_json
    )
      throw new RuoyiGatewayImageError("Image gateway returned invalid or oversized base64 data");
  } else if (result.url) {
    const imageUrl = new URL(result.url);
    const expectedOrigin = new URL(gatewayOrigin);
    if (
      imageUrl.origin !== expectedOrigin.origin ||
      imageUrl.username ||
      imageUrl.password ||
      imageUrl.search ||
      imageUrl.hash
    )
      throw new RuoyiGatewayImageError("Image gateway returned an unsafe image URL");
    const imageResponse = await fetchImpl(imageUrl, {
      redirect: "error",
      credentials: "omit",
      signal,
    });
    if (!imageResponse.ok) throw new RuoyiGatewayImageError("Image gateway image URL failed");
    const contentLength = Number(imageResponse.headers.get("content-length"));
    if (Number.isFinite(contentLength) && contentLength > MAX_IMAGE_BYTES)
      throw new RuoyiGatewayImageError("Image gateway image exceeds the size limit");
    if (!imageResponse.body)
      throw new RuoyiGatewayImageError("Image gateway image URL returned no body");
    const reader = imageResponse.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > MAX_IMAGE_BYTES)
          throw new RuoyiGatewayImageError("Image gateway image exceeds the size limit");
        chunks.push(value);
      }
    } finally {
      void reader.cancel().catch(() => {});
      reader.releaseLock();
    }
    bytes = Buffer.concat(chunks, total);
  } else {
    throw new RuoyiGatewayImageError("Image gateway returned no image result");
  }
  return bytes;
}

export async function executeRuoyiGatewayImage(options: {
  input: RuoyiGatewayImageInput;
  apiKey: string;
  baseUrl: string;
  modelIds: readonly string[];
  signal: AbortSignal;
  assertCurrent: () => void;
  fetchImpl: (input: string | URL, init?: RequestInit) => Promise<Response>;
}): Promise<{ modelId: string; outputPath: string }> {
  const { input } = options;
  const candidates = [
    ...new Set(options.modelIds.filter((id) => id.toLowerCase().startsWith("gpt-image"))),
  ];
  if (!candidates.length) throw new RuoyiGatewayImageError("No gpt-image model is available");
  const modelId = input.modelId ?? (candidates.length === 1 ? candidates[0] : undefined);
  if (!modelId || !candidates.includes(modelId)) {
    const listedModels = candidates.slice(0, 10).join(", ");
    throw new RuoyiGatewayImageError(
      `Select an available gpt-image model explicitly: ${listedModels}`,
    );
  }
  const imagePath = input.imagePath;
  const optionalParameters = {
    ...(input.size ? { size: input.size } : {}),
    ...(input.quality ? { quality: input.quality } : {}),
    ...(input.style ? { style: input.style } : {}),
    ...(input.n !== undefined ? { n: input.n } : {}),
    ...(input.response_format ? { response_format: input.response_format } : {}),
  };
  const endpoint = new URL(options.baseUrl);
  if (
    !/^https?:$/u.test(endpoint.protocol) ||
    endpoint.username ||
    endpoint.password ||
    endpoint.search ||
    endpoint.hash
  )
    throw new RuoyiGatewayImageError("Invalid image gateway base URL");
  const basePath = endpoint.pathname.replace(/\/+$/u, "");
  endpoint.pathname = `${basePath || "/v1"}/images/${imagePath !== undefined ? "edits" : "generations"}`;
  const signal = AbortSignal.any([options.signal, AbortSignal.timeout(240_000)]);
  const assertCurrent = () => {
    input.assertOwner();
    options.assertCurrent();
    signal.throwIfAborted();
  };
  try {
    assertCurrent();
    const root = await realpath(input.workspacePath);
    if (/^[/\\]{2}/u.test(root) || !(await lstat(root)).isDirectory())
      throw new RuoyiGatewayImageError("Image workspace must be a local directory");
    const headers = new Headers({
      Authorization: `Bearer ${options.apiKey}`,
      Accept: "application/json",
    });
    let body: string | ArrayBuffer;
    if (imagePath !== undefined) {
      const image = await readWorkspaceImage(root, imagePath);
      const form = new FormData();
      form.set("model", modelId);
      form.set("prompt", input.prompt);
      for (const [key, value] of Object.entries(optionalParameters)) form.set(key, String(value));
      form.set("image", new Blob([image.bytes], { type: image.contentType }), image.filename);
      // 将 multipart 转成标准字节，兼容代理路径使用的独立 Undici fetch。
      const multipart = new Response(form);
      headers.set("Content-Type", multipart.headers.get("content-type")!);
      body = await multipart.arrayBuffer();
    } else {
      headers.set("Content-Type", "application/json");
      body = JSON.stringify({ model: modelId, prompt: input.prompt, ...optionalParameters });
    }
    assertCurrent();
    const response = await options.fetchImpl(endpoint, {
      method: "POST",
      headers,
      body,
      redirect: "error",
      credentials: "omit",
      signal,
    });
    if (!response.ok) {
      const detail = await readGatewayError(response);
      throw new RuoyiGatewayImageError(
        `Image gateway request failed (${response.status})${detail ? `: ${detail}` : ""}`,
      );
    }
    const imageBytes = await readGatewayImage(response, options.baseUrl, options.fetchImpl, signal);
    const extension = imageExtension(imageBytes);
    if (!extension)
      throw new RuoyiGatewayImageError("Image gateway returned an unsupported image type");
    const outputPath = await saveNewImage(root, imageBytes, extension, assertCurrent);
    return { modelId, outputPath };
  } catch (error) {
    if (signal.aborted)
      throw new RuoyiGatewayImageError("Image request was cancelled or its session changed");
    if (error instanceof RuoyiGatewayImageError) throw error;
    throw new RuoyiGatewayImageError("RuoYi image gateway request failed");
  }
}
