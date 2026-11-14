import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import {
  CheckCircle2,
  Clock3,
  Heart,
  RotateCcw,
  Trophy,
  Undo2,
} from 'lucide-react';
import AppNav from '../components/AppNav';
import { ErrorBox, Loading } from '../components/ArenaUI';
import axiosClient from '../utils/axiosClient';
import { apiErrorMessage } from '../utils/apiErrorMessage';
const symbols = { '+': '+', '-': '−', '*': '×', '/': '÷' };
const stamp = (data) => ({ ...data, receivedAt: Date.now() });
export default function GamePlayer() {
  const { gameId } = useParams();
  const [session, setSession] = useState(null),
    [game, setGame] = useState(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [answer, setAnswer] = useState(''),
    [selected, setSelected] = useState(null),
    [now, setNow] = useState(Date.now());
  useEffect(() => {
    let active = true;
    setSession(null);
    setError('');
    setSelected(null);
    setAnswer('');
    Promise.all([
      axiosClient.get('/games'),
      axiosClient.post('/games/start', { gameId }),
    ])
      .then(([catalog, round]) => {
        if (active) {
          setGame(catalog.data.games.find((g) => g.id === gameId));
          setSession(stamp(round.data));
        }
      })
      .catch((e) => {
        if (active) setError(apiErrorMessage(e));
      });
    return () => {
      active = false;
    };
  }, [gameId]);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);
  const refresh = useCallback(async () => {
    if (!session?._id) return;
    try {
      setSession(
        stamp((await axiosClient.get(`/games/sessions/${session._id}`)).data),
      );
      setError('');
    } catch (e) {
      setError(apiErrorMessage(e));
    }
  }, [session?._id]);
  async function send(action) {
    if (busy || !session) return;
    setBusy(true);
    setError('');
    try {
      const { data } = await axiosClient.post(
        `/games/sessions/${session._id}/action`,
        { version: session.version, action },
      );
      setSession(stamp(data));
      setAnswer('');
    } catch (e) {
      setError(apiErrorMessage(e));
      if (e.response?.status === 409) {
        try {
          setSession(
            stamp(
              (await axiosClient.get(`/games/sessions/${session._id}`)).data,
            ),
          );
        } catch {
          /* Keep the last saved state for manual retry. */
        }
      }
    } finally {
      setBusy(false);
    }
  }
  async function newRound() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (session.status === 'active')
        await axiosClient.post(`/games/sessions/${session._id}/action`, {
          version: session.version,
          action: { type: 'abandon' },
        });
      const { data } = await axiosClient.post('/games/start', { gameId });
      setSession(stamp(data));
      setSelected(null);
      setAnswer('');
    } catch (e) {
      setError(apiErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  const state = session?.state;
  const serverNow =
    now +
    (session ? new Date(session.serverTime).getTime() - session.receivedAt : 0);
  const revealing = state?.showUntil && serverNow < state.showUntil;
  const finished = session && session.status !== 'active';
  const elapsed = session
    ? Math.max(
        0,
        Math.floor(
          ((session.finishedAt
            ? new Date(session.finishedAt).getTime()
            : serverNow) -
            new Date(session.createdAt)) /
            1000,
        ),
      )
    : 0;
  const board = state?.board;
  function fill(value) {
    if (selected !== null) send({ type: 'set', index: selected, value });
  }
  function boardKeys(e) {
    if (selected === null || game?.kind !== 'board' || e.ctrlKey || e.metaKey)
      return;
    if (/^[1-9]$/.test(e.key)) {
      e.preventDefault();
      fill(Number(e.key));
    } else if (['Backspace', 'Delete', '0'].includes(e.key)) {
      e.preventDefault();
      fill(0);
    }
  }
  return (
    <div className="arena-app">
      <AppNav />
      <main className="arena-main game-player-main">
        <div className="arena-topline">
          <Link to="/games" className="text-link">
            All games · Progress saved
          </Link>
          {session && (
            <span className="game-save-label">
              <CheckCircle2 size={15} />
              Saved to your account
            </span>
          )}
        </div>
        {error && (
          <ErrorBox message={error} retry={session ? refresh : undefined} />
        )}{' '}
        {!game || !state ? (
          !error && <Loading />
        ) : (
          <>
            <div className="game-player-heading">
              <span className="game-card-icon" aria-hidden="true">
                {game.icon}
              </span>
              <div>
                <p className="arena-kicker">{game.category}</p>
                <h1>{game.name}</h1>
              </div>
            </div>
            <p className="arena-muted game-rules">{game.rules}</p>
            <section
              className="arena-card game-play-surface"
              aria-busy={busy}
              data-version={session.version}
            >
              <div className="game-scorebar">
                <div>
                  <span>Score</span>
                  <strong>{session.score}</strong>
                </div>
                <div>
                  <span>
                    <Clock3 size={14} />
                    Elapsed
                  </span>
                  <strong>
                    {Math.floor(elapsed / 60)}:
                    {String(elapsed % 60).padStart(2, '0')}
                  </strong>
                </div>
                <div>
                  <span>{state.totalRounds ? 'Question' : 'Moves'}</span>
                  <strong>
                    {state.totalRounds
                      ? `${Math.min(state.round + 1, state.totalRounds)}/${state.totalRounds}`
                      : state.moves}
                  </strong>
                </div>
                {['quiz', 'memory', 'order'].includes(game.kind) && (
                  <div>
                    <span>
                      <Heart size={14} />
                      Mistakes
                    </span>
                    <strong>
                      {state.mistakes}/{game.kind === 'order' ? 5 : 3}
                    </strong>
                  </div>
                )}
              </div>
              {finished ? (
                <div className="game-finish">
                  <Trophy size={54} color="#c7a9ff" />
                  <p className="arena-kicker">
                    {session.status === 'won'
                      ? 'Challenge complete'
                      : session.status === 'abandoned'
                        ? 'A fresh start'
                        : 'Every attempt is practice'}
                  </p>
                  <h2>
                    {session.status === 'won'
                      ? 'Nicely played.'
                      : session.status === 'abandoned'
                        ? 'Ready for another round?'
                        : 'Give it another go.'}
                  </h2>
                  <strong>{session.score} points</strong>
                  <p className="arena-muted">
                    Your result has been saved to your private game history.
                  </p>
                  <div className="row-actions">
                    <button
                      disabled={busy}
                      className="arena-button"
                      onClick={newRound}
                    >
                      Play again
                    </button>
                    <Link to="/games" className="arena-button secondary">
                      Explore games
                    </Link>
                  </div>
                </div>
              ) : (
                <>
                  {game.kind === 'quiz' && (
                    <div className="game-question">
                      <p className="arena-muted">
                        {gameId === 'sequences'
                          ? 'What comes next?'
                          : gameId === 'operators'
                            ? 'Which operator makes this true?'
                            : 'Find the answer'}
                      </p>
                      <div className="game-prompt">{state.question.prompt}</div>
                      {state.question.options ? (
                        <div className="game-operators">
                          {state.question.options.map((op) => (
                            <button
                              key={op}
                              className="game-number-button"
                              disabled={busy}
                              aria-label={`Choose ${symbols[op]}`}
                              onClick={() =>
                                send({ type: 'answer', value: op })
                              }
                            >
                              {symbols[op]}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <form
                          className="game-answer-form"
                          onSubmit={(e) => {
                            e.preventDefault();
                            send({ type: 'answer', value: answer });
                          }}
                        >
                          <label className="arena-field">
                            <span className="sr-only">Your answer</span>
                            <input
                              autoFocus
                              inputMode="decimal"
                              value={answer}
                              onChange={(e) => setAnswer(e.target.value)}
                              placeholder="Your answer"
                              aria-label="Your answer"
                              maxLength={30}
                              disabled={busy}
                            />
                          </label>
                          <button
                            className="arena-button"
                            disabled={busy || !answer.trim()}
                          >
                            {busy ? 'Checking…' : 'Check answer'}
                          </button>
                        </form>
                      )}
                    </div>
                  )}
                  {game.kind === 'memory' && (
                    <div className="game-question">
                      <p className="arena-muted">
                        Round {state.round + 1} of 3 ·{' '}
                        {revealing
                          ? `Memorise · ${Math.ceil((state.showUntil - serverNow) / 1000)}s`
                          : 'Your turn. What were the digits?'}
                      </p>
                      <div
                        className={`memory-digits ${revealing ? '' : 'hidden-digits'}`}
                        aria-live="polite"
                      >
                        {revealing
                          ? state.sequence
                          : '•'.repeat(3 + state.round)}
                      </div>
                      <form
                        className="game-answer-form"
                        onSubmit={(e) => {
                          e.preventDefault();
                          send({ type: 'answer', value: answer });
                        }}
                      >
                        <label className="arena-field">
                          <span className="sr-only">Remembered digits</span>
                          <input
                            aria-label="Remembered digits"
                            inputMode="numeric"
                            maxLength={8}
                            value={answer}
                            placeholder={
                              revealing
                                ? 'Watch the digits…'
                                : 'Enter the digits in order'
                            }
                            disabled={busy || revealing}
                            onChange={(e) =>
                              setAnswer(e.target.value.replace(/\D/g, ''))
                            }
                          />
                        </label>
                        <button
                          className="arena-button"
                          disabled={busy || revealing || !answer}
                        >
                          {busy ? 'Checking…' : 'Check sequence'}
                        </button>
                      </form>
                    </div>
                  )}
                  {game.kind === 'expression' && (
                    <div className="game-question">
                      <p className="arena-muted">
                        Use every number once to make
                      </p>
                      <div className="game-target">24</div>
                      <div className="game-number-tiles">
                        {state.numbers.map((n, i) => (
                          <span key={i}>{n}</span>
                        ))}
                      </div>
                      <form
                        className="game-answer-form expression-form"
                        onSubmit={(e) => {
                          e.preventDefault();
                          send({ type: 'answer', value: answer });
                        }}
                      >
                        <label className="arena-field">
                          <span className="sr-only">Expression</span>
                          <input
                            aria-label="Expression"
                            value={answer}
                            maxLength={100}
                            onChange={(e) => setAnswer(e.target.value)}
                            placeholder="e.g. (a + b) * (c + d)"
                            disabled={busy}
                            autoComplete="off"
                            autoCapitalize="off"
                          />
                        </label>
                        <button
                          className="arena-button"
                          disabled={busy || !answer.trim()}
                        >
                          Check expression
                        </button>
                      </form>
                      <p className="arena-muted">
                        Use * for × and / for ÷. Parentheses are welcome.
                      </p>
                    </div>
                  )}
                  {game.kind === 'board' && (
                    <div className="game-board-zone" onKeyDown={boardKeys}>
                      <div className="puzzle-grid-shell">
                        {gameId === 'cross-math' && (
                          <div
                            className="cross-targets"
                            style={{
                              gridTemplateColumns: `repeat(${state.size}, minmax(0, 1fr))`,
                            }}
                          >
                            {state.colTargets.map((n, i) => (
                              <span key={i} title={`Column ${i + 1} total`}>
                                ↓ {n}
                              </span>
                            ))}
                          </div>
                        )}
                        <div className="puzzle-board-with-targets">
                          <div
                            className={`puzzle-grid ${gameId}`}
                            style={{
                              gridTemplateColumns: `repeat(${state.size}, minmax(0, 1fr))`,
                            }}
                          >
                            {board.map((value, i) => {
                              const cage = state.cages?.find(
                                (c) => c.cells[0] === i,
                              );
                              return (
                                <button
                                  type="button"
                                  key={i}
                                  disabled={busy || !!state.clues[i]}
                                  onClick={() => setSelected(i)}
                                  aria-label={`Row ${Math.floor(i / state.size) + 1} column ${(i % state.size) + 1}${value ? `, ${value}` : ', empty'}${state.clues[i] ? ', clue' : ''}`}
                                  aria-pressed={selected === i}
                                  className={`game-cell ${state.clues[i] ? 'clue' : ''} ${selected === i ? 'selected' : ''} ${state.conflicts.includes(i) ? 'conflict' : ''} ${gameId === 'mini-sudoku' && i % 6 === 2 ? 'box-right' : ''} ${gameId === 'mini-sudoku' && [1, 3].includes(Math.floor(i / 6)) ? 'box-bottom' : ''} ${gameId === 'cage-math' && i % 2 === 1 ? 'cage-right' : ''}`}
                                >
                                  {cage && (
                                    <small className="cage-clue">
                                      {cage.target}+
                                    </small>
                                  )}
                                  <span>{value || '·'}</span>
                                </button>
                              );
                            })}
                          </div>
                          {gameId === 'cross-math' && (
                            <div className="cross-row-targets">
                              {state.rowTargets.map((n, i) => (
                                <span key={i}>→ {n}</span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                      <p className="arena-muted">
                        {selected === null
                          ? 'Choose an empty cell, then a number below.'
                          : `Cell ${Math.floor(selected / state.size) + 1}, ${(selected % state.size) + 1} selected · choose a number or use your keyboard.`}
                      </p>
                      <div className="game-number-pad">
                        {Array.from(
                          { length: gameId === 'cross-math' ? 9 : state.size },
                          (_, i) => (
                            <button
                              key={i}
                              disabled={busy || selected === null}
                              className="game-number-button"
                              onClick={() => fill(i + 1)}
                              aria-label={`Fill ${i + 1}`}
                            >
                              {i + 1}
                            </button>
                          ),
                        )}
                        <button
                          disabled={busy || selected === null}
                          onClick={() => fill(0)}
                          className="game-number-button erase-button"
                        >
                          Erase
                        </button>
                      </div>
                      <button
                        disabled={busy}
                        className="arena-button secondary"
                        onClick={() => send({ type: 'reset' })}
                      >
                        <RotateCcw size={15} />
                        Reset board
                      </button>
                    </div>
                  )}
                  {game.kind === 'order' && (
                    <div className="game-board-zone">
                      <p className="arena-muted">Find and tap</p>
                      <div className="game-target">{state.next}</div>
                      <div className="puzzle-grid order-grid">
                        {board.map((n, i) => (
                          <button
                            key={i}
                            aria-label={`Number ${n}`}
                            className={`game-cell ${n < state.next ? 'complete' : ''}`}
                            disabled={busy || n < state.next}
                            onClick={() => send({ type: 'cell', index: i })}
                          >
                            {n < state.next ? '✓' : n}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {game.kind === 'maze' && (
                    <div className="game-board-zone">
                      <div className="maze-totals">
                        <span>
                          Current <strong>{state.current}</strong>
                        </span>
                        <span>
                          Target <strong>{state.target}</strong>
                        </span>
                        <span>
                          Visited <strong>{state.path.length}/16</strong>
                        </span>
                      </div>
                      <div className="puzzle-grid maze-grid">
                        {board.map((tile, i) => (
                          <button
                            key={i}
                            disabled={busy || state.path.includes(i)}
                            onClick={() => send({ type: 'cell', index: i })}
                            aria-label={`Tile ${i + 1}, ${i === 0 ? 'start' : `${symbols[tile.op]} ${tile.n}`}${i === state.goal ? ', goal' : ''}`}
                            className={`game-cell ${state.path.includes(i) ? 'visited' : ''} ${state.path.at(-1) === i ? 'current' : ''}`}
                          >
                            <small>
                              {i === 0
                                ? 'S'
                                : i === state.goal
                                  ? 'G'
                                  : state.path.includes(i)
                                    ? state.path.indexOf(i) + 1
                                    : ''}
                            </small>
                            <span>
                              {i === 0
                                ? tile.n
                                : `${symbols[tile.op]} ${tile.n}`}
                            </span>
                          </button>
                        ))}
                      </div>
                      <div className="row-actions">
                        <button
                          disabled={busy || state.path.length < 2}
                          className="arena-button secondary"
                          onClick={() => send({ type: 'undo' })}
                        >
                          <Undo2 size={16} />
                          Undo step
                        </button>
                        <button
                          disabled={busy}
                          className="arena-button secondary"
                          onClick={() => send({ type: 'reset' })}
                        >
                          Reset path
                        </button>
                      </div>
                    </div>
                  )}
                  {state.message && (
                    <p role="status" className="game-feedback">
                      {state.message}
                    </p>
                  )}
                  <div className="game-bottom-bar">
                    <span className="arena-muted">
                      {busy
                        ? 'Saving your move…'
                        : 'Leave anytime. Your progress will be here.'}
                    </span>
                    <button
                      className="text-link"
                      disabled={busy}
                      onClick={newRound}
                    >
                      Start a new round
                    </button>
                  </div>
                </>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
