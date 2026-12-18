// state.js — Emberfall's rules engine. Pure game logic with no DOM: it owns the two
// duelists, their decks, hands and boards, and every legal transition between them.
// main.js and ai.js ask it what is legal and tell it what happened; render.js only reads.
(function () {
  'use strict';
  var EF = (window.EF = window.EF || {});

  EF.HERO_HEALTH = 30;
  EF.MAX_BOARD = 5;
  EF.MAX_HAND = 8;
  EF.MAX_ENERGY = 8;
  EF.HERO_POWER_COST = 2;

  // Small deterministic RNG so a seed always deals the same duel (screenshots rely on it).
  EF.makeRng = function makeRng(seed) {
    var s = (seed >>> 0) || 1;
    return function next() {
      s ^= s << 13; s >>>= 0;
      s ^= s >> 17;
      s ^= s << 5; s >>>= 0;
      return s / 4294967296;
    };
  };

  function shuffle(list, rng) {
    for (var i = list.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var tmp = list[i]; list[i] = list[j]; list[j] = tmp;
    }
    return list;
  }

  var uidCounter = 1;
  function nextUid() { return uidCounter++; }

  function makeDuelist(name, title, rng) {
    return {
      name: name,
      title: title,
      health: EF.HERO_HEALTH,
      maxHealth: EF.HERO_HEALTH,
      deck: shuffle(EF.buildDeckIds(), rng),
      hand: [],           // [{uid, id}]
      board: [],          // minions, see summon()
      energy: 0,
      maxEnergy: 0,
      fatigue: 0,
      heroPowerUsed: false,
    };
  }

  // A fresh duel. `you` moves first; the Warden draws an extra card to compensate.
  EF.newGame = function newGame(seed) {
    uidCounter = 1;
    var rng = EF.makeRng(seed);
    var game = {
      rng: rng,
      you: makeDuelist('You', 'Keeper of the Last Ember', rng),
      foe: makeDuelist('The Ashen Warden', 'Warden of the Cold Court', rng),
      turn: 'you',
      round: 1,
      over: null,         // 'you' | 'foe' once someone falls
      log: [],
      stats: { cardsPlayed: 0, damageDealt: 0, minionsSummoned: 0, rounds: 1 },
    };
    EF.drawCards(game, game.you, 4);
    EF.drawCards(game, game.foe, 5);
    EF.startTurn(game, game.you);
    return game;
  };

  EF.other = function other(game, side) {
    return side === game.you ? game.foe : game.you;
  };

  EF.logLine = function logLine(game, text) {
    game.log.push(text);
    if (game.log.length > 40) game.log.shift();
  };

  // Drawing from an empty deck burns the hero for escalating fatigue damage.
  EF.drawCards = function drawCards(game, side, count) {
    var drawn = [];
    for (var i = 0; i < count; i++) {
      if (side.deck.length === 0) {
        side.fatigue += 1;
        EF.damageHero(game, side, side.fatigue, 'fatigue');
        EF.logLine(game, side.name + ' has no cards left — fatigue burns for ' + side.fatigue + '.');
        continue;
      }
      var card = { uid: nextUid(), id: side.deck.pop() };
      if (side.hand.length >= EF.MAX_HAND) {
        EF.logLine(game, side.name + "'s hand is full — " + EF.cardDef(card.id).name + ' burns away.');
        continue;
      }
      side.hand.push(card);
      drawn.push(card);
    }
    return drawn;
  };

  EF.startTurn = function startTurn(game, side) {
    side.maxEnergy = Math.min(EF.MAX_ENERGY, side.maxEnergy + 1);
    side.energy = side.maxEnergy;
    side.heroPowerUsed = false;
    side.board.forEach(function (m) { m.canAttack = true; m.justPlayed = false; });
    if (side === game.you && game.round > 0) game.stats.rounds = game.round;
  };

  // Ends `side`'s turn and hands over: the next duelist gains energy and draws.
  EF.endTurn = function endTurn(game, side) {
    var next = EF.other(game, side);
    if (next === game.you) game.round += 1;
    game.turn = next === game.you ? 'you' : 'foe';
    EF.startTurn(game, next);
    EF.drawCards(game, next, 1);
    EF.logLine(game, '— Round ' + game.round + ': ' + next.name + ' to move —');
  };

  function summon(game, side, def) {
    var minion = {
      uid: nextUid(),
      id: def.id,
      name: def.name,
      attack: def.attack,
      health: def.health,
      maxHealth: def.health,
      keywords: def.keywords.slice(),
      art: def.art,
      hue: def.hue,
      rarity: def.rarity,
      canAttack: def.keywords.indexOf('rush') !== -1,
      justPlayed: def.keywords.indexOf('rush') === -1,
    };
    side.board.push(minion);
    if (side === game.you) game.stats.minionsSummoned += 1;
    return minion;
  }

  // Why a hand card cannot be played right now, or null when it can. Targeted spells
  // also need at least one legal target on the table.
  EF.playBlocker = function playBlocker(game, side, card) {
    var def = EF.cardDef(card.id);
    if (game.over) return 'The duel is over.';
    if (def.cost > side.energy) return 'Not enough energy.';
    if (def.kind === 'creature' && side.board.length >= EF.MAX_BOARD) return 'Your board is full.';
    if (def.kind === 'spell' && def.target === 'minion' &&
        game.you.board.length + game.foe.board.length === 0) return 'No minion to target.';
    return null;
  };

  // Plays a hand card. `target` is {side, uid} for a minion, {side, hero:true} for a
  // hero, or null for untargeted cards. Returns the summoned minion, if any.
  EF.playCard = function playCard(game, side, cardUid, target) {
    var index = side.hand.findIndex(function (c) { return c.uid === cardUid; });
    if (index === -1) return null;
    var card = side.hand[index];
    var def = EF.cardDef(card.id);
    if (EF.playBlocker(game, side, card)) return null;
    side.hand.splice(index, 1);
    side.energy -= def.cost;
    if (side === game.you) game.stats.cardsPlayed += 1;
    EF.logLine(game, side.name + ' plays ' + def.name + '.');
    var summoned = null;
    if (def.kind === 'creature') {
      summoned = summon(game, side, def);
      if (def.battlecry) EF.applyEffect(game, side, def.battlecry, target);
    } else {
      EF.applyEffect(game, side, def.effect, target);
    }
    EF.sweepDead(game);
    return summoned;
  };

  EF.findMinion = function findMinion(game, ref) {
    if (!ref || ref.hero) return null;
    var side = ref.side === 'you' ? game.you : game.foe;
    return side.board.find(function (m) { return m.uid === ref.uid; }) || null;
  };

  // Every spell and battlecry effect, in one place so cards.js stays declarative.
  EF.applyEffect = function applyEffect(game, side, effect, target) {
    var foe = EF.other(game, side);
    switch (effect) {
      case 'draw1': EF.drawCards(game, side, 1); break;
      case 'draw2': EF.drawCards(game, side, 2); break;
      case 'pingHero': EF.damageHero(game, foe, 1, side); break;
      case 'healHero3': EF.healHero(side, 3); break;
      case 'healHero6': EF.healHero(side, 6); break;
      case 'buffBoard':
        side.board.forEach(function (m) { m.attack += 1; });
        EF.logLine(game, side.name + "'s minions gain +1 attack.");
        break;
      case 'firestorm2':
        foe.board.slice().forEach(function (m) { EF.damageMinion(game, m, 2, side); });
        break;
      case 'damage2': EF.damageTarget(game, side, target, 2); break;
      case 'damage4minion': EF.damageTarget(game, side, target, 4); break;
      default: throw new Error('unknown effect: ' + effect);
    }
  };

  EF.damageTarget = function damageTarget(game, sourceSide, target, amount) {
    if (!target) return;
    if (target.hero) {
      EF.damageHero(game, target.side === 'you' ? game.you : game.foe, amount, sourceSide);
    } else {
      var minion = EF.findMinion(game, target);
      if (minion) EF.damageMinion(game, minion, amount, sourceSide);
    }
  };

  EF.damageHero = function damageHero(game, side, amount, sourceSide) {
    side.health -= amount;
    if (sourceSide === game.you && side === game.foe) game.stats.damageDealt += amount;
    if (side.health <= 0 && !game.over) {
      game.over = side === game.you ? 'foe' : 'you';
      EF.logLine(game, side.name + ' falls. The duel is decided.');
    }
  };

  EF.healHero = function healHero(side, amount) {
    side.health = Math.min(side.maxHealth, side.health + amount);
  };

  EF.damageMinion = function damageMinion(game, minion, amount, sourceSide) {
    minion.health -= amount;
    if (sourceSide === game.you) game.stats.damageDealt += amount;
  };

  // Removes dead minions from both boards; returns the fallen for animation.
  EF.sweepDead = function sweepDead(game) {
    var fallen = [];
    [game.you, game.foe].forEach(function (side) {
      side.board = side.board.filter(function (m) {
        if (m.health <= 0) { fallen.push(m); EF.logLine(game, m.name + ' is destroyed.'); return false; }
        return true;
      });
    });
    return fallen;
  };

  EF.hasGuard = function hasGuard(side) {
    return side.board.some(function (m) { return m.keywords.indexOf('guard') !== -1; });
  };

  // Legal attack targets for one of `side`'s minions: Guards first, else anything.
  EF.attackTargets = function attackTargets(game, side) {
    var foe = EF.other(game, side);
    var guards = foe.board.filter(function (m) { return m.keywords.indexOf('guard') !== -1; });
    var pool = guards.length ? guards : foe.board;
    var targets = pool.map(function (m) {
      return { side: foe === game.you ? 'you' : 'foe', uid: m.uid };
    });
    if (!guards.length) targets.push({ side: foe === game.you ? 'you' : 'foe', hero: true });
    return targets;
  };

  // One minion attacks a target; the defender strikes back with its own attack.
  EF.attack = function attack(game, side, attackerUid, target) {
    var attacker = side.board.find(function (m) { return m.uid === attackerUid; });
    if (!attacker || !attacker.canAttack || attacker.attack <= 0) return false;
    var legal = EF.attackTargets(game, side).some(function (t) {
      return t.side === target.side && t.uid === target.uid && !!t.hero === !!target.hero;
    });
    if (!legal) return false;
    attacker.canAttack = false;
    var foe = EF.other(game, side);
    if (target.hero) {
      EF.logLine(game, attacker.name + ' strikes ' + foe.name + ' for ' + attacker.attack + '.');
      EF.damageHero(game, foe, attacker.attack, side);
    } else {
      var defender = EF.findMinion(game, target);
      if (!defender) return false;
      EF.logLine(game, attacker.name + ' attacks ' + defender.name + '.');
      EF.damageMinion(game, defender, attacker.attack, side);
      EF.damageMinion(game, attacker, defender.attack, foe);
    }
    EF.sweepDead(game);
    return true;
  };

  // The Ember Strike hero power: 2 energy, 1 damage to any target, once a turn.
  EF.heroPowerBlocker = function heroPowerBlocker(game, side) {
    if (game.over) return 'The duel is over.';
    if (side.heroPowerUsed) return 'Ember Strike is spent this turn.';
    if (side.energy < EF.HERO_POWER_COST) return 'Not enough energy.';
    return null;
  };

  EF.useHeroPower = function useHeroPower(game, side, target) {
    if (EF.heroPowerBlocker(game, side)) return false;
    side.energy -= EF.HERO_POWER_COST;
    side.heroPowerUsed = true;
    EF.logLine(game, side.name + ' unleashes Ember Strike.');
    EF.damageTarget(game, side, target, 1);
    EF.sweepDead(game);
    return true;
  };
})();
