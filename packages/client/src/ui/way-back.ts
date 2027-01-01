const GUARD = 'ryujin';

export function guardWayBack(goBack: () => boolean): void {
  if ('standalone' in navigator) return;
  let isGuarded = history.state === GUARD;
  const guard = (): void => {
    if (isGuarded) return;
    isGuarded = true;
    history.pushState(GUARD, '');
  };
  document.addEventListener('click', ({ isTrusted }) => isTrusted && guard(), { capture: true });
  window.addEventListener('popstate', () => {
    isGuarded = history.state === GUARD;
    if (!isGuarded && goBack()) guard();
  });
}
