<script setup>
import { onUnmounted, ref, watch } from "vue";
import { Promotion, VideoPause } from "@element-plus/icons-vue";
import ChatMessage from "./ChatMessage.vue";
import { downloadAnalysisReport } from "../api";

const props = defineProps({
  sessionId: { type: [String, Number], default: null },
  title: { type: String, default: "分析报告" },
  messages: { type: Array, required: true },
  sending: { type: Boolean, default: false },
  error: { type: String, default: "" },
});

const emit = defineEmits(["send", "stop"]);

const draft = ref("");
const copiedIndex = ref(-1);
const exportingIndex = ref(-1);
const exportError = ref("");
const messagePane = ref(null);
let stickToBottom = true;
let scrollFrame = 0;
let paneObserver = null;
const stickThreshold = 48;

async function exportReport(text, index) {
  if (exportingIndex.value !== -1) return;
  exportError.value = "";
  exportingIndex.value = index;
  try {
    await downloadAnalysisReport(props.title, text);
  } catch (error) {
    exportError.value = error instanceof Error ? error.message : "报告导出失败";
  } finally {
    exportingIndex.value = -1;
  }
}

async function copyMarkdown(text, index) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.left = "-9999px";
    document.body.append(area);
    area.select();
    document.execCommand("copy");
    area.remove();
  }
  copiedIndex.value = index;
  window.setTimeout(() => {
    if (copiedIndex.value === index) copiedIndex.value = -1;
  }, 1500);
}

function scheduleScrollToBottom() {
  if (scrollFrame) return;
  scrollFrame = requestAnimationFrame(() => {
    scrollFrame = 0;
    const pane = messagePane.value;
    if (!pane || !stickToBottom) return;
    pane.scrollTop = pane.scrollHeight;
  });
}

function pinToBottom() {
  stickToBottom = true;
  scheduleScrollToBottom();
}

function onPaneScroll() {
  const pane = messagePane.value;
  if (!pane) return;
  const distance = pane.scrollHeight - pane.scrollTop - pane.clientHeight;
  stickToBottom = distance <= stickThreshold;
}

function unbindPane(pane) {
  paneObserver?.disconnect();
  paneObserver = null;
  pane?.removeEventListener("scroll", onPaneScroll);
}

watch(messagePane, (pane, previous) => {
  if (previous && previous !== pane) previous.removeEventListener("scroll", onPaneScroll);
  paneObserver?.disconnect();
  paneObserver = null;
  if (!pane) return;
  paneObserver = new MutationObserver(() => {
    if (stickToBottom) scheduleScrollToBottom();
  });
  paneObserver.observe(pane, { childList: true, subtree: true, characterData: true });
  pane.addEventListener("scroll", onPaneScroll, { passive: true });
  pinToBottom();
});

watch(
  () => props.sessionId,
  () => pinToBottom(),
);

function submit() {
  if (props.sending) return;
  const text = draft.value.trim();
  if (!text) return;
  draft.value = "";
  emit("send", text);
}

function isStreaming(index) {
  return props.sending && index === props.messages.length - 1;
}

onUnmounted(() => {
  if (scrollFrame) cancelAnimationFrame(scrollFrame);
  unbindPane(messagePane.value);
});

defineExpose({ pinToBottom });
</script>

<template>
  <section class="thread">
    <div ref="messagePane" class="messages">
      <ChatMessage
        v-for="(message, index) in messages"
        :key="index"
        :message="message"
        :streaming="isStreaming(index)"
        :copied="copiedIndex === index"
        :exporting="exportingIndex === index"
        @copy="copyMarkdown(message.content, index)"
        @export="exportReport(message.content, index)"
      />
      <p v-if="sending && !messages.at(-1)?.content" class="pending">正在分析资料...</p>
    </div>
    <el-alert v-if="error || exportError" class="gap" :title="error || exportError" type="error" show-icon :closable="false" />
    <div class="composer-row">
      <el-input
        v-model="draft"
        class="composer"
        type="textarea"
        resize="none"
        :autosize="{ minRows: 2, maxRows: 6 }"
        placeholder="粘贴供应商通知、差评、竞品情报、到货消息等零散业务资料"
        @keydown.enter.exact.prevent="submit"
      />
      <el-button
        class="send"
        circle
        type="primary"
        :aria-label="sending ? '停止' : '发送'"
        :disabled="!sending && !draft.trim()"
        @click="sending ? emit('stop') : submit()"
      >
        <el-icon><VideoPause v-if="sending" /><Promotion v-else /></el-icon>
      </el-button>
    </div>
  </section>
</template>
