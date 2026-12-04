import fs from 'fs';
import path from 'path';
import { S3Client, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { nanoid } from 'nanoid';
import { env } from '../config/env.js';

const LOCAL_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads');

export interface StoredFileResult {
  url: string;
  storageKey: string;
}

function getS3Client(): S3Client | null {
  if (env.storageProvider !== 's3' || !env.s3AccessKeyId || !env.s3SecretAccessKey) {
    return null;
  }
  return new S3Client({
    region: env.s3Region,
    endpoint: env.s3Endpoint || undefined,
    credentials: {
      accessKeyId: env.s3AccessKeyId,
      secretAccessKey: env.s3SecretAccessKey,
    },
    forcePathStyle: Boolean(env.s3Endpoint),
  });
}

export function getLocalUploadDir(): string {
  return LOCAL_UPLOAD_DIR;
}

export async function uploadFileToStorage(
  buffer: Buffer,
  folder: 'audio' | 'artwork' | 'avatars',
  originalName: string,
  mimeType: string
): Promise<StoredFileResult> {
  const ext = path.extname(originalName).toLowerCase() || '.bin';
  const safeKey = `${folder}/${Date.now()}-${nanoid(10)}${ext}`;

  const s3 = getS3Client();
  if (s3) {
    await s3.send(
      new PutObjectCommand({
        Bucket: env.s3Bucket,
        Key: safeKey,
        Body: buffer,
        ContentType: mimeType,
      })
    );
    const baseUrl = env.s3PublicBaseUrl
      ? env.s3PublicBaseUrl.replace(/\/+$/, '')
      : `https://${env.s3Bucket}.s3.${env.s3Region}.amazonaws.com`;
    return {
      url: `${baseUrl}/${safeKey}`,
      storageKey: safeKey,
    };
  }

  // Local disk fallback for development (served via /uploads)
  const targetDir = path.join(LOCAL_UPLOAD_DIR, folder);
  await fs.promises.mkdir(targetDir, { recursive: true });
  const diskPath = path.join(LOCAL_UPLOAD_DIR, safeKey);
  await fs.promises.writeFile(diskPath, buffer);
  return {
    url: `/uploads/${safeKey}`,
    storageKey: safeKey,
  };
}

export async function deleteFileFromStorage(storageKey: string): Promise<void> {
  if (!storageKey) return;
  const s3 = getS3Client();
  if (s3) {
    try {
      await s3.send(
        new DeleteObjectCommand({
          Bucket: env.s3Bucket,
          Key: storageKey,
        })
      );
    } catch (err) {
      console.warn('[Storage] Failed to delete S3 object:', storageKey, err);
    }
    return;
  }

  const diskPath = path.join(LOCAL_UPLOAD_DIR, storageKey);
  if (fs.existsSync(diskPath)) {
    await fs.promises.unlink(diskPath).catch(() => {});
  }
}
