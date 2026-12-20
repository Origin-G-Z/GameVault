// 推理强度：DeepSeek V4 默认开启思考，必须显式传 reasoning_effort:"none" 才是关闭
export const REASONING_LEVELS = [
  { v: 'none', label: '关闭（推荐，最快）' },
  { v: 'low', label: '低' },
  { v: 'medium', label: '中' },
  { v: 'high', label: '高' }
];

// DeepSeek 当前可用模型（2026）：deepseek-flash 快、deepseek-v4-pro 强
export const DEFAULT_MODEL = 'deepseek-flash';
// 各服务商的模型清单（只让用户下拉选择，不手输）
export const PROVIDERS = [
  {
    key: 'deepseek',
    name: 'DeepSeek',
    match: /deepseek\.com/i,
    base: 'https://api.deepseek.com',
    models: ['deepseek-flash', 'deepseek-v4-pro']
  },
  {
    key: 'siliconflow',
    name: '硅基流动',
    match: /siliconflow\.cn/i,
    base: 'https://api.siliconflow.cn/v1',
    models: [
      'Qwen/Qwen2.5-7B-Instruct',
      'Qwen/Qwen2.5-72B-Instruct',
      'deepseek-ai/DeepSeek-V3',
      'THUDM/glm-4-9b-chat'
    ]
  },
  {
    key: 'openrouter',
    name: 'OpenRouter',
    match: /openrouter\.ai/i,
    base: 'https://openrouter.ai/api/v1',
    models: [
      'openrouter/free',
      'google/gemma-4-26b-a4b-it:free',
      'inclusionai/ling-3.2-flash:free',
      'baidu/ernie-5.5-flash-preview:free'
    ]
  }
];

export function providerFor(base) {
  var b = String(base || '');
  for (var i = 0; i < PROVIDERS.length; i++) {
    if (PROVIDERS[i].match.test(b)) return PROVIDERS[i];
  }
  return null;
}
export const PRESETS = {
  deepseek: { base: 'https://api.deepseek.com', model: DEFAULT_MODEL },
  siliconflow: { base: 'https://api.siliconflow.cn/v1', model: 'Qwen/Qwen2.5-7B-Instruct' },
  openrouter: { base: 'https://openrouter.ai/api/v1', model: 'openrouter/free' }
};

export function readPreference(key) {
  try { return localStorage.getItem(key); }
  catch (e) { return null; }
}

export function aiConf() {
  // Key 优先取「记住」的 localStorage，其次取仅本次会话的 sessionStorage
  var key = '';
  try { key = localStorage.getItem('gv_ai_key') || sessionStorage.getItem('gv_ai_key') || ''; } catch (e) { key = ''; }

  var base = readPreference('gv_ai_base') || 'https://api.deepseek.com';
  var web = readPreference('gv_ai_web') !== '0';
  // 联网工具只支持 DeepSeek 的 deepseek-flash；其他服务商/模型自动关闭
  web = web && /deepseek\.com/i.test(base);

  var model = readPreference('gv_ai_model') || DEFAULT_MODEL;
  if (web && model !== 'deepseek-flash') model = 'deepseek-flash';

  return {
    key: key,
    base: base,
    model: model,
    reasoning: readPreference('gv_ai_reasoning') || 'none',
    web: web
  };
}

export function reasoningLabel(v) {
  for (var i = 0; i < REASONING_LEVELS.length; i++) {
    if (REASONING_LEVELS[i].v === v) return REASONING_LEVELS[i].label.replace(/（.*$/, '');
  }
  return v;
}

function requestCompletion(conf, msgs, useReasoning, timeoutMs) {
  var ctrl = window.AbortController ? new AbortController() : null;
  var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, timeoutMs || 25000) : null;

  var body = {
    model: conf.model,
    messages: msgs,
    temperature: 0.6,
    max_tokens: 800,
    stream: false
  };
  // 只有用户显式选择了等级才传；DeepSeek 需要 "none" 来关闭思考
  if (useReasoning && conf.reasoning) body.reasoning_effort = conf.reasoning;

  // 联网搜索：服务端工具，只有 deepseek-flash 支持（v4-pro 会返回 400）
  var webOn = !!conf.web && conf.model === 'deepseek-flash';
  if (webOn) {
    body.tools = [
      { type: 'deepseek_web_search', name: 'deepseek_web_search' },
      { type: 'deepseek_read_url', name: 'deepseek_read_url' }
    ];
  }

  return fetch(conf.base.replace(/\/+$/, '') + '/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + conf.key
    },
    body: JSON.stringify(body),
    signal: ctrl ? ctrl.signal : undefined
  }).then(function (res) {
    return res.text().then(function (raw) {
      if (!res.ok) {
        var detail = raw;
        try {
          var j = JSON.parse(raw);
          detail = (j.error && (j.error.message || j.error)) || j.message || raw;
        } catch (e) { /* 非 JSON 错误体，直接用原文 */ }
        detail = String(detail || '').replace(/\s+/g, ' ').slice(0, 200);

        var err = new Error('HTTP ' + res.status + (detail ? '：' + detail : ''));
        err.status = res.status;
        err.detail = detail;

        // 有些模型不接受 reasoning_effort，报 400 时去掉重试一次
        var low = String(detail).toLowerCase();
        err.retryWithoutReasoning = res.status === 400 &&
          (low.indexOf('reasoning') >= 0 || low.indexOf('unknown') >= 0 ||
           low.indexOf('unsupported') >= 0 || low.indexOf('invalid') >= 0);

        // 模型名不受支持时，DeepSeek 会在报错里列出可用模型，解析出来用于自动重试
        var modelMatch = detail.match(/supported API model names are\s+(.+?)(?:,\s*but|\.\s|$)/i);
        if (res.status === 400 && modelMatch) {
          err.modelChoices = modelMatch[1]
            .split(/,|\band\b/i)
            .map(function (s) { return s.trim().replace(/^['"`]|['"`]$/g, ''); })
            .filter(Boolean);
        }

        // 联网工具只在 deepseek-flash 上可用，报错里会提示改用 flash
        if (res.status === 400 && /use deepseek-flash instead/i.test(detail)) {
          err.webModelFallback = 'deepseek-flash';
        }

        throw err;
      }
      return JSON.parse(raw);
    });
  }).then(function (json) {
    var msg = json && json.choices && json.choices[0] && json.choices[0].message;
    var txt = msg && (msg.content || msg.reasoning_content);
    if (!txt) throw new Error('空响应（模型没有返回内容）');

    // 联网搜索的引用：message.annotations[].url_citation
    var citations = [];
    (msg.annotations || []).forEach(function (a) {
      var c = a && a.url_citation;
      if (c && c.url) citations.push({ url: c.url, title: c.title || c.url });
    });

    var su = (json.usage && json.usage.server_tool_use) || {};
    var searched = (Number(su.tool_search) || 0) + (Number(su.tool_fetch) || 0) +
      (Number(su.tool_image_search) || 0) > 0;

    return { text: String(txt).trim(), citations: citations, searched: searched };
  }).finally(function () {
    if (timer) clearTimeout(timer);
  });
}

// 统一完成一次调用：自动处理「模型名不可用」和「不支持 reasoning_effort」两种 400
// 返回 { text, model, notes:[自动修正说明] }
export function complete(conf, msgs, state) {
  state = state || {
    notes: [],
    model: conf.model,
    useReasoning: true,
    modelTried: false,
    reasoningTried: false,
    webModelTried: false
  };

  return requestCompletion(conf, msgs, state.useReasoning).catch(function (err) {
    // 1) 模型名填错：用报错里给出的可用模型重试
    if (err && err.modelChoices && err.modelChoices.length && !state.modelTried) {
      var next = err.modelChoices.filter(function (m) { return m && m !== conf.model; })[0];
      if (next) {
        state.modelTried = true;
        state.model = next;
        state.notes.push('模型名「' + conf.model + '」不可用，已自动改用「' + next + '」');

        return complete(Object.assign({}, conf, { model: next }), msgs, state);
      }
    }

    // 2) 联网工具只在 deepseek-flash 可用：自动切模型重试
    if (err && err.webModelFallback && !state.webModelTried) {
      state.webModelTried = true;
      state.model = err.webModelFallback;
      state.notes.push('联网搜索需要「' + err.webModelFallback + '」，已自动切换模型');

      return complete(Object.assign({}, conf, { model: err.webModelFallback }), msgs, state);
    }

    // 3) 推理参数不被支持：去掉 reasoning_effort 重试
    if (err && err.retryWithoutReasoning && !state.reasoningTried) {
      state.reasoningTried = true;
      state.useReasoning = false;
      state.notes.push('该模型不支持 reasoning_effort，已自动省略');
      return complete(conf, msgs, state);
    }

    throw err;
  }).then(function (res) {
    // 递归重试时内层已经返回了 { text, ... }，这里补上状态信息
    if (res && typeof res === 'object' && typeof res.text === 'string') {
      return {
        text: res.text,
        citations: res.citations || [],
        searched: !!res.searched,
        model: state.model,
        notes: state.notes
      };
    }
    return { text: res, citations: [], searched: false, model: state.model, notes: state.notes };
  });
}

// 设置里的「测试连接」：发一条极短请求，验证 Key / 地址 / 模型 / 推理参数
export function testConnection(conf) {
  var msgs = [{ role: 'user', content: '只回复两个字：OK' }];
  return complete(conf, msgs).then(function (res) {
    return res;
  });
}
export function persistConf(conf, remember) {
  try {
    // 浏览器禁止存储时，在写入会话 Key 前退出。
    localStorage.removeItem('gv_ai_key');
    sessionStorage.removeItem('gv_ai_key');
    localStorage.setItem('gv_ai_base', conf.base);
    localStorage.setItem('gv_ai_model', conf.model);
    localStorage.setItem('gv_ai_reasoning', conf.reasoning);
    localStorage.setItem('gv_ai_web', conf.web ? '1' : '0');
    if (conf.key) {
      const store = remember ? localStorage : sessionStorage;
      store.setItem('gv_ai_key', conf.key);
    }
  } catch (e) {
    return false;
  }
  return true;
}

// 把 HTTP 状态翻译成可操作的建议
export function explainError(err) {
  var m = String((err && err.message) || '');
  if (err && err.name === 'AbortError') return '请求超时：检查网络或接口地址是否可访问';
  if (/\b401\b/.test(m)) return '401 = Key 无效或已失效，请重新复制（不要带空格/换行）';
  if (/\b402\b/.test(m)) return '402 = 账户余额不足，需要先充值';
  if (/\b403\b/.test(m)) return '403 = 没有权限，确认 Key 属于该平台';
  if (/\b400\b/.test(m)) return '400 = 参数或模型不被支持，请在上方重新选择模型';
  if (/Failed to fetch|NetworkError/i.test(m)) return '网络请求失败：可能断网、代理拦截或跨域限制';
  return '';
}
