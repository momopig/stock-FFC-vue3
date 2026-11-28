<template>
  <section class="trade-check-replay-details">
    <el-button size="small" native-type="button" :aria-expanded="open" @click="$emit('toggle')">
      {{ open ? '收起累计明细' : '查看回放累计明细' }}
      <template v-if="prefix">（{{ prefix.row_count }} 笔）</template>
    </el-button>
    <template v-if="open">
      <h5>历史回放持仓逐笔累计</h5>
      <label v-if="tradeIds.length > 1">
        截止成交（不含本笔）
        <select :value="anchorId" @change="selectedTradeId = Number($event.target.value)">
          <option v-for="id in tradeIds" :key="id" :value="id">成交 #{{ id }}</option>
        </select>
      </label>
      <p v-else-if="anchorId">截止成交 #{{ anchorId }}（不含本笔）</p>
      <p v-if="!tradeIds.length && !prefix" role="status">此表没有可定位的成交记录。</p>
      <p v-else-if="!prefix" role="status">本次报告没有该笔成交的回放明细；成交可能缺失、字段无效，或后端尚未更新。</p>
      <template v-else>
        <p>从 0 股开始，只取同账号、同股票、同市场、同币种的成交，按成交时间、成交 ID 升序计算。不使用快照补数。</p>
        <p v-if="summary">计入买入 {{ quantity(summary.buy_quantity) }} − 计入卖出 {{ quantity(summary.sell_quantity) }} = {{ quantity(summary.buy_quantity - summary.sell_quantity) }}。</p>
        <p v-if="!prefix.row_count">本笔之前没有可列出的同标的成交。</p>
        <template v-else>
          <el-table :data="pageRows" :row-class-name="({ row }) => row.status === 'EXCLUDED' ? 'replay-excluded-row' : ''" border size="small">
            <el-table-column prop="trade_id" label="成交 ID" width="100" sortable />
            <el-table-column prop="trade_no" label="成交号" min-width="175" />
            <el-table-column prop="order_id" label="委托 ID" width="100" sortable />
            <el-table-column prop="traded_time" label="成交时间" width="180"><template #default="{ row }">{{ formatTime(row.traded_time) }}</template></el-table-column>
            <el-table-column label="方向" width="75"><template #default="{ row }">{{ row.direction === 'BUY' ? '买入' : '卖出' }}</template></el-table-column>
            <el-table-column prop="fill_quantity" label="成交股数" width="105" sortable />
            <el-table-column prop="quantity_before" label="累计前" width="105" sortable />
            <el-table-column prop="quantity_delta" label="计入变动" width="105" sortable><template #default="{ row }">{{ quantity(row.quantity_delta, true) }}</template></el-table-column>
            <el-table-column prop="quantity_after" label="累计后" width="105" sortable />
            <el-table-column label="计入状态" min-width="190">
              <template #default="{ row }">{{ row.status === 'EXCLUDED' ? (overrides?.[row.trade_id] === false ? '手动设为不计入' : '正式排除，不计入') : row.status === 'PROPOSED_SKIP' ? '核查暂跳过，未正式排除' : '计入本次累计' }}</template>
            </el-table-column>
            <el-table-column label="操作" :min-width="canEdit ? 225 : 155" class-name="replay-row-actions">
              <template #default="{ row }">
                <el-button v-if="canEdit && row.fill_price != null" link type="primary" :disabled="busy" @click="$emit('edit-trade', row)">编辑成交</el-button>
                <el-button v-if="canDelete" link type="danger" :disabled="busy" @click="$emit('review-delete', row)">删除</el-button>
                <el-button v-if="canToggleInclusion" link type="warning" :disabled="busy" @click="$emit('toggle-inclusion', row)">
                  {{ row.status === 'EXCLUDED' ? '恢复计入' : '设为不计入' }}
                </el-button>
                <span v-if="!(canEdit && row.fill_price != null) && !canDelete && !canToggleInclusion">—</span>
              </template>
            </el-table-column>
          </el-table>
          <el-pagination v-if="prefix.row_count > pageSize" v-model:current-page="page"
            :page-size="pageSize" :total="prefix.row_count" layout="prev, pager, next, total" />
        </template>
      </template>
    </template>
    <section v-if="showAccountReplay && anchorId" class="trade-check-pre-trade-overview">
      <h5>交易前账号概览和持仓情况（回放重算）</h5>
      <p v-if="!open">展开「查看回放累计明细」可查看全账户重算结果。</p>
      <p v-else-if="!overview">本次报告无该笔的账户回放数据，请确认后端已更新且成交来源有效。</p>
      <template v-else>
        <p>截至成交 #{{ anchorId }} 之前。账号概览与全量盈亏重建采用同一计入口径；逐笔调查中“核查暂跳过”不等于正式排除。</p>
        <h6>账号概览 · 持有 {{ holdingCount }} 个标的</h6>
        <p>按币种分开核算。现金按结算和资金流水重算，不用成交净额补齐缺失结算，也不计入同一时间戳无法判序的跨表流水。持仓按成交日前最近可核验的不复权收盘价估值，缺价不补零。</p>
        <p>系统未保存历史交易资金限额，不用当前限额补算。实际可用资金是扣除冻结后的现金，未扣交易限额。</p>
        <p v-if="!valuationLoaded">请重新点击「检查交易数据」加载历史估值。</p>
        <p v-for="notice in valuationNotices" :key="notice" role="status">{{ notice }}</p>
        <el-table :data="overview.currencies" size="small" border empty-text="截至本笔前暂无出入金或计入成交">
          <el-table-column prop="currency" label="币种" width="85" />
          <el-table-column v-for="[key, label] in cashFields" :key="key" :prop="key" :label="label"
            min-width="140" sortable :sort-method="(a, b) => compareAmount(a, b, key)">
            <template #default="{ row }">
              <span :class="pnlClass(row, key)">{{ overviewValue(row, key) }}</span>
            </template>
          </el-table-column>
        </el-table>
        <h6>全账户持仓</h6>
        <p v-if="positions.some((row) => row.quantity < 0)" role="status">存在超卖差额，负数量不是正常持仓，不能用于确认账本余额。</p>
        <el-table :data="positions" size="small" border empty-text="截至本笔前无持仓">
          <el-table-column prop="stock_name" label="股票名称" min-width="130" />
          <el-table-column prop="stock_code" label="股票代码" min-width="120" />
          <el-table-column prop="exchange_code" label="市场" width="80" />
          <el-table-column prop="currency" label="币种" width="80" />
          <el-table-column prop="quantity" label="持仓数量" width="120" sortable />
          <el-table-column v-for="[key, label] in costFields" :key="key" :prop="key" :label="label"
            min-width="130" sortable :sort-method="(a, b) => compareAmount(a, b, key)">
            <template #default="{ row }">{{ row[key] ?? '无法核算' }}</template>
          </el-table-column>
        </el-table>
      </template>
    </section>
  </section>
</template>

<script setup>
import { computed, ref, watch } from 'vue';

const props = defineProps({
  open: Boolean,
  tradeIds: { type: Array, required: true },
  details: Object,
  overrides: Object,
  legacyPrefix: Object,
  legacySummary: Object,
  preview: Object,
  showAccountReplay: Boolean,
  canEdit: Boolean,
  canDelete: Boolean,
  canToggleInclusion: Boolean,
  busy: Boolean,
  formatTime: { type: Function, required: true },
  quantity: { type: Function, required: true },
});
defineEmits(['toggle', 'edit-trade', 'review-delete', 'toggle-inclusion']);

const selectedTradeId = ref(null);
const page = ref(1);
const pageSize = 20;
const anchorId = computed(() => selectedTradeId.value ?? props.tradeIds[0]);
const overview = computed(() => props.open && props.showAccountReplay
  ? props.details?.account_replay?.anchors?.[anchorId.value] : null);
const cashFields = [
  ['current_total_asset', '当前总资产'], ['available_cash', '可用资金'],
  ['non_tradable_available_cash', '不可交易可用资金'], ['frozen_cash', '冻结资金'],
  ['position_market_value', '持仓市值'], ['historical_profit', '历史盈亏'],
  ['position_profit', '持仓盈亏'], ['position_ratio', '仓位比例'],
  ['actual_available_cash', '实际可用资金（未扣限额）'], ['estimated_cash', '现金合计（含冻结）'],
  ['net_deposits', '净入金'], ['net_trade_cash', '成交结算净收支'],
];
const limitFields = new Set(['available_cash', 'non_tradable_available_cash']);
const profitFields = new Set(['historical_profit', 'position_profit']);
const valuationNotices = computed(() => props.details?.account_replay?.valuation_notices ?? []);
const valuationLoaded = computed(() => Array.isArray(props.details?.account_replay?.valuation_notices));
const costFields = [['avg_cost_price', '持仓均价'], ['total_cost_amount', '持仓成本']];
const positions = computed(() => {
  if (!overview.value) return [];
  return Object.values(props.details.account_replay.series).flatMap((series) => {
    // 查找严格早于所选成交的最后一个持仓状态。
    let low = 0;
    let high = series.length;
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      if (series[mid].index < overview.value.index) low = mid + 1;
      else high = mid;
    }
    return low && series[low - 1].quantity !== 0 ? [series[low - 1]] : [];
  });
});
const holdingCount = computed(() => positions.value.filter((row) => row.quantity > 0).length);

function compareAmount(a, b, key) {
  if (a[key] == null) return b[key] == null ? 0 : -1;
  if (b[key] == null) return 1;
  return Number(a[key]) - Number(b[key]);
}
// 不把缺证的限额、冻结或估值显示为零。
function overviewValue(row, key) {
  if (row[key] == null) {
    if (limitFields.has(key)) return '缺历史限额';
    if (key === 'frozen_cash' && row.freeze_note) return row.freeze_note;
    if (key === 'estimated_cash' && row.cash_note) return row.cash_note;
    if (key === 'actual_available_cash' && (row.cash_note || row.freeze_note)) return row.cash_note || row.freeze_note;
    return '无法核算';
  }
  return key === 'position_ratio' ? `${row[key]}%` : row[key];
}
function pnlClass(row, key) {
  if (!profitFields.has(key) || row[key] == null) return '';
  const value = Number(row[key]);
  return value > 0 ? 'replay-profit-positive' : value < 0 ? 'replay-profit-negative' : '';
}
// 程序复核和旧版组级明细只对应单一截止点；普通成交表按所选成交取共享序列。
const preview = computed(() => props.tradeIds.length <= 1 ? props.preview : null);
const tradePrefix = computed(() => props.details?.trade_prefixes?.[anchorId.value]);
const prefix = computed(() => preview.value ? { row_count: preview.value.rows.length }
  : tradePrefix.value ?? (props.tradeIds.length <= 1 ? props.legacyPrefix : null));
const summary = computed(() => preview.value ?? tradePrefix.value ?? props.legacySummary);
const pageRows = computed(() => {
  const rows = preview.value?.rows ?? props.details?.series?.[prefix.value?.series_id] ?? [];
  const start = (page.value - 1) * pageSize;
  return rows.slice(start, Math.min(start + pageSize, prefix.value.row_count));
});

watch(() => props.open, (open) => {
  if (!open) selectedTradeId.value = null;
});
watch([() => props.open, anchorId, prefix], () => {
  if (props.open) page.value = Math.max(1, Math.ceil((prefix.value?.row_count ?? 0) / pageSize));
}, { immediate: true });
</script>

<style scoped>
.trade-check-replay-details {
  margin: 8px 0;
}

.trade-check-replay-details select {
  margin-left: 8px;
}

.trade-check-pre-trade-overview {
  margin: 12px 0;
  padding: 10px 12px;
  border: 1px solid var(--el-border-color-light);
  border-radius: var(--el-border-radius-base);
}

.trade-check-pre-trade-overview h5,
.trade-check-pre-trade-overview h6 {
  margin: 8px 0;
}

.replay-profit-positive { color: #d93025; }
.replay-profit-negative { color: #137333; }

:deep(.replay-excluded-row > td:not(.replay-row-actions) > .cell) {
  text-decoration: line-through;
}
</style>
