// Games share the league router but load only when someone opens a game.
export const arcade = {
  '17-0': {file:'seventeen', pane:'sv', title:'17–0'},
  drill: {file:'drill', pane:'dr', title:'Two-Minute Drill'},
  kick: {file:'kick', pane:'kk', title:'Kick It'},
  return: {file:'return', pane:'rm', title:'Return Man'},
  blitz: {file:'blitz'},
  dynasty: {file:'dynasty'},
  'dynasty-battle': {file:'dynasty-battle'},
  realm: {file:'realm'},
  'realm-raid': {file:'realm-raid'},
  'realm-visit': {file:'realm-visit'},
  'realm-scout': {file:'realm-scout'},
  'realm-replay': {file:'realm-replay'}
};
const rivalsStyles = ['dynasty','dynasty-packs','dynasty-open','dynasty-rivals','dynasty-rivals-hub',
  'dynasty-home','dynasty-market','dynasty-ladder','dynasty-decks','dynasty-pocket',
  'dynasty-pocket-decks','dynasty-rivals-battle','dynasty-rarity'];
const styles = new Map();
function css(name) {
  if (!styles.has(name)) styles.set(name, new Promise((resolve, reject) => {
    const tag = document.createElement('link');
    tag.rel = 'stylesheet';
    tag.href = new URL('../../css/views/' + name + '.css', import.meta.url);
    tag.onload = () => resolve();
    tag.onerror = () => { tag.remove(); styles.delete(name); reject(new Error('Game styles unavailable: ' + name)); };
    document.head.appendChild(tag);
  }));
  return styles.get(name);
}
export async function loadGame(id, retry = false) {
  const {file, pane, title} = arcade[id];
  const names = file.startsWith('dynasty') ? rivalsStyles : file.startsWith('realm') ? ['realm'] : [file];
  const [game] = await Promise.all([
    import('../views/' + file + '.js' + (retry ? '?retry=' + Date.now() : '')),
    ...names.map(css)
  ]);
  if (!pane) return game;
  // The four original daily games expose pane functions rather than a full view.
  const host = ctx => ctx.screen.querySelector('.c-' + pane + '-pane');
  return {default: {
    id, title,
    render: ctx => '<div class="c-' + pane + '-pane ' + pane + '-pane">' + game.render(ctx) + '</div>',
    mount: (el, ctx) => game.mount(el.firstElementChild, ctx),
    update: ctx => game.params(host(ctx), ctx),
    unmount: (el, ctx) => game.unmount(el.firstElementChild, ctx)
  }};
}
