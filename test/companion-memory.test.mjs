import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

test('个人娃娃在回访时续用可更正、可删除的长期记忆', { timeout: 20000 }, async t => {
  const dir = await mkdtemp(path.join(tmpdir(), 'nutshell-memory-'));
  const firstDay = Date.parse('2026-06-23T06:00:00Z');
  t.mock.timers.enable({ apis: ['Date'], now: firstDay });

  const calls = { chat: [], extraction: [] };
  const auth = new Set();
  let failExtraction = false;
  const agreement = '我准备在6月28日做一只藏蓝纸灯塔娃娃';
  const preference = '我喜欢墨绿的丝带';
  const fixture = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = JSON.parse(Buffer.concat(chunks).toString());
    auth.add(req.headers.authorization);
    if (body.stream) {
      calls.chat.push(body.messages);
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      const delta = JSON.stringify({ choices: [{ delta: { content: '这听起来很有意思。' } }] });
      res.end('data: ' + delta + '\n\ndata: [DONE]\n\n');
      return;
    }

    const input = JSON.parse(body.messages[1].content);
    calls.extraction.push(input);
    if (failExtraction) {
      failExtraction = false;
      res.writeHead(429).end();
      return;
    }
    const memories = input.userMessages.flatMap(({ id, text }) => {
      if (text === '以后叫我小满' || text === '以后改叫我阿果') {
        return [{ messageId: id, type: 'user_nickname', quote: text, value: text.slice(-2) }];
      }
      if (text === agreement) {
        return [{ messageId: id, type: 'agreement', quote: text, topic: '纸灯塔娃娃', dueOn: '2026-06-28' }];
      }
      if (text === preference) {
        return [{ messageId: id, type: 'preference', quote: text, topic: '丝带' }];
      }
      if (text === '今天想随便聊聊') {
        return [{ messageId: id, type: 'preference', quote: '我最喜欢火龙果色' }];
      }
      return [];
    });
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ memories }) } }] }));
  });
  fixture.listen(0, '127.0.0.1');
  await once(fixture, 'listening');
  t.after(() => new Promise(resolve => fixture.close(resolve)));

  Object.assign(process.env, {
    VERCEL: '', VERCEL_ENV: '', TURSO_DATABASE_URL: '', TURSO_DB_URL: '', BLOB_READ_WRITE_TOKEN: '',
    DATABASE_URL: path.join(dir, 'test.sqlite'), STORAGE_PATH: path.join(dir, 'storage'),
    SESSION_SECRET: 'companion-memory-test-signing-key', SESSION_TTL_DAYS: '30',
    CHAT_PROVIDER: 'cloud', CHAT_CONTEXT_MAX_MESSAGES: '20', OPENAI_API_KEY: 'fixture',
    OPENAI_IMAGE_API_BASE: 'http://127.0.0.1:' + fixture.address().port + '/v1', IMAGE_PROVIDER: 'mock',
  });
  t.after(() => assert.deepEqual([...auth], ['Bearer fixture']));
  const { createApiApp } = await import('../server/app.ts');
  const { db } = await import('../server/db.ts');
  const { processTask } = await import('../server/workers/taskWorker.ts');
  const app = createApiApp().listen(0, '127.0.0.1');
  await once(app, 'listening');
  t.after(async () => {
    await new Promise(resolve => app.close(resolve));
    await rm(dir, { recursive: true, force: true });
  });
  const base = 'http://127.0.0.1:' + app.address().port;
  async function data(response, status = 200) {
    const body = await response.json();
    assert.equal(response.status, status, JSON.stringify(body.error));
    return body.data;
  }

  const opened = await fetch(base + '/api/session', { method: 'POST' });
  const cookie = opened.headers.getSetCookie()[0].split(';')[0];
  const { sessionId } = await data(opened);
  const otherResponse = await fetch(base + '/api/session', { method: 'POST' });
  const otherCookie = otherResponse.headers.getSetCookie()[0].split(';')[0];
  await data(otherResponse);
  const owner = (url, init = {}) => fetch(base + url, { ...init, headers: { ...init.headers, Cookie: cookie } });
  const other = (url, init = {}) => fetch(base + url, { ...init, headers: { ...init.headers, Cookie: otherCookie } });
  const body = value => ({ headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) });

  const dollId = 'doll_memory_fixture';
  const otherDollId = 'doll_other_memory_fixture';
  for (const id of [dollId, otherDollId]) {
    await db.prepare(`
      INSERT INTO dolls (id, kind, owner_session_id, persona_id, name, avatar_url, created_at)
      VALUES (?, 'personal', ?, 'persona_enfp', '陪伴验收娃娃', '', ?)
    `).run(id, sessionId, new Date().toISOString());
  }
  const doll = '/api/dolls/' + dollId;
  const memoryUrl = doll + '/memory';
  await data(await owner(memoryUrl, { method: 'POST', ...body({ type: 'user_nickname', value: '旧称呼' }) }), 201);

  async function chat(route, text, clientMessageId) {
    const response = await owner(route + '/chat', { method: 'POST', ...body({ text, clientMessageId }) });
    const stream = await response.text();
    assert.equal(response.status, 200, stream);
    assert.match(stream, /event: done/);
    const message = await db.prepare(`
      SELECT id FROM messages WHERE session_id = ? AND doll_id = ? AND client_message_id = ? AND role = 'user'
    `).get(sessionId, route.split('/').at(-1), clientMessageId);
    return { id: message.id, stream };
  }

  const newName = await chat(doll, '以后叫我小满', 'first-nickname');
  t.mock.timers.setTime(firstDay + 5000);
  const plan = await chat(doll, agreement, 'first-agreement');
  const color = await chat(doll, preference, 'first-preference');
  assert.equal(calls.extraction.length, 0);
  t.mock.timers.setTime(firstDay + 31_000);
  await processTask({ kind: 'memory', id: newName.id });
  await processTask({ kind: 'memory', id: plan.id });
  assert.equal(calls.extraction.length, 1);
  assert.deepEqual(calls.extraction[0].userMessages.map(message => message.id), [newName.id, plan.id, color.id]);
  const saved = await data(await owner(memoryUrl));
  assert.equal(saved.find(memory => memory.type === 'user_nickname').value, '小满');
  const savedPlan = saved.find(memory => memory.type === 'agreement');
  assert.equal(savedPlan.evidence.messageId, plan.id);
  assert.equal(savedPlan.evidence.excerpt, agreement);
  assert.equal(savedPlan.dueOn, '2026-06-28');

  const replay = await chat(doll, agreement, 'first-agreement');
  assert.match(replay.stream, /"replayed":true/);
  assert.equal(calls.chat.length, 3);
  assert.deepEqual(await data(await other(memoryUrl)), []);
  assert.equal((await other(doll + '/companionship')).status, 404);
  assert.deepEqual(await data(await owner('/api/dolls/' + otherDollId + '/memory')), []);

  for (let index = 0; index < 23; index++) {
    await db.prepare(`
      INSERT INTO messages (id, session_id, doll_id, client_message_id, role, content, status, created_at)
      VALUES (?, ?, ?, ?, 'user', '随便说两句', 'completed', ?)
    `).run('history_' + index, sessionId, dollId, 'history_' + index, new Date(firstDay + 60_000 + index).toISOString());
  }
  t.mock.timers.setTime(firstDay + 86_400_000);
  await db.prepare('UPDATE sessions SET expires_at = ? WHERE id = ?')
    .run(new Date(Date.now() + 3600_000).toISOString(), sessionId);
  const revisited = await owner(doll + '/companionship');
  assert.deepEqual((await data(revisited)).continuation, { memoryId: savedPlan.id, text: agreement });
  assert.match(revisited.headers.getSetCookie()[0], /Expires=/);
  const tap = await fetch(base + '/nfc/' + dollId, { redirect: 'manual' });
  assert.equal(tap.headers.get('location'), '/d/' + dollId + '/chat?entry=nfc&alias=' + dollId);
  const renewed = await db.prepare('SELECT expires_at, last_renewed_on FROM sessions WHERE id = ?').get(sessionId);
  assert.equal(renewed.expires_at, new Date(Date.now() + 30 * 86_400_000).toISOString());
  t.mock.timers.setTime(Date.now() + 5000);
  await data(await owner('/api/session', { method: 'POST' }));
  assert.deepEqual(await db.prepare('SELECT expires_at, last_renewed_on FROM sessions WHERE id = ?').get(sessionId), renewed);

  const claim = await data(await owner('/api/session/claim-code', { method: 'POST' }));
  const claimResponse = await other('/api/session/claim', { method: 'POST', ...body({ code: claim.code }) });
  const claimedCookie = claimResponse.headers.getSetCookie()[0].split(';')[0];
  assert.equal((await data(claimResponse)).sessionId, sessionId);
  assert.equal((await data(await fetch(base + doll + '/companionship', { headers: { Cookie: claimedCookie } })))
    .continuation.memoryId, savedPlan.id);

  await chat(doll, '还记得藏蓝纸灯塔娃娃的约定吗', 'recall-agreement');
  const recall = calls.chat.at(-1);
  assert.match(recall[0].content, /小满/);
  assert.ok(recall[0].content.includes(agreement));
  assert.ok(recall.slice(1).every(message => message.content !== agreement));
  await chat(doll, '你记得我喜欢什么吗', 'recall-preference');
  assert.match(calls.chat.at(-1)[0].content, /我喜欢墨绿的丝带/);

  const changedName = await chat(doll, '以后改叫我阿果', 'correct-nickname');
  t.mock.timers.setTime(Date.now() + 31_000);
  await processTask({ kind: 'memory', id: changedName.id });
  const current = await data(await owner(memoryUrl));
  assert.deepEqual(current.filter(memory => memory.type === 'user_nickname').map(memory => memory.value), ['阿果']);
  assert.ok((await data(await owner(memoryUrl + '?history=1')))
    .some(memory => memory.value === '小满' && memory.status === 'history'));

  const updated = await data(await owner(memoryUrl + '/' + savedPlan.id, {
    method: 'PATCH', ...body({ value: '我准备做绿色纸灯塔娃娃', dueOn: '2026-06-29' }),
  }));
  assert.equal(updated.evidence.excerpt, agreement);
  assert.equal((await data(await owner(doll + '/companionship'))).continuation.text, updated.value);
  const unrelated = await chat('/api/dolls/' + otherDollId, '今天想随便聊聊', 'unrelated');
  assert.doesNotMatch(calls.chat.at(-1)[0].content, /阿果|纸灯塔/);
  t.mock.timers.setTime(Date.now() + 31_000);
  failExtraction = true;
  await assert.rejects(processTask({ kind: 'memory', id: unrelated.id }), /Memory batch failed/);
  await processTask({ kind: 'memory', id: unrelated.id });
  assert.deepEqual(await data(await owner('/api/dolls/' + otherDollId + '/memory')), []);

  const delayed = await chat(doll, agreement, 'queued-before-deletion');
  t.mock.timers.setTime(Date.now() + 1000);
  assert.equal((await other(memoryUrl + '/' + updated.id, { method: 'DELETE' })).status, 404);
  assert.equal((await owner(memoryUrl + '/' + updated.id, { method: 'DELETE' })).status, 204);
  t.mock.timers.setTime(Date.now() + 31_000);
  await processTask({ kind: 'memory', id: plan.id });
  await processTask({ kind: 'memory', id: delayed.id });
  assert.equal((await data(await owner(doll + '/companionship'))).continuation, undefined);
  assert.ok((await data(await owner(memoryUrl + '?history=1'))).every(memory => memory.type !== 'agreement'));
  await chat(doll, '我们上次约过什么', 'after-deletion');
  assert.doesNotMatch(calls.chat.at(-1)[0].content, /纸灯塔娃娃/);
});
