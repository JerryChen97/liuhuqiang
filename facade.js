// window.__app: a small, stable way for the browser checks (test/ui*.js) to read the page and to press its buttons, so that a check does not need to
// know how ui.js keeps its state (U, G) and does not break each time the page is rebuilt inside. Nothing here changes the game: state() and vm() only read,
// answer() and act() only find a button on the page and click it, the same way a player's click goes (ui.js's click handler does the rest). Players never see it.
// A classic script loaded after ui.js (index.html), so that it works from file:// as the rest of the page does. New browser checks use this and not U or G.
//
// __app.state(): a plain object (JSON can carry it), read fresh on every call. The field names are fixed; a new field may be added, none is renamed:
//   v          1, the version of this list
//   screen     'start' (the start page), 'saves' (the list of saved games), 'table' (a hand being played), 'result' (the result page of a hand),
//              'tutorial' (the tutorial layer is open over the start page)
//   mode       the rule set: on the start page the one chosen there, at the table the one being played ('qidong', 'lengjiang', ...)
//   seats      how many players (4 or 3)
//   phone      true for the portrait phone layout, false for the 1280 x 800 table
//   switches   the start page's switches: { fang, must, ming, pao, multi } (放炮, 放炮必胡, 打明跑, 跑牌自动进行, 一炮多响), true for on; and cap (放炮封顶), 100 or 200, 0 for a rule set
//              without it
//   rules      at the table: what the game was started with, { huDiscard, mustHuDiscard, mingPao, paoAuto, multiHu, paoCap, minHu }; null on the start page
//   speed      'slow', 'mid' or 'fast' (慢 中 快); fastest: true when the table's 速度 chip is on 最快
//   level      the computers' level: 'easy', 'normal' or 'hard' (简单 普通 困难)
//   autoArrange  true when the hand is laid out automatically (自动理牌), false for 手动理牌
//   round, dealer   the hand's number (第 N 局) and the dealer's seat; null on the start page
//   deck       cards left in the deck (剩 N 张); null on the start page
//   turn       the seat that is being asked (0, the player) or whose card is on the table; null when neither
//   table      the card on the table: { seat, card, src } (src 'flip' or 'discard'); null when there is none
//   ask        what the player is being asked, or null: { type, card, options, chooser, hu }
//                type     'discard' (打牌), 'hu' (胡), 'peng' (碰), 'chi' (吃), 'pao' (跑)
//                card     the card the question is about (null for 'discard')
//                options  'discard': the cards that may be played; 'chi': the ways to 吃 (each a list of groups of card numbers, as the engine gives them); otherwise []
//                chooser  true while the box that picks one of several ways to 吃 is open
//                hu       the 胡息 of the win that is offered ('hu' only, else null)
//   hand       the player's hand: 20 counts, one per card number (0-9 small 一..十, 10-19 big 壹..拾); null on the start page
//   players    per seat: { name, cards (in hand), melds: [{ kind, cards, hu }], discards: [card], score, dead, mingpao }; [] on the start page
//   result     on the result page: { type ('win' or 'huang'), winners: [seat], hu (the first winner's 胡息, null for huang), pays: [per seat], match (a 冷江 match
//              was settled with it) }; null elsewhere
//   lizhi      true while 立直 (冷江: 听牌) is on
//   flying     how many cards are flying right now (飞牌); 0 when none
//   msg        the line in the middle of the table, as text
// __app.answer(x): answers the question that is being asked, by clicking its buttons: 'discard' x = the card number to play (the card is clicked, then 打出
//   on the phone, or the card a second time on the desktop); 'hu' / 'peng' / 'pao' x = true (胡 / 碰 / 跑) or false (过); 'chi' x = the index of a way to 吃
//   in ask.options (吃, and the way in the box when there are several) or null (过). Throws when nothing is asked, the answer does not fit the question, the
//   button is not there or the click did not answer it. Returns true.
// __app.act(name): clicks the enabled button with data-act=name (start, next, menu, fast, autoarr, sv-open, ...), the one on the stage first. Throws when there
//   is none. Returns true. __app.pick(id) clicks the start page's button for the rule set id.
// __app.vm(): read-only results of the engine's own pure functions that the page draws: { ting } = Game.ting(0) (the waits of the player's hand) at the table,
//   null elsewhere. Nothing else yet.
// A phone held sideways has a layout of its own (landHtml in ui.js) and plays like the portrait one: `phone` is true for both.
(function () {
  const plain = (x) => (x == null ? null : JSON.parse(JSON.stringify(x)));
  const text = (html) => { const d = document.createElement('div'); d.innerHTML = html || ''; return d.textContent; };
  const tut = () => { try { return !!(window.TUT && TUT.state().open); } catch (e) { return false; } };
  function screen() {
    if (!U.started) return tut() ? 'tutorial' : U.sv ? 'saves' : 'start';
    return U.result ? 'result' : 'table';
  }
  function ask() {
    const p = U.pending; if (!p) return null;
    return { type: p.type, card: p.c != null ? p.c : null, options: p.type === 'discard' ? p.opts.slice() : p.type === 'chi' ? plain(p.plans) : [], chooser: !!U.chooser, hu: p.type === 'hu' && p.h ? p.h.hu : null };
  }
  function result() {
    const r = U.result; if (!r) return null;
    const winners = r.winners ? r.winners.map((w) => w.winner) : r.type === 'win' ? [r.winner] : [];
    const h = r.winners ? r.winners[0].h : r.h;
    return { type: r.type, winners, hu: h ? h.hu : null, pays: plain(r.pays) || [], match: !!U.match };
  }
  function state() {
    const on = U.started && G, p = U.pending;
    return {
      v: 1,
      screen: screen(),
      mode: on ? G.mode.id : U.pick,
      seats: on ? G.n : MODES[U.pick].n,
      phone: !!U.phone,
      switches: { fang: !!U.fang, must: !!U.must, ming: !!U.ming, pao: !!U.pao, multi: !!U.multi, cap: U.cap },
      rules: on ? { huDiscard: !!G.huDiscard, mustHuDiscard: !!G.mustHuDiscard, mingPao: !!G.mingPao, paoAuto: !!G.paoAuto, multiHu: !!G.multiHu, paoCap: G.paoCap, minHu: G.minHu } : null,
      speed: U.speed,
      fastest: !!U.fast,
      level: U.level,
      autoArrange: !!U.auto,
      round: on ? G.round : null,
      dealer: on ? G.dealer : null,
      deck: on ? G.deck.length : null,
      turn: on ? (p ? 0 : G.cur ? G.cur.p : null) : null,
      table: on && G.cur ? { seat: G.cur.p, card: G.cur.c, src: G.cur.src } : null,
      ask: on ? ask() : null,
      hand: on ? G.players[0].hand.slice() : null,
      players: on ? G.players.map((pl, i) => ({ name: NAMES[i], cards: pl.hand.reduce((a, b) => a + b, 0), melds: pl.melds.map((m) => ({ kind: m.kind, cards: m.cards.slice(), hu: m.hu })), discards: pl.discards.slice(), score: pl.score, dead: !!pl.dead, mingpao: !!pl.mingpao })) : [],
      result: on ? result() : null,
      lizhi: !!U.lizhi,
      flying: document.querySelectorAll('#stage .fly').length,
      msg: text(U.msg),
    };
  }
  const enabled = (sel) => [...document.querySelectorAll('#stage ' + sel)].find((b) => !b.disabled) || null;
  function press(sel, what) { const b = enabled(sel); if (!b) throw new Error('__app: no enabled ' + what + ' button (' + sel + ')'); b.click(); }
  function answer(x) {
    const p = U.pending; if (!p) throw new Error('__app.answer: nothing is asked');
    const t = p.type;
    if (t === 'discard') {
      if (p.opts.indexOf(x) < 0) throw new Error('__app.answer: card ' + x + ' cannot be played now (' + p.opts.join() + ')');
      const card = enabled('.fan button[data-t="' + x + '"]'); if (!card) throw new Error('__app.answer: card ' + x + ' is not in the hand on the page');
      const g = card.dataset.g, k = card.dataset.k;
      card.click();
      if (U.pending === p) {
        if (enabled('[data-act="play"]')) press('[data-act="play"]', '打出');
        else press('.fan button[data-g="' + g + '"][data-k="' + k + '"]', 'card');      // the desktop: a second click on the selected card plays it
      }
    } else if (t === 'hu' || t === 'peng' || t === 'pao') {
      if (typeof x !== 'boolean') throw new Error('__app.answer: ' + t + ' is answered with true or false');
      press(x ? '[data-act="' + t + '"]' : '[data-act="pass"]', x ? t : 'pass');
    } else if (t === 'chi') {
      if (x == null || x === false) press(U.chooser ? '.ov [data-act="pass"]' : '[data-act="pass"]', 'pass');
      else {
        if (!(x >= 0 && x < p.plans.length)) throw new Error('__app.answer: there is no way to 吃 number ' + x + ' (' + p.plans.length + ')');
        if (!U.chooser) press('[data-act="chi"]', '吃');
        if (U.pending === p) press('[data-plan="' + x + '"]', 'way to 吃');
      }
    } else throw new Error('__app.answer: unknown question ' + t);
    if (U.pending === p) throw new Error('__app.answer: the click did not answer the ' + t + ' question');
    return true;
  }
  function act(name) {
    const b = enabled('[data-act="' + name + '"]') || [...document.querySelectorAll('[data-act="' + name + '"]')].find((e) => !e.disabled);
    if (!b) throw new Error('__app.act: no enabled button ' + name);
    b.click(); return true;
  }
  function pick(id) { press('[data-mode="' + id + '"]', 'rule set'); return true; }
  function vm() { return U.started && G && !U.result ? { ting: plain(G.ting(0)) } : null; }
  window.__app = Object.freeze({ state, answer, act, pick, vm });
})();
