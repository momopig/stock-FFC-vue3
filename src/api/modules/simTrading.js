import qs from 'qs';

import request from '../common';
import { buildStockSearchParams } from '@/utils/stockSearchSource';

const API_PREFIX = '/stock-api/api/sim-trading';
// 交易工作台首屏/切换账户的关键请求必须可超时返回，避免后端通道阻塞时前端长期loading。
const SIM_TRADING_PAGE_REQUEST_TIMEOUT_MS = 15000;
const SIM_TRADING_HOT_CACHE_TTL_MS = 3000;
const inFlightRequestMap = new Map();
const hotResponseCacheMap = new Map();

function withInFlightRequest(cacheKey, requestFactory) {
  if (inFlightRequestMap.has(cacheKey)) {
    return inFlightRequestMap.get(cacheKey);
  }
  const promise = Promise.resolve()
    .then(requestFactory)
    .finally(() => {
      inFlightRequestMap.delete(cacheKey);
    });
  inFlightRequestMap.set(cacheKey, promise);
  return promise;
}

function readHotCache(cacheKey) {
  const cached = hotResponseCacheMap.get(cacheKey);
  if (!cached) {
    return null;
  }
  if (Date.now() > Number(cached.expiresAt || 0)) {
    hotResponseCacheMap.delete(cacheKey);
    return null;
  }
  return cached.value;
}

function writeHotCache(cacheKey, value, ttlMs = SIM_TRADING_HOT_CACHE_TTL_MS) {
  hotResponseCacheMap.set(cacheKey, {
    value,
    expiresAt: Date.now() + ttlMs,
  });
}

export async function getSimTradingAccounts() {
  return await request.get(`${API_PREFIX}/accounts`, {
    timeout: SIM_TRADING_PAGE_REQUEST_TIMEOUT_MS,
  });
}

export async function createSimTradingAccount(data) {
  return await request.post(`${API_PREFIX}/accounts`, data);
}

export async function updateSimTradingAccount(accountId, data) {
  return await request.patch(`${API_PREFIX}/accounts/${accountId}`, data);
}

export async function reorderSimTradingAccounts(accountIds = []) {
  return await request.post(`${API_PREFIX}/accounts/reorder`, {
    account_ids: accountIds,
  });
}

export async function getSimTradingAccountDetail(
  accountId,
  timeout = SIM_TRADING_PAGE_REQUEST_TIMEOUT_MS
) {
  const cacheKey = `account-detail:${Number(accountId)}`;
  const cached = readHotCache(cacheKey);
  if (cached) {
    return cached;
  }
  return await withInFlightRequest(cacheKey, async () => {
    const result = await request.get(`${API_PREFIX}/accounts/${accountId}`, {
      timeout,
    });
    writeHotCache(cacheKey, result);
    return result;
  });
}

export async function getSimTradingRuntimeHealth(accountId) {
  return await request.get(
    `${API_PREFIX}/accounts/${accountId}/runtime-health`
  );
}

export async function recoverSimTradingRuntime(accountId, data = {}) {
  return await request.post(
    `${API_PREFIX}/accounts/${accountId}/runtime-recover`,
    data
  );
}

export async function getSimTradingQmtReconcileStatus(accountId) {
  return await request.get(`${API_PREFIX}/accounts/${accountId}/qmt-reconcile`);
}

export async function runSimTradingQmtReconcile(accountId) {
  return await request.post(
    `${API_PREFIX}/accounts/${accountId}/qmt-reconcile`
  );
}

export async function updateSimTradingQmtReconcileSettings(
  accountId,
  data = {}
) {
  return await request.post(
    `${API_PREFIX}/accounts/${accountId}/qmt-reconcile/settings`,
    data
  );
}

export async function getSimTradingTradeExecutorConfig(accountId) {
  return await request.get(
    `${API_PREFIX}/accounts/${accountId}/trade-executor/config`
  );
}

export async function saveSimTradingTradeExecutorConfig(accountId, data) {
  return await request.post(
    `${API_PREFIX}/accounts/${accountId}/trade-executor/config`,
    data
  );
}

export async function resetSimTradingTradeExecutorConfig(accountId) {
  return await request.post(
    `${API_PREFIX}/accounts/${accountId}/trade-executor/reset-default`
  );
}

export async function copySimTradingTradeExecutorConfig(accountId, data) {
  return await request.post(
    `${API_PREFIX}/accounts/${accountId}/trade-executor/copy`,
    data
  );
}

export async function getSimTradingTradeExecutorLogs(accountId, params = {}) {
  const query = qs.stringify(params, { skipNulls: true });
  return await request.get(
    `${API_PREFIX}/accounts/${accountId}/trade-executor/logs${query ? `?${query}` : ''}`
  );
}

export async function getSimTradingTradeExecutorBatches(
  accountId,
  params = {}
) {
  const query = qs.stringify(params, { skipNulls: true });
  return await request.get(
    `${API_PREFIX}/accounts/${accountId}/trade-executor/batches${query ? `?${query}` : ''}`
  );
}

export async function getSimTradingTradeExecutorBatchChildren(
  accountId,
  batchId,
  params = {}
) {
  const query = qs.stringify(params, { skipNulls: true });
  return await request.get(
    `${API_PREFIX}/accounts/${accountId}/trade-executor/batches/${batchId}/children${query ? `?${query}` : ''}`
  );
}

export async function syncSimTradingTradeExecutorBatchStatus(
  accountId,
  batchId,
  data = {}
) {
  return await request.post(
    `${API_PREFIX}/accounts/${accountId}/trade-executor/batches/${batchId}/sync-status`,
    data
  );
}

export async function syncSimTradingTradeExecutorActiveBatches(
  accountId,
  params = {}
) {
  const query = qs.stringify(params, { skipNulls: true });
  return await request.post(
    `${API_PREFIX}/accounts/${accountId}/trade-executor/sync-active-batches${query ? `?${query}` : ''}`
  );
}

export async function replaySimTradingTradeExecutorConfig(
  accountId,
  data = {}
) {
  return await request.post(
    `${API_PREFIX}/accounts/${accountId}/trade-executor/replay`,
    data
  );
}

export async function generateSimTradingAccountChipPrices(accountId) {
  return await request.post(
    `${API_PREFIX}/accounts/${accountId}/chip-prices/generate`
  );
}

export async function depositSimTradingAccount(accountId, data) {
  return await request.post(
    `${API_PREFIX}/accounts/${accountId}/deposit`,
    data
  );
}

export async function withdrawSimTradingAccount(accountId, data) {
  return await request.post(
    `${API_PREFIX}/accounts/${accountId}/withdraw`,
    data
  );
}

export async function resetSimTradingAccount(accountId) {
  return await request.post(`${API_PREFIX}/accounts/${accountId}/reset`);
}

export async function deleteSimTradingAccount(accountId, data) {
  return await request.delete(`${API_PREFIX}/accounts/${accountId}`, {
    data,
  });
}

export async function getSimTradingCashFlows(accountId, params = {}) {
  const query = qs.stringify(params, { skipNulls: true });
  return await request.get(
    `${API_PREFIX}/accounts/${accountId}/cash-flows${query ? `?${query}` : ''}`,
    {
      timeout: SIM_TRADING_PAGE_REQUEST_TIMEOUT_MS,
    }
  );
}

export async function getSimTradingManualCashFlows(accountId, params = {}) {
  const query = qs.stringify(params, { skipNulls: true });
  return await request.get(
    `${API_PREFIX}/accounts/${accountId}/fund-management/manual-cash-flows${query ? `?${query}` : ''}`
  );
}

export async function createSimTradingManualCashFlow(accountId, data) {
  return await request.post(
    `${API_PREFIX}/accounts/${accountId}/fund-management/manual-cash-flows`,
    data
  );
}

export async function updateSimTradingManualCashFlow(
  accountId,
  cashFlowId,
  data
) {
  return await request.patch(
    `${API_PREFIX}/accounts/${accountId}/fund-management/manual-cash-flows/${cashFlowId}`,
    data
  );
}

export async function deleteSimTradingManualCashFlow(accountId, cashFlowId) {
  return await request.delete(
    `${API_PREFIX}/accounts/${accountId}/fund-management/manual-cash-flows/${cashFlowId}`
  );
}

export async function getSimTradingMaxAvailableCashSettings(accountId) {
  return await request.get(
    `${API_PREFIX}/accounts/${accountId}/fund-management/max-available-cash`
  );
}

export async function updateSimTradingMaxAvailableCashSettings(
  accountId,
  data
) {
  return await request.post(
    `${API_PREFIX}/accounts/${accountId}/fund-management/max-available-cash`,
    data
  );
}

export async function getSimTradingAccountActivity(
  accountId,
  params = {},
  timeout = SIM_TRADING_PAGE_REQUEST_TIMEOUT_MS
) {
  const query = qs.stringify(params, { skipNulls: true });
  return await request.get(
    `${API_PREFIX}/accounts/${accountId}/activity${query ? `?${query}` : ''}`,
    {
      timeout,
    }
  );
}

export async function updateSimTradingActivityOrder(
  accountId,
  orderId,
  data = {}
) {
  return await request.patch(
    `${API_PREFIX}/accounts/${accountId}/activity/orders/${orderId}`,
    data
  );
}

export async function deleteSimTradingActivityOrder(accountId, orderId) {
  return await request.delete(
    `${API_PREFIX}/accounts/${accountId}/activity/orders/${orderId}`
  );
}

export async function updateSimTradingActivityTrade(
  accountId,
  tradeId,
  data = {}
) {
  return await request.patch(
    `${API_PREFIX}/accounts/${accountId}/activity/trades/${tradeId}`,
    data
  );
}

export function editSimTradingTradeLedger(accountId, tradeId, data) {
  return request.patch(`${API_PREFIX}/accounts/${accountId}/activity/trades/${tradeId}/ledger-edit`, data);
}

export function editSimTradingOrderLedger(accountId, orderId, data) {
  return request.patch(`${API_PREFIX}/accounts/${accountId}/activity/orders/${orderId}/ledger-edit`, data);
}

export function listSimTradingOrderLedgerFills(accountId, orderId) {
  return request.get(`${API_PREFIX}/accounts/${accountId}/activity/orders/${orderId}/ledger-edit/fills`);
}

export function updateSimTradingTradeReplayInclusion(accountId, tradeId, included) {
  return request.patch(`${API_PREFIX}/accounts/${accountId}/activity/trades/${tradeId}/replay-inclusion`, {
    profit_replay_included: included,
  });
}

export function updateSimTradingTradePositionCheck(accountId, tradeId, skip) {
  return request.patch(`${API_PREFIX}/accounts/${accountId}/activity/trades/${tradeId}/position-check`, {
    profit_replay_skip_position_check: skip,
  });
}

export function reviewSimTradingTradeDelete(accountId, tradeId, review = null) {
  const url = `${API_PREFIX}/accounts/${accountId}/activity/trades/${tradeId}/delete-review`;
  return review ? request.post(url, review) : request.get(url);
}

export async function deleteSimTradingActivityTrade(accountId, tradeId) {
  return await request.delete(
    `${API_PREFIX}/accounts/${accountId}/activity/trades/${tradeId}`
  );
}

export async function getSimTradingProfitAnalysisOverview(
  accountId,
  params = {}
) {
  const query = qs.stringify(params, { skipNulls: true });
  const cacheKey = `profit-overview:${Number(accountId)}:${query}`;
  const cached = readHotCache(cacheKey);
  if (cached) {
    return cached;
  }
  return await withInFlightRequest(cacheKey, async () => {
    const result = await request.get(
      `${API_PREFIX}/accounts/${accountId}/profit-analysis/overview${query ? `?${query}` : ''}`,
      {
        timeout: SIM_TRADING_PAGE_REQUEST_TIMEOUT_MS,
      }
    );
    writeHotCache(cacheKey, result);
    return result;
  });
}

export async function getSimTradingProfitAnalysisCalendar(
  accountId,
  params = {}
) {
  const query = qs.stringify(params, { skipNulls: true });
  const cacheKey = `profit-calendar:${Number(accountId)}:${query}`;
  const cached = readHotCache(cacheKey);
  if (cached) {
    return cached;
  }
  return await withInFlightRequest(cacheKey, async () => {
    const result = await request.get(
      `${API_PREFIX}/accounts/${accountId}/profit-analysis/calendar${query ? `?${query}` : ''}`,
      {
        timeout: SIM_TRADING_PAGE_REQUEST_TIMEOUT_MS,
      }
    );
    writeHotCache(cacheKey, result);
    return result;
  });
}

export async function getSimTradingProfitAnalysisDailyStocks(
  accountId,
  params = {}
) {
  const query = qs.stringify(params, { skipNulls: true });
  return await request.get(
    `${API_PREFIX}/accounts/${accountId}/profit-analysis/daily-stocks${query ? `?${query}` : ''}`,
    {
      timeout: SIM_TRADING_PAGE_REQUEST_TIMEOUT_MS,
    }
  );
}

export async function getSimTradingProfitAnalysisDailyAccounts(
  accountId,
  params = {}
) {
  const query = qs.stringify(params, { skipNulls: true });
  return await request.get(
    `${API_PREFIX}/accounts/${accountId}/profit-analysis/daily-accounts${query ? `?${query}` : ''}`,
    {
      timeout: SIM_TRADING_PAGE_REQUEST_TIMEOUT_MS,
    }
  );
}

export async function updateSimTradingProfitDailyStockSnapshot(
  accountId,
  snapshotId,
  data = {}
) {
  return await request.patch(
    `${API_PREFIX}/accounts/${accountId}/profit-analysis/daily-stocks/${snapshotId}`,
    data
  );
}

export async function deleteSimTradingProfitDailyStockSnapshot(
  accountId,
  snapshotId
) {
  return await request.delete(
    `${API_PREFIX}/accounts/${accountId}/profit-analysis/daily-stocks/${snapshotId}`
  );
}

// 按选中的正整数快照 ID 批量删除股票每日盈亏记录，保留统一响应中的删除数量。
export async function batchDeleteSimTradingProfitDailyStockSnapshots(accountId, snapshotIds) {
  return await request.post( // 使用批量删除专用 POST 接口。
    `${API_PREFIX}/accounts/${accountId}/profit-analysis/daily-stocks/batch-delete`,
    { snapshot_ids: snapshotIds } // 请求体仅包含待删除快照 ID。
  );
}

export async function updateSimTradingProfitDailyAccountSnapshot(
  accountId,
  snapshotId,
  data = {}
) {
  return await request.patch(
    `${API_PREFIX}/accounts/${accountId}/profit-analysis/daily-accounts/${snapshotId}`,
    data
  );
}

export async function deleteSimTradingProfitDailyAccountSnapshot(
  accountId,
  snapshotId
) {
  return await request.delete(
    `${API_PREFIX}/accounts/${accountId}/profit-analysis/daily-accounts/${snapshotId}`
  );
}

// 按选中的正整数快照 ID 批量删除账号每日盈亏记录，保留统一响应中的删除数量。
export async function batchDeleteSimTradingProfitDailyAccountSnapshots(accountId, snapshotIds) {
  return await request.post( // 使用批量删除专用 POST 接口。
    `${API_PREFIX}/accounts/${accountId}/profit-analysis/daily-accounts/batch-delete`,
    { snapshot_ids: snapshotIds } // 请求体仅包含待删除快照 ID。
  );
}

export async function getSimTradingTradeDataCheck(accountId) { // 手动获取当前账号完整核查报告，不缓存令牌。
  return await request.get( // 核查接口只读，完整历史扫描使用独立超时。
    `${API_PREFIX}/accounts/${accountId}/profit-analysis/trade-data-check`, // 沿用交易账号接口前缀。
    { timeout: 60000 } // 允许全量历史检查，避免无限等待。
  ); // 返回统一响应中的报告，由界面读取 payload。
} // 仅由模拟盘核查按钮主动调用。

export async function previewSimTradingPositionRepair(accountId, { scan_token, group_id }) {
  // 只读复核使用 POST 传递来源令牌，不写入审批。
  return request.post(`${API_PREFIX}/accounts/${accountId}/profit-analysis/trade-data-check/preview-position-repair`, { scan_token, group_id }, { timeout: 60000 });
}

export async function confirmSimTradingTradeDataCheck(accountId, data) { // 显式确认一个服务端已证明的组。
  return await request.post( // 不重试确认写请求，避免重复批准。
    `${API_PREFIX}/accounts/${accountId}/profit-analysis/trade-data-check/confirm`, // 使用逐组确认接口。
    { scan_token: data.scan_token, group_id: data.group_id, keep_trade_id: data.keep_trade_id, reason: data.reason, ...(data.position_group_id ? { position_group_id: data.position_group_id } : {}) }, // 程序引导确认额外绑定持仓差异组。
    { timeout: 60000 } // 确认包含重新核查及账号锁等待。
  ); // 直接返回确认后的最新报告，不额外自动扫描。
} // 审批不修改原始成交或真实资金。

export async function withdrawSimTradingTradeDataCheckPending(accountId, data) { // 人工撤回当前报告明确标记的失效待处理批次。
  return await request.post( // 写请求不自动重试，服务端锁后复核完整来源和列表索引。
    `${API_PREFIX}/accounts/${accountId}/profit-analysis/trade-data-check/withdraw-pending`, // 单批撤回并完整归档，不删除经济记录。
    { scan_token: data.scan_token, batch_index: data.batch_index, reason: data.reason }, // 不允许客户端伪造操作人或归档批次。
    { timeout: 60000 } // 撤回包含完整扫描与账号行锁等待。
  ); // 返回撤回后的最新报告，仍由服务端决定剩余确认与重建能力。
} // 不是清空审批或自动应用待处理政策。

export async function repairSimTradingTradeApproval(accountId, data) { // 显式正式审批归档撤回或有效待处理重新核验转正式。
  return await request.post( // 写请求不自动重试，源版本和操作类型由后端锁后重核。
    `${API_PREFIX}/accounts/${accountId}/profit-analysis/trade-data-check/repair-approval`, // 不删除原始交易或真实资金。
    { scan_token: data.scan_token, operation: data.operation, batch_index: data.batch_index ?? null, reason: data.reason, ...(data.trade_id ? { trade_id: data.trade_id } : {}) },
    { timeout: 60000 } // 包含完整历史扫描及账号锁等待。
  ); // 返回新报告，不自动提交下一组或重建。
} // 正式修复历史由服务端完整归档。

export async function rebuildAccountProfitSnapshot(accountId, data = {}) {
  return await request.post(
    `${API_PREFIX}/accounts/${accountId}/profit-analysis/rebuild-snapshot`,
    data,
    {
      timeout: SIM_TRADING_PAGE_REQUEST_TIMEOUT_MS,
    }
  );
}

export async function getProfitRebuildTaskProgress(accountId, taskId) {
  return await request.get(
    `${API_PREFIX}/accounts/${accountId}/profit-analysis/rebuild-task/${taskId}`,
    {
      timeout: SIM_TRADING_PAGE_REQUEST_TIMEOUT_MS,
    }
  );
}

// 读取服务端归档，不触发盈亏重算。
export async function getLatestFullProfitRebuild(accountId) {
  return await request.get(
    `${API_PREFIX}/accounts/${accountId}/profit-analysis/latest-full-rebuild`,
    { timeout: SIM_TRADING_PAGE_REQUEST_TIMEOUT_MS }
  );
}

export async function getSimTradingTAnalysis(accountId, params = {}) {
  const query = qs.stringify(params, { skipNulls: true });
  const cacheKey = `t-analysis:${Number(accountId)}:${query}`;
  const cached = readHotCache(cacheKey);
  if (cached) {
    return cached;
  }
  return await withInFlightRequest(cacheKey, async () => {
    const result = await request.get(
      `${API_PREFIX}/accounts/${accountId}/t-analysis${query ? `?${query}` : ''}`,
      {
        timeout: SIM_TRADING_PAGE_REQUEST_TIMEOUT_MS,
      }
    );
    writeHotCache(cacheKey, result);
    return result;
  });
}

export async function createSimTradingOrder(data) {
  return await request.post(`${API_PREFIX}/orders`, data);
}

export async function createSimTradingConditionOrder(data) {
  return await request.post(`${API_PREFIX}/condition-orders`, data);
}

export async function cancelSimTradingOrder(orderId) {
  return await request.post(`${API_PREFIX}/orders/${orderId}/cancel`);
}

export async function cancelSimTradingConditionOrder(
  conditionOrderId,
  params = {}
) {
  const query = qs.stringify(params, { skipNulls: true });
  return await request.post(
    `${API_PREFIX}/condition-orders/${conditionOrderId}/cancel${query ? `?${query}` : ''}`
  );
}

export async function getSimTradingOrders(params = {}) {
  const query = qs.stringify(params, { skipNulls: true });
  return await request.get(`${API_PREFIX}/orders${query ? `?${query}` : ''}`);
}

export async function getSimTradingConditionOrders(accountId, params = {}) {
  const query = qs.stringify(params, { skipNulls: true });
  return await request.get(
    `${API_PREFIX}/accounts/${accountId}/condition-orders${query ? `?${query}` : ''}`
  );
}

export async function getSimTradingOrderDetail(orderId) {
  return await request.get(`${API_PREFIX}/orders/${orderId}`);
}

export async function getSimTradingPositionList(accountId, params = {}) {
  const query = qs.stringify(params, { skipNulls: true });
  return await request.get(
    `${API_PREFIX}/accounts/${accountId}/positions${query ? `?${query}` : ''}`
  );
}

export async function getSimTradingPositionDetail(accountId, positionId) {
  return await request.get(
    `${API_PREFIX}/accounts/${accountId}/positions/${positionId}`
  );
}

export async function getSimTradingTPositionMonitorOverview(accountId) {
  return await request.get(
    `${API_PREFIX}/accounts/${accountId}/t-position-monitors/overview`
  );
}

export async function getSimTradingTPositionMonitors(accountId, params = {}) {
  const query = qs.stringify(params, { skipNulls: true });
  return await request.get(
    `${API_PREFIX}/accounts/${accountId}/t-position-monitors${query ? `?${query}` : ''}`
  );
}

export async function createSimTradingTPositionMonitor(accountId, data) {
  return await request.post(
    `${API_PREFIX}/accounts/${accountId}/t-position-monitors`,
    data
  );
}

export async function updateSimTradingTPositionMonitor(
  accountId,
  monitorId,
  data
) {
  return await request.patch(
    `${API_PREFIX}/accounts/${accountId}/t-position-monitors/${monitorId}`,
    data
  );
}

export async function pauseSimTradingTPositionMonitor(
  accountId,
  monitorId,
  data
) {
  return await request.post(
    `${API_PREFIX}/accounts/${accountId}/t-position-monitors/${monitorId}/pause`,
    data
  );
}

export async function resumeSimTradingTPositionMonitor(
  accountId,
  monitorId,
  data
) {
  return await request.post(
    `${API_PREFIX}/accounts/${accountId}/t-position-monitors/${monitorId}/resume`,
    data
  );
}

export async function manualCloseSimTradingTPositionMonitor(
  accountId,
  monitorId,
  data
) {
  return await request.post(
    `${API_PREFIX}/accounts/${accountId}/t-position-monitors/${monitorId}/manual-close`,
    data
  );
}

export async function getSimTradingTPositionMonitorLogs(
  accountId,
  params = {}
) {
  const query = qs.stringify(params, { skipNulls: true });
  return await request.get(
    `${API_PREFIX}/accounts/${accountId}/t-position-monitor-logs${query ? `?${query}` : ''}`
  );
}

export async function scanSimTradingTPositionMonitors(accountId) {
  return await request.post(
    `${API_PREFIX}/accounts/${accountId}/t-position-monitors/scan`
  );
}

export async function syncSimTradingTPositionMonitors(accountId) {
  return await request.post(
    `${API_PREFIX}/accounts/${accountId}/t-position-monitors/sync`
  );
}

export async function updateSimTradingPosition(accountId, positionId, data) {
  return await request.patch(
    `${API_PREFIX}/accounts/${accountId}/positions/${positionId}`,
    data
  );
}

export async function getSimTradingTrades(params = {}) {
  const query = qs.stringify(params, { skipNulls: true });
  return await request.get(`${API_PREFIX}/trades${query ? `?${query}` : ''}`);
}

export async function searchSimTradingStocks(search, onlyA = false) {
  const query = qs.stringify(buildStockSearchParams(search, onlyA, 20));
  return await request.get(`/stock-api/api/stock/search?${query}`);
}
