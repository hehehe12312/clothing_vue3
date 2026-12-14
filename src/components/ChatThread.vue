<script setup>
import { onUnmounted, ref, watch } from "vue";
import { Picture, Promotion, VideoPause } from "@element-plus/icons-vue";
import ChatMessage from "./ChatMessage.vue";
import { useSpeech } from "../composables/useSpeech";

const props = defineProps({
  sessionId: { type: String, required: true },
  messages: { type: Array, required: true },
  sending: { type: Boolean, default: false },
  error: { type: String, default: "" },
});

const emit = defineEmits(["send", "stop", "update:error"]);

const draft = ref("");
const imageFile = ref(null);
const imagePreview = ref("");
const fileInput = ref(null);
const copiedIndex = ref(-1);
const messagePane = ref(null);
let stickToBottom = true;
let scrollFrame = 0;
let paneObserver = null;
const stickThreshold = 48;

const { speakingIndex, speechLoading, toggleSpeech, stopSpeech } = useSpeech((message) => {
  emit("update:error", message);
});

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

function clearImage() {
  if (imagePreview.value) URL.revokeObjectURL(imagePreview.value);
  imageFile.value = null;
  imagePreview.value = "";
}

function pickImage() {
  fileInput.value?.click();
}

function isImageFile(file) {
  const type = (file.type || "").toLowerCase();
  if (["image/jpeg", "image/jpg", "image/png", "image/webp", "image/heic", "image/heif"].includes(type)) return true;
  return /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name || "");
}

function onPick(event) {
  const file = event.target.files?.[0];
  event.target.value = "";
  if (!file) return;
  if (!isImageFile(file)) {
    emit("update:error", "只接受 jpg、png、webp、heic");
    return;
  }
  emit("update:error", "");
  clearImage();
  imageFile.value = file;
  imagePreview.value = URL.createObjectURL(file);
}

function submit() {
  const text = draft.value.trim();
  if (!text && !imageFile.value) return;
  const file = imageFile.value;
  draft.value = "";
  imageFile.value = null;
  if (imagePreview.value) URL.revokeObjectURL(imagePreview.value);
  imagePreview.value = "";
  emit("send", { text, file });
}

function isStreaming(index) {
  return props.sending && index === props.messages.length - 1;
}

function isSpeaking(index) {
  return speakingIndex.value === index || speechLoading.value === index;
}

onUnmounted(() => {
  stopSpeech();
  clearImage();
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
        :speaking="isSpeaking(index)"
        @copy="copyMarkdown(message.content, index)"
        @speak="toggleSpeech(message.content, index)"
      />
      <p v-if="sending && !messages.at(-1)?.content" class="pending">客服思考中...</p>
    </div>
    <el-alert v-if="error" class="gap" :title="error" type="error" show-icon :closable="false" />
    <div v-if="imagePreview" class="image-draft">
      <img :src="imagePreview" alt="待发送的图片" />
      <el-button text aria-label="移除图片" :disabled="sending" @click="clearImage">移除</el-button>
    </div>
    <div class="composer-row">
      <el-button class="upload-image" text circle aria-label="上传图片" :disabled="sending" @click="pickImage">
        <el-icon><Picture /></el-icon>
      </el-button>
      <input ref="fileInput" class="file-input" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif" @change="onPick" />
      <el-input v-model="draft" class="composer" placeholder="请输入" @keyup.enter="submit" />
      <el-button
        class="send"
        circle
        type="primary"
        :aria-label="sending ? '停止' : '发送'"
        :disabled="!sending && !draft.trim() && !imageFile"
        @click="sending ? emit('stop') : submit()"
      >
        <el-icon><VideoPause v-if="sending" /><Promotion v-else /></el-icon>
      </el-button>
    </div>
  </section>
</template>
