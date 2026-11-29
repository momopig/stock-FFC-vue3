<template>
  <el-button v-if="canEdit" link type="primary" :disabled="busy" @click="$emit('edit-trade')">编辑成交</el-button>
  <el-button v-if="canDelete" link type="danger" :disabled="busy" @click="$emit('review-delete')">删除</el-button>
  <el-button v-if="canToggleInclusion" link type="warning" :disabled="busy" @click="$emit('toggle-inclusion')">
    {{ included ? '设为不计入' : '恢复计入' }}
  </el-button>
  <slot v-if="!canEdit && !canDelete && !canToggleInclusion" name="empty">—</slot>
</template>

<script setup>
defineProps({
  canEdit: Boolean,
  canDelete: Boolean,
  canToggleInclusion: Boolean,
  busy: Boolean,
  included: Boolean,
});
defineEmits(['edit-trade', 'review-delete', 'toggle-inclusion']);
</script>
