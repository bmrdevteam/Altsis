/**
 * 채팅 Socket.IO 서버를 담아 두는 곳. webSocket.js가 만들 때 넣는다.
 * 서비스가 webSocket.js(컨트롤러까지 불러온다)를 직접 import하지 않고 채팅 소켓을 쓰게 한다.
 */

let chatIo;

export const setChatIo = (io) => {
  chatIo = io;
};

export const getChatIo = () => chatIo;
