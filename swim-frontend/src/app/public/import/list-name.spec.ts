import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listName } from './list-name.ts';

test('listName: empty or missing name falls back to the club', () => {
  assert.equal(listName('', 'Unia Oświęcim'), 'Lista startowa – Unia Oświęcim');
  assert.equal(listName(undefined, 'Unia Oświęcim'), 'Lista startowa – Unia Oświęcim');
  assert.equal(listName(null, 'Unia Oświęcim'), 'Lista startowa – Unia Oświęcim');
});

test('listName: whitespace-only name falls back, club is trimmed', () => {
  assert.equal(listName('  \t ', '  Olimpijczyk  '), 'Lista startowa – Olimpijczyk');
});

test('listName: a real name is kept as is', () => {
  assert.equal(listName('Otwarte Mistrzostwa Województwa Małopolskiego', 'Unia'), 'Otwarte Mistrzostwa Województwa Małopolskiego');
});
