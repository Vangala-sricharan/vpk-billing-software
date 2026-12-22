import dotenv from 'dotenv';

dotenv.config();

function cleanEnvValue(raw: string | undefined, fallback = ''): string {
  const trimmed = (raw ?? fallback).trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export const env = {
  nodeEnv: cleanEnvValue(process.env.NODE_ENV, 'development'),
  isProduction: cleanEnvValue(process.env.NODE_ENV) === 'production',
  port: Number(process.env.PORT) || 3000,
  mongodbUri: cleanEnvValue(process.env.MONGODB_URI),
  mongodbDbName: cleanEnvValue(process.env.MONGODB_DB_NAME, 'VPK_Billing') || 'VPK_Billing',
  timeZone: cleanEnvValue(process.env.APP_TIMEZONE, 'Asia/Kolkata') || 'Asia/Kolkata',
  appUrl: cleanEnvValue(process.env.APP_URL),
};

export function getRuntimeMongoUri(): string {
  return cleanEnvValue(process.env.MONGODB_URI) || env.mongodbUri;
}
