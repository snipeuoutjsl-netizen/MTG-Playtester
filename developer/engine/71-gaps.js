// ---- Why a card isn't read in full, for the deck report ----
// E.gapsOf(def): [{ kind, name, parts, key, face }]
//   kind 'keyword' (name: the keyword ability), 'layout' (name: the kind of card), 'mana' (name: the symbol), 'words' (a sentence the grammar stopped in), 'aura'
//   parts: [before, the words it stopped at, after], in the card's own printed words. The middle is '' when every word was reached but not as one sentence.
//   key: the same for every card held back by the same thing, so they can be counted together
// It only says what the translator knows: where reading stopped. It doesn't guess what the rest would take to build.
(function (E) {
  'use strict';
  // Every keyword ability of the Comprehensive Rules (702), effective 6 November 2026, and the two variants with names of their own (702.33c, 702.37b).
  E.KEYWORD_ABILITIES = [
    'Deathtouch', 'Defender', 'Double Strike', 'Enchant', 'Equip', 'First Strike', 'Flash', 'Flying', 'Haste', 'Hexproof', 'Indestructible',
    'Intimidate', 'Landwalk', 'Lifelink', 'Protection', 'Reach', 'Shroud', 'Trample', 'Vigilance', 'Ward', 'Banding', 'Rampage', 'Cumulative Upkeep',
    'Flanking', 'Phasing', 'Buyback', 'Shadow', 'Cycling', 'Echo', 'Horsemanship', 'Fading', 'Kicker', 'Flashback', 'Madness', 'Fear', 'Morph',
    'Amplify', 'Provoke', 'Storm', 'Affinity', 'Entwine', 'Modular', 'Sunburst', 'Bushido', 'Soulshift', 'Splice', 'Offering', 'Ninjutsu', 'Epic',
    'Convoke', 'Dredge', 'Transmute', 'Bloodthirst', 'Haunt', 'Replicate', 'Forecast', 'Graft', 'Recover', 'Ripple', 'Split Second', 'Suspend',
    'Vanishing', 'Absorb', 'Aura Swap', 'Delve', 'Fortify', 'Frenzy', 'Gravestorm', 'Poisonous', 'Transfigure', 'Champion', 'Changeling', 'Evoke',
    'Hideaway', 'Prowl', 'Reinforce', 'Conspire', 'Persist', 'Wither', 'Retrace', 'Devour', 'Exalted', 'Unearth', 'Cascade', 'Annihilator', 'Level Up',
    'Rebound', 'Umbra Armor', 'Infect', 'Battle Cry', 'Living Weapon', 'Undying', 'Miracle', 'Soulbond', 'Overload', 'Scavenge', 'Unleash', 'Cipher',
    'Evolve', 'Extort', 'Fuse', 'Bestow', 'Tribute', 'Dethrone', 'Hidden Agenda', 'Outlast', 'Prowess', 'Dash', 'Exploit', 'Menace', 'Renown',
    'Awaken', 'Devoid', 'Ingest', 'Myriad', 'Surge', 'Skulk', 'Emerge', 'Escalate', 'Melee', 'Crew', 'Fabricate', 'Partner', 'Undaunted', 'Improvise',
    'Aftermath', 'Embalm', 'Eternalize', 'Afflict', 'Ascend', 'Assist', 'Jump-Start', 'Mentor', 'Afterlife', 'Riot', 'Spectacle', 'Escape',
    'Companion', 'Mutate', 'Encore', 'Boast', 'Foretell', 'Demonstrate', 'Daybound', 'Nightbound', 'Disturb', 'Decayed', 'Cleave', 'Training',
    'Compleated', 'Reconfigure', 'Blitz', 'Casualty', 'Enlist', 'Read Ahead', 'Ravenous', 'Squad', 'Space Sculptor', 'Visit', 'Prototype',
    'Living Metal', 'More Than Meets the Eye', 'For Mirrodin!', 'Toxic', 'Backup', 'Bargain', 'Craft', 'Disguise', 'Solved', 'Plot', 'Saddle', 'Spree',
    'Freerunning', 'Gift', 'Offspring', 'Impending', 'Exhaust', 'Max Speed', 'Start Your Engines!', 'Harmonize', 'Mobilize', 'Job Select', 'Tiered',
    'Station', 'Warp', '∞ (Infinity)', 'Mayhem', 'Web-slinging', 'Firebending', 'Sneak', 'Increment', 'Paradigm', 'Power-up', 'Teamwork', 'Storied',
    'Beam me up', 'Multikicker', 'Megamorph'];
  const esc = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const KEYWORD = new RegExp('^(' + E.KEYWORD_ABILITIES.slice().sort((a, b) => b.length - a.length).map(esc).join('|') + '|[a-z ]*[a-z]cycling|[a-z ]*[a-z]walk)(?![a-z])', 'i');
  const keywordOf = t => { const m = KEYWORD.exec(t); return m ? m[1][0].toUpperCase() + m[1].slice(1).toLowerCase() : null; };

  // A line that is a keyword ability, or a list of them ("Flying, exalted"): the ones that aren't read. A sentence about a keyword ("Equip abilities cost ...") is not one.
  function keywordsIn(line) {
    const k = keywordOf(line); if (!k) return null;
    if (/^\s*—/.test(line.slice(k.length))) return [{ name: k, text: line }];
    if (/[.:]/.test(line)) return null;
    const segs = line.split(/[,;]\s*/), out = []; if (!segs.every(keywordOf)) return [{ name: k, text: line }];
    for (const t of segs) if (!E.keywordLine(E.tokenize(t))) out.push({ name: keywordOf(t), text: t });
    return out.length ? out : [{ name: k, text: line }];
  }

  // Where in the line the grammar stopped: from the first word it couldn't take to the end of that clause.
  function stop(line, tokens, far) {
    const at = [...line.toLowerCase().matchAll(E.TOKEN)].map(m => [m.index, m.index + m[0].length, m[0]]), n = tokens ? tokens.length : 0, punct = w => /^[.,:;—•"]$/.test(w);
    if (!tokens || !n) return null;
    let base = 0; for (; base + n <= at.length; base++) if (tokens.every((w, i) => at[base + i][2].replace(/’/g, '\'') === w)) break;   // the words read may be a part of the line (a mode, a chapter)
    if (base + n > at.length || far >= n) return null;
    let a = base + far; while (a < base + n - 1 && punct(at[a][2])) a++; if (punct(at[a][2])) return null;
    let b = a; while (b + 1 < base + n && !punct(at[b + 1][2])) b++;
    return [at[a][0], at[b][1]];
  }

  // The translator reads "~" for the card itself; the report shows what is printed there.
  function printed(parts, face, names) {
    const text = String(face.text || '').replace(/\s*\([^()]*\)/g, ''), self = '(?:' + names.filter(Boolean).sort((a, b) => b.length - a.length).map(esc).concat('this [a-z]+').join('|') + ')';
    const rx = t => t.split(/(~|the-card-itself)/).map((x, i) => (i % 2 ? self : esc(x).replace(/-/g, '[-−]'))).join('');
    const m = new RegExp(parts.map(p => '(' + rx(p) + ')').join(''), 'i').exec(text);
    return m ? m.slice(1) : parts.map(p => p.replace(/~|the-card-itself/g, face.name));
  }

  // Lines that belong to such a kind of card: naming the kind says it all.
  const OF_LAYOUT = { leveler: /^(Level up|LEVEL \d|\d+\/\d+$)/, class: /: Level \d+$/, prototype: /^Prototype /, mutate: /^Mutate /, case: /^(To solve|Solved) — / };

  E.gapsOf = def => {
    const out = [];
    if (!E.layoutKnown(def)) out.push({ kind: 'layout', name: def.layout, parts: null, key: 'layout ' + def.layout });
    for (const f of def.faces) {
      const face = def.faces.length > 1 ? f.name : null, names = [f.name, def.name].concat(f.supertypes.includes('legendary') ? E.shortNames(f.name, f.text || '').concat(f.name.split(',')[0]) : []);
      for (const g of f.gaps || []) {
        if (g.kind) { if (!out.some(x => x.kind === g.kind && x.name === g.name && x.face === face)) out.push({ kind: g.kind, name: g.name || null, parts: null, key: g.kind + ' ' + (g.name || ''), face }); continue; }
        if (!E.layoutKnown(def) && OF_LAYOUT[def.layout] && OF_LAYOUT[def.layout].test(g.line)) continue;
        const kw = keywordsIn(g.line);
        if (kw) { for (const k of kw) out.push({ kind: 'keyword', name: k.name, parts: printed(['', k.text, ''], f, names), key: 'keyword ' + k.name.toLowerCase(), face }); continue; }
        const s = stop(g.line, g.tokens, g.far), parts = s ? [g.line.slice(0, s[0]), g.line.slice(s[0], s[1]), g.line.slice(s[1])] : [g.line, '', ''];
        out.push({ kind: 'words', name: null, parts: printed(parts, f, names), key: 'words ' + (parts[1] || parts[0]).toLowerCase().trim(), face });
      }
    }
    return out;
  };
})(ENGINE);
