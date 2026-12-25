import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { AnnotationTool } from '@/features/pdf/annotations/types'
import type { TextEditorSettings } from '@/features/pdf/annotations/text/types'
import { useAppShortcuts } from '@/features/shortcuts/useAppShortcuts'
import type { ShortcutHandlers } from '../../shared/shortcuts'
import type { SessionState } from '../../shared/contracts'
import type { PdfDocumentHandle, PdfDocumentViewProps } from '@/features/pdf/types'
import type { DocumentsState } from '@/features/documents/documentsReducer'
import { useDocuments } from '@/features/documents/useDocuments'
import { persistDocumentSession, useDocumentSession } from '@/features/session/useDocumentSession'
import { TabBar } from '@/features/documents/components/TabBar'
import { ToolOptionsSidebar } from '@/features/documents/components/ToolOptionsSidebar'
import { DocumentToolbar } from '@/features/documents/components/DocumentToolbar'
import { DocumentWorkspace } from '@/features/documents/components/DocumentWorkspace'
import { CloseDocumentsDialog } from '@/features/documents/components/CloseDocumentsDialog'
import { RecoveryDialog } from '@/features/documents/components/RecoveryDialog'
import { FileConflictDialog } from '@/features/documents/components/FileConflictDialog'
import { useAnnotationInsertion } from '@/features/pdf/annotations/useAnnotationInsertion'
import { defaultHighlightStyle, type HighlightStyle } from '../../shared/highlight'
import type { ChatAttachment } from '../../shared/ai'
import { ChatDock } from '@/features/chat/ChatDock'
import { SignatureTool } from '@/features/pdf/signatures/SignatureTool'

function App(): React.JSX.Element {
  const [selectedTool, setSelectedTool] = useState<AnnotationTool | 'signature'>('none')
  const annotationTool = selectedTool === 'signature' ? 'none' : selectedTool
  const [textEditor, setTextEditor] = useState<{
    id: string
    settings: TextEditorSettings | null
  } | null>(null)
  const [navigationOpen, setNavigationOpen] = useState(false)
  const [signatureModalOpen, setSignatureModalOpen] = useState(false)
  const [invertColors, setInvertColors] = useState(false)
  const [navigationTab, setNavigationTab] = useState<PdfDocumentViewProps['navigationTab']>('pages')
  const [highlightStyle, setHighlightStyle] = useState(defaultHighlightStyle)
  const [highlightFreehandOnly, setHighlightFreehandOnly] = useState(false)
  const [chatOpen, setChatOpen] = useState(false)
  const [chatSelection, setChatSelection] = useState<{
    tabId: string
    attachments: ChatAttachment[]
  } | null>(null)
  const consumeChatSelection = useCallback(() => setChatSelection(null), [])
  const [theme, setTheme] = useState<SessionState['theme']>('system')
  const [message, setMessage] = useState<string | null>(null)
  const messageTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const showMessage = useCallback((text: string): void => {
    if (messageTimer.current) clearTimeout(messageTimer.current)
    setMessage(text)
    messageTimer.current = setTimeout(() => setMessage(null), 3200)
  }, [])
  useEffect(
    () => () => {
      if (messageTimer.current) clearTimeout(messageTimer.current)
    },
    []
  )

  const persistSession = useCallback(
    (state: DocumentsState): Promise<void> =>
      persistDocumentSession(state, { highlightStyle, highlightFreehandOnly, theme }),
    [highlightStyle, highlightFreehandOnly, theme]
  )

  const {
    tabs,
    activeId,
    activeTab,
    dirtyTabs,
    ready,
    closeRequest,
    conflictId,
    recoveryDrafts,
    recoverDrafts,
    discardDrafts,
    selectTab,
    reorderTab,
    updateTab,
    restoreSession,
    registerViewer,
    getActiveViewer,
    openDialog,
    openPaths,
    saveTab,
    exportPdf,
    exportPages,
    printTab,
    closeTab,
    cancelClose,
    saveAndResolveClose,
    discardAndResolveClose,
    cancelConflict,
    saveConflictCopy,
    reloadConflict
  } = useDocuments(showMessage, persistSession)
  const chatViewers = useRef(new Map<string, PdfDocumentHandle>())
  const registerDocumentViewer = useCallback(
    (id: string, handle: PdfDocumentHandle | null): void => {
      registerViewer(id, handle)
      if (handle) chatViewers.current.set(id, handle)
      else chatViewers.current.delete(id)
    },
    [registerViewer]
  )
  const getChatViewer = useCallback(
    (id: string): PdfDocumentHandle | null => chatViewers.current.get(id) ?? null,
    []
  )

  const onTextEditorChange = useCallback(
    (id: string, settings: TextEditorSettings | null): void => {
      if (id === activeId) setTextEditor({ id, settings })
    },
    [activeId]
  )

  const restorePreferences = useCallback((session: SessionState): void => {
    setHighlightStyle({
      color: session.highlightColor,
      opacity: session.highlightOpacity,
      thickness: session.highlightThickness
    })
    setHighlightFreehandOnly(session.highlightFreehandOnly === true)
    setTheme(session.theme || 'system')
  }, [])
  useDocumentSession({
    tabs,
    activeId,
    ready,
    highlightStyle,
    highlightFreehandOnly,
    theme,
    restoreSession,
    restorePreferences,
    showMessage
  })

  const signatureActive = selectedTool === 'signature' && !!activeTab?.view.canAnnotate

  const changeAnnotationTool = useCallback(
    (tool: AnnotationTool | 'signature'): void => {
      getActiveViewer()?.cancelImagePlacement()
      setSelectedTool(tool)
    },
    [getActiveViewer]
  )

  const { onImageDrop } = useAnnotationInsertion({
    enabled:
      !!activeTab?.view.canAnnotate &&
      !closeRequest &&
      !conflictId &&
      !navigationOpen &&
      !signatureActive,
    getActiveViewer,
    onToolChange: changeAnnotationTool,
    onError: showMessage
  })

  useEffect(() => {
    window.lepis.setTheme(theme)
    const root = document.documentElement
    root.classList.remove('light', 'dark')
    if (theme === 'system') {
      root.classList.add(matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
    } else {
      root.classList.add(theme)
    }
  }, [theme])

  const shortcutHandlers = useMemo(() => {
    const withViewer = (action: (viewer: PdfDocumentHandle) => void): void => {
      const viewer = getActiveViewer()
      if (viewer) action(viewer)
    }
    const selectTabAtIndex = (index: number): void => {
      const tab = tabs[index]
      if (tab) selectTab(tab.id)
    }
    const cycleTab = (direction: number): void => {
      if (!tabs.length) return
      const index = tabs.findIndex((tab) => tab.id === activeId)
      selectTabAtIndex((index + direction + tabs.length) % tabs.length)
    }
    const turnPage = (direction: number): void => {
      if (!activeTab || !activeTab.view.pages) return
      const page = Math.min(activeTab.view.pages, Math.max(1, activeTab.view.page + direction))
      withViewer((viewer) => viewer.setPage(page))
    }
    return {
      open: () => void openDialog(),
      save: () => {
        if (activeId) void saveTab(activeId)
      },
      'export-with-annotations': () => {
        if (activeId) void exportPdf(activeId, true)
      },
      'export-without-annotations': () => {
        if (activeId) void exportPdf(activeId, false)
      },
      'export-flattened': () => {
        if (activeId) void printTab(activeId, 'flatten')
      },
      print: () => {
        if (activeId) void printTab(activeId, 'print')
      },
      'close-tab': () => {
        if (activeId) void closeTab(activeId)
      },
      undo: () => withViewer((viewer) => viewer.undo()),
      redo: () => withViewer((viewer) => viewer.redo()),
      find: () => withViewer((viewer) => viewer.openSearch()),
      'toggle-chat': () => {
        if (activeTab) setChatOpen((open) => !open)
      },
      'zoom-in': () => withViewer((viewer) => viewer.zoomIn()),
      'zoom-out': () => withViewer((viewer) => viewer.zoomOut()),
      'rotate-clockwise': () => withViewer((viewer) => viewer.rotateClockwise()),
      'toggle-invert-colors': () => {
        if (activeTab?.view.pages) setInvertColors((inverted) => !inverted)
      },
      'activate-highlight': () => {
        if (activeTab?.view.canAnnotate) changeAnnotationTool('highlight')
      },
      'activate-text': () => {
        if (activeTab?.view.canAnnotate) changeAnnotationTool('text')
      },
      'deactivate-tool': () => changeAnnotationTool('none'),
      'toggle-two-page-view': () => withViewer((viewer) => viewer.toggleTwoPageView()),
      'next-tab': () => cycleTab(1),
      'previous-tab': () => cycleTab(-1),
      'tab-1': () => selectTabAtIndex(0),
      'tab-2': () => selectTabAtIndex(1),
      'tab-3': () => selectTabAtIndex(2),
      'tab-4': () => selectTabAtIndex(3),
      'tab-5': () => selectTabAtIndex(4),
      'tab-6': () => selectTabAtIndex(5),
      'tab-7': () => selectTabAtIndex(6),
      'tab-8': () => selectTabAtIndex(7),
      'tab-9': () => selectTabAtIndex(8),
      'previous-page': () => turnPage(-1),
      'next-page': () => turnPage(1),
      'navigate-left': () => withViewer((viewer) => viewer.navigateHorizontally(-1)),
      'navigate-right': () => withViewer((viewer) => viewer.navigateHorizontally(1)),
      'navigate-up': () => withViewer((viewer) => viewer.scrollVertically(-1)),
      'navigate-down': () => withViewer((viewer) => viewer.scrollVertically(1))
    } satisfies ShortcutHandlers
  }, [
    activeId,
    activeTab,
    changeAnnotationTool,
    closeTab,
    getActiveViewer,
    openDialog,
    printTab,
    exportPdf,
    saveTab,
    selectTab,
    tabs
  ])

  const shortcutsEnabled =
    ready &&
    recoveryDrafts !== null &&
    recoveryDrafts.length === 0 &&
    closeRequest === null &&
    conflictId === null &&
    !navigationOpen &&
    !signatureModalOpen
  useAppShortcuts(shortcutHandlers, shortcutsEnabled)

  const askAI = (attachments: ChatAttachment[]): void => {
    if (!activeId) return
    setChatSelection({ tabId: activeId, attachments })
    setChatOpen(true)
  }

  const cycleTheme = (): void => {
    setTheme((current) =>
      current === 'system' ? 'light' : current === 'light' ? 'dark' : 'system'
    )
  }

  const changeHighlightStyle = (style: Partial<HighlightStyle>, live = false): void => {
    getActiveViewer()?.setHighlightStyle(style, live)
    setHighlightStyle((current) => {
      const next = { ...current, ...style }
      return next.color === current.color &&
        next.opacity === current.opacity &&
        next.thickness === current.thickness
        ? current
        : next
    })
  }

  const renderToolbar = (
    signatureControl: React.ReactNode,
    placingSignature: boolean
  ): React.JSX.Element => (
    <DocumentToolbar
      activeTab={activeTab}
      navigationOpen={navigationOpen}
      onToggleNavigation={() => {
        if (signatureActive) changeAnnotationTool('none')
        else getActiveViewer()?.cancelImagePlacement()
        setNavigationOpen((open) => !open)
      }}
      invertColors={invertColors}
      annotationTool={annotationTool}
      onAnnotationToolChange={changeAnnotationTool}
      signatureControl={signatureControl}
      selectionActive={annotationTool === 'none' && !signatureActive && !placingSignature}
      onPageChange={(page) => getActiveViewer()?.setPage(page)}
      onScaleChange={(scale) => getActiveViewer()?.setScale(scale)}
      onZoomIn={() => getActiveViewer()?.zoomIn()}
      onZoomOut={() => getActiveViewer()?.zoomOut()}
      onRotateClockwise={() => getActiveViewer()?.rotateClockwise()}
      onToggleTwoPageView={() => getActiveViewer()?.toggleTwoPageView()}
      onToggleInvertColors={shortcutHandlers['toggle-invert-colors']}
      onStartPresentation={() => void getActiveViewer()?.startPresentation()}
    />
  )

  return (
    <main
      className="flex h-screen w-screen flex-col overflow-hidden bg-background text-foreground"
      onDragOver={(event) => event.preventDefault()}
      onDropCapture={(event) => {
        if (
          event.target instanceof Element &&
          event.target.closest('[data-chat-composer], [data-signature-image-drop-zone]')
        )
          return
        onImageDrop(event)
      }}
      onDrop={(event) => {
        event.preventDefault()
        const paths = Array.from(event.dataTransfer.files)
          .filter(
            (file) => file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
          )
          .map((file) => window.lepis.getPathForFile(file))
          .filter(Boolean)
        void openPaths(paths)
      }}
    >
      <ChatDock
        shortcutsEnabled={shortcutsEnabled}
        onAskAI={askAI}
        selection={chatSelection}
        onSelectionConsumed={consumeChatSelection}
        open={chatOpen}
        onOpenChange={setChatOpen}
        tabs={tabs}
        activeId={activeId}
        getViewer={getChatViewer}
        onSelectionTool={() => changeAnnotationTool('none')}
      >
        {tabs.length > 0 ? (
          <header className="shrink-0">
            <TabBar
              tabs={tabs}
              activeId={activeId}
              theme={theme}
              chatOpen={chatOpen}
              onToggleChat={() => setChatOpen((open) => !open)}
              onSelect={(id) => {
                if (signatureActive && id !== activeId) changeAnnotationTool('none')
                selectTab(id)
              }}
              onReorder={reorderTab}
              onClose={(id) => void closeTab(id)}
              onOpen={() => void openDialog()}
              onCycleTheme={cycleTheme}
            />
          </header>
        ) : (
          <div
            aria-hidden="true"
            className="window-header titlebar-drag absolute inset-x-0 top-0 z-10"
          />
        )}
        <SignatureTool
          active={signatureActive}
          documentId={activeId}
          enabled={!!activeTab?.view.canAnnotate}
          signed={activeTab?.view.signed ?? false}
          getViewer={getActiveViewer}
          onActiveChange={(active) => changeAnnotationTool(active ? 'signature' : 'none')}
          onModalOpenChange={setSignatureModalOpen}
          onError={showMessage}
        >
          {({ control, panel, placing }) => (
            <div className="document-canvas overflow-hidden">
              <ToolOptionsSidebar
                canAnnotate={activeTab?.view.canAnnotate ?? false}
                annotationTool={annotationTool}
                signatureOptions={panel}
                highlightStyle={highlightStyle}
                highlightFreehandOnly={highlightFreehandOnly}
                onHighlightFreehandOnlyChange={setHighlightFreehandOnly}
                textSettings={textEditor?.id === activeId ? textEditor.settings : null}
                onHighlightStyleChange={changeHighlightStyle}
              />
              <DocumentWorkspace
                onAskAI={askAI}
                tabs={tabs}
                invertColors={invertColors}
                activeId={activeId}
                ready={ready}
                navigationOpen={navigationOpen}
                onNavigationOpenChange={setNavigationOpen}
                navigationTab={navigationTab}
                onNavigationTabChange={setNavigationTab}
                annotationTool={annotationTool}
                highlightStyle={highlightStyle}
                highlightFreehandOnly={highlightFreehandOnly}
                onOpen={() => void openDialog()}
                onOpenPath={(path) => openPaths([path])}
                onViewerHandle={registerDocumentViewer}
                onSavePages={(id, data, page, onSaved) => saveTab(id, { data, page, onSaved })}
                onExportPages={exportPages}
                onPageDraftChange={(id, pageDraft) => updateTab(id, { pageDraft })}
                onDirtyChange={(id, dirty) => updateTab(id, { dirty })}
                onSnapshot={(id, view) => updateTab(id, { view })}
                onError={(id, error) => updateTab(id, { error })}
                onTextEditorChange={onTextEditorChange}
              />
              {renderToolbar(control, placing)}
              <div
                role="status"
                className="absolute right-4 bottom-4 z-50 min-w-[min(240px,calc(100%_-_2rem))] max-w-[calc(100%_-_2rem)]"
              >
                {message && (
                  <div className="rounded-md border bg-popover px-3 py-2 text-sm wrap-anywhere text-popover-foreground shadow-lg">
                    {message}
                  </div>
                )}
              </div>
            </div>
          )}
        </SignatureTool>
      </ChatDock>

      <RecoveryDialog
        drafts={recoveryDrafts ?? []}
        onRecover={recoverDrafts}
        onDiscard={discardDrafts}
      />
      <CloseDocumentsDialog
        open={closeRequest !== null && conflictId === null}
        closingWindow={closeRequest?.type === 'window'}
        documents={dirtyTabs}
        onCancel={cancelClose}
        onDiscard={() => void discardAndResolveClose()}
        onSave={() => void saveAndResolveClose()}
      />
      <FileConflictDialog
        open={conflictId !== null}
        onCancel={cancelConflict}
        onSaveCopy={() => void saveConflictCopy()}
        onReload={() => void reloadConflict()}
      />
    </main>
  )
}

export default App
