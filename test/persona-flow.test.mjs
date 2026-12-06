import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { readMaterialArtwork } from '../server/utils/assetFiles.ts';
import { SCENARIO_QUESTIONS, FOLLOW_UP_QUESTIONS } from '../server/data/mbtiQuestions.ts';
import { runMbtiGuideTurn } from '../server/providers/mbtiGuideEngine.ts';
import { PERSONA_SEEDS } from '../server/data/seed.ts';
import { buildSystemPrompt } from '../server/providers/chatProvider.ts';
import { buildDollImagePrompt } from '../server/providers/imageProvider.ts';
import { MATERIAL_CATALOG_CATEGORIES, MATERIAL_CATALOG_ITEMS } from '../src/data/materialCatalog.ts';
import { MATERIAL_PACK, materialConstructionHint } from '../server/data/materialPack.ts';
import { composePhotoMaterials, isDollBodyMaterial, PRIMARY_BODY_SHELL_IDS, recommendedMaterialIds, resolvePhotoMotifMaterials, ROBOTIC_ARM_BODY_SHELL_IDS } from '../src/lib/materialCategories.ts';
import { getPersonaHairColor, PERSONA_HAIR_COLORS } from '../src/lib/personaHairColors.ts';
import { getMaterialAmounts } from '../server/data/materialAmounts.ts';
import { measureFacePixels, portraitPoseHint } from '../src/lib/portraitQuality.ts';

function answersFor(mbti) {
  return SCENARIO_QUESTIONS.map(({ id, axis, aDirection }) => ({
    questionId: id, choice: (mbti.includes(axis[0]) ? 1 : -1) === aDirection ? 'a' : 'b',
  }));
}

test('16 个角色在重放、返回改答和重复提交后按同一套固定规则计分', () => {
  for (const role of PERSONA_SEEDS) {
    const answers = answersFor(role.mbti);
    const result = runMbtiGuideTurn(answers, MATERIAL_PACK);
    assert.equal(result.status, 'completed');
    assert.equal(result.report.primaryPersonaId, role.id);
    assert.deepEqual(result.report.candidates[0].suggestedMaterialIds, role.recommendedMaterials);
    assert.equal(result.answered, 12);
    assert.equal(result.total, 12);
    assert.deepEqual(runMbtiGuideTurn([...answers, answers[0]], MATERIAL_PACK), result);
    assert.deepEqual(runMbtiGuideTurn([...answers].reverse(), MATERIAL_PACK), result);
    assert.ok(role.recommendedMaterials.every(id => MATERIAL_PACK.some(item => item.id === id && item.referenceImageUrl)));
    assert.equal(role.recommendedMaterials.length, 5);
    assert.ok(role.recommendedMaterials.every(id => getMaterialAmounts(id).every(amount => amount.size || amount.unit === '克')));
    const beforeLast = runMbtiGuideTurn(answers.slice(0, -1), MATERIAL_PACK);
    assert.equal(beforeLast.nextQuestion.id, answers.at(-1).questionId);
    assert.throws(() => runMbtiGuideTurn([...answers, { ...answers[0], choice: 'both' }], MATERIAL_PACK), { status: 400 });
  }
});

test('只有倾向接近的维度会补问，中性答案不强行归型', () => {
  const answers = answersFor('ISFP').map((item, i) => SCENARIO_QUESTIONS[i].axis === 'EI' ? { ...item, choice: 'both' } : item);
  const pending = runMbtiGuideTurn(answers, MATERIAL_PACK);
  assert.equal(pending.total, 13);
  assert.equal(pending.nextQuestion.id, FOLLOW_UP_QUESTIONS.find(q => q.axis === 'EI').id);
  const result = runMbtiGuideTurn([...answers, { questionId: pending.nextQuestion.id, choice: 'both' }], MATERIAL_PACK);
  assert.equal(result.report.primaryPersonaId, undefined);
  assert.deepEqual(result.report.candidates.map(item => item.mbti).sort(), ['ESFP', 'ISFP']);
  const neutral = [...SCENARIO_QUESTIONS, ...FOLLOW_UP_QUESTIONS].map(({ id }) => ({ questionId: id, choice: 'both' }));
  assert.deepEqual(runMbtiGuideTurn(neutral, MATERIAL_PACK).report.candidates, []);
  assert.throws(() => runMbtiGuideTurn([neutral.at(-1)], MATERIAL_PACK), { status: 400 });
  assert.throws(() => runMbtiGuideTurn([{ questionId: 'invalid', choice: 'a' }], MATERIAL_PACK), { status: 400 });
  assert.equal(runMbtiGuideTurn([], MATERIAL_PACK).status, 'questioning');
});

test('照片配色和选定角色使用同一份在库材料与部件表', () => {
  const role = PERSONA_SEEDS.find(item => item.mbti === 'ISTJ');
  const plan = composePhotoMaterials(role.recommendedMaterials, 'kit_green_gauze', MATERIAL_PACK, '浅苔绿');
  assert.match(plan.dollDesign, /绿色古风纱布选浅苔绿/);
  assert.match(materialConstructionHint('kit_fabric_pieces', '论斤大布头选酒红色。'), /纯色酒红色/);
  assert.match(materialConstructionHint('kit_hemp_twine'), /两段独立麻绳/);
  assert.deepEqual(plan.suggestedMaterialIds, ['kit_plant_bowl', 'kit_green_gauze', 'kit_teddy_wool', 'kit_check_bows', 'kit_toy_eyes_nose']);
  assert.deepEqual(plan.materialPlan.map(item => item.id), plan.suggestedMaterialIds);
  for (const material of plan.materialPlan) assert.ok(plan.dollDesign.includes(material.label));
  const limited = MATERIAL_PACK.filter(item => !['kit_plant_bowl', 'kit_check_bows', 'kit_fabric_pieces'].includes(item.id));
  assert.deepEqual(recommendedMaterialIds(role.recommendedMaterials, limited),
    ['kit_half_bowl', 'kit_cloud_cotton', 'kit_teddy_wool', 'kit_hemp_twine', 'kit_toy_eyes_nose']);

  // 16 人格各自拥有不重样的招牌饰件
  assert.equal(new Set(PERSONA_SEEDS.map(p => p.recommendedMaterials[3])).size, 16);

  // 照片视觉元素动态映射不重样、且防双蝴蝶结冲突
  const witchMotifs = resolvePhotoMotifMaterials(['pumpkin', 'hat', 'bow'], 'playful', 'dark', MATERIAL_PACK);
  assert.deepEqual(witchMotifs.accentIds, ['kit_mini_pumpkin', 'kit_matte_bows']);
  const witchPlan = composePhotoMaterials(role.recommendedMaterials, 'kit_fabric_pieces', MATERIAL_PACK, '深灰色', witchMotifs.accentIds, witchMotifs.faceId);
  assert.ok(witchPlan.suggestedMaterialIds.includes('kit_mini_pumpkin'));
  assert.ok(witchPlan.suggestedMaterialIds.includes('kit_matte_bows'));
  assert.ok(!witchPlan.suggestedMaterialIds.includes('kit_check_bows'));

  const geekMotifs = resolvePhotoMotifMaterials(['glasses', 'botanical', 'googly'], 'soft', 'green', MATERIAL_PACK);
  assert.deepEqual(geekMotifs, { accentIds: ['kit_resin_glasses', 'kit_leaf_vine'], faceId: 'kit_resin_eyes' });
  const geekPlan = composePhotoMaterials(role.recommendedMaterials, 'kit_green_gauze', MATERIAL_PACK, '浅苔绿', geekMotifs.accentIds, geekMotifs.faceId);
  assert.ok(geekPlan.suggestedMaterialIds.includes('kit_resin_glasses'));
  assert.ok(geekPlan.suggestedMaterialIds.includes('kit_leaf_vine'));
  assert.ok(geekPlan.suggestedMaterialIds.includes('kit_resin_eyes'));
});

test('抓拍质检分别识别曝光、虚焦、侧脸、倾斜、闭眼和多人', () => {
  const pixels = luminance => {
    const bytes = new Uint8ClampedArray(96 * 96 * 4);
    for (let i = 0; i < 96 * 96; i++) bytes.fill(luminance(i), i * 4, i * 4 + 3);
    return bytes;
  };
  assert.match(measureFacePixels(pixels(() => 25), 96).hint, /暗/);
  assert.match(measureFacePixels(pixels(() => 250), 96).hint, /强/);
  assert.match(measureFacePixels(pixels(() => 120), 96).hint, /模糊/);
  assert.equal(measureFacePixels(pixels(i => i % 2 ? 115 : 140), 96).hint, '');
  const pose = (eyeY, noseX, faces = 1, closed = false) => {
    const points = [];
    points[33] = { x: 0.4, y: 0.4 };
    points[263] = { x: 0.6, y: eyeY };
    points[1] = { x: noseX, y: 0.55 };
    const categories = ['eyeBlinkLeft', 'eyeBlinkRight'].map(categoryName => ({ categoryName, score: closed ? 0.9 : 0.04 }));
    return portraitPoseHint({ faceLandmarks: Array(faces).fill(points), faceBlendshapes: [{ categories }] }, 500, 500);
  };
  assert.equal(pose(0.4, 0.5), '');
  assert.match(pose(0.52, 0.5), /摆正/);
  assert.match(pose(0.4, 0.59), /正前方/);
  assert.match(pose(0.4, 0.5, 2), /一位/);
  assert.match(pose(0.4, 0.5, 1, true), /睁开/);
});

test('指定色样时发送材料包里的那一块布，保留原版多色图册供自由选材', async () => {
  const file = fileURLToPath(new URL('../public/assets/materials/fabric_pieces.webp', import.meta.url));
  const full = await readMaterialArtwork('kit_fabric_pieces', file);
  assert.equal((await sharp(full).metadata()).width, 480);
  for (const color of ['酒红色', '深灰色', '藏蓝色', '米白色', '蓝黄印花']) {
    const crop = await readMaterialArtwork('kit_fabric_pieces', file, '论斤大布头选' + color + '。');
    const info = await sharp(crop).metadata();
    assert.ok(info.width < 240 && info.height < 150);
    assert.equal(info.format, 'webp');
    const pixels = await sharp(crop).removeAlpha().raw().toBuffer();
    for (let y = 0; y < info.height; y++) {
      for (let x = 0; x < info.width; x++) {
        if (x !== 0 && x !== info.width - 1 && y !== 0 && y !== info.height - 1) continue;
        const offset = (y * info.width + x) * 3;
        assert.ok(Math.min(...pixels.subarray(offset, offset + 3)) > 205, color + '裁边应完整且不混入相邻布样');
      }
    }
  }
});

test('16 型人格均使用飞书 v5.0 完整 Prompt 且公开风格字段不泄露内部提示词', () => {
  assert.equal(PERSONA_SEEDS.length, 16);
  for (const p of PERSONA_SEEDS) {
    assert.match(p.prompt, new RegExp(`你的性格是 ${p.mbti}。`));
    assert.ok(p.prompt.includes('【你是谁】'), p.mbti + ' 缺少【你是谁】');
    assert.ok(p.prompt.includes('【怎么说话】'), p.mbti + ' 缺少【怎么说话】');
    assert.ok(p.prompt.includes('【口癖与禁用词】'), p.mbti + ' 缺少【口癖与禁用词】');
    assert.ok(p.prompt.includes('【标志性动作】'), p.mbti + ' 缺少【标志性动作】');
    assert.ok(p.prompt.includes('【OOC 防线】'), p.mbti + ' 缺少【OOC 防线】');
    assert.ok(p.speechStyle.length > 5 && p.speechStyle.length < 120, p.mbti + ' speechStyle 应精简');
    assert.ok(!p.speechStyle.includes('【OOC 防线】'), p.mbti + ' speechStyle 不得泄露完整 Prompt');
    assert.ok(p.openingLine.length > 5, p.mbti + ' openingLine 不能为空');

    for (const dollKind of ['personal', 'trial', 'draft']) {
      const sys = buildSystemPrompt({
        dollName: '测试娃娃',
        dollKind,
        persona: p,
        memories: [{ type: 'user_nickname', value: '小林', source: 'explicit' }],
        history: [],
        userText: '你好',
        requestId: 'req_test',
      });
      assert.ok(sys.includes('【标志性动作】'), `${p.mbti}/${dollKind} 应包含【标志性动作】`);
      assert.ok(sys.includes('【OOC 防线】'), `${p.mbti}/${dollKind} 应包含【OOC 防线】`);
      assert.ok(sys.includes('先正面、自然接住对方刚说的话'), `${p.mbti}/${dollKind} 应优先正面回应`);
      if (dollKind === 'personal' || dollKind === 'trial') {
        assert.ok(sys.includes(p.openingLine), `${p.mbti}/${dollKind} 首轮应附带开场白参考`);
        const followUp = buildSystemPrompt({
          dollName: '测试娃娃',
          dollKind,
          persona: p,
          memories: [{ type: 'user_nickname', value: '小林', source: 'explicit' }],
          history: [
            { role: 'user', content: '你好' },
            { role: 'assistant', content: '你好呀！' },
          ],
          userText: '今天吃什么？',
          requestId: 'req_test_followup',
        });
        assert.ok(!followUp.includes(p.openingLine), `${p.mbti}/${dollKind} 续聊应移除开场白参考避免重复套用`);
      }
    }
  }
});

test('生图提示词对齐 16 型 Zakka 水彩彩铅风格且图鉴包含完整 57 款彩图与线稿', () => {
  assert.equal(MATERIAL_CATALOG_CATEGORIES.length, 6);
  assert.equal(MATERIAL_CATALOG_ITEMS.length, 57);
  for (const item of MATERIAL_CATALOG_ITEMS) {
    assert.ok(item.imageUrl.startsWith('/assets/materials/') && item.imageUrl.endsWith('.webp'));
    assert.ok(item.lineartUrl.startsWith('/assets/materials/lineart/') && item.lineartUrl.endsWith('.webp'));
    assert.ok(item.partUsage.length > 0 && item.storageSlot.length > 0);
  }
  const selectedMaterials = MATERIAL_PACK.filter(item => ['kit_half_bowl', 'kit_pear_shell', 'kit_cloud_cotton'].includes(item.id));
  const prompt = buildDollImagePrompt({
    cardId: 'card_1',
    versionId: 'ver_1',
    versionNumber: 1,
    photoBuffer: Buffer.alloc(0),
    photoMime: 'image/jpeg',
    userNickname: '小林',
    personaId: 'persona_infp',
    personaName: '梦想家',
    personaMbti: 'INFP',
    personaMaterialHint: '半碗木橘壳（进口）、云朵棉面料',
    accessoryIds: selectedMaterials.map(m => m.id),
    selectedMaterials,
    useExactMaterialReferences: true,
    strictMaterialConstraint: true,
    imageModelTier: 'fast',
    imageModel: 'gpt-image-2.6-flare',
  }, selectedMaterials.map(m => m.label), true);
  assert.match(prompt, /Input image 1 is the workshop's 16-MBTI Zakka Doll Codex style/);
  assert.match(prompt, /Input image 2:/);
  assert.match(prompt, /Japanese zakka storybook watercolor and colored-pencil/);
  assert.match(prompt, /NEVER copy thick black cartoon outlines/);
  assert.match(prompt, /LARGE HALF-BOWL SHELL ZAKKA CODEX SILHOUETTE/);
  assert.match(prompt, /LOCKED HAIR YARN COLOR \(INFP · 丁香紫\)/);
  assert.match(prompt, /lilac-lavender curly yarn hair/);
  assert.match(prompt, /半碗木橘壳（进口）/);
});

test('16 型人格一比一绑定线材发色卡且本地毛线实拍切图齐全', () => {
  assert.equal(PERSONA_HAIR_COLORS.length, 16);
  const colorNames = new Set();
  for (const role of PERSONA_SEEDS) {
    const hair = getPersonaHairColor(role.mbti);
    assert.equal(hair.mbti, role.mbti);
    colorNames.add(hair.colorName);
    const assetPath = fileURLToPath(new URL('../public' + hair.swatchImageUrl, import.meta.url));
    assert.ok(existsSync(assetPath), `缺少发色切图 ${assetPath}`);
  }
  assert.equal(colorNames.size, 16);
});

test('身体主体仅包含机械臂大壳与合法果壳主体，16 型默认方案均有果壳身体', () => {
  assert.equal(ROBOTIC_ARM_BODY_SHELL_IDS.length, 9);
  for (const id of ROBOTIC_ARM_BODY_SHELL_IDS) {
    const mat = MATERIAL_PACK.find(item => item.id === id);
    assert.ok(mat, `缺少机械臂身体果壳 ${id}`);
    assert.equal(isDollBodyMaterial(mat), true, `${id} 应判定为身体主体`);
  }
  for (const nonBodyId of ['kit_five_eye_fruit', 'kit_mini_pumpkin', 'kit_citrus', 'kit_camphor_slice', 'kit_wood_vine_slice']) {
    const mat = MATERIAL_PACK.find(item => item.id === nonBodyId);
    assert.ok(mat, `缺少非身体材料 ${nonBodyId}`);
    assert.equal(isDollBodyMaterial(mat), false, `${nonBodyId} 不应作为身体主体`);
  }
  const primarySet = new Set(PRIMARY_BODY_SHELL_IDS);
  assert.equal(primarySet.size, 2);
  for (const role of PERSONA_SEEDS) {
    const first = MATERIAL_PACK.find(item => item.id === role.recommendedMaterials[0]);
    assert.ok(first && isDollBodyMaterial(first), `${role.mbti} 默认首项应为果壳身体主体`);
    assert.ok(primarySet.has(role.recommendedMaterials[0]), `${role.mbti} 默认首项应为半碗木橘大壳`);
  }
});
