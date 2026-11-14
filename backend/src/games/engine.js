const { randomInt } = require('node:crypto');
const { fail } = require('../utils/http');
const catalog = [
  {
    id: 'mental-math',
    name: 'Arithmetic Sprint',
    category: 'Arithmetic',
    icon: '⚡',
    description: 'A quick workout for your mental maths.',
    rules:
      'Answer eight arithmetic questions. Three mistakes end the round. Each correct answer earns 100 points.',
    kind: 'quiz',
  },
  {
    id: 'mini-sudoku',
    name: 'Mini Sudoku',
    category: 'Logic',
    icon: '▦',
    description: 'Six numbers. One satisfying solution.',
    rules:
      'Fill the 6 × 6 grid with 1–6. Each row, column and outlined 2 × 3 box must contain every number once. Clues cannot be changed.',
    kind: 'board',
  },
  {
    id: 'math-maze',
    name: 'Math Maze',
    category: 'Logic',
    icon: '⌁',
    description: 'Find a route that makes the numbers work.',
    rules:
      'Start at S. Visit every tile exactly once using horizontal or vertical moves, finishing at G with the target total. Apply each tile’s operation immediately, left to right. Undo to explore another path.',
    kind: 'maze',
  },
  {
    id: 'cross-math',
    name: 'Cross Math',
    category: 'Arithmetic',
    icon: '✚',
    description: 'Complete a crossword made of equations.',
    rules:
      'Use each number 1–9 once. Fill the missing cells so each row and column adds to its target. Fixed clues stay in place.',
    kind: 'board',
  },
  {
    id: 'cage-math',
    name: 'Cage Math',
    category: 'Logic',
    icon: '◇',
    description: 'Small cages. Clever calculations.',
    rules:
      'Use 1–4 once in each row and column. Each outlined two-cell cage must add to the clue shown in its top-left cell. Any valid solution is accepted.',
    kind: 'board',
  },
  {
    id: 'number-memory',
    name: 'Number Memory',
    category: 'Memory',
    icon: '◉',
    description: 'Hold the pattern. Recall the sequence.',
    rules:
      'Memorise the digits before they disappear, then enter them in the same order. Complete three rounds of increasing length. Three mistakes end the game.',
    kind: 'memory',
  },
  {
    id: 'sequences',
    name: 'Pattern Finder',
    category: 'Logic',
    icon: '⋯',
    description: 'Spot the rule and find what comes next.',
    rules:
      'Find the next number in eight arithmetic or geometric sequences. Three mistakes end the round. Each correct answer earns 100 points.',
    kind: 'quiz',
  },
  {
    id: 'operators',
    name: 'Missing Operator',
    category: 'Arithmetic',
    icon: '÷',
    description: 'One missing sign completes the equation.',
    rules:
      'Choose +, −, × or ÷ to make each equation true. Complete eight equations, with up to three mistakes.',
    kind: 'quiz',
  },
  {
    id: 'make-24',
    name: 'Make 24',
    category: 'Arithmetic',
    icon: '24',
    description: 'Four numbers. A target. Your approach.',
    rules:
      'Use all four given numbers exactly once, with +, −, ×, ÷ and parentheses, to make 24. Normal operator precedence applies. Type * for multiplication and / for division.',
    kind: 'expression',
  },
  {
    id: 'number-order',
    name: 'Number Rush',
    category: 'Memory',
    icon: '↗',
    description: 'Find your focus and clear the grid.',
    rules:
      'Tap the numbers from 1 through 16 in order. Five incorrect taps end the game. Every correct tap earns 100 points; mistakes cost 25 points.',
    kind: 'order',
  },
];
const int = (a, b) => randomInt(a, b + 1);
const shuffle = (values) => {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = int(0, i);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};
const symbols = { '+': '+', '-': '−', '*': '×', '/': '÷' };
function calculation(a, op, b) {
  return op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : a / b;
}
function question(gameId) {
  if (gameId === 'sequences') {
    const start = int(1, 9),
      step = int(2, 5),
      geometric = int(0, 1);
    const values = Array.from({ length: 5 }, (_, i) =>
      geometric ? start * step ** i : start + step * i,
    );
    return {
      prompt: `${values.slice(0, 4).join('   ·   ')}   ·   ?`,
      answer: values[4],
    };
  }
  const op = ['+', '-', '*', '/'][int(0, 3)];
  const b = int(2, 9),
    a = op === '/' ? b * int(2, 9) : int(10, 30);
  const answer = calculation(a, op, b);
  return gameId === 'operators'
    ? {
        prompt: `${a}  ?  ${b}  =  ${answer}`,
        answer: op,
        options: Object.keys(symbols),
      }
    : { prompt: `${a}  ${symbols[op]}  ${b}  =  ?`, answer };
}
function sudokuSolutions(board, limit = 2) {
  let count = 0;
  function solve() {
    const index = board.indexOf(0);
    if (index < 0) {
      count++;
      return;
    }
    const row = Math.floor(index / 6),
      col = index % 6;
    for (let value = 1; value <= 6 && count < limit; value++) {
      if (
        Array.from(
          { length: 6 },
          (_, i) =>
            board[row * 6 + i] === value || board[i * 6 + col] === value,
        ).some(Boolean)
      )
        continue;
      let clash = false;
      for (let r = row - (row % 2); r < row - (row % 2) + 2; r++)
        for (let c = col - (col % 3); c < col - (col % 3) + 3; c++)
          if (board[r * 6 + c] === value) clash = true;
      if (!clash) {
        board[index] = value;
        solve();
        board[index] = 0;
      }
    }
  }
  solve();
  return count;
}
function createGame(gameId, now = Date.now()) {
  if (!catalog.some((g) => g.id === gameId)) fail(404, 'Game not found');
  const state = {
    status: 'active',
    score: 0,
    moves: 0,
    message: '',
    mistakes: 0,
  };
  if (['mental-math', 'sequences', 'operators'].includes(gameId))
    Object.assign(state, {
      round: 0,
      question: question(gameId),
      totalRounds: 8,
      correct: 0,
    });
  if (gameId === 'number-memory')
    Object.assign(state, {
      round: 0,
      sequence: Array.from({ length: 3 }, () => int(0, 9)).join(''),
      showUntil: now + 3500,
    });
  if (gameId === 'number-order')
    Object.assign(state, {
      board: shuffle(Array.from({ length: 16 }, (_, i) => i + 1)),
      next: 1,
    });
  if (gameId === 'make-24')
    state.numbers = shuffle(
      [
        [1, 2, 3, 4],
        [3, 3, 4, 4],
        [1, 3, 4, 6],
        [1, 2, 4, 8],
      ][int(0, 3)],
    );
  if (gameId === 'mini-sudoku') {
    const digits = shuffle([1, 2, 3, 4, 5, 6]);
    const solution = Array.from(
      { length: 36 },
      (_, i) =>
        digits[
          (Math.floor(i / 6) * 3 +
            Math.floor(Math.floor(i / 6) / 2) +
            (i % 6)) %
            6
        ],
    );
    const clues = [...solution];
    let removed = 0;
    for (const i of shuffle(Array.from({ length: 36 }, (_, i) => i))) {
      const value = clues[i];
      clues[i] = 0;
      if (sudokuSolutions([...clues]) !== 1) clues[i] = value;
      else removed++;
      if (removed === 16) break;
    }
    Object.assign(state, { size: 6, solution, clues, board: [...clues] });
  }
  if (gameId === 'cage-math') {
    const digits = shuffle([1, 2, 3, 4]);
    const solution = Array.from(
      { length: 16 },
      (_, i) => digits[(Math.floor(i / 4) + (i % 4)) % 4],
    );
    const cages = Array.from({ length: 8 }, (_, i) => ({
      cells: [i * 2, i * 2 + 1],
      target: solution[i * 2] + solution[i * 2 + 1],
    }));
    const clues = Array(16).fill(0);
    clues[0] = solution[0];
    Object.assign(state, {
      size: 4,
      solution,
      cages,
      clues,
      board: [...clues],
    });
  }
  if (gameId === 'cross-math') {
    const solution = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]),
      clues = [...solution];
    shuffle(Array.from({ length: 9 }, (_, i) => i))
      .slice(0, 5)
      .forEach((i) => {
        clues[i] = 0;
      });
    Object.assign(state, {
      size: 3,
      solution,
      clues,
      board: [...clues],
      rowTargets: Array.from({ length: 3 }, (_, r) =>
        solution.slice(r * 3, r * 3 + 3).reduce((a, b) => a + b, 0),
      ),
      colTargets: Array.from(
        { length: 3 },
        (_, c) => solution[c] + solution[c + 3] + solution[c + 6],
      ),
    });
  }
  if (gameId === 'math-maze') {
    const board = Array.from({ length: 16 }, () => ({
      op: int(0, 4) === 0 ? '*' : ['+', '-'][int(0, 1)],
      n: int(1, 5),
    }));
    board[0] = { op: '+', n: int(1, 9) };
    const solution = [0, 1, 2, 3, 7, 6, 5, 4, 8, 9, 10, 11, 15, 14, 13, 12];
    const target = solution
      .slice(1)
      .reduce(
        (value, i) => calculation(value, board[i].op, board[i].n),
        board[0].n,
      );
    Object.assign(state, {
      board,
      size: 4,
      target,
      goal: 12,
      path: [0],
      current: board[0].n,
    });
  }
  return state;
}
function conflicts(gameId, state) {
  const result = new Set(),
    { board, size } = state;
  if (!['mini-sudoku', 'cage-math', 'cross-math'].includes(gameId)) return [];
  function duplicates(indices) {
    for (const i of indices)
      if (board[i] && indices.some((j) => j !== i && board[j] === board[i]))
        result.add(i);
  }
  for (let i = 0; i < size; i++) {
    const row = Array.from({ length: size }, (_, j) => i * size + j),
      col = Array.from({ length: size }, (_, j) => j * size + i);
    duplicates(row);
    duplicates(col);
    if (gameId === 'cross-math')
      for (const [cells, target] of [
        [row, state.rowTargets[i]],
        [col, state.colTargets[i]],
      ]) {
        const sum = cells.reduce((v, j) => v + board[j], 0);
        if (sum > target || (cells.every((j) => board[j]) && sum !== target))
          cells.forEach((j) => result.add(j));
      }
  }
  if (gameId === 'cross-math') duplicates(board.map((_, i) => i));
  if (gameId === 'mini-sudoku')
    for (let r = 0; r < 6; r += 2)
      for (let c = 0; c < 6; c += 3)
        duplicates([
          r * 6 + c,
          r * 6 + c + 1,
          r * 6 + c + 2,
          (r + 1) * 6 + c,
          (r + 1) * 6 + c + 1,
          (r + 1) * 6 + c + 2,
        ]);
  if (gameId === 'cage-math')
    for (const cage of state.cages)
      if (
        cage.cells.every((i) => board[i]) &&
        cage.cells.reduce((sum, i) => sum + board[i], 0) !== cage.target
      )
        cage.cells.forEach((i) => result.add(i));
  return [...result];
}
function expressionValue(text, numbers) {
  if (
    typeof text !== 'string' ||
    text.length > 100 ||
    /[^\d\s+\-*/()]/.test(text)
  )
    fail(400, 'Use only the four numbers, +, -, *, / and parentheses.');
  const tokens = text.match(/\d+|[+\-*/()]/g) || [];
  const used = tokens
    .filter((t) => /^\d+$/.test(t))
    .map(Number)
    .sort((a, b) => a - b);
  if (
    JSON.stringify(used) !== JSON.stringify([...numbers].sort((a, b) => a - b))
  )
    fail(400, 'Use each of the four given numbers exactly once.');
  let position = 0;
  function factor() {
    if (tokens[position] === '(') {
      position++;
      const value = sum();
      if (tokens[position++] !== ')') fail(400, 'Check your parentheses.');
      return value;
    }
    const token = tokens[position++];
    if (!/^\d+$/.test(token || '')) fail(400, 'Enter a valid expression.');
    return Number(token);
  }
  function product() {
    let value = factor();
    while (['*', '/'].includes(tokens[position])) {
      const op = tokens[position++],
        right = factor();
      if (op === '/' && Math.abs(right) < 1e-10)
        fail(400, 'Division by zero is not allowed.');
      value = calculation(value, op, right);
    }
    return value;
  }
  function sum() {
    let value = product();
    while (['+', '-'].includes(tokens[position])) {
      const op = tokens[position++];
      value = calculation(value, op, product());
    }
    return value;
  }
  const value = sum();
  if (position !== tokens.length || !Number.isFinite(value))
    fail(400, 'Enter a valid expression.');
  return value;
}
function act(gameId, original, action, now = Date.now()) {
  if (!action || typeof action !== 'object' || Array.isArray(action))
    fail(400, 'Invalid move');
  const state = structuredClone(original);
  if (state.status !== 'active')
    fail(409, 'This game has finished. Start a new round.');
  state.message = '';
  state.moves++;
  if (['mental-math', 'sequences', 'operators'].includes(gameId)) {
    if (
      action.type !== 'answer' ||
      typeof action.value !== 'string' ||
      action.value.length > 30 ||
      !action.value.trim()
    )
      fail(400, 'Enter an answer.');
    const correct =
      gameId === 'operators'
        ? action.value === state.question.answer
        : Number(action.value) === state.question.answer;
    if (correct) {
      state.correct++;
      state.score += 100;
      state.message = 'Correct. Keep it going!';
    } else {
      state.mistakes++;
      state.message = `Not quite. The answer was ${symbols[state.question.answer] || state.question.answer}.`;
    }
    state.round++;
    if (state.mistakes >= 3) state.status = 'lost';
    else if (state.round >= state.totalRounds) state.status = 'won';
    else state.question = question(gameId);
  } else if (gameId === 'number-memory') {
    if (
      action.type !== 'answer' ||
      typeof action.value !== 'string' ||
      !/^\d{1,8}$/.test(action.value)
    )
      fail(400, 'Enter the digits in order.');
    if (now < state.showUntil)
      fail(409, 'Wait until the digits disappear before answering.');
    if (action.value === state.sequence) {
      state.round++;
      state.score += 100;
      state.message = 'Perfect recall!';
    } else {
      state.mistakes++;
      state.message = 'Try the next sequence. You can do this.';
    }
    if (state.mistakes >= 3) state.status = 'lost';
    else if (state.round >= 3) state.status = 'won';
    else {
      state.sequence = Array.from({ length: 3 + state.round }, () =>
        int(0, 9),
      ).join('');
      state.showUntil = now + 3500;
    }
  } else if (gameId === 'make-24') {
    if (action.type !== 'answer') fail(400, 'Submit an expression.');
    const value = expressionValue(action.value, state.numbers);
    if (Math.abs(value - 24) < 1e-8) {
      state.status = 'won';
      state.score = Math.max(100, 1000 - (state.moves - 1) * 25);
      state.message = 'Exactly 24. Nicely done!';
    } else
      state.message = `That makes ${Math.round(value * 1000) / 1000}. Try another expression.`;
  } else if (gameId === 'number-order') {
    if (
      action.type !== 'cell' ||
      !Number.isInteger(action.index) ||
      action.index < 0 ||
      action.index >= 16
    )
      fail(400, 'Choose a grid cell.');
    if (state.board[action.index] === state.next) {
      state.next++;
      state.score += 100;
      if (state.next === 17) {
        state.status = 'won';
        state.message = 'Grid cleared. Great focus!';
      }
    } else {
      state.mistakes++;
      state.score = Math.max(0, state.score - 25);
      state.message = `Look for ${state.next}.`;
      if (state.mistakes >= 5) state.status = 'lost';
    }
  } else if (gameId === 'math-maze') {
    if (action.type === 'undo' && state.path.length > 1) state.path.pop();
    else if (action.type === 'reset') state.path = [0];
    else if (action.type === 'cell') {
      const i = action.index,
        previous = state.path.at(-1);
      if (
        !Number.isInteger(i) ||
        i < 0 ||
        i >= 16 ||
        state.path.includes(i) ||
        Math.abs(Math.floor(i / 4) - Math.floor(previous / 4)) +
          Math.abs((i % 4) - (previous % 4)) !==
          1
      )
        fail(400, 'Choose an unvisited tile beside your current tile.');
      state.path.push(i);
    } else fail(400, 'Choose a tile, undo or restart the path.');
    state.current = state.path
      .slice(1)
      .reduce(
        (value, i) => calculation(value, state.board[i].op, state.board[i].n),
        state.board[0].n,
      );
    if (state.path.length === 16) {
      if (state.path.at(-1) === state.goal && state.current === state.target) {
        state.status = 'won';
        state.score = Math.max(100, 1000 - (state.moves - 15) * 10);
        state.message = 'The path adds up. Maze complete!';
      } else
        state.message =
          'All tiles visited, but the goal or total is different. Undo to explore another path.';
    }
  } else {
    if (action.type === 'reset') state.board = [...state.clues];
    else if (action.type === 'set') {
      const max = gameId === 'cross-math' ? 9 : state.size;
      if (
        !Number.isInteger(action.index) ||
        action.index < 0 ||
        action.index >= state.board.length ||
        state.clues[action.index] ||
        !Number.isInteger(action.value) ||
        action.value < 0 ||
        action.value > max
      )
        fail(400, 'Choose an editable cell and a valid number.');
      state.board[action.index] = action.value;
    } else fail(400, 'Choose a cell to fill.');
    const errors = conflicts(gameId, state);
    if (state.board.every(Boolean) && !errors.length) {
      state.status = 'won';
      state.score = Math.max(100, 1000 - state.moves * 5);
      state.message = 'Every clue fits. Puzzle solved!';
    } else
      state.message = errors.length
        ? 'Highlighted cells conflict with a rule or clue.'
        : '';
  }
  return state;
}
function view(gameId, state, now = Date.now()) {
  const safe = structuredClone(state);
  delete safe.solution;
  if (safe.question) {
    delete safe.question.answer;
    if (state.status !== 'active') delete safe.question;
  }
  if (
    gameId === 'number-memory' &&
    (now >= safe.showUntil || safe.status !== 'active')
  )
    delete safe.sequence;
  if (safe.board && ['mini-sudoku', 'cross-math', 'cage-math'].includes(gameId))
    safe.conflicts = conflicts(gameId, state);
  return safe;
}
module.exports = {
  catalog,
  createGame,
  act,
  view,
  conflicts,
  expressionValue,
  sudokuSolutions,
};
