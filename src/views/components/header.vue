<template>
  <header class="cockpit-header">
    <!-- 左侧：标题 + 态势切换 + 项目搜索框 -->
    <div class="header-left">
      <div class="platform-title">建设项目资金监管平台</div>

      <!-- 三个态势切换按钮（与父组件 tabPane 双向联动） -->
      <div class="mode-tabs">
        <div
          v-for="tab in modeList"
          :key="tab.value"
          class="mode-tab-item"
          :class="{ 'is-active': activeMode === tab.value }"
          @click="handleModeChange(tab.value)"
        >
          {{ tab.label }}
        </div>
      </div>

      <!-- 仅在“项目态势”下显示模糊搜索框（接收父组件传入的 searchResults） -->
      <div
        v-if="activeMode === 'project'"
        v-click-outside="closeDropdown"
        class="project-search-box"
      >
        <el-input
          v-model="searchKeyword"
          size="small"
          clearable
          class="cockpit-search-input"
          placeholder="请输入项目名称、编码或标段名称"
          @input="handleKeywordInput"
          @focus="handleInputFocus"
          @clear="handleProjectClear"
          @keyup.enter.native="triggerManualSearch"
        >
          <i
            slot="suffix"
            class="el-icon-search search-suffix-icon"
            @click="triggerManualSearch"
          ></i>
        </el-input>

        <!-- 模糊搜索联想下拉面板 -->
        <transition name="el-zoom-in-top">
          <div v-if="dropdownVisible" class="search-dropdown-panel">
            <div v-if="searchLoading" class="search-state-tip">
              <i class="el-icon-loading"></i> 搜索中...
            </div>
            <div
              v-else-if="!searchResults || searchResults.length === 0"
              class="search-state-tip"
            >
              暂无匹配项目
            </div>
            <ul v-else class="search-result-list">
              <li
                v-for="(item, idx) in searchResults"
                :key="item[valueKey] || idx"
                class="search-result-item"
                :class="{
                  'is-selected':
                    selectedProject &&
                    selectedProject[valueKey] === item[valueKey]
                }"
                @click="handleSelectProject(item)"
              >
                <span class="item-name" :title="item[labelKey]">
                  {{ item[labelKey] }}
                </span>
                <span v-if="item[codeKey]" class="item-code">
                  {{ item[codeKey] }}
                </span>
              </li>
            </ul>
          </div>
        </transition>
      </div>
    </div>

    <!-- 右侧：链条选择（全局/项目态势显示） + 数据范围（始终显示） -->
    <div class="header-right">
      <!-- 链条选择器 -->
      <div v-if="showChainSelector" class="filter-group">
        <span class="filter-label">链条</span>
        <el-select
          v-model="selectedChain"
          size="mini"
          class="cockpit-dark-select chain-select"
          popper-class="cockpit-dark-dropdown"
          @change="emitFilterChange"
        >
          <el-option
            v-for="item in computedChainOptions"
            :key="item.value"
            :label="item.displayLabel"
            :value="item.value"
          />
        </el-select>
      </div>

      <!-- 数据范围选择器（始终存在） -->
      <div class="filter-group">
        <span class="filter-label">数据范围</span>
        <el-select
          v-model="selectedScope"
          size="mini"
          class="cockpit-dark-select scope-select"
          popper-class="cockpit-dark-dropdown"
          @change="emitFilterChange"
        >
          <el-option
            v-for="item in scopeOptions"
            :key="item.value"
            :label="item.label"
            :value="item.value"
          />
        </el-select>
      </div>
    </div>
  </header>
</template>
<script>
export default {
  name: 'CockpitHeader',
  // 支持 v-model 绑定当前激活的 tabPane 名称
  model: {
    prop: 'value',
    event: 'input'
  },
  directives: {
    // 点击外部关闭搜索下拉面板（无需额外引入依赖）
    clickOutside: {
      bind(el, binding) {
        el.__clickOutsideHandler__ = (e) => {
          if (!el.contains(e.target) && typeof binding.value === 'function') {
            binding.value(e)
          }
        }
        document.addEventListener('click', el.__clickOutsideHandler__)
      },
      unbind(el) {
        document.removeEventListener('click', el.__clickOutsideHandler__)
        delete el.__clickOutsideHandler__
      }
    }
  },
  props: {
    // 当前激活的态势 tabPane 值：'cockpit' | 'global' | 'project'
    value: {
      type: String,
      default: 'project'
    },
    // 后端返回的模糊搜索结果数组
    searchResults: {
      type: Array,
      default: () => []
    },
    // 搜索加载状态（由父组件调接口时控制）
    searchLoading: {
      type: Boolean,
      default: false
    },
    // 搜索结果项的字段映射
    labelKey: {
      type: String,
      default: 'projectName'
    },
    codeKey: {
      type: String,
      default: 'projectCode'
    },
    valueKey: {
      type: String,
      default: 'projectId'
    },
    // 防抖时间（毫秒）
    debounceTime: {
      type: Number,
      default: 300
    },
    // 默认选中的链条
    defaultChain: {
      type: String,
      default: 'business'
    },
    // 数据范围下拉选项
    scopeOptions: {
      type: Array,
      default: () => [
        { label: '常州市建设工程管理中心', value: 'all' }
      ]
    },
    defaultScope: {
      type: String,
      default: 'all'
    }
  },
  data() {
    return {
      activeMode: this.value,
      modeList: [
        { label: '领导驾驶舱', value: 'cockpit' },
        { label: '全局态势', value: 'global' },
        { label: '项目态势', value: 'project' }
      ],
      selectedChain: this.defaultChain,
      baseChainOptions: [
        { label: '业务链', value: 'business' },
        { label: '资金链', value: 'capital' },
        { label: '监督链', value: 'supervision' },
        { label: '评价链', value: 'evaluation' }
      ],
      selectedScope: this.defaultScope,
      searchKeyword: '',
      selectedProject: null,
      dropdownVisible: false,
      debounceTimer: null
    }
  },
  computed: {
    // 全局态势和项目态势时显示“链条”下拉框
    showChainSelector() {
      return this.activeMode === 'global' || this.activeMode === 'project'
    },
    // 动态拼接当前态势前缀（如“项目态势-业务链”、“全局态势-业务链”）
    computedChainOptions() {
      const modeObj = this.modeList.find((m) => m.value === this.activeMode)
      const prefix = modeObj ? `${modeObj.label}-` : ''
      return this.baseChainOptions.map((item) => ({
        ...item,
        displayLabel: `${prefix}${item.label}`
      }))
    }
  },
  watch: {
    value(val) {
      this.activeMode = val
    },
    // 当父组件异步更新 searchResults 后，若输入框非空则自动展开下拉面板
    searchResults(newList) {
      if (this.activeMode === 'project' && this.searchKeyword.trim()) {
        this.dropdownVisible = true
      }
    }
  },
  beforeDestroy() {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer)
    }
  },
  methods: {
    // 切换态势并同步父组件 tabPane
    handleModeChange(mode) {
      if (this.activeMode === mode) return
      this.activeMode = mode
      this.dropdownVisible = false
      this.$emit('input', mode)
      this.$emit('tab-change', mode)
      this.emitFilterChange()
    },

    // 输入防抖触发模糊搜索事件，由父组件调接口更新 searchResults
    handleKeywordInput(val) {
      const keyword = (val || '').trim()
      if (this.debounceTimer) {
        clearTimeout(this.debounceTimer)
      }
      if (!keyword) {
        this.dropdownVisible = false
        return
      }
      this.debounceTimer = setTimeout(() => {
        this.dropdownVisible = true
        this.$emit('search-input', keyword)
      }, this.debounceTime)
    },

    // 重新聚焦输入框时，如果已有关键字和结果，直接展示下拉面板
    handleInputFocus() {
      if (this.searchKeyword.trim() && this.searchResults.length > 0) {
        this.dropdownVisible = true
      }
    },

    // 选中联想列表中的某个项目
    handleSelectProject(item) {
      this.selectedProject = item
      this.searchKeyword = item[this.labelKey] || ''
      this.dropdownVisible = false
      this.$emit('project-select', item)
      this.emitFilterChange()
    },

    // 清空搜索框
    handleProjectClear() {
      this.selectedProject = null
      this.dropdownVisible = false
      this.$emit('project-select', null)
      this.emitFilterChange()
    },

    // 回车或点击右侧放大镜图标
    triggerManualSearch() {
      const keyword = this.searchKeyword.trim()
      if (!keyword) return
      this.dropdownVisible = true
      this.$emit('search-input', keyword)
    },

    closeDropdown() {
      this.dropdownVisible = false
    },

    // 向父组件抛出当前所有头部筛选状态
    emitFilterChange() {
      this.$emit('change', {
        mode: this.activeMode,
        chain: this.showChainSelector ? this.selectedChain : '',
        scope: this.selectedScope,
        project: this.activeMode === 'project' ? this.selectedProject : null,
        keyword: this.activeMode === 'project' ? this.searchKeyword.trim() : ''
      })
    }
  }
}
</script>
<style lang="less" scoped>
.cockpit-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  height: 54px;
  padding: 0 20px;
  box-sizing: border-box;
  background: linear-gradient(90deg, #1E3526 0%, #2B4835 55%, #375741 100%);
  border-bottom: 1px solid rgba(255, 255, 255, 0.12);
  color: #FFFFFF;
  user-select: none;
  position: relative;
  z-index: 100;

  .header-left {
    display: flex;
    align-items: center;
    min-width: 0;

    .platform-title {
      font-size: 20px;
      font-weight: 600;
      letter-spacing: 1px;
      color: #FFFFFF;
      white-space: nowrap;
      margin-right: 28px;
      text-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);
    }

    /* 态势切换按钮 */
    .mode-tabs {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-shrink: 0;

      .mode-tab-item {
        height: 28px;
        line-height: 26px;
        padding: 0 14px;
        font-size: 13px;
        color: rgba(255, 255, 255, 0.85);
        background-color: rgba(255, 255, 255, 0.08);
        border: 1px solid rgba(255, 255, 255, 0.2);
        border-radius: 4px;
        cursor: pointer;
        transition: all 0.2s ease;
        white-space: nowrap;

        &:hover {
          color: #FFFFFF;
          background-color: rgba(255, 255, 255, 0.16);
        }

        &.is-active {
          background-color: #FFFFFF;
          border-color: #FFFFFF;
          color: #203728;
          font-weight: 600;
          box-shadow: 0 2px 6px rgba(0, 0, 0, 0.18);
        }
      }
    }

    /* 项目搜索框与自定义结果下拉层 */
    .project-search-box {
      position: relative;
      margin-left: 16px;
      width: 260px;

      /deep/ .cockpit-search-input {
        .el-input__inner {
          height: 28px;
          line-height: 28px;
          background-color: rgba(255, 255, 255, 0.96);
          border: 1px solid rgba(255, 255, 255, 0.4);
          border-radius: 4px;
          color: #1F2937;
          font-size: 12px;
          padding-left: 10px;
          padding-right: 34px;

          &::placeholder {
            color: #9CA3AF;
          }
        }

        .el-input__suffix {
          display: flex;
          align-items: center;
          right: 6px;
        }

        .search-suffix-icon {
          font-size: 14px;
          color: #4B5563;
          cursor: pointer;
          padding: 2px;

          &:hover {
            color: #203728;
          }
        }
      }

      /* 模糊搜索下拉结果面板 */
      .search-dropdown-panel {
        position: absolute;
        top: 34px;
        left: 0;
        width: 340px;
        max-height: 260px;
        overflow-y: auto;
        background-color: #FFFFFF;
        border: 1px solid #E5E7EB;
        border-radius: 4px;
        box-shadow: 0 6px 16px rgba(0, 0, 0, 0.16);
        z-index: 2000;
        padding: 4px 0;

        .search-state-tip {
          padding: 14px 12px;
          text-align: center;
          font-size: 12px;
          color: #9CA3AF;
        }

        .search-result-list {
          list-style: none;
          margin: 0;
          padding: 0;

          .search-result-item {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            padding: 8px 12px;
            font-size: 12px;
            color: #374151;
            cursor: pointer;
            transition: background-color 0.15s;

            &:hover {
              background-color: #F3F6F4;
            }

            &.is-selected {
              background-color: #EBF2EE;
              color: #203728;
              font-weight: 600;
            }

            .item-name {
              flex: 1;
              min-width: 0;
              overflow: hidden;
              text-overflow: ellipsis;
              white-space: nowrap;
            }

            .item-code {
              color: #6B7280;
              font-size: 11px;
              flex-shrink: 0;
            }
          }
        }
      }
    }
  }

  /* 右侧筛选区 */
  .header-right {
    display: flex;
    align-items: center;
    gap: 20px;
    flex-shrink: 0;

    .filter-group {
      display: flex;
      align-items: center;
      gap: 8px;

      .filter-label {
        font-size: 13px;
        color: rgba(255, 255, 255, 0.85);
        white-space: nowrap;
      }

      /deep/ .cockpit-dark-select {
        &.chain-select {
          width: 150px;
        }

        &.scope-select {
          width: 175px;
        }

        .el-input__inner {
          height: 28px;
          line-height: 28px;
          background-color: rgba(255, 255, 255, 0.14);
          border: 1px solid rgba(255, 255, 255, 0.25);
          border-radius: 4px;
          color: #FFFFFF;
          font-size: 12px;
          padding-left: 10px;

          &:hover {
            border-color: rgba(255, 255, 255, 0.5);
          }
        }

        .el-input__suffix .el-select__caret {
          color: rgba(255, 255, 255, 0.85);
          line-height: 28px;
        }
      }
    }
  }
}
</style>

<style lang="less">
.cockpit-dark-dropdown {
  background-color: #233B2C !important;
  border: 1px solid rgba(255, 255, 255, 0.2) !important;

  .el-select-dropdown__item {
    color: rgba(255, 255, 255, 0.85);
    font-size: 12px;
    height: 30px;
    line-height: 30px;

    &.hover,
    &:hover {
      background-color: rgba(255, 255, 255, 0.12);
    }

    &.selected {
      color: #FBBF24;
      font-weight: 600;
      background-color: rgba(255, 255, 255, 0.08);
    }
  }

  .popper__arrow {
    border-bottom-color: rgba(255, 255, 255, 0.2) !important;
    &::after {
      border-bottom-color: #233B2C !important;
    }
  }
}
</style>
