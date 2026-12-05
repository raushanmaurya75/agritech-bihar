const { createApp } = require('./app');
const port = process.env.PORT || 8080; // Cloud Run provides PORT
const server = createApp().listen(port, () => console.log(`AgriTech Bihar running on port ${port}`));
// Let the platform stop us cleanly (Cloud Run sends SIGTERM before killing the container).
process.on('SIGTERM', () => server.close(() => process.exit(0)));
