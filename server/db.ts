import {
  config,
  IMAGE_MODELS,
  type ImageModelTier,
  type ProviderMode,
} from './config.ts';
import {
  DEFAULT_MATERIAL_SEEDS,
  DEMO_DOLL_SEEDS,
  PERSONA_SEEDS,
  type MaterialCategory,
} from './data/seed.ts';
import { MATERIAL_PACK, MATERIAL_PACK_BY_ID, RETIRED_MATERIAL_IDS } from './data/materialPack.ts';
import { getMaterialAmounts } from './data/materialAmounts.ts';
import { LEGACY_SHARED_VISITOR_KEY } from '../src/lib/visitorKey.ts';
import type { MaterialAmount } from '../src/lib/types.ts';

import { db } from './databaseClient.ts';
export { db };

export interface MaterialRecord {
  id: string;
  label: string;
  category: MaterialCategory;
  material: string;
  visualHint: string;
  referenceImageUrl?: string;
  amounts?: MaterialAmount[];
  inStock: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface RuntimeSettings {
  nfcPublicBaseUrl: string;
  imageVendor: 'openai';
  imageModelTier: ImageModelTier;
  imageModel: string;
  chatProviderMode: ProviderMode;
  imageProviderMode: ProviderMode;
  strictMaterialConstraint: boolean;
}

async function ensureColumnExists(table: string, column: string, definition: string): Promise<void> {
  const cols = await db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    await db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

let initialization: ReturnType<typeof initialize> | undefined;
const SCHEMA_VERSION = 15;

const PICKUP_ORDERS_SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS pickup_orders (
    id TEXT PRIMARY KEY,
    ticket_seq INTEGER NOT NULL UNIQUE,
    ticket_code TEXT NOT NULL UNIQUE,
    owner_session_id TEXT NOT NULL,
    card_id TEXT,
    idempotency_key TEXT NOT NULL UNIQUE,
    customer_name TEXT NOT NULL DEFAULT '',
    persona_id TEXT NOT NULL DEFAULT '',
    persona_mbti TEXT NOT NULL DEFAULT '',
    persona_name TEXT NOT NULL DEFAULT '',
    hair_color_label TEXT NOT NULL DEFAULT '',
    fabric_choice_label TEXT NOT NULL DEFAULT '',
    robot_shell_id TEXT NOT NULL,
    robot_shell_label TEXT NOT NULL,
    robot_shell_qty TEXT NOT NULL,
    manual_items_json TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL CHECK(status IN ('pending', 'accepted', 'manual_fallback', 'ready', 'picked_up')),
    fallback_reason TEXT,
    created_at TEXT NOT NULL,
    accepted_at TEXT,
    fallback_at TEXT,
    ready_at TEXT,
    picked_up_at TEXT,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_pickup_orders_status_seq
    ON pickup_orders(status, ticket_seq DESC);
  CREATE INDEX IF NOT EXISTS idx_pickup_orders_session
    ON pickup_orders(owner_session_id, ticket_seq DESC);
  CREATE INDEX IF NOT EXISTS idx_pickup_orders_card
    ON pickup_orders(card_id)
    WHERE card_id IS NOT NULL;
`;

export function initDatabase() {
  initialization ??= initialize().catch((error) => {
    initialization = undefined;
    throw error;
  });
  return initialization;
}

async function initialize(): Promise<{ recoveredRunningVersions: number; recoveredRunningJobs: number }> {
  if (config.isVercel && !config.sessionSecret) throw new Error('SESSION_SECRET 未配置');
  const schemaVersion = async () => {
    const settingsTable = await db.prepare(
      "SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'app_settings'",
    ).get();
    if (!settingsTable) return 0;
    const row = await db.prepare(
      "SELECT value FROM app_settings WHERE key = 'schema_version'",
    ).get() as { value: string } | undefined;
    return Number(row?.value ?? 0);
  };
  const migrate = db.transaction(async () => {
    const version = await schemaVersion();
    if (version >= SCHEMA_VERSION) return;
    if (version < 1) {
      const legacy = await db.prepare('PRAGMA user_version').get() as { user_version: number };
      if (legacy.user_version < 1) await migrateAndSeed();
    }
    if (version < 2) await installMaterialPack();
    if (version < 3) await migrateSessionAndUsage();
    if (version < 4) {
      const rows = PERSONA_SEEDS.map(() => '(?, ?, ?, ?)').join(', ');
      await db.prepare(`
        WITH kits(id, hint, visual_trait, materials) AS (VALUES ${rows})
        UPDATE personas SET material_hint = kits.hint, visual_trait = kits.visual_trait,
          recommended_materials = kits.materials,
          tagline = CASE WHEN personas.id = 'persona_esfp' AND personas.tagline = '走起路来一串铃响'
                    THEN '总能带大家玩起来' ELSE personas.tagline END
        FROM kits WHERE kits.id = personas.id
      `).run(...PERSONA_SEEDS.flatMap(p => [p.id, p.materialHint, p.visualTrait, JSON.stringify(p.recommendedMaterials)]));
    }
    if (version < 5) {
      await ensureColumnExists('personas', 'image_url', "TEXT NOT NULL DEFAULT ''");
      const imgRows = PERSONA_SEEDS.map(() => '(?, ?)').join(', ');
      await db.prepare(`
        WITH imgs(id, image_url) AS (VALUES ${imgRows})
        UPDATE personas SET image_url = imgs.image_url
        FROM imgs WHERE imgs.id = personas.id
      `).run(...PERSONA_SEEDS.flatMap(p => [p.id, p.imageUrl]));
    }
    if (version < 6) {
      const dollRows = DEMO_DOLL_SEEDS.map(() => '(?, ?)').join(', ');
      await db.prepare(`
        WITH seeds(id, avatar_url) AS (VALUES ${dollRows})
        UPDATE dolls SET avatar_url = seeds.avatar_url
        FROM seeds WHERE seeds.id = dolls.id AND dolls.kind = 'demo'
      `).run(...DEMO_DOLL_SEEDS.flatMap(d => [d.id, d.avatarUrl]));
    }
    if (version < 7) {
      await db.exec(`
        CREATE TABLE IF NOT EXISTS doll_companion_days (
          doll_id TEXT NOT NULL REFERENCES dolls(id) ON DELETE CASCADE,
          visit_day TEXT NOT NULL,
          PRIMARY KEY (doll_id, visit_day)
        );
      `);
    }
    if (version < 8) {
      const promptRows = PERSONA_SEEDS.map(() => '(?, ?, ?, ?)').join(', ');
      await db.prepare(`
        WITH v5(id, prompt, speech_style, opening_line) AS (VALUES ${promptRows})
        UPDATE personas
        SET prompt = v5.prompt,
            speech_style = v5.speech_style,
            opening_line = v5.opening_line
        FROM v5
        WHERE v5.id = personas.id
      `).run(...PERSONA_SEEDS.flatMap(p => [p.id, p.prompt, p.speechStyle, p.openingLine]));
    }
    if (version < 9) {
      const now = new Date().toISOString();
      const matRows = MATERIAL_PACK.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?)').join(', ');
      await db.prepare(`
        INSERT INTO materials (id, label, category, material, visual_hint, in_stock, sort_order, created_at, updated_at)
        VALUES ${matRows}
        ON CONFLICT(id) DO UPDATE SET
          label = excluded.label,
          category = excluded.category,
          material = excluded.material,
          visual_hint = excluded.visual_hint,
          sort_order = excluded.sort_order,
          updated_at = excluded.updated_at
      `).run(...MATERIAL_PACK.flatMap(item => [
        item.id, item.label, item.category, item.material, item.visualHint,
        Number(item.inStock), item.sortOrder, now, now,
      ]));

      const retiredPlaceholders = RETIRED_MATERIAL_IDS.map(() => '?').join(', ');
      await db.prepare(
        `UPDATE materials SET in_stock = 0, updated_at = ? WHERE id IN (${retiredPlaceholders})`,
      ).run(now, ...RETIRED_MATERIAL_IDS);

      const personaRows = PERSONA_SEEDS.map(() => '(?, ?, ?, ?)').join(', ');
      await db.prepare(`
        WITH sync(id, hint, visual_trait, materials) AS (VALUES ${personaRows})
        UPDATE personas
        SET material_hint = sync.hint,
            visual_trait = sync.visual_trait,
            recommended_materials = sync.materials
        FROM sync
        WHERE sync.id = personas.id
      `).run(...PERSONA_SEEDS.flatMap(p => [p.id, p.materialHint, p.visualTrait, JSON.stringify(p.recommendedMaterials)]));
    }
    if (version < 10) {
      const personaRows = PERSONA_SEEDS.map(() => '(?, ?, ?, ?)').join(', ');
      await db.prepare(`
        WITH sync10(id, hint, visual_trait, materials) AS (VALUES ${personaRows})
        UPDATE personas
        SET material_hint = sync10.hint,
            visual_trait = sync10.visual_trait,
            recommended_materials = sync10.materials
        FROM sync10
        WHERE sync10.id = personas.id
      `).run(...PERSONA_SEEDS.flatMap(p => [p.id, p.materialHint, p.visualTrait, JSON.stringify(p.recommendedMaterials)]));
    }
    if (version < 13) {
      const personaRows = PERSONA_SEEDS.map(() => '(?, ?, ?, ?)').join(', ');
      await db.prepare(`
        WITH sync13(id, hint, visual_trait, materials) AS (VALUES ${personaRows})
        UPDATE personas
        SET material_hint = sync13.hint,
            visual_trait = sync13.visual_trait,
            recommended_materials = sync13.materials
        FROM sync13
        WHERE sync13.id = personas.id
      `).run(...PERSONA_SEEDS.flatMap(p => [p.id, p.materialHint, p.visualTrait, JSON.stringify(p.recommendedMaterials)]));
    }
    if (version < 14) {
      await ensureColumnExists('sessions', 'last_renewed_on', 'TEXT');
      await ensureColumnExists('memories', 'state', "TEXT NOT NULL DEFAULT 'active' CHECK (state IN ('active', 'archived', 'deleted'))");
      await ensureColumnExists('memories', 'updated_at', 'TEXT');
      await ensureColumnExists('memories', 'source_message_id', 'TEXT');
      await ensureColumnExists('memories', 'details', 'TEXT');
      await ensureColumnExists('memories', 'fingerprint', 'TEXT');
      await db.exec(`
        CREATE TABLE IF NOT EXISTS companion_memory_jobs (
          message_id TEXT PRIMARY KEY REFERENCES messages(id) ON DELETE CASCADE,
          session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
          doll_id TEXT NOT NULL REFERENCES dolls(id) ON DELETE CASCADE,
          queued_at TEXT NOT NULL,
          dispatched_at TEXT,
          status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'done', 'failed')),
          attempts INTEGER NOT NULL DEFAULT 0,
          lease_id TEXT,
          lease_until TEXT
        );
        CREATE INDEX IF NOT EXISTS idx_companion_memory_jobs_scope
          ON companion_memory_jobs(session_id, doll_id, status, queued_at);
      `);
    }
    if (version < 15) {
      await db.exec(PICKUP_ORDERS_SCHEMA_SQL);
    }
    await db.prepare(
      "INSERT INTO app_settings (key, value) VALUES ('schema_version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    ).run(String(SCHEMA_VERSION));
  });
  if (await schemaVersion() < SCHEMA_VERSION) await migrate();
  if (config.isVercel) return { recoveredRunningVersions: 0, recoveredRunningJobs: 0 };

  const now = new Date().toISOString();
  if (!config.sessionSecret) {
    const row = await db.prepare("SELECT value FROM app_settings WHERE key = 'session_secret'").get() as { value: string } | undefined;
    config.sessionSecret = row?.value || '';
  }
  return recoverInterruptedLocalJobs(now);
}

async function migrateSessionAndUsage() {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS session_browser_keys (
      visitor_key TEXT PRIMARY KEY,
      session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_session_browser_keys_session ON session_browser_keys(session_id);

    CREATE TABLE IF NOT EXISTS request_budgets (
      scope TEXT NOT NULL,
      subject TEXT NOT NULL,
      window_end INTEGER NOT NULL,
      used INTEGER NOT NULL,
      PRIMARY KEY (scope, subject, window_end)
    );
    CREATE INDEX IF NOT EXISTS idx_request_budgets_expiry ON request_budgets(window_end);
    CREATE INDEX IF NOT EXISTS idx_card_versions_active ON card_versions(provider, status)
      WHERE status IN ('queued', 'running');
  `);
  await db.prepare('UPDATE sessions SET invalidated = 1 WHERE visitor_key = ?').run(LEGACY_SHARED_VISITOR_KEY);
  await db.prepare(`
    INSERT OR IGNORE INTO session_browser_keys (visitor_key, session_id)
    SELECT visitor_key, id FROM sessions
    WHERE visitor_key IS NOT NULL AND invalidated = 0 AND expires_at > ?
    ORDER BY created_at DESC, id DESC
  `).run(new Date().toISOString());
  await db.prepare('DELETE FROM session_claim_codes').run();
}

async function migrateAndSeed(): Promise<void> {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      is_demo INTEGER NOT NULL DEFAULT 1,
      invalidated INTEGER NOT NULL DEFAULT 0,
      visitor_key TEXT,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS personas (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      mbti TEXT NOT NULL,
      mbti_group TEXT NOT NULL DEFAULT 'NF',
      cognitive_axis TEXT NOT NULL DEFAULT '',
      tagline TEXT NOT NULL,
      material_hint TEXT NOT NULL,
      speech_style TEXT NOT NULL DEFAULT '',
      visual_trait TEXT NOT NULL DEFAULT '',
      recommended_materials TEXT NOT NULL DEFAULT '[]',
      prompt TEXT NOT NULL,
      opening_line TEXT NOT NULL,
      image_url TEXT NOT NULL DEFAULT '',
      featured INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS materials (
      id TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'hardware_charm',
      material TEXT NOT NULL,
      visual_hint TEXT NOT NULL,
      in_stock INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS system_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS nfc_tags (
      alias TEXT PRIMARY KEY,
      doll_id TEXT NOT NULL,
      label TEXT NOT NULL,
      last_written_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS session_claim_codes (
      code TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS dolls (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL CHECK(kind IN ('demo', 'personal')),
      owner_session_id TEXT,
      persona_id TEXT NOT NULL,
      name TEXT NOT NULL,
      avatar_url TEXT NOT NULL,
      card_id TEXT UNIQUE,
      card_version_id TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (persona_id) REFERENCES personas(id)
    );

    CREATE TABLE IF NOT EXISTS cards (
      id TEXT PRIMARY KEY,
      owner_session_id TEXT NOT NULL,
      photo_ref TEXT NOT NULL,
      photo_mime TEXT NOT NULL DEFAULT 'image/jpeg',
      photo_expires_at TEXT NOT NULL,
      user_nickname TEXT NOT NULL,
      persona_id TEXT NOT NULL,
      accessory_ids TEXT NOT NULL DEFAULT '[]',
      active_version_id TEXT,
      bound_doll_id TEXT,
      generation_attempts INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (persona_id) REFERENCES personas(id)
    );

    CREATE TABLE IF NOT EXISTS card_versions (
      id TEXT PRIMARY KEY,
      card_id TEXT NOT NULL,
      version_number INTEGER NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('queued', 'running', 'succeeded', 'failed', 'cancelled')),
      provider TEXT NOT NULL,
      provider_request_id TEXT,
      result_kind TEXT NOT NULL CHECK(result_kind IN ('generated', 'template', 'mock')),
      result_url TEXT,
      suggested_name TEXT,
      keywords TEXT,
      error_code TEXT,
      error_message TEXT,
      latency_ms INTEGER,
      started_at TEXT,
      finished_at TEXT,
      created_at TEXT NOT NULL,
      UNIQUE(card_id, version_number),
      FOREIGN KEY (card_id) REFERENCES cards(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      doll_id TEXT NOT NULL,
      client_message_id TEXT NOT NULL,
      reply_attempt INTEGER NOT NULL DEFAULT 0,
      role TEXT NOT NULL CHECK(role IN ('user', 'assistant')),
      content TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('pending', 'streaming', 'completed', 'failed', 'incomplete')),
      provider TEXT,
      provider_request_id TEXT,
      first_token_ms INTEGER,
      total_ms INTEGER,
      error_code TEXT,
      created_at TEXT NOT NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_messages_user_dedup
      ON messages(session_id, doll_id, client_message_id)
      WHERE role = 'user';

    CREATE INDEX IF NOT EXISTS idx_messages_session_doll
      ON messages(session_id, doll_id, created_at);

    CREATE TABLE IF NOT EXISTS memories (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      doll_id TEXT NOT NULL,
      type TEXT NOT NULL,
      value TEXT NOT NULL,
      source TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_memories_session_doll
      ON memories(session_id, doll_id, created_at);

    CREATE TABLE IF NOT EXISTS output_jobs (
      id TEXT PRIMARY KEY,
      owner_session_id TEXT NOT NULL,
      card_id TEXT NOT NULL,
      card_version_id TEXT NOT NULL,
      paper_size TEXT NOT NULL DEFAULT 'A6',
      status TEXT NOT NULL CHECK(status IN ('queued', 'running', 'succeeded', 'failed')),
      mode TEXT NOT NULL DEFAULT 'mock',
      physical_executed INTEGER NOT NULL DEFAULT 0,
      idempotency_key TEXT,
      error_code TEXT,
      error_message TEXT,
      created_at TEXT NOT NULL,
      finished_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_output_jobs_owner
      ON output_jobs(owner_session_id, created_at);

    CREATE TABLE IF NOT EXISTS idempotency_keys (
      session_id TEXT NOT NULL,
      operation TEXT NOT NULL,
      idempotency_key TEXT NOT NULL,
      request_hash TEXT NOT NULL,
      response_status INTEGER NOT NULL,
      response_body TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (session_id, operation, idempotency_key)
    );

    CREATE TABLE IF NOT EXISTS run_logs (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL,
      provider TEXT NOT NULL,
      result_kind TEXT,
      status TEXT NOT NULL,
      first_token_ms INTEGER,
      total_ms INTEGER,
      error_code TEXT,
      request_id TEXT,
      detail TEXT,
      created_at TEXT NOT NULL
    );
    ${PICKUP_ORDERS_SCHEMA_SQL}
  `);

  // Safe idempotent schema migrations for pre-existing SQLite databases
  await ensureColumnExists('sessions', 'visitor_key', 'TEXT');
  await ensureColumnExists('card_versions', 'image_settings', 'TEXT');
  await ensureColumnExists('card_versions', 'simulate_fail', 'INTEGER NOT NULL DEFAULT 0');
  await ensureColumnExists('card_versions', 'dispatched_at', 'TEXT');
  await ensureColumnExists('output_jobs', 'simulate_fail', 'INTEGER NOT NULL DEFAULT 0');
  await ensureColumnExists('output_jobs', 'started_at', 'TEXT');
  await ensureColumnExists('output_jobs', 'dispatched_at', 'TEXT');
  await ensureColumnExists('personas', 'mbti_group', "TEXT NOT NULL DEFAULT 'NF'");
  await ensureColumnExists('personas', 'cognitive_axis', "TEXT NOT NULL DEFAULT ''");
  await ensureColumnExists('personas', 'speech_style', "TEXT NOT NULL DEFAULT ''");
  await ensureColumnExists('personas', 'visual_trait', "TEXT NOT NULL DEFAULT ''");
  await ensureColumnExists('personas', 'recommended_materials', "TEXT NOT NULL DEFAULT '[]'");
  await ensureColumnExists('personas', 'image_url', "TEXT NOT NULL DEFAULT ''");

  await db.exec(`
    CREATE INDEX IF NOT EXISTS idx_sessions_visitor_key
      ON sessions(visitor_key)
      WHERE visitor_key IS NOT NULL;
  `);

  // Seed 16 MBTI personas
  const upsertPersona = db.prepare(`
    INSERT INTO personas (
      id, name, mbti, mbti_group, cognitive_axis, tagline, material_hint,
      speech_style, visual_trait, recommended_materials, prompt, opening_line, image_url, featured
    )
    VALUES (
      @id, @name, @mbti, @mbtiGroup, @cognitiveAxis, @tagline, @materialHint,
      @speechStyle, @visualTrait, @recommendedMaterialsJson, @prompt, @openingLine, @imageUrl, @featured
    )
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      mbti = excluded.mbti,
      mbti_group = excluded.mbti_group,
      cognitive_axis = excluded.cognitive_axis,
      tagline = excluded.tagline,
      material_hint = excluded.material_hint,
      speech_style = excluded.speech_style,
      visual_trait = excluded.visual_trait,
      recommended_materials = excluded.recommended_materials,
      prompt = excluded.prompt,
      opening_line = excluded.opening_line,
      image_url = excluded.image_url,
      featured = excluded.featured
  `);

  const upsertDemoDoll = db.prepare(`
    INSERT INTO dolls (id, kind, owner_session_id, persona_id, name, avatar_url, card_id, card_version_id, created_at)
    VALUES (@id, 'demo', NULL, @personaId, @name, @avatarUrl, NULL, NULL, @createdAt)
    ON CONFLICT(id) DO UPDATE SET
      persona_id = excluded.persona_id,
      name = excluded.name,
      avatar_url = excluded.avatar_url
    WHERE dolls.kind = 'demo'
  `);

  const insertNfcTag = db.prepare(`
    INSERT OR IGNORE INTO nfc_tags (alias, doll_id, label, last_written_at, created_at)
    VALUES (?, ?, ?, NULL, ?)
  `);

  const now = new Date().toISOString();
  const seedTx = db.transaction(async () => {
    await db.prepare("INSERT OR IGNORE INTO app_settings (key, value) VALUES ('session_secret', hex(randomblob(32)))").run();
    for (const persona of PERSONA_SEEDS) {
      await upsertPersona.run({
        ...persona,
        recommendedMaterialsJson: JSON.stringify(persona.recommendedMaterials),
      });
    }
    for (const doll of DEMO_DOLL_SEEDS) {
      await upsertDemoDoll.run({ ...doll, createdAt: now });
      await insertNfcTag.run(doll.nfcAlias, doll.id, `${doll.name} · NFC 展位主签`, now);
    }

    // Seed default materials only when materials table is empty (preserve team edits/imports!)
    const matCount = (await db.prepare(`SELECT COUNT(*) AS c FROM materials`).get() as { c: number }).c;
    if (matCount === 0) {
      const insertMat = db.prepare(`
        INSERT OR IGNORE INTO materials (id, label, category, material, visual_hint, in_stock, sort_order, created_at, updated_at)
        VALUES (@id, @label, @category, @material, @visualHint, @inStock, @sortOrder, @createdAt, @updatedAt)
      `);
      for (const m of DEFAULT_MATERIAL_SEEDS) {
        await insertMat.run({
          ...m,
          inStock: m.inStock ? 1 : 0,
          createdAt: now,
          updatedAt: now,
        });
      }
    }
  });
  await seedTx();
}

async function installMaterialPack(): Promise<void> {
  const now = new Date().toISOString();
  const placeholders = MATERIAL_PACK.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?)').join(', ');
  await db.prepare(
    `INSERT OR IGNORE INTO materials (id, label, category, material, visual_hint, in_stock, sort_order, created_at, updated_at)
     VALUES ${placeholders}`,
  ).run(...MATERIAL_PACK.flatMap(item => [
    item.id, item.label, item.category, item.material, item.visualHint,
    Number(item.inStock), item.sortOrder, now, now,
  ]));
}

async function recoverInterruptedLocalJobs(now: string) {
  // Startup recovery: Unknown running tasks transition to failed with WORKER_RESTARTED
  const recoveredVersions = await db
    .prepare(
      `UPDATE card_versions
       SET status = 'failed',
           error_code = CASE WHEN provider = 'cloud' THEN 'GENERATION_STATUS_UNKNOWN' ELSE 'WORKER_RESTARTED' END,
           error_message = CASE WHEN provider = 'cloud' THEN '生图状态未确认，请先核对服务商的结果与费用'
                                ELSE '本地生成任务已中断，请重新提交' END,
           finished_at = ?
       WHERE status = 'running'`
    )
    .run(now);

  const recoveredJobs = await db
    .prepare(
      `UPDATE output_jobs
       SET status = 'failed',
           error_code = 'WORKER_RESTARTED',
           error_message = '服务重启时模拟出图任务中断，请重新提交',
           finished_at = ?
       WHERE status = 'running'`
    )
    .run(now);

  await db.prepare(
    `UPDATE messages
     SET status = 'incomplete',
         error_code = 'WORKER_RESTARTED'
     WHERE role = 'assistant' AND status IN ('pending', 'streaming')`
  ).run();

  return {
    recoveredRunningVersions: recoveredVersions.changes,
    recoveredRunningJobs: recoveredJobs.changes,
  };
}

export async function getRuntimeSettings(): Promise<RuntimeSettings> {
  const rows = await db
    .prepare(`SELECT key, value FROM system_settings`)
    .all() as Array<{ key: string; value: string }>;
  const map = new Map(rows.map((r) => [r.key, r.value]));

  const tierRaw = map.get('image_model_tier');
  const imageModelTier: ImageModelTier = tierRaw === 'hd' ? 'hd' : 'fast';

  const chatModeRaw = map.get('chat_provider_mode');
  const chatProviderMode: ProviderMode =
    chatModeRaw === 'cloud' || chatModeRaw === 'mock' ? chatModeRaw : config.chatProvider;

  const imageModeRaw = map.get('image_provider_mode');
  const imageProviderMode: ProviderMode =
    imageModeRaw === 'cloud' || imageModeRaw === 'mock' ? imageModeRaw : config.imageProvider;

  const strictRaw = map.get('strict_material_constraint');
  const strictMaterialConstraint = strictRaw === undefined ? true : strictRaw !== 'false';

  return {
    nfcPublicBaseUrl: map.get('nfc_public_base_url') ?? '',
    imageVendor: 'openai',
    imageModelTier,
    imageModel: IMAGE_MODELS[imageModelTier],
    chatProviderMode,
    imageProviderMode,
    strictMaterialConstraint,
  };
}

export async function setRuntimeSetting(key: string, value: string): Promise<void> {
  const now = new Date().toISOString();
  await db.prepare(
    `INSERT INTO system_settings (key, value, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  ).run(key, value, now);
}

export async function listMaterials(onlyInStock = false): Promise<MaterialRecord[]> {
  const rows = (onlyInStock
    ? await db
        .prepare(
          `SELECT * FROM materials WHERE in_stock = 1 ORDER BY sort_order ASC, created_at ASC`
        )
        .all()
    : await db
        .prepare(`SELECT * FROM materials ORDER BY sort_order ASC, created_at ASC`)
        .all()) as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: String(r.id),
    label: String(r.label),
    category: String(r.category) as MaterialCategory,
    material: String(r.material),
    visualHint: String(r.visual_hint),
    referenceImageUrl: MATERIAL_PACK_BY_ID.get(String(r.id))?.referenceImageUrl,
    amounts: getMaterialAmounts(String(r.id)),
    inStock: Number(r.in_stock) === 1,
    sortOrder: Number(r.sort_order || 0),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  }));
}

export async function listCreationMaterials(strict: boolean): Promise<MaterialRecord[]> {
  const materials = await listMaterials(true);
  return strict ? materials.filter(material => material.referenceImageUrl) : materials;
}

export function selectMaterialPlan(ids: string[], materials: MaterialRecord[]): MaterialRecord[] | null {
  if (ids.length === 0 || ids.length > 8 || new Set(ids).size !== ids.length) return null;
  const byId = new Map(materials.map(material => [material.id, material]));
  const plan = ids.map(id => byId.get(id));
  return plan.every((material): material is MaterialRecord => Boolean(
    material?.referenceImageUrl && MATERIAL_PACK_BY_ID.get(material.id)?.referenceImageUrl === material.referenceImageUrl,
  )) ? plan : null;
}

export async function getMaterialsByIds(ids: string[]): Promise<MaterialRecord[]> {
  if (!ids || ids.length === 0) return [];
  const all = await listMaterials(false);
  const byId = new Map(all.map((m) => [m.id, m]));
  return ids.map((id) => byId.get(id)).filter((v): v is MaterialRecord => Boolean(v));
}

export async function recordRunLog(entry: {
  id: string;
  kind: 'chat' | 'image' | 'output' | 'system';
  provider: string;
  resultKind?: string | null;
  status: 'succeeded' | 'failed' | 'cancelled';
  firstTokenMs?: number | null;
  totalMs?: number | null;
  errorCode?: string | null;
  requestId?: string | null;
  detail?: string | null;
}): Promise<void> {
  await db.prepare(
    `INSERT INTO run_logs (id, kind, provider, result_kind, status, first_token_ms, total_ms, error_code, request_id, detail, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    entry.id,
    entry.kind,
    entry.provider,
    entry.resultKind ?? null,
    entry.status,
    entry.firstTokenMs ?? null,
    entry.totalMs ?? null,
    entry.errorCode ?? null,
    entry.requestId ?? null,
    entry.detail ?? null,
    new Date().toISOString()
  );
}
