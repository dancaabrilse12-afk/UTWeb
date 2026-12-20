import test from 'node:test';
import assert from 'node:assert/strict';
import { sigOf, decideInitial, collect, applyTo } from '../activity/sync.js';

const L = { 'undertale_web:file0': 'a' }, S = { 'undertale_web:file0': 'b' };
test('firma estable e independiente del orden', () => {
  assert.equal(sigOf({ 'undertale_web:a': '1', 'undertale_web:b': '2' }), sigOf({ 'undertale_web:b': '2', 'undertale_web:a': '1' }));
  assert.notEqual(sigOf(L), sigOf(S));
});
test('decideInitial cubre cada caso', () => {
  assert.equal(decideInitial({ local: {}, server: { rev: 0, data: null }, meta: null }), 'fresh');
  assert.equal(decideInitial({ local: L, server: { rev: 0, data: null }, meta: null }), 'upload');
  assert.equal(decideInitial({ local: {}, server: { rev: 3, data: S }, meta: null }), 'apply');
  assert.equal(decideInitial({ local: L, server: { rev: 3, data: L }, meta: null }), 'same');
  assert.equal(decideInitial({ local: L, server: { rev: 3, data: S }, meta: { rev: 3, sig: sigOf(L) } }), 'apply');   // local sin tocar, servidor igual de nuevo
  assert.equal(decideInitial({ local: L, server: { rev: 4, data: S }, meta: { rev: 3, sig: sigOf(L) } }), 'apply');   // servidor avanzó, local sin tocar
  assert.equal(decideInitial({ local: L, server: { rev: 3, data: S }, meta: { rev: 3, sig: 'otra:1' } }), 'upload');  // solo avanzó este dispositivo
  assert.equal(decideInitial({ local: L, server: { rev: 4, data: S }, meta: { rev: 3, sig: 'otra:1' } }), 'conflict');
  assert.equal(decideInitial({ local: L, server: { rev: 4, data: S }, meta: null }), 'conflict');
});
test('collect/applyTo solo tocan claves de la partida', () => {
  const m = new Map([['otra', 'x'], ['undertale_web:vieja', 'y']]);
  const st = { get length() { return m.size; }, key: (i) => [...m.keys()][i], getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
  assert.deepEqual(collect(st), { 'undertale_web:vieja': 'y' });
  applyTo(st, { 'undertale_web:file0': 'z' });
  assert.deepEqual([...m.entries()], [['otra', 'x'], ['undertale_web:file0', 'z']]);
});
