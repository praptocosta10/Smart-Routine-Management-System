import 'dotenv/config';
import { app, BrowserWindow, dialog, ipcMain } from 'electron';
import path from 'path';
import { pathToFileURL } from 'node:url';
import { Pool } from 'mysql2/promise';
import { createDatabasePool, runMigrations } from '../src/db/mysql.js';
import { createProjectService } from '../src/db/projectService.js';
import { AuthError, createAuthService } from '../src/db/authService.js';
import { assertProjectState } from '../src/db/validateProjectState.js';
import { createChatActionResolver } from '../src/chat/geminiResolver';
import { ProjectState, SignUpInput } from '../src/types';

let mainWindow: BrowserWindow | null = null;
let pool: Pool | null = null;
let isClosing = false;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    title: 'Smart Routine Maker',
    icon: path.join(__dirname, '../public/favicon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  const devServerUrl = process.env.VITE_DEV_SERVER_URL || 'http://127.0.0.1:3000';
  const isDev = process.env.NODE_ENV !== 'production' && !app.isPackaged;

  if (isDev) {
    mainWindow.loadURL(devServerUrl);
    // mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function registerIpcHandlers() {
  if (!pool) throw new Error('MySQL connection pool is not initialized.');
  const projectService = createProjectService(pool);
  const authService = createAuthService(pool);
  const chatResolver = createChatActionResolver();
  const devServerUrl = process.env.VITE_DEV_SERVER_URL || 'http://127.0.0.1:3000';

  const assertTrustedSender = (event: Electron.IpcMainInvokeEvent) => {
    if (!mainWindow || event.sender !== mainWindow.webContents) {
      throw new Error('Database request came from an untrusted window.');
    }
    const senderUrl = event.senderFrame?.url || '';
    let trustedUrl = false;
    if (app.isPackaged) {
      trustedUrl = senderUrl === pathToFileURL(path.resolve(__dirname, '../dist/index.html')).href;
    } else {
      try {
        trustedUrl = new URL(senderUrl).origin === new URL(devServerUrl).origin;
      } catch {
        trustedUrl = false;
      }
    }
    if (!trustedUrl) throw new Error('Database request came from an untrusted origin.');
  };

  ipcMain.handle('db:load-state', async (event) => {
    assertTrustedSender(event);
    return projectService.loadProjectState();
  });

  ipcMain.handle('db:save-state', async (event, state: ProjectState) => {
    assertTrustedSender(event);
    try {
      await projectService.saveProjectState(state);
      return { success: true };
    } catch (err) {
      console.error('[IPC db:save-state Error]:', err);
      return { success: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  const authFailure = (channel: string, err: unknown) => {
    if (err instanceof AuthError) return { success: false, error: err.message };
    console.error(`[IPC ${channel} Error]:`, err);
    return { success: false, error: 'Unexpected server error. Please retry.' };
  };

  ipcMain.handle('auth:sign-in', async (event, payload: { email?: string; password?: string }) => {
    assertTrustedSender(event);
    try {
      const session = await authService.signIn(payload ?? {});
      return { success: true, session };
    } catch (err) {
      return authFailure('auth:sign-in', err);
    }
  });

  ipcMain.handle('auth:sign-up', async (event, payload: SignUpInput) => {
    assertTrustedSender(event);
    try {
      const user = await authService.signUp(payload);
      return { success: true, user };
    } catch (err) {
      return authFailure('auth:sign-up', err);
    }
  });

  ipcMain.handle('auth:session-user', async (event, token: string) => {
    assertTrustedSender(event);
    try {
      const user = await authService.getSessionUser(token);
      return { success: true, user };
    } catch (err) {
      return authFailure('auth:session-user', err);
    }
  });

  ipcMain.handle('auth:sign-out', async (event, token: string) => {
    assertTrustedSender(event);
    try {
      await authService.signOut(token);
      return { success: true };
    } catch (err) {
      return authFailure('auth:sign-out', err);
    }
  });

  ipcMain.handle(
    'chat:resolve',
    async (event, payload: { prompt?: unknown; projectState?: unknown }) => {
      assertTrustedSender(event);
      try {
        const projectState = payload?.projectState;
        assertProjectState(projectState);
        const action = await chatResolver.resolve(
          typeof payload?.prompt === 'string' ? payload.prompt : '',
          projectState,
        );
        return { success: true, action };
      } catch (err) {
        console.error('[IPC chat:resolve Error]:', err);
        return {
          success: false,
          error: err instanceof Error ? err.message : 'The assistant could not process that request.',
        };
      }
    },
  );
}

app.whenReady().then(async () => {
  try {
    pool = createDatabasePool();
    await runMigrations(pool);
    await pool.query('SELECT 1');
    await createAuthService(pool).ensureDemoAccounts();
    registerIpcHandlers();
    createWindow();
  } catch (err) {
    console.error('[Electron startup error]:', err);
    dialog.showErrorBox(
      'Database connection failed',
      err instanceof Error ? err.message : String(err),
    );
    app.quit();
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('before-quit', (event) => {
  if (!pool || isClosing) return;
  event.preventDefault();
  isClosing = true;
  pool.end().then(
    () => app.quit(),
    (err) => {
      console.error('[Electron database shutdown error]:', err);
      app.quit();
    },
  );
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
