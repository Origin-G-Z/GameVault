// js/ai.js —— GameVault AI 问答助手
// 默认走「本地知识库」：从 registry / GAME_DB 里检索并组织答案，完全离线。
// 如果用户在设置里填了 API Key，则优先调用兼容 OpenAI 的大模型接口，失败自动回退本地。
//
// 首页、游戏库：问全库（推荐 / 统计 / 收藏 / 筛选）
// 详情页：问当前游戏（收费 / 平台 / 玩法 / 适合人群 / 值得买吗）

(function () {
  'use strict';

  var GAMES = window.GAMES || [];
  var DB = window.GAME_DB || {};
  if (!GAMES.length) return;

  var isDetail = /detail\.html$/i.test(location.pathname) && !!new URLSearchParams(location.search).get('id');
  var gameId = isDetail ? new URLSearchParams(location.search).get('id') : null;
  var meta = gameId ? GAMES.filter(function (g) { return g.id === gameId; })[0] : null;
  var data = gameId ? DB[gameId] : null;
  var scope = (isDetail && meta && data) ? 'game' : 'library';


  // 首页和游戏库无需正文即可显示。首次打开助手时再从本地脚本读取问答资料。
  var scriptUrl = document.currentScript.src;
  var articles;
  function loadArticles() {
    if (!articles) {
      articles = Promise.all(GAMES.filter(function (game) { return !DB[game.id]; }).map(function (game) {
        return new Promise(function (resolve) {
          var script = document.createElement('script');
          script.onload = script.onerror = function () { resolve(); };
          script.src = new URL(game.file, scriptUrl).href;
          document.head.appendChild(script);
        });
      }));
    }
    return articles;
  }

  // ================= 工具函数 =================
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function norm(s) {
    return String(s || '').toLowerCase()
      .replace(/[\s，。！？、,.!?：:；;·\-—_（）()\[\]【】"“”'’~～]/g, '');
  }

  function plain(s) {
    return String(s || '')
      .replace(/\*\*/g, '')
      .replace(/<[^>]+>/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function hasAny(text, words) {
    for (var i = 0; i < words.length; i++) {
      if (text.indexOf(words[i]) >= 0) return true;
    }
    return false;
  }

  function num(v, d) {
    var n = Number(v);
    return isFinite(n) ? n : (d || 0);
  }

  function fmtH(n) {
    n = Number(n) || 0;
    return Number.isInteger(n) ? String(n) : n.toFixed(1);
  }

  function totalHours() {
    return GAMES.reduce(function (s, g) { return s + num(g.hours); }, 0);
  }

  function byHoursDesc(a, b) { return num(b.hours) - num(a.hours); }
  function byRatingDesc(a, b) { return num(b.rating) - num(a.rating); }

  function gameLine(g) {
    return '**' + plain(g.title) + '** ★' + num(g.rating).toFixed(1) +
      ' · ' + fmtH(g.hours) + ' 小时 · ' + (g.platforms || []).join('/');
  }

  function topOf(arr, n) {
    return arr.slice(0, n || 3);
  }

  function listPlain(arr) {
    return arr.map(function (x, i) { return (i + 1) + '. ' + x; }).join('\n');
  }

  // 平台 / 类型全集
  var ALL_GENRES = [];
  var ALL_PLATFORMS = [];
  (function () {
    var seenG = {}, seenP = {};
    GAMES.forEach(function (g) {
      (g.genres || []).forEach(function (x) { if (!seenG[x]) { seenG[x] = 1; ALL_GENRES.push(x); } });
      (g.platforms || []).forEach(function (x) { if (!seenP[x]) { seenP[x] = 1; ALL_PLATFORMS.push(x); } });
    });
  })();

  // ================= 详情页：正文检索 =================
  // 每条 chunk 同时记录所属的 h2 章节（chapter）与 h3 小节（section），
  // 检索正文时优先按章节判断，避免「机制层面的争议」这类小节被误当成玩法内容。
  function buildChunks(d) {
    var chunks = [];
    var chapter = '';
    var section = '';
    (d.blocks || []).forEach(function (b) {
      if (!b) return;
      if (b.type === 'h2') {
        chapter = plain(b.text);
        section = '';
        return;
      }
      if (b.type === 'h3') {
        section = plain(b.text);
        return;
      }
      var push = function (text) {
        chunks.push({ chapter: chapter, section: section, text: plain(text) });
      };
      if (b.type === 'table') {
        (b.rows || []).forEach(function (r) { push(plain(r[0]) + '：' + plain(r[1])); });
        return;
      }
      if (b.type === 'ul' || b.type === 'ol') {
        (b.items || []).forEach(function (it) { push(it); });
        return;
      }
      if (b.type === 'callout') {
        push((b.title || '') + ' ' + (b.text || b.html || ''));
        return;
      }
      if (b.type === 'image' || b.type === 'hr' || b.type === 'links') return;
      if (b.text || b.html) push(b.text || b.html);
    });
    return chunks;
  }

  function tokensOf(q) {
    var s = norm(q);
    var out = [];
    var seen = {};
    for (var i = 0; i < s.length - 1; i++) {
      var t = s.substr(i, 2);
      if (!/[a-z0-9\u4e00-\u9fa5]{2}/.test(t)) continue;
      if (seen[t]) continue;
      seen[t] = 1;
      out.push(t);
    }
    return out;
  }

  function scoreChunks(chunks, toks) {
    return chunks.map(function (c) {
      var s = 0;
      toks.forEach(function (t) {
        if (c.text.indexOf(t) >= 0) s += 1;
        if ((c.section + ' ' + c.chapter).indexOf(t) >= 0) s += 1;
      });
      return { chunk: c, score: s };
    }).sort(function (a, b) { return b.score - a.score; });
  }

  function bestChunk(q, extraTerms) {
    var toks = tokensOf(q).concat(extraTerms || []);
    if (!toks.length) return null;
    var ranked = scoreChunks(buildChunks(data), toks).filter(function (r) { return r.score > 0; });
    return ranked.length ? ranked[0].chunk : null;
  }

  // 带权重的关键词检索：适合「新手 / 上手」这类口语问题
  function chunkByWeight(terms) {
    var best = null;
    buildChunks(data).forEach(function (c) {
      var s = 0;
      terms.forEach(function (w) {
        if (c.text.indexOf(w[0]) >= 0) s += w[1];
        if ((c.section + ' ' + c.chapter).indexOf(w[0]) >= 0) s += w[1];
      });
      if (s > 0 && (!best || s > best.s)) best = { c: c, s: s };
    });
    return best ? best.c : null;
  }

  function tableRows(d) {
    var rows = [];
    (d.blocks || []).forEach(function (b) {
      if (b && b.type === 'table') {
        (b.rows || []).forEach(function (r) {
          rows.push({ label: plain(r[0]), value: plain(r[1]) });
        });
      }
    });
    return rows;
  }

  function findRow(rows, words) {
    for (var i = 0; i < rows.length; i++) {
      for (var j = 0; j < words.length; j++) {
        if (rows[i].label.indexOf(words[j]) >= 0) return rows[i];
      }
    }
    return null;
  }

  // 按章节取段落：chapter 命中 keywords，且整段不属于 exclude 章节
  function sectionText(keywords, max, exclude) {
    var chunks = buildChunks(data);
    var out = [];
    for (var i = 0; i < chunks.length; i++) {
      var c = chunks[i];
      var where = c.chapter + ' ' + c.section;
      if (!hasAny(where, keywords)) continue;
      if (exclude && hasAny(where, exclude)) continue;
      if (c.text.length < 20) continue;
      out.push(c);
      if (out.length >= (max || 2)) break;
    }
    return out;
  }

  // ================= 本地问答：首页（全库） =================
  function libStats() {
    var favs = GV_FAVORITES.read();
    var favGames = GAMES.filter(function (g) { return favs.indexOf(g.id) >= 0; });
    return { favs: favs, favGames: favGames };
  }

  // 口语化说法 → 真实类型名
  var GENRE_ALIAS = [
    [['双人', '合作', '联机', '开黑', '朋友', '多人'], '合作'],
    [['恐怖', '吓人', '鬼', '惊悚'], '恐怖'],
    [['射击', '打枪', 'fps', '枪战', '开火'], '射击'],
    [['剧情', '故事', '叙事', '电影'], '剧情'],
    [['开车', '赛车', '竞速', '驾驶', '飙车'], '竞速'],
    [['生存', '建造', '种田', '养老', '盖房子'], '生存'],
    [['策略', '经营', '规划', '动脑'], '策略'],
    [['独立', '小游戏', '小众'], '独立'],
    [['硬核', '太难', '挑战', '受苦'], '硬核'],
    [['模拟', '驾驶舱', '开飞机'], '模拟'],
    [['体育', '足球', '篮球', '运动'], '体育'],
    [['动作', '打斗', '砍杀'], '动作']
  ];

  function intentGenre(n) {
    for (var i = 0; i < GENRE_ALIAS.length; i++) {
      if (hasAny(n, GENRE_ALIAS[i][0])) return GENRE_ALIAS[i][1];
    }
    return hitGenre(n);
  }

  function gameProfile(found) {
    var deep = DB[found.id];
    var rows = deep ? tableRows(deep) : [];
    var date = findRow(rows, ['发售']);
    var dev = findRow(rows, ['开发', '发行']);
    var plat = findRow(rows, ['平台']);
    var price = findRow(rows, ['收费', '价格']);
    var lines = [];
    if (date) lines.push('发售：' + date.value);
    if (dev) lines.push('开发 / 发行：' + dev.value);
    if (plat) lines.push('平台：' + plat.value);
    if (price) lines.push('收费：' + price.value);

    return {
      text: '关于《' + plain(found.title) + '》：\n' + gameLine(found) +
        (lines.length ? '\n\n' + lines.join('\n') : '') +
        '\n\n' + plain(found.desc),
      sources: ['registry.js', 'GAME_DB · 基础信息'],
      actions: [{ label: '打开详情页', type: 'open', id: found.id }],
      suggestions: ['这款适合新手吗', '还有类似的游戏吗']
    };
  }

  function answerLibrary(q) {
    var n = norm(q);

    // 1. 打招呼
    if (/^(你好|您好|hi|hello|嗨|在吗)/.test(n)) {
      return {
        text: '你好，我是 GameVault 的 AI 助手。\n我读过站内 **' + GAMES.length + ' 款游戏**的资料，可以帮你推荐、查数据、找收藏，甚至直接帮你筛选。',
        suggestions: ['推荐一款游戏', '我玩得最久的是哪款', '有哪些双人游戏', '随机抽一个']
      };
    }

    // 2. 随机抽
    if (hasAny(n, ['随机', '抽一', '抽个', '来一个', '随便来', '今天玩什么', '掷骰'])) {
      return {
        text: document.getElementById('content-section') ? '从当前列表里随机抽一款，看看高亮的游戏。' : '从游戏库里抽一款，翻动海报可以换一款。',
        sources: ['随机推荐 · 当前筛选结果'],
        actions: [{ label: '抽一个', type: 'lucky' }],
        suggestions: ['再抽一次', '换一批推荐']
      };
    }

    // 3. 收藏
    if (hasAny(n, ['收藏', '心头好', '我喜欢', 'fav'])) {
      var st = libStats();
      if (!st.favGames.length) {
        return {
          text: '你的收藏夹还是空的。\n在游戏卡片右上角点爱心，或者在详情页点「加入喜欢」，就能把游戏收进来。',
          suggestions: ['推荐一款游戏', '我玩得最久的是哪款']
        };
      }
      if (hasAny(n, ['评分', '最高', '最好'])) {
        var best = st.favGames.slice().sort(byRatingDesc);
        return {
          text: '你收藏的 ' + st.favGames.length + ' 款里，评分最高的是：\n' + listPlain(topOf(best, 3).map(gameLine)),
          sources: ['本地收藏 · gv_favorites'],
          actions: [{ label: '只看收藏', type: 'tab', value: 'fav' }],
          suggestions: ['随机抽一个', '收藏里哪款玩得最久']
        };
      }
      return {
        text: '你收藏了 **' + st.favGames.length + ' 款**游戏：\n' +
          listPlain(st.favGames.map(gameLine)) +
          '\n\n合计 ' + fmtH(st.favGames.reduce(function (s, g) { return s + num(g.hours); }, 0)) + ' 小时。',
        sources: ['本地收藏 · gv_favorites'],
        actions: [{ label: '只看收藏', type: 'tab', value: 'fav' }],
        suggestions: ['收藏里评分最高的是哪款', '随机抽一个']
      };
    }

    // 4. 具体游戏
    var found = findGame(n);
    if (found) return gameProfile(found);

    // 5. 平均
    if (hasAny(n, ['平均', '均值'])) {
      var avgR = GAMES.reduce(function (s, g) { return s + num(g.rating); }, 0) / GAMES.length;
      var avgH = totalHours() / GAMES.length;
      return {
        text: '31 款游戏平均每款 **' + avgH.toFixed(0) + ' 小时**，平均评分 **' + avgR.toFixed(2) + '**。\n' +
          '不过时长被《反恐精英2》一款拉高了：去掉它，其余 30 款平均只有 **' +
          ((totalHours() - num((GAMES.filter(function (g) { return g.id === 'cs2'; })[0] || {}).hours)) / (GAMES.length - 1)).toFixed(0) + ' 小时**。',
        sources: ['registry.js'],
        suggestions: ['我玩得最久的是哪款', '评分最高的是哪款']
      };
    }

    // 6. 时长排行
    if (hasAny(n, ['最长', '最久', '玩得最多', '时长', '小时', '总共玩'])) {
      var top = GAMES.slice().sort(byHoursDesc).slice(0, 5);
      var total = totalHours();
      return {
        text: '你一共在 **' + GAMES.length + ' 款**游戏里记录了 **' + fmtH(total) + ' 小时**。\n' +
          '玩得最久的 5 款：\n' + listPlain(top.map(gameLine)) +
          '\n\n光《' + plain(top[0].title) + '》一款就占了你总时长的 **' +
          (num(top[0].hours) / total * 100).toFixed(1) + '%**。',
        sources: ['registry.js · hours'],
        suggestions: ['平均每款玩多久', '评分最高的是哪款']
      };
    }

    // 7. 评分排行
    if (hasAny(n, ['评分', '分数', '最好', '最高分', '口碑', '好评'])) {
      var rt = GAMES.slice().sort(byRatingDesc).slice(0, 5);
      var avg = GAMES.reduce(function (s, g) { return s + num(g.rating); }, 0) / GAMES.length;
      return {
        text: '31 款的平均分是 **' + avg.toFixed(2) + '**。评分最高的 5 款：\n' + listPlain(rt.map(gameLine)),
        sources: ['registry.js · rating'],
        suggestions: ['有哪些射击游戏', '推荐一款适合新手的']
      };
    }

    // 8. 列出某个类型 / 平台
    var genre = intentGenre(n);
    var platform = hitPlatform(n);
    if ((genre || platform) && hasAny(n, ['有哪些', '有什么', '列出', '几款', '哪些', '都是'])) {
      var subset0 = GAMES.filter(function (g) {
        if (genre && (g.genres || []).indexOf(genre) < 0) return false;
        if (platform && (g.platforms || []).indexOf(platform) < 0) return false;
        return true;
      }).sort(byRatingDesc);
      if (!subset0.length) {
        return {
          text: '没有同时满足「' + (genre || '') + (platform || '') + '」的游戏。\n要不换个条件试试？',
          suggestions: ['有哪些合作游戏', '推荐一款游戏']
        };
      }
      return {
        text: '「' + (genre || '') + (platform ? ' · ' + platform : '') + '」相关的有 **' + subset0.length + ' 款**：\n' +
          listPlain(topOf(subset0, 6).map(gameLine)) +
          (subset0.length > 6 ? '\n…还有 ' + (subset0.length - 6) + ' 款' : ''),
        sources: ['registry.js · genres / platforms'],
        actions: genre
          ? [{ label: '只看' + genre + '游戏', type: 'filter', kind: 'genre', value: genre }]
          : [{ label: '只看 ' + platform, type: 'filter', kind: 'platform', value: platform }],
        suggestions: ['随机抽一个', '哪款评分最高']
      };
    }

    // 9. 推荐
    if (hasAny(n, ['推荐', '适合', '玩什么', '想玩', '无聊', '挑一', '来一'])) {
      return recommend(n);
    }

    // 10. 平台分布
    if (hasAny(n, ['平台', 'ps5', 'xbox', 'switch', 'ns2', 'pc', '在哪玩'])) {
      var pmap = {};
      GAMES.forEach(function (g) {
        (g.platforms || []).forEach(function (p) { pmap[p] = (pmap[p] || 0) + 1; });
      });
      var plist = Object.keys(pmap).sort(function (a, b) { return pmap[b] - pmap[a]; });
      return {
        text: '站内 ' + GAMES.length + ' 款游戏的平台分布：\n' +
          listPlain(plist.map(function (p) { return p + '：' + pmap[p] + ' 款'; })) +
          '\n\n（一款游戏可以同时登录多个平台，所以加起来大于 ' + GAMES.length + '）',
        sources: ['registry.js · platforms'],
        suggestions: ['有哪些 Switch 游戏', '推荐一款 PS5 游戏']
      };
    }

    // 11. 类型分布
    if (hasAny(n, ['类型', '题材', '分类', '几个类型'])) {
      var gmap = {};
      GAMES.forEach(function (g) {
        (g.genres || []).forEach(function (x) { gmap[x] = (gmap[x] || 0) + 1; });
      });
      var glist = Object.keys(gmap).sort(function (a, b) { return gmap[b] - gmap[a]; }).slice(0, 8);
      return {
        text: '站内一共出现 **' + Object.keys(gmap).length + ' 个类型标签**，最高频的是：\n' +
          listPlain(glist.map(function (x) { return x + '：' + gmap[x] + ' 款'; })),
        sources: ['registry.js · genres'],
        suggestions: ['推荐一款射击游戏', '有哪些合作游戏']
      };
    }

    // 12. 只看 / 筛选
    if (hasAny(n, ['只看', '筛选', '过滤']) && (genre || platform)) {
      var subset = GAMES.filter(function (g) {
        if (genre && (g.genres || []).indexOf(genre) < 0) return false;
        if (platform && (g.platforms || []).indexOf(platform) < 0) return false;
        return true;
      }).sort(byRatingDesc);
      return {
        text: '帮你筛出 **' + subset.length + ' 款**' +
          (genre ? '「' + genre + '」' : '') + (platform ? '「' + platform + '」' : '') + '游戏：\n' +
          listPlain(topOf(subset, 5).map(gameLine)) +
          (subset.length > 5 ? '\n…还有 ' + (subset.length - 5) + ' 款' : ''),
        sources: ['registry.js'],
        actions: [{ label: '只看这些', type: 'filter', kind: genre ? 'genre' : 'platform', value: genre || platform }],
        suggestions: ['随机抽一个', '哪款评分最高']
      };
    }

    // 13. 兜底
    return {
      text: '这个问题我还答不上来。我知道站里的 **31 款游戏**和它们的基础信息，你可以这样问：\n' +
        '· 推荐一款射击游戏\n· 我玩得最久的是哪款\n· 有哪些双人游戏\n· CS2 多少钱\n· 随机抽一个',
      suggestions: ['推荐一款游戏', '我玩得最久的是哪款', '有哪些双人游戏', '随机抽一个']
    };
  }

  function findGame(n) {
    var best = null;
    GAMES.forEach(function (g) {
      var keys = [norm(g.title), norm(g.en), norm(g.id)];
      keys.forEach(function (k) {
        if (k && (n.indexOf(k) >= 0 || k.indexOf(n) >= 0 && n.length >= 3)) {
          if (!best || k.length > best.len) best = { game: g, len: k.length };
        }
      });
    });
    return best ? best.game : null;
  }

  function hitGenre(n) {
    for (var i = 0; i < ALL_GENRES.length; i++) {
      if (n.indexOf(norm(ALL_GENRES[i])) >= 0) return ALL_GENRES[i];
    }
    return '';
  }

  function hitPlatform(n) {
    for (var i = 0; i < ALL_PLATFORMS.length; i++) {
      if (n.indexOf(norm(ALL_PLATFORMS[i])) >= 0) return ALL_PLATFORMS[i];
    }
    return '';
  }

  // 推荐：解析条件 → 打分排序 → 给出理由
  function recommend(n) {
    var genre = intentGenre(n);
    var platform = hitPlatform(n);
    var maxHours = null;

    if (hasAny(n, ['短', '几十小时', '下班', '碎片'])) maxHours = 25;
    if (hasAny(n, ['长', '耐玩', '几百小时'])) maxHours = 10000;

    var pool = GAMES.filter(function (g) {
      if (genre && (g.genres || []).indexOf(genre) < 0) return false;
      if (platform && (g.platforms || []).indexOf(platform) < 0) return false;
      if (maxHours !== null && num(g.hours) > maxHours) return false;
      return true;
    });

    // 新手向：在正文里找"上手 / 门槛"相关的游戏
    if (hasAny(n, ['新手', '上手', '萌新', '入门', '简单'])) {
      var terms = ['新手', '上手', '入门', '门槛', '容易', '适合'];
      var scored = GAMES.map(function (g) {
        var d = DB[g.id];
        if (!d) return null;
        var text = buildChunks(d).map(function (c) { return c.text; }).join(' ');
        var s = 0;
        terms.forEach(function (t) { if (text.indexOf(t) >= 0) s += 1; });
        return s > 0 ? { g: g, s: s } : null;
      }).filter(Boolean).sort(function (a, b) { return b.s - a.s || num(b.g.rating) - num(a.g.rating); });

      if (scored.length) {
        return {
          text: '从正文里找了几款对新手比较友好的：\n' +
            listPlain(topOf(scored, 3).map(function (x) { return gameLine(x.g); })) +
            '\n\n它们的内容里都提到「上手 / 入门」相关说明，可以点开详情页看具体段落。',
          sources: ['registry.js', 'GAME_DB · 正文检索'],
          suggestions: ['打开第一款', '还有别的吗']
        };
      }
    }

    if (!pool.length) {
      return {
        text: '没有同时满足这些条件的游戏。\n要不放宽一点？比如去掉平台限制，或者换个类型。',
        suggestions: ['推荐一款游戏', '有哪些合作游戏']
      };
    }

    var picks = pool.sort(byRatingDesc).slice(0, 3);
    var cond = genre ? '「' + genre + '」' : (platform ? '「' + platform + '」' : '全库');
    var text = '从' + cond + '里挑了 3 款评分最高的：\n' + listPlain(picks.map(gameLine)) +
      '\n\n' + plain(picks[0].desc);
    return {
      text: text,
      sources: ['registry.js · ' + cond.replace(/[「」]/g, '')],
      actions: genre ? [{ label: '只看' + genre + '游戏', type: 'filter', kind: 'genre', value: genre }]
        : [{ label: '随机抽一个', type: 'lucky' }],
      suggestions: ['随机抽一个', '这些游戏我玩了多久']
    };
  }

  // ================= 本地问答：详情页（单游戏） =================
  function answerGame(q) {
    var n = norm(q);
    var title = plain(meta.title);
    var rows = tableRows(data);

    if (/^(你好|您好|hi|hello|嗨|在吗)/.test(n)) {
      return {
        text: '你好，我在看《' + title + '》这一页。\n可以问我：多少钱、什么时候发售、适合新手吗、核心玩法、值不值得玩。',
        suggestions: ['多少钱', '适合新手吗', '核心玩法是什么', '值得买吗']
      };
    }

    // 值不值得 / 口碑总结（放在价格之前，避免「值得买吗」被当成问价格）
    if (hasAny(n, ['值得', '买吗', '推荐吗', '好不好', '怎么样', '总结', '评价', '口碑'])) {
      var summary = sectionText(['总结'], 2);
      if (!summary.length) summary = sectionText(['口碑', '评价'], 2, ['争议']);
      if (summary.length) {
        return {
          text: '结合正文的总结：\n「' + clip(summary[0].text, 180) + '」' +
            (summary[1] ? '\n\n「' + clip(summary[1].text, 120) + '」' : '') +
            '\n\n我的评分：**' + num(meta.rating).toFixed(1) + '**，记录了 **' + fmtH(meta.hours) + ' 小时**。',
          sources: [summary[0].section || summary[0].chapter || '正文'],
          suggestions: ['多少钱', '适合新手吗']
        };
      }
      return {
        text: '我的评分是 **' + num(meta.rating).toFixed(1) + '**，玩了 **' + fmtH(meta.hours) + ' 小时**。\n' + plain(meta.desc),
        sources: ['registry.js'],
        suggestions: ['核心玩法是什么', '多少钱']
      };
    }

    // 字段型问题：直接查基础信息表
    var fields = [
      { keys: ['多少钱', '价格', '收费', '免费', '贵', '售价', '买断'], row: ['收费', '价格'] },
      { keys: ['发售', '什么时候', '日期', '哪年', '上线'], row: ['发售'] },
      { keys: ['开发', '谁做', '厂商', '公司', '工作室', '发行'], row: ['开发', '发行'] },
      { keys: ['平台', '在哪', '能玩', 'ps5', 'pc', 'switch', 'xbox'], row: ['平台'] },
      { keys: ['引擎', '技术'], row: ['引擎'] },
      { keys: ['在线', '人数', '热度', '火'], row: ['在线'] },
      { keys: ['tga', '奖项', '奖'], row: ['tga', '奖'] }
    ];
    for (var i = 0; i < fields.length; i++) {
      if (hasAny(n, fields[i].keys)) {
        var row = findRow(rows, fields[i].row);
        if (row) {
          return {
            text: '《' + title + '》的**' + row.label + '**：' + row.value +
              '\n\n（我在我的记录里玩了 **' + fmtH(meta.hours) + ' 小时**，评分 **' + num(meta.rating).toFixed(1) + '**。）',
            sources: ['基础信息速览'],
            suggestions: ['适合新手吗', '核心玩法是什么', '值得买吗']
          };
        }
      }
    }

    // 适合 / 新手 / 难度
    if (hasAny(n, ['新手', '上手', '适合', '入门', '难', '门槛', '劝退'])) {
      var c1 = chunkByWeight([
        ['新手', 3], ['上手', 3], ['入门', 3],
        ['门槛', 2], ['学习曲线', 2], ['劝退', 2], ['适合', 2],
        ['难度', 1], ['硬核', 1], ['简单', 1]
      ]);
      if (c1) {
        return {
          text: '关于上手难度，正文里是这样说的：\n「' + clip(c1.text, 170) + '」',
          sources: [c1.section || c1.chapter || '正文'],
          suggestions: ['核心玩法是什么', '值得买吗']
        };
      }
      return {
        text: '简介里没有专门写上手门槛。\n参考数据：我玩了 **' + fmtH(meta.hours) + ' 小时**，评分 **' +
          num(meta.rating).toFixed(1) + '**。' + plain(meta.desc),
        sources: ['registry.js'],
        suggestions: ['多少钱', '核心玩法是什么']
      };
    }

    // 玩法 / 核心机制（按 h2 章节检索，排除争议 / 口碑章节）
    if (hasAny(n, ['玩法', '怎么玩', '核心', '机制', '系统', '模式'])) {
      var sec = sectionText(['核心玩法', '玩法'], 2, ['争议', '批评', '口碑', '总结']);
      if (sec.length) {
        return {
          text: '它的核心玩法可以这样理解：\n「' + clip(sec[0].text, 180) + '」' +
            (sec[1] ? '\n\n补充：「' + clip(sec[1].text, 120) + '」' : ''),
          sources: [sec[0].chapter || sec[0].section || '核心玩法'],
          suggestions: ['适合新手吗', '值得买吗']
        };
      }
    }

    // 时长
    if (hasAny(n, ['多久', '时长', '通关', '小时', '玩多久'])) {
      return {
        text: '我在《' + title + '》里记录了 **' + fmtH(meta.hours) + ' 小时**。\n' +
          '站内平均每款约 ' + (totalHours() / GAMES.length).toFixed(0) + ' 小时，这款' +
          (num(meta.hours) > totalHours() / GAMES.length ? '高于平均。' : '低于平均。'),
        sources: ['registry.js · hours'],
        suggestions: ['值得买吗', '多少钱']
      };
    }

    // 通用检索兜底
    var best = bestChunk(q, []);
    if (best && best.text.length > 20) {
      return {
        text: '在「' + (best.section || '正文') + '」里找到相关内容：\n「' + clip(best.text, 200) + '」',
        sources: [best.section || '正文'],
        suggestions: ['适合新手吗', '核心玩法是什么', '值得买吗']
      };
    }

    return {
      text: '这个问题在《' + title + '》的正文里没找到对应内容。\n可以换个问法，或者问我：多少钱 / 平台 / 适合新手吗 / 核心玩法 / 值得买吗。',
      suggestions: ['多少钱', '适合新手吗', '核心玩法是什么', '值得买吗']
    };
  }

  function clip(s, n) {
    s = plain(s);
    return s.length > n ? s.slice(0, n) + '…' : s;
  }

  function answerLocal(q) {
    return scope === 'game' ? answerGame(q) : answerLibrary(q);
  }

  // ================= 可选：大模型接口 =================
  var SYS_LIB = '你是 GameVault 网站里的游戏助手，服务对象是一位游戏收藏者。' +
    '只能依据 <数据> 标签里的站内数据回答；数据里没有的信息就直说不知道，不要编造。' +
    '中文回答，2-4 句，简洁，可以用 **加粗** 强调数字或游戏名。不要用 Markdown 标题。';

  var SYS_GAME = '你是 GameVault 网站里的游戏导览助手，当前页面是某款游戏的详情页。' +
    '只能依据 <数据> 里的站点数据与正文摘要回答；没有的信息就直说。' +
    '中文回答，2-4 句，简洁，可以用 **加粗** 强调。不要编造价格、评分、日期。';

  // 开启联网搜索时的系统提示：站内数据优先，站外内容允许联网补充
  var SYS_WEB = '你是 GameVault 网站里的智能助手，并且可以使用联网搜索。' +
    '回答时优先使用 <数据> 标签里的站内数据；如果站内没有相关内容，或用户问的是站外的东西，' +
    '可以联网搜索后回答，并说明信息来源。不要编造。' +
    '中文回答，2-4 句，简洁，可以用 **加粗** 强调；不要用 Markdown 标题。';

  function buildContext() {
    if (scope === 'game') {
      var rows = tableRows(data);
      var body = buildChunks(data).slice(0, 60).map(function (c) {
        var where = c.chapter + (c.section ? ' / ' + c.section : '');
        return (where ? '[' + where + '] ' : '') + c.text;
      }).join('\n');
      return '游戏：' + plain(meta.title) + '（' + plain(meta.en) + '）\n' +
        '评分：' + meta.rating + '　我的时长：' + meta.hours + ' 小时\n' +
        '类型：' + (meta.genres || []).join('、') + '　平台：' + (meta.platforms || []).join('、') + '\n' +
        '基础信息：\n' + rows.map(function (r) { return r.label + '：' + r.value; }).join('\n') +
        '\n正文摘要：\n' + body.slice(0, 5000);
    }
    return GAMES.map(function (g) {
      return '《' + plain(g.title) + '》｜' + plain(g.en) + '｜类型：' + (g.genres || []).join('、') +
        '｜平台：' + (g.platforms || []).join('、') + '｜评分：' + g.rating + '｜我的时长：' + g.hours + 'h｜' + plain(g.desc);
    }).join('\n');
  }

  // 推理强度：DeepSeek V4 默认开启思考，必须显式传 reasoning_effort:"none" 才是关闭
  var REASONING_LEVELS = [
    { v: 'none', label: '关闭（推荐，最快）' },
    { v: 'low', label: '低' },
    { v: 'medium', label: '中' },
    { v: 'high', label: '高' }
  ];

  // DeepSeek 当前可用模型（2026）：deepseek-flash 快、deepseek-v4-pro 强
  var DEFAULT_MODEL = 'deepseek-flash';
  var KNOWN_MODELS = ['deepseek-flash', 'deepseek-v4-pro'];

  // 各服务商的模型清单（只让用户下拉选择，不手输）
  var PROVIDERS = [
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

  function providerFor(base) {
    var b = String(base || '');
    for (var i = 0; i < PROVIDERS.length; i++) {
      if (PROVIDERS[i].match.test(b)) return PROVIDERS[i];
    }
    return null;
  }

  // 根据接口地址填充模型下拉框；旧配置里的模型若不在列表，追加进去保证兼容
  function fillModelSelect(base, current) {
    var sel = settingsEl.querySelector('#ai-model');
    if (!sel) return;
    var p = providerFor(base);
    var list = p ? p.models.slice() : [];
    if (!list.length) {
      PROVIDERS.forEach(function (x) { list = list.concat(x.models); });
    }
    if (current && list.indexOf(current) < 0) list.unshift(current);

    sel.innerHTML = list.map(function (m) {
      return '<option value="' + esc(m) + '">' + esc(m) + '</option>';
    }).join('');

    var want = current && list.indexOf(current) >= 0 ? current : list[0];
    sel.value = want || '';
  }

  // 联网开关与模型下拉的联动：只有 DeepSeek 支持联网，开启时锁定 deepseek-flash
  function applyWebUI() {
    var web = settingsEl.querySelector('#ai-web');
    if (!web) return false;

    var base = settingsEl.querySelector('#ai-base').value.trim() || 'https://api.deepseek.com';
    var isDeepSeek = /deepseek\.com/i.test(base);
    var model = settingsEl.querySelector('#ai-model');
    var hint = settingsEl.querySelector('#ai-model-hint');

    if (!isDeepSeek) {
      web.checked = false;
      web.disabled = true;
    } else {
      web.disabled = false;
    }

    var on = web.checked;
    if (on) {
      var opts = [];
      for (var i = 0; i < model.options.length; i++) opts.push(model.options[i].value);
      if (opts.indexOf('deepseek-flash') < 0) fillModelSelect(base, 'deepseek-flash');
      model.value = 'deepseek-flash';
      model.disabled = true;
      if (hint) hint.textContent = '联网搜索仅支持 deepseek-flash，已锁定该模型；关闭联网后可切换其他模型。';
    } else {
      model.disabled = false;
      if (hint) {
        hint.textContent = isDeepSeek
          ? '模型名从列表中选择，无需手动输入；开启联网搜索需要使用 deepseek-flash。'
          : '当前接口不是 DeepSeek，无法使用联网搜索；模型从列表中选择。';
      }
    }
    return on;
  }

  var PRESETS = {
    deepseek: { base: 'https://api.deepseek.com', model: DEFAULT_MODEL },
    siliconflow: { base: 'https://api.siliconflow.cn/v1', model: 'Qwen/Qwen2.5-7B-Instruct' },
    openrouter: { base: 'https://openrouter.ai/api/v1', model: 'openrouter/free' }
  };

  function readPreference(key) {
    try { return localStorage.getItem(key); }
    catch (e) { return null; }
  }

  function aiConf() {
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

  function reasoningLabel(v) {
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
  function complete(conf, msgs, state) {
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
          try { localStorage.setItem('gv_ai_model', next); } catch (e) { /* 忽略 */ }
          updateModeText();
          return complete(Object.assign({}, conf, { model: next }), msgs, state);
        }
      }

      // 2) 联网工具只在 deepseek-flash 可用：自动切模型重试
      if (err && err.webModelFallback && !state.webModelTried) {
        state.webModelTried = true;
        state.model = err.webModelFallback;
        state.notes.push('联网搜索需要「' + err.webModelFallback + '」，已自动切换模型');
        try { localStorage.setItem('gv_ai_model', err.webModelFallback); } catch (e) { /* 忽略 */ }
        updateModeText();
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

  function askRemote(question) {
    var conf = aiConf();
    var sys = conf.web
      ? SYS_WEB
      : (scope === 'game' ? SYS_GAME : SYS_LIB);

    var msgs = [{
      role: 'system',
      content: sys + '\n\n<数据>\n' + buildContext() + '\n</数据>'
    }].concat(history.slice(-4).map(function (h) {
      return { role: h.role, content: h.text };
    })).concat([{ role: 'user', content: question }]);

    return complete(conf, msgs);
  }

  // 设置里的「测试连接」：发一条极短请求，验证 Key / 地址 / 模型 / 推理参数
  function testConnection(conf) {
    var msgs = [{ role: 'user', content: '只回复两个字：OK' }];
    return complete(conf, msgs).then(function (res) {
      return res;
    });
  }

  // ================= UI =================
  var panel, overlay, messagesEl, inputEl, sendBtn, suggestEl, settingsEl, toastEl;
  var busy = false;
  var history = [];
  var opened = false;
  var lastSuggestions = [];

  var SPARK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M12 3l1.7 4.8L18.5 9.5l-4.8 1.7L12 16l-1.7-4.8L5.5 9.5l4.8-1.7L12 3Z"/>' +
    '<path d="M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2Z"/></svg>';

  function buildUI() {
    var stack = document.querySelector('.fab-stack');
    var fab = document.createElement('button');
    fab.id = 'ai-fab';
    fab.className = 'ai-fab';
    fab.type = 'button';
    fab.setAttribute('aria-label', '打开 AI 助手');
    fab.innerHTML = SPARK_SVG + '<span class="ai-fab-tip">问问 AI</span>';
    fab.setAttribute('aria-controls', 'ai-panel');
    fab.setAttribute('aria-haspopup', 'dialog');
    // 窄屏将入口移到导航里，留出完整的阅读和收藏区域。
    var compact = window.matchMedia('(max-width: 1120px)');
    function placeFab() {
      if (compact.matches) document.querySelector('.header-right').prepend(fab);
      else (stack || document.body).appendChild(fab);
    }
    placeFab();
    compact.addEventListener('change', placeFab);

    overlay = document.createElement('div');
    overlay.className = 'ai-overlay';
    overlay.id = 'ai-overlay';

    panel = document.createElement('div');
    panel.className = 'ai-panel';
    panel.id = 'ai-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-label', 'GameVault AI');
    panel.inert = true;
    panel.setAttribute('aria-hidden', 'true');
    panel.innerHTML =
      '<header class="ai-head">' +
        '<div class="ai-avatar">' + SPARK_SVG + '</div>' +
        '<div class="ai-head-text">' +
          '<b>GameVault AI</b>' +
          '<span id="ai-scope">' + (scope === 'game' ? '《' + esc(plain(meta.title)) + '》专属助手' : '全库助手 · ' + GAMES.length + ' 款游戏') + '</span>' +
        '</div>' +
        '<button class="ai-icon-btn" id="ai-settings-btn" type="button" title="设置" aria-label="AI 设置">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/></svg>' +
        '</button>' +
        '<button class="ai-icon-btn" id="ai-close-btn" type="button" title="关闭" aria-label="关闭">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>' +
        '</button>' +
      '</header>' +
      '<div class="ai-messages" id="ai-messages" role="log" aria-label="对话记录"></div>' +
      '<div class="ai-suggest" id="ai-suggest"></div>' +
      '<form class="ai-inputbar" id="ai-form">' +
        '<input class="ai-input" id="ai-input" type="text" autocomplete="off" placeholder="问我关于游戏的问题…" aria-label="输入问题">' +
        '<button class="ai-send" id="ai-send" type="submit" aria-label="发送">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4 20-7Z"/></svg>' +
        '</button>' +
      '</form>' +
      '<div class="ai-foot" id="ai-foot">本地知识库 · 可离线使用 · 可在设置中接入大模型</div>';

    settingsEl = document.createElement('div');
    settingsEl.className = 'ai-settings';
    settingsEl.id = 'ai-settings';
    settingsEl.setAttribute('role', 'dialog');
    settingsEl.setAttribute('aria-modal', 'true');
    settingsEl.setAttribute('aria-label', 'AI 设置');
    settingsEl.innerHTML =
      '<div class="ai-settings-card">' +
        '<h3>接入大模型（可选）</h3>' +
        '<p>不填也能用：默认由本地知识库回答。填写后优先调用兼容 OpenAI 格式的接口，失败会自动回退本地。<br>' +
        '<b>Key 不会跟着项目文件或网站分发</b>，只存在你当前这台电脑的浏览器里。</p>' +
        '<div class="ai-presets">' +
          '<span>快速填入：</span>' +
          '<button class="ai-preset" data-preset="deepseek" type="button">DeepSeek</button>' +
          '<button class="ai-preset" data-preset="siliconflow" type="button">硅基流动</button>' +
          '<button class="ai-preset" data-preset="openrouter" type="button">OpenRouter</button>' +
        '</div>' +
        '<div class="ai-field"><label for="ai-key">API Key</label><input id="ai-key" type="password" placeholder="sk-…（留空则只用本地知识库）"></div>' +
        '<div class="ai-key-status" id="ai-key-status"></div>' +
        '<label class="ai-check"><input type="checkbox" id="ai-remember"> 在这台电脑上记住 Key（不勾选：关闭浏览器标签页后失效）</label>' +
        '<div class="ai-field"><label for="ai-base">接口地址</label><input id="ai-base" type="text" placeholder="https://api.deepseek.com"></div>' +
        '<div class="ai-field-row">' +
          '<div class="ai-field"><label for="ai-model">模型名</label><select id="ai-model"></select></div>' +
          '<div class="ai-field"><label for="ai-reasoning">推理等级</label><select id="ai-reasoning">' +
            REASONING_LEVELS.map(function (r) {
              return '<option value="' + r.v + '"' + (r.v === 'none' ? ' selected' : '') + '>' + r.label + '</option>';
            }).join('') +
          '</select></div>' +
        '</div>' +
        '<div class="ai-hint" id="ai-model-hint">模型名从列表中选择，无需手动输入；选错会被服务商拒绝。</div>' +
        '<label class="ai-check"><input type="checkbox" id="ai-web" checked> 联网搜索（可查站外资料；仅 deepseek-flash 支持，搜索本身不计费）</label>' +
        '<div class="ai-test-row">' +
          '<button class="ai-btn" id="ai-test-btn" type="button">测试连接</button>' +
          '<span class="ai-test-status" id="ai-test-status"></span>' +
        '</div>' +
        '<p class="ai-warn">注意：纯前端无法把 Key 变成"绝对看不见"。同一台电脑上，别人打开开发者工具仍可能看到正在使用的 Key；公共电脑用完请点「清除 Key」。</p>' +
        '<div class="ai-settings-actions">' +
          '<button class="ai-btn danger" id="ai-clear-btn" type="button">清除 Key</button>' +
          '<button class="ai-btn" id="ai-settings-cancel" type="button">取消</button>' +
          '<button class="ai-btn primary" id="ai-settings-save" type="button">保存</button>' +
        '</div>' +
      '</div>';

    toastEl = document.createElement('div');
    toastEl.className = 'ai-toast';

    document.body.appendChild(overlay);
    document.body.appendChild(panel);
    document.body.appendChild(settingsEl);
    document.body.appendChild(toastEl);

    messagesEl = panel.querySelector('#ai-messages');
    suggestEl = panel.querySelector('#ai-suggest');
    inputEl = panel.querySelector('#ai-input');
    sendBtn = panel.querySelector('#ai-send');

    fab.addEventListener('click', openPanel);
    panel.querySelector('#ai-close-btn').addEventListener('click', closePanel);
    panel.querySelector('#ai-settings-btn').addEventListener('click', openSettings);
    overlay.addEventListener('click', closePanel);
    panel.querySelector('#ai-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var v = inputEl.value.trim();
      if (!v || busy) return;
      inputEl.value = '';
      ask(v);
    });
    settingsEl.querySelector('#ai-settings-cancel').addEventListener('click', closeSettings);
    settingsEl.querySelector('#ai-settings-save').addEventListener('click', saveSettings);
    settingsEl.querySelector('#ai-test-btn').addEventListener('click', runTestConnection);
    settingsEl.querySelector('#ai-clear-btn').addEventListener('click', clearStoredKey);
    settingsEl.querySelectorAll('[data-preset]').forEach(function (b) {
      b.addEventListener('click', function () {
        var p = PRESETS[b.getAttribute('data-preset')];
        if (!p) return;
        settingsEl.querySelector('#ai-base').value = p.base;
        fillModelSelect(p.base, p.model);
        applyWebUI();
        setTestStatus('已填入 ' + b.textContent + ' 的接口地址与模型，填入 Key 后点「测试连接」', 'ok');
      });
    });

    // 接口地址变化时，按服务商刷新可选模型列表
    settingsEl.querySelector('#ai-base').addEventListener('input', function () {
      fillModelSelect(this.value.trim(), settingsEl.querySelector('#ai-model').value);
      applyWebUI();
    });

    // 联网开关：只有 DeepSeek 支持，开启时锁定 deepseek-flash
    settingsEl.querySelector('#ai-web').addEventListener('change', applyWebUI);
    settingsEl.addEventListener('click', function (e) {
      if (e.target === settingsEl) closeSettings();
    });

    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (settingsEl.classList.contains('open')) {
        closeSettings();
        e.preventDefault();
        e.stopPropagation();
      } else if (panel.classList.contains('open')) {
        closePanel();
        e.preventDefault();
        e.stopPropagation();
      }
    }, true);
  }

  function openPanel() {
    loadArticles();
    panel.inert = false;
    document.body.classList.add('ai-open');
    document.dispatchEvent(new Event('gv-overlay'));
    document.querySelectorAll('body > header, body > main, body > footer, #back-to-top, #ai-fab').forEach(function (el) {
      el.inert = true;
    });
    panel.classList.add('open');
    overlay.classList.add('open');
    panel.setAttribute('aria-hidden', 'false');
    if (!opened) {
      opened = true;
      welcome();
    }
    inputEl.focus({ preventScroll: true });
  }

  function closePanel() {
    if (settingsEl.classList.contains('open')) closeSettings();
    document.body.classList.remove('ai-open');
    document.dispatchEvent(new Event('gv-overlay'));
    document.querySelectorAll('body > header, body > main, body > footer, #back-to-top, #ai-fab').forEach(function (el) {
      el.inert = false;
    });
    document.getElementById('ai-fab').focus({ preventScroll: true });
    panel.inert = true;
    panel.classList.remove('open');
    overlay.classList.remove('open');
    panel.setAttribute('aria-hidden', 'true');
  }

  function welcome() {
    if (scope === 'game') {
      addAiMessage(
        '我是《' + plain(meta.title) + '》的导览助手。\n' +
        '这一页里的基础信息、玩法、总结我都读过，可以直接问我。',
        ['详情页数据'],
        ['多少钱', '适合新手吗', '核心玩法是什么', '值得买吗']
      );
    } else {
      addAiMessage(
        '你好，我是 GameVault 的 AI 助手。\n' +
        '站内 **' + GAMES.length + ' 款游戏**、' + fmtH(totalHours()) + ' 小时记录我都看过，可以帮你推荐、查数据，也能直接帮你筛选或抽一款。',
        ['registry.js'],
        ['推荐一款射击游戏', '我玩得最久的是哪款', '有哪些双人游戏', '随机抽一个']
      );
    }
  }

  function addUserMessage(text) {
    var el = document.createElement('div');
    el.className = 'ai-msg user';
    el.innerHTML = '<div class="ai-bubble">' + esc(text) + '</div>';
    messagesEl.appendChild(el);
    scrollToEnd();
  }

  function typingBubble() {
    var el = document.createElement('div');
    el.className = 'ai-msg ai';
    el.innerHTML = '<div class="ai-bubble ai-typing"><i></i><i></i><i></i></div>';
    messagesEl.appendChild(el);
    scrollToEnd();
    return el;
  }

  function addAiMessage(text, sources, suggestions, actions, typing) {
    var wrap = document.createElement('div');
    wrap.className = 'ai-msg ai';
    var bubble = document.createElement('div');
    bubble.className = 'ai-bubble';
    wrap.appendChild(bubble);

    var metaRow = document.createElement('div');
    metaRow.className = 'ai-meta-row';
    wrap.appendChild(metaRow);

    var actionRow = document.createElement('div');
    actionRow.className = 'ai-actions';
    wrap.appendChild(actionRow);

    messagesEl.appendChild(wrap);
    scrollToEnd();

    var finish = function () {
      if (sources && sources.length) {
        metaRow.innerHTML = sources.map(function (s) {
          if (s && typeof s === 'object' && s.url) {
            return '<a class="ai-source ai-source-link" href="' + esc(s.url) +
              '" target="_blank" rel="noopener noreferrer" title="' + esc(s.url) + '">' +
              esc(s.text) + ' ↗</a>';
          }
          return '<span class="ai-source">' + esc(s) + '</span>';
        }).join('');
      }
      if (actions && actions.length) {
        actions.forEach(function (a) {
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'ai-action';
          b.textContent = a.label;
          b.addEventListener('click', function () {
            if (b.classList.contains('done')) return;
            b.classList.add('done');
            b.textContent = '已执行 · ' + a.label;
            applyAction(a);
          });
          actionRow.appendChild(b);
        });
      }
      if (suggestions && suggestions.length) setSuggestions(suggestions);
      scrollToEnd();
    };

    if (typing === false || GV_MOTION.reduce) {
      bubble.innerHTML = formatText(text);
      finish();
    } else {
      typeText(bubble, text, finish);
    }
  }

  function formatText(text) {
    return esc(text)
      .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
      .replace(/\n/g, '<br>');
  }

  function typeText(el, text, done) {
    var plainText = String(text).replace(/\*\*/g, '');
    var step = plainText.length > 240 ? 3 : 1;
    var i = 0;
    el.innerHTML = '<span></span><i class="ai-caret"></i>';
    var span = el.firstChild;
    var timer = setInterval(function () {
      i += step;
      span.textContent = plainText.slice(0, i);
      if (i % 30 === 0) scrollToEnd();
      if (i >= plainText.length || GV_MOTION.reduce) {
        clearInterval(timer);
        el.innerHTML = formatText(text);
        if (done) done();
      }
    }, 16);
  }

  function scrollToEnd() {
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function setSuggestions(list) {
    lastSuggestions = list || [];
    suggestEl.innerHTML = '';
    lastSuggestions.forEach(function (s) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'ai-chip';
      b.textContent = s;
      b.addEventListener('click', function () {
        if (busy) return;
        ask(s);
      });
      suggestEl.appendChild(b);
    });
  }

  function ask(question) {
    if (busy) return;
    busy = true;
    sendBtn.disabled = true;
    addUserMessage(question);

    var conf = aiConf();
    var typing = typingBubble();

    var respond = function (answer, note) {
      typing.remove();
      var text = answer.text;
      if (note) text += '\n\n' + note;
      addAiMessage(text, answer.sources, answer.suggestions, answer.actions, false);
      history.push({ role: 'user', text: question });
      history.push({ role: 'assistant', text: plain(answer.text) });
      busy = false;
      sendBtn.disabled = false;
      inputEl.focus();
    };

    var local = function (note) {
      var delay = GV_MOTION.reduce ? 0 : 320 + Math.random() * 320;
      setTimeout(function () {
        loadArticles().then(function () { respond(answerLocal(question), note); });
      }, delay);
    };

    if (conf.key) {
      askRemote(question).then(function (res) {
        typing.remove();
        var note = (res.notes && res.notes.length) ? '\n\n（' + res.notes.join('；') + '）' : '';

        // 来源：模型信息 + 联网引用（按 URL 去重，最多 4 条）
        var sources = ['大模型 · ' + res.model + ' · 推理' + reasoningLabel(conf.reasoning) +
          (res.searched ? ' · 联网' : '')];
        var seenUrl = {};
        (res.citations || []).forEach(function (c) {
          if (sources.length >= 5) return;
          if (!c || !c.url || seenUrl[c.url]) return;
          seenUrl[c.url] = 1;
          sources.push({ text: c.title || c.url, url: c.url });
        });

        addAiMessage(
          res.text + note,
          sources,
          answerLocal(question).suggestions,
          null,
          false
        );
        history.push({ role: 'user', text: question });
        history.push({ role: 'assistant', text: res.text });
        busy = false;
        sendBtn.disabled = false;
        inputEl.focus();
      }).catch(function (err) {
        typing.remove();
        var reason = err && err.name === 'AbortError'
          ? '请求超时'
          : ((err && err.message) || '接口异常');
        local('（大模型调用失败：' + String(reason).slice(0, 120) + '；已改用本地知识库）');
      });
    } else {
      local(null);
    }
  }

  // ================= 动作：直接操作页面 =================
  function applyAction(a) {
    if (!a) return;

    if ((a.type === 'filter' || a.type === 'tab') && !document.getElementById('content-section')) {
      var params = new URLSearchParams();
      params.set(a.type === 'tab' ? 'tab' : a.kind, a.value);
      location.href = (document.body.classList.contains('page-home') ? 'pages/' : './') + 'library.html?' + params;
      return;
    }

    if (a.type === 'filter') {
      var sel = '.filter-btn[data-type="' + a.kind + '"][data-val="' +
        (window.CSS && CSS.escape ? CSS.escape(a.value) : a.value) + '"]';
      var btn = document.querySelector(sel);
      if (!btn) {
        var more = document.getElementById('genre-more-btn');
        if (more) more.click();
        btn = document.querySelector(sel);
      }
      if (btn) {
        closePanel();
        btn.click();
        toast('已筛选：' + a.value);
        scrollToResults();
      } else {
        toast('没找到对应的筛选按钮');
      }
      return;
    }

    if (a.type === 'tab') {
      var tab = document.querySelector('.tab-btn[data-tab="' + a.value + '"]');
      if (tab) {
        closePanel();
        tab.click();
        toast(a.value === 'fav' ? '已切到「我喜欢的」' : '已切回全部游戏');
        scrollToResults();
      }
      return;
    }

    if (a.type === 'lucky') {
      var lucky = document.getElementById('lucky-btn');
      closePanel();
      if (lucky) lucky.click();
      else GV_TERMINAL.random();
      return;
    }

    if (a.type === 'open') {
      location.href = GV_LINKS.review(a.id);
      return;
    }

    if (a.type === 'home') {
      location.href = (document.body.classList.contains('page-home') ? '' : '../') + 'index.html' + (a.query || '');
    }
  }

  function scrollToResults() {
    if (typeof scrollToGames === 'function') {
      scrollToGames();
      return;
    }
    var grid = document.getElementById('game-grid');
    if (grid) {
      var top = grid.getBoundingClientRect().top + window.pageYOffset - 140;
      window.scrollTo({ top: Math.max(0, top), behavior: GV_MOTION.reduce ? 'auto' : 'smooth' });
    }
  }

  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { toastEl.classList.remove('show'); }, 1800);
  }

  // ================= 设置 =================
  function readFormConf() {
    var webEl = settingsEl.querySelector('#ai-web');
    return {
      key: settingsEl.querySelector('#ai-key').value.trim(),
      base: settingsEl.querySelector('#ai-base').value.trim() || 'https://api.deepseek.com',
      model: settingsEl.querySelector('#ai-model').value || DEFAULT_MODEL,
      reasoning: settingsEl.querySelector('#ai-reasoning').value || 'none',
      web: !!(webEl && webEl.checked)
    };
  }

  function setTestStatus(msg, tone) {
    var el = settingsEl.querySelector('#ai-test-status');
    if (!el) return;
    el.textContent = msg;
    el.className = 'ai-test-status' + (tone ? ' ' + tone : '');
  }

  // 显示 Key 当前保存位置（脱敏），避免「以为存了其实没存」
  function updateKeyStatus() {
    var el = settingsEl.querySelector('#ai-key-status');
    if (!el) return;
    var local = '', session = '';
    try { local = localStorage.getItem('gv_ai_key') || ''; } catch (e) { /* 忽略 */ }
    try { session = sessionStorage.getItem('gv_ai_key') || ''; } catch (e) { /* 忽略 */ }
    var key = local || session;
    if (!key) {
      el.className = 'ai-key-status warn';
      el.textContent = '当前未保存 Key：点「保存」后才会用于请求';
      return;
    }
    var masked = key.length > 10 ? key.slice(0, 5) + '••••' + key.slice(-4) : '••••';
    el.className = 'ai-key-status ok';
    el.textContent = '已保存：' + masked + '（' + (local ? '长期保存' : '仅本次会话，关标签页失效') + '）';
  }

  function persistConf(conf, remember) {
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
      setTestStatus('浏览器无法保存设置，仍可使用离线问答。', 'err');
      return false;
    }
    updateModeText();
    updateKeyStatus();
    return true;
  }

  // 把 HTTP 状态翻译成可操作的建议
  function explainError(err) {
    var m = String((err && err.message) || '');
    if (err && err.name === 'AbortError') return '请求超时：检查网络或接口地址是否可访问';
    if (/\b401\b/.test(m)) return '401 = Key 无效或已失效，请重新复制（不要带空格/换行）';
    if (/\b402\b/.test(m)) return '402 = 账户余额不足，需要先充值';
    if (/\b403\b/.test(m)) return '403 = 没有权限，确认 Key 属于该平台';
    if (/\b400\b/.test(m)) return '400 = 参数或模型不被支持，请在上方重新选择模型';
    if (/Failed to fetch|NetworkError/i.test(m)) return '网络请求失败：可能断网、代理拦截或跨域限制';
    return '';
  }

  function runTestConnection() {
    var conf = readFormConf();
    if (!conf.key) {
      setTestStatus('请先填写 API Key', 'err');
      return;
    }
    var btn = settingsEl.querySelector('#ai-test-btn');
    var remember = settingsEl.querySelector('#ai-remember').checked;
    btn.disabled = true;
    setTestStatus('测试中…', '');

    testConnection(conf).then(function (res) {
      // 自动把纠正后的模型同步到下拉框
      if (res.model) {
        var sel = settingsEl.querySelector('#ai-model');
        if (sel.value !== res.model && [].some.call(sel.options, function (o) { return o.value === res.model; })) {
          sel.value = res.model;
        }
      }
      // 测试通过即保存，避免「填了 Key 但忘记点保存」
      if (!persistConf(readFormConf(), remember)) return;

      var extra = (res.notes && res.notes.length) ? '（' + res.notes.join('；') + '）' : '';
      var head = '✓ 连接成功：' + String(res.text).replace(/\s+/g, ' ').slice(0, 16);
      setTestStatus((head + '，已保存' + extra).slice(0, 120), 'ok');
    }).catch(function (err) {
      var msg = err && err.name === 'AbortError' ? '请求超时' : (err && err.message) || '请求失败';
      var hint = explainError(err);
      setTestStatus(('✗ ' + String(msg).slice(0, 80) + (hint ? ' ｜ ' + hint : '')).slice(0, 160), 'err');
    }).finally(function () {
      btn.disabled = false;
    });
  }

  function updateModeText() {
    var foot = document.getElementById('ai-foot');
    if (!foot) return;
    var conf = aiConf();
    if (!conf.key) {
      foot.textContent = '本地知识库 · 可离线使用 · 可在设置中接入大模型';
      return;
    }
    var host = conf.base.replace(/^https?:\/\//, '').split('/')[0];
    foot.textContent = '已接入 · ' + host + ' · ' + conf.model + ' · 推理' + reasoningLabel(conf.reasoning) +
      (conf.web ? ' · 联网' : '');
  }

  function clearStoredKey() {
    ['gv_ai_key', 'gv_ai_base', 'gv_ai_model', 'gv_ai_reasoning', 'gv_ai_web'].forEach(function (k) {
      try { localStorage.removeItem(k); } catch (e) { /* 忽略隐私模式异常 */ }
      try { sessionStorage.removeItem(k); } catch (e) { /* 忽略 */ }
    });
    var keyInput = settingsEl.querySelector('#ai-key');
    if (keyInput) keyInput.value = '';
    var remember = settingsEl.querySelector('#ai-remember');
    if (remember) remember.checked = false;
    setTestStatus('已清除本机保存的 Key', 'ok');
    updateModeText();
    updateKeyStatus();
    toast('已清除 Key，当前只用本地知识库');
  }

  function openSettings() {
    var conf = aiConf();
    var remembered = false;
    try { remembered = !!localStorage.getItem('gv_ai_key'); } catch (e) { /* 忽略 */ }

    settingsEl.querySelector('#ai-key').value = conf.key;
    settingsEl.querySelector('#ai-remember').checked = remembered;
    settingsEl.querySelector('#ai-base').value = readPreference('gv_ai_base') || '';
    settingsEl.querySelector('#ai-base').placeholder = 'https://api.deepseek.com';
    settingsEl.querySelector('#ai-reasoning').value = conf.reasoning;

    // 按当前接口地址填充模型下拉框，并选中已保存的模型
    fillModelSelect(conf.base, conf.model);
    settingsEl.querySelector('#ai-web').checked = conf.web;
    applyWebUI();

    setTestStatus('', '');
    updateKeyStatus();
    settingsEl.classList.add('open');
    panel.inert = true;
    settingsEl.querySelector('.ai-preset').focus({ preventScroll: true });
  }

  function closeSettings() {
    settingsEl.classList.remove('open');
    panel.inert = false;
    panel.querySelector('#ai-settings-btn').focus({ preventScroll: true });
  }

  function saveSettings() {
    var conf = readFormConf();
    var remember = settingsEl.querySelector('#ai-remember').checked;

    if (!persistConf(conf, remember)) return;
    closeSettings();
    toast(conf.key
      ? '已保存（' + (remember ? '记住 Key' : '仅本次会话') + '，推理' + reasoningLabel(conf.reasoning) + (conf.web ? '，联网开' : '，联网关') + '）'
      : '已保存，使用本地知识库');
  }

  // ================= 启动 =================
  function init() {
    buildUI();
    updateModeText();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.GameVaultAI = { open: openPanel, close: closePanel };
})();
