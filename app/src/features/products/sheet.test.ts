import assert from 'node:assert/strict';
import { test } from 'node:test';
import { csvCell, parseFlag, readProductSheet, SheetError } from './sheet';

const csv = (text: string, name = 'products.csv') => new File([text], name, { type: 'text/csv' });

test('CSV cells that Excel would run as formulas are neutralised', () => {
  assert.equal(csvCell('=HYPERLINK("http://evil.example")'), `"'=HYPERLINK(""http://evil.example"")"`);
  assert.equal(csvCell('+1'), "'+1");
  assert.equal(csvCell('@SUM(A1)'), "'@SUM(A1)");
  assert.equal(csvCell('Paracetamol, 500 mg'), '"Paracetamol, 500 mg"');
  assert.equal(csvCell(null), '');
});

test('yes/no columns accept English and Nepali words; empty keeps the current value', () => {
  assert.equal(parseFlag('Yes'), true);
  assert.equal(parseFlag('हो'), true);
  assert.equal(parseFlag('0'), false);
  assert.equal(parseFlag(''), undefined);
  assert.match(String(parseFlag('maybe')), /yes or no/);
});

test('reads rows with their spreadsheet line numbers, skips blank rows, reports unknown columns', async () => {
  const sheet = await readProductSheet(csv('﻿SKU,Name,Category,Colour\nA-1, Cream ,skin-care,red\n,,,\nA-2,Gel,skin-care,\n'));
  assert.deepEqual(sheet.columns, ['sku', 'name', 'category']);
  assert.deepEqual(sheet.unknown, ['colour']);
  assert.deepEqual(sheet.rows, [
    { line: 2, values: { sku: 'A-1', name: 'Cream', category: 'skin-care' } },
    { line: 4, values: { sku: 'A-2', name: 'Gel', category: 'skin-care' } },
  ]);
});

test('rejects files it should not read', async () => {
  await assert.rejects(readProductSheet(csv('name,category\nCream,skin-care\n')), (e) => e instanceof SheetError && /sku/.test(e.message));
  await assert.rejects(readProductSheet(csv('sku,name,category\n')), SheetError);
  await assert.rejects(readProductSheet(csv('not excel', 'products.xlsx')), /not a real Excel/);
  await assert.rejects(readProductSheet(csv('x', 'products.pdf')), SheetError);
});
