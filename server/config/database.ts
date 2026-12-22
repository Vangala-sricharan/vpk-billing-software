import mongoose from 'mongoose';
import { env, getRuntimeMongoUri } from './env.ts';
import { BillModel } from '../models/Bill.ts';
import { DailySequenceModel } from '../models/DailySequence.ts';
import { KhathaEntryModel } from '../models/KhathaEntry.ts';

export interface DatabaseStatus {
  configured: boolean;
  connected: boolean;
  dbName: string;
  host: string | null;
  error: string | null;
  errorKind: 'missing_uri' | 'bad_auth' | 'network' | 'other' | null;
}

let lastConnectionError: string | null = null;
let lastErrorKind: DatabaseStatus['errorKind'] = null;

function analyzeUriFormat(uri: string): { hasAngleBrackets: boolean; hasExtraAtSign: boolean } {
  const withoutScheme = uri.replace(/^mongodb(\+srv)?:\/\//i, '');
  const firstSlash = withoutScheme.indexOf('/');
  const authority = firstSlash >= 0 ? withoutScheme.slice(0, firstSlash) : withoutScheme;
  const lastAt = authority.lastIndexOf('@');
  if (lastAt < 0) {
    return { hasAngleBrackets: false, hasExtraAtSign: false };
  }
  const userInfo = authority.slice(0, lastAt);
  const hasAngleBrackets = /<[^>]*>/.test(userInfo);
  const hasExtraAtSign = userInfo.includes('@');
  return { hasAngleBrackets, hasExtraAtSign };
}

function classifyAndSanitizeError(err: unknown, uri: string): {
  message: string;
  kind: DatabaseStatus['errorKind'];
} {
  const raw = err instanceof Error ? err.message : 'Unable to connect to MongoDB.';
  const redacted = raw.replace(/mongodb(\+srv)?:\/\/[^\s]+/gi, '[redacted-uri]');
  const lower = redacted.toLowerCase();

  if (lower.includes('bad auth') || lower.includes('authentication failed')) {
    const hints = analyzeUriFormat(uri);
    if (hints.hasAngleBrackets) {
      return {
        kind: 'bad_auth',
        message:
          'MongoDB Atlas authentication failed: remove the < and > brackets around your username or password in MONGODB_URI, then retry.',
      };
    }
    if (hints.hasExtraAtSign) {
      return {
        kind: 'bad_auth',
        message:
          'MongoDB Atlas authentication failed: your password contains an unencoded "@" character. Replace "@" with "%40" in MONGODB_URI, then retry.',
      };
    }
    return {
      kind: 'bad_auth',
      message:
        'MongoDB Atlas authentication failed (bad auth). Verify your Database Access username/password, URL-encode special characters in the password (such as @ : / ? # %), and update MONGODB_URI in Secrets.',
    };
  }

  if (
    lower.includes('enotfound') ||
    lower.includes('econnrefused') ||
    lower.includes('server selection timed out') ||
    lower.includes('ssl') ||
    lower.includes('tls')
  ) {
    return {
      kind: 'network',
      message: `Unable to reach MongoDB Atlas (${redacted.slice(0, 140)}). Check cluster hostname and Atlas Network Access IP allowlist.`,
    };
  }

  return {
    kind: 'other',
    message: redacted.slice(0, 220),
  };
}

export function isDatabaseConnected(): boolean {
  return mongoose.connection.readyState === 1;
}

export function getDatabaseStatus(): DatabaseStatus {
  const connected = isDatabaseConnected();
  const configured = Boolean(getRuntimeMongoUri());
  return {
    configured,
    connected,
    dbName: connected && mongoose.connection.db ? mongoose.connection.db.databaseName : env.mongodbDbName,
    host: connected ? mongoose.connection.host || null : null,
    error: connected ? null : lastConnectionError,
    errorKind: connected ? null : lastErrorKind,
  };
}

interface VpkMongooseCache {
  connectPromise: Promise<DatabaseStatus> | null;
  indexesEnsured: boolean;
}

const globalForMongoose = globalThis as typeof globalThis & {
  __vpkMongooseCache?: VpkMongooseCache;
};

const dbCache: VpkMongooseCache = (globalForMongoose.__vpkMongooseCache ??= {
  connectPromise: null,
  indexesEnsured: false,
});

async function ensureIndexes(): Promise<void> {
  if (dbCache.indexesEnsured) return;
  await Promise.all([
    DailySequenceModel.createIndexes(),
    BillModel.createIndexes(),
    KhathaEntryModel.createIndexes(),
  ]);
  dbCache.indexesEnsured = true;
}

export async function connectToDatabase(): Promise<DatabaseStatus> {
  if (isDatabaseConnected()) {
    return getDatabaseStatus();
  }

  const runtimeUri = getRuntimeMongoUri();
  if (!runtimeUri) {
    lastErrorKind = 'missing_uri';
    lastConnectionError = 'MONGODB_URI is not configured in the server environment.';
    return getDatabaseStatus();
  }

  if (dbCache.connectPromise) {
    return dbCache.connectPromise;
  }

  dbCache.connectPromise = (async () => {
    try {
      await mongoose.connect(runtimeUri, {
        dbName: env.mongodbDbName,
        serverSelectionTimeoutMS: 8000,
        socketTimeoutMS: 30000,
        maxPoolSize: 5,
        bufferCommands: false,
      });

      await ensureIndexes();
      lastConnectionError = null;
      lastErrorKind = null;
    } catch (err) {
      dbCache.indexesEnsured = false;
      const classified = classifyAndSanitizeError(err, runtimeUri);
      lastConnectionError = classified.message;
      lastErrorKind = classified.kind;
      if (mongoose.connection.readyState !== 0) {
        try {
          await mongoose.disconnect();
        } catch {
          // Ignore disconnect errors during failed boot
        }
      }
    } finally {
      dbCache.connectPromise = null;
    }

    return getDatabaseStatus();
  })();

  return dbCache.connectPromise;
}

export function isTransactionUnsupportedError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const msg = err instanceof Error ? err.message : '';
  const code = (err as { code?: number }).code;
  return (
    code === 20 ||
    msg.includes('Transaction numbers are only allowed on a replica set member') ||
    msg.includes('does not support retryable writes')
  );
}

mongoose.connection.on('disconnected', () => {
  if (!lastConnectionError && env.mongodbUri) {
    lastConnectionError = 'MongoDB connection was closed.';
  }
});

mongoose.connection.on('connected', () => {
  lastConnectionError = null;
});
