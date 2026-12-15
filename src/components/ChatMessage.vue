<script setup>
import { computed } from "vue";
import { Check, CopyDocument, Download } from "@element-plus/icons-vue";
import { parseAnalysis } from "../parseAnalysis";

const props = defineProps({
  message: { type: Object, required: true },
  streaming: { type: Boolean, default: false },
  copied: { type: Boolean, default: false },
  exporting: { type: Boolean, default: false },
});

const emit = defineEmits(["copy", "export"]);

const circleUrl = "https://cube.elemecdn.com/3/7c/3ea6beec64369c2642b92c6726f1epng.png";
const analysis = computed(() => parseAnalysis(props.message.content || ""));

function pending(key) {
  const items = key === "structured" ? analysis.value.fields : analysis.value[key];
  if (items.length || !props.streaming) return false;
  const order = ["structured", "risks", "todos"];
  const laterStarted = order.slice(order.indexOf(key) + 1).some((name) => analysis.value.seen[name]);
  return !laterStarted;
}
</script>

<template>
  <article v-show="message.content" class="row" :class="message.role">
    <el-avatar :src="circleUrl" :size="30" />
    <div v-if="message.role === 'assistant' && analysis.hasCards" class="reply analysis-reply" :class="{ streaming }">
      <p v-if="analysis.confirm" class="analysis-confirm">{{ analysis.confirm }}</p>
      <div class="analysis-cards">
        <el-card shadow="never">
          <template #header>结构化信息</template>
          <el-table v-if="analysis.fields.length" :data="analysis.fields" size="small" border>
            <el-table-column prop="label" label="字段" width="120" />
            <el-table-column prop="value" label="内容" />
          </el-table>
          <p v-else class="analysis-empty">{{ pending("structured") ? "生成中" : "无" }}</p>
        </el-card>
        <el-card shadow="never">
          <template #header>风险清单</template>
          <ul v-if="analysis.risks.length" class="analysis-list">
            <li v-for="(item, index) in analysis.risks" :key="index">{{ item }}</li>
          </ul>
          <p v-else class="analysis-empty">{{ pending("risks") ? "生成中" : "无" }}</p>
        </el-card>
        <el-card shadow="never">
          <template #header>待办清单</template>
          <ul v-if="analysis.todos.length" class="analysis-list">
            <li v-for="(item, index) in analysis.todos" :key="index">{{ item }}</li>
          </ul>
          <p v-else class="analysis-empty">{{ pending("todos") ? "生成中" : "无" }}</p>
        </el-card>
      </div>
      <div v-if="!streaming" class="reply-actions">
        <el-button class="copy" text :loading="exporting" aria-label="导出" @click="emit('export')">
          <el-icon><Download /></el-icon>
          导出
        </el-button>
        <el-button class="copy" text :aria-label="copied ? '已复制' : '复制'" @click="emit('copy')">
          <el-icon><Check v-if="copied" /><CopyDocument v-else /></el-icon>
        </el-button>
      </div>
    </div>
    <div v-else-if="message.role === 'assistant'" class="reply">
      <div class="bubble" :class="{ streaming }">{{ message.content }}</div>
      <div v-if="!streaming && message.content" class="reply-actions">
        <el-button class="copy" text :aria-label="copied ? '已复制' : '复制'" @click="emit('copy')">
          <el-icon><Check v-if="copied" /><CopyDocument v-else /></el-icon>
        </el-button>
      </div>
    </div>
    <div v-else class="bubble">
      <p>{{ message.content }}</p>
    </div>
  </article>
</template>
