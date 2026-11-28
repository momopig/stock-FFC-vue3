# Vue 3 + Vite

模拟盘盈亏面板在审批卡片展示原审批范围、关联当前成交及完整委托/资金证据，并就地提供人工表单。超级管理员可填写原因、二次确认撤回失效待处理批次、完整归档撤回失效正式审批，或重新核验有效待处理转正式（均保留审计）；不删除原始交易、不重写旧指纹、不自动重建，剩余经济异常继续阻断。前后端需同步部署。回归验证：`node scripts/test-profit-trade-check.mjs`。

This template should help get you started developing with Vue 3 in Vite. The template uses Vue 3 `<script setup>` SFCs, check out the [script setup docs](https://v3.vuejs.org/api/sfc-script-setup.html#sfc-script-setup) to learn more.

## 日志工作台

容量条数明确标注为估算（统计未就绪时不显示为零）。每 30 秒仅请求一次总览及清理记录，合并在途刷新，隐藏页面暂停轮询；明细保留精确分页，仅在首次加载、切换表、筛选、分页或手动刷新时加载。需与支持 `row_count_is_estimate` 的后端同步部署。

回归验证：`node scripts/test-log-management.mjs`。

## Recommended IDE Setup

- [VS Code](https://code.visualstudio.com/) + [Vue - Official](https://marketplace.visualstudio.com/items?itemName=Vue.volar) (previously Volar) and disable Vetur
