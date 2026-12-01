import { contextBridge, ipcRenderer, webUtils } from 'electron'
import { channels } from '../shared/protocol'
import { isPetPhotoFilename, maxPetPhotos } from '../shared/pet-photo'
import type { PrototypeApi, Result, Snapshot } from '../shared/protocol'

function localFilePaths(files: File[]): string[] {
  if (!Array.isArray(files) || files.length === 0 || files.length > 32)
    throw new Error('invalid file list')
  const paths = files.map((file) => webUtils.getPathForFile(file))
  if (paths.some((path) => !path)) throw new Error('missing local path')
  return paths
}

const api: PrototypeApi = {
  bridgeStatus: {
    sandboxed: process.sandboxed,
    contextIsolated: process.contextIsolated,
  },
  snapshot: () => ipcRenderer.invoke(channels.snapshot),
  command: (command) => ipcRenderer.invoke(channels.command, command),
  setHitMask: (mask) => ipcRenderer.invoke(channels.mask, mask),
  pointer: (phase) => ipcRenderer.invoke(channels.pointer, phase),
  selectFiles: () => ipcRenderer.invoke(channels.selectFiles),
  selectEntry: () => ipcRenderer.invoke(channels.selectEntry),
  receiveFiles: (files) => {
    try {
      return ipcRenderer.invoke(channels.receiveFiles, localFilePaths(files))
    } catch {
      return Promise.resolve({
        ok: false,
        error: '只接受实际拖入或选择的本地文件，每次最多 32 个。',
      } as Result<Snapshot>)
    }
  },
  startDrag: (id) => ipcRenderer.send(channels.startDrag, id),
  addPetPhotos: (files) => {
    try {
      const selected = files.filter(file => isPetPhotoFilename(file.name)).slice(0, maxPetPhotos)
      return ipcRenderer.invoke(channels.petPhotos, localFilePaths(selected))
    } catch {
      return Promise.resolve({ ok: false, error: '请拖入本地图片文件' } as Result<Snapshot>)
    }
  },
  capturePreview: () => ipcRenderer.invoke(channels.capture),
  saveCapture: (id) => ipcRenderer.invoke(channels.saveCapture, id),
  mailSecret: (accountId) =>
    ipcRenderer.invoke(channels.mailSecret, { accountId }),
  mailChooseAttachments: () =>
    ipcRenderer.invoke(channels.mailAttachments),
  pickAgentAttachments: () =>
    ipcRenderer.invoke(channels.agentAttachments),
  attachAgentFiles: (files) => {
    try {
      return ipcRenderer.invoke(
        channels.agentAttachFiles,
        localFilePaths(files),
      )
    } catch {
      return Promise.resolve({
        ok: false,
        error: '只接受实际拖入的本地文件，每次最多 32 个。',
      })
    }
  },
  attachAgentClipboardImage: () =>
    ipcRenderer.invoke(channels.agentAttachmentPaste),
  readAgentAttachmentPreview: (id) =>
    ipcRenderer.invoke(channels.agentAttachmentPreview, id),
  openAgentWithFiles: (files) => {
    try {
      return ipcRenderer.invoke(
        channels.agentOpenWithFiles,
        localFilePaths(files),
      )
    } catch {
      return Promise.resolve({
        ok: false,
        error: '只接受实际拖入的本地文件，每次最多 32 个。',
      })
    }
  },
  cancelAgentAttachmentParsing: () =>
    ipcRenderer.invoke(channels.agentAttachmentCancel),
  retryAgentAttachment: (id) =>
    ipcRenderer.invoke(channels.agentAttachmentRetry, id),
  releaseAgentAttachment: (id) =>
    ipcRenderer.invoke(channels.agentAttachmentRemove, id),
  pruneAgentAttachments: () =>
    ipcRenderer.invoke(channels.agentAttachmentPrune),
  copyAgentOutput: (text) =>
    ipcRenderer.invoke(channels.agentCopyOutput, text),
  saveAgentSession: (id) =>
    ipcRenderer.invoke(channels.agentSaveSession, id),
  saveAgentSource: (id) =>
    ipcRenderer.invoke(channels.agentSaveSource, id),
  saveAgentSourceAs: (id) =>
    ipcRenderer.invoke(channels.agentSaveSourceAs, id),
  saveAgentMediaAs: (ids) =>
    ipcRenderer.invoke(channels.agentSaveMediaAs, ids),
  openAgentSource: (id) =>
    ipcRenderer.invoke(channels.agentSourceOpen, id),
  openAgentSourceDirectory: (id) =>
    ipcRenderer.invoke(channels.agentSourceDirectory, id),
  revealAgentSource: (id) =>
    ipcRenderer.invoke(channels.agentRevealSource, id),
  exportAgentDiagram: (kind, data) =>
    ipcRenderer.invoke(channels.agentDiagramExport, { kind, data }),
  checkVoiceShortcut: (shortcut) => ipcRenderer.invoke(channels.petVoiceShortcutCheck, shortcut),
  setVoiceShortcutCapture: (active) => ipcRenderer.invoke(channels.petVoiceShortcutCapture, active),
  setVoiceShortcut: (shortcut) => ipcRenderer.invoke(channels.petVoiceShortcut, shortcut),
  petVoiceSetup: (action, model) => ipcRenderer.invoke(channels.petVoiceSetup, { action, model }),
  petVoice: (action, data, windowStart) => ipcRenderer.invoke(channels.petVoice, { action, data, windowStart }),
  onPetVoiceToggle: (listener) => {
    const handler = () => listener()
    ipcRenderer.on(channels.petVoiceToggle, handler)
    return () => ipcRenderer.removeListener(channels.petVoiceToggle, handler)
  },
  transcribeAgentVoice: (data) =>
    ipcRenderer.invoke(channels.agentVoiceTranscribe, data),
  refreshAgentSkills: () =>
    ipcRenderer.invoke(channels.agentSkillsRefresh),
  addAgentSkill: () => ipcRenderer.invoke(channels.agentSkillInstall),
  readAgentSkill: (id) =>
    ipcRenderer.invoke(channels.agentSkillRead, id),
  setAgentSkillEnabled: (id, enabled) =>
    ipcRenderer.invoke(channels.agentSkillToggle, { id, enabled }),
  revealAgentSkill: (id) =>
    ipcRenderer.invoke(channels.agentSkillReveal, id),
  removeAgentSkill: (id) =>
    ipcRenderer.invoke(channels.agentSkillRemove, id),
  verifyAgentKey: (apiKey) =>
    ipcRenderer.invoke(channels.aiVerify, apiKey),
  verifyMiniMaxKey: (apiKey) =>
    ipcRenderer.invoke(channels.minimaxVerify, apiKey),
  verifyVolcanoKey: (apiKey) =>
    ipcRenderer.invoke(channels.volcanoVerify, apiKey),
  openExternal: (url) => ipcRenderer.invoke(channels.openExternal, url),
  pickDirectory: (title?: string) =>
    ipcRenderer.invoke(channels.pickDirectory, title),
  toastFit: (width: number, height: number) =>
    ipcRenderer.send(channels.toastFit, { width, height }),
  toastHover: (hovering: boolean) =>
    ipcRenderer.send(channels.toastHover, hovering),
  onSnapshot: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, state: Snapshot) =>
      listener(state)
    ipcRenderer.on(channels.updated, handler)
    return () => ipcRenderer.removeListener(channels.updated, handler)
  },
  onHover: (listener) => {
    const handler = () => listener()
    ipcRenderer.on(channels.hover, handler)
    return () => ipcRenderer.removeListener(channels.hover, handler)
  },
}
contextBridge.exposeInMainWorld('mqmz', api)
