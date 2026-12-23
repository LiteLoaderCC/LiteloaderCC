'use strict';

module.exports = function (ctx) {
  ctx.log('demo plugin main loaded');

  ctx.rpc.handle('hello', (name) => ({
    ok: true,
    message: 'hello ' + (name || 'world') + ' from demo-plugin',
    pid: process.pid,
    ts: Date.now(),
  }));

  ctx.rpc.handle('echo', (value) => ({ echo: value }));

  ctx.onReady(() => ctx.log('demo plugin received app-ready'));
};
