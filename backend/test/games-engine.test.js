const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  catalog,
  createGame,
  act,
  view,
  sudokuSolutions,
  expressionValue,
  conflicts,
} = require('../src/games/engine');
const expressions = {
  '1,2,3,4': '(1+3)*(2+4)',
  '3,3,4,4': '3*4+3*4',
  '1,3,4,6': '6/(1-3/4)',
  '1,2,4,8': '(8+4)*2*1',
};
test('all ten games are distinct, solvable, and award scores only through valid moves', () => {
  assert.equal(catalog.length, 10);
  assert.equal(new Set(catalog.map((g) => g.id)).size, 10);
  for (const game of catalog) {
    let state = createGame(game.id, 0);
    const publicState = view(game.id, state, 10000);
    assert.equal(publicState.solution, undefined);
    assert.equal(publicState.question?.answer, undefined);
    assert.equal(publicState.sequence, undefined);
    if (game.kind === 'quiz')
      while (state.status === 'active')
        state = act(game.id, state, {
          type: 'answer',
          value: String(state.question.answer),
        });
    if (game.kind === 'board') {
      assert.equal(
        conflicts(game.id, { ...state, board: state.solution }).length,
        0,
      );
      for (let i = 0; i < state.clues.length; i++)
        if (!state.clues[i])
          state = act(game.id, state, {
            type: 'set',
            index: i,
            value: state.solution[i],
          });
    }
    if (game.kind === 'expression')
      state = act(game.id, state, {
        type: 'answer',
        value: expressions[[...state.numbers].sort((a, b) => a - b).join(',')],
      });
    if (game.kind === 'order')
      for (let value = 1; value <= 16; value++)
        state = act(game.id, state, {
          type: 'cell',
          index: state.board.indexOf(value),
        });
    if (game.kind === 'maze')
      for (const index of [1, 2, 3, 7, 6, 5, 4, 8, 9, 10, 11, 15, 14, 13, 12])
        state = act(game.id, state, { type: 'cell', index });
    if (game.kind === 'memory')
      while (state.status === 'active')
        state = act(
          game.id,
          state,
          { type: 'answer', value: state.sequence },
          state.showUntil + 1,
        );
    assert.equal(state.status, 'won', `${game.id} must be completable`);
    assert.ok(state.score > 0);
    assert.throws(
      () => act(game.id, state, { type: 'answer', value: '1' }),
      /finished/,
    );
  }
});
test('Sudoku puzzles have exactly one solution, retained clues, and no starting conflicts', () => {
  for (let attempt = 0; attempt < 15; attempt++) {
    const state = createGame('mini-sudoku');
    assert.equal(sudokuSolutions([...state.clues]), 1);
    assert.equal(conflicts('mini-sudoku', state).length, 0);
    assert.ok(state.clues.filter((n) => !n).length >= 12);
    assert.throws(
      () =>
        act('mini-sudoku', state, {
          type: 'set',
          index: state.clues.findIndex(Boolean),
          value: 1,
        }),
      /editable/,
    );
  }
});
test('answer validation, loss conditions, maze adjacency and memory reveal time are enforced', () => {
  let quiz = createGame('mental-math');
  for (let i = 0; i < 3; i++)
    quiz = act('mental-math', quiz, { type: 'answer', value: '99999999' });
  assert.equal(quiz.status, 'lost');
  assert.equal(quiz.score, 0);
  const memory = createGame('number-memory', 0);
  assert.equal(view('number-memory', memory, 1).sequence, memory.sequence);
  assert.equal(view('number-memory', memory, 3501).sequence, undefined);
  assert.throws(
    () =>
      act(
        'number-memory',
        memory,
        { type: 'answer', value: memory.sequence },
        3000,
      ),
    /Wait/,
  );
  const maze = createGame('math-maze');
  assert.throws(
    () => act('math-maze', maze, { type: 'cell', index: 15 }),
    /beside/,
  );
  const step = act('math-maze', maze, { type: 'cell', index: 1 });
  assert.throws(
    () => act('math-maze', step, { type: 'cell', index: 0 }),
    /unvisited/,
  );
  assert.deepEqual(act('math-maze', step, { type: 'undo' }).path, [0]);
  assert.throws(
    () => expressionValue('1+2+3+4;process.exit()', [1, 2, 3, 4]),
    /Use only/,
  );
  assert.throws(() => expressionValue('1+1+3+4', [1, 2, 3, 4]), /exactly once/);
  assert.equal(expressionValue('(1+3)*(2+4)', [1, 2, 3, 4]), 24);
  assert.throws(() => expressionValue('4/(3-3)*4', [3, 3, 4, 4]), /zero/);
});
