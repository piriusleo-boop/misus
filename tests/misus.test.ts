/**
 * MISUS — Node.js Unit Test Suite (node:test)
 * Executes all MP01–MP22 and core SATYA / SATYA-IA runtime verification checks.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { runFullVerificationSuite } from '../server/tests/TestSuiteRunner.ts';
import { computeMAE, computeRMSE } from '../server/indicators/OECDCompositeEngine.ts';
import { ExactRational } from '../server/methods/MathematicalKernel.ts';

test('MISUS full verification suite (MP01–MP22 + SATYA + SATYA-IA)', async () => {
  const suite = await runFullVerificationSuite();
  assert.ok(suite.total >= 24, `Esperado >= 24 casos executados, obtido ${suite.total}`);
  const failures = suite.results.filter((r) => r.status !== 'PASS');
  assert.equal(
    failures.length,
    0,
    `Falhas detectadas: ${failures.map((f) => `${f.id}: ${f.assertionSummary}`).join(' | ')}`,
  );
  assert.equal(suite.failed, 0);
  assert.equal(suite.passed, suite.total);
});

test('ExactRational exact fraction arithmetic & zero-division guard', () => {
  const a = new ExactRational(1, 3);
  const b = new ExactRational(1, 6);
  const sum = a.add(b);
  assert.equal(sum.toString(), '1/2');
  const prod = a.mul(new ExactRational(9, 2));
  assert.equal(prod.toString(), '3/2');
  assert.throws(() => new ExactRational(5, 0), /Divisão por zero/);
});

test('OCDE/JRC MAE and RMSE metrics', () => {
  const obs = [10, 20, 30, 40];
  const pred = [12, 18, 33, 37];
  assert.equal(computeMAE(obs, pred), 2.5);
  assert.equal(Number(computeRMSE(obs, pred).toFixed(6)), Number(Math.sqrt(6.5).toFixed(6)));
});
