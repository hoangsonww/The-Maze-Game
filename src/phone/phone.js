// This page runs the same engine without loading accounts, saving progress or sending scores.
// Both classic scripts run before DOMContentLoaded. Replace only this page's default boot.
document.removeEventListener('DOMContentLoaded', bootMazeGame);
class LocalMaze extends MazeGame {
  loadSettings() {
    return {};
  }
  loadStats() {
    return { gamesPlayed: 0, gamesWon: 0, totalScore: 0 };
  }
  saveSettings() {}
  saveStats() {}
  startGameSession() {}
  submitToLeaderboard() {}
  checkAchievements() {}

  openHintModal(remaining) {
    this.hintFocus = document.activeElement;
    super.openHintModal(remaining);
    // Keep the same local stop button reachable while the rest of the page is inert.
    byId('hintCancel').after(byId('stop'));
    document.querySelector('main').inert = true;
    byId('hintCancel').focus();
  }
  closeHintModal() {
    super.closeHintModal();
    const main = document.querySelector('main');
    main.inert = false;
    const target = this.hintFocus;
    if (!target) return;
    this.hintFocus = null;
    byId('pairing').append(byId('stop'));
    // Confirmation may disable Hint, and disconnect hides the stop button.
    queueMicrotask(() => {
      target.focus();
      if (!main.contains(document.activeElement)) byId('pauseGame').focus();
    });
  }
}

const byId = (id) => document.getElementById(id);
const game = new LocalMaze();
window.game = game;
for (const theme of Object.keys(game.themes)) {
  byId('themeSelect').add(new Option(theme[0].toUpperCase() + theme.slice(1), theme));
}

let pending, room, detach, expiry;
function show(message, invite = false) {
  byId('status').textContent = invite && !room.qrSVG ? 'Use the code below' : message;
  byId('invite').hidden = !invite;
  const active = !!pending || !!room;
  byId('connect').hidden = active;
  byId('privacy').hidden = active;
  byId('stop').hidden = !active;
  byId('stop').textContent = room && !invite ? 'Disconnect' : 'Cancel pairing';
  byId('qr').hidden = !invite || !room.qrSVG;
  if (invite && room.qrSVG) {
    byId('qr').src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(room.qrSVG);
  } else byId('qr').removeAttribute('src');
  byId('codeLine').hidden = !invite || !room.joinCode;
  byId('code').textContent = invite ? room.joinCode : '';
}

function stop(message) {
  pending?.abort();
  pending = null;
  clearTimeout(expiry);
  detach?.();
  detach = null;
  const old = room;
  room = null;
  byId('connect').textContent = message ? 'Retry' : 'Connect phone';
  show(message || 'Play with your phone');
  game.closeHintModal();
  old?.close();
}

async function connect() {
  if (room || pending) return;
  const attempt = new AbortController();
  pending = attempt;
  show('Connecting to Controller+…');
  try {
    const { createRoom, trackPlayers } = await import('./sdk/src/relay-host.mjs');
    const surface = await import('./sdk/src/surface.mjs');
    if (attempt.signal.aborted) return;
    const opened = await createRoom({
      game: { id: 'the-maze-game', name: 'The Maze Game' },
      maxPlayers: 1,
      relay: 'https://controller.plus',
      localControllers: false,
      peer: false,
      signal: attempt.signal,
      fetchImpl: (url, options) => fetch(url, { ...options, redirect: 'error' }),
    });
    if (attempt.signal.aborted) return opened.close();
    room = opened;
    pending = null;
    if (!room.qrSVG && !room.joinCode) return stop('No invitation available.');
    const expired = () => stop('Room ended. Connect again to keep playing.');
    if (room.expires) expiry = setTimeout(expired, Date.parse(room.expires) - Date.now());
    const offError = room.on('error', ({ code }) => {
      if (code === 'room_expired' || code === 'unauthorized') expired();
      if (code === 'invalid_view') stop('Could not display controls. Try the browser controller.');
    });
    const offDrop = room.session.on('disconnected', () => {
      if (!opened.session.reconnect) expired();
    });
    const release = controlMaze(room, { trackPlayers, ...surface }, game, show);
    detach = () => {
      offDrop();
      offError();
      release();
    };
  } catch (error) {
    if (!attempt.signal.aborted) {
      stop(
        ['rate_limited', 'room_limit'].includes(error.code)
          ? 'Room limit reached. Retry in a minute.'
          : 'Could not connect. Local controls still work.'
      );
    }
  }
}

byId('qr').onerror = () => {
  if (byId('invite').hidden) return;
  byId('qr').hidden = true;
  if (!room?.joinCode) stop('No invitation available.');
  else byId('status').textContent = 'Use the code below';
};
byId('connect').onclick = connect;
byId('stop').onclick = () => stop();
window.addEventListener('pagehide', () => stop());
