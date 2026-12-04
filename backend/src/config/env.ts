import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

export interface IceServerConfig {
  urls: string | string[];
  username?: string;
  credential?: string;
}

function parseIceServers(raw?: string): IceServerConfig[] {
  const fallback: IceServerConfig[] = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ];
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export const env = {
  port: Number(process.env.PORT || 5000),
  nodeEnv: process.env.NODE_ENV || 'development',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  mongodbUri: process.env.MONGODB_URI || '',
  useInMemoryDb:
    process.env.USE_IN_MEMORY_DB === 'true' || !process.env.MONGODB_URI,
  jwtSecret:
    process.env.JWT_SECRET || 'dev_tunetogether_jwt_secret_change_in_prod_32c',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  jwtResetSecret:
    process.env.JWT_RESET_SECRET || 'dev_tunetogether_reset_secret_change_32c',
  storageProvider: (process.env.STORAGE_PROVIDER || 'local') as 'local' | 's3',
  s3Bucket: process.env.S3_BUCKET || 'tunetogether-audio',
  s3Region: process.env.S3_REGION || 'auto',
  s3Endpoint: process.env.S3_ENDPOINT || '',
  s3AccessKeyId: process.env.S3_ACCESS_KEY_ID || '',
  s3SecretAccessKey: process.env.S3_SECRET_ACCESS_KEY || '',
  s3PublicBaseUrl: process.env.S3_PUBLIC_BASE_URL || '',
  maxAudioSizeMb: Number(process.env.MAX_AUDIO_SIZE_MB || 25),
  maxImageSizeMb: Number(process.env.MAX_IMAGE_SIZE_MB || 5),
  webrtcIceServers: parseIceServers(process.env.WEBRTC_ICE_SERVERS),
  adminEmail: process.env.ADMIN_EMAIL || 'admin@tunetogether.app',
  adminPassword: process.env.ADMIN_PASSWORD || 'Admin@TuneTogether2026!',
};
