<script setup>
import { ChatDotRound, Delete } from "@element-plus/icons-vue";

defineProps({
  sessions: { type: Array, required: true },
  currentId: { type: [String, Number], default: null },
});

const emit = defineEmits(["new-chat", "open-session", "remove-session"]);
</script>

<template>
  <el-aside width="280px" class="sidebar">
    <div class="new-chat" @click="emit('new-chat')">
      <el-icon><ChatDotRound /></el-icon>
      <span>新建会话</span>
    </div>
    <p class="sidebar-title">历史</p>
    <div v-for="item in sessions" :key="item.id" class="session-row">
      <div
        class="session"
        :class="{ current: item.id === currentId }"
        @click="emit('open-session', item.id)"
      >
        {{ item.title }}
      </div>
      <el-button text type="danger" aria-label="删除该会话" @click.stop="emit('remove-session', item.id)">
        <el-icon><Delete /></el-icon>
      </el-button>
    </div>
  </el-aside>
</template>
