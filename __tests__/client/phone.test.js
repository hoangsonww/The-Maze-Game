const fs = require('fs');
const controlMaze = require('../../src/phone/controls');

describe('Local maze phone controls', () => {
  let game, room, event, players, refresh, detach, clicked;
  const seat = { id: 'one', source: 'phone', connected: true };
  const send = (action, revision, playerId = seat.id) =>
    event({ playerId, event: 'maze', payload: { action, revision } });

  beforeEach(() => {
    document.body.innerHTML = fs.readFileSync(
      require.resolve('../../src/phone/index.html'),
      'utf8'
    );
    clicked = jest.fn();
    document.querySelectorAll('button').forEach((button) => {
      button.onclick = () => clicked(button.id);
    });
    game = { started: true };
    players = new Map([[seat.id, { ...seat }]]);
    players.online = true;
    players.close = jest.fn();
    room = {
      on(type, callback) {
        expect(type).toBe('event');
        event = callback;
        return () => {
          event = null;
        };
      },
      view: jest.fn(),
      remove: jest.fn(),
    };
    // Keep this suite offline and independent of the optional SDK checkout.
    const part = (value) => value;
    const sdk = {
      trackPlayers(room, { changed }) {
        refresh = () => changed(players);
        refresh();
        return players;
      },
      surface: part,
      row: part,
      column: part,
      lcd: part,
      keys: part,
      spacer: part,
    };
    detach = controlMaze(room, sdk, game, jest.fn());
  });

  afterEach(() => detach());

  test('only P1 can tap a currently displayed action', () => {
    send('moveLeft', 1, 'other');
    send('connect', 1);
    send('hintConfirm', 1);
    send('moveUp', 0);
    send('moveDown', 1);
    expect(clicked.mock.calls).toEqual([['moveDown']]);
    event({ event: 'controller-leave', playerId: seat.id, payload: { playerId: 'other' } });
    expect(room.remove).toHaveBeenCalledWith(seat.id);
  });

  test('a keyboard hint changes the layout and invalidates old actions', async () => {
    document.getElementById('hintModal').classList.add('show');
    send('moveUp', 1);
    await Promise.resolve();
    send('hintConfirm', 1);
    send('moveRight', 2);
    send('hintCancel', 2);
    expect(clicked.mock.calls).toEqual([['hintCancel']]);
    expect(room.view).toHaveBeenCalledTimes(2);
  });

  test('disconnect rejects a confirmation queued while the hint was open', async () => {
    document.getElementById('hintModal').classList.add('show');
    await Promise.resolve();
    const queued = event;
    detach();
    queued({ playerId: seat.id, event: 'maze', payload: { action: 'hintConfirm', revision: 2 } });
    expect(clicked).not.toHaveBeenCalled();
  });

  test('a reserved seat receives fresh controls on return and ignores delayed taps', () => {
    players.get(seat.id).connected = false;
    players.set('other', { ...seat, id: 'other' });
    refresh();
    send('moveUp', 1);
    send('moveUp', 2, 'other');
    players.get(seat.id).connected = true;
    refresh();
    send('moveUp', 1);
    send('moveRight', 2);
    expect(clicked.mock.calls).toEqual([['moveRight']]);
    expect(room.view.mock.calls.map(([id]) => id)).toEqual(['one', 'one']);
  });
});
