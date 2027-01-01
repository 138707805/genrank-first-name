/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: { host: '127.0.0.1' },
  build: {
    // 해시 없는 고정 파일 이름: 정적 페이지·Pages Function이 같은 경로를 가리킨다
    rollupOptions: {
      output: {
        entryFileNames: 'assets/app.js',
        chunkFileNames: 'assets/app-[name].js',
        assetFileNames: (info) => {
          const name = info.names?.[0] ?? '';
          if (name.endsWith('.css')) return 'assets/app.css';
          return 'assets/[name][extname]';
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/test/**/*.test.ts'],
    // 정적 페이지 1,183쪽을 모두 만드는 시험은 느린 기계에서 기본 5초를 넘긴다
    testTimeout: 60_000,
  },
});
