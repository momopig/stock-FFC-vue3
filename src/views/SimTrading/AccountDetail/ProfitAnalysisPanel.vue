<template>
  <div class="profit-analysis-panel">
    <el-tabs v-model="activePanelTab">
      <el-tab-pane label="盈亏概览" name="overview" lazy>
        <div class="profit-toolbar">
          <el-tabs
            v-model="overviewRangeType"
            class="profit-range-tabs"
            @tab-change="handleOverviewRangeChange"
          >
            <el-tab-pane
              v-for="item in OVERVIEW_RANGE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :name="item.value"
              lazy
            />
          </el-tabs>
          <div class="profit-toolbar__actions">
            <el-date-picker
              v-if="overviewRangeType === 'custom'"
              v-model="overviewCustomDateRange"
              type="daterange"
              range-separator="至"
              start-placeholder="开始日期"
              end-placeholder="结束日期"
              value-format="YYYY-MM-DD"
              @change="handleCustomRangeChange"
            />
            <el-button :loading="overviewLoading" @click="refreshOverview"
              >刷新概览</el-button
            >
          </div>
        </div>

        <div v-loading="overviewLoading" class="profit-content-shell">
          <div class="profit-summary-grid">
            <div class="profit-summary-card emphasize-card">
              <span>{{ overviewRangeLabel }}收益额</span>
              <strong :class="profitClass(overviewSummary.profit_amount)">{{
                formatMoney(overviewSummary.profit_amount)
              }}</strong>
              <small>{{ rangeDescriptionText }}</small>
            </div>
            <div class="profit-summary-card">
              <span>{{ overviewRangeLabel }}收益率</span>
              <strong :class="profitClass(overviewSummary.profit_amount)">{{
                formatPercent(overviewSummary.profit_rate)
              }}</strong>
              <small>按期间基准资产或净入金估算</small>
            </div>
            <div class="profit-summary-card">
              <span>期末总资产</span>
              <strong>{{
                formatMoney(overviewSummary.current_total_asset)
              }}</strong>
              <small>现金 + 持仓市值</small>
            </div>
            <div class="profit-summary-card">
              <span>期间净入金</span>
              <strong>{{
                formatMoney(overviewSummary.net_capital_input)
              }}</strong>
              <small>入金 - 出金</small>
            </div>
            <div class="profit-summary-card">
              <span>期末持仓市值</span>
              <strong>{{ formatMoney(overviewSummary.market_value) }}</strong>
              <small>按有效结束日估值</small>
            </div>
            <div class="profit-summary-card">
              <span>胜负天数</span>
              <strong>{{
                `${overviewSummary.positive_days || 0} / ${overviewSummary.negative_days || 0}`
              }}</strong>
              <small>盈利天 / 亏损天</small>
            </div>
          </div>

          <div class="overview-content-tabs">
            <el-tabs v-model="activeOverviewContentTab">
              <el-tab-pane label="股票收益排行榜" name="ranking" />
              <el-tab-pane label="股票每日盈亏列表" name="daily-stocks" lazy />
              <el-tab-pane
                label="账号每日盈亏列表"
                name="daily-accounts"
                lazy
              />
              <el-tab-pane label="资产轨迹" name="curve" lazy />
            </el-tabs>
          </div>

          <div
            v-if="activeOverviewContentTab === 'curve'"
            class="profit-module-grid"
          >
            <section class="profit-card curve-card">
              <div class="profit-card__header">
                <div>
                  <h3>资产轨迹</h3>
                  <p>展示 {{ overviewRangeLabel }}内账号总资产的变化轨迹。</p>
                </div>
                <div class="curve-header-metrics">
                  <span>有效区间：{{ effectiveDateRangeText }}</span>
                </div>
              </div>

              <div v-if="curveCoordinates.length" class="curve-shell">
                <div class="curve-y-axis">
                  <span
                    v-for="item in curveAxisLabels"
                    :key="`axis-${item.label}`"
                    >{{ item.label }}</span
                  >
                </div>
                <div class="curve-canvas-shell curve-panel">
                  <svg
                    viewBox="0 0 720 220"
                    preserveAspectRatio="none"
                    class="curve-svg"
                  >
                    <defs>
                      <linearGradient
                        id="profitCurveFill"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="0%"
                          stop-color="#0f766e"
                          stop-opacity="0.28"
                        />
                        <stop
                          offset="100%"
                          stop-color="#0f766e"
                          stop-opacity="0.04"
                        />
                      </linearGradient>
                    </defs>
                    <path :d="curveAreaPath" fill="url(#profitCurveFill)" />
                    <path :d="curveLinePath" class="curve-line" />
                  </svg>
                  <div class="curve-interaction-layer">
                    <el-tooltip
                      v-for="item in curveCoordinates"
                      :key="`tooltip-${item.date}`"
                      placement="top"
                      effect="light"
                    >
                      <template #content>
                        <div class="curve-tooltip">
                          <div class="curve-tooltip__title">
                            {{ item.date }}
                          </div>
                          <div>
                            {{
                              `当日盈亏：${formatMoney(item.day_profit_amount)}`
                            }}
                          </div>
                          <div>
                            {{
                              `当日收益率：${formatPercent(item.day_profit_rate)}`
                            }}
                          </div>
                          <div>{{ getCurveReasonText(item) }}</div>
                          <div v-if="getTradeEventText(item.date)">
                            {{ `关联交易：${getTradeEventText(item.date)}` }}
                          </div>
                          <div v-if="getCashFlowEventText(item.date)">
                            {{ `资金变动：${getCashFlowEventText(item.date)}` }}
                          </div>
                        </div>
                      </template>
                      <button
                        type="button"
                        class="curve-marker"
                        :style="getCurveMarkerStyle(item)"
                        :aria-label="`${item.date} 资产轨迹节点`"
                      />
                    </el-tooltip>
                  </div>
                  <div class="curve-x-axis">
                    <span>{{ curveStartLabel }}</span>
                    <span>{{ curveEndLabel }}</span>
                  </div>
                </div>
              </div>
              <el-empty
                v-else
                :description="curveEmptyDescription"
                :image-size="90"
              />
            </section>
          </div>

          <div
            v-else-if="activeOverviewContentTab === 'ranking'"
            class="profit-module-grid ranking-only-grid"
          >
            <section class="profit-card ranking-card">
              <div class="profit-card__header">
                <div>
                  <h3>股票收益排行榜</h3>
                  <p>按当前时间级别统计股票盈亏贡献，便于快速复盘。</p>
                </div>
              </div>

              <el-table
                class="stock-ranking-table"
                :data="rankingTableData"
                border
                :empty-text="rankingEmptyText"
              >
                <el-table-column
                  prop="stock_name"
                  label="股票名称"
                  min-width="140"
                >
                  <template #default="scope">
                    <div class="ranking-name-cell">
                      <button
                        type="button"
                        class="ranking-link-button"
                        @click="openBaiduStockPage(scope.row)"
                      >
                        <span>{{ formatRankingStockName(scope.row) }}</span>
                      </button>
                    </div>
                  </template>
                </el-table-column>
                <el-table-column prop="stock_code" label="代码" width="120" />
                <el-table-column
                  prop="profit_amount"
                  label="股票盈亏"
                  width="140"
                  sortable
                >
                  <template #default="scope">
                    <span :class="profitClass(scope.row.profit_amount)">{{
                      formatMoney(scope.row.profit_amount)
                    }}</span>
                  </template>
                </el-table-column>
                <el-table-column
                  prop="profit_rate"
                  label="收益率"
                  width="120"
                  sortable
                >
                  <template #default="scope">
                    <span :class="profitClass(scope.row.profit_amount)">{{
                      formatPercent(scope.row.profit_rate)
                    }}</span>
                  </template>
                </el-table-column>
                <el-table-column label="持仓日期区间" min-width="210">
                  <template #default="scope">{{
                    formatHoldingDateRange(scope.row)
                  }}</template>
                </el-table-column>
                <el-table-column
                  prop="holding_days"
                  label="持仓天数"
                  width="120"
                  sortable
                >
                  <template #default="scope">{{
                    formatHoldingDays(scope.row.holding_days)
                  }}</template>
                </el-table-column>
                <el-table-column label="操作" width="180" fixed="right">
                  <template #default="scope">
                    <el-space>
                      <el-button
                        link
                        type="primary"
                        @click="openHistoryTradesPage(scope.row)"
                      >
                        历史成交
                      </el-button>
                      <el-button link @click="openBaiduStockPage(scope.row)">
                        百度查股
                      </el-button>
                    </el-space>
                  </template>
                </el-table-column>
              </el-table>
            </section>
          </div>

          <div
            v-else-if="activeOverviewContentTab === 'daily-stocks'"
            class="profit-module-grid daily-only-grid"
          >
            <section
              class="profit-card daily-stocks-card"
              v-loading="dailyStocksLoading"
            >
              <div class="profit-card__header">
                <div>
                  <h3>股票每日盈亏列表</h3>
                  <p>
                    按日展示个股持仓、盈亏、手续费与清仓记录（可切换展示）。
                  </p>
                </div>
                <div class="daily-stocks-actions">
                  <div class="daily-stocks-toggle-actions">
                    <el-checkbox
                      v-model="dailyStocksIncludeClosed"
                      @change="refreshDailyStocks"
                    >
                      展示已清仓个股
                    </el-checkbox>
                    <el-button @click="refreshDailyStocks">刷新明细</el-button>
                    <el-button
                      v-if="canBatchDeleteDailyStocks"
                      type="danger"
                      :loading="dailySnapshotDeleteBusy"
                      :disabled="dailyStocksLoading || !dailyStockSelectedIds.length || dailySnapshotDeleteBusy"
                      @click="batchDeleteDailySnapshots('stocks')"
                    >批量删除（{{ dailyStockSelectedIds.length }}）</el-button>
                  </div>
                  <div class="daily-stocks-filter-actions">
                    <el-date-picker
                      v-model="dailyStocksFilters.trade_date"
                      type="date"
                      value-format="YYYY-MM-DD"
                      placeholder="日期"
                      clearable
                    />
                    <el-input
                      v-model="dailyStocksFilters.stock_name"
                      placeholder="股票名称"
                      clearable
                    />
                    <el-input
                      v-model="dailyStocksFilters.stock_code"
                      placeholder="股票代码"
                      clearable
                    />
                    <el-input-number
                      v-model="dailyStocksFilters.holding_days"
                      :min="0"
                      :precision="0"
                      placeholder="持仓天数"
                      controls-position="right"
                    />
                    <el-button type="primary" @click="applyDailyStocksFilters"
                      >查询</el-button
                    >
                    <el-button @click="resetDailyStocksFilters">重置</el-button>
                  </div>
                </div>
              </div>

              <el-table
                ref="dailyStocksTableRef"
                :data="dailyStocks.items"
                row-key="id"
                border
                :empty-text="dailyStocksTableEmptyText"
                @selection-change="handleDailyStockSelectionChange"
                @filter-change="clearDailySnapshotSelection('stocks')"
              >
                <el-table-column
                  v-if="canBatchDeleteDailyStocks"
                  type="selection"
                  width="48"
                  :selectable="isDailySnapshotSelectable"
                />
                <el-table-column
                  prop="trade_date"
                  label="日期"
                  width="120"
                  sortable
                  :filters="dailyStockDateColumnFilters"
                  :filter-method="filterDailyStockTradeDate"
                  column-key="trade_date"
                />
                <el-table-column
                  prop="stock_name"
                  label="股票名称"
                  min-width="130"
                  :filters="dailyStockNameColumnFilters"
                  :filter-method="filterDailyStockName"
                  column-key="stock_name"
                />
                <el-table-column
                  prop="stock_code"
                  label="股票代码"
                  width="120"
                />
                <el-table-column
                  prop="hold_quantity"
                  label="持仓数量"
                  width="110"
                  sortable
                />
                <el-table-column
                  prop="avg_cost_price"
                  label="持仓成本"
                  width="120"
                  sortable
                >
                  <template #default="scope">{{
                    formatMoney(scope.row.avg_cost_price)
                  }}</template>
                </el-table-column>
                <el-table-column
                  prop="close_price"
                  label="收盘价"
                  width="110"
                  sortable
                >
                  <template #default="scope">{{
                    formatMoney(scope.row.close_price)
                  }}</template>
                </el-table-column>
                <el-table-column
                  prop="day_profit_amount"
                  label="当日盈亏"
                  width="150"
                  sortable
                >
                  <template #default="scope">
                    <div class="dual-line-cell">
                      <span :class="profitClass(scope.row.day_profit_amount)">{{
                        formatMoney(scope.row.day_profit_amount)
                      }}</span>
                      <span :class="profitClass(scope.row.day_profit_amount)">{{
                        formatPercent(scope.row.day_profit_rate)
                      }}</span>
                    </div>
                  </template>
                </el-table-column>
                <el-table-column
                  prop="holding_days"
                  label="持仓天数"
                  width="110"
                  sortable
                >
                  <template #default="scope">{{
                    formatHoldingDays(scope.row.holding_days)
                  }}</template>
                </el-table-column>
                <el-table-column label="持仓日期区间" min-width="210">
                  <template #default="scope">{{
                    formatHoldingDateRange(scope.row)
                  }}</template>
                </el-table-column>
                <el-table-column
                  prop="position_ratio"
                  label="持仓占比"
                  width="110"
                  sortable
                >
                  <template #default="scope">{{
                    formatPercent(scope.row.position_ratio)
                  }}</template>
                </el-table-column>
                <el-table-column
                  prop="loss_to_asset_ratio"
                  label="浮亏占总资产"
                  width="130"
                  sortable
                >
                  <template #default="scope">
                    <span
                      :class="
                        profitClass(-Number(scope.row.loss_to_asset_ratio || 0))
                      "
                      >{{ formatPercent(scope.row.loss_to_asset_ratio) }}</span
                    >
                  </template>
                </el-table-column>
                <el-table-column
                  prop="daily_fee"
                  label="当日手续费"
                  width="120"
                  sortable
                >
                  <template #default="scope">{{
                    formatMoney(scope.row.daily_fee)
                  }}</template>
                </el-table-column>
                <el-table-column
                  prop="market_value"
                  label="持仓市值"
                  width="130"
                  sortable
                >
                  <template #default="scope">{{
                    formatMoney(scope.row.market_value)
                  }}</template>
                </el-table-column>
                <el-table-column
                  prop="created_time"
                  label="生成时间"
                  width="190"
                  sortable
                >
                  <template #default="scope">{{
                    formatGenerationTime(scope.row.created_time)
                  }}</template>
                </el-table-column>
                <el-table-column
                  v-if="canOperateDailyStocks"
                  label="操作"
                  width="170"
                  fixed="right"
                >
                  <template #default="scope">
                    <el-button
                      v-if="isSuperAdmin || canUpdateDailyStock"
                      link
                      type="primary"
                      @click="openDailyStockEditDialog(scope.row)"
                    >
                      编辑
                    </el-button>
                    <el-button
                      v-if="isSuperAdmin || canDeleteDailyStock"
                      link
                      type="danger"
                      :disabled="dailySnapshotDeleteBusy"
                      @click="deleteDailyStockSnapshot(scope.row)"
                    >
                      删除
                    </el-button>
                  </template>
                </el-table-column>
              </el-table>

              <div class="daily-stocks-footer">
                <span class="daily-stocks-empty-tip">{{
                  dailyStocksEmptyDescription
                }}</span>
                <el-pagination
                  background
                  layout="total, prev, pager, next, sizes"
                  :total="Number(dailyStocks.total || 0)"
                  :current-page="dailyStocks.page"
                  :page-size="dailyStocks.page_size"
                  :page-sizes="[20, 50, 100, 200]"
                  @current-change="handleDailyStocksPageChange"
                  @size-change="handleDailyStocksPageSizeChange"
                />
              </div>
            </section>
          </div>

          <div v-else class="profit-module-grid daily-only-grid">
            <section
              class="profit-card daily-stocks-card"
              v-loading="dailyAccountsLoading"
            >
              <div class="profit-card__header">
                <div>
                  <h3>账号每日盈亏列表</h3>
                  <p>
                    按日展示账户快照核心字段：资产、净入金、已实现与未实现盈亏。
                  </p>
                </div>
                <div class="daily-stocks-actions">
                  <el-button @click="refreshDailyAccounts">刷新明细</el-button>
                  <el-button
                    v-if="canBatchDeleteDailyAccounts"
                    type="danger"
                    :loading="dailySnapshotDeleteBusy"
                    :disabled="dailyAccountsLoading || !dailyAccountSelectedIds.length || dailySnapshotDeleteBusy"
                    @click="batchDeleteDailySnapshots('accounts')"
                  >批量删除（{{ dailyAccountSelectedIds.length }}）</el-button>
                </div>
              </div>

              <el-table
                ref="dailyAccountsTableRef"
                :data="dailyAccounts.items"
                row-key="id"
                border
                :empty-text="dailyAccountsTableEmptyText"
                @selection-change="handleDailyAccountSelectionChange"
              >
                <el-table-column
                  v-if="canBatchDeleteDailyAccounts"
                  type="selection"
                  width="48"
                  :selectable="isDailySnapshotSelectable"
                />
                <el-table-column
                  prop="trade_date"
                  label="日期"
                  width="120"
                  sortable
                />
                <el-table-column
                  prop="cash_balance"
                  label="现金余额"
                  width="140"
                  sortable
                >
                  <template #default="scope">{{
                    formatMoney(scope.row.cash_balance)
                  }}</template>
                </el-table-column>
                <el-table-column
                  prop="market_value_total"
                  label="持仓市值"
                  width="140"
                  sortable
                >
                  <template #default="scope">{{
                    formatMoney(scope.row.market_value_total)
                  }}</template>
                </el-table-column>
                <el-table-column
                  prop="total_asset"
                  label="总资产"
                  width="140"
                  sortable
                >
                  <template #default="scope">{{
                    formatMoney(scope.row.total_asset)
                  }}</template>
                </el-table-column>
                <el-table-column
                  prop="daily_net_capital_in"
                  label="当日净入金"
                  width="140"
                  sortable
                >
                  <template #default="scope">{{
                    formatMoney(scope.row.daily_net_capital_in)
                  }}</template>
                </el-table-column>
                <el-table-column
                  prop="cum_net_capital"
                  label="累计净入金"
                  width="140"
                  sortable
                >
                  <template #default="scope">{{
                    formatMoney(scope.row.cum_net_capital)
                  }}</template>
                </el-table-column>
                <el-table-column
                  prop="daily_realized_profit"
                  label="当日已实现盈亏"
                  width="160"
                  sortable
                >
                  <template #default="scope">
                    <span
                      :class="profitClass(scope.row.daily_realized_profit)"
                      >{{ formatMoney(scope.row.daily_realized_profit) }}</span
                    >
                  </template>
                </el-table-column>
                <el-table-column
                  prop="daily_unrealized_change"
                  label="当日浮盈浮亏变化"
                  width="170"
                  sortable
                >
                  <template #default="scope">
                    <span
                      :class="profitClass(scope.row.daily_unrealized_change)"
                      >{{
                        formatMoney(scope.row.daily_unrealized_change)
                      }}</span
                    >
                  </template>
                </el-table-column>
                <el-table-column
                  prop="daily_total_profit"
                  label="当日总盈亏"
                  width="140"
                  sortable
                >
                  <template #default="scope">
                    <div class="dual-line-cell">
                      <span
                        :class="profitClass(scope.row.daily_total_profit)"
                        >{{ formatMoney(scope.row.daily_total_profit) }}</span
                      >
                      <span
                        :class="profitClass(scope.row.daily_total_profit)"
                        >{{ formatPercent(scope.row.daily_profit_rate) }}</span
                      >
                    </div>
                  </template>
                </el-table-column>
                <el-table-column
                  prop="created_time"
                  label="生成时间"
                  width="190"
                  sortable
                >
                  <template #default="scope">{{
                    formatGenerationTime(scope.row.created_time)
                  }}</template>
                </el-table-column>
                <el-table-column
                  v-if="canOperateDailyAccounts"
                  label="操作"
                  width="170"
                  fixed="right"
                >
                  <template #default="scope">
                    <el-button
                      v-if="isSuperAdmin || canUpdateDailyAccount"
                      link
                      type="primary"
                      @click="openDailyAccountEditDialog(scope.row)"
                    >
                      编辑
                    </el-button>
                    <el-button
                      v-if="isSuperAdmin || canDeleteDailyAccount"
                      link
                      type="danger"
                      :disabled="dailySnapshotDeleteBusy"
                      @click="deleteDailyAccountSnapshot(scope.row)"
                    >
                      删除
                    </el-button>
                  </template>
                </el-table-column>
              </el-table>

              <div class="daily-stocks-footer">
                <span class="daily-stocks-empty-tip">{{
                  dailyAccountsEmptyDescription
                }}</span>
                <el-pagination
                  background
                  layout="total, prev, pager, next, sizes"
                  :total="Number(dailyAccounts.total || 0)"
                  :current-page="dailyAccounts.page"
                  :page-size="dailyAccounts.page_size"
                  :page-sizes="[20, 50, 100, 200]"
                  @current-change="handleDailyAccountsPageChange"
                  @size-change="handleDailyAccountsPageSizeChange"
                />
              </div>
            </section>
          </div>
        </div>
      </el-tab-pane>

      <el-tab-pane label="盈亏日历" name="calendar" lazy>
        <div class="profit-toolbar calendar-toolbar">
          <el-tabs
            v-model="calendarType"
            class="profit-range-tabs"
            @tab-change="handleCalendarTypeChange"
          >
            <el-tab-pane label="月" name="month" lazy />
            <el-tab-pane label="年" name="year" lazy />
          </el-tabs>
          <div class="profit-toolbar__actions">
            <el-button @click="navigateCalendar('prev')"
              >上一{{ calendarType === 'month' ? '月' : '年' }}</el-button
            >
            <div class="calendar-title">{{ calendarData.title || '--' }}</div>
            <el-button @click="navigateCalendar('next')"
              >下一{{ calendarType === 'month' ? '月' : '年' }}</el-button
            >
          </div>
        </div>

        <div v-loading="calendarLoading" class="profit-content-shell">
          <div class="calendar-summary-bar">
            <span>{{ calendarTotalLabel }}</span>
            <strong :class="profitClass(calendarTotalProfit)"
              >{{ formatMoney(calendarTotalProfit) }}元</strong
            >
          </div>
          <div v-if="calendarType === 'month'" class="calendar-month-shell">
            <div class="calendar-week-header">
              <span v-for="item in WEEKDAY_HEADERS" :key="item">{{
                item
              }}</span>
            </div>
            <div class="calendar-grid month-grid">
              <el-tooltip
                v-for="(item, index) in monthCalendarCells"
                :key="item.blank ? `blank-${index}` : item.date"
                placement="top"
                effect="light"
                :disabled="item.blank"
              >
                <template #content>
                  <div class="calendar-tooltip">
                    <div class="curve-tooltip__title">
                      {{ item.date || '--' }}
                    </div>
                    <div class="calendar-tooltip__section-title">
                      股票盈亏构成
                    </div>
                    <div
                      v-if="getCalendarStockRankings(item).length"
                      class="calendar-breakdown-table-wrap"
                    >
                      <table
                        class="calendar-breakdown-table calendar-breakdown-table--five-columns"
                      >
                        <thead>
                          <tr>
                            <th>股票名称</th>
                            <th>盈亏金额</th>
                            <th>盈亏率</th>
                            <th>持仓天数</th>
                            <th>持仓日期区间</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr
                            v-for="ranking in getCalendarStockRankings(item)"
                            :key="`${item.date}-${ranking.stock_code}`"
                          >
                            <td>
                              <div class="calendar-breakdown-name">
                                {{ formatRankingStockName(ranking) }}
                              </div>
                              <div class="calendar-breakdown-code">
                                {{ ranking.stock_code }}
                              </div>
                            </td>
                            <td>
                              <span
                                :class="profitClass(ranking.profit_amount)"
                                >{{ formatMoney(ranking.profit_amount) }}</span
                              >
                            </td>
                            <td>
                              <span
                                :class="profitClass(ranking.profit_amount)"
                                >{{ formatPercent(ranking.profit_rate) }}</span
                              >
                            </td>
                            <td>
                              {{ formatHoldingDays(ranking.holding_days) }}
                            </td>
                            <td class="calendar-breakdown-range">
                              {{ formatHoldingDateRange(ranking) }}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                    <div v-else class="calendar-breakdown-empty">
                      暂无股票盈亏构成明细
                    </div>
                  </div>
                </template>
                <div class="calendar-cell" :class="getCalendarCellClass(item)">
                  <template v-if="!item.blank">
                    <div class="calendar-cell__date">
                      {{ formatDayNumber(item.date) }}
                    </div>
                    <div class="calendar-cell__profit">
                      {{ formatNullableMoney(item.profit_amount) }}
                    </div>
                    <div class="calendar-cell__rate">
                      {{ formatNullablePercent(item.profit_rate) }}
                    </div>
                  </template>
                </div>
              </el-tooltip>
            </div>
          </div>

          <div v-else class="calendar-grid year-grid">
            <el-tooltip
              v-for="item in calendarYearItems"
              :key="item.month"
              placement="top"
              effect="light"
            >
              <template #content>
                <div class="calendar-tooltip">
                  <div class="curve-tooltip__title">
                    {{ `${Number(item.month)}月` }}
                  </div>
                  <div class="calendar-tooltip__section-title">
                    股票盈亏构成
                  </div>
                  <div
                    v-if="getCalendarStockRankings(item).length"
                    class="calendar-breakdown-table-wrap"
                  >
                    <table
                      class="calendar-breakdown-table calendar-breakdown-table--five-columns"
                    >
                      <thead>
                        <tr>
                          <th>股票名称</th>
                          <th>盈亏金额</th>
                          <th>盈亏率</th>
                          <th>持仓天数</th>
                          <th>持仓日期区间</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr
                          v-for="ranking in getCalendarStockRankings(item)"
                          :key="`${item.month}-${ranking.stock_code}`"
                        >
                          <td>
                            <div class="calendar-breakdown-name">
                              {{ formatRankingStockName(ranking) }}
                            </div>
                            <div class="calendar-breakdown-code">
                              {{ ranking.stock_code }}
                            </div>
                          </td>
                          <td>
                            <span :class="profitClass(ranking.profit_amount)">{{
                              formatMoney(ranking.profit_amount)
                            }}</span>
                          </td>
                          <td>
                            <span :class="profitClass(ranking.profit_amount)">{{
                              formatPercent(ranking.profit_rate)
                            }}</span>
                          </td>
                          <td>{{ formatHoldingDays(ranking.holding_days) }}</td>
                          <td class="calendar-breakdown-range">
                            {{ formatHoldingDateRange(ranking) }}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                  <div v-else class="calendar-breakdown-empty">
                    暂无股票盈亏构成明细
                  </div>
                </div>
              </template>
              <div
                class="calendar-year-card"
                :class="profitClass(item.profit_amount)"
              >
                <div class="calendar-year-card__month">
                  {{ `${Number(item.month)}月` }}
                </div>
                <strong>{{ formatMoney(item.profit_amount) }}</strong>
                <span>{{ formatPercent(item.profit_rate) }}</span>
                <small>{{
                  `盈利天 ${item.positive_days || 0} / 亏损天 ${item.negative_days || 0}`
                }}</small>
              </div>
            </el-tooltip>
          </div>
        </div>
      </el-tab-pane>
      <!-- // v-if="isSuperAdmin" -->
      <el-tab-pane label="手动补全盈亏数据" name="rebuild" lazy>
        <div
          class="profit-content-shell rebuild-shell"
          v-loading="rebuildLoading"
        >
          <el-tabs v-model="activeRebuildTab">
            <el-tab-pane label="指定日期生成" name="by-date" lazy>
              <el-form label-width="120px" class="rebuild-form">
                <el-form-item label="补全模式">
                  <el-radio-group v-model="rebuildMode">
                    <el-radio label="single">单日</el-radio>
                    <el-radio label="multiple">多日</el-radio>
                    <el-radio label="range">连续区间</el-radio>
                  </el-radio-group>
                </el-form-item>
                <el-form-item v-if="rebuildMode === 'single'" label="选择日期">
                  <el-date-picker
                    v-model="rebuildSingleDate"
                    type="date"
                    value-format="YYYY-MM-DD"
                    placeholder="选择交易日"
                  />
                </el-form-item>
                <el-form-item
                  v-else-if="rebuildMode === 'multiple'"
                  label="选择日期"
                >
                  <el-date-picker
                    v-model="rebuildMultiDates"
                    type="dates"
                    value-format="YYYY-MM-DD"
                    placeholder="可多选交易日"
                  />
                </el-form-item>
                <el-form-item v-else label="日期区间">
                  <el-date-picker
                    v-model="rebuildDateRange"
                    type="daterange"
                    value-format="YYYY-MM-DD"
                    range-separator="至"
                    start-placeholder="开始日期"
                    end-placeholder="结束日期"
                  />
                </el-form-item>
                <el-form-item>
                  <el-button
                    type="primary"
                    :loading="rebuildLoading"
                    :disabled="rebuildSubmitBlocked"
                    @click="submitRebuildByDate"
                    >开始生成</el-button
                  >
                </el-form-item>
              </el-form>
            </el-tab-pane>

            <el-tab-pane label="全量生成每日盈亏记录" name="all" lazy>
              <el-tabs v-model="activeFullRebuildTab">
                <el-tab-pane label="重新生成" name="regenerate">
              <el-alert
                title="将根据历史成交与资金流水全量重算快照，耗时可能较长；清仓股票将完整保留费用与已实现盈亏。"
                type="warning"
                :closable="false"
                show-icon
              />
              <section v-if="isSimulatedAccount" class="trade-check-panel">
                <el-alert
                  v-if="focusedTrade"
                  :title="`核查目标：${focusedTrade.tradeNo || `成交 ID ${focusedTrade.tradeId}`}`"
                  :description="focusedTradeHint"
                  type="info"
                  :closable="false"
                  show-icon
                />
                <div class="trade-check-toolbar">
                  <el-button type="primary" :loading="tradeCheckLoading" :disabled="tradeCheckBusy" @click="checkTradeData">检查交易数据</el-button>
                  <el-tag :type="tradeCheckReport?.can_rebuild === true ? 'success' : 'warning'">{{ tradeCheckStatus }}</el-tag>
                  <span v-if="tradeCheckReport">检查时间：{{ formatGenerationTime(tradeCheckReport.checked_at) }}</span>
                </div>
                <el-alert :title="tradeCheckReport?.notice || '请主动检查交易数据；有新成交、流水或切换标签后须重新检查。仅核查模拟盘，批准只影响盈亏回放，原始记录、真实余额与持仓不变。'" type="warning" :closable="false" show-icon />
                <template v-if="tradeCheckReport">
                  <el-alert v-if="!tradeCheckReport.groups.length" :title="tradeCheckReport.can_rebuild === true ? '未发现阻断项（不代表存在重复成交，也不代表重建已成功）' : '报告未允许重建，请重新检查或调查来源'" :type="tradeCheckReport.can_rebuild === true ? 'info' : 'warning'" :closable="false" />
                  <section v-for="section in tradeCheckSections" :key="section.code" class="trade-check-reason">
                    <h3>{{ section.reason }}（{{ section.groups.length }}组）</h3>
                    <article v-for="group in section.groups" :id="`trade-check-${accountId}-${group.group_id}`" :key="group.group_id" class="trade-check-group">
                      <h4>{{ isTradeApprovalStatus(group) ? '回放审批' : [group.stock_name || '未知股票/孤立流水', group.stock_code].filter(Boolean).join(' ') }} · {{ group.reason_code }}{{ isTradeApprovalStatus(group) ? ` · ${group.evidence?.config_key === 'profit_replay_pending_corrections' ? '待处理审批' : group.evidence?.config_key === 'profit_replay_corrections' ? '正式审批' : '审批类型待确认'}` : '' }}</h4>
                      <p>检查组：{{ group.group_id }} <el-tag v-if="matchesFocusedTrade(group)" type="info">包含所选成交</el-tag></p>
                      <el-alert v-if="group.reason_code === 'APPROVAL_INVALID'" :title="group.evidence?.config_key === 'profit_replay_pending_corrections' ? '待处理审批校验失败' : '已有回放审批校验失败'" :description="approvalProblemSummary(group)" type="error" :closable="false" show-icon />
                      <el-alert v-else-if="group.reason_code === 'APPROVAL_PENDING'" title="待处理审批已保存，尚未应用回放" description="无需重复确认。请查看下方待处理审批的核验结果；旧审批和冲突处理前，仍不能重建盈亏。" type="warning" :closable="false" show-icon />
                      <el-alert v-else-if="isTradeGroupConfirmed(group)" title="已确认，待处理（未应用回放）" description="本组已保存独立待处理审批，不可重复提交；旧审批保持原样，原冲突仍存在，重建仍被阻断。" type="warning" :closable="false" show-icon />
                      <el-alert v-else-if="group.confirmation_blocked_code === 'PENDING_APPROVAL_INVALID'" title="失效待处理审批阻断确认" :description="group.confirmation_blocked_reason" type="error" :closable="false" show-icon />
                      <el-alert v-else-if="group.position_check_ignored" title="快照数量差异已手动忽略，不阻断重建" description="差异和原始快照保留，重建按成交累计数量计算，其他异常仍会检查。" type="warning" :closable="false" show-icon />
                      <el-alert v-else-if="group.reason_code === 'POSITION_MISMATCH' && !group.blocking" title="去重差异已解释，不阻断重建" description="已核验正式排除的成交、结算凭证与快照时序。原始快照保留，盈亏使用去重后的回放数量。" type="info" :closable="false" show-icon />
                      <el-alert v-else-if="!group.resolvable" title="需人工调查，不可确认或自动排除" :description="group.reason + (group.reason_code === 'POSITION_MISMATCH' ? '' : '；请核对下方：委托ID、成交数量、成交价格、成交时间、持仓快照和资金凭证。服务端未证明可安全保留的成交，不得通过选择或排除记录绕过。')" type="error" :closable="false" show-icon />
                      <el-alert v-else-if="group.confirmation_mode === 'PENDING'" title="本组仅可独立确认至待处理，未应用回放" description="失效旧审批不会清空、修复、替换或合并；原冲突仍存在，确认后仍禁止重建。" type="warning" :closable="false" show-icon />
                      <section v-if="group.reason_code === 'POSITION_MISMATCH'" class="trade-check-position-difference">
                        <el-button
                          v-if="group.blocking"
                          type="primary"
                          plain
                          size="small"
                          native-type="button"
                          :aria-expanded="openPositionGuideId === group.group_id"
                          :aria-controls="`position-guide-${accountId}-${group.group_id}`"
                          :disabled="tradeCheckBusy"
                          :loading="tradeCheckLoading && openPositionGuideId === group.group_id"
                          @click="runPositionRepairGuide(group)"
                        >{{ openPositionGuideId === group.group_id ? '收起程序复核' : '运行程序修复检查' }}</el-button>
                        <h5>成交前持仓数量对比</h5>
                        <dl class="trade-check-evidence">
                          <dt>历史回放累计持仓</dt><dd>{{ positionQuantityText(group.evidence?.replay_quantity) }}</dd>
                          <dt>交易前快照持仓</dt><dd>{{ positionQuantityText(group.evidence?.anchor_quantity) }}</dd>
                          <dt>差额（回放 − 快照）</dt><dd>{{ positionQuantityText(positionQuantityDifference(group), true) }}</dd>
                          <template v-if="tradeCheckReport.position_diagnostics?.[group.group_id]">
                            <dt>本笔之前同标的未计入回放</dt>
                            <dd>{{ tradeCheckReport.position_diagnostics[group.group_id].prior_excluded_count }} 笔 · 原成交净数量 {{ positionQuantityText(tradeCheckReport.position_diagnostics[group.group_id].prior_excluded_net_quantity, true) }}（均未计入回放）</dd>
                          </template>
                          <dt v-if="group.evidence?.anchor?.captured_at">快照捕获时间</dt>
                          <dd v-if="group.evidence?.anchor?.captured_at">{{ formatGenerationTime(group.evidence.anchor.captured_at) }}</dd>
                        </dl>
                        <div :id="`position-guide-${accountId}-${group.group_id}`" :hidden="openPositionGuideId !== group.group_id">
                        <template v-if="openPositionGuideId === group.group_id">
                        <p v-if="tradeCheckLoading" role="status">正在试算候选方案并复核全历史成交、委托、资金和持仓…</p>
                        <template v-else-if="positionRepairResult?.status === 'READY'">
                          <el-alert title="程序复核通过，可以确认回放修复" type="success" :closable="false" />
                          <p>保留成交 #{{ positionRepairResult.plan.keep_trade_id }}；仅从回放排除成交 #{{ positionRepairResult.plan.excluded_trade_ids.join('、#') }}。试算股数 {{ positionQuantityText(positionRepairResult.plan.projected_quantity) }}，结算净现金影响 {{ positionMoneyText(positionRepairResult.plan.cash_delta_by_currency) }}。</p>
                          <el-button type="primary" :disabled="tradeCheckBusy" @click="confirmPositionRepair(group)">确认程序验证的方案</el-button>
                        </template>
                        <div v-else-if="positionRepairResult" role="status">
                          <p>未提供可执行方案：{{ positionRepairResult.reason }}</p>
                          <ul v-if="positionRepairResult.attempts?.length">
                            <li v-for="attempt in positionRepairResult.attempts" :key="attempt.group_id">
                              {{ attempt.reason }}
                              <ul v-if="attempt.blockers?.length"><li v-for="blocker in attempt.blockers" :key="blocker.group_id">{{ blocker.reason }}（{{ blocker.group_id }}）</li></ul>
                            </li>
                          </ul>
                        </div>
                        <template v-if="positionAnalysis(group)">
                          <h5>程序对账与修复试算</h5>
                          <p>有效买入 {{ positionQuantityText(positionAnalysis(group).buy_quantity) }} − 有效卖出 {{ positionQuantityText(positionAnalysis(group).sell_quantity) }} = 成交前回放 {{ positionQuantityText(positionAnalysis(group).replay_quantity) }}。</p>
                          <p>
                            本次扫描首次发现该标的快照差异：
                            <a :href="`#trade-check-${accountId}-${positionAnalysis(group).first_mismatch.group_id}`">成交 #{{ positionAnalysis(group).first_mismatch.trade_id }}</a>
                            · 委托 #{{ positionAnalysis(group).first_mismatch.order_id }} · {{ formatGenerationTime(positionAnalysis(group).first_mismatch.traded_time) }}
                          </p>
                          <p v-if="positionAnalysis(group).classification === 'EXCLUSIONS_MATCH_DELTA'">
                            把此前未计入成交的净股数加回，算得 {{ positionQuantityText(positionAnalysis(group).replay_plus_excluded_quantity) }}，与原快照一致。这能解释股数差额，不能证明原账本重复结算，也不建议把成交加回或覆盖快照。
                          </p>
                          <template v-if="positionAnalysis(group).order_cash_check">
                            <h5>本笔委托的资金核对异常</h5>
                            <p>涉及流水 ID：{{ positionAnalysis(group).order_cash_check.flow_ids.join('、') || '无匹配流水' }}</p>
                            <ul><li v-for="issue in positionAnalysis(group).order_cash_check.issues" :key="issue">{{ issue }}</li></ul>
                          </template>
                          <template v-if="positionAnalysis(group).exclusions.length">
                            <h5>此前未计入的成交（最多显示最近 10 笔）</h5>
                            <ul>
                              <li v-for="row in positionAnalysis(group).exclusions" :key="row.trade_id">
                                成交 #{{ row.trade_id }} · 委托 #{{ row.order_id }} · 保留成交 #{{ row.retained_trade_id }} · {{ positionQuantityText(row.quantity_delta, true) }} · {{ formatGenerationTime(row.traded_time) }} · 回放排除的关联流水 ID：{{ row.flow_ids.join('、') || '无' }}
                              </li>
                            </ul>
                          </template>
                          <template v-if="positionAnalysis(group).plans.length">
                            <h5>关联回放方案（最多 3 个候选组，每组最多 5 种保留选择）</h5>
                            <p>只试算本笔成交前股数和凭证金额，不代表通过全账户检查，也不改原账本。结算净额已含费用，费用不重复计入。市值、成本、盈亏要在核查通过后重建。</p>
                            <ul>
                              <li v-for="plan in positionAnalysis(group).plans" :key="`${plan.group_id}-${plan.keep_trade_id}`">
                                保留 #{{ plan.keep_trade_id }} · 回放排除 #{{ plan.excluded_trade_ids.join('、#') }} →
                                试算持仓 {{ positionQuantityText(plan.projected_quantity) }}，仍差 {{ positionQuantityText(plan.remaining_difference, true) }}；
                                排除结算后的净现金影响：{{ positionMoneyText(plan.cash_delta_by_currency) }}（流水 {{ plan.settlement_flow_ids.join('、') || '无' }}）；
                                排除费用：{{ positionMoneyText(plan.excluded_fees_by_currency) }}（流水 {{ plan.fee_flow_ids.join('、') || '无' }}）。
                                {{ plan.remaining_difference === 0 ? '此观察点股数对齐，仍须复核后续持仓和资金。' : '此方案不能消除本笔差异。' }}
                                {{ plan.cash_plan_notice }}
                                <span v-if="plan.pending_only">当前只能保存为待处理，不会生效。</span>
                                <a :href="`#trade-check-${accountId}-${plan.group_id}`">查看候选组凭证</a>
                              </li>
                            </ul>
                          </template>
                          <p v-else-if="positionAnalysis(group).classification === 'EXCLUSIONS_MATCH_DELTA'">建议：保留原始快照，核实已排除成交对应的结算是否确实重复。若凭证证实余额或持仓受影响，需要单独冲正；本卡不再提供第二次排除。</p>
                          <p v-else>当前报告没有找到可对这笔差异试算的方案。优先调取首次差异成交的原委托、成交回报及结算凭证；股数已由程序计算，不要试删记录。</p>
                        </template>
                        <template v-else>
                        <h5>如何核查和修复</h5>
                        <ol>
                          <li>以本笔成交为截止点，核对同账号、同股票、同市场和币种的成交、委托、结算流水，以及本笔交易前快照。两项数量都是本笔成交前的值，不是实时持仓。</li>
                          <li>{{ positionMismatchHint(group) }}</li>
                          <li v-if="Array.isArray(group.evidence?.manual_group_ids) && group.evidence.manual_group_ids.length">报告另有相关疑似重复组：{{ group.evidence.manual_group_ids.join('、') }}。请在对应组核实证据；仅当该组开放人工确认且确属重复时，才使用回放排除表单。</li>
                          <li v-else>若另有可确认的重复成交组，核实确属重复后再在该组处理；本卡片不直接改持仓或排除成交。</li>
                          <li>若证实有漏记、错记或快照采集错误，应由管理员核对并修复原始来源；不要直接改当前持仓、覆盖历史快照或删除成交来抹平差额。处理后重新检查交易数据，通过后再重建盈亏。</li>
                        </ol>
                        </template>
                        </template>
                        </div>
                      </section>
                      <template v-if="isTradeApprovalStatus(group)">
                        <p>{{ approvalDiagnostic(group)?.explanation || '这是历史回放审批核验问题，不是原始成交删除指令。请按本卡片的审批类型核对并处理。' }}</p>
                        <template v-if="approvalDiagnostic(group)">
                          <h5>原审批范围（仅历史记录，不代表当前有效）</h5>
                          <TradeCheckReplayDetails v-bind="replayViewer(`${group.group_id}:original`, approvalDiagnostic(group).records, ['trade_id', 'retained_trade_id'], group)" />
                          <el-table :data="approvalDiagnostic(group).records" border size="small">
                            <el-table-column prop="trade_id" label="原拟排除成交 ID" width="150" sortable />
                            <el-table-column prop="retained_trade_id" label="原保留成交 ID" width="140" sortable />
                            <el-table-column prop="stock_code" label="股票代码" width="120" />
                            <el-table-column prop="order_id" label="委托 ID" width="110" sortable />
                            <el-table-column prop="quantity" label="审批数量" width="120" sortable />
                            <el-table-column prop="reason" label="原审批原因" min-width="180" />
                            <el-table-column prop="confirmed_by" label="原操作人" width="120" />
                            <el-table-column prop="confirmed_at" label="原审批时间" width="190" sortable><template #default="scope">{{ formatGenerationTime(scope.row.confirmed_at) }}</template></el-table-column>
                          </el-table>
                          <h5>关联成交当前来源（含原保留与排除成交）</h5>
                          <p v-if="approvalDiagnostic(group).missing_trade_ids?.length">缺失成交 ID：{{ approvalDiagnostic(group).missing_trade_ids.join('、') }}；不可凭空补齐。</p>
                          <TradeCheckReplayDetails v-bind="replayViewer(`${group.group_id}:current`, approvalDiagnostic(group).current_trades, ['id'], group)" />
                          <el-table :data="approvalDiagnostic(group).current_trades" border size="small">
                            <el-table-column prop="id" label="成交 ID" width="110" sortable />
                            <el-table-column prop="stock_name" label="股票名称" width="120" />
                            <el-table-column prop="stock_code" label="股票代码" width="120" />
                            <el-table-column prop="order_id" label="委托 ID" width="110" sortable />
                            <el-table-column prop="direction" label="方向" width="80" />
                            <el-table-column prop="fill_quantity" label="成交数量" width="120" sortable />
                            <el-table-column prop="fill_price" label="成交价格" width="120" sortable :sort-method="(a, b) => Number(a.fill_price) - Number(b.fill_price)" />
                            <el-table-column prop="net_amount" label="成交净额" width="140" sortable :sort-method="(a, b) => Number(a.net_amount) - Number(b.net_amount)" />
                            <el-table-column prop="traded_time" label="成交时间" width="190" sortable><template #default="scope">{{ formatGenerationTime(scope.row.traded_time) }}</template></el-table-column>
                            <el-table-column label="结算流水 ID" min-width="130"><template #default="{ row }">{{ diagnosticFlowIds(group, row, ['BUY_SETTLE', 'SELL_SETTLE']) }}</template></el-table-column>
                            <el-table-column label="费用流水 ID" min-width="130"><template #default="{ row }">{{ diagnosticFlowIds(group, row, ['FEE']) }}</template></el-table-column>
                            <el-table-column label="操作" min-width="225">
                              <template #default="{ row }">
                                <TradeCheckRowActions v-bind="currentTradeRowActions(group, row, `${group.group_id}:current`)" />
                              </template>
                            </el-table-column>
                          </el-table>
                          <details><summary>关联委托、资金流水及原审批完整证据（只读）</summary><pre>{{ JSON.stringify(approvalDiagnostic(group), null, 2) }}</pre></details>
                        </template>
                        <el-form v-if="group.evidence?.config_key === 'profit_replay_corrections' && canRepairFormalApproval(group) && isSuperAdmin" label-width="140px" :disabled="tradeCheckBusy">
                          <p>处理步骤：核对上方原审批范围 → 将整份已失效正式审批归档撤回 → 按最新异常组重新确认，或逐批核验有效待处理转正式。不会重写旧指纹或删除原始交易。</p>
                          <el-form-item label="归档撤回原因" required><el-input v-model="approvalRepairReasons.formal" type="textarea" :rows="2" placeholder="说明已核对哪些原审批与当前来源，为何撤回失效正式审批" /></el-form-item>
                          <el-form-item><el-button type="danger" :disabled="tradeCheckBusy || !approvalRepairReasons.formal?.trim()" @click="repairApproval('WITHDRAW_INVALID_FORMAL', group)">归档撤回失效正式审批（保留审计）</el-button></el-form-item>
                        </el-form>
                        <template v-if="group.evidence?.config_key === 'profit_replay_pending_corrections'">
                          <div v-for="audit in pendingTradeCheckAudit" :key="audit.batch_index ?? audit.group_id">
                            <h5>待处理批次 {{ Number.isSafeInteger(audit.batch_index) ? audit.batch_index + 1 : '--' }} · {{ audit.status }}</h5>
                            <p>原检查组：{{ audit.group_id || '--' }}；原保留成交 ID：{{ audit.keep_trade_id ?? '--' }}；原拟排除成交 ID：{{ audit.records.map((record) => record.trade_id).join('、') || '无有效记录' }}</p>
                            <el-alert v-if="audit.error" :title="String(audit.error)" type="error" :closable="false" />
                            <el-form v-if="canWithdrawPendingBatch(audit) && isSuperAdmin" label-width="140px" :disabled="tradeCheckBusy">
                              <el-form-item label="人工撤回原因" required><el-input v-model="pendingWithdrawReasons[audit.batch_index]" type="textarea" :rows="2" placeholder="必填：说明为何撤回本批失效审批；原始成交及正式审批不变" /></el-form-item>
                              <el-form-item><el-button type="danger" :disabled="tradeCheckBusy || !pendingWithdrawReasons[audit.batch_index]?.trim()" @click="withdrawPendingBatch(audit)">撤回本批失效待处理审批（保留审计）</el-button></el-form-item>
                            </el-form>
                            <el-form v-else-if="canPromotePendingBatch(audit) && isSuperAdmin" label-width="140px" :disabled="tradeCheckBusy">
                              <p>本批来源核验有效；转正式前将重新核验全部组合政策。只授权本批明确的回放排除范围，不修改真实现金。</p>
                              <el-form-item label="转正式核实原因" required><el-input v-model="approvalRepairReasons[`promote:${audit.batch_index}`]" type="textarea" :rows="2" placeholder="填写重新核对成交、委托、资金计划后的转正式依据" /></el-form-item>
                              <el-form-item><el-button type="warning" :disabled="tradeCheckBusy || !approvalRepairReasons[`promote:${audit.batch_index}`]?.trim()" @click="repairApproval('PROMOTE_VALID_PENDING', audit)">重新核验本批并转正式</el-button></el-form-item>
                            </el-form>
                            <p v-else-if="audit.status === 'VALID'">本批有效但尚未应用；请先处理失效正式审批及其他失效待处理批次，再重新核验转正式。无需重复确认。</p>
                            <p v-else>本批无可安全操作的索引，请核对原始配置，不能按哈希直接删除交易。</p>
                          </div>
                        </template>
                      </template>
                      <TradeCheckReplayDetails v-if="!isTradeApprovalStatus(group)"
                        v-bind="replayViewer(group.group_id, group.candidates, ['id'], group)"
                        :legacy-prefix="tradeCheckReport.position_replay_details?.prefixes?.[group.group_id]"
                        :legacy-summary="positionAnalysis(group)"
                        :show-account-replay="true"
                        :preview="previewPositionReplayDetail(group)" />
                      <el-radio-group v-if="!isTradeApprovalStatus(group)" :model-value="tradeCheckDrafts[group.group_id]?.keep_trade_id" :disabled="tradeCheckBusy || isTradeGroupConfirmed(group)" class="trade-check-keep-group" style="display: block; width: 100%" @update:model-value="selectKeepTrade(group, $event)">
                      <el-table :data="candidateDisplayRows(group)" border size="small" empty-text="无关联成交，请核查下方资金/错误证据" @sort-change="rememberSnapshotSort(group, $event)">
                        <el-table-column v-if="group.resolvable" label="保留" width="90">
                          <template #default="scope"><el-radio :value="scope.row.id" :disabled="tradeCheckBusy || !isAllowedKeep(group, scope.row.id)"><span class="sr-only">保留</span></el-radio></template>
                        </el-table-column>
                        <el-table-column prop="id" label="成交 ID" width="110" sortable />
                        <el-table-column prop="trade_no" label="成交编号" min-width="190" />
                        <el-table-column prop="order_id" label="委托 ID" min-width="150" sortable>
                          <template #default="scope">
                            <el-popover :trigger="['hover', 'focus']" placement="right" :width="640" :show-after="120">
                              <template #reference><button type="button" tabindex="0" class="candidate-detail-reference" :aria-label="`委托 ${scope.row.order_id ?? '缺失'}，悬停或聚焦查看完整委托详情`">{{ scope.row.order_id ?? '缺失' }} <small>悬停查看</small></button></template>
                              <div class="candidate-detail-popover">
                                <h4>完整委托 · 本次冻结报告</h4>
                                <p class="candidate-history-note">仅历史展示，不查询实时委托，不改变审批证据。</p>
                                <el-alert v-if="candidateOrderError(scope.row)" :title="candidateOrderError(scope.row)" type="warning" :closable="false" />
                                <template v-if="candidateOrder(scope.row)">
                                  <section v-for="section in candidateOrderSections(scope.row)" :key="section.title">
                                    <h5>{{ section.title }}</h5>
                                    <el-descriptions :column="2" border size="small"><el-descriptions-item v-for="field in section.fields" :key="field.key" :label="`${field.label} (${field.key})`">{{ field.value }}</el-descriptions-item></el-descriptions>
                                  </section>
                                  <details><summary>委托原始持仓快照（完整 JSON）</summary><pre>{{ candidateRawText(candidateOrder(scope.row).pre_trade_position_snapshot_json) }}</pre></details>
                                </template>
                              </div>
                            </el-popover>
                          </template>
                        </el-table-column>
                        <el-table-column prop="pre_trade_position_snapshot_json" label="交易前持仓快照" min-width="255" sortable="custom" :sort-method="(a, b) => compareCandidateSnapshots(group, a, b)">
                          <template #default="scope">
                            <!-- Element Plus 只有单一 hover 模式才会在鼠标进入弹层时取消关闭。 -->
                            <el-popover trigger="hover" :enterable="true" :trigger-keys="['Enter', 'Space']" placement="right" :width="600" :show-after="120" :hide-after="350">
                              <template #reference>
                                <button type="button" tabindex="0" class="candidate-detail-reference candidate-snapshot-reference" :class="{ 'candidate-snapshot-danger': candidateSnapshot(group, scope.row).danger }" aria-label="悬停或按回车、空格查看交易前历史持仓快照">
                                  <strong>{{ candidateSnapshot(group, scope.row).quantity ?? candidateSnapshot(group, scope.row).status }}</strong>
                                  <small>{{ candidateSnapshot(group, scope.row).source }} · 历史非实时 · 悬停查看</small>
                                  <small>捕获：{{ candidateSnapshot(group, scope.row).capturedTime }}</small>
                                  <small v-if="candidateSnapshot(group, scope.row).available !== null">可用数量：{{ candidateSnapshot(group, scope.row).available }}</small>
                                  <small v-if="candidateSnapshot(group, scope.row).danger">零持仓卖出/持仓不足，疑似超卖（非证明）</small>
                                </button>
                              </template>
                              <div class="candidate-detail-popover">
                                <h4>交易前持仓快照 · {{ candidateSnapshot(group, scope.row).source }}</h4>
                                <p class="candidate-history-note">历史捕获值，不是实时持仓；疑似超卖仅为调查线索，不证明成交无效。</p>
                                <el-descriptions :column="2" border size="small">
                                  <el-descriptions-item label="历史总数量">{{ candidateSnapshot(group, scope.row).quantity ?? candidateSnapshot(group, scope.row).status }}</el-descriptions-item>
                                  <el-descriptions-item label="捕获时间">{{ candidateSnapshot(group, scope.row).capturedTime }}</el-descriptions-item>
                                  <el-descriptions-item label="可用数量">{{ candidateSnapshot(group, scope.row).available ?? '缺失' }}</el-descriptions-item>
                                  <el-descriptions-item label="总成本">{{ candidateRawText(candidateSnapshot(group, scope.row).target?.total_cost_amount ?? candidateSnapshot(group, scope.row).target?.cost) }}</el-descriptions-item>
                                  <el-descriptions-item label="平均成本">{{ candidateRawText(candidateSnapshot(group, scope.row).target?.avg_cost_price) }}</el-descriptions-item>
                                </el-descriptions>
                                <details open><summary>所用来源原始快照（完整 JSON）</summary><pre>{{ candidateRawText(candidateSnapshot(group, scope.row).raw) }}</pre></details>
                                <details v-if="candidateSnapshot(group, scope.row).source === '来源委托'"><summary>成交自身原始快照（缺失或 null）</summary><pre>{{ candidateRawText(candidateTradeRaw(group, scope.row)) }}</pre></details>
                              </div>
                            </el-popover>
                          </template>
                        </el-table-column>
                        <el-table-column prop="stock_name" label="股票" min-width="110" />
                        <el-table-column prop="stock_code" label="代码" width="120" />
                        <el-table-column prop="exchange_code" label="市场" width="80" />
                        <el-table-column prop="direction" label="方向" width="80" />
                        <el-table-column prop="fill_quantity" label="成交数量" width="120" sortable />
                        <el-table-column prop="fill_price" label="成交价格" width="120" sortable :sort-method="(a, b) => Number(a.fill_price) - Number(b.fill_price)" />
                        <el-table-column prop="net_amount" label="成交净额" width="140" sortable :sort-method="(a, b) => Number(a.net_amount) - Number(b.net_amount)" />
                        <el-table-column prop="traded_time" label="成交时间" width="190" sortable><template #default="scope">{{ formatGenerationTime(scope.row.traded_time) }}</template></el-table-column>
                        <el-table-column label="结算流水 ID" min-width="130"><template #default="scope">{{ scope.row.settlement_flow_ids?.join('、') || '--' }}</template></el-table-column>
                        <el-table-column label="费用流水 ID" min-width="130"><template #default="scope">{{ scope.row.fee_flow_ids?.join('、') || '--' }}</template></el-table-column>
                        <el-table-column label="操作" :min-width="canChangePositionCheck(group) ? 345 : 225">
                          <template #default="{ row }">
                            <TradeCheckRowActions v-bind="currentTradeRowActions(group, row, group.group_id)">
                              <template v-if="canChangePositionCheck(group)" #empty>{{ '' }}</template>
                            </TradeCheckRowActions>
                            <el-button v-if="canChangePositionCheck(group)" link type="warning" :disabled="tradeCheckBusy" @click="runPositionTradeAction(togglePositionCheck, group, { ...row, profit_replay_skip_position_check: group.position_check_ignored === true })">
                              {{ group.position_check_ignored ? '恢复快照数量比对' : '忽略快照数量比对' }}
                            </el-button>
                          </template>
                        </el-table-column>
                      </el-table>
                      </el-radio-group>
                      <dl class="trade-check-evidence"><template v-for="item in tradeCheckEvidence(group)" :key="item.label"><dt>{{ item.label }}</dt><dd>{{ item.value }}</dd></template></dl>
                      <template v-if="snapshotEvidence(group).length">
                        <h4>交易前持仓快照证据</h4>
                        <TradeCheckReplayDetails v-bind="replayViewer(`${group.group_id}:snapshots`, snapshotEvidence(group), ['trade_id'], group)" />
                        <el-table :data="snapshotEvidence(group)" border size="small">
                          <el-table-column prop="trade_id" label="成交 ID" width="110" sortable />
                          <el-table-column prop="position_id" label="持仓 ID" width="110" sortable />
                          <el-table-column prop="quantity" label="快照数量" width="120" sortable />
                          <el-table-column prop="cost" label="总成本" min-width="120" sortable :sort-method="(a, b) => Number(a.cost) - Number(b.cost)" />
                          <el-table-column prop="avg_cost_price" label="平均成本" min-width="120" sortable :sort-method="(a, b) => Number(a.avg_cost_price) - Number(b.avg_cost_price)" />
                          <el-table-column prop="captured_at" label="捕获时间" width="190" sortable><template #default="scope">{{ formatGenerationTime(scope.row.captured_at) }}</template></el-table-column>
                        </el-table>
                      </template>
                      <template v-if="group.evidence?.validated_flows?.length">
                        <h4>已验证关联流水（仅展示，不改写）</h4>
                        <el-table :data="group.evidence.validated_flows" border size="small">
                          <el-table-column prop="id" label="流水 ID" width="110" sortable />
                          <el-table-column prop="flow_type" label="类型" min-width="140" />
                          <el-table-column prop="direction" label="方向" width="90" />
                          <el-table-column prop="currency" label="币种" width="90" />
                          <el-table-column prop="amount" label="金额" min-width="140" sortable :sort-method="(a, b) => Number(a.amount) - Number(b.amount)" />
                          <el-table-column prop="related_order_id" label="委托 ID" width="110" sortable />
                          <el-table-column prop="related_trade_id" label="成交 ID" width="110" sortable />
                          <el-table-column prop="occurred_time" label="发生时间" width="190" sortable><template #default="scope">{{ formatGenerationTime(scope.row.occurred_time) }}</template></el-table-column>
                        </el-table>
                      </template>
                      <el-form v-if="group.resolvable && isSuperAdmin" label-width="120px" :disabled="tradeCheckBusy || isTradeGroupConfirmed(group)" class="trade-check-confirm">
                        <el-form-item label="人工核实原因" required><el-input :model-value="tradeCheckDrafts[group.group_id]?.reason || ''" type="textarea" :rows="3" placeholder="必填：说明成交、持仓快照、结算与费用凭证核对依据" @update:model-value="setCheckReason(group, $event)" /></el-form-item>
                        <el-form-item><el-button type="danger" :loading="tradeCheckConfirming === group.group_id" :disabled="tradeCheckBusy || !canConfirmTradeGroup(group)" @click="confirmTradeGroup(group)">确认本组保留与排除范围</el-button></el-form-item>
                        <p role="status" aria-live="polite">{{ validateTradeGroupConfirmation(group).message || '已选择有效保留成交并填写原因，可逐组确认；其他资金、持仓阻断不会自动解除。' }}</p>
                      </el-form>
                      <p v-else-if="group.resolvable">仅超级管理员可逐组人工确认。</p>
                    </article>
                  </section>
                  <section v-if="hasPendingTradeCheck" class="trade-check-group trade-check-pending">
                    <h3>独立待处理审批（未应用回放）</h3>
                    <el-alert title="已确认，待处理（未应用回放）" description="待处理配置与正式已应用审批分别展示；旧审批保持原样，原冲突仍存在，任何补全或重试均不可重建，须另行显式补救。" type="warning" :closable="false" show-icon />
                    <h4>待处理原始批次（pending_corrections）</h4>
                    <p v-if="!pendingTradeCheckBatches.valid">待处理配置格式异常，不能作为有效审批使用，请调查原配置。</p>
                    <template v-for="(batch, index) in pendingTradeCheckBatches.items" :key="index">
                      <p>批次 {{ index + 1 }} · 检查组：{{ batch.group_id }} · 保留成交 ID：{{ batch.keep_trade_id }}</p>
                    </template>
                    <pre>{{ JSON.stringify(tradeCheckReport.pending_corrections ?? null, null, 2) }}</pre>
                    <h4>待处理核验审计（pending_audit）</h4>
                    <p v-if="!pendingTradeCheckAudit.length">未提供有效审计项，不代表审批已生效。</p>
                    <div v-for="(audit, index) in pendingTradeCheckAudit" :key="index">
                      <p>批次 {{ Number.isSafeInteger(audit.batch_index) ? audit.batch_index + 1 : '--' }} · 检查组：{{ audit.group_id || '--' }} · 核验状态：{{ audit.status }} · 未应用回放</p>
                      <el-alert v-if="audit.error" :title="String(audit.error)" type="error" :closable="false" />
                      <TradeCheckReplayDetails v-bind="replayViewer(`pending:${index}`, audit.records, ['trade_id', 'retained_trade_id'])" />
                      <el-table :data="audit.records" border size="small">
                        <el-table-column prop="trade_id" label="拟排除成交 ID" width="140" sortable />
                        <el-table-column prop="retained_trade_id" label="保留成交 ID" width="130" sortable />
                        <el-table-column prop="trade_no" label="成交编号" min-width="190" />
                        <el-table-column label="拟排除结算流水 ID" min-width="160"><template #default="scope">{{ correctionFlowIds(scope.row, 'settlement').join('、') || '无（流水保留）' }}</template></el-table-column>
                        <el-table-column label="拟排除费用流水 ID" min-width="160"><template #default="scope">{{ correctionFlowIds(scope.row, 'fee').join('、') || '无（流水保留）' }}</template></el-table-column>
                        <el-table-column prop="cash_plan_notice" label="资金回放处置说明" min-width="300" />
                        <el-table-column prop="reason" label="核实原因" min-width="260" />
                        <el-table-column prop="confirmed_by" label="确认人" width="120" />
                        <el-table-column prop="confirmed_at" label="确认时间" width="190" sortable><template #default="scope">{{ formatGenerationTime(scope.row.confirmed_at) }}</template></el-table-column>
                      </el-table>
                    </div>
                  </section>
                  <section v-if="tradeCheckReport.pending_withdrawals?.length" class="trade-check-group">
                    <h3>待处理审批撤回历史（非回放授权）</h3>
                    <pre>{{ JSON.stringify(tradeCheckReport.pending_withdrawals, null, 2) }}</pre>
                  </section>
                  <section v-if="tradeCheckReport.approval_repairs?.length" class="trade-check-group">
                    <h3>正式审批修复历史（完整归档，不是自动重建）</h3>
                    <pre>{{ JSON.stringify(tradeCheckReport.approval_repairs, null, 2) }}</pre>
                  </section>
                  <section v-if="tradeCheckReport.applied_corrections.length" class="trade-check-group">
                    <h3>有效审批记录（手动状态优先）</h3>
                    <el-alert title="下表保留原审批口径。手动恢复计入不会撤回原审批；原始记录、真实余额与持仓保持不变。" type="warning" :closable="false" show-icon />
                    <TradeCheckReplayDetails v-bind="replayViewer('applied', tradeCheckReport.applied_corrections, ['trade_id', 'retained_trade_id'])" />
                    <el-table :data="tradeCheckReport.applied_corrections" border size="small">
                      <el-table-column prop="trade_id" label="排除成交 ID" width="130" sortable />
                      <el-table-column label="当前计入状态" min-width="130"><template #default="{ row }">{{ tradeCheckReport.manual_inclusion_overrides?.[row.trade_id] === true ? '手动恢复计入' : '不计入' }}</template></el-table-column>
                      <el-table-column prop="retained_trade_id" label="保留成交 ID" width="130" sortable />
                      <el-table-column prop="trade_no" label="成交编号" min-width="190" />
                      <el-table-column label="排除结算流水 ID" min-width="160"><template #default="scope">{{ correctionFlowIds(scope.row, 'settlement').join('、') || '无（流水保留）' }}</template></el-table-column>
                      <el-table-column label="排除费用流水 ID" min-width="160"><template #default="scope">{{ correctionFlowIds(scope.row, 'fee').join('、') || '无（流水保留）' }}</template></el-table-column>
                      <el-table-column prop="cash_plan_notice" label="资金回放处置说明" min-width="300" />
                      <el-table-column prop="reason" label="核实原因" min-width="260" />
                      <el-table-column prop="confirmed_by" label="确认人" width="120" sortable />
                      <el-table-column prop="confirmed_at" label="确认时间" width="190" sortable><template #default="scope">{{ formatGenerationTime(scope.row.confirmed_at) }}</template></el-table-column>
                    </el-table>
                  </section>
                </template>
              </section>
              <el-button
                style="margin-top: 12px"
                type="danger"
                :loading="rebuildLoading || rebuildAllConfirming || rebuildTaskRunning"
                :disabled="rebuildAllSubmitBlocked"
                @click="submitRebuildAll"
              >
                全量生成每日盈亏记录
              </el-button>
              <el-button
                style="margin-top: 12px; margin-left: 8px"
                :loading="rebuildRefreshing"
                :disabled="!rebuildTask.task_id"
                @click="refreshRebuildTaskProgress"
              >
                刷新进度
              </el-button>
              <el-alert v-if="isSimulatedAccount && activeRebuildTab === 'all' && !tradeCheckReady" :title="tradeCheckRebuildHint" type="warning" :closable="false" show-icon />
                </el-tab-pane>
                <el-tab-pane label="最近一次生成记录" name="latest" lazy>
                  <el-button :loading="latestFullRebuildLoading" @click="loadLatestFullRebuild">刷新记录</el-button>
                  <el-alert v-if="archiveRetryTaskId && rebuildTaskRunning" title="正在重试，结束后将更新下方结果" type="info" :closable="false" />
                  <el-alert v-if="latestFullRebuildError" :title="latestFullRebuildError" type="error" :closable="false" show-icon />
                  <el-empty v-else-if="!latestFullRebuildLoading && !latestFullRebuild" description="暂无已保存的全量生成记录" />
                </el-tab-pane>
              </el-tabs>
            </el-tab-pane>
          </el-tabs>

          <div v-if="displayedRebuildTask?.task_id" class="rebuild-task-panel">
            <div class="rebuild-task-summary">
              <span>任务ID：{{ displayedRebuildTask.task_id }}</span>
              <span>状态：{{ displayedRebuildTask.status || '--' }}</span>
              <span v-if="displayedRebuildTask.created_time">提交时间：{{ formatGenerationTime(displayedRebuildTask.created_time) }}</span>
              <span
                >进度：{{ displayedRebuildTask.processed_dates || 0 }} /
                {{ displayedRebuildTask.total_dates || 0 }}</span
              >
              <span>成功：{{ displayedRebuildTask.success_dates || 0 }}</span>
              <span>失败：{{ displayedRebuildTask.failed_dates || 0 }}</span>
            </div>
            <el-alert v-if="displayedRebuildTask.message" :title="displayedRebuildTask.message" :type="displayedRebuildTask.status === 'failed' ? 'error' : 'info'" :closable="false" />
            <div v-if="displayedRebuildTask.replay_correction_notice || displayedRebuildTask.replay_corrections.length" class="rebuild-correction-results">
              <el-alert
                title="本任务已应用的盈亏回放修正"
                :description="displayedRebuildTask.replay_correction_notice || '以下修正仅排除盈亏回放中的指定成交及匹配结算、手续费流水；原始记录保留，真实余额和持仓不变。'"
                type="warning"
                :closable="false"
                show-icon
              />
              <el-table :data="displayedRebuildTask.replay_corrections" border size="small" empty-text="暂无已应用修正记录">
                <el-table-column prop="trade_id" label="原始成交 ID" width="140" sortable />
                <el-table-column prop="trade_no" label="成交编号" min-width="200" />
                <el-table-column label="排除结算流水 ID" min-width="160"><template #default="scope">{{ correctionFlowIds(scope.row, 'settlement').join('、') || '无（流水保留）' }}</template></el-table-column>
                <el-table-column label="排除手续费流水 ID" min-width="160"><template #default="scope">{{ correctionFlowIds(scope.row, 'fee').join('、') || '无（流水保留）' }}</template></el-table-column>
                <el-table-column prop="cash_plan_notice" label="资金回放处置说明" min-width="300" />
                <el-table-column prop="reason" label="人工核实原因" min-width="260" />
                <el-table-column prop="confirmed_by" label="确认人" width="130" sortable />
                <el-table-column prop="confirmed_at" label="确认时间" width="180" sortable>
                  <template #default="scope">{{ formatGenerationTime(scope.row.confirmed_at) }}</template>
                </el-table-column>
              </el-table>
            </div>
            <div class="rebuild-phase-title">阶段1：股票每日盈亏统计</div>
            <el-table
              :data="rebuildTaskStockItems"
              border
              size="small"
              empty-text="暂无股票阶段明细"
            >
              <el-table-column prop="trade_date" label="日期" width="130" />
              <el-table-column prop="status" label="状态" width="100" />
              <el-table-column
                prop="message"
                label="结果说明"
                min-width="280"
              />
              <el-table-column label="失败原因" min-width="250">
                <template #default="{ row }">
                  {{ row.status === 'failed' ? (row.failure_reason || row.message || '未返回具体原因') : '—' }}
                </template>
              </el-table-column>
              <el-table-column label="操作" width="215">
                <template #default="scope">
                  <el-button
                    v-if="scope.row.status === 'failed'"
                    link
                    type="primary"
                    :disabled="rebuildSubmitBlocked"
                    @click="retryRebuildForDate(scope.row.trade_date, displayedRebuildTask)"
                    >重试</el-button
                  >
                  <el-button
                    v-if="scope.row.status === 'failed'"
                    link
                    type="primary"
                    :disabled="rebuildSubmitBlocked"
                    @click="retryRebuildForward(scope.row.trade_date, displayedRebuildTask)"
                  >从今日开始往后重试</el-button>
                </template>
              </el-table-column>
            </el-table>

            <div class="rebuild-phase-title">阶段2：账号每日盈亏统计</div>
            <el-table
              :data="rebuildTaskAccountItems"
              border
              size="small"
              empty-text="暂无账号阶段明细"
            >
              <el-table-column prop="trade_date" label="日期" width="130" />
              <el-table-column prop="status" label="状态" width="100" />
              <el-table-column
                prop="message"
                label="结果说明"
                min-width="400"
              />
            </el-table>
          </div>
        </div>
      </el-tab-pane>
    </el-tabs>

    <el-dialog
      v-model="dailyStockEditDialogVisible"
      title="编辑股票每日盈亏记录"
      width="680px"
    >
      <el-form label-width="130px">
        <el-form-item label="持仓成本">
          <el-input-number
            v-model="dailyStockEditForm.avg_cost_price"
            :min="0"
            :precision="6"
            :step="0.000001"
            controls-position="right"
          />
        </el-form-item>
        <el-form-item label="收盘价">
          <el-input-number
            v-model="dailyStockEditForm.close_price"
            :min="0"
            :precision="6"
            :step="0.000001"
            controls-position="right"
          />
        </el-form-item>
        <el-form-item label="持仓数量">
          <el-input-number
            v-model="dailyStockEditForm.hold_quantity"
            :min="0"
            :precision="0"
            controls-position="right"
          />
        </el-form-item>
        <el-form-item label="当日手续费">
          <el-input-number
            v-model="dailyStockEditForm.daily_fee"
            :precision="4"
            :step="0.0001"
            controls-position="right"
          />
        </el-form-item>
        <el-form-item label="当日盈亏">
          <el-input-number
            v-model="dailyStockEditForm.day_profit_amount"
            :precision="4"
            :step="0.0001"
            controls-position="right"
          />
        </el-form-item>
        <el-form-item label="当日收益率">
          <el-input-number
            v-model="dailyStockEditForm.day_profit_rate"
            :precision="4"
            :step="0.0001"
            controls-position="right"
          />
        </el-form-item>
        <el-form-item label="是否清仓">
          <el-switch v-model="dailyStockEditForm.is_closed" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dailyStockEditDialogVisible = false">取消</el-button>
        <el-button
          type="primary"
          :loading="dailyStockEditSubmitting"
          @click="submitDailyStockEdit"
        >
          保存
        </el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="dailyAccountEditDialogVisible"
      title="编辑账号每日盈亏记录"
      width="680px"
    >
      <el-form label-width="150px">
        <el-form-item label="现金余额">
          <el-input-number
            v-model="dailyAccountEditForm.cash_balance"
            :precision="4"
            :step="0.0001"
            controls-position="right"
          />
        </el-form-item>
        <el-form-item label="持仓市值">
          <el-input-number
            v-model="dailyAccountEditForm.market_value_total"
            :precision="4"
            :step="0.0001"
            controls-position="right"
          />
        </el-form-item>
        <el-form-item label="总资产">
          <el-input-number
            v-model="dailyAccountEditForm.total_asset"
            :precision="4"
            :step="0.0001"
            controls-position="right"
          />
        </el-form-item>
        <el-form-item label="当日净入金">
          <el-input-number
            v-model="dailyAccountEditForm.daily_net_capital_in"
            :precision="4"
            :step="0.0001"
            controls-position="right"
          />
        </el-form-item>
        <el-form-item label="累计净入金">
          <el-input-number
            v-model="dailyAccountEditForm.cum_net_capital"
            :precision="4"
            :step="0.0001"
            controls-position="right"
          />
        </el-form-item>
        <el-form-item label="当日已实现盈亏">
          <el-input-number
            v-model="dailyAccountEditForm.daily_realized_profit"
            :precision="4"
            :step="0.0001"
            controls-position="right"
          />
        </el-form-item>
        <el-form-item label="当日浮盈浮亏变化">
          <el-input-number
            v-model="dailyAccountEditForm.daily_unrealized_change"
            :precision="4"
            :step="0.0001"
            controls-position="right"
          />
        </el-form-item>
        <el-form-item label="当日总盈亏">
          <el-input-number
            v-model="dailyAccountEditForm.daily_total_profit"
            :precision="4"
            :step="0.0001"
            controls-position="right"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dailyAccountEditDialogVisible = false"
          >取消</el-button
        >
        <el-button
          type="primary"
          :loading="dailyAccountEditSubmitting"
          @click="submitDailyAccountEdit"
        >
          保存
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { computed, nextTick, onActivated, onDeactivated, onUnmounted, reactive, ref, watch } from 'vue'; // 离开页面时作废核查与异步操作。
import { ElMessage, ElMessageBox } from 'element-plus';
import moment from 'moment'; // 统一将后端 UTC 生成时间转换为北京时间并精确到秒。
import TradeCheckReplayDetails from './TradeCheckReplayDetails.vue';
import TradeCheckRowActions from './TradeCheckRowActions.vue';

import {
  getSimTradingTradeDataCheck, // 模拟盘手动核查完整历史来源。
  confirmSimTradingTradeDataCheck, // 单组人工批准并接收最新报告。
  previewSimTradingPositionRepair,
  withdrawSimTradingTradeDataCheckPending, // 单批失效待处理审批的显式撤回，完整保留归档。
  repairSimTradingTradeApproval, // 正式审批归档撤回与有效待处理显式转正式。
  getProfitRebuildTaskProgress,
  getLatestFullProfitRebuild,
  getSimTradingProfitAnalysisDailyAccounts,
  getSimTradingProfitAnalysisDailyStocks,
  getSimTradingProfitAnalysisCalendar,
  getSimTradingProfitAnalysisOverview,
  updateSimTradingProfitDailyStockSnapshot,
  deleteSimTradingProfitDailyStockSnapshot,
  updateSimTradingProfitDailyAccountSnapshot,
  deleteSimTradingProfitDailyAccountSnapshot,
  batchDeleteSimTradingProfitDailyStockSnapshots, // 股票每日盈亏批量删除接口。
  batchDeleteSimTradingProfitDailyAccountSnapshots, // 账号每日盈亏批量删除接口。
  rebuildAccountProfitSnapshot,
} from '@/api/modules/simTrading';

const emit = defineEmits(['view-history-trades']);

const props = defineProps({
  accountType: { // 必须使用父组件实际详情账号类型，不能从编号或权限推测。
    type: String, // 账号类型采用明确字符串协议。
    default: '', // 类型未知时不显示核查，也不调用模拟盘审批。
  }, // 未传类型时保持真实盘原有重建链路。
  accountId: {
    type: [Number, String],
    required: true,
  },
  trades: {
    type: Array,
    default: () => [],
  },
  cashFlows: {
    type: Array,
    default: () => [],
  },
  tradeCheckFocus: { type: Object, default: null },
  tradeCheckVisible: { type: Boolean, default: true },
  toggleReplayInclusion: { type: Function, default: null },
  editReplayTrade: { type: Function, default: null },
  togglePositionCheck: { type: Function, default: null },
  reviewTradeDelete: { type: Function, default: null },
  isSuperAdmin: {
    type: Boolean,
    default: false,
  },
  canUpdateDailyStock: {
    type: Boolean,
    default: false,
  },
  canDeleteDailyStock: {
    type: Boolean,
    default: false,
  },
  canUpdateDailyAccount: {
    type: Boolean,
    default: false,
  },
  canDeleteDailyAccount: {
    type: Boolean,
    default: false,
  },
});

const OVERVIEW_RANGE_OPTIONS = [
  { label: '本月', value: 'month' },
  { label: '本年', value: 'year' },
  { label: '开户至今', value: 'all' },
  { label: '自定义日期', value: 'custom' },
];
const WEEKDAY_HEADERS = ['一', '二', '三', '四', '五', '六', '日'];

const activePanelTab = ref('overview');
const activeOverviewContentTab = ref('curve');
const activeRebuildTab = ref('by-date');
const activeFullRebuildTab = ref('regenerate');
const latestFullRebuild = ref(null);
const latestFullRebuildLoading = ref(false);
const latestFullRebuildError = ref('');
const archiveRetryTaskId = ref('');
let latestFullRebuildRequest = 0;
const showingLatestFullRebuild = computed(() => activePanelTab.value === 'rebuild' && activeRebuildTab.value === 'all' && activeFullRebuildTab.value === 'latest');
const overviewRangeType = ref('month');
const overviewCustomDateRange = ref([]);
const overviewLoading = ref(false);
const calendarType = ref('month');
const calendarLoading = ref(false);
const dailyStocksLoading = ref(false);
const dailyAccountsLoading = ref(false);
const dailyStocksTableRef = ref(null); // 股票表实例用于同步清除复选框。
const dailyAccountsTableRef = ref(null); // 账号表实例用于同步清除复选框。
const dailyStockSelectedIds = ref([]); // 仅保存当前股票列表选中的有效快照 ID。
const dailyAccountSelectedIds = ref([]); // 仅保存当前账号列表选中的有效快照 ID。
const dailySnapshotDeleteBusy = ref(false); // 从确认弹窗到刷新结束共享删除锁，阻止重复操作。
let dailyStocksRequestVersion = 0; // 股票请求版本用于丢弃切换列表前的迟到响应。
let dailyAccountsRequestVersion = 0; // 账号请求版本用于丢弃切换列表前的迟到响应。
const rebuildLoading = ref(false);
const rebuildRefreshing = ref(false);
const rebuildMode = ref('single');
const rebuildSingleDate = ref('');
const rebuildMultiDates = ref([]);
const rebuildDateRange = ref([]);
const isSimulatedAccount = computed(() => props.accountType === 'SIMULATED'); // 精确匹配类型，真实盘和未知类型没有核查界面或门禁。
const tradeCheckReport = ref(null); // 报告只来自本账号当前手动扫描或逐组确认响应。
const tradeCheckDrafts = reactive({}); // 各组独立选择与原因，不预选也不自动确认。
const openPositionGuideId = ref(''); // 展开状态仅属于当前核查报告。
const positionReplayGroupId = ref(''); // 明细与程序复核独立展开。
const positionRepairResult = ref(null);
const pendingWithdrawReasons = reactive({}); // 当前扫描每批独立填写撤回原因，不跨报告沿用。
const approvalRepairReasons = reactive({}); // 正式撤回和各批转正式分别填写依据，绑定当前报告。
const tradeCheckGroupVersions = new WeakMap(); // 记录已见组所属报告版本，防止旧引用在重新扫描后恢复审批资格。
const tradeCheckLoading = ref(false); // 完整扫描加载状态。
const tradeCheckConfirming = ref(''); // 从弹窗到响应独占审批锁，防止重复确认。
let tradeCheckVersion = 0; // 账号、标签、来源变化均作废在途核查和确认。
const tradeCheckReady = computed(() => !!tradeCheckReport.value?.scan_token && tradeCheckReport.value.can_rebuild === true && tradeCheckReport.value.blocking_count === 0); // 仅明确允许重建且无阻断的完整报告放行。
const positionTradeActionBusy = ref(false);
const tradeCheckBusy = computed(() => positionTradeActionBusy.value || tradeCheckLoading.value || !!tradeCheckConfirming.value || rebuildLoading.value || rebuildAllConfirming.value || rebuildTaskRunning.value); // 所有核查和重建操作共享互斥条件。
const hasPendingTradeCheck = computed(() => { // 待处理配置包括坏容器都不能被非全量补全或重试忽略。
  const report = tradeCheckReport.value; // 只使用当前来源报告，不跨版本猜测状态。
  return !!report && ((Object.prototype.hasOwnProperty.call(report, 'pending_corrections') && (!Array.isArray(report.pending_corrections) || report.pending_corrections.length > 0)) || (Array.isArray(report.pending_audit) && report.pending_audit.length > 0) || report.groups.some((group) => group.reason_code === 'APPROVAL_PENDING' || group.evidence?.config_key === 'profit_replay_pending_corrections')); // 显式null与缺省空数组不同，异常键也阻断。
}); // 不把待处理当作已应用回放审批。
const pendingTradeCheckBatches = computed(() => { // 原始配置与核验审计各自读取，不相互替代。
  const batches = tradeCheckReport.value?.pending_corrections; // 后端可能原样返回损坏JSON。
  const validBatch = (batch) => batch && typeof batch === 'object' && !Array.isArray(batch) && batch.version === 1 && typeof batch.group_id === 'string' && Number.isSafeInteger(batch.keep_trade_id) && batch.keep_trade_id > 0 && Array.isArray(batch.records) && batch.records.length > 0 && batch.records.every((record) => record && typeof record === 'object' && !Array.isArray(record)); // 仅结构完整批次参与摘要展示，不冒充来源核验。
  return { valid: Array.isArray(batches) && batches.every(validBatch), items: Array.isArray(batches) ? batches.filter(validBatch) : [] }; // 异常配置保留原始文本，不让模板访问坏成员。
}); // 核验有效性仍以独立pending_audit为准。
const pendingTradeCheckAudit = computed(() => (Array.isArray(tradeCheckReport.value?.pending_audit) ? tradeCheckReport.value.pending_audit : []).filter((audit) => audit && typeof audit === 'object' && !Array.isArray(audit)).map((audit) => ({ ...audit, records: Array.isArray(audit.records) ? audit.records.filter((record) => record && typeof record === 'object' && !Array.isArray(record)) : [] }))); // 安全展示VALID/INVALID审计与完整记录，不从原始批次推断审计或已应用状态。
const knownSimulatedRebuildBlock = computed(() => isSimulatedAccount.value && !!tradeCheckReport.value && !tradeCheckReady.value); // 已知阻断不允许绕过；没有页面报告时按日期提交仍由服务器先核查。
const rebuildSubmitBlocked = computed(() => rebuildLoading.value || rebuildAllConfirming.value || rebuildTaskRunning.value || tradeCheckLoading.value || !!tradeCheckConfirming.value || knownSimulatedRebuildBlock.value || (isSimulatedAccount.value && hasPendingTradeCheck.value));
const rebuildAllSubmitBlocked = computed(() => rebuildSubmitBlocked.value || (isSimulatedAccount.value && !tradeCheckReady.value)); // 仅精确 SIMULATED 类型的全量重建增加核查门禁，真实盘不受影响。
const tradeCheckStatus = computed(() => !tradeCheckReport.value ? '未检查或报告已失效，请重新检查' : `阻断 ${tradeCheckReport.value.blocking_count} 组 · ${tradeCheckReady.value ? '可提交重建（后端仍复核来源）' : '不可重建'}`); // 无重复不等于重建成功。
const focusedTrade = computed(() => {
  const focus = props.tradeCheckFocus;
  return isSimulatedAccount.value && focus?.accountId === Number(props.accountId) ? focus : null;
});
const focusedTradeHint = computed(() => {
  const report = tradeCheckReport.value;
  if (!report) return '点击“检查交易数据”。核查只读，不删除原始成交或修改资金、持仓。';
  const tradeId = focusedTrade.value?.tradeId;
  if (report.manual_inclusion_overrides?.[tradeId] === false) return '本笔已在历史成交设为不计入，原始成交仍保留。';
  if (report.applied_corrections?.some((record) => record.trade_id === tradeId)) return report.manual_inclusion_overrides?.[tradeId] === true
    ? '本笔已手动恢复计入，原排除审批仍保留。' : '本笔已有有效的回放排除审批，原始成交仍保留。';
  if (report.groups.some(matchesFocusedTrade)) return '请核对标记“包含所选成交”的检查组。只有当前核验允许时才可人工选择保留项；待处理审批尚未生效。';
  return '最新报告中没有包含本笔的成交检查组，不能仅凭交易号排除。若账本本身有误，回放排除也不会冲正账本。';
});

function matchesFocusedTrade(group) {
  // 只标记服务端候选，不能由导航参数生成候选或权限。
  return !!focusedTrade.value && group.candidates?.some((row) => row.id === focusedTrade.value.tradeId);
}
const tradeCheckRebuildHint = computed(() => { // 区分正在扫描、未检查和已发现阻断，避免用户误认为接口未返回。
  if (tradeCheckLoading.value) return '正在检查交易数据，请等待检查结果；检查期间不可全量生成。'; // 等待当前手动请求。
  if (!tradeCheckReport.value) return '尚无有效检查报告，请点击“检查交易数据”；切换账号、标签或成交及流水内容变化后须重新检查。'; // 明确重新检查入口。
  const blockingGroups = tradeCheckReport.value.groups.filter((group) => group.blocking); // 以完整报告中的阻断项解释门禁。
  if (!blockingGroups.length && tradeCheckReport.value.can_rebuild) return '检查通过，无阻断项；保留的差异提示不影响重建。';
  const resolvableCount = blockingGroups.filter((group) => group.resolvable).length; // 仅展示服务端允许人工确认的数量。
  return `检查已完成，仍有 ${tradeCheckReport.value.blocking_count} 个阻断组（${resolvableCount} 组可逐组人工确认，${blockingGroups.length - resolvableCount} 组须调查）。全量生成、指定日期补全及重试都必须通过一致性检查。`; // 不因接口返回成功就解除安全限制。
}); // 报告有异常仍正常渲染，而不是当成检查失败。
const tradeCheckSections = computed(() => { // 按服务端原因组织分组，不合并或修改证据。
  const sections = new Map(); // 保持报告原因顺序。
  for (const group of tradeCheckReport.value?.groups || []) { // 只显示当前报告候选。
    const explained = group.reason_code === 'POSITION_MISMATCH' && !group.blocking;
    const code = group.position_check_ignored ? 'IGNORED_POSITION_CHECK' : explained ? 'VERIFIED_EXCLUSION_DELTA' : group.reason_code; // 展示分组与阻断项分开，不改服务端组身份。
    if (!sections.has(code)) sections.set(code, { code, reason: isTradeApprovalStatus(group) ? '历史回放审批核验与人工处理' : group.confirmation_blocked_code || isTradeGroupConfirmed(group) ? `${group.reason_code === 'DUPLICATE_ORDER_TRADE' ? '同委托成交异常' : group.reason_code}（确认状态见各组说明）` : group.reason, groups: [] });
    sections.get(code).groups.push(group);
  } // 完成分组归类。
  const ordered = [...sections.values()];
  if (focusedTrade.value) {
    const priority = (group) => Number(matchesFocusedTrade(group));
    for (const section of ordered) section.groups.sort((a, b) => priority(b) - priority(a));
    ordered.sort((a, b) => priority(b.groups[0]) - priority(a.groups[0]));
  }
  return ordered; // 只改展示顺序，不改报告或审批范围。
}); // 没有报告时返回空列表。
const rebuildAllConfirming = ref(false); // 确认期间阻止重复打开全量重建弹窗。
let rebuildAccountVersion = 0; // 账号切换即作废旧确认和旧任务响应，包含切出再切回的情况。
const overviewCache = new Map();
const calendarCache = new Map();
let rebuildTaskTimer = null;
const rankingFallbackLoading = ref(false);
const rankingFallbackItems = ref([]);
const rebuildTaskFailureNoticeKey = ref('');

const overviewData = reactive({
  range: null,
  summary: {},
  asset_curve: [],
  stock_rankings: [],
});

const calendarData = reactive({
  title: '',
  anchor_date: '',
  prev_anchor_date: '',
  next_anchor_date: '',
  items: [],
});

const dailyStocks = reactive({
  total: 0,
  page: 1,
  page_size: 50,
  items: [],
});

const dailyStocksFilters = reactive({
  stock_name: '',
  stock_code: '',
  trade_date: '',
  holding_days: null,
});

const dailyAccounts = reactive({
  total: 0,
  page: 1,
  page_size: 50,
  items: [],
});

const rebuildTask = reactive({
  task_id: '',
  account_id: 0,
  status: '',
  rebuild_mode: '',
  total_dates: 0,
  processed_dates: 0,
  success_dates: 0,
  failed_dates: 0,
  message: '',
  items: [],
  stock_items: [],
  account_items: [],
  replay_corrections: [], // 以服务端任务返回的已应用修正记录为准，而不是本次表单输入。
  replay_correction_notice: '', // 保留任务中的回放修正提示，关闭表单也继续展示。
});

const dailyStocksIncludeClosed = ref(true); // 默认展示已清仓个股，保留完整每日盈亏记录。
const dailyStockEditDialogVisible = ref(false);
const dailyStockEditSubmitting = ref(false);
const dailyStockEditTargetId = ref(0);
const dailyStockEditForm = reactive({
  avg_cost_price: 0,
  close_price: 0,
  hold_quantity: 0,
  daily_fee: 0,
  day_profit_amount: 0,
  day_profit_rate: 0,
  is_closed: false,
});
const dailyAccountEditDialogVisible = ref(false);
const dailyAccountEditSubmitting = ref(false);
const dailyAccountEditTargetId = ref(0);
const dailyAccountEditForm = reactive({
  cash_balance: 0,
  market_value_total: 0,
  total_asset: 0,
  daily_net_capital_in: 0,
  cum_net_capital: 0,
  daily_realized_profit: 0,
  daily_unrealized_change: 0,
  daily_total_profit: 0,
});
const isSuperAdmin = computed(() => Boolean(props.isSuperAdmin));
const canBatchDeleteDailyStocks = computed(() => isSuperAdmin.value || props.canDeleteDailyStock); // 批量删除沿用股票删除权限。
const canBatchDeleteDailyAccounts = computed(() => isSuperAdmin.value || props.canDeleteDailyAccount); // 批量删除沿用账号删除权限。
const canOperateDailyStocks = computed(
  () =>
    isSuperAdmin.value ||
    Boolean(props.canUpdateDailyStock) ||
    Boolean(props.canDeleteDailyStock)
);
const canOperateDailyAccounts = computed(
  () =>
    isSuperAdmin.value ||
    Boolean(props.canUpdateDailyAccount) ||
    Boolean(props.canDeleteDailyAccount)
);
const rebuildTaskRunning = computed(() => {
  const status = String(rebuildTask.status || '').toLowerCase();
  return status === 'pending' || status === 'running';
});
// 归档与现场进度共用一套阶段表，但互不覆盖状态。
const displayedRebuildTask = computed(() => showingLatestFullRebuild.value ? latestFullRebuild.value : rebuildTask);
const rebuildTaskStockItems = computed(() => {
  const task = displayedRebuildTask.value;
  if (
    task?.stock_items?.length
  ) {
    return task.stock_items;
  }
  const allItems = task?.items || [];
  const phaseItems = allItems.filter(
    (item) => String(item?.phase || '').toLowerCase() === 'stock'
  );
  if (phaseItems.length) {
    return phaseItems;
  }
  return allItems.map((item) => ({
    ...item,
    phase: 'stock',
    message: String(item?.message || '股票每日盈亏统计完成'),
  }));
});
const rebuildTaskAccountItems = computed(() => {
  const task = displayedRebuildTask.value;
  if (
    task?.account_items?.length
  ) {
    return task.account_items;
  }
  const allItems = task?.items || [];
  const phaseItems = allItems.filter(
    (item) => String(item?.phase || '').toLowerCase() === 'account'
  );
  if (phaseItems.length) {
    return phaseItems;
  }
  return allItems.map((item) => ({
    ...item,
    phase: 'account',
    message:
      item?.status === 'success'
        ? '账号每日盈亏统计完成'
        : '账号每日盈亏统计失败（股票阶段失败）',
  }));
});

const overviewSummary = computed(() => overviewData.summary || {});
const rankingTableData = computed(() => {
  const overviewRankings = Array.isArray(overviewData.stock_rankings)
    ? overviewData.stock_rankings
    : [];
  if (overviewRankings.length) {
    return overviewRankings;
  }
  return Array.isArray(rankingFallbackItems.value)
    ? rankingFallbackItems.value
    : [];
});
const overviewRangeLabel = computed(
  () => overviewData.range?.display_label || '当前区间'
);
const rangeDescriptionText = computed(() => {
  const range = overviewData.range || {};
  if (!range.start_date || !range.effective_end_date) {
    return '暂无有效数据';
  }
  return `${range.start_date} 至 ${range.effective_end_date}`;
});
const effectiveDateRangeText = computed(() => {
  const range = overviewData.range || {};
  if (!range.start_date || !range.effective_end_date) {
    return '--';
  }
  return `${range.start_date} ~ ${range.effective_end_date}`;
});

const curveCoordinates = computed(() => {
  const points = Array.isArray(overviewData.asset_curve)
    ? overviewData.asset_curve
    : [];
  if (!points.length) {
    return [];
  }
  const values = points.map((item) => Number(item.total_asset || 0));
  const minValue = Math.min(...values);
  const maxValue = Math.max(...values);
  const span = maxValue - minValue || Math.max(maxValue, 1);
  return points.map((item, index) => {
    const x =
      points.length === 1 ? 360 : 24 + (672 * index) / (points.length - 1);
    const y = 184 - ((Number(item.total_asset || 0) - minValue) / span) * 148;
    return {
      x,
      y,
      date: item.date,
      totalAsset: Number(item.total_asset || 0),
    };
  });
});
const curveLinePath = computed(() => {
  if (!curveCoordinates.value.length) {
    return '';
  }
  return curveCoordinates.value
    .map((item, index) => `${index === 0 ? 'M' : 'L'} ${item.x} ${item.y}`)
    .join(' ');
});
const curveAreaPath = computed(() => {
  if (!curveCoordinates.value.length) {
    return '';
  }
  const first = curveCoordinates.value[0];
  const last = curveCoordinates.value[curveCoordinates.value.length - 1];
  return `${curveLinePath.value} L ${last.x} 196 L ${first.x} 196 Z`;
});
const curveAxisLabels = computed(() => {
  const points = curveCoordinates.value;
  if (!points.length) {
    return [];
  }
  const values = points.map((item) => item.totalAsset);
  const minValue = Math.min(...values);
  const maxValue = Math.max(...values);
  const middleValue = (minValue + maxValue) / 2;
  return [
    { label: formatMoney(maxValue) },
    { label: formatMoney(middleValue) },
    { label: formatMoney(minValue) },
  ];
});
const curveStartLabel = computed(
  () => overviewData.asset_curve?.[0]?.date || '--'
);
const curveEndLabel = computed(
  () =>
    overviewData.asset_curve?.[overviewData.asset_curve.length - 1]?.date ||
    '--'
);

const monthCalendarCells = computed(() => {
  if (calendarType.value !== 'month') {
    return [];
  }
  const items = Array.isArray(calendarData.items) ? calendarData.items : [];
  if (!items.length) {
    return [];
  }
  const firstDay = new Date(`${items[0].date}T00:00:00`);
  const leadingBlankCount = (firstDay.getDay() + 6) % 7;
  const blanks = Array.from({ length: leadingBlankCount }, () => ({
    blank: true,
  }));
  return [...blanks, ...items.map((item) => ({ ...item, blank: false }))];
});
const calendarYearItems = computed(() =>
  Array.isArray(calendarData.items) ? calendarData.items : []
);
const calendarTotalProfit = computed(() => {
  const items = Array.isArray(calendarData.items) ? calendarData.items : [];
  return items.reduce((sum, item) => sum + Number(item?.profit_amount || 0), 0);
});
const calendarTotalLabel = computed(
  () => `${calendarData.title || '--'}总收益：`
);
const hasAnyTradeOrCashFlow = computed(() => {
  const tradeCount = Array.isArray(props.trades) ? props.trades.length : 0;
  const cashFlowCount = Array.isArray(props.cashFlows)
    ? props.cashFlows.length
    : 0;
  return tradeCount > 0 || cashFlowCount > 0;
});
const snapshotMissingHint =
  '当日盈亏快照未生成，请前往「手动补全盈亏数据」面板重建快照';
const curveEmptyDescription = computed(() => {
  return hasAnyTradeOrCashFlow.value ? snapshotMissingHint : '暂无盈亏数据';
});
const rankingEmptyText = computed(() => {
  if (rankingFallbackLoading.value) {
    return '正在根据明细动态聚合排行榜...';
  }
  return hasAnyTradeOrCashFlow.value ? snapshotMissingHint : '暂无盈亏数据';
});
const dailyStocksTableEmptyText = computed(() => {
  return hasAnyTradeOrCashFlow.value ? snapshotMissingHint : '暂无盈亏数据';
});
const dailyAccountsTableEmptyText = computed(() => {
  return hasAnyTradeOrCashFlow.value ? snapshotMissingHint : '暂无盈亏数据';
});
const dailyStocksEmptyDescription = computed(() => {
  if (Number(dailyStocks.total || 0) > 0) {
    return '';
  }
  if (!hasAnyTradeOrCashFlow.value) {
    return '暂无盈亏数据';
  }
  return dailyStocksIncludeClosed.value
    ? '当前区间暂无盈亏明细（包含清仓记录）'
    : '当日盈亏快照未生成，或当前区间仅有清仓记录；可勾选“展示已清仓个股”或前往手动补全面板重建快照';
});
const dailyAccountsEmptyDescription = computed(() => {
  if (Number(dailyAccounts.total || 0) > 0) {
    return '';
  }
  return hasAnyTradeOrCashFlow.value
    ? '当前区间未生成账号快照，请前往手动补全面板重建快照'
    : '暂无盈亏数据';
});
const dailyStockDateColumnFilters = computed(() => {
  const uniqueValues = Array.from(
    new Set(
      (dailyStocks.items || [])
        .map((item) => String(item?.trade_date || '').trim())
        .filter(Boolean)
    )
  );
  return uniqueValues.map((value) => ({ text: value, value }));
});
const dailyStockNameColumnFilters = computed(() => {
  const uniqueValues = Array.from(
    new Set(
      (dailyStocks.items || [])
        .map((item) => String(item?.stock_name || '').trim())
        .filter(Boolean)
    )
  );
  return uniqueValues.map((value) => ({ text: value, value }));
});
const tradeEventsByDate = computed(() => {
  const map = new Map();
  for (const item of props.trades || []) {
    const dateText = toDateKey(item?.traded_time);
    if (!dateText) {
      continue;
    }
    const bucket = map.get(dateText) || [];
    bucket.push(
      `${getDirectionLabel(item?.direction)} ${formatTradeStockName(item?.stock_name, item?.stock_code)}`
    );
    map.set(dateText, bucket);
  }
  return map;
});
const cashFlowEventsByDate = computed(() => {
  const map = new Map();
  for (const item of props.cashFlows || []) {
    const dateText = toDateKey(item?.occurred_time);
    if (!dateText) {
      continue;
    }
    if (
      ![
        'DEPOSIT',
        'WITHDRAW',
        'DIVIDEND',
        'INTEREST',
        'BUY_SETTLE',
        'SELL_SETTLE',
        'FEE',
      ].includes(String(item?.flow_type || ''))
    ) {
      continue;
    }
    const bucket = map.get(dateText) || [];
    const amountText = `${getFlowTypeLabel(item?.flow_type)} ${formatMoney(item?.amount)}元`;
    bucket.push(amountText);
    map.set(dateText, bucket);
  }
  return map;
});

// 列表查询条件、分页、账号和权限变化时立即清空选择并作废旧请求，避免跨账号误删。
watch(
  () => JSON.stringify([props.accountId, overviewRangeType.value, overviewCustomDateRange.value, dailyStocksIncludeClosed.value, dailyStocksFilters, dailyStocks.page, dailyStocks.page_size, canBatchDeleteDailyStocks.value]), // 仅查询上下文变化才作废请求。
  () => { // 股票列表上下文变化后不能保留先前页面选择。
    clearDailySnapshotSelection('stocks'); // 同步清空已选 ID 和表格复选框。
    dailyStocksRequestVersion += 1; // 使旧查询返回时无法覆盖当前列表。
    dailyStocksLoading.value = false; // 已作废请求不再占用当前列表加载状态。
  },
  { flush: 'sync' } // 在账号或分页变化的同一时刻清除选择。
);
// 账号表同样按查询上下文隔离选择与迟到响应。
watch(
  () => JSON.stringify([props.accountId, overviewRangeType.value, overviewCustomDateRange.value, dailyAccounts.page, dailyAccounts.page_size, canBatchDeleteDailyAccounts.value]), // 仅查询上下文变化才作废请求。
  () => { // 账号列表上下文变化后不能保留先前页面选择。
    clearDailySnapshotSelection('accounts'); // 同步清空已选 ID 和表格复选框。
    dailyAccountsRequestVersion += 1; // 作废上一查询上下文的响应。
    dailyAccountsLoading.value = false; // 释放已作废查询的加载状态。
  },
  { flush: 'sync' } // 避免用户在切换后的渲染前提交旧选择。
);

// 列表替换或切换面板时取消选择，但不影响仍属于当前账号的在途查询。
watch(
  () => [dailyStocks.items, dailyAccounts.items, activeOverviewContentTab.value, activePanelTab.value], // 监听数据批次和显示面板变化。
  () => { // 两张表都不能保留隐藏面板或旧数据批次的选择。
    clearDailySnapshotSelection('stocks'); // 清空股票选择。
    clearDailySnapshotSelection('accounts'); // 清空账号选择。
  },
  { flush: 'sync' } // 在列表数据替换时同步取消选择。
);

// 同步清空人工批准上下文，禁止任何旧账号输入或在途确认跨账号复用。
watch(
  () => [props.accountId, props.accountType], // 账号类型迟到或变化也必须隔离上下文。
  () => { // 清空账号专属状态。
    rebuildAccountVersion += 1; // 使旧账号确认、提交响应和轮询立即失效。
    invalidateTradeCheck(); // 新账号或新类型必须重新手动扫描。
    rebuildLoading.value = false; // 旧账号请求不能占用新账号加载状态。
    rebuildAllConfirming.value = false; // 旧账号弹窗在版本核验时失效。
    rebuildRefreshing.value = false; // 旧进度刷新不能污染新账号忙态。
    resetLatestFullRebuild();
    resetRebuildTask(); // 同时清空旧任务的已应用修正记录并停止定时器。
  },
  { flush: 'sync' } // 账号变化的同一时刻清除，而不是等待视图更新。
);

watch(() => [activePanelTab.value, activeRebuildTab.value, activeFullRebuildTab.value, isSuperAdmin.value, props.tradeCheckVisible], invalidateTradeCheck, { flush: 'sync' }); // 切换标签或权限变化仍立即失效，不自动扫描真实盘。
watch(() => [showingLatestFullRebuild.value, props.accountId, props.accountType, isSuperAdmin.value], () => {
  if (!isSuperAdmin.value) resetLatestFullRebuild();
  else if (showingLatestFullRebuild.value) void loadLatestFullRebuild();
});
watch(focusedTrade, (focus) => {
  if (!focus) return;
  activePanelTab.value = 'rebuild';
  activeRebuildTab.value = 'all';
  activeFullRebuildTab.value = 'regenerate';
}, { immediate: true }); // 从成交跳转时仅打开核查页，扫描必须由用户发起。
watch(() => JSON.stringify({ trades: props.trades.map(({ manual_note, ...source }) => source), cashFlows: props.cashFlows }), invalidateTradeCheck, { flush: 'sync' }); // 备注不是核查来源；其他实际变更仍使报告失效。
onDeactivated(disposeRebuildContext); // 缓存页面离开后不得继续接受旧弹窗和报告。
onActivated(() => {
  if (showingLatestFullRebuild.value) void loadLatestFullRebuild();
});
onUnmounted(disposeRebuildContext); // 销毁时停止轮询并释放检查上下文。

watch(
  () => props.accountId,
  async (value) => {
    if (!value) {
      return;
    }
    overviewCache.clear();
    calendarCache.clear();
    overviewRangeType.value = 'month';
    overviewCustomDateRange.value = [];
    calendarType.value = 'month';
    activeOverviewContentTab.value = 'curve';
    dailyStocks.page = 1;
    dailyStocks.page_size = 50;
    dailyStocks.items = [];
    dailyStocks.total = 0;
    dailyStocksFilters.stock_name = '';
    dailyStocksFilters.stock_code = '';
    dailyStocksFilters.trade_date = '';
    dailyStocksFilters.holding_days = null;
    rankingFallbackItems.value = [];
    rankingFallbackLoading.value = false;
    dailyAccounts.page = 1;
    dailyAccounts.page_size = 50;
    dailyAccounts.items = [];
    dailyAccounts.total = 0;
    dailyStocksIncludeClosed.value = true; // 切换账号时恢复默认勾选，确保包含已清仓记录。
    resetRebuildTask();
    await Promise.all([loadOverview(), loadCalendar()]);
  },
  { immediate: true }
);

watch(
  () =>
    JSON.stringify({
      trades: (props.trades || []).map((item) => [
        item?.id,
        item?.traded_time,
        item?.fill_quantity,
        item?.net_amount,
      ]),
      cashFlows: (props.cashFlows || []).map((item) => [
        item?.id,
        item?.occurred_time,
        item?.amount,
        item?.flow_type,
      ]),
    }),
  async () => {
    if (!props.accountId) {
      return;
    }
    overviewCache.clear();
    calendarCache.clear();
    await Promise.all([
      loadOverview({ force: true }),
      loadCalendar({ force: true }),
    ]);
    if (activeOverviewContentTab.value === 'daily-stocks') {
      await loadDailyStocks({ force: true });
    } else if (activeOverviewContentTab.value === 'daily-accounts') {
      await loadDailyAccounts({ force: true });
    }
  }
);

watch(
  () => activeOverviewContentTab.value,
  async (value) => {
    if (value === 'ranking') {
      await ensureRankingFallback();
    } else if (value === 'daily-stocks') {
      await loadDailyStocks();
    } else if (value === 'daily-accounts') {
      await loadDailyAccounts();
    }
  }
);

function buildRankingFallbackFromDailyStocks(items = []) {
  const rankingMap = new Map();
  for (const row of items) {
    const stockCode = String(row?.stock_code || '').trim();
    const exchangeCode = String(row?.exchange_code || '').trim();
    if (!stockCode || !exchangeCode) {
      continue;
    }
    const key = `${stockCode}|${exchangeCode}`;
    const tradeDateText = String(row?.trade_date || '').trim();
    const rankingItem = rankingMap.get(key) || {
      stock_code: stockCode,
      stock_name: String(row?.stock_name || '').trim() || stockCode,
      exchange_code: exchangeCode,
      profit_amount: 0,
      profit_rate: 0,
      holding_days: 0,
      first_open_date: row?.first_open_date || null,
      close_date: row?.close_date || null,
      start_market_value: 0,
      end_market_value: 0,
      buy_amount: 0,
      sell_amount: 0,
      end_quantity: 0,
      _latest_trade_date: '',
    };

    rankingItem.profit_amount += Number(row?.day_profit_amount || 0);
    rankingItem.buy_amount += Number(row?.daily_buy_amount || 0);
    rankingItem.sell_amount += Number(row?.daily_sell_amount || 0);
    rankingItem.holding_days = Math.max(
      Number(rankingItem.holding_days || 0),
      Number(row?.holding_days || 0)
    );
    if (!rankingItem.first_open_date && row?.first_open_date) {
      rankingItem.first_open_date = row.first_open_date;
    }
    if (row?.close_date) {
      rankingItem.close_date = row.close_date;
    }
    if (tradeDateText >= String(rankingItem._latest_trade_date || '')) {
      rankingItem._latest_trade_date = tradeDateText;
      rankingItem.end_market_value = Number(row?.market_value || 0);
      rankingItem.end_quantity = Number(row?.hold_quantity || 0);
    }
    rankingMap.set(key, rankingItem);
  }

  return Array.from(rankingMap.values())
    .map((item) => {
      const denominator = Number(item.buy_amount || 0);
      return {
        ...item,
        profit_rate:
          denominator > 0 ? Number(item.profit_amount || 0) / denominator : 0,
      };
    })
    .sort(
      (a, b) =>
        Number(b?.profit_amount || 0) - Number(a?.profit_amount || 0) ||
        Number(b?.profit_rate || 0) - Number(a?.profit_rate || 0)
    )
    .map(({ _latest_trade_date, ...rest }) => rest);
}

async function ensureRankingFallback() {
  const overviewRankings = Array.isArray(overviewData.stock_rankings)
    ? overviewData.stock_rankings
    : [];
  if (overviewRankings.length || !props.accountId) {
    rankingFallbackItems.value = [];
    return;
  }
  rankingFallbackLoading.value = true;
  try {
    const pageSize = 500;
    const params = {
      range_type: overviewRangeType.value,
      include_closed: true,
      page: 1,
      page_size: pageSize,
      _ts: Date.now(),
    };
    if (
      overviewRangeType.value === 'custom' &&
      Array.isArray(overviewCustomDateRange.value) &&
      overviewCustomDateRange.value.length === 2
    ) {
      params.start_date = overviewCustomDateRange.value[0];
      params.end_date = overviewCustomDateRange.value[1];
    }

    const firstRes = await getSimTradingProfitAnalysisDailyStocks(
      Number(props.accountId),
      params
    );
    const firstPayload = firstRes?.payload || {};
    const allItems = Array.isArray(firstPayload.items)
      ? [...firstPayload.items]
      : [];
    const total = Number(firstPayload.total || 0);
    const totalPages = Math.min(Math.ceil(total / pageSize), 20);

    for (let pageIndex = 2; pageIndex <= totalPages; pageIndex += 1) {
      const pageRes = await getSimTradingProfitAnalysisDailyStocks(
        Number(props.accountId),
        {
          ...params,
          page: pageIndex,
        }
      );
      const pageItems = Array.isArray(pageRes?.payload?.items)
        ? pageRes.payload.items
        : [];
      allItems.push(...pageItems);
    }

    rankingFallbackItems.value = buildRankingFallbackFromDailyStocks(allItems);
  } catch (error) {
    console.error(error);
    rankingFallbackItems.value = [];
  } finally {
    rankingFallbackLoading.value = false;
  }
}

async function loadOverview(options = {}) {
  if (!props.accountId) {
    return;
  }
  const { force = false } = options;
  const params = { range_type: overviewRangeType.value };
  if (
    overviewRangeType.value === 'custom' &&
    Array.isArray(overviewCustomDateRange.value) &&
    overviewCustomDateRange.value.length === 2
  ) {
    params.start_date = overviewCustomDateRange.value[0];
    params.end_date = overviewCustomDateRange.value[1];
  }
  const cacheKey = JSON.stringify({
    accountId: Number(props.accountId),
    ...params,
  });
  if (!force && overviewCache.has(cacheKey)) {
    Object.assign(overviewData, clonePayload(overviewCache.get(cacheKey)));
    await ensureRankingFallback();
    return;
  }
  overviewLoading.value = true;
  try {
    const res = await getSimTradingProfitAnalysisOverview(
      Number(props.accountId),
      force ? { ...params, _ts: Date.now() } : params // 强制刷新绕过 API 层热缓存和旧在途查询。
    );
    const payload = res?.payload || {
      range: null,
      summary: {},
      asset_curve: [],
      stock_rankings: [],
    };
    overviewCache.set(cacheKey, clonePayload(payload));
    Object.assign(overviewData, payload);
    await ensureRankingFallback();
  } catch (error) {
    console.error(error);
    ElMessage.error(error?.message || '获取盈亏分析概览失败');
  } finally {
    overviewLoading.value = false;
  }
}

async function loadCalendar(options = {}) {
  if (!props.accountId) {
    return;
  }
  const { force = false } = options;
  calendarLoading.value = true;
  try {
    const anchorDate = calendarData.anchor_date || formatDateInput(new Date());
    const params = {
      calendar_type: calendarType.value,
      anchor_date: anchorDate,
    };
    const cacheKey = JSON.stringify({
      accountId: Number(props.accountId),
      ...params,
    });
    if (!force && calendarCache.has(cacheKey)) {
      Object.assign(calendarData, clonePayload(calendarCache.get(cacheKey)));
      return;
    }
    const res = await getSimTradingProfitAnalysisCalendar(
      Number(props.accountId),
      force ? { ...params, _ts: Date.now() } : params // 删除后日历必须读取最新快照，不能命中旧热缓存。
    );
    const payload = res?.payload || {
      title: '',
      anchor_date: '',
      prev_anchor_date: '',
      next_anchor_date: '',
      items: [],
    };
    calendarCache.set(cacheKey, clonePayload(payload));
    Object.assign(calendarData, payload);
  } catch (error) {
    console.error(error);
    ElMessage.error(error?.message || '获取盈亏分析日历失败');
  } finally {
    calendarLoading.value = false;
  }
}

function handleOverviewRangeChange(nextValue) {
  dailyStocks.page = 1; // 新时间范围从第一页查询，避免旧范围页码越界。
  dailyAccounts.page = 1; // 账号表与股票表同步重置查询页码。
  if (nextValue !== 'custom') {
    loadOverview();
    if (activeOverviewContentTab.value === 'daily-stocks') {
      loadDailyStocks({ force: true });
    } else if (activeOverviewContentTab.value === 'daily-accounts') { // 账号表也需要按新时间范围读取数据。
      loadDailyAccounts({ force: true }); // 不保留上一个范围的账号列表。
    }
  }
}

function handleCustomRangeChange() {
  if (
    overviewRangeType.value === 'custom' &&
    Array.isArray(overviewCustomDateRange.value) &&
    overviewCustomDateRange.value.length === 2
  ) {
    dailyStocks.page = 1; // 自定义范围改变时重置股票表页码。
    dailyAccounts.page = 1; // 自定义范围改变时重置账号表页码。
    loadOverview();
    if (activeOverviewContentTab.value === 'daily-stocks') {
      loadDailyStocks({ force: true });
    } else if (activeOverviewContentTab.value === 'daily-accounts') { // 账号表同步应用自定义日期范围。
      loadDailyAccounts({ force: true }); // 查询当前日期范围，避免旧数据被误选。
    }
  }
}

function handleCalendarTypeChange() {
  calendarData.anchor_date = formatDateInput(new Date());
  loadCalendar();
}

function navigateCalendar(direction) {
  calendarData.anchor_date =
    direction === 'prev'
      ? calendarData.prev_anchor_date
      : calendarData.next_anchor_date;
  loadCalendar();
}

function refreshOverview() {
  loadOverview({ force: true });
}

async function loadDailyStocks(options = {}) {
  clearDailySnapshotSelection('stocks'); // 每次查询或刷新都清除上一批列表的选择。
  if (!props.accountId) {
    return;
  }
  const requestVersion = ++dailyStocksRequestVersion; // 标记本次请求，只接受最新查询响应。
  const { force = false } = options;
  dailyStocksLoading.value = true;
  try {
    const params = {
      range_type: overviewRangeType.value,
      include_closed: dailyStocksIncludeClosed.value,
      page: Number(dailyStocks.page || 1),
      page_size: Number(dailyStocks.page_size || 50),
    };
    const normalizedStockName = String(
      dailyStocksFilters.stock_name || ''
    ).trim();
    if (normalizedStockName) {
      params.stock_name = normalizedStockName;
    }
    const normalizedStockCode = String(
      dailyStocksFilters.stock_code || ''
    ).trim();
    if (normalizedStockCode) {
      params.stock_code = normalizedStockCode;
    }
    if (dailyStocksFilters.trade_date) {
      params.trade_date = dailyStocksFilters.trade_date;
    }
    if (
      dailyStocksFilters.holding_days !== null &&
      dailyStocksFilters.holding_days !== undefined &&
      dailyStocksFilters.holding_days !== ''
    ) {
      params.holding_days = Number(dailyStocksFilters.holding_days);
    }
    if (
      overviewRangeType.value === 'custom' &&
      Array.isArray(overviewCustomDateRange.value) &&
      overviewCustomDateRange.value.length === 2
    ) {
      params.start_date = overviewCustomDateRange.value[0];
      params.end_date = overviewCustomDateRange.value[1];
    }
    if (force) {
      params._ts = Date.now();
    }
    const res = await getSimTradingProfitAnalysisDailyStocks(
      Number(props.accountId),
      params
    );
    if (requestVersion !== dailyStocksRequestVersion) return; // 丢弃账号、分页或筛选切换前的迟到响应。
    const payload = res?.payload || {
      total: 0,
      page: Number(params.page || 1),
      page_size: Number(params.page_size || 50),
      items: [],
    };
    dailyStocks.total = Number(payload.total || 0);
    const lastPage = Math.max(1, Math.ceil(dailyStocks.total / Number(params.page_size))); // 以服务端最新总数计算有效末页。
    if (options.correctPage && Number(payload.page || params.page) > lastPage) { // 删除末页记录后重新查询实际末页。
      dailyStocks.page = lastPage; // 保留仍有效的当前页，仅在越界时回退。
      await loadDailyStocks({ force: true, correctPage: true }); // 重新加载末页数据而非只修改分页控件。
      return; // 不应用旧越界页面的空数据。
    }
    dailyStocks.page = Number(payload.page || 1);
    dailyStocks.page_size = Number(payload.page_size || 50);
    dailyStocks.items = Array.isArray(payload.items) ? payload.items : [];
  } catch (error) {
    if (requestVersion !== dailyStocksRequestVersion) return; // 旧请求异常不干扰新列表。
    console.error(error);
    ElMessage.error(error?.message || '获取股票每日盈亏明细失败');
  } finally {
    if (requestVersion === dailyStocksRequestVersion) dailyStocksLoading.value = false; // 仅当前请求释放加载状态。
  }
}

async function loadDailyAccounts(options = {}) {
  clearDailySnapshotSelection('accounts'); // 每次查询或刷新都清除上一批列表的选择。
  if (!props.accountId) {
    return;
  }
  const requestVersion = ++dailyAccountsRequestVersion; // 标记本次请求，隔离迟到查询。
  const { force = false } = options;
  dailyAccountsLoading.value = true;
  try {
    const params = {
      range_type: overviewRangeType.value,
      page: Number(dailyAccounts.page || 1),
      page_size: Number(dailyAccounts.page_size || 50),
    };
    if (
      overviewRangeType.value === 'custom' &&
      Array.isArray(overviewCustomDateRange.value) &&
      overviewCustomDateRange.value.length === 2
    ) {
      params.start_date = overviewCustomDateRange.value[0];
      params.end_date = overviewCustomDateRange.value[1];
    }
    if (force) {
      params._ts = Date.now();
    }
    const res = await getSimTradingProfitAnalysisDailyAccounts(
      Number(props.accountId),
      params
    );
    if (requestVersion !== dailyAccountsRequestVersion) return; // 不接受旧账号或旧分页的响应。
    const payload = res?.payload || {
      total: 0,
      page: Number(params.page || 1),
      page_size: Number(params.page_size || 50),
      items: [],
    };
    dailyAccounts.total = Number(payload.total || 0);
    const lastPage = Math.max(1, Math.ceil(dailyAccounts.total / Number(params.page_size))); // 根据最新总数校正有效页码。
    if (options.correctPage && Number(payload.page || params.page) > lastPage) { // 删除导致当前页越界时读取末页。
      dailyAccounts.page = lastPage; // 只回退越界页，空列表仍保留第一页。
      await loadDailyAccounts({ force: true, correctPage: true }); // 重新查询校正后的页面内容。
      return; // 跳过越界响应的列表赋值。
    }
    dailyAccounts.page = Number(payload.page || 1);
    dailyAccounts.page_size = Number(payload.page_size || 50);
    dailyAccounts.items = Array.isArray(payload.items) ? payload.items : [];
  } catch (error) {
    if (requestVersion !== dailyAccountsRequestVersion) return; // 作废请求失败不影响当前账号。
    console.error(error);
    ElMessage.error(error?.message || '获取账号每日盈亏明细失败');
  } finally {
    if (requestVersion === dailyAccountsRequestVersion) dailyAccountsLoading.value = false; // 防止旧请求提前结束新请求的加载状态。
  }
}

// 只允许真实、正整数快照参与多选；删除期间不可改变选择。
function isDailySnapshotSelectable(row) {
  return !dailySnapshotDeleteBusy.value && Number.isSafeInteger(Number(row?.id)) && Number(row?.id) > 0; // 排除缺失、负数、小数和不安全 ID。
}

// 去重并限定为当前列表中存在的有效 ID，防止提交过期或非法选择。
function getDailySnapshotSelectionIds(rows, items) {
  const currentIds = new Set(items.map((row) => Number(row.id))); // 仅允许当前页面数据中的快照。
  return [...new Set(rows.map((row) => Number(row?.id)))].filter((id) => Number.isSafeInteger(id) && id > 0 && currentIds.has(id)); // 严格保留正整数且去重。
}

// 股票表多选事件仅记录具有删除权限且已加载的当前页记录。
function handleDailyStockSelectionChange(rows) {
  dailyStockSelectedIds.value = canBatchDeleteDailyStocks.value && !dailyStocksLoading.value ? getDailySnapshotSelectionIds(rows, dailyStocks.items) : []; // 无权限或加载中不保留选择。
}

// 账号表多选事件与股票表使用相同的 ID 校验规则。
function handleDailyAccountSelectionChange(rows) {
  dailyAccountSelectedIds.value = canBatchDeleteDailyAccounts.value && !dailyAccountsLoading.value ? getDailySnapshotSelectionIds(rows, dailyAccounts.items) : []; // 避免旧页面复选事件恢复选择。
}

// 清除指定列表的选择，同时清空 Element Plus 内部复选状态。
function clearDailySnapshotSelection(type) {
  const selectedIds = type === 'stocks' ? dailyStockSelectedIds : dailyAccountSelectedIds; // 按表格类型定位选中状态。
  const tableRef = type === 'stocks' ? dailyStocksTableRef : dailyAccountsTableRef; // 按表格类型定位实例。
  selectedIds.value = []; // 先清空业务 ID，避免确认弹窗使用旧数据。
  tableRef.value?.clearSelection(); // 同步取消表格复选框。
}

// 删除成功后刷新当前列表、排行榜、资产轨迹和日历，并按服务端总数纠正分页。
async function refreshAfterDailySnapshotDelete(type) {
  overviewCache.clear(); // 使所有概览范围的本地缓存失效。
  calendarCache.clear(); // 使所有日历范围的本地缓存失效。
  rankingFallbackItems.value = []; // 清除删除前的股票排行回退数据。
  await Promise.all([ // 并行刷新关联视图，不重置仍有效的页码。
    type === 'stocks' ? loadDailyStocks({ force: true, correctPage: true }) : loadDailyAccounts({ force: true, correctPage: true }), // 当前表读取最新页。
    loadOverview({ force: true }), // 概览内部会按需重建股票排行回退数据。
    loadCalendar({ force: true }), // 日历金额及股票明细同步刷新。
  ]);
}

// 两张每日快照表共用批量删除流程，确认阶段即加锁以防重复弹窗和提交。
async function batchDeleteDailySnapshots(type) {
  const isStock = type === 'stocks'; // 区分股票与账号快照接口。
  const permission = isStock ? canBatchDeleteDailyStocks : canBatchDeleteDailyAccounts; // 使用对应删除权限。
  const loading = isStock ? dailyStocksLoading : dailyAccountsLoading; // 加载期间不允许提交旧记录。
  const selectedIds = isStock ? dailyStockSelectedIds : dailyAccountSelectedIds; // 保存对应列表的多选状态。
  const accountId = Number(props.accountId); // 固定操作账号，禁止确认后切换到另一个账号。
  if (dailySnapshotDeleteBusy.value || loading.value || !permission.value || !Number.isSafeInteger(accountId) || accountId <= 0) return; // 校验权限、账号和操作锁。
  const snapshotIds = [...selectedIds.value]; // 固定确认时的 ID 集合，不跟随之后的列表变化。
  if (!snapshotIds.length) return; // 没有有效选择时不发起删除。
  const label = isStock ? '股票' : '账号'; // 用准确表名提示用户。
  dailySnapshotDeleteBusy.value = true; // 弹窗打开前加锁，阻止重复点击及单条删除。
  try {
    await ElMessageBox.confirm(`确认删除选中的 ${snapshotIds.length} 条${label}每日盈亏记录吗？删除后不可恢复。`, '批量删除确认', { type: 'warning', confirmButtonText: '确认删除', cancelButtonText: '取消' }); // 展示删除数量与不可恢复警告。
    if (accountId !== Number(props.accountId) || !permission.value || loading.value || snapshotIds.length !== selectedIds.value.length || !snapshotIds.every((id) => selectedIds.value.includes(id))) return; // 确认期间账号、权限或选择改变则取消提交。
    const deleteRequest = isStock ? batchDeleteSimTradingProfitDailyStockSnapshots : batchDeleteSimTradingProfitDailyAccountSnapshots; // 选择对应批量接口。
    const res = await deleteRequest(accountId, snapshotIds); // 请求体由 API 封装为 snapshot_ids。
    ElMessage.success(`已删除 ${Number(res?.payload?.deleted_count ?? res?.deleted_count ?? 0)} 条${label}每日盈亏记录`); // 按服务端实际删除数量提示，不假定全部删除。
    if (accountId !== Number(props.accountId)) return; // 切换账号后不刷新或修改新账号列表。
    clearDailySnapshotSelection(type); // 成功后立即清空旧选择。
    await refreshAfterDailySnapshotDelete(type); // 保持分页有效并更新关联数据。
  } catch (error) {
    if (error === 'cancel' || error === 'close') return; // 用户取消或关闭弹窗不视为错误。
    console.error(error); // 保留失败信息便于排查。
    ElMessage.error(error?.message || `批量删除${label}每日盈亏记录失败`); // 失败时保留仍有效的选择供重试。
  } finally {
    dailySnapshotDeleteBusy.value = false; // 所有退出路径均释放操作锁。
  }
}

function refreshDailyStocks() {
  dailyStocks.page = 1;
  loadDailyStocks({ force: true });
}

function applyDailyStocksFilters() {
  dailyStocks.page = 1;
  loadDailyStocks({ force: true });
}

function resetDailyStocksFilters() {
  dailyStocksFilters.stock_name = '';
  dailyStocksFilters.stock_code = '';
  dailyStocksFilters.trade_date = '';
  dailyStocksFilters.holding_days = null;
  dailyStocks.page = 1;
  loadDailyStocks({ force: true });
}

function filterDailyStockTradeDate(value, row) {
  return String(row?.trade_date || '') === String(value || '');
}

function filterDailyStockName(value, row) {
  return String(row?.stock_name || '').trim() === String(value || '').trim();
}

function refreshDailyAccounts() {
  dailyAccounts.page = 1;
  loadDailyAccounts({ force: true });
}

function openDailyStockEditDialog(row) {
  if (!(isSuperAdmin.value || props.canUpdateDailyStock)) {
    return;
  }
  dailyStockEditTargetId.value = Number(row?.id || 0);
  dailyStockEditForm.avg_cost_price = Number(row?.avg_cost_price || 0);
  dailyStockEditForm.close_price = Number(row?.close_price || 0);
  dailyStockEditForm.hold_quantity = Number(row?.hold_quantity || 0);
  dailyStockEditForm.daily_fee = Number(row?.daily_fee || 0);
  dailyStockEditForm.day_profit_amount = Number(row?.day_profit_amount || 0);
  dailyStockEditForm.day_profit_rate = Number(row?.day_profit_rate || 0);
  dailyStockEditForm.is_closed = Boolean(row?.is_closed);
  dailyStockEditDialogVisible.value = true;
}

async function submitDailyStockEdit() {
  if (!props.accountId || !dailyStockEditTargetId.value) {
    return;
  }
  dailyStockEditSubmitting.value = true;
  try {
    await updateSimTradingProfitDailyStockSnapshot(
      Number(props.accountId),
      Number(dailyStockEditTargetId.value),
      {
        avg_cost_price: Number(dailyStockEditForm.avg_cost_price || 0),
        close_price: Number(dailyStockEditForm.close_price || 0),
        hold_quantity: Number(dailyStockEditForm.hold_quantity || 0),
        daily_fee: Number(dailyStockEditForm.daily_fee || 0),
        day_profit_amount: Number(dailyStockEditForm.day_profit_amount || 0),
        day_profit_rate: Number(dailyStockEditForm.day_profit_rate || 0),
        is_closed: Boolean(dailyStockEditForm.is_closed),
      }
    );
    dailyStockEditDialogVisible.value = false;
    ElMessage.success('股票每日盈亏记录已更新');
    await loadDailyStocks({ force: true });
  } catch (error) {
    console.error(error);
    ElMessage.error(error?.message || '更新股票每日盈亏记录失败');
  } finally {
    dailyStockEditSubmitting.value = false;
  }
}

async function deleteDailyStockSnapshot(row) {
  if (dailySnapshotDeleteBusy.value || dailyStocksLoading.value) return; // 单条删除与批量删除共享锁，避免交叉提交。
  if (!(isSuperAdmin.value || props.canDeleteDailyStock)) {
    return;
  }
  const snapshotId = Number(row?.id || 0);
  if (!props.accountId || !snapshotId) {
    ElMessage.warning('记录ID无效，无法删除');
    return;
  }
  const accountId = Number(props.accountId); // 固定确认前的账号，避免跨账号删除。
  dailySnapshotDeleteBusy.value = true; // 确认弹窗出现前阻止重复删除。
  try {
    await ElMessageBox.confirm(
      '确认删除该股票每日盈亏记录吗？删除后不可恢复。',
      '删除确认',
      {
        type: 'warning',
        confirmButtonText: '确认删除',
        cancelButtonText: '取消',
      }
    );
    if (accountId !== Number(props.accountId) || !canBatchDeleteDailyStocks.value) return; // 确认期间切换账号或失去权限则终止。
    await deleteSimTradingProfitDailyStockSnapshot(
      accountId, // 始终提交确认时的账号 ID。
      snapshotId
    );
    ElMessage.success('股票每日盈亏记录已删除');
    if (accountId === Number(props.accountId)) await refreshAfterDailySnapshotDelete('stocks'); // 同账号才刷新并纠正分页。
  } catch (error) {
    if (String(error || '').includes('cancel')) {
      return;
    }
    console.error(error);
    ElMessage.error(error?.message || '删除股票每日盈亏记录失败');
  } finally {
    dailySnapshotDeleteBusy.value = false; // 取消、失败、成功均释放删除锁。
  }
}

function openDailyAccountEditDialog(row) {
  if (!(isSuperAdmin.value || props.canUpdateDailyAccount)) {
    return;
  }
  dailyAccountEditTargetId.value = Number(row?.id || 0);
  dailyAccountEditForm.cash_balance = Number(row?.cash_balance || 0);
  dailyAccountEditForm.market_value_total = Number(
    row?.market_value_total || 0
  );
  dailyAccountEditForm.total_asset = Number(row?.total_asset || 0);
  dailyAccountEditForm.daily_net_capital_in = Number(
    row?.daily_net_capital_in || 0
  );
  dailyAccountEditForm.cum_net_capital = Number(row?.cum_net_capital || 0);
  dailyAccountEditForm.daily_realized_profit = Number(
    row?.daily_realized_profit || 0
  );
  dailyAccountEditForm.daily_unrealized_change = Number(
    row?.daily_unrealized_change || 0
  );
  dailyAccountEditForm.daily_total_profit = Number(
    row?.daily_total_profit || 0
  );
  dailyAccountEditDialogVisible.value = true;
}

async function submitDailyAccountEdit() {
  if (!props.accountId || !dailyAccountEditTargetId.value) {
    return;
  }
  dailyAccountEditSubmitting.value = true;
  try {
    await updateSimTradingProfitDailyAccountSnapshot(
      Number(props.accountId),
      Number(dailyAccountEditTargetId.value),
      {
        cash_balance: Number(dailyAccountEditForm.cash_balance || 0),
        market_value_total: Number(
          dailyAccountEditForm.market_value_total || 0
        ),
        total_asset: Number(dailyAccountEditForm.total_asset || 0),
        daily_net_capital_in: Number(
          dailyAccountEditForm.daily_net_capital_in || 0
        ),
        cum_net_capital: Number(dailyAccountEditForm.cum_net_capital || 0),
        daily_realized_profit: Number(
          dailyAccountEditForm.daily_realized_profit || 0
        ),
        daily_unrealized_change: Number(
          dailyAccountEditForm.daily_unrealized_change || 0
        ),
        daily_total_profit: Number(
          dailyAccountEditForm.daily_total_profit || 0
        ),
      }
    );
    dailyAccountEditDialogVisible.value = false;
    ElMessage.success('账号每日盈亏记录已更新');
    await loadDailyAccounts({ force: true });
  } catch (error) {
    console.error(error);
    ElMessage.error(error?.message || '更新账号每日盈亏记录失败');
  } finally {
    dailyAccountEditSubmitting.value = false;
  }
}

async function deleteDailyAccountSnapshot(row) {
  if (dailySnapshotDeleteBusy.value || dailyAccountsLoading.value) return; // 账号单条删除同样禁止与批量操作并行。
  if (!(isSuperAdmin.value || props.canDeleteDailyAccount)) {
    return;
  }
  const snapshotId = Number(row?.id || 0);
  if (!props.accountId || !snapshotId) {
    ElMessage.warning('记录ID无效，无法删除');
    return;
  }
  const accountId = Number(props.accountId); // 固定弹窗确认前的账号。
  dailySnapshotDeleteBusy.value = true; // 弹窗阶段就启用共享删除锁。
  try {
    await ElMessageBox.confirm(
      '确认删除该账号每日盈亏记录吗？删除后不可恢复。',
      '删除确认',
      {
        type: 'warning',
        confirmButtonText: '确认删除',
        cancelButtonText: '取消',
      }
    );
    if (accountId !== Number(props.accountId) || !canBatchDeleteDailyAccounts.value) return; // 切换账号或撤销权限时取消操作。
    await deleteSimTradingProfitDailyAccountSnapshot(
      accountId, // 使用确认时固定的账号 ID。
      snapshotId
    );
    ElMessage.success('账号每日盈亏记录已删除');
    if (accountId === Number(props.accountId)) await refreshAfterDailySnapshotDelete('accounts'); // 刷新关联数据并校正删除后的分页。
  } catch (error) {
    if (String(error || '').includes('cancel')) {
      return;
    }
    console.error(error);
    ElMessage.error(error?.message || '删除账号每日盈亏记录失败');
  } finally {
    dailySnapshotDeleteBusy.value = false; // 确保每条退出路径都解锁。
  }
}

function handleDailyStocksPageChange(page) {
  dailyStocks.page = Number(page || 1);
  loadDailyStocks();
}

function handleDailyStocksPageSizeChange(pageSize) {
  dailyStocks.page_size = Number(pageSize || 50);
  dailyStocks.page = 1;
  loadDailyStocks();
}

function handleDailyAccountsPageChange(page) {
  dailyAccounts.page = Number(page || 1);
  loadDailyAccounts();
}

function handleDailyAccountsPageSizeChange(pageSize) {
  dailyAccounts.page_size = Number(pageSize || 50);
  dailyAccounts.page = 1;
  loadDailyAccounts();
}

function buildRebuildPayload(mode, dates = {}) {
  if (mode === 'all') {
    return { rebuild_mode: 'all' };
  }
  if (mode === 'range') {
    return {
      rebuild_mode: 'range',
      start_date: dates.start_date,
      end_date: dates.end_date,
    };
  }
  if (mode === 'multiple') {
    return {
      rebuild_mode: 'multiple',
      trade_dates: dates.trade_dates || [],
    };
  }
  return {
    rebuild_mode: 'single',
    trade_date: dates.trade_date,
  };
}

function resetRebuildTask() {
  rebuildTask.task_id = '';
  rebuildTask.account_id = 0;
  rebuildTask.status = '';
  rebuildTask.rebuild_mode = '';
  rebuildTask.total_dates = 0;
  rebuildTask.processed_dates = 0;
  rebuildTask.success_dates = 0;
  rebuildTask.failed_dates = 0;
  rebuildTask.message = '';
  rebuildTask.created_time = null;
  rebuildTask.items = [];
  rebuildTask.stock_items = [];
  rebuildTask.account_items = [];
  rebuildTask.replay_corrections = []; // 重置任务时不残留上一个任务的批准记录。
  rebuildTask.replay_correction_notice = ''; // 新任务提示必须重新从服务端获取。
  rebuildTaskFailureNoticeKey.value = '';
  if (rebuildTaskTimer) {
    clearTimeout(rebuildTaskTimer);
    rebuildTaskTimer = null;
  }
}

function invalidateTradeCheck() { // 所有失效路径同时清空报告与每组草稿。
  tradeCheckVersion += 1; // 旧扫描、旧审批响应及旧弹窗不得恢复状态。
  tradeCheckReport.value = null; // 用户必须主动重新检查，不能用旧许可重建。
  openPositionGuideId.value = '';
  positionReplayGroupId.value = '';
  positionRepairResult.value = null;
  for (const key of Object.keys(tradeCheckDrafts)) delete tradeCheckDrafts[key]; // 不沿用旧组选择或原因。
  for (const key of Object.keys(pendingWithdrawReasons)) delete pendingWithdrawReasons[key]; // 撤回索引和原因必须绑定新的完整报告。
  for (const key of Object.keys(approvalRepairReasons)) delete approvalRepairReasons[key]; // 新来源不能沿用旧撤回或转正式依据。
  tradeCheckLoading.value = false; // 作废请求不占用当前上下文。
  tradeCheckConfirming.value = ''; // 旧请求最后阶段由版本保护。
} // 不触发任何自动核查请求。

function disposeRebuildContext() { // 离开缓存页或卸载时阻止异步回显。
  rebuildAccountVersion += 1; // 失效旧账号任务回调及确认弹窗。
  invalidateTradeCheck(); // 清空核查许可和草稿。
  stopRebuildTaskPolling(); // 不保留后台前端轮询。
  resetLatestFullRebuild();
  rebuildLoading.value = false; // 释放界面加载状态。
  rebuildAllConfirming.value = false; // 旧确认不再提交。
} // 后端已创建任务不被取消。

function isCompleteTradeCheckReport(payload) { // 手动核查与重建阻断报告使用同一响应契约。
  return !!payload?.scan_token && Array.isArray(payload.groups) && Array.isArray(payload.applied_corrections) && typeof payload.can_rebuild === 'boolean' && Number.isInteger(payload.blocking_count);
}

function acceptTradeCheckReport(payload) { // 扫描和确认共同验证完整响应契约。
  if (!isCompleteTradeCheckReport(payload)) throw new Error('核查报告不完整，请重新检查'); // 缺字段不默认为通过。
  invalidateTradeCheck(); // 每次新报告都清除全部旧组草稿和旧版本。
  tradeCheckReport.value = payload; // 保存服务端返回的最新组、审批与通知。
  for (const group of payload.groups) tradeCheckGroupVersions.set(group, tradeCheckVersion); // 绑定HTTP原始对象所属版本。
  for (const group of tradeCheckReport.value.groups) tradeCheckGroupVersions.set(group, tradeCheckVersion); // 同时绑定Vue代理，身份检查不依赖严格引用相等。
} // 确认后即使仍有阻断也展示报告而不提示全量成功。

async function checkTradeData() { // 只能手动触发模拟盘检查。
  if (!isSimulatedAccount.value || !props.accountId || tradeCheckBusy.value) return; // 真实盘、空账号及忙态禁止请求。
  invalidateTradeCheck(); // 扫描期间旧许可不能使用。
  const version = tradeCheckVersion; // 固定标签与来源版本。
  const accountId = Number(props.accountId); // 固定请求账号。
  tradeCheckLoading.value = true; // 阻止重复扫描及确认。
  try { // 报告只接收当前上下文结果。
    const res = await getSimTradingTradeDataCheck(accountId); // 获取完整只读报告。
    if (version !== tradeCheckVersion || !isSimulatedAccount.value) return; // 切换账号、类型、来源或标签时丢弃。
    acceptTradeCheckReport(res?.payload); // 不把空数组误认为重建已成功。
  } catch (error) { // 失败或409都移除许可，用户重新手动检查。
    if (version !== tradeCheckVersion) return; // 旧错误不污染新账号。
    invalidateTradeCheck(); // 不留部分报告和草稿。
    ElMessage.error(error?.message || '交易数据检查失败，请重新检查'); // 明确需要用户操作。
  } finally { // 只释放当前请求所属忙态。
    if (version === tradeCheckVersion) tradeCheckLoading.value = false; // 新响应接收时已同步释放旧加载。
  } // 不自动重试或确认任何组。
} // 核查不是重建任务。

async function runPositionTradeAction(action, group, row) {
  if (!currentTradeCheckGroup(group)) return;
  return runTradeCheckRowAction(action, tradeCheckReport.value, row, group.group_id, group);
}

async function runTradeCheckRowAction(action, report, row, viewerKey, group) {
  if (!action || !report || report !== tradeCheckReport.value || !isSuperAdmin.value
      || !isSimulatedAccount.value || tradeCheckBusy.value || !Number.isSafeInteger(row.id) || row.id <= 0) return;
  const accountId = Number(props.accountId);
  const wasExpanded = positionReplayGroupId.value === viewerKey;
  let saved;
  positionTradeActionBusy.value = true;
  try {
    saved = await action({ ...row, account_id: accountId });
    // 等父组件同步成交状态、作废旧报告后再读取新报告。
    await nextTick();
  } finally {
    positionTradeActionBusy.value = false;
  }
  if (!saved || Number(props.accountId) !== accountId || !props.tradeCheckVisible
      || activePanelTab.value !== 'rebuild' || activeRebuildTab.value !== 'all') return;
  await checkTradeData();
  if (!wasExpanded || !tradeCheckReport.value || Number(props.accountId) !== accountId) return;
  if (!group) {
    positionReplayGroupId.value = viewerKey;
    return;
  }
  const groups = tradeCheckReport.value.groups;
  const exact = groups.find((item) => item.group_id === group.group_id);
  // 更正计入后检查组 ID 可能变化，只在能唯一定位原组时重新展开。
  const matches = exact ? [exact] : groups.filter((item) => item.reason_code === group.reason_code
    && (isTradeApprovalStatus(group) ? item.evidence?.config_key === group.evidence?.config_key
      : group.candidates[0]?.id != null && item.candidates.some((candidate) => candidate.id === group.candidates[0].id)));
  if (matches.length === 1) positionReplayGroupId.value = matches[0].group_id + viewerKey.slice(group.group_id.length);
}

function isAllowedKeep(group, tradeId) { // 仅接受服务端明确允许的保留项。
  return !isTradeGroupConfirmed(group) && Number.isSafeInteger(tradeId) && tradeId > 0 && group.resolvable === true && Array.isArray(group.allowed_keep_trade_ids) && group.allowed_keep_trade_ids.includes(tradeId) && group.candidates?.some((row) => row.id === tradeId); // 白名单还必须属于本组真实候选，已确认状态不能重复提交。
} // 同单及跨委托人工疑似重复组均可任选白名单成员，历史无成员计划的旧报告仍遵循原白名单。

function isTradeApprovalStatus(group) { // 账号级审批状态没有可核对的成交候选。
  return group.reason_code === 'APPROVAL_INVALID' || group.reason_code === 'APPROVAL_PENDING';
}

function isTradeGroupConfirmed(group) { // 三种服务端当前组标记均关闭重复操作，不按成交ID继承旧来源状态。
  return group?.confirmed === true || group?.confirmation_status === 'PENDING' || (Array.isArray(tradeCheckReport.value?.confirmed_group_ids) && tradeCheckReport.value.confirmed_group_ids.includes(group?.group_id)); // 仅最新报告列表作为辅助确认标记。
} // 保留候选与证据供审计，但不是已应用回放。

function approvalDiagnostic(group) { // 独立展示映射不参与组身份或审批白名单。
  const detail = tradeCheckReport.value?.approval_diagnostics?.[group.group_id]; // 仅当前报告提供的关联证据。
  return detail && Array.isArray(detail.records) && Array.isArray(detail.current_trades) ? detail : null; // 缺失诊断不伪装成空有效记录。
} // 不查询实时来源或改写历史审批。

function approvalProblemSummary(group) { // 两类审批分别解释本身错误，不能用全局待处理提示覆盖正式错误。
  if (group.evidence?.config_key === 'profit_replay_pending_corrections') { // 明确指出失效的是哪一批，而非只展示哈希。
    const errors = pendingTradeCheckAudit.value.filter((audit) => audit.status === 'INVALID').map((audit) => `批次 ${Number.isSafeInteger(audit.batch_index) ? audit.batch_index + 1 : '格式异常'}：${audit.error || '核验失败'}`); // 完整逐批失败原因。
    return `${errors.join('；') || group.reason}。请在下方本卡片表单核对并撤回失效批次；有效批次保留，不删除原始交易。`; // 操作就在卡片内，不再要求用户盲找页面底部。
  } // 正式审批失败和待处理失败是不同修复路径。
  if (group.evidence?.config_key !== 'profit_replay_corrections') return `审批类型信息缺失：${group.reason}。请重新检查，当前报告不能推测安全修复入口。`; // 旧报告缺失配置键时不猜测撤回对象。
  return `正式回放审批已整份停止生效：${group.evidence?.error || group.reason}。请核对原审批范围及关联来源，再人工归档撤回失效正式审批，依据最新异常重新确认；不要直接修改旧指纹。`; // 精确解释撤回对象与后续流程。
} // 不承诺撤回后即可重建。

function isCurrentPendingAudit(audit) { // 当前列表索引与完整审计身份统一保护撤回和转正式。
  if (!audit || typeof audit !== 'object') return false; // 无审计不能创建操作许可。
  const knownVersion = tradeCheckGroupVersions.get(audit); // 复用报告对象版本保护，旧批次不能在重扫后复活。
  if (knownVersion !== undefined && knownVersion !== tradeCheckVersion) return false; // 内容相同也不沿用旧回调。
  const allowed = isSimulatedAccount.value && Number.isSafeInteger(audit.batch_index) && audit.batch_index >= 0 && Array.isArray(tradeCheckReport.value?.pending_corrections) && audit.batch_index < tradeCheckReport.value.pending_corrections.length && pendingTradeCheckAudit.value.some((item) => JSON.stringify(item) === JSON.stringify(audit)); // 完整当前展示审计身份必须一致，坏记录展示为空列表也不影响按原始批次归档。
  if (allowed) tradeCheckGroupVersions.set(audit, tradeCheckVersion); // 当前模板对象首次验证后绑定本次报告版本。
  return allowed; // 仅匹配当前索引及版本，不自行生成操作授权。
} // 服务端仍锁后重核，不信任前端状态。

function canWithdrawPendingBatch(audit) { // 失效批次才允许现有撤回入口。
  return isCurrentPendingAudit(audit) && audit.status === 'INVALID' && audit.can_withdraw === true; // 当前有效批次不能误撤回。
}

function canPromotePendingBatch(audit) { // 只能显式转正式服务端核验有效且允许的当前批次。
  return isCurrentPendingAudit(audit) && audit.status === 'VALID' && audit.can_promote === true && !tradeCheckReport.value.groups.some((group) => group.reason_code === 'APPROVAL_INVALID'); // 旧正式或待处理失效时先修复，不能跳过保护。
}

function canRepairFormalApproval(group) { // 整份失效正式审批的归档撤回能力由当前服务端报告决定。
  const current = currentTradeCheckGroup(group); // 旧组对象不能复用新的修复许可。
  return isSimulatedAccount.value && current?.reason_code === 'APPROVAL_INVALID' && current.evidence?.config_key === 'profit_replay_corrections' && tradeCheckReport.value.can_withdraw_formal === true; // 有效正式审批不显示撤回表单。
}

async function repairApproval(operation, target) { // 显式逐次撤回正式审批或转正式，不自动执行整个修复链。
  const formal = operation === 'WITHDRAW_INVALID_FORMAL'; // 未知操作不按撤回回退。
  if (!isSuperAdmin.value || tradeCheckBusy.value || (formal ? !canRepairFormalApproval(target) : operation !== 'PROMOTE_VALID_PENDING' || !canPromotePendingBatch(target))) return; // 权限、版本、任务和精确操作能力统一门禁。
  const key = formal ? 'formal' : `promote:${target.batch_index}`; // 每类操作的人工依据独立保存。
  const reason = approvalRepairReasons[key]?.trim(); // 不自动沿用旧审批理由。
  if (!reason) { ElMessage.warning('请填写本次审批处理原因'); return; } // 缺输入明确提示。
  const version = tradeCheckVersion; // 固定当前来源、账号和标签。
  const accountId = Number(props.accountId); // 账号来自当前页面，不从审批记录推断。
  const data = { scan_token: tradeCheckReport.value.scan_token, operation, batch_index: formal ? null : target.batch_index, reason }; // 严格四字段修复请求，不发送用户拼造审批。
  const original = formal ? approvalDiagnostic(target)?.raw_config : tradeCheckReport.value.pending_corrections[target.batch_index]; // 弹窗展示完整原对象和将影响的范围。
  tradeCheckConfirming.value = `repair:${key}`; // 与检查、确认、撤回和重建共用互斥锁。
  try { // 用户二次确认后才提交。
    await ElMessageBox.confirm(`账号：${accountId}\n操作：${formal ? '归档撤回整份失效正式审批' : `重新核验待处理批次 ${target.batch_index + 1} 并转正式`}\n原审批完整范围：${JSON.stringify(original, null, 2)}\n本次处理原因：${reason}\n\n${formal ? '当前正式审批已整份核验失败，未应用回放；将完整归档旧值并撤回，不按记录猜测有效子集，不重写旧指纹。待处理批次原样保留，随后须依据当前来源重新确认或显式核验转正式。' : '将重新核验完整来源和全部组合政策；仅把本批原来人工批准的完整范围转为正式回放授权，原批准人、理由、时间和指纹不重写，本次转正式理由另存审计。其他待处理批次不自动生效。'}\n原始成交、委托、资金流水、真实现金与持仓不修改。剩余资金、库存或审批问题仍阻断重建，本操作不自动启动重建。`, formal ? '人工归档撤回失效正式审批' : '人工重新核验待处理转正式', { type: 'warning', confirmButtonText: formal ? '已核对，归档撤回失效正式审批' : '已核对，仅重新核验本批转正式', cancelButtonText: '取消', closeOnClickModal: false }); // 文本展示，不执行HTML。
    if (version !== tradeCheckVersion || approvalRepairReasons[key]?.trim() !== reason || rebuildTaskRunning.value || (formal ? !canRepairFormalApproval(target) : !canPromotePendingBatch(target))) return; // 弹窗期间来源、索引或输入变化就取消旧请求。
    const res = await repairSimTradingTradeApproval(accountId, data); // 服务端锁后复核并原子保存归档。
    if (version !== tradeCheckVersion || !isSimulatedAccount.value) return; // 迟到响应不污染新账号。
    acceptTradeCheckReport(res?.payload); // 新令牌、剩余阻断与完整审计全部来自服务器。
    ElMessage.success(formal ? '失效正式审批已归档撤回，请按当前来源处理剩余组' : '本批已重新核验并转正式，请核对剩余阻断项'); // 不假称已修复资金或重建。
  } catch (error) { // 取消不提交，失败或409要求主动重新检查。
    if (version !== tradeCheckVersion || error === 'cancel' || error === 'close') return; // 不处理旧回调。
    invalidateTradeCheck(); // 写请求可能已提交，不能直接重复修复旧索引。
    ElMessage.error(error?.message || '审批处理失败或来源已变化，请重新检查'); // 保留明确错误。
  } finally { // 只释放本次报告版本的操作锁。
    if (version === tradeCheckVersion) tradeCheckConfirming.value = ''; // 新报告已自行清空旧忙态。
  } // 不自动执行下一批或重建。
}

async function withdrawPendingBatch(audit) { // 必须逐批输入原因并二次确认，不能自动清空或重生成审批。
  if (!isSuperAdmin.value || tradeCheckBusy.value || !canWithdrawPendingBatch(audit)) return; // 保留权限、任务互斥与当前报告保护。
  const reason = pendingWithdrawReasons[audit.batch_index]?.trim(); // 必填独立撤回原因。
  if (!reason) { ElMessage.warning('请填写人工撤回原因'); return; } // 不生成默认审批依据。
  const version = tradeCheckVersion; // 弹窗及请求覆盖账号、来源、标签和离页失效。
  const accountId = Number(props.accountId); // 固定当前账号与扫描。
  const data = { scan_token: tradeCheckReport.value.scan_token, batch_index: audit.batch_index, reason }; // 严格三字段请求，索引绑定完整扫描令牌。
  const batch = tradeCheckReport.value.pending_corrections[audit.batch_index]; // 弹窗展示所选原始完整批次，不假装已应用。
  tradeCheckConfirming.value = `withdraw:${audit.batch_index}`; // 与逐组确认和重建共用互斥锁。
  try { // 只在用户明确批准后提交一次撤回。
    await ElMessageBox.confirm(`账号：${accountId}\n待处理批次：${audit.batch_index + 1}\n原检查组：${audit.group_id || '格式无效'}\n核验失败：${audit.error}\n原批次：${JSON.stringify(batch, null, 2)}\n撤回原因：${reason}\n\n仅移出本批失效待处理审批并完整保留撤回审计；不会删除成交、委托或资金流水，不修复、清空、合并正式审批，不应用任何回放计划。其余有效待处理批次仍保留，剩余资金、持仓及审批冲突继续阻断重建。`, '人工撤回失效待处理审批', { type: 'warning', confirmButtonText: '已核对，撤回本批并归档', cancelButtonText: '取消', closeOnClickModal: false }); // 文本展示完整范围，不允许HTML插值。
    if (version !== tradeCheckVersion || !canWithdrawPendingBatch(audit) || pendingWithdrawReasons[audit.batch_index]?.trim() !== reason || rebuildTaskRunning.value) return; // 来源或输入改变时不提交旧索引。
    const res = await withdrawSimTradingTradeDataCheckPending(accountId, data); // 后端再次锁后核验并原子归档。
    if (version !== tradeCheckVersion || !isSimulatedAccount.value) return; // 迟到响应不得污染新账号。
    acceptTradeCheckReport(res?.payload); // 接收新令牌和所有剩余阻断，清空旧索引及草稿。
    ElMessage.success('本批失效待处理审批已撤回并归档，请核对剩余组状态；原始交易未删除'); // 不声称已经解除重建门禁。
  } catch (error) { // 取消不写入，其他错误可能已提交，必须重新检查。
    if (version !== tradeCheckVersion || error === 'cancel' || error === 'close') return; // 旧回调不影响新上下文。
    invalidateTradeCheck(); // 失败和409禁止沿用旧索引直接重试。
    ElMessage.error(error?.message || '撤回失败或检查过期，请重新检查交易数据'); // 明确提示错误。
  } finally { // 只释放本次报告版本的互斥锁。
    if (version === tradeCheckVersion) tradeCheckConfirming.value = ''; // 新报告或失效入口已清理旧忙态。
  } // 不自动撤回下一批或确认其他组。
} // 撤回与原始交易删除是不同操作。

function currentTradeCheckGroup(group) { // 根据当前报告组编号与完整内容查找canonical组，兼容模板代理及原始对象。
  if (!group || !tradeCheckReport.value?.scan_token) return null; // 没有当前扫描就没有可确认身份。
  const knownVersion = tradeCheckGroupVersions.get(group); // 已见旧对象不能通过相同编号或内容复用新许可。
  if (knownVersion !== undefined && knownVersion !== tradeCheckVersion) return null; // 保留跨来源及重新扫描的版本安全。
  const current = tradeCheckReport.value.groups.find((item) => item.group_id === group.group_id); // 只使用当前源中的组。
  if (!current || JSON.stringify(current) !== JSON.stringify(group)) return null; // 候选、白名单、计划、原因等完整身份必须一致，不只比较编号。
  tradeCheckGroupVersions.set(group, tradeCheckVersion); // 记录等价模板对象首次使用的版本，后续报告失效时同样拒绝。
  return current; // 所有事件与审批都改用当前canonical组。
} // 不使用groups.includes的严格对象引用门禁。

function validateTradeGroupPlan(group, keepId) { // 统一验证人工、新同单及旧SELL计划，返回可读的失败原因。
  const evidence = group.evidence || {}; // 不改写公共证据或猜测资金。
  const modern = evidence.manual_not_proven === true || evidence.correction_type === 'MANUAL_DUPLICATE_TRADE' || group.reason_code === 'DUPLICATE_ORDER_TRADE' || Object.prototype.hasOwnProperty.call(evidence, 'keep_plans'); // 人工及新版组必须提供按成员计划，不能伪装旧SELL。
  const plans = evidence.keep_plans; // 字段存在但非法时不能当作旧报告回退。
  const plan = modern ? plans && typeof plans === 'object' && !Array.isArray(plans) && Object.prototype.hasOwnProperty.call(plans, String(keepId)) ? plans[String(keepId)] : null : group.reason_code === 'CONCURRENT_DUPLICATE_SELL' ? evidence : null; // 仅真正旧并发SELL允许缺映射的历史证据。
  const validIds = (ids) => Array.isArray(ids) && ids.every((id) => Number.isSafeInteger(id) && id > 0) && new Set(ids).size === ids.length; // 空资金列表有效，但非法或重复编号无效。
  if (!isAllowedKeep(group, keepId)) return { message: '请选择本组白名单中的有效保留成交。' }; // 非法成员不能检查或显示其他计划。
  if (!plan || typeof plan !== 'object' || Array.isArray(plan)) return { message: '所选保留成交缺少有效处置计划，请重新检查；不可确认。' }; // 绝不借用默认最早计划。
  if (!validIds(plan.excluded_trade_ids) || !plan.excluded_trade_ids.length || plan.excluded_trade_ids.includes(keepId) || !plan.excluded_trade_ids.every((id) => group.candidates.some((row) => row.id === id)) || group.candidates.some((row) => row.id !== keepId && !plan.excluded_trade_ids.includes(row.id))) return { message: '所选保留成交缺少有效处置计划：排除成交范围必须完整覆盖本组其他成员，且不得包含保留者或组外编号。' }; // 排除范围与完整组严格一致。
  if (modern && !validIds(plan.excluded_settlement_flow_ids)) return { message: '所选保留成交缺少有效处置计划：结算流水列表缺失或非法；不能从候选关联猜测资金。' }; // 空列表有效，缺字段不猜测。
  if (modern && !validIds(plan.excluded_fee_flow_ids)) return { message: '所选保留成交缺少有效处置计划：费用流水列表缺失或非法；不能从候选关联猜测资金。' }; // 两类资金各自验证。
  if (modern && (typeof plan.cash_plan_notice !== 'string' || !plan.cash_plan_notice.trim())) return { message: '所选保留成交缺少有效处置计划：资金回放处置说明缺失，请重新检查。' }; // 必须显示后端明确风险通知。
  return { evidence: modern ? { ...evidence, excluded_trade_ids: plan.excluded_trade_ids, excluded_settlement_flow_ids: plan.excluded_settlement_flow_ids, excluded_fee_flow_ids: plan.excluded_fee_flow_ids, cash_plan_notice: plan.cash_plan_notice } : evidence, message: '' }; // 只覆盖明确计划字段，不让计划意外改写人工标记或公共证据。
} // 与是否存在无关CASH/POSITION阻断无关。

function selectedGroupEvidence(group) { // 展示与审批统一读取当前保留成交对应的后端计划。
  const current = currentTradeCheckGroup(group); // 使用当前完整身份，不使用旧组证据。
  if (!current) return null; // 陈旧证据不能显示为可批准范围。
  const keepId = tradeCheckDrafts[current.group_id]?.keep_trade_id; // 不创建草稿或自动选择最早成交。
  return keepId == null ? current.evidence || {} : validateTradeGroupPlan(current, keepId).evidence || null; // 未选择仅展示默认证据，选择后必须验证完整计划。
} // 用户切换保留项时证据与弹窗自动同步。

function checkDraft(group) { // 草稿按当前组隔离，不写入报告。
  if (!tradeCheckDrafts[group.group_id]) tradeCheckDrafts[group.group_id] = { keep_trade_id: null, reason: '' }; // 只创建空草稿，绝不预选服务端建议值。
  return tradeCheckDrafts[group.group_id]; // 赋值后重新读取Vue代理，首次编辑也必须触发依赖，不能返回原始赋值右值。
} // 用户主动选择才形成保留计划。

function selectKeepTrade(group, tradeId) { // 单选输入仅使用候选行身份。
  const current = currentTradeCheckGroup(group); // 查找当前完整组身份，避免模板代理与报告引用不同导致误拒绝。
  if (!tradeCheckBusy.value && current && isAllowedKeep(current, tradeId)) checkDraft(current).keep_trade_id = tradeId; // 禁止非法编号、旧组或忙态改选。
} // 同组改选保留原有人工原因，不跨组复制。

function setCheckReason(group, value) { // 每组独立填写核实依据。
  const current = currentTradeCheckGroup(group); // 原因输入也必须来自当前报告，陈旧表单不能创建草稿。
  if (!tradeCheckBusy.value && current && !isTradeGroupConfirmed(current) && typeof value === 'string') checkDraft(current).reason = value; // 弹窗或已确认组锁定说明，实际输入事件只接受文本。
} // 提交时再去掉首尾空白。

function validateTradeGroupConfirmation(group, allowOwnConfirmation = false) { // 表单、按钮及提交统一验证并解释每种禁用原因。
  if (!isSimulatedAccount.value) return { message: '仅模拟盘支持逐组人工确认。' }; // 不扩大真实盘权限。
  if (!isSuperAdmin.value) return { message: '仅超级管理员可逐组人工确认。' }; // 保留权限门禁。
  const current = currentTradeCheckGroup(group); // 不依赖模板与报告严格引用一致。
  if (!current) return { message: '检查组或来源版本已失效，请重新检查交易数据。' }; // 来源变更仍失效。
  if (isTradeGroupConfirmed(current)) return { message: '已确认，待处理（未应用回放）；不可重复提交，旧审批与原冲突仍须调查。' }; // 当前组confirmed、status或列表任一标记都禁止重复。
  const invalidApprovals = tradeCheckReport.value.groups.filter((item) => item.reason_code === 'APPROVAL_INVALID'); // 保留未知旧报告的失败关闭行为。
  if (invalidApprovals.some((item) => item.evidence?.config_key === 'profit_replay_pending_corrections') || (invalidApprovals.length && current.confirmation_mode !== 'PENDING')) return { message: '已有审批失效（APPROVAL_INVALID），禁止继续确认，请先调查原审批。' }; // 只有服务端显式PENDING当前组例外，坏待处理仍全局拒绝，绝不洗白旧审批。
  if (tradeCheckLoading.value) return { message: '正在检查交易数据，请等待检查完成。' }; // 明确扫描忙态。
  if (rebuildLoading.value || rebuildAllConfirming.value || rebuildTaskRunning.value) return { message: '正在确认或执行盈亏重建，暂不可确认交易组。' }; // 保留任务互斥。
  if (tradeCheckConfirming.value && !(allowOwnConfirmation && tradeCheckConfirming.value === current.group_id)) return { message: '正在确认交易组，请完成或取消当前审批。' }; // 仅弹窗后的本组内部复核允许持有自己的锁。
  if (current.resolvable !== true) return { message: '本组只能人工调查，服务端未提供可确认计划。' }; // 不可解决组仍禁止。
  const draft = tradeCheckDrafts[current.group_id]; // 不自动创建或预选草稿。
  const plan = validateTradeGroupPlan(current, draft?.keep_trade_id); // 先验证所选成员完整计划。
  if (plan.message) return plan; // 缺计划、非法资金或范围明确解释，不猜测补齐。
  if (typeof draft?.reason !== 'string' || !draft.reason.trim()) return { message: '请填写人工核实原因，不能只填写空白。' }; // 有效原因必填。
  return { message: '', evidence: plan.evidence }; // 无关现金或持仓阻断只限制重建，不阻止合法逐组确认。
} // 任何失败都会在表单下方显示具体原因。

function canConfirmTradeGroup(group) { // 点击与模板共同使用集中验证，禁用不是独立的一套规则。
  return !validateTradeGroupConfirmation(group).message; // 不绕过缺计划、来源、审批失效、权限及忙态。
} // 允许单独确认可解决组，但其他阻断继续存在。

function correctionFlowIds(record, kind) { // 兼容新版组级列表与旧版逐笔流水审计，不把None当作排除编号。
  const list = record?.[`excluded_${kind}_flow_ids`]; // 新版明确的排除列表优先。
  return Array.isArray(list) ? list : Number.isSafeInteger(record?.[`${kind}_flow_id`]) ? [record[`${kind}_flow_id`]] : []; // 空列表明确表示未排除资金。
} // 不从候选关联信息推测资金计划。

function tradeGroupFlowPlan(group, excluded) { // 确认弹窗展示后端明确批准的组级范围。
  const removed = group.candidates.filter((row) => excluded.includes(row.id)); // 旧版并发SELL仍可使用已验证的逐笔关联。
  const evidence = selectedGroupEvidence(group) || {}; // 新版采用所选成员计划，只有旧报告允许关联流水回退。
  return { settlement: Array.isArray(evidence.excluded_settlement_flow_ids) ? evidence.excluded_settlement_flow_ids : [...new Set(removed.flatMap((row) => row.settlement_flow_ids || []))], fee: Array.isArray(evidence.excluded_fee_flow_ids) ? evidence.excluded_fee_flow_ids : [...new Set(removed.flatMap((row) => row.fee_flow_ids || []))], notice: evidence.cash_plan_notice || '仅排除已证明对应的结算及费用流水。' }; // 不把同委托候选中重复展示的订单级流水全部当作删除范围。
} // 新版空列表保留所有资金，不回退到候选关联。

async function confirmTradeGroup(group) { // 明确逐组确认，不串行自动批准。
  if (tradeCheckBusy.value || !canConfirmTradeGroup(group)) return; // 防重复及越界确认。
  group = currentTradeCheckGroup(group); // 后续弹窗和四字段请求固定当前canonical组，不能使用等价外壳的旧引用。
  const version = tradeCheckVersion; // 覆盖账号、来源及标签失效。
  const accountId = Number(props.accountId); // 弹窗和请求固定同一账号。
  const draft = tradeCheckDrafts[group.group_id]; // 当前独立组草稿。
  const data = { scan_token: tradeCheckReport.value.scan_token, group_id: group.group_id, keep_trade_id: draft.keep_trade_id, reason: draft.reason.trim() }; // 仅发送新协议字段。
  const selectedEvidence = selectedGroupEvidence(group); // 固定当前所选成员证据，与页面展示完全一致。
  const evidenceVersion = JSON.stringify(selectedEvidence); // 弹窗期间计划变化则必须重新确认。
  const excluded = selectedEvidence?.excluded_trade_ids; // 精确排除范围必须来自当前成员计划。
  if (!Array.isArray(excluded) || !excluded.length || excluded.includes(data.keep_trade_id)) return; // 不推测或生成排除编号。
  const flowPlan = tradeGroupFlowPlan(group, excluded); // 精确采用后端组级资金计划，空列表不能推测流水编号。
  const pendingNotice = group.confirmation_mode === 'PENDING' ? '\n\n本次仅保存独立待处理审批，未应用回放；旧审批保持原样，不清空、不修复、不替换、不合并。原冲突仍存在，确认后重建仍被阻断，须另行显式补救。' : ''; // 弹窗明确待处理存储边界，不承诺已经执行排除。
  const otherDrafts = Object.entries(tradeCheckDrafts).filter(([id]) => id !== group.group_id).map(([id, value]) => ({ id, identity: JSON.stringify(tradeCheckReport.value.groups.find((item) => item.group_id === id)), draft: { ...value } })); // 仅本次主动确认固定其他完整组身份与输入，通用接收和重新扫描不保留草稿。
  tradeCheckConfirming.value = group.group_id; // 弹窗打开前即锁定重复点击。
  try { // 二次明确确认范围与风险边界。
    await ElMessageBox.confirm(`账号：${accountId}\n检查原因：${group.reason}\n保留成交 ID：${data.keep_trade_id}\n本组拟人工批准排除成交 ID：${excluded.join('、')}\n判断依据：${selectedEvidence.manual_not_proven ? '疑似重复，仅为人工判断，非自动证明成交无效。' : '按本组服务端证据与计划人工核实。'}\n排除结算流水 ID：${flowPlan.settlement.join('、') || '无（全部结算流水保留）'}\n排除费用流水 ID：${flowPlan.fee.join('、') || '无（全部费用流水保留）'}\n资金处置说明：${flowPlan.notice}\n核实原因：${data.reason}\n\n只批准上述本组范围，其他组不自动确认。${pendingNotice ? '上述排除计划仅保存为待处理，不用于当前盈亏回放。' : '仅从盈亏回放视图排除上述成交及明确列出的资金流水；'}原始成交、委托、流水均保留，真实现金余额与持仓不变，不纠正真实资金。资金仍有差异时，确认成交后仍须调查，不会自动解除全部重建门禁。${pendingNotice}`, '逐组人工回放审批', { type: 'warning', confirmButtonText: pendingNotice ? '已核对，仅保存本组待处理审批' : '已核对，确认本组范围', cancelButtonText: '取消', closeOnClickModal: false }); // 人工疑似组不得标称自动证明或已应用，采用文本避免HTML插值。
    if (version !== tradeCheckVersion || validateTradeGroupConfirmation(group, true).message || draft.keep_trade_id !== data.keep_trade_id || draft.reason.trim() !== data.reason || JSON.stringify(selectedGroupEvidence(group)) !== evidenceVersion || rebuildTaskRunning.value) return; // 弹窗后仅允许持有本组审批锁，来源、选择、原因或计划变化仍不提交。
    const res = await confirmSimTradingTradeDataCheck(accountId, data); // 后端再次核验令牌，仅审批当前组。
    if (version !== tradeCheckVersion || !isSimulatedAccount.value) return; // 旧响应不展示于新上下文。
    acceptTradeCheckReport(res?.payload); // 采用返回报告、新令牌与版本，通用入口仍清空旧草稿。
    for (const saved of otherDrafts) { // 仅本次自身成功确认允许恢复完全未变化的其他组草稿。
      const current = tradeCheckReport.value.groups.find((item) => item.group_id === saved.id); // 新报告缺组或已确认组不能携带输入。
      if (current && JSON.stringify(current) === saved.identity && isAllowedKeep(current, saved.draft.keep_trade_id) && !validateTradeGroupPlan(current, saved.draft.keep_trade_id).message && typeof saved.draft.reason === 'string') tradeCheckDrafts[saved.id] = saved.draft; // 完整候选、原因、计划及白名单身份必须完全一致；不创建默认选择。
    } // 旧组对象仍由WeakMap版本拒绝，恢复只绑定新报告组编号。
    ElMessage.success(pendingNotice ? '已确认，待处理（未应用回放）；旧审批及原冲突未改变，仍禁止重建' : '本组人工审批已保存，请继续检查剩余阻断项'); // 不声称全部问题解决或待处理已应用。
  } catch (error) { // 取消不审批；其他错误包括409全部失效。
    if (version !== tradeCheckVersion || error === 'cancel' || error === 'close') return; // 旧错误或主动取消不影响新状态。
    invalidateTradeCheck(); // POST失败可能已保存，必须重新核查而不能直接重试。
    ElMessage.error(error?.message || '确认失败或检查已过期，请重新检查交易数据'); // 用户主动刷新。
  } finally { // 解锁时不影响新请求。
    if (version === tradeCheckVersion) tradeCheckConfirming.value = ''; // 新报告或失效路径已经清理旧锁。
  } // 不自动扫描或确认下一组。
} // 单组批准不启动重建。

function positionQuantityText(quantity, signed = false) {
  // 缺失或畸形证据不应当作零持仓。
  if (!Number.isSafeInteger(quantity)) return '报告未提供有效数量';
  return `${signed && quantity > 0 ? '+' : ''}${quantity} 股`;
}

function positionAnalysis(group) {
  return tradeCheckReport.value?.position_analysis?.[group.group_id]; // 旧报告回退到原核查提示。
}

function previewPositionReplayDetail(group) {
  const detail = positionRepairResult.value?.replay_detail;
  return openPositionGuideId.value === group.group_id && Array.isArray(detail?.rows) ? detail : null;
}

const formallyExcludedTradeIds = computed(() => new Set(
  (tradeCheckReport.value?.applied_corrections ?? []).map((record) => record.trade_id)
));

function tradeCheckRowActions(row, key, group) {
  const report = tradeCheckReport.value;
  const allowed = isSuperAdmin.value && isSimulatedAccount.value && Number.isSafeInteger(row.id) && row.id > 0;
  const run = (action) => runTradeCheckRowAction(action, report, row, key, group);
  return {
    canEdit: allowed && !!props.editReplayTrade && row.fill_price != null,
    canDelete: allowed && !!props.reviewTradeDelete,
    canToggleInclusion: allowed && !!props.toggleReplayInclusion,
    busy: tradeCheckBusy.value,
    included: row.profit_replay_included,
    onEditTrade: () => run(props.editReplayTrade),
    onReviewDelete: () => run(props.reviewTradeDelete),
    onToggleInclusion: () => run(props.toggleReplayInclusion),
  };
}

function currentTradeRowActions(group, row, key) {
  // 手动状态优先于正式排除；待处理审批不改变当前计入状态。
  const included = tradeCheckReport.value?.manual_inclusion_overrides?.[row.id] ?? !formallyExcludedTradeIds.value.has(row.id);
  return tradeCheckRowActions({ ...row, profit_replay_included: included }, key, group);
}

function canChangePositionCheck(group) {
  return group.reason_code === 'POSITION_MISMATCH' && isSuperAdmin.value && !!props.togglePositionCheck;
}

function diagnosticFlowIds(group, row, types) {
  // 有显式成交引用时，不把同委托的流水重复归给其他成交。
  return (approvalDiagnostic(group)?.current_flows ?? [])
    .filter((flow) => types.includes(flow.flow_type)
      && (flow.related_trade_id === row.id || (flow.related_trade_id == null && row.order_id != null && flow.related_order_id === row.order_id)))
    .map((flow) => flow.id).sort((a, b) => a - b).join('、') || '--';
}

function replayViewer(key, rows, fields = ['id'], group = null) {
  // 审批表的保留项和排除项各自也是可选截止点。
  const report = tradeCheckReport.value;
  const ids = (rows ?? []).flatMap((row) => fields.map((field) => row?.[field]));
  return {
    open: positionReplayGroupId.value === key,
    tradeIds: [...new Set(ids.filter((id) => Number.isSafeInteger(id) && id > 0))],
    details: report?.position_replay_details,
    overrides: report?.manual_inclusion_overrides,
    canEdit: isSuperAdmin.value && isSimulatedAccount.value && !!props.editReplayTrade,
    canDelete: isSuperAdmin.value && !!props.reviewTradeDelete,
    canToggleInclusion: isSuperAdmin.value && !!props.toggleReplayInclusion,
    busy: tradeCheckBusy.value,
    formatTime: formatGenerationTime,
    quantity: positionQuantityText,
    onToggle: () => { positionReplayGroupId.value = positionReplayGroupId.value === key ? '' : key; },
    onEditTrade: (row) => runTradeCheckRowAction(props.editReplayTrade, report, {
      id: row.trade_id, trade_no: row.trade_no, direction: row.direction,
      fill_quantity: row.fill_quantity, fill_price: row.fill_price,
    }, key, group),
    onReviewDelete: (row) => runTradeCheckRowAction(props.reviewTradeDelete, report, {
      id: row.trade_id, trade_no: row.trade_no,
    }, key, group),
    onToggleInclusion: (row) => runTradeCheckRowAction(props.toggleReplayInclusion, report, {
      id: row.trade_id, trade_no: row.trade_no, profit_replay_included: row.status !== 'EXCLUDED',
    }, key, group),
  };
}

async function runPositionRepairGuide(group) {
  if (tradeCheckBusy.value || !isSuperAdmin.value || !isSimulatedAccount.value || !currentTradeCheckGroup(group)) return;
  const opening = openPositionGuideId.value !== group.group_id;
  if ([openPositionGuideId.value, group.group_id].includes(positionReplayGroupId.value)) positionReplayGroupId.value = '';
  openPositionGuideId.value = opening ? group.group_id : '';
  positionRepairResult.value = null;
  if (!opening) return;
  const version = tradeCheckVersion;
  tradeCheckLoading.value = true; // 与手动扫描、审批及重建互斥。
  try {
    const res = await previewSimTradingPositionRepair(Number(props.accountId), { scan_token: tradeCheckReport.value.scan_token, group_id: group.group_id });
    if (version !== tradeCheckVersion) return;
    const result = res?.payload;
    if (result?.status !== 'BLOCKED' && (result?.status !== 'READY' || !result.plan)) throw new Error('程序复核响应不完整');
    positionRepairResult.value = result;
    positionReplayGroupId.value = group.group_id;
  } catch (error) {
    if (version !== tradeCheckVersion) return;
    if (error?.response?.status === 409) invalidateTradeCheck();
    else positionRepairResult.value = { reason: '程序复核失败，请收起后重试' };
    ElMessage.error(error?.message || '程序复核失败，请重新检查交易数据');
  } finally {
    if (version === tradeCheckVersion) tradeCheckLoading.value = false;
  }
}

async function confirmPositionRepair(group) {
  const result = positionRepairResult.value;
  if (tradeCheckBusy.value || !isSuperAdmin.value || !isSimulatedAccount.value || !currentTradeCheckGroup(group)
      || openPositionGuideId.value !== group.group_id || result?.status !== 'READY') return;
  const { plan } = result;
  const version = tradeCheckVersion;
  const accountId = Number(props.accountId);
  const data = {
    scan_token: tradeCheckReport.value.scan_token, group_id: plan.group_id, keep_trade_id: plan.keep_trade_id,
    position_group_id: group.group_id, reason: '确认程序全历史复核通过的持仓差异回放修复方案',
  };
  tradeCheckConfirming.value = group.group_id; // 弹窗期间不允许重复确认或启动重建。
  try {
    await ElMessageBox.confirm(
      `保留成交：${plan.keep_trade_id}\n回放排除成交：${plan.excluded_trade_ids.join('、')}\n结算流水：${plan.settlement_flow_ids.join('、')}\n费用流水：${plan.fee_flow_ids.join('、')}\n\n仅保存盈亏回放审批，不改原账本、不启动重建。提交时将再次复核。`,
      '确认程序验证的回放修复', { type: 'warning', confirmButtonText: '确认保存', cancelButtonText: '取消', closeOnClickModal: false },
    );
    if (version !== tradeCheckVersion || positionRepairResult.value !== result || rebuildTaskRunning.value) return;
    const res = await confirmSimTradingTradeDataCheck(accountId, data);
    if (version !== tradeCheckVersion) return;
    acceptTradeCheckReport(res?.payload);
    ElMessage.success('回放修复已保存且核查通过，可手动重建盈亏');
  } catch (error) {
    if (version !== tradeCheckVersion || error === 'cancel' || error === 'close') return;
    invalidateTradeCheck();
    ElMessage.error(error?.message || '保存失败，请重新检查交易数据');
  } finally {
    if (version === tradeCheckVersion) tradeCheckConfirming.value = '';
  }
}

function positionMoneyText(amounts) {
  const entries = Object.entries(amounts || {});
  return entries.length ? entries.map(([currency, value]) => `${currency} ${value}`).join('、') : '无可归属金额'; // 保留服务端十进制文本，不在前端重算。
}

function positionQuantityDifference(group) {
  const { replay_quantity: replay, anchor_quantity: snapshot } = group.evidence || {};
  return Number.isSafeInteger(replay) && Number.isSafeInteger(snapshot) ? replay - snapshot : null;
}

function positionMismatchHint(group) {
  const difference = positionQuantityDifference(group);
  if (difference > 0) return '回放比快照多：优先核对是否重复记入买入、遗漏卖出，或快照少记。差额方向不是定责依据。';
  if (difference < 0) return '回放比快照少：优先核对是否遗漏买入或期初来源、重复记入卖出，或快照多记。差额方向不是定责依据。';
  return '当前证据无法说明数量差异，先重新检查并核对完整历史来源，不按差额直接调整。';
}

function tradeCheckEvidence(group) { // 将核心已知证据转成可读字段，不序列化庞大快照或指纹对象。
  const selected = selectedGroupEvidence(group); // 所选保留项决定排除范围和资金说明。
  const evidence = selected ? { ...selected } : { ...(group.evidence || {}) }; // 无效计划仍保留公共调查证据。
  if (!selected) { // 禁止展示最早成交的默认计划误导当前选择。
    for (const key of ['excluded_trade_ids', 'excluded_settlement_flow_ids', 'excluded_fee_flow_ids', 'cash_plan_notice']) delete evidence[key]; // 清除所有陈旧默认计划字段。
    evidence.proof_error = '所选保留成交缺少有效处置计划，请重新检查；不可确认。'; // 明确提示门禁原因。
  } // 未选择时仍可展示后端默认计划，不产生自动选择。
  const labels = { manual_not_proven: '仅提供人工判断线索（非自动证明）', group_trade_ids: '人工判断完整成交组 ID', related_reason_codes: '关联调查原因', replay_quantity: '历史回放累计数量', anchor_quantity: '交易前快照数量', sell_quantity: '本笔卖出数量', order_quantity: '原始委托数量', candidate_quantity: '同委托成交合计数量', order_filled_quantity: '委托已成交数量', trade_count: '同委托成交记录数', quantity_difference: '成交合计减原始委托数量', full_quantity_duplicates: '是否多笔均为委托全量成交（重复全量成交）', order_id: '关联委托 ID', flow_id: '异常流水 ID', identity_conflict: '身份冲突', excluded_trade_ids: '本组拟排除成交 ID', flow_ids: '关联流水 ID', duplicate_ids: '重复来源 ID', issues: '资金凭证核查差异', proof_error: '处置计划或重复证据核查说明', error: '来源校验错误' }; // 展示人工政策及调查依据，不能把疑似重复或人工排除标称自动证明无效。
  Object.assign(labels, { excluded_settlement_flow_ids: '本组拟排除结算流水 ID', excluded_fee_flow_ids: '本组拟排除费用流水 ID', cash_plan_notice: '资金回放处置说明' }); // 新组资金列表和仅排除成交的调查提示必须可见。
  if (group.reason_code === 'POSITION_MISMATCH') {
    delete labels.replay_quantity;
    delete labels.anchor_quantity;
  }
  return Object.entries(labels).filter(([key]) => evidence[key] !== undefined).map(([key, label]) => ({ label, value: Array.isArray(evidence[key]) ? evidence[key].join('；') || '无（保留全部对应流水）' : evidence[key] === null ? '缺少旁证' : typeof evidence[key] === 'boolean' ? (evidence[key] ? '是' : '否') : String(evidence[key]) })); // 明确空资金计划不意味着缺失渲染。
} // 原始来源指纹由服务端验证，不展示巨大JSON。

const candidateSnapshotSort = reactive({}); // 独立展示排序状态，不写候选、证据、草稿或审批令牌。
const candidateOrderFieldGroups = [ // 完整列白名单按调查用途分组，不伪造不存在的拒单字段。
  { title: '身份与交易指令', fields: [['id', '委托 ID'], ['account_id', '账号 ID'], ['order_no', '委托编号'], ['broker_order_id', '券商委托编号'], ['stock_code', '股票代码'], ['stock_name', '股票名称'], ['exchange_code', '市场'], ['direction', '方向'], ['currency', '币种'], ['order_type', '委托类型'], ['order_status', '状态']] }, // 身份与状态全部原样展示。
  { title: '数量、价格与资金', fields: [['order_quantity', '委托数量'], ['filled_quantity', '已成交数量'], ['remain_quantity', '剩余数量'], ['order_price', '委托价格'], ['avg_fill_price', '平均成交价格'], ['estimated_amount', '预估金额'], ['filled_amount', '成交金额'], ['frozen_cash', '冻结资金'], ['frozen_quantity', '冻结数量'], ['fee_total', '总费用']] }, // 不把零或精确金额字符串转成缺失。
  { title: '原因、来源与时间', fields: [['trade_reason', '交易原因'], ['source_type', '来源类型'], ['placed_time', '委托时间'], ['finished_time', '完成时间'], ['canceled_time', '撤销时间'], ['created_time', '创建时间'], ['updated_time', '更新时间'], ['pre_trade_position_snapshot_json', '委托原始持仓快照']] }, // 共29个实际字段，原始JSON另提供完整展开视图。
]; // 展示白名单不进入确认处理器。
function candidateObject(value) { return value !== null && typeof value === 'object' && !Array.isArray(value); } // 数组与null不冒充快照信封。
function candidateOwn(value, key) { return candidateObject(value) && Object.prototype.hasOwnProperty.call(value, key); } // 区分显式null、零与字段缺失。
function candidateDetail(row) { return tradeCheckReport.value?.candidate_details?.[String(row.id)]; } // 仅查本次报告映射，禁止查询当前props.orders或HTTP。
function candidateOrder(row) { const order = candidateDetail(row)?.order; return candidateObject(order) ? order : null; } // 旧报告不拼造完整委托。
function candidateOrderError(row) { const detail = candidateDetail(row); return detail?.order_error || detail?.trade_error || (candidateOrder(row) ? '' : '缺少完整委托详情（旧报告或关联委托缺失）'); } // 原关联错误完整可见。
function candidateRawText(value) { return value === undefined ? '缺失' : JSON.stringify(value, null, 2); } // Vue文本转义，保留false、0、null及畸形原始值，禁用v-html。
function candidateOrderSections(row) { return candidateOrderFieldGroups.map((section) => ({ title: section.title, fields: section.fields.map(([key, label]) => ({ key, label, value: key.endsWith('_time') && candidateOrder(row)[key] != null ? formatGenerationTime(candidateOrder(row)[key]) : candidateRawText(candidateOrder(row)[key]) })) })); } // 全字段有组织地展示，时间精确到秒。
function candidateTradeRaw(group, row) { // 新映射优先，只有缺省映射才兼容旧候选与已验证最小证据。
  const detail = candidateDetail(row); // 冻结报告唯一来源。
  if (candidateOwn(detail, 'pre_trade_position_snapshot_json')) return detail.pre_trade_position_snapshot_json; // 新版null与畸形结构均不得被旧证据覆盖。
  if (candidateOwn(row, 'pre_trade_position_snapshot_json')) return row.pre_trade_position_snapshot_json; // 旧候选的自身原始值优先。
  return group.evidence?.pre_trade_snapshots?.[String(row.id)]; // 只使用明确按成交ID关联的历史证据，不使用无归属anchor。
} // 不修改任何来源。
function candidateQuantity(value) { return typeof value === 'number' && Number.isFinite(value) && Number.isInteger(value) && value >= 0 ? value : null; } // 拒绝布尔、null、字符串、空白、负数、小数及无穷大。
function candidateSymbol(value) { // 规范股票后缀与市场别名，以同一标的核验历史身份。
  const code = typeof value?.stock_code === 'string' ? value.stock_code.trim().toUpperCase() : ''; // 不把未知代码转换成有效身份。
  const [stock, suffix] = code.split('.'); // 兼容股票代码自带市场。
  const aliases = { SH: 'SH', SHSE: 'SH', SSE: 'SH', SZ: 'SZ', SZSE: 'SZ', SZE: 'SZ', BJ: 'BJ', BSE: 'BJ' }; // 沿用常见交易所别名。
  const exchange = aliases[String(value?.exchange_code || suffix || '').toUpperCase()]; // 明确市场，禁止跨市场误匹配。
  return stock && exchange && (!suffix || aliases[suffix] === exchange) ? `${stock}.${exchange}` : null; // 后缀与市场冲突属于身份异常。
} // 不用于审批策略或指纹。
function candidateSnapshot(group, row) { // 仅解析历史展示值，不回填目标持仓或参与自动排除。
  const own = candidateTradeRaw(group, row); // 保存原始成交快照，畸形不回退。
  const fromOrder = own == null && candidateOrder(row)?.pre_trade_position_snapshot_json != null && !candidateDetail(row)?.trade_error; // 只有真正缺失或null才能使用明确标注的委托历史。
  const raw = fromOrder ? candidateOrder(row).pre_trade_position_snapshot_json : own; // 零、false、空对象和数组保持原始异常语义。
  const legacy = !candidateOwn(candidateDetail(row), 'pre_trade_position_snapshot_json') && !candidateOwn(row, 'pre_trade_position_snapshot_json') && !fromOrder; // 旧最小证据为明确已验证字段，不假装原始信封。
  const result = { raw, source: fromOrder ? '来源委托' : legacy && raw != null ? '旧报告已验证证据' : '来源成交', quantity: null, available: null, target: null, status: raw == null ? '缺失' : '格式异常', capturedTime: '缺失', danger: false }; // 缺失永远不等于零。
  if (!candidateObject(raw)) return result; // 不静默解析JSON字符串或把原始数字零当持仓。
  const envelope = candidateOwn(raw, 'target_position') || candidateOwn(raw, 'account') || candidateOwn(raw, 'order_request'); // 显式信封必须验证，不因局部字段正常而绕过身份。
  const target = envelope ? raw.target_position : raw; // 兼容直接持仓对象及旧最小证据。
  const captured = raw.captured_at; // 捕获时间是历史快照自身时间，不借成交时间伪造。
  const validTime = typeof captured === 'string' && captured.trim() && moment(captured, moment.ISO_8601, true).isValid(); // 严格日期避免空白或布尔伪造历史。
  result.capturedTime = validTime ? formatGenerationTime(captured) : captured == null ? '缺失' : '格式异常'; // 时间异常明确可见。
  const accountId = Number(props.accountId); // 当前账号只用于展示隔离验证。
  const matches = (value) => candidateSymbol(value) === candidateSymbol(row) && candidateSymbol(row) !== null; // 要求代码及市场同时匹配。
  const wrongOptionalIdentity = (value) => candidateObject(value) && ((candidateOwn(value, 'account_id') && value.account_id !== accountId) || ((candidateOwn(value, 'stock_code') || candidateOwn(value, 'exchange_code')) && !matches(value)) || (candidateOwn(value, 'direction') && value.direction !== row.direction) || (candidateOwn(value, 'currency') && row.currency != null && value.currency !== row.currency)); // 直接对象及旧证据若带身份必须验证。
  if ((candidateOwn(row, 'account_id') && row.account_id !== accountId) || wrongOptionalIdentity(raw) || wrongOptionalIdentity(target)) { result.status = '身份不匹配'; return result; } // 不展示其他账号数量或触发超卖提示。
  if (envelope) { // 完整信封验证账号、请求及目标标的，历史空持仓也适用。
    if (!candidateObject(raw.account) || !candidateObject(raw.order_request) || !candidateOwn(raw, 'target_position')) return result; // 缺信封字段不当作空仓。
    if (raw.account.account_id !== accountId || !matches(raw.order_request) || raw.order_request.direction !== row.direction || wrongOptionalIdentity(raw.order_request)) { result.status = '身份不匹配'; return result; } // 买卖与账号严格一致。
    if (!validTime || (target !== null && (!candidateObject(target) || !matches(target)))) return result; // 空目标仅在完整有效历史信封下表示零。
  } // 直接raw total_quantity零不依赖虚构信封。
  result.target = candidateObject(target) ? target : null; // hover保留成本等可选字段。
  result.quantity = envelope && target === null ? 0 : candidateQuantity(candidateOwn(target, 'total_quantity') ? target.total_quantity : legacy ? target?.quantity : undefined); // 显式历史空目标可为零，缺字段仍为未知。
  if (candidateOwn(target, 'available_quantity')) result.available = candidateQuantity(target.available_quantity); // 可用数量可选，拒绝非法数量。
  result.status = result.quantity === null ? (legacy && !candidateOwn(target, 'total_quantity') && !candidateOwn(target, 'quantity') ? '缺失' : '格式异常') : '有效历史快照'; // 原始结构缺必要数量为格式异常，旧空证据缺失，均不可误报零。
  result.danger = row.direction === 'SELL' && result.quantity !== null && candidateQuantity(row.fill_quantity) !== null && (result.quantity === 0 || result.quantity < row.fill_quantity || (result.available !== null && result.available < row.fill_quantity)); // 买入零仓正常；卖出不足仅调查线索。
  return result; // 所有结果为新对象，不修改冻结报告。
} // 独立于审批验证器。
function rememberSnapshotSort(group, event) { candidateSnapshotSort[group.group_id] = event.prop === 'pre_trade_position_snapshot_json' ? event.order : null; } // 保存Element Plus排序方向，不改变组身份。
function candidateDisplayRows(group) { const order = candidateSnapshotSort[group.group_id]; return order ? [...group.candidates].sort((a, b) => compareCandidateSnapshots(group, a, b) * (order === 'descending' ? -1 : 1)) : group.candidates; } // 自定义排序事件后复制行数组排序，避免Element Plus先排序后通知导致降序缺失值错误。
function compareCandidateSnapshots(group, a, b) { // 数值排序，未知值在升降序均置尾。
  const left = candidateSnapshot(group, a).quantity; const right = candidateSnapshot(group, b).quantity; // 不使用文本或把null转成零。
  if (left === null || right === null) return left === right ? 0 : (left === null ? 1 : -1) * (candidateSnapshotSort[group.group_id] === 'descending' ? -1 : 1); // Element Plus降序会反转比较结果，补偿缺失项方向。
  return left - right; // 真实数字交由表格正常反转排序。
} // 不调用HTTP或写草稿。

function snapshotEvidence(group) { // 按核心规范快照字段展示数量、成本与捕获时间。
  const snapshots = Object.entries(group.evidence?.pre_trade_snapshots || {}).map(([tradeId, snapshot]) => ({ ...snapshot, trade_id: Number(tradeId) })); // 每笔并发候选的完整最小快照证据。
  if (group.evidence?.anchor) snapshots.push({ ...group.evidence.anchor, cost: group.evidence.anchor.total_cost_amount, trade_id: group.candidates[0]?.id }); // 数量冲突显示锚点证据，不伪造持仓ID。
  return snapshots; // 不改写或裁剪后端核查报告。
} // 缺失快照返回空表而不是编造凭证。

function resetLatestFullRebuild() {
  latestFullRebuildRequest += 1; // 让已发出的旧归档查询失效。
  latestFullRebuild.value = null;
  latestFullRebuildLoading.value = false;
  latestFullRebuildError.value = '';
  archiveRetryTaskId.value = '';
}

async function loadLatestFullRebuild({ force = false } = {}) {
  if (!props.accountId || !isSuperAdmin.value || (latestFullRebuildLoading.value && !force)) return;
  const requestId = ++latestFullRebuildRequest; // 重试完成后强制刷新，不接收在途旧结果。
  const accountVersion = rebuildAccountVersion; // 忽略切换账号或离开页面后的旧归档响应。
  latestFullRebuildLoading.value = true;
  latestFullRebuildError.value = '';
  try {
    const res = await getLatestFullProfitRebuild(Number(props.accountId));
    if (accountVersion !== rebuildAccountVersion || requestId !== latestFullRebuildRequest || !isSuperAdmin.value) return;
    latestFullRebuild.value = res?.payload?.task_id ? normalizeRebuildTask(res.payload) : null;
  } catch (error) {
    if (accountVersion !== rebuildAccountVersion || requestId !== latestFullRebuildRequest || !isSuperAdmin.value) return;
    latestFullRebuild.value = null;
    latestFullRebuildError.value = error?.message || '读取最近一次生成记录失败';
  } finally {
    if (accountVersion === rebuildAccountVersion && requestId === latestFullRebuildRequest) latestFullRebuildLoading.value = false;
  }
}

function normalizeRebuildTask(payload) {
  return {
    ...payload,
    items: Array.isArray(payload.items) ? payload.items : [],
    stock_items: Array.isArray(payload.stock_items) ? payload.stock_items : [],
    account_items: Array.isArray(payload.account_items) ? payload.account_items : [],
    replay_corrections: Array.isArray(payload.replay_corrections) ? payload.replay_corrections : [],
    replay_correction_notice: [payload.replay_correction_notice, ...(Array.isArray(payload.replay_correction_warnings) ? payload.replay_correction_warnings : [])].filter(Boolean).join('；'),
  };
}

async function pullRebuildTaskProgress(taskId) {
  if (!props.accountId || !taskId) {
    return;
  }
  const accountVersion = rebuildAccountVersion; // 固定请求所属账号版本，避免迟到响应跨账号展示。
  const res = await getProfitRebuildTaskProgress(
    Number(props.accountId),
    String(taskId)
  );
  if (accountVersion !== rebuildAccountVersion) return; // 切换账号后不接收旧任务的修正记录。
  const payload = normalizeRebuildTask(res?.payload || {});
  rebuildTask.task_id = String(payload.task_id || '');
  rebuildTask.account_id = Number(payload.account_id || 0);
  rebuildTask.status = String(payload.status || '');
  rebuildTask.rebuild_mode = String(payload.rebuild_mode || '');
  rebuildTask.total_dates = Number(payload.total_dates || 0);
  rebuildTask.processed_dates = Number(payload.processed_dates || 0);
  rebuildTask.success_dates = Number(payload.success_dates || 0);
  rebuildTask.failed_dates = Number(payload.failed_dates || 0);
  rebuildTask.message = String(payload.message || '');
  rebuildTask.created_time = payload.created_time || null;
  rebuildTask.items = payload.items;
  rebuildTask.stock_items = payload.stock_items;
  rebuildTask.account_items = payload.account_items;
  rebuildTask.replay_corrections = payload.replay_corrections;
  rebuildTask.replay_correction_notice = payload.replay_correction_notice;
  if (!rebuildTaskRunning.value && rebuildTask.task_id === archiveRetryTaskId.value) {
    archiveRetryTaskId.value = '';
    await loadLatestFullRebuild({ force: true });
    if (accountVersion !== rebuildAccountVersion) return;
  }
  if (!rebuildTaskRunning.value) invalidateTradeCheck(); // 任务结束（含失败）后旧检查许可作废，重新手动核查。
  // 任务转为失败时主动提醒用户，避免只在表格里被动查看。
  if (String(rebuildTask.status || '').toLowerCase() === 'failed') {
    const noticeKey = [
      rebuildTask.task_id,
      rebuildTask.failed_dates,
      rebuildTask.message,
    ].join('|');
    if (noticeKey !== rebuildTaskFailureNoticeKey.value) {
      rebuildTaskFailureNoticeKey.value = noticeKey;
      ElMessage.error(
        `${rebuildTask.message || '盈亏重建失败'}${rebuildTask.items.some((item) => item.status === 'failed') ? '，请在失败日期行点击“重试”。' : ''}` // 上下文失败保留服务端给出的具体处理建议。
      );
    }
  }
}

function stopRebuildTaskPolling() {
  if (rebuildTaskTimer) {
    clearTimeout(rebuildTaskTimer);
    rebuildTaskTimer = null;
  }
}

function startRebuildTaskPolling(taskId) {
  stopRebuildTaskPolling();
  const accountVersion = rebuildAccountVersion; // 轮询必须始终属于创建时的账号。
  const tick = async () => {
    if (accountVersion !== rebuildAccountVersion) return; // 切换账号后不能用旧任务 ID 查询新账号。
    try {
      await pullRebuildTaskProgress(taskId);
      if (accountVersion !== rebuildAccountVersion) return; // 在途轮询返回后不恢复旧账号定时器。
      if (rebuildTaskRunning.value) {
        rebuildTaskTimer = setTimeout(tick, 1500);
      } else {
        rebuildTaskTimer = null;
      }
    } catch (error) {
      if (accountVersion !== rebuildAccountVersion) return; // 旧账号请求失败也不启动重试。
      console.error(error);
      rebuildTaskTimer = setTimeout(tick, 3000);
    }
  };
  rebuildTaskTimer = setTimeout(tick, 1500);
}

async function refreshRebuildTaskProgress() {
  if (!rebuildTask.task_id || !props.accountId) {
    return;
  }
  rebuildRefreshing.value = true;
  try {
    await pullRebuildTaskProgress(rebuildTask.task_id);
    if (rebuildTaskRunning.value) {
      startRebuildTaskPolling(rebuildTask.task_id);
    }
  } catch (error) {
    console.error(error);
    ElMessage.error(error?.message || '刷新任务进度失败');
  } finally {
    rebuildRefreshing.value = false;
  }
}

async function submitRebuild(payload) {
  if (!props.accountId) {
    return;
  }
  if (rebuildTaskRunning.value) {
    ElMessage.warning('当前已有重建任务进行中，请稍后再试');
    return;
  }
  if (rebuildLoading.value || tradeCheckLoading.value || tradeCheckConfirming.value) return; // 所有模式与逐组检查互斥，防重复提交。
  if (payload.rebuild_mode !== 'all' && rebuildAllConfirming.value) return; // 全量二次弹窗期间禁止指定日期和重试交叉提交。
  if (isSimulatedAccount.value && hasPendingTradeCheck.value) { // 已知待处理包括坏配置不能被任何模式的方法调用绕过。
    ElMessage.warning('存在独立待处理审批（未应用回放），原冲突仍须显式补救，禁止重建'); // 明确待处理不是已应用授权。
    return; // 只读保护，不自动清空、合并审批或重新扫描。
  } // 后端仍在账号锁下核验完整配置。
  if (knownSimulatedRebuildBlock.value || (payload.rebuild_mode === 'all' && isSimulatedAccount.value && !tradeCheckReady.value)) { // 已知阻断不提交任何模式；其他情况下以服务端新鲜核查为准。
    ElMessage.warning('请先手动检查交易数据并处理全部阻断项'); // 不自动扫描，不接受手填编号。
    return; // 后端仍会在提交时复核新来源。
  } // 真实盘不要求检查报告。
  const accountVersion = rebuildAccountVersion; // 请求与后续任务回显固定在同一账号上下文。
  const checkVersion = tradeCheckVersion; // 来源或标签变化后不恢复在途阻断报告。
  rebuildLoading.value = true;
  try {
    const res = await rebuildAccountProfitSnapshot(
      Number(props.accountId),
      payload
    );
    if (accountVersion !== rebuildAccountVersion) return; // 账号已切换时不拉取或展示旧提交结果。
    const taskPayload = res?.payload || {};
    const taskId = String(taskPayload.task_id || '');
    if (!taskId) {
      invalidateTradeCheck(); // 无任务标识时提交状态未知，要求重新核查。
      ElMessage.warning('重建任务已提交，但未返回任务ID');
      return;
    }
    if (payload.update_latest_record) archiveRetryTaskId.value = taskId; // 等后端合并完成，再刷新当前归档页。
    await pullRebuildTaskProgress(taskId);
    if (accountVersion !== rebuildAccountVersion) return; // 进度查询期间切换账号则终止旧任务后续操作。
    await refreshOverview();
    await loadCalendar({ force: true });
    if (activeOverviewContentTab.value === 'daily-stocks') {
      await loadDailyStocks({ force: true });
    }
    if (accountVersion !== rebuildAccountVersion) return; // 刷新期间切换账号不恢复旧轮询。
    if (rebuildTaskRunning.value) {
      startRebuildTaskPolling(taskId);
    }
    ElMessage.success('盈亏快照重建任务已执行');
  } catch (error) {
    if (accountVersion !== rebuildAccountVersion) return; // 旧账号提交错误不能清空新报告。
    const response = error?.response;
    const detail = response?.data?.detail;
    const report = detail?.trade_data_check;
    if (checkVersion === tradeCheckVersion && isSimulatedAccount.value && isSuperAdmin.value && response?.status === 409 && isCompleteTradeCheckReport(report) && !report.can_rebuild && report.blocking_count > 0) {
      activePanelTab.value = 'rebuild';
      activeRebuildTab.value = 'all'; // 切换会同步清空旧报告；随后才挂载本次服务端检查结果。
      activeFullRebuildTab.value = 'regenerate';
      acceptTradeCheckReport(report);
      ElMessage.warning(detail.message || '成交数据核查存在阻断项，请先处理');
      return;
    }
    invalidateTradeCheck(); // POST错误包括409不保留旧许可或任何组草稿。
    console.error(error);
    ElMessage.error(error?.message || '提交重建任务失败');
  } finally {
    if (accountVersion === rebuildAccountVersion) rebuildLoading.value = false; // 旧请求不释放新账号加载锁。
  }
}

async function submitRebuildByDate() {
  if (rebuildMode.value === 'single') {
    if (!rebuildSingleDate.value) {
      ElMessage.warning('请选择重建日期');
      return;
    }
    await submitRebuild(
      buildRebuildPayload('single', { trade_date: rebuildSingleDate.value })
    );
    return;
  }
  if (rebuildMode.value === 'multiple') {
    if (
      !Array.isArray(rebuildMultiDates.value) ||
      !rebuildMultiDates.value.length
    ) {
      ElMessage.warning('请至少选择一个日期');
      return;
    }
    await submitRebuild(
      buildRebuildPayload('multiple', { trade_dates: rebuildMultiDates.value })
    );
    return;
  }
  if (
    !Array.isArray(rebuildDateRange.value) ||
    rebuildDateRange.value.length !== 2
  ) {
    ElMessage.warning('请选择完整日期区间');
    return;
  }
  await submitRebuild(
    buildRebuildPayload('range', {
      start_date: rebuildDateRange.value[0],
      end_date: rebuildDateRange.value[1],
    })
  );
}

async function submitRebuildAll() {
  if (!props.accountId || rebuildAllConfirming.value || rebuildAllSubmitBlocked.value) return; // 全量入口独立核验模拟盘报告，不依赖当前标签，所有账号防重复提交。
  const accountId = Number(props.accountId); // 确认文案与提交固定使用当前账号。
  const accountVersion = rebuildAccountVersion; // 切换账号后即使切回也需要重新确认。
  const checkVersion = tradeCheckVersion; // 弹窗期间来源或标签变化必须重新检查确认。
  const payload = buildRebuildPayload('all'); // 重建请求只有模式，人工审批已经通过独立接口持久化。
  rebuildAllConfirming.value = true; // 确认期间锁定核查和重复重建。
  try {
    await ElMessageBox.confirm(`确认对账号 ${accountId} 全量生成每日盈亏记录吗？将根据历史成交与资金流水重算快照，耗时可能较长。`, '全量重建确认', { type: 'warning', confirmButtonText: '确认全量重建', cancelButtonText: '取消' }); // 普通全量重建始终保留标准确认。
    if (accountVersion !== rebuildAccountVersion || (isSimulatedAccount.value && checkVersion !== tradeCheckVersion)) return; // 账号或检查上下文变化则旧弹窗失效。
    await submitRebuild(payload); // 普通请求无人工字段，已有批准由后端自动应用。
  } catch (error) {
    if (error === 'cancel' || error === 'close') return; // 取消任一确认不会发起重建。
    console.error(error); // 记录确认流程的异常便于排查。
    ElMessage.error(error?.message || '全量重建确认失败'); // 确认失败不继续提交。
  } finally {
    if (accountVersion === rebuildAccountVersion) rebuildAllConfirming.value = false; // 旧账号弹窗不释放新账号锁。
  }
}

async function retryRebuildForDate(tradeDate, task = rebuildTask) {
  if (!tradeDate) {
    return;
  }
  const payload = buildRebuildPayload('single', { trade_date: tradeDate });
  if (showingLatestFullRebuild.value) Object.assign(payload, { retry_task_id: task.task_id, update_latest_record: true });
  await submitRebuild(payload);
}

async function retryRebuildForward(tradeDate, task = rebuildTask) {
  if (!tradeDate || task?.status !== 'failed' || !task.task_id) return;
  // 服务器按原任务范围续算，页面日期不是系统今天。
  await submitRebuild({
    rebuild_mode: 'retry_forward', trade_date: tradeDate, retry_task_id: task.task_id,
    ...(showingLatestFullRebuild.value ? { update_latest_record: true } : {}),
  });
}

// 快照创建时间由后端以 UTC 存储，统一按北京时间展示，缺失或非法时间显示占位符。
function formatGenerationTime(value) {
  if (!value) return '--'; // 兼容历史记录没有生成时间的情况。
  const parsed = moment.utc(value).utcOffset(8); // 同时兼容无时区 UTC 字符串及带时区时间。
  return parsed.isValid() ? parsed.format('YYYY-MM-DD HH:mm:ss') : '--'; // 固定展示格式，避免本地化格式差异。
}

function formatMoney(value) {
  const numberValue = Number(value || 0);
  return numberValue.toLocaleString('zh-CN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatPercent(value) {
  const numberValue = Number(value || 0);
  return `${(numberValue * 100).toFixed(2)}%`;
}

function formatNullableMoney(value) {
  if (value === null || value === undefined || value === '') {
    return '--';
  }
  return formatMoney(value);
}

function formatNullablePercent(value) {
  if (value === null || value === undefined || value === '') {
    return '--';
  }
  return formatPercent(value);
}

function profitClass(value) {
  const numberValue = Number(value || 0);
  if (numberValue > 0) return 'profit-up';
  if (numberValue < 0) return 'profit-down';
  return '';
}

function clonePayload(payload) {
  if (typeof structuredClone === 'function') {
    return structuredClone(payload);
  }
  return JSON.parse(JSON.stringify(payload));
}

function normalizeDate(value) {
  if (!value) return null;
  if (value instanceof Date)
    return Number.isNaN(value.getTime()) ? null : value;
  const date = new Date(String(value).trim().replace(' ', 'T'));
  return Number.isNaN(date.getTime()) ? null : date;
}

function toDateKey(value) {
  const date = normalizeDate(value);
  if (!date) {
    return '';
  }
  return formatDateInput(date);
}

function formatTradeStockName(stockName, stockCode) {
  const text = String(stockName || '').trim();
  if (text && !looksLikeStockCode(text)) {
    return text;
  }
  return String(stockCode || '').trim() || '--';
}

function formatRankingStockName(row) {
  return formatTradeStockName(row?.stock_name, row?.stock_code);
}

function normalizeStockDigits(stockCode) {
  return String(stockCode || '').replace(/[^0-9]/g, '');
}

function getBaiduStockUrl(row) {
  const digits = normalizeStockDigits(row?.stock_code);
  if (!digits) {
    return '';
  }
  return `https://finance.baidu.com/stock/ab-${digits}`;
}

function openBaiduStockPage(row) {
  const url = getBaiduStockUrl(row);
  if (!url) {
    ElMessage.warning('股票代码无效，无法跳转百度查股');
    return;
  }
  window.open(url, '_blank', 'noopener');
}

function openHistoryTradesPage(row) {
  emit('view-history-trades', {
    stock_code: row?.stock_code || '',
    stock_name: row?.stock_name || '',
  });
}

function looksLikeStockCode(value) {
  return /^[A-Z]{0,4}\.?\d{4,6}(\.[A-Z]{2,4})?$|^\d{4,6}(\.[A-Z]{2,4})?$/i.test(
    String(value || '').trim()
  );
}

function getDirectionLabel(direction) {
  return direction === 'BUY' ? '买入' : direction === 'SELL' ? '卖出' : '--';
}

function getFlowTypeLabel(flowType) {
  const map = {
    DEPOSIT: '入金',
    WITHDRAW: '出金',
    DIVIDEND: '股票分红',
    INTEREST: '账户利息',
    BUY_SETTLE: '买入结算',
    SELL_SETTLE: '卖出结算',
    FEE: '交易费用',
  };
  return map[flowType] || flowType || '--';
}

function getTradeEventText(dateText) {
  const items = tradeEventsByDate.value.get(String(dateText || '')) || [];
  return items.slice(0, 3).join('；');
}

function getCashFlowEventText(dateText) {
  const items = cashFlowEventsByDate.value.get(String(dateText || '')) || [];
  return items.slice(0, 3).join('；');
}

function getCurveReasonText(point) {
  const dayProfit = Number(point?.day_profit_amount || 0);
  if (getTradeEventText(point?.date) || getCashFlowEventText(point?.date)) {
    return dayProfit >= 0
      ? '当日波动主要受交易与资金变动共同影响'
      : '当日回撤主要受交易与资金变动共同影响';
  }
  if (dayProfit > 0) {
    return '当日上涨主要来自持仓浮盈扩张';
  }
  if (dayProfit < 0) {
    return '当日下跌主要来自持仓回撤';
  }
  return '当日资产基本持平';
}

function getCurveMarkerStyle(point) {
  return {
    left: `${(point.x / 720) * 100}%`,
    top: `${(point.y / 220) * 100}%`,
  };
}

function getCalendarStockRankings(item) {
  if (!Array.isArray(item?.stock_rankings)) {
    return [];
  }
  return item.stock_rankings;
}

function formatHoldingDays(value) {
  const numberValue = Number(value || 0);
  return `${Math.max(0, Math.trunc(numberValue))} 天`;
}

function formatHoldingDateRange(row) {
  const startDate = row?.first_open_date || '--';
  const endDate = row?.close_date || '--';
  return `${startDate} ~ ${endDate}`;
}

function formatDateInput(value) {
  const date = value instanceof Date ? value : new Date(value);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getCalendarCellClass(item) {
  if (item.blank) {
    return 'is-blank';
  }
  return [
    item.is_trading_day ? 'is-trading' : 'is-rest',
    profitClass(item.profit_amount),
  ];
}

function formatDayNumber(value) {
  return Number(String(value).split('-').pop() || 0);
}
</script>

<style scoped>

.candidate-detail-reference { border: 0; background: transparent; color: #2563eb; cursor: help; padding: 6px 2px; text-align: left; border-bottom: 1px dashed #93b5ea; }
.candidate-detail-reference:focus-visible { outline: 2px solid #2563eb; outline-offset: 3px; border-radius: 4px; }
.candidate-detail-reference small { display: block; font-size: 11px; line-height: 1.6; }
.candidate-snapshot-reference { color: #334155; width: 100%; }
.candidate-snapshot-danger { color: var(--el-color-danger, #f56c6c); background: #fff1f0; border-radius: 6px; padding: 6px 8px; }
.candidate-detail-popover { max-height: min(65vh, 560px); overflow: auto; padding: 4px 8px; overflow-wrap: anywhere; }
.candidate-detail-popover h4 { margin: 4px 0 10px; color: #17324d; }
.candidate-detail-popover h5 { margin: 16px 0 8px; }
.candidate-history-note { color: #64748b; font-size: 12px; line-height: 1.7; }
.candidate-detail-popover details { margin-top: 12px; border: 1px solid #e2e8f0; padding: 10px; border-radius: 8px; }
.candidate-detail-popover summary { cursor: pointer; color: #2563eb; }
.candidate-detail-popover pre { white-space: pre-wrap; overflow-wrap: anywhere; background: #f8fafc; font-size: 12px; padding: 10px; border-radius: 6px; }
.profit-analysis-panel {
  display: flex;
  flex-direction: column;
}

.profit-toolbar {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  align-items: flex-start;
  flex-wrap: wrap;
  margin-bottom: 16px;
}

.profit-range-tabs {
  flex: 1;
  min-width: 320px;
}

.profit-toolbar__actions {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.profit-content-shell {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.overview-content-tabs {
  margin-bottom: 4px;
}

.profit-summary-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 14px;
}

.profit-summary-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px;
  border-radius: 16px;
  border: 1px solid #dde7f0;
  background: #ffffff;
}

.profit-summary-card span {
  font-size: 13px;
  color: #60748a;
}

.profit-summary-card strong {
  font-size: 24px;
  color: #17324d;
}

.profit-summary-card small {
  color: #8a9aaa;
}

.emphasize-card {
  background: linear-gradient(135deg, #f6fbf9 0%, #eaf7f2 100%);
  border-color: #cae7da;
}

.profit-module-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr);
  gap: 16px;
}

.ranking-only-grid,
.daily-only-grid {
  grid-template-columns: 1fr;
}

.profit-card {
  padding: 18px;
  border-radius: 18px;
  border: 1px solid #dde7f0;
  background: #ffffff;
}

.profit-card__header {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  align-items: flex-start;
  margin-bottom: 16px;
}

.profit-card__header h3 {
  margin: 0;
  font-size: 18px;
  color: #17324d;
}

.profit-card__header p {
  margin: 6px 0 0;
  color: #6f8194;
  line-height: 1.6;
}

.curve-header-metrics {
  font-size: 12px;
  color: #6f8194;
}

.curve-shell {
  display: grid;
  grid-template-columns: 90px minmax(0, 1fr);
  gap: 12px;
  align-items: stretch;
}

.curve-y-axis {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  align-items: flex-end;
  font-size: 12px;
  color: #7b8794;
  padding: 12px 0;
}

.curve-canvas-shell {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.curve-panel {
  position: relative;
}

.curve-svg {
  width: 100%;
  height: 220px;
  border-radius: 18px;
  background: linear-gradient(180deg, #f8fbff 0%, #fefefe 100%);
  border: 1px solid #ecf2f8;
}

.curve-line {
  fill: none;
  stroke: #0f766e;
  stroke-width: 3;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.curve-dot {
  fill: #0f766e;
  stroke: #ffffff;
  stroke-width: 2;
}

.curve-interaction-layer {
  position: absolute;
  inset: 0 0 22px 0;
}

.curve-marker {
  position: absolute;
  width: 12px;
  height: 12px;
  border: 2px solid #ffffff;
  border-radius: 999px;
  background: #0f766e;
  transform: translate(-50%, -50%);
  box-shadow: 0 4px 14px rgba(15, 118, 110, 0.24);
  cursor: pointer;
}

.curve-tooltip,
.calendar-tooltip {
  display: flex;
  flex-direction: column;
  gap: 6px;
  line-height: 1.6;
}

.daily-stocks-actions {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  flex-direction: column;
}

.daily-stocks-toggle-actions,
.daily-stocks-filter-actions {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.daily-stocks-filter-actions :deep(.el-input),
.daily-stocks-filter-actions :deep(.el-date-editor) {
  width: 160px;
}

.daily-stocks-filter-actions :deep(.el-input-number) {
  width: 130px;
}

.dual-line-cell {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.daily-stocks-footer {
  margin-top: 12px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.daily-stocks-empty-tip {
  color: #6f8194;
  font-size: 12px;
}

.rebuild-shell {
  padding: 8px 0;
}

.rebuild-form {
  max-width: 680px;
}

.trade-check-panel {
  margin-top: 16px;
}

.trade-check-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  margin: 12px 0;
  color: var(--el-text-color-secondary);
}

.trade-check-group {
  margin-top: 16px;
  padding: 16px;
  border: 1px solid var(--el-color-warning-light-5);
  border-radius: 8px;
  overflow-wrap: anywhere;
}

.trade-check-group .el-alert {
  margin-bottom: 16px;
}

.trade-check-pending pre {
  max-height: 240px;
  overflow: auto;
  white-space: pre-wrap;
  padding: 12px;
  border-radius: 6px;
  background: var(--el-fill-color-light);
  font-size: 12px;
}

.trade-check-evidence {
  display: grid;
  grid-template-columns: minmax(140px, auto) 1fr;
  gap: 8px 16px;
  font-size: 13px;
}

.trade-check-evidence dt {
  color: var(--el-text-color-secondary);
}

.trade-check-evidence dd {
  margin: 0;
}

.trade-check-confirm {
  margin-top: 16px;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
}

.rebuild-correction-results {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-bottom: 16px;
}

.rebuild-task-panel {
  margin-top: 16px;
  border: 1px solid #dde7f0;
  border-radius: 12px;
  padding: 12px;
  background: #fff;
}

.rebuild-task-summary {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
  margin-bottom: 10px;
  color: #425466;
  font-size: 13px;
}

.rebuild-phase-title {
  margin: 12px 0 8px;
  font-size: 13px;
  color: #2f4052;
  font-weight: 600;
}

.curve-tooltip {
  max-width: 320px;
}

.calendar-tooltip {
  max-width: 760px;
}

.calendar-tooltip__section-title {
  margin-top: 6px;
  font-size: 12px;
  font-weight: 700;
  color: #60748a;
}

.calendar-breakdown-table-wrap {
  max-height: 420px;
  overflow-y: auto;
  overflow-x: hidden;
}

.calendar-breakdown-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
  table-layout: fixed;
}

.calendar-breakdown-table th,
.calendar-breakdown-table td {
  padding: 8px 10px;
  border: 1px solid #dbe5ef;
  vertical-align: top;
  text-align: left;
}

.calendar-breakdown-table thead th {
  background: #f4f8fb;
  color: #4f647a;
  font-weight: 700;
}

.calendar-breakdown-table--five-columns th:nth-child(1),
.calendar-breakdown-table--five-columns td:nth-child(1) {
  width: 24%;
}

.calendar-breakdown-table--five-columns th:nth-child(2),
.calendar-breakdown-table--five-columns td:nth-child(2),
.calendar-breakdown-table--five-columns th:nth-child(3),
.calendar-breakdown-table--five-columns td:nth-child(3),
.calendar-breakdown-table--five-columns th:nth-child(4),
.calendar-breakdown-table--five-columns td:nth-child(4) {
  width: 14%;
}

.calendar-breakdown-table--five-columns th:nth-child(5),
.calendar-breakdown-table--five-columns td:nth-child(5) {
  width: 34%;
}

.calendar-breakdown-name {
  font-weight: 700;
  color: #17324d;
}

.calendar-breakdown-code {
  font-size: 11px;
  color: #7b8794;
}

.calendar-breakdown-range {
  word-break: break-word;
  line-height: 1.5;
}

.calendar-breakdown-empty {
  font-size: 12px;
  color: #7b8794;
}

.ranking-name-cell {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.curve-tooltip__title {
  font-weight: 700;
  color: #17324d;
}

.curve-x-axis {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: #7b8794;
}

.calendar-toolbar {
  align-items: center;
}

.calendar-title {
  min-width: 112px;
  text-align: center;
  font-size: 18px;
  font-weight: 600;
  color: #17324d;
}

.calendar-month-shell {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.calendar-summary-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px 16px;
  border-radius: 14px;
  border: 1px solid #e5ecf3;
  background: linear-gradient(135deg, #f8fbff 0%, #ffffff 100%);
}

.calendar-summary-bar span {
  font-size: 16px;
  color: #60748a;
}

.calendar-summary-bar strong {
  font-size: 24px;
}

.calendar-week-header,
.calendar-grid.month-grid {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 10px;
}

.calendar-week-header span {
  text-align: center;
  font-size: 14px;
  font-weight: 600;
  color: #6f8194;
}

.calendar-cell {
  min-height: 130px;
  padding: 12px;
  border-radius: 16px;
  border: 1px solid #e2e8f0;
  background: #ffffff;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.calendar-cell.is-blank {
  visibility: hidden;
}

.calendar-cell.is-rest {
  background: #f8fafc;
}

.calendar-cell__date {
  font-size: 18px;
  font-weight: 600;
  color: #17324d;
}

.calendar-cell__profit {
  font-size: 15px;
  font-weight: 700;
}

.calendar-cell__rate {
  font-size: 11px;
  color: #6f8194;
}

.calendar-grid.year-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 14px;
}

.calendar-year-card {
  padding: 16px;
  border-radius: 16px;
  border: 1px solid #dde7f0;
  background: #ffffff;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.calendar-year-card__month {
  font-size: 18px;
  font-weight: 700;
  color: #60748a;
}

.calendar-year-card strong {
  font-size: 18px;
  color: #17324d;
}

.calendar-year-card span,
.calendar-year-card small {
  font-size: 12px;
  color: #6f8194;
}

.stock-ranking-table :deep(.el-table__header-wrapper th .cell) {
  white-space: nowrap;
}

.ranking-link-button {
  padding: 0;
  border: none;
  background: transparent;
  color: #0f6b8f;
  font: inherit;
  cursor: pointer;
  text-align: left;
}

.ranking-link-button:hover {
  color: #0a4f69;
  text-decoration: underline;
}

.profit-up {
  color: #cf3f3f !important;
}

.profit-down {
  color: #1f8a5b !important;
}

@media (max-width: 1080px) {
  .profit-module-grid {
    grid-template-columns: 1fr;
  }

  .curve-shell {
    grid-template-columns: 1fr;
  }

  .curve-y-axis {
    flex-direction: row;
    justify-content: space-between;
    padding: 0;
  }
}

@media (max-width: 768px) {
  .calendar-week-header,
  .calendar-grid.month-grid {
    gap: 8px;
  }

  .calendar-cell {
    min-height: 110px;
    padding: 10px;
  }

  .calendar-cell__date {
    font-size: 16px;
  }

  .calendar-cell__profit {
    font-size: 14px;
  }

  .daily-stocks-actions {
    width: 100%;
    justify-content: flex-start;
  }

  .daily-stocks-filter-actions {
    width: 100%;
  }
}
</style>
