const apiUrl = document.querySelector('meta[name="api-url"]').content;
const source = document.getElementById('source'); const output = document.getElementById('output'); const address = document.getElementById('address'); const style = document.getElementById('style'); const intensity = document.getElementById('intensity'); const level = document.getElementById('level'); const toast = document.getElementById('toast'); const convertButton = document.getElementById('convert');
const streamIdleTimeoutMs = 70000;
let activeController = null;
let requestVersion = 0;
intensity.addEventListener('input', () => level.textContent = intensity.value + '/3');
function setBusy(isBusy) {
  convertButton.disabled = isBusy;
  convertButton.textContent = isBusy ? '正在调教语气…' : '开始转换 ♡';
  output.setAttribute('aria-busy', String(isBusy));
}
function cancelPendingRequest() {
  requestVersion += 1;
  activeController?.abort();
  activeController = null;
  setBusy(false);
}
function createSseParser(onEvent) {
  let lineBuffer = '';
  let pendingCarriageReturn = false;
  let dataLines = [];

  function dispatch() {
    if (dataLines.length === 0) return;
    const data = dataLines.join('\n');
    dataLines = [];
    onEvent(data);
  }

  function processLine(line) {
    if (line === '') {
      dispatch();
      return;
    }
    if (line.startsWith(':')) return;

    const colonIndex = line.indexOf(':');
    const field = colonIndex === -1 ? line : line.slice(0, colonIndex);
    if (field !== 'data') return;

    let value = colonIndex === -1 ? '' : line.slice(colonIndex + 1);
    if (value.startsWith(' ')) value = value.slice(1);
    dataLines.push(value);
  }

  return {
    feed(text) {
      for (const character of text) {
        if (pendingCarriageReturn) {
          pendingCarriageReturn = false;
          processLine(lineBuffer);
          lineBuffer = '';
          if (character === '\n') continue;
        }

        if (character === '\r') {
          pendingCarriageReturn = true;
        } else if (character === '\n') {
          processLine(lineBuffer);
          lineBuffer = '';
        } else {
          lineBuffer += character;
        }
      }
    },
    end() {
      if (pendingCarriageReturn) {
        pendingCarriageReturn = false;
        processLine(lineBuffer);
        lineBuffer = '';
      } else if (lineBuffer.length > 0) {
        processLine(lineBuffer);
        lineBuffer = '';
      }
      dispatch();
    }
  };
}
async function getResponseError(response) {
  let text = '';
  try { text = await response.text(); } catch { /* 使用下面的通用错误 */ }
  if (text) {
    try {
      const payload = JSON.parse(text);
      if (typeof payload?.error?.message === 'string') return payload.error.message;
    } catch { /* 响应不是 JSON */ }
  }
  return `请求失败（HTTP ${response.status}）`;
}
async function parseFallbackResponse(response) {
  let payload;
  try {
    payload = JSON.parse(await response.text());
  } catch {
    throw new Error('API 返回了无法识别的响应。');
  }
  const result =
    typeof payload?.result === 'string'
      ? payload.result
      : payload?.choices?.[0]?.message?.content;
  if (typeof result !== 'string' || !result.trim()) {
    throw new Error('API 没有返回有效的转换结果。');
  }
  return result;
}
async function requestTranslation() {
  const text = source.value.trim();
  if (!text) {
    output.textContent = '先输入一句话嘛，笨蛋～';
    output.className = 'output empty';
    toast.textContent = '';
    source.focus();
    return;
  }

  setBusy(true);
  output.className = 'output empty';
  output.textContent = '正在拜托 DeepSeek 调整语气…';
  toast.textContent = '';

  const version = ++requestVersion;
  const controller = new AbortController();
  activeController = controller;
  let didTimeout = false;
  let timeoutHandle = null;
  const absoluteTimeoutHandle = setTimeout(() => {
    didTimeout = true;
    controller.abort();
  }, 130000);
  const resetIdleTimeout = () => {
    clearTimeout(timeoutHandle);
    timeoutHandle = setTimeout(() => {
      didTimeout = true;
      controller.abort();
    }, streamIdleTimeoutMs);
  };
  resetIdleTimeout();

  try {
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Accept': 'text/event-stream',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        text,
        address: address.value,
        style: style.value,
        intensity: Number(intensity.value),
        stream: true
      }),
      signal: controller.signal
    });
    resetIdleTimeout();
    if (version !== requestVersion) return;

    if (!response.ok) {
      throw new Error(await getResponseError(response));
    }

    const contentType = response.headers.get('Content-Type') || '';
    if (!contentType.toLowerCase().includes('text/event-stream')) {
      const fallbackResult = await parseFallbackResponse(response);
      if (version !== requestVersion) return;
      output.className = 'output';
      output.textContent = fallbackResult;
      toast.textContent = '已由 DeepSeek 生成';
      return;
    }
    if (!response.body) throw new Error('API 没有返回可读取的流。');

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let result = '';
    let sawDone = false;
    const parser = createSseParser((data) => {
      if (sawDone || !data.trim()) return;
      if (data.trim() === '[DONE]') {
        sawDone = true;
        clearTimeout(timeoutHandle);
        return;
      }

      let payload;
      try {
        payload = JSON.parse(data);
      } catch {
        throw new Error('API 返回了损坏的流式数据。');
      }
      if (typeof payload?.error?.message === 'string') {
        throw new Error(payload.error.message);
      }

      const content = payload?.choices?.[0]?.delta?.content;
      if (typeof content !== 'string' || content.length === 0) return;
      result += content;
      output.className = 'output';
      output.textContent = result;
    });

    try {
      while (!sawDone) {
        const { done, value } = await reader.read();
        if (version !== requestVersion) {
          await reader.cancel();
          return;
        }
        if (done) {
          parser.feed(decoder.decode());
          parser.end();
          break;
        }
        resetIdleTimeout();
        parser.feed(decoder.decode(value, { stream: true }));
      }
      if (sawDone) {
        try { await reader.cancel(); } catch { /* DONE 已确认，清理失败不影响结果 */ }
      }
    } finally {
      reader.releaseLock();
    }

    if (!sawDone) throw new Error('流式响应意外中断，请重试。');
    if (!result.trim()) throw new Error('API 没有返回有效的转换结果。');
    output.className = 'output';
    output.textContent = result;
    toast.textContent = '已由 DeepSeek 生成';
  } catch (error) {
    if (version !== requestVersion) return;
    controller.abort();
    const networkFailed = error instanceof TypeError;
    const message = error instanceof Error ? error.message : '生成失败，请稍后重试。';
    output.className = 'output error';
    output.textContent = didTimeout ? '模型响应超时，请再试一次。' : (networkFailed ? '无法连接 API，请检查网络后重试。' : message);
    toast.textContent = '生成失败';
  } finally {
    clearTimeout(timeoutHandle);
    clearTimeout(absoluteTimeoutHandle);
    if (version === requestVersion) {
      activeController = null;
      setBusy(false);
    }
  }
}

convertButton.addEventListener('click', () => { void requestTranslation(); });
document.getElementById('clear').addEventListener('click', () => { cancelPendingRequest(); source.value=''; output.textContent='点击“开始转换”，让普通话变得有一点点欠揍～'; output.className='output empty'; toast.textContent=''; source.focus(); });
document.getElementById('copy').addEventListener('click', () => { void (async () => { const text=output.classList.contains('empty') || output.classList.contains('error') ? '' : output.textContent; if(!text) return; try { await navigator.clipboard.writeText(text); toast.textContent='已复制到剪贴板'; } catch { toast.textContent='复制失败，请手动选择文本'; } })(); });
document.querySelectorAll('.sample').forEach(btn => btn.addEventListener('click', () => { cancelPendingRequest(); source.value=btn.dataset.text; output.textContent='点击“开始转换”，让普通话变得有一点点欠揍～'; output.className='output empty'; toast.textContent=''; source.focus(); }));
