import { contextBridge, ipcRenderer } from 'electron';
import type { ElectronChatResult } from '../src/chat/types';
import { ElectronAuthResult, ProjectState, SignUpInput } from '../src/types';

// Expose protected IPC database and authentication API methods to the renderer process
contextBridge.exposeInMainWorld('electronAPI', {
  loadProjectState: async (): Promise<ProjectState> => {
    return await ipcRenderer.invoke('db:load-state');
  },
  saveProjectState: async (state: ProjectState): Promise<{ success: boolean }> => {
    return await ipcRenderer.invoke('db:save-state', state);
  },
  signIn: async (email: string, password: string): Promise<ElectronAuthResult> => {
    return await ipcRenderer.invoke('auth:sign-in', { email, password });
  },
  signUp: async (input: SignUpInput): Promise<ElectronAuthResult> => {
    return await ipcRenderer.invoke('auth:sign-up', input);
  },
  getSessionUser: async (token: string): Promise<ElectronAuthResult> => {
    return await ipcRenderer.invoke('auth:session-user', token);
  },
  signOut: async (token: string): Promise<ElectronAuthResult> => {
    return await ipcRenderer.invoke('auth:sign-out', token);
  },
  resolveChatAction: async (prompt: string, projectState: ProjectState): Promise<ElectronChatResult> => {
    return await ipcRenderer.invoke('chat:resolve', { prompt, projectState });
  },
  isElectron: true,
});
