// Characteristics and continuous effects in layers (613).
(function (E) {
  'use strict';
  const num = v => (v == null || v === '' || /\*/.test(String(v)) ? null : +v);

  // Which face of its card an object has now. A split card outside the stack has both halves (709.4); on the stack only the half
  // being cast (709.3). An adventurer card has only its normal characteristics except on the stack as an Adventure (716.3b, 716.4).
  // A double-faced card has its front face except on the battlefield or stack, where the face that's up counts (712.6).
  E.faceIndex = (g, o) => {
    const def = E.def(g, o);
    if (def.layout === 'split') return o.zone === 'stack' && o.castFace != null ? o.castFace : 'both';
    if (def.layout === 'adventure') return o.zone === 'stack' && o.castFace === 1 ? 1 : 0;
    if (E.isDoubleFaced(def) || def.layout === 'modal_dfc') return o.zone === 'battlefield' ? o.face || 0 : o.zone === 'stack' ? o.castFace || 0 : 0;
    return 0;
  };

  // The copiable values of an object (707.2): what is printed on the face it has now (the face that's up, 707.8), or, for a copy,
  // what it copied together with the exceptions of that copy effect (707.9). A token's printed values are those it was made with (111.3).
  E.copiableFace = (g, o) => {
    if (o.copy) return E.clone(o.copy);
    const def = E.def(g, o), fi = E.faceIndex(g, o), f = def.faces[fi === 'both' ? 0 : fi];
    const prep = def.layout === 'prepare' ? def.faces[1] : f.prepare;   // a prepare spell is copied with the permanent; being prepared isn't (723.2b)
    return { ...(prep ? { prepare: E.clone(prep) } : {}), name: f.name, cost: f.cost ? f.cost.slice() : null, supertypes: f.supertypes.slice(), types: f.types.slice(), subtypes: f.subtypes.slice(), colors: f.colors.slice(),
      power: f.power, toughness: f.toughness, loyalty: f.loyalty, abilities: E.clone(f.abilities || []) };
  };

  // What an object is before any continuous effect (613.1): its copiable values, with layer 1 (copy effects) already in them.
  // A face's abilities with their numbers, worked out once per face. They are never changed, only listed, added to or left out.
  const faces = new WeakMap();
  const facts = f => {
    let x = faces.get(f); if (x) return x;
    const list = (f.abilities || []).map((a, i) => Object.freeze(Object.assign({}, a, { idx: i })));
    x = { list, layered: list.filter(a => a.kind === 'static' && a.layers), dash: list.some(a => a.kind === 'keyword' && a.name === 'dash'), power: num(f.power), toughness: num(f.toughness), loyalty: num(f.loyalty) };
    faces.set(f, x); return x;
  };
  // The face whose abilities an object has before any continuous effect; none for an ability, or a split card outside the stack.
  const ownFace = (g, o) => { if (o.ability) return null; if (o.copy) return o.copy; const fi = E.faceIndex(g, o); return fi === 'both' ? null : E.def(g, o).faces[fi]; };
  E.baseChars = (g, o) => {
    if (o.ability) return { name: o.ability.name, names: [], cost: null, manaValue: 0, colors: [], types: [], supertypes: [], subtypes: [], power: null, toughness: null, loyalty: null, abilities: [] };   // 113.7
    const def = E.def(g, o);
    if (!o.copy && def.layout === 'split' && E.faceIndex(g, o) === 'both') {
      const fs = def.faces, cost = [].concat(...fs.map(f => f.cost || []));
      return { name: fs.map(f => f.name).join(' // '), names: fs.map(f => f.name), cost, manaValue: E.manaValue(cost), colors: E.COLORS.filter(c => fs.some(f => f.colors.includes(c))),
        types: [...new Set([].concat(...fs.map(f => f.types)))], supertypes: [], subtypes: [...new Set([].concat(...fs.map(f => f.subtypes)))], power: null, toughness: null, loyalty: null, abilities: [] };
    }
    const f = o.copy ? o.copy : def.faces[E.faceIndex(g, o)], known = facts(f);
    // 712.6d: a double-faced card with its back face up has the mana value of its front face.
    const mvCost = !o.copy && E.isDoubleFaced(def) && E.faceIndex(g, o) === 1 ? def.faces[0].cost : f.cost;
    const c = { name: f.name, names: [f.name], cost: f.cost, manaValue: E.manaValue(mvCost, o.zone === 'stack' ? o.x : 0), colors: f.colors.slice(), types: f.types.slice(),
      supertypes: f.supertypes.slice(), subtypes: f.subtypes.slice(), power: known.power, toughness: known.toughness, loyalty: known.loyalty,
      abilities: known.list.slice() };
    const prep = !o.copy && def.layout === 'prepare' ? def.faces[1] : f.prepare; if (prep) c.prepare = prep;
    if (o.bestowed) {   // 702.103b: an Aura enchantment with enchant creature, and not a creature
      c.types = c.types.filter(t => t !== 'creature'); c.subtypes = c.subtypes.filter(s => E.subtypeTypes(s).some(t => c.types.includes(t))).concat('Aura'); c.power = c.toughness = null;
      c.abilities.push({ kind: 'keyword', name: 'enchant', filter: { kind: 'permanent', group: { types: ['creature'] } }, idx: 'bestow' });
    }
    return c;
  };

  const LAYERS = ['1', '2', '3', '4', '5', '6', '7a', '7b', '7c', '7d'];

  // Counters that give a keyword (122.1b), for the keywords the engine carries out. They apply in layer 6 with the counter's timestamp (613.1f, 613.7c).
  E.KEYWORD_COUNTERS = ['flying', 'deathtouch', 'haste', 'hexproof', 'indestructible', 'lifelink', 'menace', 'reach', 'trample', 'vigilance'];

  // Every continuous effect that applies now: static abilities of permanents on the battlefield (611.3) and effects from resolved spells and abilities (611.2).
  E.continuousEffects = g => {
    const out = [];
    const perms = E.permanents(g);
    for (const o of perms) {
      const f = ownFace(g, o), own = f && facts(f); if (!own) continue;
      for (const a of own.layered) for (const L of a.layers) out.push(Object.assign({ src: o.id, controller: o.controller, ts: o.ts, cda: !!a.cda, abIdx: a.idx }, L));
      // Dash (702.109a): "As long as this permanent's dash cost was paid, it has haste." What was paid stays with the permanent, not with its copies.
      if (o.cast && o.cast.alt === 'dash' && own.dash)
        out.push({ src: o.id, controller: o.controller, ts: o.ts, self: true, layer: '6', op: { addAbilities: [{ kind: 'keyword', name: 'haste' }] } });
    }
    for (const o of perms) for (const k in o.counters) if (o.counters[k] > 0 && E.KEYWORD_COUNTERS.includes(k)) out.push({ src: o.id, controller: o.controller, ts: (o.counterTs || {})[k] || 0, ids: [o.id], layer: '6', op: { addAbilities: [{ kind: 'keyword', name: k }] } });
    for (const e of g.effects) out.push(e);
    return out;
  };

  // All characteristics of one object. Battlefield objects go through every layer together, since an effect's set of objects is fixed
  // when it starts to apply (613.6). A characteristic-defining ability works in every zone (604.3).
  E.chars = (g, id) => {
    const o = g.obj[id]; if (!o) return g.lki[id] ? g.lki[id].chars : null;
    // Off the battlefield: its own characteristic-defining abilities, and effects that name this very object (e.g. a card in a graveyard that gains flashback).
    if (o.zone !== 'battlefield' || o.phasedOut) return applyLayers(g, [o], E.ownCdas(g, o).concat(g.effects.filter(e => e.layer && e.ids && e.ids.includes(o.id))))[o.id];
    return E.allChars(g)[o.id];
  };
  E.allChars = g => E.steadyChars(g, () => applyLayers(g, E.permanents(g), E.continuousEffects(g).concat(...E.permanents(g).map(p => E.ownCdas(g, p)))));

  E.ownCdas = (g, o) => { const out = []; const f = ownFace(g, o); if (f) for (const a of facts(f).layered) if (a.cda) for (const L of a.layers) out.push(Object.assign({ src: o.id, controller: o.controller, ts: 0, cda: true, self: true, abIdx: a.idx }, L)); return out; };

  function applyLayers(g, objs, effects) {
    const w = {};
    for (const o of objs) w[o.id] = Object.assign(E.baseChars(g, o), { id: o.id, controller: o.controller, owner: o.owner, zone: o.zone, counters: o.counters, token: !!o.token });
    const sets = new Map(), started = new Set();
    const reach = e => (e.self ? [e.src] : e.ids ? e.ids.filter(i => w[i]) : Object.keys(w).map(Number).filter(i => E.inGroup(g, w[i], e.affects, { src: e.src, controller: e.controller }, w)));
    const takesAway = (f, e) => e.abIdx != null && !!w[e.src] && f.src !== e.src && !started.has(e.src + ':' + e.abIdx) && !!(f.op.setLandTypes || f.op.chosenLandType || f.op.loseAll) && reach(f).includes(e.src);
    for (const L of LAYERS) {
      const here = effects.filter(e => e.layer === L).sort((a, b) => (b.cda - a.cda) || (a.ts - b.ts));   // CDAs first (613.3), then timestamp order (613.7)
      while (here.length) {
        // 613.8: an effect whose ability another one would take away waits for that one, whichever is older (Multiversal Passage under Blood Moon). A loop is ignored (613.8b).
        const at = L === '4' && here.length > 1 ? Math.max(0, here.findIndex(e => !here.some(f => f !== e && takesAway(f, e)))) : 0, e = here.splice(at, 1)[0];
        // An ability its source lost in an earlier layer no longer does anything, unless it had already started to apply (613.6).
        // A characteristic-defining "*" that is gone counts as 0 (208.2a).
        if (e.abIdx != null) {
          const key = e.src + ':' + e.abIdx;
          if (L >= '4' && !started.has(key) && w[e.src] && !w[e.src].abilities.some(a => a.idx === e.abIdx)) {
            if (e.cda && e.op.pt && w[e.src].power == null) { const t = e.op.pt[1]; w[e.src].power = 0; if (t != null) w[e.src].toughness = t.plus ? t.plus[1] : 0; }
            continue;
          }
          started.add(key);
        }
        let ids = sets.get(e);
        if (!ids) { ids = e.cond && !E.condition(g, { src: e.src, controller: e.controller, bound: {}, w }, e.cond) ? [] : reach(e); sets.set(e, ids); }   // "As long as ...": as it starts to apply
        for (const i of ids) if (w[i]) applyOp(g, w[i], e, w);
      }
      if (L === '4') for (const i in w) addIntrinsic(w[i]);
      if (L === '7c') for (const i in w) { const c = w[i].counters || {}, d = (c['+1/+1'] || 0) - (c['-1/-1'] || 0); if (d && w[i].power != null) { w[i].power += d; w[i].toughness += d; } }
    }
    return w;
  }

  // A land with a basic land type has that type's mana ability (305.6).
  function addIntrinsic(c) {
    if (!c.types.includes('land')) return;
    for (const t of c.subtypes) if (E.BASIC_LAND_MANA[t] && !c.abilities.some(a => a.intrinsic === t))
      c.abilities.push({ kind: 'activated', mana: true, intrinsic: t, cost: { tap: true, mana: null }, effect: [{ t: 'addMana', mana: [E.BASIC_LAND_MANA[t]] }], idx: 'land-' + t });
  }

  function applyOp(g, c, e, w) {
    const op = e.op;
    // 205.1a: an effect that sets card types replaces them (an instant or sorcery keeps that type); subtypes of a type the object no longer has go.
    // Supertypes stay. Subtypes it sets replace the old ones of the same set only (creature types, artifact types ...).
    if (op.setTypes) {
      c.types = op.setTypes.concat(c.types.filter(t => (t === 'instant' || t === 'sorcery') && !op.setTypes.includes(t)));
      c.subtypes = c.subtypes.filter(s => E.subtypeTypes(s).some(t => c.types.includes(t)));
    }
    if (op.setSubtypes && op.setSubtypes.length) { const sets = op.setSubtypes.map(E.subtypeSet); c.subtypes = c.subtypes.filter(s => !sets.includes(E.subtypeSet(s))).concat(op.setSubtypes); }
    if (op.addTypes) for (const t of op.addTypes) if (!c.types.includes(t)) c.types.push(t);   // 205.1b "in addition to its other types"
    if (op.addSubtypes) for (const t of op.addSubtypes) if (!c.subtypes.includes(t)) c.subtypes.push(t);
    if (op.allCreatureTypes) { for (const t of E.SUBTYPE_SETS.creature) if (!c.subtypes.includes(t)) c.subtypes.push(t); c.everyCreatureType = true; }   // changeling (702.73a)
    if (op.chosenCreatureType) { const s = g.obj[e.src], t = s && s.chosen && s.chosen.creatureType; if (t && !c.subtypes.includes(t)) c.subtypes.push(t); }   // "~ is the chosen type in addition to its other types."
    if (op.setColors) c.colors = op.setColors.slice();   // layer 5
    if (op.chosenLandType) { const s = g.obj[e.src], t = s && s.chosen && s.chosen.landType; if (t) { c.subtypes = c.subtypes.filter(x => !E.LAND_TYPES.includes(x)).concat(t); c.abilities = []; } }   // "This land is the chosen type." (305.7)
    if (op.setLandTypes) {   // 305.7: the old land types and the abilities from the land's rules text go; the new types' mana abilities come with them
      c.subtypes = c.subtypes.filter(s => !E.LAND_TYPES.includes(s)).concat(op.setLandTypes);
      c.abilities = [];
    }
    if (op.loseAll) c.abilities = [];
    if (op.loseKeywords) c.abilities = c.abilities.filter(a => !(a.kind === 'keyword' && op.loseKeywords.includes(a.name)));
    if (op.addAbilities) op.addAbilities.forEach((a, k) => { let idx = 'gained-' + (e.src || 0) + '-' + e.ts + (e.abIdx != null ? '-a' + e.abIdx : '') + '-' + k; while (c.abilities.some(x => x.idx === idx)) idx += '+'; c.abilities.push(a.idx != null ? a : Object.assign({}, a, { idx })); });   // each has its own index, so it can be activated
    if (op.pt) { c.power = E.quantity(g, { src: e.src, controller: e.controller, w }, op.pt[0]); if (op.pt[1] != null) c.toughness = E.quantity(g, { src: e.src, controller: e.controller, w }, op.pt[1]); }
    if (op.basePtFromManaValue) { c.power = c.manaValue; c.toughness = c.manaValue; }
    if (op.mod && c.power != null) { const k = op.by != null ? E.quantity(g, { src: e.src, controller: e.controller, w }, op.by) : 1; c.power += op.mod[0] * k; c.toughness += op.mod[1] * k; }
    if (op.switchPt && c.power != null) [c.power, c.toughness] = [c.toughness, c.power];
  }

  E.LAND_TYPES = ['Cave', 'Desert', 'Forest', 'Gate', 'Island', 'Lair', 'Locus', 'Mine', 'Mountain', 'Plains', 'Planet', 'Power-Plant', 'Sphere', 'Swamp', 'Tower', 'Town', 'Urza’s'];   // 205.3i
  // The subtype sets (205.3g-m, q), from the Comprehensive Rules.
  E.SUBTYPE_SETS = {
    artifact: ['Attraction', 'Blood', 'Bobblehead', 'Book', 'Clue', 'Communicator', 'Contraption', 'Equipment', 'Food', 'Fortification', 'Gold', 'Heartwood', 'Incubator', 'Infinity', 'Junk', 'Lander',
      'Map', 'Mutagen', 'Powerstone', 'Spacecraft', 'Stone', 'Treasure', 'Vehicle', 'Vibranium'],
    enchantment: ['Aura', 'Background', 'Cartouche', 'Case', 'Class', 'Curse', 'Plan', 'Role', 'Room', 'Rune', 'Saga', 'Shard', 'Shrine'],
    land: E.LAND_TYPES,
    planeswalker: ['Ajani', 'Aminatou', 'Angrath', 'Arlinn', 'Arzakon', 'Ashiok', 'Bahamut', 'Basri', 'Bolas', 'Calix', 'Chandra', 'Comet', 'Dack', 'Dakkon', 'Daretti', 'Davriel', 'Dellian', 'Dihada',
      'Domri', 'Dovin', 'Dyfed', 'Ellywick', 'Elminster', 'Elspeth', 'Estrid', 'Feroz', 'Freyalise', 'Garruk', 'Gideon', 'Greensleeves', 'Grist', 'Guff', 'Huatli', 'Jace', 'Jared', 'Jaya', 'Jeska',
      'Kaito', 'Karn', 'Kasmina', 'Kaya', 'Kiora', 'Koth', 'Liliana', 'Lolth', 'Lukka', 'Minsc', 'Mordenkainen', 'Nahiri', 'Narset', 'Niko', 'Nissa', 'Nixilis', 'Oko', 'Quintorius', 'Ral', 'Rowan',
      'Saheeli', 'Samut', 'Sarkhan', 'Serra', 'Sifa', 'Sivitri', 'Sorin', 'Szat', 'Tamiyo', 'Tasha', 'Teferi', 'Teyo', 'Tezzeret', 'Thomil', 'Tibalt', 'Tyvar', 'Ugin', 'Urza', 'Venser', 'Vivien',
      'Vraska', 'Vronos', 'Will', 'Windgrace', 'Worzel', 'Wrenn', 'Xenagos', 'Yanggu', 'Yanling', 'Zariel'],
    spell: ['Adventure', 'Arcane', 'Lesson', 'Omen', 'Trap'],
    battle: ['Siege'],
    // 205.3m: creatures and kindreds share the creature types
    creature: [
      "Advisor", "Aenar", "Aetherborn", "Alien", "Ally", "Andorian", "Android", "Angel", "Antelope", "Ape", "Archer", "Archon", "Armadillo", "Army",
      "Artificer", "Assassin", "Assembly-Worker", "Astartes", "Atog", "Aurochs", "Avatar", "Azra", "Badger", "Bajoran", "Balloon", "Barbarian", "Bard",
      "Basilisk", "Bat", "Bear", "Beast", "Beaver", "Beeble", "Beholder", "Berserker", "Betazoid", "Bird", "Bison", "Blinkmoth", "Boar", "Bolian", "Borg",
      "Brikar", "Bringer", "Brushwagg", "Caitian", "Camarid", "Camel", "Capybara", "Cardassian", "Caribou", "Carrier", "Cat", "Centaur", "Child",
      "Chimera", "Citizen", "Cleric", "Clown", "Cockatrice", "Construct", "Coward", "Coyote", "Crab", "Crocodile", "C’tan", "Custodes", "Cyberman",
      "Cyclops", "Dalek", "Dauthi", "Demigod", "Demon", "Denobulan", "Deserter", "Detective", "Devil", "Dinosaur", "Djinn", "Doctor", "Dog", "Dragon",
      "Drake", "Dreadnought", "Drix", "Drone", "Druid", "Dryad", "Dwarf", "Echidna", "Edosian", "Efreet", "Egg", "El-Aurian", "Elder", "Eldrazi",
      "Elemental", "Elephant", "Elf", "Elk", "Employee", "Eternal", "Excalbian", "Eye", "Faerie", "Ferengi", "Ferret", "Fish", "Flagbearer", "Fox",
      "Fractal", "Frog", "Fungus", "Gamer", "Gamma", "Gargoyle", "Germ", "Giant", "Giraffe", "Gith", "Glimmer", "Gnoll", "Gnome", "Goat", "Goblin", "God",
      "Golem", "Gorgon", "Gorn", "Graveborn", "Gremlin", "Griffin", "Guest", "Hag", "Halfling", "Hamster", "Harpy", "Hedgehog", "Hellion", "Hero", "Hippo",
      "Hippogriff", "Hirogen", "Homarid", "Homunculus", "Horror", "Horse", "Human", "Hydra", "Hyena", "Illusion", "Illyrian", "Imp", "Incarnation",
      "Inhuman", "Inkling", "Inquisitor", "Insect", "Jackal", "Jellyfish", "Jem’Hadar", "Juggernaut", "Kangaroo", "Kavu", "Kelpien", "Kirin", "Kithkin",
      "Klingon", "Knight", "Kobold", "Kor", "Kraken", "Kree", "Kwejian", "Llama", "Lamia", "Lammasu", "Lanthanite", "Leech", "Lemur", "Leviathan",
      "Lhurgoyf", "Licid", "Lizard", "Lobster", "Manticore", "Masticore", "Medusan", "Melkotian", "Mercenary", "Merfolk", "Metathran", "Minion",
      "Minotaur", "Mite", "Mole", "Monger", "Mongoose", "Monk", "Monkey", "Moogle", "Moonfolk", "Mount", "Mouse", "Mutant", "Myr", "Mystic", "Na’kuhl",
      "Nautilus", "Necron", "Nephilim", "Nightmare", "Nightstalker", "Ninja", "Noble", "Noggle", "Nomad", "Nymph", "Ocampa", "Octopus", "Officer", "Ogre",
      "Ooze", "Orb", "Orc", "Orgg", "Orion", "Otter", "Ouphe", "Ox", "Oyster", "Pangolin", "Peasant", "Pegasus", "Pentavite", "Performer", "Pest",
      "Phelddagrif", "Phoenix", "Phyrexian", "Pilot", "Pincher", "Pirate", "Plant", "Platypus", "Porcupine", "Possum", "Praetor", "Primarch", "Prism",
      "Processor", "Q", "Qu", "Rabbit", "Raccoon", "Ranger", "Rat", "Rebel", "Reflection", "Rhino", "Rigger", "Robot", "Rogue", "Romulan", "Sable",
      "Salamander", "Samurai", "Sand", "Saproling", "Satyr", "Scarecrow", "Scientist", "Scion", "Scorpion", "Scout", "Sculpture", "Seal", "Serf",
      "Serpent", "Servo", "Shade", "Shaman", "Shapeshifter", "Shark", "Sheep", "Shi’ar", "Siren", "Skeleton", "Skrull", "Skunk", "Slith", "Sliver",
      "Sloth", "Slug", "Snail", "Snake", "Soldier", "Soltari", "Sorcerer", "Spawn", "Specter", "Spellshaper", "Sphinx", "Spider", "Spike", "Spirit",
      "Splinter", "Sponge", "Spy", "Squid", "Squirrel", "Starfish", "Surrakar", "Survivor", "Symbiote", "Synth", "Talaxian", "Talosian", "Tamarian",
      "Tellarite", "Tentacle", "Tetravite", "Thalakos", "Tholian", "Thopter", "Thrull", "Tiefling", "Tosk", "Toy", "Treefolk", "Tribble", "Trill",
      "Trilobite", "Triskelavite", "Troll", "Turtle", "Tyranid", "Unicorn", "Utrom", "Vampire", "Varmint", "Vau-N’Akat", "Vedalken", "Villain", "Volver",
      "Vorta", "Vulcan", "Wall", "Walrus", "Warlock", "Warrior", "Weasel", "Weird", "Werewolf", "Whale", "Wizard", "Wolf", "Wolverine", "Wombat", "Worm",
      "Wraith", "Wurm", "Xindi", "Yeti", "Zombie", "Zubera", "Time Lord"],
  };
  E.subtypeSet = s => { for (const k in E.SUBTYPE_SETS) if (E.SUBTYPE_SETS[k].includes(s)) return k; return null; };   // null: not a subtype
  // The card types a subtype goes with (205.1a): creature types with creature and kindred, spell types with instant and sorcery.
  E.subtypeTypes = s => { const k = E.subtypeSet(s); return k === 'creature' ? ['creature', 'kindred'] : k === 'spell' ? ['instant', 'sorcery'] : k ? [k] : []; };

  // The static abilities of a kind (e.g. 'noEnterTriggers') that permanents have now: [{ src, controller, v }].
  E.staticsWith = (g, key) => {
    const has = a => a.kind === 'static' && a[key] != null;
    const maybe = E.permanents(g).filter(o => (o.copy ? (o.copy.abilities || []).some(has) : E.def(g, o).faces.some(f => (f.abilities || []).some(has))));
    if (!maybe.length) return [];
    const all = E.allChars(g), out = [];
    for (const o of maybe) for (const a of all[o.id].abilities) if (has(a)) out.push({ src: o.id, controller: o.controller, v: a[key] });
    return out;
  };

  // Does an object (its characteristics c) belong to a group such as { types: ['creature'], controller: 'opponent' }?
  const LIMITS = ['manaValueMax', 'manaValueMin', 'manaValueEq', 'powerMax', 'powerMin'];
  E.inGroup = (g, c, grp, ctx, w) => {
    if (!grp) return false;
    for (const k of LIMITS) if (grp[k] != null && typeof grp[k] === 'object') { grp = E.fixGroup(g, ctx, grp); if (!grp) return false; break; }   // "mana value X or less": the number it is now
    if (grp.other && c.id === ctx.src) return false;
    if (grp.self) return c.id === ctx.src;
    if (grp.attacking && !(g.combat && g.combat.attackers.some(a => a.id === c.id))) return false;
    if (grp.blocking && !(g.combat && g.combat.blockers.some(b => b.id === c.id))) return false;
    if (grp.inCombat && !(g.combat && g.combat.attackers.concat(g.combat.blockers).some(x => x.id === c.id))) return false;   // "attacking or blocking"
    if (grp.tapped != null) { const o = c.id != null ? g.obj[c.id] || g.lki[c.id] : null; if (!o || !!o.tapped !== grp.tapped) return false; }
    if (grp.colorCount && (grp.colorCount === 'multi' ? c.colors.length < 2 : c.colors.length !== 1)) return false;   // 105.2a-b
    if (grp.hasCounter) { const o = g.obj[c.id] || g.lki[c.id]; if (!o || !(o.counters[grp.hasCounter] > 0)) return false; }
    if (grp.commander) { const o = c.id != null ? g.obj[c.id] || g.lki[c.id] : null; if (!o || o.commander == null) return false; }   // 903.3d
    if (grp.owner === 'you') { const o = c.id != null ? g.obj[c.id] || g.lki[c.id] : null; if (!o || o.owner !== ctx.controller) return false; }
    if (grp.named && !(c.names || [c.name]).includes(grp.named)) return false;
    if (grp.types && !grp.types.every(t => c.types.includes(t))) return false;
    if (grp.anyType && !grp.anyType.some(t => c.types.includes(t))) return false;
    if (grp.anyOf && !grp.anyOf.some(x => E.inGroup(g, c, x, ctx, w))) return false;   // "artifact, enchantment, or nonbasic land"
    if (grp.not && E.inGroup(g, c, grp.not, ctx, w)) return false;   // "other than a basic land card"
    if (grp.keyword && !E.hasKeyword(c, grp.keyword)) return false;
    if (grp.chosenName) { const s = g.obj[ctx.src] || g.lki[ctx.src], n = s && s.chosen && s.chosen.name; if (!n || !(c.names || [c.name]).includes(n)) return false; }   // "with the chosen name"
    if (grp.chosenType) { const s = g.obj[ctx.src] || g.lki[ctx.src], t = s && s.chosen && s.chosen.creatureType; if (!t || !c.subtypes.includes(t)) return false; }   // "of the chosen type"
    if (grp.manaCosts && !(c.cost && grp.manaCosts.some(m => m.join() === c.cost.join()))) return false;   // "with mana cost {0} or {1}": the cost itself, not the mana value
    if (grp.enteredThisTurn) { const o = g.obj[c.id]; if (!o || o.zone !== 'battlefield' || o.enteredTurn !== g.turn.n) return false; }
    if (grp.isToken) { const o = c.id != null ? g.obj[c.id] || g.lki[c.id] : null; if (!o || !o.token) return false; }
    if (grp.controllerIs != null && c.controller !== grp.controllerIs) return false;
    if (grp.notTypes && grp.notTypes.some(t => c.types.includes(t))) return false;
    if (grp.notSubtypes && grp.notSubtypes.some(t => c.subtypes.includes(t))) return false;
    if (grp.supertypes && !grp.supertypes.every(t => c.supertypes.includes(t))) return false;
    if (grp.notSupertypes && grp.notSupertypes.some(t => c.supertypes.includes(t))) return false;
    if (grp.controller === 'you' && c.controller !== ctx.controller) return false;
    if (grp.controller === 'opponent' && (c.controller === ctx.controller)) return false;
    if (grp.zone && c.zone !== grp.zone) return false;
    if (grp.manaValueMax != null && c.manaValue > grp.manaValueMax) return false;
    if (grp.manaValueMin != null && c.manaValue < grp.manaValueMin) return false;
    if (grp.manaValueEq != null && c.manaValue !== grp.manaValueEq) return false;
    if (grp.colors && !grp.colors.some(k => c.colors.includes(k))) return false;
    if (grp.colorless && c.colors.length) return false;   // 105.2c
    if (grp.notColors && grp.notColors.some(k => c.colors.includes(k))) return false;
    if (grp.notToken) { const o = c.id != null ? g.obj[c.id] || (g.lki[c.id] || null) : null; if (!o || o.token) return false; }
    if (grp.subtypes && !grp.subtypes.every(t => c.subtypes.includes(t))) return false;
    if (grp.anySubtype && !grp.anySubtype.some(t => c.subtypes.includes(t))) return false;
    // "enchanted creature": the object the source Aura is attached to (303.4b)
    if (grp.attachedBySrc) { const src = g.obj[ctx.src] || g.lki[ctx.src]; if (!src || !src.attachedTo || src.attachedTo.obj !== c.id) return false; }
    if (grp.powerMax != null && (c.power == null || c.power > grp.powerMax)) return false;
    if (grp.powerMin != null && (c.power == null || c.power < grp.powerMin)) return false;
    if (grp.toughnessMax != null && (c.toughness == null || c.toughness > grp.toughnessMax)) return false;
    if (grp.toughnessMin != null && (c.toughness == null || c.toughness < grp.toughnessMin)) return false;
    return true;
  };
})(ENGINE);
