module.exports = {
  apps: [
    {
      name: 'flumind-backend',
      script: './src/server.js',
      cwd: '/opt/flumind-cn/backend',
      instances: 1,
      exec_mode: 'fork',
      env: {
        NODE_ENV: 'production'
      },
      env_file: '/opt/flumind-cn/backend/.env',
      error_file: '/root/.pm2/logs/flumind-backend-error.log',
      out_file: '/root/.pm2/logs/flumind-backend-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      merge_logs: true,
      autorestart: true,
      watch: false,
      max_memory_restart: '500M'
    },
    {
      name: 'flumind-backend-dev',
      script: './src/server.js',
      cwd: '/opt/flumind-dev/backend',
      instances: 1,
      exec_mode: 'fork',
      env: {
        NODE_ENV: 'development'
      },
      env_file: '/opt/flumind-dev/backend/.env',
      error_file: '/root/.pm2/logs/flumind-backend-dev-error.log',
      out_file: '/root/.pm2/logs/flumind-backend-dev-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      merge_logs: true,
      autorestart: true,
      watch: false,
      max_memory_restart: '500M'
    }
  ]
};
