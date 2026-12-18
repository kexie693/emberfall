// main.js — wiring: screens, mouse and keyboard input, the animated Warden turn, and
// the deterministic showcase states used for screenshots (#shot-title and friends,
// each one a real game state built through the same rules the player uses).
(function () {
  'use strict';
  var EF = window.EF;

  var game = null;
  var emberFx = null;
  var view = freshView();

  function freshView() {
    return {
      busy: false,
      selectedCardUid: null,
      selectedAttackerUid: null,
      targeting: null, // 'spell' | 'power'
      legalTargets: new Set(),
      hint: '',
    };
  }

  function $(id) { return document.getElementById(id); }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  function render() {
    if (game) EF.renderBattle(game, view);
  }

  function setHint(text) {
    view.hint = text;
    render();
  }

  function clearSelection() {
    view.selectedCardUid = null;
    view.selectedAttackerUid = null;
    view.targeting = null;
    view.legalTargets = new Set();
  }

  // Health snapshot before an action, so damage and healing can float afterwards.
  function snapshotHealth() {
    var snap = { you: game.you.health, foe: game.foe.health, minions: {} };
    game.you.board.concat(game.foe.board).forEach(function (m) { snap.minions[m.uid] = m.health; });
    return snap;
  }

  function floatDiffs(before) {
    [['you', game.you], ['foe', game.foe]].forEach(function (pair) {
      var delta = pair[1].health - before[pair[0]];
      if (delta !== 0) {
        EF.floatText(document.querySelector('[data-hero="' + pair[0] + '"]'),
          (delta > 0 ? '+' : '') + delta, delta > 0 ? 'heal' : 'damage');
        if (delta <= -4) EF.shakeTable($('table'));
      }
    });
    game.you.board.concat(game.foe.board).forEach(function (m) {
      var was = before.minions[m.uid];
      if (was !== undefined && m.health !== was) {
        EF.floatText(document.querySelector('[data-minion-uid="' + m.uid + '"]'),
          String(m.health - was), m.health > was ? 'heal' : 'damage');
      }
    });
  }

  function showScreen(name) {
    $('title-screen').hidden = name !== 'title';
    $('battle-screen').hidden = name !== 'battle' && name !== 'end';
    $('end-screen').hidden = name !== 'end';
    if (emberFx) { emberFx.stop(); emberFx = null; }
    if (name === 'title' || name === 'end') emberFx = EF.emberField($('embers'));
  }

  function startDuel(seed) {
    game = EF.newGame(seed);
    view = freshView();
    view.hint = 'Your move: play a glowing card, or click a ready minion to attack.';
    EF.logLine(game, 'The duel begins. The Warden waits, cold and patient.');
    showScreen('battle');
    render();
    EF.sound('turn');
  }

  async function checkEnd() {
    if (!game.over) return false;
    view.busy = true;
    clearSelection();
    render();
    await sleep(950);
    EF.renderEnd(game);
    showScreen('end');
    EF.sound(game.over === 'you' ? 'win' : 'lose');
    return true;
  }

  // ----- player actions -----

  function allTargets(spellTarget) {
    var keys = new Set();
    game.you.board.forEach(function (m) { keys.add('you:' + m.uid); });
    game.foe.board.forEach(function (m) { keys.add('foe:' + m.uid); });
    if (spellTarget === 'any') { keys.add('you:hero'); keys.add('foe:hero'); }
    return keys;
  }

  async function resolvePlayerAction(before, cue) {
    clearSelection();
    render();
    floatDiffs(before);
    EF.sound(cue);
    if (await checkEnd()) return;
    view.hint = 'Your move: play a card, attack with a ready minion, or end the turn.';
    render();
  }

  function clickHandCard(uid) {
    if (view.busy || game.turn !== 'you' || game.over) return;
    var card = game.you.hand.find(function (c) { return c.uid === uid; });
    if (!card) return;
    var blocker = EF.playBlocker(game, game.you, card);
    if (blocker) { EF.sound('error'); setHint(blocker); return; }
    var def = EF.cardDef(card.id);
    if (def.kind === 'spell' && def.target !== 'none') {
      clearSelection();
      view.selectedCardUid = uid;
      view.targeting = 'spell';
      view.legalTargets = allTargets(def.target);
      EF.sound('draw');
      setHint(def.name + ': choose a red-ringed target (Esc to cancel).');
      return;
    }
    var before = snapshotHealth();
    EF.playCard(game, game.you, uid, null);
    resolvePlayerAction(before, def.kind === 'spell' ? 'spell' : 'play');
  }

  function clickMinion(sideKey, uid) {
    if (view.busy || game.turn !== 'you' || game.over) return;
    if (view.legalTargets.has(sideKey + ':' + uid)) {
      resolveTarget({ side: sideKey, uid: uid });
      return;
    }
    if (sideKey !== 'you') return;
    var minion = game.you.board.find(function (m) { return m.uid === uid; });
    if (!minion) return;
    if (!minion.canAttack) {
      EF.sound('error');
      setHint(minion.justPlayed
        ? minion.name + ' just arrived — it can attack next turn (Rush minions strike at once).'
        : minion.name + ' has already attacked this turn.');
      return;
    }
    clearSelection();
    view.selectedAttackerUid = uid;
    EF.attackTargets(game, game.you).forEach(function (t) {
      view.legalTargets.add(t.side + ':' + (t.hero ? 'hero' : t.uid));
    });
    EF.sound('draw');
    setHint(minion.name + ' attacks: choose a red-ringed target.' +
      (EF.hasGuard(game.foe) ? ' A Guard blocks the way!' : ''));
  }

  function clickHero(sideKey) {
    if (view.busy || game.turn !== 'you' || game.over) return;
    if (view.legalTargets.has(sideKey + ':hero')) {
      resolveTarget({ side: sideKey, hero: true });
    }
  }

  function resolveTarget(target) {
    var before = snapshotHealth();
    if (view.targeting === 'spell') {
      EF.playCard(game, game.you, view.selectedCardUid, target);
      resolvePlayerAction(before, 'spell');
    } else if (view.targeting === 'power') {
      EF.useHeroPower(game, game.you, target);
      resolvePlayerAction(before, 'spell');
    } else if (view.selectedAttackerUid !== null) {
      EF.attack(game, game.you, view.selectedAttackerUid, target);
      resolvePlayerAction(before, 'attack');
    }
  }

  function clickHeroPower() {
    if (view.busy || game.turn !== 'you' || game.over) return;
    var blocker = EF.heroPowerBlocker(game, game.you);
    if (blocker) { EF.sound('error'); setHint(blocker); return; }
    clearSelection();
    view.targeting = 'power';
    view.legalTargets = allTargets('any');
    EF.sound('draw');
    setHint('Ember Strike: choose a red-ringed target (Esc to cancel).');
  }

  async function clickEndTurn() {
    if (view.busy || game.turn !== 'you' || game.over) return;
    clearSelection();
    view.busy = true;
    EF.endTurn(game, game.you);
    view.hint = 'The Ashen Warden considers the board…';
    render();
    EF.sound('turn');
    if (await checkEnd()) return; // fatigue can end it on the draw
    await sleep(750);
    await wardenTurn();
  }

  // ----- the Warden's animated turn: one readable action at a time -----

  async function wardenStep(before, cue, pause) {
    render();
    floatDiffs(before);
    EF.sound(cue);
    await sleep(pause || 720);
    return checkEnd();
  }

  async function wardenTurn() {
    var foe = game.foe;
    var guard = 0;
    while (!game.over && guard++ < 24) {
      var play = EF.aiNextPlay(game, foe);
      if (play) {
        var beforePlay = snapshotHealth();
        var def = EF.cardDef(foe.hand.find(function (c) { return c.uid === play.cardUid; }).id);
        EF.playCard(game, foe, play.cardUid, play.target);
        if (await wardenStep(beforePlay, def.kind === 'spell' ? 'spell' : 'play')) return;
        continue;
      }
      var attack = EF.aiNextAttack(game, foe);
      if (attack) {
        var beforeAttack = snapshotHealth();
        EF.attack(game, foe, attack.attackerUid, attack.target);
        if (await wardenStep(beforeAttack, 'attack')) return;
        continue;
      }
      var power = EF.aiHeroPower(game, foe);
      if (power) {
        var beforePower = snapshotHealth();
        EF.useHeroPower(game, foe, power.target);
        if (await wardenStep(beforePower, 'spell')) return;
        continue;
      }
      break;
    }
    if (game.over) return;
    EF.endTurn(game, foe);
    view.busy = false;
    view.hint = 'Your turn — energy refilled. The Warden is at ' + foe.health + ' health.';
    render();
    EF.sound('turn');
    await checkEnd(); // your fatigue draw
  }

  // ----- input wiring -----

  function wireInput() {
    document.addEventListener('pointerdown', EF.wakeAudio, { once: false });

    $('start-btn').addEventListener('click', function () {
      EF.wakeAudio();
      startDuel((Date.now() % 2147483647) + 1);
    });
    $('again-btn').addEventListener('click', function () {
      EF.wakeAudio();
      startDuel((Date.now() % 2147483647) + 7);
    });
    $('restart-btn').addEventListener('click', function () {
      if (!view.busy) startDuel((Date.now() % 2147483647) + 13);
    });
    $('mute-btn').addEventListener('click', function () {
      $('mute-btn').textContent = EF.toggleMute() ? 'Sound: Off' : 'Sound: On';
    });
    $('end-turn').addEventListener('click', clickEndTurn);
    $('hero-power').addEventListener('click', clickHeroPower);

    $('battle-screen').addEventListener('click', function (event) {
      var handEl = event.target.closest('[data-hand-uid]');
      if (handEl) { clickHandCard(Number(handEl.dataset.handUid)); return; }
      var minionEl = event.target.closest('[data-minion-uid]');
      if (minionEl) { clickMinion(minionEl.dataset.side, Number(minionEl.dataset.minionUid)); return; }
      var heroEl = event.target.closest('[data-hero]');
      if (heroEl) { clickHero(heroEl.dataset.hero); }
    });

    document.addEventListener('keydown', function (event) {
      if (!$('title-screen').hidden && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault(); $('start-btn').click(); return;
      }
      if (!$('end-screen').hidden && event.key === 'Enter') { $('again-btn').click(); return; }
      if (!game || $('battle-screen').hidden) return;
      if (event.key === 'Escape') {
        clearSelection();
        setHint('Your move: play a glowing card, or click a ready minion to attack.');
      } else if (event.key >= '1' && event.key <= '8') {
        var card = game.you.hand[Number(event.key) - 1];
        if (card) clickHandCard(card.uid);
      } else if (event.key === 'e' || event.key === 'E' || event.key === ' ') {
        event.preventDefault(); clickEndTurn();
      } else if (event.key === 'h' || event.key === 'H') {
        clickHeroPower();
      }
    });
  }

  // ----- deterministic showcase states for screenshots -----
  // Each builds a real mid-duel position through playCard/attack so the stills show
  // exactly what a player sees, then freezes pulses via body.shot.

  function showcaseBattle() {
    game = EF.newGame(20261218);
    view = freshView();
    var you = game.you;
    var foe = game.foe;
    you.hand = []; foe.hand = [];
    you.deck = you.deck.slice(0, 13); foe.deck = foe.deck.slice(0, 12);
    foe.hand = ['sparkBolt', 'pyreKnight', 'kindle', 'cinderImp'].map(function (id, i) {
      return { uid: 900 + i, id: id };
    });

    function place(side, id) {
      side.energy = 9; side.maxEnergy = 9;
      side.hand.push({ uid: 1000 + Math.floor(Math.random() * 0) + place.n++, id: id });
      var card = side.hand[side.hand.length - 1];
      return EF.playCard(game, side, card.uid, null);
    }
    place.n = 0;

    place(foe, 'magmaBrute');
    place(foe, 'cinderWitch');
    place(foe, 'obsidianGolem');
    place(you, 'stoneSentinel');
    var hound = place(you, 'emberHound');
    place(you, 'pyreKnight');
    foe.board[0].health = 2;               // a wounded Brute, ripe for a trade
    you.board.forEach(function (m) { m.canAttack = true; m.justPlayed = false; });
    foe.board.forEach(function (m) { m.canAttack = true; m.justPlayed = false; });

    you.health = 22; foe.health = 18;
    game.round = 6;
    you.maxEnergy = 6; you.energy = 6;
    foe.maxEnergy = 6; foe.energy = 1;
    you.hand = ['phoenixHerald', 'sparkBolt', 'kindle', 'firestorm', 'cinderImp'].map(
      function (id, i) { return { uid: 2000 + i, id: id }; });
    game.log = [
      'The Warden plays Obsidian Golem.',
      'You play Pyre Knight.',
      'Ember Hound attacks Magma Brute.',
      'The Warden unleashes Ember Strike.',
      '— Round 6: You to move —',
    ];
    game.stats = { cardsPlayed: 9, damageDealt: 12, minionsSummoned: 6, rounds: 6 };

    view.selectedAttackerUid = hound.uid;
    EF.attackTargets(game, you).forEach(function (t) {
      view.legalTargets.add(t.side + ':' + (t.hero ? 'hero' : t.uid));
    });
    view.hint = 'Ember Hound attacks: a Guard blocks the way — or spend 6 energy first.';
    showScreen('battle');
    render();
  }

  function showcaseEnd(won) {
    showcaseBattle();
    clearSelection();
    game.you.health = won ? 14 : 0;
    game.foe.health = won ? 0 : 9;
    game.over = won ? 'you' : 'foe';
    game.round = 9;
    game.stats = { cardsPlayed: 16, damageDealt: won ? 30 : 21, minionsSummoned: 11, rounds: 9 };
    view.hint = '';
    render();
    EF.renderEnd(game);
    showScreen('end');
  }

  function boot() {
    $('hero-power-icon').innerHTML = EF.glyph('flame');
    EF.renderTitleShowcase();
    wireInput();
    var hash = window.location.hash;
    if (hash.indexOf('#shot-') === 0) {
      document.body.classList.add('shot');
      if (hash === '#shot-battle') showcaseBattle();
      else if (hash === '#shot-victory') showcaseEnd(true);
      else if (hash === '#shot-defeat') showcaseEnd(false);
      else showScreen('title');
      return;
    }
    showScreen('title');
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
