// ===== WINDOW KIT: SMALL PIECES THE WINDOWS SHARE =====
// The windows are written as HTML in template strings. The pieces that come up again and again are made here, so
// they look and behave the same everywhere and a change to one changes them all.
export const UI = {
  // A buy-style button (class "buy"; the click dispatcher in 14-ui-loop.js finds it by its data- attribute):
  //   UI.buy('fcampbuy', 'Build', {value: k, off: !canAfford, wide: true, note: 'small text under it'})
  // gives <button class="buy wide" data-fcampbuy="k" disabled><span>Build</span><small>…</small></button>.
  // value: what the data- attribute holds (none: the attribute alone); off: greyed out; wide: the full width;
  // note: the small line under the label.
  buy(action, label, {value, off = false, wide = false, note} = {}){
    return `<button class="buy${wide ? ' wide' : ''}" data-${action}${value !== undefined ? `="${value}"` : ''}${off ? ' disabled' : ''}><span>${label}</span>${note !== undefined ? `<small>${note}</small>` : ''}</button>`;
  },

  // ---- The ledger: how every list window looks (one black framed panel per section, dashed lines between rows) ----
  // UI.list('Buy', rows) gives a gold section heading (none if the title is empty) and the panel with the rows in
  // it. rows: an HTML string or a list of them, each a <div class="brow"> (UI.row makes one); nothing to show: ''.
  list(title, rows){
    const html = Array.isArray(rows) ? rows.join('') : rows || '';
    return (title ? `<p class="lhead">${title}</p>` : '') + (html ? `<div class="ledger">${html}</div>` : '');
  },
  // One row: a small picture, the name with a line under it, and what's on the right (a button, a level).
  //   UI.row({icon: '<img …>', name: 'Iron rod', sub: 'Casts further', right: UI.buy(…), cls: 'eqoff', attrs: ' data-x="1"'})
  // name and sub are HTML (esc() what comes from data).
  row({icon = '', name = '', sub = '', right = '', cls = '', attrs = ''} = {}){
    return `<div class="brow${icon ? '' : ' noico'}${right ? ' hasright' : ''}${cls ? ' ' + cls : ''}"${attrs}>${icon}<span class="rtext"><b>${name}</b>${sub ? `<small>${sub}</small>` : ''}</span>${right ? `<span class="lright">${right}</span>` : ''}</div>`;
  },
  // The bar at the top of a list window: little framed counters (points, tickets…) and, with help text, a ? button
  // that shows or hides it (the long explanations live there instead of above the list).
  //   UI.top(['6 pts', `${ticketImg} 40`], 'How you earn tickets…')
  // A chip given as {html, wide: true} takes the rest of the row, and its text may wrap.
  top(chips, help){
    if(help !== this.helpText){ this.helpText = help; this.helpOpen = false; }   // (another window: the help starts hidden)
    return `<div class="ltop">${chips.filter(Boolean).map(c => `<span class="lchip${c.wide ? ' wide' : ''}">${c.html ?? c}</span>`).join('')}${chips.some(c => c?.wide) ? '' : '<span class="lgap"></span>'}${help ? `<button class="lhelpbtn${this.helpOpen ? ' on' : ''}" data-lhelp aria-label="What is this?">?</button>` : ''}</div>`
      + (help ? `<div class="lhelp"${this.helpOpen ? '' : ' hidden'}>${help}</div>` : '');
  },
  // (the ? button: show or hide the help under the bar; it stays as you left it while the window is redrawn)
  helpOpen: false, helpText: null,
  toggleHelp(btn){ this.helpOpen = !this.helpOpen; for(const h of document.querySelectorAll('.lhelp')) h.hidden = !this.helpOpen; btn?.classList.toggle('on', this.helpOpen); },
};
