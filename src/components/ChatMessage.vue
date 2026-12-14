<script setup>
import { reactive, ref, toRefs } from "vue";
import { Check, CopyDocument, Download, Headset, VideoPause } from "@element-plus/icons-vue";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import { renderMarkdown } from "../markdown";

defineProps({
  message: { type: Object, required: true },
  streaming: { type: Boolean, default: false },
  copied: { type: Boolean, default: false },
  speaking: { type: Boolean, default: false },
});

const emit = defineEmits(["copy", "speak"]);

const state = reactive({
  circleUrl: "https://cube.elemecdn.com/3/7c/3ea6beec64369c2642b92c6726f1epng.png",
  squareUrl: "https://cube.elemecdn.com/9/c2/f0ee8a3c7c9638a54940382568c9dpng.png",
  sizeList: ["small", "", "large"],
});
const { circleUrl } = toRefs(state);
const downloading = ref(false);

async function downloadRules(rules) {
  if (!rules?.markdown || downloading.value) return;
  const title = (rules.title || "售后退换说明").replace(/[\\/:*?"<>|]/g, "").trim() || "售后退换说明";
  const sheet = document.createElement("article");
  sheet.className = "bubble markdown";
  sheet.style.cssText = [
    "position:fixed",
    "left:0",
    "top:0",
    "z-index:-1",
    "width:680px",
    "padding:32px",
    "background:#ffffff",
    "color:#31333f",
    "font-size:16px",
    "line-height:1.6",
  ].join(";");
  sheet.innerHTML = renderMarkdown(rules.markdown);
  document.body.append(sheet);
  downloading.value = true;
  try {
    const canvas = await html2canvas(sheet, { scale: 2, backgroundColor: "#ffffff" });
    const pdf = new jsPDF({ unit: "pt", format: "a4" });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const margin = 36;
    const imageWidth = pageWidth - margin * 2;
    const imageHeight = (canvas.height * imageWidth) / canvas.width;
    const image = canvas.toDataURL("image/jpeg", 0.92);
    let remaining = imageHeight;
    let offset = margin;
    pdf.addImage(image, "JPEG", margin, offset, imageWidth, imageHeight);
    remaining -= pageHeight - margin * 2;
    while (remaining > 0) {
      offset = margin - (imageHeight - remaining);
      pdf.addPage();
      pdf.addImage(image, "JPEG", margin, offset, imageWidth, imageHeight);
      remaining -= pageHeight - margin * 2;
    }
    pdf.save(`${title}.pdf`);
  } finally {
    downloading.value = false;
    sheet.remove();
  }
}
</script>

<template>
  <article v-show="message.content || message.imageUrl" class="row" :class="message.role">
    <el-avatar :src="circleUrl" :size="30" />
    <div v-if="message.role === 'assistant'" class="reply">
      <div class="bubble markdown" :class="{ streaming }" v-html="renderMarkdown(message.content)" />
      <div v-if="!streaming" class="reply-actions">
        <el-button class="copy" text :aria-label="copied ? '已复制' : '复制 Markdown'" @click="emit('copy')">
          <el-icon><Check v-if="copied" /><CopyDocument v-else /></el-icon>
        </el-button>
        <el-button class="copy" text :aria-label="speaking ? '停止朗读' : '朗读'" @click="emit('speak')">
          <el-icon><VideoPause v-if="speaking" /><Headset v-else /></el-icon>
        </el-button>
        <span v-if="message.rulesDocument || message.rulesStatus === 'loading'" class="rule-download">
          <el-button
            class="copy"
            text
            :loading="message.rulesStatus === 'loading' || downloading"
            :disabled="message.rulesStatus === 'loading' || downloading"
            aria-label="下载文档"
            @click="downloadRules(message.rulesDocument)"
          >
            <el-icon v-if="message.rulesStatus !== 'loading'"><Download /></el-icon>
          </el-button>
          <span>点击下载相关文档</span>
        </span>
      </div>
      <p v-if="message.rulesStatus === 'error'" class="rule-doc-status">{{ message.rulesError }}</p>
    </div>
    <div v-else class="bubble">
      <img v-if="message.imageUrl" class="message-image" :src="message.imageUrl" alt="上传的图片" />
      <p v-if="message.content">{{ message.content }}</p>
    </div>
  </article>
</template>
