import mongoose from 'mongoose';
import { env } from './env.js';

let memoryServer: { stop: () => Promise<boolean>; getUri: () => string } | null = null;

export async function connectDatabase(): Promise<{ mode: 'atlas' | 'memory'; uri: string }> {
  if (env.mongodbUri && !env.useInMemoryDb) {
    await mongoose.connect(env.mongodbUri);
    console.log('[DB] Connected to MongoDB Atlas / external MongoDB');
    return { mode: 'atlas', uri: env.mongodbUri };
  }

  // Fallback to in-memory MongoDB for friction-free local dev & automated tests
  const { MongoMemoryServer } = await import('mongodb-memory-server');
  const instance = await MongoMemoryServer.create({
    instance: { dbName: 'tunetogether' },
  });
  memoryServer = instance;
  const uri = instance.getUri();
  await mongoose.connect(uri);
  console.log('[DB] Connected to local in-memory MongoDB (set MONGODB_URI in backend/.env for MongoDB Atlas)');
  return { mode: 'memory', uri };
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}
