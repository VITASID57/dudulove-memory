export function clientConfig(origin, { residentId, label, token }) {
  if (!residentId || !token) throw new Error('请重新获取专属连接。');
  return {
    name: label,
    url: `${origin}/v1`,
    namespace: 'default',
    headers: { Authorization: `Bearer ${token}` },
  };
}
