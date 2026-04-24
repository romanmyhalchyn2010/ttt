const crypto = require('crypto'); // Node's built-in crypto module — used to generate unique room IDs
const TicTacToeGame = require('./game'); // Import the game class so matchmaking can create a new game when two players are paired

let waitingQueue = []; // sockets that have joined but don't have an opponent yet — at most one socket sits here at a time
const activeGames = new Map(); // roomId -> { game, players } — tracks every ongoing game by its room ID
const socketRooms = new Map(); // socketId -> roomId — lets us quickly find which room a socket belongs to on disconnect

function generateRoomId() {
  return crypto.randomUUID(); // produces a globally unique string like "a3f2c1d0-..." so room IDs never collide
}

function addToQueue(socket, io) {
  if (waitingQueue.length > 0) { // someone is already waiting — pair them immediately
    const opponent = waitingQueue.shift(); // take the first waiting socket out of the queue
    const roomId = generateRoomId(); // create a unique room so moves only go to these two players

    // randomly decide who gets X — coin flip so neither player always goes first just because they joined first
    const [xSocket, oSocket] = Math.random() < 0.5
      ? [socket, opponent]
      : [opponent, socket];

    const game = new TicTacToeGame(); // fresh board, X goes first
    game.addPlayer(xSocket.id); // register X's socket ID in the game — first added becomes X
    game.addPlayer(oSocket.id); // register O's socket ID in the game — second added becomes O

    xSocket.join(roomId); // make X's socket a member of the room so io.to(roomId) reaches them
    oSocket.join(roomId); // same for O

    activeGames.set(roomId, {
      game, // the live TicTacToeGame instance for this room
      players: { X: xSocket.id, O: oSocket.id }, // quick lookup of who is X and who is O by socket ID
    });

    socketRooms.set(xSocket.id, roomId); // so we can find this room if X disconnects
    socketRooms.set(oSocket.id, roomId); // same for O

    xSocket.emit('game-start', { symbol: 'X', roomId }); // tell X the game is starting and which symbol they are
    oSocket.emit('game-start', { symbol: 'O', roomId }); // same for O
  } else {
    waitingQueue.push(socket); // no opponent yet — park this socket in the queue
    socket.emit('waiting'); // let the client know they're in the lobby waiting for an opponent
  }
}

function removeFromQueue(socket) {
  waitingQueue = waitingQueue.filter(s => s.id !== socket.id); // drop this socket from the queue if they leave before being matched
}

function handleDisconnect(socket, io) {
  removeFromQueue(socket); // if they were still waiting, remove them from the queue so nobody gets paired with a ghost

  const roomId = socketRooms.get(socket.id); // check if this socket was in an active game
  if (!roomId) return; // they weren't in a game — nothing else to clean up

  const gameData = activeGames.get(roomId);
  if (!gameData) return; // game already cleaned up (shouldn't happen, but guard anyway)

  const { players } = gameData;
  const opponentId = players.X === socket.id ? players.O : players.X; // find the other player's socket ID

  io.to(opponentId).emit('opponent-left'); // notify the remaining player that their opponent disconnected

  activeGames.delete(roomId); // remove the game from the active map — it's over
  socketRooms.delete(socket.id); // clean up the disconnected player's room pointer
  socketRooms.delete(opponentId); // clean up the remaining player's room pointer too
}

module.exports = { addToQueue, removeFromQueue, handleDisconnect, activeGames, socketRooms };
// export activeGames and socketRooms too so server.js can use them when routing makeMove events
