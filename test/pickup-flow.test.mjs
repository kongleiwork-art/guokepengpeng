import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createClient } from '@libsql/client';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import test from 'node:test';

const project = new URL('../', import.meta.url);

async function startApp(t, dir, settings = {}) {
  const child = spawn(process.execPath, ['server.ts'], {
    cwd: project,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      HOST: '127.0.0.1',
      PORT: '0',
      DATABASE_URL: path.join(dir, 'test.sqlite'),
      STORAGE_PATH: path.join(dir, 'files'),
      SESSION_SECRET: '',
      DEMO_ADMIN_TOKEN: '',
      CHAT_PROVIDER: 'mock',
      IMAGE_PROVIDER: 'mock',
      OPENAI_API_KEY: '',
      OPENAI_IMAGE_API_BASE: '',
      OPENAI_CHAT_MODEL: '',
      OPENAI_VISION_MODEL: '',
      ...settings,
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const closed = once(child, 'close');
  const stop = async () => {
    if (child.exitCode === null && !child.killed) child.kill();
    await closed;
  };
  t.after(stop);
  for await (const line of createInterface({ input: child.stdout })) {
    const base = line.match(/listening on (http:\/\/127\.0\.0\.1:\d+)/)?.[1];
    if (base) return { base, stop };
  }
  throw new Error('应用未完成初始化');
}

async function json(response, expected = 200) {
  const body = await response.json();
  assert.equal(response.status, expected, JSON.stringify(body.error));
  return body.data;
}

test('手机取料下单、幂等编号、关联卡牌、状态流转与抓空转人工保留原号', { timeout: 30000 }, async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'nutshell-pickup-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const { base } = await startApp(t, dir);

  const phoneA = 'vk_pickup_phone_a_0001';
  const phoneB = 'vk_pickup_phone_b_0002';

  const asVisitor = (visitorKey, url, opts = {}) =>
    fetch(base + url, {
      ...opts,
      headers: {
        'X-Visitor-Key': visitorKey,
        ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
        ...opts.headers,
      },
    });

  // 1. Input validation checks
  const missingKey = await asVisitor(phoneA, '/api/pickup-orders', {
    method: 'POST',
    body: JSON.stringify({ idempotencyKey: '   ', materialIds: ['kit_half_bowl'] }),
  });
  assert.equal(missingKey.status, 400);

  const tooLongKey = await asVisitor(phoneA, '/api/pickup-orders', {
    method: 'POST',
    body: JSON.stringify({ idempotencyKey: 'k'.repeat(121), materialIds: ['kit_half_bowl'] }),
  });
  assert.equal(tooLongKey.status, 400);

  const emptyMats = await asVisitor(phoneA, '/api/pickup-orders', {
    method: 'POST',
    body: JSON.stringify({ idempotencyKey: 'pickup_empty', materialIds: [] }),
  });
  assert.equal(emptyMats.status, 400);

  const unknownMats = await asVisitor(phoneA, '/api/pickup-orders', {
    method: 'POST',
    body: JSON.stringify({ idempotencyKey: 'pickup_unknown', materialIds: ['not_a_material'] }),
  });
  assert.equal(unknownMats.status, 400);

  // 2. Create A01 with robot shell + manual items + hair color + fabric swatch
  const firstPayload = {
    idempotencyKey: 'pickup_demo_order_1',
    customerName: '评委林老师',
    personaId: 'persona_enfp',
    personaMbti: 'ENFP',
    personaName: '好奇探险家',
    materialIds: [
      'kit_fabric_pieces',
      'kit_half_bowl',
      'kit_teddy_wool',
      'kit_hemp_twine',
      'kit_toy_eyes_nose',
    ],
    fabricChoice: { id: 'kit_fabric_pieces', variant: '深灰色' },
  };
  const created1 = await json(
    await asVisitor(phoneA, '/api/pickup-orders', {
      method: 'POST',
      body: JSON.stringify(firstPayload),
    }),
    201
  );
  assert.equal(created1.reused, false);
  const order1 = created1.order;
  assert.equal(order1.ticketSeq, 1);
  assert.equal(order1.ticketCode, 'A01');
  assert.equal(order1.status, 'pending');
  assert.equal(order1.cardId, null);
  assert.equal(order1.customerName, '评委林老师');
  assert.equal(order1.personaMbti, 'ENFP');
  assert.equal(order1.hairColorLabel, '#12 向日葵黄');
  assert.equal(order1.fabricChoiceLabel, '论斤大布头 · 深灰色');
  assert.equal(order1.robotShellId, 'kit_half_bowl');
  assert.equal(order1.robotShellLabel, '半碗木橘壳（进口）');
  assert.equal(order1.robotShellQty, '取 1 片，直径约 5 cm');
  assert.equal(order1.fallbackReason, null);
  assert.equal(order1.acceptedAt, null);
  assert.equal(order1.fallbackAt, null);
  assert.equal(order1.readyAt, null);
  assert.equal(order1.pickedUpAt, null);

  assert.equal(order1.manualItems.length, 4);
  const fabricItem = order1.manualItems.find((m) => m.id === 'kit_fabric_pieces');
  assert.deepEqual(fabricItem, {
    id: 'kit_fabric_pieces',
    label: '论斤大布头',
    part: '单层围布',
    amountText: '裁 1 片，10 × 6 cm（长 × 宽）',
    badge: '色样：深灰色',
  });
  const hairItem = order1.manualItems.find((m) => m.id === 'kit_teddy_wool');
  assert.deepEqual(hairItem, {
    id: 'kit_teddy_wool',
    label: '泰迪卷羊毛圈圈',
    part: '蓬松卷发',
    amountText: '取 0.5 克',
    badge: '发色：#12 向日葵黄',
  });
  const eyesItem = order1.manualItems.find((m) => m.id === 'kit_toy_eyes_nose');
  assert.equal(eyesItem.part, '眼睛和鼻子');
  assert.equal(eyesItem.amountText, '取 2 枚眼睛，每枚直径约 0.4 cm；取 1 枚鼻子，宽约 0.5 cm');
  assert.equal(eyesItem.badge, undefined);

  // 3. Refresh / retry idempotency by idempotencyKey -> reused: true, same A01
  const replayed1 = await json(
    await asVisitor(phoneA, '/api/pickup-orders', {
      method: 'POST',
      body: JSON.stringify(firstPayload),
    }),
    200
  );
  assert.equal(replayed1.reused, true);
  assert.equal(replayed1.order.id, order1.id);
  assert.equal(replayed1.order.ticketCode, 'A01');

  // 4. link-card binds cardId to A01 (and another session cannot touch it)
  const crossSessionLink = await asVisitor(phoneB, `/api/pickup-orders/${order1.id}/link-card`, {
    method: 'POST',
    body: JSON.stringify({ cardId: 'card_hijack' }),
  });
  assert.equal(crossSessionLink.status, 404);

  const linked = await json(
    await asVisitor(phoneA, `/api/pickup-orders/${order1.id}/link-card`, {
      method: 'POST',
      body: JSON.stringify({ cardId: 'card_demo_001' }),
    })
  );
  assert.equal(linked.order.cardId, 'card_demo_001');
  assert.equal(linked.order.ticketCode, 'A01');

  // Linking again with another cardId does NOT overwrite already linked card_id
  const secondLink = await json(
    await asVisitor(phoneA, `/api/pickup-orders/${order1.id}/link-card`, {
      method: 'POST',
      body: JSON.stringify({ cardId: 'card_demo_overwrite' }),
    })
  );
  assert.equal(secondLink.order.cardId, 'card_demo_001');

  // 5. cardId idempotency: new idempotencyKey + existing cardId in same session -> reused: true
  const replayedByCard = await json(
    await asVisitor(phoneA, '/api/pickup-orders', {
      method: 'POST',
      body: JSON.stringify({
        ...firstPayload,
        idempotencyKey: 'pickup_demo_order_1_new_key_after_refresh',
        cardId: 'card_demo_001',
      }),
    }),
    200
  );
  assert.equal(replayedByCard.reused, true);
  assert.equal(replayedByCard.order.id, order1.id);
  assert.equal(replayedByCard.order.ticketCode, 'A01');

  // 6. Create A02 from phoneB (sequential numbering) + concurrent idempotency race check
  const secondPayload = {
    idempotencyKey: 'pickup_demo_order_2',
    customerName: '评委陈老师',
    personaId: 'persona_intj',
    personaMbti: 'INTJ',
    personaName: '策略规划者',
    materialIds: ['kit_pear_shell', 'kit_cloud_cotton', 'kit_teddy_wool'],
    fabricChoice: { id: 'kit_cloud_cotton', variant: '奶油色' },
  };
  const [raceA, raceB] = await Promise.all([
    asVisitor(phoneB, '/api/pickup-orders', { method: 'POST', body: JSON.stringify(secondPayload) }),
    asVisitor(phoneB, '/api/pickup-orders', { method: 'POST', body: JSON.stringify(secondPayload) }),
  ]);
  const [raceBodyA, raceBodyB] = await Promise.all([raceA.json(), raceB.json()]);
  assert.ok([200, 201].includes(raceA.status), JSON.stringify(raceBodyA));
  assert.ok([200, 201].includes(raceB.status), JSON.stringify(raceBodyB));
  assert.equal(raceBodyA.data.order.id, raceBodyB.data.order.id);
  assert.equal(raceBodyA.data.order.ticketSeq, 2);
  assert.equal(raceBodyA.data.order.ticketCode, 'A02');
  assert.equal(Number(raceBodyA.data.reused) + Number(raceBodyB.data.reused), 1);
  const order2 = raceBodyA.data.order;
  assert.equal(order2.robotShellId, 'kit_pear_shell');
  assert.equal(order2.robotShellLabel, '洋梨果壳');
  assert.equal(order2.hairColorLabel, '#01 炭黑');
  assert.equal(order2.fabricChoiceLabel, '云朵棉面料 · 奶油色');

  // 7. Create A03 to test sorting and counts across all statuses
  const created3 = await json(
    await asVisitor(phoneA, '/api/pickup-orders', {
      method: 'POST',
      body: JSON.stringify({
        idempotencyKey: 'pickup_demo_order_3',
        customerName: '现场观众',
        personaId: 'persona_infp',
        materialIds: ['kit_plant_bowl', 'kit_hemp_twine'],
      }),
    }),
    201
  );
  const order3 = created3.order;
  assert.equal(order3.ticketSeq, 3);
  assert.equal(order3.ticketCode, 'A03');
  assert.equal(order3.personaMbti, 'INFP');

  // Session scoping check on /mine
  const mineA = await json(await asVisitor(phoneA, '/api/pickup-orders/mine'));
  assert.deepEqual(
    mineA.orders.map((o) => o.ticketCode),
    ['A03', 'A01']
  );
  const mineAByCard = await json(
    await asVisitor(phoneA, '/api/pickup-orders/mine?cardId=card_demo_001')
  );
  assert.deepEqual(
    mineAByCard.orders.map((o) => o.id),
    [order1.id]
  );
  const mineB = await json(await asVisitor(phoneB, '/api/pickup-orders/mine'));
  assert.deepEqual(
    mineB.orders.map((o) => o.ticketCode),
    ['A02']
  );

  // 8. PC pickup desk (NO admin token, NO session cookie) transitions:
  const patchStatus = (orderId, action, note) =>
    fetch(base + `/api/pickup-orders/${orderId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(note !== undefined ? { action, note } : { action }),
    });

  // Invalid action & 404 checks
  assert.equal((await patchStatus(order1.id, 'invalid_action')).status, 400);
  assert.equal((await patchStatus('pko_missing', 'accept')).status, 404);

  // Happy path on A01: pending -> accepted -> ready -> picked_up
  const o1Accepted = (await json(await patchStatus(order1.id, 'accept'))).order;
  assert.equal(o1Accepted.status, 'accepted');
  assert.equal(o1Accepted.ticketCode, 'A01');
  assert.ok(o1Accepted.acceptedAt);

  const o1Ready = (await json(await patchStatus(order1.id, 'ready'))).order;
  assert.equal(o1Ready.status, 'ready');
  assert.equal(o1Ready.ticketCode, 'A01');
  assert.ok(o1Ready.readyAt);

  const mineA1Ready = await json(
    await asVisitor(phoneA, `/api/pickup-orders/mine?id=${order1.id}`)
  );
  assert.equal(mineA1Ready.orders[0].status, 'ready');

  const o1Picked = (await json(await patchStatus(order1.id, 'picked_up'))).order;
  assert.equal(o1Picked.status, 'picked_up');
  assert.equal(o1Picked.ticketCode, 'A01');
  assert.ok(o1Picked.pickedUpAt);

  // Missed-grasp fallback path on A02: pending -> accepted -> manual_fallback -> ready (strictly preserves A02!)
  const o2Accepted = (await json(await patchStatus(order2.id, 'accept'))).order;
  assert.equal(o2Accepted.status, 'accepted');
  assert.equal(o2Accepted.ticketSeq, 2);
  assert.equal(o2Accepted.ticketCode, 'A02');

  const o2Fallback = (await json(await patchStatus(order2.id, 'fallback'))).order;
  assert.equal(o2Fallback.status, 'manual_fallback');
  assert.equal(o2Fallback.ticketSeq, 2);
  assert.equal(o2Fallback.ticketCode, 'A02');
  assert.equal(o2Fallback.fallbackReason, '机械臂抓空，已保留原号转为人工备料');
  assert.ok(o2Fallback.fallbackAt);

  // Check PC desk GET /api/pickup-orders sorting & counts mid-flow:
  // A03 is pending, A02 is manual_fallback (inProgress), A01 is picked_up
  const deskMid = await json(await fetch(base + '/api/pickup-orders'));
  assert.deepEqual(deskMid.counts, {
    pending: 1,
    inProgress: 1,
    ready: 0,
    pickedUp: 1,
    total: 3,
  });
  assert.deepEqual(
    deskMid.orders.map((o) => [o.ticketCode, o.status]),
    [
      ['A03', 'pending'],
      ['A02', 'manual_fallback'],
      ['A01', 'picked_up'],
    ]
  );

  // Finish A02 fallback -> ready (still A02!)
  const o2Ready = (await json(await patchStatus(order2.id, 'ready'))).order;
  assert.equal(o2Ready.status, 'ready');
  assert.equal(o2Ready.ticketSeq, 2);
  assert.equal(o2Ready.ticketCode, 'A02');
  assert.equal(o2Ready.fallbackReason, '机械臂抓空，已保留原号转为人工备料');
  assert.ok(o2Ready.readyAt);

  // Phone B polls and sees A02 is ready with preserved ticket code
  const mineBReady = await json(
    await asVisitor(phoneB, `/api/pickup-orders/mine?id=${order2.id}`)
  );
  assert.equal(mineBReady.orders[0].status, 'ready');
  assert.equal(mineBReady.orders[0].ticketCode, 'A02');

  // Reopen A02 from ready returns to manual_fallback (since it had fallbackAt) and preserves A02
  const o2Reopened = (await json(await patchStatus(order2.id, 'reopen'))).order;
  assert.equal(o2Reopened.status, 'manual_fallback');
  assert.equal(o2Reopened.ticketCode, 'A02');
  assert.equal(o2Reopened.readyAt, null);

  // Mark A02 ready again and accept A03 so desk shows accepted + ready + picked_up
  await json(await patchStatus(order2.id, 'ready'));
  await json(await patchStatus(order3.id, 'accept'));

  const deskFinal = await json(await fetch(base + '/api/pickup-orders'));
  assert.deepEqual(deskFinal.counts, {
    pending: 0,
    inProgress: 1,
    ready: 1,
    pickedUp: 1,
    total: 3,
  });
  assert.deepEqual(
    deskFinal.orders.map((o) => [o.ticketCode, o.status]),
    [
      ['A03', 'accepted'],
      ['A02', 'ready'],
      ['A01', 'picked_up'],
    ]
  );
  const deskA01 = deskFinal.orders.find((o) => o.ticketCode === 'A01');
  assert.equal(deskA01.robotShellLabel, '半碗木橘壳（进口）');
  assert.equal(deskA01.manualItems.length, 4);
});

test('旧版 schema v14 数据库启动自动迁移创建 pickup_orders 表与索引', { timeout: 20000 }, async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'nutshell-pickup-migrate-'));
  t.after(() => rm(dir, { recursive: true, force: true }));

  const first = await startApp(t, dir);
  await first.stop();

  const dbPath = path.join(dir, 'test.sqlite');
  const legacy = createClient({ url: 'file:' + dbPath });
  await legacy.batch(
    [
      'DROP TABLE pickup_orders',
      "UPDATE app_settings SET value = '14' WHERE key = 'schema_version'",
    ],
    'write'
  );
  legacy.close();

  const upgraded = await startApp(t, dir);
  const dbCheck = createClient({ url: 'file:' + dbPath });
  const schemaRow = (
    await dbCheck.execute("SELECT value FROM app_settings WHERE key = 'schema_version'")
  ).rows[0];
  const indexes = (
    await dbCheck.execute(
      "SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'pickup_orders'"
    )
  ).rows.map((r) => String(r.name));
  dbCheck.close();

  assert.equal(String(schemaRow.value), '15');
  assert.ok(indexes.includes('idx_pickup_orders_status_seq'));
  assert.ok(indexes.includes('idx_pickup_orders_session'));
  assert.ok(indexes.includes('idx_pickup_orders_card'));

  const res = await json(
    await fetch(upgraded.base + '/api/pickup-orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Visitor-Key': 'vk_pickup_migrate_check',
      },
      body: JSON.stringify({
        idempotencyKey: 'pickup_post_migrate_1',
        materialIds: ['kit_half_bowl', 'kit_cloud_cotton'],
      }),
    }),
    201
  );
  assert.equal(res.order.ticketCode, 'A01');
  assert.equal(res.order.robotShellLabel, '半碗木橘壳（进口）');
});
