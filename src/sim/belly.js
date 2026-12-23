// The beest's belly: hunger, gut health and diet. See 5.5 in docs/design.md.
// Pure game logic, fed with game time. Events through on(type, fn):
//   'hungry'   hunger crossed into hungry
//   'starved'  hungry for hunger.starveSec without a meal
//   'poop'     a meal has been digested ({ quality: 0 sickly … 1 healthy, kind })

import { tuning } from '../tuning.js';

const clamp = (v) => Math.max(0, Math.min(1, v));

export class Belly {
  /** @param {{ vigour:number }} traits  the beest's traits (vigour is changed by bad food) */
  constructor(traits) {
    this.traits = traits;
    this.hunger = 0; // 0 full … 1 ravenous; hungry from 0.5
    this.hungrySec = 0; // how long it has been hungry
    this.gut = clamp(0.4 + 0.6 * traits.vigour); // gut health
    this.diet = { plant: 0, animal: 0, iron: 0, calcium: 0, poop: 0 };
    this.flowers = 0; // flowers eaten: each brings a new trait at evolution
    this.meals = 0;
    this.eaten = {}; // meals of each kind: { straw: 3, fly: 2, … }
    this.digesting = []; // { kind, left } meals on their way through
    this.stage = 0; // evolutions so far: an evolved gut makes fewer droppings
    this.poopOwed = 0; // share of a dropping built up from digested meals
    this.dead = false;
    this.listeners = {};
  }

  on(type, fn) {
    (this.listeners[type] ??= []).push(fn);
  }

  emit(type, detail = {}) {
    for (const fn of this.listeners[type] ?? []) fn(detail);
  }

  get hungry() {
    return this.hunger >= 0.5;
  }

  /** How much slower it hungers and starves in its present form (bigger forms last longer between meals). */
  get slower() {
    const k = tuning.hunger.formSlower;
    return k[Math.min(this.stage, k.length - 1)];
  }

  /** Hungry this long without food, it starves (game time; longer for a bigger form). */
  get starveSec() {
    return tuning.hunger.starveSec * this.slower;
  }

  /** Will it eat now? */
  get wantsFood() {
    return !this.dead && this.hunger >= tuning.hunger.fullBelow;
  }

  /** Eat something. kind: 'straw' | 'blood' | 'shell' | 'poop'; amount scales the effect. */
  /** meal: false for a bite of something bigger (an apple): it feeds, but isn't a meal yet. */
  eat(kind, amount = 1, meal = true) {
    const f = tuning.food;
    const food = f[kind];
    this.hunger = clamp(this.hunger - food.hunger * amount);
    if (!this.hungry) this.hungrySec = 0;
    for (const n of ['plant', 'animal', 'iron', 'calcium']) {
      if (food[n]) this.diet[n] += food[n] * amount;
    }
    if (kind === 'flower') {
      this.flowers++;
      this.traits.bloom = true; // a new trait waiting for evolution
    }
    if (!meal) return;
    if (kind === 'poop') {
      this.diet.poop++;
      this.gut = clamp(this.gut + food.gut);
      this.traits.vigour = Math.max(0.1, this.traits.vigour + food.vigour);
    } else {
      this.gut = clamp(this.gut + f.gutPerMeal);
    }
    this.meals++;
    this.eaten[kind] = (this.eaten[kind] ?? 0) + 1;
    this.digesting.push({ kind, left: tuning.gut.digestSec });
  }

  /** dt in game time. */
  update(dt) {
    if (this.dead) return;
    const h = tuning.hunger;
    const wasHungry = this.hungry;
    this.hunger = clamp(this.hunger + (0.5 / (h.firstAfterSec * this.slower)) * dt);
    if (this.hungry) {
      if (!wasHungry) this.emit('hungry');
      this.hungrySec += dt;
      if (this.hungrySec >= this.starveSec) {
        this.dead = true;
        this.emit('starved');
        return;
      }
    }
    for (const meal of this.digesting) meal.left -= dt;
    const done = this.digesting.filter((m) => m.left <= 0);
    this.digesting = this.digesting.filter((m) => m.left > 0);
    const share = tuning.gut.poopsPerMeal[Math.min(this.stage, tuning.gut.poopsPerMeal.length - 1)];
    for (const meal of done) {
      this.poopOwed += share;
      if (this.poopOwed < 0.999) continue;
      this.poopOwed -= 1;
      this.emit('poop', { quality: this.gut, kind: meal.kind });
    }
  }

  meters() {
    const d = this.diet;
    return {
      hunger: this.hunger.toFixed(2) + (this.hungry ? ` (hungry ${this.hungrySec.toFixed(0)}s)` : ''),
      gut: this.gut.toFixed(2),
      digesting: this.digesting.length,
      ...(this.flowers ? { flowers: `${this.flowers} (new trait at evolution)` } : {}),
      diet: `plant ${d.plant.toFixed(1)} animal ${d.animal.toFixed(1)} iron ${d.iron.toFixed(1)} calcium ${d.calcium.toFixed(1)} poop ${d.poop}`,
    };
  }
}
