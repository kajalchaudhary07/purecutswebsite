const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const source = fs.readFileSync(path.join(__dirname, '../src/lib/search.ts'), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } });
const searchModule = { exports: {} };
new Function('exports', 'require', 'module', compiled.outputText)(searchModule.exports, require, searchModule);
const { scoreAndFilterProducts: search } = searchModule.exports;
const product = (id, name, extra = {}) => ({ id, name, brand: '', category: '', description: '', ...extra });
const catalog = [
  product(1, 'Matrix Shampoo', { brand: 'Matrix', volumeSize: '500ml', description: 'Enriched with keratin', inStock: false }),
  product(2, 'My Care Face Wash', { brand: 'My Care' }),
  product(3, 'Professional Hair Colour', { variants: [{ name: 'Burgundy', sku: 'HC-123', shadeName: 'Mahogany' }] }),
  product(4, 'Ikonic Hair Dryer', { brand: 'Ikonic' }),
  product(5, 'Salon Scissors'),
  product(6, 'Flat Iron'),
  product(7, 'Shampoo Brush'),
];
for (const [query, id] of [
  ['shmapoo', 1], ['natrix', 1], ['matrx shampu', 1], ['shampoo matrix', 1],
  ['mycaer facewash', 2], ['my caer', 2], ['hair dye', 3], ['hair colur', 3], ['blow dryer', 4],
  ['scissor', 5], ['straightener', 6], ['keratni', 1], ['mahogany', 3],
  ['HC-123', 3], ['500 ml', 1], ['show me matrix shampoo please', 1],
]) {
  test(`finds ${query}`, () => assert.equal(search(catalog, query)[0]?.id, id));
}
test('exact product name outranks broader matches', () => {
  const exact = product(8, 'Shampoo');
  assert.equal(search([...catalog, exact], 'shampoo')[0].id, 8);
});
test('all meaningful query terms must match', () => assert.deepEqual(search(catalog, 'matrix scissors'), []));
test('unrelated keywords do not return arbitrary products', () => assert.deepEqual(search(catalog, 'zxqv alien spaceship'), []));
test('numeric sizes and SKU digits are not typo corrected', () => {
  assert.deepEqual(search(catalog, '5000ml'), []);
  assert.deepEqual(search(catalog, 'HC-124'), []);
});
test('empty query preserves catalog and stock availability', () => assert.equal(search(catalog, ''), catalog));
test('accent and punctuation normalization', () => assert.equal(search([product(9, "L’Oréal Shampoo")], 'loreal')[0]?.id, 9));
test('top-level SKU is searchable', () => assert.equal(search([product(10, 'Comb', { sku: 'PC-992' })], 'PC992')[0]?.id, 10));
test('partial names are searchable', () => assert.equal(search(catalog, 'mat sha')[0]?.id, 1));
test('long input is bounded and does not throw', () => assert.deepEqual(search(catalog, 'z'.repeat(10000)), []));
test('products beyond 1000 remain searchable', () => {
  const large = Array.from({ length: 1200 }, (_, i) => product(i, 'Ordinary Product'));
  large.push(product(1201, 'Unique Mannequin'));
  assert.equal(search(large, 'manikin')[0]?.id, 1201);
});
