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
};
