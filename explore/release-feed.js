const mediaKinds = ['image', 'thumbnail', 'audio', 'model'];
const validId = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;

export const ownerMode = false;
export async function fetchReleases(type, {signal} = {}) {
  const response = await fetch('/a2-lab-public/showcase-data/explore.json', {cache:'no-store', signal});
  if (!response.ok) throw new Error('Public collection unavailable');
  const payload = await response.json();
  if (payload?.schemaVersion !== 1 || !Array.isArray(payload.entries)) {
    throw new Error('Invalid public collection');
  }
  const collection=payload.entries;
  return collection.filter(entry => entry && validId.test(entry.id) &&
    typeof entry.type === 'string' && typeof entry.title === 'string' &&
    (!type || entry.type === type)).map(entry => {
    const item = {...entry};
    for (const name of mediaKinds) {
      const base = '/a2-lab-public/showcase-data/explore-media/';
      if (item[name] !== `${base}${item.id}/${name}`) delete item[name];
    }
    return item;
  });
}

export async function asset(url) {
  const response = await fetch(url, {cache:'no-store'});
  if (!response.ok) throw Error('此素材当前不可用');
  return response.blob();
}
