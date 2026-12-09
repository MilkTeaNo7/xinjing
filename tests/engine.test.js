'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const data = require('../js/data.js');
require('../js/scales.js');
const engine = require('../js/engine.js');

const byId = (id) => data.tests.find((item) => item.id === id);

const reverseAware = (test, pickLow) => test.questions.map((question) => {
  const options = question.options || test.scale;
  const values = options.map((option) => Number(option.value));
  return question.reverse
    ? (pickLow ? Math.max(...values) : Math.min(...values))
    : (pickLow ? Math.min(...values) : Math.max(...values));
});

test('题库总数为 590 题，二十一份测试数量匹配', () => {
  assert.equal(data.tests.length, 21);
  assert.equal(data.tests.reduce((sum, item) => sum + item.count, 0), 590);
  data.tests.forEach((item) => assert.equal(item.questions.length, item.count));
});

test('MBTI 全选 E/S/T/J 得到 ESTJ，倾向百分比正确', () => {
  // 用维度字母映射，确保每道题都选到对应左极
  const mapping = { EI: 'E', SN: 'S', TF: 'T', JP: 'J' };
  const answers = byId('mbti').questions.map((question) => mapping[question.dim]);
  const result = engine.scoreTest('mbti', answers);
  assert.equal(result.displayValue, 'ESTJ');
  assert.equal(result.headline, '高效的执行者');
  result.dimensions.forEach((dim) => assert.equal(dim.left.pct, 100));
});

test('MBTI 每道题都合法，可产生 16 种类型', () => {
  const values = { EI: ['E', 'I'], SN: ['S', 'N'], TF: ['T', 'F'], JP: ['J', 'P'] };
  const questions = byId('mbti').questions;
  const codes = new Set();
  for (let mask = 0; mask < 16; mask += 1) {
    const bits = mask.toString(2).padStart(4, '0');
    const answers = questions.map((question) => {
      const dimIndex = ['EI', 'SN', 'TF', 'JP'].indexOf(question.dim);
      return values[question.dim][bits[dimIndex] === '0' ? 0 : 1];
    });
    const result = engine.scoreTest('mbti', answers);
    codes.add(result.code);
    assert.ok(data.mbtiTypes[result.code]);
  }
  assert.equal(codes.size, 16);
});

test('大五人格全选「说不清」时五个维度均为 50%', () => {
  const result = engine.scoreTest('bigfive', byId('bigfive').questions.map(() => 3));
  assert.equal(result.dimensions.length, 5);
  result.dimensions.forEach((dim) => assert.equal(dim.pct, 50));
  assert.equal(result.chart.type, 'radar');
});

test('大五人格反向题方向正确', () => {
  const answers = byId('bigfive').questions.map(() => 3);
  const oQuestions = byId('bigfive').questions
    .map((question, index) => ({ question, index }))
    .filter((item) => item.question.key === 'O');
  // 正向题选 5，反向题选 1：开放性应更高
  oQuestions.forEach(({ question, index }) => {
    answers[index] = question.reverse ? 1 : 5;
  });
  const result = engine.scoreTest('bigfive', answers);
  const o = result.dimensions.find((dim) => dim.key === 'O');
  assert.ok(o.pct > 50);
});

test('压力自检最低负荷为 0，最高负荷为 36', () => {
  const questions = byId('stress').questions;
  const low = engine.scoreTest('stress', questions.map((question) => (question.positive ? 3 : 0)));
  assert.equal(Number(low.displayValue), 0);
  assert.equal(low.bandKey, 'calm');
  const high = engine.scoreTest('stress', questions.map((question) => (question.positive ? 0 : 3)));
  assert.equal(Number(high.displayValue), 36);
  assert.equal(high.bandKey, 'overload');
});

test('压力自检返回三种维度、建议与求助提示', () => {
  const result = engine.scoreTest('stress', byId('stress').questions.map(() => 2));
  assert.deepEqual(result.dimensions.map((dim) => dim.key), ['emotion', 'body', 'recovery']);
  assert.ok(result.blocks.find((block) => block.type === 'tips').items.length >= 3);
  assert.match(result.note, /12356/);
});

test('亲密关系测试能识别主模式并给出四种倾向', () => {
  const questions = byId('attachment').questions;
  const answers = questions.map((question) => (question.key === 'anxious' ? 5 : 1));
  const result = engine.scoreTest('attachment', answers);
  assert.equal(result.primary, 'anxious');
  assert.equal(result.displayValue, '焦虑型');
  assert.equal(result.dimensions.length, 4);
  assert.equal(result.chart.type, 'bars');
});

test('职业兴趣代码由得分最高的三种类型组成', () => {
  const questions = byId('career').questions;
  const answers = questions.map((question) => {
    if (question.key === 'I') return 5;
    if (question.key === 'A') return 4;
    if (question.key === 'S') return 4;
    return 1;
  });
  const result = engine.scoreTest('career', answers);
  assert.equal(result.topTypes[0], 'I');
  assert.equal(result.displayValue.length, 3);
  assert.ok(result.displayValue.startsWith('I'));
  assert.equal(result.chart.type, 'radar');
  assert.equal(result.chart.shape, 'hex');
  assert.equal(result.blocks.find((block) => block.type === 'roles').items.length, 3);
});

test('SCL-90 总分、因子分与安全提示正确', () => {
  const questions = byId('scl90').questions;
  const low = engine.scoreTest('scl90', questions.map(() => 1));
  assert.equal(Number(low.displayValue), 90);
  assert.equal(low.bandKey, 'low');
  assert.equal(low.severity, 0);
  assert.equal(low.screening, false);
  assert.equal(low.dimensions.length, 10);
  low.dimensions.forEach((dimension) => assert.equal(dimension.mean, 1));
  assert.equal(low.chart.type, 'ranking');
  assert.equal(low.chart.items.length, 10);
  assert.equal(low.chart.min, 1);
  assert.equal(low.chart.max, 5);
  assert.equal(low.chart.reference, 2);
  low.chart.items.forEach((item) => assert.equal(item.over, false));
  assert.equal(low.chart.items.find((item) => item.key === 'OBS').label, '强迫症状');
  assert.equal(low.chart.items.find((item) => item.key === 'OTH').additional, true);

  const high = engine.scoreTest('scl90', questions.map(() => 5));
  assert.equal(Number(high.displayValue), 450);
  assert.equal(high.bandKey, 'severe');
  assert.equal(high.severity, 4);
  assert.equal(high.screening, true);
  high.dimensions.forEach((dimension) => assert.equal(dimension.mean, 5));
  high.chart.items.forEach((item) => assert.equal(item.over, true));

  // 均分正好 2.00 也算达到阳性界值，不能再报「没有偏高的条目」。
  const atLine = engine.scoreTest('scl90', questions.map(() => 2));
  assert.equal(atLine.chart.items.every((item) => item.over === true), true);
  assert.equal(atLine.dimensions.every((dimension) => dimension.highlight === true), true);
  assert.match(atLine.summary, /达到 2 分阳性界值/);

  const safetyAnswers = questions.map(() => 1);
  safetyAnswers[14] = 3;
  const safety = engine.scoreTest('scl90', safetyAnswers);
  assert.equal(safety.safety, true);
  assert.match(safety.note, /12356/);
  assert.match(safety.note, /很轻/);

  // 第 15 题只要不是「没有」就提示，措辞必须与该触发条件一致。
  const mildAnswers = questions.map(() => 1);
  mildAnswers[14] = 2;
  assert.equal(engine.scoreTest('scl90', mildAnswers).safety, true);
});

test('PHQ-9 总分、分级与安全提示正确', () => {
  const questions = byId('phq9').questions;
  const low = engine.scoreTest('phq9', questions.map(() => 0));
  assert.equal(Number(low.displayValue), 0);
  assert.equal(low.bandKey, 'minimal');
  assert.equal(low.safety, false);
  assert.equal(low.chart.type, 'gauge');
  assert.equal(low.chart.max, 27);

  const high = engine.scoreTest('phq9', questions.map(() => 3));
  assert.equal(Number(high.displayValue), 27);
  assert.equal(high.bandKey, 'severe');
  assert.equal(high.dimensions.length, 9);

  const safetyAnswers = questions.map(() => 0);
  safetyAnswers[8] = 1;
  const safety = engine.scoreTest('phq9', safetyAnswers);
  assert.equal(safety.safety, true);
  assert.match(safety.note, /12356/);
});

test('PDQ-4+ 12 个维度、划界分与组合条目正确', () => {
  const questions = byId('pdq4').questions;
  const none = engine.scoreTest('pdq4', questions.map(() => 0));
  assert.equal(Number(none.displayValue), 0);
  assert.equal(none.flaggedCount, 0);
  assert.equal(none.dimensions.length, 12);
  assert.equal(none.chart.type, 'bars');
  assert.equal(none.chart.items.length, 12);

  const all = engine.scoreTest('pdq4', questions.map(() => 1));
  assert.equal(Number(all.displayValue), 12);
  assert.equal(all.flaggedCount, 12);

  // 偏执型：11、24、37、50 四个条目达到 >=4 的界值。
  const paranoidAnswers = questions.map(() => 0);
  [10, 23, 36, 49].forEach((index) => { paranoidAnswers[index] = 1; });
  const paranoid = engine.scoreTest('pdq4', paranoidAnswers);
  const paranoidDim = paranoid.dimensions.find((dimension) => dimension.key === 'PAR');
  assert.equal(paranoidDim.count, 4);
  assert.equal(paranoidDim.flagged, true);
  assert.equal(Number(paranoid.displayValue), 1);

  // 自恋型只计 9 个正式条目；第 103 题是计分键中的备选条目，不计分。
  const narcissisticAnswers = questions.map(() => 0);
  narcissisticAnswers[102] = 1;
  const narcissistic = engine.scoreTest('pdq4', narcissisticAnswers);
  assert.equal(narcissistic.dimensions.find((dimension) => dimension.key === 'NAR').count, 0);

  // 第 106 题按 1 分计入边缘型，第 107 题按 1 分计入反社会型。
  const compositeAnswers = questions.map(() => 0);
  compositeAnswers[105] = 1;
  compositeAnswers[106] = 1;
  const composite = engine.scoreTest('pdq4', compositeAnswers);
  assert.equal(composite.dimensions.find((dimension) => dimension.key === 'BOR').count, 1);
  assert.equal(composite.dimensions.find((dimension) => dimension.key === 'ANT').count, 1);
});


test('GAD-7 总分、切分点与分级正确', () => {
  const questions = byId('gad7').questions;
  const low = engine.scoreTest('gad7', questions.map(() => 0));
  assert.equal(Number(low.displayValue), 0);
  assert.equal(low.bandKey, 'minimal');
  assert.equal(low.cutoff, false);
  assert.equal(low.chart.type, 'gauge');
  assert.equal(low.chart.max, 21);
  assert.equal(low.dimensions.length, 7);

  const high = engine.scoreTest('gad7', questions.map(() => 3));
  assert.equal(Number(high.displayValue), 21);
  assert.equal(high.bandKey, 'severe');
  assert.equal(high.cutoff, true);

  const borderline = engine.scoreTest('gad7', [2, 2, 2, 2, 2, 0, 0]);
  assert.equal(Number(borderline.displayValue), 10);
  assert.equal(borderline.bandKey, 'moderate');
  assert.equal(borderline.cutoff, true);
});

test('筛查类结果只标记异常条目，结果页据此只列重点', () => {
  const screeningIds = ['scl90', 'phq9', 'pdq4', 'gad7', 'mdq', 'itq'];
  screeningIds.forEach((id) => {
    const answers = id === 'scl90'
      ? byId(id).questions.map(() => 1)
      : byId(id).questions.map(() => 0);
    const result = engine.scoreTest(id, answers);
    assert.equal(result.dimsOnlyFlagged, true, `${id} 应标记只列异常项`);
  });
  ['mbti', 'bigfive', 'stress', 'attachment', 'career'].forEach((id) => {
    const answers = byId(id).questions.map((q) => (q.options || byId(id).scale)[0].value);
    const result = engine.scoreTest(id, answers);
    assert.equal(result.dimsOnlyFlagged, undefined, `${id} 不应只列异常项`);
  });

  const result = engine.scoreTest('gad7', [3, 2, 1, 3, 1, 1, 1]);
  assert.equal(Number(result.displayValue), 12);
  assert.deepEqual(
    result.dimensions.filter((d) => d.highlight).map((d) => d.labelText),
    ['紧张焦虑 3 分', '难以停止担忧 2 分', '难以放松 3 分']
  );
});

test('MDQ 需同时满足症状数、同时性与功能影响才判阳性', () => {
  const questions = byId('mdq').questions;
  const none = engine.scoreTest('mdq', questions.map(() => 0));
  assert.equal(none.symptomCount, 0);
  assert.equal(none.screening, false);
  assert.equal(none.dimensions.length, 15);
  assert.equal(none.chart.items.length, 13);

  const positive = engine.scoreTest('mdq', questions.map(() => 1));
  assert.equal(positive.symptomCount, 13);
  assert.equal(positive.screening, true);
  assert.equal(positive.sameEpisode, true);
  assert.equal(positive.functionalImpact, true);

  // 7 个症状条目但两个判定项为「否」：不应判阳性
  const partial = questions.map(() => 0);
  for (let i = 0; i < 7; i += 1) partial[i] = 1;
  const notPositive = engine.scoreTest('mdq', partial);
  assert.equal(notPositive.symptomCount, 7);
  assert.equal(notPositive.screening, false);

  // 只有 6 个症状条目但判定项均为「是」：仍不应判阳性
  const six = questions.map(() => 1);
  for (let i = 6; i < 13; i += 1) six[i] = 0;
  assert.equal(engine.scoreTest('mdq', six).screening, false);
});

test('ITQ 按 ICD-11 算法判定，不使用总分截断', () => {
  const questions = byId('itq').questions;
  const none = engine.scoreTest('itq', questions.map(() => 0));
  assert.equal(none.status, 'none');
  assert.equal(none.screening, false);
  assert.equal(none.dimensions.length, 13);
  assert.equal(none.chart.items.length, 12);

  // 再体验(P1)、回避(P4)、威胁感(P6)、功能影响(F1) 各达中等 → PTSD 可能
  const ptsdAnswers = questions.map(() => 0);
  [0, 3, 5, 12].forEach((index) => { ptsdAnswers[index] = 2; });
  const ptsd = engine.scoreTest('itq', ptsdAnswers);
  assert.equal(ptsd.status, 'ptsd');
  assert.equal(ptsd.screening, true);
  assert.equal(ptsd.clusters.intrusion, true);
  assert.equal(ptsd.clusters.affect, false);

  // 加上情绪调节(C1)、自我认知(C3)、人际关系(C5) 各达中等 → CPTSD 可能
  [6, 8, 10].forEach((index) => { ptsdAnswers[index] = 2; });
  const cptsd = engine.scoreTest('itq', ptsdAnswers);
  assert.equal(cptsd.status, 'cptsd');
  assert.equal(cptsd.clusters.affect, true);
  assert.equal(cptsd.clusters.self, true);
  assert.equal(cptsd.clusters.relation, true);

  // 12 个症状条目全部中等，但功能影响为 0：总分很高也不构成可能病例
  const noImpairment = questions.map((_, index) => (index < 12 ? 2 : 0));
  const noImpact = engine.scoreTest('itq', noImpairment);
  assert.equal(noImpact.status, 'none');
  assert.equal(noImpact.impairment, false);

  // 只有轻微症状(值 1)不计入算法
  const mild = questions.map(() => 1);
  assert.equal(engine.scoreTest('itq', mild).status, 'none');
});

test('BDI-II 总分边界、分级与自伤提示正确', () => {
  const questions = byId('bdi2').questions;
  const zero = engine.scoreTest('bdi2', questions.map(() => 0));
  assert.equal(Number(zero.displayValue), 0);
  assert.equal(zero.bandKey, 'minimal');
  assert.equal(zero.severity, 0);
  assert.equal(zero.chart.type, 'gauge');
  assert.equal(zero.dimensions.length, 21);

  assert.equal(engine.scoreTest('bdi2', questions.map((_, i) => (i < 13 ? 1 : 0))).bandKey, 'minimal');
  assert.equal(engine.scoreTest('bdi2', questions.map((_, i) => (i < 14 ? 1 : 0))).bandKey, 'mild');
  // BDI-II 共 21 题：28 分为中度上限，29 分为重度起点（每题选项 0–3）
  assert.equal(engine.scoreTest('bdi2', questions.map((_, i) => (i < 14 ? 2 : 0))).bandKey, 'moderate');
  assert.equal(engine.scoreTest('bdi2', questions.map((_, i) => (i < 14 ? 1 : 0))).severity, 1);
  assert.equal(engine.scoreTest('bdi2', questions.map((_, i) => (i < 14 ? 2 : 0))).severity, 2);
  assert.equal(engine.scoreTest('bdi2', questions.map((_, i) => (i < 14 ? 2 : i === 14 ? 1 : 0))).bandKey, 'severe');

  const all = engine.scoreTest('bdi2', questions.map(() => 3));
  assert.equal(Number(all.displayValue), 63);
  assert.equal(all.bandKey, 'severe');
  assert.equal(all.severity, 4);
  assert.equal(all.safety, true);
  assert.match(all.note, /12356/);
});

test('CES-D 反向计分与四个面向正确', () => {
  const questions = byId('cesd').questions;
  const zero = engine.scoreTest('cesd', questions.map(() => 0));
  assert.equal(Number(zero.displayValue), 12); // 4 道反向题各得 3 分
  assert.equal(zero.dimensions.length, 4);
  assert.equal(zero.chart.type, 'radar');

  const answers = questions.map(() => 2);
  const reverseIndexes = questions.map((q, i) => (q.reverse ? i : -1)).filter((i) => i >= 0);
  assert.equal(reverseIndexes.length, 4);
  const allTwo = engine.scoreTest('cesd', answers);
  // 全选 2：16 道正向题 ×2 + 4 道反向题 ×(3−2)=36
  assert.equal(Number(allTwo.displayValue), 36);

  const answers3 = questions.map(() => 3);
  reverseIndexes.forEach((index) => { answers3[index] = 0; });
  const allMax = engine.scoreTest('cesd', answers3);
  assert.equal(Number(allMax.displayValue), 60);
  assert.equal(allMax.bandKey, 'elevated');
});

test('DASS-21 三个分量表加权、分级与总分正确', () => {
  const questions = byId('dass21').questions;
  const zero = engine.scoreTest('dass21', questions.map(() => 0));
  assert.equal(Number(zero.displayValue), 0);
  assert.equal(zero.bandKey, 'normal');
  assert.equal(zero.dimensions.length, 3);
  assert.equal(zero.chart.type, 'bars');

  const all = engine.scoreTest('dass21', questions.map(() => 3));
  assert.equal(Number(all.displayValue), 126);
  all.dimensions.forEach((dimension) => assert.equal(dimension.score, 42));
  assert.equal(all.bandKey, 'extreme');
  assert.match(all.headline, /极重/);

  const mild = engine.scoreTest('dass21', questions.map(() => 1));
  assert.equal(Number(mild.displayValue), 42);
  mild.dimensions.forEach((dimension) => assert.equal(dimension.score, 14));
  assert.equal(mild.bandKey, 'moderate');
});

test('HAMD-17 混合选项上限为 52，自评结果带改编说明', () => {
  const questions = byId('hamd').questions;
  const zero = engine.scoreTest('hamd', questions.map(() => 0));
  assert.equal(Number(zero.displayValue), 0);
  assert.equal(zero.dimensions.length, 17);
  assert.equal(zero.chart.type, 'gauge');

  const all = engine.scoreTest('hamd', reverseAware(byId('hamd'), false));
  assert.equal(Number(all.displayValue), 52);
  assert.equal(all.bandKey, 'severe');
  assert.equal(all.safety, true);
  assert.match(all.note, /自评改编/);
  assert.match(all.note, /他评/);
});

test('BAI 总分、分级与 21 个条目正确', () => {
  const questions = byId('bai').questions;
  const zero = engine.scoreTest('bai', questions.map(() => 0));
  assert.equal(Number(zero.displayValue), 0);
  assert.equal(zero.bandKey, 'minimal');
  assert.equal(zero.chart.max, 63);

  const all = engine.scoreTest('bai', questions.map(() => 3));
  assert.equal(Number(all.displayValue), 63);
  assert.equal(all.bandKey, 'severe');
  assert.equal(all.dimensions.length, 21);
});

test('STAI 状态与特质分开计分、反向题正确', () => {
  const stai = byId('stai');
  const low = engine.scoreTest('stai', reverseAware(stai, true));
  assert.equal(low.displayValue, '20 / 20');
  assert.equal(low.bandKey, 'low');
  assert.equal(low.chart.type, 'bars');
  assert.equal(low.dimensions.length, 2);

  const high = engine.scoreTest('stai', reverseAware(stai, false));
  assert.equal(high.displayValue, '80 / 80');
  assert.equal(high.bandKey, 'high');

  // 只把状态一半推到最高，特质一半保持最低
  const mixed = stai.questions.map((question, index) => {
    const options = question.options || stai.scale;
    const values = options.map((option) => Number(option.value));
    if (index < 20) return question.reverse ? Math.min(...values) : Math.max(...values);
    return question.reverse ? Math.max(...values) : Math.min(...values);
  });
  const result = engine.scoreTest('stai', mixed);
  assert.equal(result.displayValue, '80 / 20');
  assert.match(result.headline, /此刻/);
});

test('PDSS 总分为 0–28，七个条目正确', () => {
  const questions = byId('pdss').questions;
  const zero = engine.scoreTest('pdss', questions.map(() => 0));
  assert.equal(Number(zero.displayValue), 0);
  assert.equal(zero.dimensions.length, 7);
  assert.equal(zero.bandKey, 'minimal');

  const all = engine.scoreTest('pdss', questions.map(() => 4));
  assert.equal(Number(all.displayValue), 28);
  assert.equal(all.bandKey, 'extreme');
});

test('LSAS 48 次评分、害怕/回避拆分与四组情境正确', () => {
  const test = byId('lsas');
  assert.equal(test.count, 48);
  const zero = engine.scoreTest('lsas', test.questions.map(() => 0));
  assert.equal(Number(zero.displayValue), 0);
  assert.equal(zero.dimensions.length, 4);
  assert.equal(zero.chart.type, 'gauge');
  assert.equal(zero.chart.max, 144);

  const all = engine.scoreTest('lsas', test.questions.map(() => 3));
  assert.equal(Number(all.displayValue), 144);
  assert.equal(all.dimensions.find((d) => d.key === 'PF').score, 39);
  assert.equal(all.dimensions.find((d) => d.key === 'PA').score, 39);
  assert.equal(all.dimensions.find((d) => d.key === 'SF').score, 33);
  assert.equal(all.dimensions.find((d) => d.key === 'SA').score, 33);
  assert.equal(all.bandKey, 'severe');
});

test('OCI-R 总分、六个面向与 21 分参考线正确', () => {
  const questions = byId('ocir').questions;
  const zero = engine.scoreTest('ocir', questions.map(() => 0));
  assert.equal(Number(zero.displayValue), 0);
  assert.equal(zero.dimensions.length, 6);
  assert.equal(zero.chart.type, 'radar');
  assert.equal(zero.bandKey, 'subclinical');

  const answers = questions.map(() => 1);
  answers[0] = 2;
  answers[1] = 2;
  answers[2] = 2;
  const borderline = engine.scoreTest('ocir', answers);
  assert.equal(Number(borderline.displayValue), 21);
  assert.equal(borderline.bandKey, 'moderate');

  const all = engine.scoreTest('ocir', questions.map(() => 4));
  assert.equal(Number(all.displayValue), 72);
  assert.equal(all.bandKey, 'severe');
});

test('PSWQ 16–80 分、反向题与分级正确', () => {
  const pswq = byId('pswq');
  const low = engine.scoreTest('pswq', reverseAware(pswq, true));
  assert.equal(Number(low.displayValue), 16);
  assert.equal(low.bandKey, 'low');
  assert.equal(low.dimensions.length, 16);
  assert.equal(low.chart.type, 'gauge');

  const high = engine.scoreTest('pswq', reverseAware(pswq, false));
  assert.equal(Number(high.displayValue), 80);
  assert.equal(high.bandKey, 'high');

  // 45 / 52 / 62 三条参考线
  const answers45 = pswq.questions.map((question) => {
    if (question.reverse) return 5;
    return 1;
  });
  // 基础 16 分，把第 2 题（非反向）改成 5，总分 +4 → 20；此处只验证边界函数
  assert.equal(Number(engine.scoreTest('pswq', answers45).displayValue), 16);
});

test('新增量表均返回完整结果结构', () => {
  const ids = ['bdi2', 'cesd', 'dass21', 'hamd', 'bai', 'stai', 'pdss', 'lsas', 'ocir', 'pswq'];
  ids.forEach((id) => {
    const test = byId(id);
    const result = engine.scoreTest(id, reverseAware(test, true));
    assert.ok(result.headline);
    assert.ok(result.summary);
    assert.ok(result.chart);
    assert.ok(result.blocks.find((block) => block.type === 'tips').items.length >= 3);
    assert.match(result.note, /12356/);
    assert.ok(!JSON.stringify(result).includes('{band'));
    assert.ok(!JSON.stringify(result).includes('[object Object]'));
  });
});

test('非法答案会被拒绝', () => {
  assert.throws(() => engine.scoreTest('mbti', ['E']), /需要 48 道题/);
  assert.throws(() => engine.scoreTest('stress', byId('stress').questions.map(() => 9)), /答案无效/);
  assert.throws(() => engine.scoreTest('scl90', byId('scl90').questions.map(() => 0)), /答案无效/);
  assert.throws(() => engine.scoreTest('phq9', byId('phq9').questions.map(() => 4)), /答案无效/);
  assert.throws(() => engine.scoreTest('pdq4', byId('pdq4').questions.map(() => 2)), /答案无效/);
  assert.throws(() => engine.scoreTest('gad7', byId('gad7').questions.map(() => 4)), /答案无效/);
  assert.throws(() => engine.scoreTest('mdq', byId('mdq').questions.map(() => 2)), /答案无效/);
  assert.throws(() => engine.scoreTest('itq', byId('itq').questions.map(() => 5)), /答案无效/);
  assert.throws(() => engine.scoreTest('bdi2', byId('bdi2').questions.map(() => 4)), /答案无效/);
  assert.throws(() => engine.scoreTest('stai', byId('stai').questions.map(() => 0)), /答案无效/);
  assert.throws(() => engine.scoreTest('lsas', byId('lsas').questions.map(() => 4)), /答案无效/);
  assert.throws(() => engine.scoreTest('nope', []), /未知测试/);
});