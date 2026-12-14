import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, validate } from '../src/lib/settings.js';

test('DEFAULTS', () => {
  assert.deepEqual(DEFAULTS, {
    enabled: true,
    feesThresholdSol: 1,
    descriptionThreshold: 0.6,
    ignoreCase: false,
    checkImage: true,
    sound: false,
    logOnPage: true,
    minOriginalAgeDays: 7,
    minAgeBondedDays: 14,
    minAgeNameDays: 30,
    logShowAll: false,
    buyAmountsSol: [0.01, 0.3, 0.5, 10],
    sellPercents: [25, 50, 100],
  });
});

test('defaults are valid', () => {
  assert.deepEqual(validate(DEFAULTS), { ok: true, errors: {} });
});

test('fees threshold must be > 0 and <= 10000', () => {
  assert.equal(validate({ feesThresholdSol: -5 }).ok, false);
  assert.ok(validate({ feesThresholdSol: -5 }).errors.feesThresholdSol);
  assert.equal(validate({ feesThresholdSol: 0 }).ok, false);
  assert.equal(validate({ feesThresholdSol: 10001 }).ok, false);
  assert.equal(validate({ feesThresholdSol: NaN }).ok, false);
  assert.equal(validate({ feesThresholdSol: '2' }).ok, false);
  assert.equal(validate({ feesThresholdSol: 2.5 }).ok, true);
  assert.equal(validate({ feesThresholdSol: 10000 }).ok, true);
  assert.equal(validate({ mcThresholdUsd: 5000 }).ok, false);
});

test('descriptionThreshold must be within 0.3..1.0', () => {
  assert.equal(validate({ descriptionThreshold: 0.29 }).ok, false);
  assert.equal(validate({ descriptionThreshold: 1.01 }).ok, false);
  assert.equal(validate({ descriptionThreshold: 0.3 }).ok, true);
  assert.equal(validate({ descriptionThreshold: 1 }).ok, true);
});

test('boolean fields must be boolean', () => {
  for (const key of ['enabled', 'ignoreCase', 'checkImage', 'sound']) {
    assert.equal(validate({ [key]: 'yes' }).ok, false);
    assert.equal(validate({ [key]: false }).ok, true);
  }
});

test('logOnPage defaults to true and must be boolean', () => {
  assert.equal(DEFAULTS.logOnPage, true);
  assert.equal(validate({ logOnPage: 'x' }).ok, false);
});

test('unknown keys are errors', () => {
  const r = validate({ foo: 1 });
  assert.equal(r.ok, false);
  assert.ok(r.errors.foo);
});

test('minOriginalAgeDays must be an integer within 0..365', () => {
  for (const v of [0, 7, 365]) assert.equal(validate({ minOriginalAgeDays: v }).ok, true);
  for (const v of [-1, 366, 1.5, '7']) {
    const r = validate({ minOriginalAgeDays: v });
    assert.equal(r.ok, false);
    assert.equal(r.errors.minOriginalAgeDays, 'Возраст оригинала — целое число дней от 0 до 365');
  }
});

test('minAgeBondedDays must be an integer within 0..365', () => {
  for (const v of [0, 14, 365]) assert.equal(validate({ minAgeBondedDays: v }).ok, true);
  for (const v of [-1, 366, 1.5, '14']) {
    const r = validate({ minAgeBondedDays: v });
    assert.equal(r.ok, false);
    assert.equal(r.errors.minAgeBondedDays, 'Возраст сбонженного без лора — целое число дней от 0 до 365');
  }
});

test('minAgeNameDays must be an integer within 0..365', () => {
  for (const v of [0, 30, 365]) assert.equal(validate({ minAgeNameDays: v }).ok, true);
  for (const v of [-1, 366, 1.5, '30']) {
    const r = validate({ minAgeNameDays: v });
    assert.equal(r.ok, false);
    assert.equal(r.errors.minAgeNameDays, 'Возраст при совпадении только имени — целое число дней от 0 до 365');
  }
});

test('logShowAll defaults to false and must be boolean', () => {
  assert.equal(DEFAULTS.logShowAll, false);
  assert.equal(validate({ logShowAll: 'x' }).ok, false);
});

test('buyAmountsSol: up to 5 numbers > 0 and <= 100', () => {
  assert.deepEqual(DEFAULTS.buyAmountsSol, [0.01, 0.3, 0.5, 10]);
  for (const v of [[], [0.1, 0.3]]) assert.equal(validate({ buyAmountsSol: v }).ok, true);
  for (const v of [[0], [101], ['0.3'], [1, 2, 3, 4, 5, 6], 0.3]) {
    const r = validate({ buyAmountsSol: v });
    assert.equal(r.ok, false);
    assert.equal(r.errors.buyAmountsSol, 'Суммы покупки — до 5 чисел больше 0 и не больше 100');
  }
});

test('sellPercents: 1..5 integers within 1..100', () => {
  assert.deepEqual(DEFAULTS.sellPercents, [25, 50, 100]);
  assert.equal(validate({ sellPercents: [25, 50, 100] }).ok, true);
  for (const v of [[], [0], [50.5], [101]]) {
    const r = validate({ sellPercents: v });
    assert.equal(r.ok, false);
    assert.equal(r.errors.sellPercents, 'Проценты продажи — от 1 до 5 целых чисел от 1 до 100');
  }
});
