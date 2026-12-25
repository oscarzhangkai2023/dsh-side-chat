// DSH client half of @oscarzhangkai2023/dsh-side-chat.
//
// v0.8.4 — align the npm package description with the marketplace listing;
//          metadata only.
//
// v0.8.3 — add text-free schematic preview illustrations for README and the
//          plugin detail page; no screenshots.
//
// v0.8.2 — drop the README screenshots (they leaked internal conversation titles).
//
// v0.8.1 — retain the side session with the `conversation` facet; without it
//          the embedded conversation never folds the session's history, so the
//          timeline stayed empty while the composer still worked.
//
// v0.8.0 — always show the real conversation: opening the panel mounts a
//          native session view immediately. The create call names the session
//          this pane's side chat used last time, so a reopen reuses it while it
//          is still blank instead of piling up unnamed sessions.
//
// v0.7.0 — lazy session creation (superseded by v0.8.0: the pending composer
//          was not worth the uglier pre-session UI).
//
// v0.6.0 — published under the @oscarzhangkai2023 scope; renamed from @local.
//
// v0.5.2 — never bind the side chat to the pane (main) session.
//
// v0.5.1: crash-proof rewrite. Two changes against v0.4.0:
//
// 1. Every store selector returns a STABLE reference (the store's own array/
//    object when present, null otherwise). v0.4.0 selectors returned fresh
//    `[]`/`{}` literals, and the acquire effect listed them as dependencies,
//    so every retain/create commit recreated `acquire`, re-ran the effect and
//    re-acquired — an update loop that escalated into a render crash. Now the
//    effect reads latest store state through a ref and depends only on stable
//    scalars.
//
// 2. The whole tab body renders inside a local React error boundary, so even
//    if anything below it (SessionProvider, the embedded conversation, the
//    child slot body) crashes, the failure is contained to this panel instead
//    of unmounting the shared shell (the symptom where the left workspace bar
//    disappeared together with the blank right panel).
//
// The embedded conversation still follows the shipped subagent sidebar chat
// (dsh-client-ui-subagent): the tab body declares a session-scoped single
// child slot so the slot kit hands out SessionProvider + renderSlot, and a
// body for that child slot is registered separately and renders the shared
// `conversation.content` factory.

window.__ModuleLoader__.load({
  id: '@oscarzhangkai2023/dsh-side-chat',
  factory(require) {
    const React = require('react')
    const { createElement: h, Component, useState, useEffect, useRef, useCallback } = React

    const NS = 'dsh-side-chat'
    const KIND = 'sidechat'
    const TAB_ID = '@oscarzhangkai2023/dsh-side-chat'
    const CHILD_SLOT = 'dsh-side-chat.anchor'
    const SOURCE = 'sidechat'

    const translations = {
      zh: {
        'tab.title': '侧边聊天',
        'guide.title': '侧边聊天',
        'guide.description': '在右侧栏打开独立聊天面板',
        'action.label': '侧边聊天',
        'picker.label': '选择对话',
        'picker.new': '＋ 新对话',
        'picker.connecting': '连接中…',
        'picker.failed': '创建失败',
        'picker.failedHint': '无法创建新对话，请从上方选择其他会话。',
        'crashed.hint': '侧边聊天面板加载失败，请关闭后重开。',
      },
      en: {
        'tab.title': 'Side Chat',
        'guide.title': 'Side Chat',
        'guide.description': 'Open a chat panel in the right sidebar',
        'action.label': 'Side Chat',
        'picker.label': 'Choose chat',
        'picker.new': '+ New chat',
        'picker.connecting': 'Connecting…',
        'picker.failed': 'Failed',
        'picker.failedHint': 'Could not create a new chat. Pick another chat above.',
        'crashed.hint': 'The side chat panel failed to load. Close and reopen it.',
      },
    }

    // 16×16 chat-bubble artwork, stroke inherits currentColor.
    function ChatArtwork(props) {
      const size = props && props.size != null ? props.size : 16
      const color = props && props.color != null ? props.color : 'currentColor'
      return h('svg', { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', {
          d: 'M2.5 2.75A.75.75 0 0 1 3.25 2h9.5a.75.75 0 0 1 .75.75v7a.75.75 0 0 1-.75.75H6.06l-2.81 2.81a.5.5 0 0 1-.85-.35V10.5h-.15a.75.75 0 0 1-.75-.75v-7Z',
          stroke: color, strokeWidth: 1.25, strokeLinejoin: 'round',
        }),
        h('path', { d: 'M5 5.5h6M5 8h3.5', stroke: color, strokeWidth: 1.25, strokeLinecap: 'round' }))
    }

    // 28px round icon button in the conversation header utilities.
    function SideChatAction(props) {
      const { open, t } = props
      const [hover, setHover] = useState(false)
      const label = t('action.label')
      return h('button', {
        type: 'button',
        'aria-label': label,
        title: label,
        onClick: open,
        onMouseEnter: () => setHover(true),
        onMouseLeave: () => setHover(false),
        style: {
          display: 'inline-flex', flex: 'none', alignItems: 'center', justifyContent: 'center',
          width: 28, height: 28, padding: 0, border: 0, borderRadius: 28,
          background: hover ? 'var(--dsw-alias-interactive-bg-hover)' : 'transparent',
          color: hover ? 'var(--dsw-alias-label-secondary)' : 'var(--dsw-alias-label-tertiary)',
          cursor: 'pointer',
        },
      }, h(ChatArtwork, { size: 16 }))
    }

    function ChatView(props) {
      return props.renderSlot('conversation.session', { view: 'chat' })
    }

    // Child-slot body: renders the shared conversation surface for the CURRENT
    // session scope (the side session, once mounted under SessionProvider).
    function ConversationHost(props) {
      const { useSession, useConversation, useSessions, sessionId, renderFactorySlot } = props
      const session = useSession(value => value)
      const conversation = useConversation(value => value)
      const active = (conversation != null && conversation.activeTargets != null && conversation.activeTargets.size > 0)
        || (session != null && (!session.blank && !session.awaitingFirstTurn))
        || (session != null && session.running === true)
      const shellPhase = active ? 'active' : (session != null && session.promptAttempted ? 'engaging' : 'blank')
      const summaryBlank = useSessions(state => (state != null && state.byId != null && state.byId[sessionId] != null) ? state.byId[sessionId].blank : true)
      const settling = shellPhase === 'blank' && session != null && session.openState === 'loading' && summaryBlank !== true
      const hero = shellPhase === 'blank' && (session != null && (session.openState === 'open' || summaryBlank === true))
      const phase = settling ? 'settling' : (hero ? 'hero' : 'active')
      return renderFactorySlot(
        'conversation.content',
        { variant: 'embedded', phase, hero, activePanel: 'chat' },
        { slots: { views: ChatView } },
      )
    }

    // Error boundary so nothing below it can take down the shell.
    class SideChatBoundary extends Component {
      constructor(props) {
        super(props)
        this.state = { crashed: false }
      }

      static getDerivedStateFromError() {
        return { crashed: true }
      }

      componentDidCatch(error) {
        console.error('[dsh-side-chat] body crashed:', error)
      }

      render() {
        if (this.state.crashed) {
          return h('div', { style: { padding: 12, opacity: 0.6, fontSize: 12 } },
            this.props.t != null ? this.props.t('crashed.hint') : 'Side chat panel crashed.')
        }
        return this.props.children
      }
    }

    const BAR_STYLE = {
      display: 'flex', alignItems: 'center', gap: 8, flex: 'none',
      padding: '6px 10px', fontSize: 12,
      borderBottom: '1px solid var(--dsw-alias-stroke, rgba(128,128,128,.25))',
    }
    const SELECT_STYLE = {
      flex: 1, minWidth: 0, appearance: 'none', WebkitAppearance: 'none', outline: 'none',
      background: 'transparent', color: 'inherit', border: 'none',
      font: 'inherit', padding: '2px 0', cursor: 'pointer',
    }
    const HINT_STYLE = { opacity: 0.6, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '45%' }
    const BODY_STYLE = { display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }
    const CONTENT_STYLE = { flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }
    const PLACEHOLDER_STYLE = { padding: 12, opacity: 0.6, fontSize: 12 }

    // Per-pane session-choice memory, module scope so it survives remounts.
    const choiceMap = new Map() // paneSessionId -> explicitly chosen sessionId

    // The session this plugin last created for each pane's side chat. Naming it
    // back into create() lets the host reuse it while it is still blank, so a
    // reopen (or a page reload) does not mint another unnamed session.
    const LAST_KEY = 'dsh-side-chat:last-session'
    const lastMap = (() => {
      try {
        const raw = window.localStorage.getItem(LAST_KEY)
        if (raw == null) return new Map()
        const obj = JSON.parse(raw)
        return new Map(obj != null && typeof obj === 'object' ? Object.entries(obj) : [])
      } catch (error) {
        return new Map()
      }
    })()
    function saveLastMap() {
      try { window.localStorage.setItem(LAST_KEY, JSON.stringify(Object.fromEntries(lastMap))) } catch (error) { /* ignore */ }
    }

    // Hook-free wrapper. All hooks live in SideChatInner, so any render crash
    // (including React-level snapshot errors) is contained by SideChatBoundary.
    function SideChatBody(props) {
      return h(SideChatBoundary, { t: props.t }, h(SideChatInner, props))
    }

    function SideChatInner(props) {
      const { sessionId: paneSessionId, t, sideServices, SessionProvider, renderSlot } = props

      // Stable-reference selectors: return the store's own reference or null,
      // never a fresh literal.
      const workspaces = props.useWorkspaces(state => (state == null || state.items == null ? null : state.items))
      const archived = props.useWorkspaces(state => (state == null || state.archivedSessionIds == null ? null : state.archivedSessionIds))
      const sessionsById = props.useSessions(state => (state == null || state.byId == null ? null : state.byId))

      // Latest service handle for async callbacks, without entering effect deps.
      const servicesRef = useRef(sideServices)
      servicesRef.current = sideServices

      const workspaceList = workspaces == null ? [] : workspaces
      const paneWorkspace = workspaceList.find(w => w != null && w.sessionIds != null && w.sessionIds.includes(paneSessionId))
      const workspaceId = paneWorkspace ? paneWorkspace.workspaceId : undefined
      const workspaceIdRef = useRef(workspaceId)
      workspaceIdRef.current = workspaceId
      const paneRef = useRef(paneSessionId)
      paneRef.current = paneSessionId

      const [side, setSide] = useState(null) // { sessionId, reference } | null
      const [busy, setBusy] = useState(false)
      const [failed, setFailed] = useState(false)
      const generationRef = useRef(0)
      const mountedRef = useRef(true)

      // Bind the panel to an existing session (no creation). Retain so the
      // session is addressable for send, then mount the embedded view.
      const attach = useCallback(async (sessionId) => {
        const generation = ++generationRef.current
        const services = servicesRef.current
        setFailed(false)
        setBusy(true)
        let reference
        try {
          reference = services.retain(sessionId)
        } catch (error) {
          if (generation !== generationRef.current || !mountedRef.current) return
          setBusy(false)
          setFailed(true)
          setSide(null)
          return
        }
        if (generation !== generationRef.current || !mountedRef.current) {
          try { reference.release() } catch (e) { /* already released */ }
          return
        }
        setSide({ sessionId, reference })
        setBusy(false)
      }, [])

      // Create (or reuse) a side session, retain it, then mount the native
      // conversation. Passing the session this pane used last time lets the host
      // reuse it while it is still blank; otherwise a fresh one is minted.
      const mountSide = useCallback(async () => {
        const generation = ++generationRef.current
        const services = servicesRef.current
        const wsId = workspaceIdRef.current
        const stored = lastMap.get(paneRef.current)
        setFailed(false)
        setBusy(true)
        let sessionId
        try {
          const opts = {}
          if (wsId !== undefined) opts.workspaceId = wsId
          if (stored !== undefined) opts.sessionId = stored
          sessionId = await services.create(opts)
        } catch (error) {
          if (generation !== generationRef.current || !mountedRef.current) return
          setBusy(false)
          setFailed(true)
          setSide(null)
          return
        }
        if (generation !== generationRef.current || !mountedRef.current) return
        lastMap.set(paneRef.current, sessionId)
        saveLastMap()
        let reference
        try {
          reference = services.retain(sessionId)
        } catch (error) {
          if (generation !== generationRef.current || !mountedRef.current) return
          setBusy(false)
          setFailed(true)
          setSide(null)
          return
        }
        if (generation !== generationRef.current || !mountedRef.current) {
          try { reference.release() } catch (e) { /* already released */ }
          return
        }
        setSide({ sessionId, reference })
        setBusy(false)
      }, [])

      useEffect(() => {
        mountedRef.current = true
        generationRef.current++
        setSide(null)
        setBusy(false)
        setFailed(false)
        // Restore an explicitly chosen chat; otherwise mount a side session
        // (reusing the last blank one we created for this pane).
        const choice = choiceMap.get(paneSessionId)
        if (choice !== undefined) attach(choice)
        else mountSide()
        return () => {
          mountedRef.current = false
          generationRef.current++
        }
      }, [paneSessionId, attach, mountSide])

      const switchTo = useCallback((next) => {
        if (next === '__new__') {
          // A brand-new conversation: forget any remembered session and create.
          choiceMap.delete(paneSessionId)
          lastMap.delete(paneSessionId)
          saveLastMap()
          setSide(null)
          setBusy(false)
          setFailed(false)
          mountSide()
        } else {
          choiceMap.set(paneSessionId, next)
          attach(next)
        }
      }, [paneSessionId, attach, mountSide])

      const currentId = side ? side.sessionId : undefined
      const memberIds = paneWorkspace
        ? paneWorkspace.sessionIds.filter(id => id !== paneSessionId && (archived == null || !archived.includes(id)))
        : []
      const labelOf = (id) => {
        const row = sessionsById == null ? undefined : sessionsById[id]
        const title = row != null && typeof row.displayTitle === 'string' && row.displayTitle !== ''
          ? row.displayTitle
          : (row != null && typeof row.title === 'string' && row.title !== '' ? row.title : '')
        const base = title !== '' ? title : String(id).slice(0, 8)
        return base + ' · ' + String(id).slice(0, 6)
      }
      const options = [
        { value: '__new__', label: t('picker.new') },
      ]
      for (const id of memberIds) options.push({ value: id, label: labelOf(id) })
      if (currentId !== undefined && currentId !== paneSessionId && !memberIds.includes(currentId)) {
        options.push({ value: currentId, label: labelOf(currentId) })
      }
      const selected = side && side.sessionId !== undefined ? side.sessionId : '__new__'

      const placeholder = h('div', { style: PLACEHOLDER_STYLE },
        failed ? t('picker.failedHint') : t('picker.connecting'))
      // Only mount once a side reference exists. SessionProvider comes from the
      // slot kit (unlocked by the session-scoped child declaration below).
      const content = !side
        ? placeholder
        : h(SessionProvider, { key: side.sessionId, session: side.reference },
            renderSlot(CHILD_SLOT, {}))

      return h('div', { style: BODY_STYLE },
        h('div', { style: BAR_STYLE },
          h('select', {
            style: SELECT_STYLE,
            value: selected,
            onChange: event => switchTo(event.target.value),
            'aria-label': t('picker.label'),
          },
            options.map(option => h('option', { key: option.value, value: option.value }, option.label))),
          busy ? h('span', { style: HINT_STYLE }, t('picker.connecting')) : null,
          failed ? h('span', { style: HINT_STYLE }, t('picker.failed')) : null),
        h('div', { style: CONTENT_STYLE }, content))
    }

    return {
      inject: ['slots', 'locale', 'sidebarRightTabs', 'sidebarRight', 'sessions', 'uiWorkspace'],
      apply(ctx) {
        try {
          const t = ctx.locale.bind(NS)

          ctx.effect(() => {
            ctx.locale.register(NS, translations)
          }, 'dsh-side-chat:locale')

          ctx.effect(() => {
            // Right-sidebar entry: the guide capsule, clicking it opens this
            // page type.
            ctx.sidebarRightTabs.register({
              id: TAB_ID,
              kind: KIND,
              priority: 'extension',
              title: () => t('tab.title'),
              guide: [{
                id: 'open',
                order: 15,
                title: () => t('guide.title'),
                description: () => t('guide.description'),
                icon: ChatArtwork,
              }],
            })

            // Tab body. Declaring the session-scoped child slot is what makes
            // the kit hand out SessionProvider + renderSlot.
            ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
              name: 'sidebar.right.pane.tab',
              key: TAB_ID,
              locale: NS,
              children: { [CHILD_SLOT]: { kind: 'single', scope: 'session' } },
              inject: () => ({
                sideServices: {
                  create: opts => ctx.sessions.create(opts),
                  // The `conversation` facet makes the Session's Conversation
                  // assembly fold its event window while this reference is
                  // held. Without it the embedded timeline stays empty (the
                  // composer and stats still work, because they read the
                  // Session summary, not the Conversation snapshot).
                  retain: sessionId => ctx.sessions.retain(sessionId, { source: SOURCE, facets: { conversation: true } }),
                },
              }),
            }, SideChatBody), 'dsh-side-chat:tab')

            // Body for the declared child slot: the embedded conversation.
            ctx.slots.inject(CHILD_SLOT, () => ctx.slots.register({
              name: CHILD_SLOT,
              locale: NS,
            }, ConversationHost), 'dsh-side-chat:anchor')

            // Header utility button (optional convenience entry).
            ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({
              name: 'conversation.session.header.utilities',
              id: 'side-chat',
              order: -5,
              locale: NS,
              label: () => t('action.label'),
              inject: () => ({
                open: () => ctx.sidebarRight.openTab(KIND),
              }),
            }, SideChatAction), 'dsh-side-chat:utility')
          }, 'dsh-side-chat:slots')

        } catch (error) {
          // Never let a registration failure blank the shell.
          console.error('[dsh-side-chat] apply failed:', error)
        }
      },
    }
  },
})
