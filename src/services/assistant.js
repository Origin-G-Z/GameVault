import { complete } from './completions.js'

// 只在提问需要时读取对应评测。跨游戏正文检索限制并发，普通统计无需下载正文。
export function createAssistant({ games: GAMES, favorites, loadReview, page, id }) {
  const meta = page === 'detail' && GAMES.find(game => game.id === id)
  const scope = meta ? 'game' : 'library'
  const DB = Object.create(null)
  let data = { blocks: [] }

  async function prepare(question) {
    const found = meta || findGame(norm(question))
    const records = found ? [found] : /新手|上手|萌新|入门|简单/.test(question) ? GAMES : []
    const queue = records.values()
    async function read() {
      for (const game of queue) {
        try {
          DB[game.id] = await loadReview(game.id)
        } catch {
          // 缺失正文时仍可使用目录中的基础数据，下次提问会重新请求。
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(4, records.length) }, read))
    if (meta && DB[id]) data = DB[id]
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
  function byRatingDesc(a, b) {
    return (b.rating == null ? -1 : num(b.rating)) - (a.rating == null ? -1 : num(a.rating));
  }
  function ratingText(value) { return value == null ? '暂无评分' : num(value).toFixed(1); }

  function gameLine(g) {
    return '**' + plain(g.title) + '** ' + (g.rating == null ? '暂无评分' : '★' + num(g.rating).toFixed(1)) +
      ' · ' + fmtH(g.hours) + ' 小时 · ' + (g.platforms || []).join('/');
  }

  function topOf(arr, n) {
    return arr.slice(0, n || 3);
  }

  function listPlain(arr) {
    return arr.map(function (x, i) { return (i + 1) + '. ' + x; }).join('\n');
  }

  const ALL_GENRES = [...new Set(GAMES.flatMap(game => game.genres))]
  const ALL_PLATFORMS = [...new Set(GAMES.flatMap(game => game.platforms))]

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
    var favs = favorites.value;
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
      sources: ['游戏库', '游戏评测 · 基础信息'],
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
        text: page === 'library' ? '从当前列表里随机抽一款，看看高亮的游戏。' : '从游戏库里抽一款，翻动海报可以换一款。',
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
          sources: ['我的收藏'],
          actions: [{ label: '只看收藏', type: 'tab', value: 'fav' }],
          suggestions: ['随机抽一个', '收藏里哪款玩得最久']
        };
      }
      return {
        text: '你收藏了 **' + st.favGames.length + ' 款**游戏：\n' +
          listPlain(st.favGames.map(gameLine)) +
          '\n\n合计 ' + fmtH(st.favGames.reduce(function (s, g) { return s + num(g.hours); }, 0)) + ' 小时。',
        sources: ['我的收藏'],
        actions: [{ label: '只看收藏', type: 'tab', value: 'fav' }],
        suggestions: ['收藏里评分最高的是哪款', '随机抽一个']
      };
    }

    // 4. 具体游戏
    var found = findGame(n);
    if (found) return gameProfile(found);

    // 5. 平均
    if (hasAny(n, ['平均', '均值'])) {
      var rated0 = GAMES.filter(function (g) { return g.rating != null; });
      var avgR = rated0.length ? rated0.reduce(function (s, g) { return s + num(g.rating); }, 0) / rated0.length : null;
      var avgH = totalHours() / GAMES.length;
      return {
        text: GAMES.length + ' 款游戏平均每款 **' + avgH.toFixed(0) + ' 小时**，' +
          (avgR == null ? '当前还没有用户评分。' : '已有评分的 ' + rated0.length + ' 款平均分 **' + avgR.toFixed(2) + '**。'),
        sources: ['游戏库'],
        suggestions: ['我玩得最久的是哪款', '评分最高的是哪款']
      };
    }

    // 6. 时长排行
    if (hasAny(n, ['最长', '最久', '玩得最多', '时长', '小时', '总共玩'])) {
      var top = GAMES.slice().sort(byHoursDesc).slice(0, 5);
      var total = totalHours();
      return {
        text: '你一共在 **' + GAMES.length + ' 款**游戏里记录了 **' + fmtH(total) + ' 小时**。\n' +
          '玩得最久的 ' + top.length + ' 款：\n' + listPlain(top.map(gameLine)) +
          '\n\n光《' + plain(top[0].title) + '》一款就占了你总时长的 **' +
          (num(top[0].hours) / (total || 1) * 100).toFixed(1) + '%**。',
        sources: ['游戏库 · hours'],
        suggestions: ['平均每款玩多久', '评分最高的是哪款']
      };
    }

    // 7. 评分排行
    if (hasAny(n, ['评分', '分数', '最好', '最高分', '口碑', '好评'])) {
      var rated = GAMES.filter(function (g) { return g.rating != null; }).sort(byRatingDesc);
      if (!rated.length) {
        return { text: '当前游戏库里还没有任何评分。', sources: ['游戏库'], suggestions: ['推荐一款游戏', '我玩得最久的是哪款'] };
      }
      var rt = rated.slice(0, 5);
      var avg = rated.reduce(function (s, g) { return s + num(g.rating); }, 0) / rated.length;
      return {
        text: '已有评分的 ' + rated.length + ' 款平均分是 **' + avg.toFixed(2) + '**。评分最高的 ' + rt.length + ' 款：\n' + listPlain(rt.map(gameLine)),
        sources: ['游戏库 · rating'],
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
        sources: ['游戏库 · genres / platforms'],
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
      var pmap = Object.create(null);
      GAMES.forEach(function (g) {
        (g.platforms || []).forEach(function (p) { pmap[p] = (pmap[p] || 0) + 1; });
      });
      var plist = Object.keys(pmap).sort(function (a, b) { return pmap[b] - pmap[a]; });
      return {
        text: '站内 ' + GAMES.length + ' 款游戏的平台分布：\n' +
          listPlain(plist.map(function (p) { return p + '：' + pmap[p] + ' 款'; })) +
          '\n\n（一款游戏可以同时登录多个平台，所以加起来大于 ' + GAMES.length + '）',
        sources: ['游戏库 · platforms'],
        suggestions: ['有哪些 Switch 游戏', '推荐一款 PS5 游戏']
      };
    }

    // 11. 类型分布
    if (hasAny(n, ['类型', '题材', '分类', '几个类型'])) {
      var gmap = Object.create(null);
      GAMES.forEach(function (g) {
        (g.genres || []).forEach(function (x) { gmap[x] = (gmap[x] || 0) + 1; });
      });
      var glist = Object.keys(gmap).sort(function (a, b) { return gmap[b] - gmap[a]; }).slice(0, 8);
      return {
        text: '站内一共出现 **' + Object.keys(gmap).length + ' 个类型标签**，最高频的是：\n' +
          listPlain(glist.map(function (x) { return x + '：' + gmap[x] + ' 款'; })),
        sources: ['游戏库 · genres'],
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
        sources: ['游戏库'],
        actions: [{ label: '只看这些', type: 'filter', kind: genre ? 'genre' : 'platform', value: genre || platform }],
        suggestions: ['随机抽一个', '哪款评分最高']
      };
    }

    // 13. 兜底
    return {
      text: '这个问题我还答不上来。我知道站里的 **' + GAMES.length + ' 款游戏**和它们的基础信息，你可以这样问：\n' +
        '· 推荐一款射击游戏\n· 我玩得最久的是哪款\n· 有哪些双人游戏\n· CS2 多少钱\n· 随机抽一个',
      suggestions: ['推荐一款游戏', '我玩得最久的是哪款', '有哪些双人游戏', '随机抽一个']
    };
  }

  function findGame(n) {
    var best = null;
    GAMES.forEach(function (g) {
      var keys = [norm(g.title), norm(g.en)];
      if (!/^\d+$/.test(g.id) || n === g.id) keys.push(norm(g.id));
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
          sources: ['游戏库', '游戏评测 · 正文检索'],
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

    var ratedPool = pool.filter(function (g) { return g.rating != null; });
    var picks = (ratedPool.length ? ratedPool : pool).slice().sort(byRatingDesc).slice(0, 3);
    var cond = genre ? '「' + genre + '」' : (platform ? '「' + platform + '」' : '全库');
    var text = '从' + cond + '里挑了 ' + picks.length + ' 款' + (ratedPool.length ? '评分最高的' : '') + '：\n' + listPlain(picks.map(gameLine)) +
      '\n\n' + plain(picks[0].desc);
    return {
      text: text,
      sources: ['游戏库 · ' + cond.replace(/[「」]/g, '')],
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
            '\n\n用户平均评分：**' + ratingText(meta.rating) + '**，记录了 **' + fmtH(meta.hours) + ' 小时**。',
          sources: [summary[0].section || summary[0].chapter || '正文'],
          suggestions: ['多少钱', '适合新手吗']
        };
      }
      return {
        text: '用户平均评分是 **' + ratingText(meta.rating) + '**，玩了 **' + fmtH(meta.hours) + ' 小时**。\n' + plain(meta.desc),
        sources: ['游戏库'],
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
              '\n\n（我在我的记录里玩了 **' + fmtH(meta.hours) + ' 小时**，用户平均评分 **' + ratingText(meta.rating) + '**。）',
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
        text: '简介里没有专门写上手门槛。\n参考数据：我玩了 **' + fmtH(meta.hours) + ' 小时**，用户平均评分 **' +
          ratingText(meta.rating) + '**。' + plain(meta.desc),
        sources: ['游戏库'],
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
        sources: ['游戏库 · hours'],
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
        '用户平均评分：' + (meta.rating == null ? '暂无评分' : meta.rating) + '　我的时长：' + meta.hours + ' 小时\n' +
        '类型：' + (meta.genres || []).join('、') + '　平台：' + (meta.platforms || []).join('、') + '\n' +
        '基础信息：\n' + rows.map(function (r) { return r.label + '：' + r.value; }).join('\n') +
        '\n正文摘要：\n' + body.slice(0, 5000);
    }
    return GAMES.map(function (g) {
      return '《' + plain(g.title) + '》｜' + plain(g.en) + '｜类型：' + (g.genres || []).join('、') +
        '｜平台：' + (g.platforms || []).join('、') + '｜用户平均评分：' + (g.rating == null ? '暂无评分' : g.rating) +
        '｜我的时长：' + g.hours + 'h｜' + plain(g.desc);
    }).join('\n');
  }

  function askRemote(question, history, conf) {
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


  return { prepare, answerLocal, askRemote, meta, hours: fmtH(totalHours()) }
}
