<template>
  <div class="detail-page" v-loading="pageLoading">
    <div class="detail-header">
      <div>
        <h2>{{ detailPageTitle }}</h2>
        <p>{{ detailPageDescription }}</p>
      </div>
      <el-space>
        <el-button
          v-if="isQmtAccount"
          :loading="runtimeActionLoading"
          @click="showActiveRuntimeHealth"
          >运行状态</el-button
        >
        <el-button
          v-if="isQmtAccount"
          type="warning"
          :loading="runtimeActionLoading"
          @click="recoverActiveRuntime"
          >恢复连接</el-button
        >
        <el-button @click="goAccountList">返回交易账户管理</el-button>
      </el-space>
    </div>

    <el-empty
      v-if="!accounts.length && !pageLoading"
      description="暂无交易账户，请先创建模拟账户或QMT实盘账户"
    />

    <template v-else>
      <el-tabs
        ref="accountTabsRef"
        v-model="activeAccountId"
        class="account-switch-tabs"
        type="card"
        @tab-change="handleAccountChange"
      >
        <el-tab-pane
          v-for="account in accounts"
          :key="String(account.id)"
          :label="account.account_name"
          :name="String(account.id)"
          lazy
        />
      </el-tabs>

      <div v-if="currentAccount" class="overview-grid">
        <div class="overview-card">
          <span>创建日期</span>
          <strong>{{ formatDateTime(currentAccount.created_time) }}</strong>
        </div>
        <div class="overview-card">
          <span>当前总资产</span>
          <strong>{{ formatMoney(summary.current_total_asset) }}</strong>
        </div>
        <div class="overview-card">
          <span>可用资金</span>
          <strong>{{ formatMoney(summary.available_cash) }}</strong>
        </div>
        <div class="overview-card">
          <span>
            不可交易可用资金
            <el-tooltip
              effect="dark"
              content="是一种冻结的、暂时不参与交易的资金，当关闭“最大可用资金”时，这部分资金会被释放。"
              placement="top"
            >
              <span class="help-dot">?</span>
            </el-tooltip>
          </span>
          <strong>{{
            formatMoney(summary.non_tradable_available_cash)
          }}</strong>
        </div>
        <div class="overview-card">
          <span>
            冻结资金
            <el-tooltip
              effect="dark"
              content="冻结资金通常来自未完成买入委托的预冻结金额；委托成交或撤单后会自动释放。"
              placement="top"
            >
              <span class="help-dot">?</span>
            </el-tooltip>
          </span>
          <strong>{{ formatMoney(summary.frozen_cash) }}</strong>
          <el-button
            v-if="Number(summary.frozen_cash || 0) > 0"
            link
            type="primary"
            class="overview-link-btn"
            @click="openFrozenCashDetail"
            >查看冻结清单</el-button
          >
        </div>
        <div class="overview-card">
          <span>持仓市值</span>
          <strong>{{ formatMoney(summary.position_market_value) }}</strong>
        </div>
        <div class="overview-card">
          <span>历史盈亏</span>
          <strong :class="profitClass(summary.historical_pnl_amount)">{{
            `${formatMoney(summary.historical_pnl_amount)} ${formatPercent(summary.historical_pnl_rate)}`
          }}</strong>
        </div>
        <div class="overview-card">
          <span>持仓盈亏</span>
          <strong :class="profitClass(summary.position_pnl_amount)">{{
            formatMoney(summary.position_pnl_amount)
          }}</strong>
        </div>
        <div class="overview-card">
          <span>仓位比例</span>
          <strong>{{ formatPercent(summary.position_ratio) }}</strong>
        </div>
      </div>

      <el-alert
        v-if="profitStatAutoFailureAlert.visible"
        :title="profitStatAutoFailureAlert.title"
        :description="profitStatAutoFailureAlert.description"
        type="error"
        :closable="false"
        show-icon
        class="profit-stat-auto-failure-alert"
      >
        <template #default>
          <div class="profit-stat-auto-failure-alert__content">
            <div>{{ profitStatAutoFailureAlert.description }}</div>
            <el-button
              type="danger"
              link
              @click="jumpToProfitAnalysisForManualRetry"
              >前往盈亏分析手动重试</el-button
            >
          </div>
        </template>
      </el-alert>

      <div v-if="currentAccount && isSimulatedAccount" class="trade-mode-card">
        <div class="trade-mode-card__content">
          <div>
            <h3>交易模式</h3>
            <p>{{ currentTradeModeDescription }}</p>
          </div>
          <div class="trade-mode-card__switch">
            <span class="trade-mode-card__label">{{
              currentTradeModeLabel
            }}</span>
            <el-switch
              :model-value="isDebugModeEnabled"
              :loading="debugModeSwitchLoading"
              inline-prompt
              active-text="调试"
              inactive-text="正常"
              @change="handleDebugModeSwitch"
            />
          </div>
        </div>
      </div>

      <div class="account-risk-overview-card">
        <template v-if="!accountRiskOverview.enabled">
          <div
            class="account-risk-overview-header account-risk-overview-header--unbound"
          >
            <div>
              <h3>账号风控概览</h3>
              <p>
                当前交易账号未绑定“账号风控策略”，处于无人值守状态，存在风险！！！
              </p>
            </div>
            <el-button type="danger" @click="goToAccountRiskStrategy"
              >去绑定账号风控策略</el-button
            >
          </div>
          <el-alert
            title="未绑定账号风控策略时，手动交易与自动化策略均缺少账号级仓位、预算、持仓数量和浮亏边界约束。"
            type="error"
            :closable="false"
            show-icon
          />
        </template>
        <template v-else>
          <div class="account-risk-overview-header">
            <div>
              <h3>账号风控概览</h3>
              <p>
                当前账号已绑定
                EXEC_ACCOUNT_RISK_BASE，以下关键参数会同时约束手动交易与自动化策略。
              </p>
            </div>
          </div>
          <div class="account-risk-overview-sections">
            <section class="account-risk-overview-section">
              <div class="account-risk-overview-section__header">
                <h4>风控边界</h4>
                <p>
                  这些是账号风控策略本身设定的边界参数，决定下面那些余量是如何计算出来的。
                </p>
              </div>
              <div class="account-risk-overview-grid">
                <div
                  v-for="item in accountRiskOverview.boundaryItems"
                  :key="item.label"
                  class="account-risk-overview-item"
                  :class="{
                    'is-loss-threshold': item.type === 'loss-threshold',
                  }"
                >
                  <span>{{ item.label }}</span>
                  <strong>{{ item.value }}</strong>
                </div>
              </div>
            </section>

            <section class="account-risk-overview-section">
              <div class="account-risk-overview-section__header">
                <h4>当前可操作余量</h4>
                <p>
                  把当前还能不能开仓、还能用多少预算，以及买入卖出做T是否可执行，放到更靠近下方操作区的位置。
                </p>
              </div>
              <div class="account-risk-permission-list">
                <div
                  v-for="item in accountRiskOverview.permissionItems"
                  :key="item.label"
                  class="account-risk-permission-chip"
                  :class="item.allowed ? 'is-allowed' : 'is-blocked'"
                >
                  <span>{{ item.label }}</span>
                  <strong>{{ item.value }}</strong>
                </div>
              </div>
              <div class="account-risk-overview-grid">
                <div
                  v-for="item in accountRiskOverview.capacityItems"
                  :key="item.label"
                  class="account-risk-overview-item"
                >
                  <span>{{ item.label }}</span>
                  <strong>{{ item.value }}</strong>
                  <small
                    v-if="item.description"
                    class="account-risk-overview-item__desc"
                    >{{ item.description }}</small
                  >
                </div>
              </div>
              <div
                v-if="accountRiskOverview.warnings.length"
                class="account-risk-warning-list"
              >
                <div
                  v-for="warning in accountRiskOverview.warnings"
                  :key="warning"
                  class="account-risk-warning-item"
                >
                  {{ warning }}
                </div>
              </div>
            </section>
          </div>
        </template>
      </div>

      <div class="auto-strategy-overview-card">
        <div class="auto-strategy-overview-header">
          <h3>自动执行策略概览</h3>
          <p>展示当前账号已绑定策略的执行状态与股票黑白名单覆盖情况。</p>
        </div>
        <el-alert
          v-if="autoStrategyExecutionAlert.visible"
          :title="autoStrategyExecutionAlert.title"
          :description="autoStrategyExecutionAlert.description"
          :type="autoStrategyExecutionAlert.type"
          :closable="false"
          show-icon
          class="auto-strategy-execution-alert"
        />
        <el-table
          :data="autoStrategyOverviewRows"
          border
          size="small"
          empty-text="当前账号暂无策略绑定"
        >
          <el-table-column
            prop="strategy_type_label"
            label="策略类型"
            min-width="130"
          />
          <el-table-column
            prop="strategy_name"
            label="策略名称"
            min-width="180"
          />
          <el-table-column
            prop="strategy_code"
            label="策略编码"
            min-width="180"
          />
          <el-table-column prop="enabled_text" label="启用" width="90" />
          <el-table-column label="实际执行状态" min-width="220">
            <template #default="scope">
              <div class="auto-strategy-status-cell">
                <el-tag
                  size="small"
                  :type="
                    getAutoStrategyStatusTagType(
                      scope.row.actual_execution_status
                    )
                  "
                >
                  {{ scope.row.actual_execution_status_label }}
                </el-tag>
                <span
                  v-if="scope.row.actual_execution_hint"
                  class="auto-strategy-status-hint"
                >
                  {{ scope.row.actual_execution_hint }}
                </span>
              </div>
            </template>
          </el-table-column>
          <el-table-column
            prop="last_execute_time_text"
            label="最近执行时间"
            min-width="140"
          />
          <el-table-column
            prop="last_execute_result_text"
            label="最近执行结果"
            min-width="180"
          />
          <el-table-column label="股票黑白名单状态" min-width="280">
            <template #default="scope">
              <div class="auto-strategy-stock-filter-cell">
                <span>{{ scope.row.stock_filter_mode_label }}</span>
                <span
                  v-if="scope.row.stock_filter_stocks.length"
                  class="auto-strategy-stock-filter-list"
                >
                  <el-link
                    v-for="stock in scope.row.stock_filter_stocks"
                    :key="`auto-strategy-stock-filter-${scope.row.id}-${stock.key}`"
                    type="primary"
                    :underline="false"
                    @click="openStockFinance(stock)"
                  >
                    {{ formatStockFilterStock(stock) }}
                  </el-link>
                </span>
              </div>
            </template>
          </el-table-column>
        </el-table>
      </div>

      <el-tabs v-model="activeTab">
        <el-tab-pane label="持仓" name="position" lazy>
          <div class="tab-toolbar">
            <el-space>
              <el-button
                type="warning"
                :loading="chipPriceGenerateLoading"
                :disabled="!positions.length"
                @click="handleGenerateChipPrices"
                >{{ manualChipPriceButtonLabel }}</el-button
              >
              <el-button
                :disabled="!positions.length"
                @click="openSelfSelectedQuotesForPositions"
                >查看自选行情</el-button
              >
              <el-button
                :loading="positionRefreshLoading"
                @click="refreshPositionsOnly()"
                >刷新持仓与行情</el-button
              >
            </el-space>
          </div>
          <el-alert
            :title="manualChipPriceWindowNotice"
            type="info"
            :closable="false"
            show-icon
            class="position-chip-alert"
          />
          <el-alert
            v-if="positionCapabilityNotice"
            :title="positionCapabilityNotice"
            type="warning"
            :closable="false"
            show-icon
          />
          <PositionTable
            :items="positions"
            :show-total-quantity="true"
            :show-sellable-quantity="true"
            :show-frozen-quantity="true"
            :show-position-ratio="true"
            :show-holding-days="true"
            :show-holding-date-range="true"
            :disable-created-time-holding-fallback="isQmtAccount"
            :show-actions="true"
            :show-edit-action="isSimulatedAccount"
            :show-sell-action="true"
            :show-trade-action="true"
            action-mode="main"
            :action-column-width="200"
            @edit="openEditPositionDialog"
            @sell="(row) => presetOrder('SELL', row)"
            @trade="viewTradeHistory"
          />
        </el-tab-pane>

        <el-tab-pane label="自动化策略" name="strategy" lazy>
          <StrategyPanel
            v-if="currentAccount && supportsStrategyAutomation"
            :account-id="activeAccountId"
            :account-total-asset="summary.current_total_asset"
            :log-jump-signal="strategyLogJumpSignal"
          />
          <el-alert
            v-else
            :title="strategyAutomationAlertTitle"
            type="info"
            :closable="false"
            show-icon
          />
        </el-tab-pane>

        <el-tab-pane
          v-if="supportsTradeExecutorTab"
          label="交易执行器"
          name="trade-executor"
          lazy
        >
          <TradeExecutorPanel
            :account-id="activeAccountId"
            :accounts="accounts"
            :current-account="currentAccount"
            @jump-strategy-log="handleTradeExecutorJumpStrategy"
            @jump-order-query="handleTradeExecutorJumpOrderQuery"
          />
        </el-tab-pane>

        <el-tab-pane label="T仓监控" name="t-position-monitor" lazy>
          <TPositionMonitorPanel
            v-if="currentAccount"
            :account-id="Number(activeAccountId)"
            :positions="positions"
          />
        </el-tab-pane>

        <el-tab-pane label="买入" name="buy" lazy>
          <div class="tab-toolbar">
            <el-space>
              <el-button
                :loading="positionRefreshLoading"
                @click="refreshPositionsOnly()"
                >刷新持仓与行情</el-button
              >
            </el-space>
          </div>
          <div class="order-tab-grid">
            <div class="form-panel">
              <el-form :model="buyForm" label-width="100px">
                <el-form-item label="股票搜索" :error="buyValidation.stock">
                  <div class="stock-search-row">
                    <el-select
                      v-model="selectedBuyStock"
                      value-key="key"
                      filterable
                      remote
                      reserve-keyword
                      placeholder="查询（名称/代码/拼音首字母）"
                      :remote-method="searchBuyStocks"
                      :loading="stockSearchLoading"
                      class="full-width"
                      @change="(stock) => applyStockSelection(stock, buyForm)"
                    >
                      <el-option
                        v-for="stock in stockSearchOptions"
                        :key="stock.key"
                        :label="stock.label"
                        :value="stock"
                      />
                    </el-select>
                    <el-button
                      @click="
                        refreshSelectedStock(selectedBuyStock, buyForm, 'buy')
                      "
                      >刷新</el-button
                    >
                  </div>
                </el-form-item>
                <el-form-item label="股票代码">
                  <el-input
                    v-model="buyForm.stock_code"
                    disabled
                    placeholder="自动回填"
                  />
                </el-form-item>
                <el-form-item label="股票名称">
                  <el-input
                    v-model="buyForm.stock_name"
                    disabled
                    placeholder="自动回填"
                  />
                </el-form-item>
                <el-form-item label="交易所">
                  <el-input
                    :model-value="getExchangeLabel(buyForm.exchange_code)"
                    disabled
                    placeholder="自动回填"
                  />
                </el-form-item>
                <el-form-item label="当前价格">
                  <el-input
                    :model-value="formatMoney(getSelectedStockPrice(buyForm))"
                    disabled
                    placeholder="自动回填"
                  />
                </el-form-item>
                <el-alert
                  :title="currentTradeModeFormHint"
                  type="info"
                  :closable="false"
                  show-icon
                  class="trade-mode-alert"
                />
                <el-form-item label="委托类型">
                  <el-radio-group v-model="buyForm.order_type">
                    <el-radio-button label="MARKET">市价</el-radio-button>
                    <el-radio-button label="LIMIT">限价</el-radio-button>
                  </el-radio-group>
                </el-form-item>
                <el-form-item
                  label="委托价格"
                  :error="buyValidation.orderPrice"
                >
                  <el-input-number
                    v-model="buyForm.order_price"
                    :disabled="buyForm.order_type === 'MARKET'"
                    :precision="2"
                    :min="0"
                    class="full-width"
                  />
                </el-form-item>
                <el-form-item label="数量" :error="buyValidation.quantity">
                  <el-input-number
                    v-model="buyForm.order_quantity"
                    :min="getBuyOrderQuantityMin()"
                    :step="getOrderQuantityStep(buyForm.exchange_code)"
                    class="full-width"
                  />
                  <div
                    v-if="buyRiskSummary.enabled"
                    class="quantity-helper-text"
                    :class="{ 'is-disabled': !canApplyBuyRiskMaxQuantity() }"
                    @click="applyBuyRiskMaxQuantity"
                    :title="
                      canApplyBuyRiskMaxQuantity()
                        ? '点击后自动填入数量'
                        : '请先选择股票并确认可用买入价格'
                    "
                  >
                    最多可买 {{ buyRiskSummary.maxBuyQuantity }} 股，点击填入
                  </div>
                </el-form-item>
                <el-form-item label="快捷仓位">
                  <div class="quick-ratio-row">
                    <el-button
                      v-for="item in ORDER_QUICK_OPTIONS"
                      :key="`buy_${item.value}`"
                      size="small"
                      plain
                      :disabled="!canUseQuickRatio('BUY', buyForm, item.value)"
                      @click="applyQuickRatio('BUY', item.value)"
                    >
                      {{ item.label }}
                    </el-button>
                    <span class="quick-ratio-hint"
                      >按当前可用资金估算可买数量</span
                    >
                  </div>
                </el-form-item>
                <el-form-item label="交易原因">
                  <el-input
                    v-model="buyForm.trade_reason"
                    type="textarea"
                    :rows="3"
                  />
                </el-form-item>
                <div class="order-estimate-card">
                  <div class="order-estimate-item">
                    <span>预计成交金额</span>
                    <strong>{{ formatMoney(buyEstimate.amount) }}</strong>
                  </div>
                  <div class="order-estimate-item">
                    <span>预计手续费</span>
                    <strong>{{ formatMoney(buyEstimate.fee) }}</strong>
                  </div>
                  <div class="order-estimate-item">
                    <span>预计冻结资金</span>
                    <strong>{{ formatMoney(buyEstimate.frozenCash) }}</strong>
                  </div>
                  <div class="order-estimate-item">
                    <span>当前可用资金</span>
                    <strong
                      :class="buyEstimate.insufficient ? 'profit-down' : ''"
                      >{{ formatMoney(summary.available_cash) }}</strong
                    >
                  </div>
                </div>
                <div v-if="buyRiskSummary.enabled" class="risk-limit-card">
                  <div class="risk-limit-title">买入参考</div>
                  <div class="risk-limit-grid">
                    <div class="risk-limit-item">
                      <span>风控单份分块金额</span>
                      <strong
                        >{{ formatMoney(buyRiskSummary.slotAmount) }} 元</strong
                      >
                    </div>
                  </div>
                </div>
                <div v-if="buyValidation.form" class="form-error-text">
                  {{ buyValidation.form }}
                </div>
                <el-form-item>
                  <el-button
                    type="primary"
                    :loading="actionLoading"
                    :disabled="!canSubmitBuyOrder"
                    @click="submitOrder('BUY')"
                    >提交买入委托</el-button
                  >
                </el-form-item>
              </el-form>
            </div>

            <div class="quick-position-card">
              <div class="quick-position-header">
                <h3>当前持股列表</h3>
                <span>点击“选中买入”可快速带入股票搜索</span>
              </div>
              <PositionTable
                :items="buyQuickPositions"
                empty-text="当前无持仓，可直接搜索股票下单"
                :max-height="520"
                name-label="股票名称"
                total-quantity-label="总持仓"
                :show-total-quantity="true"
                :show-sellable-quantity="true"
                :show-frozen-quantity="true"
                :show-position-ratio="true"
                :show-actions="true"
                action-mode="buy"
                :action-column-width="120"
                @buy-select="(row) => quickSelectPosition('BUY', row)"
              />
            </div>
          </div>
        </el-tab-pane>

        <el-tab-pane label="卖出" name="sell" lazy>
          <div class="tab-toolbar">
            <el-space>
              <el-button
                :loading="positionRefreshLoading"
                @click="refreshPositionsOnly()"
                >刷新持仓与行情</el-button
              >
            </el-space>
          </div>
          <div class="order-tab-grid">
            <div class="form-panel">
              <el-form :model="sellForm" label-width="100px">
                <el-form-item label="股票搜索" :error="sellValidation.stock">
                  <div class="stock-search-row">
                    <el-select
                      v-model="selectedSellStock"
                      value-key="key"
                      filterable
                      remote
                      reserve-keyword
                      placeholder="查询（名称/代码/拼音首字母）"
                      :remote-method="searchSellStocks"
                      :loading="stockSearchLoading"
                      class="full-width"
                      @change="(stock) => applyStockSelection(stock, sellForm)"
                    >
                      <el-option
                        v-for="stock in stockSearchOptions"
                        :key="stock.key"
                        :label="stock.label"
                        :value="stock"
                      />
                    </el-select>
                    <el-button
                      @click="
                        refreshSelectedStock(
                          selectedSellStock,
                          sellForm,
                          'sell'
                        )
                      "
                      >刷新</el-button
                    >
                  </div>
                </el-form-item>
                <el-form-item label="股票代码">
                  <el-input
                    v-model="sellForm.stock_code"
                    disabled
                    placeholder="自动回填"
                  />
                </el-form-item>
                <el-form-item label="股票名称">
                  <el-input
                    v-model="sellForm.stock_name"
                    disabled
                    placeholder="自动回填"
                  />
                </el-form-item>
                <el-form-item label="交易所">
                  <el-input
                    :model-value="getExchangeLabel(sellForm.exchange_code)"
                    disabled
                    placeholder="自动回填"
                  />
                </el-form-item>
                <el-form-item label="当前价格">
                  <el-input
                    :model-value="formatMoney(getSelectedStockPrice(sellForm))"
                    disabled
                    placeholder="自动回填"
                  />
                </el-form-item>
                <el-alert
                  :title="currentTradeModeFormHint"
                  type="info"
                  :closable="false"
                  show-icon
                  class="trade-mode-alert"
                />
                <el-form-item label="委托类型">
                  <el-radio-group v-model="sellForm.order_type">
                    <el-radio-button label="MARKET">市价</el-radio-button>
                    <el-radio-button label="LIMIT">限价</el-radio-button>
                  </el-radio-group>
                </el-form-item>
                <el-form-item
                  label="委托价格"
                  :error="sellValidation.orderPrice"
                >
                  <el-input-number
                    v-model="sellForm.order_price"
                    :disabled="sellForm.order_type === 'MARKET'"
                    :precision="2"
                    :min="0"
                    class="full-width"
                  />
                </el-form-item>
                <el-form-item label="数量" :error="sellValidation.quantity">
                  <el-input-number
                    v-model="sellForm.order_quantity"
                    :min="getMinOrderQuantity(sellForm.exchange_code)"
                    :step="getOrderQuantityStep(sellForm.exchange_code)"
                    class="full-width"
                  />
                </el-form-item>
                <el-form-item label="快捷仓位">
                  <div class="quick-ratio-row">
                    <el-button
                      v-for="item in ORDER_QUICK_OPTIONS"
                      :key="`sell_${item.value}`"
                      size="small"
                      plain
                      :disabled="
                        !canUseQuickRatio('SELL', sellForm, item.value)
                      "
                      @click="applyQuickRatio('SELL', item.value)"
                    >
                      {{ item.label }}
                    </el-button>
                    <span class="quick-ratio-hint"
                      >按当前可卖数量估算委托股数</span
                    >
                  </div>
                </el-form-item>
                <el-form-item label="交易原因">
                  <el-input
                    v-model="sellForm.trade_reason"
                    type="textarea"
                    :rows="3"
                  />
                </el-form-item>
                <div class="order-estimate-card">
                  <div class="order-estimate-item">
                    <span>预计成交金额</span>
                    <strong>{{ formatMoney(sellEstimate.amount) }}</strong>
                  </div>
                  <div class="order-estimate-item">
                    <span>预计手续费</span>
                    <strong>{{ formatMoney(sellEstimate.fee) }}</strong>
                  </div>
                  <div class="order-estimate-item">
                    <span>预计到账金额</span>
                    <strong>{{ formatMoney(sellEstimate.netAmount) }}</strong>
                  </div>
                  <div class="order-estimate-item">
                    <span>当前可卖数量</span>
                    <strong
                      :class="sellEstimate.insufficient ? 'profit-down' : ''"
                      >{{ sellEstimate.sellableQuantity }}</strong
                    >
                  </div>
                </div>
                <div v-if="sellRiskSummary.enabled" class="risk-limit-card">
                  <div class="risk-limit-title">账号风控卖出参考</div>
                  <div class="risk-limit-grid">
                    <div class="risk-limit-item">
                      <span>当前市场环境</span>
                      <strong>{{ sellRiskSummary.marketRegimeLabel }}</strong>
                    </div>
                    <div class="risk-limit-item">
                      <span>浮亏阈值比例</span>
                      <strong>{{
                        sellRiskSummary.maxFloatingLossPercentText
                      }}</strong>
                    </div>
                    <div class="risk-limit-item">
                      <span>浮亏阈值金额</span>
                      <strong>{{
                        formatMoney(sellRiskSummary.maxFloatingLossAmount)
                      }}</strong>
                    </div>
                    <div class="risk-limit-item">
                      <span>当前可卖股数</span>
                      <strong>{{ sellRiskSummary.sellableQuantity }}</strong>
                    </div>
                  </div>
                  <div class="risk-limit-note">
                    {{ sellRiskSummary.note }}
                  </div>
                </div>
                <div v-if="sellValidation.form" class="form-error-text">
                  {{ sellValidation.form }}
                </div>
                <el-form-item>
                  <el-button
                    type="primary"
                    :loading="actionLoading"
                    :disabled="!canSubmitSellOrder"
                    @click="submitOrder('SELL')"
                    >提交卖出委托</el-button
                  >
                </el-form-item>
              </el-form>
            </div>

            <div class="quick-position-card">
              <div class="quick-position-header">
                <h3>当前持股列表</h3>
                <span>点击“选中卖出”可快速带入股票搜索</span>
              </div>
              <PositionTable
                :items="sellQuickPositions"
                empty-text="暂无可卖持仓"
                :max-height="520"
                name-label="股票名称"
                total-quantity-label="总持仓"
                sellable-quantity-label="可卖数量"
                :show-total-quantity="true"
                :show-sellable-quantity="true"
                :show-frozen-quantity="true"
                :show-position-ratio="true"
                :show-actions="true"
                action-mode="sell"
                :action-column-width="120"
                @sell-select="(row) => quickSelectPosition('SELL', row)"
              />
            </div>
          </div>
        </el-tab-pane>

        <el-tab-pane
          v-if="supportsConditionOrder"
          label="条件单"
          name="condition"
          lazy
        >
          <div class="tab-toolbar">
            <el-space>
              <el-button @click="loadConditionOrders()">刷新条件单</el-button>
            </el-space>
          </div>
          <div class="order-tab-grid">
            <div class="form-panel">
              <el-form :model="conditionForm" label-width="100px">
                <el-form-item label="股票搜索">
                  <div class="stock-search-row">
                    <el-select
                      v-model="selectedConditionStock"
                      value-key="key"
                      filterable
                      remote
                      reserve-keyword
                      placeholder="查询（名称/代码/拼音首字母）"
                      :remote-method="searchConditionStocks"
                      :loading="stockSearchLoading"
                      class="full-width"
                      @change="
                        (stock) =>
                          applyStockSelection(stock, conditionForm, {
                            syncPrice: true,
                          })
                      "
                    >
                      <el-option
                        v-for="stock in stockSearchOptions"
                        :key="stock.key"
                        :label="stock.label"
                        :value="stock"
                      />
                    </el-select>
                    <el-button
                      @click="
                        refreshSelectedStock(
                          selectedConditionStock,
                          conditionForm,
                          'condition'
                        )
                      "
                      >刷新</el-button
                    >
                  </div>
                </el-form-item>
                <el-form-item label="股票代码">
                  <el-input v-model="conditionForm.stock_code" disabled />
                </el-form-item>
                <el-form-item label="股票名称">
                  <el-input v-model="conditionForm.stock_name" disabled />
                </el-form-item>
                <el-form-item label="触发类型">
                  <el-select v-model="conditionForm.trigger_type">
                    <el-option label="最新价 ≥ 触发价" value="LAST_PRICE_GE" />
                    <el-option label="最新价 ≤ 触发价" value="LAST_PRICE_LE" />
                    <el-option
                      label="涨跌幅 ≥ 阈值"
                      value="PERCENT_CHANGE_GE"
                    />
                    <el-option
                      label="涨跌幅 ≤ 阈值"
                      value="PERCENT_CHANGE_LE"
                    />
                  </el-select>
                </el-form-item>
                <el-form-item label="触发价/阈值">
                  <el-input-number
                    v-model="conditionForm.trigger_price"
                    :precision="2"
                    :min="0"
                    class="full-width"
                  />
                </el-form-item>
                <el-form-item label="方向">
                  <el-radio-group v-model="conditionForm.direction">
                    <el-radio-button label="BUY">买入</el-radio-button>
                    <el-radio-button label="SELL">卖出</el-radio-button>
                  </el-radio-group>
                </el-form-item>
                <el-form-item label="委托类型">
                  <el-radio-group v-model="conditionForm.order_type">
                    <el-radio-button label="LIMIT">限价</el-radio-button>
                    <el-radio-button label="MARKET">市价</el-radio-button>
                  </el-radio-group>
                </el-form-item>
                <el-form-item label="委托价格">
                  <el-input-number
                    v-model="conditionForm.order_price"
                    :disabled="conditionForm.order_type === 'MARKET'"
                    :precision="2"
                    :min="0"
                    class="full-width"
                  />
                </el-form-item>
                <el-form-item label="委托数量">
                  <el-input-number
                    v-model="conditionForm.order_quantity"
                    :min="getMinOrderQuantity(conditionForm.exchange_code)"
                    :step="getOrderQuantityStep(conditionForm.exchange_code)"
                    class="full-width"
                  />
                </el-form-item>
                <el-form-item label="备注">
                  <el-input
                    v-model="conditionForm.remark"
                    type="textarea"
                    :rows="3"
                  />
                </el-form-item>
                <el-form-item>
                  <el-button
                    type="primary"
                    :loading="actionLoading"
                    @click="submitConditionOrder"
                    >提交条件单</el-button
                  >
                </el-form-item>
              </el-form>
            </div>

            <div class="quick-position-card">
              <div class="quick-position-header">
                <h3>条件单列表</h3>
                <span>当前仅展示券商原生条件单</span>
              </div>
              <el-table :data="conditionOrders" border :max-height="520">
                <el-table-column
                  prop="stock_name"
                  label="股票名称"
                  min-width="120"
                />
                <el-table-column prop="stock_code" label="代码" width="120" />
                <el-table-column label="触发条件" min-width="160">
                  <template #default="scope">{{
                    getConditionTriggerLabel(scope.row)
                  }}</template>
                </el-table-column>
                <el-table-column label="方向" width="80">
                  <template #default="scope">{{
                    getDirectionLabel(scope.row.direction)
                  }}</template>
                </el-table-column>
                <el-table-column label="委托类型" width="90">
                  <template #default="scope">{{
                    getOrderTypeLabel(scope.row.order_type)
                  }}</template>
                </el-table-column>
                <el-table-column
                  prop="order_quantity"
                  label="数量"
                  width="90"
                  sortable
                />
                <el-table-column label="状态" width="110">
                  <template #default="scope">
                    <el-tag
                      :type="getConditionStatusTagType(scope.row.status)"
                      effect="light"
                      >{{ getConditionStatusLabel(scope.row.status) }}</el-tag
                    >
                  </template>
                </el-table-column>
                <el-table-column label="创建时间" min-width="180">
                  <template #default="scope">{{
                    formatDateTime(scope.row.created_time)
                  }}</template>
                </el-table-column>
                <el-table-column label="操作" width="90" fixed="right">
                  <template #default="scope">
                    <el-button
                      link
                      type="danger"
                      @click="cancelOneCondition(scope.row)"
                      >撤销</el-button
                    >
                  </template>
                </el-table-column>
              </el-table>
            </div>
          </div>
        </el-tab-pane>

        <el-tab-pane label="撤单" name="cancel" lazy>
          <div class="tab-toolbar">
            <el-space>
              <el-button @click="loadOrders(true)">刷新未完成委托</el-button>
              <el-button
                type="danger"
                plain
                :loading="batchCancelLoading"
                :disabled="!selectedOpenOrderIds.length || batchCancelLoading"
                @click="batchCancel"
                >批量撤单</el-button
              >
            </el-space>
          </div>
          <el-table
            :data="visibleOpenOrders"
            border
            @selection-change="handleOpenOrderSelection"
          >
            <el-table-column type="selection" width="50" />
            <el-table-column
              prop="stock_name"
              label="股票名称"
              min-width="100"
            />
            <el-table-column prop="stock_code" label="代码" width="120" />
            <el-table-column label="方向" width="90">
              <template #default="scope">{{
                getDirectionLabel(scope.row.direction)
              }}</template>
            </el-table-column>
            <el-table-column label="类型" width="90">
              <template #default="scope">{{
                getOrderTypeLabel(scope.row.order_type)
              }}</template>
            </el-table-column>
            <el-table-column label="状态" width="120">
              <template #default="scope">
                <el-tag
                  :type="getOrderStatusTagType(scope.row.order_status)"
                  effect="light"
                  >{{ getOrderStatusLabel(scope.row.order_status) }}</el-tag
                >
              </template>
            </el-table-column>
            <el-table-column
              prop="order_quantity"
              label="委托数量"
              width="100"
            />
            <el-table-column
              prop="filled_quantity"
              label="已成交"
              width="100"
            />
            <el-table-column label="委托价" width="110">
              <template #default="scope">{{
                formatMoney(scope.row.order_price)
              }}</template>
            </el-table-column>
            <el-table-column label="委托时间" min-width="180">
              <template #default="scope">{{
                formatDateTime(scope.row.placed_time)
              }}</template>
            </el-table-column>
            <el-table-column label="交易原因" min-width="260">
              <template #default="scope">
                <div
                  class="trade-reason-text"
                  :title="formatTradeReason(scope.row.trade_reason)"
                >
                  <template
                    v-if="formatTradeReasonItems(scope.row.trade_reason).length"
                  >
                    <div
                      v-for="(item, index) in formatTradeReasonItems(
                        scope.row.trade_reason
                      )"
                      :key="`${scope.row.id || scope.row.order_no || scope.row.trade_no || 'reason'}-${index}`"
                      class="trade-reason-item"
                    >
                      <span v-if="item.label" class="trade-reason-label">{{
                        item.label
                      }}</span>
                      <span class="trade-reason-value">{{ item.value }}</span>
                    </div>
                  </template>
                  <span v-else>--</span>
                </div>
              </template>
            </el-table-column>
            <el-table-column label="交易前持仓快照" width="140">
              <template #default="scope">
                <el-popover
                  v-if="scope.row.pre_trade_position_snapshot_json"
                  placement="left"
                  :width="520"
                  trigger="click"
                >
                  <pre class="snapshot-pre">{{
                    formatSnapshotJson(
                      scope.row.pre_trade_position_snapshot_json
                    )
                  }}</pre>
                  <template #reference>
                    <el-button link type="primary">查看快照</el-button>
                  </template>
                </el-popover>
                <span v-else class="muted-placeholder">--</span>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="100" fixed="right">
              <template #default="scope">
                <el-button
                  link
                  type="danger"
                  :loading="isCancelingOrder(scope.row.id)"
                  :disabled="
                    batchCancelLoading || isCancelingOrder(scope.row.id)
                  "
                  @click="cancelOne(scope.row)"
                  >撤单</el-button
                >
              </template>
            </el-table-column>
          </el-table>
        </el-tab-pane>

        <el-tab-pane
          v-if="showTransferTab"
          label="资金管理"
          name="transfer"
          lazy
        >
          <el-tabs
            v-model="activeFundManagementTab"
            class="fund-management-tabs"
          >
            <el-tab-pane label="最大可用资金" name="max-available-cash" lazy>
              <div class="fund-limit-panel" v-loading="maxAvailableCashLoading">
                <div class="fund-limit-metrics">
                  <div class="fund-limit-metric-item">
                    <span class="metric-label">实际可用资金</span>
                    <span class="metric-value"
                      >¥
                      {{
                        formatMoney(
                          maxAvailableCashOverview.actual_available_cash
                        )
                      }}</span
                    >
                  </div>
                  <div class="fund-limit-metric-item">
                    <span class="metric-label">当前可用资金</span>
                    <span class="metric-value"
                      >¥
                      {{
                        formatMoney(maxAvailableCashOverview.available_cash)
                      }}</span
                    >
                  </div>
                  <div class="fund-limit-metric-item">
                    <span class="metric-label">不可交易可用资金</span>
                    <span class="metric-value"
                      >¥
                      {{
                        formatMoney(
                          maxAvailableCashOverview.non_tradable_available_cash
                        )
                      }}</span
                    >
                  </div>
                </div>
                <el-form
                  :model="maxAvailableCashForm"
                  label-width="140px"
                  class="fund-limit-form"
                >
                  <el-form-item label="启用最大可用资金">
                    <el-switch
                      v-model="maxAvailableCashForm.enabled"
                      @change="markMaxAvailableCashFormDirty"
                    />
                  </el-form-item>
                  <el-form-item label="快捷额度">
                    <el-radio-group
                      v-model="maxAvailableCashForm.mode"
                      @change="handleMaxAvailableCashModeChange"
                    >
                      <el-radio label="CUSTOM">自定义</el-radio>
                      <el-radio label="RATIO_1_2">1/2</el-radio>
                      <el-radio label="RATIO_1_3">1/3</el-radio>
                      <el-radio label="RATIO_1_4">1/4</el-radio>
                      <el-radio label="RATIO_1_5">1/5</el-radio>
                    </el-radio-group>
                  </el-form-item>
                  <el-form-item label="最大可用资金">
                    <el-input-number
                      v-model="maxAvailableCashForm.max_available_cash"
                      :min="0"
                      :precision="2"
                      @change="markMaxAvailableCashFormDirty"
                      :disabled="
                        !maxAvailableCashForm.enabled ||
                        maxAvailableCashForm.mode !== 'CUSTOM'
                      "
                      class="full-width"
                    />
                    <div class="amount-chinese-hint">
                      金额大写：{{
                        formatChineseMoney(
                          maxAvailableCashForm.max_available_cash
                        )
                      }}
                    </div>
                  </el-form-item>
                  <el-form-item>
                    <el-button
                      type="primary"
                      :loading="maxAvailableCashSaving"
                      :disabled="!canSaveMaxAvailableCashSettings"
                      @click="saveMaxAvailableCashSettings"
                      >保存设置</el-button
                    >
                  </el-form-item>
                </el-form>
                <el-alert
                  :closable="false"
                  show-icon
                  type="info"
                  title="不可交易可用资金 = 账号总可用资金 - 账号当前可用资金。开启后只允许“当前可用资金”参与交易。"
                />
              </div>
            </el-tab-pane>

            <el-tab-pane label="转账" name="transfer-sub" lazy>
              <div class="transfer-grid">
                <div class="form-panel">
                  <h3>入金</h3>
                  <el-form :model="depositForm" label-width="100px">
                    <el-form-item label="金额">
                      <el-input-number
                        v-model="depositForm.amount"
                        :min="0"
                        :precision="2"
                        class="full-width"
                      />
                      <div class="amount-chinese-hint">
                        金额大写：{{ formatChineseMoney(depositForm.amount) }}
                      </div>
                    </el-form-item>
                    <el-form-item label="原因">
                      <el-input v-model="depositForm.reason" />
                    </el-form-item>
                    <el-form-item>
                      <el-button
                        type="primary"
                        :loading="actionLoading"
                        @click="submitTransfer('deposit')"
                        >确认入金</el-button
                      >
                    </el-form-item>
                  </el-form>
                </div>
                <div class="form-panel">
                  <h3>出金</h3>
                  <el-form :model="withdrawForm" label-width="100px">
                    <el-form-item label="金额">
                      <el-input-number
                        v-model="withdrawForm.amount"
                        :min="0"
                        :precision="2"
                        class="full-width"
                      />
                      <div class="amount-chinese-hint">
                        金额大写：{{ formatChineseMoney(withdrawForm.amount) }}
                      </div>
                    </el-form-item>
                    <el-form-item label="原因">
                      <el-input v-model="withdrawForm.reason" />
                    </el-form-item>
                    <el-form-item>
                      <el-button
                        type="warning"
                        :loading="actionLoading"
                        @click="submitTransfer('withdraw')"
                        >确认出金</el-button
                      >
                    </el-form-item>
                  </el-form>
                </div>
              </div>

              <el-table :data="pagedTransferCashFlows" border>
                <el-table-column
                  prop="stock_name"
                  label="股票名称"
                  min-width="100"
                />
                <el-table-column prop="stock_code" label="代码" width="120" />
                <el-table-column label="类型" width="140">
                  <template #default="scope">{{
                    getFlowTypeLabel(scope.row.flow_type)
                  }}</template>
                </el-table-column>
                <el-table-column label="方向" width="100">
                  <template #default="scope">{{
                    getFlowDirectionLabel(scope.row.direction)
                  }}</template>
                </el-table-column>
                <el-table-column label="金额" width="140">
                  <template #default="scope">{{
                    formatMoney(scope.row.amount)
                  }}</template>
                </el-table-column>
                <el-table-column label="币种" width="130">
                  <template #default="scope">{{
                    getCurrencyLabel(scope.row.currency)
                  }}</template>
                </el-table-column>
                <el-table-column prop="reason" label="原因" min-width="180" />
                <el-table-column label="时间" min-width="180">
                  <template #default="scope">{{
                    formatDateTime(scope.row.occurred_time)
                  }}</template>
                </el-table-column>
              </el-table>
              <div class="table-pagination">
                <el-pagination
                  v-model:current-page="transferCashFlowPagination.page"
                  v-model:page-size="transferCashFlowPagination.pageSize"
                  background
                  layout="total, sizes, prev, pager, next"
                  :page-sizes="[10, 20, 50, 100]"
                  :total="cashFlows.length"
                />
              </div>
            </el-tab-pane>

            <el-tab-pane
              v-if="isQmtAccount"
              label="手动录入资金流水"
              name="manual-cash-flow"
              lazy
            >
              <div class="tab-toolbar">
                <el-space>
                  <el-button type="primary" @click="openManualCashFlowDialog()"
                    >手动录入</el-button
                  >
                  <el-select
                    v-model="manualCashFlowFilters.flowType"
                    clearable
                    placeholder="类型筛选"
                    style="width: 160px"
                  >
                    <el-option label="入金" value="DEPOSIT" />
                    <el-option label="出金" value="WITHDRAW" />
                    <el-option label="股票分红" value="DIVIDEND" />
                    <el-option label="账户利息" value="INTEREST" />
                  </el-select>
                  <el-date-picker
                    v-model="manualCashFlowFilters.dateRange"
                    type="daterange"
                    value-format="YYYY-MM-DD"
                    range-separator="至"
                    start-placeholder="开始日期"
                    end-placeholder="结束日期"
                  />
                  <el-button type="primary" @click="searchManualCashFlows"
                    >查询</el-button
                  >
                </el-space>
              </div>

              <el-table :data="pagedManualCashFlows" border>
                <el-table-column label="转账日期" min-width="160" sortable>
                  <template #default="scope">{{
                    formatDate(scope.row.occurred_time)
                  }}</template>
                </el-table-column>
                <el-table-column label="类型" width="140">
                  <template #default="scope">{{
                    getFlowTypeLabel(scope.row.flow_type)
                  }}</template>
                </el-table-column>
                <el-table-column label="金额" width="160" sortable>
                  <template #default="scope">{{
                    formatMoney(scope.row.amount)
                  }}</template>
                </el-table-column>
                <el-table-column label="币种" width="130">
                  <template #default="scope">{{
                    getCurrencyLabel(scope.row.currency)
                  }}</template>
                </el-table-column>
                <el-table-column prop="reason" label="原因" min-width="220" />
                <el-table-column label="操作" width="160" fixed="right">
                  <template #default="scope">
                    <el-button
                      link
                      type="primary"
                      @click="openManualCashFlowDialog(scope.row)"
                      >编辑</el-button
                    >
                    <el-button
                      link
                      type="danger"
                      @click="deleteManualCashFlowItem(scope.row)"
                      >删除</el-button
                    >
                  </template>
                </el-table-column>
              </el-table>
              <div class="table-pagination">
                <el-pagination
                  v-model:current-page="manualCashFlowPagination.page"
                  v-model:page-size="manualCashFlowPagination.pageSize"
                  background
                  layout="total, sizes, prev, pager, next"
                  :page-sizes="[10, 20, 50, 100]"
                  :total="manualCashFlows.length"
                />
              </div>
            </el-tab-pane>
          </el-tabs>
        </el-tab-pane>

        <el-tab-pane label="查询" name="query" lazy>
          <div class="query-shell">
            <el-alert
              v-if="queryCapabilityNotice"
              :title="queryCapabilityNotice"
              type="warning"
              :closable="false"
              show-icon
            />
            <el-collapse
              v-if="isRealAccount && activeQueryTab !== 'qmt-reconcile'"
              v-model="queryDiagnosticsCollapse"
              class="query-diagnostics-collapse"
            >
              <el-collapse-item name="activity-diagnostics">
                <template #title>
                  <span class="query-diagnostics-title"
                    >查询数据诊断（当前Tab）</span
                  >
                </template>
                <el-alert
                  v-if="!currentQueryTabDiagnostics"
                  title="当前未获取到诊断数据，请先执行一次查询刷新；若仍为空，请确认后端已升级并重启。"
                  type="warning"
                  :closable="false"
                  show-icon
                  class="query-diagnostics-empty-alert"
                />
                <template v-else>
                  <div
                    class="query-diagnostics-summary"
                    :class="
                      getDiagnosticsSummaryClass(currentQueryTabDiagnostics)
                    "
                  >
                    <el-tag
                      :type="
                        getDiagnosticsAssessmentTagType(
                          currentQueryTabDiagnostics
                        )
                      "
                      effect="light"
                    >
                      {{
                        getDiagnosticsAssessmentLabel(
                          currentQueryTabDiagnostics
                        )
                      }}
                    </el-tag>
                    <p class="query-diagnostics-summary-text">
                      {{
                        getDiagnosticsAssessmentSummary(
                          currentQueryTabDiagnostics
                        )
                      }}
                    </p>
                    <div
                      v-if="
                        getDiagnosticsAssessmentReasons(
                          currentQueryTabDiagnostics
                        ).length
                      "
                      class="query-diagnostics-reasons"
                    >
                      <p
                        v-for="(item, index) in getDiagnosticsAssessmentReasons(
                          currentQueryTabDiagnostics
                        )"
                        :key="`diag-reason-${index}`"
                      >
                        {{ `${index + 1}. ${item}` }}
                      </p>
                    </div>
                    <div
                      v-if="
                        getDiagnosticsAssessmentSuggestions(
                          currentQueryTabDiagnostics
                        ).length
                      "
                      class="query-diagnostics-suggestions"
                    >
                      <strong>后续建议：</strong>
                      <p
                        v-for="(
                          item, index
                        ) in getDiagnosticsAssessmentSuggestions(
                          currentQueryTabDiagnostics
                        )"
                        :key="`diag-suggestion-${index}`"
                      >
                        {{ `${index + 1}. ${item}` }}
                      </p>
                    </div>
                  </div>
                  <div class="query-diagnostics-grid">
                    <div class="query-diagnostics-card">
                      <h4>{{ currentQueryTabDiagnosticsTitle }}</h4>
                      <p>
                        当前Tab记录数（分流后）：{{
                          getDiagnosticsValue(currentQueryTabRowCount)
                        }}
                      </p>
                      <p>
                        券商原始条数：{{
                          getDiagnosticsValue(
                            currentQueryTabDataDiagnostics?.broker_raw_count
                          )
                        }}
                      </p>
                      <p>
                        校验成功条数：{{
                          getDiagnosticsValue(
                            currentQueryTabDataDiagnostics?.validation_success_count
                          )
                        }}
                      </p>
                      <p>
                        校验失败条数：{{
                          getDiagnosticsValue(
                            currentQueryTabDataDiagnostics?.validation_failed_count
                          )
                        }}
                      </p>
                      <p>
                        本地缓存条数：{{
                          getDiagnosticsValue(
                            currentQueryTabDataDiagnostics?.local_cached_count
                          )
                        }}
                      </p>
                      <p>
                        合并总条数（当日+历史）：{{
                          getDiagnosticsValue(currentQueryTabMergedCount)
                        }}
                      </p>
                      <p>
                        冲突条数：{{
                          getDiagnosticsValue(
                            currentQueryTabDataDiagnostics?.conflict_count
                          )
                        }}
                      </p>
                      <p>
                        当日条数：{{
                          getDiagnosticsValue(
                            currentQueryTabDataDiagnostics?.today_count
                          )
                        }}
                      </p>
                      <p>
                        历史条数：{{
                          getDiagnosticsValue(
                            currentQueryTabDataDiagnostics?.history_count
                          )
                        }}
                      </p>
                      <p class="query-diagnostics-tip">
                        {{ currentQueryTabSplitHint }}
                      </p>
                    </div>
                  </div>
                </template>
              </el-collapse-item>
            </el-collapse>
            <div
              v-if="activeQueryTab !== 'qmt-reconcile'"
              class="query-toolbar"
            >
              <el-input
                v-model="queryForm.keyword"
                clearable
                placeholder="股票代码 / 名称"
                class="toolbar-input"
                @keyup.enter="applyQueryFilters"
              />
              <el-input
                v-if="activeQueryTab !== 'cash-flows'"
                v-model="queryForm.orderKeyword"
                clearable
                placeholder="委托号 / 成交号"
                class="toolbar-input"
                @keyup.enter="applyQueryFilters"
              />
              <el-select
                v-model="queryForm.direction"
                clearable
                placeholder="方向"
                class="toolbar-select"
              >
                <el-option label="买入" value="BUY" />
                <el-option label="卖出" value="SELL" />
              </el-select>
              <el-select
                v-if="activeQueryTab !== 'cash-flows'"
                v-model="queryForm.orderStatus"
                clearable
                placeholder="委托状态"
                class="toolbar-select"
              >
                <el-option label="已创建" value="CREATED" />
                <el-option label="等待成交" value="PENDING_MATCH" />
                <el-option label="部分成交" value="PART_FILLED" />
                <el-option label="全部成交" value="FILLED" />
                <el-option label="已撤单" value="CANCELED" />
                <el-option label="已拒绝" value="REJECTED" />
              </el-select>
              <el-select
                v-else
                v-model="queryForm.flowType"
                clearable
                placeholder="流水类型"
                class="toolbar-select"
              >
                <el-option label="入金" value="DEPOSIT" />
                <el-option label="出金" value="WITHDRAW" />
                <el-option label="股票分红" value="DIVIDEND" />
                <el-option label="账户利息" value="INTEREST" />
                <el-option label="冻结" value="FREEZE" />
                <el-option label="解冻" value="UNFREEZE" />
                <el-option label="买入结算" value="BUY_SETTLE" />
                <el-option label="卖出结算" value="SELL_SETTLE" />
                <el-option label="交易费用" value="FEE" />
              </el-select>
              <el-date-picker
                v-model="queryForm.dateRange"
                type="daterange"
                range-separator="至"
                start-placeholder="开始日期"
                end-placeholder="结束日期"
                value-format="YYYY-MM-DD"
                class="toolbar-date-range"
              />
              <el-button
                type="primary"
                @click="applyQueryFilters"
                :loading="querySearchLoading"
                :disabled="querySearchLoading"
                >{{ querySearchLoading ? '搜索中...' : '搜索' }}</el-button
              >
              <el-button
                v-if="activityBatchDeleteEnabled"
                type="danger"
                :loading="activityBatchDeleteLoading"
                :disabled="
                  activityBatchDeleteLoading ||
                  selectedActivityRowCountForActiveTab <= 0
                "
                @click="batchDeleteActivityRows"
              >
                批量删除（{{ selectedActivityRowCountForActiveTab }}）
              </el-button>
              <el-button @click="resetQueryFilters">重置</el-button>
            </div>

            <el-tabs v-model="activeQueryTab" class="query-inner-tabs">
              <el-tab-pane name="today-orders" lazy>
                <template #label>
                  <span class="query-tab-label">
                    当日委托
                    <el-tag
                      v-if="isQueryTabDiagnosticsWarn('today-orders')"
                      type="warning"
                      effect="light"
                      size="small"
                      >警告</el-tag
                    >
                  </span>
                </template>
                <el-table
                  :data="pagedTodayOrders"
                  border
                  @selection-change="
                    (rows) => onActivitySelectionChange('today-orders', rows)
                  "
                >
                  <el-table-column
                    v-if="canDeleteActivityOrder"
                    type="selection"
                    width="48"
                  />
                  <el-table-column
                    prop="order_no"
                    label="订单号"
                    min-width="100"
                  />
                  <el-table-column
                    prop="broker_order_id"
                    label="QMT合同编号"
                    min-width="120"
                  >
                    <template #default="scope">{{
                      scope.row.broker_order_id || '--'
                    }}</template>
                  </el-table-column>
                  <el-table-column
                    prop="stock_name"
                    label="股票名称"
                    min-width="100"
                  />
                  <el-table-column prop="stock_code" label="代码" width="120" />
                  <el-table-column label="委托类型" width="90">
                    <template #default="scope">{{
                      getOrderTypeLabel(scope.row.order_type)
                    }}</template>
                  </el-table-column>
                  <el-table-column label="方向" width="90">
                    <template #default="scope">{{
                      getDirectionLabel(scope.row.direction)
                    }}</template>
                  </el-table-column>
                  <el-table-column label="状态" width="120">
                    <template #default="scope">
                      <el-tag
                        :type="getOrderStatusTagType(scope.row.order_status)"
                        effect="light"
                        >{{
                          getOrderStatusLabel(scope.row.order_status)
                        }}</el-tag
                      >
                    </template>
                  </el-table-column>
                  <el-table-column
                    prop="order_quantity"
                    label="委托数量"
                    width="100"
                  />
                  <el-table-column
                    prop="order_price"
                    label="委托价格"
                    width="100"
                  >
                    <template #default="scope">{{
                      formatMoney(scope.row.order_price)
                    }}</template>
                  </el-table-column>
                  <el-table-column label="已成交金额" width="140">
                    <template #default="scope">{{
                      formatMoney(scope.row.filled_amount)
                    }}</template>
                  </el-table-column>
                  <el-table-column label="关联成交" min-width="180">
                    <template #default="scope">
                      <div class="trade-reason-text">
                        <template
                          v-if="getRelatedTradesByOrderId(scope.row.id).length"
                        >
                          <div class="trade-reason-item">
                            <span class="trade-reason-label">成交笔数：</span>
                            <span class="trade-reason-value">{{
                              `${getRelatedTradesByOrderId(scope.row.id).length} 笔`
                            }}</span>
                          </div>
                          <el-button
                            link
                            type="primary"
                            @click="jumpToRelatedTrades(scope.row)"
                          >
                            查看关联成交
                          </el-button>
                        </template>
                        <span v-else>--</span>
                      </div>
                    </template>
                  </el-table-column>
                  <el-table-column label="交易原因" min-width="280">
                    <template #default="scope">
                      <div
                        class="trade-reason-text"
                        :title="formatTradeReason(scope.row.trade_reason)"
                      >
                        <template
                          v-if="
                            formatTradeReasonItems(scope.row.trade_reason)
                              .length
                          "
                        >
                          <div
                            v-for="(item, index) in formatTradeReasonItems(
                              scope.row.trade_reason
                            )"
                            :key="`${scope.row.id || scope.row.order_no || scope.row.trade_no || 'reason'}-${index}`"
                            class="trade-reason-item"
                          >
                            <span
                              v-if="item.label"
                              class="trade-reason-label"
                              >{{ item.label }}</span
                            >
                            <span class="trade-reason-value">{{
                              item.value
                            }}</span>
                          </div>
                        </template>
                        <span v-else>--</span>
                      </div>
                    </template>
                  </el-table-column>
                  <el-table-column label="交易前持仓快照" width="140">
                    <template #default="scope">
                      <el-popover
                        v-if="scope.row.pre_trade_position_snapshot_json"
                        placement="left"
                        :width="520"
                        trigger="click"
                      >
                        <pre class="snapshot-pre">{{
                          formatSnapshotJson(
                            scope.row.pre_trade_position_snapshot_json
                          )
                        }}</pre>
                        <template #reference>
                          <el-button link type="primary">查看快照</el-button>
                        </template>
                      </el-popover>
                      <span v-else class="muted-placeholder">--</span>
                    </template>
                  </el-table-column>
                  <el-table-column label="委托时间" min-width="180">
                    <template #default="scope">{{
                      formatDateTime(scope.row.placed_time)
                    }}</template>
                  </el-table-column>
                  <el-table-column label="数据存储来源" width="140">
                    <template #default="scope">
                      <el-tag
                        :type="getActivityStorageSourceTagType(scope.row)"
                        effect="light"
                      >
                        {{ getActivityStorageSourceLabel(scope.row) }}
                      </el-tag>
                    </template>
                  </el-table-column>
                  <el-table-column label="已存储到本地" width="130">
                    <template #default="scope">{{
                      getActivityStoredLocalText(scope.row)
                    }}</template>
                  </el-table-column>
                  <el-table-column
                    v-if="canOperateActivityOrders"
                    label="操作"
                    width="170"
                    fixed="right"
                  >
                    <template #default="scope">
                      <el-button
                        v-if="canUpdateActivityOrder"
                        link
                        type="primary"
                        :disabled="!canOperateActivityRow(scope.row)"
                        @click="openOrderEditDialog(scope.row)"
                        >编辑</el-button
                      >
                      <el-button
                        v-if="canDeleteActivityOrder"
                        link
                        type="danger"
                        :disabled="!canOperateActivityRow(scope.row)"
                        @click="deleteActivityOrderRow(scope.row)"
                        >删除</el-button
                      >
                    </template>
                  </el-table-column>
                </el-table>
                <div class="table-pagination">
                  <el-pagination
                    v-model:current-page="queryPagination['today-orders'].page"
                    v-model:page-size="queryPagination['today-orders'].pageSize"
                    background
                    layout="total, sizes, prev, pager, next"
                    :page-sizes="[10, 20, 50, 100]"
                    :total="filteredTodayOrders.length"
                  />
                </div>
              </el-tab-pane>

              <el-tab-pane name="today-trades" lazy>
                <template #label>
                  <span class="query-tab-label">
                    当日成交
                    <el-tag
                      v-if="isQueryTabDiagnosticsWarn('today-trades')"
                      type="warning"
                      effect="light"
                      size="small"
                      >警告</el-tag
                    >
                  </span>
                </template>
                <el-table
                  :data="pagedTodayTrades"
                  border
                  @selection-change="
                    (rows) => onActivitySelectionChange('today-trades', rows)
                  "
                >
                  <el-table-column
                    v-if="isQmtAccount && canDeleteActivityTrade"
                    type="selection"
                    width="48"
                  />
                  <el-table-column
                    prop="trade_no"
                    label="交易号"
                    min-width="100"
                  />
                  <el-table-column
                    prop="broker_order_id"
                    label="QMT合同编号"
                    min-width="120"
                  >
                    <template #default="scope">{{
                      scope.row.broker_order_id || '--'
                    }}</template>
                  </el-table-column>
                  <el-table-column
                    prop="broker_deal_id"
                    label="QMT成交编号"
                    min-width="160"
                  >
                    <template #default="scope">{{
                      scope.row.broker_deal_id || '--'
                    }}</template>
                  </el-table-column>
                  <el-table-column
                    prop="stock_name"
                    label="股票名称"
                    min-width="100"
                  />
                  <el-table-column prop="stock_code" label="代码" width="120" />
                  <el-table-column label="委托类型" width="90">
                    <template #default="scope">{{
                      getOrderTypeLabel(resolveTradeOrderType(scope.row))
                    }}</template>
                  </el-table-column>
                  <el-table-column label="方向" width="90">
                    <template #default="scope">{{
                      getDirectionLabel(scope.row.direction)
                    }}</template>
                  </el-table-column>
                  <el-table-column
                    prop="fill_quantity"
                    label="成交数量"
                    width="100"
                  />
                  <el-table-column label="成交价" width="120">
                    <template #default="scope">{{
                      formatMoney(scope.row.fill_price)
                    }}</template>
                  </el-table-column>
                  <el-table-column label="成交金额" width="140">
                    <template #default="scope">{{
                      formatMoney(scope.row.net_amount)
                    }}</template>
                  </el-table-column>
                  <el-table-column label="关联委托" min-width="280">
                    <template #default="scope">
                      <div class="trade-reason-text">
                        <template v-if="getTradeContextItems(scope.row).length">
                          <div
                            v-for="(item, index) in getTradeContextItems(
                              scope.row
                            )"
                            :key="`${scope.row.trade_no || scope.row.id || 'trade-context'}-${index}`"
                            class="trade-reason-item"
                          >
                            <span
                              v-if="item.label"
                              class="trade-reason-label"
                              >{{ item.label }}</span
                            >
                            <span class="trade-reason-value">{{
                              item.value
                            }}</span>
                          </div>
                          <el-button
                            v-if="scope.row.order_no"
                            link
                            type="primary"
                            @click="jumpToRelatedOrder(scope.row)"
                          >
                            查看关联委托
                          </el-button>
                        </template>
                        <span v-else>--</span>
                      </div>
                    </template>
                  </el-table-column>
                  <el-table-column label="交易原因" min-width="280">
                    <template #default="scope">
                      <div
                        class="trade-reason-text"
                        :title="formatTradeReason(scope.row.trade_reason)"
                      >
                        <template
                          v-if="
                            formatTradeReasonItems(scope.row.trade_reason)
                              .length
                          "
                        >
                          <div
                            v-for="(item, index) in formatTradeReasonItems(
                              scope.row.trade_reason
                            )"
                            :key="`${scope.row.id || scope.row.order_no || scope.row.trade_no || 'reason'}-${index}`"
                            class="trade-reason-item"
                          >
                            <span
                              v-if="item.label"
                              class="trade-reason-label"
                              >{{ item.label }}</span
                            >
                            <span class="trade-reason-value">{{
                              item.value
                            }}</span>
                          </div>
                        </template>
                        <span v-else>--</span>
                      </div>
                    </template>
                  </el-table-column>
                  <el-table-column label="交易前持仓快照" width="140">
                    <template #default="scope">
                      <el-popover
                        v-if="scope.row.pre_trade_position_snapshot_json"
                        placement="left"
                        :width="520"
                        trigger="click"
                      >
                        <pre class="snapshot-pre">{{
                          formatSnapshotJson(
                            scope.row.pre_trade_position_snapshot_json
                          )
                        }}</pre>
                        <template #reference>
                          <el-button link type="primary">查看快照</el-button>
                        </template>
                      </el-popover>
                      <span v-else class="muted-placeholder">--</span>
                    </template>
                  </el-table-column>
                  <el-table-column label="成交时间" min-width="180">
                    <template #default="scope">{{
                      formatDateTime(scope.row.traded_time)
                    }}</template>
                  </el-table-column>
                  <el-table-column label="数据存储来源" width="140">
                    <template #default="scope">
                      <el-tag
                        :type="getActivityStorageSourceTagType(scope.row)"
                        effect="light"
                      >
                        {{ getActivityStorageSourceLabel(scope.row) }}
                      </el-tag>
                    </template>
                  </el-table-column>
                  <el-table-column label="已存储到本地" width="130">
                    <template #default="scope">{{
                      getActivityStoredLocalText(scope.row)
                    }}</template>
                  </el-table-column>
                  <el-table-column
                    v-if="isSimulatedAccount"
                    prop="manual_note"
                    label="人工备注"
                    min-width="140"
                    show-overflow-tooltip
                  />
                  <el-table-column
                    v-if="canOperateActivityTrades"
                    label="操作"
                    width="170"
                    fixed="right"
                  >
                    <template #default="scope">
                      <el-button
                        v-if="canUpdateActivityTrade"
                        link
                        type="primary"
                        :disabled="!canEditActivityTradeRow(scope.row)"
                        @click="openTradeEditDialog(scope.row)"
                        >{{ isSimulatedAccount ? '编辑备注' : '编辑' }}</el-button
                      >
                      <el-button
                        v-if="canDeleteActivityTrade"
                        link
                        type="danger"
                        :disabled="!canEditActivityTradeRow(scope.row)"
                        @click="deleteActivityTradeRow(scope.row)"
                        >{{ isSimulatedAccount ? '回放核查' : '删除' }}</el-button
                      >
                    </template>
                  </el-table-column>
                </el-table>
                <div class="table-pagination">
                  <el-pagination
                    v-model:current-page="queryPagination['today-trades'].page"
                    v-model:page-size="queryPagination['today-trades'].pageSize"
                    background
                    layout="total, sizes, prev, pager, next"
                    :page-sizes="[10, 20, 50, 100]"
                    :total="filteredTodayTrades.length"
                  />
                </div>
              </el-tab-pane>

              <el-tab-pane name="history-orders" lazy>
                <template #label>
                  <span class="query-tab-label">
                    历史委托
                    <el-tag
                      v-if="isQueryTabDiagnosticsWarn('history-orders')"
                      type="warning"
                      effect="light"
                      size="small"
                      >警告</el-tag
                    >
                  </span>
                </template>
                <el-table
                  :data="pagedHistoryOrders"
                  border
                  @selection-change="
                    (rows) => onActivitySelectionChange('history-orders', rows)
                  "
                >
                  <el-table-column
                    v-if="canDeleteActivityOrder"
                    type="selection"
                    width="48"
                  />
                  <el-table-column
                    prop="order_no"
                    label="订单号"
                    min-width="100"
                  />
                  <el-table-column
                    prop="broker_order_id"
                    label="QMT合同编号"
                    min-width="120"
                  >
                    <template #default="scope">{{
                      scope.row.broker_order_id || '--'
                    }}</template>
                  </el-table-column>
                  <el-table-column
                    prop="stock_name"
                    label="股票名称"
                    min-width="100"
                  />
                  <el-table-column prop="stock_code" label="代码" width="120" />
                  <el-table-column label="委托类型" width="90">
                    <template #default="scope">{{
                      getOrderTypeLabel(scope.row.order_type)
                    }}</template>
                  </el-table-column>
                  <el-table-column label="方向" width="90">
                    <template #default="scope">{{
                      getDirectionLabel(scope.row.direction)
                    }}</template>
                  </el-table-column>
                  <el-table-column label="状态" width="120">
                    <template #default="scope">
                      <el-tag
                        :type="getOrderStatusTagType(scope.row.order_status)"
                        effect="light"
                        >{{
                          getOrderStatusLabel(scope.row.order_status)
                        }}</el-tag
                      >
                    </template>
                  </el-table-column>
                  <el-table-column
                    prop="order_quantity"
                    label="委托数量"
                    width="100"
                  />
                  <el-table-column
                    prop="order_price"
                    label="委托价格"
                    width="100"
                  >
                    <template #default="scope">{{
                      formatMoney(scope.row.order_price)
                    }}</template>
                  </el-table-column>
                  <el-table-column label="已成交金额" width="140">
                    <template #default="scope">{{
                      formatMoney(scope.row.filled_amount)
                    }}</template>
                  </el-table-column>
                  <el-table-column label="关联成交" min-width="180">
                    <template #default="scope">
                      <div class="trade-reason-text">
                        <template
                          v-if="getRelatedTradesByOrderId(scope.row.id).length"
                        >
                          <div class="trade-reason-item">
                            <span class="trade-reason-label">成交笔数：</span>
                            <span class="trade-reason-value">{{
                              `${getRelatedTradesByOrderId(scope.row.id).length} 笔`
                            }}</span>
                          </div>
                          <el-button
                            link
                            type="primary"
                            @click="jumpToRelatedTrades(scope.row)"
                          >
                            查看关联成交
                          </el-button>
                        </template>
                        <span v-else>--</span>
                      </div>
                    </template>
                  </el-table-column>
                  <el-table-column label="交易原因" min-width="280">
                    <template #default="scope">
                      <div
                        class="trade-reason-text"
                        :title="formatTradeReason(scope.row.trade_reason)"
                      >
                        <template
                          v-if="
                            formatTradeReasonItems(scope.row.trade_reason)
                              .length
                          "
                        >
                          <div
                            v-for="(item, index) in formatTradeReasonItems(
                              scope.row.trade_reason
                            )"
                            :key="`${scope.row.id || scope.row.order_no || scope.row.trade_no || 'reason'}-${index}`"
                            class="trade-reason-item"
                          >
                            <span
                              v-if="item.label"
                              class="trade-reason-label"
                              >{{ item.label }}</span
                            >
                            <span class="trade-reason-value">{{
                              item.value
                            }}</span>
                          </div>
                        </template>
                        <span v-else>--</span>
                      </div>
                    </template>
                  </el-table-column>
                  <el-table-column label="交易前持仓快照" width="140">
                    <template #default="scope">
                      <el-popover
                        v-if="scope.row.pre_trade_position_snapshot_json"
                        placement="left"
                        :width="520"
                        trigger="click"
                      >
                        <pre class="snapshot-pre">{{
                          formatSnapshotJson(
                            scope.row.pre_trade_position_snapshot_json
                          )
                        }}</pre>
                        <template #reference>
                          <el-button link type="primary">查看快照</el-button>
                        </template>
                      </el-popover>
                      <span v-else class="muted-placeholder">--</span>
                    </template>
                  </el-table-column>
                  <el-table-column label="委托时间" min-width="180">
                    <template #default="scope">{{
                      formatDateTime(scope.row.placed_time)
                    }}</template>
                  </el-table-column>
                  <el-table-column label="数据存储来源" width="140">
                    <template #default="scope">
                      <el-tag
                        :type="getActivityStorageSourceTagType(scope.row)"
                        effect="light"
                      >
                        {{ getActivityStorageSourceLabel(scope.row) }}
                      </el-tag>
                    </template>
                  </el-table-column>
                  <el-table-column label="已存储到本地" width="130">
                    <template #default="scope">{{
                      getActivityStoredLocalText(scope.row)
                    }}</template>
                  </el-table-column>
                  <el-table-column
                    v-if="canOperateActivityOrders"
                    label="操作"
                    width="170"
                    fixed="right"
                  >
                    <template #default="scope">
                      <el-button
                        v-if="canUpdateActivityOrder"
                        link
                        type="primary"
                        @click="isSimulatedAccount ? openLedgerTradeEdit(scope.row, 'order') : openOrderEditDialog(scope.row)"
                        :disabled="isSimulatedAccount ? !canEditActivityTradeRow(scope.row) || ledgerTradeBusy : !canOperateActivityRow(scope.row)"
                        >编辑</el-button
                      >
                      <el-button
                        v-if="canDeleteActivityOrder"
                        link
                        type="danger"
                        :disabled="!canOperateActivityRow(scope.row)"
                        @click="deleteActivityOrderRow(scope.row)"
                        >删除</el-button
                      >
                    </template>
                  </el-table-column>
                </el-table>
                <div class="table-pagination">
                  <el-pagination
                    v-model:current-page="
                      queryPagination['history-orders'].page
                    "
                    v-model:page-size="
                      queryPagination['history-orders'].pageSize
                    "
                    background
                    layout="total, sizes, prev, pager, next"
                    :page-sizes="[10, 20, 50, 100]"
                    :total="filteredHistoryOrders.length"
                  />
                </div>
              </el-tab-pane>

              <el-tab-pane name="history-trades" lazy>
                <template #label>
                  <span class="query-tab-label">
                    历史成交
                    <el-tag
                      v-if="isQueryTabDiagnosticsWarn('history-trades')"
                      type="warning"
                      effect="light"
                      size="small"
                      >警告</el-tag
                    >
                  </span>
                </template>
                <p v-if="isSimulatedAccount && isSuperAdmin && canUpdateActivityTrade">切换计入状态会影响下次重建的盈亏统计。</p>
                <el-table
                  :data="pagedHistoryTrades"
                  :row-class-name="({ row }) => isSimulatedAccount && row.profit_replay_included === false ? 'replay-excluded-row' : ''"
                  border
                  @selection-change="
                    (rows) => onActivitySelectionChange('history-trades', rows)
                  "
                >
                  <el-table-column
                    v-if="isQmtAccount && canDeleteActivityTrade"
                    type="selection"
                    width="48"
                  />
                  <el-table-column
                    prop="trade_no"
                    label="交易号"
                    min-width="100"
                  />
                  <el-table-column
                    prop="broker_order_id"
                    label="QMT合同编号"
                    min-width="120"
                  >
                    <template #default="scope">{{
                      scope.row.broker_order_id || '--'
                    }}</template>
                  </el-table-column>
                  <el-table-column
                    prop="broker_deal_id"
                    label="QMT成交编号"
                    min-width="160"
                  >
                    <template #default="scope">{{
                      scope.row.broker_deal_id || '--'
                    }}</template>
                  </el-table-column>
                  <el-table-column
                    prop="stock_name"
                    label="股票名称"
                    min-width="100"
                  />
                  <el-table-column prop="stock_code" label="代码" width="120" />
                  <el-table-column label="委托类型" width="90">
                    <template #default="scope">{{
                      getOrderTypeLabel(resolveTradeOrderType(scope.row))
                    }}</template>
                  </el-table-column>
                  <el-table-column label="方向" width="90">
                    <template #default="scope">{{
                      getDirectionLabel(scope.row.direction)
                    }}</template>
                  </el-table-column>
                  <el-table-column
                    prop="fill_quantity"
                    label="成交数量"
                    width="100"
                  />
                  <el-table-column label="成交价" width="120">
                    <template #default="scope">{{
                      formatMoney(scope.row.fill_price)
                    }}</template>
                  </el-table-column>
                  <el-table-column label="成交金额" width="140">
                    <template #default="scope">{{
                      formatMoney(scope.row.net_amount)
                    }}</template>
                  </el-table-column>
                  <el-table-column label="关联委托" min-width="280">
                    <template #default="scope">
                      <div class="trade-reason-text">
                        <template v-if="getTradeContextItems(scope.row).length">
                          <div
                            v-for="(item, index) in getTradeContextItems(
                              scope.row
                            )"
                            :key="`${scope.row.trade_no || scope.row.id || 'trade-context'}-${index}`"
                            class="trade-reason-item"
                          >
                            <span
                              v-if="item.label"
                              class="trade-reason-label"
                              >{{ item.label }}</span
                            >
                            <span class="trade-reason-value">{{
                              item.value
                            }}</span>
                          </div>
                          <el-button
                            v-if="scope.row.order_no"
                            link
                            type="primary"
                            @click="jumpToRelatedOrder(scope.row)"
                          >
                            查看关联委托
                          </el-button>
                        </template>
                        <span v-else>--</span>
                      </div>
                    </template>
                  </el-table-column>
                  <el-table-column label="交易原因" min-width="280">
                    <template #default="scope">
                      <div
                        class="trade-reason-text"
                        :title="formatTradeReason(scope.row.trade_reason)"
                      >
                        <template
                          v-if="
                            formatTradeReasonItems(scope.row.trade_reason)
                              .length
                          "
                        >
                          <div
                            v-for="(item, index) in formatTradeReasonItems(
                              scope.row.trade_reason
                            )"
                            :key="`${scope.row.id || scope.row.order_no || scope.row.trade_no || 'reason'}-${index}`"
                            class="trade-reason-item"
                          >
                            <span
                              v-if="item.label"
                              class="trade-reason-label"
                              >{{ item.label }}</span
                            >
                            <span class="trade-reason-value">{{
                              item.value
                            }}</span>
                          </div>
                        </template>
                        <span v-else>--</span>
                      </div>
                    </template>
                  </el-table-column>
                  <el-table-column label="交易前持仓快照" width="140">
                    <template #default="scope">
                      <el-popover
                        v-if="scope.row.pre_trade_position_snapshot_json"
                        placement="left"
                        :width="520"
                        trigger="click"
                      >
                        <pre class="snapshot-pre">{{
                          formatSnapshotJson(
                            scope.row.pre_trade_position_snapshot_json
                          )
                        }}</pre>
                        <template #reference>
                          <el-button link type="primary">查看快照</el-button>
                        </template>
                      </el-popover>
                      <span v-else class="muted-placeholder">--</span>
                    </template>
                  </el-table-column>
                  <el-table-column label="成交时间" min-width="180">
                    <template #default="scope">{{
                      formatDateTime(scope.row.traded_time)
                    }}</template>
                  </el-table-column>
                  <el-table-column label="数据存储来源" width="140">
                    <template #default="scope">
                      <el-tag
                        :type="getActivityStorageSourceTagType(scope.row)"
                        effect="light"
                      >
                        {{ getActivityStorageSourceLabel(scope.row) }}
                      </el-tag>
                    </template>
                  </el-table-column>
                  <el-table-column label="已存储到本地" width="130">
                    <template #default="scope">{{
                      getActivityStoredLocalText(scope.row)
                    }}</template>
                  </el-table-column>
                  <el-table-column
                    v-if="isSimulatedAccount"
                    prop="manual_note"
                    label="人工备注"
                    min-width="140"
                    show-overflow-tooltip
                  />
                  <el-table-column v-if="isSimulatedAccount" label="计入状态" min-width="125">
                    <template #default="{ row }">
                      <el-tag :type="historyReplayStatus(row) === '不计入' ? 'warning' : 'info'">{{ historyReplayStatus(row) }}</el-tag>
                    </template>
                  </el-table-column>
                  <el-table-column
                    v-if="canOperateActivityTrades"
                    label="操作"
                    :width="isSimulatedAccount ? 390 : 170"
                    class-name="replay-row-actions"
                    fixed="right"
                  >
                    <template #default="scope">
                      <el-button
                        v-if="canUpdateActivityTrade"
                        link
                        type="primary"
                        :disabled="!canEditActivityTradeRow(scope.row)"
                        @click="openTradeEditDialog(scope.row)"
                        >{{ isSimulatedAccount ? '编辑备注' : '编辑' }}</el-button
                      >
                      <el-button v-if="isSimulatedAccount && isSuperAdmin && canUpdateActivityTrade" link type="primary"
                        :disabled="!canEditActivityTradeRow(scope.row)" @click="openLedgerTradeEdit(scope.row)">编辑成交</el-button>
                      <el-button v-if="isSimulatedAccount && isSuperAdmin && canUpdateActivityTrade" link type="warning"
                        :disabled="historyReplayBusy || typeof scope.row.profit_replay_included !== 'boolean' || !canEditActivityTradeRow(scope.row)" @click="toggleHistoryReplay(scope.row)">
                        {{ historyReplayStatus(scope.row) === '不计入' ? '恢复计入' : '设为不计入' }}
                      </el-button>
                      <el-button v-if="canDeleteActivityTrade" link type="danger"
                        :disabled="historyReplayBusy || !canEditActivityTradeRow(scope.row)"
                        @click="isSimulatedAccount ? reviewHistoryTradeDelete(scope.row) : deleteActivityTradeRow(scope.row)">删除</el-button>
                      <el-button v-if="isSimulatedAccount && isSuperAdmin && canUpdateActivityTrade" link type="warning"
                        :disabled="historyReplayBusy || typeof scope.row.profit_replay_skip_position_check !== 'boolean' || !canEditActivityTradeRow(scope.row)"
                        @click="toggleTradePositionCheck(scope.row)">
                        {{ scope.row.profit_replay_skip_position_check ? '恢复快照数量比对' : '忽略快照数量比对' }}
                      </el-button>
                    </template>
                  </el-table-column>
                </el-table>
                <div class="table-pagination">
                  <el-pagination
                    v-model:current-page="
                      queryPagination['history-trades'].page
                    "
                    v-model:page-size="
                      queryPagination['history-trades'].pageSize
                    "
                    background
                    layout="total, sizes, prev, pager, next"
                    :page-sizes="[10, 20, 50, 100]"
                    :total="filteredHistoryTrades.length"
                  />
                </div>
              </el-tab-pane>

              <el-tab-pane label="资金流水" name="cash-flows" lazy>
                <el-table :data="pagedQueryCashFlows" border>
                  <el-table-column
                    prop="stock_name"
                    label="股票名称"
                    min-width="100"
                  />
                  <el-table-column prop="stock_code" label="代码" width="120" />
                  <el-table-column label="类型" width="140">
                    <template #default="scope">{{
                      getFlowTypeLabel(scope.row.flow_type)
                    }}</template>
                  </el-table-column>
                  <el-table-column label="方向" width="100">
                    <template #default="scope">{{
                      getFlowDirectionLabel(scope.row.direction)
                    }}</template>
                  </el-table-column>
                  <el-table-column label="金额" width="140">
                    <template #default="scope">{{
                      formatMoney(scope.row.amount)
                    }}</template>
                  </el-table-column>
                  <el-table-column label="币种" width="130">
                    <template #default="scope">{{
                      getCurrencyLabel(scope.row.currency)
                    }}</template>
                  </el-table-column>
                  <el-table-column prop="reason" label="原因" min-width="180" />
                  <el-table-column label="时间" min-width="180">
                    <template #default="scope">{{
                      formatDateTime(scope.row.occurred_time)
                    }}</template>
                  </el-table-column>
                </el-table>
                <div class="table-pagination">
                  <el-pagination
                    v-model:current-page="queryPagination['cash-flows'].page"
                    v-model:page-size="queryPagination['cash-flows'].pageSize"
                    background
                    layout="total, sizes, prev, pager, next"
                    :page-sizes="[10, 20, 50, 100]"
                    :total="filteredCashFlows.length"
                  />
                </div>
              </el-tab-pane>

              <el-tab-pane
                v-if="isRealAccount"
                label="QMT当日对账"
                name="qmt-reconcile"
                lazy
              >
                <el-alert
                  v-if="!isQmtAccount"
                  title="当前实盘账号不是QMT通道，暂不支持QMT当日对账。"
                  type="info"
                  :closable="false"
                  show-icon
                />
                <div v-else class="qmt-reconcile-shell">
                  <div class="qmt-reconcile-header">
                    <div>
                      <strong>QMT当日对账中心</strong>
                      <p>
                        最近对账时间：{{ qmtReconcileLastTimeText }}（{{
                          qmtReconcileSourceText
                        }}）
                      </p>
                    </div>
                    <el-tag
                      type="info"
                      effect="light"
                      v-if="qmtReconcileStatus?.auto_enabled"
                    >
                      自动对账 {{ qmtReconcileForm.auto_time }}
                    </el-tag>
                    <el-tag type="warning" effect="light" v-else>
                      自动对账未开启
                    </el-tag>
                  </div>

                  <el-tabs
                    v-model="activeQmtReconcileTab"
                    class="qmt-reconcile-tabs"
                  >
                    <el-tab-pane label="自动对账" name="auto" lazy>
                      <div class="qmt-reconcile-panel">
                        <el-form label-width="130px">
                          <el-form-item label="是否开启自动对账">
                            <el-radio-group
                              v-model="qmtReconcileForm.auto_enabled"
                            >
                              <el-radio :label="true">是</el-radio>
                              <el-radio :label="false">否</el-radio>
                            </el-radio-group>
                          </el-form-item>
                          <el-form-item label="自动对账时间">
                            <el-time-select
                              v-model="qmtReconcileForm.auto_time"
                              :disabled="!qmtReconcileForm.auto_enabled"
                              start="14:30"
                              step="00:05"
                              end="23:55"
                              placeholder="自动对账时间"
                              style="width: 160px"
                            />
                          </el-form-item>
                          <el-form-item>
                            <el-button
                              type="primary"
                              :loading="qmtReconcileSaving"
                              :disabled="qmtReconcileStatusLoading"
                              @click="saveQmtReconcileSettings"
                              >保存配置</el-button
                            >
                          </el-form-item>
                        </el-form>
                      </div>
                    </el-tab-pane>

                    <el-tab-pane label="手动对账" name="manual" lazy>
                      <div class="qmt-reconcile-panel">
                        <el-alert
                          title="点击按钮会同步QMT当日委托与当日成交，并自动刷新查询数据。"
                          type="info"
                          :closable="false"
                          show-icon
                        />
                        <el-space wrap style="margin-top: 12px">
                          <el-button
                            type="primary"
                            :loading="qmtReconcileRunning"
                            :disabled="qmtReconcileStatusLoading"
                            @click="runQmtReconcileNow"
                            >当日对账(当日委托、当日成交)</el-button
                          >
                          <el-button
                            :loading="qmtReconcileStatusLoading"
                            @click="loadQmtReconcileStatus"
                            >刷新对账状态</el-button
                          >
                        </el-space>
                      </div>
                    </el-tab-pane>

                    <el-tab-pane label="导入账单" name="import-bill" lazy>
                      <div class="qmt-reconcile-panel">
                        <el-alert
                          title="导入账单能力预留中：后续可在此接入券商导出文件（委托/成交）解析并补齐。"
                          type="warning"
                          :closable="false"
                          show-icon
                        />
                        <el-button
                          style="margin-top: 12px"
                          @click="showQmtImportBillComingSoon"
                          >导入账单（待开发）</el-button
                        >
                      </div>
                    </el-tab-pane>
                  </el-tabs>
                </div>
              </el-tab-pane>
            </el-tabs>
          </div>
        </el-tab-pane>

        <el-tab-pane label="盈亏分析" name="profit-analysis" lazy>
          <el-alert
            v-if="profitAnalysisCapabilityNotice"
            :title="profitAnalysisCapabilityNotice"
            :type="supportsProfitAnalysis ? 'info' : 'warning'"
            :closable="false"
            show-icon
          />
          <ProfitAnalysisPanel
            v-if="currentAccount"
            :account-id="activeAccountId"
            :account-type="detailAccount?.account_type || ''"
            :trades="trades"
            :cash-flows="cashFlows"
            :trade-check-focus="tradeCheckFocus"
            :trade-check-visible="activeTab === 'profit-analysis'"
            :toggle-replay-inclusion="canUpdateActivityTrade ? toggleHistoryReplay : null"
            :edit-replay-trade="canUpdateActivityTrade ? editReplayTrade : null"
            :toggle-position-check="canUpdateActivityTrade ? toggleTradePositionCheck : null"
            :review-trade-delete="canDeleteActivityTrade ? reviewHistoryTradeDelete : null"
            :is-super-admin="isSuperAdmin"
            :can-update-daily-stock="canUpdateActivityTrade"
            :can-delete-daily-stock="canDeleteActivityTrade"
            :can-update-daily-account="canUpdateActivityOrder"
            :can-delete-daily-account="canDeleteActivityOrder"
            @view-history-trades="handleProfitRankingTradeHistory"
          />
        </el-tab-pane>

        <el-tab-pane label="做T分析" name="t-analysis" lazy>
          <TAnalysisPanel v-if="currentAccount" :account-id="activeAccountId" />
        </el-tab-pane>
      </el-tabs>

      <el-dialog v-model="positionEditVisible" title="编辑持仓" width="560px">
        <el-form :model="positionEditForm" label-width="110px">
          <el-form-item label="股票名称">
            <el-input
              :model-value="editingPosition?.stock_name || '--'"
              disabled
            />
          </el-form-item>
          <el-form-item label="股票代码">
            <el-input
              :model-value="editingPosition?.stock_code || '--'"
              disabled
            />
          </el-form-item>
          <el-form-item label="总持仓">
            <el-input-number
              v-model="positionEditForm.total_quantity"
              :min="0"
              :step="1"
              :precision="0"
              class="full-width"
            />
          </el-form-item>
          <el-form-item label="可卖数量">
            <el-input-number
              v-model="positionEditForm.sellable_quantity"
              :min="0"
              :step="1"
              :precision="0"
              class="full-width"
            />
          </el-form-item>
          <el-form-item label="冻结数量">
            <el-input-number
              v-model="positionEditForm.frozen_quantity"
              :min="0"
              :step="1"
              :precision="0"
              class="full-width"
            />
          </el-form-item>
          <el-form-item label="成本价">
            <el-input-number
              v-model="positionEditForm.avg_cost_price"
              :min="0"
              :precision="2"
              :step="0.01"
              class="full-width"
            />
          </el-form-item>
          <el-form-item label="数量校验">
            <el-input
              :model-value="positionEditQuantityValidationText"
              :class="
                positionEditQuantityValidationPass ? 'value-pass' : 'value-fail'
              "
              disabled
            />
          </el-form-item>
          <el-form-item label="持仓盈亏(参考)">
            <el-input
              :model-value="formatMoney(positionEditPreview.unrealizedPnl)"
              :class="profitClass(positionEditPreview.unrealizedPnl)"
              disabled
            />
          </el-form-item>
          <el-form-item label="持仓盈亏比例(参考)">
            <el-input
              :model-value="formatPercent(positionEditPreview.pnlRate)"
              :class="profitClass(positionEditPreview.pnlRate)"
              disabled
            />
          </el-form-item>
          <el-form-item label="亏损占总资产(%)">
            <el-input
              :model-value="formatPercent(positionEditPreview.lossToAssetRatio)"
              :class="
                profitClass(-Number(positionEditPreview.lossToAssetRatio || 0))
              "
              disabled
            />
          </el-form-item>
        </el-form>
        <template #footer>
          <el-button @click="positionEditVisible = false">取消</el-button>
          <el-button
            type="primary"
            :loading="positionEditSubmitting"
            @click="submitPositionEdit"
            >保存</el-button
          >
        </template>
      </el-dialog>

      <el-dialog
        v-model="frozenCashDetailVisible"
        title="冻结资金明细"
        width="980px"
      >
        <div class="tab-toolbar">
          <el-space>
            <el-button
              :loading="frozenCashDetailLoading"
              @click="loadFrozenCashDetail"
              >刷新冻结清单</el-button
            >
          </el-space>
        </div>
        <el-table
          :data="frozenCashOrderItems"
          border
          v-loading="frozenCashDetailLoading"
        >
          <el-table-column prop="order_no" label="委托号" min-width="180" />
          <el-table-column prop="stock_name" label="股票名称" min-width="120" />
          <el-table-column prop="stock_code" label="股票代码" width="120" />
          <el-table-column label="方向" width="90">
            <template #default="scope">{{
              getDirectionLabel(scope.row.direction)
            }}</template>
          </el-table-column>
          <el-table-column label="状态" width="120">
            <template #default="scope">
              <el-tag
                :type="getOrderStatusTagType(scope.row.order_status)"
                effect="light"
              >
                {{ getOrderStatusLabel(scope.row.order_status) }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="冻结金额" width="150">
            <template #default="scope">{{
              formatMoney(scope.row.frozen_cash)
            }}</template>
          </el-table-column>
          <el-table-column label="委托时间" min-width="180">
            <template #default="scope">{{
              formatDateTime(scope.row.placed_time)
            }}</template>
          </el-table-column>
        </el-table>
        <template #footer>
          <el-button @click="frozenCashDetailVisible = false">关闭</el-button>
        </template>
      </el-dialog>

      <el-dialog
        v-model="manualCashFlowDialogVisible"
        :title="
          Number(manualCashFlowForm.id || 0) > 0
            ? '编辑手工资金流水'
            : '手动录入资金流水'
        "
        width="560px"
      >
        <el-form :model="manualCashFlowForm" label-width="110px">
          <el-form-item label="类型">
            <el-select
              v-model="manualCashFlowForm.flow_type"
              class="full-width"
            >
              <el-option label="入金" value="DEPOSIT" />
              <el-option label="出金" value="WITHDRAW" />
              <el-option label="股票分红" value="DIVIDEND" />
              <el-option label="账户利息" value="INTEREST" />
            </el-select>
          </el-form-item>
          <el-form-item label="转账日期">
            <el-date-picker
              v-model="manualCashFlowForm.occurred_date"
              type="date"
              value-format="YYYY-MM-DD"
              placeholder="请选择转账日期"
              class="full-width"
            />
          </el-form-item>
          <el-form-item label="币种">
            <el-input
              v-model="manualCashFlowForm.currency"
              maxlength="16"
              class="full-width"
            />
          </el-form-item>
          <el-form-item label="金额">
            <el-input-number
              v-model="manualCashFlowForm.amount"
              :min="0"
              :precision="2"
              class="full-width"
            />
          </el-form-item>
          <el-form-item label="原因">
            <el-input
              v-model="manualCashFlowForm.reason"
              type="textarea"
              :rows="3"
              placeholder="可选，建议填写备注原因"
            />
          </el-form-item>
        </el-form>
        <template #footer>
          <el-button @click="manualCashFlowDialogVisible = false"
            >取消</el-button
          >
          <el-button
            type="primary"
            :loading="manualCashFlowSubmitting"
            :disabled="manualCashFlowSubmitting"
            @click="submitManualCashFlow"
            >保存</el-button
          >
        </template>
      </el-dialog>

      <el-dialog v-model="ledgerTradeEditVisible" :title="ledgerTradeForm.source === 'order' ? '更正历史委托（联动成交）' : '更正历史成交（联动委托）'" width="min(780px, 95vw)"
        :close-on-click-modal="false" :close-on-press-escape="!ledgerTradeBusy" :show-close="!ledgerTradeBusy">
        <el-alert :title="ledgerTradeForm.orderOnly
          ? '该委托没有关联成交，保存只修改委托。'
          : '保存会联动修改委托、选中的成交和能明确归属的结算及费用流水，并重算金额和手续费。不修改实时资金、持仓或已生成的盈亏。'"
          type="warning" :closable="false" show-icon />
        <el-form :model="ledgerTradeForm" label-width="115px" :disabled="ledgerTradeBusy">
          <el-form-item v-if="ledgerOrderFills.length > 1" label="选择成交">
            <el-select v-model="ledgerTradeForm.trade_id" placeholder="请选择本次要更正的成交" @change="selectLedgerOrderFill">
              <el-option v-for="fill in ledgerOrderFills" :key="fill.id" :value="fill.id"
                :label="`${fill.trade_no} · ${formatDateTime(fill.traded_time)} · ${fill.fill_quantity} 股 / ${fill.fill_price}`" />
            </el-select>
          </el-form-item>
          <el-form-item label="买卖方向">
            <el-select v-model="ledgerTradeForm.direction"><el-option label="买入" value="BUY" /><el-option label="卖出" value="SELL" /></el-select>
          </el-form-item>
          <el-form-item :label="ledgerTradeForm.orderOnly ? '委托数量' : '成交数量'"><el-input v-model="ledgerTradeForm.fill_quantity" inputmode="numeric" /></el-form-item>
          <el-form-item :label="ledgerTradeForm.orderOnly ? '委托价格' : '成交价格'"><el-input v-model="ledgerTradeForm.fill_price" inputmode="decimal" /></el-form-item>
          <el-form-item label="更正原因"><el-input v-model="ledgerTradeForm.reason" type="textarea" maxlength="1000" /></el-form-item>
        </el-form>
        <el-alert v-if="ledgerTradeError" :title="ledgerTradeError" type="error" :closable="false" show-icon />
        <template #footer>
          <el-button :disabled="ledgerTradeBusy" @click="ledgerTradeEditVisible = false">取消</el-button>
          <el-button type="primary" :loading="ledgerTradeBusy"
            :disabled="ledgerOrderFills.length > 1 && !ledgerTradeForm.trade_id" @click="submitLedgerTradeEdit">保存</el-button>
        </template>
      </el-dialog>

      <el-dialog
        v-model="activityEditDialogVisible"
        :title="activityEditType === 'simulated-note' ? '编辑模拟成交备注' : activityEditType === 'order' ? '编辑委托记录' : '编辑成交记录'"
        width="720px"
      >
        <el-form label-width="110px">
          <el-form-item v-if="activityEditType !== 'simulated-note'" label="QMT合同编号">
            <el-input
              v-model="activityEditForm.broker_order_id"
              placeholder="为空时可清空为 null"
              clearable
            />
          </el-form-item>
          <el-form-item v-if="activityEditType === 'trade'" label="QMT成交编号">
            <el-input
              v-model="activityEditForm.broker_deal_id"
              placeholder="为空时可清空为 null"
              clearable
            />
          </el-form-item>
          <el-form-item v-if="activityEditType === 'simulated-note'" label="人工备注">
            <el-input v-model="activityEditForm.manual_note" type="textarea" :rows="5" maxlength="1000" show-word-limit placeholder="只更新备注，留空清除；不改变原始交易原因或账本" />
          </el-form-item>
          <el-form-item v-else label="交易原因">
            <el-input
              v-model="activityEditForm.trade_reason"
              type="textarea"
              :rows="5"
              placeholder="可选，留空表示清空"
            />
          </el-form-item>
        </el-form>
        <template #footer>
          <el-button @click="activityEditDialogVisible = false">取消</el-button>
          <el-button
            type="primary"
            :loading="activityEditSubmitting"
            :disabled="activityEditSubmitting"
            @click="submitActivityEdit"
            >保存</el-button
          >
        </template>
      </el-dialog>
    </template>
  </div>
</template>

<script setup>
import {
  computed,
  nextTick,
  onActivated,
  onDeactivated,
  onMounted,
  onUnmounted,
  reactive,
  ref,
  watch,
} from 'vue';
import Sortable from 'sortablejs';
import { ElMessage, ElMessageBox } from 'element-plus';
import { useRoute, useRouter } from 'vue-router';
import PositionTable from './PositionTable.vue';
import ProfitAnalysisPanel from './ProfitAnalysisPanel.vue';
import TAnalysisPanel from './TAnalysisPanel.vue';
import StrategyPanel from './StrategyPanel.vue';
import TradeExecutorPanel from './TradeExecutorPanel.vue';
import TPositionMonitorPanel from './TPositionMonitorPanel.vue';

import {
  cancelSimTradingConditionOrder,
  cancelSimTradingOrder,
  createSimTradingConditionOrder,
  createSimTradingManualCashFlow,
  createSimTradingOrder,
  deleteSimTradingManualCashFlow,
  deleteSimTradingActivityOrder,
  deleteSimTradingActivityTrade,
  reviewSimTradingTradeDelete,
  updateSimTradingTradeReplayInclusion,
  updateSimTradingTradePositionCheck,
  generateSimTradingAccountChipPrices,
  getSimTradingAccountActivity,
  depositSimTradingAccount,
  getSimTradingAccountDetail,
  getSimTradingAccounts,
  getSimTradingQmtReconcileStatus,
  getSimTradingRuntimeHealth,
  getSimTradingMaxAvailableCashSettings,
  getSimTradingCashFlows,
  getSimTradingManualCashFlows,
  getSimTradingConditionOrders,
  getSimTradingOrders,
  runSimTradingQmtReconcile,
  recoverSimTradingRuntime,
  reorderSimTradingAccounts,
  updateSimTradingQmtReconcileSettings,
  updateSimTradingAccount,
  updateSimTradingActivityOrder,
  updateSimTradingActivityTrade,
  editSimTradingTradeLedger,
  editSimTradingOrderLedger,
  listSimTradingOrderLedgerFills,
  updateSimTradingManualCashFlow,
  updateSimTradingMaxAvailableCashSettings,
  updateSimTradingPosition,
  getSimTradingTrades,
  searchSimTradingStocks,
  withdrawSimTradingAccount,
} from '@/api/modules/simTrading';
import { getAccountStrategyBindings } from '@/api/modules/simTradingStrategy';
import { useTabsStore } from '@/composables/useTabsStore';
import { PermissionCodes } from '@/config/permissionCodes';
import { UserStore } from '@/state/user';

const route = useRoute();
const router = useRouter();
const { updateTabTitle } = useTabsStore();
const userStore = UserStore();
const pageRoutePath = String(route.path || '');
const ACCOUNTS_CACHE_TTL_MS = 60 * 1000;

const pageLoading = ref(false);
const actionLoading = ref(false);
const accounts = ref([]);
const accountTabsRef = ref(null);
const activeAccountId = ref('');
const activeTab = ref('position');
const detailPayload = ref(null);
const accountStrategyBindings = ref([]);
const openOrders = ref([]);
const allOrders = ref([]);
const conditionOrders = ref([]);
const trades = ref([]);
const cashFlows = ref([]);
const activityDiagnostics = ref(null);
const queryDiagnosticsCollapse = ref([]);
const activeQueryTab = ref('today-orders');
const historyReplayBusy = ref(false);
const activeQmtReconcileTab = ref('auto');
const strategyLogJumpSignal = ref(null);
const selectedOpenOrderIds = ref([]);
const cancelingOrderIds = ref([]);
const batchCancelLoading = ref(false);
const stockSearchLoading = ref(false);
const stockSearchOptions = ref([]);
const selectedBuyStock = ref(null);
const selectedSellStock = ref(null);
const selectedConditionStock = ref(null);
const positionEditVisible = ref(false);
const positionEditSubmitting = ref(false);
const editingPosition = ref(null);
const activeFundManagementTab = ref('max-available-cash');
const manualCashFlows = ref([]);
const manualCashFlowDialogVisible = ref(false);
const manualCashFlowSubmitting = ref(false);
const maxAvailableCashLoading = ref(false);
const maxAvailableCashSaving = ref(false);
const maxAvailableCashFormDirty = ref(false);
const frozenCashDetailVisible = ref(false);
const frozenCashDetailLoading = ref(false);
const frozenCashOrderItems = ref([]);
const activityEditDialogVisible = ref(false);
const ledgerTradeEditVisible = ref(false);
const ledgerTradeBusy = ref(false);
const ledgerOrderFills = ref([]);
const ledgerTradeError = ref('');
const ledgerTradeForm = reactive({});
let resolveReplayTradeEdit;
watch(ledgerTradeEditVisible, (visible) => {
  if (!visible) finishReplayTradeEdit(false);
}, { flush: 'sync' });
const activityEditSubmitting = ref(false);
const activityBatchDeleteLoading = ref(false);
const activityEditType = ref('order');
const tradeCheckFocus = ref(null); // 把所选成交定位到当前账号的回放核查，不自动提交。
const activityEditForm = reactive({
  id: 0,
  account_id: 0,
  manual_note: '',
  broker_order_id: '',
  broker_deal_id: '',
  trade_reason: '',
});
const selectedActivityRows = reactive({
  'today-orders': [],
  'today-trades': [],
  'history-orders': [],
  'history-trades': [],
});
let maxAvailableCashRequestSeq = 0;
const debugModeSwitchLoading = ref(false);
const positionRefreshLoading = ref(false);
const chipPriceGenerateLoading = ref(false);
const runtimeActionLoading = ref(false);
const qmtReconcileStatusLoading = ref(false);
const qmtReconcileSaving = ref(false);
const qmtReconcileRunning = ref(false);
const querySearchLoading = ref(false);
const qmtReconcileStatus = ref(null);
const accountOrderSaving = ref(false);
const AUTO_REFRESH_INTERVAL_MS = 15000;
const POSITION_QUOTE_REFRESH_INTERVAL_MS = 5000;
const ACTIVITY_PAGE_SIZE = 200;
let autoRefreshTimer = null;
let positionQuoteRefreshTimer = null;
let accountTabsSortable = null;
let silentRefreshRunning = false;
let syncingWorkspace = false;
// 合并页面刷新请求，避免首次激活及路由切换时并发加载覆盖状态。
let workspaceRefreshPromise = null;
let workspaceRefreshPending = false;
let workspaceRefreshAccountsPending = false;
// KeepAlive 首次激活交由 mounted 加载，后续激活才强制刷新账号列表。
let hasActivated = false;
const accountsLastLoadedAt = ref(0);
const activityLoadedAccountId = ref('');
const cashFlowLoadedAccountId = ref('');
const queryForm = reactive({
  keyword: '',
  orderKeyword: '',
  direction: '',
  orderStatus: '',
  flowType: '',
  dateRange: [],
});
const queryFilters = reactive({
  keyword: '',
  orderKeyword: '',
  direction: '',
  orderStatus: '',
  flowType: '',
  dateRange: [],
});
const manualCashFlowFilters = reactive({
  flowType: '',
  dateRange: [],
});

const EXCHANGE_MAP = {
  SH: 'SH',
  SZ: 'SZ',
  HK: 'HK',
  US: 'US',
  SSE: 'SH',
  SZSE: 'SZ',
};

const ORDER_QUICK_OPTIONS = [
  { label: '全仓', value: 1 },
  { label: '1/2', value: 0.5 },
  { label: '1/3', value: 1 / 3 },
  { label: '1/4', value: 0.25 },
  { label: '1/5', value: 0.2 },
];

const VALID_ACCOUNT_DETAIL_TABS = [
  'position',
  'strategy',
  't-position-monitor',
  'buy',
  'sell',
  'condition',
  'cancel',
  'order',
  'trade',
  'transfer',
  'query',
  'profit-analysis',
  't-analysis',
];

const ACTIVITY_LAZY_TABS = [
  'condition',
  'cancel',
  'query',
  'profit-analysis',
  't-analysis',
];
const CASH_FLOW_LAZY_TABS = ['transfer', 'profit-analysis', 't-analysis'];

const buyForm = reactive({
  stock_code: '',
  stock_name: '',
  exchange_code: 'SH',
  order_type: 'MARKET',
  order_price: 0,
  order_quantity: 100,
  trade_reason: '',
});

const sellForm = reactive({
  stock_code: '',
  stock_name: '',
  exchange_code: 'SH',
  order_type: 'MARKET',
  order_price: 0,
  order_quantity: 100,
  trade_reason: '',
});

const conditionForm = reactive({
  stock_code: '',
  stock_name: '',
  exchange_code: 'SH',
  trigger_type: 'LAST_PRICE_GE',
  trigger_price: 0,
  direction: 'BUY',
  order_type: 'LIMIT',
  order_price: 0,
  order_quantity: 100,
  remark: '',
});

const depositForm = reactive({ amount: 10000, reason: '' });
const withdrawForm = reactive({ amount: 1000, reason: '' });
const manualCashFlowForm = reactive({
  id: 0,
  flow_type: 'DEPOSIT',
  occurred_date: '',
  currency: 'CNY',
  amount: 0,
  reason: '',
});
const positionEditForm = reactive({
  avg_cost_price: 0,
  total_quantity: 0,
  sellable_quantity: 0,
  frozen_quantity: 0,
});
const maxAvailableCashForm = reactive({
  enabled: false,
  mode: 'CUSTOM',
  max_available_cash: 0,
});
const qmtReconcileForm = reactive({
  auto_enabled: false,
  auto_time: '15:10',
});
// QMT HTTP链路需覆盖下一次一分钟策略回调及后端处理时间。
const QMT_HTTP_REQUEST_TIMEOUT_MS = 110000;

const currentAccount = computed(
  () =>
    accounts.value.find(
      (item) => String(item.id) === String(activeAccountId.value)
    ) || null
);
const currentDetailAccount = computed(
  () => detailPayload.value?.account || null
);
const detailAccount = computed(
  () => currentDetailAccount.value || currentAccount.value || null
);
const isSimulatedAccount = computed(
  () =>
    String(detailAccount.value?.account_type || '').toUpperCase() ===
    'SIMULATED'
);
const isQmtAccount = computed(
  () => String(detailAccount.value?.account_type || '').toUpperCase() === 'QMT'
);
const isRealAccount = computed(() => {
  const accountType = String(
    detailAccount.value?.account_type || ''
  ).toUpperCase();
  if (!accountType) {
    return false;
  }
  return accountType !== 'SIMULATED';
});
const supportsTradeExecutorTab = computed(() => isRealAccount.value);
const showTransferTab = computed(() => true);
const accountCapabilities = computed(
  () => detailPayload.value?.capabilities || {}
);
const isSuperAdmin = computed(() => {
  // 兼容历史字段与角色制：任一命中即视为超级管理员。
  if (Boolean(userStore.userInfo?.is_superuser)) {
    return true;
  }
  const roleKeys = Array.isArray(userStore.userInfo?.roles)
    ? userStore.userInfo.roles
    : [];
  return roleKeys.includes('builtin_super_admin');
});
const canUpdateActivityOrder = computed(
  () =>
    isSuperAdmin.value ||
    userStore.hasPermission(PermissionCodes.SIM_TRADING_ORDER_UPDATE)
);
const canDeleteActivityOrder = computed(
  () =>
    isSuperAdmin.value ||
    userStore.hasPermission(PermissionCodes.SIM_TRADING_ORDER_DELETE)
);
const canUpdateActivityTrade = computed(
  () =>
    isSuperAdmin.value ||
    userStore.hasPermission(PermissionCodes.SIM_TRADING_TRADE_UPDATE)
);
const canDeleteActivityTrade = computed(
  () =>
    isSuperAdmin.value ||
    userStore.hasPermission(PermissionCodes.SIM_TRADING_TRADE_DELETE)
);
const canOperateActivityOrders = computed(
  () => canUpdateActivityOrder.value || canDeleteActivityOrder.value
);
const canOperateActivityTrades = computed(
  () => canUpdateActivityTrade.value || canDeleteActivityTrade.value
);
const activityBatchDeleteEnabled = computed(() => {
  if (['today-orders', 'history-orders'].includes(activeQueryTab.value)) {
    return canDeleteActivityOrder.value;
  }
  if (['today-trades', 'history-trades'].includes(activeQueryTab.value)) {
    return isQmtAccount.value && canDeleteActivityTrade.value;
  }
  return false;
});
const selectedActivityRowsForActiveTab = computed(() => {
  const rows = selectedActivityRows[activeQueryTab.value];
  return Array.isArray(rows) ? rows : [];
});
const selectedActivityRowCountForActiveTab = computed(
  () => selectedActivityRowsForActiveTab.value.length
);
const capabilityNotices = computed(
  () => accountCapabilities.value?.notices || {}
);
const positionCapabilityNotice = computed(
  () => capabilityNotices.value?.position || ''
);
const queryCapabilityNotice = computed(
  () => capabilityNotices.value?.query || ''
);
const profitAnalysisCapabilityNotice = computed(
  () => capabilityNotices.value?.profit_analysis || ''
);
const defaultManualOrderType = computed(() =>
  isQmtAccount.value ? 'LIMIT' : 'MARKET'
);
const supportsProfitAnalysis = computed(() => {
  if (isSimulatedAccount.value) {
    return true;
  }
  if (!isQmtAccount.value) {
    return true;
  }
  // QMT 账号默认展示盈亏分析，只有后端显式返回 false 时才关闭。
  return accountCapabilities.value?.supports_profit_analysis !== false;
});
const supportsConditionOrder = computed(() => isQmtAccount.value);
const supportsStrategyAutomation = computed(() => {
  if (isSimulatedAccount.value) {
    return true;
  }
  return accountCapabilities.value?.can_strategy_automation !== false;
});
const strategyAutomationAlertTitle = computed(() => {
  if (supportsStrategyAutomation.value) {
    return '当前账户未返回可用的自动化策略面板数据，请先刷新账号详情后重试。';
  }
  return isQmtAccount.value
    ? '当前 QMT 账户通道暂未声明自动化策略能力，策略面板已禁用；请先检查 Agent 能力或账户连接状态。'
    : '当前账户暂未开启自动化策略能力。';
});
const detailPageTitle = computed(() =>
  isQmtAccount.value ? 'QMT 实盘交易工作台' : '交易账户工作台'
);
const detailPageDescription = computed(() =>
  isQmtAccount.value
    ? '围绕单个 QMT 实盘账户完成持仓查看、买卖委托、条件单、撤单、查询、盈亏分析与自动化策略执行。'
    : '围绕单账户完成持仓查看、买卖委托、撤单、转账和成交查询。'
);
const qmtReconcileLastTimeText = computed(() => {
  const raw = qmtReconcileStatus.value?.last_reconcile_at;
  return raw ? formatDateTime(raw) : '--';
});
const qmtReconcileSourceText = computed(() => {
  const source = String(
    qmtReconcileStatus.value?.last_reconcile_source || ''
  ).toUpperCase();
  if (source === 'MANUAL') {
    return '手动';
  }
  if (source === 'SCHEDULER') {
    return '自动';
  }
  return '--';
});

function isAccountDetailTabAvailable(tab) {
  if (!VALID_ACCOUNT_DETAIL_TABS.includes(tab)) {
    return false;
  }
  if (tab === 'trade-executor') {
    return supportsTradeExecutorTab.value;
  }
  if (tab === 'transfer') {
    return showTransferTab.value;
  }
  return true;
}

watch(
  detailPageTitle,
  (value) => {
    if (!value) {
      return;
    }
    updateTabTitle('/sim-trading/account-detail', value);
    document.title = value;
  },
  { immediate: true }
);
const isDebugModeEnabled = computed(() =>
  Boolean(
    currentDetailAccount.value?.debug_mode ??
    currentAccount.value?.debug_mode ??
    false
  )
);
const manualChipPriceWindowInfo = computed(() => {
  return {
    label: '生成最后一个完整成交日筹码集中价',
    notice:
      '按钮会统一按“最后一个完整成交日”生成筹码集中价，自动跳过周末与节假日，不再区分“今日/昨日”。',
  };
});
const manualChipPriceButtonLabel = computed(
  () => manualChipPriceWindowInfo.value.label
);
const manualChipPriceWindowNotice = computed(
  () => manualChipPriceWindowInfo.value.notice
);
const currentTradeModeLabel = computed(() =>
  isDebugModeEnabled.value ? '调试模式' : '正常模式'
);
const currentTradeModeDescription = computed(() =>
  isDebugModeEnabled.value
    ? '当前账号为调试模式：允许 T+0 交易，非交易时段若价格满足也可能直接撮合成交。'
    : '当前账号为正常模式：A 股按 T+1 交易，非交易时段委托仅挂单，待开盘后参与撮合。'
);
const currentTradeModeFormHint = computed(() =>
  isQmtAccount.value
    ? '当前为 QMT 实盘账户：默认使用限价委托并自动带入最新价，提交前请再次确认委托价格、数量与交易方向。'
    : isDebugModeEnabled.value
      ? '当前为调试模式：允许 T+0，非交易时段若价格满足也可能立即成交。'
      : '当前为正常模式：A 股按 T+1 执行，非交易时段只挂单不成交，今日新买入 A 股不可卖出。'
);
const visibleOpenOrders = computed(() =>
  openOrders.value.filter((item) => isOpenOrderStatus(item?.order_status))
);

const summary = computed(() => detailPayload.value?.summary || {});
const profitStatAutoSummary = computed(() => {
  const directSummary = detailAccount.value?.profit_stat_auto_summary;
  if (directSummary && typeof directSummary === 'object') {
    return directSummary;
  }
  const connectionConfig = detailAccount.value?.connection_config_json;
  const fallbackState = connectionConfig?.profit_stat_auto_state;
  if (!fallbackState || typeof fallbackState !== 'object') {
    return null;
  }
  return {
    last_status: String(fallbackState.last_status || '')
      .trim()
      .toLowerCase(),
    last_message: String(fallbackState.last_message || '').trim(),
    last_trigger_date: String(fallbackState.last_trigger_date || '').trim(),
    task_id: fallbackState.task_id,
    updated_at: fallbackState.updated_at || fallbackState.last_updated_at,
  };
});
const profitStatAutoFailureAlert = computed(() => {
  const summaryPayload = profitStatAutoSummary.value;
  if (!summaryPayload) {
    return {
      visible: false,
      title: '',
      description: '',
    };
  }
  const status = String(summaryPayload.last_status || '').toLowerCase();
  if (status !== 'failed') {
    return {
      visible: false,
      title: '',
      description: '',
    };
  }
  const dateText = String(summaryPayload.last_trigger_date || '').trim();
  const messageText = String(summaryPayload.last_message || '').trim();
  const detailText = [
    dateText ? `触发日期：${dateText}` : '',
    messageText
      ? `失败原因：${messageText}`
      : '失败原因：自动盈亏统计任务执行失败，请手动重试。',
    '建议：进入盈亏分析页点击“重建”手动补算。',
  ]
    .filter(Boolean)
    .join('；');
  return {
    visible: true,
    title: '自动盈亏统计任务执行失败',
    description: detailText,
  };
});
const maxAvailableCashOverview = computed(() => {
  const actualAvailableCash = Number(
    summary.value.actual_available_cash ?? summary.value.available_cash ?? 0
  );
  const availableCash = Number(summary.value.available_cash || 0);
  const nonTradableAvailableCash = Number(
    summary.value.non_tradable_available_cash ??
      Math.max(actualAvailableCash - availableCash, 0)
  );
  return {
    actual_available_cash: actualAvailableCash,
    available_cash: availableCash,
    non_tradable_available_cash: nonTradableAvailableCash,
  };
});
const canSaveMaxAvailableCashSettings = computed(() => {
  if (maxAvailableCashSaving.value || !maxAvailableCashFormDirty.value) {
    return false;
  }
  if (
    maxAvailableCashForm.enabled &&
    Number(maxAvailableCashForm.max_available_cash || 0) <= 0
  ) {
    return false;
  }
  return true;
});
const positions = computed(() => detailPayload.value?.positions || []);
const positionEditQuantityValidationPass = computed(() => {
  const totalQuantity = Number(positionEditForm.total_quantity || 0);
  const sellableQuantity = Number(positionEditForm.sellable_quantity || 0);
  const frozenQuantity = Number(positionEditForm.frozen_quantity || 0);
  return totalQuantity === sellableQuantity + frozenQuantity;
});
const positionEditQuantityValidationText = computed(() => {
  const totalQuantity = Number(positionEditForm.total_quantity || 0);
  const sellableQuantity = Number(positionEditForm.sellable_quantity || 0);
  const frozenQuantity = Number(positionEditForm.frozen_quantity || 0);
  if (positionEditQuantityValidationPass.value) {
    return `通过：${totalQuantity} = ${sellableQuantity} + ${frozenQuantity}`;
  }
  return `不通过：${totalQuantity} != ${sellableQuantity} + ${frozenQuantity}`;
});
const positionEditPreview = computed(() => {
  const currentPrice = Number(editingPosition.value?.current_price || 0);
  const avgCostPrice = Number(positionEditForm.avg_cost_price || 0);
  const totalQuantity = Number(positionEditForm.total_quantity || 0);
  const unrealizedPnl = (currentPrice - avgCostPrice) * totalQuantity;
  const pnlRate =
    avgCostPrice > 0 ? (currentPrice - avgCostPrice) / avgCostPrice : 0;
  const currentTotalAsset = Number(summary.value?.current_total_asset || 0);
  const lossToAssetRatio =
    unrealizedPnl < 0 && currentTotalAsset > 0
      ? Math.abs(unrealizedPnl) / currentTotalAsset
      : 0;
  return {
    unrealizedPnl,
    pnlRate,
    lossToAssetRatio,
  };
});
const buyQuickPositions = computed(() => positions.value);
const sellQuickPositions = computed(() =>
  positions.value.filter((item) => Number(item.sellable_quantity || 0) > 0)
);
const todayOrders = computed(() =>
  allOrders.value.filter((item) => isToday(item.placed_time))
);
const historyOrders = computed(() =>
  allOrders.value.filter((item) => !isToday(item.placed_time))
);
const todayTrades = computed(() =>
  trades.value.filter((item) => isToday(item.traded_time))
);
const historyTrades = computed(() =>
  trades.value.filter((item) => !isToday(item.traded_time))
);
const filteredTodayOrders = computed(() => filterOrders(todayOrders.value));
const filteredHistoryOrders = computed(() => filterOrders(historyOrders.value));
const filteredTodayTrades = computed(() => filterTrades(todayTrades.value));
const filteredHistoryTrades = computed(() => filterTrades(historyTrades.value));
const filteredCashFlows = computed(() => filterCashFlows(cashFlows.value));
const buyEstimate = computed(() => buildOrderEstimate('BUY', buyForm));
const sellEstimate = computed(() => buildOrderEstimate('SELL', sellForm));
const buyValidationState = computed(() =>
  getOrderFormValidation('BUY', buyForm, buyEstimate.value)
);
const sellValidationState = computed(() =>
  getOrderFormValidation('SELL', sellForm, sellEstimate.value)
);
const buyValidation = computed(() =>
  getDisplayOrderValidation(buyForm, buyValidationState.value)
);
const sellValidation = computed(() =>
  getDisplayOrderValidation(sellForm, sellValidationState.value)
);
const canSubmitBuyOrder = computed(
  () => !hasValidationErrors(buyValidationState.value) && !actionLoading.value
);
const canSubmitSellOrder = computed(
  () => !hasValidationErrors(sellValidationState.value) && !actionLoading.value
);
const activeAccountRiskBinding = computed(() => {
  return (
    accountStrategyBindings.value.find(
      (item) =>
        item.enabled &&
        item.strategy_category === 'ACCOUNT_RISK' &&
        item.strategy?.strategy_code === 'EXEC_ACCOUNT_RISK_BASE'
    ) || null
  );
});
const accountRiskRuntimeConfig = computed(() => {
  const binding = activeAccountRiskBinding.value;
  if (!binding) {
    return null;
  }
  return mergeRiskConfig(
    binding.strategy?.rule_config_json || {},
    binding.account_override_json || {}
  );
});
const buyRiskSummary = computed(() => buildBuyRiskSummary());
const sellRiskSummary = computed(() => buildSellRiskSummary());
const accountRiskOverview = computed(() => buildAccountRiskOverview());
const autoStrategyOverviewRows = computed(() => {
  const strategyCategoryOrderMap = {
    ACCOUNT_RISK: 1,
    OPEN_POSITION: 2,
    CLOSE_POSITION: 3,
    INTRADAY_T: 4,
  };
  return (
    Array.isArray(accountStrategyBindings.value)
      ? accountStrategyBindings.value
      : []
  )
    .slice()
    .sort((left, right) => {
      const leftCategory = String(left?.strategy_category || '')
        .trim()
        .toUpperCase();
      const rightCategory = String(right?.strategy_category || '')
        .trim()
        .toUpperCase();
      const leftOrder = strategyCategoryOrderMap[leftCategory] || 99;
      const rightOrder = strategyCategoryOrderMap[rightCategory] || 99;
      if (leftOrder !== rightOrder) {
        return leftOrder - rightOrder;
      }
      const leftPriority = Number(left?.priority || 0);
      const rightPriority = Number(right?.priority || 0);
      if (leftPriority !== rightPriority) {
        return leftPriority - rightPriority;
      }
      return Number(left?.id || 0) - Number(right?.id || 0);
    })
    .map((binding) => {
      const strategy = binding?.strategy || {};
      return {
        id: Number(binding?.id || 0),
        strategy_type_label: formatStrategyCategoryLabel(
          binding?.strategy_category
        ),
        strategy_name: String(strategy?.strategy_name || '--'),
        strategy_code: String(strategy?.strategy_code || '--'),
        enabled_text: binding?.enabled ? '是' : '否',
        actual_execution_status: String(
          binding?.actual_execution_status || 'UNKNOWN'
        ),
        actual_execution_status_label: getAutoStrategyStatusLabel(
          binding?.actual_execution_status,
          binding?.actual_execution_status_label
        ),
        actual_execution_hint: String(binding?.actual_execution_hint || ''),
        is_execution_stale: Boolean(binding?.is_execution_stale),
        last_execute_time_text:
          binding?.last_execute_time_text ||
          formatDateTime(binding?.last_execute_time),
        last_execute_result_text: formatStrategyExecuteResult(
          binding?.last_execute_result
        ),
        stock_filter_mode_label: getStockFilterModeLabelByBinding(binding),
        stock_filter_stocks: getStockFilterStocksByBinding(binding),
      };
    });
});
const autoStrategyExecutionAlert = computed(() => {
  const rows = autoStrategyOverviewRows.value;
  if (!rows.length) {
    return {
      visible: false,
      type: 'info',
      title: '',
      description: '',
    };
  }

  const riskRows = rows.filter((item) => item.is_execution_stale);
  if (!riskRows.length) {
    return {
      visible: false,
      type: 'success',
      title: '',
      description: '',
    };
  }

  const blockedCount = riskRows.filter((item) =>
    String(item.actual_execution_status || '').startsWith('BLOCKED_')
  ).length;
  const failedCount = riskRows.filter(
    (item) => item.actual_execution_status === 'DISPATCH_FAILED'
  ).length;
  const staleCount = riskRows.filter(
    (item) => item.actual_execution_status === 'STALE_NO_RECENT_EXECUTION'
  ).length;
  const pendingCount = riskRows.filter(
    (item) => item.actual_execution_status === 'PENDING_FIRST_RUN'
  ).length;

  let type = 'warning';
  if (blockedCount > 0 || failedCount > 0) {
    type = 'error';
  }

  // 聚合提示，便于在账号详情页第一时间发现“策略长期不执行”。
  const title = `自动策略存在执行风险：共 ${riskRows.length} 条异常`;
  const detailParts = [];
  if (blockedCount > 0) {
    detailParts.push(`阻塞 ${blockedCount} 条`);
  }
  if (failedCount > 0) {
    detailParts.push(`分发失败 ${failedCount} 条`);
  }
  if (staleCount > 0) {
    detailParts.push(`长时间未执行 ${staleCount} 条`);
  }
  if (pendingCount > 0) {
    detailParts.push(`待首次执行 ${pendingCount} 条`);
  }
  const sampleText = riskRows
    .slice(0, 2)
    .map(
      (item) =>
        `${item.strategy_name}：${item.actual_execution_status_label}${
          item.actual_execution_hint ? `（${item.actual_execution_hint}）` : ''
        }`
    )
    .join('；');

  return {
    visible: true,
    type,
    title,
    description: `${detailParts.join('，')}。${sampleText}`,
  };
});
const queryPagination = reactive({
  'today-orders': { page: 1, pageSize: 10 },
  'today-trades': { page: 1, pageSize: 10 },
  'history-orders': { page: 1, pageSize: 10 },
  'history-trades': { page: 1, pageSize: 10 },
  'cash-flows': { page: 1, pageSize: 10 },
});
const transferCashFlowPagination = reactive({ page: 1, pageSize: 10 });
const manualCashFlowPagination = reactive({ page: 1, pageSize: 10 });
const pagedTodayOrders = computed(() =>
  paginateList(filteredTodayOrders.value, queryPagination['today-orders'])
);
const pagedHistoryOrders = computed(() =>
  paginateList(filteredHistoryOrders.value, queryPagination['history-orders'])
);
const pagedTodayTrades = computed(() =>
  paginateList(filteredTodayTrades.value, queryPagination['today-trades'])
);
const pagedHistoryTrades = computed(() =>
  paginateList(filteredHistoryTrades.value, queryPagination['history-trades'])
);
const pagedQueryCashFlows = computed(() =>
  paginateList(filteredCashFlows.value, queryPagination['cash-flows'])
);
const pagedTransferCashFlows = computed(() =>
  paginateList(cashFlows.value, transferCashFlowPagination)
);
const pagedManualCashFlows = computed(() =>
  paginateList(manualCashFlows.value, manualCashFlowPagination)
);

const MAX_AVAILABLE_CASH_MODE_RATIO_MAP = {
  RATIO_1_2: 0.5,
  RATIO_1_3: 1 / 3,
  RATIO_1_4: 0.25,
  RATIO_1_5: 0.2,
};

function applyMaxAvailableCashForm(payload = {}) {
  const enabled = payload.enabled ?? payload.max_available_cash_enabled;
  const mode = payload.mode ?? payload.max_available_cash_mode;
  maxAvailableCashForm.enabled = Boolean(enabled);
  maxAvailableCashForm.mode = String(mode || 'CUSTOM').toUpperCase();
  maxAvailableCashForm.max_available_cash = Number(
    payload.max_available_cash || 0
  );
}

function applyQmtReconcileStatus(payload = {}) {
  qmtReconcileStatus.value = payload || null;
  qmtReconcileForm.auto_enabled = Boolean(payload?.auto_enabled);
  qmtReconcileForm.auto_time = String(payload?.auto_time || '15:10');
}

function markMaxAvailableCashFormDirty() {
  if (!maxAvailableCashSaving.value) {
    maxAvailableCashFormDirty.value = true;
  }
}

function fillMaxAvailableCashByMode(mode) {
  const ratio = MAX_AVAILABLE_CASH_MODE_RATIO_MAP[mode];
  if (!ratio) {
    return;
  }
  const actualAvailableCash = Number(
    summary.value.actual_available_cash || summary.value.available_cash || 0
  );
  maxAvailableCashForm.max_available_cash = Number(
    (actualAvailableCash * ratio).toFixed(2)
  );
}

function handleMaxAvailableCashModeChange(value) {
  markMaxAvailableCashFormDirty();
  const normalized = String(value || '').toUpperCase();
  if (normalized === 'CUSTOM') {
    maxAvailableCashForm.max_available_cash = Number(
      maxAvailableCashOverview.value.actual_available_cash || 0
    );
    return;
  }
  if (normalized !== 'CUSTOM') {
    fillMaxAvailableCashByMode(normalized);
  }
}

async function loadFrozenCashDetail(accountId = activeAccountId.value) {
  if (!accountId) {
    frozenCashOrderItems.value = [];
    return;
  }
  frozenCashDetailLoading.value = true;
  try {
    const res = await getSimTradingOrders({
      account_id: Number(accountId),
      page: 1,
      page_size: 200,
      only_open: true,
    });
    if (!res?.success) {
      throw new Error(res?.message || '加载冻结清单失败');
    }
    frozenCashOrderItems.value = (res.payload?.items || []).filter(
      (item) =>
        String(item?.direction || '').toUpperCase() === 'BUY' &&
        isOpenOrderStatus(item?.order_status) &&
        Number(item?.frozen_cash || 0) > 0
    );
  } catch (error) {
    console.error(error);
    ElMessage.error(error?.message || '加载冻结清单失败');
  } finally {
    frozenCashDetailLoading.value = false;
  }
}

async function openFrozenCashDetail() {
  frozenCashDetailVisible.value = true;
  await loadFrozenCashDetail(activeAccountId.value);
}

async function loadMaxAvailableCashSettings(
  accountId = activeAccountId.value,
  options = {}
) {
  if (!accountId) {
    return;
  }
  const { force = false } = options;
  if (
    !force &&
    maxAvailableCashFormDirty.value &&
    !maxAvailableCashSaving.value
  ) {
    return;
  }
  const requestSeq = ++maxAvailableCashRequestSeq;
  const targetAccountId = String(accountId || '');
  maxAvailableCashLoading.value = true;
  try {
    const res = await getSimTradingMaxAvailableCashSettings(Number(accountId));
    if (
      requestSeq !== maxAvailableCashRequestSeq ||
      String(activeAccountId.value || '') !== targetAccountId
    ) {
      return;
    }
    if (res?.success) {
      applyMaxAvailableCashForm(res.payload || {});
      maxAvailableCashFormDirty.value = false;
      return;
    }
  } catch (error) {
    console.error(error);
  } finally {
    if (requestSeq === maxAvailableCashRequestSeq) {
      maxAvailableCashLoading.value = false;
    }
  }
  if (
    requestSeq !== maxAvailableCashRequestSeq ||
    String(activeAccountId.value || '') !== targetAccountId
  ) {
    return;
  }
  applyMaxAvailableCashForm({
    enabled: Boolean(summary.value.max_available_cash_enabled),
    mode: String(
      summary.value.max_available_cash_mode || 'CUSTOM'
    ).toUpperCase(),
    max_available_cash: Number(summary.value.max_available_cash || 0),
  });
  maxAvailableCashFormDirty.value = false;
}

async function saveMaxAvailableCashSettings() {
  if (!activeAccountId.value || maxAvailableCashSaving.value) {
    return;
  }
  if (
    maxAvailableCashForm.enabled &&
    Number(maxAvailableCashForm.max_available_cash || 0) <= 0
  ) {
    ElMessage.warning('开启最大可用资金时，额度必须大于0');
    return;
  }
  maxAvailableCashSaving.value = true;
  try {
    const payload = {
      enabled: Boolean(maxAvailableCashForm.enabled),
      mode: String(maxAvailableCashForm.mode || 'CUSTOM').toUpperCase(),
      max_available_cash:
        maxAvailableCashForm.mode === 'CUSTOM'
          ? Number(maxAvailableCashForm.max_available_cash || 0)
          : Number(maxAvailableCashForm.max_available_cash || 0),
    };
    const res = await updateSimTradingMaxAvailableCashSettings(
      Number(activeAccountId.value),
      payload
    );
    if (!res?.success) {
      throw new Error(res?.message || '保存最大可用资金设置失败');
    }
    applyMaxAvailableCashForm(res.payload || {});
    maxAvailableCashFormDirty.value = false;
    await loadAccountDetail(activeAccountId.value);
    ElMessage.success('最大可用资金设置已更新');
  } catch (error) {
    console.error(error);
    ElMessage.error(error?.message || '保存最大可用资金设置失败');
  } finally {
    maxAvailableCashSaving.value = false;
  }
}

function formatMoney(value) {
  const num = Number(value || 0);
  return num.toLocaleString('zh-CN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatChineseMoney(value) {
  const amount = Number(value || 0);
  if (!Number.isFinite(amount) || amount < 0) {
    return '--';
  }

  const digits = ['零', '壹', '贰', '叁', '肆', '伍', '陆', '柒', '捌', '玖'];
  const integerUnits = ['', '拾', '佰', '仟'];
  const sectionUnits = ['', '万', '亿', '兆'];
  const normalizedAmount = Math.round(amount * 100) / 100;
  const [integerText, decimalText = ''] = normalizedAmount
    .toFixed(2)
    .split('.');
  let integerValue = Number(integerText || 0);

  const convertSection = (section) => {
    let result = '';
    let zeroPending = false;
    for (let index = 0; index < 4; index += 1) {
      const digit = section % 10;
      if (digit === 0) {
        if (result) {
          zeroPending = true;
        }
      } else {
        const zeroText = zeroPending ? '零' : '';
        result = `${digits[digit]}${integerUnits[index]}${zeroText}${result}`;
        zeroPending = false;
      }
      section = Math.floor(section / 10);
    }
    return result;
  };

  let integerResult = '';
  let sectionIndex = 0;
  let needZeroBetweenSections = false;
  while (integerValue > 0 && sectionIndex < sectionUnits.length) {
    const section = integerValue % 10000;
    if (section === 0) {
      needZeroBetweenSections = integerResult.length > 0;
    } else {
      const sectionText = convertSection(section);
      const zeroText =
        needZeroBetweenSections && !sectionText.startsWith('零') ? '零' : '';
      integerResult = `${sectionText}${sectionUnits[sectionIndex]}${zeroText}${integerResult}`;
      needZeroBetweenSections = section < 1000;
    }
    integerValue = Math.floor(integerValue / 10000);
    sectionIndex += 1;
  }

  if (!integerResult) {
    integerResult = '零';
  }

  const jiao = Number(decimalText[0] || 0);
  const fen = Number(decimalText[1] || 0);
  let decimalResult = '';
  if (jiao > 0) {
    decimalResult += `${digits[jiao]}角`;
  }
  if (fen > 0) {
    if (jiao === 0) {
      decimalResult += '零';
    }
    decimalResult += `${digits[fen]}分`;
  }

  return `${integerResult}元${decimalResult || '整'}`;
}

function formatPercent(value) {
  return `${(Number(value || 0) * 100).toFixed(2)}%`;
}

function getDiagnosticsValue(value) {
  if (value === null || value === undefined || value === '') {
    return '--';
  }
  return String(value);
}

function jumpToProfitAnalysisForManualRetry() {
  if (!supportsProfitAnalysis.value) {
    ElMessage.warning('当前账号暂不支持盈亏分析，请先检查账号能力状态');
    return;
  }
  activeTab.value = 'profit-analysis';
}

function resolveQueryTabAssessment(tabName) {
  const mapping = activityDiagnostics.value?.tab_assessments || {};
  return mapping?.[tabName] || null;
}

function isQueryTabDiagnosticsTarget(tabName) {
  return [
    'today-orders',
    'history-orders',
    'today-trades',
    'history-trades',
  ].includes(String(tabName || ''));
}

function isQueryTabDiagnosticsWarn(tabName) {
  const assessment = resolveQueryTabAssessment(tabName);
  if (!assessment) {
    return false;
  }
  return String(assessment.status || '').toUpperCase() === 'WARN';
}

const currentQueryTabDiagnostics = computed(() => {
  if (!isQueryTabDiagnosticsTarget(activeQueryTab.value)) {
    return null;
  }
  return resolveQueryTabAssessment(activeQueryTab.value);
});

const currentQueryTabDataDiagnostics = computed(() => {
  if (!activityDiagnostics.value) {
    return null;
  }
  if (['today-orders', 'history-orders'].includes(activeQueryTab.value)) {
    return activityDiagnostics.value?.orders || null;
  }
  if (['today-trades', 'history-trades'].includes(activeQueryTab.value)) {
    return activityDiagnostics.value?.trades || null;
  }
  return null;
});

const currentQueryTabDiagnosticsTitle = computed(() => {
  const map = {
    'today-orders': '当日委托诊断',
    'today-trades': '当日成交诊断',
    'history-orders': '历史委托诊断',
    'history-trades': '历史成交诊断',
  };
  return map[activeQueryTab.value] || '查询诊断';
});

const currentQueryTabRowCount = computed(() => {
  const assessmentCount = Number(
    currentQueryTabDiagnostics.value?.current_tab_count || 0
  );
  if (assessmentCount > 0) {
    return assessmentCount;
  }
  if (activeQueryTab.value === 'today-orders') {
    return filteredTodayOrders.value.length;
  }
  if (activeQueryTab.value === 'history-orders') {
    return filteredHistoryOrders.value.length;
  }
  if (activeQueryTab.value === 'today-trades') {
    return filteredTodayTrades.value.length;
  }
  if (activeQueryTab.value === 'history-trades') {
    return filteredHistoryTrades.value.length;
  }
  return 0;
});

const currentQueryTabMergedCount = computed(() => {
  const diag = currentQueryTabDataDiagnostics.value || {};
  if (Object.prototype.hasOwnProperty.call(diag, 'merged_count_after_filter')) {
    return diag.merged_count_after_filter;
  }
  if (Object.prototype.hasOwnProperty.call(diag, 'merged_count')) {
    return diag.merged_count;
  }
  return '--';
});

const currentQueryTabSplitHint = computed(() => {
  const tab = String(activeQueryTab.value || '');
  const isHistoryTab = ['history-orders', 'history-trades'].includes(tab);
  const mergedCount = Number(currentQueryTabMergedCount.value);
  const todayCount = Number(
    currentQueryTabDataDiagnostics.value?.today_count || 0
  );
  const historyCount = Number(
    currentQueryTabDataDiagnostics.value?.history_count || 0
  );

  if (
    isHistoryTab &&
    Number.isFinite(mergedCount) &&
    mergedCount > 0 &&
    historyCount === 0 &&
    todayCount > 0
  ) {
    return '当前数据全部被分流到“当日”Tab，历史Tab为空属于预期，不代表融合失败。';
  }

  return '提示：合并总条数用于核对后端融合结果；当前Tab记录数是按“当日/历史”分流并叠加筛选后的展示结果。';
});

function getDiagnosticsAssessment(activityDiag) {
  return activityDiag?.assessment || null;
}

function getDiagnosticsAssessmentStatus(activityDiag) {
  const status = String(
    getDiagnosticsAssessment(activityDiag)?.status || ''
  ).toUpperCase();
  return status === 'WARN' ? 'WARN' : 'PASS';
}

function getDiagnosticsAssessmentLabel(activityDiag) {
  return (
    getDiagnosticsAssessment(activityDiag)?.label ||
    (getDiagnosticsAssessmentStatus(activityDiag) === 'WARN'
      ? '诊断异常'
      : '诊断正常')
  );
}

function getDiagnosticsAssessmentSummary(activityDiag) {
  return getDiagnosticsAssessment(activityDiag)?.summary || '--';
}

function getDiagnosticsAssessmentReasons(activityDiag) {
  const items = getDiagnosticsAssessment(activityDiag)?.reasons;
  return Array.isArray(items) ? items : [];
}

function getDiagnosticsAssessmentSuggestions(activityDiag) {
  const items = getDiagnosticsAssessment(activityDiag)?.suggestions;
  return Array.isArray(items) ? items : [];
}

function getDiagnosticsAssessmentTagType(activityDiag) {
  return getDiagnosticsAssessmentStatus(activityDiag) === 'WARN'
    ? 'warning'
    : 'success';
}

function getDiagnosticsSummaryClass(activityDiag) {
  return getDiagnosticsAssessmentStatus(activityDiag) === 'WARN'
    ? 'query-diagnostics-summary--warn'
    : 'query-diagnostics-summary--pass';
}

function formatTradeReason(value) {
  const text = String(value || '').trim();
  return text || '--';
}

function normalizeTradeReasonLabel(label) {
  const raw = String(label || '').trim();
  const compactMap = {
    '触发条件：': '触发',
    '执行动作：': '动作',
    '关键参数：': '参数',
    '买点策略对照：': '买点',
    '卖点策略对照：': '卖点',
    '买入约束对照：': '约束',
    '趋势保护对照：': '保护',
    '买点策略参数：': '买点',
    '卖点策略参数：': '卖点',
    '买入约束参数：': '约束',
    '趋势保护参数：': '保护',
    '撮合说明：': '撮合',
  };
  return compactMap[raw] || raw.replace(/[：:]$/, '');
}

function compressTradeReasonValue(value) {
  return String(value || '--')
    .replace(/尾盘时间对照/g, '时间')
    .replace(/持仓天数对照/g, '持仓')
    .replace(/价格对照/g, '价格')
    .replace(/均线对照/g, '均线')
    .replace(/涨跌幅对照/g, '涨跌')
    .replace(/涨幅对照/g, '涨幅')
    .replace(/上涨幅度对照/g, '上涨')
    .replace(/反弹涨幅对照/g, '反弹')
    .replace(/量比对照/g, '量比')
    .replace(/阈值区间/g, '区间')
    .replace(/结果=/g, '')
    .replace(/历史记录缺少/g, '缺少')
    .replace(/无法精确回填/g, '无法回填');
}

function formatTradeReasonItems(value) {
  const text = String(value || '').trim();
  if (!text) {
    return [];
  }
  return text
    .split(/[\r\n]+|[；;]+/)
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => {
      const matched = item.match(/^([^：:]+[：:])\s*(.*)$/);
      if (!matched) {
        return { label: '', value: item };
      }
      const normalizedValue = compressTradeReasonValue(
        (matched[2] || '--').replace(/\s*[|｜]\s*/g, '\n')
      );
      return {
        label: normalizeTradeReasonLabel(matched[1]),
        value: normalizedValue,
      };
    });
}

function formatSnapshotJson(value) {
  if (!value) return '--';
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

function normalizeMarketRegimePayload(value) {
  const raw = String(value || '')
    .trim()
    .toUpperCase();
  if (raw === 'BEAR' || raw === '熊市') {
    return { key: 'bear', label: '熊市' };
  }
  if (raw === 'BULL' || raw === '牛市') {
    return { key: 'bull', label: '牛市' };
  }
  return { key: 'range', label: '震荡市' };
}

function decimalValue(value) {
  return Number(value || 0);
}

function padTimeNumber(value) {
  return String(value).padStart(2, '0');
}

function formatDateTime(value) {
  const date = normalizeDate(value);
  if (!date) return '--';
  const formatter = new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const parts = formatter.formatToParts(date);
  const partMap = {};
  parts.forEach((part) => {
    if (part.type !== 'literal') {
      partMap[part.type] = part.value;
    }
  });
  return `${partMap.year}-${partMap.month}-${partMap.day} ${partMap.hour}:${partMap.minute}:${partMap.second}`;
}

function formatDate(value) {
  const date = normalizeDate(value);
  if (!date) return '';
  const year = date.getFullYear();
  const month = padTimeNumber(date.getMonth() + 1);
  const day = padTimeNumber(date.getDate());
  return `${year}-${month}-${day}`;
}

function getCurrencyLabel(currency) {
  const map = {
    CNY: '人民币（CNY）',
    HKD: '港币（HKD）',
    USD: '美元（USD）',
  };
  return map[currency] || currency || '--';
}

function isOpenOrderStatus(status) {
  return ['PENDING_MATCH', 'PART_FILLED'].includes(
    String(status || '')
      .trim()
      .toUpperCase()
  );
}

function getExchangeLabel(exchange) {
  const map = {
    SH: '上交所（SH）',
    SZ: '深交所（SZ）',
    HK: '港交所（HK）',
    US: '美股（US）',
  };
  return map[exchange] || exchange || '--';
}

function isAShareExchange(exchange) {
  return ['SH', 'SZ', 'SSE', 'SZSE'].includes(
    String(exchange || '').toUpperCase()
  );
}

function getOrderQuantityStep(exchange) {
  return isAShareExchange(exchange) ? 100 : 1;
}

function getMinOrderQuantity(exchange) {
  return isAShareExchange(exchange) ? 100 : 1;
}

function getBuyOrderQuantityMin() {
  return getMaxAllowedOrderQuantity('BUY', buyForm) <= 0
    ? 0
    : getMinOrderQuantity(buyForm.exchange_code);
}

function getNormalizedPresetQuantity(exchange, quantity) {
  const normalizedQuantity = Number(quantity || 0);
  if (!isAShareExchange(exchange)) {
    return normalizedQuantity > 0 ? normalizedQuantity : 1;
  }
  if (normalizedQuantity >= 100) {
    return Math.floor(normalizedQuantity / 100) * 100;
  }
  return 100;
}

function normalizeOrderQuantityForExchange(exchange, quantity) {
  const numericQuantity = Number(quantity || 0);
  if (!isAShareExchange(exchange)) {
    return numericQuantity > 0 ? Math.floor(numericQuantity) : 1;
  }
  if (numericQuantity <= 0) {
    return 100;
  }
  if (numericQuantity < 100) {
    return 100;
  }
  return Math.floor(numericQuantity / 100) * 100;
}

function isBuyZeroCashPlaceholder(form) {
  return (
    form === buyForm &&
    !!form.stock_code &&
    Number(form.order_quantity || 0) === 0 &&
    getMaxAllowedOrderQuantity('BUY', form) <= 0
  );
}

function autoRepairOrderQuantity(form, label) {
  if (isBuyZeroCashPlaceholder(form)) {
    return;
  }
  const normalizedQuantity = normalizeOrderQuantityForExchange(
    form.exchange_code,
    form.order_quantity
  );
  if (Number(form.order_quantity) === normalizedQuantity) {
    return;
  }
  form.order_quantity = normalizedQuantity;
  if (isAShareExchange(form.exchange_code)) {
    ElMessage.info(`${label}数量已自动修正为 ${normalizedQuantity} 股`);
  }
}

function validateOrderQuantity(direction, form) {
  const quantity = Number(form.order_quantity || 0);
  if (!(quantity > 0)) {
    return '委托数量必须大于 0';
  }
  if (isAShareExchange(form.exchange_code)) {
    if (quantity < 100 || quantity % 100 !== 0) {
      return 'A股买入卖出数量最低为100股，且必须为100的整数倍';
    }
  }
  if (direction === 'SELL') {
    const position = findPositionByForm(form);
    const sellableQuantity = Number(position?.sellable_quantity || 0);
    if (sellableQuantity > 0 && quantity > sellableQuantity) {
      return `可卖数量不足：当前可卖 ${sellableQuantity}`;
    }
  }
  return '';
}

function getMaxAllowedOrderQuantity(direction, form) {
  if (direction === 'BUY') {
    return getAffordableQuantity(
      form,
      direction,
      summary.value?.available_cash
    );
  }
  const position = findPositionByForm(form);
  return Number(position?.sellable_quantity || 0);
}

function createEmptyValidation() {
  return {
    stock: '',
    orderPrice: '',
    quantity: '',
    form: '',
  };
}

function isOrderFormPristine(form) {
  return (
    !form.stock_code &&
    !form.stock_name &&
    Number(form.order_price || 0) === 0 &&
    Number(form.order_quantity || 0) === 100 &&
    !String(form.trade_reason || '').trim()
  );
}

function getDisplayOrderValidation(form, validation) {
  if (isOrderFormPristine(form) || isBuyZeroCashPlaceholder(form)) {
    return createEmptyValidation();
  }
  return validation;
}

function getOrderFormValidation(direction, form, estimate) {
  const validation = createEmptyValidation();

  if (!form.stock_code || !form.stock_name) {
    validation.stock = '请先搜索并选择股票';
  }

  if (form.order_type === 'LIMIT' && !(Number(form.order_price) > 0)) {
    validation.orderPrice = '限价单必须填写有效价格';
  }

  const quantityError = validateOrderQuantity(direction, form);
  if (quantityError) {
    validation.quantity = quantityError;
  }

  if (
    direction === 'BUY' &&
    !validation.stock &&
    !validation.orderPrice &&
    !validation.quantity &&
    estimate.insufficient
  ) {
    const maxAllowedQuantity = getMaxAllowedOrderQuantity(direction, form);
    validation.quantity =
      maxAllowedQuantity > 0
        ? `数量超出当前可买上限，最多可买 ${maxAllowedQuantity} 股`
        : `当前可用资金不足，按现价与手续费估算暂时无法买入，最多可买 ${maxAllowedQuantity} 股`;
  }

  if (
    direction === 'SELL' &&
    !validation.stock &&
    !validation.orderPrice &&
    !validation.quantity &&
    estimate.insufficient
  ) {
    validation.quantity = `数量超出当前可卖上限，最多可卖 ${estimate.sellableQuantity} 股`;
  }

  return validation;
}

function hasValidationErrors(validation) {
  return Boolean(
    validation.stock ||
    validation.orderPrice ||
    validation.quantity ||
    validation.form
  );
}

function getDirectionLabel(direction) {
  const map = {
    BUY: '买入',
    SELL: '卖出',
  };
  return map[direction] || direction || '--';
}

function getSourceTypeLabel(sourceType) {
  const map = {
    MANUAL: '手动',
    STRATEGY: '策略',
    CONDITION: '条件单',
  };
  return map[sourceType] || sourceType || '--';
}

function getTradeContextItems(row) {
  const items = [];
  if (row?.order_no) {
    items.push({ label: '委托号：', value: row.order_no });
  }
  if (row?.order_source_type) {
    items.push({
      label: '来源：',
      value: getSourceTypeLabel(row.order_source_type),
    });
  }
  if (row?.order_status) {
    items.push({
      label: '状态：',
      value: getOrderStatusLabel(row.order_status),
    });
  }
  if (row?.execution_mode) {
    items.push({ label: '模式：', value: row.execution_mode });
  }
  if (row?.trading_rule) {
    items.push({ label: '规则：', value: row.trading_rule });
  }
  if (row?.order_placed_time) {
    items.push({
      label: '下单：',
      value: formatDateTime(row.order_placed_time),
    });
  }
  if (row?.order_finished_time) {
    items.push({
      label: '完成：',
      value: formatDateTime(row.order_finished_time),
    });
  }
  return items;
}

function resolveTradeOrderType(row) {
  const tradeOrderType = String(row?.order_type || '')
    .trim()
    .toUpperCase();
  if (tradeOrderType) {
    return tradeOrderType;
  }
  const orderId = Number(row?.order_id || 0);
  if (orderId > 0) {
    const matchedById = allOrders.value.find(
      (item) => Number(item?.id || 0) === orderId
    );
    const matchedByIdType = String(matchedById?.order_type || '')
      .trim()
      .toUpperCase();
    if (matchedByIdType) {
      return matchedByIdType;
    }
  }
  const orderNo = String(row?.order_no || '').trim();
  if (orderNo) {
    const matchedByNo = allOrders.value.find(
      (item) => String(item?.order_no || '').trim() === orderNo
    );
    const matchedByNoType = String(matchedByNo?.order_type || '')
      .trim()
      .toUpperCase();
    if (matchedByNoType) {
      return matchedByNoType;
    }
  }
  return '';
}

function getOrderTypeLabel(orderType) {
  const map = {
    LIMIT: '限价',
    MARKET: '市价',
  };
  return map[orderType] || orderType || '--';
}

function getOrderStatusLabel(status) {
  const map = {
    PENDING_MATCH: '等待成交',
    PART_FILLED: '部分成交',
    FILLED: '全部成交',
    CANCELED: '已撤单',
    REJECTED: '已拒绝',
    CREATED: '已创建',
  };
  return map[status] || status || '--';
}

function getOrderStatusTagType(status) {
  const map = {
    PENDING_MATCH: 'warning',
    PART_FILLED: 'warning',
    FILLED: 'success',
    CANCELED: 'info',
    REJECTED: 'danger',
    CREATED: 'info',
  };
  return map[status] || 'info';
}

function getConditionStatusLabel(status) {
  const map = {
    PENDING: '待触发',
    TRIGGERED: '已触发',
    CANCELED: '已撤销',
    REJECTED: '已拒绝',
    EXPIRED: '已失效',
    UNKNOWN: '未知',
  };
  return map[status] || status || '--';
}

function getConditionStatusTagType(status) {
  const map = {
    PENDING: 'warning',
    TRIGGERED: 'success',
    CANCELED: 'info',
    REJECTED: 'danger',
    EXPIRED: 'info',
    UNKNOWN: 'info',
  };
  return map[status] || 'info';
}

function getConditionTriggerLabel(row) {
  const map = {
    LAST_PRICE_GE: '最新价 ≥',
    LAST_PRICE_LE: '最新价 ≤',
    PERCENT_CHANGE_GE: '涨跌幅 ≥',
    PERCENT_CHANGE_LE: '涨跌幅 ≤',
  };
  return `${map[row?.trigger_type] || row?.trigger_type || '--'} ${formatMoney(row?.trigger_price)}`;
}

function getFlowTypeLabel(flowType) {
  const map = {
    DEPOSIT: '入金',
    WITHDRAW: '出金',
    DIVIDEND: '股票分红',
    INTEREST: '账户利息',
    FREEZE: '冻结',
    UNFREEZE: '解冻',
    BUY_SETTLE: '买入结算',
    SELL_SETTLE: '卖出结算',
    FEE: '交易费用',
  };
  return map[flowType] || flowType || '--';
}

function getFlowDirectionLabel(direction) {
  const map = {
    IN: '流入',
    OUT: '流出',
    FREEZE: '冻结',
    RELEASE: '释放',
  };
  return map[direction] || direction || '--';
}

function isTruthyFlag(value) {
  if (value === true || value === 1) {
    return true;
  }
  const text = String(value || '')
    .trim()
    .toLowerCase();
  return ['true', '1', 'yes', 'y'].includes(text);
}

function isLocalStoredActivity(row) {
  if (!isQmtAccount.value) {
    return true;
  }
  if (isTruthyFlag(row?.is_local_synced)) {
    return true;
  }
  const sourceType = String(row?.source_type || '')
    .trim()
    .toUpperCase();
  if (sourceType === 'BROKER_QMT_SYNC') {
    return true;
  }
  const reasonText = String(row?.trade_reason || '');
  if (
    reasonText.includes('[BROKER_ORDER_NO=') ||
    reasonText.includes('[BROKER_TRADE_NO=')
  ) {
    return true;
  }
  return false;
}

function getActivityStorageSourceLabel(row) {
  return isLocalStoredActivity(row) ? '本地' : '线上(券商)';
}

function getActivityStorageSourceTagType(row) {
  return isLocalStoredActivity(row) ? 'success' : 'warning';
}

function getActivityStoredLocalText(row) {
  return isLocalStoredActivity(row) ? '是' : '否';
}

function canOperateActivityRow(row) {
  return isQmtAccount.value && isLocalStoredActivity(row);
}

function canEditActivityTradeRow(row) {
  // 模拟成交无需 QMT 同步标记，但必须属于当前账号。
  return isSimulatedAccount.value
    ? isSuperAdmin.value && Number(row?.id) > 0 && isSameActiveAccount(row?.account_id)
    : canOperateActivityRow(row);
}

function getActivityIdSet(list = []) {
  return new Set(
    (Array.isArray(list) ? list : [])
      .map((item) => Number(item?.id || 0))
      .filter((id) => id > 0)
  );
}

function pruneSelectedActivityRows() {
  const orderIds = getActivityIdSet(allOrders.value);
  const tradeIds = getActivityIdSet(trades.value);
  selectedActivityRows['today-orders'] = selectedActivityRows[
    'today-orders'
  ].filter((row) => orderIds.has(Number(row?.id || 0)));
  selectedActivityRows['history-orders'] = selectedActivityRows[
    'history-orders'
  ].filter((row) => orderIds.has(Number(row?.id || 0)));
  selectedActivityRows['today-trades'] = selectedActivityRows[
    'today-trades'
  ].filter((row) => tradeIds.has(Number(row?.id || 0)));
  selectedActivityRows['history-trades'] = selectedActivityRows[
    'history-trades'
  ].filter((row) => tradeIds.has(Number(row?.id || 0)));
}

function onActivitySelectionChange(tabName, rows = []) {
  if (!Object.prototype.hasOwnProperty.call(selectedActivityRows, tabName)) {
    return;
  }
  selectedActivityRows[tabName] = Array.isArray(rows) ? rows : [];
}

async function batchDeleteActivityRows() {
  if (
    !activeAccountId.value ||
    activityBatchDeleteLoading.value ||
    !activityBatchDeleteEnabled.value
  ) {
    return;
  }
  const selectedRows = [...selectedActivityRowsForActiveTab.value];
  if (!selectedRows.length) {
    ElMessage.warning('请先勾选要删除的记录');
    return;
  }
  const operableRows = selectedRows.filter((row) => canOperateActivityRow(row));
  const skippedCount = selectedRows.length - operableRows.length;
  if (!operableRows.length) {
    ElMessage.warning(
      '当前勾选记录均不支持删除，仅可删除已存储到本地的QMT同步数据'
    );
    return;
  }
  const isOrderTab = ['today-orders', 'history-orders'].includes(
    activeQueryTab.value
  );
  const targetText = isOrderTab ? '委托记录' : '成交记录';
  const confirmText =
    skippedCount > 0
      ? `已勾选 ${selectedRows.length} 条，将删除其中可操作的 ${operableRows.length} 条${targetText}（跳过 ${skippedCount} 条不可操作记录）。是否继续？`
      : `已勾选 ${selectedRows.length} 条，确定批量删除这些${targetText}吗？`;

  try {
    await ElMessageBox.confirm(confirmText, '批量删除确认', {
      type: 'warning',
      confirmButtonText: '确定删除',
      cancelButtonText: '取消',
    });
  } catch {
    return;
  }

  activityBatchDeleteLoading.value = true;
  try {
    const accountId = Number(activeAccountId.value);
    const tasks = operableRows.map((row) => {
      if (isOrderTab) {
        return deleteSimTradingActivityOrder(accountId, Number(row.id));
      }
      return deleteSimTradingActivityTrade(accountId, Number(row.id));
    });
    const results = await Promise.allSettled(tasks);
    const successCount = results.filter(
      (item) => item.status === 'fulfilled' && item.value?.success
    ).length;
    const failedCount = operableRows.length - successCount;
    if (successCount > 0) {
      await loadActivityPanels(activeAccountId.value);
    }
    if (failedCount <= 0) {
      ElMessage.success(`批量删除成功，共删除 ${successCount} 条${targetText}`);
    } else if (successCount > 0) {
      ElMessage.warning(
        `批量删除部分成功：成功 ${successCount} 条，失败 ${failedCount} 条${targetText}`
      );
    } else {
      ElMessage.error(`批量删除失败：${targetText}全部删除未成功`);
    }
  } catch (error) {
    console.error(error);
    ElMessage.error(error?.message || '批量删除失败');
  } finally {
    activityBatchDeleteLoading.value = false;
  }
}

function openOrderEditDialog(row) {
  if (!canOperateActivityRow(row)) {
    ElMessage.warning('仅支持编辑已存储到本地的QMT同步委托');
    return;
  }
  activityEditType.value = 'order';
  activityEditForm.account_id = Number(activeAccountId.value);
  activityEditForm.id = Number(row?.id || 0);
  activityEditForm.broker_order_id = String(row?.broker_order_id || '');
  activityEditForm.broker_deal_id = '';
  activityEditForm.trade_reason = String(row?.trade_reason || '');
  activityEditDialogVisible.value = true;
}

async function openLedgerTradeEdit(row, source = 'trade') {
  const canEdit = source === 'order' ? canUpdateActivityOrder.value : canUpdateActivityTrade.value;
  if (!canEdit || !isSimulatedAccount.value || !canEditActivityTradeRow(row) || ledgerTradeBusy.value || ledgerTradeEditVisible.value) return false;
  const accountId = Number(row.account_id);
  const id = Number(row.id);
  const fromOrder = source === 'order';
  ledgerOrderFills.value = [];
  if (fromOrder) {
    ledgerTradeBusy.value = true;
    try {
      const res = await listSimTradingOrderLedgerFills(accountId, id);
      if (!isSameActiveAccount(accountId)) return;
      if (!res?.success || !Array.isArray(res.payload?.trades)) throw new Error(res?.message || '无法读取关联成交');
      ledgerOrderFills.value = res.payload.trades;
    } catch (error) {
      if (isSameActiveAccount(accountId)) ElMessage.error(error?.message || '无法读取关联成交');
      return;
    } finally {
      ledgerTradeBusy.value = false;
    }
  }
  const orderOnly = fromOrder && ledgerOrderFills.value.length === 0;
  const fill = fromOrder ? (ledgerOrderFills.value.length === 1 ? ledgerOrderFills.value[0] : null) : row;
  Object.assign(ledgerTradeForm, {
    source, id, account_id: accountId, orderOnly, trade_id: fromOrder ? fill?.id ?? null : null,
    direction: fill?.direction ?? row.direction, reason: '',
    fill_quantity: String(fill?.fill_quantity ?? (orderOnly ? row.order_quantity : '')),
    fill_price: String(fill?.fill_price ?? (orderOnly ? row.order_price ?? '' : '')),
  });
  ledgerTradeError.value = '';
  ledgerTradeEditVisible.value = true;
  return true;
}

function finishReplayTradeEdit(saved) {
  const resolve = resolveReplayTradeEdit;
  resolveReplayTradeEdit = undefined;
  resolve?.(saved);
}

async function editReplayTrade(row) {
  // 与历史成交入口共用成交编辑表单及保存接口，不修改回放累计字段。
  if (!(await openLedgerTradeEdit(row, 'trade'))) return false;
  if (!ledgerTradeEditVisible.value) return false;
  return new Promise((resolve) => { resolveReplayTradeEdit = resolve; });
}

function selectLedgerOrderFill(id) {
  // 每次切换都从实际单笔成交初始化，不读取整单均价作为成交价。
  const fill = ledgerOrderFills.value.find((row) => row.id === id);
  if (!fill) return;
  Object.assign(ledgerTradeForm, {
    direction: fill.direction, fill_quantity: String(fill.fill_quantity), fill_price: String(fill.fill_price),
  });
  ledgerTradeError.value = '';
}

async function submitLedgerTradeEdit() {
  const form = ledgerTradeForm;
  const accountId = form.account_id;
  const fromOrder = form.source === 'order';
  const canEdit = fromOrder ? canUpdateActivityOrder.value : canUpdateActivityTrade.value;
  if (ledgerTradeBusy.value || !isSameActiveAccount(accountId) || !isSimulatedAccount.value || !isSuperAdmin.value || !canEdit) return;
  if (fromOrder && ledgerOrderFills.value.length > 1 && !form.trade_id) return;
  const quantity = Number(form.fill_quantity);
  if (!/^\d+$/.test(form.fill_quantity.trim()) || quantity <= 0 || quantity > 2147483647
      || !/^(?:\d+(?:\.\d{1,6})?|\.\d{1,6})$/.test(form.fill_price.trim())
      || Number(form.fill_price) <= 0 || !form.reason.trim()) {
    ledgerTradeError.value = '请填写正整数数量、有效价格（最多六位小数）和更正原因';
    return;
  }
  const payload = {
    direction: form.direction, fill_quantity: quantity, fill_price: form.fill_price.trim(),
    reason: form.reason.trim(),
  };
  if (fromOrder) payload.trade_id = form.trade_id;
  ledgerTradeError.value = '';
  ledgerTradeBusy.value = true;
  try {
    const editLedger = fromOrder ? editSimTradingOrderLedger : editSimTradingTradeLedger;
    const res = await editLedger(accountId, form.id, payload);
    if (!isSameActiveAccount(accountId)) return;
    if (!res?.success || res.payload?.saved !== true) {
      throw new Error(res?.message || '未收到有效的成交更正结果');
    }
    ElMessage.success('历史记录已保存，请重新检查交易数据');
    for (const warning of res.payload.warnings ?? []) ElMessage.warning(warning);
    const refresh = await Promise.allSettled([loadAccountDetail(accountId), loadLegacyTrades(accountId),
      loadLegacyOrders(false, accountId), loadCashFlows(accountId)]);
    if (refresh.some((result) => result.status === 'rejected')) ElMessage.warning('账本已保存，部分列表刷新失败，请手动刷新');
    // 先刷新页面来源，再解除核查互斥并重新扫描。
    finishReplayTradeEdit(true);
    ledgerTradeEditVisible.value = false;
  } catch (error) {
    if (isSameActiveAccount(accountId)) {
      ledgerTradeError.value = error?.message || '成交更正失败';
    }
  } finally {
    ledgerTradeBusy.value = false;
  }
}

function openTradeEditDialog(row) {
  if (!canUpdateActivityTrade.value || !canEditActivityTradeRow(row)) {
    ElMessage.warning('当前账号或成交不支持编辑');
    return;
  }
  activityEditType.value = isSimulatedAccount.value ? 'simulated-note' : 'trade';
  activityEditForm.account_id = Number(activeAccountId.value);
  activityEditForm.manual_note = String(row?.manual_note ?? '');
  activityEditForm.id = Number(row?.id || 0);
  activityEditForm.broker_order_id = String(row?.broker_order_id || '');
  activityEditForm.broker_deal_id = String(row?.broker_deal_id || '');
  activityEditForm.trade_reason = String(row?.trade_reason || '');
  activityEditDialogVisible.value = true;
}

async function submitActivityEdit() {
  if (
    !activeAccountId.value ||
    !isSameActiveAccount(activityEditForm.account_id) ||
    !activityEditForm.id ||
    activityEditSubmitting.value
  ) {
    return;
  }
  activityEditSubmitting.value = true;
  try {
    const accountId = Number(activeAccountId.value);
    if (activityEditType.value === 'order') {
      const payload = {
        broker_order_id:
          String(activityEditForm.broker_order_id || '').trim() || null,
        trade_reason:
          String(activityEditForm.trade_reason || '').trim() || null,
      };
      const res = await updateSimTradingActivityOrder(
        accountId,
        Number(activityEditForm.id),
        payload
      );
      if (!res?.success) {
        throw new Error(res?.message || '更新委托失败');
      }
      ElMessage.success('委托更新成功');
    } else if (activityEditType.value === 'simulated-note') {
      // 不复用 QMT 请求字段，避免覆盖原交易原因或合同编号。
      const res = await updateSimTradingActivityTrade(accountId, activityEditForm.id, {
        manual_note: activityEditForm.manual_note.trim() || null,
      });
      if (!res?.success) throw new Error(res?.message || '保存备注失败');
      if (!isSameActiveAccount(accountId)) return;
      ElMessage.success('成交备注已保存');
      activityEditDialogVisible.value = false;
      await loadLegacyTrades(accountId);
      return;
    } else {
      const payload = {
        broker_order_id:
          String(activityEditForm.broker_order_id || '').trim() || null,
        broker_deal_id:
          String(activityEditForm.broker_deal_id || '').trim() || null,
        trade_reason:
          String(activityEditForm.trade_reason || '').trim() || null,
      };
      const res = await updateSimTradingActivityTrade(
        accountId,
        Number(activityEditForm.id),
        payload
      );
      if (!res?.success) {
        throw new Error(res?.message || '更新成交失败');
      }
      ElMessage.success('成交更新成功');
    }
    activityEditDialogVisible.value = false;
    await loadActivityPanels(activeAccountId.value);
  } catch (error) {
    console.error(error);
    ElMessage.error(error?.message || '保存失败');
  } finally {
    activityEditSubmitting.value = false;
  }
}

async function deleteActivityOrderRow(row) {
  if (!canOperateActivityRow(row)) {
    ElMessage.warning('仅支持删除已存储到本地的QMT同步委托');
    return;
  }
  if (!activeAccountId.value || !row?.id) {
    return;
  }
  try {
    await ElMessageBox.confirm(
      '删除后无法恢复，确定删除该委托记录吗？',
      '删除确认',
      {
        type: 'warning',
        confirmButtonText: '确定删除',
        cancelButtonText: '取消',
      }
    );
  } catch {
    return;
  }
  try {
    const res = await deleteSimTradingActivityOrder(
      Number(activeAccountId.value),
      Number(row.id)
    );
    if (!res?.success) {
      throw new Error(res?.message || '删除委托失败');
    }
    ElMessage.success('委托删除成功');
    await loadActivityPanels(activeAccountId.value);
  } catch (error) {
    console.error(error);
    ElMessage.error(error?.message || '删除委托失败');
  }
}

function historyReplayStatus(row) {
  return row.profit_replay_included === false ? '不计入' : row.profit_replay_included === true ? '计入' : '未加载';
}

let historyReplayViewVersion = 0;
const isHistoryReplayView = () => (activeTab.value === 'profit-analysis'
  || (activeTab.value === 'query' && activeQueryTab.value === 'history-trades'))
  && canOperateActivityTrades.value && isSimulatedAccount.value && Boolean(activeAccountId.value);
const isCurrentHistoryReplayView = (version) => version === historyReplayViewVersion && isHistoryReplayView();

async function toggleHistoryReplay(row) {
  if (historyReplayBusy.value || !isHistoryReplayView() || !isSuperAdmin.value || !canUpdateActivityTrade.value
      || !canEditActivityTradeRow(row) || typeof row.profit_replay_included !== 'boolean') return;
  const accountId = Number(activeAccountId.value);
  const tradeId = Number(row.id);
  const included = !row.profit_replay_included;
  const version = historyReplayViewVersion;
  const action = included ? '恢复计入' : '设为不计入';
  historyReplayBusy.value = true;
  try {
    await ElMessageBox.confirm(
      `成交 ${row.trade_no || `#${tradeId}`}：${included ? '恢复计入后，本笔将参与下次盈亏重建。' : '设为不计入后，本笔将从下次盈亏重建中排除。'}这可能改变持仓回放和盈亏统计，但不会修改原始成交、账面资金或持仓，也不会自动重建。`,
      `确认${action}`,
      { type: 'warning', confirmButtonText: `确认${action}`, cancelButtonText: '取消' }
    );
    // 弹窗期间切换页面或失去权限，不再提交原操作。
    if (!isCurrentHistoryReplayView(version) || !isSuperAdmin.value || !canUpdateActivityTrade.value) return;
    const { payload } = await updateSimTradingTradeReplayInclusion(accountId, tradeId, included);
    if (payload?.id !== tradeId || payload.profit_replay_included !== included) throw new Error('未收到更新后的计入状态');
    if (isSameActiveAccount(accountId)) {
      // 只刷新本笔；盈亏面板的来源监听会使旧核查报告失效。
      trades.value = trades.value.map((item) => Number(item.id) === tradeId
        ? { ...item, profit_replay_included: included } : item);
      ElMessage.success(included ? '已恢复计入' : '已设为不计入');
    }
    return true;
  } catch (error) {
    if (error === 'cancel' || error === 'close') return;
    ElMessage.error(error?.message || '计入状态更新失败');
  } finally {
    historyReplayBusy.value = false;
  }
}

async function toggleTradePositionCheck(row) {
  if (historyReplayBusy.value || !isHistoryReplayView() || !canUpdateActivityTrade.value
      || !canEditActivityTradeRow(row) || typeof row.profit_replay_skip_position_check !== 'boolean') return false;
  const accountId = Number(activeAccountId.value);
  const tradeId = Number(row.id);
  const version = historyReplayViewVersion;
  const skip = !row.profit_replay_skip_position_check;
  const action = skip ? '忽略快照数量比对' : '恢复快照数量比对';
  historyReplayBusy.value = true;
  try {
    await ElMessageBox.confirm(
      `成交 ${row.trade_no || `#${tradeId}`}：${skip ? '仅忽略本笔交易前快照数量与历史累计持仓的差异。重建仍按历史成交累计，不用快照补数；资金、超卖和其他成交仍会检查。' : '重新检查本笔交易前快照数量与历史累计持仓。若差异未能解释，重建将再次被阻断。'}不修改原始成交或快照。`,
      `确认${action}`, { type: 'warning', confirmButtonText: `确认${action}`, cancelButtonText: '取消' }
    );
    if (!isCurrentHistoryReplayView(version) || !canUpdateActivityTrade.value || !canEditActivityTradeRow(row)) return false;
    const { payload } = await updateSimTradingTradePositionCheck(accountId, tradeId, skip);
    if (payload?.id !== tradeId || payload.profit_replay_skip_position_check !== skip) throw new Error('未收到更新后的快照数量比对状态');
    if (isSameActiveAccount(accountId)) {
      trades.value = trades.value.map((item) => Number(item.id) === tradeId
        ? { ...item, profit_replay_skip_position_check: skip } : item);
      ElMessage.success(`已${action}`);
    }
    return true;
  } catch (error) {
    if (error !== 'cancel' && error !== 'close') ElMessage.error(error?.message || '快照数量比对状态更新失败');
    return false;
  } finally {
    historyReplayBusy.value = false;
  }
}

async function reviewHistoryTradeDelete(row) {
  if (historyReplayBusy.value || !canDeleteActivityTrade.value || !canEditActivityTradeRow(row)) return;
  const accountId = Number(activeAccountId.value);
  const tradeId = Number(row.id);
  const version = historyReplayViewVersion;
  historyReplayBusy.value = true;
  try {
    const { payload } = await reviewSimTradingTradeDelete(accountId, tradeId);
    if (!payload?.scan_token || !Array.isArray(payload.flows)) throw new Error('未收到有效删除影响预览');
    if (!isCurrentHistoryReplayView(version) || !canDeleteActivityTrade.value) return;
    if (payload.status === 'PENDING_REVERSAL') {
      ElMessage.info('当前版本已登记待冲正审查，原成交和账本未修改');
      return;
    }
    const { value: reason } = await ElMessageBox.prompt(
      `成交 #${tradeId} · ${payload.trade.fill_quantity} 股 · 净额 ${payload.trade.net_amount} ${payload.trade.currency}\n委托已成交：${payload.order_filled_quantity ?? '无'} 股\n当前账面持仓：${payload.position ? `${payload.position.quantity} 股，成本 ${payload.position.cost}` : '未匹配到持仓'}；可用资金：${payload.available_cash}；冻结资金：${payload.frozen_cash}。\n关联流水：${payload.flows.map((flow) => `#${flow.id} ${flow.flow_type} ${flow.amount} ${flow.currency}`).join('、') || '无'}\n后续同标的成交：${payload.later_trade_count} 笔；做 T 引用：${payload.monitor_ids.join('、') || '无'}。\n这里只登记待冲正审查，不会冲正或删除，预览金额也不是可直接写入的调整额。`,
      '删除前：账本影响预览', { type: 'warning', inputValidator: (value) => !!value?.trim() || '请填写审查原因', confirmButtonText: '提交待冲正审查' }
    );
    if (!isCurrentHistoryReplayView(version) || !canDeleteActivityTrade.value) return;
    const res = await reviewSimTradingTradeDelete(accountId, tradeId, { scan_token: payload.scan_token, reason: reason.trim() });
    if (res?.payload?.status !== 'PENDING_REVERSAL') throw new Error('未收到待冲正审查结果');
    ElMessage.success('已登记待冲正审查，原成交和账本未修改');
  } catch (error) {
    if (error !== 'cancel' && error !== 'close') ElMessage.error(error?.message || '删除影响审查失败');
  } finally {
    historyReplayBusy.value = false;
  }
}

async function deleteActivityTradeRow(row) {
  if (isSimulatedAccount.value) {
    if (!canDeleteActivityTrade.value || !canEditActivityTradeRow(row)) {
      ElMessage.warning('当前账号或成交不支持回放核查');
      return;
    }
    // 导航只传定位信息；由最新报告决定能否排除、是否需要先修复审批。
    tradeCheckFocus.value = { accountId: Number(activeAccountId.value), tradeId: Number(row.id), tradeNo: row.trade_no };
    activeTab.value = 'profit-analysis';
    return;
  }
  if (!canOperateActivityRow(row)) {
    ElMessage.warning('仅支持删除已存储到本地的QMT同步成交');
    return;
  }
  if (!activeAccountId.value || !row?.id) {
    return;
  }
  try {
    await ElMessageBox.confirm(
      '删除后无法恢复，确定删除该成交记录吗？',
      '删除确认',
      {
        type: 'warning',
        confirmButtonText: '确定删除',
        cancelButtonText: '取消',
      }
    );
  } catch {
    return;
  }
  try {
    const res = await deleteSimTradingActivityTrade(
      Number(activeAccountId.value),
      Number(row.id)
    );
    if (!res?.success) {
      throw new Error(res?.message || '删除成交失败');
    }
    ElMessage.success('成交删除成功');
    await loadActivityPanels(activeAccountId.value);
  } catch (error) {
    console.error(error);
    ElMessage.error(error?.message || '删除成交失败');
  }
}

function normalizeStockFromApi(stock) {
  const exchangeCode =
    EXCHANGE_MAP[stock?.exchange_code] ||
    EXCHANGE_MAP[stock?.exchange] ||
    stock?.exchange_code ||
    stock?.exchange ||
    '';
  return {
    ...stock,
    exchange_code: exchangeCode,
    code: stock?.code || stock?.stock_code || '',
    name: stock?.name || stock?.stock_name || '',
    initialPrice: Number(stock?.price) || 0,
  };
}

function getStockSearchItems(result) {
  return result?.payload?.items || [];
}

function getStockSearchErrorMessage(result) {
  if (result?.code === 429) {
    return result?.message || '股票搜索触发限制，请稍后重试';
  }
  return result?.message || '股票搜索失败，请稍后重试';
}

function normalizeDate(value) {
  if (!value) return null;
  if (value instanceof Date)
    return Number.isNaN(value.getTime()) ? null : value;
  let normalized =
    typeof value === 'string' ? value.trim().replace(' ', 'T') : value;
  if (typeof normalized === 'string') {
    const hasTimezone = /[zZ]$|[+-]\d{2}:?\d{2}$/.test(normalized);
    if (!hasTimezone && normalized.includes('T')) {
      normalized = `${normalized}Z`;
    }
  }
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

function isToday(value) {
  const date = normalizeDate(value);
  if (!date) return false;
  const now = new Date();
  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  );
}

function matchesKeyword(item) {
  if (!queryFilters.keyword) return true;
  const keyword = String(queryFilters.keyword).trim().toLowerCase();
  if (!keyword) return true;
  const stockCode = String(item.stock_code || '').toLowerCase();
  const stockName = String(item.stock_name || '').toLowerCase();
  return stockCode.includes(keyword) || stockName.includes(keyword);
}

function matchesOrderKeyword(item) {
  if (!queryFilters.orderKeyword) return true;
  const keyword = String(queryFilters.orderKeyword).trim().toLowerCase();
  if (!keyword) return true;
  const orderNo = String(item.order_no || '').toLowerCase();
  const tradeNo = String(item.trade_no || '').toLowerCase();
  return orderNo.includes(keyword) || tradeNo.includes(keyword);
}

function matchesDateRange(value) {
  if (
    !Array.isArray(queryFilters.dateRange) ||
    queryFilters.dateRange.length !== 2
  )
    return true;
  const date = normalizeDate(value);
  if (!date) return false;
  const start = normalizeDate(`${queryFilters.dateRange[0]}T00:00:00`);
  const end = normalizeDate(`${queryFilters.dateRange[1]}T23:59:59`);
  if (!start || !end) return true;
  return date >= start && date <= end;
}

function filterOrders(list) {
  return list.filter((item) => {
    if (!matchesKeyword(item)) return false;
    if (!matchesOrderKeyword(item)) return false;
    if (queryFilters.direction && item.direction !== queryFilters.direction)
      return false;
    if (
      queryFilters.orderStatus &&
      item.order_status !== queryFilters.orderStatus
    )
      return false;
    return matchesDateRange(item.placed_time);
  });
}

function filterTrades(list) {
  return list.filter((item) => {
    if (!matchesKeyword(item)) return false;
    if (!matchesOrderKeyword(item)) return false;
    if (queryFilters.direction && item.direction !== queryFilters.direction)
      return false;
    return matchesDateRange(item.traded_time);
  });
}

function filterCashFlows(list) {
  return list.filter((item) => {
    if (!matchesKeyword(item)) return false;
    if (queryFilters.flowType && item.flow_type !== queryFilters.flowType)
      return false;
    return matchesDateRange(item.occurred_time);
  });
}

function paginateList(list, pager) {
  const page = Number(pager?.page || 1);
  const pageSize = Number(pager?.pageSize || 10);
  const start = (page - 1) * pageSize;
  return list.slice(start, start + pageSize);
}

function resetAllQueryPages() {
  Object.values(queryPagination).forEach((pager) => {
    pager.page = 1;
  });
}

async function applyQueryFilters() {
  if (querySearchLoading.value) {
    return;
  }
  querySearchLoading.value = true;
  try {
    if (activeQueryTab.value === 'cash-flows') {
      await loadCashFlows(activeAccountId.value);
    } else {
      await loadActivityPanels(activeAccountId.value);
    }

    queryFilters.keyword = queryForm.keyword;
    queryFilters.orderKeyword = queryForm.orderKeyword;
    queryFilters.direction = queryForm.direction;
    queryFilters.orderStatus = queryForm.orderStatus;
    queryFilters.flowType = queryForm.flowType;
    queryFilters.dateRange = Array.isArray(queryForm.dateRange)
      ? [...queryForm.dateRange]
      : [];
    resetAllQueryPages();
  } catch (error) {
    console.error(error);
    ElMessage.error(error?.message || '查询刷新失败');
  } finally {
    querySearchLoading.value = false;
  }
}

function resetQueryFilters() {
  queryForm.keyword = '';
  queryForm.orderKeyword = '';
  queryForm.direction = '';
  queryForm.orderStatus = '';
  queryForm.flowType = '';
  queryForm.dateRange = [];
  queryFilters.keyword = '';
  queryFilters.orderKeyword = '';
  queryFilters.direction = '';
  queryFilters.orderStatus = '';
  queryFilters.flowType = '';
  queryFilters.dateRange = [];
  resetAllQueryPages();
}

function profitClass(value) {
  const num = Number(value || 0);
  if (num > 0) return 'profit-up';
  if (num < 0) return 'profit-down';
  return '';
}

function calcEstimatedFee(amount, direction) {
  const normalizedAmount = decimalValue(amount);
  if (normalizedAmount <= 0) return 0;
  const commission = Math.max(normalizedAmount * 0.0003, 5);
  const stampDuty = direction === 'SELL' ? normalizedAmount * 0.001 : 0;
  return Number((commission + stampDuty).toFixed(4));
}

function findPositionByForm(form) {
  return (
    positions.value.find(
      (item) =>
        item.stock_code === form.stock_code &&
        item.exchange_code === form.exchange_code
    ) || null
  );
}

function getSelectedStockPrice(form) {
  const selectedStock =
    form === buyForm ? selectedBuyStock.value : selectedSellStock.value;
  const selectedPrice = decimalValue(selectedStock?.initialPrice);
  if (selectedPrice > 0) return selectedPrice;
  const positionPrice = decimalValue(findPositionByForm(form)?.current_price);
  if (positionPrice > 0) return positionPrice;
  const formPrice = decimalValue(form.order_price);
  return formPrice > 0 ? formPrice : 0;
}

function syncManualOrderFormMode(form, options = {}) {
  const { forceOrderType = false, forcePrice = false } = options;
  if (forceOrderType || !form.order_type) {
    form.order_type = defaultManualOrderType.value;
  }
  if (form.order_type === 'LIMIT') {
    const currentPrice = getSelectedStockPrice(form);
    if (currentPrice > 0 && (forcePrice || !(Number(form.order_price) > 0))) {
      form.order_price = currentPrice;
    }
    return;
  }
  if (forcePrice) {
    form.order_price = null;
  }
}

function getEffectiveExecutionPrice(direction, form) {
  const currentPrice = getSelectedStockPrice(form);
  const orderPrice = decimalValue(form.order_price);

  if (form.order_type === 'MARKET') {
    return currentPrice;
  }

  if (form.order_type === 'LIMIT') {
    if (
      direction === 'BUY' &&
      currentPrice > 0 &&
      orderPrice > 0 &&
      currentPrice <= orderPrice
    ) {
      return currentPrice;
    }
    if (
      direction === 'SELL' &&
      currentPrice > 0 &&
      orderPrice > 0 &&
      currentPrice >= orderPrice
    ) {
      return currentPrice;
    }
    return orderPrice;
  }

  return currentPrice || orderPrice;
}

function buildOrderEstimate(direction, form) {
  const quantity = Math.max(0, Number(form.order_quantity || 0));
  const marketPrice = decimalValue(getEffectiveExecutionPrice(direction, form));
  const amount = Number((marketPrice * quantity).toFixed(4));
  const fee = calcEstimatedFee(amount, direction);
  const availableCash = decimalValue(summary.value?.available_cash);
  const position = findPositionByForm(form);
  const sellableQuantity = Number(position?.sellable_quantity || 0);
  return {
    amount,
    fee,
    frozenCash: Number((amount + fee).toFixed(4)),
    netAmount: Number((amount - fee).toFixed(4)),
    insufficient:
      direction === 'BUY'
        ? amount + fee > availableCash
        : quantity > sellableQuantity,
    sellableQuantity,
  };
}

function calcFrozenAmount(price, quantity, direction) {
  const amount = Number(
    (decimalValue(price) * Math.max(0, Number(quantity || 0))).toFixed(4)
  );
  const fee = calcEstimatedFee(amount, direction);
  return Number((amount + fee).toFixed(4));
}

function getAffordableQuantity(form, direction, budget) {
  const normalizedBudget = decimalValue(budget);
  const price = decimalValue(getEffectiveExecutionPrice(direction, form));
  const step = getOrderQuantityStep(form.exchange_code);
  const minQuantity = getMinOrderQuantity(form.exchange_code);
  if (normalizedBudget <= 0 || price <= 0) {
    return 0;
  }
  const maxLots = Math.max(
    0,
    Math.floor(normalizedBudget / Math.max(price * step, 0.0001))
  );
  let left = 0;
  let right = maxLots;
  let bestLots = 0;
  while (left <= right) {
    const middle = Math.floor((left + right) / 2);
    const quantity = middle * step;
    if (calcFrozenAmount(price, quantity, direction) <= normalizedBudget) {
      bestLots = middle;
      left = middle + 1;
    } else {
      right = middle - 1;
    }
  }
  const quantity = bestLots * step;
  return quantity >= minQuantity ? quantity : 0;
}

function mergeRiskConfig(base, override) {
  const baseRisk = base?.risk || {};
  const overrideRisk = override?.risk || {};
  return {
    risk: {
      ...baseRisk,
      ...overrideRisk,
      max_holdings_by_market: {
        ...(baseRisk.max_holdings_by_market || {}),
        ...(overrideRisk.max_holdings_by_market || {}),
      },
    },
  };
}

function normalizeRiskPercentValue(value) {
  const numericValue = Number(value ?? 0);
  if (!Number.isFinite(numericValue) || numericValue <= 0) {
    return 0;
  }
  return numericValue > 0 && numericValue < 1
    ? numericValue * 100
    : numericValue;
}

function getActiveRiskPayload() {
  const config = accountRiskRuntimeConfig.value;
  if (!config) {
    return null;
  }
  const risk = config.risk || {};
  const marketRegime = normalizeMarketRegimePayload(risk.current_market_regime);
  const maxHoldingsByMarket = risk.max_holdings_by_market || {};
  return {
    marketRegime,
    maxHoldings: Number(maxHoldingsByMarket[marketRegime.key] ?? 0),
    bullMaxHoldings: Number(maxHoldingsByMarket.bull ?? 0),
    reservedTSlotCount: Number(risk.reserved_t_slot_count ?? 0),
    maxFloatingLossPercent: normalizeRiskPercentValue(
      risk.max_floating_loss_ratio
    ),
  };
}

function getActivePositionsForRisk() {
  return positions.value.filter(
    (item) => Number(item?.total_quantity || 0) > 0
  );
}

function formatStrategyCategoryLabel(value) {
  const category = String(value || '')
    .trim()
    .toUpperCase();
  if (category === 'ACCOUNT_RISK') {
    return '账号风控';
  }
  if (category === 'OPEN_POSITION') {
    return '建仓策略';
  }
  if (category === 'CLOSE_POSITION') {
    return '清仓策略';
  }
  if (category === 'INTRADAY_T') {
    return '做T策略';
  }
  return category || '--';
}

function formatStrategyExecuteResult(value) {
  const text = String(value || '').trim();
  if (!text) {
    return '--';
  }
  if (text.length <= 48) {
    return text;
  }
  return `${text.slice(0, 48)}...`;
}

function getAutoStrategyStatusLabel(status, backendLabel) {
  const backendText = String(backendLabel || '').trim();
  if (backendText) {
    return backendText;
  }
  const normalized = String(status || '')
    .trim()
    .toUpperCase();
  const labelMap = {
    RUNNING_OK: '运行中',
    PENDING_FIRST_RUN: '待首次执行',
    STALE_NO_RECENT_EXECUTION: '超过阈值未执行',
    DISPATCH_FAILED: '最近分发失败',
    BLOCKED_READ_ONLY_MODE: '只读模式已拦截',
    BLOCKED_SCHEDULER_DISABLED: '调度器已关闭',
    BLOCKED_AUTOMATION_DISABLED: '账号自动化已关闭',
    BLOCKED_ACCOUNT_INACTIVE: '账号非激活',
    BLOCKED_BINDING_DISABLED: '绑定已停用',
    BLOCKED_STRATEGY_DISABLED: '策略模板已停用',
  };
  return labelMap[normalized] || '状态未知';
}

function getAutoStrategyStatusTagType(status) {
  const normalized = String(status || '')
    .trim()
    .toUpperCase();
  if (normalized === 'RUNNING_OK') {
    return 'success';
  }
  if (normalized === 'PENDING_FIRST_RUN') {
    return 'warning';
  }
  if (
    normalized === 'DISPATCH_FAILED' ||
    normalized.startsWith('BLOCKED_') ||
    normalized === 'STALE_NO_RECENT_EXECUTION'
  ) {
    return 'danger';
  }
  return 'info';
}

function normalizeStockFilterStock(stock) {
  const stockCode = String(
    stock?.stock_code || stock?.code || stock?.symbol || ''
  )
    .trim()
    .toUpperCase();
  const exchangeCode = String(
    stock?.exchange_code || stock?.exchange || stock?.market || ''
  )
    .trim()
    .toUpperCase();
  const stockName = String(stock?.stock_name || stock?.name || '').trim();
  if (!stockCode) {
    return null;
  }
  return {
    stock_code: stockCode,
    exchange_code: exchangeCode,
    stock_name: stockName,
    key: `${stockCode}.${exchangeCode || 'UNKNOWN'}`,
  };
}

function getStockFilterModeByBinding(binding) {
  const mode = String(binding?.account_override_json?.stock_filter?.mode || '')
    .trim()
    .toUpperCase();
  if (['DISABLED', 'BLACKLIST', 'WHITELIST'].includes(mode)) {
    return mode;
  }
  const legacyCodes = binding?.account_override_json?.blacklist?.stock_codes;
  return Array.isArray(legacyCodes) && legacyCodes.length
    ? 'BLACKLIST'
    : 'DISABLED';
}

function getStockFilterStocksByBinding(binding) {
  const stocks = binding?.account_override_json?.stock_filter?.stocks;
  if (Array.isArray(stocks)) {
    return stocks.map(normalizeStockFilterStock).filter(Boolean);
  }
  const legacyCodes = binding?.account_override_json?.blacklist?.stock_codes;
  return Array.isArray(legacyCodes)
    ? legacyCodes
        .map((stockCode) =>
          normalizeStockFilterStock({ stock_code: stockCode })
        )
        .filter(Boolean)
    : [];
}

function getStockFilterModeLabelByBinding(binding) {
  const mode = getStockFilterModeByBinding(binding);
  return (
    {
      DISABLED: '关闭黑白名单',
      BLACKLIST: '开启股票黑名单',
      WHITELIST: '开启股票白名单',
    }[mode] || '关闭黑白名单'
  );
}

function formatStockFilterStock(stock) {
  const normalized = normalizeStockFilterStock(stock) || {};
  const fullCode = normalized.exchange_code
    ? `${normalized.stock_code}.${normalized.exchange_code}`
    : normalized.stock_code;
  return normalized.stock_name
    ? `${normalized.stock_name}（${fullCode}）`
    : fullCode;
}

function openStockFinance(stock) {
  const normalized = normalizeStockFilterStock(stock);
  if (!normalized?.stock_code) {
    return;
  }
  window.open(
    `https://finance.baidu.com/stock/ab-${normalized.stock_code}`,
    '_blank',
    'noopener'
  );
}

function buildAccountRiskOverview() {
  const riskPayload = getActiveRiskPayload();
  if (!riskPayload) {
    return { enabled: false };
  }
  const totalAsset = decimalValue(summary.value?.current_total_asset);
  const availableCash = decimalValue(summary.value?.available_cash);
  const activePositions = getActivePositionsForRisk();
  const currentHoldingCount = activePositions.length;
  const totalSlots = Math.max(
    riskPayload.bullMaxHoldings + riskPayload.reservedTSlotCount,
    0
  );
  const slotAmount =
    totalSlots > 0 ? Number((totalAsset / totalSlots).toFixed(2)) : 0;
  const maxFloatingLossAmount = Number(
    ((totalAsset * riskPayload.maxFloatingLossPercent) / 100).toFixed(2)
  );
  const remainingOpenSlots = Math.max(
    riskPayload.maxHoldings - currentHoldingCount,
    0
  );
  const triggeredRiskPositionCount = activePositions.filter((item) => {
    const pnlAmount = Number(item?.unrealized_pnl || 0);
    if (!(totalAsset > 0) || !(pnlAmount < 0)) {
      return false;
    }
    return (
      Math.abs(pnlAmount) / totalAsset >=
      riskPayload.maxFloatingLossPercent / 100
    );
  }).length;
  let riskState = 'PASSED';
  let riskStateLabel = '通过';
  let allowOpenPosition = true;
  let allowIntradayT = riskPayload.reservedTSlotCount > 0;
  const allowClosePosition = true;
  let terminateRemaining = false;
  const warnings = [];

  if (!allowIntradayT) {
    warnings.push('当前账号风控未预留做T分块，做T策略默认应保持关闭。');
  }
  if (triggeredRiskPositionCount > 0) {
    riskState = 'FORCE_CLOSE_TRIGGERED';
    riskStateLabel = '强制降风险';
    allowOpenPosition = false;
    allowIntradayT = false;
    terminateRemaining = true;
    warnings.push(
      `检测到 ${triggeredRiskPositionCount} 只持仓股票的浮亏占总资产比例超过阈值 ${riskPayload.maxFloatingLossPercent.toFixed(2)}%，账号进入强制降风险状态。`
    );
  } else if (remainingOpenSlots <= 0) {
    riskState = 'MAX_HOLDINGS_REACHED';
    riskStateLabel = '已达持仓上限';
    allowOpenPosition = false;
    warnings.push(
      `当前市场环境=${riskPayload.marketRegime.label}，股票最大持仓个数=${riskPayload.maxHoldings}，当前已持仓数=${currentHoldingCount}，已无可新增仓位名额。`
    );
  }

  const recommendedOpenBudget = Number(
    (slotAmount > 0 ? slotAmount : availableCash).toFixed(2)
  );
  return {
    enabled: true,
    marketRegimeLabel: riskPayload.marketRegime.label,
    maxFloatingLossPercentText: `${riskPayload.maxFloatingLossPercent.toFixed(2).replace(/\.00$/, '')}%`,
    warnings,
    capacityItems: [
      { label: '风控状态', value: riskStateLabel },
      {
        label: '剩余可新增股票数',
        value: `${remainingOpenSlots} 只`,
        description:
          '表示在当前风控上限下，还能再新增多少只不同股票，不是还能买多少股。',
      },
      {
        label: '本次开仓参考金额',
        value: `${formatMoney(recommendedOpenBudget)} 元`,
        description:
          '这是账号风控按当前总资产和分块规则推导出的本次开仓参考额度，不是固定配置项。',
      },
      {
        label: '触发强平预警持仓数',
        value: `${triggeredRiskPositionCount} 只`,
      },
      { label: '后续策略是否应终止', value: terminateRemaining ? '是' : '否' },
    ],
    permissionItems: [
      {
        label: '建仓',
        value: allowOpenPosition ? '允许' : '拦截',
        allowed: allowOpenPosition,
      },
      {
        label: '卖出',
        value: allowClosePosition ? '允许' : '拦截',
        allowed: allowClosePosition,
      },
      {
        label: '做T',
        value: allowIntradayT ? '允许' : '关闭',
        allowed: allowIntradayT,
      },
    ],
    boundaryItems: [
      { label: '当前市场环境', value: riskPayload.marketRegime.label },
      { label: '当前股票最大持仓个数', value: `${riskPayload.maxHoldings} 只` },
      {
        label: '牛市股票最大持仓个数(M)',
        value: `${riskPayload.bullMaxHoldings} 只`,
      },
      {
        label: '做T预留分块数(N)',
        value: `${riskPayload.reservedTSlotCount} 份`,
      },
      { label: '当前总分块数(M + N)', value: `${totalSlots} 份` },
      { label: '风控单份分块金额', value: `${formatMoney(slotAmount)} 元` },
      {
        label: '浮亏阈值（比例 / 金额）',
        value: `${riskPayload.maxFloatingLossPercent.toFixed(2).replace(/\.00$/, '')}% / ${formatMoney(maxFloatingLossAmount)} 元`,
        type: 'loss-threshold',
      },
    ],
  };
}

function goToAccountRiskStrategy() {
  // 跳转至“自动化策略”tab页，方便用户查看当前账号的风控策略配置
  router.push(
    `/sim-trading/account-detail?accountId=${currentAccount?.value?.id}&tab=strategy`
  );
}

function buildBuyRiskSummary() {
  const riskPayload = getActiveRiskPayload();
  if (!riskPayload) {
    return { enabled: false };
  }
  const totalSlots = Math.max(
    riskPayload.bullMaxHoldings + riskPayload.reservedTSlotCount,
    0
  );
  const currentHoldingCount = getActivePositionsForRisk().length;
  const remainingOpenSlots = Math.max(
    riskPayload.maxHoldings - currentHoldingCount,
    0
  );
  const totalAsset = decimalValue(summary.value?.current_total_asset);
  const slotAmount =
    totalSlots > 0 ? Number((totalAsset / totalSlots).toFixed(2)) : 0;
  const maxBuyQuantityByRisk = getAffordableQuantity(
    buyForm,
    'BUY',
    slotAmount
  );
  const maxBuyQuantityByCash = getAffordableQuantity(
    buyForm,
    'BUY',
    summary.value?.available_cash
  );
  const maxBuyQuantity =
    maxBuyQuantityByRisk > 0 && maxBuyQuantityByCash > 0
      ? Math.min(maxBuyQuantityByRisk, maxBuyQuantityByCash)
      : Math.max(maxBuyQuantityByRisk, maxBuyQuantityByCash);
  return {
    enabled: true,
    marketRegimeLabel: riskPayload.marketRegime.label,
    maxHoldings: riskPayload.maxHoldings,
    currentHoldingCount,
    remainingOpenSlots,
    slotAmount,
    maxBuyQuantity,
  };
}

function buildSellRiskSummary() {
  const riskPayload = getActiveRiskPayload();
  if (!riskPayload) {
    return { enabled: false };
  }
  const totalAsset = decimalValue(summary.value?.current_total_asset);
  const maxFloatingLossAmount = Number(
    ((totalAsset * riskPayload.maxFloatingLossPercent) / 100).toFixed(2)
  );
  return {
    enabled: true,
    marketRegimeLabel: riskPayload.marketRegime.label,
    maxFloatingLossPercentText: `${riskPayload.maxFloatingLossPercent.toFixed(2).replace(/\.00$/, '')}%`,
    maxFloatingLossAmount,
    sellableQuantity: getMaxAllowedOrderQuantity('SELL', sellForm),
    note: '卖出方向当前不做额外账号级数量拦截；主要参考当前可卖数量，以及个股浮亏超过阈值时系统可能触发风控清仓。',
  };
}

function getQuickRatioQuantity(direction, form, ratio) {
  const normalizedRatio = Number(ratio || 0);
  if (!(normalizedRatio > 0)) {
    return 0;
  }
  if (direction === 'BUY') {
    const budget =
      decimalValue(summary.value?.available_cash) * normalizedRatio;
    return getAffordableQuantity(form, direction, budget);
  }
  const position = findPositionByForm(form);
  const sellableQuantity = Number(position?.sellable_quantity || 0);
  if (!(sellableQuantity > 0)) {
    return 0;
  }
  const rawQuantity =
    normalizedRatio >= 1
      ? sellableQuantity
      : Math.floor(sellableQuantity * normalizedRatio);
  return Math.min(
    getNormalizedPresetQuantity(form.exchange_code, rawQuantity),
    sellableQuantity
  );
}

function canUseQuickRatio(direction, form, ratio) {
  if (actionLoading.value) {
    return false;
  }
  if (!form.stock_code || !form.exchange_code) {
    return false;
  }
  return getQuickRatioQuantity(direction, form, ratio) > 0;
}

function applyQuickRatio(direction, ratio) {
  const targetForm = direction === 'BUY' ? buyForm : sellForm;
  const quantity = getQuickRatioQuantity(direction, targetForm, ratio);
  if (!(quantity > 0)) {
    ElMessage.info(
      direction === 'BUY'
        ? '请先选择股票并确认可用买入价格'
        : '请先选择可卖持仓'
    );
    return;
  }
  targetForm.order_quantity = quantity;
}

function canApplyBuyRiskMaxQuantity() {
  return (
    buyRiskSummary.value.enabled &&
    Number(buyRiskSummary.value.maxBuyQuantity || 0) > 0
  );
}

function applyBuyRiskMaxQuantity() {
  if (!canApplyBuyRiskMaxQuantity()) {
    ElMessage.info('请先选择股票并确认可用买入价格');
    return;
  }
  buyForm.order_quantity = Number(buyRiskSummary.value.maxBuyQuantity || 0);
}

async function suggestStocks(query) {
  if (!query) {
    stockSearchOptions.value = [];
    return;
  }
  stockSearchLoading.value = true;
  try {
    const result = await searchSimTradingStocks(query, false);
    if (result?.success === false) {
      stockSearchOptions.value = [];
      ElMessage.error(getStockSearchErrorMessage(result));
      return;
    }
    stockSearchOptions.value = getStockSearchItems(result).map((stock) => {
      const normalized = normalizeStockFromApi(stock);
      return {
        ...normalized,
        label: `${normalized.name}：${normalized.exchange_code}${normalized.code}`,
        key: `${normalized.exchange_code}_${normalized.code}`,
      };
    });
  } catch (error) {
    console.error(error);
    ElMessage.error(error?.message || '股票搜索失败，请稍后重试');
    stockSearchOptions.value = [];
  } finally {
    stockSearchLoading.value = false;
  }
}

const searchBuyStocks = (query) => suggestStocks(query);
const searchSellStocks = (query) => suggestStocks(query);
const searchConditionStocks = (query) => suggestStocks(query);

function applyStockSelection(stock, targetForm, options = {}) {
  if (!stock) return;
  const { syncPrice = false } = options;
  targetForm.stock_code = `${stock.code}.${stock.exchange_code}`;
  targetForm.stock_name = stock.name || '';
  targetForm.exchange_code = stock.exchange_code || '';
  if (isQmtAccount.value && targetForm.order_type === 'MARKET') {
    targetForm.order_type = defaultManualOrderType.value;
  }
  if (
    syncPrice ||
    !Number(targetForm.order_price) ||
    targetForm.order_type === 'MARKET' ||
    (isQmtAccount.value && targetForm.order_type === 'LIMIT')
  ) {
    targetForm.order_price = stock.initialPrice || 0;
  }
}

function refreshSelectedStock(selectedStock, targetForm, side) {
  if (!selectedStock?.name && !selectedStock?.code) {
    ElMessage.info('请先搜索并选择股票');
    return;
  }
  const query = selectedStock?.name || selectedStock?.code || '';
  suggestStocks(query).then(() => {
    if (!stockSearchOptions.value.length) return;
    const matched =
      stockSearchOptions.value.find((item) => item.key === selectedStock.key) ||
      stockSearchOptions.value[0];
    applyStockSelection(matched, targetForm, { syncPrice: true });
    if (side === 'buy') {
      selectedBuyStock.value = matched;
    } else if (side === 'condition') {
      selectedConditionStock.value = matched;
    } else {
      selectedSellStock.value = matched;
    }
  });
}

function openEditPositionDialog(row) {
  if (!isSimulatedAccount.value) {
    ElMessage.info('真实券商持仓不支持在 FFC 中直接修改调试持仓字段');
    return;
  }
  editingPosition.value = row;
  positionEditForm.avg_cost_price = Number(row?.avg_cost_price || 0);
  positionEditForm.total_quantity = Number(row?.total_quantity || 0);
  positionEditForm.sellable_quantity = Number(row?.sellable_quantity || 0);
  positionEditForm.frozen_quantity = Number(row?.frozen_quantity || 0);
  positionEditVisible.value = true;
}

async function submitPositionEdit() {
  if (!activeAccountId.value || !editingPosition.value) {
    return;
  }
  if (!(Number(positionEditForm.avg_cost_price) >= 0)) {
    ElMessage.warning('成本价不能小于 0');
    return;
  }
  if (!(Number(positionEditForm.total_quantity) >= 0)) {
    ElMessage.warning('总持仓不能小于 0');
    return;
  }
  if (!(Number(positionEditForm.sellable_quantity) >= 0)) {
    ElMessage.warning('可卖数量不能小于 0');
    return;
  }
  if (!(Number(positionEditForm.frozen_quantity) >= 0)) {
    ElMessage.warning('冻结数量不能小于 0');
    return;
  }
  if (!positionEditQuantityValidationPass.value) {
    ElMessage.warning('总持仓必须等于可卖数量+冻结数量');
    return;
  }
  positionEditSubmitting.value = true;
  try {
    const res = await updateSimTradingPosition(
      Number(activeAccountId.value),
      editingPosition.value.id,
      {
        avg_cost_price: Number(
          Number(positionEditForm.avg_cost_price).toFixed(2)
        ),
        total_quantity: Number(positionEditForm.total_quantity),
        sellable_quantity: Number(positionEditForm.sellable_quantity),
        frozen_quantity: Number(positionEditForm.frozen_quantity),
      }
    );
    if (!res?.success) {
      ElMessage.error(res?.message || '更新持仓失败');
      return;
    }
    ElMessage.success('持仓调试字段已更新');
    positionEditVisible.value = false;
    await loadAccountDetail();
  } catch (error) {
    console.error(error);
    ElMessage.error(error?.message || '更新持仓失败');
  } finally {
    positionEditSubmitting.value = false;
  }
}

async function submitConditionOrder() {
  if (!supportsConditionOrder.value || !currentAccount.value) {
    return;
  }
  if (!conditionForm.stock_code || !conditionForm.stock_name) {
    ElMessage.warning('请先选择股票');
    return;
  }
  if (!(Number(conditionForm.trigger_price) > 0)) {
    ElMessage.warning('请填写有效触发价/阈值');
    return;
  }
  if (!(Number(conditionForm.order_quantity) > 0)) {
    ElMessage.warning('委托数量必须大于 0');
    return;
  }
  if (
    conditionForm.order_type === 'LIMIT' &&
    !(Number(conditionForm.order_price) > 0)
  ) {
    ElMessage.warning('限价条件单必须填写委托价格');
    return;
  }
  actionLoading.value = true;
  try {
    const res = await createSimTradingConditionOrder({
      account_id: Number(activeAccountId.value),
      stock_code: conditionForm.stock_code,
      stock_name: conditionForm.stock_name,
      exchange_code: conditionForm.exchange_code,
      direction: conditionForm.direction,
      order_type: conditionForm.order_type,
      order_quantity: Number(conditionForm.order_quantity),
      order_price:
        conditionForm.order_type === 'LIMIT'
          ? Number(conditionForm.order_price)
          : null,
      trigger_type: conditionForm.trigger_type,
      trigger_price: Number(conditionForm.trigger_price),
      currency: currentAccount.value.base_currency || 'CNY',
      remark: conditionForm.remark,
    });
    if (!res?.success) {
      ElMessage.error(res?.message || '条件单提交失败');
      return;
    }
    ElMessage.success('条件单已提交');
    await loadConditionOrders();
  } catch (error) {
    console.error(error);
    ElMessage.error(error?.message || '条件单提交失败');
  } finally {
    actionLoading.value = false;
  }
}

async function cancelOneCondition(row) {
  if (!row?.condition_order_id) {
    return;
  }
  actionLoading.value = true;
  try {
    const res = await cancelSimTradingConditionOrder(row.condition_order_id, {
      account_id: Number(activeAccountId.value),
    });
    if (!res?.success) {
      ElMessage.error(res?.message || '条件单撤销失败');
      return;
    }
    ElMessage.success('条件单已撤销');
    await loadConditionOrders();
  } catch (error) {
    console.error(error);
    ElMessage.error(error?.message || '条件单撤销失败');
  } finally {
    actionLoading.value = false;
  }
}

function goAccountList() {
  router.push('/sim-trading/accounts');
}

function presetOrder(direction, row) {
  activeTab.value = direction === 'SELL' ? 'sell' : 'buy';
  const target = direction === 'SELL' ? sellForm : buyForm;
  target.stock_code = row.stock_code;
  target.stock_name = row.stock_name;
  target.exchange_code = row.exchange_code;
  target.order_type = defaultManualOrderType.value;
  target.order_price =
    target.order_type === 'LIMIT' ? Number(row.current_price || 0) : null;
  target.order_quantity =
    direction === 'SELL'
      ? getNormalizedPresetQuantity(row.exchange_code, row.sellable_quantity)
      : getMinOrderQuantity(row.exchange_code);
  const selected = {
    code: String(row.stock_code || '').split('.')[0] || row.stock_code,
    name: row.stock_name,
    exchange_code: row.exchange_code,
    key: `${row.exchange_code}_${String(row.stock_code || '').split('.')[0] || row.stock_code}`,
    label: `${row.stock_name}：${row.exchange_code}${String(row.stock_code || '').split('.')[0] || row.stock_code}`,
    initialPrice: Number(row.current_price || 0),
  };
  if (direction === 'SELL') {
    selectedSellStock.value = selected;
  } else {
    selectedBuyStock.value = selected;
  }
}

function quickSelectPosition(direction, row) {
  presetOrder(direction, row);
  ElMessage.success(direction === 'BUY' ? '已带入买入股票' : '已带入卖出股票');
}

function viewTradeHistory(row) {
  activeTab.value = 'query';
  activeQueryTab.value = 'history-trades';
  queryForm.keyword = row?.stock_code || row?.stock_name || '';
  queryForm.orderKeyword = '';
  applyQueryFilters();
}

function openSelfSelectedQuotesForPositions() {
  const rows = Array.isArray(positions.value) ? positions.value : [];
  if (!rows.length) {
    ElMessage.info('当前暂无持仓股票');
    return;
  }
  // 优先使用股票名称拼接查询词，缺失时降级使用股票代码。
  const stockNames = Array.from(
    new Set(
      rows.map((item) => String(item?.stock_name || '').trim()).filter(Boolean)
    )
  );
  const stockCodes = Array.from(
    new Set(
      rows.map((item) => String(item?.stock_code || '').trim()).filter(Boolean)
    )
  );
  const keywordList = stockNames.length ? stockNames : stockCodes;
  const stockNameQuery = keywordList.join(' ');
  if (!stockNameQuery) {
    ElMessage.warning('当前持仓缺少股票名称和代码，无法执行查询');
    return;
  }
  const resolvedRoute = router.resolve({
    path: '/stock-pool/self-selected',
    query: {
      groupId: 'all',
      stock_name: stockNameQuery,
      auto_search: '1',
    },
  });
  window.open(resolvedRoute.href, '_blank', 'noopener');
}

function handleProfitRankingTradeHistory(payload) {
  activeTab.value = 'query';
  activeQueryTab.value = 'history-trades';
  queryForm.keyword = payload?.stock_name || payload?.stock_code || '';
  queryForm.orderKeyword = '';
  applyQueryFilters();
}

function handleTradeExecutorJumpStrategy(payload) {
  const strategyName = String(payload?.strategyName || '').trim();
  if (!strategyName) {
    ElMessage.warning('当前批次缺少策略名称，无法跳转到策略日志');
    return;
  }
  activeTab.value = 'strategy';
  strategyLogJumpSignal.value = {
    keyword: strategyName,
    strategyCategory: String(payload?.strategyCategory || '')
      .trim()
      .toUpperCase(),
    token: Date.now(),
  };
}

function handleTradeExecutorJumpOrderQuery(payload) {
  const orderNo = String(payload?.orderNo || '').trim();
  if (!orderNo) {
    ElMessage.warning('当前批次缺少主返回单号，无法跳转');
    return;
  }
  activeTab.value = 'query';
  activeQueryTab.value = isToday(payload?.createdTime)
    ? 'today-orders'
    : 'history-orders';
  queryForm.keyword = '';
  queryForm.orderKeyword = orderNo;
  queryForm.direction = '';
  queryForm.orderStatus = '';
  queryForm.flowType = '';
  queryForm.dateRange = [];
  applyQueryFilters();
}

function getRelatedTradesByOrderId(orderId) {
  const normalizedOrderId = Number(orderId || 0);
  if (!(normalizedOrderId > 0)) {
    return [];
  }
  return trades.value.filter(
    (item) => Number(item?.order_id || 0) === normalizedOrderId
  );
}

function jumpToQuery(tabName, filters = {}) {
  activeTab.value = 'query';
  activeQueryTab.value = tabName;
  queryForm.keyword = filters.keyword || '';
  queryForm.orderKeyword = filters.orderKeyword || '';
  queryForm.direction = '';
  queryForm.orderStatus = '';
  queryForm.flowType = '';
  queryForm.dateRange = [];
  applyQueryFilters();
}

function jumpToRelatedTrades(row) {
  jumpToQuery(isToday(row?.placed_time) ? 'today-trades' : 'history-trades', {
    keyword: row?.stock_code || row?.stock_name || '',
    orderKeyword: row?.order_no || '',
  });
}

function jumpToRelatedOrder(row) {
  jumpToQuery(
    isToday(row?.order_placed_time) ? 'today-orders' : 'history-orders',
    {
      keyword: row?.stock_code || row?.stock_name || '',
      orderKeyword: row?.order_no || row?.trade_no || '',
    }
  );
}

function handleOpenOrderSelection(rows) {
  selectedOpenOrderIds.value = rows
    .map((item) => String(item?.id || '').trim())
    .filter(Boolean);
}

function isCancelingOrder(orderId) {
  return cancelingOrderIds.value.includes(String(orderId || '').trim());
}

async function cancelOne(row) {
  if (!row?.id || isCancelingOrder(row.id) || batchCancelLoading.value) {
    return;
  }
  await doCancel([row.id]);
}

async function batchCancel() {
  if (batchCancelLoading.value) {
    return;
  }
  await doCancel(selectedOpenOrderIds.value, { batch: true });
}

async function doCancel(orderIds, options = {}) {
  const normalizedIds = Array.from(
    new Set((orderIds || []).map((item) => String(item || '').trim()).filter(Boolean))
  );
  if (!normalizedIds.length) return;
  cancelingOrderIds.value = Array.from(
    new Set([...cancelingOrderIds.value, ...normalizedIds])
  );
  if (options.batch) {
    batchCancelLoading.value = true;
  }
  try {
    for (const orderId of normalizedIds) {
      const res = await cancelSimTradingOrder(orderId);
      if (!res?.success) {
        throw new Error(res?.message || `订单 ${orderId} 撤单失败`);
      }
    }
    ElMessage.success('撤单成功');
    await refreshWorkspace();
  } catch (error) {
    console.error(error);
    ElMessage.error(error?.message || '撤单失败');
  } finally {
    cancelingOrderIds.value = cancelingOrderIds.value.filter(
      (item) => !normalizedIds.includes(item)
    );
    if (options.batch) {
      batchCancelLoading.value = false;
    }
  }
}

async function submitOrder(direction) {
  const source = direction === 'BUY' ? buyForm : sellForm;
  const estimate = direction === 'BUY' ? buyEstimate.value : sellEstimate.value;
  const validation =
    direction === 'BUY' ? buyValidationState.value : sellValidationState.value;
  if (!currentAccount.value) return;
  if (hasValidationErrors(validation)) {
    return;
  }
  actionLoading.value = true;
  try {
    const res = await createSimTradingOrder({
      account_id: Number(activeAccountId.value),
      stock_code: source.stock_code,
      stock_name: source.stock_name,
      exchange_code: source.exchange_code,
      direction,
      order_type: source.order_type,
      order_quantity: Number(source.order_quantity),
      order_price:
        source.order_type === 'LIMIT' ? Number(source.order_price) : null,
      currency: currentAccount.value.base_currency || 'CNY',
      trade_reason: source.trade_reason,
      source_type: 'MANUAL',
    });
    if (res?.success) {
      ElMessage.success(`${direction === 'BUY' ? '买入' : '卖出'}委托已提交`);
      await refreshWorkspace();
      await nextTick();
      if (
        direction === 'BUY' &&
        getMaxAllowedOrderQuantity('BUY', buyForm) <= 0
      ) {
        buyForm.order_quantity = 0;
      }
    } else {
      await showOrderSubmitError(res?.message || '下单失败');
    }
  } catch (error) {
    console.error(error);
    await showOrderSubmitError(error?.message || '下单失败');
  } finally {
    actionLoading.value = false;
  }
}

function buildAccountRiskErrorHtml(message) {
  const text = String(message || '').trim();
  if (!text.includes('账号风控限制')) {
    return '';
  }

  const amountMatch = text.match(
    /单次手动买入金额\s*([0-9.]+)\s*超过单份额度\s*([0-9.]+)/
  );
  const totalSlotsMatch = text.match(/当前总分块数\(M\s*\+\s*N\)=([0-9]+)/);
  const maxHoldingMatch = text.match(
    /当前市场环境=([^，,]+)，(?:股票最大持仓个数|最大持股数)=([0-9]+)，(?:当前已持仓数|当前已持仓)\s*([0-9]+)/
  );

  const lines = [
    '<div style="line-height:1.8;">',
    '<div><strong>账号风控拦截，手动买入未提交。</strong></div>',
  ];

  if (maxHoldingMatch) {
    lines.push(
      `<div>当前市场环境：${normalizeMarketRegimeLabel(maxHoldingMatch[1])}</div>`
    );
    lines.push(`<div>当前股票最大持仓个数：${maxHoldingMatch[2]}</div>`);
    lines.push(`<div>当前已持仓数：${maxHoldingMatch[3]}</div>`);
  }

  if (totalSlotsMatch) {
    lines.push(`<div>当前总分块数(M + N)：${totalSlotsMatch[1]}</div>`);
  }

  if (amountMatch) {
    lines.push(`<div>本次买入金额：${amountMatch[1]}</div>`);
    lines.push(`<div>单份额度上限：${amountMatch[2]}</div>`);
  }

  lines.push(
    `<div style="margin-top:8px;color:#606266;">原始原因：${text}</div>`
  );
  lines.push('</div>');
  return lines.join('');
}

function normalizeMarketRegimeLabel(value) {
  const raw = String(value || '')
    .trim()
    .toUpperCase();
  if (raw === 'BEAR' || raw === '熊市') {
    return '熊市';
  }
  if (raw === 'BULL' || raw === '牛市') {
    return '牛市';
  }
  return '震荡市';
}

async function showOrderSubmitError(message) {
  const accountRiskHtml = buildAccountRiskErrorHtml(message);
  if (accountRiskHtml) {
    await ElMessageBox.alert(accountRiskHtml, '下单失败', {
      type: 'warning',
      dangerouslyUseHTMLString: true,
      confirmButtonText: '知道了',
    });
    return;
  }
  ElMessage.error(message || '下单失败');
}

async function submitTransfer(action) {
  if (!currentAccount.value) return;
  const source = action === 'deposit' ? depositForm : withdrawForm;
  if (!(Number(source.amount) > 0)) {
    ElMessage.warning('金额必须大于 0');
    return;
  }
  actionLoading.value = true;
  try {
    const api =
      action === 'deposit'
        ? depositSimTradingAccount
        : withdrawSimTradingAccount;
    const res = await api(Number(activeAccountId.value), {
      amount: Number(source.amount),
      currency: currentAccount.value.base_currency || 'CNY',
      reason: source.reason,
    });
    if (res?.success) {
      ElMessage.success(action === 'deposit' ? '入金成功' : '出金成功');
      await refreshWorkspace();
    } else {
      ElMessage.error(res?.message || '转账失败');
    }
  } catch (error) {
    console.error(error);
    ElMessage.error(error?.message || '转账失败');
  } finally {
    actionLoading.value = false;
  }
}

function resetManualCashFlowForm() {
  manualCashFlowForm.id = 0;
  manualCashFlowForm.flow_type = 'DEPOSIT';
  manualCashFlowForm.occurred_date = formatDate(new Date());
  manualCashFlowForm.currency =
    String(currentAccount.value?.base_currency || 'CNY').trim() || 'CNY';
  manualCashFlowForm.amount = 0;
  manualCashFlowForm.reason = '';
}

function openManualCashFlowDialog(row = null) {
  if (!isQmtAccount.value) {
    ElMessage.warning('仅 QMT 账户支持手工资金流水');
    return;
  }
  if (!row) {
    resetManualCashFlowForm();
  } else {
    manualCashFlowForm.id = Number(row?.id || 0);
    manualCashFlowForm.flow_type = String(
      row?.flow_type || 'DEPOSIT'
    ).toUpperCase();
    manualCashFlowForm.occurred_date =
      formatDate(row?.occurred_time) || formatDate(new Date());
    manualCashFlowForm.currency =
      String(
        row?.currency || currentAccount.value?.base_currency || 'CNY'
      ).trim() || 'CNY';
    manualCashFlowForm.amount = Number(row?.amount || 0);
    manualCashFlowForm.reason = String(row?.reason || '');
  }
  manualCashFlowDialogVisible.value = true;
}

function resetManualCashFlowFilters() {
  manualCashFlowFilters.flowType = '';
  manualCashFlowFilters.dateRange = [];
  manualCashFlowPagination.page = 1;
}

async function loadManualCashFlows(
  accountId = activeAccountId.value,
  options = {}
) {
  if (!accountId || !isQmtAccount.value) {
    manualCashFlows.value = [];
    return;
  }
  const { useCurrentFilters = true } = options;
  const requestParams = {
    page: 1,
    page_size: 500,
  };
  if (useCurrentFilters) {
    if (manualCashFlowFilters.flowType) {
      requestParams.flow_type = String(manualCashFlowFilters.flowType || '')
        .trim()
        .toUpperCase();
    }
    if (
      Array.isArray(manualCashFlowFilters.dateRange) &&
      manualCashFlowFilters.dateRange.length === 2
    ) {
      requestParams.start_date = manualCashFlowFilters.dateRange[0];
      requestParams.end_date = manualCashFlowFilters.dateRange[1];
    }
  }
  const res = await getSimTradingManualCashFlows(Number(accountId), {
    ...requestParams,
  });
  if (!isSameActiveAccount(accountId)) {
    return;
  }
  if (!res?.success) {
    throw new Error(res?.message || '加载手工资金流水失败');
  }
  manualCashFlows.value = res.payload?.items || [];
  manualCashFlowPagination.page = 1;
}

async function searchManualCashFlows() {
  try {
    await loadManualCashFlows(activeAccountId.value, {
      useCurrentFilters: true,
    });
  } catch (error) {
    console.error(error);
    ElMessage.error(error?.message || '查询手工资金流水失败');
  }
}

async function submitManualCashFlow() {
  if (!activeAccountId.value || manualCashFlowSubmitting.value) {
    return;
  }
  if (!(Number(manualCashFlowForm.amount || 0) > 0)) {
    ElMessage.warning('金额必须大于 0');
    return;
  }
  if (!manualCashFlowForm.occurred_date) {
    ElMessage.warning('请选择转账日期');
    return;
  }
  manualCashFlowSubmitting.value = true;
  try {
    const payload = {
      flow_type: String(
        manualCashFlowForm.flow_type || 'DEPOSIT'
      ).toUpperCase(),
      occurred_date: String(manualCashFlowForm.occurred_date || ''),
      currency:
        String(
          manualCashFlowForm.currency ||
            currentAccount.value?.base_currency ||
            'CNY'
        ).trim() || 'CNY',
      amount: Number(manualCashFlowForm.amount),
      reason: String(manualCashFlowForm.reason || '').trim() || null,
    };
    const isEdit = Number(manualCashFlowForm.id || 0) > 0;
    const res = isEdit
      ? await updateSimTradingManualCashFlow(
          Number(activeAccountId.value),
          Number(manualCashFlowForm.id),
          payload
        )
      : await createSimTradingManualCashFlow(
          Number(activeAccountId.value),
          payload
        );
    if (!res?.success) {
      throw new Error(
        res?.message ||
          (isEdit ? '编辑手工资金流水失败' : '新增手工资金流水失败')
      );
    }
    ElMessage.success(isEdit ? '编辑手工资金流水成功' : '新增手工资金流水成功');
    manualCashFlowDialogVisible.value = false;
    await Promise.all([
      loadManualCashFlows(activeAccountId.value),
      loadCashFlows(activeAccountId.value),
      loadAccountDetail(activeAccountId.value),
    ]);
  } catch (error) {
    console.error(error);
    ElMessage.error(error?.message || '保存手工资金流水失败');
  } finally {
    manualCashFlowSubmitting.value = false;
  }
}

async function deleteManualCashFlowItem(row) {
  if (!activeAccountId.value || !row?.id) {
    return;
  }
  try {
    await ElMessageBox.confirm(
      '删除后无法恢复，确认删除该手工资金流水吗？',
      '删除确认',
      {
        type: 'warning',
        confirmButtonText: '确认删除',
        cancelButtonText: '取消',
      }
    );
  } catch {
    return;
  }
  try {
    const res = await deleteSimTradingManualCashFlow(
      Number(activeAccountId.value),
      Number(row.id)
    );
    if (!res?.success) {
      throw new Error(res?.message || '删除手工资金流水失败');
    }
    ElMessage.success('删除手工资金流水成功');
    await Promise.all([
      loadManualCashFlows(activeAccountId.value),
      loadCashFlows(activeAccountId.value),
      loadAccountDetail(activeAccountId.value),
    ]);
  } catch (error) {
    console.error(error);
    ElMessage.error(error?.message || '删除手工资金流水失败');
  }
}

async function handleDebugModeSwitch(nextValue) {
  if (!isSimulatedAccount.value) {
    return;
  }
  if (!currentAccount.value) return;
  const targetMode = nextValue ? '调试模式' : '正常模式';
  const confirmMessage = nextValue
    ? '开启调试模式后，当前账号允许 T+0 交易，且在非交易时段若价格满足也可能撮合成交。该模式仅用于调试验证，不代表真实交易规则。是否继续？'
    : '关闭调试模式后，当前账号将恢复正常模式：A 股按 T+1 交易，非交易时段委托仅挂单不成交。是否继续？';
  try {
    await ElMessageBox.confirm(confirmMessage, `切换为${targetMode}`, {
      confirmButtonText: '确认切换',
      cancelButtonText: '取消',
      type: 'warning',
    });
  } catch {
    return;
  }

  debugModeSwitchLoading.value = true;
  try {
    const res = await updateSimTradingAccount(Number(activeAccountId.value), {
      debug_mode: Boolean(nextValue),
    });
    if (!res?.success) {
      throw new Error(res?.message || '切换交易模式失败');
    }
    ElMessage.success(`已切换为${targetMode}`);
    await refreshWorkspace();
  } catch (error) {
    console.error(error);
    ElMessage.error(error?.message || '切换交易模式失败');
  } finally {
    debugModeSwitchLoading.value = false;
  }
}

async function persistAccountOrder(nextAccounts = [], previousAccounts = []) {
  if (accountOrderSaving.value) {
    return;
  }
  accountOrderSaving.value = true;
  try {
    const res = await reorderSimTradingAccounts(
      nextAccounts.map((item) => Number(item.id)).filter(Boolean)
    );
    if (!res?.success) {
      throw new Error(res?.message || '保存账号顺序失败');
    }
    const serverItems = Array.isArray(res?.payload?.items)
      ? res.payload.items
      : [];
    if (serverItems.length) {
      accounts.value = serverItems;
      accountsLastLoadedAt.value = Date.now();
    }
    ElMessage.success('账号顺序已保存');
  } catch (error) {
    console.error(error);
    accounts.value = previousAccounts;
    ElMessage.error(error?.message || '保存账号顺序失败，已恢复原顺序');
  } finally {
    accountOrderSaving.value = false;
    nextTick(() => accountTabsRef.value?.tabNavRef?.scrollToActiveTab?.());
  }
}

function destroyAccountTabsSortable() {
  if (accountTabsSortable) {
    accountTabsSortable.destroy();
    accountTabsSortable = null;
  }
}

function initAccountTabsSortable() {
  destroyAccountTabsSortable();
  const tabListRef = accountTabsRef.value?.tabNavRef?.tabListRef;
  if (!tabListRef) {
    return;
  }
  accountTabsSortable = new Sortable(tabListRef, {
    animation: 150,
    draggable: '.el-tabs__item',
    onEnd: (event) => {
      const { oldDraggableIndex, newDraggableIndex } = event;
      if (
        oldDraggableIndex == null ||
        newDraggableIndex == null ||
        oldDraggableIndex === newDraggableIndex
      ) {
        return;
      }
      const previousAccounts = [...accounts.value];
      const nextAccounts = [...accounts.value];
      const moved = nextAccounts.splice(oldDraggableIndex, 1)[0];
      if (!moved) {
        return;
      }
      nextAccounts.splice(newDraggableIndex, 0, moved);
      accounts.value = nextAccounts;
      persistAccountOrder(nextAccounts, previousAccounts);
    },
  });
}

// URL 中有效的账号优先；无效或缺失时保留有效的当前账号，最后回退到首个账号。
function resolveActiveAccountId() {
  const routeAccountId = String(route.query.accountId || '');
  const accountExists = (id) =>
    accounts.value.some((item) => String(item.id) === String(id));
  return accountExists(routeAccountId)
    ? routeAccountId
    : accountExists(activeAccountId.value)
      ? String(activeAccountId.value)
      : accounts.value[0]
        ? String(accounts.value[0].id)
        : '';
}

async function loadAccounts(options = {}) {
  const { force = false } = options;
  const now = Date.now();

  if (
    !force &&
    accounts.value.length &&
    now - Number(accountsLastLoadedAt.value || 0) < ACCOUNTS_CACHE_TTL_MS
  ) {
    // 命中缓存也必须按最新 URL 校准账号，不能只处理当前账号为空的情况。
    activeAccountId.value = resolveActiveAccountId();
    return;
  }

  const res = await getSimTradingAccounts();
  if (!res?.success) {
    throw new Error(res?.message || '获取账户失败');
  }
  const fetchedAccounts = res.payload?.items || [];
  accounts.value = fetchedAccounts;
  // 请求完成后读取最新路由，避免慢请求使用发起时的旧 accountId。
  accountsLastLoadedAt.value = Date.now();
  activeAccountId.value = resolveActiveAccountId();
  await nextTick();
  initAccountTabsSortable();
}

function clearAccountScopedState() {
  tradeCheckFocus.value = null;
  activityEditDialogVisible.value = false;
  detailPayload.value = null;
  accountStrategyBindings.value = [];
  openOrders.value = [];
  allOrders.value = [];
  conditionOrders.value = [];
  trades.value = [];
  cashFlows.value = [];
  manualCashFlows.value = [];
  manualCashFlowDialogVisible.value = false;
  activityDiagnostics.value = null;
  selectedOpenOrderIds.value = [];
  activityLoadedAccountId.value = '';
  cashFlowLoadedAccountId.value = '';
  applyMaxAvailableCashForm({});
  maxAvailableCashFormDirty.value = false;
  frozenCashOrderItems.value = [];
  frozenCashDetailVisible.value = false;
  activeFundManagementTab.value = 'max-available-cash';
  resetManualCashFlowFilters();
  maxAvailableCashRequestSeq += 1;
  qmtReconcileStatus.value = null;
  qmtReconcileForm.auto_enabled = false;
  qmtReconcileForm.auto_time = '15:10';
  activeQmtReconcileTab.value = 'auto';
  selectedActivityRows['today-orders'] = [];
  selectedActivityRows['today-trades'] = [];
  selectedActivityRows['history-orders'] = [];
  selectedActivityRows['history-trades'] = [];
}

function isSameActiveAccount(accountId) {
  return String(activeAccountId.value || '') === String(accountId || '');
}

async function loadAccountDetail(accountId = activeAccountId.value) {
  if (!accountId) {
    detailPayload.value = null;
    return;
  }
  const requestTimeout = isQmtAccount.value
    ? QMT_HTTP_REQUEST_TIMEOUT_MS
    : undefined;
  const res = await getSimTradingAccountDetail(Number(accountId), requestTimeout);
  if (!res?.success) {
    throw new Error(res?.message || '获取账户详情失败');
  }
  if (!isSameActiveAccount(accountId)) {
    return;
  }
  detailPayload.value = res.payload;
  await loadMaxAvailableCashSettings(accountId);
}

async function showActiveRuntimeHealth() {
  if (!activeAccountId.value || runtimeActionLoading.value) {
    return;
  }
  runtimeActionLoading.value = true;
  try {
    const res = await getSimTradingRuntimeHealth(Number(activeAccountId.value));
    if (!res?.success) {
      throw new Error(res?.message || '获取运行状态失败');
    }
    const payload = res.payload || {};
    await ElMessageBox.alert(
      `账号ID: ${payload.account_id || '--'}\n缓存会话: ${payload.cached_session_active ? '是' : '否'}\n缓存总数: ${Number(payload.total_cached_sessions || 0)}\n写队列超限恢复次数: ${Number(payload.writer_limit_recovery_count || 0)}\n自动重启: ${payload.auto_restart_enabled ? '已启用' : '未启用'}\n会话TTL(秒): ${Number(payload.session_ttl_seconds || 0)}\n候选会话上限: ${Number(payload.session_candidate_limit || 0)}`,
      `QMT 运行状态 - ${currentAccount.value?.account_name || activeAccountId.value}`,
      { confirmButtonText: '我知道了' }
    );
  } catch (error) {
    console.error(error);
    ElMessage.error(error?.message || '获取运行状态失败');
  } finally {
    runtimeActionLoading.value = false;
  }
}

async function recoverActiveRuntime() {
  if (!activeAccountId.value || runtimeActionLoading.value) {
    return;
  }
  try {
    await ElMessageBox.confirm(
      '将执行运行时恢复：清理缓存会话并尝试重连。是否继续？',
      '确认恢复连接',
      {
        type: 'warning',
        confirmButtonText: '确认恢复',
        cancelButtonText: '取消',
      }
    );
  } catch {
    return;
  }

  runtimeActionLoading.value = true;
  try {
    const res = await recoverSimTradingRuntime(Number(activeAccountId.value), {
      reconnect: true,
    });
    if (!res?.success) {
      throw new Error(res?.message || '恢复连接失败');
    }
    const reconnectSuccess = Boolean(res.payload?.reconnect_success);
    ElMessage.success(
      reconnectSuccess ? '恢复完成，已重连成功' : '恢复已执行，请稍后重试连接'
    );
    await loadAccountDetail(activeAccountId.value);
  } catch (error) {
    console.error(error);
    ElMessage.error(error?.message || '恢复连接失败');
  } finally {
    runtimeActionLoading.value = false;
  }
}

async function loadQmtReconcileStatus(accountId = activeAccountId.value) {
  if (!accountId || !isQmtAccount.value) {
    qmtReconcileStatus.value = null;
    return;
  }
  qmtReconcileStatusLoading.value = true;
  try {
    const res = await getSimTradingQmtReconcileStatus(Number(accountId));
    if (!res?.success) {
      throw new Error(res?.message || '获取QMT对账状态失败');
    }
    if (!isSameActiveAccount(accountId)) {
      return;
    }
    applyQmtReconcileStatus(res.payload || {});
  } catch (error) {
    console.error(error);
    if (!syncingWorkspace) {
      ElMessage.error(error?.message || '获取QMT对账状态失败');
    }
  } finally {
    qmtReconcileStatusLoading.value = false;
  }
}

async function saveQmtReconcileSettings() {
  if (
    !activeAccountId.value ||
    !isQmtAccount.value ||
    qmtReconcileSaving.value
  ) {
    return;
  }
  qmtReconcileSaving.value = true;
  try {
    const res = await updateSimTradingQmtReconcileSettings(
      Number(activeAccountId.value),
      {
        auto_enabled: Boolean(qmtReconcileForm.auto_enabled),
        auto_time: String(qmtReconcileForm.auto_time || '15:10'),
      }
    );
    if (!res?.success) {
      throw new Error(res?.message || '保存QMT自动对账配置失败');
    }
    applyQmtReconcileStatus(res.payload || {});
    ElMessage.success('QMT自动对账配置已保存');
  } catch (error) {
    console.error(error);
    ElMessage.error(error?.message || '保存QMT自动对账配置失败');
  } finally {
    qmtReconcileSaving.value = false;
  }
}

async function runQmtReconcileNow() {
  if (
    !activeAccountId.value ||
    !isQmtAccount.value ||
    qmtReconcileRunning.value
  ) {
    return;
  }
  qmtReconcileRunning.value = true;
  try {
    const res = await runSimTradingQmtReconcile(Number(activeAccountId.value));
    if (!res?.success) {
      throw new Error(res?.message || 'QMT当日对账失败');
    }
    applyQmtReconcileStatus(res.payload || {});
    await loadActivityPanels(activeAccountId.value);
    const summary = res?.payload?.sync_summary || {};
    const brokerOrderCount = Number(summary.broker_order_count || 0);
    const brokerTradeCount = Number(summary.broker_trade_count || 0);
    const localOrderCount = Number(summary.local_synced_order_count || 0);
    const localTradeCount = Number(summary.local_synced_trade_count || 0);
    const failedOrderCount = Number(summary.validation_failed_order_count || 0);
    const failedTradeCount = Number(summary.validation_failed_trade_count || 0);
    const updatedOrderCount = Number(summary.updated_order_count || 0);
    const updatedTradeCount = Number(summary.updated_trade_count || 0);
    const messageText =
      `QMT当日对账完成：券商委托${brokerOrderCount}条，券商成交${brokerTradeCount}条，` +
      `本地委托总数${localOrderCount}条，本地成交总数${localTradeCount}条，` +
      `校验失败委托${failedOrderCount}条，校验失败成交${failedTradeCount}条，` +
      `本次更新委托${updatedOrderCount}条，本次更新成交${updatedTradeCount}条`;

    const hasValidationFailed = failedOrderCount > 0 || failedTradeCount > 0;
    const hasSuspiciousGap =
      (brokerOrderCount > 0 && localOrderCount <= 0) ||
      (brokerTradeCount > 0 && localTradeCount <= 0);
    if (hasSuspiciousGap) {
      ElMessage.error(`${messageText}。请检查后端日志中的校验失败明细。`);
    } else if (hasValidationFailed) {
      ElMessage.warning(
        `${messageText}。存在部分数据校验失败，请关注诊断面板。`
      );
    } else {
      ElMessage.success(messageText);
    }
  } catch (error) {
    console.error(error);
    ElMessage.error(error?.message || 'QMT当日对账失败');
  } finally {
    qmtReconcileRunning.value = false;
  }
}

function showQmtImportBillComingSoon() {
  ElMessage.info('导入账单能力开发中，后续会支持券商账单文件导入补齐。');
}

async function refreshPositionsOnly() {
  if (!activeAccountId.value || positionRefreshLoading.value) return;
  positionRefreshLoading.value = true;
  try {
    await loadAccountDetail(activeAccountId.value);
  } catch (error) {
    console.error(error);
    ElMessage.error(error?.message || '刷新持仓与行情失败');
  } finally {
    positionRefreshLoading.value = false;
  }
}

async function loadAccountStrategyBindings(accountId = activeAccountId.value) {
  if (!accountId) {
    accountStrategyBindings.value = [];
    return;
  }
  const res = await getAccountStrategyBindings(Number(accountId));
  if (res?.success) {
    if (!isSameActiveAccount(accountId)) {
      return;
    }
    accountStrategyBindings.value = res.payload?.items || [];
  }
}

function applyActivitySnapshot(payload) {
  const orderItems = payload?.orders?.items || [];
  openOrders.value = orderItems.filter((item) =>
    isOpenOrderStatus(item?.order_status)
  );
  selectedOpenOrderIds.value = selectedOpenOrderIds.value.filter((id) =>
    openOrders.value.some((item) => String(item?.id || '').trim() === id)
  );
  allOrders.value = orderItems;
  trades.value = payload?.trades?.items || [];
  activityDiagnostics.value = payload?.diagnostics || null;
  conditionOrders.value = supportsConditionOrder.value
    ? payload?.condition_orders?.items || []
    : [];
  pruneSelectedActivityRows();
}

async function loadLegacyOrders(
  onlyOpen = false,
  accountId = activeAccountId.value
) {
  if (!accountId) return;
  const res = await getSimTradingOrders({
    account_id: Number(accountId),
    page: 1,
    page_size: onlyOpen ? 100 : 200,
    only_open: onlyOpen ? true : null,
  });
  if (!isSameActiveAccount(accountId)) {
    return;
  }
  if (res?.success) {
    if (onlyOpen) {
      openOrders.value = (res.payload?.items || []).filter((item) =>
        isOpenOrderStatus(item?.order_status)
      );
      selectedOpenOrderIds.value = selectedOpenOrderIds.value.filter((id) =>
        openOrders.value.some((item) => String(item?.id || '').trim() === id)
      );
    } else {
      allOrders.value = res.payload?.items || [];
    }
  }
}

async function loadLegacyTrades(accountId = activeAccountId.value) {
  if (!accountId) return;
  const res = await getSimTradingTrades({
    account_id: Number(accountId),
    page: 1,
    page_size: ACTIVITY_PAGE_SIZE,
  });
  if (!isSameActiveAccount(accountId)) {
    return;
  }
  if (res?.success) {
    trades.value = res.payload?.items || [];
  }
}

async function loadLegacyConditionOrders(accountId = activeAccountId.value) {
  if (!accountId || !supportsConditionOrder.value) {
    conditionOrders.value = [];
    return;
  }
  const res = await getSimTradingConditionOrders(Number(accountId), {
    page: 1,
    page_size: ACTIVITY_PAGE_SIZE,
  });
  if (!isSameActiveAccount(accountId)) {
    return;
  }
  if (res?.success) {
    conditionOrders.value = res.payload?.items || [];
  }
}

async function loadAccountActivitySnapshot(accountId = activeAccountId.value) {
  if (!accountId) return;
  const res = await getSimTradingAccountActivity(
    Number(accountId),
    {
      page: 1,
      page_size: ACTIVITY_PAGE_SIZE,
    },
    QMT_HTTP_REQUEST_TIMEOUT_MS
  );
  if (!res?.success) {
    throw new Error(res?.message || '获取账户活动快照失败');
  }
  if (!isSameActiveAccount(accountId)) {
    return;
  }
  applyActivitySnapshot(res.payload || {});
}

async function loadActivityPanels(accountId = activeAccountId.value) {
  if (!accountId) return;
  if (isQmtAccount.value) {
    try {
      await loadAccountActivitySnapshot(accountId);
      return;
    } catch (error) {
      console.warn('loadAccountActivitySnapshot fallback', error);
    }
  }
  activityDiagnostics.value = null;
  await Promise.all([
    loadLegacyOrders(true, accountId),
    loadLegacyOrders(false, accountId),
    loadLegacyConditionOrders(accountId),
    loadLegacyTrades(accountId),
  ]);
}

async function loadOrders(onlyOpen = false) {
  if (isQmtAccount.value) {
    await loadActivityPanels();
    return;
  }
  await loadLegacyOrders(onlyOpen);
}

async function loadTrades() {
  if (isQmtAccount.value) {
    await loadActivityPanels();
    return;
  }
  await loadLegacyTrades();
}

async function loadConditionOrders() {
  if (isQmtAccount.value) {
    await loadActivityPanels();
    return;
  }
  await loadLegacyConditionOrders();
}

async function loadCashFlows(accountId = activeAccountId.value) {
  if (!accountId) return;
  const res = await getSimTradingCashFlows(Number(accountId), {
    page: 1,
    page_size: 200,
  });
  if (!isSameActiveAccount(accountId)) {
    return;
  }
  if (res?.success) {
    cashFlows.value = res.payload?.items || [];
  }
}

function shouldLoadActivityForTab(tabName) {
  return ACTIVITY_LAZY_TABS.includes(tabName);
}

function shouldLoadCashFlowsForTab(tabName) {
  return CASH_FLOW_LAZY_TABS.includes(tabName);
}

async function ensureActiveTabData(options = {}) {
  const { force = false, accountId = activeAccountId.value } = options;
  if (!accountId) {
    return;
  }

  const jobs = [];
  if (
    shouldLoadActivityForTab(activeTab.value) &&
    (force || activityLoadedAccountId.value !== String(accountId))
  ) {
    jobs.push(
      loadActivityPanels(accountId).then(() => {
        if (isSameActiveAccount(accountId)) {
          activityLoadedAccountId.value = String(accountId);
        }
      })
    );
  }

  if (
    shouldLoadCashFlowsForTab(activeTab.value) &&
    (force || cashFlowLoadedAccountId.value !== String(accountId))
  ) {
    jobs.push(
      loadCashFlows(accountId).then(() => {
        if (isSameActiveAccount(accountId)) {
          cashFlowLoadedAccountId.value = String(accountId);
        }
      })
    );
  }

  if (
    activeTab.value === 'transfer' &&
    activeFundManagementTab.value === 'manual-cash-flow' &&
    (force || !manualCashFlows.value.length)
  ) {
    jobs.push(loadManualCashFlows(accountId, { useCurrentFilters: true }));
  }

  if (jobs.length) {
    await Promise.all(jobs);
  }
}

async function refreshWorkspace(options = {}) {
  const { silent = false, refreshAccounts = false } = options;
  // 前台刷新排队合并，后台轮询不重复入队；强制刷新需求不能被缓存请求吞掉。
  if (workspaceRefreshPromise) {
    if (!silent) {
      workspaceRefreshPending = true;
      workspaceRefreshAccountsPending ||= refreshAccounts;
    }
    return workspaceRefreshPromise;
  }
  if (silent) {
    if (
      silentRefreshRunning ||
      actionLoading.value ||
      maxAvailableCashSaving.value ||
      positionEditVisible.value ||
      positionEditSubmitting.value
    ) {
      return;
    }
    silentRefreshRunning = true;
  } else {
    pageLoading.value = true;
  }
  // 同一刷新链串行处理激活和路由变化，保持同步标志直到所有待处理刷新完成。
  workspaceRefreshAccountsPending = refreshAccounts;
  workspaceRefreshPromise = (async () => {
    try {
      syncingWorkspace = true;
      do {
        workspaceRefreshPending = false;
        const forceAccounts = workspaceRefreshAccountsPending;
        workspaceRefreshAccountsPending = false;
        const previousAccountId = activeAccountId.value;
        await loadAccounts({ force: forceAccounts || !accounts.value.length });
        // 同步期间账号 watcher 被抑制，切换账号时在此清理旧账号的数据。
        if (previousAccountId !== activeAccountId.value) {
          clearAccountScopedState();
        }
        const accountId = activeAccountId.value;
        await Promise.all([
          loadAccountDetail(accountId),
          loadAccountStrategyBindings(accountId),
        ]);
        // 用户切换账号后不再给旧账号加载后续面板，由排队刷新加载新账号。
        if (!isSameActiveAccount(accountId)) {
          workspaceRefreshPending = true;
          continue;
        }
        if (isQmtAccount.value) {
          await loadQmtReconcileStatus(accountId);
        } else {
          qmtReconcileStatus.value = null;
        }
        await ensureActiveTabData({ force: true, accountId });
      } while (workspaceRefreshPending);
    } catch (error) {
      console.error(error);
      if (!silent) {
        ElMessage.error(error?.message || '加载交易页面失败');
      }
    } finally {
      syncingWorkspace = false;
      workspaceRefreshPromise = null;
      if (silent) {
        silentRefreshRunning = false;
      } else {
        pageLoading.value = false;
      }
    }
  })();
  return workspaceRefreshPromise;
}

function startAutoRefresh() {
  stopAutoRefresh();
  autoRefreshTimer = window.setInterval(() => {
    if (
      route.path !== pageRoutePath ||
      !activeAccountId.value ||
      document.visibilityState !== 'visible'
    ) {
      return;
    }
    refreshWorkspace({ silent: true });
  }, AUTO_REFRESH_INTERVAL_MS);
}

function startPositionQuoteRefresh() {
  stopPositionQuoteRefresh();
  positionQuoteRefreshTimer = window.setInterval(() => {
    if (
      route.path !== pageRoutePath ||
      !activeAccountId.value ||
      document.visibilityState !== 'visible' ||
      positionRefreshLoading.value ||
      pageLoading.value ||
      actionLoading.value
    ) {
      return;
    }
    loadAccountDetail(activeAccountId.value).catch((error) => {
      console.error(error);
    });
  }, POSITION_QUOTE_REFRESH_INTERVAL_MS);
}

function stopAutoRefresh() {
  if (autoRefreshTimer) {
    window.clearInterval(autoRefreshTimer);
    autoRefreshTimer = null;
  }
}

function stopPositionQuoteRefresh() {
  if (positionQuoteRefreshTimer) {
    window.clearInterval(positionQuoteRefreshTimer);
    positionQuoteRefreshTimer = null;
  }
}

function handleAccountChange(value) {
  // 列表加载引起的选中变化不反写 URL，避免覆盖加载期间的新路由参数。
  if (syncingWorkspace || route.path !== pageRoutePath) {
    return;
  }
  router.replace({
    path: '/sim-trading/account-detail',
    query: {
      ...route.query,
      accountId: value,
      tab: activeTab.value,
    },
  });
}

async function handleGenerateChipPrices() {
  if (!activeAccountId.value || chipPriceGenerateLoading.value) {
    return;
  }
  chipPriceGenerateLoading.value = true;
  try {
    const res = await generateSimTradingAccountChipPrices(
      Number(activeAccountId.value)
    );
    if (!res?.success) {
      throw new Error(res?.message || '生成筹码集中价失败');
    }
    const payload = res.payload || {};
    const successCount = Number(payload.success_count || 0);
    const failureCount = Number(payload.failure_count || 0);
    const skippedCount = Number(payload.skipped_count || 0);
    const summaryText = `${payload.window_label || '筹码集中价'}生成完成：成功 ${successCount} 只，失败 ${failureCount} 只，跳过 ${skippedCount} 只。`;
    if (failureCount > 0) {
      ElMessage.warning(summaryText);
    } else {
      ElMessage.success(summaryText);
    }
  } catch (error) {
    console.error(error);
    ElMessage.error(error?.message || '生成筹码集中价失败');
  } finally {
    chipPriceGenerateLoading.value = false;
  }
}

watch(activeTab, (value) => {
  if (route.path !== pageRoutePath) {
    return;
  }
  // 加载期间保留新 URL 的账号参数，避免 tab 同步把待切换账号写回旧账号。
  const resolvedAccountId = String(
    syncingWorkspace
      ? route.query.accountId || activeAccountId.value || ''
      : activeAccountId.value || route.query.accountId || ''
  );
  if (!resolvedAccountId) {
    // 初始化期间账号尚未加载时，避免把 URL 上已有 accountId 覆盖为空。
    return;
  }
  const nextQuery = {
    ...route.query,
    accountId: resolvedAccountId,
    tab: value,
  };
  if (value !== 'transfer' && 'action' in nextQuery) {
    delete nextQuery.action;
  }
  router.replace({
    path: '/sim-trading/account-detail',
    query: nextQuery,
  });
  // 页面刷新链会加载当前 tab，避免路由同步时重复加载或加载旧账号的面板。
  if (!syncingWorkspace) {
    ensureActiveTabData().catch((error) => {
      console.error(error);
    });
  }
});

watch(activeFundManagementTab, (value) => {
  if (activeTab.value !== 'transfer') {
    return;
  }
  if (value === 'transfer-sub') {
    ensureActiveTabData().catch((error) => {
      console.error(error);
    });
    return;
  }
  if (value === 'manual-cash-flow') {
    loadManualCashFlows(activeAccountId.value, {
      useCurrentFilters: true,
    }).catch((error) => {
      console.error(error);
      ElMessage.error(error?.message || '加载手工资金流水失败');
    });
  }
});

watch(showTransferTab, (value) => {
  if (!value && activeTab.value === 'transfer') {
    activeTab.value = 'position';
  }
});

watch([activeAccountId, activeTab, activeQueryTab, isSimulatedAccount, canOperateActivityTrades], () => {
  historyReplayViewVersion += 1;
}, { flush: 'sync' });

watch(activeQueryTab, () => {
  queryForm.orderStatus = '';
  queryForm.flowType = '';
  queryFilters.orderStatus = '';
  queryFilters.flowType = '';
  resetAllQueryPages();
  if (activeQueryTab.value === 'qmt-reconcile' && isQmtAccount.value) {
    loadQmtReconcileStatus(activeAccountId.value).catch((error) => {
      console.error(error);
    });
  }
});

watch(isRealAccount, (value) => {
  if (!value && activeQueryTab.value === 'qmt-reconcile') {
    activeQueryTab.value = 'today-orders';
  }
});

watch(
  () => [buyForm.order_quantity, buyForm.exchange_code],
  () => {
    autoRepairOrderQuantity(buyForm, '买入');
  }
);

watch(
  () => buyForm.order_type,
  (value) => {
    syncManualOrderFormMode(buyForm, {
      forceOrderType: false,
      forcePrice: value === 'LIMIT',
    });
  }
);

watch(
  () => [sellForm.order_quantity, sellForm.exchange_code],
  () => {
    autoRepairOrderQuantity(sellForm, '卖出');
  }
);

watch(
  () => sellForm.order_type,
  (value) => {
    syncManualOrderFormMode(sellForm, {
      forceOrderType: false,
      forcePrice: value === 'LIMIT',
    });
  }
);

watch(
  defaultManualOrderType,
  () => {
    syncManualOrderFormMode(buyForm, {
      forceOrderType: true,
      forcePrice: isQmtAccount.value,
    });
    syncManualOrderFormMode(sellForm, {
      forceOrderType: true,
      forcePrice: isQmtAccount.value,
    });
  },
  { immediate: true }
);

watch(
  queryFilters,
  () => {
    resetAllQueryPages();
  },
  { deep: true }
);

watch(
  () => route.query,
  (query, previousQuery) => {
    if (route.path !== pageRoutePath) {
      return;
    }
    // 同路由 accountId 变化也同步账号；初始化由 mounted 负责，避免双重首载。
    if (
      accountsLastLoadedAt.value &&
      query.accountId !== previousQuery?.accountId
    ) {
      const routeAccountId = String(query.accountId || '');
      const missingAccount =
        Boolean(routeAccountId) &&
        !accounts.value.some((item) => String(item.id) === routeAccountId);
      // 缓存没有目标账号时强制拉取；正在刷新时入队，避免中途切换加载上下文。
      if (missingAccount || syncingWorkspace) {
        if (missingAccount || routeAccountId !== activeAccountId.value) {
          refreshWorkspace({ refreshAccounts: missingAccount });
        }
      } else {
        activeAccountId.value = resolveActiveAccountId();
      }
    }
    const routeTab = query.tab ? String(query.tab) : '';
    if (routeTab && isAccountDetailTabAvailable(routeTab)) {
      activeTab.value = routeTab;
      if (
        routeTab === 'transfer' &&
        (query.action === 'deposit' || query.action === 'withdraw')
      ) {
        activeFundManagementTab.value = 'transfer-sub';
      }
      if (routeTab !== 'transfer' && query.action) {
        const nextQuery = { ...query };
        delete nextQuery.action;
        router.replace({
          path: '/sim-trading/account-detail',
          query: nextQuery,
        });
      }
      return;
    }
    if (
      (query.action === 'deposit' || query.action === 'withdraw') &&
      showTransferTab.value
    ) {
      activeTab.value = 'transfer';
      activeFundManagementTab.value = 'transfer-sub';
      return;
    }
    if (routeTab === 'transfer' && !showTransferTab.value) {
      const nextQuery = { ...query, tab: 'position' };
      delete nextQuery.action;
      router.replace({
        path: '/sim-trading/account-detail',
        query: nextQuery,
      });
    }
  },
  { immediate: true }
);

watch(activeAccountId, async (value, oldValue) => {
  if (!value || value === oldValue || syncingWorkspace) {
    return;
  }
  pageLoading.value = true;
  clearAccountScopedState();
  try {
    await Promise.all([
      loadAccountDetail(value),
      loadAccountStrategyBindings(value),
    ]);
    await ensureActiveTabData({ force: true, accountId: value });
  } catch (error) {
    console.error(error);
    ElMessage.error(error?.message || '切换账户失败');
  } finally {
    pageLoading.value = false;
  }
});

onMounted(async () => {
  await refreshWorkspace({ refreshAccounts: true });
  // 首载期间离开页面时不重新启动已经停止的定时器。
  if (route.path !== pageRoutePath) {
    return;
  }
  startAutoRefresh();
  startPositionQuoteRefresh();
});

onActivated(() => {
  // 首次 activated 与 mounted 相邻触发，不重复请求账号列表。
  const firstActivation = !hasActivated;
  hasActivated = true;
  if (route.path !== pageRoutePath) {
    return;
  }
  if (!firstActivation) {
    refreshWorkspace({ refreshAccounts: true });
  }
  startAutoRefresh();
  startPositionQuoteRefresh();
});

onDeactivated(() => {
  stopAutoRefresh();
  stopPositionQuoteRefresh();
});

onUnmounted(() => {
  finishReplayTradeEdit(false);
  stopAutoRefresh();
  stopPositionQuoteRefresh();
  destroyAccountTabsSortable();
});
</script>

<style scoped>
:deep(.replay-excluded-row > td:not(.replay-row-actions) > .cell) {
  text-decoration: line-through;
}

.detail-page {
  padding: 24px;
  text-align: left;
  background: #f5f7fb;
  min-height: 100%;
}

.detail-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
}

.detail-header h2 {
  margin: 0;
  font-size: 24px;
  color: #17324d;
}

.detail-header p {
  margin: 6px 0 0;
  color: #5e7186;
}

.account-switch-tabs :deep(.el-tabs__item) {
  cursor: move;
}

.overview-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 14px;
  margin-bottom: 18px;
}

.overview-card {
  background: #ffffff;
  border: 1px solid #e7eef6;
  border-radius: 14px;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.overview-card span {
  font-size: 13px;
  color: #60748a;
}

.overview-card strong {
  font-size: 24px;
  color: #17324d;
  line-height: 1.4;
}

.trade-mode-card {
  margin-bottom: 18px;
  padding: 18px 20px;
  border: 1px solid #cfe3fb;
  border-radius: 16px;
  background: linear-gradient(135deg, #f8fbff 0%, #eef6ff 100%);
  box-shadow: 0 10px 28px rgba(40, 92, 154, 0.08);
}

.trade-mode-card__content {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.trade-mode-card__content h3 {
  margin: 0;
  font-size: 18px;
  color: #17324d;
}

.trade-mode-card__content p {
  margin: 6px 0 0;
  color: #58708a;
  line-height: 1.6;
}

.trade-mode-card__switch {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-shrink: 0;
}

.trade-mode-card__label {
  font-size: 13px;
  color: #3e5872;
}

.trade-mode-alert {
  margin-bottom: 18px;
}

.trade-reason-text {
  display: block;
  width: 100%;
  white-space: normal;
  word-break: break-word;
  line-height: 1.5;
  color: #4b5f75;
}

.trade-reason-item {
  display: block;
}

.trade-reason-item + .trade-reason-item {
  margin-top: 4px;
}

.trade-reason-label {
  display: inline-flex;
  align-items: center;
  min-width: 44px;
  margin-bottom: 2px;
  font-weight: 600;
  color: #17324d;
  background: #e8f1f7;
  border-radius: 999px;
  padding: 1px 8px;
  font-size: 12px;
}

.trade-reason-value {
  display: block;
  white-space: normal;
  word-break: break-word;
  font-size: 12px;
  line-height: 1.45;
}

.trade-reason-value {
  white-space: pre-wrap;
}

.snapshot-pre {
  margin: 0;
  max-height: 360px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-word;
  font-size: 12px;
  line-height: 1.6;
  color: #304256;
}

.muted-placeholder {
  color: #98a5b3;
}

.quantity-helper-text {
  margin-top: 8px;
  font-size: 12px;
  line-height: 1.6;
  color: #8a641f;
  cursor: pointer;
  user-select: none;
  text-decoration: underline;
  text-decoration-style: dashed;
  text-underline-offset: 2px;
  transition: color 0.2s ease;
}

.quantity-helper-text:hover {
  color: #6a4510;
}

.quantity-helper-text.is-disabled {
  color: #b8a27a;
  cursor: not-allowed;
  text-decoration: none;
}

.account-risk-overview-card {
  margin-bottom: 12px;
  padding: 14px 16px;
  border: 1px solid #f0d7a1;
  border-radius: 16px;
  background: linear-gradient(135deg, #fffaf0 0%, #fff4d8 100%);
  box-shadow: 0 10px 30px rgba(163, 104, 15, 0.08);
}

.account-risk-overview-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
}

.account-risk-overview-header h3 {
  margin: 0;
  font-size: 17px;
  color: #6a4510;
}

.account-risk-overview-header p {
  margin: 4px 0 0;
  color: #8a641f;
  font-size: 12px;
}

.account-risk-overview-header--unbound {
  margin-bottom: 0;
}

.account-risk-overview-header--unbound h3,
.account-risk-overview-header--unbound p {
  color: #9b2c2c;
}

.account-risk-overview-sections {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.account-risk-overview-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.account-risk-overview-section__header h4 {
  margin: 0;
  font-size: 14px;
  color: #6a4510;
}

.account-risk-overview-section__header p {
  margin: 2px 0 0;
  color: #8a641f;
  font-size: 11px;
}

.account-risk-permission-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.account-risk-permission-chip {
  min-width: 120px;
  padding: 8px 12px;
  border-radius: 999px;
  border: 1px solid rgba(205, 156, 73, 0.24);
  background: rgba(255, 255, 255, 0.78);
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: #6a4510;
}

.account-risk-permission-chip strong {
  font-size: 13px;
}

.account-risk-permission-chip.is-allowed {
  border-color: rgba(51, 140, 96, 0.28);
  background: rgba(234, 247, 238, 0.95);
  color: #236745;
}

.account-risk-permission-chip.is-blocked {
  border-color: rgba(186, 85, 65, 0.26);
  background: rgba(255, 239, 234, 0.95);
  color: #9b3a26;
}

.account-risk-overview-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 8px;
}

.account-risk-overview-item {
  padding: 10px 12px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.72);
  border: 1px solid rgba(205, 156, 73, 0.22);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.account-risk-overview-item span {
  font-size: 12px;
  color: #8a641f;
}

.account-risk-overview-item strong {
  font-size: 18px;
  color: #6a4510;
}

.account-risk-overview-item.is-loss-threshold {
  border-color: rgba(31, 138, 91, 0.3);
  background: rgba(232, 248, 239, 0.94);
}

.account-risk-overview-item.is-loss-threshold span,
.account-risk-overview-item.is-loss-threshold strong {
  color: #1f8a5b;
}

.account-risk-overview-item__desc {
  font-size: 11px;
  line-height: 1.4;
  color: #9b7a42;
}

.account-risk-warning-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.account-risk-warning-item {
  padding: 8px 10px;
  border-radius: 10px;
  border: 1px solid rgba(186, 85, 65, 0.18);
  background: rgba(255, 244, 239, 0.92);
  color: #9b3a26;
  font-size: 12px;
  line-height: 1.5;
}

.auto-strategy-overview-card {
  margin-bottom: 14px;
  padding: 14px 16px;
  border: 1px solid #d8e3f2;
  border-radius: 14px;
  background: linear-gradient(135deg, #f8fbff 0%, #eef5ff 100%);
  box-shadow: 0 8px 24px rgba(18, 76, 147, 0.08);
}

.auto-strategy-overview-header {
  margin-bottom: 10px;
}

.auto-strategy-execution-alert {
  margin-bottom: 10px;
}

.auto-strategy-overview-header h3 {
  margin: 0;
  font-size: 16px;
  color: #19436f;
}

.auto-strategy-overview-header p {
  margin: 4px 0 0;
  font-size: 12px;
  color: #476382;
}

.auto-strategy-stock-filter-cell {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.auto-strategy-status-cell {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.auto-strategy-status-hint {
  font-size: 12px;
  color: #6b7280;
  line-height: 1.4;
}

.auto-strategy-stock-filter-list {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 6px;
}

.form-panel {
  max-width: 560px;
  padding: 18px;
  border: 1px solid #e7eef6;
  border-radius: 14px;
  background: #fff;
  box-shadow: 0 10px 30px rgba(24, 59, 86, 0.04);
}

.amount-chinese-hint {
  margin-top: 8px;
  color: #60748a;
  font-size: 12px;
  line-height: 1.5;
}

.help-dot {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
  margin-left: 4px;
  border-radius: 50%;
  background: #dbeafe;
  color: #1d4ed8;
  font-size: 10px;
  font-weight: 600;
  cursor: help;
}

.fund-management-tabs {
  width: 100%;
}

.fund-limit-panel {
  display: grid;
  gap: 12px;
}

.fund-limit-metrics {
  display: grid;
  grid-template-columns: repeat(3, minmax(160px, 1fr));
  gap: 12px;
}

.fund-limit-metric-item {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px;
  border-radius: 10px;
  border: 1px solid #d8e3f2;
  background: #f4f8ff;
}

.fund-limit-metric-item .metric-label {
  font-size: 13px;
  color: #5d6d7f;
}

.fund-limit-metric-item .metric-value {
  font-size: 18px;
  font-weight: 600;
  color: #1e3a5c;
}

@media (max-width: 900px) {
  .fund-limit-metrics {
    grid-template-columns: 1fr;
  }
}

.fund-limit-form {
  max-width: 640px;
  padding: 18px;
  border: 1px solid #e7eef6;
  border-radius: 14px;
  background: #fff;
  box-shadow: 0 10px 30px rgba(24, 59, 86, 0.04);
}

.transfer-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
  gap: 16px;
  margin-bottom: 18px;
}

.order-tab-grid {
  display: grid;
  grid-template-columns: minmax(360px, 560px) minmax(320px, 1fr);
  gap: 16px;
  align-items: start;
}

.quick-position-card {
  background: #ffffff;
  border: 1px solid #e7eef6;
  border-radius: 14px;
  padding: 16px;
  box-shadow: 0 10px 30px rgba(24, 59, 86, 0.04);
}

.quick-position-header {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}

.quick-position-header h3 {
  margin: 0;
  font-size: 16px;
  color: #17324d;
}

.quick-position-header span {
  color: #60748a;
  font-size: 12px;
}

.order-estimate-card {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin-bottom: 18px;
  padding: 12px;
  border-radius: 12px;
  background: #f7fafc;
  border: 1px solid #e7eef6;
}

.order-estimate-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.order-estimate-item span {
  color: #60748a;
  font-size: 12px;
}

.order-estimate-item strong {
  color: #17324d;
  font-size: 16px;
}

.quick-ratio-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  width: 100%;
}

.quick-ratio-hint {
  color: #60748a;
  font-size: 12px;
}

:deep(.form-panel .el-form-item) {
  margin-bottom: 22px;
}

:deep(.form-panel .el-form-item.is-error) {
  margin-bottom: 30px;
}

:deep(.form-panel .el-form-item__error) {
  padding-top: 6px;
  line-height: 1.5;
}

.form-error-text {
  margin: 8px 0 18px;
  color: var(--el-color-danger);
  font-size: 12px;
  line-height: 1.5;
}

.full-width {
  width: 100%;
}

.value-pass :deep(.el-input__inner) {
  color: #1f8a5b;
  font-weight: 600;
}

.value-fail :deep(.el-input__inner) {
  color: #cf3f3f;
  font-weight: 600;
}

.tab-toolbar {
  margin-bottom: 12px;
}

.query-shell {
  background: #ffffff;
  border: 1px solid #e7eef6;
  border-radius: 14px;
  padding: 16px;
  box-shadow: 0 10px 30px rgba(24, 59, 86, 0.04);
}

.query-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 12px;
}

.query-diagnostics-collapse {
  margin-bottom: 12px;
}

.query-diagnostics-title {
  font-weight: 600;
  color: #23415f;
}

.query-diagnostics-empty-alert {
  margin-bottom: 12px;
}

.query-tab-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.query-diagnostics-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: 12px;
}

.query-diagnostics-summary {
  border-radius: 10px;
  padding: 12px;
  margin-bottom: 12px;
  border: 1px solid #d8e6d1;
  background: #f3fbef;
}

.query-diagnostics-summary--warn {
  border-color: #f0d9a6;
  background: #fff9eb;
}

.query-diagnostics-summary--pass {
  border-color: #d8e6d1;
  background: #f3fbef;
}

.query-diagnostics-summary-text {
  margin: 8px 0;
  color: #2f3e50;
  font-size: 13px;
}

.query-diagnostics-reasons p,
.query-diagnostics-suggestions p {
  margin: 4px 0;
  color: #5f6b7a;
  font-size: 12px;
}

.query-diagnostics-suggestions {
  margin-top: 8px;
}

.query-diagnostics-card {
  border: 1px solid #e7eef6;
  border-radius: 10px;
  background: #ffffff;
  padding: 12px;
}

.query-diagnostics-card h4 {
  margin: 0 0 8px;
  font-size: 14px;
  color: #1d3a56;
}

.query-diagnostics-card p {
  margin: 4px 0;
  font-size: 12px;
  color: #5f6b7a;
}

.query-diagnostics-tip {
  margin-top: 8px;
  padding: 8px;
  border-radius: 6px;
  background: #f7fafc;
  border: 1px solid #e7eef6;
  color: #38506a;
  line-height: 1.5;
}

.qmt-reconcile-shell {
  margin-top: 8px;
}

.qmt-reconcile-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  margin: 12px 0;
  padding: 12px;
  border-radius: 10px;
  background: #f7fafc;
  border: 1px solid #e5edf5;
}

.qmt-reconcile-header p {
  margin: 4px 0 0;
  color: #5f6b7a;
  font-size: 12px;
}

.qmt-reconcile-tabs {
  margin-top: 12px;
}

.qmt-reconcile-panel {
  background: #ffffff;
  border: 1px solid #e7eef6;
  border-radius: 10px;
  padding: 14px;
}

.toolbar-input {
  width: 220px;
}

.toolbar-select {
  width: 160px;
}

.toolbar-date-range {
  width: 240px;
}

.query-inner-tabs :deep(.el-tabs__header) {
  margin-bottom: 16px;
}

.table-pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 14px;
}

.profit-up {
  color: #cf3f3f;
}

.profit-down {
  color: #1f8a5b;
}

.profit-stat-auto-failure-alert {
  margin-top: 12px;
}

.profit-stat-auto-failure-alert__content {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.stock-search-row {
  display: flex;
  gap: 10px;
  width: 100%;
}

@media (max-width: 768px) {
  .order-tab-grid,
  .transfer-grid {
    grid-template-columns: 1fr;
  }

  .toolbar-input,
  .toolbar-select,
  .toolbar-date-range {
    width: 100%;
  }

  .order-estimate-card {
    grid-template-columns: 1fr;
  }
}
</style>
