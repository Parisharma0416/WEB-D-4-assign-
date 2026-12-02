const http = require('http');
const config = require('./src/config');
const app = require('./src/app');
const initSocket = require('./src/socket');

const server = http.createServer(app);
initSocket(server);

server.listen(config.port, () => {
  console.log(`Secure Connect running on http://localhost:${config.port}`);
});
