module.exports = {
  apps: [
    {
      name: 'mebius-bot',
      script: 'server.js',
      cwd: __dirname,
      instances: 1, // Single instance required for persistent WhatsApp Baileys socket & SQLite WAL
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_memory_restart: '750M',
      min_uptime: '10s',
      max_restarts: 15,
      restart_delay: 3000,
      kill_timeout: 8000,
      listen_timeout: 15000,
      env: {
        NODE_ENV: 'production',
        PORT: 3000,
        HOST: '127.0.0.1',
      },
      out_file: './logs/pm2-out.log',
      error_file: './logs/pm2-error.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      merge_logs: true,
    },
  ],
};
