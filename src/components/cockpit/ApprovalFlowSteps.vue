<template>
  <div class="approval-flow-wrap">
    <div v-if="subtitle" class="flow-subtitle">{{ subtitle }}</div>

    <div v-if="!steps || !steps.length" class="flow-empty">
      暂无审批流程节点记录
    </div>

    <div v-else class="drill-flex">
      <div class="drill-left">
        <div>申请额：<b>{{ applyAmt || '—' }}</b></div>
        <div>合同额：<b>{{ contractAmt || '—' }}</b></div>
      </div>

      <div class="drill-steps-scroll">
        <div class="drill-steps">
          <template v-for="(step, idx) in steps">
            <div
              :key="`step-${idx}`"
              class="d-step"
              :class="{
                warn: step.state === 'warn',
                gray: step.state === 'gray'
              }"
            >
              <div class="t">{{ step.title }}</div>
              <div v-if="step.person" class="s">{{ step.person }}</div>
              <div v-if="step.date" class="s">{{ step.date }}</div>
              <div v-if="step.statusText" class="ok">{{ step.statusText }}</div>
            </div>
            <div v-if="idx < steps.length - 1" :key="`arr-${idx}`" class="d-arrow">→</div>
          </template>
        </div>
      </div>

      <div
        v-if="noticeLines && noticeLines.length"
        class="drill-right"
        :class="{ ok: noticeType === 'ok' }"
      >
        <div v-for="(line, lIdx) in noticeLines" :key="lIdx">
          <span v-if="lIdx === 0" class="notice-strong">{{ line }}</span>
          <span v-else>{{ line }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
export default {
  name: 'ApprovalFlowSteps',
  props: {
    subtitle: {
      type: String,
      default: ''
    },
    applyAmt: {
      type: String,
      default: '—'
    },
    contractAmt: {
      type: String,
      default: '—'
    },
    steps: {
      type: Array,
      default: () => []
    },
    noticeType: {
      type: String,
      default: 'warn' // 'warn' | 'ok'
    },
    noticeLines: {
      type: Array,
      default: () => []
    }
  }
};
</script>

<style scoped>
.flow-subtitle {
  font-size: 12.5px;
  color: #6f7d76;
  margin-bottom: 14px;
  line-height: 1.6;
}
.flow-empty {
  text-align: center;
  padding: 24px;
  color: #8c9992;
  background: #f7faf8;
  border-radius: 6px;
}
.drill-flex {
  display: flex;
  align-items: stretch;
  gap: 16px;
  flex-wrap: wrap;
}
.drill-left {
  flex: 0 0 135px;
  font-size: 12.5px;
  color: #6f7d76;
  line-height: 2.1;
  padding-top: 8px;
}
.drill-left b {
  color: #1f4634;
  font-size: 13.5px;
}
.drill-steps-scroll {
  flex: 1 1 520px;
  overflow-x: auto;
  padding-bottom: 4px;
}
.drill-steps {
  display: flex;
  align-items: center;
  min-width: max-content;
}
.d-step {
  border: 1px solid #4a7c5d;
  border-radius: 6px;
  background: #e8f0eb;
  padding: 10px 12px;
  text-align: center;
  min-width: 112px;
  max-width: 145px;
}
.d-step .t {
  font-size: 13px;
  font-weight: bold;
  color: #1f4634;
}
.d-step .s {
  font-size: 11.5px;
  color: #6f7d76;
  margin-top: 4px;
  word-break: break-all;
}
.d-step .ok {
  font-size: 11.5px;
  color: #2d5a43;
  font-weight: bold;
  margin-top: 4px;
}
.d-step.warn {
  border-color: #d98e4a;
  background: #fdf6ec;
}
.d-step.warn .t {
  color: #a8501f;
}
.d-step.gray {
  border-color: #d3d9d5;
  background: #f4f6f5;
  border-style: dashed;
}
.d-step.gray .t {
  color: #98a39d;
  font-weight: normal;
}
.d-arrow {
  flex: 0 0 24px;
  text-align: center;
  color: #9db3a7;
  font-size: 16px;
}
.drill-right {
  flex: 0 0 280px;
  background: #fdf6ec;
  border: 1px solid #e8d28a;
  border-radius: 6px;
  padding: 12px 16px;
  font-size: 12.5px;
  line-height: 1.9;
  align-self: center;
  color: #3a3a3a;
}
.drill-right .notice-strong {
  font-weight: bold;
  color: #a8501f;
}
.drill-right.ok {
  background: #eef5f0;
  border-color: #7ba88f;
}
.drill-right.ok .notice-strong {
  color: #2d5a43;
}
</style>
