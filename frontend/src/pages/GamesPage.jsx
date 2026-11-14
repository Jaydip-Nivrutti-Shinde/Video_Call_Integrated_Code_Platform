import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Brain, Gamepad2, Sparkles, Trophy } from 'lucide-react';
import AppNav from '../components/AppNav';
import {
  Empty,
  ErrorBox,
  Loading,
  Stat,
  dateTime,
} from '../components/ArenaUI';
import axiosClient from '../utils/axiosClient';
import { apiErrorMessage } from '../utils/apiErrorMessage';
export default function GamesPage() {
  const [data, setData] = useState(null),
    [error, setError] = useState(''),
    [filter, setFilter] = useState('All games');
  const load = useCallback(async () => {
    try {
      setData((await axiosClient.get('/games')).data);
      setError('');
    } catch (e) {
      setError(apiErrorMessage(e));
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  const games = data?.games.filter(
    (g) => filter === 'All games' || g.category === filter,
  );
  return (
    <div className="arena-app">
      <AppNav />
      <main className="arena-main">
        <div className="arena-topline">
          <div>
            <p className="arena-kicker">A different kind of workout</p>
            <h1>Play. Think. Level up.</h1>
            <p className="arena-muted">
              Ten small challenges for a sharper mind. Find your favourite way
              to think.
            </p>
          </div>
          <span className="games-hero-symbol">
            <Brain size={42} />
          </span>
        </div>
        <section className="arena-card games-banner">
          <div>
            <span className="arena-badge">
              The brain break you can feel good about
            </span>
            <h2 className="space-top">A few minutes. A fresh perspective.</h2>
            <p className="arena-muted">
              Stretch your logic, sharpen your arithmetic, or put your memory to
              work. Your progress saves to your account.
            </p>
          </div>
          <div className="games-banner-art" aria-hidden="true">
            <span>6</span>
            <span>+</span>
            <span>9</span>
            <span>×</span>
            <span>?</span>
            <span>3</span>
          </div>
        </section>
        {data && (
          <div className="arena-stats">
            <Stat
              icon={Gamepad2}
              label="Games to explore"
              value={data.games.length}
            />
            <Stat
              icon={Sparkles}
              label="Rounds played"
              value={data.games.reduce((s, g) => s + g.played, 0)}
              color="blue"
            />
            <Stat
              icon={Trophy}
              label="Rounds won"
              value={data.games.reduce((s, g) => s + g.wins, 0)}
              color="orange"
            />
            <Stat
              icon={Brain}
              label="Games in progress"
              value={data.games.filter((g) => g.activeSession).length}
              color="green"
            />
          </div>
        )}
        <div className="arena-tabs" aria-label="Game categories">
          {['All games', 'Arithmetic', 'Logic', 'Memory'].map((name) => (
            <button
              key={name}
              className={filter === name ? 'active' : ''}
              onClick={() => setFilter(name)}
            >
              {name}
            </button>
          ))}
        </div>
        {error && <ErrorBox message={error} retry={load} />}{' '}
        {!data ? (
          !error && <Loading />
        ) : (
          <>
            <div className="games-catalog">
              {games.map((game, i) => (
                <article
                  key={game.id}
                  className={`arena-card game-card game-color-${i % 4}`}
                >
                  <div className="game-card-top">
                    <span className="game-card-icon" aria-hidden="true">
                      {game.icon}
                    </span>
                    <span className="arena-badge">{game.category}</span>
                  </div>
                  <h2>{game.name}</h2>
                  <p className="arena-muted">{game.description}</p>
                  <div className="game-card-stats">
                    <span>
                      Best <strong>{game.best}</strong>
                    </span>
                    <span>
                      Won{' '}
                      <strong>
                        {game.wins}/{game.played}
                      </strong>
                    </span>
                  </div>
                  <Link
                    to={`/games/${game.id}`}
                    aria-label={`Play ${game.name}`}
                    className="arena-button full-width"
                  >
                    {game.activeSession ? 'Resume game' : 'Let’s play'}
                  </Link>
                </article>
              ))}
            </div>
            <section className="arena-card space-top">
              <div className="arena-card-head">
                <div>
                  <h2>Your recent rounds</h2>
                  <p className="arena-muted">
                    Private to your account. Small wins worth keeping.
                  </p>
                </div>
                <Trophy color="#bda3ff" size={22} />
              </div>
              {!data.history.length ? (
                <Empty title="Your first game is waiting">
                  Choose a challenge above. Your finished rounds will appear
                  here.
                </Empty>
              ) : (
                <div className="arena-table-wrap">
                  <table className="arena-table">
                    <thead>
                      <tr>
                        <th>Game</th>
                        <th>Result</th>
                        <th>Score</th>
                        <th>Finished</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.history.map((round) => (
                        <tr key={round._id}>
                          <td>
                            {data.games.find((g) => g.id === round.gameId)
                              ?.name || round.gameId}
                          </td>
                          <td>
                            <span
                              className={`arena-badge ${round.status === 'won' ? 'accepted' : 'ended'}`}
                            >
                              {round.status === 'won' ? 'Won' : 'Try again'}
                            </span>
                          </td>
                          <td>{round.score}</td>
                          <td>{dateTime(round.finishedAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
