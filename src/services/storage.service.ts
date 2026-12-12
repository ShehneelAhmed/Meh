import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { env } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { validateImageBuffer } from "@/lib/security";

export interface StoredFileResult {
  url: string;
  provider: "local" | "cloudinary";
  publicId?: string;
}

export interface StorageAdapter {
  uploadImage(buffer: Buffer, mimeType: string, folder?: string): Promise<StoredFileResult>;
}

class LocalStorageAdapter implements StorageAdapter {
  async uploadImage(buffer: Buffer, mimeType: string, folder = "general"): Promise<StoredFileResult> {
    const check = validateImageBuffer(buffer, mimeType);
    if (!check.valid) {
      throw new AppError(check.error || "Invalid image file", 400, "INVALID_UPLOAD");
    }
    const safeFolder = folder.replace(/[^a-z0-9_-]/gi, "").toLowerCase() || "general";
    const filename = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${check.ext}`;
    const dir = path.join(process.cwd(), "public", "uploads", safeFolder);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, filename), buffer);
    return {
      url: `/uploads/${safeFolder}/${filename}`,
      provider: "local",
    };
  }
}

class CloudinaryStorageAdapter implements StorageAdapter {
  async uploadImage(buffer: Buffer, mimeType: string, folder = "meh"): Promise<StoredFileResult> {
    const check = validateImageBuffer(buffer, mimeType);
    if (!check.valid) {
      throw new AppError(check.error || "Invalid image file", 400, "INVALID_UPLOAD");
    }
    if (
      !env.storage.cloudinaryCloudName ||
      !env.storage.cloudinaryApiKey ||
      !env.storage.cloudinaryApiSecret
    ) {
      return new LocalStorageAdapter().uploadImage(buffer, mimeType, folder);
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const paramsToSign = `folder=${folder}&timestamp=${timestamp}${env.storage.cloudinaryApiSecret}`;
    const signature = crypto.createHash("sha1").update(paramsToSign).digest("hex");

    const form = new FormData();
    const base64 = `data:${mimeType};base64,${buffer.toString("base64")}`;
    form.append("file", base64);
    form.append("folder", folder);
    form.append("timestamp", String(timestamp));
    form.append("api_key", env.storage.cloudinaryApiKey);
    form.append("signature", signature);

    const res = await fetch(
      `https://api.cloudinary.com/v1_1/${env.storage.cloudinaryCloudName}/image/upload`,
      { method: "POST", body: form }
    );
    if (!res.ok) {
      const txt = await res.text();
      throw new AppError(`Cloudinary upload failed: ${txt}`, 502, "STORAGE_UPLOAD_FAILED");
    }
    const data = (await res.json()) as { secure_url: string; public_id: string };
    return {
      url: data.secure_url,
      provider: "cloudinary",
      publicId: data.public_id,
    };
  }
}

export function getStorageAdapter(): StorageAdapter {
  if (env.storage.provider === "cloudinary") {
    return new CloudinaryStorageAdapter();
  }
  return new LocalStorageAdapter();
}
