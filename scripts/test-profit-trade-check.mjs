import nodeAssert from 'node:assert/strict'; // 使用Node内置断言，无需新增测试依赖。
import { readFileSync, existsSync } from 'node:fs'; // 读取真实组件源码并检测可用的隔离后端解释器。
import { execFileSync } from 'node:child_process'; // 可选实际后端报告只在隔离Python子进程的纯内存中导出。
import { fileURLToPath } from 'node:url'; // 将跨仓库安全源码路径转换为本机绝对路径。
import { compileScript, parse } from '@vue/compiler-sfc'; // 编译实际script setup及其响应式监听。
import * as Vue from 'vue'; // 使用真实Vue响应式系统和无DOM渲染器。
import moment from 'moment'; // 沿用组件真实日期转换依赖。

let assertionCount = 0; // 统计实际完成的断言，不把描述文本当测试数量。
let scenarioCount = 0; // 每次独立挂载作为一个组件回归场景，包含明确标注的负对照。
const assert = new Proxy(nodeAssert, { get(target, name) { const value = target[name]; return typeof value === 'function' ? (...args) => { const result = value(...args); assertionCount += 1; return result; } : value; } }); // 仅记录通过断言，仍使用Node真实严格检查。
const file = new URL('../src/views/SimTrading/AccountDetail/ProfitAnalysisPanel.vue', import.meta.url); // 固定测试实际使用的组件。
const { descriptor } = parse(readFileSync(file, 'utf8')); // 获取真实模板及脚本。
const actionsFile = new URL('../src/views/SimTrading/AccountDetail/TradeCheckRowActions.vue', import.meta.url);
const { descriptor: actionsDescriptor } = parse(readFileSync(actionsFile, 'utf8'));
const actionsCompiled = compileScript(actionsDescriptor, { id: 'trade-check-row-actions', inlineTemplate: true, isProd: true });
const actionsImports = [...actionsCompiled.content.matchAll(/^import\s*\{([^}]+)\}\s*from\s*['"]vue['"]/gm)].flatMap((match) => match[1].split(',').map((item) => item.trim().split(/\s+as\s+/)));
const actionsComponent = new Function(
  ...actionsImports.map(([original, alias]) => alias || original),
  actionsCompiled.content.replace(/^import[^\n]*$/gm, '').replace('export default', 'return'),
)(...actionsImports.map(([original]) => Vue[original]));
const replayFile = new URL('../src/views/SimTrading/AccountDetail/TradeCheckReplayDetails.vue', import.meta.url);
const { descriptor: replayDescriptor } = parse(readFileSync(replayFile, 'utf8'));
const replayCompiled = compileScript(replayDescriptor, { id: 'trade-check-replay-regression', inlineTemplate: true, isProd: true });
const replayImports = [...replayCompiled.content.matchAll(/^import\s*\{([^}]+)\}\s*from\s*['"]vue['"]/gm)].flatMap((match) => match[1].split(',').map((item) => item.trim().split(/\s+as\s+/)));
const replayComponent = new Function(
  'TradeCheckRowActions',
  ...replayImports.map(([original, alias]) => alias || original),
  replayCompiled.content.replace(/^import[^\n]*$/gm, '').replace('export default', 'return'),
)(actionsComponent, ...replayImports.map(([original]) => Vue[original]));
const compiled = compileScript(descriptor, { id: 'profit-trade-check-regression', inlineTemplate: true, isProd: true }); // 使用生产内联模板，保留真实ref解包，禁止展开setup掩盖绑定错误。
const imports = [...compiled.content.matchAll(/^import\s*\{([^}]+)\}\s*from\s*['"]vue['"]/gm)].flatMap((match) => match[1].split(',').map((item) => item.trim().split(/\s+as\s+/))); // 注入编译器生成的Vue渲染助手及其别名。
const names = [...new Set([...Object.keys(compiled.imports), ...imports.map(([original, alias]) => alias || original)])]; // 自动覆盖实际导入及生产模板助手。
const bindings = Object.keys(compiled.bindings).filter((name) => !compiled.imports[name] && compiled.bindings[name] !== 'props'); // 只捕获setup内部绑定用于断言，不改变生产返回值。
const script = compiled.content.replace(/^import[\s\S]*?from\s+['"][^'"]+['"];?[^\n]*$/gm, '').replace('export default', 'return').replace('return (_ctx, _cache) => {', `__capture({ ${bindings.join(', ')} });\nreturn (_ctx, _cache) => {`); // 仅注入观察点，原始内联render闭包不变。
const clone = (value) => JSON.parse(JSON.stringify(value)); // 模拟每次HTTP响应产生的新数组和对象。
const renderer = Vue.createRenderer({ // 在内存中挂载组件，生命周期及watch仍走真实Vue流程。
  createElement: (tag) => ({ tag, props: {}, children: [] }), // 保存元素与属性以检查真实模板输出。
  createText: (text) => ({ text }), // 保存文本节点。
  createComment: (text) => ({ comment: text }), // 保留条件渲染占位。
  setText: (node, text) => { node.text = text; }, // 支持状态变更后的文本更新。
  setElementText: (node, text) => { node.children = [{ text }]; }, // 支持文本子节点替换。
  parentNode: (node) => node.parent, // Vue更新时可定位父节点。
  nextSibling: (node) => node.parent?.children[node.parent.children.indexOf(node) + 1] || null, // 支持条件分支插入。
  patchProp: (node, key, previous, value) => { node.props[key] = value; }, // 保存按钮disabled等模板属性。
  insert: (node, parent, anchor = null) => { // 模拟DOM移动与插入。
    if (node.parent) node.parent.children.splice(node.parent.children.indexOf(node), 1); // 移除原位置。
    const index = anchor ? parent.children.indexOf(anchor) : -1; // 找到插入锚点。
    parent.children.splice(index < 0 ? parent.children.length : index, 0, node); // 插入新位置。
    node.parent = parent; // 记录父节点。
  }, // 完成插入。
  remove: (node) => { node.parent?.children.splice(node.parent.children.indexOf(node), 1); }, // 支持失效报告从模板移除。
}); // 不访问真实服务器或浏览器登录信息。

function deferred() { // 模拟扫描请求与后台轮询交错。
  let resolve; // 保存当前请求的完成函数。
  let reject; // 保存失败注入函数。
  const promise = new Promise((ok, fail) => { resolve = ok; reject = fail; }); // 不使用等待定时器。
  return { promise, resolve, reject }; // 测试显式推进请求。
} // 不触发自动重试。

function report(blocking = true) { // 模拟专用接口的完整payload契约。
  return { scan_token: 'a'.repeat(64), groups: blocking ? [{ group_id: 'b'.repeat(64), reason_code: 'POSITION_MISMATCH', reason: '持仓数量不一致', stock_code: '603757', stock_name: '大元泵业', blocking: true, resolvable: false, candidates: [], evidence: { replay_quantity: 6000, anchor_quantity: 3000 } }] : [], applied_corrections: [], blocking_count: blocking ? 1 : 0, can_rebuild: !blocking, checked_at: '2026-11-23T00:00:00+00:00', notice: '原始交易及真实资金不改变' }; // 成功响应不等于允许重建。
} // 检查阻断报告和无阻断报告两种场景。

function harness(config = {}) { // 每个场景挂载独立的真实组件，仅允许配置安全确认替身。
  scenarioCount += 1; // 记录真正运行的独立挂载场景，不预报参数化数量。
  const props = Vue.reactive({ accountId: 10, accountType: 'SIMULATED', tradeCheckFocus: null, trades: [{ id: 511, fill_quantity: 2900 }], cashFlows: [{ id: 1162, amount: '78111.3231' }], isSuperAdmin: true }); // 使用父页面的实际传参形态。
  let pending = deferred(); // 测试控制GET响应时间。
  const errors = []; // 捕获错误提示并断言失败不静默。
  const dialogs = []; // 捕获真实处理器生成的弹窗文本及安全配置。
  const confirmations = []; // 捕获账号及实际四字段请求，不调用真实接口。
  const withdrawals = []; // 捕获单批撤回的三字段请求，不修改任何真实配置。
  const repairs = []; // 捕获正式撤回或转正式四字段请求，不调用真实接口。
  const rebuilds = []; // 捕获所有重建模式，断言待处理不会仅靠disabled保护。
  const apiCalls = []; // 捕获所有业务API调用，悬停与聚焦不能产生额外请求。
  const dependencies = { ...Vue, moment, TradeCheckReplayDetails: replayComponent, TradeCheckRowActions: actionsComponent, ElMessage: { error: (message) => errors.push(message), success() {}, warning() {} }, ElMessageBox: { confirm: (...args) => { dialogs.push(args); return config.confirm ? config.confirm(...args) : Promise.reject('cancel'); } } }; // 默认取消，避免夹具隐式批准。
  for (const [original, alias] of imports) dependencies[alias || original] = Vue[original]; // 真实助手仍来自安装版Vue，不重写ref解包。
  for (const [name, item] of Object.entries(compiled.imports)) { // 为API导入提供安全默认替身。
    if (item.source === '@/api/modules/simTrading') dependencies[name] = async () => { apiCalls.push(name); return { success: true, payload: { items: [], stock_rankings: [] } }; }; // 初始概览请求返回空数据且可观测。
  } // GET检查单独由测试控制。
  dependencies.getSimTradingTradeDataCheck = () => { apiCalls.push('getSimTradingTradeDataCheck'); return pending.promise; }; // 不调用HTTP。
  dependencies.previewSimTradingPositionRepair = async (accountId, data) => {
    apiCalls.push('previewSimTradingPositionRepair');
    return { payload: config.apiPreview?.(accountId, data) ?? { status: 'BLOCKED', reason: '凭证不足', attempts: [] } };
  };
  dependencies.confirmSimTradingTradeDataCheck = (accountId, data) => { confirmations.push({ accountId, data: clone(data) }); assert.ok(config.apiConfirm, '确认API必须显式配置安全响应'); return config.apiConfirm(accountId, data); }; // 只有主动配置的测试能提交模拟审批。
  dependencies.withdrawSimTradingTradeDataCheckPending = (accountId, data) => { withdrawals.push({ accountId, data: clone(data) }); assert.ok(config.apiWithdraw, '撤回API必须显式配置安全响应'); return config.apiWithdraw(accountId, data); }; // 所有撤回均为可观测的安全替身。
  dependencies.repairSimTradingTradeApproval = (accountId, data) => { repairs.push({ accountId, data: clone(data) }); assert.ok(config.apiRepair, '审批修复API必须显式配置安全响应'); return config.apiRepair(accountId, data); }; // 修复必须使用明确安全替身。
  dependencies.rebuildAccountProfitSnapshot = async (accountId, data) => { rebuilds.push({ accountId, data: clone(data) }); return config.apiRebuild ? config.apiRebuild() : { status: 'success', payload: {} }; }; // 安全记录请求，不创建真实任务。
  if (config.apiLatestFullRebuild) dependencies.getLatestFullProfitRebuild = config.apiLatestFullRebuild;
  if (config.apiRebuildProgress) dependencies.getProfitRebuildTaskProgress = config.apiRebuildProgress;
  let state; // 保存setup返回的真实状态与事件方法。
  const testScript = config.rawDraftNegativeControl ? script.replace(/if \(!tradeCheckDrafts\[group.group_id\]\) tradeCheckDrafts\[group.group_id\] = \{ keep_trade_id: null, reason: '' \};[^\n]*\n\s*return tradeCheckDrafts\[group.group_id\];/, "return tradeCheckDrafts[group.group_id] ||= { keep_trade_id: null, reason: '' };") : script; // 负对照仅恢复原始草稿赋值语句，证明首次编辑响应式缺口，其余生产代码不变。
  if (config.rawDraftNegativeControl) assert.notEqual(testScript, script, '负对照必须确实恢复原始草稿语句'); // 防止补丁失效导致虚假复现。
  const component = new Function(...names, '__capture', testScript)(...names.map((name) => dependencies[name]), (value) => { state = value; }); // 观察真实闭包状态，不展开或代理setup结果。
  const app = renderer.createApp({ // 挂载实际模板与状态。
    setup() { return component.setup(props, { expose() {}, emit() {} }); }, // 直接使用生产setup返回的内联render函数，保持真实响应式语义。
  }); // Element Plus仅替换展示外壳，保留模板条件、分组和disabled绑定。
  app.directive('loading', {}); // 加载遮罩仅做展示占位，不影响真实忙态及按钮绑定。
  const tableRows = Symbol('profit-test-table-rows'); // 每个表格通过Vue作用域提供自己的真实数据。
  const radioGroup = Symbol('profit-test-radio-group'); // 单选外壳模拟真实组上下文，不能直接调用业务onChange冒充选中。
  for (const name of new Set(`${descriptor.template.content}\n${replayDescriptor.template.content}`.match(/el-[a-z-]+/g))) { // 自动注册模板用到的UI组件。
    if (name === 'el-popover') { // 支持真实reference/default双插槽，悬停前不把内容误当可见。
      app.component(name, { setup(attributes, { attrs, slots }) {
        const visible = Vue.ref(false);
        let closePending = false;
        const open = () => { closePending = false; visible.value = true; };
        const scheduleClose = () => { closePending = true; };
        const expireClose = () => { if (closePending) visible.value = false; };
        // 模拟可进入 hover 弹层的关闭计时；由测试推进到期，避免真实等待。
        return () => Vue.h('div', { ...attrs, 'data-component': name, expireClose }, [
          Vue.h('div', {
            'data-popover-reference': true,
            onMouseenter: open,
            onMouseleave: scheduleClose,
            onKeydown: (event) => { if (attrs['trigger-keys']?.includes(event.code)) visible.value ? expireCloseAfterToggle() : open(); },
          }, slots.reference?.()),
          ...(visible.value ? [Vue.h('div', {
            'data-popover-content': true,
            onMouseenter: () => { if (attrs.enterable && attrs.trigger === 'hover') open(); },
            onMouseleave: scheduleClose,
          }, slots.default?.())] : []),
        ]);
        function expireCloseAfterToggle() { scheduleClose(); expireClose(); }
      } });
      continue; // 禁止通用外壳丢失reference插槽。
    } // 其他组件继续原有业务事件契约。
    if (name === 'el-radio-group') { // 按安装版Element Plus契约由组发出update:modelValue。
      app.component(name, { props: ['modelValue', 'disabled'], emits: ['update:modelValue'], setup(props, { attrs, slots, emit }) { const changeEvent = (value) => emit('update:modelValue', value); Vue.provide(radioGroup, { props, changeEvent }); return () => Vue.h('div', { ...attrs, modelValue: props.modelValue, disabled: props.disabled, 'onUpdate:modelValue': changeEvent, 'data-component': name }, slots.default?.()); } }); // 跨表格列插槽提供响应式组模型，测试注入也必须经emit触发真实模板监听。
      continue; // 不使用无上下文展示外壳。
    } // 单选按钮必须通过上下文更新组，而非手动触发业务函数。
    if (name === 'el-radio') { // 使用value优先、label兼容的真实安装版值契约。
      app.component(name, { props: ['value', 'label', 'modelValue', 'disabled'], emits: ['update:modelValue'], setup(props, { attrs, slots, emit }) { const group = Vue.inject(radioGroup, null); return () => Vue.h('div', { ...attrs, value: props.value ?? props.label, modelValue: group ? group.props.modelValue : props.modelValue, checked: (group ? group.props.modelValue : props.modelValue) === (props.value ?? props.label), disabled: props.disabled || group?.props.disabled, 'data-component': name, onClick: () => { if (props.disabled || group?.props.disabled) return; const value = props.value ?? props.label; if (group) group.changeEvent(value); else emit('update:modelValue', value); } }, slots.default?.()); } }); // 真实模板必须监听组更新事件才会改变草稿。
      continue; // 禁用按钮不产生用户选择事件。
    } // 其余组件继续保留真实模板。
    if (name === 'el-input') { // 模拟Element Plus真实modelValue属性及更新事件，不靠attrs短横线透传。
      app.component(name, { props: ['modelValue'], emits: ['update:modelValue'], setup(props, { attrs, emit }) { return () => Vue.h('div', { ...attrs, modelValue: props.modelValue, 'data-component': name, 'onUpdate:modelValue': (value) => emit('update:modelValue', value) }); } }); // 每次输入必须经emit进入实际模板监听。
      continue; // 输入值来自真实生产模板。
    } // 表格内容继续保留真实插槽。
    if (name === 'el-table') { // 表格外壳仅提供行数据，不复刻业务逻辑。
      app.component(name, { setup(attributes, { attrs, slots }) { Vue.provide(tableRows, () => attrs.data || []); return () => Vue.h('div', { ...attrs, 'data-component': name }, slots.default?.()); } }); // 真实模板的列插槽可读取实际候选及审计行。
      continue; // 不使用原来空行占位。
    } // 表格内容仍来自真实组件模板。
    if (name === 'el-table-column') { // 渲染每行真实列插槽及prop字段，便于验证审计可见内容。
      app.component(name, { setup(attributes, { attrs, slots }) { const rows = Vue.inject(tableRows, () => []); return () => Vue.h('div', { ...attrs, 'data-component': name }, [attrs.label || '', ...rows().map((row, $index) => Vue.h('div', { 'data-row-id': row.id ?? row.trade_id }, slots.default ? slots.default({ row, $index }) : String(row[attrs.prop] ?? '')))]); } }); // 不用助手函数输出替代实际列模板。
      continue; // 列内容已按实际行渲染。
    } // 其余组件只做展示和事件透传。
    app.component(name, { setup(attributes, { attrs, slots }) { return () => Vue.h(name === 'el-button' ? 'button' : 'div', { ...attrs, 'data-component': name }, [attrs.title || '', ...(slots.default?.({ row: {} }) || [])]); } }); // 表列只做安全展示占位，不测试Element Plus内部行为。
  } // 验证范围为组件模板和Vue生命周期，不替代真实浏览器验收。
  const root = { children: [] }; // 内存DOM根节点。
  app.mount(root); // 触发真实setup及watch。
  state.activePanelTab.value = 'rebuild'; // 打开手动补全面板。
  state.activeRebuildTab.value = 'all'; // 打开全量生成标签。
  return { props, state, errors, root, dialogs, confirmations, withdrawals, repairs, rebuilds, apiCalls, respond: (payload) => pending.resolve({ status: 'success', success: true, code: 200, message: '核查完成', payload }), fail: () => pending.reject(new Error('核查网络失败')), next: () => { pending = deferred(); }, close: () => app.unmount() }; // 各场景控制请求、捕获确认及清理生命周期。
} // 所有业务接口均被替换，不读写数据库。

function nodes(root) { // 遍历真实模板渲染后的内存节点。
  return [root, ...(root.children || []).flatMap(nodes)]; // 不遍历parent以免循环。
} // 可检查文本和按钮状态。
function text(root) { return nodes(root).map((node) => node.text || '').join(' ').replace(/\s+/g, ' ').trim(); } // 汇总可见文本并折叠Vue片段占位空白，不改变实际字段内容。
function positionGuideButton(root) {
  return nodes(root).find((node) => node.tag === 'button' && String(node.props?.['aria-controls']).startsWith('position-guide-'));
}
{
  const ui = harness();
  const payload = report();
  const row = { id: 511, trade_no: 'T511', order_id: 11, fill_quantity: 120, fill_price: '20.25', direction: 'BUY', fee_flow_ids: [31] };
  payload.groups[0].candidates = [row];
  const approvalId = 'c'.repeat(64);
  payload.groups.push({ group_id: approvalId, reason_code: 'APPROVAL_INVALID', reason: '审批失效', blocking: true, resolvable: false, candidates: [], evidence: { config_key: 'profit_replay_corrections' } });
  payload.approval_diagnostics = { [approvalId]: {
    records: [], current_trades: [{ ...row, id: 512, trade_no: 'T512' }],
    current_flows: [{ id: 32, flow_type: 'FEE', related_trade_id: 512 }, { id: 99, flow_type: 'FEE', related_trade_id: 511, related_order_id: 11 }],
  } };
  payload.applied_corrections = [{ trade_id: 512 }];
  payload.manual_inclusion_overrides = { 511: false, 512: true };
  const actions = [];
  ui.props.editReplayTrade = async (item) => { actions.push(['edit', item.id, item.account_id, item.fill_quantity, item.fill_price]); return false; };
  ui.props.reviewTradeDelete = async (item) => { actions.push(['delete', item.id, item.account_id]); };
  ui.props.toggleReplayInclusion = async (item) => { actions.push(['include', item.id, item.account_id, item.profit_replay_included]); return false; };
  const scan = ui.state.checkTradeData(); ui.respond(payload); await scan; await Vue.nextTick();
  const findFeeColumn = (id) => componentNodes(ui.root, 'el-table-column').find((node) => node.props.label === '费用流水 ID'
    && node.children.some((cell) => cell.props?.['data-row-id'] === id));
  for (const [id, fee, included] of [[511, 31, false], [512, 32, true]]) {
    const feeColumn = findFeeColumn(id);
    assert.equal(text(feeColumn), `费用流水 ID ${fee}`);
    const columns = feeColumn.parent.children.filter((node) => node.props?.['data-component'] === 'el-table-column');
    const operation = columns[columns.indexOf(feeColumn) + 1];
    assert.equal(operation.props.label, '操作');
    const buttons = nodes(operation).filter((node) => node.tag === 'button');
    assert.deepEqual(buttons.map(text), ['编辑成交', '删除', included ? '设为不计入' : '恢复计入']);
    for (const button of buttons) {
      await button.props.onClick();
      await Vue.nextTick();
    }
    assert.deepEqual(actions.slice(-3), [['edit', id, 10, 120, '20.25'], ['delete', id, 10], ['include', id, 10, included]]);
  }
  ui.close();
}
{
  const ui = harness();
  const payload = report();
  const group = payload.groups[0];
  group.candidates = [{ id: 512, trade_no: 'T512' }];
  payload.position_replay_details = {
    prefixes: { [group.group_id]: { series_id: 'instrument', row_count: 1 } },
    series: { instrument: [{ trade_id: 511, trade_no: 'T511', status: 'COUNTED' }] },
  };
  const actions = [];
  ui.props.tradeCheckVisible = true;
  ui.props.togglePositionCheck = async (row) => { actions.push(['position', row.id, row.account_id, row.profit_replay_skip_position_check]); return true; };
  ui.props.toggleReplayInclusion = async (row) => { actions.push(['inclusion', row.id, row.account_id, row.profit_replay_included]); return false; };
  ui.props.reviewTradeDelete = async (row) => { actions.push(['delete', row.id, row.account_id]); };
  const scan = ui.state.checkTradeData(); ui.respond(payload); await scan; await Vue.nextTick();
  const button = (label) => {
    const node = nodes(ui.root).find((row) => row.tag === 'button' && text(row).startsWith(label));
    assert.ok(node, label);
    return node.props.onClick;
  };
  await button('查看回放累计明细')();
  await Vue.nextTick();
  const before = ui.apiCalls.length;
  await button('设为不计入')();
  await Vue.nextTick();
  await button('删除')();
  await Vue.nextTick();
  assert.equal(ui.apiCalls.length, before);
  const ignored = clone(payload);
  ignored.groups[0].position_check_ignored = true;
  ignored.groups[0].blocking = false;
  ignored.blocking_count = 0;
  ignored.can_rebuild = true;
  ui.next();
  const save = button('忽略快照数量比对')(); ui.respond(ignored); await save; await Vue.nextTick();
  assert.match(text(ui.root), /快照数量差异已手动忽略，不阻断重建/);
  assert.match(text(ui.root), /历史回放持仓逐笔累计/);
  ui.next();
  const restore = button('恢复快照数量比对')(); ui.respond(payload); await restore; await Vue.nextTick();
  assert.deepEqual(actions, [['inclusion', 511, 10, true], ['delete', 511, 10], ['position', 512, 10, false], ['position', 512, 10, true]]);
  assert.equal(ui.state.tradeCheckReport.value.can_rebuild, false);
  ui.close();
}
for (const [evidence, expected] of [
  [{ replay_quantity: 6000, anchor_quantity: 3000, anchor: { captured_at: '2026-11-23T00:00:00Z' }, manual_group_ids: ['related-duplicate-group'] }, /历史回放累计持仓 6000 股 交易前快照持仓 3000 股 差额（回放 − 快照） \+3000 股 快照捕获时间 .*回放比快照多.*相关疑似重复组：related-duplicate-group/],
  [{ replay_quantity: 0, anchor_quantity: 3000 }, /历史回放累计持仓 0 股 交易前快照持仓 3000 股 差额（回放 − 快照） -3000 股.*回放比快照少/],
  [{ replay_quantity: 0, anchor_quantity: null }, /交易前快照持仓 报告未提供有效数量 差额（回放 − 快照） 报告未提供有效数量.*当前证据无法说明数量差异/],
]) {
  const ui = harness();
  await Vue.nextTick();
  const payload = report();
  payload.groups[0].evidence = evidence;
  const scan = ui.state.checkTradeData(); ui.respond(payload); await scan; await Vue.nextTick();
  const card = nodes(ui.root).find((node) => node.props?.class === 'trade-check-position-difference');
  assert.ok(card);
  const entry = positionGuideButton(card);
  assert.equal(text(entry), '运行程序修复检查');
  assert.equal(entry.props['aria-expanded'], false);
  assert.doesNotMatch(text(card), /如何核查和修复/);
  await entry.props.onClick();
  await Vue.nextTick();
  assert.match(text(card), expected);
  assert.match(text(card), /处理后重新检查交易数据，通过后再重建盈亏/);
  assert.equal(ui.confirmations.length, 0);
  ui.close();
}
function rebuildButton(root) { return nodes(root).find((node) => node.tag === 'button' && text(node).includes('全量生成每日盈亏记录')); } // 定位真正的全量生成按钮。

{
  const ui = harness();
  const payload = report();
  payload.groups[0].blocking = false;
  payload.blocking_count = 0;
  payload.can_rebuild = true;
  const scan = ui.state.checkTradeData(); ui.respond(payload); await scan; await Vue.nextTick();
  assert.ok(nodes(ui.root).some((node) => node.props?.title === '去重差异已解释，不阻断重建'));
  assert.equal(positionGuideButton(ui.root), undefined);
  assert.equal(rebuildButton(ui.root).props.disabled, false);
  ui.close();
}

{
  const payload = report();
  const group = payload.groups[0];
  group.evidence = { replay_quantity: 3000, anchor_quantity: 6000 };
  payload.position_diagnostics = { [group.group_id]: { prior_excluded_count: 1, prior_excluded_net_quantity: 3000 } };
  payload.position_analysis = { [group.group_id]: {
    buy_quantity: 3000, sell_quantity: 0, replay_quantity: 3000, replay_plus_excluded_quantity: 6000, classification: 'EXCLUSIONS_MATCH_DELTA',
    first_mismatch: { group_id: group.group_id, trade_id: 602, order_id: 802, traded_time: '2026-11-23T00:00:00Z' },
    exclusions: [{ trade_id: 601, retained_trade_id: 600, order_id: 800, quantity_delta: 3000, flow_ids: [8001] }],
    plans: [{ group_id: 'candidate-group', keep_trade_id: 578, excluded_trade_ids: [579], projected_quantity: 6000, remaining_difference: 0, cash_delta_by_currency: { CNY: '-78.1251' }, excluded_fees_by_currency: { CNY: '0.1251' }, settlement_flow_ids: [987], fee_flow_ids: [988], pending_only: true }],
  } };
  const ui = harness({ apiRebuild: async () => { throw Object.assign(new Error('核查阻断'), { response: { status: 409, data: { detail: { trade_data_check: payload } } } }); } });
  ui.state.activeRebuildTab.value = 'by-date';
  await ui.state.submitRebuild({ rebuild_mode: 'single', trade_date: '2026-11-23' });
  await Vue.nextTick();
  assert.equal(ui.state.activeRebuildTab.value, 'all');
  assert.match(text(ui.root), /本笔之前同标的未计入回放 1 笔 · 原成交净数量 \+3000 股（均未计入回放）/);
  const apiCallsBeforeOpen = [...ui.apiCalls];
  await positionGuideButton(ui.root).props.onClick();
  await Vue.nextTick();
  assert.equal(positionGuideButton(ui.root).props['aria-expanded'], true);
  assert.match(text(ui.root), /有效买入 3000 股 − 有效卖出 0 股 = 成交前回放 3000 股/);
  assert.match(text(ui.root), /与原快照一致.*不能证明原账本重复结算/);
  assert.match(text(ui.root), /试算持仓 6000 股，仍差 0 股.*CNY -78\.1251.*CNY 0\.1251.*只.*待处理，不会生效/);
  assert.ok(nodes(ui.root).some((node) => String(node.props?.href) === '#trade-check-10-candidate-group'));
  assert.equal(ui.confirmations.length, 0);
  assert.equal(rebuildButton(ui.root).props.disabled, true);
  positionGuideButton(ui.root).props.onClick();
  await Vue.nextTick();
  assert.doesNotMatch(text(ui.root), /试算持仓 6000 股/);
  assert.deepEqual(ui.apiCalls, [...apiCallsBeforeOpen, 'previewSimTradingPositionRepair']);
  assert.doesNotMatch(text(ui.root), /确认程序验证的方案/);
  ui.close();
}

{
  const payload = report();
  const group = payload.groups[0];
  const plan = { group_id: 'c'.repeat(64), keep_trade_id: 600, excluded_trade_ids: [601], projected_quantity: 3000, cash_delta_by_currency: { CNY: '80915' }, settlement_flow_ids: [6010], fee_flow_ids: [6011] };
  const replayDetail = { buy_quantity: 6000, sell_quantity: 0, rows: [{ trade_id: 600, trade_no: 'PREVIEW-600', direction: 'BUY', quantity_delta: 6000, quantity_after: 6000 }] };
  const ui = harness({
    apiPreview: (id, data) => {
      assert.equal(id, 10);
      assert.deepEqual(data, { group_id: group.group_id, scan_token: payload.scan_token });
      return { status: 'READY', plan, replay_detail: replayDetail };
    },
    confirm: async () => {},
    apiConfirm: async () => ({ payload: report(false) }),
  });
  const scan = ui.state.checkTradeData(); ui.respond(payload); await scan; await Vue.nextTick();
  assert.match(text(ui.root), /查看回放累计明细/);
  await positionGuideButton(ui.root).props.onClick();
  await Vue.nextTick();
  assert.match(text(ui.root), /历史回放持仓逐笔累计.*PREVIEW-600/);
  assert.equal(ui.confirmations.length, 0);
  const button = nodes(ui.root).find((node) => node.tag === 'button' && text(node) === '确认程序验证的方案');
  assert.ok(button);
  await button.props.onClick();
  assert.equal(ui.confirmations.length, 1);
  const approved = ui.confirmations[0].data;
  assert.equal(approved.group_id, plan.group_id);
  assert.equal(approved.keep_trade_id, 600);
  assert.equal(approved.position_group_id, group.group_id);
  assert.equal(ui.rebuilds.length, 0);
  ui.close();
}

{
  const ui = harness();
  const payload = report();
  const group = payload.groups[0];
  const series = Array.from({ length: 22 }, (_, i) => ({
    trade_id: 700 + i, trade_no: `LEDGER-${700 + i}`, order_id: 900 + i, direction: 'BUY', fill_quantity: 300,
    status: i === 20 ? 'EXCLUDED' : i === 0 ? 'PROPOSED_SKIP' : 'COUNTED', quantity_before: i * 300,
    quantity_delta: i === 20 ? 0 : 300, quantity_after: (i === 20 ? i : i + 1) * 300,
  }));
  payload.position_analysis = { [group.group_id]: {
    buy_quantity: 6000, sell_quantity: 0, replay_quantity: 6000, classification: 'UNRESOLVED',
    first_mismatch: { group_id: group.group_id, trade_id: 721, order_id: 921 },
    exclusions: [], plans: [],
  } };
  payload.position_replay_details = { prefixes: { [group.group_id]: { series_id: 'instrument', row_count: 21 } }, series: { instrument: series } };
  const scan = ui.state.checkTradeData(); ui.respond(payload); await scan; await Vue.nextTick();
  const apiCalls = [...ui.apiCalls];
  const button = nodes(ui.root).find((node) => node.tag === 'button' && text(node).startsWith('查看回放累计明细'));
  assert.ok(button);
  button.props.onClick();
  await Vue.nextTick();
  assert.match(text(ui.root), /计入买入 6000 股 − 计入卖出 0 股 = 6000 股/);
  assert.match(text(ui.root), /LEDGER-720.*正式排除，不计入/);
  const replayTable = nodes(ui.root).find((node) => typeof node.props?.['row-class-name'] === 'function');
  assert.ok(replayTable);
  const rowClassName = replayTable.props['row-class-name'];
  assert.equal(rowClassName({ row: series[20] }), 'replay-excluded-row');
  assert.equal(rowClassName({ row: series[1] }), '');
  assert.equal(rowClassName({ row: series[0] }), '');
  assert.doesNotMatch(text(ui.root), /LEDGER-700|LEDGER-721/);
  const pagination = nodes(ui.root).find((node) => node.props?.['data-component'] === 'el-pagination' && node.props?.total === 21);
  assert.ok(pagination);
  pagination.props['onUpdate:currentPage'](1);
  await Vue.nextTick();
  assert.match(text(ui.root), /LEDGER-700/);
  assert.doesNotMatch(text(ui.root), /LEDGER-720|LEDGER-721/);
  assert.deepEqual(ui.apiCalls, apiCalls);
  await positionGuideButton(ui.root).props.onClick();
  await Vue.nextTick();
  assert.match(text(ui.root), /LEDGER-720.*正式排除，不计入/);
  assert.doesNotMatch(text(ui.root), /LEDGER-700|LEDGER-721/);
  ui.close();
}

{
  const ui = harness();
  const payload = report();
  const candidate = payload.groups[0];
  candidate.reason_code = 'DUPLICATE_ORDER_TRADE';
  candidate.candidates = [{ id: 511 }, { id: 512 }];
  candidate.evidence.pre_trade_snapshots = { 511: { quantity: 100 }, 512: { quantity: 60 } };
  const approvalId = 'c'.repeat(64);
  const records = [{ trade_id: 512, retained_trade_id: 511 }];
  payload.groups.push({ group_id: approvalId, reason_code: 'APPROVAL_INVALID', reason: '审批失效', blocking: true, resolvable: false, candidates: [], evidence: { config_key: 'profit_replay_pending_corrections' } });
  payload.approval_diagnostics = { [approvalId]: { records, current_trades: [{ id: 511 }, { id: 512 }] } };
  payload.pending_corrections = [{ group_id: candidate.group_id, keep_trade_id: 511, records }];
  payload.pending_audit = [{ batch_index: 0, group_id: candidate.group_id, status: 'INVALID', records }];
  payload.applied_corrections = records;
  payload.position_replay_details = {
    trade_prefixes: {
      511: { series_id: 'instrument', row_count: 1, buy_quantity: 100, sell_quantity: 0 },
      512: { series_id: 'instrument', row_count: 2, buy_quantity: 100, sell_quantity: 40 },
    },
    series: { instrument: [
      { trade_id: 510, trade_no: 'PRIOR-510', status: 'EXCLUDED', direction: 'BUY', fill_quantity: 120, fill_price: '20.250001', quantity_delta: 0 },
      { trade_id: 511, trade_no: 'PRIOR-511', status: 'COUNTED', direction: 'SELL', quantity_delta: -40 },
    ] },
  };
  const actions = [];
  ui.props.tradeCheckVisible = true;
  ui.props.editReplayTrade = async (row) => {
    actions.push(['edit', row.id, row.account_id, row.direction, row.fill_quantity, row.fill_price]);
    return false;
  };
  ui.props.reviewTradeDelete = async (row) => { actions.push(['delete', row.id, row.account_id]); };
  ui.props.toggleReplayInclusion = async (row) => { actions.push(['inclusion', row.id, row.account_id, row.profit_replay_included]); return false; };
  const scan = ui.state.checkTradeData(); ui.respond(payload); await scan; await Vue.nextTick();
  const before = [...ui.apiCalls];
  const viewers = nodes(ui.root).filter((node) => node.tag === 'section' && node.props.class === 'trade-check-replay-details');
  assert.equal(viewers.length, 6);
  for (const viewer of viewers) {
    const siblings = viewer.parent.children;
    const table = siblings.slice(siblings.indexOf(viewer) + 1).find((node) => node.tag);
    assert.ok(['el-table', 'el-radio-group'].includes(table?.props?.['data-component']));
    const button = nodes(viewer).find((node) => node.tag === 'button');
    assert.match(text(button), /查看回放累计明细/);
    button.props.onClick();
    await Vue.nextTick();
    const select = nodes(viewer).find((node) => node.tag === 'select');
    assert.ok(select);
    select.props.onChange({ target: { value: '511' } });
    await Vue.nextTick();
    assert.match(text(viewer), /PRIOR-510/);
    assert.doesNotMatch(text(viewer), /PRIOR-511/);
    select.props.onChange({ target: { value: '512' } });
    await Vue.nextTick();
    assert.match(text(viewer), /PRIOR-511/);
    assert.match(text(viewer), /100 股 − 计入卖出 40 股 = 60 股/);
    const buttons = nodes(viewer).filter((node) => node.tag === 'button');
    for (const [label, expected] of [
      ['编辑成交', ['edit', 510, 10, 'BUY', 120, '20.250001']],
      ['删除', ['delete', 510, 10]],
      ['恢复计入', ['inclusion', 510, 10, false]],
      ['设为不计入', ['inclusion', 511, 10, true]],
    ]) {
      const action = buttons.find((node) => text(node) === label);
      assert.ok(action, label);
      await action.props.onClick();
      await Vue.nextTick();
      assert.deepEqual(actions.at(-1), expected);
    }
  }
  assert.equal(actions.length, 24);
  assert.deepEqual(ui.apiCalls, before);
  ui.next();
  ui.props.editReplayTrade = async () => true;
  const savedButton = nodes(viewers.at(-1)).find((node) => node.tag === 'button' && text(node) === '编辑成交');
  savedButton.props.onClick();
  await Vue.nextTick();
  await Vue.nextTick();
  assert.deepEqual(ui.apiCalls, [...before, 'getSimTradingTradeDataCheck']);
  const refreshed = clone(payload);
  refreshed.position_replay_details.series.instrument[0].status = 'COUNTED';
  ui.respond(refreshed);
  await Vue.nextTick();
  await Vue.nextTick();
  await Vue.nextTick();
  assert.match(text(ui.root), /收起累计明细.*PRIOR-510/);
  ui.props.isSuperAdmin = false;
  ui.next();
  const readOnlyScan = ui.state.checkTradeData(); ui.respond(payload); await readOnlyScan;
  await Vue.nextTick();
  const readonlyViewer = nodes(ui.root).filter((node) => node.tag === 'section' && node.props.class === 'trade-check-replay-details').at(-1);
  nodes(readonlyViewer).find((node) => node.tag === 'button').props.onClick();
  await Vue.nextTick();
  assert.match(text(readonlyViewer), /操作/);
  assert.doesNotMatch(text(readonlyViewer), /编辑|删除|恢复计入|设为不计入/);
  ui.close();
}

{
  const ui = harness();
  await Vue.nextTick();
  ui.state.activePanelTab.value = 'rebuild';
  const taskId = 'a'.repeat(32);
  Object.assign(ui.state.rebuildTask, {
    task_id: taskId, status: 'failed',
    stock_items: [
      { trade_date: '2026-11-20', status: 'success', message: '股票阶段已完成' },
      { trade_date: '2026-11-23', status: 'failed', message: '股票阶段失败', failure_reason: '收盘价缺失：603757' },
    ],
  });
  await Vue.nextTick();
  const reasonColumn = componentNodes(ui.root, 'el-table-column').find((node) => node.props.label === '失败原因');
  assert.match(text(reasonColumn), /—.*收盘价缺失：603757/);
  const buttons = nodes(ui.root).filter((node) => node.tag === 'button' && text(node) === '从今日开始往后重试');
  assert.equal(buttons.length, 1);
  await buttons[0].props.onClick();
  assert.deepEqual(ui.rebuilds, [{ accountId: 10, data: {
    rebuild_mode: 'retry_forward', trade_date: '2026-11-23', retry_task_id: taskId,
  } }]);
  ui.close();
}

for (const mode of ['single', 'retry_forward']) {
  const taskId = 'c'.repeat(32);
  const retryId = 'd'.repeat(32);
  const day = '2026-11-23';
  const archive = {
    task_id: taskId, status: 'failed', rebuild_mode: 'all', account_id: 10,
    stock_items: [{ trade_date: day, status: 'failed', failure_reason: '归档：行情缺失' }],
    account_items: [{ trade_date: day, status: 'failed', message: '归档：账号阶段未完成' }],
  };
  const loaded = [];
  let merged = false;
  const ui = harness({
    apiLatestFullRebuild: async (accountId) => {
      loaded.push(accountId);
      return { status: 'success', payload: accountId === 10 ? clone(merged ? {
        ...archive, status: 'success',
        stock_items: [{ trade_date: day, status: 'success', message: '归档：股票阶段已更新' }],
        account_items: [{ trade_date: day, status: 'success', message: '归档：账号阶段已更新' }],
      } : archive) : null };
    },
    apiRebuild: async () => ({ status: 'success', payload: { task_id: retryId } }),
    apiRebuildProgress: async () => {
      merged = true;
      return { payload: { task_id: retryId, status: 'success', account_id: 10 } };
    },
  });
  await Vue.nextTick();
  assert.deepEqual(loaded, []);
  ui.state.activePanelTab.value = 'rebuild';
  ui.state.activeRebuildTab.value = 'all';
  ui.state.activeFullRebuildTab.value = 'latest';
  await Vue.nextTick();
  await Vue.nextTick();
  const results = () => nodes(ui.root).find((node) => node.props?.class === 'rebuild-task-panel');
  assert.deepEqual(loaded, [10]);
  assert.match(text(results()), /归档：行情缺失.*归档：账号阶段未完成/);
  assert.ok(nodes(results()).find((node) => node.tag === 'button' && text(node) === '重试'));
  const retryLabel = mode === 'single' ? '重试' : '从今日开始往后重试';
  const retry = nodes(results()).find((node) => node.tag === 'button' && text(node) === retryLabel);
  await retry.props.onClick();
  await Vue.nextTick();
  assert.deepEqual(ui.rebuilds, [{ accountId: 10, data: { rebuild_mode: mode, trade_date: day, retry_task_id: taskId, update_latest_record: true } }]);
  assert.equal(ui.state.activeFullRebuildTab.value, 'latest');
  assert.match(text(results()), /归档：股票阶段已更新.*归档：账号阶段已更新/);
  assert.match(text(results()), new RegExp(taskId));
  ui.props.accountId = 20;
  await Vue.nextTick();
  await Vue.nextTick();
  assert.deepEqual(loaded, [10, 10, 20]);
  assert.equal(results(), undefined);
  ui.close();
}

const h = harness(); // 核心回归：父页面同内容刷新不得丢弃响应。
await Vue.nextTick(); // 确保首次标签变化已完成。
let request = h.state.checkTradeData(); // 开始手动扫描。
h.props.trades = clone(h.props.trades); // 模拟15秒轮询的成交数组替换。
h.props.cashFlows = clone(h.props.cashFlows); // 模拟同内容流水数组替换。
assert.equal(h.state.tradeCheckLoading.value, true); // 同内容刷新不能取消在途扫描。
h.respond(report()); // 返回实际统一响应结构的阻断报告。
await request; // 等待真实事件处理器结束。
await Vue.nextTick(); // 渲染接收到的报告。
assert.equal(h.state.tradeCheckReport.value.blocking_count, 1); // 报告不能被错误版本校验丢弃。
assert.match(text(h.root), /大元泵业/); // 确认真正模板显示异常股票。
assert.match(text(h.root), /检查已完成，仍有 1 个阻断组/); // 显示具体禁用原因。
assert.equal(rebuildButton(h.root).props.disabled, true); // 有阻断仍不可绕过。
h.state.tradeCheckDrafts.example = { keep_trade_id: 511, reason: '已核对' }; // 模拟用户正在填写的组草稿。
h.props.trades = clone(h.props.trades); // 报告返回后的周期刷新同样不应清空。
h.props.cashFlows = clone(h.props.cashFlows); // 保留同内容的报告和草稿。
assert.equal(h.state.tradeCheckReport.value.blocking_count, 1); // 验证报告持续存在。
assert.equal(h.state.tradeCheckDrafts.example.reason, '已核对'); // 相同内容的轮询不能清掉人工输入。
h.props.trades[0].fill_quantity = 3000; // 真正经济字段变化必须立即失效。
assert.equal(h.state.tradeCheckReport.value, null); // 不能保留旧扫描许可。
assert.deepEqual(Object.keys(h.state.tradeCheckDrafts), []); // 来源变化仍必须清空陈旧草稿。
h.next(); // 使用下一次独立扫描。
request = h.state.checkTradeData(); // 手动重新扫描。
h.respond(report(false)); // 完整且无阻断报告允许全量生成。
await request; // 等待接收报告。
await Vue.nextTick(); // 更新按钮禁用状态。
assert.equal(rebuildButton(h.root).props.disabled, false); // 验证真实模板绑定解除禁用。
h.props.cashFlows[0].amount = '1'; // 资金变化同样作废许可。
assert.equal(h.state.tradeCheckReady.value, false); // 保持资金来源安全门禁。
h.next(); // 模拟扫描期间确有新增成交。
request = h.state.checkTradeData(); // 开始对当前来源扫描。
h.props.trades.push({ id: 512, fill_quantity: 2900 }); // 不只是数组替换，而是实际新增成交。
h.respond(report(false)); // 旧来源即使允许重建也必须丢弃。
await request; // 等待迟到响应结束。
assert.equal(h.state.tradeCheckReport.value, null); // 实际变更仍保留在途版本保护。
h.next(); // 再次模拟扫描期间切换账号。
request = h.state.checkTradeData(); // 固定原账号的请求版本。
h.props.accountId = 11; // 切换账号立即作废。
h.respond(report(false)); // 旧账号返回成功也不能放行新账号。
await request; // 等待旧请求结束。
assert.equal(h.state.tradeCheckReport.value, null); // 隔离迟到响应。
h.next(); // 检查失败路径。
request = h.state.checkTradeData(); // 当前账号主动检查。
h.fail(); // 注入网络失败。
await request; // 异常由组件捕获。
assert.deepEqual(h.errors, ['核查网络失败']); // 必须明确显示失败提示。
assert.equal(h.state.tradeCheckLoading.value, false); // 失败后释放忙态供重试。
h.next(); // 测试不完整报告不放行。
request = h.state.checkTradeData(); // 当前账号再次检查。
h.respond({ groups: [] }); // 缺少令牌和明确许可不得当作成功。
await request; // 错误由真实组件捕获。
assert.equal(h.state.tradeCheckReport.value, null); // 不保存不完整报告。
assert.match(h.errors[1], /核查报告不完整/); // 用户能看见字段契约错误。
h.next(); // 恢复完整扫描后验证标签切换。
request = h.state.checkTradeData(); // 主动扫描。
h.respond(report(false)); // 返回有效许可。
await request; // 等待报告接收。
h.state.activeRebuildTab.value = 'by-date'; // 切换模式仍必须失效全量报告。
assert.equal(h.state.tradeCheckReport.value, null); // 不取消原有标签失效规则。
h.state.activeRebuildTab.value = 'all'; // 回到全量模式。
h.next(); // 核验同委托重复全量成交的新证据能实际展示。
request = h.state.checkTradeData(); // 通过真实GET处理器接收报告。
const duplicateReport = report(); // 使用完整统一报告结构。
Object.assign(duplicateReport.groups[0], { reason_code: 'DUPLICATE_ORDER_TRADE', reason: '同委托重复全量成交', evidence: { order_id: 100, order_quantity: 2900, candidate_quantity: 8700, order_filled_quantity: 8700, trade_count: 3, quantity_difference: 5800, full_quantity_duplicates: true } }); // 模拟三笔各全量且累计量污染的后端报告。
h.respond(duplicateReport); // 不访问真实HTTP或生产审批。
await request; // 等待真实状态更新。
await Vue.nextTick(); // 渲染数量证据和调查门禁。
assert.match(text(h.root), /原始委托数量/); // 新字段不能仅存在于JSON中。
assert.match(text(h.root), /同委托成交记录数/); // 页面显示重复笔数。
assert.match(text(h.root), /成交合计减原始委托数量/); // 页面明确数量差额含义。
assert.match(text(h.root), /重复全量成交/); // 明确重复判定语义。
assert.equal(rebuildButton(h.root).props.disabled, true); // 识别重复仍不绕过资金归属调查。
h.props.accountType = 'QMT'; // 验证实盘不套用模拟门禁。
assert.equal(h.state.rebuildAllSubmitBlocked.value, false); // 无报告也不阻断原实盘流程。
h.close(); // 清理真实生命周期和轮询。

function fullFillReport(mode) { // 构造完整报告，新版同委托BUY与旧版并发SELL共用真实UI路径。
  const payload = report(); // 保留完整扫描令牌、阻断统计及响应通知。
  Object.assign(payload.groups[0], { reason_code: mode === 'legacy' ? 'CONCURRENT_DUPLICATE_SELL' : 'DUPLICATE_ORDER_TRADE', reason: mode === 'legacy' ? '相同并发前持仓产生重复超卖' : '同委托重复全量成交：每笔均等于原始委托数量，可人工保留任意一笔', resolvable: true, allowed_keep_trade_ids: mode === 'legacy' ? [101] : [101, 102, 103], retained_trade_id: 101 }); // 任意同委托成员可选，旧SELL仍仅最早者且均不预选。
  payload.groups[0].candidates = [103, 101, 102].map((id) => ({ id, trade_no: `TEST${id}`, order_id: mode === 'legacy' ? id + 100 : 100, stock_code: '603757', stock_name: '大元泵业', exchange_code: 'SH', direction: mode === 'legacy' ? 'SELL' : 'BUY', fill_quantity: 2900, fill_price: '10', net_amount: '29005', traded_time: `2026-11-23T00:00:0${id - 101}+00:00`, settlement_flow_ids: mode === 'legacy' ? [id + 1000] : [1100, 1101, 1102], fee_flow_ids: mode === 'legacy' ? [id + 2000] : [2100, 2101, 2102] })); // 非首行是最早者，新候选都包含必须保留的订单级流水。
  payload.groups[0].evidence = { order_id: 100, order_quantity: 2900, candidate_quantity: 8700, order_filled_quantity: 8700, trade_count: 3, quantity_difference: 5800, full_quantity_duplicates: true, excluded_trade_ids: [102, 103] }; // 排除成交范围来自后端，不由候选推算。
  if (mode !== 'legacy') Object.assign(payload.groups[0].evidence, { excluded_settlement_flow_ids: mode === 'empty' ? [] : [1101, 1102], excluded_fee_flow_ids: mode === 'empty' ? [] : [2101, 2102], cash_plan_notice: mode === 'empty' ? '全部资金流水保留，资金仍待调查；未纠正真实现金。' : '人工批准的订单级回放策略；不是逐成交资金归属证明，未纠正真实现金。' }); // 空列表与字段缺失具有不同语义。
  if (mode !== 'legacy') payload.groups[0].evidence.keep_plans = Object.fromEntries([101, 102, 103].map((id) => [String(id), { excluded_trade_ids: [101, 102, 103].filter((other) => other !== id), excluded_settlement_flow_ids: mode === 'empty' ? [] : [1100, 1101, 1102].filter((flow) => flow !== id + 999), excluded_fee_flow_ids: mode === 'empty' ? [] : [2100, 2101, 2102].filter((flow) => flow !== id + 1999), cash_plan_notice: `保留成交${id}的${mode}资金计划；未纠正真实现金。` }])); // 不同成员提供独立排除及流水计划，默认字段故意仍指向最早者。
  if (mode.startsWith('manual')) { // 新人工BUY及跨订单SELL使用实际后端的灵活evidence契约。
    Object.assign(payload.groups[0], { reason_code: mode === 'manual-sell' ? 'CONCURRENT_DUPLICATE_SELL' : 'DUPLICATE_ORDER_TRADE', reason: '疑似重复成交：可任选一笔人工保留，非自动证明' }); // 不能对人工SELL沿用旧最早限制。
    Object.assign(payload.groups[0].evidence, { manual_not_proven: true, correction_type: 'MANUAL_DUPLICATE_TRADE', version: 1, group_trade_ids: [101, 102, 103], related_reason_codes: ['POSITION_MISMATCH', 'CASH_FLOW_MISMATCH'] }); // 只表示人工线索，不自动解除现金或持仓调查。
    if (mode === 'manual-sell') payload.groups[0].candidates.forEach((row) => { row.direction = 'SELL'; row.order_id = row.id + 100; }); // 不同委托的人工SELL也允许所有白名单成员。
  } // 资金计划仍逐成员完整，不猜测或放宽。
  return payload; // 不模拟后端判断算法，仅固定其接口契约。
} // 旧SELL报告故意不提供新资金列表，验证兼容回退。

function componentNodes(root, name) { return nodes(root).filter((node) => node.props?.['data-component'] === name); } // 按真实渲染的组件外壳查找事件与列。
function confirmButton(root) { return componentNodes(root, 'el-button').find((node) => text(node).includes('确认本组保留与排除范围')); } // 定位实际绑定确认处理器的按钮。
function auditColumn(root, label) { // 限定审计表，避免候选关联ID或证据文本造成假阳性。
  const section = nodes(root).find((node) => node.tag === 'section' && text(node).includes('有效审批记录（手动状态优先）')); // 确认审计区确实已渲染。
  assert.ok(section, '刷新报告必须显示实际审批审计'); // 不仅检查响应式JSON。
  const column = componentNodes(section, 'el-table-column').find((node) => node.props.label === label); // 使用实际列标签。
  assert.ok(column, `缺少审计列：${label}`); // 提供明确回归失败信息。
  return text(column); // 文本来自真正模板的插槽或prop。
} // 不直接调用correctionFlowIds来代替渲染验证。

function backendFixture() { // 可选导出真实纯检查器报告，不使用数据库、服务运行时或生产来源。
  const backend = fileURLToPath(new URL('../../stock-python-fastapi/', import.meta.url)); // 仅定位相邻仓库源码。
  const python = fileURLToPath(new URL('../../stock-python-fastapi/.venv/Scripts/python.exe', import.meta.url)); // 使用已有Windows隔离环境，不安装或更改依赖。
  const program = `import ast, json, sys, os  # 只解析安全合成夹具并输出JSON。
from pathlib import Path  # 只读源码路径。
from datetime import datetime, timedelta  # 固定合成时序。
from decimal import Decimal  # 合成金额使用精确十进制。
from copy import deepcopy  # 检查原始合成来源保持不变。
def guard(event, args):  # 禁止网络、数据库、配置秘密及任何文件写入。
    if event in {'socket.connect', 'socket.bind', 'sqlite3.connect'}: raise RuntimeError('fixture forbids external IO')  # 无外部接口。
    if event == 'open' and ('.env' in str(args[0]) or any(value in str(args[1] or '') for value in ('w', 'a', '+')) or args[2] & (os.O_WRONLY | os.O_RDWR | os.O_CREAT | os.O_TRUNC)): raise RuntimeError('fixture forbids secrets and writes')  # 只允许源码及依赖读取。
sys.addaudithook(guard)  # 导入前建立安全边界。
root = Path(sys.argv[1])  # 固定相邻后端源码根。
sys.path.insert(0, str(root))  # -I忽略外部Python路径及环境初始化。
from app.services.trading.simulated_trade_data_check import inspect_trade_data, resolve_pending_trade_group, repair_trade_approval  # 实际纯核验与修复，不导入服务和数据库。
namespace = dict(datetime=datetime, timedelta=timedelta, Decimal=Decimal, deepcopy=deepcopy)  # 只提供夹具必要的标准库。
def load(path, names):  # 只执行安全数据工厂，不执行测试模块导入或conftest。
    tree = ast.parse((root / path).read_text(encoding='utf-8'))  # 读取源码而非复制算法。
    selected = [node for node in tree.body if isinstance(node, ast.FunctionDef) and node.name in names]  # 仅明确白名单工厂。
    assert {node.name for node in selected} == set(names)  # 缺失不能静默退化。
    for node in selected: node.decorator_list = []  # 去掉pytest注册，无测试框架初始化。
    exec(compile(ast.fix_missing_locations(ast.Module(body=selected, type_ignores=[])), path, 'exec'), namespace)  # 工厂仅产生内存字典。
load('tests/test_simulated_trade_data_check.py', {'trade', 'snapshot', 'settlement', 'history', 'add_mismatch'})  # 已证明SELL与前序BUY冲突合成来源。
rows, flows = namespace['history']()  # 不访问真实账号。
namespace['add_mismatch']((rows, flows))  # 增加真实人工BUY契约与POSITION阻断。
namespace['BASE'] = datetime(2026, 11, 2, 2)  # 人工SELL合成时间。
load('tests/test_manual_duplicate_replay_corrections.py', {'sources'})  # 无快照SELL且缺现金的合成来源。
extra, extra_flows, orders = namespace['sources'](cash=False, stock='600004.SH', offset=100)  # 明确缺资金，不猜测补齐。
rows.extend(extra); flows.extend(extra_flows)  # 同账号多原因多组真实混合报告。
before = deepcopy((rows, flows, orders))  # 捕获全部源。
result = inspect_trade_data(10, rows, flows, [], orders=orders)  # 实际报告及全部按成员计划。
old = [{'trade_id': 512}]  # 合成重叠坏旧审批，绝非生产配置。
old_bytes = json.dumps(old, ensure_ascii=False)  # 独立保存字节等值基线。
initial = inspect_trade_data(10, rows, flows, old, orders=orders)  # 新后端真实PENDING与旧APPROVAL_INVALID共存报告。
group = next(row for row in initial['groups'] if row['resolvable'])  # 完整当前组身份，不手造证据。
keep = group['allowed_keep_trade_ids'][-1]  # 人工选择允许的非默认成员。
reason = '实际纯内存待处理核实，旧审批原样保留'  # 明确合成审批边界。
pending = resolve_pending_trade_group(10, rows, flows, old, initial['scan_token'], group['group_id'], keep, reason, 'fixture-admin', orders=orders)  # 仅生成内存批次，不调用HTTP。
after = inspect_trade_data(10, rows, flows, old, orders=orders, pending_corrections=pending)  # 实际保存后的最新报告与审计。
assert json.dumps(old, ensure_ascii=False) == old_bytes and after['applied_corrections'] == []  # 旧审批不改、待处理不应用。
formal, remaining, formal_archive = repair_trade_approval(10, rows, flows, old, after['scan_token'], 'WITHDRAW_INVALID_FORMAL', '核实失效原审批后归档撤回', 'repair-admin', orders=orders, pending_corrections=pending)  # 只改内存审批值。
repair_ready = inspect_trade_data(10, rows, flows, formal, orders=orders, pending_corrections=remaining)  # 实际有效批次转正式能力。
repair_ready['approval_repairs'] = [formal_archive]  # 模拟服务原子归档后的响应。
formal, remaining, promoted_archive = repair_trade_approval(10, rows, flows, formal, repair_ready['scan_token'], 'PROMOTE_VALID_PENDING', '重新核对完整来源后转正式', 'promote-admin', orders=orders, pending_corrections=remaining, batch_index=0)  # 实际组合核验，不伪造指纹。
repair_after = inspect_trade_data(10, rows, flows, formal, orders=orders, pending_corrections=remaining)  # 剩余经济阻断不能被成功响应掩盖。
repair_after.update(pending_corrections=remaining, approval_repairs=[formal_archive, promoted_archive])  # 模拟服务明确返回空待处理及完整历史。
assert before == (rows, flows, orders)  # 零经济改写。
assert not any(name in sys.modules for name in ('app.database', 'sqlalchemy', 'app.services.trading.simulated_trading_service'))  # 禁止交易运行时及数据库初始化。
def display_json(value):  # 新展示映射包含原始datetime与Decimal，模拟响应模型已有序列化。
  if isinstance(value, datetime): return value.isoformat()  # 不额外转换时区，保留捕获时间。
  if isinstance(value, Decimal): return str(value)  # 保持精确金额字符串。
  raise TypeError('unsupported display value')  # 未知对象不得静默字符串化。
print(json.dumps(dict(mixed=result, initial=initial, after=after, repair_ready=repair_ready, repair_after=repair_after, group_id=group['group_id'], keep=keep, reason=reason), ensure_ascii=True, default=display_json))  # 唯一输出为实际纯核心的合成报告。
`; // Python每一行注明安全边界，只执行真实纯核心及合成工厂。
  return JSON.parse(execFileSync(python, ['-I', '-B', '-c', program, backend], { encoding: 'utf8', maxBuffer: 1024 * 1024 })); // -B禁止缓存写入，全部网络/数据库/文件写入被审计拒绝。
} // 已有隔离解释器时自动验证，显式参数要求执行；没有解释器仍可只运行前端契约测试。

async function assertMixedGroupForms(payload) { // 多个原因分区、同一分区多组及人工/完整/旧模式混合验证。
  const ui = harness(); // API全部安全替身。
  try { // 始终清理生产组件生命周期。
    await Vue.nextTick(); // 标签就绪。
    const scan = ui.state.checkTradeData(); // 接收真实报告契约。
    ui.respond(payload); // 不访问HTTP。
    await scan; // 完成报告接收。
    await Vue.nextTick(); // 使用真实生产模板渲染分组。
    const sections = ui.state.tradeCheckSections.value; // 取实际模板遍历的分区及组代理。
    const groups = sections.flatMap((section) => section.groups).filter((group) => group.resolvable); // 不通过手工报告引用代替模板分组。
    assert.ok(groups.length >= 3); // 多个独立人工组必须实际存在。
    assert.ok(sections.length >= 2); // 不能只测单个原因分区。
    for (const [index, group] of groups.entries()) { // 原因先填与单选先选交替，不能跨组串草稿。
      const article = nodes(ui.root).find((node) => node.tag === 'article' && text(node).includes(group.group_id)); // 定位实际组表单。
      const input = componentNodes(article, 'el-input').find((node) => node.props.type === 'textarea'); // 真实input更新事件。
      assert.ok(input); // 可确认组必须展示表单。
      const ids = group.allowed_keep_trade_ids; // 使用真实服务端白名单，不限制人工组最早。
      assert.deepEqual(componentNodes(article, 'el-radio').filter((node) => !node.props.disabled).map((node) => node.props.value).sort((a, b) => a - b), [...ids].sort((a, b) => a - b)); // 每个允许成员都真正可点击。
      const keep = ids.at(-1); // 特意选择非最早人工成员。
      const radio = componentNodes(article, 'el-radio').find((node) => node.props.value === keep); // 真实单选上下文。
      const reason = `独立组${index}人工核实`; // 每组专属原因。
      const enabled = Vue.computed(() => ui.state.canConfirmTradeGroup(group)); // 即时验证真实集中规则。
      assert.equal(enabled.value, false); // 两项未填写时禁止。
      if (index % 2) radio.props.onClick(); else input.props['onUpdate:modelValue'](reason); // 交替首次创建草稿路径。
      assert.equal(enabled.value, false); // 只有一项不能确认。
      if (index % 2) input.props['onUpdate:modelValue'](reason); else radio.props.onClick(); // 仅再填另一项，不重复编辑。
      assert.equal(enabled.value, true); // 立即满足真实computed，不等第二次改选或nextTick。
      assert.equal(ui.state.currentTradeCheckGroup(Vue.toRaw(group)), group); // 原始对象及代理规范到同一当前组。
      const equivalent = clone(group); // 非严格引用但完整内容相同的模板外壳。
      assert.equal(ui.state.canConfirmTradeGroup(equivalent), true); // 不再使用groups.includes误拒等价对象。
      const tampered = clone(group); // 只保留group_id而更改证据不得确认。
      tampered.evidence.changed_identity = true; // 完整身份确有变化。
      assert.equal(ui.state.canConfirmTradeGroup(tampered), false); // 组编号相同不构成有效身份。
      await Vue.nextTick(); // 正常渲染周期立即更新按钮。
      assert.equal(confirmButton(article).props.disabled, false); // 所有原因区实际按钮都启用。
      assert.equal(input.props.modelValue, reason); // plain文本绑定正确。
      assert.equal(componentNodes(article, 'el-radio-group')[0].props.modelValue, keep); // plain编号绑定正确。
      assert.match(text(article), /可逐组确认/); // 表单下方明确提示，不是黑箱禁用。
      for (const other of groups.slice(index + 1)) assert.equal(ui.state.tradeCheckDrafts[other.group_id], undefined); // 本组输入不能自动创建其他组草稿。
    } // 同一报告所有合法组独立有效。
    assert.equal(rebuildButton(ui.root).props.disabled, true); // 无关CASH/POSITION和未批准组仍阻止重建。
    const old = groups[0]; // 保存已登记当前版本的模板组。
    const oldEquivalent = clone(old); // 等价外壳也绑定旧版本。
    assert.equal(ui.state.canConfirmTradeGroup(oldEquivalent), true); // 记录它所属旧报告。
    ui.state.acceptTradeCheckReport(clone(payload)); // 相同报告内容重新接收也必须产生新版本。
    assert.equal(ui.state.currentTradeCheckGroup(old), null); // 旧代理不能复用新的来源许可。
    assert.equal(ui.state.currentTradeCheckGroup(oldEquivalent), null); // 旧等价对象同样不能越过版本安全。
    ui.state.setCheckReason(old, '陈旧表单'); // 即使强制调用旧输入处理器也不创建草稿。
    assert.deepEqual(Object.keys(ui.state.tradeCheckDrafts), []); // 新报告保持无预选无旧原因。
  } finally { ui.close(); } // 无定时器泄漏。
} // 覆盖模板组代理、完整身份及来源版本。

for (const order of ['input-first', 'radio-first']) { // 首次真实事件必须立即更新computed，不得用第二次改选掩盖首次原始对象写入。
  for (const negative of [true, false]) { // 原始语句负对照与修复后的真实生产组件并排验证。
    const ui = harness({ rawDraftNegativeControl: negative }); // 只在负对照恢复原始草稿创建语句。
    let stop; // 清理同步观察，避免测试状态泄漏。
    let stopEnabled; // 独立观察确认computed，不能因额外读取reason扩大依赖而掩盖短路缓存。
    try { // 不访问生产或审批API。
      await Vue.nextTick(); // 完成标签初始化。
      const scan = ui.state.checkTradeData(); // 通过真实报告接收入口。
      ui.respond(fullFillReport('manual-sell')); // 使用人工任意保留组。
      await scan; // 接收有效报告。
      await Vue.nextTick(); // 渲染实际表单。
      const group = ui.state.tradeCheckSections.value[0].groups[0]; // 使用实际模板原因分区中的组，而非复制报告引用。
      const cached = Vue.computed(() => ({ keep: ui.state.tradeCheckDrafts[group.group_id]?.keep_trade_id, reason: ui.state.tradeCheckDrafts[group.group_id]?.reason, enabled: ui.state.canConfirmTradeGroup(group) })); // 缓存真实草稿与验证的消费结果。
      stop = Vue.watchEffect(() => { void cached.value; }, { flush: 'sync' }); // 在创建草稿时就读取依赖，明确验证第一次写入是否经过代理。
      const enabledOnly = Vue.computed(() => ui.state.canConfirmTradeGroup(group)); // 按真实确认规则短路读取：未选择时不会跟踪reason。
      stopEnabled = Vue.watchEffect(() => { void enabledOnly.value; }, { flush: 'sync' }); // 创建默认草稿时缓存禁止确认的结果。
      const article = nodes(ui.root).find((node) => node.tag === 'article'); // 使用实际模板的表单事件。
      const input = componentNodes(article, 'el-input').find((node) => node.props.type === 'textarea'); // 真实输入modelValue事件。
      const radio = componentNodes(article, 'el-radio').find((node) => node.props.value === 102); // 人工SELL非最早成员。
      const first = () => order === 'input-first' ? input.props['onUpdate:modelValue']('首次核实原因') : radio.props.onClick(); // 两种首次创建草稿路径。
      const second = () => order === 'input-first' ? radio.props.onClick() : input.props['onUpdate:modelValue']('首次核实原因'); // 只执行另一项输入，不重新选择或额外编辑。
      first(); // 不等待nextTick，首次编辑必须立即更新computed。
      if (negative) assert.equal(order === 'input-first' ? cached.value.reason : cached.value.keep, order === 'input-first' ? '' : null); // 复现旧语句：原始草稿值已变，computed仍缓存创建时默认值。
      else assert.equal(order === 'input-first' ? cached.value.reason : cached.value.keep, order === 'input-first' ? '首次核实原因' : 102); // 修复后首次事件立即可见，不能依赖后续刷新。
      second(); // 完成单次选择和单次输入。
      if (negative && order === 'radio-first') { // 原始首次选中写入绕过代理，使确认computed仍只跟踪未选中状态。
        assert.equal(ui.state.canConfirmTradeGroup(group), true); // 直接读取实际两项值都有效，安全条件本身满足。
        assert.equal(enabledOnly.value, false); // 但短路computed仍缓存禁用；reason更新不触发它，复现必须重复改选才恢复的故障机制。
      } // 区分真实缺口与未满足安全条件，不能靠移除校验修复。
      if (!negative) { // 修复后的真实组件必须即刻具备确认资格。
        assert.deepEqual(cached.value, { keep: 102, reason: '首次核实原因', enabled: true }); // computed同步读取到完整有效草稿。
        assert.equal(enabledOnly.value, true); // 独立确认computed也立即启用，不被夹具额外依赖掩盖。
        assert.equal(Vue.isReactive(ui.state.checkDraft(group)), true); // 草稿返回值始终为Vue代理。
        await Vue.nextTick(); // 正常渲染周期后按钮立即启用。
        assert.equal(confirmButton(ui.root).props.disabled, false); // 不需要重复点击单选、第二次输入或重新扫描。
        assert.equal(input.props.modelValue, '首次核实原因'); // 实际输入组件收到plain文本而不是ref对象。
        assert.equal(componentNodes(article, 'el-radio-group')[0].props.modelValue, 102); // 实际组收到plain编号。
      } // 负对照只用于复现缺口，不作为通过条件。
    } finally { stop?.(); stopEnabled?.(); ui.close(); } // 清理所有响应式观察及生命周期。
  } // 两种事件顺序都验证原始缺口与修复。
} // 无额外选择、无隐式草稿预创建。

for (const mode of ['full', 'empty', 'legacy', 'manual-buy', 'manual-sell']) { // 覆盖同单、空资金、旧SELL及人工BUY/SELL完整审批链路。
  let dialog = deferred(); // 弹窗由测试明确批准或取消，绝不自动确认。
  const post = deferred(); // POST保持在途，便于验证重复提交保护。
  const ui = harness({ confirm: () => dialog.promise, apiConfirm: () => post.promise }); // 安全注入ElMessageBox与API，不接触生产。
  try { // 断言失败也清理组件生命周期。
    await Vue.nextTick(); // 完成标签初始化。
    const scan = ui.state.checkTradeData(); // 调用真实扫描处理器。
    ui.respond(fullFillReport(mode)); // 返回完整报告。
    await scan; // 等待报告接收。
    await Vue.nextTick(); // 真实模板渲染候选及证据。
    const group = ui.state.tradeCheckReport.value.groups[0]; // 必须使用当前响应式组引用通过真实成员校验。
    const evidence = nodes(ui.root).find((node) => node.tag === 'dl' && node.props.class === 'trade-check-evidence'); // 限定实际证据区。
    assert.ok(evidence); // 页面必须显示证据。
    assert.match(text(evidence), /本组拟排除成交 ID 102；103/); // 两个无效成交明确展示。
    if (mode !== 'legacy') { // 新版三项资金证据必须实际可见。
      const expected = mode === 'empty' ? '无（保留全部对应流水）' : '1101；1102'; // 空列表不能退回候选ID。
      assert.ok(text(evidence).includes(`本组拟排除结算流水 ID ${expected}`)); // 验证后端结算计划展示。
      assert.ok(text(evidence).includes(`本组拟排除费用流水 ID ${mode === 'empty' ? expected : '2101；2102'}`)); // 验证后端费用计划展示。
      assert.ok(text(evidence).includes(`资金回放处置说明 ${group.evidence.cash_plan_notice}`)); // 资金仍待调查的通知不能丢失。
    } // 旧报告无新版字段是兼容条件，不应被当成空计划。
    const article = nodes(ui.root).find((node) => node.tag === 'article' && node.props.class === 'trade-check-group'); // 限定当前异常组，不混入补全模式单选按钮。
    assert.ok(article); // 可解决组必须真正渲染。
    const radios = componentNodes(article, 'el-radio'); // 获取真实每个候选行的绑定。
    assert.deepEqual(radios.map((node) => node.props.value), [103, 101, 102]); // 安装版支持value，不使用弃用的label作值。
    assert.ok(radios.every((node) => node.props.modelValue == null)); // 后端retained_trade_id和白名单均不得触发预选。
    assert.deepEqual(radios.map((node) => Boolean(node.props.disabled)), mode === 'legacy' ? [true, false, true] : [false, false, false]); // 新组全部成员可选，旧SELL保持最早白名单。
    assert.equal(confirmButton(ui.root).props.disabled, true); // 未选择且无原因禁止确认。
    await ui.state.confirmTradeGroup(group); // 方法自身同样必须守卫，不能绕过禁用按钮。
    assert.equal(ui.dialogs.length, 0); // 未输入时不可弹窗。
    componentNodes(article, 'el-radio-group')[0].props['onUpdate:modelValue'](999); // 故意注入组非法更新事件验证业务成员守卫。
    assert.equal(ui.state.tradeCheckDrafts[group.group_id]?.keep_trade_id, undefined); // 非法选项不能创建选择。
    radios[1].props.onClick(); // 点击实际单选外壳，经组emit及真实模板绑定选择。
    const input = componentNodes(ui.root, 'el-input').find((node) => node.props.type === 'textarea'); // 定位真实必填原因输入。
    assert.ok(input); // 可解决组必须显示原因表单。
    const reasonItem = componentNodes(ui.root, 'el-form-item').find((node) => node.props.label === '人工核实原因'); // 验证实际模板必填标识。
    assert.ok(reasonItem.props.required === '' || reasonItem.props.required === true); // 支持模板静态布尔属性透传。
    input.props['onUpdate:modelValue']('   '); // 空白原因仍不满足确认条件。
    await Vue.nextTick(); // 更新实际按钮状态。
    assert.equal(confirmButton(ui.root).props.disabled, true); // 已选最早者也必须填写有效原因。
    await ui.state.confirmTradeGroup(group); // 空白不能绕过实际处理器。
    assert.equal(ui.dialogs.length, 0); // 无有效原因不弹窗。
    const reason = `人工核对${mode}成交及资金凭证`; // 每组独立的人工说明。
    input.props['onUpdate:modelValue'](`  ${reason}  `); // 使用真实更新事件，提交应裁剪空白。
    await Vue.nextTick(); // 更新确认按钮。
    const keepId = mode === 'legacy' ? 101 : 102; // 最后选择非最早成交，确保不会提交默认保留值。
    for (const choice of mode === 'legacy' ? [101, 101] : [103, 101, 102, 103, 102]) { // 多次往返并重选，不能首次选中后失去更新。
      componentNodes(article, 'el-radio').find((node) => node.props.value === choice).props.onClick(); // 点击通过实际组上下文触发真实模板update:modelValue。
      await Vue.nextTick(); // 刷新模型与证据显示。
      assert.equal(ui.state.tradeCheckDrafts[group.group_id].keep_trade_id, choice); // 草稿必须跟随每次选择。
      assert.ok(componentNodes(article, 'el-radio').every((node) => node.props.modelValue === choice && node.props.checked === (node.props.value === choice))); // 所有候选共享组模型且仅当前项选中。
      assert.equal(componentNodes(article, 'el-radio-group')[0].props.modelValue, choice); // 真实组绑定同步，不只是草稿改变。
      assert.equal(input.props.modelValue, `  ${reason}  `); // 实际modelValue属性显示原始输入，改选不得清掉原因或裁剪内容。
      if (mode !== 'legacy') { // 展示不能继续使用最早默认计划。
        const plan = group.evidence.keep_plans[String(choice)]; // 当前服务端计划。
        assert.ok(text(evidence).includes(`本组拟排除成交 ID ${plan.excluded_trade_ids.join('；')}`)); // 排除成交随选择变化。
        assert.ok(text(evidence).includes(`本组拟排除结算流水 ID ${plan.excluded_settlement_flow_ids.join('；') || '无（保留全部对应流水）'}`)); // 结算范围随当前计划变化。
        assert.ok(text(evidence).includes(`本组拟排除费用流水 ID ${plan.excluded_fee_flow_ids.join('；') || '无（保留全部对应流水）'}`)); // 费用范围独立变化。
        assert.ok(text(evidence).includes(`资金回放处置说明 ${plan.cash_plan_notice}`)); // 资金通知必须匹配当前成员。
      } // 旧报告仍兼容最早默认证据。
    } // 最终选择保持到真正确认。
    const selectedPlan = mode === 'legacy' ? group.evidence : group.evidence.keep_plans[String(keepId)]; // 后续弹窗及审计均使用最后选择。
    assert.equal(confirmButton(ui.root).props.disabled, false); // 明确选择及原因后才可确认。
    for (const cancellation of ['cancel', 'close']) { // 取消按钮及关闭弹窗都不审批且可再次操作。
      const cancelled = confirmButton(ui.root).props.onClick(); // 点击真实绑定的确认方法。
      dialog.reject(cancellation); // 安全模拟用户主动放弃。
      await cancelled; // 真实catch/finally应保留报告并解锁。
      assert.equal(ui.confirmations.length, 0); // 取消绝不触发POST。
      assert.equal(ui.state.tradeCheckReport.value.groups[0], group); // 取消不得清空现有核查报告。
      assert.equal(ui.state.tradeCheckConfirming.value, ''); // 取消解除独占锁。
      assert.equal(ui.state.tradeCheckDrafts[group.group_id].reason.trim(), reason); // 取消仍保留人工草稿。
      dialog = deferred(); // 下一次弹窗独立控制。
      await Vue.nextTick(); // 恢复实际按钮状态。
    } // 此时仍未提交任何API。
    const confirmed = confirmButton(ui.root).props.onClick(); // 点击真实确认事件，进入待审批弹窗。
    const [message, title, options] = ui.dialogs.at(-1); // 捕获实际方法生成的完整文本。
    assert.equal(title, '逐组人工回放审批'); // 二次确认不能静默省略。
    assert.equal(options.closeOnClickModal, false); // 安全弹窗不支持误点遮罩批准。
    assert.ok(message.includes(`保留成交 ID：${keepId}\n本组拟人工批准排除成交 ID：${selectedPlan.excluded_trade_ids.join('、')}`)); // 批准最后选择而非最早默认范围，不标称自动证明无效。
    if (mode.startsWith('manual')) assert.match(message, /疑似重复，仅为人工判断，非自动证明成交无效/); // 人工组的弹窗不能夸大自动证据。
    const settlement = mode === 'legacy' ? '1103、1102' : mode === 'empty' ? '无（全部结算流水保留）' : selectedPlan.excluded_settlement_flow_ids.join('、'); // 旧版保留原候选顺序，新版采用所选列表。
    const fee = mode === 'legacy' ? '2103、2102' : mode === 'empty' ? '无（全部费用流水保留）' : selectedPlan.excluded_fee_flow_ids.join('、'); // 两类计划独立验证。
    assert.ok(message.includes(`排除结算流水 ID：${settlement}\n排除费用流水 ID：${fee}\n`)); // 不得把订单级候选的保留流水一并排除。
    assert.ok(message.includes(`资金处置说明：${selectedPlan.cash_plan_notice || '仅排除已证明对应的结算及费用流水。'}`)); // 新版所选资金通知及旧默认语义必须保留。
    assert.ok(message.includes(`核实原因：${reason}\n`)); // 弹窗原因与提交的裁剪后原因一致。
    assert.match(message, /真实现金余额与持仓不变/); // 回放审批不能声称修改真实资金。
    assert.equal(ui.state.tradeCheckConfirming.value, group.group_id); // 弹窗打开之前即占用审批锁。
    await ui.state.confirmTradeGroup(group); // 重复点击实际方法不得再开弹窗。
    assert.equal(ui.dialogs.length, 3); // 两次主动取消加一次真正审批，仅三个弹窗。
    ui.state.selectKeepTrade(group, 101); // 忙态也不能修改草稿。
    await Vue.nextTick(); // 更新单选按钮禁用绑定。
    assert.ok(componentNodes(article, 'el-radio').every((node) => node.props.disabled)); // 弹窗期间所有候选禁用。
    componentNodes(article, 'el-radio-group')[0].props['onUpdate:modelValue'](103); // 即使强制触发组更新也不能改选。
    assert.equal(ui.state.tradeCheckDrafts[group.group_id].keep_trade_id, keepId); // 固定最终选择不受忙态改选影响。
    ui.state.setCheckReason(group, '忙态修改不应生效'); // 真实输入处理器保护固定请求原因。
    assert.equal(ui.state.tradeCheckDrafts[group.group_id].reason.trim(), reason); // 弹窗期间草稿保持不变。
    dialog.resolve(); // 明确模拟用户批准当前范围。
    await Vue.nextTick(); // 推进实际await弹窗后的API请求。
    assert.deepEqual(ui.confirmations, [{ accountId: 10, data: { scan_token: 'a'.repeat(64), group_id: group.group_id, keep_trade_id: keepId, reason } }]); // 精确四字段并提交最后选择，不发送资金计划等额外字段。
    await ui.state.confirmTradeGroup(group); // API在途时同样不能重复审批。
    assert.equal(ui.confirmations.length, 1); // 整组只发起一次POST。
    const refreshed = report(mode === 'empty'); // 仅排除成交仍留下独立阻断，其余场景允许重建。
    refreshed.scan_token = 'c'.repeat(64); // 保存审批后服务端返回新的来源版本。
    if (mode === 'empty') Object.assign(refreshed.groups[0], { group_id: 'd'.repeat(64), reason_code: 'CASH_FLOW_MISMATCH', reason: '资金仍待调查' }); // 不自动解除现金调查门禁。
    refreshed.applied_corrections = [102, 103].map((trade_id, index) => ({ version: mode === 'legacy' ? 2 : 1, ...(mode === 'legacy' ? {} : { correction_type: 'SAME_ORDER_FULL_FILL', excluded_settlement_flow_ids: mode === 'full' && !index ? [1101, 1102] : [], excluded_fee_flow_ids: mode === 'full' && !index ? [2101, 2102] : [], retained_settlement_flow_ids: mode === 'full' ? [1100] : [], retained_fee_flow_ids: mode === 'full' ? [2100] : [] }), trade_id, retained_trade_id: 101, trade_no: `TEST${trade_id}`, order_id: mode === 'legacy' ? trade_id + 100 : 100, settlement_flow_id: mode === 'legacy' ? trade_id + 1000 : null, fee_flow_id: mode === 'legacy' ? trade_id + 2000 : null, cash_plan_notice: group.evidence.cash_plan_notice || '仅排除已证明对应的结算及费用流水。', reason, confirmed_by: 'test-admin', confirmed_at: '2026-11-23T00:10:00+00:00', source_fingerprint: 'e'.repeat(64) })); // 新版首条独占组级列表，其余记录空列表，旧版仍使用单值流水。
    if (mode !== 'legacy') refreshed.applied_corrections.forEach((record, index) => { record.trade_id = selectedPlan.excluded_trade_ids[index]; record.trade_no = `TEST${record.trade_id}`; record.retained_trade_id = keepId; record.excluded_settlement_flow_ids = index ? [] : selectedPlan.excluded_settlement_flow_ids; record.excluded_fee_flow_ids = index ? [] : selectedPlan.excluded_fee_flow_ids; record.retained_settlement_flow_ids = mode === 'full' ? [keepId + 999] : []; record.retained_fee_flow_ids = mode === 'full' ? [keepId + 1999] : []; record.cash_plan_notice = selectedPlan.cash_plan_notice; }); // 模拟完整刷新必须反映最终保留项与对应资金计划。
    post.resolve({ status: 'success', success: true, code: 200, message: '审批已保存', payload: clone(refreshed) }); // 返回完整最新报告而不是空payload。
    await confirmed; // 等待真实POST接收和acceptTradeCheckReport执行。
    await Vue.nextTick(); // 实际渲染审批审计及新门禁状态。
    assert.deepEqual(clone(ui.state.tradeCheckReport.value), refreshed); // 保留版本化审批及新令牌，直接采用完整后端报告。
    assert.deepEqual(Object.keys(ui.state.tradeCheckDrafts), []); // 刷新成功清空所有旧组草稿。
    assert.equal(ui.state.tradeCheckConfirming.value, ''); // 新报告释放审批锁。
    assert.equal(rebuildButton(ui.root).props.disabled, mode === 'empty'); // 资金仍待调查时审批成功也不能放行重建。
    assert.ok(auditColumn(ui.root, '排除成交 ID').includes(selectedPlan.excluded_trade_ids.join(' '))); // 真正审计表显示最后选择对应的两条排除记录。
    assert.ok(auditColumn(ui.root, '保留成交 ID').includes(`${keepId} ${keepId}`)); // 刷新后的审计保留项与提交一致。
    const settlementAudit = auditColumn(ui.root, '排除结算流水 ID'); // 不能靠候选表中的ID通过测试。
    const feeAudit = auditColumn(ui.root, '排除费用流水 ID'); // 两类审计列独立检查。
    if (mode !== 'empty' && mode !== 'legacy') { // 新版及人工单值为null，实际列必须使用列表。
      assert.ok(settlementAudit.includes(`${selectedPlan.excluded_settlement_flow_ids.join('、')} 无（流水保留）`)); // 首条当前组级排除及次条空列表实际可见。
      assert.ok(feeAudit.includes(`${selectedPlan.excluded_fee_flow_ids.join('、')} 无（流水保留）`)); // 费用同样使用当前列表，不发明单值归属。
      assert.ok(!settlementAudit.includes(String(keepId + 999))); // 不能展示保留结算为排除项。
      assert.ok(!feeAudit.includes(String(keepId + 1999))); // 不能展示保留费用为排除项。
    } else if (mode === 'empty') { // 即使候选带大量流水ID，空资金计划仍显示全保留。
      assert.equal(settlementAudit.split('无（流水保留）').length - 1, 2); // 两条审批都明确未排除结算。
      assert.equal(feeAudit.split('无（流水保留）').length - 1, 2); // 两条审批都明确未排除费用。
      assert.doesNotMatch(settlementAudit, /110[012]/); // 不回退到候选关联ID。
      assert.doesNotMatch(feeAudit, /210[012]/); // 不回退到候选关联ID。
    } else { // 旧版SELL单值审计仍可实际渲染。
      assert.match(settlementAudit, /1102 1103/); // 保留旧单值结算兼容。
      assert.match(feeAudit, /2102 2103/); // 保留旧单值费用兼容。
    } // 三类场景全部验证真实列模板。
    assert.ok(auditColumn(ui.root, '资金回放处置说明').includes(refreshed.applied_corrections[0].cash_plan_notice)); // 资金通知必须出现在审计prop列，而非只存于状态。
    assert.deepEqual(ui.errors, []); // 主动取消及成功审批均不误报失败。
    await ui.state.confirmTradeGroup(group); // 已刷新后旧组引用不得再次提交。
    assert.equal(ui.confirmations.length, 1); // 不重复批准失效组。
  } finally { ui.close(); } // 清理真实生命周期，不残留轮询。
} // 完整保留原测试并增加实际审批链路回归。

for (const kind of ['full', 'manual-buy', 'manual-sell']) { // 新版和人工BUY/SELL使用完全相同的计划安全校验。
for (const invalid of ['missing-map', 'missing', 'null-map', 'array-map', 'null-plan', 'missing-settlement', 'missing-fee', 'missing-notice', 'kept-excluded', 'nonmember-excluded', 'incomplete-excluded', 'invalid-flow', 'invalid-keep', 'nonmember-keep', 'legacy-other']) { // 防止默认最早计划、非法成员或不完整计划绕过确认。
  const ui = harness(); // 默认弹窗取消，所有非法场景都不得触发弹窗或API。
  try { // 始终清理真实生命周期。
    await Vue.nextTick(); // 初始化标签。
    const payload = fullFillReport(invalid === 'legacy-other' ? 'legacy' : kind); // 保留合法最早默认字段作为错误回退诱饵。
    const source = payload.groups[0]; // 修改报告而非复制业务逻辑。
    const plan = source.evidence.keep_plans?.['102']; // 故意破坏非最早成员计划。
    if (invalid === 'missing-map') delete source.evidence.keep_plans; // 新版和人工组必须有映射，不得冒充历史SELL借用默认范围。
    if (invalid === 'missing') delete source.evidence.keep_plans['102']; // 缺当前键不得使用默认字段。
    if (invalid === 'null-map') source.evidence.keep_plans = null; // 字段存在但非法不是旧报告。
    if (invalid === 'array-map') source.evidence.keep_plans = []; // 数组不能冒充计划映射。
    if (invalid === 'null-plan') source.evidence.keep_plans['102'] = null; // 当前计划为空无效。
    if (invalid === 'missing-settlement') delete plan.excluded_settlement_flow_ids; // 不能从候选流水推算缺字段。
    if (invalid === 'missing-fee') delete plan.excluded_fee_flow_ids; // 费用缺失不得借用最早默认。
    if (invalid === 'missing-notice') delete plan.cash_plan_notice; // 通知缺失同样不是完整计划。
    if (invalid === 'kept-excluded') plan.excluded_trade_ids = [101, 102]; // 不允许排除当前保留者。
    if (invalid === 'nonmember-excluded') plan.excluded_trade_ids = [101, 999]; // 排除范围不得越界。
    if (invalid === 'incomplete-excluded') plan.excluded_trade_ids = [101]; // 同委托完整重复组不能遗漏其他成员。
    if (invalid === 'invalid-flow') plan.excluded_fee_flow_ids = [-1]; // 资金编号必须有效。
    if (invalid === 'nonmember-keep') source.allowed_keep_trade_ids.push(999); // 白名单仍不能突破真实成员范围。
    const scan = ui.state.checkTradeData(); // 接收完整响应契约。
    ui.respond(payload); // 不请求后端。
    await scan; // 等待真实报告接收。
    const group = ui.state.tradeCheckReport.value.groups[0]; // 使用当前真实组引用。
    ui.state.setCheckReason(group, '已核实，但计划非法不得审批'); // 有效原因不能绕过计划检查。
    const choice = invalid === 'invalid-keep' ? '102' : invalid === 'nonmember-keep' ? 999 : 102; // 字符串编号、非成员及旧SELL非最早都无效。
    ui.state.selectKeepTrade(group, choice); // 合法成员即使计划缺失可选，但确认应禁用。
    if (['invalid-keep', 'nonmember-keep', 'legacy-other'].includes(invalid)) { // 验证事件守卫拒绝非法保留。
      assert.equal(ui.state.tradeCheckDrafts[group.group_id].keep_trade_id, null); // 不能创建非法选择。
      ui.state.tradeCheckDrafts[group.group_id].keep_trade_id = choice; // 直接篡改草稿也不能绕过方法守卫。
    } else { // 合法成员选择缺计划不能静默使用默认。
      assert.equal(ui.state.tradeCheckDrafts[group.group_id].keep_trade_id, 102); // 当前选择确实不是默认101。
      await Vue.nextTick(); // 渲染无效计划说明。
      const evidence = nodes(ui.root).find((node) => node.tag === 'dl' && node.props.class === 'trade-check-evidence'); // 检查实际证据展示。
      assert.match(text(evidence), /所选保留成交缺少有效处置计划/); // 明确需要重新检查。
      assert.doesNotMatch(text(evidence), /本组拟排除成交 ID|本组拟排除结算流水 ID|本组拟排除费用流水 ID|资金回放处置说明/); // 不显示陈旧最早计划或关联推算范围。
    } // 所有坏计划都保持阻断。
    await Vue.nextTick(); // 刷新真实按钮禁用状态。
    assert.equal(confirmButton(ui.root).props.disabled, true, invalid); // UI不能确认。
    assert.equal(ui.state.canConfirmTradeGroup(group), false, invalid); // 方法安全条件同样失败。
    assert.ok(ui.state.validateTradeGroupConfirmation(group).message, invalid); // 所有失败都有具体可读原因，禁止黑箱disabled。
    const article = nodes(ui.root).find((node) => node.tag === 'article'); // 检查表单下方实际渲染原因。
    assert.ok(text(article).includes(ui.state.validateTradeGroupConfirmation(group).message), invalid); // 集中校验与UI展示一致。
    await ui.state.confirmTradeGroup(group); // 强制调用不能绕过禁用按钮。
    assert.equal(ui.dialogs.length, 0, invalid); // 非法计划不得弹窗。
    assert.equal(ui.confirmations.length, 0, invalid); // 更不得提交四字段请求。
  } finally { ui.close(); } // 不残留轮询。
} // 字段存在但计划缺失始终失败关闭。
} // 人工与全量组均不自动猜测资金。

const mixed = report(); // 组合多原因、多组及新旧模式，全部纯前端契约夹具。
mixed.groups = ['manual-buy', 'full', 'manual-sell', 'legacy'].map((mode, index) => ({ ...fullFillReport(mode).groups[0], group_id: String(index + 1).repeat(64) })); // 同一原因分区也有多个不同模式的组，不依赖严格引用。
mixed.groups.push({ ...report().groups[0], group_id: '9'.repeat(64) }, { ...report().groups[0], group_id: '8'.repeat(64), reason_code: 'CASH_FLOW_MISMATCH', reason: '独立现金待调查' }); // 不相关现金和持仓只能阻断重建，不妨碍合法逐组确认。
mixed.blocking_count = mixed.groups.length; // 仍为完整阻断报告。
await assertMixedGroupForms(mixed); // 实际生产模板的所有原因分区按钮必须正确启用。
const backendFixtureAvailable = existsSync(fileURLToPath(new URL('../../stock-python-fastapi/.venv/Scripts/python.exe', import.meta.url))); // 不安装依赖、不读取任何连接配置。
let actualPendingFixture; // 保存真实新报告用于同一UI回归，不与合成前端审批混用。
if (backendFixtureAvailable || process.argv.includes('--backend-fixture')) { // 已有解释器时普通npm测试也覆盖实际新报告。
  const actual = backendFixture(); // Python仅合成来源纯内存导出。
  assert.ok(actual.mixed.groups.some((group) => group.reason_code === 'POSITION_MISMATCH')); // 保留真实持仓阻断。
  assert.ok(actual.mixed.groups.some((group) => group.reason_code === 'CASH_FLOW_MISMATCH')); // 保留缺现金阻断。
  assert.ok(actual.mixed.groups.filter((group) => group.evidence?.manual_not_proven).length >= 3); // 包含多个实际人工BUY/SELL组。
  await assertMixedGroupForms(actual.mixed); // 后端实际组字段和模板代理均走同一前端回归。
  actualPendingFixture = actual; // 后续直接通过真实事件验证PENDING及实际审计。
} // 无网络、数据库、配置秘密或文件写入。

for (const busy of ['tradeCheckLoading', 'tradeCheckConfirming', 'rebuildLoading', 'rebuildAllConfirming', 'rebuildTaskRunning', 'APPROVAL_INVALID']) { // 每个真实忙态标志和失效审批单独验证，绝不整体移除安全门禁。
  const ui = harness(); // 无生产请求。
  try { // 独立组件避免状态残留。
    await Vue.nextTick(); // 完成初始化。
    const scan = ui.state.checkTradeData(); // 接收合法人工组。
    ui.respond(fullFillReport('manual-sell')); // 允许非最早成员。
    await scan; // 报告就绪。
    const group = ui.state.tradeCheckSections.value[0].groups[0]; // 使用真实分区组。
    ui.state.setCheckReason(group, '人工完整核实'); // 有效原因。
    ui.state.selectKeepTrade(group, 102); // 有效计划。
    assert.equal(ui.state.canConfirmTradeGroup(group), true); // 初始合法。
    if (busy === 'APPROVAL_INVALID') ui.state.tradeCheckReport.value.groups.push({ ...report().groups[0], group_id: 'f'.repeat(64), reason_code: 'APPROVAL_INVALID' }); // 未提供显式PENDING的旧报告仍全局禁止，保留历史失败关闭回退。
    else if (busy === 'rebuildTaskRunning') ui.state.rebuildTask.status = 'running'; // 使用真实任务状态计算忙态。
    else ui.state[busy].value = busy === 'tradeCheckConfirming' ? 'other-group' : true; // 激活每个实际互斥标志。
    assert.equal(ui.state.canConfirmTradeGroup(group), false, busy); // 按钮和方法统一禁止。
    assert.match(ui.state.validateTradeGroupConfirmation(group).message, busy === 'APPROVAL_INVALID' ? /APPROVAL_INVALID/ : /正在/); // 展示具体忙态或审批原因。
    await Vue.nextTick(); // 生产模板更新。
    assert.equal(confirmButton(ui.root).props.disabled, true, busy); // 实际按钮禁止。
    await ui.state.confirmTradeGroup(group); // 强制调用也不能绕过。
    assert.equal(ui.dialogs.length, 0, busy); // 不开确认弹窗或POST。
  } finally { ui.close(); } // 清理互斥状态。
} // 仅去除错误响应式/引用拒绝，不删除任何真实安全条件。

for (const change of ['source', 'plan', 'draft']) { // 二次弹窗期间来源、计划或草稿变更仍必须禁止提交。
  const dialog = deferred(); // 测试明确推进审批。
  const ui = harness({ confirm: () => dialog.promise }); // 未配置POST，任何错误提交立即失败。
  try { // 生命周期保证清理。
    await Vue.nextTick(); // 标签初始化。
    const scan = ui.state.checkTradeData(); // 接收有效人工报告。
    ui.respond(fullFillReport('manual-sell')); // 完整成员计划。
    await scan; // 报告就绪。
    const group = ui.state.tradeCheckSections.value[0].groups[0]; // 真实模板组。
    ui.state.setCheckReason(group, '核实当前范围'); // 明确原因。
    ui.state.selectKeepTrade(group, 102); // 非最早成员。
    const approval = ui.state.confirmTradeGroup(group); // 进入真实二次弹窗。
    assert.equal(ui.dialogs.length, 1); // 只一个明确人工弹窗。
    if (change === 'source') ui.props.trades[0].fill_quantity += 100; // 真正来源变更立即作废报告及版本。
    if (change === 'plan') group.evidence.keep_plans['102'].cash_plan_notice += '变更'; // 计划有效但内容变化，也不能批准旧弹窗。
    if (change === 'draft') ui.state.tradeCheckDrafts[group.group_id].reason = '另一原因'; // 直接篡改不能突破弹窗固定值守卫。
    dialog.resolve(); // 测试显式批准原弹窗。
    await approval; // 实际处理器重新验证版本及内容。
    assert.equal(ui.confirmations.length, 0, change); // 全部变化均不提交旧四字段。
    assert.equal(ui.state.tradeCheckConfirming.value, ''); // 安全释放旧锁供重新检查。
  } finally { ui.close(); } // 无后台服务或生产写入。
} // 新集中验证的本组锁例外仅用于弹窗后复核，不放松版本和内容安全。

function pendingReport() { // 前端契约夹具保留三个独立表单及旧审批失效，不模拟后端证明算法。
  const payload = clone(mixed); // 沿用完整成员及计划安全契约。
  payload.groups.forEach((group) => { if (group.resolvable) group.confirmation_mode = 'PENDING'; }); // 只有服务端显式PENDING可例外确认。
  payload.groups.push({ ...report().groups[0], group_id: 'f'.repeat(64), reason_code: 'APPROVAL_INVALID', reason: '旧审批失效，原冲突保留', evidence: { config_key: 'profit_replay_corrections', error: '旧审批格式错误' } }); // 旧配置与当前候选分别展示。
  payload.pending_corrections = []; payload.pending_audit = []; payload.confirmed_group_ids = []; // 与HTTP模型默认字段一致。
  payload.blocking_count = payload.groups.length; // 全局仍不可重建。
  return payload; // 从不把旧失效审批合并进新计划。
} // 确认后只使用新报告更新状态。

function pendingAfter(payload, group, keep, reason) { // 仅用于前端协议测试的完整POST响应，不调用后端或数据库。
  const after = clone(payload); // 所有其他组保持完整内容身份。
  after.scan_token = 'c'.repeat(64); // 待处理审批改变服务端令牌。
  Object.assign(after.groups.find((item) => item.group_id === group.group_id), { confirmed: true, confirmation_status: 'PENDING', resolvable: false }); // 原异常仍阻断，但组不可重复。
  const plan = group.evidence.keep_plans?.[String(keep)] || group.evidence; // 使用所选完整资金与成员计划。
  const records = plan.excluded_trade_ids.map((trade_id, index) => ({ trade_id, retained_trade_id: keep, trade_no: `TEST${trade_id}`, excluded_settlement_flow_ids: index ? [] : plan.excluded_settlement_flow_ids || [], excluded_fee_flow_ids: index ? [] : plan.excluded_fee_flow_ids || [], cash_plan_notice: plan.cash_plan_notice || '旧SELL明确资金范围', reason, confirmed_by: 'fixture-admin', confirmed_at: '2026-11-23T00:10:00+00:00' })); // 待处理记录带审计主体与时间，绝不进入已应用列表。
  after.pending_corrections = [{ version: 1, group_id: group.group_id, keep_trade_id: keep, records }]; // 原始批次独立保存。
  after.pending_audit = [{ status: 'VALID', applied: false, group_id: group.group_id, keep_trade_id: keep, records: clone(records) }]; // 核验结果独立展示。
  after.confirmed_group_ids = [group.group_id]; // 最新身份辅助防重。
  after.groups.push({ ...report().groups[0], group_id: 'e'.repeat(64), reason_code: 'APPROVAL_PENDING', reason: '待处理审批未应用', evidence: { config_key: 'profit_replay_pending_corrections' } }); // 原阻断保留并追加待处理阻断。
  after.blocking_count = after.groups.length; // 保存审批不是重建许可。
  return after; // 前端始终接受完整报告而非本地预测。
} // 实际后端报告另有独立隔离验证。

async function fillPendingGroup(ui, group, keep, reason) { // 只通过真实生产模板单选及输入事件填写，不直接写草稿。
  const article = nodes(ui.root).find((node) => node.tag === 'article' && text(node).includes(group.group_id)); // 固定当前独立表单。
  assert.ok(article); // 所有候选都必须真正渲染。
  componentNodes(article, 'el-input').find((node) => node.props.type === 'textarea').props['onUpdate:modelValue'](reason); // 每组专属原因。
  componentNodes(article, 'el-radio').find((node) => node.props.value === keep).props.onClick(); // 经过真实组emit选择允许成员。
  await Vue.nextTick(); // 更新plain模型与确认按钮。
  assert.equal(confirmButton(article).props.disabled, false); // 旧无效共存时明确PENDING组应可独立确认。
  assert.equal(componentNodes(article, 'el-radio-group')[0].props.modelValue, keep); // 不是靠直接调用验证函数冒充UI通过。
  return article; // 后续从真实按钮触发确认。
} // 任何无关表单均不能自动填写或确认。

{
  const fixture = pendingReport(); // 模拟已保存的待处理审批与旧审批失效同时出现。
  const group = fixture.groups.find((entry) => entry.resolvable);
  const payload = pendingAfter(fixture, group, group.allowed_keep_trade_ids[0], '已核验重复成交');
  const ui = harness();
  try {
    const scan = ui.state.checkTradeData(); ui.respond(payload); await scan; await Vue.nextTick();
    const articleFor = (id) => nodes(ui.root).find((node) => node.tag === 'article' && text(node).includes(id));
    const invalid = articleFor('f'.repeat(64));
    const pending = articleFor('e'.repeat(64));
    assert.match(text(invalid), /回放审批 · APPROVAL_INVALID.*旧审批格式错误/s);
    assert.equal(componentNodes(invalid, 'el-alert')[0].props.type, 'error');
    assert.equal(componentNodes(pending, 'el-alert')[0].props.title, '待处理审批已保存，尚未应用回放');
    assert.equal(componentNodes(pending, 'el-alert')[0].props.type, 'warning');
    for (const status of [invalid, pending]) {
      assert.equal(componentNodes(status, 'el-table').length, 0);
      assert.doesNotMatch(text(status), /未知股票|需人工调查/);
    }
    assert.match(text(articleFor(group.group_id)), /已确认，待处理（未应用回放）/);
    assert.equal(ui.state.rebuildSubmitBlocked.value, true);
  } finally { ui.close(); }
}

async function assertPendingFlow(fixture, change = 'unchanged') { // 验证自身成功确认后只保留完整未变化的其他组草稿。
  const dialog = deferred(); const post = deferred(); // 弹窗及POST均由场景显式推进。
  const ui = harness({ confirm: () => dialog.promise, apiConfirm: () => post.promise }); // 全部请求安全替身。
  try { // 确保无生命周期泄漏。
    await Vue.nextTick(); // 标签初始化。
    const payload = clone(fixture?.initial || pendingReport()); // 可直接使用实际后端新报告。
    const scan = ui.state.checkTradeData(); ui.respond(payload); await scan; await Vue.nextTick(); // 经真实扫描接收与模板渲染。
    const groups = ui.state.tradeCheckSections.value.flatMap((section) => section.groups).filter((group) => group.resolvable); // 当前完整canonical组。
    const group = fixture ? groups.find((item) => item.group_id === fixture.group_id) : groups[0]; // 实际报告选择后端已生成政策的同组。
    const others = groups.filter((item) => item.group_id !== group.group_id); // 每个组独立草稿。
    assert.ok(others.length >= 2); // 同时验证保留组及变化组，不仅测试单组清空。
    for (const [index, other] of others.entries()) await fillPendingGroup(ui, other, other.allowed_keep_trade_ids.at(-1), `其他组${index}未提交草稿`); // 不提交任何其他组。
    const keep = fixture?.keep || group.allowed_keep_trade_ids.at(-1); const reason = fixture?.reason || '独立保存待处理，旧审批保持原样'; // 四字段来源固定。
    const article = await fillPendingGroup(ui, group, keep, reason); // 当前组显式完整填写。
    assert.equal(rebuildButton(ui.root).props.disabled, true); // 确认可用不等于重建可用。
    const saved = clone(ui.state.tradeCheckDrafts); // 固定其他表单内容用于精确断言。
    const oldOther = others[0]; // 记录旧canonical对象，恢复输入不能复活旧版本。
    const approval = confirmButton(article).props.onClick(); // 真正点击当前组确认按钮。
    const [message, , options] = ui.dialogs[0]; // 检查真实模态边界说明。
    assert.match(message, /本次仅保存独立待处理审批，未应用回放/); // 不能声称实际已执行排除。
    assert.match(message, /旧审批保持原样，不清空、不修复、不替换、不合并/); // 旧无效内容原样不动。
    assert.match(message, /原冲突仍存在，确认后重建仍被阻断/); // 不洗白冲突或重建门禁。
    assert.match(options.confirmButtonText, /仅保存本组待处理审批/); // 按钮同样明确存储范围。
    await ui.state.confirmTradeGroup(others[0]); // 保留账号级互斥，不提供并发确认。
    assert.equal(ui.dialogs.length, 1); // 不产生其他组弹窗。
    dialog.resolve(); await Vue.nextTick(); // 用户明确同意后提交POST。
    assert.deepEqual(ui.confirmations, [{ accountId: 10, data: { scan_token: payload.scan_token, group_id: group.group_id, keep_trade_id: keep, reason } }]); // POST仍且仅四字段。
    const after = clone(fixture?.after || pendingAfter(payload, group, keep, reason)); // 接受当前报告而非本地更新标记。
    const changed = after.groups.find((item) => item.group_id === others[1].group_id); // 保留另一个未变化组用于对照。
    if (change === 'candidate') changed.candidates[0].trade_no += '-changed'; // 来源展示字段改变也影响完整身份。
    if (change === 'plan') changed.evidence.keep_plans[String(saved[changed.group_id].keep_trade_id)].cash_plan_notice += '-changed'; // 有效但不同计划仍丢草稿。
    if (change === 'allowed') changed.allowed_keep_trade_ids = []; // 允许选择撤回不能沿用输入。
    if (change === 'reason') changed.reason += '-changed'; // 完整组身份不是仅编号及候选。
    if (change === 'confirmed') after.confirmed_group_ids.push(changed.group_id); // 新报告已确认状态禁止恢复。
    if (change === 'removed') after.groups = after.groups.filter((item) => item.group_id !== changed.group_id); // 组消失不能留下幽灵草稿。
    if (change === 'source') ui.props.trades[0].fill_quantity += 1; // 在途来源真正改变，整批响应必须作废。
    if (change === 'account') ui.props.accountId += 1; // 切换账号不得携带任何草稿或响应。
    if (change === 'tab') ui.state.activeRebuildTab.value = 'by-date'; // 旧标签回调不得恢复草稿。
    if (change === 'dispose') ui.state.disposeRebuildContext(); // 离页仍保留obsolete版本保护。
    post.resolve({ status: 'success', payload: after }); await approval; await Vue.nextTick(); // 明确完成一次安全POST响应。
    if (['source', 'account', 'tab', 'dispose'].includes(change)) { // 迟到响应不能恢复报告或任何草稿。
      assert.equal(ui.state.tradeCheckReport.value, null); assert.deepEqual(Object.keys(ui.state.tradeCheckDrafts), []); // 保留obsolete callback保护。
      return; // 不再使用已失效组。
    } // 其余场景采用当前服务端报告。
    assert.deepEqual(clone(ui.state.tradeCheckReport.value), after); // 新报告字段与令牌全部保持。
    assert.equal(ui.state.tradeCheckDrafts[group.group_id], undefined); // 自己已确认的草稿清空。
    assert.deepEqual(clone(ui.state.tradeCheckDrafts[others[0].group_id]), saved[others[0].group_id]); // 无关完整相同组不丢用户输入。
    assert.equal(ui.state.currentTradeCheckGroup(oldOther), null); // 旧回调对象仍失效，不因恢复草稿复活。
    if (change === 'unchanged') assert.deepEqual(clone(ui.state.tradeCheckDrafts[others[1].group_id]), saved[others[1].group_id]); // 真实后端未变化组也保留。
    else assert.equal(ui.state.tradeCheckDrafts[others[1].group_id], undefined, change); // 有变化、撤回或确认的组必须丢弃输入。
    const current = ui.state.tradeCheckReport.value.groups.find((item) => item.group_id === group.group_id); // 最新已确认组。
    assert.equal(ui.state.canConfirmTradeGroup(current), false); // 当前新对象也不可重提。
    await ui.state.confirmTradeGroup(current); assert.equal(ui.confirmations.length, 1); // 不能用新令牌重复提交。
    assert.match(text(ui.root), /已确认，待处理（未应用回放）/); // 真实模板清楚标记状态。
    assert.equal(rebuildButton(ui.root).props.disabled, true); assert.equal(ui.state.rebuildSubmitBlocked.value, true); // 全量、指定日期和重试都被已知待处理阻断。
    for (const mode of ['all', 'single', 'multiple', 'range']) await ui.state.submitRebuild({ rebuild_mode: mode, trade_date: '2026-11-23', trade_dates: ['2026-11-23'], start_date: '2026-11-22', end_date: '2026-11-23' }); // 方法强制调用也不能提交待处理重建。
    await ui.state.retryRebuildForDate('2026-11-23'); assert.deepEqual(ui.rebuilds, []); // 重试入口不能绕过当前报告。
    const pendingSection = nodes(ui.root).find((node) => node.tag === 'section' && node.props.class?.includes('trade-check-pending')); // 审计限定独立待处理区。
    assert.ok(pendingSection); assert.match(text(pendingSection), /pending_corrections.*pending_audit/); // 配置与核验分别可见。
    assert.equal(nodes(ui.root).some((node) => node.tag === 'section' && text(node).includes('有效审批记录（手动状态优先）')), false); // 待处理绝不混入正式审批。
    for (const label of ['拟排除成交 ID', '保留成交 ID', '拟排除结算流水 ID', '拟排除费用流水 ID', '核实原因', '确认人', '确认时间']) assert.ok(componentNodes(pendingSection, 'el-table-column').some((node) => node.props.label === label)); // 实际列覆盖全部精确范围及主体时钟。
    assert.match(text(pendingSection), /fixture-admin/); assert.ok(text(pendingSection).includes(reason)); // 记录不是仅留在JSON状态。
    const records = after.pending_audit.flatMap((audit) => audit.records || []); // 仅审计记录作为预期来源，不借用原始批次字段。
    for (const [label, field] of [['拟排除成交 ID', 'trade_id'], ['保留成交 ID', 'retained_trade_id'], ['核实原因', 'reason'], ['确认人', 'confirmed_by']]) { // 精确验证实际表格内容而非pre原始JSON。
      const column = componentNodes(pendingSection, 'el-table-column').find((node) => node.props.label === label); // 限定独立审计表列。
      for (const record of records) assert.ok(text(column).includes(String(record[field]))); // 全部逐笔成员与操作主体可见。
    } // 待处理未应用标签与精确审计同时存在。
    for (const [label, kind] of [['拟排除结算流水 ID', 'settlement'], ['拟排除费用流水 ID', 'fee']]) { // 空列表保留所有资金，不能从候选关联猜测。
      const column = componentNodes(pendingSection, 'el-table-column').find((node) => node.props.label === label); // 使用真实表格列。
      for (const record of records) assert.ok(text(column).includes(record[`excluded_${kind}_flow_ids`]?.join('、') || (record[`${kind}_flow_id`] ? String(record[`${kind}_flow_id`]) : '无（流水保留）'))); // 兼容实际legacy单值及新列表。
    } // 不让raw配置JSON冒充审计渲染。
    assert.match(text(componentNodes(pendingSection, 'el-table-column').find((node) => node.props.label === '确认时间')), /\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/); // 时钟精确到秒，使用实际生产时间格式。
    const preservedGroup = ui.state.tradeCheckReport.value.groups.find((item) => item.group_id === others[0].group_id); // 最新未变化组可继续独立填写。
    assert.equal(ui.state.canConfirmTradeGroup(preservedGroup), true); // 已保存另一个待处理组不全局阻止合法独立组。
    ui.next(); const rescan = ui.state.checkTradeData(); ui.respond(clone(after)); await rescan; // 用户主动重扫同报告，也不得携带任何草稿。
    assert.deepEqual(Object.keys(ui.state.tradeCheckDrafts), []); // 自身确认例外不扩大到通用扫描。
  } finally { ui.close(); } // 清理所有真实watch与生命周期。
} // 全部参数场景执行实际生产内联模板，而非复制业务逻辑。

for (const change of ['unchanged', 'candidate', 'plan', 'allowed', 'reason', 'confirmed', 'removed', 'source', 'account', 'tab', 'dispose']) await assertPendingFlow(null, change); // 覆盖完整身份改变及迟到POST来源、账号、标签、离页失效。
if (actualPendingFixture) await assertPendingFlow(actualPendingFixture); // 实际新后端内存报告与真实UI事件贯通。

for (const marker of ['confirmed', 'confirmation_status', 'confirmed_group_ids']) { // 即使resolvable意外仍true，也必须按当前任一防重标记拒绝。
  const ui = harness(); // 不配置POST，误提交立即报错。
  try { // 独立状态场景。
    await Vue.nextTick(); const payload = pendingReport(); const source = payload.groups.find((group) => group.resolvable); // 初始完整可确认组。
    if (marker === 'confirmed_group_ids') payload.confirmed_group_ids = [source.group_id]; else source[marker] = marker === 'confirmed' ? true : 'PENDING'; // 每次只提供一种标记。
    const scan = ui.state.checkTradeData(); ui.respond(payload); await scan; await Vue.nextTick(); // 使用最新服务端报告。
    const group = ui.state.tradeCheckReport.value.groups.find((item) => item.group_id === source.group_id); // 当前对象不是旧引用。
    ui.state.selectKeepTrade(group, 102); ui.state.setCheckReason(group, '重复不得恢复草稿'); // 强制输入事件也必须拒绝。
    assert.equal(ui.state.tradeCheckDrafts[group.group_id], undefined); // 不复活已确认草稿。
    const article = nodes(ui.root).find((node) => node.tag === 'article' && text(node).includes(group.group_id)); // 真正已确认组模板。
    assert.match(text(article), /已确认，待处理（未应用回放）/); assert.equal(confirmButton(article).props.disabled, true); // 不错误显示普通可调查或可确认状态。
    assert.ok(componentNodes(article, 'el-radio').every((node) => node.props.disabled)); // 候选禁止重复选择。
    await ui.state.confirmTradeGroup(group); assert.equal(ui.dialogs.length, 0); // 方法与UI都失败关闭。
  } finally { ui.close(); } // 无跨场景状态。
} // 当前身份列表不按成交编号继承。

for (const invalid of ['old-missing-mode', 'old-nonpending', 'unknown-old', 'pending-invalid', 'pending-malformed', 'pending-bad-records']) { // 修改旧全局测试但保留未知旧报告拒绝，坏待处理即使伪PENDING也不得绕过。
  const ui = harness(); // 无实际确认API。
  try { // 所有模式独立挂载。
    await Vue.nextTick(); const payload = pendingReport(); const source = payload.groups.find((group) => group.resolvable); // 完整计划仍有效。
    const invalidGroup = payload.groups.find((group) => group.reason_code === 'APPROVAL_INVALID'); // 按服务端键区分来源。
    if (invalid === 'old-missing-mode' || invalid === 'unknown-old') delete source.confirmation_mode; // 没有显式例外仍拒绝。
    if (invalid === 'old-nonpending') source.confirmation_mode = 'OTHER'; // 未知模式不能当PENDING。
    if (invalid === 'unknown-old') delete invalidGroup.evidence.config_key; // 旧报告未知无效来源不能放开。
    if (invalid.startsWith('pending-')) { // 无效待处理全局拒绝，即使服务端异常提供PENDING也不放松。
      invalidGroup.evidence.config_key = 'profit_replay_pending_corrections'; payload.pending_audit = [{ status: 'INVALID', applied: false, error: '待处理来源或配置失效' }]; // 独立错误审计。
      payload.pending_corrections = invalid === 'pending-bad-records' ? [null, { version: 1, records: [null] }] : null; // 坏容器或内部坏成员不得模板崩溃。
    } // 旧无效与待处理无效不能混淆。
    const scan = ui.state.checkTradeData(); ui.respond(payload); await scan; await Vue.nextTick(); // 坏JSON原样显示但不应用。
    const group = ui.state.tradeCheckReport.value.groups.find((item) => item.group_id === source.group_id); // 使用当前组。
    ui.state.selectKeepTrade(group, 102); ui.state.setCheckReason(group, '计划有效仍不能绕过无效审批'); // 有效输入不能绕过限制。
    assert.equal(ui.state.canConfirmTradeGroup(group), false); assert.match(ui.state.validateTradeGroupConfirmation(group).message, /APPROVAL_INVALID/); // 保留失败关闭说明。
    await Vue.nextTick(); const article = nodes(ui.root).find((node) => node.tag === 'article' && text(node).includes(group.group_id)); // 指定组按钮不靠首个全局按钮。
    assert.equal(confirmButton(article).props.disabled, true); await ui.state.confirmTradeGroup(group); assert.equal(ui.dialogs.length, 0); // 不弹窗、不提交。
    assert.equal(rebuildButton(ui.root).props.disabled, true); // 旧无效仍全量阻断。
    if (invalid.startsWith('pending-')) { assert.equal(ui.state.rebuildSubmitBlocked.value, true); assert.match(text(ui.root), /待处理配置格式异常/); assert.match(text(ui.root), /INVALID.*未应用回放.*待处理来源或配置失效/); } // 真实模板可见坏审计且所有模式阻断。
  } finally { ui.close(); } // 不残留状态。
} // 没有移除原有全球无效报告fallback。

const fullOrderKeys = 'id account_id order_no broker_order_id stock_code stock_name exchange_code direction currency order_type order_status order_quantity filled_quantity remain_quantity order_price avg_fill_price estimated_amount filled_amount frozen_cash frozen_quantity fee_total placed_time finished_time canceled_time pre_trade_position_snapshot_json trade_reason source_type created_time updated_time'.split(' '); // 独立固定后端29列契约，不能从生产展示配置反推测试期望。
function historicalSnapshot(quantity = 0, direction = 'SELL') { return { captured_at: '2026-11-23T08:09:10', account: { account_id: 10 }, order_request: { stock_code: '603757.SH', exchange_code: 'SH', direction, currency: 'CNY' }, target_position: { account_id: 10, stock_code: '603757', exchange_code: 'SHSE', currency: 'CNY', total_quantity: quantity, available_quantity: quantity, total_cost_amount: '12345.678900', avg_cost_price: '10.123456', extra_raw: '<script>not executable</script>' }, untouched: { nested: [0, false, null] } }; } // 原始完整信封包含额外字段，必须安全原样可查看。
{
  const ui = harness();
  const payload = fullFillReport('manual-sell');
  payload.candidate_details = { 103: { pre_trade_position_snapshot_json: historicalSnapshot(99999) } };
  payload.position_replay_details = {
    trade_prefixes: { 103: { series_id: 'instrument', row_count: 1 } },
    series: { instrument: [{ trade_id: 99, trade_no: '前序记录', status: 'COUNTED' }] },
    account_replay: {
      valuation_notices: [],
      anchors: {
        101: { index: 0, currencies: [] },
        103: { index: 3, currencies: [{ currency: 'CNY', net_deposits: '50000', net_trade_cash: '-3500', estimated_cash: '46500',
          actual_available_cash: '45500', frozen_cash: '1000', current_total_asset: '51000', historical_profit: '1000',
          position_market_value: '4500', position_profit: '-200', position_ratio: '8.82' }] },
      },
      series: {
        target: [{ index: 0, stock_name: '持仓甲', stock_code: '603757', quantity: 300, avg_cost_price: '10', total_cost_amount: '3000' }],
        other: [{ index: 1, stock_name: '持仓乙', stock_code: '600001', quantity: 100, avg_cost_price: '5', total_cost_amount: '500' }],
        closed: [{ index: 2, stock_name: '已平仓', stock_code: '600002', quantity: 0 }],
        future: [{ index: 3, stock_name: '本笔后持仓', stock_code: '600003', quantity: 50 }],
      },
    },
  };
  const request = ui.state.checkTradeData(); ui.respond(payload); await request; await Vue.nextTick();
  const before = [...ui.apiCalls];
  const overview = nodes(ui.root).find((node) => node.props?.class === 'trade-check-pre-trade-overview');
  const viewer = overview.parent;
  const groupChildren = viewer.parent.children;
  const candidateTable = groupChildren.slice(groupChildren.indexOf(viewer) + 1).find((node) => node.tag);
  assert.equal(candidateTable.props['data-component'], 'el-radio-group');
  assert.match(text(overview), /展开「查看回放累计明细」/);
  nodes(viewer).find((node) => node.tag === 'button').props.onClick();
  await Vue.nextTick();
  assert.ok(text(viewer).indexOf('前序记录') < text(viewer).indexOf('交易前账号概览和持仓情况'));
  assert.match(text(overview), /持有 2 个标的.*46500.*持仓甲.*持仓乙/);
  const overviewColumns = componentNodes(overview, 'el-table-column');
  for (const [label, expected] of [['当前总资产', '51000'], ['可用资金', '缺历史限额'], ['不可交易可用资金', '缺历史限额'],
    ['冻结资金', '1000'], ['持仓市值', '4500'], ['历史盈亏', '1000'], ['持仓盈亏', '-200'], ['仓位比例', '8.82%']]) {
    const column = overviewColumns.find((node) => node.props.label === label);
    assert.equal(column.props.sortable, '');
    assert.ok(text(column).includes(expected));
  }
  assert.ok(nodes(overview).some((node) => node.props?.class === 'replay-profit-positive' && text(node) === '1000'));
  assert.ok(nodes(overview).some((node) => node.props?.class === 'replay-profit-negative' && text(node) === '-200'));
  assert.doesNotMatch(text(overview), /已平仓|本笔后持仓|99999/);
  const quantityColumn = componentNodes(overview, 'el-table-column').find((column) => column.props.label === '持仓数量');
  assert.equal(quantityColumn.props.sortable, '');
  assert.match(text(quantityColumn), /300.*100/);
  const select = nodes(viewer).find((node) => node.tag === 'select');
  select.props.onChange({ target: { value: '101' } });
  await Vue.nextTick();
  assert.match(text(overview), /成交 #101.*持有 0 个标的/);
  assert.doesNotMatch(text(overview), /持仓甲|持仓乙/);
  select.props.onChange({ target: { value: '102' } });
  await Vue.nextTick();
  assert.match(text(overview), /本次报告无该笔的账户回放数据/);
  assert.deepEqual(ui.apiCalls, before);
  ui.close();
}
async function snapshotScenario(options) { // 每个数量、来源及异常通过真实报告接收和真实列渲染测试。
  const ui = harness(); await Vue.nextTick(); const payload = fullFillReport('manual-sell'); // 保持人工组审批契约。
  const row = payload.groups[0].candidates[0]; row.currency = 'CNY'; row.account_id = 10; // 明确当前候选身份。
  if (options.direction) row.direction = options.direction; // 买入零仓应正常。
  const order = Object.fromEntries(fullOrderKeys.map((key) => [key, `actual-${key}`])); // 每一个字段都可检测遗漏，不伪造拒单字段。
  Object.assign(order, { id: row.order_id, account_id: 10, trade_reason: '完整策略原因，不得截断', source_type: 'STRATEGY', frozen_quantity: 0, order_price: '10.120000', placed_time: '2026-11-23T08:01:02', created_time: '2026-11-23T08:00:01', updated_time: '2026-11-23T08:02:03', finished_time: null, canceled_time: null, pre_trade_position_snapshot_json: options.orderRaw ?? historicalSnapshot(9000, row.direction) }); // 委托快照与成交不同以验证来源优先级。
  if (!options.legacy) payload.candidate_details = { [String(row.id)]: { order: options.noOrder ? null : order, pre_trade_position_snapshot_json: options.raw, ...(options.noOrder ? { order_error: 'ORDER_NOT_FOUND: synthetic missing order' } : {}), ...(options.tradeError ? { trade_error: 'TRADE_NOT_UNIQUE: synthetic duplicate' } : {}) } }; // 新映射缺失兼容与可选错误。
  if (options.candidateRaw !== undefined) row.pre_trade_position_snapshot_json = options.candidateRaw; // 旧自身快照。
  if (options.evidenceRaw !== undefined) payload.groups[0].evidence.pre_trade_snapshots = { [String(row.id)]: options.evidenceRaw }; // 明确成交ID关联已验证旧字段。
  const request = ui.state.checkTradeData(); ui.respond(payload); await request; await Vue.nextTick(); // 真实GET接收与模板刷新。
  const group = ui.state.tradeCheckReport.value.groups[0]; const currentRow = group.candidates[0]; // 使用报告真实响应式对象。
  ui.state.selectKeepTrade(group, currentRow.id); ui.state.setCheckReason(group, '历史展示不改变独立审批'); await Vue.nextTick(); // 创建合法草稿作为不变基线。
  const before = JSON.stringify({ report: ui.state.tradeCheckReport.value, drafts: ui.state.tradeCheckDrafts }); const canConfirm = ui.state.canConfirmTradeGroup(group); const calls = [...ui.apiCalls]; // 冻结展示前审批与API状态。
  const columns = componentNodes(ui.root, 'el-table-column'); const orderColumn = columns.find((node) => node.props.label === '委托 ID'); const index = columns.indexOf(orderColumn); const snapshotColumn = columns[index + 1]; // 找候选表实际紧邻列，不靠助手输出。
  assert.equal(snapshotColumn.props.label, '交易前持仓快照'); assert.ok(snapshotColumn.props.sortable); assert.equal(typeof snapshotColumn.props['sort-method'], 'function'); // 列位置与数字排序真实绑定。
  const cell = snapshotColumn.children.find((node) => node.props?.['data-row-id'] === row.id); // 限定本笔，避免其他缺失行假阳性。
  const parsed = ui.state.candidateSnapshot(group, currentRow); assert.equal(parsed.quantity, options.quantity); assert.equal(parsed.danger, !!options.danger); // 严格解析与风险规则。
  if (options.status) { assert.equal(parsed.status, options.status); assert.match(text(cell), new RegExp(options.status)); } // 无效状态真实可见。
  if (options.quantity !== null) assert.ok(nodes(cell).some((node) => node.tag === 'strong' && text(node) === String(options.quantity))); // 零确实渲染为0而非破折号。
  assert.equal(nodes(cell).some((node) => String(node.props?.class || '').includes('candidate-snapshot-danger')), !!options.danger); // 验证真实危险样式，不仅函数布尔值。
  if (options.danger) assert.match(text(cell), /零持仓卖出\/持仓不足，疑似超卖（非证明）/); // 不标称超卖已证实。
  if (options.source) assert.match(text(cell), new RegExp(options.source)); // 委托回退必须显式标注。
  const popover = componentNodes(orderColumn, 'el-popover')[0]; assert.deepEqual(popover.props.trigger, ['hover', 'focus']); const reference = nodes(popover).find((node) => node.props?.['data-popover-reference']); // ID真实reference插槽及安装版Element Plus聚焦契约。
  const button = nodes(reference).find((node) => node.tag === 'button'); assert.equal(button.props.tabindex, '0'); assert.match(button.props['aria-label'], /悬停或聚焦/); assert.match(text(reference), /悬停查看/); // 可达且提示明确。
  assert.doesNotMatch(text(popover), /完整委托 · 本次冻结报告/); reference.props.onMouseenter(); await Vue.nextTick(); // 实际hover后才显示默认内容。
  assert.match(text(popover), /完整委托 · 本次冻结报告/); // 不是通过辅助函数假装hover展示。
  if (!options.legacy && !options.noOrder) { // 全29实际字段与精确内容都可见。
    const descriptions = componentNodes(popover, 'el-descriptions-item'); assert.equal(descriptions.length, 29); // 不漏委托JSON本身。
    for (const key of fullOrderKeys) assert.ok(descriptions.some((node) => node.props.label.endsWith(`(${key})`)), `完整委托字段缺失：${key}`); // 独立列清单逐项检查。
    assert.match(text(popover), /10\.120000/); assert.match(text(popover), /完整策略原因，不得截断/); assert.match(text(popover), /2026-11-23 16:00:01/); // 沿用UTC无时区时间转北京时间，金额精度、原因及秒级时间。
    assert.ok(nodes(popover).some((node) => node.tag === 'pre' && text(node).includes('extra_raw'))); // 委托完整JSON可折叠展开。
  } else assert.match(text(popover), options.noOrder ? /ORDER_NOT_FOUND:/ : /缺少完整委托详情/); // 不从当前props或旧证据伪造订单。
  const snapshotPopover = componentNodes(cell, 'el-popover')[0]; const snapshotReference = nodes(snapshotPopover).find((node) => node.props?.['data-popover-reference']);
  snapshotReference.props.onKeydown({ code: 'Enter' }); await Vue.nextTick(); // 键盘可打开原始详情。
  assert.ok(nodes(snapshotPopover).some((node) => node.tag === 'pre' && text(node) === (parsed.raw === undefined ? '缺失' : JSON.stringify(parsed.raw, null, 2).replace(/\s+/g, ' ').trim()))); // 原始JSON值完整保留，畸形值也可调查。
  if (parsed.quantity !== null && typeof parsed.raw?.captured_at === 'string') assert.match(text(snapshotPopover), /2026-11-23 16:09:10/); // 沿用UTC无时区时间转北京时间，历史捕获时间精确到秒。
  if (options.source === '来源委托') {
    snapshotReference.props.onKeydown({ code: 'Enter' }); await Vue.nextTick();
    snapshotReference.props.onMouseenter(); await Vue.nextTick();
    const snapshotContent = nodes(snapshotPopover).find((node) => node.props?.['data-popover-content']);
    snapshotReference.props.onMouseleave(); snapshotContent.props.onMouseenter();
    snapshotPopover.props.expireClose(); await Vue.nextTick();
    assert.match(text(snapshotPopover), /成交自身原始快照/); // 穿过触发区与浮层之间的间隔后，详情仍可操作。
    snapshotContent.props.onMouseleave(); snapshotPopover.props.expireClose(); await Vue.nextTick();
    assert.doesNotMatch(text(snapshotPopover), /成交自身原始快照/); // 离开浮层后正常关闭。
  }
  assert.deepEqual(ui.apiCalls, calls); assert.equal(JSON.stringify({ report: ui.state.tradeCheckReport.value, drafts: ui.state.tradeCheckDrafts }), before); assert.equal(ui.state.canConfirmTradeGroup(group), canConfirm); assert.equal(ui.confirmations.length, 0); assert.equal(ui.dialogs.length, 0); // hover、focus不产生HTTP、草稿突变或审批行为。
  const table = componentNodes(ui.root, 'el-table').find((node) => node.props.data.some?.((item) => item.id === row.id)); // 实际表格排序事件。
  for (const direction of ['ascending', 'descending']) { table.props.onSortChange({ prop: 'pre_trade_position_snapshot_json', order: direction }); await Vue.nextTick(); const sorted = ui.state.candidateDisplayRows(group); const quantities = sorted.map((item) => ui.state.candidateSnapshot(group, item).quantity); if (options.quantity !== null) assert.equal(quantities[0], options.quantity); assert.equal(quantities.at(-1), null); } // 两方向未知均置尾，报告原数组不变。
  assert.equal(JSON.stringify({ report: ui.state.tradeCheckReport.value, drafts: ui.state.tradeCheckDrafts }), before); ui.close(); // 排序也不改变身份、证据及token。
} // 仅安全内存UI测试。
await snapshotScenario({ raw: historicalSnapshot(0), quantity: 0, danger: true }); // 成交零仓卖出，委托9000不得覆盖。
await snapshotScenario({ raw: historicalSnapshot(100), quantity: 100, danger: true }); // SELL数量不足。
const limitedAvailable = historicalSnapshot(9000); limitedAvailable.target_position.available_quantity = 0; // 总数足够但历史可用不足。
await snapshotScenario({ raw: limitedAvailable, quantity: 9000, danger: true }); // 可用数量参与调查提示。
await snapshotScenario({ raw: historicalSnapshot(0, 'BUY'), direction: 'BUY', quantity: 0 }); // BUY零仓正常。
await snapshotScenario({ raw: null, orderRaw: historicalSnapshot(0), quantity: 0, danger: true, source: '来源委托' }); // 真缺失才回退并标注。
await snapshotScenario({ raw: undefined, orderRaw: historicalSnapshot(100), quantity: 100, danger: true, source: '来源委托' }); // 缺字段回退。
await snapshotScenario({ raw: null, noOrder: true, quantity: null, status: '缺失' }); // 缺失不是零。
await snapshotScenario({ raw: null, tradeError: true, quantity: null, status: '缺失' }); // 重复成交不能任取委托快照。
for (const raw of [0, false, '', 'bad json', [], {}, { target_position: null }]) await snapshotScenario({ raw, quantity: null, status: '格式异常' }); // 原始畸形值不静默回退。
for (const quantity of [null, false, true, '', ' ', '0', -1, 0.5]) await snapshotScenario({ raw: historicalSnapshot(quantity), quantity: null, status: '格式异常' }); // 不进行Number宽松强转。
const historicalEmpty = historicalSnapshot(); historicalEmpty.target_position = null; // 完整匹配且带捕获时间的历史空目标。
await snapshotScenario({ raw: historicalEmpty, quantity: 0, danger: true }); // 显式空目标可显示0。
const missingCapture = clone(historicalEmpty); delete missingCapture.captured_at; await snapshotScenario({ raw: missingCapture, quantity: null, status: '格式异常' }); // 无时序不得推断空仓。
for (const mutate of [(raw) => { raw.account.account_id = 99; }, (raw) => { raw.target_position.account_id = 99; }, (raw) => { raw.order_request.direction = 'BUY'; }, (raw) => { raw.target_position.stock_code = '000001'; }, (raw) => { raw.order_request.exchange_code = 'SZ'; }]) { const raw = historicalSnapshot(); mutate(raw); await snapshotScenario({ raw, quantity: null, status: '身份不匹配' }); } // 账号、方向、标的和市场拒绝假超卖。
await snapshotScenario({ raw: { total_quantity: 0, captured_at: '2026-11-23T08:09:10' }, quantity: 0, danger: true }); // 原始直接总数量0合法显示。
await snapshotScenario({ legacy: true, candidateRaw: historicalSnapshot(0), quantity: 0, danger: true, source: '来源成交' }); // 旧自身原始快照。
await snapshotScenario({ legacy: true, evidenceRaw: { quantity: 0, cost: '0', avg_cost_price: '0', captured_at: '2026-11-23T08:09:10' }, quantity: 0, danger: true, source: '旧报告已验证证据' }); // 旧最小验证字段不拼造完整订单。
await snapshotScenario({ legacy: true, evidenceRaw: {}, quantity: null, status: '缺失' }); // 空旧证据无有效数量。
await snapshotScenario({ legacy: true, candidateRaw: false, evidenceRaw: { quantity: 0 }, quantity: null, status: '格式异常' }); // 畸形自身不能被旧证据覆盖。
const quantityUi = harness(); for (const value of [NaN, Infinity, -Infinity]) assert.equal(quantityUi.state.candidateQuantity(value), null); // JSON不可表达非有限数，通过真实解析绑定补充验证。
const numericGroup = { group_id: 'numeric-only-display', candidates: [100, null, 20, 0, 9000].map((quantity, index) => ({ id: 2000 + index, direction: 'BUY', fill_quantity: 1, pre_trade_position_snapshot_json: quantity === null ? null : { total_quantity: quantity } })) }; // 多数量对照证明数值排序不是字符串排序，缺失最后。
for (const [order, expected] of [['ascending', [0, 20, 100, 9000, null]], ['descending', [9000, 100, 20, 0, null]]]) { quantityUi.state.rememberSnapshotSort(numericGroup, { prop: 'pre_trade_position_snapshot_json', order }); assert.deepEqual(quantityUi.state.candidateDisplayRows(numericGroup).map((row) => quantityUi.state.candidateSnapshot(numericGroup, row).quantity), expected); } // 升降序都有多个真实数值且未知均在末尾。
assert.deepEqual(numericGroup.candidates.map((row) => row.id), [2000, 2001, 2002, 2003, 2004]); quantityUi.close(); // 排序后原候选顺序不变。
for (const mode of ['success', 'malformed-batch', 'cancel', 'stale', 'failure']) { // 当前INVALID批次可撤回，VALID、取消、旧来源及失败不允许错误提交。
  const dialog = deferred(); const post = deferred(); // 显式推进模态和安全请求。
  const ui = harness({ confirm: () => dialog.promise, apiWithdraw: () => post.promise }); // 无真实HTTP或数据库操作。
  try {
    await Vue.nextTick();
    const payload = pendingReport(); // 包含合法独立组和失效正式配置。
    const selected = payload.groups.find((group) => group.resolvable); // 待处理有效组仅标已确认。
    const remaining = payload.groups.filter((group) => group.resolvable && group !== selected); // 其余组暂被坏待处理锁定。
    Object.assign(selected, { confirmed: true, confirmation_status: 'PENDING', resolvable: false }); // 不显示重复选择按钮。
    payload.pending_corrections = [mode === 'malformed-batch' ? null : { version: 1, group_id: 'old-stale-group', keep_trade_id: 99, records: [] }, { version: 1, group_id: selected.group_id, keep_trade_id: 101, records: [] }]; // 前一坏批次不能掩盖后一有效组状态。
    payload.pending_audit = [{ batch_index: 0, group_id: 'old-stale-group', status: 'INVALID', applied: false, can_withdraw: true, error: '旧组身份失效', records: mode === 'malformed-batch' ? null : [] }, { batch_index: 1, group_id: selected.group_id, status: 'VALID', applied: false, can_withdraw: false, records: [] }]; // 坏records展示规范化但仍可按原始索引撤回。
    const pendingInvalid = { ...report().groups[0], group_id: '9'.repeat(64), reason_code: 'APPROVAL_INVALID', reason: '待处理审批失效', evidence: { config_key: 'profit_replay_pending_corrections' } }; // 不解除现有全局保护。
    payload.groups.push(pendingInvalid);
    for (const group of remaining) Object.assign(group, { resolvable: false, confirmation_blocked_code: 'PENDING_APPROVAL_INVALID', confirmation_blocked_reason: '存在失效待处理审批，请先核对逐批错误并人工撤回失效批次' }); // 不是证据不允许选，而是账号审批状态。
    const scan = ui.state.checkTradeData(); ui.respond(payload); await scan; await Vue.nextTick(); // 使用真实报告接收入口和模板。
    const article = nodes(ui.root).find((node) => node.tag === 'article' && text(node).includes(remaining[0].group_id));
    assert.match(text(article), /失效待处理审批阻断确认/); // 不再误称服务端无法证明完整组。
    assert.equal(componentNodes(article, 'el-radio').length, 0);
    assert.match(text(nodes(ui.root).find((node) => node.tag === 'article' && text(node).includes(selected.group_id))), /已确认，待处理/);
    const audits = ui.state.pendingTradeCheckAudit.value;
    assert.equal(ui.state.canWithdrawPendingBatch(audits[0]), true);
    assert.equal(ui.state.canWithdrawPendingBatch(audits[1]), false); // 有效批次禁止本入口撤回。
    const area = nodes(ui.root).find((node) => node.tag === 'article' && text(node).includes(pendingInvalid.group_id) && text(node).includes('回放审批 · APPROVAL_INVALID')); // 撤回表单位于对应审批卡片，不能误选合成夹具的同哈希经济组。
    const input = componentNodes(area, 'el-input').find((node) => node.props.placeholder?.includes('撤回'));
    assert.ok(input, `失效卡片必须提供撤回表单：${text(area).slice(0, 400)}`); input.props['onUpdate:modelValue'](' 核对来源后撤回失效批次 '); await Vue.nextTick(); // 真实模板输入事件。
    const button = componentNodes(area, 'el-button').find((node) => text(node).includes('撤回本批'));
    assert.equal(button.props.disabled, false);
    const operation = button.props.onClick(); // 真正点击撤回按钮，先二次确认完整范围。
    assert.match(ui.dialogs[0][0], /仅移出本批失效待处理审批并完整保留撤回审计/);
    assert.match(ui.dialogs[0][0], /不会删除成交、委托或资金流水/);
    assert.equal(ui.state.tradeCheckBusy.value, true); // 与其他确认及重建互斥。
    if (mode === 'cancel') {
      dialog.reject('cancel'); await operation;
      assert.equal(ui.withdrawals.length, 0); assert.ok(ui.state.tradeCheckReport.value);
    } else if (mode === 'stale') {
      ui.props.trades[0].fill_quantity += 1; dialog.resolve(); await operation;
      assert.equal(ui.withdrawals.length, 0); assert.equal(ui.state.tradeCheckReport.value, null);
    } else {
      dialog.resolve(); await Vue.nextTick();
      assert.deepEqual(ui.withdrawals, [{ accountId: 10, data: { scan_token: payload.scan_token, batch_index: 0, reason: '核对来源后撤回失效批次' } }]);
      if (mode === 'failure') {
        post.reject(new Error('检查来源已变化')); await operation;
        assert.equal(ui.state.tradeCheckReport.value, null); assert.deepEqual(ui.errors, ['检查来源已变化']);
      } else {
        const after = clone(payload); after.scan_token = '8'.repeat(64); after.groups = after.groups.filter((group) => group.group_id !== pendingInvalid.group_id); // 后端撤回后重新扫描。
        for (const group of after.groups.filter((group) => remaining.some((row) => row.group_id === group.group_id))) { group.resolvable = true; delete group.confirmation_blocked_code; delete group.confirmation_blocked_reason; } // 仅恢复其他独立有效组。
        after.pending_corrections = payload.pending_corrections.slice(1); after.pending_audit = [{ ...payload.pending_audit[1], batch_index: 0 }]; // 后续索引来自新报告，不沿用旧列表。
        after.pending_withdrawals = [{ batch: payload.pending_corrections[0], reason: '核对来源后撤回失效批次', withdrawn_by: 'server-admin', applied: false }]; // 撤回审计不进入applied。
        post.resolve({ status: 'success', payload: after }); await operation; await Vue.nextTick();
        assert.deepEqual(clone(ui.state.tradeCheckReport.value), after);
        assert.deepEqual(Object.keys(ui.state.pendingWithdrawReasons), []);
        await fillPendingGroup(ui, ui.state.tradeCheckReport.value.groups.find((group) => group.group_id === remaining[0].group_id), 102, '重新核实其余组'); // 真实radio和表单恢复，不直接改resolvable冒充UI通过。
        assert.equal(rebuildButton(ui.root).props.disabled, true); // 撤回不是重建许可。
        assert.match(text(ui.root), /待处理审批撤回历史（非回放授权）/);
        assert.equal(ui.state.canWithdrawPendingBatch(audits[0]), false); // 旧审计对象不能撤回新索引。
      }
    }
  } finally { ui.close(); }
}
if (actualPendingFixture) { // 正式修复使用实际后端纯内存来源报告，不能用手造can_rebuild冒充验证。
  for (const operation of ['WITHDRAW_INVALID_FORMAL', 'PROMOTE_VALID_PENDING']) { // 两种实际修复各自核验卡片、弹窗和提交。
    for (const mode of ['success', 'cancel', 'stale-dialog', 'late-post', 'failure', 'role', 'missing-capability', 'empty-reason']) { // 写操作防重及异步边界。
      const dialog = deferred(); const post = deferred(); const ui = harness({ confirm: () => dialog.promise, apiRepair: () => post.promise }); // 不执行真实HTTP。
      try {
        await Vue.nextTick();
        const formal = operation === 'WITHDRAW_INVALID_FORMAL';
        const payload = clone(formal ? actualPendingFixture.after : actualPendingFixture.repair_ready); // 旧正式失效或完整核验有效批次。
        if (mode === 'missing-capability') { if (formal) delete payload.can_withdraw_formal; else delete payload.pending_audit[0].can_promote; } // 旧报告不能猜测新操作许可。
        if (mode === 'role') ui.props.isSuperAdmin = false; // 模板和事件同样检查权限。
        const scan = ui.state.checkTradeData(); ui.respond(payload); await scan; await Vue.nextTick();
        const group = ui.state.tradeCheckReport.value.groups.find((item) => item.evidence?.config_key === (formal ? 'profit_replay_corrections' : 'profit_replay_pending_corrections') && ['APPROVAL_INVALID', 'APPROVAL_PENDING'].includes(item.reason_code)); // 精确对应审批卡片。
        const target = formal ? group : ui.state.pendingTradeCheckAudit.value[0];
        const article = nodes(ui.root).find((node) => node.tag === 'article' && text(node).includes(group.group_id) && text(node).includes('回放审批 · APPROVAL_'));
        assert.ok(article); assert.match(text(article), /原审批范围/); assert.match(text(article), /关联成交当前来源/); // 不是只有哈希或错误JSON。
        assert.equal(componentNodes(article, 'el-radio').length, 0); // 关联行不是新候选授权。
        if (formal) { const alert = componentNodes(article, 'el-alert').find((node) => node.props.type === 'error'); assert.match(alert.props.description, /正式回放审批已整份停止生效/); assert.doesNotMatch(alert.props.description, /存在失效待处理审批/); } // 正式错误不被全局待处理提示替换。
        const input = componentNodes(article, 'el-input').find((node) => node.props.placeholder?.includes(formal ? '撤回失效正式审批' : '转正式依据'));
        if (['role', 'missing-capability'].includes(mode)) {
          assert.equal(input, undefined); await ui.state.repairApproval(operation, target); assert.equal(ui.dialogs.length, 0); assert.equal(ui.repairs.length, 0); // 无许可不能用事件绕过。
          continue;
        }
        assert.ok(input); const button = componentNodes(article, 'el-button').find((node) => text(node).includes(formal ? '归档撤回失效正式审批' : '重新核验本批并转正式'));
        assert.equal(button.props.disabled, true); // 输入必填。
        if (mode === 'empty-reason') { await ui.state.repairApproval(operation, target); assert.equal(ui.dialogs.length, 0); continue; }
        input.props['onUpdate:modelValue'](' 核对完整范围后的本次处理依据 '); await Vue.nextTick(); assert.equal(button.props.disabled, false); // 真实输入事件更新生产模板。
        const action = button.props.onClick(); assert.equal(ui.state.tradeCheckBusy.value, true);
        assert.match(ui.dialogs[0][0], /原审批完整范围/); assert.match(ui.dialogs[0][0], /原始成交、委托、资金流水、真实现金与持仓不修改/); // 范围与边界二次确认。
        await ui.state.repairApproval(operation, target); assert.equal(ui.dialogs.length, 1); // 在途事件不能重复弹窗或提交。
        if (mode === 'cancel') { dialog.reject('cancel'); await action; assert.equal(ui.repairs.length, 0); assert.ok(ui.state.tradeCheckReport.value); }
        else if (mode === 'stale-dialog') { ui.props.trades[0].fill_quantity += 1; dialog.resolve(); await action; assert.equal(ui.repairs.length, 0); assert.equal(ui.state.tradeCheckReport.value, null); }
        else {
          dialog.resolve(); await Vue.nextTick();
          assert.deepEqual(ui.repairs, [{ accountId: 10, data: { scan_token: payload.scan_token, operation, batch_index: formal ? null : 0, reason: '核对完整范围后的本次处理依据' } }]); // 精确四字段，不发送伪造审批/操作人。
          if (mode === 'failure') { post.reject(new Error('组合政策冲突，请重新检查')); await action; assert.equal(ui.state.tradeCheckReport.value, null); assert.deepEqual(ui.errors, ['组合政策冲突，请重新检查']); }
          else {
            const after = clone(formal ? actualPendingFixture.repair_ready : actualPendingFixture.repair_after);
            if (mode === 'late-post') ui.props.accountId = 11; // 旧账号响应不能覆盖新页。
            post.resolve({ status: 'success', payload: after }); await action; await Vue.nextTick();
            if (mode === 'late-post') assert.equal(ui.state.tradeCheckReport.value, null);
            else {
              assert.deepEqual(clone(ui.state.tradeCheckReport.value), after); assert.deepEqual(Object.keys(ui.state.approvalRepairReasons), []); // 完整新报告及令牌替换旧草稿。
              assert.equal(formal ? ui.state.canRepairFormalApproval(target) : ui.state.canPromotePendingBatch(target), false); // 旧目标不复用新许可。
              assert.match(text(ui.root), /正式审批修复历史/); assert.equal(ui.rebuilds.length, 0); assert.equal(rebuildButton(ui.root).props.disabled, true); // 实际混合经济异常仍阻断，绝不自动重建。
            }
          }
        }
        assert.equal(ui.state.tradeCheckBusy.value, false); // 取消、错误及成功都能继续主动重新核查。
      } finally { ui.close(); }
    }
  }
}
{
  const ui = harness();
  await Vue.nextTick();
  ui.state.activePanelTab.value = 'overview';
  ui.props.tradeCheckFocus = { accountId: 10, tradeId: 511, tradeNo: 'TR-FOCUS' };
  await Vue.nextTick();
  assert.equal(ui.state.activePanelTab.value, 'rebuild');
  assert.equal(ui.state.activeRebuildTab.value, 'all');
  assert.match(text(ui.root), /核查目标：TR-FOCUS/);
  assert.equal(ui.apiCalls.includes('getSimTradingTradeDataCheck'), false);
  const payload = report();
  payload.groups[0].candidates = [{ id: 511 }];
  const scan = ui.state.checkTradeData(); ui.respond(payload); await scan; await Vue.nextTick();
  assert.match(text(ui.root), /包含所选成交/);
  assert.equal(ui.confirmations.length, 0);
  ui.props.trades[0].manual_note = '仅备注';
  assert.ok(ui.state.tradeCheckReport.value);
  ui.props.accountId = 11;
  await Vue.nextTick();
  assert.doesNotMatch(text(ui.root), /TR-FOCUS/);
  assert.equal(ui.state.tradeCheckReport.value, null);
  ui.close();
}
assert.doesNotMatch(descriptor.template.content, /v-html/); // 所有原始快照仅Vue安全文本渲染。
console.log(`通过：${scenarioCount} 个独立组件场景，${assertionCount} 条严格断言；实际SFC生产模式内联编译与Vue内存UI事件、PENDING独立确认/四字段/防重、草稿保留、重建阻断、完整委托29字段实际ID悬浮内容、历史快照来源/数量/异常/身份/风险/双向排序、悬停无API或审批突变。${actualPendingFixture ? ' 已包含实际新后端纯内存报告及确认后报告。' : ' 后端纯内存报告未运行：未发现隔离Python解释器。'} 未访问生产或真实浏览器。`); // 如实输出数量和验证边界，不声称生产或浏览器验收。