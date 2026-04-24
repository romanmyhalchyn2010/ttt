const socket = io(); // connect to the server that served this page — Socket.io figures out the URL automatically

// ── State ────────────────────────────────────────────────────────────────────

let mySymbol = null; // 'X' or 'O', assigned by the server when a game starts
let myTurn = false; // true only when it's this player's turn to move
let boardState = Array(9).fill(null); // local copy of the board, kept in sync via 'move-made' events

// ── DOM references ────────────────────────────────────────────────────────────

const findGameBtn = document.getElementById('find-game-btn');
const playAgainBtn = document.getElementById('play-again-btn');
const statusEl = document.getElementById('status');
const cells = Array.from(document.querySelectorAll('.cell')); // ordered 0–8, matches server cell indices

// ── Winning line definitions (mirrors game.js) ────────────────────────────────

const WINNING_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8], // rows
  [0, 3, 6], [1, 4, 7], [2, 5, 8], // columns
  [0, 4, 8], [2, 4, 6],             // diagonals
];

// ── Helpers ───────────────────────────────────────────────────────────────────

function setStatus(text) {
  statusEl.textContent = text;
}

function setBoardEnabled(enabled) {
  cells.forEach(cell => {
    cell.disabled = !enabled || boardState[+cell.dataset.index] !== null; // only enable cells that are still empty
  });
}

function placeSymbol(index, symbol) {
  const cell = cells[index];
  cell.textContent = symbol; // display the symbol in the cell
  cell.classList.add(symbol.toLowerCase()); // 'x' → blue, 'o' → red (via CSS)
  cell.classList.add('placed'); // triggers the scale-pop animation defined in style.css
  cell.disabled = true; // occupied cells can never be clicked again
  boardState[index] = symbol; // keep local board state in sync
}

function highlightWinningCells(winner) {
  const line = WINNING_LINES.find(
    ([a, b, c]) =>
      boardState[a] === winner &&
      boardState[b] === winner &&
      boardState[c] === winner
  );
  if (line) line.forEach(i => cells[i].classList.add('winner')); // CSS can style .winner however you like
}

function resetBoard() {
  boardState = Array(9).fill(null); // clear local board state
  cells.forEach(cell => {
    cell.textContent = ''; // remove symbol text
    cell.className = 'cell'; // strip .x / .o / .placed / .winner classes
    cell.disabled = true; // keep board locked until a new game starts
  });
  mySymbol = null;
  myTurn = false;
  playAgainBtn.hidden = true;
}

// ── Button handlers ───────────────────────────────────────────────────────────

findGameBtn.addEventListener('click', () => {
  socket.emit('find-game'); // ask the server to match us with an opponent
  setStatus('Searching for opponent...');
  findGameBtn.hidden = true; // hide until the game ends so the player can't queue twice
});

playAgainBtn.addEventListener('click', () => {
  resetBoard(); // wipe the board before searching again
  socket.emit('find-game'); // re-enter the matchmaking queue
  setStatus('Searching for opponent...');
  playAgainBtn.hidden = true;
});

// ── Cell click handler ────────────────────────────────────────────────────────

cells.forEach(cell => {
  cell.addEventListener('click', () => {
    if (!myTurn) return; // guard: ignore clicks when it's the opponent's turn

    const index = +cell.dataset.index; // cell indices 0–8 match the server's board array
    socket.emit('make-move', index); // send the move — server validates and broadcasts the result
    myTurn = false; // optimistically lock the board so the player can't send two moves
    setBoardEnabled(false);
  });
});

// ── Socket events ─────────────────────────────────────────────────────────────

socket.on('waiting', () => {
  // server put us in the queue — no opponent yet
  setStatus('Waiting for another player...');
});

socket.on('game-start', ({ symbol }) => {
  // server paired us with an opponent and assigned our symbol
  mySymbol = symbol;
  myTurn = symbol === 'X'; // X always moves first
  setStatus(myTurn ? 'Your turn' : "Opponent's turn");
  setBoardEnabled(myTurn); // enable board immediately if we're X, keep locked if we're O
});

socket.on('move-made', ({ symbol, board }) => {
  // a valid move was made — update every cell that changed since our last known state
  board.forEach((val, i) => {
    if (val && boardState[i] === null) placeSymbol(i, val);
  });

  // game-over fires separately for the final move, so only update turns for ongoing play
  const gameStillGoing = board.some(cell => cell === null);
  if (gameStillGoing) {
    myTurn = symbol !== mySymbol; // if the last symbol placed wasn't ours, it's our turn now
    setStatus(myTurn ? 'Your turn' : "Opponent's turn");
    setBoardEnabled(myTurn);
  }
});

socket.on('game-over', ({ winner, isDraw }) => {
  myTurn = false;
  setBoardEnabled(false); // lock the board — game is finished

  if (isDraw) {
    setStatus("It's a draw!");
  } else if (winner === mySymbol) {
    setStatus('You win! 🎉');
    highlightWinningCells(winner);
  } else {
    setStatus('You lose.');
    highlightWinningCells(winner);
  }

  playAgainBtn.hidden = false; // let the player queue up for another game
});

socket.on('opponent-left', () => {
  myTurn = false;
  setBoardEnabled(false);
  setStatus('Opponent disconnected.');
  playAgainBtn.hidden = false;
  findGameBtn.hidden = false; // show both options so the player can search again
});
