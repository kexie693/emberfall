// cards.js — the Emberfall card pool: every creature and spell either duelist can draw.
// A card definition is pure data. state.js turns a definition into a live card in a hand
// or a minion on the board; render.js paints it. `art` names a glyph drawn by render.js,
// `hue` tints the card's art window so families read apart at thumbnail size.
(function () {
  'use strict';
  var EF = (window.EF = window.EF || {});

  // Keywords: guard = enemies must attack this first; rush = may attack the turn it lands.
  // Effects: battlecry/effect strings are interpreted by state.js (damage, draw, heal,
  // firestorm, buff). `target` says what a spell (or battlecry) must be aimed at.
  EF.CARDS = {
    cinderImp: {
      id: 'cinderImp', name: 'Cinder Imp', kind: 'creature', cost: 1, attack: 2, health: 1,
      keywords: ['rush'], art: 'imp', hue: 18, rarity: 'common',
      text: 'Rush. It was already running before you called.',
    },
    ashSprite: {
      id: 'ashSprite', name: 'Ash Sprite', kind: 'creature', cost: 1, attack: 1, health: 2,
      keywords: [], art: 'sprite', hue: 265, rarity: 'common',
      text: 'Battlecry: draw a card.', battlecry: 'draw1',
    },
    emberHound: {
      id: 'emberHound', name: 'Ember Hound', kind: 'creature', cost: 2, attack: 3, health: 2,
      keywords: [], art: 'hound', hue: 28, rarity: 'common',
      text: 'It fetches sticks. The sticks are on fire.',
    },
    stoneSentinel: {
      id: 'stoneSentinel', name: 'Stone Sentinel', kind: 'creature', cost: 2, attack: 1, health: 5,
      keywords: ['guard'], art: 'sentinel', hue: 210, rarity: 'common',
      text: 'Guard. Carved from the courthouse steps.',
    },
    flameAcolyte: {
      id: 'flameAcolyte', name: 'Flame Acolyte', kind: 'creature', cost: 2, attack: 2, health: 3,
      keywords: [], art: 'acolyte', hue: 350, rarity: 'rare',
      text: 'Battlecry: deal 1 damage to the enemy hero.', battlecry: 'pingHero',
    },
    pyreKnight: {
      id: 'pyreKnight', name: 'Pyre Knight', kind: 'creature', cost: 3, attack: 3, health: 4,
      keywords: [], art: 'knight', hue: 42, rarity: 'rare',
      text: 'His oath was sworn over a very large candle.',
    },
    cinderWitch: {
      id: 'cinderWitch', name: 'Cinder Witch', kind: 'creature', cost: 3, attack: 2, health: 4,
      keywords: [], art: 'witch', hue: 290, rarity: 'rare',
      text: 'Battlecry: restore 3 health to your hero.', battlecry: 'healHero3',
    },
    magmaBrute: {
      id: 'magmaBrute', name: 'Magma Brute', kind: 'creature', cost: 4, attack: 5, health: 4,
      keywords: [], art: 'brute', hue: 8, rarity: 'rare',
      text: 'Negotiations with the Brute are brief.',
    },
    obsidianGolem: {
      id: 'obsidianGolem', name: 'Obsidian Golem', kind: 'creature', cost: 5, attack: 4, health: 8,
      keywords: ['guard'], art: 'golem', hue: 230, rarity: 'epic',
      text: 'Guard. The wall that walks toward you.',
    },
    phoenixHerald: {
      id: 'phoenixHerald', name: 'Phoenix Herald', kind: 'creature', cost: 5, attack: 5, health: 5,
      keywords: ['rush'], art: 'phoenix', hue: 36, rarity: 'epic',
      text: 'Rush. It announces itself at high speed.',
    },
    ashenDragon: {
      id: 'ashenDragon', name: 'Ashen Dragon', kind: 'creature', cost: 7, attack: 8, health: 8,
      keywords: [], art: 'dragon', hue: 0, rarity: 'legendary',
      text: 'Battlecry: deal 2 damage to all enemy minions.', battlecry: 'firestorm2',
    },
    sparkBolt: {
      id: 'sparkBolt', name: 'Spark Bolt', kind: 'spell', cost: 1,
      keywords: [], art: 'bolt', hue: 48, rarity: 'common',
      text: 'Deal 2 damage to any target.', effect: 'damage2', target: 'any',
    },
    kindle: {
      id: 'kindle', name: 'Kindle', kind: 'spell', cost: 2,
      keywords: [], art: 'kindle', hue: 200, rarity: 'common',
      text: 'Draw 2 cards.', effect: 'draw2', target: 'none',
    },
    renewal: {
      id: 'renewal', name: 'Renewal', kind: 'spell', cost: 2,
      keywords: [], art: 'renewal', hue: 140, rarity: 'common',
      text: 'Restore 6 health to your hero.', effect: 'healHero6', target: 'none',
    },
    warBanner: {
      id: 'warBanner', name: 'War Banner', kind: 'spell', cost: 2,
      keywords: [], art: 'banner', hue: 330, rarity: 'rare',
      text: 'Give your minions +1 attack.', effect: 'buffBoard', target: 'none',
    },
    cinderLance: {
      id: 'cinderLance', name: 'Cinder Lance', kind: 'spell', cost: 3,
      keywords: [], art: 'lance', hue: 16, rarity: 'rare',
      text: 'Deal 4 damage to a minion.', effect: 'damage4minion', target: 'minion',
    },
    firestorm: {
      id: 'firestorm', name: 'Firestorm', kind: 'spell', cost: 4,
      keywords: [], art: 'storm', hue: 24, rarity: 'epic',
      text: 'Deal 2 damage to all enemy minions.', effect: 'firestorm2', target: 'none',
    },
  };

  // Each duelist's 24-card deck, as card ids with copy counts. The curve leans cheap so
  // the first turns always have a play; the dragon is the late-game finisher.
  EF.DECK_RECIPE = [
    ['cinderImp', 2], ['ashSprite', 2], ['emberHound', 2], ['stoneSentinel', 2],
    ['flameAcolyte', 2], ['pyreKnight', 2], ['cinderWitch', 1], ['magmaBrute', 2],
    ['obsidianGolem', 1], ['phoenixHerald', 1], ['ashenDragon', 1],
    ['sparkBolt', 2], ['kindle', 1], ['renewal', 1], ['warBanner', 1],
    ['cinderLance', 1], ['firestorm', 1],
  ];

  EF.buildDeckIds = function buildDeckIds() {
    var ids = [];
    EF.DECK_RECIPE.forEach(function (pair) {
      for (var i = 0; i < pair[1]; i++) ids.push(pair[0]);
    });
    return ids;
  };

  EF.cardDef = function cardDef(id) {
    var def = EF.CARDS[id];
    if (!def) throw new Error('unknown card: ' + id);
    return def;
  };
})();
