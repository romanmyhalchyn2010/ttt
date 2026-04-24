const express = require('express'); // Express creates the web server that serves HTML/CSS/JS to browsers
const http = require('http'); // Node's built-in HTTP module — needed to wrap Express so Socket.IO can attach to it
const { Server } = require('socket.io'); // Socket.IO Server class — handles real-time two-way communication between server and clients
const path = require('path'); // Node's built-in path module — used to build safe, OS-independent file paths
const { addToQueue, handleDisconnect, activeGames, socketRooms } = require('./matchmaking'); // matchmaking handles pairing players, tracking rooms, and cleanup

const app = express(); // Create an Express application (the HTTP request handler)
const server = http.createServer(app); // Wrap Express in a raw HTTP server — Socket.IO needs this to listen on the same port
const io = new Server(server); // Attach Socket.IO to the HTTP server so it can accept WebSocket connections

app.use(express.static(path.join(__dirname, 'public'))); // Serve everything in the /public folder (index.html, client JS, CSS) as static files

io.on('connection', (socket) => { // Fires every time a new client connects via WebSocket
  console.log(`Player connected: ${socket.id}`); // Log which socket just joined (each socket gets a unique ID)

  socket.on('find-game', () => { // Client sends this when the player clicks "Find Game" — not on connect, so they choose when to enter matchmaking
    addToQueue(socket, io); // hand the socket to matchmaking — it will either pair them immediately or put them in the waiting queue
  });

  socket.on('make-move', (cellIndex) => { // Client sends the index (0–8) of the cell they clicked
    const roomId = socketRooms.get(socket.id); // look up which room this socket belongs to
    if (!roomId) return; // socket isn't in an active game — ignore the move

    const gameData = activeGames.get(roomId); // retrieve the game instance and player map for this room
    if (!gameData) return; // room doesn't exist — ignore

    const result = gameData.game.makeMove(socket.id, cellIndex); // apply the move — game validates turn order, bounds, and occupied cells
    if (!result.valid) return; // move was rejected (wrong turn, cell taken, game already over) — do nothing

    io.to(roomId).emit('move-made', result); // broadcast the move result (symbol, updated board) only to the two players in this room

    if (result.winner) { // a winning line was completed this move
      io.to(roomId).emit('game-over', { winner: result.winner }); // tell both players who won
    } else if (result.isDraw) { // board is full and no winner
      io.to(roomId).emit('game-over', { isDraw: true }); // tell both players it's a draw
    }
  });

  socket.on('disconnect', () => { // Fires when a client closes the tab or loses connection
    console.log(`Player disconnected: ${socket.id}`); // Log which socket left
    handleDisconnect(socket, io); // matchmaking cleans up the queue or the active game and notifies the opponent
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

