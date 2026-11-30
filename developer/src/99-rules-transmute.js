// v0.99.110 "Sacrifice an artifact. If you do, search your library for an artifact card. If that card's mana value is less than or equal to the sacrificed
// artifact's mana value, put it onto the battlefield. If it's greater, you may pay {X}, where X is the difference. If you do, put it onto the battlefield.
// If you don't, put it into its owner's graveyard. Then shuffle." (Transmute Artifact). Read from the wording, for any card type it names.
// Before this, the general reader skipped the sacrifice and put any artifact onto the battlefield for free.
const TRANSMUTE_RE = /^Sacrifice an? (\w+)\. If you do, search your library for an? (\w+) card\. If that card's mana value is less than or equal to the sacrificed \w+'s mana value, put it onto the battlefield\. If it's greater, you may pay \{X\}, where X is the difference\. If you do, put it onto the battlefield\. If you don't, put it into its owner's graveyard\. Then shuffle\.?$/i;
function permMV(c) { return !c || c.token ? 0 : mvOf(cardInfo(c.name)); }
function transmuteRun(src, sacType, findType, done) {
  const finish = () => { render(); if (done) done(); };
  const isT = (c, ty) => new RegExp('\\b' + ty + '\\b', 'i').test(c.token ? permTypeLine(c) : ((cardInfo(c.name) || {}).t || '').split(' // ')[0]);
  const mine = state.battlefield.filter(c => isT(c, sacType));
  if (!mine.length) { log(`${src}: you control no ${sacType.toLowerCase()} to sacrifice, so nothing happens`); toast(src, `You control no ${sacType.toLowerCase()}, so nothing happens.`); finish(); return; }
  openPickCards({ title: `${src}: sacrifice ${/^[aeiou]/i.test(sacType) ? 'an' : 'a'} ${sacType.toLowerCase()}`, note: `Choose the ${sacType.toLowerCase()} to sacrifice. Its mana value decides whether the card you find enters for free. If you sacrifice nothing, the spell does nothing else.`,
    cards: mine, max: 1, nothing: 'Sacrifice nothing',
    done: picked => {
      if (!picked.length) { log(`${src}: nothing was sacrificed, so you don't search`); finish(); return; }
      const sac = state.battlefield.find(x => x.id === picked[0].id); if (!sac) { finish(); return; }
      snap(); const mv = permMV(sac); kwSacrifice(sac, src); render();
      const shuffleEnd = () => { shuffleLib(); log(`${src}: library shuffled`); flushTriggers(); finish(); };
      if (!state.library.length) { shuffleEnd(); return; }
      openPickCards({ title: `${src}: search your library`, note: `You sacrificed ${sac.name} (mana value ${mv}). Choose ${/^[aeiou]/i.test(findType) ? 'an' : 'a'} ${findType.toLowerCase()} card. With mana value ${mv} or less it enters the battlefield; with more you may pay the difference. Your library is shuffled afterwards.`,
        cards: state.library.slice(), max: 1, isOk: c => isT(c, findType), nothing: 'Find nothing',
        done: got => {
          const card = got[0] && state.library.find(x => x.id === got[0].id);
          if (!card || !isT(card, findType)) { if (got.length) toast(src, `${got[0].name} is not ${/^[aeiou]/i.test(findType) ? 'an' : 'a'} ${findType.toLowerCase()} card.`); log(`${src}: found nothing`); shuffleEnd(); return; }
          const put = () => { const i = state.library.findIndex(x => x.id === card.id); if (i >= 0) { const [x] = state.library.splice(i, 1); enterBattlefield(x, { from: 'library', logMsg: `${src}: ${x.name} put onto the battlefield` }); } };
          const toGy = () => { moveCard(card.id, 'graveyard'); log(`${src}: ${card.name} put into the graveyard (the difference was not paid)`); };
          const diff = permMV(card) - mv;
          if (diff <= 0) { put(); shuffleEnd(); return; }
          // the question stays open until the difference is paid (a cancelled payment comes back to it)
          const m = modal(`${src}: pay {${diff}}?`, { width: 520, sticky: true, noClose: true });
          m.body.append(h('div', { class: 'psub', text: `${card.name} has mana value ${permMV(card)}, ${diff} more than ${sac.name}. Pay {${diff}} to put it onto the battlefield; if you don't, it goes to your graveyard.` }));
          m.foot.append(h('button', { text: `Don't pay: put it in the graveyard`, onclick: () => { m.close(); toGy(); shuffleEnd(); } }),
            h('button', { class: 'primary', text: `Pay {${diff}}`, onclick: () => { payManaThen({ name: src, id: -1 }, `{${diff}}`, `${src}: pay the difference`, () => { m.close(); put(); shuffleEnd(); }); } }));
        } });
    } });
}
defCard('Transmute Artifact', { lines: [{
  re: TRANSMUTE_RE,
  note: 'sacrifices the artifact you choose, searches for an artifact card and puts it onto the battlefield, asking you to pay the difference in mana value when the found card costs more (or putting it into your graveyard if you don\'t).',
  options(obj, text) { const m = TRANSMUTE_RE.exec(String(text || '').replace(/\s+/g, ' ').trim()) || [null, 'artifact', 'artifact']; const src = (obj && obj.sourceName) || 'Transmute Artifact';
    return [{ label: `Sacrifice ${/^[aeiou]/i.test(m[1]) ? 'an' : 'a'} ${m[1].toLowerCase()}, search for ${/^[aeiou]/i.test(m[2]) ? 'an' : 'a'} ${m[2].toLowerCase()} card (pay the difference if it costs more), then shuffle`, fn: () => transmuteRun(src, m[1], m[2]) }]; } }] });
