// ai.js — the Ashen Warden's brain. It plans one action at a time so main.js can animate
// each step and the player can read what the Warden is doing and counter it next turn.
// Priorities are plain to see: lethal first, then removal, then the biggest affordable
// creature, then trades that come out ahead, then pressure on the hero.
(function () {
  'use strict';
  var EF = (window.EF = window.EF || {});

  function refOf(game, side, minion) {
    return { side: side === game.you ? 'you' : 'foe', uid: minion.uid };
  }

  function heroRef(game, side) {
    return { side: side === game.you ? 'you' : 'foe', hero: true };
  }

  // Total damage the Warden could push at the hero this turn if nothing blocks it.
  function faceDamage(game, side) {
    var total = side.board.reduce(function (sum, m) {
      return sum + (m.canAttack ? m.attack : 0);
    }, 0);
    side.hand.forEach(function (card) {
      var def = EF.cardDef(card.id);
      if (def.id === 'sparkBolt' && def.cost <= side.energy) total += 2;
      if (def.id === 'flameAcolyte' && def.cost <= side.energy) total += 1;
    });
    if (!side.heroPowerUsed && side.energy >= EF.HERO_POWER_COST) total += 1;
    return total;
  }

  // Picks a target for a targeted spell: finish a threatening minion, else go face.
  function spellTarget(game, side, def) {
    var foe = EF.other(game, side);
    var damage = def.effect === 'damage4minion' ? 4 : 2;
    var killable = foe.board
      .filter(function (m) { return m.health <= damage; })
      .sort(function (a, b) { return b.attack - a.attack; });
    if (def.target === 'minion') {
      var best = killable[0] ||
        foe.board.slice().sort(function (a, b) { return b.attack - a.attack; })[0];
      return best ? refOf(game, foe, best) : null;
    }
    // Spark Bolt: remove a real threat, otherwise save it unless it is lethal.
    if (killable.length && killable[0].attack >= 3) return refOf(game, foe, killable[0]);
    if (foe.health <= 2) return heroRef(game, foe);
    return null; // hold the bolt
  }

  // Should the Warden cast this spell right now? Returns a target (or 'none') or null.
  function spellPlan(game, side, card) {
    var def = EF.cardDef(card.id);
    var foe = EF.other(game, side);
    switch (def.id) {
      case 'sparkBolt':
      case 'cinderLance': {
        var target = spellTarget(game, side, def);
        return target ? { target: target } : null;
      }
      case 'firestorm':
        return foe.board.length >= 2 ? { target: null } : null;
      case 'renewal':
        return side.health <= 14 ? { target: null } : null;
      case 'warBanner':
        return side.board.length >= 2 ? { target: null } : null;
      case 'kindle':
        return side.hand.length <= 5 ? { target: null } : null;
      default:
        return { target: null };
    }
  }

  // The next card the Warden wants to play, biggest first, or null to stop playing cards.
  EF.aiNextPlay = function aiNextPlay(game, side) {
    var playable = side.hand
      .filter(function (card) { return !EF.playBlocker(game, side, card); })
      .sort(function (a, b) { return EF.cardDef(b.id).cost - EF.cardDef(a.id).cost; });
    for (var i = 0; i < playable.length; i++) {
      var def = EF.cardDef(playable[i].id);
      if (def.kind === 'creature') return { cardUid: playable[i].uid, target: null };
      var plan = spellPlan(game, side, playable[i]);
      if (plan) return { cardUid: playable[i].uid, target: plan.target };
    }
    return null;
  };

  // The next attack: lethal to the hero, a Guard that must fall, a trade the Warden
  // survives or wins on value, otherwise pressure on the hero.
  EF.aiNextAttack = function aiNextAttack(game, side) {
    var foe = EF.other(game, side);
    var attackers = side.board.filter(function (m) { return m.canAttack && m.attack > 0; });
    if (!attackers.length) return null;
    var legal = EF.attackTargets(game, side);
    var heroLegal = legal.some(function (t) { return t.hero; });

    if (heroLegal && faceDamage(game, side) >= foe.health) {
      return { attackerUid: attackers[0].uid, target: heroRef(game, foe) };
    }

    // A Guard blocks the way: send the smallest attacker that kills it, else chip it
    // with the toughest body so the trade hurts least.
    var guards = foe.board.filter(function (m) { return m.keywords.indexOf('guard') !== -1; });
    if (guards.length) {
      var guard = guards.slice().sort(function (a, b) { return a.health - b.health; })[0];
      var killer = attackers
        .filter(function (m) { return m.attack >= guard.health; })
        .sort(function (a, b) { return a.attack - b.attack; })[0];
      var chosen = killer ||
        attackers.slice().sort(function (a, b) { return b.health - a.health; })[0];
      return { attackerUid: chosen.uid, target: refOf(game, foe, guard) };
    }

    // Favourable trade: kill a minion and live, or trade up in attack value.
    for (var i = 0; i < attackers.length; i++) {
      var m = attackers[i];
      var prey = foe.board
        .filter(function (e) {
          return e.health <= m.attack && (e.attack < m.health || e.attack > m.attack);
        })
        .sort(function (a, b) { return b.attack - a.attack; })[0];
      if (prey) return { attackerUid: m.uid, target: refOf(game, foe, prey) };
    }

    // Nothing better: every remaining attacker pressures the hero.
    return { attackerUid: attackers[0].uid, target: heroRef(game, foe) };
  };

  // Hero power: finish a 1-health threat, or ping the hero when energy would waste.
  EF.aiHeroPower = function aiHeroPower(game, side) {
    if (EF.heroPowerBlocker(game, side)) return null;
    var foe = EF.other(game, side);
    var prey = foe.board
      .filter(function (m) { return m.health === 1 && m.attack >= 2; })
      .sort(function (a, b) { return b.attack - a.attack; })[0];
    if (prey) return { target: refOf(game, foe, prey) };
    if (side.energy >= EF.HERO_POWER_COST && !EF.aiNextPlay(game, side)) {
      return { target: heroRef(game, foe) };
    }
    return null;
  };
})();
