/* sleep timer drop-down */
(function () {
  const btn = $('sleepDd'), list = $('sleepChips'); if (!btn || !list) return;
  const set = (open) => { btn.classList.toggle('open', open); list.classList.toggle('open', open); btn.setAttribute('aria-expanded', String(open)); };
  btn.addEventListener('click', (e) => { e.stopPropagation(); set(!list.classList.contains('open')); });
  list.addEventListener('click', () => set(false));
})();
