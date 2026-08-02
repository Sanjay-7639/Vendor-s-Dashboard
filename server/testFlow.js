const http = require('http');

const testApi = async () => {
  console.log('Testing authentication...');
  
  const options = {
    hostname: 'localhost',
    port: 5000,
    path: '/api/auth/login',
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  };

  const req = http.request(options, (res) => {
    let data = '';
    res.on('data', chunk => data += chunk);
    res.on('end', () => {
      console.log(`Status: ${res.statusCode}`);
      console.log(`Response: ${data}`);
      if (res.statusCode === 500) {
        console.error('Server returned 500 Error. Database might not be seeded or configured properly.');
      } else if (res.statusCode === 401 || res.statusCode === 400 || res.statusCode === 200) {
         console.log('API communication is working. Received expected Application level response.');
      }
      process.exit(0);
    });
  });

  req.on('error', error => {
    console.error('Connection error:', error.message);
    process.exit(1);
  });

  req.write(JSON.stringify({ userId: 'test', password: 'testpassword' }));
  req.end();
};

testApi();
