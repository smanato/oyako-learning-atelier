// 漢字テスト印刷（2026-12-03）
// 学年／漢検の級をえらぶと、A4たて1枚の問題用紙と、答えの紙を作る。
// 問題のもとは漢字アプリと同じ ../kanji/kanjiData.js と ../kanji/questionBank.js。
// 保存するものは何もない（印刷するだけ）。
(function () {
  'use strict';

  var Bank = window.KanjiBank;
  var state = { kind: 'write', count: 10, items: [] };

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // ===== 問題のもと =====
  var LEVELS = (Bank && Bank.LEVELS ? Bank.LEVELS : []).filter(function (l) { return l.id !== 'all'; });
  var ALL = [];
  try { ALL = Bank.buildQuestionBank(); } catch (e) { ALL = []; }

  function levelsUpTo(id) {
    var i = LEVELS.map(function (l) { return l.id; }).indexOf(id);
    return i < 0 ? [id] : LEVELS.slice(0, i + 1).map(function (l) { return l.id; });
  }

  function pool(levelId, withBelow) {
    var ok = withBelow ? levelsUpTo(levelId) : [levelId];
    return ALL.filter(function (it) { return ok.indexOf(it.level) >= 0 && it.answer; });
  }

  function shuffle(a) {
    var r = a.slice();
    for (var i = r.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = r[i]; r[i] = r[j]; r[j] = t;
    }
    return r;
  }

  // 同じ漢字が2回出ないように、count 問えらぶ
  function pick(levelId, withBelow, count) {
    var seen = {};
    var out = [];
    var src = shuffle(pool(levelId, withBelow));
    for (var i = 0; i < src.length && out.length < count; i++) {
      var it = src[i];
      if (seen[it.baseChar]) continue;
      seen[it.baseChar] = 1;
      out.push(it);
    }
    return out;
  }

  // えらぶ問題のダミー（同じ学年から、答えとちがう3つ）
  function distractors(it, levelId, withBelow, poolArr) {
    var src = shuffle(poolArr || pool(levelId, withBelow)).filter(function (x) {
      return x.answer !== it.answer && x.baseChar !== it.baseChar;
    });
    var len = String(it.answer).length;
    var same = src.filter(function (x) { return String(x.answer).length === len; });
    var out = same.slice(0, 3).map(function (x) { return x.answer; });
    for (var i = 0; out.length < 3 && i < src.length; i++) {
      if (out.indexOf(src[i].answer) < 0) out.push(src[i].answer);
    }
    return out.slice(0, 3);
  }

  function kindFor(i) {
    if (state.kind !== 'mix') return state.kind;
    return ['write', 'read', 'choice'][i % 3];
  }

  // 学校の漢字をそのまま入れてもらう（今週の6字・50問テストの範囲など）
  function customChars() {
    var el = $('f-chars');
    var m = (el && el.value ? el.value : '').match(/[一-鿿々]/g);
    if (!m) return [];
    var seen = {}, out = [];
    for (var i = 0; i < m.length; i++) { if (!seen[m[i]]) { seen[m[i]] = 1; out.push(m[i]); } }
    return out;
  }

  function itemsForChars(chars) {
    var out = [], missing = [];
    for (var i = 0; i < chars.length; i++) {
      var c = chars[i];
      var cand = ALL.filter(function (it) { return it.baseChar === c && it.answer; });
      if (!cand.length) { missing.push(c); continue; }
      out.push(shuffle(cand)[0]);
    }
    return { items: out, missing: missing };
  }

  function chunk(a, n) {
    var r = [];
    for (var i = 0; i < a.length; i += n) r.push(a.slice(i, i + n));
    return r;
  }

  // ===== 1問ぶんのHTML =====
  function questionHtml(it, i, levelId, withBelow, poolArr) {
    var kind = kindFor(i);
    var mixed = state.kind === 'mix';     // まぜるときだけ、1問ずつ やることを書く

    if (kind === 'read') {
      if (useExample() && it.exampleAnswer && String(it.exampleAnswer).indexOf(it.answer) >= 0) {
        var sent = esc(it.exampleAnswer).replace(esc(it.answer),
          '<span class="mark">' + esc(it.answer) + '</span>');
        return '<li><div class="q-main"><p class="q-text">' + sent + '</p>'
          + (mixed ? '<p class="q-sub">線の漢字の 読みを</p>' : '')
          + '</div><div class="q-line"></div></li>';
      }
      return '<li><div class="q-main"><p class="q-text">' + esc(it.answer) + '</p>'
        + (mixed ? '<p class="q-sub">読みを ひらがなで</p>' : '')
        + '</div><div class="q-line"></div></li>';
    }

    if (kind === 'choice') {
      var opts = shuffle([it.answer].concat(distractors(it, levelId, withBelow, poolArr)));
      var head = '<p class="q-text">「' + esc(it.reading) + '」</p>';
      if (useExample() && it.example && String(it.example).indexOf('〇〇') >= 0) {
        head = '<p class="q-text">' + esc(it.example).replace('〇〇', '<span class="blank sm"></span>')
          + '<span class="read-hint">（' + esc(it.reading) + '）</span></p>';
      }
      return '<li><div class="q-main">' + head
        + (mixed ? '<p class="q-sub">正しい漢字に ○を</p>' : '')
        + '<div class="choices"><span>' + opts.map(esc).join('</span><span>') + '</span></div>'
        + '</div></li>';
    }

    // 書く
    var hint = '<span class="read-hint">（' + esc(it.reading) + '）</span>';
    if (it.example && useExample()) {
      var body = esc(it.example);
      body = body.indexOf('〇〇') >= 0
        ? body.replace('〇〇', '<span class="blank"></span>' + hint)
        : body + '　<span class="blank"></span>' + hint;
      return '<li><div class="q-main"><p class="q-text">' + body + '</p>'
        + (mixed ? '<p class="q-sub">漢字で 書く</p>' : '')
        + '</div><div class="q-box"></div></li>';
    }
    return '<li><div class="q-main"><p class="q-text"><span class="blank"></span>' + hint + '</p>'
      + (mixed ? '<p class="q-sub">漢字で 書く</p>' : '')
      + '</div><div class="q-box"></div></li>';
  }

  function answerHtml(it, i) {
    var kind = kindFor(i);
    var extra = '';
    if (kind === 'read') extra = '<small>（' + esc(it.answer) + '）</small>';
    else if (it.exampleAnswer) extra = '<small>（' + esc(it.exampleAnswer) + '）</small>';
    var main = kind === 'read' ? it.reading : it.answer;
    return '<li><div class="q-main"><p class="q-text ans">' + esc(main) + extra + '</p></div></li>';
  }

  // ===== 紙を作る =====
  var NOTE_EX = {
    read: '線のついた漢字の読みを、ひらがなで書きましょう。',
    choice: '文に合う正しい漢字を4つからえらんで、○をつけましょう。'
  };
  var NOTE = {
    write: '（　）の読みになるように、線のところへ漢字を書きましょう。右のますに書いてもOKです。',
    read: 'つぎの漢字の読みを、ひらがなで書きましょう。',
    choice: '読みに合う正しい漢字に、○をつけましょう。',
    mix: '問題ごとに やることがちがいます。よく読んでから書きましょう。'
  };

  // 例文の文言に変えてよいのは、その回の問題がほんとうに例文で出ているときだけ
  // （中学の級は例文のデータが無いので、チェックが入っていても漢字1字で出る）
  function usesExample(items) {
    if (!useExample()) return false;
    if (state.kind === 'read') {
      return items.filter(function (it) {
        return it.exampleAnswer && String(it.exampleAnswer).indexOf(it.answer) >= 0;
      }).length > 0;
    }
    if (state.kind === 'choice') {
      return items.filter(function (it) {
        return it.example && String(it.example).indexOf('〇〇') >= 0;
      }).length > 0;
    }
    return false;
  }

  function sheetNote(items) {
    if (NOTE_EX[state.kind] && usesExample(items)) return NOTE_EX[state.kind];
    return NOTE[state.kind];
  }

  var KIND_LABEL = { write: '書きとり', read: '読み', choice: 'えらぶ', mix: 'まぜこぜ' };

  function sheetHead(title, sub, name, forAnswer) {
    var nm = name ? esc(name) : '';
    return '<div class="sheet-head"><p class="sheet-title">' + esc(title)
      + '<small>' + esc(sub) + '</small></p>'
      + '<p class="sheet-meta">' + (forAnswer ? '答えの紙' : '名前 <b>' + nm + '</b><br>日づけ <b></b>') + '</p></div>';
  }

  function render() {
    var levelId = $('f-level').value;
    var withBelow = $('f-below').checked;
    var name = $('f-name').value.trim();

    var chars = customChars();
    var custom = chars.length ? itemsForChars(chars) : null;
    var items = custom ? custom.items : pick(levelId, withBelow, state.count);
    var poolArr = custom ? ALL : pool(levelId, withBelow);
    state.items = items;

    if (!items.length) {
      $('out').innerHTML = '';
      $('msg').textContent = custom
        ? '入れていただいた漢字が、このアプリの中に見つかりませんでした。小1〜中3の漢字をお試しください。'
        : 'この範囲の漢字が見つかりませんでした。別の学年をえらんでください。';
      $('b-print').disabled = true;
      return;
    }

    var lv = LEVELS.filter(function (l) { return l.id === levelId; })[0] || { label: levelId, kyu: '' };
    var title = '漢字テスト';
    var sub = custom
      ? '学校の漢字・' + KIND_LABEL[state.kind] + '・全' + items.length + '問'
      : lv.label + (lv.kyu ? '（' + lv.kyu + '）' : '') + '・' + KIND_LABEL[state.kind]
        + '・全' + items.length + '問' + (withBelow ? '／下の学年もふくむ' : '');

    var qPages = chunk(items, 10);
    var aPages = chunk(items, 20);

    var qHtml = qPages.map(function (pg, pi) {
      var s2 = sub + (qPages.length > 1 ? '　（' + (pi + 1) + '／' + qPages.length + '枚目）' : '');
      return '<div class="sheet">' + sheetHead(title, s2, name, false)
        + '<p class="sheet-note">' + sheetNote(items) + '</p>'
        + '<ol class="qs" style="counter-reset:q ' + (pi * 10) + '">'
        + pg.map(function (it, i) { return questionHtml(it, pi * 10 + i, levelId, withBelow, poolArr); }).join('')
        + '</ol></div>';
    }).join('');

    var aHtml = aPages.map(function (pg, pi) {
      var s2 = sub + (aPages.length > 1 ? '　（' + (pi + 1) + '／' + aPages.length + '枚目）' : '');
      return '<div class="sheet">' + sheetHead(title + '　答え', s2, name, true)
        + '<p class="sheet-note">書けていたら○。まちがえた問題は、もう一度おなじ紙でやってみましょう。</p>'
        + '<ol class="qs" style="counter-reset:q ' + (pi * 20) + '">'
        + pg.map(function (it, i) { return answerHtml(it, pi * 20 + i); }).join('')
        + '</ol></div>';
    }).join('');

    $('out').innerHTML = qHtml + aHtml;
    $('b-print').disabled = false;

    var pages = qPages.length + aPages.length;
    var msg = custom
      ? '学校の漢字 ' + items.length + '字から、' + items.length + '問つくりました。'
      : 'できました。';
    if (custom && custom.missing.length) {
      msg += 'この字はまだ入っていません：' + custom.missing.join('・') + '。';
    }
    msg += '「印刷する」でA4 ' + pages + '枚（問題' + qPages.length + '・答え' + aPages.length + '）になります。';
    $('msg').textContent = msg;
  }

  // ===== 画面の組み立て =====
  function initLevels() {
    var sel = $('f-level');
    sel.innerHTML = LEVELS.map(function (l) {
      return '<option value="' + esc(l.id) + '">' + esc(l.label) + (l.kyu ? '　' + esc(l.kyu) : '') + '</option>';
    }).join('');
    sel.value = '小2';
    noteLevel();
    syncExample();
    sel.addEventListener('change', function () { noteLevel(); syncExample(); });
  }

  // 例文の中には、上の学年の漢字が混じることがある。低学年は読みだけの形を既定にする。
  function useExample() {
    var box = $('f-example');
    return box ? box.checked : true;
  }

  function syncExample() {
    var id = $('f-level').value;
    var box = $('f-example');
    if (box) box.checked = (id !== '小1' && id !== '小2');
  }

  function noteLevel() {
    var id = $('f-level').value;
    var n = pool(id, false).length;
    var lv = LEVELS.filter(function (l) { return l.id === id; })[0] || {};
    var all = pool(id, true).length;
    $('level-note').textContent = lv.label + 'で習う漢字は ' + n + '字。'
      + (lv.kyu ? lv.kyu + 'は、下の学年もあわせた ' + all + '字が範囲です（下のチェックを入れるとその形）。' : '');
  }

  function initSeg(id, attr, onPick) {
    var box = $(id);
    box.addEventListener('click', function (e) {
      var b = e.target.closest('.seg-btn');
      if (!b) return;
      Array.prototype.forEach.call(box.querySelectorAll('.seg-btn'), function (x) { x.classList.remove('on'); });
      b.classList.add('on');
      onPick(b.getAttribute(attr));
    });
  }

  var KIND_NOTE = {
    write: '文の〇〇に、漢字を書きます。',
    read: '漢字を見て、読みをひらがなで書きます。',
    choice: '読みに合う漢字を、4つからえらんで○をつけます（低学年向け）。',
    mix: '書く・読み・えらぶを 順番にまぜて出します。'
  };

  function boot() {
    if (!Bank || !ALL.length) {
      $('msg').textContent = '問題のデータが読みこめませんでした。ページを読みこみ直してください。';
      return;
    }
    initLevels();
    initSeg('f-kind', 'data-kind', function (v) { state.kind = v; $('kind-note').textContent = KIND_NOTE[v] || ''; });
    initSeg('f-count', 'data-count', function (v) { state.count = Number(v); });
    $('b-make').addEventListener('click', render);
    var cf = $('f-chars');
    if (cf) cf.addEventListener('input', function () {
      var n = customChars().length;
      $('chars-note').textContent = n
        ? n + '字 入っています。この字だけで ' + n + '問つくります（上の「どこの漢字から出す？」と「問題の数」は使いません）。'
        : '空のままなら、上でえらんだ学年から出します。';
    });
    $('b-print').addEventListener('click', function () { window.print(); });

    var ob = $('b-ocr');
    if (ob) ob.addEventListener('click', function () {
      var t = $('ocr-text').textContent;
      function done() { ob.textContent = 'コピーしました'; setTimeout(function () { ob.textContent = 'この文をコピー'; }, 1800); }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(t).then(done, fallback);
      } else { fallback(); }
      function fallback() {
        var ta = document.createElement('textarea');
        ta.value = t; document.body.appendChild(ta); ta.select();
        try { document.execCommand('copy'); done(); } catch (e) { }
        document.body.removeChild(ta);
      }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
