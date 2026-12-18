<template>
  <div class="cockpit-empty" :style="{ minHeight: height }">
    <div class="empty-icon">
      <i class="el-icon-document-remove"></i>
    </div>
    <div class="empty-text">{{ text }}</div>
    <div v-if="subText" class="empty-sub">{{ subText }}</div>
    <el-button
      v-if="showRetry"
      size="mini"
      type="success"
      plain
      class="empty-btn"
      @click="$emit('retry')"
    >
      重新加载
    </el-button>
  </div>
</template>

<script>
export default {
  name: 'EmptyState',
  props: {
    text: {
      type: String,
      default: '暂无业务数据'
    },
    subText: {
      type: String,
      default: ''
    },
    height: {
      type: String,
      default: '180px'
    },
    showRetry: {
      type: Boolean,
      default: false
    }
  }
};
</script>

<style scoped>
.cockpit-empty {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  background: #fafcfb;
  border: 1px dashed #dde5e0;
  border-radius: 6px;
  padding: 20px;
  color: #6f7d76;
  text-align: center;
}
.empty-icon {
  font-size: 32px;
  color: #9db3a7;
  margin-bottom: 8px;
}
.empty-text {
  font-size: 13.5px;
  font-weight: 600;
  color: #3a3a3a;
}
.empty-sub {
  font-size: 12px;
  color: #8c9992;
  margin-top: 4px;
}
.empty-btn {
  margin-top: 12px;
}
</style>
