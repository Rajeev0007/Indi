// Shop panel and the animated coin counter.
import { SHOP } from './shared/missions-data.js';

const $ = (id) => document.getElementById(id);
const ICONS = {
  topi: '🧢', gajra: '🌼', pagdi: '👳', 'pagdi-blue': '👳', sunglasses: '🕶️', garland: '🏵️',
  'paint-pink': '🛺', 'paint-blue': '🛺', 'paint-tricolour': '🛺', 'paint-gold': '🛺',
};
const SWATCH = { 'pagdi-blue': '#1e5fa8', pagdi: '#e8590c', 'paint-pink': '#e84393', 'paint-blue': '#0984e3', 'paint-tricolour': 'linear-gradient(#ff9933 33%, #fff 33% 66%, #138808 66%)', 'paint-gold': 'linear-gradient(135deg, #1d1d1d, #d4af37)' };

export class Shop {
  constructor({ net, sound }) {
    this.net = net;
    this.sound = sound;
    this.profile = { coins: 0, owned: [], equipped: {} };
    this.shown = 0; // the number currently displayed (animates towards profile.coins)
  }

  setProfile(profile) {
    this.profile = profile;
    if (!$('shop-panel').hidden) this.render();
  }

  // Animate the counter and show a floating "+₹25".
  addCoins(total, delta, reason) {
    this.profile.coins = total;
    if (delta) {
      const pop = document.createElement('div');
      pop.className = 'coin-pop';
      pop.textContent = `${delta > 0 ? '+' : ''}₹${delta}`;
      $('coins').append(pop);
      setTimeout(() => pop.remove(), 1600);
      $('coins').classList.remove('bump');
      void $('coins').offsetWidth;
      $('coins').classList.add('bump');
      this.sound.play('coin');
    }
    if (reason) $('coins').title = reason;
    if (!$('shop-panel').hidden) this.render();
  }

  update(dt) {
    const target = this.profile.coins;
    if (this.shown === target) return;
    const step = Math.max(1, Math.ceil(Math.abs(target - this.shown) * Math.min(1, dt * 6)));
    this.shown += Math.sign(target - this.shown) * Math.min(step, Math.abs(target - this.shown));
    $('coins-value').textContent = String(this.shown);
  }

  render() {
    $('shop-coins').textContent = `₹${this.profile.coins}`;
    const groups = [['head', 'Headwear'], ['face', 'Face'], ['neck', 'Neck'], ['paint', 'Auto-rickshaw paint']];
    const blocks = [];
    for (const [slot, title] of groups) {
      blocks.push(Object.assign(document.createElement('h3'), { textContent: title }));
      const grid = document.createElement('div');
      grid.className = 'shop-grid';
      for (const item of SHOP.filter((i) => i.slot === slot)) {
        const owned = this.profile.owned.includes(item.id);
        if (item.reward && !owned) continue; // story rewards appear only once earned
        const equipped = this.profile.equipped[slot] === item.id;
        const card = document.createElement('div');
        card.className = 'shop-item' + (equipped ? ' equipped' : '');
        const icon = document.createElement('div');
        icon.className = 'shop-icon';
        icon.textContent = ICONS[item.id] || '🎁';
        if (SWATCH[item.id]) icon.style.background = SWATCH[item.id];
        const name = Object.assign(document.createElement('div'), { className: 'shop-name', textContent: item.name });
        const btn = document.createElement('button');
        if (!owned) {
          btn.textContent = `Buy ₹${item.price}`;
          btn.disabled = this.profile.coins < item.price;
          btn.addEventListener('click', () => { this.sound.play('click'); this.net.send({ t: 'buy', item: item.id }); });
        } else if (equipped) {
          btn.textContent = 'Take off';
          btn.addEventListener('click', () => { this.sound.play('click'); this.net.send({ t: 'equip', slot, item: null }); });
        } else {
          btn.textContent = 'Wear';
          btn.addEventListener('click', () => { this.sound.play('click'); this.net.send({ t: 'equip', item: item.id }); });
        }
        card.append(icon, name, btn);
        grid.append(card);
      }
      blocks.push(grid);
    }
    $('shop-list').replaceChildren(...blocks);
  }
}
