<script setup>
import { computed, nextTick, onMounted, onUnmounted, reactive, ref } from "vue";
import {
  createAnalysisSession,
  deleteAnalysisSession,
  fetchAnalysisSession,
  fetchHealth,
  listAnalysisSessions,
  streamChat,
} from "./api";
import { GREETING, isBlankSession, titleFrom, withGreeting } from "./sessions";
import AppSidebar from "./components/AppSidebar.vue";
import ChatThread from "./components/ChatThread.vue";

// 客服问答、知识库、图片识别和售后退换说明已从本页移除。

const ready = ref(null);
const healthError = ref("");
const sessions = ref([]);
const currentId = ref(null);
const sending = ref(false);
const chatError = ref("");
const threadRef = ref(null);
let activeChat = null;

const current = computed(() => sessions.value.find((item) => item.id === currentId.value));

function chatHistory(messages) {
  return messages
    .filter((message) => (message.role === "user" || message.role === "assistant") && message.content?.trim())
    .map((message) => ({ role: message.role, content: message.content }));
}

function stopChat() {
  activeChat?.abort();
}

function sessionTitle(title) {
  if (!title || title === "新分析") return "新会话";
  return title;
}

function rememberSession(data) {
  return {
    id: data.id,
    title: sessionTitle(data.title),
    messages: withGreeting(data.messages),
  };
}

async function openNewChat() {
  if (current.value && isBlankSession(current.value.messages)) return;
  chatError.value = "";
  try {
    const data = await createAnalysisSession([{ role: "assistant", content: GREETING }]);
    const session = rememberSession(data);
    sessions.value = [session, ...sessions.value.filter((item) => item.id !== session.id)];
    currentId.value = session.id;
    await nextTick();
    threadRef.value?.pinToBottom();
  } catch (error) {
    chatError.value = error instanceof Error ? error.message : "新建会话失败";
  }
}

async function openSession(sessionId) {
  currentId.value = sessionId;
  chatError.value = "";
  try {
    const data = await fetchAnalysisSession(sessionId);
    const session = sessions.value.find((item) => item.id === sessionId);
    if (session) {
      session.title = sessionTitle(data.title);
      session.messages = withGreeting(data.messages);
    } else {
      sessions.value.unshift(rememberSession(data));
    }
  } catch (error) {
    chatError.value = error instanceof Error ? error.message : "会话加载失败";
  }
  await nextTick();
  threadRef.value?.pinToBottom();
}

async function removeSession(sessionId) {
  chatError.value = "";
  try {
    await deleteAnalysisSession(sessionId);
  } catch (error) {
    chatError.value = error instanceof Error ? error.message : "删除会话失败";
    return;
  }
  const removingCurrent = currentId.value === sessionId;
  sessions.value = sessions.value.filter((item) => item.id !== sessionId);
  if (removingCurrent) currentId.value = null;
}

async function send(payload) {
  const text = (typeof payload === "string" ? payload : payload?.text || "").trim();
  if (!text) return;
  if (!current.value) await openNewChat();
  const session = current.value;
  if (!session) return;

  activeChat?.abort();
  const controller = new AbortController();
  activeChat = controller;
  chatError.value = "";
  sending.value = true;

  session.messages.push({ role: "user", content: text });
  if (!session.title || session.title === "新会话" || session.title === "新分析") session.title = titleFrom(text);
  const history = chatHistory(session.messages);
  const reply = reactive({ role: "assistant", content: "" });
  session.messages.push(reply);
  threadRef.value?.pinToBottom();

  try {
    const result = await streamChat(history, "default", session.id, (textSoFar) => {
      if (controller.signal.aborted) return;
      reply.content = textSoFar;
    }, controller.signal);
    if (controller.signal.aborted) return;
    if (result.sessionId != null && result.sessionId !== session.id) {
      session.id = result.sessionId;
      currentId.value = result.sessionId;
    }
    if (!String(result.text || "").trim()) reply.content = "这次没有生成出分析结果，请再发一次。";
    else reply.content = result.text;
  } catch (error) {
    if (controller.signal.aborted || error?.name === "AbortError") return;
    chatError.value = error instanceof Error ? error.message : "发送失败";
  } finally {
    if (!reply.content) {
      const index = session.messages.indexOf(reply);
      if (index !== -1) session.messages.splice(index, 1);
    }
    if (activeChat === controller) {
      activeChat = null;
      sending.value = false;
    }
  }
}

onUnmounted(stopChat);

onMounted(async () => {
  try {
    const data = await fetchHealth();
    ready.value = Boolean(data.ready);
    healthError.value = data.ready ? "" : data.error || "分析服务还没有就绪";
  } catch {
    ready.value = false;
    healthError.value = "连不上 http://127.0.0.1:8000，请先启动 FastAPI";
  }
  try {
    const listed = await listAnalysisSessions();
    if (!listed.length) {
      await openNewChat();
    } else {
      sessions.value = listed.map((item) => ({ id: item.id, title: sessionTitle(item.title), messages: [] }));
      await openSession(listed[0].id);
    }
  } catch (error) {
    chatError.value = error instanceof Error ? error.message : "历史会话加载失败";
  }
});
</script>

<template>
  <el-container class="app">
    <AppSidebar
      :sessions="sessions"
      :current-id="currentId"
      @new-chat="openNewChat"
      @open-session="openSession"
      @remove-session="removeSession"
    />

    <el-main>
      <div class="title">商品运营资料分析智能 Agent</div>
      <el-divider />
      <el-alert v-if="ready === false" :title="healthError" type="error" show-icon :closable="false" />

      <ChatThread
        ref="threadRef"
        :session-id="currentId"
        :title="current?.title || '分析报告'"
        :messages="current?.messages || []"
        :sending="sending"
        :error="chatError"
        @send="send"
        @stop="stopChat"
      />
    </el-main>
  </el-container>
</template>
