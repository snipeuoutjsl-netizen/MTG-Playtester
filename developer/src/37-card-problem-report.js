// ---- v0.99.139 "This card didn't work right…" (the card's menu in a game): one report with what it takes to fix the engine, not just the one card.
// It has what you expected (typed in the window), the card with its rules text and how the app reads it (the same lines as "How the app reads
// this card"), everything the card carries now (tapped, counters, damage, attachments...), the whole board, and the last 40 lines of the game log.
// Copy it into a chat or save it as a file (it goes to your Downloads folder), like the deck report.
const CP_LOG_LINES = 40;
// a card or permanent in one line: its name, P/T when it is a creature, and every value it carries (the id and name aside)
function cpCardLine(c) {
  if (!c) return '';
  let pt = ''; try { if (permTypeInfo(c).types.has('creature')) { const r = ptCalc(c); pt = ` ${r.p}/${r.t}`; } } catch (e) { /* not a permanent */ }
  const extra = {}; for (const [k, v] of Object.entries(c)) { if (k === 'id' || k === 'name' || v == null || v === false || v === '' || (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length) || (Array.isArray(v) && !v.length)) continue; extra[k] = v; }
  let more = ''; try { more = JSON.stringify(extra, (k, v) => (typeof v === 'string' && v.length > 160 ? v.slice(0, 160) + '…' : v)); } catch (e) { more = '(could not be written out)'; }
  return `${c.name}${pt} #${c.id}${more && more !== '{}' ? ' ' + more : ''}`;
}
function cpZoneOf(c) { const s = state; for (const z of ['battlefield', 'hand', 'stack', 'graveyard', 'exile', 'library', 'command', 'sideboard']) if ((s[z] || []).some(x => x && x.id === c.id)) return z; return 'not in a zone'; }
function cardProblemText(c, note) {
  const s = state || {}, L = [`Library of Alexandria card report (v${APP_VERSION})`, `Created ${new Date().toISOString()}`, ''];
  L.push('WHAT SHOULD HAVE HAPPENED', note && note.trim() ? note.trim() : '(not written)', '');
  if (c) {
    const info = c.token ? null : cardInfo(c.name), cc = info ? compileCard({ name: c.name }) : null, tx = info ? info.tx : (c.tk && c.tk.tx) || '';
    L.push('THE CARD', `${c.name}${c.token ? ' (token)' : ''}  [${(info && info.mc) || '-'}] ${(info && info.t) || (c.tk && c.tk.type) || ''}`, `Zone: ${cpZoneOf(c)}`, 'Rules text:', ...(tx ? tx.split('\n').map(l => '  ' + l) : ['  (none)']));
    if (cc) { L.push('How the app reads it:'); for (const l of cc.lines) L.push(`  [${READ_CHIP[l.status][0]}] ${l.text}`, `      ${l.kind}. ${l.note}`); }
    L.push('Now: ' + cpCardLine(c), '');
  }
  const step = (STEPS[s.step] || {}).id || s.step, list = z => (s[z] || []).map(cpCardLine);
  L.push('THE GAME', `Deck: ${s.deckName || '-'}. Turn ${s.turn}, step ${step}, phase ${s.phase}. ${s.onPlay ? 'On the play' : 'On the draw'}.`, `Life ${s.life}, opponent ${s.oppLife}. Mana pool ${JSON.stringify(s.manaPool || {})}. Library ${(s.library || []).length} cards.`);
  for (const z of ['battlefield', 'hand', 'stack', 'graveyard', 'exile', 'command']) { const a = list(z); if (a.length || z === 'battlefield' || z === 'hand') L.push(`${z[0].toUpperCase() + z.slice(1)} (${a.length}):`, ...a.map(x => '  ' + x)); }
  if ((s.pendingTriggers || []).length) L.push(`Triggers waiting (${s.pendingTriggers.length}):`, ...s.pendingTriggers.map(t => '  ' + (t.name || t.src || '') + (t.text ? ': ' + t.text : '')));
  if ((s.fx || []).length) { let fx = ''; try { fx = JSON.stringify(s.fx).slice(0, 1500); } catch (e) { fx = '(could not be written out)'; } L.push('Effects in place: ' + fx); }
  if (s.combat && (s.combat.attackers || []).length) { try { L.push('Combat: ' + JSON.stringify(s.combat)); } catch (e) { /* skip */ } }
  const log = (s.log || []).slice(-CP_LOG_LINES);
  L.push('', `GAME LOG (the last ${log.length} lines, oldest first)`, ...log.map(l => '  ' + l));
  return L.join('\n');
}
function openCardProblem(c) {
  const m = modal("This card didn't work right", { width: 700 });
  const note = h('textarea', { class: 'cp-note', rows: '3', placeholder: 'What should have happened? For example: it should have let me choose a creature to sacrifice, and draw only if I did.', 'aria-label': 'What should have happened' });
  const pre = h('pre', { class: 'small cp-pre', style: 'max-height:34vh;overflow:auto;white-space:pre-wrap;background:rgba(0,0,0,.25);padding:10px;border-radius:8px' });
  const fill = () => { pre.textContent = cardProblemText(c, note.value); }; note.addEventListener('input', fill); fill();
  m.body.append(h('div', { class: 'psub', text: `${c.name}: say what should have happened. The report also has the card, how the app reads it, the board and the last moves of this game, so the engine can be fixed for every card that works the same way. Copy it into a chat, or save it as a file (it goes to your Downloads folder).` }),
    note, h('details', { class: 'cp-what' }, h('summary', { text: 'What the report holds' }), pre));
  const fileName = () => `card-report-${c.name.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'card'}.txt`;
  m.foot.append(h('button', { text: 'Close', onclick: () => m.close() }),
    h('button', { text: 'Copy report', onclick: async () => { const txt = cardProblemText(c, note.value); try { await navigator.clipboard.writeText(txt); toast('Copied', 'The report is on your clipboard. Paste it into a chat.'); } catch (e) { toast('Could not copy', 'Save it as a file instead.'); } } }),
    h('button', { class: 'primary', text: 'Save as a file', onclick: () => { const txt = cardProblemText(c, note.value), name = fileName(), a = h('a', { href: URL.createObjectURL(new Blob([txt], { type: 'text/plain' })), download: name }); document.body.append(a); a.click(); a.remove(); toast('Report saved', `It is in your Downloads folder as ${name}.`); } }));
  setTimeout(() => note.focus(), 30);
  return m;
}
