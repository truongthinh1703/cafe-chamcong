import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import { Pool } from 'pg';
import { PGlite } from '@electric-sql/pglite';
import { drizzle as drizzlePg, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { drizzle as drizzlePglite, type PgliteDatabase } from 'drizzle-orm/pglite';
import * as schema from './schema';
import { BOOTSTRAP_SQL } from './bootstrap';

export type AppDb = NodePgDatabase<typeof schema> | PgliteDatabase<typeof schema>;

declare global {
  // eslint-disable-next-line no-var
  var __cafeDb: AppDb | undefined;
  // eslint-disable-next-line no-var
  var __cafeDbInitPromise: Promise<AppDb> | undefined;
  // eslint-disable-next-line no-var
  var __cafePglite: PGlite | undefined;
  // eslint-disable-next-line no-var
  var __cafePgPool: Pool | undefined;
}

async function initDbInternal(): Promise<AppDb> {
  const databaseUrl = process.env.DATABASE_URL?.trim();

  if (databaseUrl && databaseUrl.startsWith('postgres')) {
    const pool =
      globalThis.__cafePgPool ??
      new Pool({
        connectionString: databaseUrl,
        max: 5,
        idleTimeoutMillis: 20000,
        connectionTimeoutMillis: 10000,
        ssl: databaseUrl.includes('localhost') || databaseUrl.includes('127.0.0.1')
          ? false
          : { rejectUnauthorized: false },
      });
    globalThis.__cafePgPool = pool;

    await pool.query(BOOTSTRAP_SQL);
    const db = drizzlePg(pool, { schema });
    await ensureMinimalDefaults(db);
    globalThis.__cafeDb = db;
    return db;
  }

  // Local zero-install PostgreSQL via PGlite
  const dataDir = path.join(process.cwd(), '.data', 'pglite');
  fs.mkdirSync(dataDir, { recursive: true });
  const client = globalThis.__cafePglite ?? new PGlite(dataDir);
  globalThis.__cafePglite = client;
  await client.waitReady;
  await client.exec(BOOTSTRAP_SQL);

  const db = drizzlePglite(client, { schema });
  await ensureMinimalDefaults(db);
  globalThis.__cafeDb = db;
  return db;
}

async function ensureMinimalDefaults(db: AppDb) {
  const existingSettings = await db.select().from(schema.shopSettings).limit(1);
  if (existingSettings.length === 0) {
    const secret = crypto.randomBytes(24).toString('hex');
    await db
      .insert(schema.shopSettings)
      .values({
        id: 'default',
        shopName: 'Tiệm Cafe',
        shopAddress: '123 Nguyễn Huệ, Q.1, TP.HCM',
        timezone: 'Asia/Ho_Chi_Minh',
        kioskSecret: secret,
        kioskPin: '1234',
        qrStepSeconds: 30,
        requireSelfie: true,
        enableGpsCheck: false,
        gpsRadiusMeters: 80,
        gpsStrictMode: false,
        lateGraceMinutes: 5,
        earlyLeaveGraceMinutes: 5,
        roundingMinutes: 1,
        penaltyMode: 'TIERED',
        penaltyPerMinute: 2000,
        penaltyTier1MaxMinutes: 15,
        penaltyTier1Amount: 20000,
        penaltyTier2Amount: 50000,
        absentPenaltyAmount: 100000,
        missingCheckoutAfterMinutes: 120,
      })
      .onConflictDoNothing();
  }

  const existingUsers = await db.select({ id: schema.users.id }).from(schema.users).limit(1);
  if (existingUsers.length === 0) {
    const adminId = crypto.randomUUID();
    const passwordHash = await bcrypt.hash('admin123', 10);
    const today = new Date().toISOString().slice(0, 10);
    await db
      .insert(schema.users)
      .values({
        id: adminId,
        employeeCode: 'ADMIN',
        fullName: 'Chủ quán',
        phone: '0900000001',
        passwordHash,
        role: 'ADMIN',
        position: 'Chủ quán',
        hourlyRate: 0,
        isActive: true,
        hiredAt: today,
      })
      .onConflictDoNothing();
  }
}

export async function getDb(): Promise<AppDb> {
  if (globalThis.__cafeDb) return globalThis.__cafeDb;
  if (!globalThis.__cafeDbInitPromise) {
    globalThis.__cafeDbInitPromise = initDbInternal().catch((err) => {
      globalThis.__cafeDbInitPromise = undefined;
      throw err;
    });
  }
  return globalThis.__cafeDbInitPromise;
}

export * from './schema';
