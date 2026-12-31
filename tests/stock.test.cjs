const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const source = fs.readFileSync(path.join(__dirname, '../src/lib/stock.ts'), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } });
const stockModule = { exports: {} };
new Function('exports', 'require', 'module', compiled.outputText)(stockModule.exports, require, stockModule);
const { stockAvailable, productStockAvailable } = stockModule.exports;

test('Gillette blade: explicit admin status overrides imported negative quantity', () => {
  assert.equal(stockAvailable({ stock: -56, stockStatus: 'in_stock' }), true);
});
test('Gillette foam: negative stock with explicit in-stock status remains available', () => {
  assert.equal(stockAvailable({ stock: -1, stockStatus: 'in_stock' }), true);
});
test('explicit out-of-stock status overrides positive inventory', () => {
  assert.equal(stockAvailable({ stock: 100, stockStatus: 'out_of_stock', inStock: true }), false);
});
test('status overrides stale boolean flag', () => {
  assert.equal(stockAvailable({ stock: 0, stockStatus: 'in_stock', inStock: false }), true);
});
test('without explicit status, boolean availability is respected', () => {
  assert.equal(stockAvailable({ stock: 0, inStock: true }), true);
  assert.equal(stockAvailable({ stock: 12, inStock: false }), false);
});
test('legacy products without status remain available like the inventory dashboard', () => {
  for (const stock of [0, -1, '0', 1, '12']) assert.equal(stockAvailable({ stock }), true);
});
test('My Care shampoo 5ltr: active legacy product with -4 quantity stays available', () => {
  assert.equal(productStockAvailable({ stock: -4, status: 'active' }, []), true);
  assert.equal(productStockAvailable({ stock: -4, status: 'active', stockStatus: 'out_of_stock' }, []), false);
});
test('legacy status and quantity fields work', () => {
  assert.equal(stockAvailable({ stock_status: 'In Stock', quantity: 0 }), true);
  assert.equal(stockAvailable({ stockQuantity: '5' }), true);
  assert.equal(stockAvailable({ stock_quantity: '0' }), true);
});
test('variant availability controls the parent unless explicitly unavailable', () => {
  assert.equal(productStockAvailable({ stock: 0 }, [{ stock: 4 }]), true);
  assert.equal(productStockAvailable({ stockStatus: 'in_stock' }, [{ stock: 0 }]), true);
  assert.equal(productStockAvailable({ stockStatus: 'in_stock' }, [{ stock: 10, stockStatus: 'out_of_stock' }]), false);
  assert.equal(productStockAvailable({ stockStatus: 'out_of_stock' }, [{ stock: 4 }]), false);
  assert.equal(productStockAvailable({ stock: -56, stockStatus: 'in_stock' }, []), true);
});
test('dashboard save fields agree on availability after restock and sell-out', () => {
  for (const stock of [0, 8]) {
    assert.equal(stockAvailable({ stock, inStock: stock > 0,
      stockStatus: stock > 0 ? 'in_stock' : 'out_of_stock',
      stock_status: stock > 0 ? 'in_stock' : 'out_of_stock' }), stock > 0);
  }
});
