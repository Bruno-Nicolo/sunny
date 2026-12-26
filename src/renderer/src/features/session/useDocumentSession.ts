import { startupSession } from './startup'
import { useEffect, useLayoutEffect } from 'react'
import type { HighlightStyle } from '../../../../shared/highlight'
import type { SessionState } from '../../../../shared/contracts'
import { createTab, type DocumentsState } from '@/features/documents/documentsReducer'
import type { Tab } from '@/features/documents/types'

export type SessionPreferences = {
  highlightStyle: HighlightStyle
  highlightFreehandOnly: boolean
  theme: SessionState['theme']
}

export function persistDocumentSession(
  { tabs, activeId, ready }: DocumentsState,
  preferences: SessionPreferences
): Promise<void> {
  if (!ready) return Promise.resolve()
  return window.lepis.saveSession({
    activePath: tabs.find((tab) => tab.id === activeId)?.path ?? null,
    tabs: tabs.map((tab) => ({
      path: tab.path,
      page: tab.view.page,
      scale: tab.view.scale,
      scrollTop: tab.view.scrollTop
    })),
    highlightColor: preferences.highlightStyle.color,
    highlightOpacity: preferences.highlightStyle.opacity,
    highlightThickness: preferences.highlightStyle.thickness,
    highlightFreehandOnly: preferences.highlightFreehandOnly,
    theme: preferences.theme
  })
}

type Options = DocumentsState &
  SessionPreferences & {
    restoreSession(tabs: Tab[], activePath: string | null): void
    restorePreferences(session: SessionState): void
    showMessage(message: string): void
  }

export function useDocumentSession({
  tabs,
  activeId,
  ready,
  highlightStyle,
  highlightFreehandOnly,
  theme,
  restoreSession,
  restorePreferences,
  showMessage
}: Options): void {
  useLayoutEffect(() => {
    let cancelled = false
    const restore = async (): Promise<void> => {
      try {
        const session = await startupSession
        if (cancelled) return
        const restored = session.tabs.map((saved) => {
          const { path } = saved
          const separator = path.lastIndexOf('/')
          return createTab(
            {
              path,
              name: path.slice(separator + 1),
              directoryPath: separator < 0 ? '' : path.slice(0, separator || 1),
              source: null
            },
            saved
          )
        })
        restorePreferences(session)
        restoreSession(restored, session.activePath)
      } catch (error) {
        if (cancelled) return
        showMessage(error instanceof Error ? error.message : 'The session could not be restored.')
        restoreSession([], null)
      }
    }
    void restore()
    return () => {
      cancelled = true
    }
  }, [restorePreferences, restoreSession, showMessage])

  useEffect(() => {
    if (!ready) return
    const timer = setTimeout(() => {
      void persistDocumentSession(
        { tabs, activeId, ready },
        { highlightStyle, highlightFreehandOnly, theme }
      ).catch((error: unknown) => {
        showMessage(error instanceof Error ? error.message : 'The session could not be saved.')
      })
    }, 250)
    return () => clearTimeout(timer)
  }, [activeId, highlightStyle, highlightFreehandOnly, ready, showMessage, tabs, theme])
}
