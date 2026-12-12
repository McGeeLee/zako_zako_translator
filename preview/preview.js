const form = document.querySelector("#translate");
const source = document.querySelector("#source");
const result = document.querySelector("#result");
const status = document.querySelector("#status");
const start = document.querySelector("#submit");
const cancel = document.querySelector("#cancel");
let pending;

async function readStream(stream) {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let text = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) throw new Error("模拟响应提前结束。");
      buffer += decoder.decode(value, { stream: true });
      let separator;
      while ((separator = /\r?\n\r?\n/.exec(buffer)) !== null) {
        const event = buffer.slice(0, separator.index);
        buffer = buffer.slice(separator.index + separator[0].length);
        const data = event.split(/\r?\n/).filter((line) => line.startsWith("data:"))
          .map((line) => line.slice(5).trimStart()).join("\n");
        if (data === "[DONE]") return text;
        if (data) {
          text += JSON.parse(data).choices?.[0]?.delta?.content ?? "";
          result.textContent = text;
        }
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (pending) return;
  const controller = new AbortController();
  pending = controller;
  start.disabled = true;
  cancel.disabled = false;
  result.textContent = "";
  status.textContent = "正在等待模拟响应。";
  try {
    const response = await fetch("/v1/translate", {
      method: "POST",
      headers: { Accept: "text/event-stream", "Content-Type": "application/json" },
      body: JSON.stringify({ text: source.value, stream: true }),
      signal: controller.signal,
    });
    if (response.status === 429) throw new Error("今日预览额度已用完。");
    if (!response.ok || response.headers.get("X-Zako-Preview") !== "synthetic" ||
        !response.headers.get("Content-Type")?.includes("text/event-stream") || !response.body) {
      throw new Error("无法连接模拟预览服务。");
    }
    result.textContent = await readStream(response.body);
    status.textContent = "模拟响应完成。";
  } catch (error) {
    status.textContent = controller.signal.aborted ? "已取消转换。" : error.message;
  } finally {
    pending = undefined;
    start.disabled = false;
    cancel.disabled = true;
  }
});

cancel.addEventListener("click", () => pending?.abort());
