import { MongoClient } from 'mongodb';

const DEFAULT_DB_NAME = 'aiclub_telemetry';

function resolveDbName(uri) {
  if (process.env.MONGODB_DB && process.env.MONGODB_DB.trim()) {
    return process.env.MONGODB_DB.trim();
  }
  try {
    const parsed = new URL(uri);
    const dbFromPath = parsed.pathname.replace(/^\/+/, '').trim();
    if (dbFromPath) return dbFromPath;
  } catch {
    // Fall back to default DB name for non-standard URIs
  }
  return DEFAULT_DB_NAME;
}

export function isMongoConfigured() {
  return Boolean(process.env.MONGODB_URI && process.env.MONGODB_URI.trim());
}

/**
 * Returns a cached MongoDB Db instance (safe for Next.js dev HMR and serverless runtimes).
 * Throws only if connection fails when MONGODB_URI is configured; returns null if unconfigured.
 */
export async function getMongoDb() {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) return null;

  if (!globalThis.__aiclubMongoClientPromise) {
    const client = new MongoClient(uri, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 5000,
    });
    globalThis.__aiclubMongoClientPromise = client.connect().catch((err) => {
      globalThis.__aiclubMongoClientPromise = null;
      throw err;
    });
  }

  const client = await globalThis.__aiclubMongoClientPromise;
  return client.db(resolveDbName(uri));
}
