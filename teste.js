require('node:http').createServer((req, res) => res.end('DockPort OK'))
  .listen(8080, '127.0.0.1', () => console.log('Abra http://127.0.0.1:8080'));
