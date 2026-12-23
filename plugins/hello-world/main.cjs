'use strict';

module.exports = function (ctx) {
  ctx.log('hello-world main loaded');

  ctx.rpc.handle('greet', (who) => ({
    ok: true,
    greeting: 'Hello, ' + (who || 'world') + '!',
    plugin: 'hello-world',
    ts: Date.now(),
  }));

  ctx.onReady(() => {
    ctx.log('hello-world ready');
    ctx.emit('hello-world:ready', { at: Date.now() });
  });
};
