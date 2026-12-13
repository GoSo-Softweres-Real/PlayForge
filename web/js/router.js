let active = null;

export function currentRoute() {
  const raw = location.hash.startsWith('#') ? location.hash.slice(1) : location.hash;
  const hash = raw || '/';
  const [pathPart, queryPart] = hash.split('?');
  const path = pathPart.startsWith('/') ? pathPart : '/' + pathPart;
  const segments = path.split('/').filter(Boolean).map((s) => decodeURIComponent(s));
  return {
    path,
    segments,
    query: new URLSearchParams(queryPart || ''),
    name: segments[0] || 'home'
  };
}

export function navigate(path, options = {}) {
  let target = String(path || '/');
  if (!target.startsWith('#')) target = '#' + (target.startsWith('/') ? target : '/' + target);
  if (options.replace) {
    history.replaceState(null, '', target);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else if (location.hash === target) {
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    location.hash = target.slice(1);
  }
}

export function startRouter(handler) {
  active = handler;
  window.addEventListener('hashchange', () => {
    if (active) active(currentRoute());
  });
  if (!location.hash) history.replaceState(null, '', '#/');
  if (active) active(currentRoute());
}

export function goHome() {
  navigate('/');
}
