// Who you can be: the curmudgeons to choose from, and which of them it is. (A new one: a line here, a rig on Chuck's joints as Gert's is
// (gert.js, duke.js, mort.js, pip.js, bruno.js, olga.js), a portrait in index.html, and how friends see them (pals.js). The relay takes any name it's given.)
import { CharacterRig } from './character.js';

// portrait: #id in index.html. skis: their colour, and the stripe along them.
export const CAST = [
  { id: 'chuck', name: 'Chuck', about: 'Long, thin and shaggy. Wants everyone off his mountain.', skis: ['#d62828', '#f1faee'] },
  { id: 'gert', name: 'Gert', about: 'Short, round and livid. Knitted Chuck’s scarf. Regrets it.', skis: ['#1496ad', '#fff1cf'], rig: async () => (await import('./gert.js')).GertRig },
  { id: 'duke', name: 'Duke', about: 'All shoulders and a flat top. Here to help. Nobody asked.', skis: ['#f0801f', '#2a3557'], rig: async () => (await import('./duke.js')).DukeRig },
  { id: 'mort', name: 'Mort', about: 'Thin, and most of it head. Was asleep. Still in his long johns.', skis: ['#f2c230', '#35609a'], rig: async () => (await import('./mort.js')).MortRig },
  { id: 'pip', name: 'Pip', about: 'Knee-high and furious. Everyone says she’s too small.', skis: ['#e8407f', '#ffd23a'], rig: async () => (await import('./pip.js')).PipRig },
  { id: 'bruno', name: 'Bruno', about: 'Enormous. Somebody moved his chair, once. Now it comes with him.', skis: ['#7a4a26', '#ffe2b0'], rig: async () => (await import('./bruno.js')).BrunoRig },
  { id: 'olga', name: 'Olga', about: 'Square and solid. She won this in 1974 and nobody remembers.', skis: ['#93a31c', '#fff0cf'], rig: async () => (await import('./olga.js')).OlgaRig },
];
// (Whoever it is, if they're anyone: a friend may have a newer game than this one.)
export const castOf = (id) => CAST.find((c) => c.id === id) ?? CAST[0];
export const rigFor = async (who, opts) => new (who.rig ? await who.rig() : CharacterRig)(opts);

const KEY = 'skicurmudgeon.who';
export const chosen = () => { try { return localStorage.getItem(KEY); } catch { return null; } };   // (null: hasn't said)
export const choose = (id) => { try { localStorage.setItem(KEY, id); } catch { /* private mode */ } };

export const portrait = (id) => `<svg viewBox="0 -10 118 128" aria-hidden="true"><use href="#${castOf(id).id}"/></svg>`;
// A button for each of them, in el. tap(button, fn): what makes it one.
export function riders(el, tap, pick) {
  el.replaceChildren(...CAST.map((c) => {
    const b = document.createElement('button'), name = document.createElement('b'), about = document.createElement('small'); b.type = 'button'; b.dataset.who = c.id; b.innerHTML = portrait(c.id); name.textContent = c.name; about.textContent = c.about; b.append(name, about);
    tap(b, () => pick(c.id)); return b;
  }));
}
// On the page: whichever of them it is, wherever they're shown.
export function dressPage(who) {
  for (const u of document.querySelectorAll('use.me')) u.setAttribute('href', `#${who.id}`);
  for (const n of document.querySelectorAll('.myname')) n.textContent = who.name;
  for (const b of document.querySelectorAll('.riders button')) b.setAttribute('aria-pressed', b.dataset.who === who.id);
}
