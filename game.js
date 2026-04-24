class TicTacToeGame {
  constructor() {
    this.board = Array(9).fill(null); // 9 cells representing the grid, all empty (null) at the start
    this.currentTurn = 'X'; // X always goes first
    this.gameOver = false; // becomes true once there is a winner or a draw
    this.players = []; // holds the socket IDs of the two players — index 0 is X, index 1 is O
  }

  addPlayer(socketId) {
    if (this.players.length >= 2) return { full: true }; // room already has 2 players, reject the newcomer
    this.players.push(socketId); // register this socket as a player
    const symbol = this.players.length === 1 ? 'X' : 'O'; // first to join is X, second is O
    return { symbol, started: this.players.length === 2 }; // started: true signals the server to kick off the game
  }

  removePlayer(socketId) {
    this.players = this.players.filter(id => id !== socketId); // drop the disconnected player from the list
  }

  getSymbol(socketId) {
    return this.players[0] === socketId ? 'X' : 'O'; // look up which symbol belongs to this socket ID
  }

  makeMove(socketId, cellIndex) {
    const symbol = this.getSymbol(socketId); // find out which symbol this player uses
    if (symbol !== this.currentTurn) return { valid: false }; // reject the move if it's not their turn

    if (
      cellIndex < 0 || // cell index must be within the 0–8 range
      cellIndex > 8 ||
      this.board[cellIndex] !== null || // reject if the cell is already occupied
      this.gameOver // reject any move after the game has ended
    ) {
      return { valid: false };
    }

    this.board[cellIndex] = symbol; // place the symbol on the board

    const winner = this._checkWinner(); // check if this move just won the game
    const isDraw = !winner && this.board.every(cell => cell !== null); // draw: board full with no winner

    if (winner || isDraw) this.gameOver = true; // lock the game once it's over
    else this.currentTurn = this.currentTurn === 'X' ? 'O' : 'X'; // switch turns for the next move

    return {
      valid: true, // move was accepted
      symbol, // which symbol was placed
      winner: winner || null, // the winning symbol, or null if the game is still going
      isDraw, // true if the game ended in a draw
      board: [...this.board], // send a copy of the board so clients can update their UI
    };
  }

  getState() {
    return {
      board: [...this.board], // copy of the current board
      turn: this.currentTurn, // whose turn it is right now
    };
  }

  _checkWinner() {
    const lines = [
      [0, 1, 2], [3, 4, 5], [6, 7, 8], // rows
      [0, 3, 6], [1, 4, 7], [2, 5, 8], // columns
      [0, 4, 8], [2, 4, 6],             // diagonals
    ];

    for (const [a, b, c] of lines) { // check every possible winning line
      if (this.board[a] && this.board[a] === this.board[b] && this.board[a] === this.board[c]) {
        return this.board[a]; // return the winning symbol ('X' or 'O')
      }
    }
    return null; // no winner yet
  }
}

module.exports = TicTacToeGame; // export the class so server.js can require it
