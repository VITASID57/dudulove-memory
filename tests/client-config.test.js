const { test } = require('node:test');
const assert = require('node:assert/strict');
const { fixture, call } = require('./helpers');

test('copied client settings bind a single identity and keep private retries isolated', async t => {
  const { clientConfig } = await import('../public/client-config.mjs');
  const f = await fixture();
  t.after(() => f.close());
  const admin = (await call(f.base, '/api/setup', null, { password: 'fictional-test-password' })).data.token;
  const describe = (await call(f.base, '/v1/describe', admin)).data;
  assert.equal(describe.connectionIdentityId, null);
  assert.throws(() => clientConfig(f.base, { token: admin }));

  async function connect() {
    const label = 'Fictional Cedar';
    const { id } = (await call(f.base, '/api/v2/residents', admin, { label })).data;
    const connection = (await call(f.base, `/api/v2/residents/${id}/connection`, admin, {})).data;
    const config = JSON.parse(JSON.stringify(clientConfig(f.base, connection)));
    assert.equal(config.name, label);
    assert.equal(config.url, f.base + '/v1');
    assert.equal(config.namespace, 'default');
    assert.ok(!JSON.stringify(config).includes(admin));
    const request = async (path, body) => {
      const response = await fetch(config.url + path, {
        headers: { ...config.headers, 'Content-Type': 'application/json' },
        method: body ? 'POST' : 'GET',
        body: body ? JSON.stringify({ namespace: config.namespace, ...body }) : undefined,
      });
      return { status: response.status, data: await response.json() };
    };
    const descriptor = (await request('/describe')).data;
    assert.equal(descriptor.connectionIdentityId, id);
    assert.equal(descriptor.sourceId, describe.sourceId);
    assert.deepEqual(descriptor.categories.filter(c => c.categoryId.startsWith('private:'))
      .map(c => c.categoryId), [`private:${id}`]);
    return { id, request, actor: { kind: 'resident', id } };
  }
  const a = await connect(), b = await connect();
  assert.notEqual(a.id, b.id);
  const metadata = { messageIds: Array.from({ length: 12 }, (_, i) => 'fictional-message-' + i) };
  const body = { categoryId: `private:${a.id}`, actor: a.actor, title: 'A lantern', content: 'A private note.',
    metadata, requestId: 'a'.repeat(160) };
  const saved = await a.request('/memories', body);
  assert.equal(saved.status, 200);
  assert.ok(saved.data.memoryId);
  assert.equal((await a.request('/memories', body)).data.memoryId, saved.data.memoryId);
  assert.equal((await a.request('/memories', { ...body, content: 'Different note.' })).status, 409);
  assert.equal((await a.request('/memories', { ...body, requestId: body.requestId + 'x' })).status, 400);
  assert.equal((await b.request('/memories', { ...body, actor: b.actor })).status, 403);
  assert.equal((await b.request('/search', { actor: a.actor })).status, 403);
  assert.equal((await b.request('/search', { actor: { kind: 'user', id: 'operator' } })).status, 403);
  assert.deepEqual((await b.request('/search', {})).data.memories, []);
  const other = await b.request('/memories', { ...body, actor: b.actor, categoryId: `pulse:${b.id}` });
  assert.equal(other.status, 200);
  assert.notEqual(saved.data.memoryId, other.data.memoryId);
  const rows = (await a.request('/search', { actor: a.actor })).data.memories;
  assert.equal(rows.length, 1);
  assert.equal(rows[0].categoryId, body.categoryId);
  assert.deepEqual(rows[0].metadata, metadata);
});
