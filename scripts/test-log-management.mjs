import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compileScript, parse } from '@vue/compiler-sfc';
import * as Vue from 'vue';

// 编译真实组件逻辑，在内存渲染器中运行生命周期，不访问服务器。
const file = new URL('../src/views/System/LogManagement/index.vue', import.meta.url);
const { descriptor } = parse(readFileSync(file, 'utf8'));
const compiled = compileScript(descriptor, { id: 'log-management-regression' });
const script = compiled.content
  .replace(/^import[\s\S]*?from\s+['"][^'"]+['"];?[^\n]*$/gm, '')
  .replace('export default', 'return');
const renderer = Vue.createRenderer({
  createComment: () => ({}),
  insert() {},
  remove() {},
  parentNode: () => null,
  nextSibling: () => null,
});
const flush = async () => {
  for (let index = 0; index < 12; index += 1) await Promise.resolve();
  await Vue.nextTick();
};
function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((ok, fail) => { resolve = ok; reject = fail; });
  return { promise, resolve, reject };
}
function harness() {
  const calls = { overview: 0, logs: 0, records: 0 };
  const errors = [];
  const timers = new Map();
  const document = { hidden: false };
  const route = Vue.reactive({ path: '/system/logs' });
  let pending = deferred();
  let state;
  const dependencies = {
    ...Vue,
    useRoute: () => route,
    ElMessage: { error: (message) => errors.push(message) },
    ElMessageBox: {},
    getLogManagementOverview: () => { calls.overview += 1; return pending.promise; },
    getLogCleanupRecords: async () => { calls.records += 1; return { payload: { items: [], total: 0 } }; },
    getLogTableLogs: async () => { calls.logs += 1; return { payload: { items: [], total: 99 } }; },
    runAutoLogCleanup() {},
    runManualLogCleanup() {},
    updateLogTableProfile() {},
    window: {
      setInterval: (callback) => { timers.set(callback, callback); return callback; },
      clearInterval: (id) => timers.delete(id),
    },
    document,
  };
  const names = [...new Set([...Object.keys(compiled.imports), 'window', 'document'])];
  const component = new Function(...names, script)(...names.map((name) => dependencies[name]));
  const app = renderer.createApp({
    setup() {
      state = component.setup({}, { expose() {} });
      return () => null;
    },
  });
  app.mount({});
  return {
    state, calls, errors, timers, route, document,
    respond: () => pending.resolve({ payload: { tables: [
      { table_name: 'strategy_logs', row_count: 12000000, row_count_is_estimate: true },
      { table_name: 'futu_logs', row_count: 0, row_count_is_estimate: true },
    ] } }),
    next: () => { pending = deferred(); },
    fail: () => pending.reject(new Error('总览失败')),
    tick: () => { for (const callback of timers.values()) callback(); },
    close: () => app.unmount(),
  };
}

const h = harness();
assert.equal(h.calls.overview, 1);
h.respond();
await flush();
assert.equal(h.calls.logs, 1, '首次选择表不得由监听和刷新重复加载');
assert.equal(h.state.logPager.total, 99, '明细分页继续使用精确总数');
assert.equal(h.timers.size, 1);
assert.equal(h.state.formatRowCount({ row_count: 0, row_count_is_estimate: true }), '约 0');
assert.equal(h.state.formatRowCount({ row_count: null, row_count_is_estimate: true }), '统计未就绪');

// 慢请求跨越多个轮询周期时，只保留一个在途请求。
h.next();
h.tick();
h.tick();
h.tick();
assert.equal(h.calls.overview, 2);
h.respond();
await flush();
assert.equal(h.calls.logs, 1, '自动刷新不得触发明细精确计数');

// 隐藏页面或离开路由不得继续刷新。
h.document.hidden = true;
h.tick();
assert.equal(h.calls.overview, 2);
h.document.hidden = false;
h.route.path = '/other';
h.tick();
assert.equal(h.calls.overview, 2);
h.route.path = '/system/logs';

// 手动刷新与轮询重叠时合并总览，同时保留手动加载明细的意图。
h.next();
h.tick();
const manual = h.state.refreshPage();
assert.equal(h.calls.overview, 3);
h.respond();
await manual;
assert.equal(h.calls.logs, 2);
h.state.selectTable('futu_logs');
await flush();
assert.equal(h.calls.logs, 3);
h.state.selectTable('futu_logs');
assert.equal(h.calls.logs, 3);

// 失败明确提示，下一次轮询仍能继续，不留下永久忙态。
h.next();
h.tick();
h.fail();
await flush();
assert.deepEqual(h.errors, ['总览失败']);
h.next();
h.tick();
assert.equal(h.calls.overview, 5);
h.respond();
await flush();
h.close();
assert.equal(h.timers.size, 0);

// 初始请求未完成就卸载，完成后也不能重新启动定时器。
const closed = harness();
closed.close();
closed.respond();
await flush();
assert.equal(closed.timers.size, 0);
console.log('日志工作台回归测试通过');
