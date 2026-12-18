// render.js — painting the duel. Builds the table, heroes, boards and hands from game
// state on every change; main.js owns input and tells render what is selected or legal.
// Card art is inline SVG glyphs (one per card family) tinted by the card's hue, so the
// game ships no image files and every card reads at thumbnail size.
(function () {
  'use strict';
  var EF = (window.EF = window.EF || {});

  // Simple bold silhouettes on a 24x24 grid, drawn in currentColor.
  var GLYPHS = {
    imp: 'M4 3l3 5a8 8 0 1 1 10 0l3-5-1 7a8 8 0 1 1-14 0z M9 13h.01M15 13h.01',
    sprite: 'M12 2l2.4 6.2L21 9l-5 4.4L17.5 20 12 16.6 6.5 20 8 13.4 3 9l6.6-.8z',
    hound: 'M3 8l5-3 3 3h6l4 4-2 2h-4l1 7h-3l-2-6H8l-1 6H4l1-7-3-2z',
    sentinel: 'M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z M12 6l4 1.6V11c0 3-1.8 5.4-4 6.6C9.8 16.4 8 14 8 11V7.6z',
    acolyte: 'M12 2c2 3 3 4.6 3 6.4A3 3 0 0 1 9 8.4C9 6.6 10 5 12 2z M8 13h8v9H8z M8 13c1.4 1.6 2.6 1.6 4 0 1.4 1.6 2.6 1.6 4 0',
    knight: 'M12 2a7 7 0 0 1 7 7v9l-3-2-2 3-2-3-2 3-2-3-3 2V9a7 7 0 0 1 7-7z M8 11h8v2H8z',
    witch: 'M12 2l7 12H5z M3 17h18v2.4H3z M10 21h4v1.6h-4z',
    brute: 'M4 21L7 9l5-6 5 6 3 12z M9 21l3-7 3 7z',
    golem: 'M7 4h10l2 6-2 11H7L5 10z M9 10h2v2H9zM13 10h2v2h-2z M10 16h4v2h-4z',
    phoenix: 'M12 21c-1-4-5-5-8-9 3 0 5 1 6 2C9 10 10 5 14 2c0 4 1 6 3 8 1.6-1 3-1.4 4-1.4C20 13 16 17 12 21z',
    dragon: 'M3 20c4-1 6-4 6-8L5 8l6 1c1-3 4-6 8-7-1 3 0 5 2 7l-4 2c1 4-1 8-5 9l1 2H6l1-2z',
    bolt: 'M13 2L4 14h6l-1 8 9-12h-6z',
    kindle: 'M5 3h13a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H5z M8 7h8v2H8zM8 11h8v2H8zM8 15h5v2H8z',
    renewal: 'M12 21C6 16 3 12.6 3 8.8A4.8 4.8 0 0 1 12 6a4.8 4.8 0 0 1 9 2.8C21 12.6 18 16 12 21z',
    banner: 'M5 2h2.4v20H5z M7.4 3H20l-3.4 4L20 11H7.4z',
    lance: 'M20 2l2 2-9.5 9.5 2 2L12 20l-1-3.5L2 21l4.5-9L3 11l4.5 2.5z',
    storm: 'M7 18a5 5 0 1 1 .9-9.9A6 6 0 0 1 19.6 10 4.4 4.4 0 0 1 18 18z M12 14l-2.4 4h2L10 22l4.6-5.4h-2.2L14 14z',
    flame: 'M12 2c1 4 6 6.4 6 11a6 6 0 1 1-12 0c0-2.4 1.2-4.2 2.6-6C9.4 8.6 10 10 11 11c-.4-3.4-.2-6.4 1-9z',
    sword: 'M4 20l2.6-.6L20 6V3h-3L3.6 16.4z M3 21l2-2 1.4 1.4L4.4 22.4z',
    heart: 'M12 21C6 16 3 12.6 3 8.8A4.8 4.8 0 0 1 12 6a4.8 4.8 0 0 1 9 2.8C21 12.6 18 16 12 21z',
    shield: 'M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z',
    skull: 'M12 2a8 8 0 0 1 8 8c0 3-1.6 5-4 6v4h-8v-4c-2.4-1-4-3-4-6a8 8 0 0 1 8-8z M8.6 12.4a1.9 1.9 0 1 0 0-3.8 1.9 1.9 0 0 0 0 3.8zM15.4 12.4a1.9 1.9 0 1 0 0-3.8 1.9 1.9 0 0 0 0 3.8z',
    crown: 'M3 18l-1-9 6 4 4-7 4 7 6-4-1 9z M4 20h16v2H4z',
  };

  EF.glyph = function glyph(name, cls) {
    var path = GLYPHS[name] || GLYPHS.flame;
    return '<svg class="glyph ' + (cls || '') + '" viewBox="0 0 24 24" aria-hidden="true">' +
      '<path d="' + path + '"/></svg>';
  };

  function esc(text) {
    return String(text).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }
  EF.esc = esc;

  function keywordTags(keywords) {
    return keywords.map(function (k) {
      return '<span class="kw kw-' + k + '">' + (k === 'guard' ? 'GUARD' : 'RUSH') + '</span>';
    }).join('');
  }

  // A full hand card: cost orb, name, art window, rules text, attack/health badges.
  EF.handCardHtml = function handCardHtml(card, opts) {
    var def = EF.cardDef(card.id);
    var classes = ['card', 'kind-' + def.kind, 'rarity-' + def.rarity];
    if (opts.playable) classes.push('playable');
    if (opts.selected) classes.push('selected');
    if (opts.unplayable) classes.push('unplayable');
    var stats = def.kind === 'creature'
      ? '<span class="badge badge-atk">' + EF.glyph('sword') + def.attack + '</span>' +
        '<span class="badge badge-hp">' + EF.glyph('heart') + def.health + '</span>'
      : '<span class="badge badge-spell">' + EF.glyph('flame') + 'SPELL</span>';
    return '<button type="button" class="' + classes.join(' ') + '" data-hand-uid="' + card.uid + '"' +
      ' style="--hue:' + def.hue + '" aria-label="' + esc(def.name) + ', cost ' + def.cost + '">' +
      '<span class="cost-orb">' + def.cost + '</span>' +
      '<span class="card-name">' + esc(def.name) + '</span>' +
      '<span class="card-art">' + EF.glyph(def.art, 'art-glyph') + keywordTags(def.keywords) + '</span>' +
      '<span class="card-text">' + esc(def.text) + '</span>' +
      '<span class="card-stats">' + stats + '</span>' +
      (opts.hotkey ? '<span class="hotkey">' + opts.hotkey + '</span>' : '') +
      '</button>';
  };

  // A minion on the board: compact card with live attack/health and status rings.
  EF.minionHtml = function minionHtml(minion, opts) {
    var classes = ['minion', 'rarity-' + minion.rarity];
    if (opts.ready) classes.push('ready');
    if (opts.selected) classes.push('selected');
    if (opts.targetable) classes.push('targetable');
    if (opts.sleeping) classes.push('sleeping');
    if (minion.health < minion.maxHealth) classes.push('wounded');
    return '<button type="button" class="' + classes.join(' ') + '" data-minion-uid="' + minion.uid + '"' +
      ' data-side="' + opts.side + '" style="--hue:' + minion.hue + '"' +
      ' aria-label="' + esc(minion.name) + ', ' + minion.attack + ' attack, ' + minion.health + ' health">' +
      '<span class="minion-art">' + EF.glyph(minion.art, 'art-glyph') + keywordTags(minion.keywords) + '</span>' +
      '<span class="minion-name">' + esc(minion.name) + '</span>' +
      '<span class="badge badge-atk">' + EF.glyph('sword') + minion.attack + '</span>' +
      '<span class="badge badge-hp">' + EF.glyph('heart') + minion.health + '</span>' +
      (opts.sleeping ? '<span class="sleep-tag">Zzz</span>' : '') +
      '</button>';
  };

  function energyPips(side) {
    var pips = '';
    for (var i = 0; i < EF.MAX_ENERGY; i++) {
      var state = i < side.energy ? 'full' : (i < side.maxEnergy ? 'spent' : 'locked');
      pips += '<span class="pip pip-' + state + '"></span>';
    }
    return '<span class="energy" title="Energy">' + pips +
      '<span class="energy-num">' + side.energy + '/' + side.maxEnergy + '</span></span>';
  }

  // Hero portrait block: emblem, name, title, big health badge, deck count.
  EF.heroHtml = function heroHtml(game, side, opts) {
    var isYou = side === game.you;
    var classes = ['hero', isYou ? 'hero-you' : 'hero-foe'];
    if (opts.targetable) classes.push('targetable');
    if (opts.activeTurn) classes.push('active-turn');
    if (side.health <= 8) classes.push('hero-low');
    return '<button type="button" class="' + classes.join(' ') + '" data-hero="' + (isYou ? 'you' : 'foe') + '"' +
      ' aria-label="' + esc(side.name) + ', ' + side.health + ' health">' +
      '<span class="hero-emblem">' + EF.glyph(isYou ? 'flame' : 'skull', 'hero-glyph') + '</span>' +
      '<span class="hero-meta"><span class="hero-name">' + esc(side.name) + '</span>' +
      '<span class="hero-title">' + esc(side.title) + '</span>' +
      '<span class="hero-deck">Deck ' + side.deck.length + ' · Hand ' + side.hand.length + '</span></span>' +
      '<span class="hero-hp">' + EF.glyph('heart') + '<strong>' + side.health + '</strong></span>' +
      '</button>';
  };

  function boardHtml(game, side, view) {
    var sideKey = side === game.you ? 'you' : 'foe';
    if (!side.board.length) {
      return '<div class="board-empty">' + (sideKey === 'you'
        ? 'Your board is empty — play a creature card below.'
        : 'The Warden has no minions.') + '</div>';
    }
    return side.board.map(function (m) {
      return EF.minionHtml(m, {
        side: sideKey,
        ready: sideKey === 'you' && m.canAttack && game.turn === 'you' && !view.busy,
        sleeping: m.justPlayed,
        selected: view.selectedAttackerUid === m.uid,
        targetable: view.legalTargets.has(sideKey + ':' + m.uid),
      });
    }).join('');
  }

  function foeHandHtml(game) {
    var backs = '';
    for (var i = 0; i < game.foe.hand.length; i++) {
      backs += '<span class="card-back">' + EF.glyph('flame') + '</span>';
    }
    return backs || '<span class="foe-hand-empty">no cards</span>';
  }

  // Repaints the whole battle screen from state + the current selection view.
  EF.renderBattle = function renderBattle(game, view) {
    var $ = function (id) { return document.getElementById(id); };

    $('foe-hero').innerHTML = EF.heroHtml(game, game.foe, {
      targetable: view.legalTargets.has('foe:hero'),
      activeTurn: game.turn === 'foe',
    });
    $('foe-hand').innerHTML = foeHandHtml(game);
    $('foe-energy').innerHTML = energyPips(game.foe);
    $('foe-board').innerHTML = boardHtml(game, game.foe, view);
    $('you-board').innerHTML = boardHtml(game, game.you, view);
    $('you-hero').innerHTML = EF.heroHtml(game, game.you, {
      targetable: view.legalTargets.has('you:hero'),
      activeTurn: game.turn === 'you',
    });
    $('you-energy').innerHTML = energyPips(game.you);

    $('round-label').textContent = 'ROUND ' + game.round;
    $('turn-label').textContent = game.over
      ? 'Duel decided'
      : (game.turn === 'you' ? 'Your turn' : 'The Warden moves…');
    $('turn-label').className = 'turn-label ' + (game.turn === 'you' ? 'turn-you' : 'turn-foe');

    var hand = game.you.hand.map(function (card, i) {
      var blocker = game.turn === 'you' && !view.busy
        ? EF.playBlocker(game, game.you, card) : 'wait';
      return EF.handCardHtml(card, {
        playable: !blocker,
        unplayable: !!blocker,
        selected: view.selectedCardUid === card.uid,
        hotkey: i + 1,
      });
    }).join('');
    $('you-hand').innerHTML = hand ||
      '<div class="hand-empty">Your hand is empty. End the turn to draw.</div>';

    var powerBlocker = game.turn === 'you' && !view.busy
      ? EF.heroPowerBlocker(game, game.you) : 'wait';
    var powerBtn = $('hero-power');
    powerBtn.disabled = !!powerBlocker;
    powerBtn.classList.toggle('selected', view.targeting === 'power');
    $('hero-power-cost').textContent = EF.HERO_POWER_COST;

    var endBtn = $('end-turn');
    endBtn.disabled = game.turn !== 'you' || view.busy || !!game.over;
    endBtn.textContent = game.turn === 'you' ? 'End Turn' : 'Warden…';

    $('hint-bar').textContent = view.hint || '';
    $('battle-log').innerHTML = game.log.slice(-9).map(function (line) {
      return '<li>' + esc(line) + '</li>';
    }).join('');
    var logEl = $('battle-log');
    logEl.scrollTop = logEl.scrollHeight;
  };

  // Title screen: three showcase cards fanned under the logo, dealt from the real pool.
  EF.renderTitleShowcase = function renderTitleShowcase() {
    var showcase = ['ashenDragon', 'phoenixHerald', 'obsidianGolem', 'firestorm', 'pyreKnight'];
    document.getElementById('title-cards').innerHTML = showcase.map(function (id, i) {
      var def = EF.cardDef(id);
      return '<div class="showcase-card" style="--hue:' + def.hue + ';--tilt:' + (i - 2) * 7 + 'deg">' +
        '<span class="cost-orb">' + def.cost + '</span>' +
        '<span class="card-name">' + esc(def.name) + '</span>' +
        '<span class="card-art">' + EF.glyph(def.art, 'art-glyph') + keywordTags(def.keywords) + '</span>' +
        '<span class="card-text">' + esc(def.text) + '</span>' +
        (def.kind === 'creature'
          ? '<span class="card-stats"><span class="badge badge-atk">' + EF.glyph('sword') + def.attack + '</span>' +
            '<span class="badge badge-hp">' + EF.glyph('heart') + def.health + '</span></span>'
          : '<span class="card-stats"><span class="badge badge-spell">' + EF.glyph('flame') + 'SPELL</span></span>') +
        '</div>';
    }).join('');
  };

  // End screen: verdict, flavour line, and the duel's numbers in big type.
  EF.renderEnd = function renderEnd(game) {
    var won = game.over === 'you';
    document.getElementById('end-emblem').innerHTML =
      EF.glyph(won ? 'crown' : 'skull', 'end-glyph');
    document.getElementById('end-title').textContent = won ? 'VICTORY' : 'DEFEAT';
    document.getElementById('end-title').className = 'end-title ' + (won ? 'end-win' : 'end-lose');
    document.getElementById('end-flavour').textContent = won
      ? 'The Ashen Warden crumbles to cinders. The last ember still burns — because of you.'
      : 'The cold court closes over the last ember. Shuffle up and take your revenge.';
    document.getElementById('end-stats').innerHTML = [
      ['Rounds', game.stats.rounds],
      ['Damage dealt', game.stats.damageDealt],
      ['Cards played', game.stats.cardsPlayed],
      ['Minions summoned', game.stats.minionsSummoned],
      ['Your health', Math.max(0, game.you.health)],
      ['Warden health', Math.max(0, game.foe.health)],
    ].map(function (pair) {
      return '<div class="stat"><strong>' + pair[1] + '</strong><span>' + pair[0] + '</span></div>';
    }).join('');
  };
})();
