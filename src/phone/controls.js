// One allowlist drives both the private layout and the host's input checks.
const directions = ['moveUp', 'moveLeft', 'moveRight', 'moveDown'];
const screens = {
  ready: { message: 'Ready', actions: ['startBtn'] },
  playing: { message: 'Tap to move', actions: [...directions, 'pauseGame', 'useHint'] },
  noHint: { message: 'Tap to move', actions: [...directions, 'pauseGame'] },
  confirm: { message: 'Use a hint?', actions: ['hintCancel', 'hintConfirm'] },
  paused: { message: 'Paused', actions: ['pauseGame', 'regenerateMaze'] },
  won: { message: 'Maze cleared', actions: ['playAgain'] },
};

function mazeScreen(game) {
  if (game.won) return screens.won;
  if (!game.started) return screens.ready;
  if (document.getElementById('hintModal').classList.contains('show')) return screens.confirm;
  if (game.paused) return screens.paused;
  return document.getElementById('useHint').disabled ? screens.noHint : screens.playing;
}

function mazeView({ message, actions }, revision, { surface, row, column, lcd, keys, spacer }) {
  const color = '#ff6a4d';
  const label = 'P1 · Phone';
  // Event keys fire once on release. There is no repeat timer or held direction to replay.
  const key = (action) => {
    const button = document.getElementById(action);
    const direction = directions.includes(action);
    return {
      id: action,
      label: button.getAttribute('aria-label') || button.textContent.trim(),
      event: 'maze',
      payload: { action, revision },
      color: direction ? color : '#c6f24e',
      ...(direction && { icon: action.slice(4).toLowerCase() }),
    };
  };
  const tray = (list) => keys(list.map(key), { shape: 'paddle', columns: 1 });
  const parts = [];
  if (actions.includes('moveUp')) {
    const [up, left, right, down] = directions;
    const cross = (a, b, c) => row([a, b, c].map((id) => (id ? tray([id]) : spacer())));
    parts.push(
      column([cross(null, up, null), cross(left, null, right), cross(null, down, null)], {
        size: 390,
      })
    );
  }
  const buttons = actions.filter((id) => !directions.includes(id));
  parts.push(column([lcd({ title: 'The Maze Game', text: label, sub: message }), tray(buttons)]));
  return {
    ...surface({ id: 'maze-' + revision, root: row(parts), accent: color }),
    playerLabel: 'P1 PHONE',
    playerColor: color,
  };
}

function controlMaze(room, sdk, game, show) {
  let seat,
    screen,
    revision = 0;
  function update() {
    if (!seat?.connected) return;
    const next = mazeScreen(game);
    if (next === screen) return;
    screen = next;
    room.view(seat.id, mazeView(screen, ++revision, sdk));
  }

  const players = sdk.trackPlayers(room, {
    changed(all) {
      // One relay seat. Keep its identity during a reservation, including host reconnects.
      const previous = seat;
      seat = all.get(seat?.id) || [...all.values()].find((p) => p.source === 'phone');
      if (seat !== previous || !all.online || !seat?.connected) screen = null;
      if (!all.online) show('Reconnecting to Controller+…');
      else if (!seat) show('Scan with your phone camera', true);
      else if (!seat.connected) show('Phone offline · P1 reserved. Reconnect in the same tab.');
      else {
        show('Paired · Tap once per step');
        update();
      }
    },
  });

  const off = room.on('event', ({ playerId, event, payload }) => {
    if (!players.online || !seat?.connected || playerId !== seat.id) return;
    if (event === 'controller-leave') return room.remove(playerId);
    if (event !== 'maze' || payload?.revision !== revision || !screen) return;
    if (screen === mazeScreen(game) && screen.actions.includes(payload.action)) {
      document.getElementById(payload.action).click();
    }
  });

  // Keyboard, swipe and on-screen actions can change the phone layout too.
  const observer = new MutationObserver(update);
  for (const id of ['startOverlay', 'hintModal', 'winModal', 'pauseGame', 'useHint']) {
    observer.observe(document.getElementById(id), { attributeFilter: ['class', 'disabled'] });
  }
  return () => {
    seat = null;
    observer.disconnect();
    players.close();
    off();
  };
}

if (typeof module !== 'undefined') module.exports = controlMaze;
