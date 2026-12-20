import pg from 'pg';
import { createApp } from '../src/app.js';
import { createPool } from '../src/db/database.js';
import { createAuthService } from '../src/services/authService.js';

// The tests use the sample data (database/A0_sample_source_data.sql).
export const FORREST_GUMP = 'tt0109830';
export const THE_MATRIX = 'tt0133093';
export const TOM_HANKS = 'nm0000158';

export function testDatabaseUrl(): string {
  const url = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!url) throw new Error('Set TEST_DATABASE_URL (see .env.example)');
  return url;
}

export const testAuth = () =>
  createAuthService({
    jwtSecret: 'test-secret-that-is-at-least-32-characters-long',
    jwtExpiresIn: '5m',
    bcryptRounds: 4, // fast hashing in tests only
  });

/** An app wired exactly like production, but no server is started. */
export function createTestApp(): { app: ReturnType<typeof createApp>; pool: pg.Pool } {
  const pool = createPool(testDatabaseUrl());
  const app = createApp({
    pool,
    auth: testAuth(),
    corsOrigins: ['http://localhost:5173'],
    logError: () => undefined,
  });
  return { app, pool };
}

export const uniqueName = (prefix: string) =>
  `${prefix}_${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
