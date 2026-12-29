// Draws the app's screens to plain text, signed in as a manager, on whatever date a test picks.
require('./setup.cjs');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { files } = require('./league.cjs');
const league = require('@/lib/league');
const me = require('@/lib/me');
const { ChatCtx } = require('@/lib/chat');
const { ThemeModeProvider } = require('@/lib/theme');
const history = require('../src/data/history.json');

const nothing = async () => {};

// What the app holds once these seasons are downloaded (newest first).
function open(...seasons) {
  const { byYear, ...snap } = league.toSnapshot(files(...seasons));
  return { ...snap, allArticles: byYear, viewYear: null, setViewYear: nothing, pastYear: null, history, ready: true, loading: false, error: null, refresh: nothing, colorsOn: false, refreshColors: nothing };
}

function draw(data, element, { id = 'josh', params = {}, chat, agreed = true } = {}) {
  globalThis.pageParams = params;
  const user = { ready: true, id, passcode: '', save: nothing, signOut: nothing, agreed, agree() {} };
  const tree = React.createElement(ThemeModeProvider, null, React.createElement(league.Ctx.Provider, { value: data }, React.createElement(me.Ctx.Provider, { value: user }, element)));
  const html = renderToStaticMarkup(chat ? React.createElement(ChatCtx.Provider, { value: chat }, tree) : tree);
  return html.replace(/<(style|script)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
}

const screen = (data, name, options) => draw(data, React.createElement(require(`@/app/${name}`).default), options);

// The value a hook gives with this data.
function hook(data, use) {
  let value;
  const Probe = () => ((value = use()), null);
  draw(data, React.createElement(Probe));
  return value;
}

module.exports = { open, draw, screen, hook };
