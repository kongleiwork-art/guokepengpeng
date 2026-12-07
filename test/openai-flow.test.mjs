import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createClient } from '@libsql/client';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';

const project = new URL('../', import.meta.url);
const photo = await readFile(new URL('src/assets/images/doll_acorn_enfp_1795174377785.jpg', project));
const output = await readFile(new URL('src/assets/images/doll_chestnut_intj_1795174377952.jpg', project));
const acornArtwork = await readFile(new URL('public/assets/materials/capped_acorn.webp', project));
const halfBowlArtwork = await readFile(new URL('public/assets/materials/half_bowl.webp', project));
const cottonArtwork = await readFile(new URL('public/assets/materials/cloud_cotton.webp', project));
const pearShellArtwork = await readFile(new URL('public/assets/materials/pear_shell.webp', project));
const enfpStyleArtwork = await readFile(new URL('public/assets/personas/zakka_enfp.jpg', project));

async function startApp(t, dir, settings) {
  const child = spawn(process.execPath, ['server.ts'], {
    cwd: project,
    env: {
      ...process.env, NODE_ENV: 'production', HOST: '127.0.0.1', PORT: '0',
      DATABASE_URL: path.join(dir, 'test.sqlite'), STORAGE_PATH: path.join(dir, 'files'),
      SESSION_SECRET: '', DEMO_ADMIN_TOKEN: '', CHAT_PROVIDER: 'mock',
      OPENAI_API_KEY: '', OPENAI_IMAGE_API_BASE: '', OPENAI_CHAT_MODEL: '', OPENAI_VISION_MODEL: '', ...settings,
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const closed = once(child, 'close');
  const stop = async () => { child.kill(); await closed; };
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

test('GPT Image 参考图创作、绑定与首次初始化后重启', { timeout: 30000 }, async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'nutshell-image-'));
  const calls = [];
  const provider = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    if (req.url === '/v1/chat/completions') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { content: '{"matches":true,"unmatchedParts":[]}' } }] }));
      return;
    }
    const form = await new Response(Buffer.concat(chunks), { headers: { 'Content-Type': req.headers['content-type'] } }).formData();
    calls.push({ path: req.url, auth: req.headers.authorization, form });
    const data = calls.length === 2 ? [] : [{ b64_json: output.toString('base64') }];
    res.writeHead(200, { 'Content-Type': 'application/json', 'x-request-id': 'fixture-' + calls.length });
    res.end(JSON.stringify({ data }));
  });
  provider.listen(0, '127.0.0.1');
  await once(provider, 'listening');
  t.after(() => new Promise((resolve) => provider.close(resolve)));
  const settings = {
    IMAGE_PROVIDER: '', IMAGE_VENDOR: 'gemini', OPENAI_API_KEY: 'fixture',
    OPENAI_IMAGE_API_BASE: 'http://127.0.0.1:' + provider.address().port + '/v1',
  };
  const app = await startApp(t, dir, settings);
  let base = app.base;
  const session = await fetch(base + '/api/session', { method: 'POST' });
  const cookie = session.headers.getSetCookie()[0].split(';')[0];
  const owner = (url, opts = {}) => fetch(base + url, { ...opts, headers: { ...opts.headers, Cookie: cookie } });
  const post = (url, body) => owner(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const oldSettings = createClient({ url: 'file:' + path.join(dir, 'test.sqlite') });
  await oldSettings.execute("INSERT INTO system_settings (key, value, updated_at) VALUES ('image_vendor', 'gemini', datetime('now'))");
  oldSettings.close();

  const personas = await json(await owner('/api/personas'));
  assert.equal(personas.length, 16);
  assert.equal(personas.filter((p) => p.featured).length, 4);
  const dolls = await json(await owner('/api/dolls'));
  assert.equal(dolls.length, 4);
  for (const doll of dolls) assert.equal((await owner(doll.avatarUrl)).headers.get('content-type'), 'image/jpeg');
  assert.equal((await json(await owner('/api/templates'))).length, 4);
  const materials = await json(await owner('/api/accessories'));
  assert.ok(!materials.some((item) => item.id === 'hat_gingham'));
  assert.ok((await json(await owner('/api/materials'))).items.some((item) => item.id === 'hat_gingham'));
  assert.equal(materials.filter(item => item.referenceImageUrl).length, 56);
  const acorn = materials.find(item => item.id === 'kit_capped_acorn');
  assert.equal(acorn.category, 'fruit_body');
  assert.deepEqual(Buffer.from(await (await owner(acorn.referenceImageUrl)).arrayBuffer()), acornArtwork);

  const form = new FormData();
  form.set('photo', new Blob([photo], { type: 'image/jpeg' }), 'reference.jpg');
  form.set('personaId', 'persona_enfp');
  form.set('userNickname', '小林');
  form.set('accessoryIds', JSON.stringify(['hat_gingham', 'kit_capped_acorn']));
  const submit = () => owner('/api/cards', { method: 'POST', headers: { 'Idempotency-Key': 'first' }, body: form });
  const incomplete = await submit();
  assert.equal(incomplete.status, 400);
  assert.equal((await incomplete.json()).error.code, 'MATERIAL_REFERENCES_REQUIRED');
  assert.equal(calls.length, 0);
  form.set('accessoryIds', JSON.stringify(['kit_capped_acorn', 'kit_pear_shell', 'kit_cloud_cotton']));
  const card = await json(await submit(), 202);
  assert.equal((await json(await submit(), 202)).versionId, card.versionId);

  async function finished(versionId) {
    for (let i = 0; i < 100; i++) {
      const version = await json(await owner('/api/card-versions/' + versionId));
      if (!['queued', 'running'].includes(version.status)) return version;
      await delay(50);
    }
    throw new Error('生成任务超时');
  }
  const first = await finished(card.versionId);
  assert.equal(first.status, 'succeeded', first.errorMessage);
  assert.equal(first.resultKind, 'generated');
  assert.equal(first.providerRequestId, 'fixture-1');
  const call = calls[0];
  assert.equal(call.path, '/v1/images/edits');
  assert.equal(call.auth, 'Bearer fixture');
  const references = call.form.getAll('image[]');
  assert.deepEqual(references.map(image => image.type), ['image/jpeg', 'image/webp', 'image/webp', 'image/webp']);
  assert.deepEqual(await Promise.all(references.map(async image => Buffer.from(await image.arrayBuffer()))),
    [enfpStyleArtwork, acornArtwork, pearShellArtwork, cottonArtwork]);
  assert.match(call.form.get('prompt'), /Input image 1 is the workshop's 16-MBTI Zakka Doll Codex style/);
  assert.match(call.form.get('prompt'), /Input image 3: 洋梨果壳.*Part: 主体（身体）/);
  assert.equal(call.form.get('model'), 'gpt-image-2.6-flare');
  assert.equal(call.form.get('size'), '1024x1536');
  assert.deepEqual(Buffer.from(await (await owner(first.resultUrl)).arrayBuffer()), output);
  assert.equal((await fetch(base + first.resultUrl)).status, 404);

  const cardUrl = '/api/cards/' + card.cardId;
  const redraw = async () => finished((await json(await post(cardUrl + '/redraw', {}), 202)).versionId);
  const failed = await redraw();
  assert.equal(failed.errorCode, 'PROVIDER_ERROR');
  assert.equal(failed.resultUrl, null);
  const other = await redraw();
  assert.equal(other.status, 'succeeded');
  const bound = await json(await post(cardUrl + '/bind', { versionId: first.id, dollName: '栗子' }), 201);
  assert.equal((await fetch(base + first.resultUrl)).status, 200);
  assert.equal((await fetch(base + other.resultUrl)).status, 404);
  assert.equal(calls.length, 3);

  await app.stop();
  const legacy = createClient({ url: 'file:' + path.join(dir, 'test.sqlite') });
  await legacy.batch([
    "UPDATE app_settings SET value = '3' WHERE key = 'schema_version'",
    "DROP TABLE doll_companion_days",
    "DROP TABLE companion_memory_jobs",
    "UPDATE personas SET recommended_materials = '[\"hat_gingham\"]' WHERE id = 'persona_enfp'",
    "UPDATE personas SET prompt = '旧版简短提示词', speech_style = '旧风格', opening_line = '旧开场白' WHERE id = 'persona_intj'",
    "UPDATE materials SET in_stock = 0 WHERE id = 'kit_green_gauze'",
  ], 'write');
  legacy.close();
  const restarted = await startApp(t, dir, { IMAGE_PROVIDER: 'cloud' });
  base = restarted.base;
  assert.equal((await json(await owner(cardUrl))).boundDollId, bound.dollId);
  assert.equal((await json(await owner('/api/dolls'))).length, 5);
  const upgraded = await json(await owner('/api/personas'));
  assert.equal(upgraded.length, 16);
  assert.equal(upgraded.find(item => item.id === 'persona_enfp').recommendedMaterials[0], 'kit_half_bowl');
  const intjPublic = upgraded.find(item => item.id === 'persona_intj');
  assert.equal(intjPublic.openingLine, '你来了。我一直在等一个人——不是为了聊天，是为了验证一个猜想。坐。');
  assert.equal(intjPublic.speechStyle, '短句，断言式，少用语气词。句子之间停顿长，像在想清楚才开口。');
  assert.equal(intjPublic.prompt, undefined);
  const dbCheck = createClient({ url: 'file:' + path.join(dir, 'test.sqlite') });
  const schemaRow = (await dbCheck.execute("SELECT value FROM app_settings WHERE key = 'schema_version'")).rows[0];
  const intjDbRow = (await dbCheck.execute("SELECT prompt FROM personas WHERE id = 'persona_intj'")).rows[0];
  const retiredRows = (await dbCheck.execute("SELECT id, in_stock FROM materials WHERE id IN ('kit_walnut', 'kit_double_pod', 'kit_moss_sprite')")).rows;
  dbCheck.close();
  assert.equal(String(schemaRow.value), '14');
  assert.ok(String(intjDbRow.prompt).includes('【标志性动作】'));
  assert.ok(String(intjDbRow.prompt).includes('【OOC 防线】'));
  assert.ok(retiredRows.every(r => Number(r.in_stock) === 0));
  const upgradedAccessories = await json(await owner('/api/accessories'));
  assert.ok(!upgradedAccessories.some(item => item.id === 'kit_green_gauze'));
  for (const retired of ['kit_walnut', 'kit_double_pod', 'kit_moss_sprite']) {
    assert.ok(!upgradedAccessories.some(item => item.id === retired), retired + ' 应下架');
  }
  for (const added of ['kit_pear_shell', 'kit_red_sword_bean', 'kit_wood_vine_slice', 'kit_tie_dye_wood_slice']) {
    assert.ok(upgradedAccessories.some(item => item.id === added), added + ' 应已入库');
  }
  const unconfigured = await owner('/api/cards', { method: 'POST', body: form });
  assert.equal(unconfigured.status, 503);
  assert.equal((await unconfigured.json()).error.code, 'PROVIDER_NOT_CONFIGURED');
  assert.equal((await owner('/api/demo/status')).status, 503);

  const companionUrl = '/api/dolls/' + bound.dollId + '/companionship';
  assert.deepEqual(await json(await owner(companionUrl)), { totalDays: 0, visitedToday: false });
  assert.equal((await fetch(base + companionUrl)).status, 404);
  assert.equal((await fetch(base + companionUrl, { method: 'PUT' })).status, 404);
  assert.equal((await owner('/api/dolls/' + dolls[0].id + '/companionship', { method: 'PUT' })).status, 404);
  const pet = async () => json(await owner(companionUrl, { method: 'PUT' }));
  assert.deepEqual(await Promise.all([pet(), pet()]), [
    { totalDays: 1, visitedToday: true },
    { totalDays: 1, visitedToday: true },
  ]);

  await restarted.stop();
  const resumed = await startApp(t, dir, { IMAGE_PROVIDER: 'mock' });
  base = resumed.base;
  assert.deepEqual(await json(await owner(companionUrl)), { totalDays: 1, visitedToday: true });
  await resumed.stop();
  await rm(dir, { recursive: true, force: true });
});
test('公开预览在接收照片前关闭创作，NFC 入口直达聊天', { timeout: 20000 }, async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'nutshell-preview-'));
  const { base } = await startApp(t, dir, { IMAGE_GENERATION_ENABLED: 'false' });
  t.after(() => rm(dir, { recursive: true, force: true }));

  assert.deepEqual(await json(await fetch(base + '/api/capabilities')), {
    imageGenerationEnabled: false, photoMbtiEnabled: false,
  });
  for (const alias of ['acorn', 'chestnut', 'walnut', 'hazelnut']) {
    const hit = await fetch(base + '/nfc/' + alias, { redirect: 'manual' });
    assert.equal(hit.status, 302);
    assert.equal(hit.headers.get('location'), '/d/demo-' + alias + '/chat?entry=nfc&alias=' + alias);
    assert.equal(hit.headers.get('set-cookie'), null);
  }
  assert.equal((await fetch(base + '/nfc/unbound', { redirect: 'manual' })).status, 404);

  const form = new FormData();
  form.set('photo', new Blob([photo], { type: 'image/jpeg' }), 'preview.jpg');
  for (const [url, status, code] of [
    ['/api/cards', 403, 'CREATION_CLOSED'],
    ['/api/cards/card_never_created/redraw', 403, 'CREATION_CLOSED'],
    ['/api/mbti/recommend', 409, 'PHOTO_MBTI_UNAVAILABLE'],
  ]) {
    const response = await fetch(base + url, { method: 'POST', body: form });
    assert.equal(response.status, status);
    assert.equal(response.headers.get('set-cookie'), null);
    assert.equal((await response.json()).error.code, code);
  }

  const quiz = await json(await fetch(base + '/api/mbti/recommend', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ quizAnswers: { energy: 'E', perception: 'N', judgment: 'F', lifestyle: 'P' } }),
  }));
  assert.equal(quiz.primaryMbti, 'ENFP');
});

test('预览支持单张照片分析和娃娃方案，同时保留生图限制', { timeout: 20000 }, async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'nutshell-photo-analysis-'));
  const requests = [];
  let proposedRole;
  let proposedMotifs;
  let proposedPalette;
  const provider = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    requests.push(JSON.parse(Buffer.concat(chunks)));
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({
      style: 'soft', dollRole: proposedRole, palette: proposedPalette, motifs: proposedMotifs,
      photoStyle: '画面有暖棕与浅米色。',
    }) } }] }));
  });
  provider.listen(0, '127.0.0.1');
  await once(provider, 'listening');
  t.after(() => new Promise(resolve => provider.close(resolve)));
  const { base } = await startApp(t, dir, {
    IMAGE_GENERATION_ENABLED: 'false',
    CHAT_PROVIDER: 'cloud',
    OPENAI_API_KEY: 'fixture',
    OPENAI_IMAGE_API_BASE: 'http://127.0.0.1:' + provider.address().port + '/v1',
  });
  t.after(() => rm(dir, { recursive: true, force: true }));

  assert.deepEqual(await json(await fetch(base + '/api/capabilities')), {
    imageGenerationEnabled: false, photoMbtiEnabled: true,
  });
  const form = new FormData();
  form.set('photo', new Blob([photo], { type: 'image/jpeg' }), 'frame.jpg');
  const brief = await json(await fetch(base + '/api/mbti/recommend', { method: 'POST', body: form }));
  assert.equal(brief.source, 'cloud_vision');
  assert.equal(brief.primaryPersonaId, 'persona_infp');
  assert.deepEqual(brief.alternateMbtis, ['ISFJ', 'INFJ']);
  assert.match(brief.photoStyle, /暖棕/);
  assert.match(brief.dollDesign, /半碗木橘壳（进口）做娃娃主体/);
  assert.deepEqual(brief.suggestedMaterialIds, ['kit_half_bowl', 'kit_cloud_cotton', 'kit_teddy_wool', 'kit_hemp_twine', 'kit_toy_eyes_nose']);
  assert.deepEqual(brief.materialPlan.map(item => item.id), brief.suggestedMaterialIds);
  assert.equal(requests[0].model, 'gpt-6.2-sol');
  assert.equal(requests[0].reasoning_effort, 'low');
  assert.equal(requests[0].max_completion_tokens, 1280);
  const prompt = requests[0].messages[1].content.find(part => part.type === 'text').text;
  assert.match(prompt, /photoStyle/);
  assert.doesNotMatch(prompt, /kit_|MBTI|dollDesign/);
  const submittedImage = requests[0].messages[1].content.find(part => part.type === 'image_url');
  assert.match(submittedImage.image_url.url, /^data:image\/jpeg;base64,/);

  const closed = await fetch(base + '/api/cards', { method: 'POST', body: form });
  assert.equal(closed.status, 403);
  assert.equal((await closed.json()).error.code, 'CREATION_CLOSED');
  assert.equal(requests.length, 1);
  proposedRole = '守序者';
  const solo = await json(await fetch(base + '/api/mbti/recommend', { method: 'POST', body: form }));
  assert.equal(solo.primaryMbti, 'ISTJ');
  assert.equal(solo.suggestedMaterialIds[0], 'kit_plant_bowl');
  form.set('personaId', 'persona_isfp');
  const confirmed = await json(await fetch(base + '/api/mbti/recommend', { method: 'POST', body: form }));
  assert.equal(confirmed.primaryMbti, 'ISFP');
  assert.deepEqual(confirmed.suggestedMaterialIds, ['kit_plant_bowl', 'kit_cloud_cotton', 'kit_teddy_wool', 'kit_eucalyptus', 'kit_toy_eyes_nose']);
  proposedPalette = 'dark';
  proposedMotifs = ['pumpkin', 'glasses'];
  const motifAnalyzed = await json(await fetch(base + '/api/mbti/recommend', { method: 'POST', body: form }));
  assert.ok(motifAnalyzed.suggestedMaterialIds.includes('kit_mini_pumpkin'));
  assert.ok(motifAnalyzed.suggestedMaterialIds.includes('kit_resin_glasses'));
  assert.deepEqual(motifAnalyzed.photoAccentIds, ['kit_mini_pumpkin', 'kit_resin_glasses']);
  assert.match(motifAnalyzed.dollDesign, /小南瓜/);
  assert.match(motifAnalyzed.dollDesign, /树脂眼镜配件/);
  proposedPalette = undefined;
  proposedMotifs = undefined;
  form.set('personaId', 'invalid');
  assert.equal((await fetch(base + '/api/mbti/recommend', { method: 'POST', body: form })).status, 400);
  const post = (route, body) => fetch(base + route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const guide = await json(await post('/api/mbti/guide/turn', { answers: [] }));
  assert.equal(guide.answered, 0);
  assert.equal(guide.total, 12);
  assert.equal((await post('/api/mbti/recommend', { quizAnswers: { energy: 'E' } })).status, 400);
  assert.equal((await json(await post('/api/mbti/recommend', {
    quizAnswers: { energy: 'I', perception: 'S', judgment: 'T', lifestyle: 'J' },
  }))).source, 'quiz_rule');
  assert.equal(requests.length, 4);
});

test('工坊草稿和图鉴试聊使用各自的角色设定并承接前文', { timeout: 20000 }, async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'nutshell-draft-chat-'));
  const requests = [];
  const reply = '跟熟人一起做手工，确实更容易打开话匣子。';
  const provider = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    requests.push(JSON.parse(Buffer.concat(chunks)));
    res.writeHead(200, { 'Content-Type': 'text/event-stream' });
    res.end('data: ' + JSON.stringify({ choices: [{ delta: { content: reply } }] }) + '\n\ndata: [DONE]\n\n');
  });
  provider.listen(0, '127.0.0.1');
  await once(provider, 'listening');
  t.after(() => new Promise(resolve => provider.close(resolve)));
  const { base } = await startApp(t, dir, {
    CHAT_PROVIDER: 'cloud', OPENAI_API_KEY: 'fixture',
    OPENAI_IMAGE_API_BASE: 'http://127.0.0.1:' + provider.address().port + '/v1',
  });
  t.after(() => rm(dir, { recursive: true, force: true }));

  const ask = body => fetch(base + '/api/workshop/chat', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const first = { personaId: 'persona_isfp', materialIds: ['kit_hemp_twine'], text: '我和熟人在一起话很多。', history: [] };
  const response = await ask(first);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /event-stream/);
  const stream = await response.text();
  assert.match(stream, /event: done/);
  assert.ok(stream.includes(reply));
  assert.equal(requests[0].stream, true);
  assert.equal(requests[0].messages.length, 2);
  assert.match(requests[0].messages[0].content, /观察者/);
  assert.match(requests[0].messages[0].content, /麻绳/);
  assert.equal(requests[0].messages[1].content, first.text);

  const next = { ...first, text: '我们上次一起做了一个挂件。', history: [{ user: first.text, reply }] };
  assert.match(await (await ask(next)).text(), /event: done/);
  assert.deepEqual(requests[1].messages.slice(1), [
    { role: 'user', content: first.text }, { role: 'assistant', content: reply }, { role: 'user', content: next.text },
  ]);

  const trial = { mode: 'trial', personaId: 'persona_enfj', text: '我第一次做手工，有点紧张。', history: [] };
  const trialResponse = await ask(trial);
  assert.equal(trialResponse.status, 200);
  assert.match(await trialResponse.text(), /event: done/);
  const [trialPrompt, trialMessage] = requests[2].messages;
  assert.match(trialPrompt.content, /图鉴里的娃娃「鼓励者」/);
  assert.match(trialPrompt.content, /ENFJ/);
  assert.match(trialPrompt.content, /半碗木橘壳（进口）/);
  assert.deepEqual(trialMessage, { role: 'user', content: trial.text });

  for (const invalid of [
    { personaId: 'missing' }, { mode: 'unknown' }, { text: ' ' }, { text: '字'.repeat(2001) },
    { history: [{ role: 'system', content: 'invalid' }] }, { history: Array(7).fill(next.history[0]) },
  ]) {
    assert.equal((await ask({ ...first, ...invalid })).status, 400);
  }
  assert.equal(requests.length, 3);
});

test('照片识别超时或结果截断后重试，连续超时后结束', async (t) => {
  const { requestOpenAIJson } = await import('../server/providers/openai.ts');
  const attempts = [];
  const observation = { style: 'natural', photoStyle: '苔绿与浅棕的搭配。' };
  t.mock.method(globalThis, 'fetch', async (_url, { body, signal }) => {
    assert.equal(signal.aborted, false);
    attempts.push({ body, signal });
    if (attempts.length === 5) {
      return Response.json({ choices: [{ finish_reason: 'length', message: { content: '{"style":' } }] });
    }
    if (attempts.length !== 2 && attempts.length !== 6) await delay(5_000, undefined, { signal });
    return Response.json({ choices: [{ message: { content: JSON.stringify(observation) } }] });
  });

  const analyze = () => requestOpenAIJson('返回 JSON', [
    { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + photo.toString('base64'), detail: 'low' } },
  ], { model: 'gpt-6.2-sol', label: '照片分析', maxTokens: 640, attemptTimeoutsMs: [25, 35] });
  assert.deepEqual(await analyze(), observation);
  assert.equal(attempts.length, 2);
  assert.equal(attempts[0].signal.aborted, true);
  assert.notEqual(attempts[0].signal, attempts[1].signal);
  assert.equal(attempts[0].body, attempts[1].body);

  await assert.rejects(analyze(), { status: 504, code: 'PROVIDER_TIMEOUT' });
  assert.equal(attempts.length, 4);
  assert.equal(attempts[2].body, attempts[3].body);

  assert.deepEqual(await analyze(), observation);
  assert.equal(attempts.length, 6);
  assert.equal(attempts[4].body, attempts[5].body);
});

test('OpenAI SSE、GPT 生图的材料验收、会话隔离和任务幂等', { timeout: 30000 }, async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'nutshell-providers-'));
  const calls = { chat: [], image: [], review: [] };
  let portraitAttempts = 0;
  const fixture = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = Buffer.concat(chunks);
    if (req.url === '/v1/chat/completions') {
      const payload = JSON.parse(body);
      if (payload.messages[0].content.includes('成品材料验收')) {
        calls.review.push(payload);
        const review = calls.review.length === 1
          ? { matches: true, unmatchedParts: [] }
          : { matches: false, unmatchedParts: ['木枝手脚'] };
        res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({
          choices: [{ message: { content: JSON.stringify(review) } }],
        }));
        return;
      }
      calls.chat.push(payload);
      if (Array.isArray(payload.messages.at(-1).content)) {
        if (++portraitAttempts === 1) {
          res.writeHead(504).end();
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({
          choices: [{ message: { content: '{"style":"playful","photoStyle":"浅棕底上有俏皮的彩色细节"}' } }],
        }));
        return;
      }
      if (payload.messages.at(-1).content === '试试额度错误') {
        res.writeHead(402, { 'Content-Type': 'application/json' }).end('{}');
        return;
      }
      if (!payload.stream) {
        res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({
          choices: [{ message: { content: JSON.stringify({
            primaryMbti: 'ENFP', reason: '一起试试新点子。', alternateMbtis: ['INFP', 'ENFJ'], keywords: ['好奇'],
            suggestedMaterialIds: ['kit_capped_acorn', 'kit_cloud_cotton', 'kit_capped_acorn'],
          }) } }],
        }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      res.write('data: {"id":"openai-fixture","choices":[{"delta":{"content":"你');
      await delay(70);
      res.write('好呀"}}]}\n\n');
      res.end('data: [DONE]\n\n');
      return;
    }
    if (req.url === '/v1/images/edits') {
      calls.image.push({ body, auth: req.headers.authorization, type: req.headers['content-type'] });
      if (calls.image.length > 2) {
        res.writeHead(500).end();
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json', 'x-request-id': 'gpt-fixture' });
      res.end(JSON.stringify({ data: [{ b64_json: output.toString('base64') }] }));
      return;
    }
    res.writeHead(404).end();
  });
  fixture.listen(0, '127.0.0.1');
  await once(fixture, 'listening');
  t.after(() => new Promise((done) => fixture.close(done)));
  const endpoint = 'http://127.0.0.1:' + fixture.address().port + '/v1';
  const settings = {
    IMAGE_GENERATION_ENABLED: 'true', IMAGE_PROVIDER: 'cloud',
    OPENAI_API_KEY: 'fixture', OPENAI_IMAGE_API_BASE: endpoint,
    CHAT_PROVIDER: 'cloud',
  };
  const { base } = await startApp(t, dir, settings);
  t.after(() => rm(dir, { recursive: true, force: true }));

  const visitor = 'vk_test_independent_owner_01';
  const owner = (url, options = {}) => fetch(base + url, {
    ...options, headers: { 'X-Visitor-Key': visitor, ...options.headers },
  });
  const post = (url, body, idem) => owner(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(idem ? { 'Idempotency-Key': idem } : {}) },
    body: JSON.stringify(body),
  });

  const chatUrl = '/api/dolls/demo-acorn/chat';
  const chatData = { clientMessageId: 'openai-fixture', text: '你好，薄荷橡果' };
  const chat = await post(chatUrl, chatData);
  assert.match(chat.headers.get('content-type'), /text\/event-stream/);
  const sse = await chat.text();
  assert.match(sse, /event: delta\ndata: .*你好呀/);
  assert.match(sse, /event: done/);
  assert.match(await (await post(chatUrl, chatData)).text(), /"replayed":true/);
  assert.equal(calls.chat.length, 1);
  assert.equal(calls.chat[0].model, 'gpt-6.2-sol');
  assert.equal(calls.chat[0].max_completion_tokens, 1200);
  assert.equal(calls.chat[0].max_tokens, undefined);
  assert.equal((await post(chatUrl, { ...chatData, text: '改写前一条' })).status, 409);
  assert.match(await (await post(chatUrl, { clientMessageId: 'quota-test', text: '试试额度错误' })).text(), /PROVIDER_QUOTA/);

  const memoryUrl = '/api/dolls/demo-acorn/memory';
  await json(await post(memoryUrl, { type: 'fact', value: '我喜欢松果' }), 201);
  assert.equal((await json(await owner(memoryUrl))).length, 1);
  assert.deepEqual(await json(await fetch(base + memoryUrl)), []);
  const quiz = await json(await post('/api/mbti/recommend', {
    quizAnswers: { energy: 'E', perception: 'N', judgment: 'F', lifestyle: 'P' },
  }));
  assert.equal(quiz.source, 'quiz_rule');

  const portrait = new FormData();
  portrait.set('photo', new Blob([photo], { type: 'image/jpeg' }), 'reference.jpg');
  const brief = await json(await owner('/api/mbti/recommend', { method: 'POST', body: portrait }));
  assert.equal(brief.source, 'cloud_vision');
  assert.equal(portraitAttempts, 2);
  assert.deepEqual(calls.chat.filter(call => Array.isArray(call.messages.at(-1).content))[0], calls.chat.at(-1));
  assert.deepEqual(brief.suggestedMaterialIds, ['kit_half_bowl', 'kit_cloud_cotton', 'kit_teddy_wool', 'kit_color_check_bows', 'kit_toy_eyes_nose']);
  assert.deepEqual(brief.materialPlan.map(item => item.id), brief.suggestedMaterialIds);
  assert.deepEqual(brief.materialPlan[0].amounts, [{
    quantity: 1, unit: '片', action: 'pick', size: { kind: 'diameter', cm: 5 },
  }]);
  assert.deepEqual(brief.materialPlan[1].amounts, [{
    quantity: 1, unit: '片', action: 'cut', size: { kind: 'rectangle', lengthCm: 12, widthCm: 3 },
  }]);
  const catalog = await json(await owner('/api/accessories'));
  assert.ok(catalog.every(item => item.amounts.length > 0));
  assert.deepEqual(catalog.find(item => item.id === 'kit_hemp_twine').amounts, [{
    quantity: 2, unit: '段', action: 'cut', size: { kind: 'length', cm: 6 },
  }]);
  assert.equal(calls.image.length, 0);

  const create = (dollDesign = brief.dollDesign) => {
    const form = new FormData();
    form.set('photo', new Blob([photo], { type: 'image/jpeg' }), 'reference.jpg');
    form.set('userNickname', '展位测试');
    form.set('personaId', brief.primaryPersonaId);
    form.set('accessoryIds', JSON.stringify(brief.suggestedMaterialIds));
    form.set('photoStyle', brief.photoStyle);
    form.set('dollDesign', dollDesign);
    return owner('/api/cards', { method: 'POST', headers: { 'Idempotency-Key': 'same-card' }, body: form });
  };
  const [first, same] = await Promise.all([create().then((res) => json(res, 202)), create().then((res) => json(res, 202))]);
  assert.equal(first.versionId, same.versionId);
  assert.equal((await json(await owner('/api/cards'))).length, 1);
  assert.equal((await create('不同的娃娃方案')).status, 409);

  const waitFor = async (url) => {
    for (let attempt = 0; attempt < 100; attempt++) {
      const value = await json(await owner(url));
      if (!['queued', 'running'].includes(value.status)) return value;
      await delay(55);
    }
    throw new Error('任务超时');
  };
  const version = await waitFor('/api/card-versions/' + first.versionId);
  assert.equal(version.status, 'succeeded', version.errorMessage);
  const detail = await json(await owner('/api/cards/' + first.cardId));
  assert.deepEqual(detail.materialPlan.map(item => item.id), brief.suggestedMaterialIds);
  assert.deepEqual(detail.materialPlan.map(item => item.amounts), brief.materialPlan.map(item => item.amounts));
  assert.ok(detail.materialPlan.every(item => item.referenceImageUrl));
  assert.equal(calls.image.length, 1);
  assert.equal(calls.image[0].auth, 'Bearer fixture');
  assert.match(calls.image[0].type, /multipart\/form-data/);
  assert.ok(!calls.image[0].body.includes(photo));
  assert.ok(!calls.image[0].body.includes(brief.photoStyle));
  assert.ok(calls.image[0].body.includes(brief.dollDesign));
  assert.ok(calls.image[0].body.includes('gpt-image-2.6-flare'));
  assert.ok(calls.image[0].body.includes('Input image 2: 半碗木橘壳（进口）'));
  assert.ok(calls.image[0].body.includes('Input image 3: 云朵棉面料'));
  assert.ok(calls.image[0].body.includes('裁 1 片，12 × 3 cm（长 × 宽）'));
  assert.ok(calls.image[0].body.includes("Input image 1 is the workshop's 16-MBTI Zakka Doll Codex style"));
  assert.ok(calls.image[0].body.includes('Japanese zakka storybook watercolor and colored-pencil'));
  assert.ok(calls.image[0].body.includes(enfpStyleArtwork));
  assert.ok(calls.image[0].body.includes(halfBowlArtwork));
  assert.ok(calls.image[0].body.includes(cottonArtwork));
  assert.equal(calls.image[0].body.toString().match(/name="image\[\]"/g).length, brief.materialPlan.length + 1);
  assert.equal(calls.review.length, 1);
  assert.equal(calls.review[0].model, 'gpt-6.2-sol');
  assert.equal(calls.review[0].reasoning_effort, 'low');
  assert.equal(calls.review[0].max_completion_tokens, 3000);
  const [checklist, candidate, materialReferences] = calls.review[0].messages[1].content;
  assert.match(checklist.text, /半碗木橘壳（进口）.*娃娃主体/);
  assert.match(checklist.text, /云朵棉面料.*围巾或衣片/);
  assert.match(checklist.text, /玩偶黑眼鼻（眼睛和鼻子）/);
  assert.doesNotMatch(checklist.text, /6段|1片|1颗|眼睛2枚/);
  assert.equal(candidate.image_url.detail, 'low');
  assert.match(candidate.image_url.url, /^data:image\/jpeg;base64,/);
  const reviewImage = Buffer.from(candidate.image_url.url.split(',')[1], 'base64');
  const { default: sharp } = await import('sharp');
  const { width, height } = await sharp(reviewImage).metadata();
  assert.ok(Math.max(width, height) <= 640 && reviewImage.length < output.length);
  assert.equal(materialReferences.image_url.detail, 'low');
  const catalogImage = Buffer.from(materialReferences.image_url.url.split(',')[1], 'base64');
  const catalogMetadata = await sharp(catalogImage).metadata();
  assert.equal(catalogMetadata.width, 432);
  assert.equal(catalogMetadata.height, 288);
  assert.notDeepEqual(catalogImage, reviewImage);
  assert.equal((await fetch(base + version.resultUrl)).status, 404);
  assert.equal((await owner(version.resultUrl)).status, 200);

  const jobData = { cardVersionId: version.id, paperSize: 'A6' };
  const jobs = await Promise.all([post('/api/plot/jobs', jobData, 'same-plot'), post('/api/plot/jobs', jobData, 'same-plot')]);
  const [job, sameJob] = await Promise.all(jobs.map((res) => json(res, 202)));
  assert.equal(job.jobId, sameJob.jobId);
  const finished = await waitFor('/api/plot/jobs/' + job.jobId);
  assert.equal(finished.status, 'succeeded');
  assert.equal(finished.physicalExecuted, false);

  const redrawUrl = '/api/cards/' + first.cardId + '/redraw';
  const mismatch = await json(await post(redrawUrl, {}, 'gpt-material-mismatch'), 202);
  const rejected = await waitFor('/api/card-versions/' + mismatch.versionId);
  assert.equal(rejected.status, 'failed');
  assert.equal(rejected.errorCode, 'MATERIAL_MISMATCH');
  assert.match(rejected.errorMessage, /木枝手脚/);
  assert.equal(rejected.resultUrl, null);
  await assert.rejects(readFile(path.join(dir, 'files', 'generated', `${mismatch.versionId}.jpg`)), { code: 'ENOENT' });
  assert.equal(calls.review.length, 2);
  const retryBody = { retryVersionId: mismatch.versionId };
  const retryKey = 'material-redraw-' + mismatch.versionId;
  const [redraw, repeatedRedraw] = await Promise.all([
    post(redrawUrl, retryBody, retryKey).then(res => json(res, 202)),
    post(redrawUrl, retryBody, retryKey).then(res => json(res, 202)),
  ]);
  assert.equal(redraw.versionId, repeatedRedraw.versionId);
  const unknown = await waitFor('/api/card-versions/' + redraw.versionId);
  assert.equal(unknown.errorCode, 'GENERATION_STATUS_UNKNOWN');
  const staleRetry = await post(redrawUrl, retryBody, 'stale-retry');
  assert.equal(staleRetry.status, 409);
  assert.equal((await staleRetry.json()).error.code, 'CARD_VERSION_CHANGED');
  const blocked = await post(redrawUrl, {}, 'gpt-second-redraw');
  assert.equal(blocked.status, 409);
  assert.equal((await blocked.json()).error.code, 'GENERATION_REVIEW_REQUIRED');
  assert.equal(calls.image.length, 3);
  assert.ok(calls.image[1].body.includes(brief.dollDesign));
  assert.ok(calls.image[1].body.includes(halfBowlArtwork));
  assert.ok(calls.image[2].body.includes(brief.dollDesign));
  assert.ok(calls.image[2].body.includes(halfBowlArtwork));
  assert.match(calls.image[2].body.toString(), /Previous material review.*木枝手脚/);
});

test('续聊口令只用一次，原浏览器和新浏览器都保留会话', { timeout: 10000 }, async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'nutshell-claim-'));
  const { base } = await startApp(t, dir, { IMAGE_PROVIDER: 'mock' });
  t.after(() => rm(dir, { recursive: true, force: true }));
  const original = 'vk_claim_original_browser';
  const receiving = 'vk_claim_receiving_browser';
  const post = (visitor, pathname, data = {}) => fetch(base + pathname, {
    method: 'POST', headers: { 'X-Visitor-Key': visitor, 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  });
  const first = await json(await post(original, '/api/session'));
  const beforeClaim = await json(await post(receiving, '/api/session'));
  assert.notEqual(first.sessionId, beforeClaim.sessionId);

  const previous = await json(await post(original, '/api/session/claim-code'));
  const claim = await json(await post(original, '/api/session/claim-code'));
  assert.ok(Date.parse(claim.expiresAt) - Date.now() <= 600_000);
  await json(await post(receiving, '/api/session/claim', { code: previous.code }), 404);
  assert.equal((await json(await post(receiving, '/api/session/claim', { code: claim.code }))).sessionId, first.sessionId);
  await json(await post(receiving, '/api/session/claim', { code: claim.code }), 404);

  assert.equal((await json(await post(original, '/api/session'))).sessionId, first.sessionId);
  assert.equal((await json(await post(receiving, '/api/session'))).sessionId, first.sessionId);
  const legacy = 'vk_ephemeral_fallback_0001';
  assert.notEqual((await json(await post(legacy, '/api/session'))).sessionId,
    (await json(await post(legacy, '/api/session'))).sessionId);
});

test('旧卡重生成受严格材料核对和并发、日额度限制', { timeout: 15000 }, async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'nutshell-admission-'));
  const imageBodies = [];
  let reviews = 0;
  let releaseFirstImage;
  const firstImageCanFinish = new Promise(resolve => { releaseFirstImage = resolve; });
  const provider = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    res.setHeader('Content-Type', 'application/json');
    if (req.url === '/v1/images/edits') {
      imageBodies.push(Buffer.concat(chunks));
      if (imageBodies.length === 1) await firstImageCanFinish;
      res.end(JSON.stringify({ data: [{ b64_json: output.toString('base64') }] }));
    } else {
      reviews++;
      res.end(JSON.stringify({ choices: [{ message: { content: '{"matches":true,"unmatchedParts":[]}' } }] }));
    }
  });
  provider.listen(0, '127.0.0.1');
  await once(provider, 'listening');
  t.after(() => new Promise(done => provider.close(done)));
  const endpoint = 'http://127.0.0.1:' + provider.address().port + '/v1';
  const { base } = await startApp(t, dir, {
    IMAGE_PROVIDER: 'cloud', OPENAI_API_KEY: 'fixture', OPENAI_IMAGE_API_BASE: endpoint,
    IMAGE_DAILY_LIMIT: '2', IMAGE_QUEUE_LIMIT: '1', DEMO_ADMIN_TOKEN: 'fixture-admin',
  });
  t.after(() => rm(dir, { recursive: true, force: true }));
  const visitor = 'vk_old_card_creation_owner';
  const owner = (pathname, init = {}, whom = visitor) => fetch(base + pathname, {
    ...init, headers: { 'X-Visitor-Key': whom, ...init.headers },
  });
  const setStrict = async (value) => json(await owner('/api/demo/settings', {
    method: 'PATCH', headers: { Authorization: 'Bearer fixture-admin', 'Content-Type': 'application/json' },
    body: JSON.stringify({ strictMaterialConstraint: value }),
  }));
  const create = (whom, key) => {
    const form = new FormData();
    form.set('photo', new Blob([photo], { type: 'image/jpeg' }), 'sample.jpg');
    form.set('userNickname', '工坊测试');
    form.set('personaId', 'persona_enfp');
    form.set('accessoryIds', JSON.stringify(['kit_capped_acorn', 'kit_cloud_cotton']));
    return owner('/api/cards', { method: 'POST', headers: { 'Idempotency-Key': key }, body: form }, whom);
  };
  const finish = async (versionId) => {
    for (let attempt = 0; attempt < 50; attempt++) {
      const version = await json(await owner('/api/card-versions/' + versionId));
      if (!['queued', 'running'].includes(version.status)) {
        assert.equal(version.status, 'succeeded', version.errorMessage);
        return;
      }
      await delay(80);
    }
    throw new Error('生成任务没有完成');
  };

  await setStrict(false);
  const first = await json(await create(visitor, 'old-card'), 202);
  try {
    const concurrent = await create('vk_other_queue_visitor', 'other-card');
    assert.equal(concurrent.status, 429);
    assert.equal((await concurrent.json()).error.code, 'IMAGE_QUEUE_FULL');
  } finally {
    releaseFirstImage();
  }
  await finish(first.versionId);
  assert.ok(imageBodies[0].includes(photo));
  await setStrict(true);
  const redraw = () => owner('/api/cards/' + first.cardId + '/redraw', {
    method: 'POST', headers: { 'Idempotency-Key': 'strict-redraw' },
  });
  const regenerated = await json(await redraw(), 202);
  await finish(regenerated.versionId);
  assert.ok(!imageBodies[1].includes(photo));
  assert.equal(reviews, 1);
  assert.equal((await json(await redraw(), 202)).versionId, regenerated.versionId);
  const overBudget = await create('vk_other_queue_visitor', 'new-card');
  assert.equal(overBudget.status, 429);
  assert.equal((await overBudget.json()).error.code, 'IMAGE_RATE_LIMIT');
  assert.equal(imageBodies.length, 2);
});

test('照片分析、成品验收、生图和对话共用生图的 OpenAI 密钥和地址', { timeout: 25000 }, async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'nutshell-openai-route-'));
  const visionCalls = [];
  const chatCalls = [];
  const imageCalls = [];
  const requests = [];

  const provider = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    requests.push({ path: req.url, auth: req.headers.authorization });
    if (req.url === '/v1/images/edits') {
      imageCalls.push(Buffer.concat(chunks));
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ data: [{ b64_json: output.toString('base64') }] }));
      return;
    }
    if (req.url !== '/v1/chat/completions') {
      res.writeHead(404).end();
      return;
    }
    const body = JSON.parse(Buffer.concat(chunks));
    if (body.stream) {
      chatCalls.push(body);
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      res.end('data: ' + JSON.stringify({ choices: [{ delta: { content: '我还在工坊里等着呢。' } }] }) + '\n\ndata: [DONE]\n\n');
      return;
    }
    visionCalls.push(body);
    const isReview = Array.isArray(body.messages?.[1]?.content) &&
      body.messages[1].content.filter(part => part.type === 'image_url').length === 2;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({
      choices: [{
        message: {
          content: JSON.stringify(
            isReview
              ? { matches: true, unmatchedParts: [] }
              : { style: 'playful', dollRole: '探险家', photoStyle: '棕褐卷发搭配格子外套。' },
          ),
        },
      }],
    }));
  });
  provider.listen(0, '127.0.0.1');
  await once(provider, 'listening');
  t.after(() => new Promise(resolve => provider.close(resolve)));
  const endpoint = 'http://127.0.0.1:' + provider.address().port + '/v1';

  const { base } = await startApp(t, dir, {
    IMAGE_GENERATION_ENABLED: 'true',
    IMAGE_PROVIDER: 'cloud',
    OPENAI_API_KEY: 'fixture-image-key',
    OPENAI_IMAGE_API_BASE: endpoint,
    OPENAI_CHAT_MODEL: 'gpt-4.1-mini',
    OPENAI_VISION_MODEL: 'gpt-6.2-sol',
    VISION_API_BASE: endpoint + '/legacy-vision',
    VISION_API_KEY: 'fixture-vision-key',
    VISION_MODEL: 'legacy-vision-model',
    CHAT_PROVIDER: 'cloud',
    STEPFUN_API_KEY: 'fixture-stepfun-key',
    STEPFUN_API_BASE: endpoint + '/legacy-chat',
    STEPFUN_VISION_MODEL: 'step-5-preview',
    DEMO_ADMIN_TOKEN: 'fixture-admin',
  });
  t.after(() => rm(dir, { recursive: true, force: true }));

  assert.deepEqual(await json(await fetch(base + '/api/capabilities')), {
    imageGenerationEnabled: true,
    photoMbtiEnabled: true,
  });

  const visitor = 'vk_vision_route_owner';
  const form = new FormData();
  form.set('photo', new Blob([photo], { type: 'image/jpeg' }), 'sample.jpg');
  const rec = await json(await fetch(base + '/api/mbti/recommend', {
    method: 'POST',
    headers: { 'X-Visitor-Key': visitor },
    body: form,
  }));
  assert.equal(rec.source, 'cloud_vision');
  assert.equal(rec.primaryMbti, 'ENFP');
  assert.equal(visionCalls.length, 1);
  assert.equal(visionCalls[0].model, 'gpt-6.2-sol');
  assert.equal(visionCalls[0].reasoning_effort, 'low');
  assert.equal(visionCalls[0].max_completion_tokens, 1280);
  assert.deepEqual(visionCalls[0].response_format, { type: 'json_object' });
  assert.match(visionCalls[0].messages[0].content, /卡通|Q版|二次元/);
  const sentImageUrl = visionCalls[0].messages[1].content.find(part => part.type === 'image_url').image_url.url;
  assert.match(sentImageUrl, /^data:image\/jpeg;base64,/);
  const { default: sharp } = await import('sharp');
  const sentMeta = await sharp(Buffer.from(sentImageUrl.split(',')[1], 'base64')).metadata();
  assert.ok(Math.max(sentMeta.width, sentMeta.height) <= 512);
  assert.equal(chatCalls.length, 0);

  const createForm = new FormData();
  createForm.set('photo', new Blob([photo], { type: 'image/jpeg' }), 'sample.jpg');
  createForm.set('userNickname', '路线测试');
  createForm.set('personaId', 'persona_enfp');
  createForm.set('accessoryIds', JSON.stringify(['kit_capped_acorn', 'kit_cloud_cotton']));
  const created = await json(await fetch(base + '/api/cards', {
    method: 'POST',
    headers: { 'X-Visitor-Key': visitor, 'Idempotency-Key': 'vision-route-card' },
    body: createForm,
  }), 202);

  for (let attempt = 0; attempt < 50; attempt++) {
    const version = await json(await fetch(base + '/api/card-versions/' + created.versionId, {
      headers: { 'X-Visitor-Key': visitor },
    }));
    if (!['queued', 'running'].includes(version.status)) {
      assert.equal(version.status, 'succeeded', version.errorMessage);
      break;
    }
    await delay(80);
  }
  assert.equal(imageCalls.length, 1);
  assert.equal(visionCalls.length, 2);
  assert.equal(visionCalls[1].model, 'gpt-6.2-sol');
  assert.equal(visionCalls[1].reasoning_effort, 'low');
  assert.equal(chatCalls.length, 0);

  const chatRes = await fetch(base + '/api/dolls/demo-acorn/chat', {
    method: 'POST',
    headers: { 'X-Visitor-Key': visitor, 'Content-Type': 'application/json' },
    body: JSON.stringify({ clientMessageId: 'openai-kept-for-chat', text: '今天天气不错' }),
  });
  assert.equal(chatRes.status, 200);
  assert.match(await chatRes.text(), /我还在工坊里等着呢/);
  assert.equal(chatCalls.length, 1);
  assert.equal(chatCalls[0].model, 'gpt-4.1-mini');
  assert.equal(visionCalls.length, 2);
  assert.deepEqual(requests.map(item => item.path), [
    '/v1/chat/completions', '/v1/images/edits', '/v1/chat/completions', '/v1/chat/completions',
  ]);
  assert.ok(requests.every(item => item.auth === 'Bearer fixture-image-key'));
});

test('空 NFC 卡先跳转唤醒定制欢迎页，定制绑定后同一卡直接一碰开聊且不可被覆写', { timeout: 20000 }, async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'nutshell-nfc-activate-'));
  const { base } = await startApp(t, dir, {
    IMAGE_GENERATION_ENABLED: 'true',
    IMAGE_PROVIDER: 'mock',
  });
  t.after(() => rm(dir, { recursive: true, force: true }));

  const firstTap = await fetch(base + '/nfc/Card-001', { redirect: 'manual' });
  assert.equal(firstTap.status, 302);
  assert.equal(firstTap.headers.get('location'), '/activate/card-001');

  assert.equal((await fetch(base + '/nfc/bad!alias', { redirect: 'manual' })).status, 404);

  const visitor = 'vk_nfc_card_owner_01';
  const createCard = async (idemKey) => {
    const form = new FormData();
    form.set('photo', new Blob([photo], { type: 'image/jpeg' }), 'sample.jpg');
    form.set('userNickname', '小橡豆主人');
    form.set('personaId', 'persona_enfp');
    form.set('accessoryIds', JSON.stringify(['kit_capped_acorn', 'kit_cloud_cotton']));
    const created = await json(await fetch(base + '/api/cards', {
      method: 'POST',
      headers: { 'X-Visitor-Key': visitor, 'Idempotency-Key': idemKey },
      body: form,
    }), 202);
    for (let attempt = 0; attempt < 100; attempt++) {
      const version = await json(await fetch(base + '/api/card-versions/' + created.versionId, {
        headers: { 'X-Visitor-Key': visitor },
      }));
      if (!['queued', 'running'].includes(version.status)) {
        assert.equal(version.status, 'succeeded', version.errorMessage);
        return created;
      }
      await delay(50);
    }
    throw new Error('生成任务超时');
  };

  const card1 = await createCard('nfc-bind-card-1');
  const bind1 = await json(await fetch(base + '/api/cards/' + card1.cardId + '/bind', {
    method: 'POST',
    headers: {
      'X-Visitor-Key': visitor,
      'Content-Type': 'application/json',
      'Idempotency-Key': 'nfc-bind-req-1',
    },
    body: JSON.stringify({
      versionId: card1.versionId,
      dollName: '小橡豆',
      nfcAlias: 'Card-001',
    }),
  }), 201);
  assert.equal(bind1.nfcAlias, 'card-001');
  assert.match(bind1.nfcUrl, /\/nfc\/card-001$/);

  const detail1 = await json(await fetch(base + '/api/cards/' + card1.cardId, {
    headers: { 'X-Visitor-Key': visitor },
  }));
  assert.equal(detail1.boundDoll.nfcAlias, 'card-001');

  const secondTap = await fetch(base + '/nfc/Card-001', { redirect: 'manual' });
  assert.equal(secondTap.status, 302);
  assert.equal(
    secondTap.headers.get('location'),
    `/d/${encodeURIComponent(bind1.dollId)}/chat?entry=nfc&alias=card-001`,
  );

  const card2 = await createCard('nfc-bind-card-2');
  const conflict = await fetch(base + '/api/cards/' + card2.cardId + '/bind', {
    method: 'POST',
    headers: {
      'X-Visitor-Key': visitor,
      'Content-Type': 'application/json',
      'Idempotency-Key': 'nfc-bind-req-2',
    },
    body: JSON.stringify({
      versionId: card2.versionId,
      dollName: '抢卡娃娃',
      nfcAlias: 'card-001',
    }),
  });
  assert.equal(conflict.status, 409);
  assert.equal((await conflict.json()).error.code, 'NFC_ALIAS_ALREADY_BOUND');
});
