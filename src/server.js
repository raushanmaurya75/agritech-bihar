const { createApp } = require('./app');
const port = process.env.PORT || 8080; // Cloud Run provides PORT
createApp().listen(port, () => console.log(`AgriTech Bihar running on port ${port}`));
