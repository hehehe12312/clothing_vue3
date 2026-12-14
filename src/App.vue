<script setup>
import { computed, nextTick, onMounted, onUnmounted, reactive, ref } from "vue";
import { createAfterSalesRulesDocument, createSession, deleteSession, describeImage, fetchHealth, fetchSession, listSessions, saveRulesDocument, saveSessionMessages, streamChat } from "./api";
import { GREETING, titleFrom } from "./sessions";
import AppSidebar from "./components/AppSidebar.vue";
import ChatThread from "./components/ChatThread.vue";
import KnowledgeSearch from "./components/KnowledgeSearch.vue";
import KnowledgeUpload from "./components/KnowledgeUpload.vue";

const tab = ref("chat");
const ready = ref(null);
const healthError = ref("");
const sessions = ref([]);
const currentId = ref("");
const sending = ref(false);
const chatError = ref("");
const threadRef = ref(null);
let activeChat = null;

const afterSalesRuleWords = ["退换", "退货", "换货", "七天无理由", "售后规则", "质保"];

const current = computed(() => sessions.value.find((item) => item.session_id === currentId.value));

function asksAfterSalesRules(text) {
  return afterSalesRuleWords.some((word) => text.includes(word));
}

function chatHistory(messages) {
  return messages
    .filter((message) => message.content || message.imageUrl)
    .map((message) => {
      const item = { role: message.role, content: message.content || "" };
      if (message.imageUrl) item.imageUrl = message.imageUrl;
      if (message.imageDescription) item.imageDescription = message.imageDescription;
      if (message.rulesDocument) item.rulesDocument = message.rulesDocument;
      return item;
    });
}

function stopChat() {
  activeChat?.abort();
}

function rememberSession(data) {
  return {
    session_id: data.session_id,
    title: data.title,
    messages: data.messages || [],
  };
}

async function openNewChat() {
  const data = await createSession("default", [{ role: "assistant", content: GREETING }]);
  const session = rememberSession(data);
  sessions.value.unshift(session);
  currentId.value = session.session_id;
  tab.value = "chat";
  chatError.value = "";
}

async function keepRulesDocument(sessionId, message, messageIndex) {
  if (!message?.rulesDocument || !message.content || messageIndex < 0) return;
  try {
    await saveRulesDocument(sessionId, message.content, message.rulesDocument, messageIndex);
  } catch (error) {
    message.rulesStatus = "error";
    message.rulesError = error instanceof Error ? error.message : "售后退换说明保存失败";
  }
}

function restoreMissingRules(session) {
  session.messages.forEach((message, index) => {
    if (message.role !== "assistant" || message.rulesDocument || !message.content) return;
    const previous = session.messages[index - 1];
    if (!previous || previous.role !== "user" || !asksAfterSalesRules(previous.content)) return;
    message.rulesStatus = "loading";
    message.rulesError = "";
    createAfterSalesRulesDocument(previous.content)
      .then((document) => {
        message.rulesDocument = document;
        message.rulesStatus = "ready";
        return keepRulesDocument(session.session_id, message, index);
      })
      .catch((error) => {
        if (error?.name === "AbortError") return;
        message.rulesStatus = "error";
        message.rulesError = error instanceof Error ? error.message : "售后退换说明生成失败";
      });
  });
}

async function openSession(sessionId) {
  currentId.value = sessionId;
  tab.value = "chat";
  const data = await fetchSession(sessionId);
  const session = sessions.value.find((item) => item.session_id === sessionId);
  if (session) {
    session.title = data.title;
    session.messages = data.messages;
    restoreMissingRules(session);
  }
  await nextTick();
  threadRef.value?.pinToBottom();
}

async function removeSession(sessionId) {
  await deleteSession(sessionId);
  sessions.value = sessions.value.filter((item) => item.session_id !== sessionId);
  if (!sessions.value.length) {
    await openNewChat();
    return;
  }
  if (!sessions.value.some((item) => item.session_id === currentId.value)) {
    await openSession(sessions.value[0].session_id);
  }
}

async function send(payload) {
  const text = typeof payload === "string" ? payload.trim() : (payload?.text || "").trim();
  const file = typeof payload === "string" ? null : payload?.file || null;
  const session = current.value;
  if ((!text && !file) || !session) return;

  activeChat?.abort();
  const controller = new AbortController();
  activeChat = controller;

  chatError.value = "";
  sending.value = true;
  let imageUrl = "";
  let imageDescription = "";
  if (file) {
    try {
      const described = await describeImage(file, text, controller.signal);
      if (controller.signal.aborted) {
        if (activeChat === controller) {
          activeChat = null;
          sending.value = false;
        }
        return;
      }
      imageUrl = described.image_url;
      imageDescription = described.description;
    } catch (error) {
      if (controller.signal.aborted || error?.name === "AbortError") {
        if (activeChat === controller) {
          activeChat = null;
          sending.value = false;
        }
        return;
      }
      chatError.value = error instanceof Error ? error.message : "图片识别失败";
      if (activeChat === controller) {
        activeChat = null;
        sending.value = false;
      }
      return;
    }
  }

  const userMessage = { role: "user", content: text };
  if (imageUrl) {
    userMessage.imageUrl = imageUrl;
    userMessage.imageDescription = imageDescription;
  }
  session.messages.push(userMessage);
  if (session.title === "新对话") session.title = text ? titleFrom(text) : "图片";
  if (!text) {
    session.messages.push({ role: "assistant", content: imageDescription });
    threadRef.value?.pinToBottom();
    try {
      await saveSessionMessages(session.session_id, chatHistory(session.messages));
    } catch (error) {
      if (!controller.signal.aborted) {
        chatError.value = error instanceof Error ? error.message : "图片消息保存失败";
      }
    } finally {
      if (activeChat === controller) {
        activeChat = null;
        sending.value = false;
      }
    }
    return;
  }

  const history = chatHistory(session.messages);
  const reply = reactive({
    role: "assistant",
    content: "",
    rulesStatus: asksAfterSalesRules(text) ? "loading" : "",
    rulesDocument: null,
    rulesError: "",
  });
  session.messages.push(reply);
  sending.value = true;
  threadRef.value?.pinToBottom();
  const rulesTask = reply.rulesStatus
    ? createAfterSalesRulesDocument(text, controller.signal)
        .then((document) => {
          if (controller.signal.aborted) return;
          reply.rulesDocument = document;
          reply.rulesStatus = "ready";
        })
        .catch((error) => {
          if (controller.signal.aborted || error?.name === "AbortError") return;
          reply.rulesStatus = "error";
          reply.rulesError = error instanceof Error ? error.message : "售后退换说明生成失败";
        })
    : null;
  try {
    const full = await streamChat(history, "default", session.session_id, (textSoFar) => {
      if (controller.signal.aborted) return;
      reply.content = textSoFar;
    }, controller.signal);
    if (controller.signal.aborted) return;
    if (!full.trim()) reply.content = "抱歉，这次没有生成出回复，请再发一次。";
  } catch (error) {
    if (controller.signal.aborted || error?.name === "AbortError") return;
    chatError.value = error instanceof Error ? error.message : "发送失败";
  } finally {
    if (rulesTask) await rulesTask;
    if (!controller.signal.aborted && reply.rulesDocument && reply.content) {
      await keepRulesDocument(session.session_id, reply, session.messages.indexOf(reply));
    }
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
    healthError.value = data.ready ? "" : data.error || "客服还没有组装完成";
  } catch {
    ready.value = false;
    healthError.value = "连不上 http://127.0.0.1:8000，请先启动 FastAPI";
  }
  try {
    const listed = await listSessions();
    if (!listed.length) {
      await openNewChat();
    } else {
      sessions.value = listed.map((item) => ({ ...item, messages: [] }));
      await openSession(listed[0].session_id);
    }
  } catch (error) {
    chatError.value = error instanceof Error ? error.message : "会话加载失败";
  }
});
</script>

<template>
  <el-container class="app">
    <AppSidebar
      :sessions="sessions"
      :current-id="currentId"
      :tab="tab"
      @new-chat="openNewChat"
      @open-session="openSession"
      @remove-session="removeSession"
    />

    <el-main>
      <div class="title">户外运动店铺智能客服</div>
      <el-divider />
      <el-alert v-if="ready === false" :title="healthError" type="error" show-icon :closable="false" />

      <ChatThread
        v-if="tab === 'chat'"
        ref="threadRef"
        :session-id="currentId"
        :messages="current?.messages || []"
        :sending="sending"
        :error="chatError"
        @send="send"
        @stop="stopChat"
        @update:error="chatError = $event"
      />
      <KnowledgeUpload v-else-if="tab === 'upload'" />
      <KnowledgeSearch v-else />
    </el-main>
  </el-container>
</template>
